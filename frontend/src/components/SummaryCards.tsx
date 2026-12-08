import { UserX } from 'lucide-react'
import { MatchResult, MatchStatus, SessionSummary } from '../types'
import { useLanguage } from '../i18n/translations'

export type ReviewFilterType = 'all' | 'matched' | 'needs_attention' | 'edited'

interface SummaryCardsProps {
  summary: SessionSummary
  matches: MatchResult[]
  activeFilter: ReviewFilterType
  onFilterChange: (filter: ReviewFilterType) => void
  onJumpToUnmatched: () => void
}

function formatINR(value: number): string {
  return value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

export default function SummaryCards({
  summary,
  matches,
  activeFilter,
  onFilterChange,
  onJumpToUnmatched,
}: SummaryCardsProps) {
  const { t } = useLanguage()

  const totalBase = summary.base_employees?.length || 0
  const confirmedMatches = matches.filter(
    (m) => m.confirmed && m.match_status !== MatchStatus.UNMATCHED
  )

  const mappedBaseIndices = new Set(
    matches
      .filter((m) => m.base_row_index != null && m.match_status !== MatchStatus.UNMATCHED)
      .map((m) => m.base_row_index)
  )
  const inactiveMasterCount = Math.max(0, totalBase - mappedBaseIndices.size)

  const unmatchedCount = matches.filter((m) => m.match_status === MatchStatus.UNMATCHED).length
  const needsAttentionCount = matches.filter(
    (m) => m.match_status !== MatchStatus.UNMATCHED && !m.confirmed
  ).length
  const matchedReadyCount = matches.filter(
    (m) => m.match_status !== MatchStatus.UNMATCHED && m.confirmed
  ).length
  const totalClientCount = matches.length
  const tableRowCount = matchedReadyCount + needsAttentionCount

  const totalGross = confirmedMatches.reduce((acc, m) => acc + (m.gross_wage ?? 0), 0)
  const totalPfWage = confirmedMatches.reduce((acc, m) => acc + (m.pf_wage ?? 0), 0)
  const totalEsiWage = confirmedMatches.reduce((acc, m) => acc + (m.esi_wage ?? 0), 0)

  const filterSegments: Array<{
    key: ReviewFilterType
    label: string
    sub: string
    value: number
    numClass: string
    dotClass?: string
  }> = [
    {
      key: 'all',
      label: t('Matched Staff in Table', 'ટેબલમાં કુલ કર્મચારી'),
      sub: t(`of ${totalClientCount} in client file`, `ફાઇલના ${totalClientCount} માંથી`),
      value: tableRowCount,
      numClass: 'text-slate-900',
    },
    {
      key: 'matched',
      label: t('Matched Ready', 'મેચ થયેલ (તૈયાર)'),
      sub: t('Included in Excel', 'Excel માં આવશે'),
      value: matchedReadyCount,
      numClass: 'text-emerald-700',
      dotClass: 'bg-emerald-500',
    },
    {
      key: 'needs_attention',
      label: t('Needs Verification', 'ચકાસણી જરૂરી'),
      sub: t('Confirm or exclude', 'મંજૂર / બાકાત કરો'),
      value: needsAttentionCount,
      numClass: needsAttentionCount > 0 ? 'text-amber-700' : 'text-slate-700',
      dotClass: needsAttentionCount > 0 ? 'bg-amber-500' : 'bg-slate-300',
    },
  ]

  return (
    <div className="mb-4">
      {/* Unified Compact KPI & Filter Ribbon */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden shadow-2xs">
        {filterSegments.map((seg) => {
          const isActive = activeFilter === seg.key
          return (
            <button
              key={seg.key}
              type="button"
              onClick={() => onFilterChange(isActive && seg.key !== 'all' ? 'all' : seg.key)}
              className={`px-4 py-3 text-left transition-colors cursor-pointer ${
                isActive ? 'bg-indigo-50/70 ring-1 ring-inset ring-indigo-400' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className={`text-2xl font-extrabold tabular-nums ${seg.numClass}`}>
                  {seg.value}
                </span>
                {seg.dotClass && <span className={`w-2 h-2 rounded-full ${seg.dotClass}`} />}
              </div>
              <p className="text-xs font-bold text-slate-800 mt-0.5">{seg.label}</p>
              <p className="text-[11px] text-slate-500">
                {isActive && seg.key !== 'all'
                  ? t('Filtered • Click to reset', 'ફિલ્ટર ચાલુ • રીસેટ કરો')
                  : seg.sub}
              </p>
            </button>
          )
        })}

        {/* New Joiners Segment — scrolls to #unmatched-section */}
        <button
          type="button"
          onClick={onJumpToUnmatched}
          className="px-4 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-2xl font-extrabold tabular-nums ${
                unmatchedCount > 0 ? 'text-rose-700' : 'text-slate-700'
              }`}
            >
              {unmatchedCount}
            </span>
            {unmatchedCount > 0 && <span className="w-2 h-2 rounded-full bg-rose-500" />}
          </div>
          <p className="text-xs font-bold text-slate-800 mt-0.5">
            {t('New Joiners / Excluded', 'નવા / બાકાત')}
          </p>
          <p className="text-[11px] text-indigo-700">
            {t('Not in Base • View below ↓', 'બેઝમાં નથી • નીચે જુઓ ↓')}
          </p>
        </button>

        {/* Export Wage Totals Segment */}
        <div className="px-4 py-2.5 bg-slate-50/60 col-span-2 lg:col-span-1 flex flex-col justify-center">
          <div className="space-y-0.5 text-xs">
            <div className="flex items-center justify-between gap-2 text-slate-700">
              <span>PF Wage</span>
              <span className="font-bold tabular-nums text-slate-900">₹{formatINR(totalPfWage)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-700">
              <span>ESI Wage</span>
              <span className="font-bold tabular-nums text-slate-900">₹{formatINR(totalEsiWage)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-900 border-t border-slate-200 pt-0.5 mt-0.5">
              <span className="font-semibold">{t('Gross Wage', 'ગ્રોસ પગાર')}</span>
              <span className="font-extrabold tabular-nums">₹{formatINR(totalGross)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Single Quiet Reconciliation Line */}
      <div className="mt-1.5 px-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {t(
            `${totalClientCount} in Client File = ${matchedReadyCount} Matched + ${needsAttentionCount} Needs Verification + ${unmatchedCount} New Joiners`,
            `ક્લાયન્ટ ફાઇલમાં ${totalClientCount} = ${matchedReadyCount} મેચ + ${needsAttentionCount} ચકાસણી બાકી + ${unmatchedCount} નવા/બાકાત`
          )}
        </span>
        {inactiveMasterCount > 0 && (
          <span className="inline-flex items-center gap-1">
            <UserX className="h-3.5 w-3.5 text-slate-400" />
            {t(
              `${inactiveMasterCount} old Base staff absent (excluded)`,
              `બેઝના ${inactiveMasterCount} જૂના કર્મચારીઓ ગેરહાજર (બાકાત)`
            )}
          </span>
        )}
      </div>
    </div>
  )
}
