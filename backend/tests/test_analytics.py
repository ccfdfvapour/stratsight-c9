import pytest
from backend.analytics import analyze, heatmap


def dumped(event, *records):
    return [event(kind, **details).model_dump() for kind, details in records]


def test_flash_conversion_respects_victim_team_window_and_round(event):
    events = dumped(event,
        ("utility", {"id": "f1", "time": 10, "team": "NOVA", "player": "Flash", "utility": "flash", "position": [200, 200], "affected": ["Enemy"]}),
        ("utility", {"id": "f2", "time": 30, "team": "NOVA", "player": "Flash", "utility": "flash", "position": [200, 200], "affected": ["Other"]}),
        ("utility", {"id": "f3", "time": 45, "team": "NOVA", "player": "Flash", "utility": "flash", "position": [200, 200]}),
        ("kill", {"id": "k1", "time": 14, "team": "NOVA", "player": "Entry", "victim": "Enemy", "victim_team": "C9", "weapon": "Vandal"}),
        ("kill", {"id": "k2", "time": 36, "team": "NOVA", "player": "Entry", "victim": "Other", "victim_team": "C9", "weapon": "Vandal"}),
        ("kill", {"id": "k3", "round": 2, "time": 31, "team": "NOVA", "player": "Entry", "victim": "Other", "victim_team": "C9", "weapon": "Vandal"}),
    )
    utility = analyze(events, "Ascent", "NOVA")["utility"]
    assert utility["flash_casts"] == 3
    assert utility["observable_flashes"] == 2
    assert utility["converted_flashes"] == 1
    assert utility["flash_conversion"] == 50
    assert utility["flash_evidence"][0]["kill_id"] == "k1"


def test_self_followup_does_not_count_as_teammate_assist(event):
    events = dumped(event,
        ("utility", {"id": "f", "time": 10, "team": "NOVA", "player": "Solo", "utility": "flash", "position": [1, 1], "affected": ["Enemy"]}),
        ("kill", {"id": "k", "time": 12, "team": "NOVA", "player": "Solo", "victim": "Enemy", "victim_team": "C9", "weapon": "Vandal"}))
    assert analyze(events, "Ascent", "NOVA")["utility"]["converted_flashes"] == 0


def test_first_blood_is_earliest_kill_globally_not_first_op_kill(event):
    events = dumped(event,
        ("kill", {"id": "op", "time": 20, "team": "NOVA", "player": "OP", "victim": "Enemy", "victim_team": "C9", "weapon": "Operator", "position": [790, 470], "target_position": [740, 260], "peek": "passive"}),
        ("kill", {"id": "earlier", "time": 8, "team": "C9", "player": "Enemy", "victim": "Ally", "victim_team": "NOVA", "weapon": "Vandal"}))
    result = analyze(events, "Ascent", "NOVA")["operator"]
    assert result["kills"] == 1
    assert result["first_bloods"] == 0
    assert result["aggression_rate"] == 0
    assert result["preferences"] == []
    assert result["sightlines"][0]["callout"] == "A Main"


def test_rounds_and_matches_never_cross_link(event):
    records = []
    for match_id, killer_team in [("a", "NOVA"), ("b", "C9")]:
        records += dumped(event, ("kill", {"id": "same-local-id", "match_id": match_id, "time": 10, "team": killer_team,
                                           "player": "OP", "victim": "Enemy", "victim_team": "C9" if killer_team == "NOVA" else "NOVA", "weapon": "Operator"}))
    assert analyze(records, "Ascent", "NOVA")["operator"]["first_bloods"] == 1


def test_reused_ids_do_not_mark_non_opening_sightlines_as_first_blood(event):
    events = []
    for match_id in ("a", "b"):
        events += dumped(event, ("kill", {"id": "same-id", "match_id": match_id, "time": 20, "team": "NOVA", "player": "OP", "victim": "Enemy", "victim_team": "C9", "weapon": "Operator", "position": [740, 260], "target_position": [790, 470]}))
    events += dumped(event, ("kill", {"id": "earlier", "match_id": "b", "time": 10, "team": "C9", "player": "Enemy", "victim": "Ally", "victim_team": "NOVA", "weapon": "Vandal"}))
    result = analyze(events, "Ascent", "NOVA")
    assert [(s["match_id"], s["first_blood"]) for s in result["operator"]["sightlines"]] == [("a", True), ("b", False)]
    from backend.scouting import make_brief
    report = make_brief(result)
    assert report["cards"][0]["event_refs"] == [{"id": "same-id", "match_id": "a", "round": 1}]


