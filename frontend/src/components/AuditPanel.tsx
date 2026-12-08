import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Info,
  X,
  RefreshCw,
  Download,
  AlertOctagon,
  ArrowRight,
  Eye,
} from 'lucide-react'
import { AuditIssue, AuditReport, AuditSeverity, MatchResult } from '../types'
import { useLanguage } from '../i18n/translations'

interface AuditPanelProps {
  report: AuditReport | null
  loading: boolean
  matches: MatchResult[]
  hasUnsavedChanges: boolean
  editedRowIndices: Set<number>
  acknowledgedKeys: Set<string>
  onToggleAcknowledge: (key: string) => void
  onJumpToEmployee: (baseRowIndex: number) => void
  onClose: () => void
  onReAudit: (enableAi: boolean) => void
  onProceedToExport: () => void
}

export function getIssueKey(issue: AuditIssue, idx: number): string {
  return `${issue.base_row_index ?? 'global'}:${issue.field ?? 'none'}:${issue.issue_type}:${idx}`
}

function getPlainIssueTitle(issueType: string, t: (en: string, gu: string) => string): string {
  const map: Record<string, string> = {
    DUPLICATE_ATTRIBUTION: t('Duplicate Employee Mapping', 'એક જ કર્મચારી પર બે એન્ટ્રી'),
    MATH_INVARIANT: t('Invalid Number or Wage Calculation', 'અયોગ્ય પગાર અથવા દિવસની સંખ્યા'),
    EPFO_NCP_DAYS: t('Fractional Pay Days Notice', 'અપૂર્ણાંક Pay Days નોંધ'),
    STATUTORY_CEILING: t('PF / ESIC Statutory Wage Cap Check', 'PF / ESIC મહત્તમ મર્યાદા તપાસ'),
    WAGE_CODE_50_PERCENT: t('PF Wage Below 50% of Gross Wage', 'PF Wage ગ્રોસના ૫૦% કરતાં ઓછો'),
    ECR_ROUNDING: t('Decimal Paise Rounding Check', 'દશાંશ પૈસા રાઉન્ડિંગ તપાસ'),
    ESIC_ELIGIBILITY: t('ESIC Eligibility Check', 'ESIC પાત્રતા તપાસ'),
    MATHEMATICAL_DISCREPANCY: t('Deduction vs Wage Mismatch', 'કપાત અને પગારમાં તફાવત'),
    IDENTITY_CONFLICT: t('PF Account Number Mismatch', 'PF નંબર મેળ ખાતો નથી'),
    UAN_FORMAT: t('UAN Format Needs Check (12 Digits)', 'UAN નંબર ૧૨ અંકનો હોવો જોઈએ'),
    LOW_SIMILARITY_MATCH: t('Uncertain Employee Name Match', 'કર્મચારીના નામમાં મોટો તફાવત'),
    MISSING_DATA: t('Missing Wage Information', 'જરૂરી પગાર માહિતી ખાલી છે'),
    ZERO_WAGE_WITH_DAYS: t('Active Days Present with ₹0 Wage', 'દિવસ હાજર પણ પગાર ₹0 છે'),
    WAGE_WITH_ZERO_DAYS: t('Wage Entered with 0 Pay Days', '૦ દિવસ હોવા છતાં પગાર નોંધેલ છે'),
    AI_FORENSIC_FINDING: t('AI Name / Pattern Review Note', 'AI દ્વારા નામ / વિગત તપાસવાની નોંધ'),
    AI_NAME_MISMATCH: t('AI Name Review Flag', 'AI દ્વારા નામ તપાસવાની સૂચના'),
    AI_ANOMALY: t('AI Review Observation', 'AI દ્વારા ધ્યાન દોરેલ મુદ્દો'),
  }
  return map[issueType] || t('Payroll Compliance Finding', 'પગાર નિયમ ચકાસણી')
}

