import asyncio
import os
import json
import re
from fastapi import APIRouter, HTTPException
from models.schemas import ProcessResponse, SessionSummary
from config import Settings
import database
from services import file_parser, gemini_extractor, matching_engine, deterministic_extractor

router = APIRouter(prefix="/api", tags=["processing"])


def _extract_period_label(wb, base_file_name: str | None, client_file_name: str | None) -> str | None:
    """Derive a clean human-readable payroll period label from base Row 1 metadata or filenames."""
    try:
        ws = wb.active
        row1_vals = [
            re.sub(r"_x00[0-9a-fA-F]{2}_", " ", str(ws.cell(row=1, column=c).value or "")).strip()
            for c in range(1, min(ws.max_column, 8) + 1)
        ]
        joined = " ".join(v for v in row1_vals if v).strip()
        if joined:
            return re.sub(r"\s+", " ", joined)[:120]
    except Exception:
        pass
    for candidate in (client_file_name, base_file_name):
        if candidate:
            m = re.search(r"([A-Za-z]{3,9}['\-\s]?\d{2,4})", candidate)
            if m:
                return m.group(1).strip()
    return None


@router.post("/process/{session_id}")
async def process_session(session_id: str) -> ProcessResponse:
    """Process uploaded files: parse, extract, and match employees."""
    # Get session from DB
    session = await database.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")

    # Determine PF rate from client config or default
    pf_rate = Settings.DEFAULT_PF_RATE
    client_id = session.get("client_id")
    if client_id:
        client = await database.get_client(client_id)
        if client:
            pf_rate = client.get("pf_rate", Settings.DEFAULT_PF_RATE)

    # Build file paths
    base_path = os.path.join(Settings.UPLOAD_DIR, session_id, "base_template.xlsx")
    client_filename = session["client_file_name"]
    client_path = os.path.join(Settings.UPLOAD_DIR, session_id, client_filename)
    file_ext = os.path.splitext(client_filename)[1].lower()

    # Step 1: Parse base template (offloaded from event loop for concurrent users)
    base_wb, base_employees = await asyncio.to_thread(file_parser.parse_base_template, base_path)

    # Step 2: Attempt fast deterministic extraction (supports .xlsx, .xls, .csv, and structured .pdf)
    extraction_result = await asyncio.to_thread(
        deterministic_extractor.try_deterministic_extraction, client_path, file_ext
    )

    # Step 3: Only fall back to AI extraction if deterministic extraction found no employees
    # (e.g. scanned/unstructured PDFs). Structured sheets stay 100% deterministic for sub-second speed.
    if extraction_result is None or not extraction_result.employees:
        client_content, is_pdf = await asyncio.to_thread(
            file_parser.parse_client_file, client_path, file_ext
        )
        ai_result = await gemini_extractor.extract_employees(client_content, is_pdf)
        if ai_result.employees or extraction_result is None:
            extraction_result = ai_result

    # Step 4: Match employees (offloaded from event loop)
    summary = await asyncio.to_thread(
        matching_engine.match_employees,
        base_employees,
        extraction_result.employees,
        pf_rate,
        session_id,
        extraction_result.extraction_notes,
    )
    summary.base_file_name = session.get("base_file_name")
    summary.client_file_name = session.get("client_file_name")
    summary.payroll_period = _extract_period_label(
        base_wb, session.get("base_file_name"), session.get("client_file_name")
    )

    # Serialize summary and update session in DB
    summary_dict = summary.model_dump() if hasattr(summary, "model_dump") else summary.dict()
    result_data = json.dumps(summary_dict, default=str)

    updated_row = await database.update_session(
        session_id,
        result_data=result_data,
        matched_count=summary.matched,
        review_count=summary.needs_review,
        unmatched_count=summary.unmatched,
        status="completed",
    )
    if updated_row and updated_row.get("updated_at"):
        summary.updated_at = str(updated_row["updated_at"])

    return ProcessResponse(session_id=session_id, summary=summary)


@router.get("/session/{session_id}")
async def get_session(session_id: str) -> SessionSummary:
    """Retrieve the processing results for a session."""
    session = await database.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")

    result_data = session.get("result_data")
    if not result_data:
        raise HTTPException(
            status_code=400,
            detail=f"Session {session_id} has not been processed yet",
        )

    # result_data may already be parsed by database.get_session
    if isinstance(result_data, str):
        summary_dict = json.loads(result_data)
    else:
        summary_dict = result_data
    summary = SessionSummary(**summary_dict)
    confirmed_matches = [
        m
        for m in summary.matches
        if m.confirmed and m.match_status.value != "UNMATCHED"
    ]
    summary.total_gross = sum(m.gross_wage for m in confirmed_matches if m.gross_wage is not None)
    summary.total_pf_wage = sum(m.pf_wage for m in confirmed_matches if m.pf_wage is not None)
    summary.total_esi_wage = sum(m.esi_wage for m in confirmed_matches if m.esi_wage is not None)
    if not summary.base_file_name:
        summary.base_file_name = session.get("base_file_name")
    if not summary.client_file_name:
        summary.client_file_name = session.get("client_file_name")
    if not summary.updated_at and session.get("updated_at"):
        summary.updated_at = str(session["updated_at"])
    return summary
