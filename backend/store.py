import json
import sqlite3
from pathlib import Path
from .models import Event


class Store:
    """Short-lived connections make requests safe across FastAPI worker threads."""

    def __init__(self, path: str | Path):
        self.path = str(path)
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as connection:
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS events (
                    match_id TEXT NOT NULL, id TEXT NOT NULL, map TEXT NOT NULL,
                    round INTEGER NOT NULL, time REAL NOT NULL, body TEXT NOT NULL,
                    PRIMARY KEY(match_id, id));
                CREATE INDEX IF NOT EXISTS events_scope ON events(map, match_id, round, time);
            """)

    def connect(self):
        return sqlite3.connect(self.path, timeout=15)

    def insert(self, events: list[Event]) -> dict:
        inserted = 0
        with self.connect() as connection:
            for event in events:
                existing_map = connection.execute("SELECT map FROM events WHERE match_id=? LIMIT 1", (event.match_id,)).fetchone()
                if existing_map and existing_map[0] != event.map:
                    raise ValueError(f"match {event.match_id} already belongs to {existing_map[0]}")
                body = event.model_dump_json()
                existing = connection.execute("SELECT body FROM events WHERE match_id=? AND id=?", (event.match_id, event.id)).fetchone()
                if existing:
                    if json.loads(existing[0]) != json.loads(body):
                        raise ValueError(f"conflicting existing event id: {event.id}")
                    continue
                connection.execute("INSERT INTO events VALUES (?, ?, ?, ?, ?, ?)",
                                   (event.match_id, event.id, event.map, event.round, event.time, body))
                inserted += 1
        return {"inserted": inserted, "duplicates": len(events) - inserted}

    def events(self, map_name: str | None = None, match_id: str | None = None) -> list[dict]:
        clauses, args = [], []
        if map_name:
            clauses.append("map=?")
            args.append(map_name)
        if match_id:
            clauses.append("match_id=?")
            args.append(match_id)
        query = "SELECT body FROM events" + (" WHERE " + " AND ".join(clauses) if clauses else "")
        query += " ORDER BY match_id, round, time, id"
        with self.connect() as connection:
            return [json.loads(row[0]) for row in connection.execute(query, args)]

    def count(self) -> int:
        with self.connect() as connection:
            return connection.execute("SELECT count(*) FROM events").fetchone()[0]
