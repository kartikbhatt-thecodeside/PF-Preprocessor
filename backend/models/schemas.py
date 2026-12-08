"""Pydantic v2 schemas for the Payroll & PF Challan Pre-Processor."""

from enum import Enum

from pydantic import BaseModel


# ---------------------------------------------------------------------------
# Client
# ---------------------------------------------------------------------------


class ClientConfig(BaseModel):
    """Configuration for a payroll client."""

    id: int | None = None
    name: str
    pf_rate: float = 0.12
    esi_rate: float = 0.0075


# ---------------------------------------------------------------------------
# Extraction (from client files)
# ---------------------------------------------------------------------------


class ExtractedEmployee(BaseModel):
    """An employee record extracted from a client payroll file."""

    raw_name: str
    pf_no: str | None = None
    uan_no: str | None = None
    present_days: float | None = None
    gross_wages: float | None = None
    basic_wages: float | None = None
    pf_deduction: float | None = None
    pf_wage: float | None = None
    esi_wage: float | None = None
    esic_deduction: float | None = None
    esic_wage_status: str | None = None
    esic_employee_amount_calculated: float | None = None
    pf_employee_amount_calculated: float | None = None
    pf_employer_amount_calculated: float | None = None
    classification_confidence: str | None = None
    classification_reasoning: str | None = None
    remarks: str | None = None


class ExtractionResult(BaseModel):
    """Result of extracting employee data from a client file."""

    employees: list[ExtractedEmployee]
    extraction_notes: str | None = None


# ---------------------------------------------------------------------------
# Matching
# ---------------------------------------------------------------------------


class MatchStatus(str, Enum):
    """Status of an employee match between base and client data."""

    EXACT_PF = "EXACT_PF"
    FUZZY_HIGH = "FUZZY_HIGH"
    FUZZY_REVIEW = "FUZZY_REVIEW"
    UNMATCHED = "UNMATCHED"


class MatchCandidate(BaseModel):
    """Candidate Base employee row presented when duplicate/ambiguous names exist in Base."""

    base_row_index: int
    base_code: str
    base_name: str
    category: str | None = None
    pf_no: str | None = None
    esi_no: str | None = None
    score: float = 0.0
    is_newest: bool = False


class MatchResult(BaseModel):
    """Result of matching an extracted employee to a base employee."""

    base_row_index: int | None = None
    base_code: str | None = None
    base_name: str | None = None
    extracted: ExtractedEmployee
    match_status: MatchStatus
    match_score: float | None = None
    pay_days: float | None = None
    pf_wage: float | None = None
    pf_wage_source: str | None = None
    esi_wage: float | None = None
    gross_wage: float | None = None
    confirmed: bool = False
    match_reason: str | None = None
    candidate_matches: list[MatchCandidate] = []


# ---------------------------------------------------------------------------
# Base employee (from master/base file)
# ---------------------------------------------------------------------------


class BaseEmployee(BaseModel):
    """An employee from the base/master payroll file."""

    row_index: int
    code: str
    name: str
    category: str | None = None
    pf_no: str | None = None
    esi_no: str | None = None


# ---------------------------------------------------------------------------
# Session & Summary
# ---------------------------------------------------------------------------


class SessionSummary(BaseModel):
    """Summary of a processing session's match results."""

    session_id: str
    base_file_name: str | None = None
    client_file_name: str | None = None
    payroll_period: str | None = None
    updated_at: str | None = None
    matched: int
    needs_review: int
    unmatched: int
    total_gross: float
    total_pf_wage: float
    total_esi_wage: float = 0.0
    base_employees: list[BaseEmployee]
    matches: list[MatchResult]
    unmatched_client: list[MatchResult]
    extraction_notes: str | None = None


# ---------------------------------------------------------------------------
# Review
# ---------------------------------------------------------------------------


class ReviewUpdate(BaseModel):
    """Payload for submitting review updates on matched employees."""

    session_id: str
    updates: list[dict]
    # Each dict contains: base_row_index, pay_days, pf_wage, esi_wage,
    # gross_wage, confirmed


# ---------------------------------------------------------------------------
# Independent Audit & Validation
# ---------------------------------------------------------------------------


class AuditSeverity(str, Enum):
    """Severity classification for audit findings."""

    CRITICAL = "CRITICAL"  # Blocker: compliance violation or mathematical impossibility
    WARNING = "WARNING"    # Caution: statutory review recommended
    INFO = "INFO"          # Informational finding


class AuditIssue(BaseModel):
    """Individual anomaly or finding flagged by the auditor."""

    employee_code: str | None = None
    employee_name: str | None = None
    base_row_index: int | None = None
    field: str | None = None
    severity: AuditSeverity
    issue_type: str
    description: str
    suggested_action: str | None = None


class AuditReport(BaseModel):
    """Consolidated report from the 2-tier audit engine & AI forensic agent."""

    session_id: str
    overall_status: str  # "PASSED" | "WARNING" | "CRITICAL_BLOCKED"
    audit_score: int    # 0 - 100
    total_checks: int
    critical_count: int
    warning_count: int
    issues: list[AuditIssue]
    ai_auditor_summary: str | None = None
    ai_audit_status: str = "SKIPPED"  # "PASSED" | "FAILED" | "SKIPPED"
    ai_audit_error: str | None = None
    human_decisions_reviewed: int
    rule_version: str | None = "Pre-Flight Engine (2026 Config)"
    rule_source: str | None = "Configured PF Cap ₹25,000 (S.O. 5109(E) Sep 2026) • ESIC Cap ₹21,000 • 50% Wage Rule"


# ---------------------------------------------------------------------------
# API Responses
# ---------------------------------------------------------------------------


class UploadResponse(BaseModel):
    """Response returned after uploading files."""

    session_id: str
    message: str


class ProcessResponse(BaseModel):
    """Response returned after processing a session."""

    session_id: str
    summary: SessionSummary
