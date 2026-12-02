# StratSight VAL development context

This project is a local FastAPI / NumPy / SQLite analytics service and a React / TypeScript / Vite / Tailwind dashboard. Read SPEC.md and docs/INGESTION.md before changing the event contract.

- Keep all data, development environments and output in this workspace.
- Demo scrims and rosters are synthetic. Never relabel them as official GRID or real player statistics.
- Preserve match/round boundaries, IDs and the [0, 1000] coordinate contract.
- Every displayed metric must have an explicit denominator and a missing-data rule.
- Unknown measurements are null, not fabricated zeros. Counter-strats are hypotheses, not causal claims.
- Do not log or persist BYOK credentials. Tests must use HTTP mocks; do not make paid API requests.
- Use the project virtual environment. Run `python -m pytest -q` at the repository root and `npm run build` in frontend after relevant changes.
- The authoritative run configurations are in .idea/runConfigurations. Do not commit workspace.xml or local SDK paths.
- Keep regression tests focused on analytics, import integrity, credential handling and user-visible behavior.
