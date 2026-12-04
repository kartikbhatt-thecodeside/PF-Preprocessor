---
description: FastAPI routing, concurrency, error handling, and Pydantic v2 schema conventions
globs: ["backend/main.py", "backend/routers/**/*.py", "backend/models/**/*.py", "backend/database.py"]
---

# FastAPI & Pydantic v2 Conventions

1. **Pydantic v2 Schemas (`models/schemas.py`):**
   - Keep all API request/response and domain schemas strongly typed with Pydantic v2 (`model_dump()`, `model_dump_json()`).
   - Provide safe defaults when adding new fields to persisted session schemas (e.g., `total_esi_wage: float = 0.0` on `SessionSummary`) so previously stored SQLite sessions deserialize cleanly without breaking.
   - Use `@field_validator` (never v1 `@validator`) when sanitizing raw cell inputs at schema boundaries.

2. **Thin Routers, Pure Services (`routers/*.py`):**
   - Route handlers validate inputs, resolve client/session DB records, offload blocking I/O or heavy CPU work via `await asyncio.to_thread(...)`, and return typed schemas or `FileResponse`.
   - Keep parsing, payroll math, matching, and Excel manipulation inside `services/*.py`, not inside route functions.
   - Expose any custom response headers in `backend/main.py` CORS `expose_headers` (currently `Content-Disposition`, `X-Audit-Status`, `X-Ai-Audit-Warning`) whenever new headers are returned to the browser.

3. **SQLite & 7-PC LAN Persistence (`database.py`):**
   - App settings (e.g., `gemini_api_key`) and session state live in `data/payroll.db` via `aiosqlite` with WAL mode + busy timeout enabled so simultaneous LAN requests do not collide.
   - Schema additions in `init_db()` must migrate existing databases idempotently via `PRAGMA table_info(...)` + `ALTER TABLE ... ADD COLUMN` so client `.exe` upgrades keep existing data intact.

4. **Test Coverage & Isolation (`backend/tests/`):**
   - Any router or schema change must be verified with `.\venv\Scripts\python.exe -m tests.test_api` using isolated temporary `DATABASE_PATH`, `UPLOAD_DIR`, and `OUTPUT_DIR`.
