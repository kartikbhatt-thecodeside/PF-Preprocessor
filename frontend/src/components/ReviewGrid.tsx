import { useMemo, useEffect, useRef, Fragment } from 'react'
import { Check, X, Search, RotateCcw, AlertTriangle, Edit3, ArrowDown } from 'lucide-react'
import { MatchResult, MatchStatus } from '../types'
import { ReviewFilterType } from './SummaryCards'
import { useLanguage } from '../i18n/translations'

interface ReviewGridProps {
  matches: MatchResult[]
  savedMatches: MatchResult[]
  activeFilter: ReviewFilterType
  onFilterChange: (filter: ReviewFilterType) => void
  searchQuery: string
  onSearchChange: (q: string) => void
  highlightedRowIndex: number | null
  editedCount: number
  searchInputRef?: React.RefObject<HTMLInputElement | null>
  onUpdateMatch: (index: number, updates: Partial<MatchResult>) => void
  onRejectMatch: (index: number) => void
}

const statusOrder: Record<MatchStatus, number> = {
  [MatchStatus.FUZZY_REVIEW]: 0,
  [MatchStatus.EXACT_PF]: 1,
  [MatchStatus.FUZZY_HIGH]: 2,
  [MatchStatus.UNMATCHED]: 3,
}

export function isRowModified(curr: MatchResult, saved?: MatchResult): boolean {
  if (!saved) return false
  return (
    (curr.base_row_index ?? null) !== (saved.base_row_index ?? null) ||
    (curr.pay_days ?? null) !== (saved.pay_days ?? null) ||
    (curr.pf_wage ?? null) !== (saved.pf_wage ?? null) ||
    (curr.esi_wage ?? null) !== (saved.esi_wage ?? null) ||
    (curr.gross_wage ?? null) !== (saved.gross_wage ?? null) ||
    Boolean(curr.confirmed) !== Boolean(saved.confirmed) ||
    curr.match_status !== saved.match_status
  )
}

function formatFriendlyReason(reason: string | null | undefined, t: (en: string, gu: string) => string): string | null {
  if (!reason) return null
  const upper = reason.toUpperCase()
  if (upper.includes('DUPLICATE_BASE_NAME')) {
    return t(
      'Duplicate name in Base — choose correct employee below',
      'બેઝ ફાઇલમાં સમાન નામ — નીચેથી સાચો કર્મચારી પસંદ કરો'
    )
  }
  if (upper.includes('AMBIGUOUS_DUPLICATE_NAME')) {
    return t(
      'Multiple employees share this name — choose correct code below',
      'એકથી વધુ સમાન નામ મળ્યા — નીચેથી સાચો કોડ પસંદ કરો'
    )
  }
  if (upper.includes('DUPLICATE_PF_IN_BASE')) {
    return t(
      'Duplicate PF No. in Base — choose correct employee below',
      'બેઝ ફાઇલમાં સમાન PF નં. — નીચેથી સાચો કર્મચારી પસંદ કરો'
    )
  }
  if (upper.includes('PF_MATCH_BUT_NAME_CONFLICT')) {
    return t('PF No. matched, but employee name looks different — please check', 'PF નંબર મેચ થયો પણ નામ અલગ લાગે છે — તપાસો')
  }
  if (upper.includes('FIRST_AND_SURNAME')) {
    return t('First & last name match (check middle name)', 'પ્રથમ અને અટક મેચ (વચલું નામ તપાસો)')
  }
  if (upper.includes('SURNAME_ONLY')) {
    return t('Only surname matched — kept unmatched for safety', 'ફક્ત અટક મેચ થઈ — સુરક્ષા માટે અલગ રાખેલ')
  }
  if (upper.includes('UNMATCHED')) {
    return t('No matching employee found in Base Template', 'બેઝ ટેમ્પલેટમાં કોઈ મેચ મળ્યો નથી')
  }
  // Omit redundant "Exact PF" / "Full name matches accurately" subtext under clear Matched rows
  return null
}

function StatusBadge({
  match,
  t,
}: {
  match: MatchResult
  t: (en: string, gu: string) => string
}) {
  if (match.match_status === MatchStatus.FUZZY_REVIEW && match.confirmed) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <span className="w-2 h-2 rounded-full bg-emerald-500" />
        {t('Verified by You', 'તમારા દ્વારા મંજૂર')}
      </span>
    )
  }

  if (match.match_status === MatchStatus.FUZZY_REVIEW) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
        {t('Needs Verification', 'ચકાસણી જરૂરી')}
      </span>
    )
  }

  if (match.match_status === MatchStatus.EXACT_PF) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <span className="w-2 h-2 rounded-full bg-emerald-500" />
        {t('Matched (PF No.)', 'મેચ (PF નં.)')}
      </span>
    )
  }

  if (match.match_status === MatchStatus.FUZZY_HIGH) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
        <span className="w-2 h-2 rounded-full bg-indigo-500" />
        {t('Matched (Name)', 'મેચ (નામ)')}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 whitespace-nowrap">
      <span className="w-2 h-2 rounded-full bg-rose-500" />
      {t('New Joiner / Excluded', 'નવા / બાકાત')}
    </span>
  )
}

