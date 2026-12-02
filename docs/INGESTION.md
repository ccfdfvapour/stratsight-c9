# Event contract and GRID adapter

StratSight accepts UTF-8 JSON, a JSON array, a JSON object containing `events`, or JSONL transactions/events. Submit **raw file bytes**, not multipart form data, to `POST /api/ingest`. The dashboard's Import match button does this automatically. Limits: 12 MiB, 60,000 flattened events per request. No compressed archives or external downloads are opened.

## Canonical fields

Every event requires `id`, `match_id`, `map` (`Ascent`, `Haven`, `Bind`), `round` (1–100), `time` (elapsed **seconds since round start**, 0–600), and `type`.

| Type | Required detail fields | Optional analytical detail |
|---|---|---|
| `round_start` | none | `team`, `side` |
| `round_end` | `winner` | `team` |
| `economy` | `team`, `player`, `weapon`, `credits` | `spent`, `equipment_value`, `purchased`, `agent`, `side` |
| `utility` | `team`, `player`, `utility`, `position` | `target_position`, `ability`, `affected`, `side` |
| `kill` | `team`, `player`, `victim`, `victim_team`, `weapon` | `position`, `target_position`, `peek`, `side` |
| `plant` | `team`, `site`, `position` | `player`, `side` |
| `retake` | `team` | `site`, `side` |
| `position` | none | `team`, `player`, `position`, `agent`, `side` |

`utility` categories: `smoke`, `flash`, `recon`, `molly`. `peek`: explicit `aggressive` or `passive` annotation, never inferred from sparse coordinates. `side`: `attack` or `defense`. `source` defaults to `imported`; use a stable, honest provenance label. See [canonical.jsonl](../examples/canonical.jsonl) for an importable example and `/docs` for the Pydantic schema.

### Coordinates and semantics

All points are `[x, y]`, finite numbers in **[0, 1000]**, x increasing right and y down. The backend does **not** silently clamp, rotate, flip or reorder imported coordinates. Use your own calibrated world-to-schematic transform for the map/version you collected. The schematics are original simplified illustrations, not official collision meshes. Do not use these coordinates as in-game aim instructions.

- `position`: actor/caster position; for a plant, the spike position.
- `target_position`: utility impact position or kill victim position.
- Utility casts without impact coordinates still count as casts, but are **excluded** from heatmaps and lineup vectors. No impact is invented from the caster's position.
- `affected`: observed affected enemy player names or IDs, using exactly the same identifier namespace as `victim` on kills. An empty/missing list means no affected-player observation; it is excluded from the flash conversion denominator.
- Economy `credits` means pre-buy available credits. `equipment_value` is the observed total loadout value. `purchased=true` means an actual purchase, rather than a carried/recovered weapon. Missing `purchased` is false and cannot establish a buy.
- A `retake` is an explicit collector/analyst marker for the defending team beginning the site retake. The importer does not invent one from a post-plant kill.
- Replays use discrete recorded positions. They do not interpolate paths through walls. Utility display lifetimes (15s smoke, 5s other categories) are illustrative, not ability-specific measurements.

## Enriched GRID-compatible transactions

GRID's event downloads use transactions containing `events`, with actor, action, target and state information. This adapter accepts the native full event `type` (preferred), or the full event name in `action`; it also accepts `action: {"type": "..."}`. Short native actions such as `killed` are understood when the full `type` is present.

| GRID event type | Canonical type |
|---|---|
| `player-killed-player` | `kill` |
| `player-used-ability` | `utility` |
| `player-purchased-item` | `economy` |
| `team-started-round` | `round_start` |
| `team-won-round` | `round_end` |
| `player-planted-spike` | `plant` |
| `team-started-retake` | `retake` (collector enrichment) |
| `player-moved` | `position` (collector enrichment) |

The transaction can supply `match_id`, `map`, `round`, `time`, and `source`; each nested event can override those context fields. Event `id` is always explicit. Identity comes from `actor.name`/`actor.id` and `actor.team`, or native `actor.state.name` and `actor.state.teamId`; target identity uses the same rules. Normalized actor/target `position` arrays are accepted. `details` supplies canonical fields such as weapon, utility category, normalized impact coordinates, affected players and economy observations. Details may also carry the canonical scope for an event when not available on its transaction.

```json
{
  "match_id": "grid-series123-game1",
  "map": "Ascent", "round": 5, "time": 21,
  "source": "your-licensed-grid-export",
  "events": [{
    "id": "event-uuid", "type": "player-killed-player", "action": "killed",
    "actor": {"id":"p1", "state":{"name":"Kestrel","teamId":"NOVA"}},
    "target": {"id":"p2", "state":{"name":"Echo","teamId":"C9"}},
    "details": {
      "weapon":"Operator", "peek":"passive",
      "position":[740,260], "target_position":[790,470]
    }
  }]
}
```

Import the complete, **synthetic** [grid_transaction.json](../examples/grid_transaction.json) in the dashboard or JetBrains HTTP Client. Import again to demonstrate idempotency.

This is a deliberately bounded adapter, **not a claim of universal raw GRID schema coverage**. It does not reconstruct arbitrary `seriesStateDelta` histories, resolve game/round metadata from every feed version, map world coordinates automatically, authenticate to GRID, fetch live feeds, or infer flash effects from ability names. Enrich your licensed export with game-specific `match_id` (a series can have multiple maps), map, round, elapsed time, ability category, weapon, and spatial fields before import. Unknown vendor actions are reported as `skipped`. Supported but malformed events reject the whole batch. State-only dumps lacking supported events are rejected.

Reference: [GRID File Download API](https://docs.grid.gg/public/documentation/api-documentation/in-game-data/grid-file-download-api), [GRID historical event example](https://grid.helpjuice.com/en_US/client-help/what-historical-data-does-grid-offer-and-how-far-back-does-it-go). Event availability depends on licensed feed coverage; no official feed data is bundled.

## Integrity and persistence

The `(match_id, id)` pair is the stable SQLite primary key. Identical reimports count as duplicates. Conflicting payloads for the same key reject and roll back the whole batch. A match cannot span multiple maps. Validation finishes before writes; database conflicts also roll back atomically. Queries use SQL parameters. Event times are sorted for analysis/replay, with IDs breaking ties. The fixture `round_end` is singular; if a collector supplies revised endings under different IDs, the last by time/ID determines both the analytical round winner and match-list score.

Keep one final round-end event per round, a consistent identifier namespace, and distinct match IDs for each game. Partial streams are accepted: absent economy, effects, peek tags or retake markers do not become fabricated measurements. There is no network data ingestion and no API-key storage.
