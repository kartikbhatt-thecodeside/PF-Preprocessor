import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams, useLocation } from 'react-router-dom'
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  Save,
  Download,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Clock,
  HelpCircle,
  CheckCircle2,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  getSession,
  processSession,
  submitReview,
  exportExcel,
  runAudit,
  type ExportOutcome,
} from '../api/client'
import {
  SessionSummary,
  MatchResult,
  MatchStatus,
  ReviewUpdateItem,
  AuditReport,
} from '../types'
import SummaryCards, { ReviewFilterType } from '../components/SummaryCards'
import ReviewGrid, { isRowModified } from '../components/ReviewGrid'
import UnmatchedList from '../components/UnmatchedList'
import AuditPanel from '../components/AuditPanel'
import ExportConfirmModal from '../components/ExportConfirmModal'
import { useLanguage } from '../i18n/translations'
import { useUnsavedChanges } from '../context/UnsavedChangesContext'

const HELP_STORAGE_KEY = 'pf_preprocessor_hide_quick_guide'

function formatSavedTime(iso?: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function ProcessPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const location = useLocation()
  const { t } = useLanguage()
  const { setHasUnsavedChanges } = useUnsavedChanges()
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const auditReqIdRef = useRef(0)

  const preloadedSummary = (location.state as { preloadedSummary?: SessionSummary } | null)
    ?.preloadedSummary

  const [summary, setSummary] = useState<SessionSummary | null>(preloadedSummary || null)
  const [matches, setMatches] = useState<MatchResult[]>(preloadedSummary?.matches || [])
  const [savedMatches, setSavedMatches] = useState<MatchResult[]>(preloadedSummary?.matches || [])
  const [rejectedBackups, setRejectedBackups] = useState<Record<number, MatchResult>>({})

  const [loading, setLoading] = useState(!preloadedSummary)
  const [loadingStage, setLoadingStage] = useState<'loading' | 'processing'>('loading')
  const [hasLoadError, setHasLoadError] = useState(false)
  const [loadErrorDetail, setLoadErrorDetail] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [lastSavedIso, setLastSavedIso] = useState<string | null>(
    preloadedSummary?.updated_at || null
  )

  const [activeFilter, setActiveFilter] = useState<ReviewFilterType>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [highlightedRowIndex, setHighlightedRowIndex] = useState<number | null>(null)

  const [auditReport, setAuditReport] = useState<AuditReport | null>(null)
  const [auditing, setAuditing] = useState(false)
  const [showAuditModal, setShowAuditModal] = useState(false)

  const ackStorageKey = sessionId ? `pf_audit_ack_${sessionId}` : null
  const [acknowledgedKeys, setAcknowledgedKeys] = useState<Set<string>>(() => {
    if (!ackStorageKey) return new Set()
    try {
      const raw = localStorage.getItem(ackStorageKey)
      return raw ? new Set(JSON.parse(raw)) : new Set()
    } catch {
      return new Set()
    }
  })

  const [showExportModal, setShowExportModal] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [downloadOutcome, setDownloadOutcome] = useState<ExportOutcome | null>(null)

  const [hideGuide, setHideGuide] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HELP_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const editedRowIndices = useMemo(() => {
    const set = new Set<number>()
    matches.forEach((m, i) => {
      if (isRowModified(m, savedMatches[i]) && m.base_row_index != null) {
        set.add(m.base_row_index)
      }
    })
    return set
  }, [matches, savedMatches])

  const editedCount = useMemo(() => {
    return matches.reduce(
      (count, m, i) => (isRowModified(m, savedMatches[i]) ? count + 1 : count),
      0
    )
  }, [matches, savedMatches])

  const hasUnsavedChanges = editedCount > 0

  useEffect(() => {
    setHasUnsavedChanges(hasUnsavedChanges)
    return () => setHasUnsavedChanges(false)
  }, [hasUnsavedChanges, setHasUnsavedChanges])

  // Browser close/refresh protection ONLY when dirty
  useEffect(() => {
    if (!hasUnsavedChanges) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [hasUnsavedChanges])

  // Stable loader (must NOT depend on `t` so EN/GU toggle never reloads and wipes edits)
  const loadSession = useCallback(async () => {
    if (!sessionId) return
    setLoading(true)
    setLoadingStage('loading')
    setHasLoadError(false)
    setLoadErrorDetail(null)
    try {
      let data: SessionSummary
      try {
        data = await getSession(sessionId)
      } catch (fetchErr: any) {
        if (fetchErr?.response?.status === 400) {
          setLoadingStage('processing')
          data = await processSession(sessionId)
        } else {
          throw fetchErr
        }
      }
      setSummary(data)
      const loadedMatches = data.matches || []
      setMatches(loadedMatches)
      setSavedMatches(loadedMatches)
      setRejectedBackups({})
      if (data.updated_at) setLastSavedIso(data.updated_at)
    } catch (err: any) {
      setHasLoadError(true)
      setLoadErrorDetail(err?.response?.data?.detail || null)
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    if (!preloadedSummary || preloadedSummary.session_id !== sessionId) {
      loadSession()
    }
  }, [loadSession, preloadedSummary, sessionId])

  const handleUpdateMatch = (index: number, updates: Partial<MatchResult>) => {
    setMatches((prev) => {
      const updated = [...prev]
      updated[index] = { ...updated[index], ...updates }
      return updated
    })
  }

  const handleRejectMatch = (index: number) => {
    const current = matches[index]
    if (!current) return
    setRejectedBackups((prev) => ({ ...prev, [index]: current }))
    handleUpdateMatch(index, {
      confirmed: false,
      match_status: MatchStatus.UNMATCHED,
    })
  }

  const handleRestoreMatch = (index: number) => {
    const backup = rejectedBackups[index]
    if (!backup) return
    setMatches((prev) => {
      const updated = [...prev]
      updated[index] = backup
      return updated
    })
    setRejectedBackups((prev) => {
      const next = { ...prev }
      delete next[index]
      return next
    })
  }

  const handleSaveReview = useCallback(async (): Promise<boolean> => {
    if (!sessionId) return false
    setSaving(true)
    try {
      const updates: ReviewUpdateItem[] = matches
        .map((m, origIdx) => ({
          m,
          origIdx,
          prevBaseIdx: savedMatches[origIdx]?.base_row_index ?? null,
          targetIdx: m.base_row_index ?? savedMatches[origIdx]?.base_row_index ?? null,
        }))
        .filter((item): item is { m: MatchResult; origIdx: number; prevBaseIdx: number | null; targetIdx: number } => item.targetIdx != null)
        .map(({ m, origIdx, prevBaseIdx, targetIdx }) => ({
          match_index: origIdx,
          previous_base_row_index: prevBaseIdx,
          base_row_index: targetIdx,
          base_code: m.base_code,
          base_name: m.base_name,
          pay_days: m.pay_days,
          pf_wage: m.pf_wage,
          esi_wage: m.esi_wage,
          gross_wage: m.gross_wage,
          confirmed: m.confirmed,
          match_status: m.match_status,
        }))
      const data = await submitReview(sessionId, updates)
      setSummary(data)
      const nextMatches = data.matches || []
      setMatches(nextMatches)
      setSavedMatches(nextMatches)
      setRejectedBackups({})
      setLastSavedIso(data.updated_at || new Date().toISOString())
      setAuditReport(null)
      setAcknowledgedKeys(new Set())
      if (ackStorageKey) {
        try {
          localStorage.removeItem(ackStorageKey)
        } catch {
          // ignore
        }
      }
      toast.success(
        t(
          'All changes saved! Run Compliance Audit next before download.',
          'બધા ફેરફારો સેવ થઈ ગયા! હવે ડાઉનલોડ પહેલાં નિયમ ચકાસણી કરો.'
        )
      )
      return true
    } catch (err: any) {
      const msg = err?.response?.data?.detail || t('Failed to save review changes.', 'ફેરફારો સેવ કરવામાં ભૂલ આવી.')
      toast.error(msg)
      return false
    } finally {
      setSaving(false)
    }
  }, [sessionId, matches, savedMatches, ackStorageKey, t])

  const handleRunAudit = useCallback(
    async (enableAi = true, openModal = true): Promise<AuditReport | null> => {
      if (!sessionId) return null
      const reqId = ++auditReqIdRef.current
      setAuditing(true)
      if (openModal) setShowAuditModal(true)
      try {
        const rep = await runAudit(sessionId, enableAi)
        // Ignore stale in-flight response if user switched to Offline Rules or closed modal
        if (reqId !== auditReqIdRef.current) return null

        setAuditReport(rep)
        if (rep.overall_status === 'CRITICAL_BLOCKED') {
          toast.error(
            t(
              `Export blocked: ${rep.critical_count} critical error(s) need fixing.`,
              `ડાઉનલોડ બંધ: ${rep.critical_count} ગંભીર ભૂલો સુધારવી જરૂરી છે.`
            ),
            { duration: 5000 }
          )
        } else if (rep.ai_audit_status === 'FAILED') {
          toast(
            t(
              'AI check unavailable — offline compliance rules passed.',
              'AI ચકાસણી થઈ શકી નથી — ઓફલાઇન નિયમ ચકાસણી પાસ થઈ છે.'
            ),
            { icon: '⚠️', duration: 5000 }
          )
        } else if (rep.overall_status === 'WARNING') {
          toast(
            t(
              'Check complete with statutory warnings to review.',
              'નિયમ સંબંધિત ચેતવણીઓ મળી છે — કૃપા કરીને તપાસો.'
            ),
            { icon: '⚠️' }
          )
        } else {
          toast.success(
            t(
              'Pre-flight checks passed! Ready to download.',
              'પ્રાથમિક તપાસ પાસ થઈ! ડાઉનલોડ માટે તૈયાર.'
            )
          )
        }
        return rep
      } catch (err: any) {
        if (reqId !== auditReqIdRef.current) return null
        const msg =
          err?.response?.data?.detail ||
          t(
            'Failed to run compliance audit. Check your connection and try again.',
            'ચકાસણી ચલાવવામાં ભૂલ આવી. ફરી પ્રયાસ કરો.'
          )
        toast.error(msg)
        return null
      } finally {
        if (reqId === auditReqIdRef.current) {
          setAuditing(false)
        }
      }
    },
    [sessionId, t]
  )

  const handleOpenExportModal = async () => {
    setDownloadOutcome(null)
    setShowExportModal(true)
    if (!hasUnsavedChanges && !auditReport) {
      await handleRunAudit(true, false)
    }
  }

  const handleConfirmDownload = async () => {
    if (!sessionId) return
    setExporting(true)
    try {
      const outcome = await exportExcel(sessionId, false, summary?.base_file_name)
      setDownloadOutcome(outcome)
      toast.success(
        t(`Downloaded ${outcome.downloadedFileName}`, `${outcome.downloadedFileName} ડાઉનલોડ થયું`)
      )
    } catch (err: any) {
      if (err?.response?.status === 422) {
        setShowExportModal(false)
        toast.error(
          t('Export blocked by critical errors. Opening Audit Report.', 'ગંભીર ભૂલોને કારણે ડાઉનલોડ બંધ છે.'),
          { duration: 5000 }
        )
        await handleRunAudit(true, true)
      } else {
        const msg =
          err?.response?.data?.detail || t('Failed to export Excel file.', 'Excel ડાઉનલોડ કરવામાં ભૂલ આવી.')
        toast.error(msg)
      }
    } finally {
      setExporting(false)
    }
  }

  const handleJumpToEmployee = (baseRowIndex: number) => {
    setShowAuditModal(false)
    setShowExportModal(false)
    setActiveFilter('all')
    setSearchQuery('')
    setHighlightedRowIndex(baseRowIndex)
    setTimeout(() => setHighlightedRowIndex(null), 5000)
  }

  const handleJumpToUnmatched = () => {
    const el = document.getElementById('unmatched-section')
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleToggleAcknowledge = (key: string) => {
    setAcknowledgedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      if (ackStorageKey) {
        try {
          localStorage.setItem(ackStorageKey, JSON.stringify([...next]))
        } catch {
          // ignore
        }
      }
      return next
    })
  }

  const handleDownloadSummaryTxt = () => {
    if (!summary) return
    const confirmed = matches.filter((m) => m.confirmed && m.match_status !== 'UNMATCHED')
    const pfTot = confirmed.reduce((a, m) => a + (m.pf_wage ?? 0), 0)
    const esiTot = confirmed.reduce((a, m) => a + (m.esi_wage ?? 0), 0)
    const grossTot = confirmed.reduce((a, m) => a + (m.gross_wage ?? 0), 0)

    const lines = [
      t('Payroll & PF Challan Verification Summary', 'પગાર અને PF ચલણ ચકાસણી સારાંશ'),
      `${t('Session ID', 'સેશન નંબર')}: ${summary.session_id}`,
      `${t('Payroll Period', 'પગાર મહિનો')}: ${summary.payroll_period || t('Detected from uploaded sheet', 'અપલોડ ફાઇલ મુજબ')}`,
      `${t('Base Template File', 'બેઝ ફાઇલ')}: ${summary.base_file_name || 'N/A'}`,
      `${t('Client Payroll File', 'ક્લાયન્ટ ફાઇલ')}: ${summary.client_file_name || 'N/A'}`,
      `${t('Included Staff', 'Excel માં સામેલ કર્મચારી')}: ${confirmed.length}`,
      `${t('Total PF Wage', 'કુલ PF Wage')}: INR ${pfTot}`,
      `${t('Total ESI Wage', 'કુલ ESI Wage')}: INR ${esiTot}`,
      `${t('Total Gross Wage', 'કુલ ગ્રોસ પગાર')}: INR ${grossTot}`,
      `${t('Check Status', 'તપાસ પરિણામ')}: ${auditReport?.overall_status || t('Not Run', 'તપાસ બાકી')}`,
      `${t('Rule Set', 'નિયમ આવૃત્તિ')}: ${auditReport?.rule_version || 'Pre-Flight Engine (2026 Config)'}`,
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `summary_${summary.session_id.substring(0, 8)}.txt`)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  }

  // Supplementary keyboard shortcuts (UI buttons remain primary)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (hasUnsavedChanges && !saving) handleSaveReview()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (searchInputRef.current) {
          e.preventDefault()
          searchInputRef.current.focus()
        }
      } else if (e.key === 'Escape') {
        if (showAuditModal) {
          auditReqIdRef.current++
          setAuditing(false)
          setShowAuditModal(false)
        } else if (showExportModal) {
          setShowExportModal(false)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasUnsavedChanges, saving, handleSaveReview, showAuditModal, showExportModal])

  // Genuine Loading State
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-28">
        <Loader2 className="h-12 w-12 text-indigo-600 animate-spin mb-4" />
        <p className="text-lg font-bold text-slate-800">
          {loadingStage === 'processing'
            ? t('Matching employees and calculating wages…', 'કર્મચારીઓ મેચ અને પગાર ગણતરી થઈ રહી છે…')
            : t('Loading payroll review…', 'પગાર સમીક્ષા લોડ થઈ રહી છે…')}
        </p>
        <p className="text-sm text-slate-500 mt-1">
          {t('Please wait — do not close this tab.', 'કૃપા કરીને રાહ જુઓ — આ ટેબ બંધ ન કરશો.')}
        </p>
      </div>
    )
  }

  // Actionable Error State
  if (hasLoadError) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 max-w-lg w-full text-center shadow-xs">
          <AlertCircle className="h-12 w-12 text-rose-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-rose-900 mb-2">
            {t('Could Not Open This Session', 'આ સેશન ખૂલી શક્યું નથી')}
          </h2>
          <p className="text-sm text-rose-700 mb-6">
            {loadErrorDetail ||
              t(
                'Could not load this payroll session. Try clicking Try Again, or upload the files again.',
                'આ પગાર સેશન લોડ થઈ શક્યું નથી. ફરી પ્રયાસ કરો અથવા ફરીથી ફાઇલો અપલોડ કરો.'
              )}
          </p>
          <button
            type="button"
            onClick={loadSession}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-rose-600 text-white text-sm font-semibold rounded-xl hover:bg-rose-700 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            {t('Try Again', 'ફરી પ્રયાસ કરો')}
          </button>
        </div>
      </div>
    )
  }

  if (!summary) return null

  const formattedSavedTime = formatSavedTime(lastSavedIso || summary.updated_at)
  const unmatchedItems = matches
    .map((match, index) => ({ match, index }))
    .filter(({ match }) => match.match_status === MatchStatus.UNMATCHED)
  const restorableIndices = new Set(Object.keys(rejectedBackups).map(Number))

  return (
    <div className="pb-28">
      {/* Compact Header + Save Status */}
      <div className="mb-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {t('Review Matched Payroll & Totals', 'મેચ થયેલ પગાર અને સરવાળાની સમીક્ષા')}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
            {summary.payroll_period && (
              <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                {summary.payroll_period}
              </span>
            )}
            {summary.base_file_name && (
              <span>
                {t('Output File:', 'આઉટપુટ ફાઇલ:')}{' '}
                <strong className="text-slate-700">{summary.base_file_name}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Save Status Indicator */}
        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges ? (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
              {t(`${editedCount} unsaved edit(s)`, `${editedCount} ફેરફાર સેવ બાકી`)}
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>
                {formattedSavedTime
                  ? t(`All changes saved • ${formattedSavedTime}`, `બધા ફેરફારો સેવ • ${formattedSavedTime}`)
                  : t('All changes saved', 'બધા ફેરફારો સેવ છે')}
              </span>
            </div>
          )}

          {hideGuide && (
            <button
              type="button"
              onClick={() => {
                setHideGuide(false)
                try {
                  localStorage.removeItem(HELP_STORAGE_KEY)
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-indigo-700 bg-white border border-slate-200 hover:bg-indigo-50 cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              {t('Steps Help', 'મદદ')}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Quick Help Guide (dismissible) */}
      {!hideGuide && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between gap-3 text-xs text-indigo-950">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>
              <strong>{t('Steps:', 'પગલાં:')}</strong>{' '}
              {t(
                '1. Check yellow rows & edit wages if needed → 2. Save Changes → 3. Compliance Check → 4. Verify & Download Excel.',
                '૧. પીળી લાઇન તપાસી જરૂર મુજબ સુધારો કરો → ૨. ફેરફારો સેવ કરો → ૩. નિયમ ચકાસણી કરો → ૪. તપાસીને Excel ડાઉનલોડ કરો.'
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setHideGuide(true)
              try {
                localStorage.setItem(HELP_STORAGE_KEY, '1')
              } catch {
                // ignore
              }
            }}
            className="text-indigo-500 hover:text-indigo-800 p-1 cursor-pointer"
            title={t('Hide guide', 'છુપાવો')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Clickable Summary Cards + Reconciliation Strip */}
      <SummaryCards
        summary={summary}
        matches={matches}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        onJumpToUnmatched={handleJumpToUnmatched}
        editedCount={editedCount}
      />

      {/* Sticky-Column Review Table */}
      <ReviewGrid
        matches={matches}
        savedMatches={savedMatches}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        highlightedRowIndex={highlightedRowIndex}
        searchInputRef={searchInputRef}
        onUpdateMatch={handleUpdateMatch}
        onRejectMatch={handleRejectMatch}
      />

      {/* Unmatched / New Joiners Section */}
      <UnmatchedList
        unmatched={unmatchedItems}
        restorableIndices={restorableIndices}
        onRestoreMatch={handleRestoreMatch}
      />

      {/* Guided Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xs border-t border-slate-200 shadow-lg z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Step 1: Save & Step 2: Check */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSaveReview}
              disabled={saving || !hasUnsavedChanges}
              className={`inline-flex items-center gap-2 h-11 px-5 text-sm font-bold rounded-xl transition-all ${
                hasUnsavedChanges && !saving
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs cursor-pointer'
                  : 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
              }`}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {hasUnsavedChanges
                ? t(`1. Save Changes (${editedCount})`, `૧. ફેરફારો સેવ કરો (${editedCount})`)
                : t('1. Saved', '૧. સેવ થયેલ')}
            </button>

            <button
              type="button"
              onClick={() => handleRunAudit(true, true)}
              disabled={auditing}
              className={`inline-flex items-center gap-2 h-11 px-4 text-sm font-semibold rounded-xl border transition-all cursor-pointer ${
                hasUnsavedChanges
                  ? 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
                  : auditReport?.overall_status === 'CRITICAL_BLOCKED'
                    ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                    : auditReport?.overall_status === 'WARNING'
                      ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                      : auditReport?.overall_status === 'PASSED'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                        : 'bg-indigo-50 border-indigo-300 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              {auditing ? (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              ) : hasUnsavedChanges ? (
                <Sparkles className="h-4 w-4 text-slate-500" />
              ) : auditReport?.overall_status === 'CRITICAL_BLOCKED' ? (
                <ShieldAlert className="h-4 w-4 text-rose-600" />
              ) : auditReport?.overall_status === 'PASSED' ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <Sparkles className="h-4 w-4 text-indigo-600" />
              )}
              <span>
                {auditing
                  ? t('2. Checking Rules…', '૨. તપાસ ચાલુ છે…')
                  : hasUnsavedChanges && auditReport
                    ? t('2. Save & Re-check Needed', '૨. સેવ કરી ફરી તપાસો')
                    : auditReport
                      ? auditReport.overall_status === 'CRITICAL_BLOCKED'
                        ? t(
                            `2. Audit: ${auditReport.critical_count} Critical`,
                            `૨. તપાસ: ${auditReport.critical_count} ગંભીર`
                          )
                        : auditReport.overall_status === 'WARNING'
                          ? t(
                              `2. Audit: ${auditReport.warning_count} Warning(s)`,
                              `૨. તપાસ: ${auditReport.warning_count} ચેતવણી`
                            )
                          : t('2. Check Passed', '૨. તપાસ પાસ')
                      : t('2. Run Compliance Check', '૨. નિયમ ચકાસણી કરો')}
              </span>
            </button>
          </div>

          {/* Step 3: Export CTA */}
          <div className="flex items-center gap-3">
            {lastSavedIso && (
              <span className="hidden md:inline-flex items-center gap-1 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {formatSavedTime(lastSavedIso)}
              </span>
            )}
            <button
              type="button"
              onClick={handleOpenExportModal}
              disabled={exporting}
              className={`inline-flex items-center gap-2 h-11 px-6 text-sm font-bold rounded-xl transition-all cursor-pointer ${
                hasUnsavedChanges
                  ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs hover:shadow-md'
              }`}
            >
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {t('3. Verify & Download Excel', '૩. તપાસીને Excel ડાઉનલોડ કરો')}
            </button>
          </div>
        </div>
      </div>

      {/* Audit Modal */}
      {showAuditModal && (
        <AuditPanel
          report={auditReport}
          loading={auditing}
          matches={matches}
          hasUnsavedChanges={hasUnsavedChanges}
          editedRowIndices={editedRowIndices}
          acknowledgedKeys={acknowledgedKeys}
          onToggleAcknowledge={handleToggleAcknowledge}
          onJumpToEmployee={handleJumpToEmployee}
          onClose={() => {
            auditReqIdRef.current++
            setAuditing(false)
            setShowAuditModal(false)
          }}
          onReAudit={(enableAi) => handleRunAudit(enableAi, true)}
          onProceedToExport={() => {
            setShowAuditModal(false)
            handleOpenExportModal()
          }}
        />
      )}

      {/* Export Confirmation Summary & Download Success Modal */}
      <ExportConfirmModal
        open={showExportModal}
        summary={summary}
        matches={matches}
        hasUnsavedChanges={hasUnsavedChanges}
        editedCount={editedCount}
        saving={saving}
        auditReport={auditReport}
        auditing={auditing}
        exporting={exporting}
        downloadOutcome={downloadOutcome}
        onSaveFirst={handleSaveReview}
        onRunPreFlightAudit={async () => {
          await handleRunAudit(true, false)
        }}
        onOpenAuditDetails={() => {
          setShowExportModal(false)
          setShowAuditModal(true)
        }}
        onConfirmDownload={handleConfirmDownload}
        onDownloadSummaryTxt={handleDownloadSummaryTxt}
        onClose={() => setShowExportModal(false)}
      />
    </div>
  )
}
