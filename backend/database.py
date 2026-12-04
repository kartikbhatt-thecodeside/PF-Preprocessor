"""Database initialization and CRUD operations using aiosqlite."""

import json
import os
from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator

import aiosqlite

from config import settings


async def init_db() -> None:
    """Initialize the database and create tables if they don't exist."""
    os.makedirs(os.path.dirname(settings.DATABASE_PATH), exist_ok=True)

    async with aiosqlite.connect(settings.DATABASE_PATH, timeout=30.0) as db:
        await db.execute("PRAGMA journal_mode=WAL")
        await db.execute("PRAGMA synchronous=NORMAL")
        await db.execute("PRAGMA busy_timeout=30000")
        await db.execute("""
            CREATE TABLE IF NOT EXISTS clients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                pf_rate REAL DEFAULT 0.12,
                esi_rate REAL DEFAULT 0.0075,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS processing_sessions (
                id TEXT PRIMARY KEY,
                client_id INTEGER REFERENCES clients(id),
                base_file_name TEXT,
                client_file_name TEXT,
                status TEXT DEFAULT 'pending',
                matched_count INTEGER DEFAULT 0,
                review_count INTEGER DEFAULT 0,
                unmatched_count INTEGER DEFAULT 0,
                result_data TEXT,
                audit_fingerprint TEXT,
                audit_data TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)
        # Migrate existing processing_sessions tables smoothly if needed
        cursor = await db.execute("PRAGMA table_info(processing_sessions)")
        existing_cols = {row[1] for row in await cursor.fetchall()}
        if "audit_fingerprint" not in existing_cols:
            await db.execute("ALTER TABLE processing_sessions ADD COLUMN audit_fingerprint TEXT")
        if "audit_data" not in existing_cols:
            await db.execute("ALTER TABLE processing_sessions ADD COLUMN audit_data TEXT")
        await db.execute("""
            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)
        await db.commit()


@asynccontextmanager
async def get_db() -> AsyncGenerator[aiosqlite.Connection, None]:
    """Async context manager that yields an aiosqlite connection."""
    db = await aiosqlite.connect(settings.DATABASE_PATH, timeout=30.0)
    await db.execute("PRAGMA busy_timeout=30000")
    db.row_factory = aiosqlite.Row
    try:
        yield db
    finally:
        await db.close()


# ---------------------------------------------------------------------------
# Client CRUD
# ---------------------------------------------------------------------------


async def get_all_clients() -> list[dict[str, Any]]:
    """Return all clients as a list of dicts."""
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM clients ORDER BY name")
        rows = await cursor.fetchall()
        return [dict(row) for row in rows]


async def get_client(client_id: int) -> dict[str, Any] | None:
    """Return a single client by id, or None if not found."""
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
        row = await cursor.fetchone()
        return dict(row) if row else None


async def create_client(name: str, pf_rate: float = 0.12, esi_rate: float = 0.0075) -> dict[str, Any]:
    """Insert a new client and return it as a dict."""
    async with get_db() as db:
        cursor = await db.execute(
            "INSERT INTO clients (name, pf_rate, esi_rate) VALUES (?, ?, ?)",
            (name, pf_rate, esi_rate),
        )
        await db.commit()
        client_id = cursor.lastrowid
        return {
            "id": client_id,
            "name": name,
            "pf_rate": pf_rate,
            "esi_rate": esi_rate,
        }


