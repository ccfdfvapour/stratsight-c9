"""Reproducible, entirely synthetic pro-style scrims. No real player statistics."""
import json
import random
from pathlib import Path
from .maps import MAPS
from .models import Event

DATA_DIR = Path(__file__).parent / "data"
ROSTERS = {
    "NOVA": [("Kestrel", "Jett"), ("Sable", "Omen"), ("Pulse", "Sova"), ("Flint", "KAY/O"), ("Anchor", "Killjoy")],
    "C9": [("Zephyr", "Jett"), ("Cinder", "Omen"), ("Beacon", "Sova"), ("Echo", "KAY/O"), ("Bastion", "Killjoy")],
}


def generate_demo() -> list[Event]:
    rng = random.Random(9009)
    output = []
    for map_index, (map_name, geometry) in enumerate(MAPS.items()):
        for game in range(3):
            match_id = f"demo-{map_name.lower()}-{game + 1:02d}"
            scores = [0, 0]
            round_number = 0
            previous_op_survivors = set()
            while max(scores) < 13 or abs(scores[0] - scores[1]) < 2:
                round_number += 1
                round_events = []
                first_half = round_number <= 12 if round_number <= 24 else round_number % 2 == 1
                attack = "NOVA" if first_half == (game != 1) else "C9"
                defense = "C9" if attack == "NOVA" else "NOVA"
                site = list(geometry["sites"])[(round_number + game) % len(geometry["sites"])]
                site_point = geometry["sites"][site]

                def jitter(point, amount=22):
                    return [round(min(960, max(40, x + rng.gauss(0, amount))), 1) for x in point]

                def emit(kind, time, **details):
                    round_events.append(Event(id=f"{match_id}-r{round_number:02d}-e{len(round_events):03d}",
                                              match_id=match_id, map=map_name, round=round_number,
                                              time=round(time, 1), type=kind, source="synthetic-demo-v1", **details))

                emit("round_start", 0, team=attack, side="attack")
                pistol = round_number in (1, 13)
                eco = round_number in (2, 7, 14, 19) or (game == 2 and round_number == 5)
                op_carrier = None
                for team, roster in ROSTERS.items():
                    for player_index, (player, agent) in enumerate(roster):
                        op = player_index == 0 and not pistol and not eco and (round_number + game + (team == "C9")) % 4 != 0
                        weapon = "Operator" if op else "Ghost" if pistol else "Sheriff" if eco else "Vandal"
                        spent = 4700 if op else 500 if pistol else 800 if eco else 2900
                        purchased = not op or player not in previous_op_survivors or round_number % 3 != 0
                        emit("economy", 0, team=team, player=player, agent=agent, side="attack" if team == attack else "defense",
                             credits=min(9000, spent + rng.randint(200, 3200)), spent=spent if purchased else 0,
                             equipment_value=spent + (400 if pistol else 1400), weapon=weapon, purchased=purchased)
                        if op and team == "NOVA":
                            op_carrier = player
                entry_callout = {"Ascent": "A Main" if site == "A" else "B Main",
                                 "Haven": "A Long" if site == "A" else "C Long" if site == "C" else "Mid Window",
                                 "Bind": "A Short" if site == "A" else "B Long"}[map_name]
                entry = geometry["callouts"][entry_callout]
                for team, roster in ROSTERS.items():
                    side = "attack" if team == attack else "defense"
                    for i, (player, agent) in enumerate(roster):
                        point = jitter(entry if side == "attack" else site_point, 40)
                        emit("position", 2, team=team, player=player, agent=agent, side=side, position=point)
                    for utility_index, utility in enumerate(("smoke", "smoke", "recon", "flash", "molly")):
                        player, agent = roster[{"smoke": 1, "recon": 2, "flash": 3, "molly": 4}[utility]]
                        moment = (9, 13, 16, 21, 36)[utility_index] + rng.uniform(-2, 2)
                        impact = jitter(site_point if utility != "flash" else entry, 38)
                        emit("utility", moment, team=team, player=player, agent=agent, side=side,
                             utility=utility, ability={"smoke": "Dark Cover", "flash": "FLASH/drive", "recon": "Recon Bolt", "molly": "Nanoswarm"}[utility],
                             position=jitter(entry if side == "attack" else site_point), target_position=impact,
                             affected=[ROSTERS[defense if team == attack else attack][1][0]] if utility == "flash" else [])
                # A portion of entry flashes convert; all kills maintain a consistent alive roster.
                alive = {team: [p for p, _ in roster] for team, roster in ROSTERS.items()}
                first_team = "NOVA" if rng.random() < 0.59 else "C9"
                first_victim_team = "C9" if first_team == "NOVA" else "NOVA"
                killer = ROSTERS[first_team][0][0]
                victim = ROSTERS[first_victim_team][1][0]
                alive[first_victim_team].remove(victim)
                first_op = next(e.weapon for e in round_events if e.type == "economy" and e.player == killer)
                aggressive = first_team == attack or rng.random() < 0.28
                emit("kill", 23.5 if round_number % 3 != 0 else 31, team=first_team, player=killer,
                     agent="Jett", side="attack" if first_team == attack else "defense", victim=victim,
                     victim_team=first_victim_team, weapon=first_op, position=jitter(entry if aggressive else site_point),
                     target_position=jitter(site_point if aggressive else entry), peek="aggressive" if aggressive else "passive")
                for k in range(rng.randint(2, 4)):
                    team = rng.choice(["NOVA", "C9"])
                    enemy = "C9" if team == "NOVA" else "NOVA"
                    if len(alive[enemy]) <= 1 or not alive[team]:
                        continue
                    player = rng.choice(alive[team])
                    victim = rng.choice(alive[enemy])
                    alive[enemy].remove(victim)
                    weapon = next(e.weapon for e in round_events if e.type == "economy" and e.player == player)
                    emit("kill", 33 + k * 6, team=team, player=player, victim=victim, victim_team=enemy,
                         side="attack" if team == attack else "defense", weapon=weapon,
                         position=jitter(site_point, 75), target_position=jitter(entry, 60), peek=rng.choice(["aggressive", "passive"]))
                planted = rng.random() < 0.78
                if planted:
                    plant_time = 57 + rng.uniform(-5, 7)
                    emit("plant", plant_time, team=attack, player=alive[attack][0], side="attack", site=site, position=jitter(site_point, 12))
                    delay = rng.uniform(10, 25) + (4 if map_index == 1 else 0)
                    emit("retake", plant_time + delay, team=defense, side="defense", site=site)
                    if round_number % 4 != 0:
                        player = ROSTERS[attack][4][0]
                        if player in alive[attack]:
                            emit("utility", plant_time + 13, team=attack, player=player, side="attack", utility="molly",
                                 ability="Nanoswarm", position=jitter(entry, 18), target_position=jitter(site_point, 10), site=site)
                winner = "NOVA" if rng.random() < (0.57 if game != 2 else 0.43) else "C9"
                scores[0 if winner == "NOVA" else 1] += 1
                emit("round_end", 100 if planted else 65, winner=winner)
                deaths = {e.victim: e.time for e in round_events if e.type == "kill"}
                # A scheduled cast is cancelled if that player died before it.
                output.extend(e for e in round_events if e.type != "utility" or e.time < deaths.get(e.player, float("inf")))
                previous_op_survivors = {e.player for e in round_events if e.type == "economy" and e.weapon == "Operator" and e.player not in deaths}
    return output


def ensure_demo_files():
    DATA_DIR.mkdir(exist_ok=True)
    events = generate_demo()
    for map_name in MAPS:
        path = DATA_DIR / f"{map_name.lower()}.jsonl"
        path.write_text("\n".join(e.model_dump_json(exclude_none=True) for e in events if e.map == map_name) + "\n", encoding="utf-8")
    return events


if __name__ == "__main__":
    events = ensure_demo_files()
    print(json.dumps({"events": len(events), "maps": list(MAPS), "source": "synthetic-demo-v1"}))
