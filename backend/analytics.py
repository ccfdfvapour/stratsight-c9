"""Transparent event-derived coaching metrics; missing observations stay unknown."""
from collections import Counter, defaultdict
import numpy as np
from .maps import MAPS, nearest_callout

UTILITY_TYPES = ("smoke", "flash", "recon", "molly")


def ratio(numerator, denominator):
    return round(100 * numerator / denominator, 1) if denominator else None


def heatmap(events, bins=20):
    points = [e["target_position"] for e in events if e.get("target_position")]
    if not points:
        return {"bins": bins, "count": 0, "peak": 0, "cells": []}
    histogram, _, _ = np.histogram2d(np.array(points)[:, 0], np.array(points)[:, 1], bins=bins, range=[[0, 1000], [0, 1000]])
    # Binomial kernel; retain raw cell counts alongside smoothed visual density.
    padded = np.pad(histogram, 1)
    density = sum(padded[x:x + bins, y:y + bins] * weight for x, y, weight in
                  [(0, 0, 1), (0, 1, 2), (0, 2, 1), (1, 0, 2), (1, 1, 4), (1, 2, 2), (2, 0, 1), (2, 1, 2), (2, 2, 1)]) / 16
    peak = float(density.max())
    cells = [{"x": int(x * 1000 / bins + 500 / bins), "y": int(y * 1000 / bins + 500 / bins),
              "value": round(float(density[x, y] / peak), 3), "count": int(histogram[x, y])}
             for x, y in zip(*np.where(density > 0))]
    return {"bins": bins, "count": len(points), "peak": round(peak, 3), "cells": cells}


