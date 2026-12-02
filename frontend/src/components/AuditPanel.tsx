import React from 'react'
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Info,
  X,
  RefreshCw,
  Download,
  AlertOctagon,
  Sparkles,
  User,
} from 'lucide-react'
import { AuditReport, AuditSeverity } from '../types'

interface AuditPanelProps {
  report: AuditReport | null
  loading: boolean
  onClose: () => void
  onReAudit: (enableAi: boolean) => void
  onForceExport: () => void
}

export default function AuditPanel({
  report,
  loading,
  onClose,
  onReAudit,
  onForceExport,
}: AuditPanelProps) {
  if (loading) {
    return (
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl text-center">
          <div className="relative w-16 h-16 mx-auto mb-4">
            <div className="w-16 h-16 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin"></div>
            <Sparkles className="w-6 h-6 text-indigo-600 absolute inset-0 m-auto" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">Independent AI Auditor Running</h3>
          <p className="text-sm text-slate-500 mt-2">
            Performing forensic analysis on human decisions, mathematical bounds, and statutory EPFO ceilings…
          </p>
        </div>
      </div>
    )
  }

  if (!report) return null

  const isBlocked = report.overall_status === 'CRITICAL_BLOCKED'
  const isWarning = report.overall_status === 'WARNING'
  const isPassed = report.overall_status === 'PASSED'

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-100 overflow-hidden my-8 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div
          className={`p-6 border-b flex items-start justify-between ${
            isBlocked
              ? 'bg-rose-50 border-rose-100'
              : isWarning
                ? 'bg-amber-50 border-amber-100'
                : 'bg-emerald-50 border-emerald-100'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-xl shadow-sm ${
                isBlocked
                  ? 'bg-rose-600 text-white'
                  : isWarning
                    ? 'bg-amber-600 text-white'
                    : 'bg-emerald-600 text-white'
              }`}
            >
              {isBlocked ? (
                <ShieldAlert className="w-7 h-7" />
              ) : isWarning ? (
                <AlertTriangle className="w-7 h-7" />
              ) : (
                <ShieldCheck className="w-7 h-7" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">
                  Independent Compliance & Forensic Audit
                </h2>
                <span
                  className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                    isBlocked
                      ? 'bg-rose-200 text-rose-800'
                      : isWarning
                        ? 'bg-amber-200 text-amber-800'
                        : 'bg-emerald-200 text-emerald-800'
                  }`}
                >
                  {isBlocked ? 'Blocked' : isWarning ? 'Warnings' : 'Passed'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Evaluated {report.human_decisions_reviewed} confirmed records against EPFO statutory rules & human edits
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Health Score & Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 text-center">
              <span className="text-xs text-slate-500 font-medium">Compliance Score</span>
              <div
                className={`text-3xl font-black mt-1 ${
                  report.audit_score >= 80
                    ? 'text-emerald-600'
                    : report.audit_score >= 50
                      ? 'text-amber-600'
                      : 'text-rose-600'
                }`}
              >
                {report.audit_score}
                <span className="text-sm font-normal text-slate-400">/100</span>
              </div>
            </div>

            <div className="bg-rose-50 rounded-xl p-4 border border-rose-100 text-center">
              <span className="text-xs text-rose-600 font-semibold uppercase">Critical Blockers</span>
              <div className="text-2xl font-black text-rose-700 mt-1">
                {report.critical_count}
              </div>
            </div>

            <div className="bg-amber-50 rounded-xl p-4 border border-amber-100 text-center">
              <span className="text-xs text-amber-600 font-semibold uppercase">Statutory Warnings</span>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {report.warning_count}
              </div>
            </div>

            <div className="bg-indigo-50 rounded-xl p-4 border border-indigo-100 text-center">
              <span className="text-xs text-indigo-600 font-semibold uppercase">Human Edits Verified</span>
              <div className="text-2xl font-black text-indigo-700 mt-1">
                {report.human_decisions_reviewed}
              </div>
            </div>
          </div>

          {/* AI Auditor Synthesis */}
          {report.ai_auditor_summary && (
            <div
              className={`p-4 rounded-xl border ${
                report.ai_audit_status === 'FAILED'
                  ? 'bg-amber-50/70 border-amber-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Auditor Executive Assessment
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    report.ai_audit_status === 'PASSED'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : report.ai_audit_status === 'FAILED'
                        ? 'bg-amber-200 text-amber-900 border-amber-300'
                        : 'bg-slate-200 text-slate-700 border-slate-300'
                  }`}
                >
                  {report.ai_audit_status === 'PASSED'
                    ? 'AI Verified Full Roster'
                    : report.ai_audit_status === 'FAILED'
                      ? 'AI Check Failed (Deterministic Passed)'
                      : 'Offline Rules Only'}
                </span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {report.ai_auditor_summary}
              </p>
              {report.ai_audit_status === 'FAILED' && report.ai_audit_error && (
                <p className="text-xs text-amber-800 mt-1.5 font-mono break-all">
                  Issue: {report.ai_audit_error}
                </p>
              )}
            </div>
          )}

          {/* Issues List */}
          <div>
            <h4 className="text-sm font-bold text-slate-800 mb-3 flex items-center justify-between">
              <span>Audit Findings ({report.issues.length})</span>
              {report.issues.length === 0 && (
                <span className="text-xs text-emerald-600 font-semibold">100% Clean Roster</span>
              )}
            </h4>

            {report.issues.length === 0 ? (
              <div className="text-center py-8 bg-emerald-50/50 rounded-xl border border-emerald-100">
                <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-bold text-emerald-800">No Discrepancies Found</p>
                <p className="text-xs text-emerald-600 mt-1">
                  All math invariants, EPF/ESIC ceilings, and identity checks conform to statutory rules.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {report.issues.map((issue, idx) => {
                  const isCrit = issue.severity === AuditSeverity.CRITICAL
                  const isInfo = issue.severity === AuditSeverity.INFO
                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-xl border text-sm transition-all ${
                        isCrit
                          ? 'bg-rose-50/60 border-rose-200'
                          : isInfo
                            ? 'bg-sky-50/60 border-sky-200'
                            : 'bg-amber-50/60 border-amber-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          {isCrit ? (
                            <AlertOctagon className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                          ) : isInfo ? (
                            <Info className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                          )}
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  isCrit
                                    ? 'bg-rose-200 text-rose-800'
                                    : isInfo
                                      ? 'bg-sky-200 text-sky-800'
                                      : 'bg-amber-200 text-amber-800'
                                }`}
                              >
                                {issue.severity}
                              </span>
                              <span className="text-xs font-semibold text-slate-700">
                                {issue.issue_type}
                              </span>
                              {issue.employee_name && (
                                <span className="inline-flex items-center gap-1 text-xs text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 font-medium">
                                  <User className="w-3 h-3 text-slate-400" />
                                  {issue.employee_name} ({issue.employee_code || 'No Code'})
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-800 mt-1.5 leading-relaxed font-medium">
                              {issue.description}
                            </p>
                            {issue.suggested_action && (
                              <p className="text-xs text-slate-500 mt-1">
                                <span className="font-semibold text-slate-600">Action:</span> {issue.suggested_action}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onReAudit(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5 text-indigo-600" />
              Re-run Full AI Audit
            </button>
            <button
              onClick={() => onReAudit(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              Quick Rule Audit
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              Back to Review Grid
            </button>
            {isBlocked ? (
              <button
                onClick={onForceExport}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-rose-700 bg-rose-100 hover:bg-rose-200 rounded-lg transition-colors border border-rose-300"
              >
                <Download className="w-3.5 h-3.5" />
                Override & Export Anyway
              </button>
            ) : (
              <button
                onClick={onForceExport}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                Proceed to Export
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
