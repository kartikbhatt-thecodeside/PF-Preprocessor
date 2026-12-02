"""Unit tests for Independent Audit & Validation Engine."""

import openpyxl
from models.schemas import (
    AuditSeverity,
    BaseEmployee,
    ExtractedEmployee,
    MatchResult,
    MatchStatus,
    SessionSummary,
)
from services.audit_service import run_deterministic_audit, validate_session


def test_audit_catches_critical_anomalies():
    # 1. Employee with pay_days = 35 (impossible)
    # 2. Employee with pf_wage > gross_wage (20,000 > 15,000)
    # 3. Employee with conflicting PF No
    # 4. Clean compliant employee

    base_emps = [
        BaseEmployee(row_index=0, code="EMP01", name="RAMESH GUPTA", pf_no="MH/123/01"),
        BaseEmployee(row_index=1, code="EMP02", name="SURESH PATEL", pf_no="MH/123/02"),
        BaseEmployee(row_index=2, code="EMP03", name="DINESH SHAH", pf_no="MH/123/03"),
        BaseEmployee(row_index=3, code="EMP04", name="CLEAN EMPLOYEE", pf_no="MH/123/04"),
    ]

    matches = [
        # Anomaly 1: pay_days = 35
        MatchResult(
            base_row_index=0,
            base_code="EMP01",
            base_name="RAMESH GUPTA",
            extracted=ExtractedEmployee(raw_name="RAMESH GUPTA", present_days=35.0, gross_wages=15000.0),
            match_status=MatchStatus.EXACT_PF,
            match_score=100.0,
            pay_days=35.0,
            pf_wage=15000.0,
            gross_wage=15000.0,
            confirmed=True,
        ),
        # Anomaly 2: pf_wage (20,000) > gross_wage (15,000)
        MatchResult(
            base_row_index=1,
            base_code="EMP02",
            base_name="SURESH PATEL",
            extracted=ExtractedEmployee(raw_name="SURESH PATEL", present_days=30.0, gross_wages=15000.0),
            match_status=MatchStatus.EXACT_PF,
            match_score=100.0,
            pay_days=30.0,
            pf_wage=20000.0,  # GREATER THAN GROSS
            gross_wage=15000.0,
            confirmed=True,
        ),
        # Anomaly 3: Conflicting PF No (MH/999/99 vs base MH/123/03)
        MatchResult(
            base_row_index=2,
            base_code="EMP03",
            base_name="DINESH SHAH",
            extracted=ExtractedEmployee(raw_name="DINESH SHAH", pf_no="MH/999/99", present_days=30.0, gross_wages=20000.0),
            match_status=MatchStatus.FUZZY_HIGH,
            match_score=95.0,
            pay_days=30.0,
            pf_wage=15000.0,
            gross_wage=20000.0,
            confirmed=True,
        ),
        # Clean record
        MatchResult(
            base_row_index=3,
            base_code="EMP04",
            base_name="CLEAN EMPLOYEE",
            extracted=ExtractedEmployee(raw_name="CLEAN EMPLOYEE", pf_no="MH/123/04", present_days=30.0, gross_wages=18000.0, pf_deduction=1800.0),
            match_status=MatchStatus.EXACT_PF,
            match_score=100.0,
            pay_days=30.0,
            pf_wage=15000.0,
            gross_wage=18000.0,
            confirmed=True,
        ),
    ]

    summary = SessionSummary(
        session_id="test-session-1",
        base_employees=base_emps,
        matches=matches,
        unmatched_client=[],
        matched=4,
        needs_review=0,
        unmatched=0,
        total_gross=68000.0,
        total_pf_wage=65000.0,
    )

    issues = run_deterministic_audit(summary, pf_rate=0.12)
    critical_issues = [i for i in issues if i.severity == AuditSeverity.CRITICAL]

    assert len(critical_issues) >= 3

    # Check that pay_days > 31 was caught
    assert any(i.field == "pay_days" and i.employee_code == "EMP01" for i in critical_issues)
    # Check that pf_wage > gross_wage was caught
    assert any(i.field == "pf_wage" and i.employee_code == "EMP02" for i in critical_issues)
    # Check that PF No conflict was caught
    assert any(i.field == "pf_no" and i.employee_code == "EMP03" for i in critical_issues)

    print("\nAUDIT TEST 1 PASSED: All 3 critical compliance anomalies successfully caught!")


