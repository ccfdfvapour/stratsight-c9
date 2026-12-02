# Validation record

Verified locally on Windows, Python 3.10.9 and Node 24.20.0. All generated validation artifacts remain in this workspace. The global Python environment contained an unrelated xonsh pytest plugin; validation uses the project `.venv` to avoid that plugin. Existing services on ports 8000/5173 were left untouched; StratSight uses 8077/5179.

## Automated checks

- `.venv/Scripts/python.exe -m pytest -q -W error` — **73 passed**, zero warnings/errors.
- `.venv/Scripts/python.exe -m pip check` — no broken requirements.
- `npm ci --no-fund` in `frontend` — clean lockfile installation, zero reported vulnerabilities. The esbuild install script is explicitly approved in package.json for its locked version.
- `npm run build` — TypeScript strict/no-unused checks and Vite production bundle pass, zero errors/warnings. No external fonts or image downloads.
- `npm audit --audit-level=high` — zero reported vulnerabilities across production/development dependencies at validation time.
- Shared JetBrains XML is parsed for well-formedness. IDE execution itself was not automated; interpreter selection is documented in README.

The final built-in corpus has **7,407 events, 197 rounds, nine matches**, including a 28-round Bind overtime game. Fixture generation is deterministic; dead players cannot cast utility or plant, kills respect alive rosters, and held Operators require a surviving prior-round OP loadout. Startup preserves imports and deduplicates fixtures across restarts.

## Headed Chromium interaction checks

Using the Playwright CLI against the actual FastAPI-served production build:

| Flow | Observed result |
|---|---|
| Initial load | Map, match scope, four metrics, Operator profile, heatmap and coach read populated from API |
| Maps | Ascent and Haven scopes recompute; Haven has A/B/C sites; Bind has distinct Hookah/Showers/teleporter callouts |
| Heat layers | Smoke/flash/recon/molly toggles change pressed state and drawn layers independently; sightline/lineup toggles work |
| Map controls | Zoom and reset transform the SVG view; vector selection shows event details |
| Replay | Round selection, playback at 8× and keyboard range scrubbing update time/visible observations; playback advanced to 14s on inspection |
| Partial import | An import containing only round 5 selects R5 automatically without requesting an absent R1; gap-safe previous/next controls |
| Evidence links | Flash evidence opens replay at 18s and displays the observed flash event; OP/retake/lineup records retain match/round IDs |
| Operator tab | Bind renders 70 round economy bars and its Operator profile; team switch to C9 changes the observed primary player to Zephyr |
| Utility lab | Distribution, observed lineup notebook and retake median/p75 are populated |
| Coach brief | Deterministic analytical cards include counts, event references and sample caveats |
| Download | Browser downloads `stratsight-haven-scouting-brief.md`; content contains provenance, recommendations, event IDs and interpretation limits |
| Import | `examples/grid_transaction.json` adds seven events; reimport adds zero with seven duplicates, without sample inflation |
| BYOK settings | Password input; fake-key entry leaves localStorage/sessionStorage empty; clear removes it. No live paid request was made |
| Desktop | Inspected at 1440×1180 and 1440×1440; readable map/card layout with replay controls below map |
| Mobile | Inspected at 390×844; document width 385px, no page overflow; tab strip scrolls internally; cards stack |
| Console | Final production-page check reports **0 errors and 0 warnings** |

The seven-event QA import was removed from the newly generated local demo database after testing, leaving the original nine-match default sample. All real import testing in pytest uses disposable temporary databases.

Artifacts (local, gitignored): [desktop](../output/playwright/desktop-final.png), [mobile](../output/playwright/mobile.png), [replay](../output/playwright/replay.png). A shareable dashboard screenshot is also checked in at [images/dashboard.png](images/dashboard.png).

## Scope of verification

BYOK HTTP success, timeout, authorization failure, empty output and malformed output are tested with mocked provider responses. Live OpenAI account/model access was not exercised. The GRID adapter is verified against the documented enriched actor/action/target fixture, including native full event type plus short action, not a licensed production export. The drawings are simplified schematics, and replay does not establish official in-game movement or projectile trajectories.