function ValueOriginBadge({
  source,
  modified,
  confidence,
  reasoning,
  lang,
  t,
}: {
  source?: string | null
  modified: boolean
  confidence?: string | null
  reasoning?: string | null
  lang: 'en' | 'gu'
  t: (en: string, gu: string) => string
}) {
  if (modified) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 whitespace-nowrap">
        <Edit3 className="h-3.5 w-3.5" />
        {t('Edited Manually', 'જાતે સુધારેલ')}
      </span>
    )
  }
  if (!source) return <span className="text-slate-400 text-xs">—</span>
  const isExtracted = source.toUpperCase() === 'EXTRACTED'
  const isLow = confidence?.toUpperCase() === 'LOW'
  return (
    <span
      title={lang === 'en' ? reasoning || undefined : undefined}
      className={`text-xs whitespace-nowrap ${
        isLow
          ? 'font-semibold text-rose-700'
          : isExtracted
            ? 'text-slate-500'
            : 'font-medium text-amber-700'
      }`}
    >
      {isExtracted
        ? t('From Client File', 'ક્લાયન્ટ ફાઇલમાંથી')
        : t('Calc. from PF Ded.', 'PF કપાતથી ગણેલ')}
    </span>
  )
}

export default function ReviewGrid({
  matches,
  savedMatches,
  activeFilter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  highlightedRowIndex,
  editedCount,
  searchInputRef,
  onUpdateMatch,
  onRejectMatch,
}: ReviewGridProps) {
  const { lang, t } = useLanguage()
  const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({})

  useEffect(() => {
    if (highlightedRowIndex == null) return
    const el = rowRefs.current[highlightedRowIndex]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [highlightedRowIndex, matches])

  const needsVerificationRows = useMemo(
    () => matches.filter((m) => m.match_status !== MatchStatus.UNMATCHED && !m.confirmed),
    [matches]
  )

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return matches
      .map((m, i) => ({
        ...m,
        _originalIndex: i,
        _modified: isRowModified(m, savedMatches[i]),
      }))
      .filter((m) => {
        if (m.match_status === MatchStatus.UNMATCHED) return false
        if (activeFilter === 'matched' && !m.confirmed) return false
        if (activeFilter === 'needs_attention' && m.confirmed) return false
        if (activeFilter === 'edited' && !m._modified) return false

        if (q) {
          const hay = `${m.base_code || ''} ${m.base_name || ''} ${m.extracted.raw_name || ''} ${m.extracted.pf_no || ''}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => statusOrder[a.match_status] - statusOrder[b.match_status])
  }, [matches, savedMatches, activeFilter, searchQuery])

  const jumpToNextUnconfirmed = () => {
    const target = needsVerificationRows.find((m) => m.base_row_index != null)
    if (target?.base_row_index != null) {
      onFilterChange('needs_attention')
      onSearchChange('')
      const el = rowRefs.current[target.base_row_index]
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  if (matches.length === 0) {
    return (
      <div className="text-center py-12 text-slate-400 bg-white rounded-xl border border-slate-200 mb-6">
        <p className="text-sm">
          {t('No employee records found in this session.', 'આ સેશનમાં કોઈ કર્મચારી ડેટા મળ્યો નથી.')}
        </p>
      </div>
    )
  }

  return (
    <div className="mb-8">
      {/* Calm Compact Toolbar */}
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <h2 className="text-lg font-bold text-slate-900">
          {t('Employee Match & Wage Table', 'કર્મચારી મેચ અને પગાર ટેબલ')}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {needsVerificationRows.length > 0 && activeFilter !== 'needs_attention' && (
            <button
              type="button"
              onClick={jumpToNextUnconfirmed}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-amber-800 bg-white border border-amber-300 rounded-lg hover:bg-amber-50 transition-colors cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              <span>
                {t(
                  `${needsVerificationRows.length} Need Verification`,
                  `${needsVerificationRows.length} ચકાસણી બાકી`
                )}
              </span>
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          )}

          {editedCount > 0 && (
            <button
              type="button"
              onClick={() => onFilterChange(activeFilter === 'edited' ? 'all' : 'edited')}
              className={`inline-flex items-center gap-1 h-9 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                activeFilter === 'edited'
                  ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {editedCount} {t('Edited', 'સુધારેલ')}
            </button>
          )}

          {activeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-indigo-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('Show All Matched', 'બધા મેચ બતાવો')}
            </button>
          )}

          {/* Search box */}
          <div className="relative flex-1 sm:w-60 sm:flex-none">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('Search name or code…', 'નામ અથવા કોડ શોધો…')}
              className="w-full h-9 pl-9 pr-8 text-sm bg-white border border-slate-300 rounded-lg focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                title={t('Clear search', 'સર્ચ સાફ કરો')}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-left">
              <th className="sticky left-0 z-20 bg-slate-50 px-3.5 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider min-w-[240px] w-[245px] shadow-[2px_0_5px_-2px_rgba(15,23,42,0.08)]">
                {t('Employee', 'કર્મચારી')}
              </th>
              <th className="px-3 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider whitespace-nowrap">
                {t('Match Status', 'મેચ સ્થિતિ')}
              </th>
              <th className="px-2.5 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider w-24 whitespace-nowrap">
                Pay Days
              </th>
              <th className="px-2.5 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider w-28 whitespace-nowrap">
                PF Wage
              </th>
              <th className="px-2.5 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider whitespace-nowrap">
                {t('Source', 'સ્ત્રોત')}
              </th>
              <th className="px-2.5 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider w-28 whitespace-nowrap">
                ESI Wage
              </th>
              <th className="px-2.5 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider w-28 whitespace-nowrap">
                {t('Gross Wage', 'ગ્રોસ પગાર')}
              </th>
              <th className="px-3 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider text-center min-w-[165px] whitespace-nowrap">
                {t('Action', 'કાર્યવાહી')}
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {filteredMatches.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-500">
                  {t(
                    'No matched employees fit this filter or search.',
                    'પસંદ કરેલ ફિલ્ટર કે શોધ મુજબ કોઈ મેચ થયેલ કર્મચારી મળ્યો નથી.'
                  )}
                </td>
              </tr>
            ) : (
              filteredMatches.map((match, displayIdx) => {
                const idx = match._originalIndex
                const isHighlighted =
                  highlightedRowIndex != null && match.base_row_index === highlightedRowIndex
                const isReview = match.match_status === MatchStatus.FUZZY_REVIEW
                const isModified = match._modified
                const friendlyNote = formatFriendlyReason(match.match_reason, t)
                const showClientName =
                  match.extracted.raw_name.trim().toUpperCase() !==
                  (match.base_name || '').trim().toUpperCase()

                const badDays =
                  match.pay_days != null && (match.pay_days < 0 || match.pay_days > 31)
                const badPfVsGross =
                  match.pf_wage != null &&
                  match.gross_wage != null &&
                  match.pf_wage > match.gross_wage
                const badEsiVsGross =
                  match.esi_wage != null &&
                  match.gross_wage != null &&
                  match.esi_wage > match.gross_wage

                const rowBg = isHighlighted
                  ? 'bg-indigo-50'
                  : isReview && !match.confirmed
                    ? 'bg-amber-50/70'
                    : isModified
                      ? 'bg-sky-50/40'
                      : 'bg-white'

                const stickyBg = isHighlighted
                  ? 'bg-indigo-50'
                  : isReview && !match.confirmed
                    ? 'bg-amber-50'
                    : isModified
                      ? 'bg-sky-50'
                      : 'bg-white'

                const hasCandidates = Boolean(match.candidate_matches && match.candidate_matches.length > 1)
                const distinctCategories = hasCandidates
                  ? new Set((match.candidate_matches || []).map((c) => c.category || '')).size > 1
                  : false

                return (
                  <Fragment key={idx}>
                    <tr
                      ref={(el) => {
                        if (match.base_row_index != null) {
                          rowRefs.current[match.base_row_index] = el
                        }
                      }}
                      className={`${rowBg} hover:bg-slate-50 transition-colors ${
                        isHighlighted ? 'ring-2 ring-inset ring-indigo-500' : ''
                      }`}
                    >
                      {/* Unified Sticky Employee Cell (plain # & Code, no extra badge boxes) */}
                      <td
                        className={`sticky left-0 z-10 ${stickyBg} px-3.5 py-3 shadow-[2px_0_5px_-2px_rgba(15,23,42,0.08)] min-w-[240px] w-[245px]`}
                      >
                        <div className="text-xs font-mono text-slate-500 mb-0.5">
                          #{displayIdx + 1} &bull; {match.base_code ?? '—'}
                        </div>
                        <div className="font-bold text-slate-900 text-sm leading-snug">
                          {match.base_name ?? '—'}
                        </div>
                        {showClientName && (
                          <div className="text-xs text-slate-600 mt-0.5">
                            <span className="text-slate-400">{t('Client:', 'ક્લાયન્ટ:')}</span>{' '}
                            <span className="font-medium text-slate-700">
                              {match.extracted.raw_name}
                            </span>
                          </div>
                        )}
                        {friendlyNote && (
                          <div className="text-[11px] text-amber-800 mt-1 flex items-center gap-1">
                            {isReview && !match.confirmed && (
                              <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0" />
                            )}
                            <span>{friendlyNote}</span>
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-3 py-3 align-middle">
                        <StatusBadge match={match} t={t} />
                        {match.extracted.pf_no && (
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            PF: {match.extracted.pf_no}
                          </div>
                        )}
                      </td>

                      {/* Pay Days */}
                      <td className="px-2.5 py-3">
                        <input
                          type="number"
                          step="any"
                          value={match.pay_days ?? ''}
                          onWheel={(e) => (e.target as HTMLInputElement).blur()}
                          onChange={(e) =>
                            onUpdateMatch(idx, {
                              pay_days: e.target.value !== '' ? Number(e.target.value) : null,
                            })
                          }
                          className={`w-20 h-9 px-2 bg-white border rounded-lg text-sm font-medium text-right tabular-nums focus:outline-none focus:ring-2 ${
                            badDays
                              ? 'border-rose-500 ring-1 ring-rose-300 focus:border-rose-600 focus:ring-rose-200'
                              : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
                          }`}
                        />
                        {badDays && (
                          <span className="block text-[10px] font-semibold text-rose-700 mt-0.5 text-right">
                            {t('Must be 0–31', '૦–૩૧ હોવા જોઈએ')}
                          </span>
                        )}
                      </td>

                      {/* PF Wage */}
                      <td className="px-2.5 py-3">
                        <input
                          type="number"
                          step="any"
                          value={match.pf_wage ?? ''}
                          onWheel={(e) => (e.target as HTMLInputElement).blur()}
                          onChange={(e) =>
                            onUpdateMatch(idx, {
                              pf_wage: e.target.value !== '' ? Number(e.target.value) : null,
                            })
                          }
                          className={`w-24 h-9 px-2 bg-white border rounded-lg text-sm font-medium text-right tabular-nums focus:outline-none focus:ring-2 ${
                            badPfVsGross
                              ? 'border-rose-500 ring-1 ring-rose-300 focus:border-rose-600 focus:ring-rose-200'
                              : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
                          }`}
                        />
                        {badPfVsGross && (
                          <span className="block text-[10px] font-semibold text-rose-700 mt-0.5 text-right">
                            {t('Exceeds Gross', 'ગ્રોસ કરતાં વધુ')}
                          </span>
                        )}
                      </td>

                      {/* Data Source */}
                      <td className="px-2.5 py-3">
                        <ValueOriginBadge
                          source={match.pf_wage_source}
                          modified={isModified}
                          confidence={match.extracted.classification_confidence}
                          reasoning={match.extracted.classification_reasoning}
                          lang={lang}
                          t={t}
                        />
                      </td>

                      {/* ESI Wage */}
                      <td className="px-2.5 py-3">
                        <input
                          type="number"
                          step="any"
                          value={match.esi_wage ?? ''}
                          onWheel={(e) => (e.target as HTMLInputElement).blur()}
                          onChange={(e) =>
                            onUpdateMatch(idx, {
                              esi_wage: e.target.value !== '' ? Number(e.target.value) : null,
                            })
                          }
                          className={`w-24 h-9 px-2 bg-white border rounded-lg text-sm font-medium text-right tabular-nums focus:outline-none focus:ring-2 ${
                            badEsiVsGross
                              ? 'border-rose-500 ring-1 ring-rose-300 focus:border-rose-600 focus:ring-rose-200'
                              : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
                          }`}
                        />
                        {badEsiVsGross && (
                          <span className="block text-[10px] font-semibold text-rose-700 mt-0.5 text-right">
                            {t('Exceeds Gross', 'ગ્રોસ કરતાં વધુ')}
                          </span>
                        )}
                      </td>

                      {/* Gross Wage */}
                      <td className="px-2.5 py-3">
                        <input
                          type="number"
                          step="any"
                          value={match.gross_wage ?? ''}
                          onWheel={(e) => (e.target as HTMLInputElement).blur()}
                          onChange={(e) =>
                            onUpdateMatch(idx, {
                              gross_wage: e.target.value !== '' ? Number(e.target.value) : null,
                            })
                          }
                          className="w-24 h-9 px-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-right tabular-nums focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                        />
                      </td>

                      {/* Action Column (Confirm = primary green, Not a Match = quiet secondary outline) */}
                      <td className="px-3 py-3 text-center">
                        {match.confirmed ? (
                          <div className="flex items-center justify-center gap-2">
                            <span className="text-xs font-medium text-slate-500">
                              {t('Included', 'સામેલ')}
                            </span>
                            {isReview && (
                              <button
                                type="button"
                                onClick={() => onUpdateMatch(idx, { confirmed: false })}
                                className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
                              >
                                {t('Unverify', 'મંજૂરી પાછી લો')}
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onUpdateMatch(idx, { confirmed: true })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              {t('Confirm', 'મંજૂર')}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRejectMatch(idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white text-slate-700 border border-slate-300 text-xs font-medium rounded-lg hover:border-rose-300 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              {t('Not a Match', 'મેચ નથી')}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>

                    {/* Calm Horizontal Candidate Strip (flat left accent bar, no nested pills) */}
                    {hasCandidates && match.candidate_matches && (
                      <tr className={rowBg}>
                        <td colSpan={8} className="px-4 pb-3 pt-0">
                          <div className="border-l-2 border-amber-400 pl-3.5 py-1 flex flex-wrap items-center gap-3">
                            <span className="text-xs font-bold text-slate-800 shrink-0">
                              {t('Choose correct employee:', 'સાચો કર્મચારી પસંદ કરો:')}
                            </span>

                            <div className="flex flex-wrap items-center gap-2.5 flex-1">
                              {match.candidate_matches.map((cand) => {
                                const isSelected = match.base_row_index === cand.base_row_index
                                const usedElsewhere = matches.some(
                                  (other, otherIdx) =>
                                    otherIdx !== idx &&
                                    other.match_status !== MatchStatus.UNMATCHED &&
                                    other.base_row_index === cand.base_row_index
                                )

                                return (
                                  <button
                                    key={cand.base_row_index}
                                    type="button"
                                    disabled={match.confirmed}
                                    onClick={() =>
                                      onUpdateMatch(idx, {
                                        base_row_index: cand.base_row_index,
                                        base_code: cand.base_code,
                                        base_name: cand.base_name,
                                      })
                                    }
                                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-all ${
                                      isSelected
                                        ? 'bg-white border-indigo-500 text-slate-900 ring-1 ring-indigo-300 font-semibold'
                                        : 'bg-white/80 border-slate-200 text-slate-700 hover:border-indigo-300'
                                    } ${match.confirmed ? 'opacity-75 cursor-default' : 'cursor-pointer'}`}
                                  >
                                    <span
                                      className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                                        isSelected
                                          ? 'border-indigo-600 bg-white'
                                          : 'border-slate-400 bg-white'
                                      }`}
                                    >
                                      {isSelected && (
                                        <span className="w-2 h-2 rounded-full bg-indigo-600" />
                                      )}
                                    </span>

                                    <span className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-slate-900">
                                        {t('Code', 'કોડ')} {cand.base_code}
                                      </span>
                                      {cand.pf_no && (
                                        <span className="text-slate-600">
                                          &bull; PF: <span className="font-mono">{cand.pf_no}</span>
                                        </span>
                                      )}
                                      {cand.esi_no && (
                                        <span className="text-slate-600">
                                          &bull; ESI: <span className="font-mono">{cand.esi_no}</span>
                                        </span>
                                      )}
                                      {distinctCategories && cand.category && (
                                        <span className="text-slate-600">&bull; {cand.category}</span>
                                      )}
                                      <span
                                        className={`font-medium ${
                                          cand.is_newest ? 'text-emerald-700' : 'text-slate-500'
                                        }`}
                                      >
                                        &bull;{' '}
                                        {cand.is_newest
                                          ? t(`Latest (Row ${cand.base_row_index + 3})`, `નવું (લાઇન ${cand.base_row_index + 3})`)
                                          : t(`Earlier (Row ${cand.base_row_index + 3})`, `જૂનું (લાઇન ${cand.base_row_index + 3})`)}
                                      </span>
                                      {usedElsewhere && (
                                        <span className="text-amber-700 font-semibold">
                                          ({t('Used elsewhere', 'બીજે પસંદ')})
                                        </span>
                                      )}
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
