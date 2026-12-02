import json
import pytest
from pydantic import ValidationError
from backend.ingest import MAX_BYTES, ImportErrorDetail, parse_stream
from backend.store import Store


@pytest.mark.parametrize("format", ["object", "array", "jsonl", "envelope", "bom"])
def test_supported_streams(event, format):
    a = event().model_dump(exclude_none=True)
    b = event(id="e2", time=10).model_dump(exclude_none=True)
    raw = {"object": json.dumps(a), "array": json.dumps([a, b]), "jsonl": json.dumps(a) + "\n\n" + json.dumps(b),
           "envelope": json.dumps({"events": [a, b]}), "bom": "\ufeff" + json.dumps(a)}[format]
    events, skipped = parse_stream(raw.encode())
    assert len(events) == (1 if format in ("object", "bom") else 2)
    assert skipped == 0


def test_grid_transaction_context_and_actor_target():
    raw = {"match_id": "grid-series-game-1", "map": "Haven", "round": 4, "time": 19,
           "events": [{"id": "tx1", "action": "player-killed-player", "actor": {"id": "p1", "name": "Kestrel", "team": "NOVA", "position": [100, 200]},
                       "target": {"id": "p2", "name": "Echo", "team": "C9", "position": [500, 600]},
                       "details": {"weapon": "Operator", "peek": "passive"}},
                      {"action": "unknown-provider-extension"}]}
    events, skipped = parse_stream(json.dumps(raw).encode())
    assert skipped == 1
    assert events[0].victim == "Echo"
    assert events[0].time == 19
    assert events[0].round == 4
    assert events[0].target_position == [500, 600]


def test_grid_utility_action_object():
    record = {"id": "u1", "match_id": "m", "map": "Bind", "round": 2, "time": 11,
              "action": {"type": "player-used-ability"}, "actor": {"name": "Sable", "team": "NOVA", "position": [100, 300]},
              "details": {"utility": "smoke", "target_position": [700, 200]}}
    events, _ = parse_stream(json.dumps(record).encode())
    assert events[0].utility == "smoke"
    assert events[0].position == [100, 300]


def test_native_grid_type_takes_precedence_over_short_action():
    record = {"id": "native", "match_id": "m", "map": "Ascent", "round": 3, "time": 11,
              "type": "player-killed-player", "action": "killed",
              "actor": {"type": "player", "id": "p1", "state": {"name": "Kestrel", "teamId": "NOVA"}},
              "target": {"type": "player", "id": "p2", "state": {"name": "Echo", "teamId": "C9"}},
              "details": {"weapon": "Operator", "position": [500, 500], "target_position": [600, 600]}}
    events, skipped = parse_stream(json.dumps(record).encode())
    assert skipped == 0
    assert events[0].player == "Kestrel"
    assert events[0].team == "NOVA"
    assert events[0].victim == "Echo"


@pytest.mark.parametrize("raw", [b"", b"broken", b"[]", b"null", b"123", b"[1]", b'{"events":null}', b'{"events":[null]}', b"\xff", b'{"action":"unknown"}'])
def test_malformed_or_unsupported_streams_fail(raw):
    with pytest.raises(ImportErrorDetail):
        parse_stream(raw)


@pytest.mark.parametrize("point", [[-1, 2], [1001, 200], [1], [1, 2, 3], [float("nan"), 2], [float("inf"), 1]])
def test_invalid_coordinates(event, point):
    with pytest.raises(ValidationError):
        event(position=point)


@pytest.mark.parametrize("details", [{"round": 0}, {"time": -1}, {"time": float("nan")}, {"map": "Icebox"}, {"side": "blue"}, {"site": "C"}])
def test_invalid_domain_values(event, details):
    with pytest.raises(ValidationError):
        event(**details)


def test_event_requirements_and_friendly_kills(event):
    with pytest.raises(ValidationError):
        event("utility", team="NOVA", player="Kestrel", utility="flash")
    with pytest.raises(ValidationError):
        event("kill", team="NOVA", player="Kestrel", victim="Sable", victim_team="NOVA", weapon="Operator")


def test_upload_limit():
    with pytest.raises(ImportErrorDetail, match="12 MiB"):
        parse_stream(b" " * (MAX_BYTES + 1))


def test_conflicting_duplicate_in_payload(event):
    with pytest.raises(ImportErrorDetail, match="conflicting duplicate"):
        parse_stream(json.dumps([event().model_dump(), event(time=20).model_dump()]).encode())


def test_storage_idempotence_and_persistence(tmp_path, event):
    path = tmp_path / "persist.sqlite"
    store = Store(path)
    assert store.insert([event(), event()]) == {"inserted": 1, "duplicates": 1}
    assert Store(path).events()[0]["id"] == "e1"
    assert store.events(match_id="' OR 1=1 --") == []


def test_conflict_rolls_back_all_changes(tmp_path, event):
    store = Store(tmp_path / "atomic.sqlite")
    store.insert([event()])
    with pytest.raises(ValueError, match="conflicting"):
        store.insert([event(id="new"), event(time=30)])
    assert store.count() == 1


def test_match_map_consistency_rolls_back(tmp_path, event):
    store = Store(tmp_path / "map.sqlite")
    with pytest.raises(ValueError, match="belongs"):
        store.insert([event(), event(id="b", map="Bind")])
    assert store.count() == 0