def test_clean_session_audit_passes():
    base_emps = [
        BaseEmployee(row_index=0, code="EMP01", name="NEHA SHARMA", pf_no="MH/123/01"),
    ]
    matches = [
        MatchResult(
            base_row_index=0,
            base_code="EMP01",
            base_name="NEHA SHARMA",
            extracted=ExtractedEmployee(raw_name="NEHA SHARMA", pf_no="MH/123/01", present_days=30.0, gross_wages=25000.0, pf_deduction=1800.0),
            match_status=MatchStatus.EXACT_PF,
            match_score=100.0,
            pay_days=30.0,
            pf_wage=15000.0,
            gross_wage=25000.0,
            confirmed=True,
        ),
    ]
    summary = SessionSummary(
        session_id="test-clean",
        base_employees=base_emps,
        matches=matches,
        unmatched_client=[],
        matched=1,
        needs_review=0,
        unmatched=0,
        total_gross=25000.0,
        total_pf_wage=15000.0,
    )

    issues = run_deterministic_audit(summary, pf_rate=0.12)
    critical = [i for i in issues if i.severity == AuditSeverity.CRITICAL]
    assert len(critical) == 0

    # Verify updated ₹25,000 PF ceiling: ₹22,000 PF Wage produces 0 ceiling warnings, ₹28,000 flags warning
    matches[0].pf_wage = 22000.0
    matches[0].gross_wage = 35000.0
    matches[0].extracted.pf_deduction = 2640.0
    issues_22k = run_deterministic_audit(summary, pf_rate=0.12)
    assert not any(i.issue_type == "STATUTORY_CEILING" for i in issues_22k), "₹22,000 should be under ₹25,000 cap"

    matches[0].pf_wage = 28000.0
    matches[0].extracted.pf_deduction = 3000.0
    issues_28k = run_deterministic_audit(summary, pf_rate=0.12)
    assert any(i.issue_type == "STATUTORY_CEILING" and "25,000" in i.description for i in issues_28k)

    print("AUDIT TEST 2 PASSED: Clean dataset & ₹25,000 PF ceiling validated!")


def test_latest_2026_epfo_guidelines():
    """Verify updated EPFO ECR 2.0 & Code on Social Security rules."""
    base_emps = [
        BaseEmployee(row_index=0, code="E01", name="AMIT SHARMA", pf_no="PF01", esi_no="3100112233"),
        BaseEmployee(row_index=1, code="E02", name="NEHA VERMA", pf_no="PF02", esi_no=None),
    ]
    matches = [
        # Row with low Basic ratio (<50% of Gross), missing ESI despite esi_no & Gross <= 21k,
        # fractional paise, fractional Pay Days (NCP notice), and bad UAN
        MatchResult(
            base_row_index=0,
            base_code="E01",
            base_name="AMIT SHARMA",
            extracted=ExtractedEmployee(
                raw_name="AMIT SHARMA",
                pf_no="PF01",
                uan_no="12345",  # Invalid UAN (not 12 digits)
                present_days=27.5,  # Fractional -> INFO EPFO_NCP_DAYS
                gross_wages=20000.0,
                pf_deduction=960.0,
            ),
            match_status=MatchStatus.EXACT_PF,
            match_score=100.0,
            pay_days=27.5,
            pf_wage=8000.5,  # Fractional paise & 40% < 50% Wage Code rule
            esi_wage=None,   # Missing ESIC despite registered esi_no & Gross <= 21,000
            gross_wage=20000.0,
            confirmed=True,
        ),
        # Duplicate attribution to row_index=1
        MatchResult(
            base_row_index=1,
            base_code="E02",
            base_name="NEHA VERMA",
            extracted=ExtractedEmployee(raw_name="NEHA VERMA", pf_no="PF02", present_days=0.0, gross_wages=5000.0),
            match_status=MatchStatus.EXACT_PF,
            match_score=100.0,
            pay_days=0.0,
            pf_wage=5000.0,
            gross_wage=5000.0,
            confirmed=True,
        ),
        MatchResult(
            base_row_index=1,
            base_code="E02",
            base_name="NEHA VERMA",
            extracted=ExtractedEmployee(raw_name="NEHA V", pf_no="PF02", present_days=30.0, gross_wages=15000.0),
            match_status=MatchStatus.FUZZY_HIGH,
            match_score=92.0,
            pay_days=30.0,
            pf_wage=12000.0,
            gross_wage=15000.0,
            confirmed=True,
        ),
    ]
    summary = SessionSummary(
        session_id="test-epfo-2026",
        base_employees=base_emps,
        matches=matches,
        unmatched_client=[],
        matched=3,
        needs_review=0,
        unmatched=0,
        total_gross=40000.0,
        total_pf_wage=25000.5,
    )

    issues = run_deterministic_audit(summary, pf_rate=0.12)
    types = {i.issue_type for i in issues}
    assert "DUPLICATE_ATTRIBUTION" in types
    assert "EPFO_NCP_DAYS" in types
    assert "WAGE_CODE_50_PERCENT" in types
    assert "ECR_ROUNDING" in types
    assert "ESIC_ELIGIBILITY" in types
    assert "UAN_FORMAT" in types
    assert "WAGE_WITH_ZERO_DAYS" in types

    print("AUDIT TEST 3 PASSED: All 2026 EPFO ECR 2.0 & Code on Social Security rules verified!")


