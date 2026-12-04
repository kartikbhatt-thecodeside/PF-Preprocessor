---
description: Core architecture, run/test commands, and operational guardrails for Payroll & PF Challan Pre-Processor.
---

# Payroll & PF Challan Pre-Processor — Workspace Guide

This repository is a LAN-ready Windows desktop + FastAPI + React payroll reconciliation app packaged via PyInstaller (`desktop_app.py`) and built via GitHub Actions (`.github/workflows/build-windows.yml`).

## Repository Map

- **Desktop EXE entry:** `desktop_app.py` (sets CWD to the `.exe` folder so `data/payroll.db` persists across upgrades)
- **Backend (`backend/`):** FastAPI (`main.py`), SQLite + `aiosqlite` (`database.py`), Pydantic v2 (`models/schemas.py`), routers (`routers/*.py`), deterministic payroll & audit engines (`services/*.py`), integration/unit tests (`backend/tests/*.py`)
- **Frontend (`frontend/`):** React 19 + TypeScript + Vite (`src/pages/HubPage.tsx`, modular workflow folders under `src/modules/{direct-debit,pf-challan,master-update}/`, shared UI under `src/components/`, `src/api/client.ts`), built to `frontend/dist/` and served directly by FastAPI & the `.exe`

## Standard Verification Commands

- **Backend tests** (run from `backend/`):
  ```powershell
  .\venv\Scripts\python.exe -m tests.test_pipeline
  .\venv\Scripts\python.exe -m tests.test_audit
  .\venv\Scripts\python.exe -m tests.test_api
  ```
- **Frontend typecheck + production bundle** (run from `frontend/`):
  ```powershell
  npm run build
  ```
- **Invariant:** Whenever `frontend/src/` changes, run `npm run build` before testing or committing so `frontend/dist/` (served by FastAPI) stays current.

## Operational Guardrails

1. **Test Storage Isolation:** Tests MUST isolate `Settings.DATABASE_PATH`, `Settings.UPLOAD_DIR`, and `Settings.OUTPUT_DIR` inside `tempfile.mkdtemp()`—never mutate `backend/data/payroll.db` or wipe saved settings (like `gemini_api_key`).
2. **LAN Concurrency & Session Safety:** Target environment serves up to ~7 concurrent LAN PCs. Keep CPU/file/workbook work off the async event loop (`asyncio.to_thread`), use `session_id`-prefixed file paths on disk, and never mix state across sessions.
3. **Resilient AI Policy:** All structured extraction, matching (`<1s`), and wage math are 100% deterministic. Gemini AI is strictly read-only audit/fallback only, and AI API failures must never block export when deterministic compliance checks pass.
4. **Clean Git Hygiene:** Never commit client `.xlsx`/`.xls`/`.csv`/`.pdf` files, `.db` files, or API keys (`.gitignore` excludes `backend/data/` and `*.xlsx`).