function getGujaratiIssueGuidance(issue: AuditIssue): { reason: string; action: string } | null {
  switch (issue.issue_type) {
    case 'STATUTORY_CEILING':
      return {
        reason:
          'PF Wage અથવા ESI Wage નક્કી કરેલી મર્યાદા (PF ₹25,000 / ESIC ₹21,000) કરતાં વધુ છે. કંપનીના નિયમ મુજબ કેપ લાગુ છે કે વાસ્તવિક પગાર પર ગણતરી થાય છે તે તપાસો.',
        action: 'જો કંપની વધુ પગાર પર PF કાપતી હોય તો ઠીક છે, નહીંતર મર્યાદા મુજબ સુધારો.',
      }
    case 'WAGE_CODE_50_PERCENT':
      return {
        reason:
          'આ કર્મચારીનો PF Wage કુલ ગ્રોસ પગારના ૫૦% કરતાં ઓછો છે. ૫૦% વેજ કોડ નિયમ મુજબ Basic+DA ઓછામાં ઓછો ૫૦% હોવો જોઈએ (અથવા મહત્તમ PF કેપ હોવી જોઈએ).',
        action: 'પગાર શીટમાં Basic+DA ની ગણતરી એકવાર તપાસી લો.',
      }
    case 'EPFO_NCP_DAYS':
      return {
        reason:
          'Pay Days અપૂર્ણાંકમાં છે (દા.ત. ૨૯.૫). EPFO ECR પોર્ટલ અપલોડ વખતે NCP દિવસો પૂર્ણાંકમાં ગણવા જરૂરી હોય છે.',
        action: 'સોફ્ટવેર ECR ફાઇલ બનાવતી વખતે દિવસો રાઉન્ડ કરે છે કે નહીં તે ખાતરી કરો.',
      }
    case 'ECR_ROUNDING':
      return {
        reason: 'પગારમાં દશાંશ પૈસા છે. EPFO ECR અપલોડ માટે નજીકના પૂર્ણ રૂપિયામાં રકમ જરૂરી હોય છે.',
        action: 'પગારની રકમ નજીકના પૂર્ણ રૂપિયામાં તપાસો.',
      }
    case 'ESIC_ELIGIBILITY':
      return {
        reason: 'આ કર્મચારી પાસે ESIC નંબર છે અને ગ્રોસ પગાર ₹21,000 કે તેથી ઓછો છે, છતાં ESI Wage ખાલી અથવા ૦ છે.',
        action: 'આ મહિને ESIC ફાળો લાગુ પડે છે કે કેમ તે તપાસો.',
      }
    case 'MATHEMATICAL_DISCREPANCY':
      return {
        reason: 'મૂળ ફાઇલની PF/ESIC કપાત અને અહીં બતાવેલ PF/ESI પગાર વચ્ચે મેળ બેસતો નથી.',
        action: 'તમે જાતે સુધારો કર્યો હોય તો બરાબર છે, નહીંતર પગાર અને કપાત ફરી તપાસો.',
      }
    case 'IDENTITY_CONFLICT':
      return {
        reason: 'બેઝ ફાઇલ અને ક્લાયન્ટ ફાઇલનો PF નંબર અલગ છે! આનાથી ખોટા કર્મચારીના ખાતામાં પૈસા જમા થવાનું જોખમ રહે છે.',
        action: 'તાત્કાલિક PF નંબર અને નામ ચકાસી ખોટો મેચ દૂર કરો.',
      }
    case 'LOW_SIMILARITY_MATCH':
    case 'DUPLICATE_ATTRIBUTION':
      return {
        reason: 'કર્મચારીના નામમાં મોટો ફેરફાર અથવા એક જ કર્મચારી પર બે એન્ટ્રી જણાઈ છે.',
        action: 'કર્મચારી કોડ અને પૂરું નામ તપાસી ખોટી જોડી રદ કરો.',
      }
    case 'MATH_INVARIANT':
      return {
        reason: 'Pay Days ૦–૩૧ ની બહાર છે અથવા PF/ESI પગાર ગ્રોસ પગાર કરતાં વધી ગયો છે — આ ગણતરી અશક્ય છે.',
        action: 'ટેબલમાં જઈને Pay Days અને પગારના આંકડા સુધારો અને સેવ કરો.',
      }
    case 'UAN_FORMAT':
      return {
        reason: 'UAN નંબર પૂરા ૧૨ અંકનો નથી. EPFO પોર્ટલ ૧૨ અંક વિનાનો UAN સ્વીકારતું નથી.',
        action: '૧૨ અંકનો સાચો UAN નંબર ચકાસી લો.',
      }
    case 'MISSING_DATA':
    case 'ZERO_WAGE_WITH_DAYS':
    case 'WAGE_WITH_ZERO_DAYS':
      return {
        reason: 'હાજરીના દિવસો અને પગાર વચ્ચે સુસંગતતા જણાતી નથી (દા.ત. દિવસો હાજર પણ પગાર ₹0).',
        action: 'કર્મચારી રજા પર છે કે આંકડા લખવાના બાકી છે તે તપાસો.',
      }
    default:
      return null
  }
}

