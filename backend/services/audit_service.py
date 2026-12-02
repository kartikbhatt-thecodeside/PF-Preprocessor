"""Independent Audit & Validation Service for Payroll and PF Challan processing.

Provides a 2-tier audit gate:
1. Deterministic Rule & Compliance Engine:
   - Mathematical invariants (e.g. pf_wage <= gross_wage, 0 <= pay_days <= 31)
   - Statutory Indian EPFO & ESIC thresholds (ceilings, rate checks)
   - Identity & PF account conflict detection
   - Human manual override discrepancy checks
2. Independent AI Auditor (Gemini):
   - Forensic analysis of human edits, name equivalences, and subtle anomalies.
"""

import asyncio
import hashlib
import json
import logging
import os
import re
from typing import Any
from rapidfuzz import fuzz
from google import genai
from google.genai import types

from config import Settings
from models.schemas import (
    AuditIssue,
    AuditReport,
    AuditSeverity,
    MatchResult,
    MatchStatus,
    SessionSummary,
)
from services.indian_name_matcher import match_indian_names

logger = logging.getLogger(__name__)

# Latest Indian Statutory Thresholds (EPFO 2025/2026 Revisions & Code on Social Security)
EPFO_WAGE_CEILING = 25000.0
LEGACY_EPFO_CEILING = 15000.0
ESIC_WAGE_CEILING = 21000.0
ESIC_PWD_CEILING = 25000.0
MIN_WAGE_CODE_RATIO = 0.495  # Code on Wages 50% Rule (with 0.5% rounding tolerance)