async def update_client(
    client_id: int,
    name: str | None = None,
    pf_rate: float | None = None,
    esi_rate: float | None = None,
) -> dict[str, Any] | None:
    """Update an existing client. Returns the updated client or None."""
    async with get_db() as db:
        # Fetch current values
        cursor = await db.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
        row = await cursor.fetchone()
        if row is None:
            return None

        current = dict(row)
        new_name = name if name is not None else current["name"]
        new_pf_rate = pf_rate if pf_rate is not None else current["pf_rate"]
        new_esi_rate = esi_rate if esi_rate is not None else current["esi_rate"]

        await db.execute(
            """
            UPDATE clients
            SET name = ?, pf_rate = ?, esi_rate = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (new_name, new_pf_rate, new_esi_rate, client_id),
        )
        await db.commit()
        return {
            "id": client_id,
            "name": new_name,
            "pf_rate": new_pf_rate,
            "esi_rate": new_esi_rate,
        }


async def delete_client(client_id: int) -> bool:
    """Delete a client by id. Returns True if a row was deleted."""
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM clients WHERE id = ?", (client_id,))
        await db.commit()
        return cursor.rowcount > 0


# ---------------------------------------------------------------------------
# Session CRUD
# ---------------------------------------------------------------------------


async def create_session(
    session_id: str,
    client_id: int,
    base_file_name: str,
    client_file_name: str,
) -> dict[str, Any]:
    """Insert a new processing session and return it as a dict."""
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO processing_sessions
                (id, client_id, base_file_name, client_file_name)
            VALUES (?, ?, ?, ?)
            """,
            (session_id, client_id, base_file_name, client_file_name),
        )
        await db.commit()
        return {
            "id": session_id,
            "client_id": client_id,
            "base_file_name": base_file_name,
            "client_file_name": client_file_name,
            "status": "pending",
            "matched_count": 0,
            "review_count": 0,
            "unmatched_count": 0,
            "result_data": None,
        }


async def get_session(session_id: str) -> dict[str, Any] | None:
    """Return a processing session by id, or None if not found."""
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM processing_sessions WHERE id = ?", (session_id,)
        )
        row = await cursor.fetchone()
        if row is None:
            return None
        session = dict(row)
        # Deserialise the JSON result_data back to a Python object
        if session.get("result_data"):
            try:
                session["result_data"] = json.loads(session["result_data"])
            except (json.JSONDecodeError, TypeError):
                pass
        return session


async def update_session(
    session_id: str,
    status: str | None = None,
    matched_count: int | None = None,
    review_count: int | None = None,
    unmatched_count: int | None = None,
    result_data: Any | None = None,
) -> dict[str, Any] | None:
    """Update fields on a processing session. Returns the updated session or None."""
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM processing_sessions WHERE id = ?", (session_id,)
        )
        row = await cursor.fetchone()
        if row is None:
            return None

        current = dict(row)
        new_status = status if status is not None else current["status"]
        new_matched = matched_count if matched_count is not None else current["matched_count"]
        new_review = review_count if review_count is not None else current["review_count"]
        new_unmatched = unmatched_count if unmatched_count is not None else current["unmatched_count"]

        # Serialise result_data to JSON string for storage
        if result_data is not None:
            serialised = json.dumps(result_data) if not isinstance(result_data, str) else result_data
        else:
            serialised = current["result_data"]

        from datetime import datetime, timezone
        now_iso = datetime.now(timezone.utc).isoformat()

        await db.execute(
            """
            UPDATE processing_sessions
            SET status = ?, matched_count = ?, review_count = ?, unmatched_count = ?,
                result_data = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, new_matched, new_review, new_unmatched, serialised, now_iso, session_id),
        )
        await db.commit()

        updated = {
            "id": session_id,
            "client_id": current["client_id"],
            "base_file_name": current["base_file_name"],
            "client_file_name": current["client_file_name"],
            "status": new_status,
            "matched_count": new_matched,
            "review_count": new_review,
            "unmatched_count": new_unmatched,
            "updated_at": now_iso,
            "result_data": result_data if result_data is not None else current["result_data"],
        }
        return updated


async def save_session_audit(session_id: str, fingerprint: str, audit_data_json: str) -> None:
    """Persist the latest audit fingerprint and report JSON on a session."""
    async with get_db() as db:
        await db.execute(
            """
            UPDATE processing_sessions
            SET audit_fingerprint = ?, audit_data = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (fingerprint, audit_data_json, session_id),
        )
        await db.commit()


# ---------------------------------------------------------------------------
# App Settings CRUD (persisted configuration e.g. GEMINI_API_KEY)
# ---------------------------------------------------------------------------


async def get_setting(key: str) -> str | None:
    """Return a saved application setting value by key, or None."""
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT value FROM app_settings WHERE key = ?", (key,)
        )
        row = await cursor.fetchone()
        return str(row["value"]) if row and row["value"] is not None else None


async def set_setting(key: str, value: str) -> None:
    """Insert or update an application setting."""
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO app_settings (key, value, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
            """,
            (key, value),
        )
        await db.commit()


async def delete_setting(key: str) -> None:
    """Delete an application setting if it exists."""
    async with get_db() as db:
        await db.execute("DELETE FROM app_settings WHERE key = ?", (key,))
        await db.commit()
