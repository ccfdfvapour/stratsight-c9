import json
from concurrent.futures import ThreadPoolExecutor
import httpx
import pytest
from backend.demo import generate_demo
from backend.scouting import make_brief, markdown_brief, narrate
from backend.analytics import analyze


def test_empty_health_and_maps(client):
    assert client.get("/api/health").json()["status"] == "ok"
    assert client.get("/api/health").json()["events"] == 0
    maps = client.get("/api/maps").json()["maps"]
    assert [m["name"] for m in maps] == ["Ascent", "Haven", "Bind"]
    assert "C" in maps[1]["sites"]


def test_ingest_idempotent_atomic_and_filterable(client, event):
    records = [event(team="NOVA").model_dump(), event("round_end", id="end", time=80, winner="NOVA").model_dump()]
    first = client.post("/api/ingest", content=json.dumps(records))
    assert first.status_code == 200
    assert first.json()["inserted"] == 2
    assert client.post("/api/ingest", json=records).json()["duplicates"] == 2
    invalid = [event(id="new").model_dump(), {"id": "bad"}]
    assert client.post("/api/ingest", json=invalid).status_code == 422
    assert client.get("/api/health").json()["events"] == 2
    analysis = client.get("/api/analysis", params={"map": "Ascent", "team": "NOVA", "match_id": "test-match"}).json()
    assert analysis["rounds"] == 1
    assert analysis["win_rate"] == 100
    assert client.get("/api/matches", params={"map": "Bind"}).json()["matches"] == []


def test_validation_errors_do_not_echo_byok_keys(client):
    secret = "sk-secret-not-for-output"
    response = client.post("/api/scout", json={"api_key": secret, "map": "invalid"})
    assert response.status_code == 422
    assert secret not in response.text
    assert '"input"' not in response.text


@pytest.mark.parametrize("url", ["/api/analysis?map=Lotus", "/api/analysis?team=", "/api/brief?map=Icebox"])
def test_query_validation(client, url):
    assert client.get(url).status_code == 422


def test_not_found_scope_and_replay(client):
    assert client.get("/api/analysis?match_id=missing").status_code == 404
    assert client.get("/api/replay/missing/1").status_code == 404
    assert client.post("/api/scout", json={"match_id": "missing"}).status_code == 404


def test_latest_round_end_wins_without_duplicate_score(client, event):
    events = [event(team="NOVA").model_dump(), event(id="other", team="C9").model_dump(),
              event("round_end", id="end1", time=80, winner="C9").model_dump(),
              event("round_end", id="end2", time=81, winner="NOVA").model_dump()]
    assert client.post("/api/ingest", json=events).status_code == 200
    match = client.get("/api/matches").json()["matches"][0]
    assert match["score"] == {"C9": 0, "NOVA": 1}
    assert client.get("/api/analysis?team=NOVA").json()["win_rate"] == 100


def test_http_upload_limit_and_atomic_conflict(client, event):
    assert client.post("/api/ingest", content=b" " * (12 * 1024 * 1024 + 1)).status_code == 413
    assert client.post("/api/ingest", json=event().model_dump()).status_code == 200
    conflicting = [event(id="new").model_dump(), event(time=10).model_dump()]
    assert client.post("/api/ingest", json=conflicting).status_code == 422
    assert client.get("/api/health").json()["events"] == 1


def test_replay_and_match_scores(demo_client):
    matches = demo_client.get("/api/matches").json()["matches"]
    assert len(matches) == 9
    for match in matches:
        score = sorted(match["score"].values())
        assert score[1] >= 13 and score[1] - score[0] >= 2
        assert sum(score) == match["rounds"]
        replay = demo_client.get(f"/api/replay/{match['id']}/1").json()
        assert replay["map"] == match["map"]
        assert replay["events"][0]["time"] == 0
        assert replay["events"][-1]["type"] == "round_end"
        assert replay["duration"] >= 65


def test_demo_reproducible_and_rosters_remain_alive():
    events = generate_demo()
    assert [e.model_dump() for e in events] == [e.model_dump() for e in generate_demo()]
    alive = {}
    for e in sorted(events, key=lambda e: (e.match_id, e.round, e.time)):
        key = (e.match_id, e.round)
        if e.type == "economy":
            alive.setdefault(key, set()).add(e.player)
        elif e.type == "kill":
            assert e.player in alive[key]
            assert e.victim in alive[key]
            alive[key].remove(e.victim)
        elif e.type == "plant":
            assert e.player in alive[key]
        elif e.type == "utility":
            assert e.player in alive[key]