def run_deterministic_audit(summary: SessionSummary, pf_rate: float = 0.12) -> list[AuditIssue]:
    """Execute deterministic statutory, mathematical, and identity checks on final data."""
    issues: list[AuditIssue] = []

    # Map base employees for quick lookup & track duplicate attributions
    base_map = {b.row_index: b for b in summary.base_employees}
    seen_base_rows: dict[int, str] = {}

    for match in summary.matches:
        # Only audit rows that will actually be exported (confirmed and matched to base)
        if not match.confirmed or match.base_row_index is None:
            continue

        base_emp = base_map.get(match.base_row_index)
        code = match.base_code or (base_emp.code if base_emp else "UNKNOWN")
        name = match.base_name or (base_emp.name if base_emp else "UNKNOWN")
        extracted_name = match.extracted.raw_name

        # --- 0. Duplicate Base Employee Attribution Check ---
        if match.base_row_index in seen_base_rows:
            prev_ext = seen_base_rows[match.base_row_index]
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="name",
                    severity=AuditSeverity.CRITICAL,
                    issue_type="DUPLICATE_ATTRIBUTION",
                    description=(
                        f"Two different client rows ('{prev_ext}' and '{extracted_name}') are mapped to the same "
                        f"base employee '{name}'. Exporting will overwrite data and corrupt PF filing."
                    ),
                    suggested_action="Reject the incorrect duplicate match before exporting.",
                )
            )
        else:
            seen_base_rows[match.base_row_index] = extracted_name

        # --- 1. Pay Days Bounds & EPFO ECR Whole-Integer NCP Rule ---
        if match.pay_days is not None:
            if match.pay_days < 0:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="pay_days",
                        severity=AuditSeverity.CRITICAL,
                        issue_type="MATH_INVARIANT",
                        description=f"Negative pay days ({match.pay_days}) is impossible.",
                        suggested_action="Correct Pay Days to a positive value between 0 and 31.",
                    )
                )
            elif match.pay_days > 31:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="pay_days",
                        severity=AuditSeverity.CRITICAL,
                        issue_type="MATH_INVARIANT",
                        description=f"Pay days ({match.pay_days}) exceeds maximum possible days in any month (31).",
                        suggested_action="Verify attendance sheet. Typical typo for 30 or 31.",
                    )
                )
            elif not float(match.pay_days).is_integer():
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="pay_days",
                        severity=AuditSeverity.INFO,
                        issue_type="EPFO_NCP_DAYS",
                        description=(
                            f"Fractional Pay Days ({match.pay_days}) detected. Under EPFO ECR 2.0 rules, "
                            "NCP (Non-Contributory Period) days must be reported as whole integers on portal upload."
                        ),
                        suggested_action="Confirm payroll software rounds NCP days to an integer when generating ECR .txt.",
                    )
                )

        # --- 2. PF Wage vs Gross Wage Invariant ---
        if match.pf_wage is not None and match.gross_wage is not None:
            if match.pf_wage > match.gross_wage:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="pf_wage",
                        severity=AuditSeverity.CRITICAL,
                        issue_type="MATH_INVARIANT",
                        description=(
                            f"PF Wage (₹{match.pf_wage:,.2f}) cannot exceed Gross Wage "
                            f"(₹{match.gross_wage:,.2f}). In Indian EPF, PF wage is a component of gross."
                        ),
                        suggested_action="Adjust PF wage to not exceed gross wage, or verify if gross was misentered.",
                    )
                )

        # --- 3. ESI Wage vs Gross Wage Invariant ---
        if match.esi_wage is not None and match.gross_wage is not None:
            if match.esi_wage > match.gross_wage:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="esi_wage",
                        severity=AuditSeverity.CRITICAL,
                        issue_type="MATH_INVARIANT",
                        description=(
                            f"ESI Wage (₹{match.esi_wage:,.2f}) cannot exceed Gross Wage "
                            f"(₹{match.gross_wage:,.2f})."
                        ),
                        suggested_action="Adjust ESI wage to be less than or equal to Gross Wage.",
                    )
                )

        # --- 4. Statutory EPFO Wage Ceiling Check (₹25,000 per updated rules) ---
        if match.pf_wage is not None and match.pf_wage > EPFO_WAGE_CEILING:
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="pf_wage",
                    severity=AuditSeverity.WARNING,
                    issue_type="STATUTORY_CEILING",
                    description=(
                        f"PF Wage is ₹{match.pf_wage:,.2f}, which exceeds updated statutory cap of ₹25,000. "
                        "Confirm if client contributes on higher/actual wages or requires capping at ₹25,000."
                    ),
                    suggested_action="Verify if EPFO higher wage contribution agreement applies.",
                )
            )

        # --- 4b. Code on Wages / Social Security 50% Rule Check ---
        if (
            match.pf_wage is not None
            and match.pf_wage > 0
            and match.gross_wage is not None
            and match.gross_wage > 0
            and match.pf_wage < (match.gross_wage * MIN_WAGE_CODE_RATIO)
            and match.pf_wage not in (LEGACY_EPFO_CEILING, EPFO_WAGE_CEILING)
        ):
            pct = (match.pf_wage / match.gross_wage) * 100
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="pf_wage",
                    severity=AuditSeverity.WARNING,
                    issue_type="WAGE_CODE_50_PERCENT",
                    description=(
                        f"PF Wage (₹{match.pf_wage:,.2f}) is only {pct:.1f}% of Gross Wage (₹{match.gross_wage:,.2f}). "
                        "Under the Code on Wages 50% Rule, exempted allowances exceeding 50% of Gross must be added back to PF Wages unless capped."
                    ),
                    suggested_action="Verify Basic+DA structure against 50% Code on Wages floor or statutory ceiling.",
                )
            )

        # --- 4c. EPFO ECR Rupee Rounding Check ---
        for w_field, w_val, w_label in (
            ("pf_wage", match.pf_wage, "PF Wage"),
            ("esi_wage", match.esi_wage, "ESI Wage"),
            ("gross_wage", match.gross_wage, "Gross Wage"),
        ):
            if w_val is not None and not float(w_val).is_integer():
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field=w_field,
                        severity=AuditSeverity.WARNING,
                        issue_type="ECR_ROUNDING",
                        description=(
                            f"{w_label} (₹{w_val:,.2f}) contains fractional paise. EPFO ECR requires nearest-rupee whole numbers."
                        ),
                        suggested_action=f"Round {w_label} to nearest integer ({round(w_val)}) before ECR upload.",
                    )
                )

        # --- 5. Statutory ESIC Ceiling & Coverage Check (₹21,000 standard / ₹25,000 PwD) ---
        if match.esi_wage is not None and match.esi_wage > 0:
            if match.gross_wage is not None and match.gross_wage > ESIC_WAGE_CEILING:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="esi_wage",
                        severity=AuditSeverity.WARNING,
                        issue_type="STATUTORY_CEILING",
                        description=(
                            f"ESIC should be NA: Gross Wage (₹{match.gross_wage:,.2f}) exceeds the ₹21,000/month "
                            f"ESIC eligibility ceiling (unless PwD ₹25,000 cap or mid-period protection applies), yet ESI Wage is ₹{match.esi_wage:,.2f}."
                        ),
                        suggested_action="Confirm if employee is under mid-period ESIC contribution period protection/PwD category, otherwise clear ESI Wage to NA.",
                    )
                )
            elif match.esi_wage > ESIC_WAGE_CEILING:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="esi_wage",
                        severity=AuditSeverity.WARNING,
                        issue_type="STATUTORY_CEILING",
                        description=(
                            f"ESI Wage (₹{match.esi_wage:,.2f}) exceeds ESIC coverage ceiling of ₹21,000/month. "
                            "Employee may be exempt from ESIC deductions."
                        ),
                        suggested_action="Confirm if employee is eligible or exempt from ESI.",
                    )
                )
        elif (
            base_emp
            and base_emp.esi_no
            and match.gross_wage is not None
            and 0 < match.gross_wage <= ESIC_WAGE_CEILING
            and (match.pay_days or 0) > 0
        ):
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="esi_wage",
                    severity=AuditSeverity.WARNING,
                    issue_type="ESIC_ELIGIBILITY",
                    description=(
                        f"Employee has registered ESI No ({base_emp.esi_no}) and Gross Wage (₹{match.gross_wage:,.2f}) ≤ ₹21,000, "
                        "yet ESI Wage is missing/0."
                    ),
                    suggested_action="Verify if employee should have ESIC wages reported this month.",
                )
            )

        # --- 5b. ESIC Deduction vs ESI Wage Discrepancy (0.75%) ---
        if match.extracted.esic_deduction is not None and match.esi_wage is not None:
            expected_esic_amt = round(match.esi_wage * 0.0075)
            if abs(match.extracted.esic_deduction - expected_esic_amt) > 5.0:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="esi_wage",
                        severity=AuditSeverity.WARNING,
                        issue_type="MATHEMATICAL_DISCREPANCY",
                        description=(
                            f"ESIC employee deduction (₹{match.extracted.esic_deduction:,.2f}) does not match "
                            f"0.75% of ESI Wage ₹{match.esi_wage:,.2f} (expected ~₹{expected_esic_amt:,.2f})."
                        ),
                        suggested_action="Verify ESI wage vs ESIC deduction column classification.",
                    )
                )

        # --- 6. PF Deduction vs PF Wage Discrepancy ---
        if match.extracted.pf_deduction is not None and match.pf_wage is not None:
            expected_wage = round(match.extracted.pf_deduction / pf_rate)
            # Allow capped contributions at ₹15,000 or ₹25,000 when actual PF wage exceeds cap
            is_capped_contribution = (
                match.pf_wage > expected_wage
                and any(abs(expected_wage - cap) <= 5.0 for cap in (15000, 25000))
            )
            if (
                abs(match.pf_wage - expected_wage) > 5.0
                and match.pf_wage not in (15000, 25000)
                and not is_capped_contribution
            ):
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="pf_wage",
                        severity=AuditSeverity.WARNING,
                        issue_type="MATHEMATICAL_DISCREPANCY",
                        description=(
                            f"Current PF wage (₹{match.pf_wage:,.2f}) does not match source PF deduction "
                            f"(₹{match.extracted.pf_deduction:,.2f} at {pf_rate*100:.0f}% implies ₹{expected_wage:,.2f})."
                        ),
                        suggested_action="Verify whether this discrepancy was an intentional manual override.",
                    )
                )

        # --- 7. Identity & Conflict Check (PF No Mismatch) ---
        if base_emp and base_emp.pf_no and match.extracted.pf_no:
            norm_b = re.sub(r"[\s/-]+", "", base_emp.pf_no.upper())
            norm_e = re.sub(r"[\s/-]+", "", match.extracted.pf_no.upper())
            if norm_b != norm_e:
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="pf_no",
                        severity=AuditSeverity.CRITICAL,
                        issue_type="IDENTITY_CONFLICT",
                        description=(
                            f"PF Number clash! Base has '{base_emp.pf_no}' but matched client row has "
                            f"'{match.extracted.pf_no}'. This risks depositing funds to the wrong employee!"
                        ),
                        suggested_action="Reject this match or verify employee PF account details immediately.",
                    )
                )

        # --- 7b. UAN 12-Digit Format Validation (EPFO ECR 2.0 Requirement) ---
        if match.extracted.uan_no:
            clean_uan = re.sub(r"\s+", "", str(match.extracted.uan_no))
            if not re.match(r"^\d{12}$", clean_uan):
                issues.append(
                    AuditIssue(
                        employee_code=code,
                        employee_name=name,
                        base_row_index=match.base_row_index,
                        field="uan_no",
                        severity=AuditSeverity.WARNING,
                        issue_type="UAN_FORMAT",
                        description=(
                            f"Invalid 12-digit UAN ('{match.extracted.uan_no}'). EPFO ECR 2.0 rejects non-12-digit or truncated UANs."
                        ),
                        suggested_action="Verify full 12-digit UAN on EPFO employer portal before upload.",
                    )
                )

        # --- 8. Dangerous Low-Confidence Name Match ---
        name_sim, name_reason = match_indian_names(extracted_name, name)
        if name_sim < 70.0:
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="name",
                    severity=AuditSeverity.CRITICAL,
                    issue_type="LOW_SIMILARITY_MATCH",
                    description=(
                        f"Confirmed match has unacceptable name compatibility ({name_sim}% - {name_reason}): "
                        f"Base '{name}' vs Client '{extracted_name}'. Sole surname or unrelated names cannot match."
                    ),
                    suggested_action="Reject this match or verify identity via employee code, PF/UAN number.",
                )
            )

        # --- 9. Active Employee with Missing PF Wage ---
        if base_emp and base_emp.pf_no and (match.pay_days or 0) > 0 and match.pf_wage is None:
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="pf_wage",
                    severity=AuditSeverity.WARNING,
                    issue_type="MISSING_DATA",
                    description=(
                        f"Employee worked {match.pay_days} days and has registered PF No, but PF Wage is empty. "
                        "May cause EPFO portal upload validation rejection."
                    ),
                    suggested_action="Provide PF wage or enter 0 if exempt this month.",
                )
            )

        # --- 9b. Zero-Day / Zero-Wage Consistency Checks ---
        if match.pay_days is not None and match.pay_days > 0 and (
            match.gross_wage == 0 or match.pf_wage == 0
        ):
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="pf_wage",
                    severity=AuditSeverity.WARNING,
                    issue_type="ZERO_WAGE_WITH_DAYS",
                    description=(
                        f"Employee has {match.pay_days} pay days but ₹0 Gross/PF Wage. Confirm if unpaid leave or missing data."
                    ),
                    suggested_action="Set Pay Days to 0 (full NCP) or enter earned wages.",
                )
            )
        elif match.pay_days is not None and match.pay_days == 0 and (
            (match.gross_wage or 0) > 0 or (match.pf_wage or 0) > 0
        ):
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="pay_days",
                    severity=AuditSeverity.WARNING,
                    issue_type="WAGE_WITH_ZERO_DAYS",
                    description=(
                        f"Employee has 0 Pay Days yet non-zero wages (PF ₹{match.pf_wage or 0:,.2f} / Gross ₹{match.gross_wage or 0:,.2f}). "
                        "EPFO ECR 2.0 flags full-month NCP with active wages unless it is arrear/settlement pay."
                    ),
                    suggested_action="Verify payable days or mark remark as arrear payment.",
                )
            )

    return issues


