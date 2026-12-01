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

import json
import logging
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


def run_deterministic_audit(summary: SessionSummary, pf_rate: float = 0.12) -> list[AuditIssue]:
    """Execute deterministic statutory, mathematical, and identity checks on final data."""
    issues: list[AuditIssue] = []

    # Map base employees for quick lookup
    base_map = {b.row_index: b for b in summary.base_employees}

    for match in summary.matches:
        # Only audit rows that will actually be exported (confirmed and matched to base)
        if not match.confirmed or match.base_row_index is None:
            continue

        base_emp = base_map.get(match.base_row_index)
        code = match.base_code or (base_emp.code if base_emp else "UNKNOWN")
        name = match.base_name or (base_emp.name if base_emp else "UNKNOWN")
        extracted_name = match.extracted.raw_name

        # --- 1. Pay Days Bounds Check ---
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

        # --- 4. Statutory EPFO Wage Ceiling Check (₹15,000) ---
        if match.pf_wage is not None and match.pf_wage > 15000:
            issues.append(
                AuditIssue(
                    employee_code=code,
                    employee_name=name,
                    base_row_index=match.base_row_index,
                    field="pf_wage",
                    severity=AuditSeverity.WARNING,
                    issue_type="STATUTORY_CEILING",
                    description=(
                        f"PF Wage is ₹{match.pf_wage:,.2f}, which exceeds standard statutory cap of ₹15,000. "
                        "Confirm if client contributes on higher/actual wages or requires capping at ₹15,000."
                    ),
                    suggested_action="Verify if EPFO higher wage contribution agreement applies.",
                )
            )

        # --- 5. Statutory ESIC Ceiling Check (Gross > ₹21,000 or ESI Wage > ₹21,000) ---
        if match.esi_wage is not None and match.esi_wage > 0:
            if match.gross_wage is not None and match.gross_wage > 21000:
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
                            f"ESIC eligibility ceiling, yet ESI Wage is ₹{match.esi_wage:,.2f}."
                        ),
                        suggested_action="Confirm if employee is under mid-period ESIC contribution period protection, otherwise clear ESI Wage to blank/NA.",
                    )
                )
            elif match.esi_wage > 21000:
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
            # If wage differs significantly from deduction / pf_rate
            if abs(match.pf_wage - expected_wage) > 5.0 and match.pf_wage != 15000:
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

    return issues


async def run_ai_audit_agent(
    summary: SessionSummary,
    deterministic_issues: list[AuditIssue],
    pf_rate: float = 0.12,
) -> tuple[str | None, list[AuditIssue]]:
    """Run an independent LLM forensic audit pass over confirmed records and human decisions."""
    try:
        client = genai.Client()

        # Build payload of confirmed rows and human decisions for the auditor
        confirmed_records = []
        base_map = {b.row_index: b for b in summary.base_employees}

        for m in summary.matches:
            if not m.confirmed or m.base_row_index is None:
                continue
            b = base_map.get(m.base_row_index)
            confirmed_records.append({
                "base_code": m.base_code or (b.code if b else ""),
                "base_name": m.base_name or (b.name if b else ""),
                "client_extracted_name": m.extracted.raw_name,
                "match_status": m.match_status.value,
                "match_score": m.match_score,
                "pay_days": m.pay_days,
                "pf_wage": m.pf_wage,
                "pf_wage_source": m.pf_wage_source,
                "esi_wage": m.esi_wage,
                "gross_wage": m.gross_wage,
                "basic_wages": m.extracted.basic_wages,
                "client_pf_deduction": m.extracted.pf_deduction,
                "client_pf_no": m.extracted.pf_no,
                "classification_confidence": m.extracted.classification_confidence,
                "classification_reasoning": m.extracted.classification_reasoning,
            })

        # Don't overload prompt if large; take key sample or summarize
        sample_records = confirmed_records[:60]

        audit_prompt = f"""You are an Independent Forensic Payroll & EPFO Compliance Auditor.
Your task is to independently review this finalized payroll challan dataset before it is submitted to the Indian EPFO portal.

Context:
- Standard PF contribution rate: {pf_rate * 100:.1f}%
- Pre-identified deterministic issues count: {len(deterministic_issues)}
- Total confirmed records: {len(confirmed_records)}
- Sample of finalized records:
{json.dumps(sample_records, indent=2)}

Please perform an independent forensic audit:
1. Examine if any client names were wrongly matched to base employees (e.g. father's name or completely different family names).
2. Check if wage numbers look plausible relative to present days (e.g. 1 day worked with full ₹15,000 wage without proration, or accidental typos like ₹1,50,000).
3. Check for any patterns of human reviewer oversight.

Return a JSON object adhering to this schema:
{{
  "summary": "2-3 sentence executive assessment of overall compliance health and readiness for export",
  "ai_detected_issues": [
    {{
      "employee_name": "Name",
      "severity": "CRITICAL" | "WARNING",
      "issue_type": "string",
      "description": "Specific finding and why it risks statutory compliance",
      "suggested_action": "Recommended remediation"
    }}
  ]
}}
"""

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

        response = client.models.generate_content(
            model=Settings.GEMINI_MODEL,
            contents=[audit_prompt],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=response_schema,
            ),
        )

        data = json.loads(response.text)
        ai_summary = data.get("summary")
        additional_issues: list[AuditIssue] = []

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

        return ai_summary, additional_issues

    except Exception as exc:
        logger.info(f"AI audit agent skipped or unavailable: {exc}")
        return None, []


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

    # 2. Independent AI Auditor (if enabled)
    if enable_ai_agent:
        ai_summary, ai_issues = await run_ai_audit_agent(
            summary, deterministic_issues, pf_rate
        )

    all_issues = deterministic_issues + ai_issues

    critical_count = sum(1 for i in all_issues if i.severity == AuditSeverity.CRITICAL)
    warning_count = sum(1 for i in all_issues if i.severity == AuditSeverity.WARNING)

    # Calculate overall health score
    confirmed_count = sum(1 for m in summary.matches if m.confirmed and m.base_row_index is not None)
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
        if overall_status == "PASSED":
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
        human_decisions_reviewed=confirmed_count,
    )