def test_held_demo_operators_have_surviving_previous_round_loadouts():
    events = generate_demo()
    loadouts = {(e.match_id, e.round, e.player): e for e in events if e.type == "economy"}
    deaths = {(e.match_id, e.round, e.victim) for e in events if e.type == "kill"}
    held = [e for e in events if e.type == "economy" and e.weapon == "Operator" and not e.purchased]
    assert held
    for e in held:
        previous = (e.match_id, e.round - 1, e.player)
        assert loadouts[previous].weapon == "Operator"
        assert previous not in deaths


def test_brief_download_contains_evidence_and_provenance(demo_client):
    report = demo_client.post("/api/scout", json={"map": "Ascent", "team": "NOVA"}).json()
    assert report["mode"] == "deterministic"
    assert len(report["cards"]) >= 4
    response = demo_client.get("/api/brief?map=Ascent&team=NOVA")
    assert response.status_code == 200
    assert "attachment" in response.headers["content-disposition"]
    assert "Event references:" in response.text
    assert "synthetic-demo-v1" in response.text
    assert "Interpretation limits" in response.text
    assert "Pre-Match Coach Scouting Brief" in response.text


def test_cors_is_local_only(client):
    local = client.options("/api/ingest", headers={"origin": "http://localhost:5179", "access-control-request-method": "POST"})
    remote = client.options("/api/ingest", headers={"origin": "https://example.com", "access-control-request-method": "POST"})
    assert local.status_code == 200
    assert remote.status_code == 400


def test_concurrent_reads(demo_client):
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda _: demo_client.get("/api/analysis?map=Bind&team=NOVA"), range(8)))
    assert all(r.status_code == 200 for r in responses)
    assert len({r.json()["utility"]["total"] for r in responses}) == 1


def test_restart_seeding_preserves_imports_and_never_inflates(tmp_path):
    from fastapi.testclient import TestClient
    from backend.main import create_app
    db_path = tmp_path / "restart.sqlite"
    with TestClient(create_app(db_path)) as first:
        before = first.get("/api/health").json()["events"]
        record = {"id": "import", "match_id": "persisted-user-match", "map": "Bind", "round": 8,
                  "time": 0, "type": "round_start", "team": "SCOUT", "source": "test-import"}
        assert first.post("/api/ingest", json=record).json()["inserted"] == 1
    with TestClient(create_app(db_path)) as second:
        assert second.get("/api/health").json()["events"] == before + 1
        matches = second.get("/api/matches").json()["matches"]
        assert any(m["id"] == "persisted-user-match" for m in matches)


@pytest.mark.parametrize("scenario", ["success", "http-error", "timeout", "empty", "malformed"])
def test_byok_narration_and_fallback(scenario):
    import asyncio
    report = make_brief(analyze([], "Ascent", "NOVA"))
    requests = []

    def handler(request):
        requests.append(request)
        if scenario == "timeout":
            raise httpx.ReadTimeout("secret provider detail")
        if scenario == "http-error":
            return httpx.Response(401, json={"error": "sk-secret"})
        if scenario == "empty":
            return httpx.Response(200, json={"output": []})
        if scenario == "malformed":
            return httpx.Response(200, content="oops")
        return httpx.Response(200, json={"output": [{"type": "message", "content": [{"type": "output_text", "text": "Respect the observed sample."}]}]})

    def client_factory(**kwargs):
        return httpx.AsyncClient(transport=httpx.MockTransport(handler), **kwargs)

    result = asyncio.run(narrate(report, "sk-secret", "test-model", client_factory))
    assert requests[0].url == "https://api.openai.com/v1/responses"
    assert json.loads(requests[0].content)["store"] is False
    assert "api_key" not in requests[0].content.decode()
    assert result["cards"] == report["cards"]
    if scenario == "success":
        assert result["mode"] == "llm"
        assert result["narrative"] == "Respect the observed sample."
    else:
        assert result["mode"] == "deterministic"
        assert "unavailable" in result["warning"]
    assert "sk-secret" not in json.dumps(result)


def test_no_key_makes_no_outbound_request():
    import asyncio
    report = make_brief(analyze([], "Ascent", "NOVA"))

    def forbidden(**kwargs):
        raise AssertionError("no network without a key")

    assert asyncio.run(narrate(report, None, "unused", forbidden)) == report
    assert "INSUFFICIENT EVIDENCE" in markdown_brief(report)
