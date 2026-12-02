# StratSight VAL

**Read their patterns. Find your opening. Build the counter.**

A self-contained VALORANT scouting workbench for the Cloud9 × JetBrains Hackathon. FastAPI + NumPy turn match events into tactical evidence; a React + TypeScript dashboard lets coaches inspect utility placements, Operator tendencies, round setups and a downloadable pre-match plan.

![StratSight VAL tactical overview](docs/images/dashboard.png)

## Run locally

Requires Python **3.10+** and Node **20.19+ or 22.12+** with npm. No database server, cloud account, API key, external map tiles, fonts, or licensed match feed is required. Install dependencies once; the default demo then runs offline. All project files, fixtures, SQLite state and the virtual environment live in this workspace.

**Windows PowerShell**, from the repository root, no elevation required:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

```powershell
.\.venv\Scripts\python.exe run.py
```

Open **http://127.0.0.1:8077**. This single process serves the compiled dashboard and API. API explorer: **http://127.0.0.1:8077/docs**. Stop with Ctrl+C. If the port is occupied, `run.py --port 8078` serves both on the new origin. Setup builds the frontend; after UI edits, rebuild it or use Vite development mode.

For macOS/Linux, run each command from the indicated directory:

```bash
python3 -m venv .venv
```

```bash
.venv/bin/python -m pip install -r backend/requirements-lock.txt
```

In `frontend`:

```bash
npm ci
```

```bash
npm run build
```

From the repository root:

```bash
.venv/bin/python run.py
```

### Development / hot reload

Terminal 1, root (PowerShell):

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8077 --reload
```

Terminal 2, `frontend`:

```powershell
npm run dev
```

Open **http://127.0.0.1:5179**. Vite proxies `/api` to 8077. The fixed development port fails clearly if occupied. In a different environment, change both proxy target and backend port together. CORS is limited to localhost/127.0.0.1 on 5179. The service binds loopback and is intended for a trusted local workstation, not public multi-user deployment.

## What is built

- **Utility lab:** independently toggle smoke, flash, recon and molly heatmaps; observed post-plant origin/impact arcs; entry-flash follow-up conversion with visible denominator; median/p75 defensive retake timing.
- **Operator dossier:** equipment presence, purchased vs held OPs, low-buy support patterns, per-player profiles, first-blood callout preferences, kill-side aggressive/passive tags, and clickable sightline vectors.
- **Tactical overview:** original Ascent/Haven/Bind SVG schematics, labeled sites and callouts, zoom/pan/reset, multi-match filters and team selection.
- **Round replay:** choose match/round, scrub observed events, play/pause at 1×/2×/4×/8×, see player positions, deaths, utility impacts, spike plants and event feed. Scouting event links position the replay at their evidence.
- **Coach brief:** deterministic, evidence-linked counter-strats with sample/provenance notes; downloadable Markdown; optional BYOK AI narration with safe fallback.
- **Import:** UTF-8 JSON/JSONL files; canonical and enriched GRID-compatible actor/action/target transactions; strict schema/coordinates, batch atomicity, duplicate/conflict accounting and SQLite persistence.
- **JetBrains:** shared PyCharm and WebStorm configurations, compound full-stack run, HTTP Client examples and Junie project guidelines.

## Built-in data and honesty

`backend/data/{ascent,haven,bind}.jsonl` contains **nine deterministic synthetic pro-style scrims** between fictional NOVA and C9 rosters. These are not real Cloud9 players, competitive results, official GRID exports, or predictions. Matches have ten player loadouts, pistol/eco/rifle/Operator rounds, side swaps, first-blood and follow-up fights, utility placements, plants, post-plant denial, retake markers, and valid first-to-13/win-by-two scores (alternating sides in overtime). Regenerate with `python -m backend.demo` from an activated environment; the seed is `9009`.

The maps are original schematic drawings using normalized coordinates, not official navigation/collision meshes. Post-plant arcs are observed origin/impact connections, not exact aim/throw instructions. Replays show discrete telemetry; utility display lifetimes are illustrative. Flash conversion is a temporal association, and peek statistics describe tagged **kills**, not all peeks. Missing measurements stay null or are excluded from the relevant denominator. See [METRICS.md](docs/METRICS.md) for every calculation and limitation.

The [GRID adapter guide](docs/INGESTION.md) documents the supported subset and enrichment required for raw exports. Native full `type` and short `action` combinations are supported, but arbitrary GRID state-delta reconstruction and automatic world-coordinate calibration are outside this local prototype's scope. No universal raw-feed compatibility is claimed. The importer includes [canonical](examples/canonical.jsonl) and [GRID-style](examples/grid_transaction.json) fixtures you can import from the UI.

The database is `backend/data/stratsight.sqlite` (gitignored). Startup loads the checked-in demo corpus idempotently, preserving imports. Optional `STRATSIGHT_DB` selects a different local SQLite path; use a path inside the workspace to keep the project self-contained. Tests use temporary databases. Fixture JSONL files are the source of truth, not a prebuilt database.

## Optional BYOK scouting narration

Open **LLM settings** in the left rail, enter an OpenAI API key and a model available to your account, then select **Coach brief → Generate AI narration**. The configurable default is `gpt-4.1-mini`. The key stays in React memory, is sent only on explicit narration generation, is forwarded by the backend to the fixed `https://api.openai.com/v1/responses` endpoint, and is never stored in SQLite, localStorage or source. Validation errors omit input values to avoid echoing credentials. Clear the key or reload the page to remove it from UI memory.

