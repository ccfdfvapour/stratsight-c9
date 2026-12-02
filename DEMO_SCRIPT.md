# StratSight VAL — 4-minute coach demo

Before recording: run the setup in README, then `.\.venv\Scripts\python.exe run.py`. Open http://127.0.0.1:8077 at a desktop viewport. Keep the Ascent / NOVA / All 3 matches defaults. No API key is needed. Open PyCharm/WebStorm beside the browser if showing the development workflow.

## 0:00–0:30 · The coaching problem

“Before the first round, a coach needs three answers: where do they spend utility, where does their Operator find the opening, and what should we change? StratSight turns match events into a plan you can inspect.”

Point to the synthetic scrim badge. “These nine built-in matches and all player identities are fictional. Everything here works offline. The same engine accepts your enriched GRID-compatible exports.”

## 0:30–1:15 · Read the tactical picture

On Ascent, point to Utility casts, Flash conversion, OP first bloods and Retake response. Read the **live displayed values**, not a memorized number. Show each visible denominator.

Toggle Smoke off/on, then Flash and Molly. Toggle OP lines and Lineups. Zoom, drag the map, and reset it. Click an OP vector to show its player/round/callout. “The maps are original schematics, heat is normalized per layer, and lineup arcs connect observed cast and impact locations.”

Switch to Haven to reveal three sites and its distinct callouts; switch to Bind to show Showers, Hookah and the teleporter callout. Return to Ascent. Choose a single match and show that cards/overlays recompute; restore All 3 matches.

## 1:15–1:55 · Review the setup

Click Round 5, press Play, choose 4× or 8×, pause, then scrub around the first kill and plant. “These are discrete observations. We don't invent player routes. Utility display durations are illustrative.”

Show the event feed, next/previous round, and return to heatmap view. Open Utility lab: show the utility distribution, lineup notebook, and retake median/p75 with sample count. Click a lineup row to jump into its replay evidence.

## 1:55–2:35 · Scout the Operator

Open Operator dossier. Point to the primary OP profile and kill-side peek split. “Aggression is based on explicit tags on kills, not every attempted peek.” Show first-blood angles and scroll to the economy bars.

“Carrying an OP and buying one are different. We count both and look at the surrounding team's equipment.” Click an economy bar to inspect that round; toggle to C9 to show opponent/team scope is real. Return to NOVA.

## 2:35–3:15 · Make the next call

Open Coach brief. Read the top recommendation and its sample evidence. Click Review event evidence to jump to the observed round/time, then return to the brief. Download the coach brief and open its Markdown: title, scope, provenance, counterplay, sample counts and event IDs travel together.

Optional: open LLM settings to explain BYOK. With your own available model/key, explicitly generate AI narration. Without a key, refresh the deterministic plan. “AI adds narration; the analytical evidence stays intact. Provider errors fall back to this same plan.” Do not paste a real key in a recording or make a paid request just for the demo.

## 3:15–3:45 · Bring your own tape

Import `examples/grid_transaction.json`. Show the insertion summary and find its match in Match library. Load it and see the scoped OP/flash/retake observations. Import it again: duplicates are reported without inflation. `examples/canonical.jsonl` demonstrates the other accepted format.

“GRID transactions are supported through a documented adapter. Your export must provide round context and calibrated coordinates; we don't claim to reconstruct every vendor state delta.”

## 3:45–4:00 · Developer handoff

Show `.idea/runConfigurations`, `backend/api.http`, `.junie/guidelines.md`, and the passing pytest/build outputs. “One local service, a transparent data contract, reproducible fixtures and a testable coaching workflow.”

Close on the tactical overview and its pre-match recommendation. No slide, metric, or narration should imply these synthetic scrims reflect a real Cloud9 roster.
