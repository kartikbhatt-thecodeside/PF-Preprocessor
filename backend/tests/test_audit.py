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

    print("AUDIT TEST 2 PASSED: Clean dataset validated with zero critical issues!")


if __name__ == "__main__":
    test_audit_catches_critical_anomalies()
    test_clean_session_audit_passes()