def test_ai_audit_failure_resiliency_and_compact_format():
    """Verify compact target-column format, fingerprinting, and loud AI failure fallback."""
    import asyncio
    import os
    from unittest.mock import patch
    from services.audit_service import _format_compact_row_line, compute_audit_fingerprint

    base_emps = [
        BaseEmployee(row_index=0, code="E01", name="AMIT SHARMA", pf_no="PF01"),
    ]
    matches = [
        MatchResult(
            base_row_index=0,
            base_code="E01",
            base_name="AMIT SHARMA",
            extracted=ExtractedEmployee(raw_name="AMIT SHARMA", pf_no="PF01", present_days=30.0, gross_wages=20000.0),
            match_status=MatchStatus.EXACT_PF,
            match_score=100.0,
            pay_days=30.0,
            pf_wage=15000.0,
            esi_wage=20000.0,
            gross_wage=20000.0,
            confirmed=True,
        ),
    ]
    summary = SessionSummary(
        session_id="test-resiliency",
        base_employees=base_emps,
        matches=matches,
        unmatched_client=[],
        matched=1,
        needs_review=0,
        unmatched=0,
        total_gross=20000.0,
        total_pf_wage=15000.0,
    )

    line = _format_compact_row_line(0, matches[0], base_emps[0])
    assert line == "0|E01|AMIT SHARMA|AMIT SHARMA|EXACT_PF|PF01|PF01|30|15000|20000|20000"

    fp1 = compute_audit_fingerprint(summary, 0.12)
    fp2 = compute_audit_fingerprint(summary, 0.12)
    assert fp1 == fp2

    # When GEMINI_API_KEY is set and Gemini fails (e.g. 429 quota), validate_session
    # must explicitly mark ai_audit_status == 'FAILED' with error message while keeping overall_status PASSED
    prev_key = os.environ.get("GEMINI_API_KEY")
    try:
        os.environ["GEMINI_API_KEY"] = "AIzaSyDummyKeyForTest"
        with patch("services.audit_service.genai.Client", side_effect=RuntimeError("429 RESOURCE_EXHAUSTED")):
            rep = asyncio.run(validate_session(summary, pf_rate=0.12, enable_ai_agent=True))
            assert rep.ai_audit_status == "FAILED"
            assert "429 RESOURCE_EXHAUSTED" in (rep.ai_audit_error or "")
            assert rep.overall_status == "PASSED"
            assert "failed" in (rep.ai_auditor_summary or "").lower()
    finally:
        if prev_key is not None:
            os.environ["GEMINI_API_KEY"] = prev_key
        else:
            os.environ.pop("GEMINI_API_KEY", None)

    print("AUDIT TEST 4 PASSED: Compact AI format & loud AI failure resiliency verified!")


if __name__ == "__main__":
    test_audit_catches_critical_anomalies()
    test_clean_session_audit_passes()
    test_latest_2026_epfo_guidelines()
    test_ai_audit_failure_resiliency_and_compact_format()
