"""SQLite store for applications and feedback, so data survives restarts.

DB file: backend/zerova.db (override with ZEROVA_DB). Seeded from data/*/applications.json on first run.
"""
import json
import os
import sqlite3
import threading
from pathlib import Path

from .data_loader import load
from .schemas import Application, User

DB_PATH = Path(os.environ.get("ZEROVA_DB", Path(__file__).resolve().parents[1] / "zerova.db"))
_lock = threading.Lock()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(DB_PATH, check_same_thread=False)
    c.execute("CREATE TABLE IF NOT EXISTS applications (id TEXT PRIMARY KEY, submitted_at TEXT, body TEXT)")
    c.execute("CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT)")
    c.execute("CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY, body TEXT, password TEXT)")
    c.execute("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)")
    return c


def init() -> None:
    with _lock, _conn() as c:
        if c.execute("SELECT COUNT(*) FROM applications").fetchone()[0] == 0:
            from .engine.simulate import simulate  # local import: engine depends on data, not on the store
            from .engine.verify import route_for_site
            for a in load("applications.json"):
                app = Application(**a)
                sim = simulate(app.proposal, land_route=route_for_site(app.site_id))
                app = app.model_copy(update={"score": sim.score, "verdict": sim.verdict})
                c.execute("INSERT INTO applications VALUES (?,?,?)", (app.id, app.submitted_at, app.model_dump_json()))


def list_applications() -> list[Application]:
    with _lock, _conn() as c:
        rows = c.execute("SELECT body FROM applications ORDER BY submitted_at DESC").fetchall()
    return [Application.model_validate_json(r[0]) for r in rows]


def get_application(app_id: str) -> Application | None:
    with _lock, _conn() as c:
        row = c.execute("SELECT body FROM applications WHERE id=?", (app_id,)).fetchone()
    return Application.model_validate_json(row[0]) if row else None


def next_id() -> str:
    with _lock, _conn() as c:
        n = c.execute("SELECT COUNT(*) FROM applications").fetchone()[0]
    return f"APP-{n + 1:03d}"


def save_application(app: Application) -> Application:
    with _lock, _conn() as c:
        c.execute("INSERT OR REPLACE INTO applications VALUES (?,?,?)", (app.id, app.submitted_at, app.model_dump_json()))
    return app


def add_feedback(body: dict) -> int:
    with _lock, _conn() as c:
        c.execute("INSERT INTO feedback (body) VALUES (?)", (json.dumps(body),))
        return c.execute("SELECT COUNT(*) FROM feedback").fetchone()[0]


def add_user(user: User, password_hash: str) -> None:
    with _lock, _conn() as c:
        c.execute("INSERT INTO users VALUES (?,?,?)", (user.username, user.model_dump_json(), password_hash))


def get_user(username: str) -> tuple[User, str] | None:
    with _lock, _conn() as c:
        row = c.execute("SELECT body, password FROM users WHERE username=?", (username,)).fetchone()
    return (User.model_validate_json(row[0]), row[1]) if row else None


def organisation_taken(name: str) -> bool:
    with _lock, _conn() as c:
        rows = c.execute("SELECT body FROM users").fetchall()
    wanted = name.strip().casefold()
    return any((User.model_validate_json(r[0]).organisation or "").casefold() == wanted for r in rows)


def setting(key: str, make) -> str:
    """A stored value, created the first time it is asked for."""
    with _lock, _conn() as c:
        row = c.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
        if row:
            return row[0]
        value = make()
        c.execute("INSERT INTO settings VALUES (?,?)", (key, value))
        return value


def sold_sites() -> dict[str, Application]:
    """Sites with an approved data centre (with or without conditions). They are no longer offered."""
    return {a.site_id: a for a in list_applications() if a.site_id and a.status in ("approved", "conditional")}