def compute_audit_fingerprint(summary: SessionSummary, pf_rate: float = 0.12) -> str:
    """Compute a deterministic SHA-256 fingerprint of the final exportable dataset."""
    payload = [
        {
            "pf_rate": pf_rate,
            "has_key": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
        }
    ]
    for m in summary.matches:
        if not m.confirmed or m.base_row_index is None or m.match_status == MatchStatus.UNMATCHED:
            continue
        payload.append(
            {
                "r": m.base_row_index,
                "c": m.base_code,
                "bn": m.base_name,
                "cn": m.extracted.raw_name,
                "st": m.match_status.value,
                "pd": m.pay_days,
                "pw": m.pf_wage,
                "ew": m.esi_wage,
                "gw": m.gross_wage,
            }
        )
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _format_compact_row_line(idx: int, m: MatchResult, base_emp: Any) -> str:
    """Format strictly the identity + 4 exported target columns in compact pipe-delimited text."""
    code = (m.base_code or (base_emp.code if base_emp else "") or "").replace("|", " ")
    b_name = (m.base_name or (base_emp.name if base_emp else "") or "").replace("|", " ")
    c_name = (m.extracted.raw_name or "").replace("|", " ")
    b_pf = (base_emp.pf_no if base_emp and base_emp.pf_no else "").replace("|", " ")
    c_pf = (m.extracted.pf_no or "").replace("|", " ")
    days = "" if m.pay_days is None else f"{m.pay_days:g}"
    pw = "" if m.pf_wage is None else f"{m.pf_wage:g}"
    ew = "" if m.esi_wage is None else f"{m.esi_wage:g}"
    gw = "" if m.gross_wage is None else f"{m.gross_wage:g}"
    return f"{idx}|{code}|{b_name}|{c_name}|{m.match_status.value}|{b_pf}|{c_pf}|{days}|{pw}|{ew}|{gw}"