function resolveIssueRowIndex(issue: AuditIssue, matches: MatchResult[]): number | null {
  if (issue.base_row_index != null) return issue.base_row_index
  if (issue.employee_code) {
    const codeTarget = issue.employee_code.trim().toLowerCase()
    const byCode = matches.find((m) => (m.base_code || '').trim().toLowerCase() === codeTarget)
    if (byCode?.base_row_index != null) return byCode.base_row_index
  }
  if (issue.employee_name) {
    const nameTarget = issue.employee_name.trim().toLowerCase()
    const byName = matches.find(
      (m) =>
        (m.base_name || '').trim().toLowerCase() === nameTarget ||
        (m.extracted.raw_name || '').trim().toLowerCase() === nameTarget
    )
    if (byName?.base_row_index != null) return byName.base_row_index
  }
  return null
}

function getRelevantValueLabel(
  issue: AuditIssue,
  resolvedRowIdx: number | null,
  matches: MatchResult[],
  t: (en: string, gu: string) => string
): string | null {
  if (resolvedRowIdx == null) return null
  const match = matches.find((m) => m.base_row_index === resolvedRowIdx)
  if (!match) return null
  if (issue.field === 'pay_days' && match.pay_days != null) return `Pay Days: ${match.pay_days}`
  if (issue.field === 'pf_wage' && match.pf_wage != null) return `PF Wage: ₹${match.pf_wage.toLocaleString('en-IN')}`
  if (issue.field === 'esi_wage' && match.esi_wage != null) return `ESI Wage: ₹${match.esi_wage.toLocaleString('en-IN')}`
  if (issue.field === 'gross_wage' && match.gross_wage != null) return `${t('Gross:', 'ગ્રોસ:')} ₹${match.gross_wage.toLocaleString('en-IN')}`
  if (issue.field === 'pf_no' && match.extracted.pf_no) return `${t('Client PF:', 'ક્લાયન્ટ PF:')} ${match.extracted.pf_no}`
  if (issue.field === 'uan_no' && match.extracted.uan_no) return `UAN: ${match.extracted.uan_no}`
  if (issue.field === 'name') return `${t('Client:', 'ક્લાયન્ટ:')} ${match.extracted.raw_name}`
  return null
}

