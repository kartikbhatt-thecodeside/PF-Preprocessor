export enum MatchStatus {
  EXACT_PF = 'EXACT_PF',
  FUZZY_HIGH = 'FUZZY_HIGH',
  FUZZY_REVIEW = 'FUZZY_REVIEW',
  UNMATCHED = 'UNMATCHED',
}

export interface ClientConfig {
  id?: number;
  name: string;
  pf_rate: number;
  esi_rate: number;
}

export interface ExtractedEmployee {
  raw_name: string;
  pf_no?: string | null;
  uan_no?: string | null;
  present_days?: number | null;
  gross_wages?: number | null;
  basic_wages?: number | null;
  pf_deduction?: number | null;
  pf_wage?: number | null;
  esi_wage?: number | null;
  esic_deduction?: number | null;
  esic_wage_status?: string | null;
  classification_confidence?: string | null;
  classification_reasoning?: string | null;
  remarks?: string | null;
}

export interface MatchCandidate {
  base_row_index: number;
  base_code: string;
  base_name: string;
  category?: string | null;
  pf_no?: string | null;
  esi_no?: string | null;
  score: number;
  is_newest: boolean;
}

export interface MatchResult {
  base_row_index?: number | null;
  base_code?: string | null;
  base_name?: string | null;
  extracted: ExtractedEmployee;
  match_status: MatchStatus;
  match_score?: number | null;
  pay_days?: number | null;
  pf_wage?: number | null;
  pf_wage_source?: string | null;
  esi_wage?: number | null;
  gross_wage?: number | null;
  confirmed: boolean;
  match_reason?: string | null;
  candidate_matches?: MatchCandidate[];
}

export interface BaseEmployee {
  row_index: number;
  code: string;
  name: string;
  category?: string | null;
  pf_no?: string | null;
  esi_no?: string | null;
}

export interface SessionSummary {
  session_id: string;
  base_file_name?: string | null;
  client_file_name?: string | null;
  payroll_period?: string | null;
  updated_at?: string | null;
  matched: number;
  needs_review: number;
  unmatched: number;
  total_gross: number;
  total_pf_wage: number;
  total_esi_wage: number;
  base_employees: BaseEmployee[];
  matches: MatchResult[];
  unmatched_client: MatchResult[];
  extraction_notes?: string | null;
}

export interface ReviewUpdateItem {
  match_index?: number;
  previous_base_row_index?: number | null;
  base_row_index: number;
  base_code?: string | null;
  base_name?: string | null;
  pay_days?: number | null;
  pf_wage?: number | null;
  esi_wage?: number | null;
  gross_wage?: number | null;
  confirmed: boolean;
  match_status?: MatchStatus;
  match_reason?: string | null;
}

export enum AuditSeverity {
  CRITICAL = 'CRITICAL',
  WARNING = 'WARNING',
  INFO = 'INFO',
}

export interface AuditIssue {
  employee_code?: string | null;
  employee_name?: string | null;
  base_row_index?: number | null;
  field?: string | null;
  severity: AuditSeverity;
  issue_type: string;
  description: string;
  suggested_action?: string | null;
}

export interface AuditReport {
  session_id: string;
  overall_status: 'PASSED' | 'WARNING' | 'CRITICAL_BLOCKED';
  audit_score: number;
  total_checks: number;
  critical_count: number;
  warning_count: number;
  issues: AuditIssue[];
  ai_auditor_summary?: string | null;
  ai_audit_status?: 'PASSED' | 'FAILED' | 'SKIPPED';
  ai_audit_error?: string | null;
  human_decisions_reviewed: number;
  rule_version?: string | null;
  rule_source?: string | null;
}

export interface SystemSettingsInfo {
  hostname: string;
  port: number;
  primary_lan_ip: string;
  has_lan_ip: boolean;
  share_url: string;
  all_lan_urls: string[];
  ai_configured: boolean;
  ai_source: 'saved_settings' | 'environment' | 'none';
  masked_api_key?: string | null;
  gemini_model: string;
}

export interface AiTestResponse {
  ok: boolean;
  message: string;
}
