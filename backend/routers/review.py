"""Review and export router."""

import asyncio
import os
import json
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from models.schemas import ReviewUpdate, SessionSummary, MatchResult, MatchStatus, AuditReport, AuditSeverity
from config import Settings
from services import excel_writer, file_parser, audit_service
import database

router = APIRouter(prefix="/api", tags=["review"])


@router.post("/audit/{session_id}")
async def audit_session(session_id: str, enable_ai: bool = True) -> AuditReport:
    """Run independent 2-tier audit (deterministic statutory engine + AI forensic agent)."""
    session = await database.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")

    result_data = session.get("result_data")
    if not result_data:
        raise HTTPException(
            status_code=400,
            detail=f"Session {session_id} has not been processed yet",
        )

    if isinstance(result_data, str):
        summary_dict = json.loads(result_data)
    else:
        summary_dict = result_data
    summary = SessionSummary(**summary_dict)

    # Determine PF rate
    pf_rate = Settings.DEFAULT_PF_RATE
    client_id = session.get("client_id")
    if client_id:
        client = await database.get_client(client_id)
        if client:
            pf_rate = client.get("pf_rate", Settings.DEFAULT_PF_RATE)

    report = await audit_service.validate_session(summary, pf_rate=pf_rate, enable_ai_agent=enable_ai)
    return report


@router.put("/review/{session_id}")
async def update_review(session_id: str, body: ReviewUpdate) -> SessionSummary:
    """Update match results after human review."""
    session = await database.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")

    result_data = session.get("result_data")
    if not result_data:
        raise HTTPException(
            status_code=400,
            detail=f"Session {session_id} has not been processed yet",
        )

    # result_data is already parsed by database.get_session
    if isinstance(result_data, str):
        summary_dict = json.loads(result_data)
    else:
        summary_dict = result_data
    summary = SessionSummary(**summary_dict)

    # Apply each update to the corresponding match
    for update in body.updates:
        target_idx = update.get("base_row_index")
        for match in summary.matches:
            if match.base_row_index == target_idx:
                if "pay_days" in update:
                    match.pay_days = update["pay_days"]
                if "pf_wage" in update:
                    match.pf_wage = update["pf_wage"]
                if "esi_wage" in update:
                    match.esi_wage = update["esi_wage"]
                if "gross_wage" in update:
                    match.gross_wage = update["gross_wage"]
                if "confirmed" in update:
                    match.confirmed = update["confirmed"]
                if "match_status" in update and update["match_status"] is not None:
                    new_status = MatchStatus(update["match_status"])
                    match.match_status = new_status
                    if new_status == MatchStatus.UNMATCHED:
                        match.confirmed = False
                        match.base_row_index = None
                        match.base_code = None
                        match.base_name = None
                break

    # Recalculate totals
    summary.total_gross = sum(
        m.gross_wage for m in summary.matches if m.gross_wage is not None
    )
    summary.total_pf_wage = sum(
        m.pf_wage for m in summary.matches if m.pf_wage is not None
    )
    summary.matched = sum(
        1
        for m in summary.matches
        if m.match_status in (MatchStatus.EXACT_PF, MatchStatus.FUZZY_HIGH)
    )
    summary.needs_review = sum(
        1 for m in summary.matches if m.match_status == MatchStatus.FUZZY_REVIEW
    )
    summary.unmatched_client = [
        m for m in summary.matches if m.match_status == MatchStatus.UNMATCHED
    ]
    summary.unmatched = len(summary.unmatched_client)

    # Save updated summary back to DB
    updated_dict = summary.model_dump()
    result_json = json.dumps(updated_dict, default=str)

    await database.update_session(
        session_id,
        result_data=result_json,
        matched_count=summary.matched,
        review_count=summary.needs_review,
        unmatched_count=summary.unmatched,
    )

    return summary


@router.get("/export/{session_id}")
async def export_session(session_id: str, force: bool = False):
    """Export the confirmed matches as an updated Excel base template.

    If force is False, runs pre-flight compliance audit and blocks if critical
    mathematical or statutory errors are found.
    """
    session = await database.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session {session_id} not found")

    result_data = session.get("result_data")
    if not result_data:
        raise HTTPException(
            status_code=400,
            detail=f"Session {session_id} has not been processed yet",
        )

    if isinstance(result_data, str):
        summary_dict = json.loads(result_data)
    else:
        summary_dict = result_data
    summary = SessionSummary(**summary_dict)

    # Determine PF rate
    pf_rate = Settings.DEFAULT_PF_RATE
    client_id = session.get("client_id")
    if client_id:
        client = await database.get_client(client_id)
        if client:
            pf_rate = client.get("pf_rate", Settings.DEFAULT_PF_RATE)

    # Pre-flight compliance check
    if not force:
        deterministic_issues = await asyncio.to_thread(
            audit_service.run_deterministic_audit, summary, pf_rate
        )
        critical_issues = [i for i in deterministic_issues if i.severity == AuditSeverity.CRITICAL]
        if critical_issues:
            err_details = "; ".join(f"{i.employee_name}: {i.description}" for i in critical_issues[:3])
            raise HTTPException(
                status_code=422,
                detail=f"Export blocked by Audit Gate: {len(critical_issues)} critical compliance errors detected. ({err_details}). Resolve issues in review or pass force=true to bypass.",
            )

    # Load a fresh copy of the base template for export
    base_path = os.path.join(Settings.UPLOAD_DIR, session_id, "base_template.xlsx")
    if not os.path.isfile(base_path):
        raise HTTPException(
            status_code=404,
            detail="Base template file not found. Please re-upload.",
        )
    workbook, _ = await asyncio.to_thread(file_parser.parse_base_template, base_path)

    # Collect confirmed matches (confirmed=True and not UNMATCHED)
    confirmed_matches = [
        m
        for m in summary.matches
        if m.confirmed and m.match_status != MatchStatus.UNMATCHED
    ]

    # Write output file using full session_id prefix on disk (collision-free) while
    # returning the exact uploaded base filename to the user's browser
    raw_base_name = os.path.basename(session.get("base_file_name") or "").strip()
    if raw_base_name:
        stem, _ = os.path.splitext(raw_base_name)
        safe_stem = "".join(c for c in stem if c not in '<>:"/\\|?*').strip()
        download_filename = f"{safe_stem}.xlsx" if safe_stem else f"updated_base_{session_id[:8]}.xlsx"
    else:
        download_filename = f"updated_base_{session_id[:8]}.xlsx"

    output_path = os.path.join(
        Settings.OUTPUT_DIR, f"{session_id}_{download_filename}"
    )
    os.makedirs(Settings.OUTPUT_DIR, exist_ok=True)
    await asyncio.to_thread(
        excel_writer.write_updated_base, workbook, confirmed_matches, output_path
    )

    return FileResponse(
        path=output_path,
        filename=download_filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
