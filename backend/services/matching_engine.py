"""Deterministic matching & PF wage rules engine."""

from models.schemas import (
    BaseEmployee,
    ExtractedEmployee,
    MatchResult,
    MatchStatus,
    SessionSummary,
)
from services.indian_name_matcher import match_indian_names


def match_employees(
    base_employees: list[BaseEmployee],
    extracted: list[ExtractedEmployee],
    pf_rate: float = 0.12,
    session_id: str = "",
    extraction_notes: str | None = None,
) -> SessionSummary:
    """Match extracted employees against the base template roster.

    Matching tiers (in priority order):
        1. Exact PF number match (score 100).
        2. High Indian name match (match_indian_names >= 90).
        3. Review Indian name match (match_indian_names 75-89).
        4. Unmatched (score < 75, or only surname matched -> rejected).

    PF wage derivation:
        - Use extracted pf_wage if present.
        - Else derive from pf_deduction / pf_rate.
        - Else leave as None.

    Returns:
        A SessionSummary with all match results and totals.
    """
    matched_base_indices: set[int] = set()
    matches: list[MatchResult] = []
    unmatched_client: list[MatchResult] = []

    for ext in extracted:
        match_result: MatchResult | None = None

        # --- Tier 1: Exact PF No match ---
        if ext.pf_no is not None and ext.pf_no.strip():
            norm_ext_pf = ext.pf_no.strip().upper()
            for base in base_employees:
                if base.row_index in matched_base_indices:
                    continue
                if base.pf_no is not None and base.pf_no.strip():
                    norm_base_pf = base.pf_no.strip().upper()
                    if norm_ext_pf == norm_base_pf:
                        # Safety check: Verify name compatibility
                        name_sc, name_rsn = match_indian_names(ext.raw_name, base.name)
                        is_safe_name = name_sc >= 70.0
                        match_result = MatchResult(
                            match_status=MatchStatus.EXACT_PF if is_safe_name else MatchStatus.FUZZY_REVIEW,
                            match_score=100.0 if is_safe_name else 70.0,
                            base_code=base.code,
                            base_name=base.name,
                            base_row_index=base.row_index,
                            extracted=ext,
                            confirmed=is_safe_name,
                            match_reason="EXACT_PF_MATCH" if is_safe_name else f"PF_MATCH_BUT_NAME_CONFLICT ({name_rsn})",
                        )
                        matched_base_indices.add(base.row_index)
                        break

        # --- Tier 2 & 3: Indian Name Matching ---
        # Rule: Surname alone NEVER matches. Surname must match AND at least
        # one other component (First Name or Middle Name) must match.
        if match_result is None:
            best_score = 0.0
            best_base: BaseEmployee | None = None
            best_reason: str = "NO_MATCH"

            for base in base_employees:
                if base.row_index in matched_base_indices:
                    continue
                score, reason = match_indian_names(ext.raw_name, base.name)
                if score > best_score:
                    best_score = score
                    best_base = base
                    best_reason = reason

            if best_base is not None and best_score >= 90.0:
                # Tier 2: High confidence match (auto-confirmed)
                match_result = MatchResult(
                    match_status=MatchStatus.FUZZY_HIGH,
                    match_score=best_score,
                    base_code=best_base.code,
                    base_name=best_base.name,
                    base_row_index=best_base.row_index,
                    extracted=ext,
                    confirmed=True,
                    match_reason=best_reason,
                )
                matched_base_indices.add(best_base.row_index)
            elif best_base is not None and best_score >= 75.0:
                # Tier 3: Review match (ambiguity e.g. different father/husband, yellow badge)
                match_result = MatchResult(
                    match_status=MatchStatus.FUZZY_REVIEW,
                    match_score=best_score,
                    base_code=best_base.code,
                    base_name=best_base.name,
                    base_row_index=best_base.row_index,
                    extracted=ext,
                    confirmed=False,
                    match_reason=best_reason,
                )
                matched_base_indices.add(best_base.row_index)

        # --- Unmatched ---
        if match_result is None:
            match_result = MatchResult(
                match_status=MatchStatus.UNMATCHED,
                match_score=0.0,
                base_code=None,
                base_name=None,
                base_row_index=None,
                extracted=ext,
                confirmed=False,
                match_reason=best_reason if "best_reason" in locals() else "UNMATCHED",
            )
            unmatched_client.append(match_result)

        # --- PF Wage Derivation ---
        if ext.pf_wage is not None:
            pf_wage = ext.pf_wage
            pf_wage_source = "EXTRACTED"
        elif ext.pf_deduction is not None and ext.pf_deduction > 0:
            pf_wage = round(ext.pf_deduction / pf_rate)
            pf_wage_source = "DERIVED"
        else:
            pf_wage = None
            pf_wage_source = None

        match_result.pf_wage = pf_wage
        match_result.pf_wage_source = pf_wage_source

        # --- Carry over pay fields (None stays None, never 0 for missing) ---
        match_result.pay_days = ext.present_days
        match_result.gross_wage = ext.gross_wages
        match_result.esi_wage = ext.esi_wage

        matches.append(match_result)

    # --- Calculate totals ---
    matched_count = sum(
        1
        for m in matches
        if m.match_status in (MatchStatus.EXACT_PF, MatchStatus.FUZZY_HIGH)
    )
    needs_review_count = sum(
        1 for m in matches if m.match_status == MatchStatus.FUZZY_REVIEW
    )
    unmatched_count = sum(
        1 for m in matches if m.match_status == MatchStatus.UNMATCHED
    )
    confirmed_matches = [
        m
        for m in matches
        if m.confirmed and m.match_status != MatchStatus.UNMATCHED
    ]
    total_gross = sum(
        m.gross_wage for m in confirmed_matches if m.gross_wage is not None
    )
    total_pf_wage = sum(
        m.pf_wage for m in confirmed_matches if m.pf_wage is not None
    )
    total_esi_wage = sum(
        m.esi_wage for m in confirmed_matches if m.esi_wage is not None
    )

    return SessionSummary(
        session_id=session_id,
        base_employees=base_employees,
        matches=matches,
        unmatched_client=unmatched_client,
        matched=matched_count,
        needs_review=needs_review_count,
        unmatched=unmatched_count,
        total_gross=total_gross,
        total_pf_wage=total_pf_wage,
        total_esi_wage=total_esi_wage,
        extraction_notes=extraction_notes,
    )
