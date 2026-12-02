"""Strict, atomic importer for canonical events and a documented GRID-style subset.

GRID transactions contain events with actor/action/target. Vendor state deltas differ
by feed version; this adapter handles the explicit enriched subset in docs/INGESTION.md.
Unknown event actions are counted and skipped, never silently interpreted.
"""
import json
from pydantic import ValidationError
from .models import Event

MAX_BYTES = 12 * 1024 * 1024
MAX_EVENTS = 60000
ACTIONS = {
    "player-killed-player": "kill", "player-used-ability": "utility",
    "player-purchased-item": "economy", "team-started-round": "round_start",
    "team-won-round": "round_end", "player-planted-spike": "plant",
    "team-started-retake": "retake", "player-moved": "position",
}


class ImportErrorDetail(ValueError):
    pass


def parse_stream(raw: bytes) -> tuple[list[Event], int]:
    if len(raw) > MAX_BYTES:
        raise ImportErrorDetail("upload exceeds 12 MiB")
    try:
        text = raw.decode("utf-8-sig").strip()
        if not text:
            raise ImportErrorDetail("empty event stream")
        try:
            document = json.loads(text)
            records = document if isinstance(document, list) else [document]
        except json.JSONDecodeError:
            records = [json.loads(line) for line in text.splitlines() if line.strip()]
    except (UnicodeDecodeError, json.JSONDecodeError, RecursionError) as exc:
        raise ImportErrorDetail("expected UTF-8 JSON or JSONL event records") from exc
    flattened = []
    for record in records:
        if not isinstance(record, dict):
            raise ImportErrorDetail("each record must be an object")
        if "events" in record:
            if not isinstance(record["events"], list):
                raise ImportErrorDetail("events must be an array")
            context = {k: record[k] for k in ("match_id", "map", "round", "time", "source") if k in record}
            for event in record["events"]:
                if not isinstance(event, dict):
                    raise ImportErrorDetail("nested events must be objects")
                flattened.append({**context, **event})
        else:
            flattened.append(record)
        if len(flattened) > MAX_EVENTS:
            raise ImportErrorDetail("stream exceeds 60,000 events")
    parsed, skipped = [], 0
    for index, record in enumerate(flattened):
        try:
            if "action" in record or (isinstance(record.get("type"), str) and "-" in record["type"]):
                action = record.get("type") if record.get("type") in ACTIONS else record.get("action")
                action = action.get("type") if isinstance(action, dict) else action
                event_type = ACTIONS.get(action) if isinstance(action, str) else None
                if not event_type:
                    skipped += 1
                    continue
                actor, target = record.get("actor") or {}, record.get("target") or {}
                details = record.get("details") or {}
                if not isinstance(actor, dict) or not isinstance(target, dict) or not isinstance(details, dict):
                    raise ValueError("actor, target and details must be objects")
                # GRID native entities may put display identity in state; details
                # must still supply round context and normalized spatial enrichment.
                actor_state, target_state = actor.get("state") or {}, target.get("state") or {}
                if not isinstance(actor_state, dict) or not isinstance(target_state, dict):
                    raise ValueError("entity state must be an object")
                converted = {k: record[k] for k in ("id", "match_id", "map", "round", "time", "source") if k in record}
                converted.update(details)
                converted.update(type=event_type)
                for key, value in {"player": actor.get("name", actor_state.get("name", actor.get("id"))), "team": actor.get("team", actor_state.get("teamId")),
                                   "position": actor.get("position")}.items():
                    if key not in converted and value is not None:
                        converted[key] = value
                if event_type == "kill":
                    converted.update(victim=target.get("name", target_state.get("name", target.get("id"))), victim_team=target.get("team", target_state.get("teamId")))
                    if target.get("position") is not None:
                        converted["target_position"] = target["position"]
                if event_type == "round_end" and "winner" not in converted:
                    converted["winner"] = actor.get("team", actor.get("name"))
                record = converted
            parsed.append(Event.model_validate(record))
        except (ValidationError, ValueError, TypeError) as exc:
            raise ImportErrorDetail(f"event {index + 1}: {exc}") from exc
    if not parsed:
        raise ImportErrorDetail("no supported events found")
    seen = {}
    for event in parsed:
        key = (event.match_id, event.id)
        if key in seen and seen[key] != event.model_dump_json():
            raise ImportErrorDetail(f"conflicting duplicate event id: {event.id}")
        seen[key] = event.model_dump_json()
    return parsed, skipped
