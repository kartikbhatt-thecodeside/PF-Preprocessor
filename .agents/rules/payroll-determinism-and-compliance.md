---
description: Deterministic payroll extraction, statutory EPFO/ESIC rules, Excel hygiene, and read-only AI boundaries
globs: ["backend/services/**/*.py", "backend/tests/test_pipeline.py", "backend/tests/test_audit.py"]
---

# Financial & Payroll Determinism Rules

1. **100% Deterministic Extraction, Matching & Math:**
   - **NEVER** call LLMs/Gemini during upload/matching (`POST /api/process/{session_id}`) when deterministic extraction (`deterministic_extractor.try_deterministic_extraction`) succeeds. Matching must complete locally in `<1s`.
   - **NEVER** allow AI to compute, round, or modify wage values (`pay_days`, `pf_wage`, `esi_wage`, `gross_wage`), attendance days, or challan totals.
   - Round currency outputs deterministically (rupee rounding for statutory challans; preserve client-reported fractional `pay_days` such as `27.0`, `29.5`). Always let explicit `Pay Days` / `Paid Days` columns take priority over `Work Days`.

2. **Read-Only AI Audit & Graceful Fallback (`audit_service.py`):**
   - Gemini AI runs only in two places: (a) fallback extraction when deterministic parsing finds 0 employees (e.g., scanned/unstructured PDFs), and (b) 1 read-only audit pass checking identity columns + the 4 exported wage columns (`pay_days`, `pf_wage`, `esi_wage`, `gross_wage`) across 100% of confirmed rows in compact chunks.
   - Reuse cached audit results in SQLite when `compute_audit_fingerprint()` is unchanged.
   - If Gemini fails (quota `429`, network timeout, unavailable model), **allow export when deterministic rules pass**, while surfacing `ai_audit_status="FAILED"` + `X-Ai-Audit-Warning` so failures are never silent. Genuine `CRITICAL` findings block export (`HTTP 422`).
   - Maintain model fallback across `Settings.GEMINI_MODEL` (`gemini-3.5-flash`) and `Settings.GEMINI_FALLBACK_MODELS` on `404`/`NOT_FOUND`.

3. **2026 EPFO ECR 2.0 & ESIC Compliance Rules:**
   - Apply the statutory **₹25,000** EPF wage ceiling (and flag wages above ceiling unless opted for higher contribution), EPF/EPS 12% split consistency (`pf_wage <= gross_wage`), and **₹21,000** ESIC wage eligibility ceiling (`0.75%` employee contribution check when applicable).
   - Never allow sole-surname matches (`LOW_SIMILARITY_MATCH` `< 70%` blocks export; require surname + first/middle name or PF/UAN corroboration via `match_indian_names`).

4. **Excel Ingestion, Hygiene & Output Verification (`excel_writer.py`, `file_parser.py`):**
   - Strip Excel XML escape sequences like `_x000D_` (`re.sub(r"_x00[0-9a-fA-F]{2}_", " ", ...)`), collapse repeated whitespace, and preserve Row 1 metadata and Row 2 headers untouched.
   - Delete inactive base employees absent from the client file; write only confirmed active rows without adding extra summary/total rows inside the exported `.xlsx`.
   - Always verify exported row count post-write via `openpyxl.load_workbook(..., read_only=True, data_only=True)` before returning the file, and download with the uploaded base filename.

5. **PII & Data Protection:**
   - Do not log full payroll rosters or commit raw client `.xlsx`/`.xls`/`.csv`/`.pdf` fixtures or API keys into Git.
