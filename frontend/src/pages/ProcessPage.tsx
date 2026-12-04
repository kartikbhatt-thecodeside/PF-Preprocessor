import { useState, useEffect, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { Loader2, AlertCircle, RefreshCw, Save, Download, ShieldCheck, ShieldAlert, Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { getSession, processSession, submitReview, exportExcel, runAudit } from '../api/client'
import { SessionSummary, MatchResult, ReviewUpdateItem, MatchStatus, AuditReport } from '../types'
import SummaryCards from '../components/SummaryCards'
import ReviewGrid from '../components/ReviewGrid'
import UnmatchedList from '../components/UnmatchedList'
import AuditPanel from '../components/AuditPanel'

export default function ProcessPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [summary, setSummary] = useState<SessionSummary | null>(null)
  const [matches, setMatches] = useState<MatchResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null)
  const [auditing, setAuditing] = useState(false)
  const [showAuditModal, setShowAuditModal] = useState(false)

  const loadSession = useCallback(async () => {
    if (!sessionId) return
    setLoading(true)
    setError(null)
    try {
      let data: SessionSummary
      try {
        data = await getSession(sessionId)
      } catch (fetchErr: any) {
        if (fetchErr?.response?.status === 400) {
          data = await processSession(sessionId)
        } else {
          throw fetchErr
        }
      }
      setSummary(data)
      setMatches(data.matches || [])
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail || 'Failed to process session. Please try again.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    loadSession()
  }, [loadSession])

  const handleUpdateMatch = (index: number, updates: Partial<MatchResult>) => {
    setMatches((prev) => {
      const updated = [...prev]
      updated[index] = { ...updated[index], ...updates }
      return updated
    })
  }

  const handleSaveReview = async () => {
    if (!sessionId) return
    setSaving(true)
    try {
      const updates: ReviewUpdateItem[] = matches
        .filter((m) => m.base_row_index != null)
        .map((m) => ({
          base_row_index: m.base_row_index!,
          pay_days: m.pay_days,
          pf_wage: m.pf_wage,
          esi_wage: m.esi_wage,
          gross_wage: m.gross_wage,
          confirmed: m.confirmed,
          match_status: m.match_status,
        }))
      const data = await submitReview(sessionId, updates)
      setSummary(data)
      setMatches(data.matches || [])
      toast.success('Review changes saved successfully!')
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Failed to save review.'
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const handleRunAudit = async (enableAi = true) => {
    if (!sessionId) return
    setAuditing(true)
    setShowAuditModal(true)
    try {
      const rep = await runAudit(sessionId, enableAi)
      setAuditReport(rep)
      if (rep.overall_status === 'CRITICAL_BLOCKED') {
        toast.error(`Audit Blocked: ${rep.critical_count} critical compliance issues found!`, { duration: 5000 })
      } else if (rep.ai_audit_status === 'FAILED') {
        toast(`AI check failed (${rep.ai_audit_error || 'connection issue'}). Deterministic compliance rules passed.`, {
          icon: '⚠️',
          duration: 6000,
        })
      } else if (rep.overall_status === 'WARNING') {
        toast('Audit passed with statutory warnings to review.', { icon: '⚠️' })
      } else {
        toast.success('Independent audit passed 100%! Ready for export.')
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Failed to complete independent audit.'
      toast.error(msg)
    } finally {
      setAuditing(false)
    }
  }

  const handleExport = async (force = false) => {
    if (!sessionId) return
    setExporting(true)
    try {
      const outcome = await exportExcel(sessionId, force, summary?.base_file_name)
      if (outcome.aiWarning) {
        toast.success('Excel downloaded (Deterministic rules passed).', { duration: 4000 })
        toast(outcome.aiWarning, { icon: '⚠️', duration: 7000 })
      } else if (outcome.auditStatus === 'AI_VERIFIED') {
        toast.success('Updated Excel downloaded (Verified by AI + Compliance Audit)!')
      } else {
        toast.success('Updated base Excel downloaded successfully!')
      }
      setShowAuditModal(false)
    } catch (err: any) {
      // Check if blocked by pre-flight audit
      if (err?.response?.status === 422) {
        toast.error('Export blocked by Compliance Audit Gate! Opening audit report...', { duration: 6000 })
        handleRunAudit(true)
      } else {
        const msg = err?.response?.data?.detail || 'Failed to export Excel.'
        toast.error(msg)
      }
    } finally {
      setExporting(false)
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32">
        <Loader2 className="h-12 w-12 text-indigo-500 animate-spin mb-4" />
        <p className="text-gray-600 font-medium">Processing files…</p>
        <p className="text-sm text-gray-400 mt-1">
          Matching employees and calculating wages
        </p>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-32">
        <div className="bg-red-50 border border-red-200 rounded-xl p-8 max-w-md w-full text-center">
          <AlertCircle className="h-12 w-12 text-red-400 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-red-700 mb-2">Processing Error</h2>
          <p className="text-sm text-red-600 mb-6">{error}</p>
          <button
            onClick={loadSession}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-700 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!summary) return null

  return (
    <div className="pb-24">
      {/* Session Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Processing Results</h1>
          <p className="text-sm text-gray-400 mt-1 font-mono">
            Session: {sessionId?.substring(0, 12)}…
          </p>
        </div>
        {summary.extraction_notes && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
            {summary.extraction_notes}
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <SummaryCards summary={summary} matches={matches} />

      {/* Review Grid */}
      <ReviewGrid matches={matches} onUpdateMatch={handleUpdateMatch} />

      {/* Unmatched List */}
      <UnmatchedList unmatched={summary.unmatched_client || []} />

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-t border-gray-200 shadow-lg z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          {/* Audit Status Button */}
          <div>
            <button
              onClick={() => handleRunAudit(true)}
              disabled={auditing}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border transition-all ${
                auditReport?.overall_status === 'CRITICAL_BLOCKED'
                  ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                  : auditReport?.overall_status === 'WARNING'
                    ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                    : auditReport?.overall_status === 'PASSED'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              {auditing ? (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              ) : auditReport?.overall_status === 'CRITICAL_BLOCKED' ? (
                <ShieldAlert className="h-4 w-4 text-rose-600" />
              ) : auditReport?.overall_status === 'PASSED' ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <Sparkles className="h-4 w-4 text-indigo-600" />
              )}
              <span>
                {auditing
                  ? 'Auditing Final File…'
                  : auditReport
                    ? `Audit Score: ${auditReport.audit_score}/100 (${auditReport.overall_status})`
                    : 'Independent AI & Rule Audit'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveReview}
              disabled={saving}
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg transition-all ${
                saving
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm hover:shadow-md'
              }`}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Review Changes
            </button>
            <button
              onClick={() => handleExport(false)}
              disabled={exporting}
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg transition-all ${
                exporting
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-green-600 text-white hover:bg-green-700 shadow-sm hover:shadow-md'
              }`}
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download Updated Base Excel
            </button>
          </div>
        </div>
      </div>

      {/* Independent Audit Modal */}
      {showAuditModal && (
        <AuditPanel
          report={auditReport}
          loading={auditing}
          onClose={() => setShowAuditModal(false)}
          onReAudit={(enableAi) => handleRunAudit(enableAi)}
          onForceExport={() => handleExport(true)}
        />
      )}
    </div>
  )
}
