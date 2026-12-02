# Competition: Cloud9 x JetBrains Hackathon ($25,000 Prize Pool, Deadline: Jan 2027)
URL: https://cloud9.devpost.com/
Category 1 (VAL/GC — $6,000 Cash + JetBrains All Products): VALORANT Tactical Scouting — Utility Placement & Operator Profiler (with optional GRID esports data schema support).

## Product Blueprint: StratSight VAL — VALORANT Tactical Scouting, Utility Heatmap & Operator Profiler
1. **Esports Analytics Engine (`backend/` — Python FastAPI + NumPy/SQLite)**:
   - Supports ingesting GRID-compatible VALORANT match JSONL/JSON event streams (rounds, kills, ability/utility casts, coordinates, economy, operator buys) + ships with rich, realistic multi-map pro-style match datasets (Ascent, Haven, Bind) out of the box;
   - **Utility Placement Analyzer**: Computes smoke/flash/recon/molly heatmaps, post-plant lineups, entry-flash assist conversion rates, and defensive retake timing;
   - **Operator Profiler**: Detects OP economy patterns, first-blood sightline preferences, aggressive vs passive peek tendencies, and counter-strat recommendations (with BYOK LLM scouting report generator + deterministic analytical scouting engine).
2. **Interactive 2D Tactical Map & Coach Dashboard (`frontend/` — React + TS + Vite + Tailwind)**:
   - Crisp tactical esports UI with interactive 2D SVG/Canvas map overlays (Ascent/Haven/Bind callouts), toggleable utility heatmaps, Operator sightline vectors, round-by-round replay scrubber, and downloadable Pre-Match Coach Scouting Brief.
3. **JetBrains Workflow Integration**: Clean `.idea/` / PyCharm + WebStorm run configurations & documentation showing JetBrains IDE + Junie workflow, full `pytest` + `npm run build` PASSING, `README.md`, `DEMO_SCRIPT.md`, MIT `LICENSE`.