def test_postplant_and_retake_exclude_wrong_side_and_preplant(event):
    events = dumped(event,
        ("plant", {"id": "plant", "time": 50, "team": "NOVA", "position": [740, 260], "site": "A"}),
        ("utility", {"id": "before", "time": 40, "team": "NOVA", "player": "Molly", "utility": "molly", "position": [790, 470]}),
        ("utility", {"id": "after", "time": 62, "team": "NOVA", "player": "Molly", "utility": "molly", "position": [790, 470], "target_position": [740, 260]}),
        ("utility", {"id": "enemy", "time": 63, "team": "C9", "player": "Enemy", "utility": "molly", "position": [200, 200]}),
        ("retake", {"id": "r0", "time": 49, "team": "C9"}),
        ("retake", {"id": "r1", "time": 65, "team": "C9"}),
        ("retake", {"id": "r2", "time": 70, "team": "C9"}))
    nova = analyze(events, "Ascent", "NOVA")["utility"]
    c9 = analyze(events, "Ascent", "C9")["utility"]
    assert [l["id"] for l in nova["lineups"]] == ["after"]
    assert nova["lineups"][0]["delay"] == 12
    assert nova["retake_count"] == 0
    assert c9["lineups"] == []
    assert c9["retake_median"] == 15
    assert c9["retake_count"] == 1


def test_heatmap_counts_boundaries_and_normalization():
    result = heatmap([{"target_position": [0, 0]}, {"target_position": [1000, 1000]}, {"target_position": [0, 0]}])
    assert result["count"] == 3
    assert sum(c["count"] for c in result["cells"]) == 3
    assert max(c["value"] for c in result["cells"]) == 1
    assert all(0 < c["value"] <= 1 for c in result["cells"])
    assert all(0 < c["x"] < 1000 for c in result["cells"])
    assert heatmap([])["cells"] == []


def test_heatmap_uses_impact_not_caster():
    result = heatmap([{"position": [100, 100], "target_position": [900, 900]}])
    raw_cell = next(c for c in result["cells"] if c["count"])
    assert raw_cell["x"] == 925


def test_missing_impact_is_not_invented(event):
    events = dumped(event, ("utility", {"team": "NOVA", "player": "Molly", "utility": "molly", "position": [740, 260]}))
    result = analyze(events, "Ascent", "NOVA")
    assert result["utility"]["total"] == 1
    assert result["utility"]["heatmaps"]["molly"]["count"] == 0
    assert result["utility"]["lineups"] == []


def test_economy_deduplicates_snapshots_and_distinguishes_holding(event):
    events = dumped(event,
        ("economy", {"id": "s0", "time": 0, "team": "NOVA", "player": "OP", "weapon": "Sheriff", "credits": 4000, "equipment_value": 1200}),
        ("economy", {"id": "s1", "time": 1, "team": "NOVA", "player": "OP", "weapon": "Operator", "credits": 6000, "equipment_value": 6100, "purchased": False}),
        ("economy", {"id": "s2", "time": 0, "team": "NOVA", "player": "Rifle", "weapon": "Sheriff", "credits": 2000, "equipment_value": 1200}))
    result = analyze(events, "Ascent", "NOVA")["operator"]
    assert result["op_rounds"] == 1
    assert result["presence_rate"] == 100
    assert result["purchases"] == 0
    assert result["economy"][0]["median_equipment"] == 3650


def test_unknown_denominators_are_null_not_zero():
    result = analyze([], "Ascent", "NOVA")
    assert result["rounds"] == 0
    assert result["win_rate"] is None
    assert result["utility"]["flash_conversion"] is None
    assert result["utility"]["retake_median"] is None
    assert result["operator"]["presence_rate"] is None
    assert result["operator"]["aggression_rate"] is None


def test_partial_economy_cannot_inflate_first_blood_rate(event):
    events = dumped(event,
        ("economy", {"id": "econ", "team": "NOVA", "player": "OP", "weapon": "Operator", "credits": 5000, "equipment_value": 6100}))
    for n in (1, 2, 3):
        events += dumped(event, ("kill", {"id": f"k{n}", "round": n, "time": 20, "team": "NOVA", "player": "OP", "victim": "Enemy", "victim_team": "C9", "weapon": "Operator"}))
    result = analyze(events, "Ascent", "NOVA")["operator"]
    assert result["first_bloods"] == 3
    assert result["equipped_first_bloods"] == 1
    assert result["first_blood_rate"] == 100
    assert result["preferences"] == []


@pytest.mark.parametrize("map_name", ["Ascent", "Haven", "Bind"])
def test_demo_scope_invariants(demo_client, map_name):
    for team in ("NOVA", "C9"):
        result = demo_client.get("/api/analysis", params={"map": map_name, "team": team}).json()
        assert result["matches"] == 3
        assert result["rounds"] >= 45
        assert sum(result["utility"]["counts"].values()) == result["utility"]["total"]
        for value in [result["win_rate"], result["operator"]["presence_rate"], result["utility"]["flash_conversion"]]:
            assert value is None or 0 <= value <= 100
        assert result["source"] == ["synthetic-demo-v1"]
        assert result["operator"]["first_bloods"] <= result["operator"]["kills"]
