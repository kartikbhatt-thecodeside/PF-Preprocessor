"""Deterministic matching & PF wage rules engine."""

from models.schemas import (
    BaseEmployee,
    ExtractedEmployee,
    MatchCandidate,
    MatchResult,
    MatchStatus,
    SessionSummary,
)
from services.indian_name_matcher import match_indian_names


def _to_candidate(base: BaseEmployee, score: float, is_newest: bool = False) -> MatchCandidate:
    return MatchCandidate(
        base_row_index=base.row_index,
        base_code=base.code,
        base_name=base.name,
        category=base.category,
        pf_no=base.pf_no,
        esi_no=base.esi_no,
        score=score,
        is_newest=is_newest,
    )


def match_employees(
    base_employees: list[BaseEmployee],
    extracted: list[ExtractedEmployee],
    pf_rate: float = 0.12,
    session_id: str = "",
    extraction_notes: str | None = None,
) -> SessionSummary:
    """Match extracted employees against the base template roster.

    Matching rules:
        - Pass 1 (Exact PF No): Scans base rows bottom-to-top. If multiple unconsumed
          base rows share the exact same PF No and compatible name, presents all of
          them for review while pre-selecting the bottom-most (newest) entry.
        - Pass 2 (Indian Name Matching, bottom-to-top):
            * Scans `reversed(base_employees)` so newer entries at the bottom of
              an outdated master take priority over older entries at the top.
            * If >=2 unconsumed base rows tie cleanly in the top match tier (e.g.,
              duplicate employee names in Base), or multiple client rows contend for
              the same base candidate pool, flags `FUZZY_REVIEW` (`confirmed=False`)
              with `candidate_matches` ordered newest-first so the user confirms
              which row to keep; unchosen base rows are removed on export.
    """
    bottom_up_base = list(reversed(base_employees))
    matched_base_indices: set[int] = set()
    initial_results: list[MatchResult | None] = [None] * len(extracted)

    # --- Pass 1: Tier 1 Exact PF No match (bottom-up scan) ---
    for ext_idx, ext in enumerate(extracted):
        if ext.pf_no is None or not ext.pf_no.strip():
            continue
        norm_ext_pf = ext.pf_no.strip().upper()
        pf_hits: list[tuple[BaseEmployee, float, str]] = []
        for base in bottom_up_base:
            if base.row_index in matched_base_indices:
                continue
            if base.pf_no is not None and base.pf_no.strip():
                if base.pf_no.strip().upper() == norm_ext_pf:
                    name_sc, name_rsn = match_indian_names(ext.raw_name, base.name)
                    pf_hits.append((base, name_sc, name_rsn))

        if not pf_hits:
            continue

        # Prefer bottom-most PF match with compatible name (>= 70), else bottom-most PF hit
        compatible_hits = [h for h in pf_hits if h[1] >= 70.0]
        if len(compatible_hits) >= 2:
            chosen_base, chosen_sc, _ = compatible_hits[0]
            candidates = [
                _to_candidate(b, sc, is_newest=(i == 0))
                for i, (b, sc, _) in enumerate(compatible_hits)
            ]
            initial_results[ext_idx] = MatchResult(
                match_status=MatchStatus.FUZZY_REVIEW,
                match_score=100.0,
                base_code=chosen_base.code,
                base_name=chosen_base.name,
                base_row_index=chosen_base.row_index,
                extracted=ext,
                confirmed=False,
                match_reason="DUPLICATE_PF_IN_BASE",
                candidate_matches=candidates,
            )
            matched_base_indices.add(chosen_base.row_index)
        else:
            chosen_base, name_sc, name_rsn = compatible_hits[0] if compatible_hits else pf_hits[0]
            is_safe_name = name_sc >= 70.0
            initial_results[ext_idx] = MatchResult(
                match_status=MatchStatus.EXACT_PF if is_safe_name else MatchStatus.FUZZY_REVIEW,
                match_score=100.0 if is_safe_name else 70.0,
                base_code=chosen_base.code,
                base_name=chosen_base.name,
                base_row_index=chosen_base.row_index,
                extracted=ext,
                confirmed=is_safe_name,
                match_reason="EXACT_PF_MATCH" if is_safe_name else f"PF_MATCH_BUT_NAME_CONFLICT ({name_rsn})",
            )
            matched_base_indices.add(chosen_base.row_index)

    # --- Pass 2: Evaluate name candidates across all remaining Base rows ---
    # Gather full top-tier candidate lists before consuming so client-side duplicate names
    # are detected accurately instead of silently auto-matching leftovers.
    pf_locked_indices = set(matched_base_indices)
    pending_name_pools: dict[int, tuple[float, str, list[tuple[BaseEmployee, float, str]]]] = {}
    base_contention_counts: dict[int, int] = {}

    for ext_idx, ext in enumerate(extracted):
        if initial_results[ext_idx] is not None:
            continue

        scored_hits: list[tuple[BaseEmployee, float, str]] = []
        best_score = 0.0
        best_reason = "NO_MATCH"

        for base in bottom_up_base:
            if base.row_index in pf_locked_indices:
                continue
            score, reason = match_indian_names(ext.raw_name, base.name)
            if score >= 75.0:
                scored_hits.append((base, score, reason))
            if score > best_score:
                best_score = score
                best_reason = reason

        if best_score >= 90.0:
            # All candidates in high tier (>= 90); e.g. identical names or close variations
            top_hits = [h for h in scored_hits if h[1] >= 90.0]
        elif best_score >= 75.0:
            top_hits = [h for h in scored_hits if h[1] >= best_score - 5.0]
        else:
            top_hits = []

        # Keep bottom-up order on equal score, prioritizing highest score first
        top_hits.sort(key=lambda h: (-h[1], -h[0].row_index))

        pending_name_pools[ext_idx] = (best_score, best_reason, top_hits)
        for base, _, _ in top_hits:
            base_contention_counts[base.row_index] = base_contention_counts.get(base.row_index, 0) + 1

    # Assign remaining client rows (bottom-up priority)
    for ext_idx, ext in enumerate(extracted):
        if initial_results[ext_idx] is not None:
            continue

        best_score, best_reason, top_hits = pending_name_pools[ext_idx]
        if not top_hits:
            initial_results[ext_idx] = MatchResult(
                match_status=MatchStatus.UNMATCHED,
                match_score=0.0,
                base_code=None,
                base_name=None,
                base_row_index=None,
                extracted=ext,
                confirmed=False,
                match_reason=best_reason,
            )
            continue

        # Select first unconsumed candidate (bottom-most / highest score), fallback to top candidate if all consumed
        available_hits = [h for h in top_hits if h[0].row_index not in matched_base_indices]
        chosen_base, chosen_score, chosen_reason = available_hits[0] if available_hits else top_hits[0]

        has_multiple_base_matches = len(top_hits) >= 2
        has_client_contention = any(base_contention_counts.get(b.row_index, 0) >= 2 for b, _, _ in top_hits)

        if has_multiple_base_matches or has_client_contention:
            candidates = [
                _to_candidate(b, sc, is_newest=(i == 0))
                for i, (b, sc, _) in enumerate(top_hits)
            ]
            reason_code = (
                "AMBIGUOUS_DUPLICATE_NAME"
                if (has_client_contention and not has_multiple_base_matches)
                else "DUPLICATE_BASE_NAME"
                if (has_multiple_base_matches and not has_client_contention)
                else "AMBIGUOUS_DUPLICATE_NAME"
            )
            initial_results[ext_idx] = MatchResult(
                match_status=MatchStatus.FUZZY_REVIEW,
                match_score=chosen_score,
                base_code=chosen_base.code,
                base_name=chosen_base.name,
                base_row_index=chosen_base.row_index,
                extracted=ext,
                confirmed=False,
                match_reason=reason_code,
                candidate_matches=candidates,
            )
            matched_base_indices.add(chosen_base.row_index)
        elif chosen_score >= 90.0:
            initial_results[ext_idx] = MatchResult(
                match_status=MatchStatus.FUZZY_HIGH,
                match_score=chosen_score,
                base_code=chosen_base.code,
                base_name=chosen_base.name,
                base_row_index=chosen_base.row_index,
                extracted=ext,
                confirmed=True,
                match_reason=chosen_reason,
            )
            matched_base_indices.add(chosen_base.row_index)
        else:
            initial_results[ext_idx] = MatchResult(
                match_status=MatchStatus.FUZZY_REVIEW,
                match_score=chosen_score,
                base_code=chosen_base.code,
                base_name=chosen_base.name,
                base_row_index=chosen_base.row_index,
                extracted=ext,
                confirmed=False,
                match_reason=chosen_reason,
                candidate_matches=[_to_candidate(chosen_base, chosen_score, is_newest=True)],
            )
            matched_base_indices.add(chosen_base.row_index)

    # --- Finalize wages & totals in original extracted order ---
    matches: list[MatchResult] = []
    unmatched_client: list[MatchResult] = []

    for ext, match_result in zip(extracted, initial_results):
        assert match_result is not None

        if match_result.match_status == MatchStatus.UNMATCHED:
            unmatched_client.append(match_result)

        # PF Wage Derivation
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

        # Carry over pay fields (None stays None, never 0 for missing)
        match_result.pay_days = ext.present_days
        match_result.gross_wage = ext.gross_wages
        match_result.esi_wage = ext.esi_wage

        matches.append(match_result)

    # Calculate totals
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
