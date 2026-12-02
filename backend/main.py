import os
from collections import defaultdict
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from .analytics import analyze
from .demo import DATA_DIR, ensure_demo_files
from .ingest import MAX_BYTES, ImportErrorDetail, parse_stream
from .maps import MAPS
from .models import MapName, ScoutRequest
from .scouting import make_brief, markdown_brief, narrate
from .store import Store


def create_app(db_path=None, seed=True):
    store = Store(db_path or os.getenv("STRATSIGHT_DB", str(DATA_DIR / "stratsight.sqlite")))

    @asynccontextmanager
    async def lifespan(app):
        if seed:
            if not all((DATA_DIR / f"{name.lower()}.jsonl").exists() for name in MAPS):
                ensure_demo_files()
            for name in MAPS:
                events, _ = parse_stream((DATA_DIR / f"{name.lower()}.jsonl").read_bytes())
                store.insert(events)
        yield

    app = FastAPI(title="StratSight VAL", version="1.0.0", lifespan=lifespan,
                  description="Local VALORANT scouting workbench. Demo data is synthetic. See docs/INGESTION.md for adapter scope.")
    app.state.store = store
    app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5179", "http://127.0.0.1:5179"],
                       allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        # Pydantic's default input field could echo a BYOK secret. Return no input values.
        errors = [{"loc": list(e["loc"]), "msg": e["msg"], "type": e["type"]} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": errors})

    def scope(map_name, match_id=None):
        events = store.events(map_name, match_id)
        if match_id and not events:
            raise HTTPException(404, "Match not found for the selected map")
        return events

    @app.get("/api/health")
    def health():
        return {"status": "ok", "events": store.count(), "version": "1.0.0"}

    @app.get("/api/maps")
    def maps():
        return {"maps": [{"name": name, **geometry} for name, geometry in MAPS.items()],
                "coordinate_system": "schematic 0..1000; x right, y down"}

    @app.get("/api/matches")
    def matches(map: MapName | None = None):
        groups = defaultdict(list)
        for event in store.events(map):
            groups[event["match_id"]].append(event)
        result = []
        for match_id, events in groups.items():
            teams = sorted({e["team"] for e in events if e.get("team")})
            endings = {e["round"]: e for e in events if e["type"] == "round_end"}
            result.append({"id": match_id, "map": events[0]["map"], "teams": teams,
                           "rounds": len({e["round"] for e in events}), "events": len(events),
                           "score": {t: sum(e.get("winner") == t for e in endings.values()) for t in teams},
                           "source": sorted({e["source"] for e in events})})
        return {"matches": result}

    @app.get("/api/analysis")
    def analysis(map: MapName = "Ascent", team: str = Query("NOVA", min_length=1, max_length=100), match_id: str | None = None):
        return analyze(scope(map, match_id), map, team)

    @app.get("/api/replay/{match_id}/{round_number}")
    def replay(match_id: str, round_number: int):
        events = [e for e in store.events(match_id=match_id) if e["round"] == round_number]
        if not events:
            raise HTTPException(404, "Match or round not found")
        return {"match_id": match_id, "round": round_number, "map": events[0]["map"],
                "duration": max(e["time"] for e in events), "events": sorted(events, key=lambda e: (e["time"], e["id"]))}

    @app.post("/api/ingest")
    async def ingest(request: Request):
        raw = bytearray()
        async for chunk in request.stream():
            raw.extend(chunk)
            if len(raw) > MAX_BYTES:
                raise HTTPException(413, "Upload exceeds 12 MiB")
        try:
            events, skipped = parse_stream(bytes(raw))
            result = store.insert(events)
        except (ImportErrorDetail, ValueError) as exc:
            raise HTTPException(422, str(exc)) from exc
        return {**result, "skipped": skipped, "matches": sorted({e.match_id for e in events}), "events": store.count()}

    @app.post("/api/scout")
    async def scout(request: ScoutRequest):
        report = make_brief(analyze(scope(request.map, request.match_id), request.map, request.team))
        return await narrate(report, request.api_key, request.model)

    @app.get("/api/brief")
    def brief(map: MapName = "Ascent", team: str = Query("NOVA", min_length=1, max_length=100), match_id: str | None = None):
        report = make_brief(analyze(scope(map, match_id), map, team))
        return Response(markdown_brief(report), media_type="text/markdown; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="stratsight-{map.lower()}-scouting-brief.md"'})

    frontend = Path(__file__).resolve().parents[1] / "frontend" / "dist"
    if frontend.exists():
        app.mount("/", StaticFiles(directory=frontend, html=True), name="dashboard")
    return app


app = create_app()
