import asyncio
import os
import json
from fastapi import APIRouter, HTTPException
from models.schemas import ProcessResponse, SessionSummary
from config import Settings
import database
from services import file_parser, gemini_extractor, matching_engine, deterministic_extractor

router = APIRouter(prefix="/api", tags=["processing"])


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
    _, base_employees = await asyncio.to_thread(file_parser.parse_base_template, base_path)

    # Step 2: Attempt fast deterministic extraction (supports .xlsx, .xls, .csv, and structured .pdf)
    extraction_result = await asyncio.to_thread(
        deterministic_extractor.try_deterministic_extraction, client_path, file_ext
    )

    # Step 3: If deterministic returned no employees, fall back to full AI extraction;
    # otherwise, if GEMINI_API_KEY is available, run lightweight AI column verification on sample rows
    if extraction_result is None or not extraction_result.employees:
        client_content, is_pdf = await asyncio.to_thread(
            file_parser.parse_client_file, client_path, file_ext
        )
        ai_result = await gemini_extractor.extract_employees(client_content, is_pdf)
        if ai_result.employees or extraction_result is None:
            extraction_result = ai_result
    elif os.environ.get("GEMINI_API_KEY") and extraction_result.employees:
        sample_rows = [
            {
                "name": e.raw_name,
                "gross": e.gross_wages,
                "basic": e.basic_wages,
                "pf_wage_detected": e.pf_wage,
                "pf_deduction_detected": e.pf_deduction,
                "esi_wage_detected": e.esi_wage,
                "esic_deduction_detected": e.esic_deduction,
            }
            for e in extraction_result.employees[:8]
        ]
        ai_cls = await gemini_extractor.ai_classify_sheet_columns(json.dumps(sample_rows, indent=2))
        if ai_cls:
            ai_note = (
                f" | AI Context Verifier ({ai_cls.get('confidence', 'HIGH')}): "
                f"PF={ai_cls.get('pf_column_role')}, ESIC={ai_cls.get('esic_column_role')} — {ai_cls.get('reasoning')}"
            )
            extraction_result.extraction_notes = (extraction_result.extraction_notes or "") + ai_note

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

    # Serialize summary and update session in DB
    summary_dict = summary.model_dump() if hasattr(summary, "model_dump") else summary.dict()
    result_data = json.dumps(summary_dict, default=str)

    await database.update_session(
        session_id,
        result_data=result_data,
        matched_count=summary.matched,
        review_count=summary.needs_review,
        unmatched_count=summary.unmatched,
        status="completed",
    )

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
    if not summary.base_file_name:
        summary.base_file_name = session.get("base_file_name")
    return summary
