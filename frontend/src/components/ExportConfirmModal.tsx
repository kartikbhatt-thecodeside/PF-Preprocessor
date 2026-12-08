import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Download,
  X,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Save,
  Loader2,
  Calendar,
  FileText,
} from 'lucide-react'
import { AuditReport, MatchResult, MatchStatus, SessionSummary } from '../types'
import { ExportOutcome } from '../api/client'
import { useLanguage } from '../i18n/translations'

interface ExportConfirmModalProps {
  open: boolean
  summary: SessionSummary
  matches: MatchResult[]
  hasUnsavedChanges: boolean
  editedCount: number
  saving: boolean
  auditReport: AuditReport | null
  auditing: boolean
  exporting: boolean
  downloadOutcome: ExportOutcome | null
  onSaveFirst: () => Promise<boolean>
  onRunPreFlightAudit: () => Promise<void>
  onOpenAuditDetails: () => void
  onConfirmDownload: () => Promise<void>
  onDownloadSummaryTxt: () => void
  onClose: () => void
}

function formatINR(value: number): string {
  return value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

export default function ExportConfirmModal({
  open,
  summary,
  matches,
  hasUnsavedChanges,
  editedCount,
  saving,
  auditReport,
  auditing,
  exporting,
  downloadOutcome,
  onSaveFirst,
  onRunPreFlightAudit,
  onOpenAuditDetails,
  onConfirmDownload,
  onDownloadSummaryTxt,
  onClose,
}: ExportConfirmModalProps) {
  const { t } = useLanguage()
  const [warningAcknowledged, setWarningAcknowledged] = useState(false)

  useEffect(() => {
    setWarningAcknowledged(false)
  }, [open, hasUnsavedChanges, auditReport?.warning_count, auditReport?.critical_count])

  if (!open) return null

  const confirmedMatches = matches.filter(
    (m) => m.confirmed && m.match_status !== MatchStatus.UNMATCHED
  )
  const unmatchedCount = matches.filter((m) => m.match_status === MatchStatus.UNMATCHED).length
  const unconfirmedCount = matches.filter(
    (m) => m.match_status !== MatchStatus.UNMATCHED && !m.confirmed
  ).length

  const totalPfWage = confirmedMatches.reduce((acc, m) => acc + (m.pf_wage ?? 0), 0)
  const totalEsiWage = confirmedMatches.reduce((acc, m) => acc + (m.esi_wage ?? 0), 0)
  const totalGross = confirmedMatches.reduce((acc, m) => acc + (m.gross_wage ?? 0), 0)

  const validReport = !hasUnsavedChanges ? auditReport : null
  const criticalCount = validReport?.critical_count ?? 0
  const warningCount = validReport?.warning_count ?? 0
  const hasCriticalBlockers = criticalCount > 0
  const needsWarningAck = warningCount > 0 && !hasCriticalBlockers

  const canDownload =
    !hasUnsavedChanges &&
    !auditing &&
    validReport !== null &&
    !hasCriticalBlockers &&
    (!needsWarningAck || warningAcknowledged) &&
    !exporting

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl ${
                downloadOutcome
                  ? 'bg-emerald-100 text-emerald-700'
                  : hasCriticalBlockers
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {downloadOutcome ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : hasCriticalBlockers ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <FileSpreadsheet className="h-6 w-6" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {downloadOutcome
                  ? t('Excel Downloaded Successfully', 'Excel સફળતાપૂર્વક ડાઉનલોડ થયું')
                  : t('Confirm Details Before Download', 'ડાઉનલોડ કરતા પહેલાં વિગતો ચકાસો')}
              </h2>
              <p className="text-xs text-slate-600">
                {downloadOutcome
                  ? t(
                      'Your updated payroll file is saved on your computer.',
                      'તમારી અપડેટ કરેલી પગાર ફાઇલ કમ્પ્યુટરમાં સેવ થઈ ગઈ છે.'
                    )
                  : t(
                      'Check period, uploaded files, counts, and audit check before downloading.',
                      'ફાઇલ ડાઉનલોડ કરતા પહેલાં મહિનો, ફાઇલો, ગણતરી અને નિયમ તપાસ જોઈ લો.'
                    )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close export modal', 'વિન્ડો બંધ કરો')}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white/70 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Download Success State */}
        {downloadOutcome ? (
          <div className="p-6 space-y-5">
            <div className="py-5 px-4 rounded-xl bg-white border border-slate-200 border-t-4 border-t-emerald-500 text-center">
              <CheckCircle2 className="h-11 w-11 text-emerald-600 mx-auto mb-2" />
              <p className="text-base font-bold text-slate-900">
                {downloadOutcome.downloadedFileName}
              </p>
              <p className="text-sm text-slate-700 mt-1">
                {t(
                  `${confirmedMatches.length} confirmed employees exported cleanly.`,
                  `મંજૂર થયેલા ${confirmedMatches.length} કર્મચારીઓનો ડેટા એક્સપોર્ટ થયો.`
                )}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                {downloadOutcome.auditStatus === 'AI_VERIFIED'
                  ? t('Pre-Flight Rules + AI Advisor Checked', 'પ્રાથમિક નિયમો + AI દ્વારા ચકાસાયેલ')
                  : t('Pre-Flight Rules Engine Checked', 'પ્રાથમિક નિયમ એન્જિન દ્વારા ચકાસાયેલ')}
              </p>
            </div>

            {downloadOutcome.aiWarning && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    {t(
                      'AI Check Skipped — Pre-Flight Rules Passed:',
                      'AI તપાસ થઈ શકી નથી — નિયમો મુજબ તપાસ પાસ થઈ છે:'
                    )}
                  </span>{' '}
                  {t(
                    'Export completed using deterministic compliance rules.',
                    'ઓફલાઇન નિયમોના આધારે Excel ફાઇલ બનાવી દેવાઈ છે.'
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onDownloadSummaryTxt}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-700 hover:underline cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-slate-500" />
                {t('Download Summary Note (.txt)', 'પ્રોસેસિંગ સારાંશ ડાઉનલોડ (.txt)')}
              </button>

              <div className="flex items-center gap-3">
                <Link
                  to="/direct-debit"
                  onClick={onClose}
                  className="text-sm font-semibold text-indigo-700 hover:text-indigo-900 hover:underline"
                >
                  {t('Start Another File', 'નવી ફાઇલ શરૂ કરો')}
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center h-10 px-5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer"
                >
                  {t('Done', 'પૂર્ણ')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Confirmation Summary State */
          <div className="p-5 space-y-4">
            {/* 1. Unsaved Edits Banner (blocks download until saved & audited) */}
            {hasUnsavedChanges && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-300 border-l-4 border-l-amber-500 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-sm text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-xs">
                      {t(
                        `Save your ${editedCount} edit(s) before downloading`,
                        `ડાઉનલોડ પહેલાં ${editedCount} ફેરફાર સેવ કરો`
                      )}
                    </p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      {t(
                        'Save edits and run the final check so your Excel includes updated figures.',
                        'તમારા સુધારેલા આંકડા Excel માં આવે તે માટે સેવ અને તપાસ કરો.'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const ok = await onSaveFirst()
                    if (ok) await onRunPreFlightAudit()
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {t('Save & Check Now', 'સેવ કરી તપાસો')}
                </button>
              </div>
            )}

            {/* 2. Period, Files, Counts & Totals Summary */}
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden text-sm">
              <div className="p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {t('Payroll Period:', 'પગાર મહિનો:')}
                  </span>
                  <span
                    className="text-xs font-bold text-slate-900 text-right max-w-xs truncate"
                    title={summary.payroll_period || undefined}
                  >
                    {summary.payroll_period || t('Detected from uploaded file', 'અપલોડ ફાઇલ મુજબ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="min-w-0">
                    <span className="text-slate-500">{t('Base Template:', 'બેઝ ફાઇલ:')} </span>
                    <span className="font-semibold text-slate-800 truncate inline-block align-bottom max-w-[14rem]" title={summary.base_file_name || undefined}>
                      {summary.base_file_name || t('Base Template File', 'બેઝ ટેમ્પલેટ')}
                    </span>
                  </div>
                  <div className="min-w-0 sm:text-right">
                    <span className="text-slate-500">{t('Client File:', 'ક્લાયન્ટ ફાઇલ:')} </span>
                    <span className="font-semibold text-slate-800 truncate inline-block align-bottom max-w-[14rem]" title={summary.client_file_name || undefined}>
                      {summary.client_file_name || t('Client Payroll File', 'ક્લાયન્ટ ફાઇલ')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-100 text-center">
                <div className="py-2.5 px-2">
                  <p className="text-[11px] font-medium text-slate-500">
                    {t('Included in Excel', 'Excel માં સામેલ')}
                  </p>
                  <p className="text-lg font-extrabold text-emerald-700 tabular-nums">
                    {confirmedMatches.length}
                  </p>
                </div>
                <div className="py-2.5 px-2">
                  <p className="text-[11px] font-medium text-slate-500">
                    {t('Pending Approval', 'મંજૂરી બાકી')}
                  </p>
                  <p className={`text-lg font-extrabold tabular-nums ${unconfirmedCount > 0 ? 'text-amber-700' : 'text-slate-700'}`}>
                    {unconfirmedCount}
                  </p>
                </div>
                <div className="py-2.5 px-2">
                  <p className="text-[11px] font-medium text-slate-500">
                    {t('New Joiners Excluded', 'બાકાત / નવા')}
                  </p>
                  <p className={`text-lg font-extrabold tabular-nums ${unmatchedCount > 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                    {unmatchedCount}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-100 text-center bg-slate-50/70 py-2.5 px-2 text-xs">
                <div>
                  <span className="text-slate-500 font-medium block">PF Wage</span>
                  <span className="font-bold text-slate-900 text-sm tabular-nums">₹{formatINR(totalPfWage)}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium block">ESI Wage</span>
                  <span className="font-bold text-slate-900 text-sm tabular-nums">₹{formatINR(totalEsiWage)}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium block">{t('Gross Wage', 'ગ્રોસ પગાર')}</span>
                  <span className="font-bold text-slate-900 text-sm tabular-nums">₹{formatINR(totalGross)}</span>
                </div>
              </div>
            </div>

            {/* 3. Audit Gate Status (shown only when synced with saved DB state) */}
            {!hasUnsavedChanges && (
              <>
                {auditing ? (
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center gap-3 text-sm text-indigo-900">
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-600 shrink-0" />
                    <span>
                      {t('Running pre-flight rules & AI verification…', 'પ્રાથમિક નિયમ અને AI તપાસ ચાલી રહી છે…')}
                    </span>
                  </div>
                ) : validReport ? (
                  <div
                    className={`p-3.5 rounded-xl bg-white border text-sm ${
                      hasCriticalBlockers
                        ? 'border-rose-300 border-l-4 border-l-rose-500 text-slate-900'
                        : needsWarningAck
                          ? 'border-amber-300 border-l-4 border-l-amber-400 text-slate-900'
                          : 'border-emerald-200 border-l-4 border-l-emerald-500 text-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold flex items-center gap-1.5 text-sm">
                          {hasCriticalBlockers ? (
                            <>
                              <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
                              {t(
                                `Download Blocked: ${criticalCount} Critical Issue(s) Found`,
                                `ડાઉનલોડ બંધ: ${criticalCount} ગંભીર ભૂલ મળી છે`
                              )}
                            </>
                          ) : needsWarningAck ? (
                            <>
                              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                              {t(
                                `0 Critical Blockers • ${warningCount} Warning(s) Still Present`,
                                `૦ ગંભીર ભૂલ • ${warningCount} ચેતવણીઓ હજુ બાકી છે`
                              )}
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                              {t(
                                'Pre-Flight Checks Passed (0 Blockers, 0 Warnings)',
                                'પ્રાથમિક તપાસ પાસ થઈ (૦ ભૂલ, ૦ ચેતવણી)'
                              )}
                            </>
                          )}
                        </p>

                        <p className="text-xs text-slate-600 mt-1">
                          {validReport.ai_audit_status === 'PASSED'
                            ? t('AI roster review check completed', 'AI દ્વારા પણ પૂરી શીટ તપાસાઈ છે')
                            : validReport.ai_audit_status === 'FAILED'
                              ? t('AI check unavailable; pre-flight rules passed', 'AI તપાસ ન થઈ શકી; નિયમ તપાસ પાસ થઈ છે')
                              : t('Checked with deterministic compliance rules', 'ઓફલાઇન નિયમ ચકાસણી પૂર્ણ')}
                          {validReport.rule_version && (
                            <span className="text-slate-400">
                              {' • '}
                              {validReport.rule_version}
                              {validReport.rule_source ? ` — ${validReport.rule_source}` : ''}
                            </span>
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={onOpenAuditDetails}
                        className="text-xs font-semibold text-indigo-700 hover:underline shrink-0 cursor-pointer"
                      >
                        {t('View Findings', 'વિગત જુઓ')}
                      </button>
                    </div>

                    {needsWarningAck && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100">
                        <label className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={warningAcknowledged}
                            onChange={(e) => setWarningAcknowledged(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-amber-400 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>
                            {t(
                              'I have reviewed these statutory warnings (allowing download does not clear them) and want to export now.',
                              'મેં આ ચેતવણીઓ જોઈ લીધી છે (ડાઉનલોડ કરવાથી ચેતવણી દૂર થતી નથી) અને હું Excel ડાઉનલોડ કરવા માંગું છું.'
                            )}
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                ) : null}
              </>
            )}

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                {t('Back', 'પાછા જાઓ')}
              </button>

              {hasCriticalBlockers && !hasUnsavedChanges ? (
                <button
                  type="button"
                  onClick={onOpenAuditDetails}
                  className="inline-flex items-center gap-2 h-10 px-5 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  <ShieldAlert className="h-4 w-4" />
                  {t('Review & Fix Critical Errors', 'ગંભીર ભૂલો સુધારો')}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canDownload}
                  onClick={onConfirmDownload}
                  className={`inline-flex items-center gap-2 h-10 px-5 text-sm font-bold rounded-xl transition-all ${
                    canDownload
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {exporting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t('Preparing Excel…', 'Excel તૈયાર થઈ રહી છે…')}
                    </>
                  ) : (
                    <>
                      <Download className="w-4 w-4" />
                      {t('Confirm & Download Excel', 'મંજૂર કરી Excel ડાઉનલોડ કરો')}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
