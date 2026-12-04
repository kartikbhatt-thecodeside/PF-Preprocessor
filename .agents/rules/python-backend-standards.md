---
description: Python 3.12, Windows venv workflow, typing, concurrency, and testing standards
globs: ["**/*.py", "backend/requirements.txt", "desktop_app.py"]
---

# Python 3.12 & Backend Environment Standards

1. **Environment & Dependencies:**
   - This repository uses Python 3.12 via `backend\venv` and `backend/requirements.txt`.
   - Keep dependencies pinned cleanly in `backend/requirements.txt` and avoid adding unnecessary heavy libraries that bloat PyInstaller `--onefile` `.exe` builds (`build-windows.yml`).

2. **Modern Python 3.12 Typing & Style:**
   - Use built-in generics (`list[str]`, `dict[str, Any]`, `tuple[int, ...]`, `X | None`) — never import `List`, `Dict`, `Tuple`, or `Optional` from `typing`.
   - Annotate helper and public function parameters and return types.
   - Keep functions focused and small; extract shared helpers (such as compact formatting or numeric cleanup) rather than duplicating logic across services.

3. **Windows & Desktop Packaging Compatibility:**
   - Always keep relative runtime storage (`data/payroll.db`, `data/uploads`, `data/outputs`) driven by `config.Settings` so `desktop_app.py` (`os.chdir(os.path.dirname(sys.executable))`) persists data alongside `PF-Preprocessor.exe` cleanly.
   - Keep path joining safe via `os.path.join` or `pathlib.Path` without hardcoding POSIX separators or drive letters.
   - Remember PyInstaller bundles `backend/` inside `_MEIPASS` and `frontend/dist/` from `npm run build`.

4. **Required Verification:**
   - After Python edits, run all three backend suites from `backend/`:
     - `.\venv\Scripts\python.exe -m tests.test_pipeline`
     - `.\venv\Scripts\python.exe -m tests.test_audit`
     - `.\venv\Scripts\python.exe -m tests.test_api`