async def run_ai_audit_agent(
    summary: SessionSummary,
    deterministic_issues: list[AuditIssue],
    pf_rate: float = 0.12,
) -> tuple[str | None, list[AuditIssue], str, str | None]:
    """Run an independent full-roster LLM forensic audit over ALL confirmed exported rows.

    Targets strictly the identity columns + 4 exported wage columns (`pay_days`,
    `pf_wage`, `esi_wage`, `gross_wage`) in compact pipe-delimited batches to
    save tokens/time while covering 100% of employees.

    Returns:
        (ai_summary, ai_issues, ai_status, ai_error)
        where ai_status is 'PASSED' | 'FAILED' | 'SKIPPED'.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None, [], "SKIPPED", None

    base_map = {b.row_index: b for b in summary.base_employees}
    compact_rows: list[str] = []
    for idx, m in enumerate(summary.matches):
        if not m.confirmed or m.base_row_index is None or m.match_status == MatchStatus.UNMATCHED:
            continue
        base_emp = base_map.get(m.base_row_index)
        compact_rows.append(_format_compact_row_line(idx, m, base_emp))

    if not compact_rows:
        return "No confirmed employee rows to inspect.", [], "PASSED", None

    response_schema = {
        "type": "OBJECT",
        "properties": {
            "summary": {"type": "STRING"},
            "ai_detected_issues": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "employee_name": {"type": "STRING"},
                        "severity": {"type": "STRING", "enum": ["CRITICAL", "WARNING"]},
                        "issue_type": {"type": "STRING"},
                        "description": {"type": "STRING"},
                        "suggested_action": {"type": "STRING"},
                    },
                    "required": ["employee_name", "severity", "description"],
                },
            },
        },
        "required": ["summary", "ai_detected_issues"],
    }

    batch_size = 120
    batches = [compact_rows[i : i + batch_size] for i in range(0, len(compact_rows), batch_size)]

    async def _audit_batch(batch_idx: int, lines: list[str]) -> dict:
        table_block = (
            "row|code|base_name|client_name|match_status|base_pf|client_pf|pay_days|pf_wage|esi_wage|gross_wage\n"
            + "\n".join(lines)
        )
        prompt = f"""You are an Independent Forensic Payroll & EPFO Compliance Auditor.