def analyze(events: list[dict], map_name: str, team: str) -> dict:
    scoped = [e for e in events if e.get("team") == team]
    rounds = defaultdict(list)
    for event in events:
        rounds[(event["match_id"], event["round"])].append(event)
    active_rounds = {key: group for key, group in rounds.items() if any(e.get("team") == team for e in group)}
    casts = [e for e in scoped if e["type"] == "utility"]
    kills = [e for e in scoped if e["type"] == "kill"]
    op_kills = [e for e in kills if e.get("weapon", "").lower() == "operator"]
    flashes = [e for e in casts if e["utility"] == "flash"]
    observable_flashes = [e for e in flashes if e.get("affected")]
    converted = []
    for flash in observable_flashes:
        matches = [k for k in kills if k["match_id"] == flash["match_id"] and k["round"] == flash["round"]
                   and 0 <= k["time"] - flash["time"] <= 5 and k["victim"] in flash["affected"]
                   and k["player"] != flash["player"]]
        if matches:
            converted.append({"flash_id": flash["id"], "kill_id": matches[0]["id"], "round": flash["round"], "match_id": flash["match_id"]})
    first_bloods, retakes, lineups, timeline, economy = [], [], [], [], []
    for (match_id, round_number), group in active_rounds.items():
        ordered = sorted(group, key=lambda e: (e["time"], e["id"]))
        first = next((e for e in ordered if e["type"] == "kill"), None)
        if first and first.get("team") == team and first.get("weapon", "").lower() == "operator":
            first_bloods.append(first)
        plant = next((e for e in ordered if e["type"] == "plant"), None)
        if plant:
            retake = next((e for e in ordered if e["type"] == "retake" and e.get("team") == team
                           and e.get("team") != plant.get("team") and e["time"] >= plant["time"]), None)
            if retake:
                retakes.append({"match_id": match_id, "round": round_number, "delay": round(retake["time"] - plant["time"], 1),
                                "site": plant.get("site"), "event_id": retake["id"]})
            for e in ordered:
                if e["type"] == "utility" and e.get("team") == team == plant.get("team") and e["time"] >= plant["time"] and e["utility"] == "molly" and e.get("target_position"):
                    lineups.append({"id": e["id"], "match_id": match_id, "round": round_number, "player": e["player"],
                                    "site": plant.get("site"), "origin": e.get("position"), "target": e["target_position"],
                                    "delay": round(e["time"] - plant["time"], 1)})
        loadouts = [e for e in ordered if e["type"] == "economy" and e.get("team") == team]
        # Last snapshot per player prevents duplicated snapshots inflating economy.
        latest = {e["player"]: e for e in loadouts}
        operators = [e for e in latest.values() if e.get("weapon", "").lower() == "operator"]
        equip = [e["equipment_value"] for e in latest.values() if e.get("equipment_value") is not None]
        median = round(float(np.median(equip))) if equip else None
        economy.append({"match_id": match_id, "round": round_number, "operators": len(operators),
                        "purchases": sum(bool(e.get("purchased")) for e in operators),
                        "median_equipment": median, "low_buy": median is not None and median < 2500,
                        "players": [e["player"] for e in operators]})
        ending = next((e for e in reversed(ordered) if e["type"] == "round_end"), None)
        timeline.append({"match_id": match_id, "round": round_number, "winner": ending.get("winner") if ending else None,
                         "site": plant.get("site") if plant else None, "planted_at": plant["time"] if plant else None,
                         "duration": max(e["time"] for e in ordered), "events": len(ordered),
                         "side": next((e["side"] for e in ordered if e.get("team") == team and e.get("side")), None)})
    op_rounds = [e for e in economy if e["operators"]]
    observed_economy = [e for e in economy if e["median_equipment"] is not None]
    equipped_round_keys = {(e["match_id"], e["round"]) for e in op_rounds}
    equipped_first_bloods = sum((e["match_id"], e["round"]) in equipped_round_keys for e in first_bloods)
    known_peeks = [e for e in op_kills if e.get("peek") in ("aggressive", "passive")]
    aggressive = sum(e["peek"] == "aggressive" for e in known_peeks)
    first_blood_keys = {(e["match_id"], e["id"]) for e in first_bloods}
    sightlines = []
    for e in op_kills:
        if e.get("position") and e.get("target_position"):
            sightlines.append({"id": e["id"], "match_id": e["match_id"], "round": e["round"], "time": e["time"],
                               "player": e["player"], "origin": e["position"], "target": e["target_position"],
                               "callout": nearest_callout(map_name, e["position"]), "peek": e.get("peek"),
                               "first_blood": (e["match_id"], e["id"]) in first_blood_keys})
    preferences = Counter(nearest_callout(map_name, e["position"]) for e in first_bloods if e.get("position"))
    players = []
    for player in sorted({e.get("player") for e in scoped if e.get("player")}):
        p_kills = [e for e in op_kills if e["player"] == player]
        p_rounds = [e for e in op_rounds if player in e["players"]]
        if p_kills or p_rounds:
            players.append({"player": player, "agent": next((e.get("agent") for e in scoped if e.get("player") == player and e.get("agent")), "Unknown"),
                            "op_rounds": len(p_rounds), "op_kills": len(p_kills),
                            "first_bloods": sum(e["player"] == player for e in first_bloods)})
    wins = sum(r["winner"] == team for r in timeline)
    completed = sum(r["winner"] is not None for r in timeline)
    retake_delays = [r["delay"] for r in retakes]
    return {
        "map": map_name, "team": team, "matches": len({e["match_id"] for e in scoped}), "rounds": len(active_rounds),
        "events": len(events), "completed_rounds": completed, "win_rate": ratio(wins, completed),
        "utility": {"total": len(casts), "counts": {u: sum(e["utility"] == u for e in casts) for u in UTILITY_TYPES},
                    "heatmaps": {u: heatmap([e for e in casts if e["utility"] == u]) for u in UTILITY_TYPES},
                    "flash_casts": len(flashes), "observable_flashes": len(observable_flashes),
                    "converted_flashes": len(converted), "flash_conversion": ratio(len(converted), len(observable_flashes)),
                    "flash_evidence": converted, "lineups": lineups,
                    "retake_count": len(retakes), "retake_median": round(float(np.median(retake_delays)), 1) if retakes else None,
                    "retake_p75": round(float(np.percentile(retake_delays, 75)), 1) if retakes else None, "retakes": retakes},
        "operator": {"kills": len(op_kills), "first_bloods": len(first_bloods),
                     "first_blood_rate": ratio(equipped_first_bloods, len(op_rounds)), "equipped_first_bloods": equipped_first_bloods, "op_rounds": len(op_rounds),
                     "economy_rounds": len(observed_economy), "presence_rate": ratio(sum(bool(e["operators"]) for e in observed_economy), len(observed_economy)),
                     "purchases": sum(e["purchases"] for e in economy), "low_buy_op_rounds": sum(e["low_buy"] for e in op_rounds),
                     "aggressive": aggressive, "passive": len(known_peeks) - aggressive, "known_peeks": len(known_peeks),
                     "aggression_rate": ratio(aggressive, len(known_peeks)), "sightlines": sightlines,
                     "preferences": [{"callout": k, "count": v} for k, v in preferences.most_common()],
                     "players": sorted(players, key=lambda p: p["op_kills"], reverse=True), "economy": economy},
        "round_timeline": timeline,
        "source": sorted({e.get("source", "imported") for e in scoped}),
        "definitions": {"flash_conversion": "Casts with an affected-player observation followed by a teammate kill of that enemy within 5s / all casts with affected observations. This is temporal association, not causal attribution.",
                        "retake": "Seconds from plant to first explicit opposing-team retake event. Missing markers are excluded.",
                        "aggression": "Explicit aggressive/passive tags on OP kills with known tags. This is a kill-only tendency, not all peeks.",
                        "lineup": "Observed post-plant attacking molly cast, with cast origin and impact. Schematic, not a reproducible in-game aim guide.",
                        "presence": "Rounds with at least one OP loadout / rounds with equipment-value observations. Buy flag distinguishes purchased vs held.",
                        "first_blood": "Earliest kill in a match-round, by event time then ID; OP first-blood rate denominator is OP-equipped rounds."},
    }