export default function AuditPanel({
  report,
  loading,
  matches,
  hasUnsavedChanges,
  editedRowIndices,
  acknowledgedKeys,
  onToggleAcknowledge,
  onJumpToEmployee,
  onClose,
  onReAudit,
  onProceedToExport,
}: AuditPanelProps) {
  const { lang, t } = useLanguage()

  if (loading) {
    return (
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl text-center">
          <div className="relative w-16 h-16 mx-auto mb-4">
            <div className="w-16 h-16 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin" />
            <ShieldCheck className="w-6 h-6 text-indigo-600 absolute inset-0 m-auto" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            {t('Checking Payroll & Statutory Rules…', 'પગાર અને સરકારી નિયમો તપાસાઈ રહ્યા છે…')}
          </h3>
          <p className="text-sm text-slate-600 mt-2">
            {t(
              'Checking pay days, wage caps, identity matches, and advisory notes without changing your numbers.',
              'દિવસ, પગાર મર્યાદા, નામ મેચિંગ અને સલાહકારી નોંધો તપાસી રહ્યા છીએ — તમારા આંકડા બદલાશે નહીં.'
            )}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onReAudit(false)}
              className="px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl hover:bg-indigo-100 cursor-pointer"
            >
              {t('Run Quick Offline Rules Instead', 'ઝડપી ઓફલાઇન નિયમ ચકાસણી ચલાવો')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
            >
              {t('Close', 'બંધ કરો')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!report) return null

  const isBlocked = report.overall_status === 'CRITICAL_BLOCKED'
  const isWarning = report.overall_status === 'WARNING'

  const grouped: Array<{
    severity: AuditSeverity
    heading: string
    items: Array<{ issue: AuditIssue; idx: number }>
  }> = [
    {
      severity: AuditSeverity.CRITICAL,
      heading: t('Critical Blockers (Must Fix Before Download)', 'ગંભીર ભૂલો (ડાઉનલોડ પહેલાં સુધારવી ફરજિયાત)'),
      items: [],
    },
    {
      severity: AuditSeverity.WARNING,
      heading: t('Statutory Warnings (Please Review)', 'નિયમ સંબંધિત ચેતવણીઓ (કૃપા કરીને તપાસો)'),
      items: [],
    },
    {
      severity: AuditSeverity.INFO,
      heading: t('Informational Notes (No Blocker)', 'માહિતી નોંધો (ડાઉનલોડ અટકશે નહીં)'),
      items: [],
    },
  ]

  report.issues.forEach((issue, idx) => {
    const bucket = grouped.find((g) => g.severity === issue.severity) || grouped[1]
    bucket.items.push({ issue, idx })
  })

  const infoCount = grouped[2].items.length
  const activeGroups = grouped.filter((g) => g.items.length > 0)

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 max-h-[90vh] flex flex-col">
        {/* Outcome-First Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                isBlocked
                  ? 'bg-rose-100 text-rose-700'
                  : isWarning
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isBlocked ? (
                <ShieldAlert className="w-6 h-6" />
              ) : isWarning ? (
                <AlertTriangle className="w-6 h-6" />
              ) : (
                <ShieldCheck className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {isBlocked
                  ? t('Export Blocked — Fix Critical Errors First', 'ડાઉનલોડ બંધ છે — પહેલાં ગંભીર ભૂલો સુધારો')
                  : isWarning
                    ? t('Review Recommended — Export Allowed After Confirmation', 'ચેતવણીઓ તપાસો — પછી ડાઉનલોડ કરી શકાશે')
                    : t('Pre-Flight Checks Passed — Ready to Export', 'પ્રાથમિક નિયમ તપાસ પાસ — ડાઉનલોડ માટે તૈયાર')}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {t(
                  `Checked ${report.human_decisions_reviewed} confirmed employees against statutory wage & identity rules`,
                  `મંજૂર થયેલા ${report.human_decisions_reviewed} કર્મચારીઓની નિયમ મુજબ ચકાસણી પૂર્ણ`
                )}
                {(report.rule_version || report.rule_source) && (
                  <span className="text-slate-400">
                    {' • '}
                    {report.rule_version}
                    {report.rule_source ? ` — ${report.rule_source}` : ''}
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close audit report', 'તપાસ રિપોર્ટ બંધ કરો')}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 bg-slate-50/40">
          {hasUnsavedChanges && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 border-l-4 border-l-amber-500 text-xs font-semibold text-amber-950 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                {t(
                  'You have unsaved changes in the table. Save Changes first and re-run this check to verify your latest numbers.',
                  'ટેબલમાં સેવ વગરના ફેરફાર બાકી છે. તમારા નવા આંકડા તપાસવા પહેલાં ફેરફારો સેવ કરી ફરીથી તપાસ ચલાવો.'
                )}
              </span>
            </div>
          )}

          {/* Reconciled Outcome Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-white rounded-xl border border-slate-200">
            <div className="px-4 py-3 text-center">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                {t('Critical Blockers', 'ગંભીર ભૂલો')}
              </span>
              <div className={`text-xl font-extrabold mt-0.5 tabular-nums ${report.critical_count > 0 ? 'text-rose-700' : 'text-slate-800'}`}>
                {report.critical_count}
              </div>
            </div>

            <div className="px-4 py-3 text-center">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                {t('Warnings', 'ચેતવણીઓ')}
              </span>
              <div className={`text-xl font-extrabold mt-0.5 tabular-nums ${report.warning_count > 0 ? 'text-amber-700' : 'text-slate-800'}`}>
                {report.warning_count}
              </div>
            </div>

            <div className="px-4 py-3 text-center">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                {t('Info Notes', 'માહિતી નોંધો')}
              </span>
              <div className="text-xl font-extrabold text-slate-700 mt-0.5 tabular-nums">
                {infoCount}
              </div>
            </div>

            <div className="px-4 py-3 text-center">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                {t('Check Score', 'તપાસ સ્કોર')}
              </span>
              <div className="text-xl font-bold text-slate-800 mt-0.5 tabular-nums">
                {report.audit_score}
                <span className="text-xs font-normal text-slate-400">/100</span>
              </div>
            </div>
          </div>

          {/* Executive Summary + AI Advisory Note */}
          <div
            className={`p-4 rounded-xl border ${
              report.ai_audit_status === 'FAILED'
                ? 'bg-amber-50/50 border-amber-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                {t('Check Summary', 'ચકાસણી સારાંશ')}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <span
                  className={`h-2 w-2 rounded-full ${
                    report.ai_audit_status === 'PASSED'
                      ? 'bg-emerald-500'
                      : report.ai_audit_status === 'FAILED'
                        ? 'bg-amber-500'
                        : 'bg-slate-400'
                  }`}
                />
                {report.ai_audit_status === 'PASSED'
                  ? t('AI Check: Verified', 'AI ચકાસણી: પૂર્ણ')
                  : report.ai_audit_status === 'FAILED'
                    ? t('AI Unavailable — Offline Rules Passed', 'AI ઉપલબ્ધ નથી — નિયમ ચકાસણી પાસ')
                    : t('Offline Rule Engine Checked', 'ઓફલાઇન નિયમ ચકાસણી પૂર્ણ')}
              </span>
            </div>

            <p className="text-sm text-slate-800 leading-relaxed">
              {lang === 'gu'
                ? isBlocked
                  ? `કુલ ${report.critical_count} ગંભીર ભૂલ(ઓ) મળી છે — તેને સુધાર્યા વિના ફાઇલ ડાઉનલોડ થઈ શકશે નહીં.`
                  : report.warning_count > 0
                    ? `કોઈ ગંભીર ભૂલ નથી, પરંતુ ${report.warning_count} ચેતવણી અને ${infoCount} માહિતી નોંધ મળી છે. વિગત જોઈ લો.`
                    : `તમામ ${report.human_decisions_reviewed} કર્મચારીઓ માટે પ્રાથમિક પગાર અને મર્યાદા તપાસ પાસ થઈ છે.`
                : report.ai_auditor_summary}
            </p>

            {report.ai_audit_status === 'FAILED' && report.ai_audit_error && (
              <p className="text-xs text-amber-900 mt-1.5 bg-amber-100/60 px-2.5 py-1 rounded font-mono break-all">
                {t('AI Issue:', 'AI સમસ્યા:')} {report.ai_audit_error}
              </p>
            )}

            <p className="text-xs text-slate-500 mt-2">
              {t(
                'Scope: Pre-flight wage, ceiling, and name/PF matching checks only (AI never modifies numbers). Verify final ECR/challan split before EPFO/ESIC portal filing.',
                'નોંધ: આ ફક્ત પગાર અને નામ મેચિંગની પ્રાથમિક તપાસ છે (AI ક્યારેય આંકડા બદલતું નથી). પોર્ટલ પર ફાઇલિંગ વખતે ફાઇનલ ECR/ચલણ તપાસી લો.'
              )}
            </p>
          </div>

          {/* Grouped Findings */}
          {report.issues.length === 0 ? (
            <div className="text-center py-8 bg-white rounded-xl border border-slate-200">
              <ShieldCheck className="w-9 h-9 text-emerald-600 mx-auto mb-2" />
              <p className="text-base font-bold text-slate-900">
                {t('No Discrepancies Found', 'કોઈ ભૂલ કે વિસંગતતા મળી નથી')}
              </p>
              <p className="text-sm text-slate-600 mt-1">
                {t(
                  'Pre-flight wage, day, ceiling, and identity checks all passed.',
                  'બધા દિવસ, પગાર મર્યાદા અને નામ મેચિંગની તપાસ પાસ થઈ છે.'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {activeGroups.map((group) => (
                <div key={group.severity}>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                    {group.heading} ({group.items.length})
                  </h4>

                  <div className="space-y-2.5">
                    {group.items.map(({ issue, idx }) => {
                      const isCrit = issue.severity === AuditSeverity.CRITICAL
                      const isInfo = issue.severity === AuditSeverity.INFO
                      const key = getIssueKey(issue, idx)
                      const isAck = !isCrit && !isInfo && acknowledgedKeys.has(key)
                      const resolvedRowIdx = resolveIssueRowIndex(issue, matches)
                      const isRowEdited =
                        resolvedRowIdx != null && editedRowIndices.has(resolvedRowIdx)
                      const currentValue = getRelevantValueLabel(issue, resolvedRowIdx, matches, t)
                      const guGuidance = lang === 'gu' ? getGujaratiIssueGuidance(issue) : null

                      return (
                        <div
                          key={key}
                          className={`p-4 rounded-xl bg-white border border-slate-200 border-l-4 text-sm ${
                            isCrit
                              ? 'border-l-rose-500'
                              : isInfo
                                ? 'border-l-sky-400'
                                : isAck
                                  ? 'border-l-slate-300 opacity-85'
                                  : 'border-l-amber-400'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                              {isCrit ? (
                                <AlertOctagon className="w-4 h-4 text-rose-600 mt-1 shrink-0" />
                              ) : isInfo ? (
                                <Info className="w-4 h-4 text-sky-600 mt-1 shrink-0" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 text-amber-600 mt-1 shrink-0" />
                              )}

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className="font-bold text-slate-900"
                                    title={
                                      lang === 'gu'
                                        ? `${issue.description} [Rule: ${issue.issue_type}]`
                                        : `Rule: ${issue.issue_type}`
                                    }
                                  >
                                    {getPlainIssueTitle(issue.issue_type, t)}
                                  </span>

                                  {isRowEdited && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                                      • {t('Edited — Save & Re-check', 'સુધારેલ — સેવ કરી ફરી તપાસો')}
                                    </span>
                                  )}
                                  {!isRowEdited && isCrit && (
                                    <span className="text-xs font-semibold text-rose-700">
                                      • {t('Must Fix Before Export', 'સુધારવું ફરજિયાત')}
                                    </span>
                                  )}
                                  {!isRowEdited && !isCrit && !isInfo && isAck && (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                      • <Eye className="w-3 h-3" />
                                      {t('Reviewed — Keeping as is', 'જોઈ લીધું')}
                                    </span>
                                  )}
                                </div>

                                {(issue.employee_name || currentValue) && (
                                  <p className="text-xs font-medium text-slate-700 mt-1 tabular-nums">
                                    {issue.employee_name && (
                                      <span>
                                        {issue.employee_name}
                                        {issue.employee_code ? ` (${issue.employee_code})` : ''}
                                      </span>
                                    )}
                                    {issue.employee_name && currentValue && (
                                      <span className="text-slate-300 mx-1.5">•</span>
                                    )}
                                    {currentValue && (
                                      <span className="font-semibold text-slate-900">{currentValue}</span>
                                    )}
                                  </p>
                                )}

                                {/* Plain reason */}
                                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                                  {guGuidance ? guGuidance.reason : issue.description}
                                </p>

                                {/* Recommended action */}
                                {(guGuidance?.action || issue.suggested_action) && (
                                  <p className="text-xs text-slate-600 mt-1">
                                    <span className="font-semibold text-slate-800">
                                      {t('What to do:', 'શું કરવું:')}
                                    </span>{' '}
                                    {guGuidance ? guGuidance.action : issue.suggested_action}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex sm:flex-col items-end gap-1.5 shrink-0">
                              {resolvedRowIdx != null && (
                                <button
                                  type="button"
                                  onClick={() => onJumpToEmployee(resolvedRowIdx)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-white border border-slate-200 rounded-lg hover:bg-indigo-50 hover:border-indigo-200 transition-colors cursor-pointer"
                                >
                                  <span>{t('Go to Employee', 'કર્મચારી પર જાઓ')}</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {!isCrit && !isInfo && (
                                <button
                                  type="button"
                                  onClick={() => onToggleAcknowledge(key)}
                                  className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline transition-colors cursor-pointer"
                                >
                                  {isAck
                                    ? t('Mark Pending Again', 'ફરી બાકી રાખો')
                                    : t('Mark as Reviewed', 'મેં જોઈ લીધું')}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onReAudit(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
              {t('Re-check with AI + Rules', 'AI + નિયમોથી ફરી તપાસો')}
            </button>
            <button
              type="button"
              onClick={() => onReAudit(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
            >
              {t('Quick Offline Rules Only', 'ઝડપી ઓફલાઇન નિયમ તપાસ')}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {isBlocked
                ? t('Back to Fix Critical Issues', 'ભૂલો સુધારવા પાછા જાઓ')
                : t('Back to Review', 'સમીક્ષામાં પાછા જાઓ')}
            </button>

            {!isBlocked && (
              <button
                type="button"
                onClick={onProceedToExport}
                className="inline-flex items-center gap-2 h-10 px-5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {t('Review Export Summary', 'ડાઉનલોડ સારાંશ જુઓ')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