Inspect batch {batch_idx + 1}/{len(batches)} of finalized records that will be written to Excel Columns E (pay_days), F (pf_wage), G (esi_wage), H (gross_wage).

Context:
- PF contribution rate: {pf_rate * 100:.1f}%, EPFO statutory wage cap: ₹25,000, ESIC Gross limit: ₹21,000
- Total confirmed employees in run: {len(compact_rows)} (deterministic findings so far: {len(deterministic_issues)})

Compact Exported Rows:
{table_block}

FORENSIC CHECKS (flag ONLY real anomalies, do not invent issues):
1. WRONG-PERSON ATTRIBUTION (CRITICAL): Did client_name get matched to a DIFFERENT person in base_name (e.g., different first name, opposite gender, father/husband mismatch, or base_pf != client_pf)?
2. IMPLAUSIBLE EXPORT VALUES (CRITICAL/WARNING): Wage values wildly inconsistent with pay_days (e.g. 1–3 days worked with full ₹25,000 wage, or extra zero typo like ₹2,50,000), or pf_wage > gross_wage.
3. STATUTORY / REVIEW OVERSIGHT (WARNING): Gross > ₹21,000 with active esi_wage, or human review rows that look risky.
"""

        def _call_batch() -> str:
            client = genai.Client(api_key=api_key)
            last_exc: Exception | None = None
            for model_id in dict.fromkeys((Settings.GEMINI_MODEL, *Settings.GEMINI_FALLBACK_MODELS)):
                try:
                    resp = client.models.generate_content(
                        model=model_id,
                        contents=[prompt],
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            response_schema=response_schema,
                        ),
                    )
                    return resp.text
                except Exception as exc:
                    last_exc = exc
                    if "404" in str(exc) or "NOT_FOUND" in str(exc):
                        continue
                    raise
            if last_exc:
                raise last_exc
            raise RuntimeError("No Gemini model available")

        raw_text = await asyncio.to_thread(_call_batch)
        return json.loads(raw_text)

    try:
        batch_results = await asyncio.gather(
            *[_audit_batch(i, b) for i, b in enumerate(batches)]
        )
        summaries: list[str] = []
        additional_issues: list[AuditIssue] = []

        for data in batch_results:
            if data.get("summary"):
                summaries.append(str(data["summary"]).strip())
            for item in data.get("ai_detected_issues", []):
                sev = AuditSeverity.CRITICAL if item.get("severity") == "CRITICAL" else AuditSeverity.WARNING
                additional_issues.append(
                    AuditIssue(
                        employee_name=item.get("employee_name"),
                        severity=sev,
                        issue_type=item.get("issue_type", "AI_FORENSIC_FINDING"),
                        description=f"[AI Auditor] {item.get('description')}",
                        suggested_action=item.get("suggested_action"),
                    )
                )

        combined_summary = " ".join(summaries).strip() or f"AI audited all {len(compact_rows)} confirmed records cleanly."
        return combined_summary, additional_issues, "PASSED", None

    except Exception as exc:
        err_msg = str(exc).strip()
        if len(err_msg) > 180:
            err_msg = err_msg[:177] + "..."
        logger.warning(f"AI audit agent failed: {err_msg}")
        return None, [], "FAILED", err_msg


async def validate_session(
    summary: SessionSummary,
    pf_rate: float = 0.12,
    enable_ai_agent: bool = True,
) -> AuditReport:
    """Run full two-tier validation and return a consolidated AuditReport."""
    # 1. Deterministic Audit
    deterministic_issues = run_deterministic_audit(summary, pf_rate)

    ai_summary = None
    ai_issues: list[AuditIssue] = []
    ai_status = "SKIPPED"
    ai_error: str | None = None

    # 2. Independent AI Auditor (if enabled and API key is configured)
    if enable_ai_agent:
        ai_summary, ai_issues, ai_status, ai_error = await run_ai_audit_agent(
            summary, deterministic_issues, pf_rate
        )

    all_issues = deterministic_issues + ai_issues

    critical_count = sum(1 for i in all_issues if i.severity == AuditSeverity.CRITICAL)
    warning_count = sum(1 for i in all_issues if i.severity == AuditSeverity.WARNING)

    # Calculate overall health score
    confirmed_count = sum(
        1
        for m in summary.matches
        if m.confirmed and m.base_row_index is not None and m.match_status != MatchStatus.UNMATCHED
    )
    base_score = 100
    base_score -= critical_count * 25
    base_score -= warning_count * 5
    audit_score = max(0, min(100, base_score))

    if critical_count > 0:
        overall_status = "CRITICAL_BLOCKED"
    elif warning_count > 0:
        overall_status = "WARNING"
    else:
        overall_status = "PASSED"

    if not ai_summary:
        if ai_status == "FAILED":
            ai_summary = (
                f"AI Forensic Check failed ({ai_error}). "
                f"Deterministic compliance rules completed ({critical_count} critical, {warning_count} warnings)."
            )
        elif overall_status == "PASSED":
            ai_summary = "All statutory, mathematical, and identity audit checks passed. Final dataset is clean and ready for EPFO export."
        elif overall_status == "CRITICAL_BLOCKED":
            ai_summary = f"Audit detected {critical_count} critical compliance blockers that must be resolved prior to export."
        else:
            ai_summary = f"Audit completed with {warning_count} non-blocking statutory warnings recommended for review."

    return AuditReport(
        session_id=summary.session_id,
        overall_status=overall_status,
        audit_score=audit_score,
        total_checks=len(all_issues),
        critical_count=critical_count,
        warning_count=warning_count,
        issues=all_issues,
        ai_auditor_summary=ai_summary,
        ai_audit_status=ai_status,
        ai_audit_error=ai_error,
        human_decisions_reviewed=confirmed_count,
    )
