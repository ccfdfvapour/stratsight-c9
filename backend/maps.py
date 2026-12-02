"""Original schematic map coordinates. Not official geometry or lineup instructions."""

MAPS = {
    "Ascent": {
        "sites": {"A": [740, 260], "B": [240, 270]},
        "callouts": {"A Main": [790, 470], "A Heaven": [750, 150], "Tree": [610, 290],
                     "Mid": [480, 410], "Market": [350, 330], "B Main": [190, 470],
                     "Boathouse": [210, 170], "CT Spawn": [490, 100], "T Spawn": [520, 730]},
    },
    "Haven": {
        "sites": {"A": [790, 240], "B": [500, 250], "C": [190, 260]},
        "callouts": {"A Long": [830, 500], "A Short": [680, 420], "Garage": [355, 415],
                     "C Long": [155, 525], "Mid Window": [510, 510], "C Link": [320, 230],
                     "A Heaven": [800, 120], "CT Spawn": [500, 95], "T Spawn": [500, 740]},
    },
    "Bind": {
        "sites": {"A": [745, 270], "B": [240, 255]},
        "callouts": {"Showers": [870, 450], "A Short": [645, 475], "Lamps": [650, 260],
                     "Hookah": [365, 410], "B Long": [155, 510], "Elbow": [160, 160],
                     "Teleporter": [485, 415], "CT Spawn": [490, 100], "T Spawn": [490, 730]},
    },
}


def nearest_callout(map_name: str, point: list[float] | None) -> str:
    if point is None:
        return "Unknown"
    locations = {**MAPS[map_name]["callouts"], **{f"{s} Site": p for s, p in MAPS[map_name]["sites"].items()}}
    return min(locations, key=lambda name: sum((a - b) ** 2 for a, b in zip(point, locations[name])))