Only summary analytical cards/provenance are sent to the provider; `store: false` is requested. Provider billing and data handling apply. Timeout, authentication failure, malformed output or an empty response retain the deterministic brief and show a fallback message. No paid calls are made by tests. Live key-backed generation needs your own key; mocked success and failure paths are covered. Implementation follows the [official OpenAI Responses API reference](https://developers.openai.com/api/reference/resources/responses/methods/create).

## JetBrains workflow

1. Open the repository root in **PyCharm**. Set the project interpreter to `.venv/Scripts/python.exe` (Windows) or `.venv/bin/python` (Unix). Shared configs inherit this interpreter; no machine-specific absolute SDK path is committed.
2. Open the same root in **WebStorm**, or use PyCharm with its JavaScript/TypeScript support enabled. Select the local Node interpreter and install `frontend/package-lock.json` with `npm ci`.
3. Run **Backend · FastAPI** and **Frontend · Vite**. In an IDE supporting both configuration types, **StratSight · full stack** starts both. Separate IDEs can run their respective configs.
4. Use **Backend · pytest**, **Frontend · production build**, and [backend/api.http](backend/api.http) for reviewable verification. HTTP Client requests work when supported by your installed IDE edition/plugins.
5. Junie project context is in [.junie/guidelines.md](.junie/guidelines.md). Example task: “Read docs/METRICS.md, extend the collector mapping for an observed ability type, add a boundary-case regression test, and run pytest plus the frontend build.” Review its diff and rerun the shared configurations. This documents a reproducible workflow; it does not claim an IDE/Junie session was executed during delivery.

## Validation

Root, PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

In `frontend`:

```powershell
npm run build
```

Use the project virtual environment rather than a global Anaconda environment that may auto-load unrelated pytest plugins. Python dependency resolution is captured in `backend/requirements-lock.txt`; direct dependency ranges remain in `backend/requirements.txt`. npm uses its checked-in lockfile.

The suite checks exact metric denominators, impact/caster separation, missing-data behavior, cross-match isolation, valid coordinates, real first-blood ordering, post-plant/retake boundaries, duplicate imports, transactional rollbacks, map integrity, persistence, concurrent reads, replay, synthetic roster consistency, download provenance, local CORS, credential redaction, and mocked BYOK success/failure/no-key behavior. Browser validation is recorded in [docs/QA.md](docs/QA.md). See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for the presentation path.

## API and layout

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Engine health and stored event count |
| `GET /api/maps` | Schematics' site/callout coordinates |
| `GET /api/matches?map=Ascent` | Matches, scores, rounds, sources |
| `GET /api/analysis?map=Ascent&team=NOVA&match_id=...` | Scoped utility/OP analytics, evidence and definitions |
| `GET /api/replay/{match_id}/{round_number}` | Ordered event observations |
| `POST /api/ingest` | Atomic raw JSON/JSONL upload |
| `POST /api/scout` | Deterministic plan with optional `api_key`/`model` narration |
| `GET /api/brief?map=Ascent&team=NOVA` | Downloadable pre-match Markdown brief |

```text
backend/            Models, ingestion, SQLite, NumPy analytics, scouting, API
  data/             Checked-in synthetic JSONL; generated SQLite is ignored
  tests/            Isolated pytest regression suite
frontend/           React / TS / Vite / Tailwind app and original SVG maps
examples/           Canonical and GRID-compatible synthetic import examples
.idea/              Shared PyCharm / WebStorm run configurations
.junie/             Development context for Junie
docs/               Ingestion contract, metric definitions, QA evidence
scripts/setup.ps1   Workspace-local Windows setup
run.py              Single-origin local dashboard/API launcher
```

MIT licensed. VALORANT, Cloud9, GRID and JetBrains names belong to their respective owners. No official assets or licensed match data are redistributed.
