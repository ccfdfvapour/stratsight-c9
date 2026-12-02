# Analytical definitions

All analysis is scoped by map, team, and optional match ID. Match + round form the grouping key, so round 5 of two matches never merges. The top cards, overlays and scouting cards use the same scoped API result.

| Metric | Calculation | Missing data / limits |
|---|---|---|
| Utility casts | Count of selected team's `utility` events, grouped by smoke/flash/recon/molly | Cast count can exceed spatially observed impacts |
| Heatmap | NumPy 20×20 impact histogram, 3×3 binomial smoothing, normalized by each layer's peak | No impact → no heatmap contribution. Cell `count` retains raw observations; intensity is not a probability or cross-layer comparison |
| Flash conversion | Flashes with an affected enemy killed by a **teammate**, within 0–5s, in the same match-round / flashes with affected-player observations | Each cast converts at most once. Temporal association, not causal assist credit. Missing effects excluded, denominator displayed |
| Post-plant lineup | Attacking molly cast at/after plant with observed origin and impact | Plotted arc is a visual connector, not a projectile trajectory or reproducible aim lineup |
| Retake response | First explicit opposing-team retake marker after plant; median and 75th percentile delay | Excludes no-plant rounds and missing/pre-plant markers; not time to defuse or a success rate |
| OP presence | Equipment-observed rounds with ≥1 Operator loadout / equipment-observed rounds | Latest economy snapshot per player; unknown equipment value excluded from presence denominator |
| OP rounds | Rounds with ≥1 Operator loadout | Can include rounds lacking team equipment values; separate from observed economy denominator |
| OP purchases | Sum of latest per-player OP snapshots carrying `purchased=true` | A collector must carry round purchase provenance onto later snapshots. Held weapons do not count as purchases |
| Low-buy OP rounds | OP rounds with observed team median equipment <2,500cr | Median uses only players with observed equipment; partial rosters may bias it |
| OP first blood | Earliest kill in the complete match-round is by selected team with an Operator | Kill-only streams may miss the true first kill. Ties break by ID. First-blood rate uses only OP-equipped rounds for numerator and denominator; raw first-blood count may additionally include rounds missing loadout telemetry |
| Sightline preference | Nearest original schematic callout/site to observed OP first-blood origin | Missing positions excluded from preferences; unknown victim positions exclude vector, not the kill count |
| Aggressive/passive tendency | Aggressive tags / all known peek tags on OP **kills** | No inference from movement. This is kill-only selection, not all attempts or all peeks |
| Round win rate | Selected team's completed-round wins / completed rounds with team participation | Partial unknown endings excluded |

The deterministic scout selects counterplay templates from observed sightline, aggression, flash, economy and retake patterns. It includes counts and event IDs where available. Suggestions are rehearsal hypotheses to verify, not predicted win probabilities. Optional OpenAI narration only receives those summary cards and interpretation limits; the numerical evidence remains authoritative.

KPI sparklines are small illustrations of the displayed category/sample values (utility category counts, flash sample counts, sightline counts, first retake delays), **not time trends or improvements over a previous period**. No fabricated trend percentage is displayed.
