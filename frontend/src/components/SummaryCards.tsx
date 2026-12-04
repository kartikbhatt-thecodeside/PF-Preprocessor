import { CheckCircle, AlertTriangle, XCircle, IndianRupee, UserX, Users } from 'lucide-react'
import { MatchResult, MatchStatus, SessionSummary } from '../types'
import { useLanguage } from '../i18n/translations'

export type ReviewFilterType = 'all' | 'matched' | 'needs_attention' | 'edited'

interface SummaryCardsProps {
  summary: SessionSummary
  matches: MatchResult[]
  activeFilter: ReviewFilterType
  onFilterChange: (filter: ReviewFilterType) => void
  onJumpToUnmatched: () => void
  editedCount: number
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
  editedCount,
}: SummaryCardsProps) {
  const { t } = useLanguage()

  const totalBase = summary.base_employees?.length || 0
  const confirmedMatches = matches.filter(
    (m) => m.confirmed && m.match_status !== MatchStatus.UNMATCHED
  )

  // Stable inactive count based on all rows mapped to Base Template
  const mappedBaseIndices = new Set(
    matches
      .filter((m) => m.base_row_index != null && m.match_status !== MatchStatus.UNMATCHED)
      .map((m) => m.base_row_index)
  )
  const inactiveMasterCount = Math.max(0, totalBase - mappedBaseIndices.size)

  // Live reconciled headcount breakdown (always adds up to totalClientCount)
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

  const filterCards: Array<{
    key: ReviewFilterType
    label: string
    sub: string
    value: number
    icon: typeof CheckCircle
    baseClasses: string
    activeClasses: string
    iconColor: string
    textColor: string
  }> = [
    {
      key: 'all',
      label: t('Matched Staff in Table', 'ટેબલમાં કુલ કર્મચારી'),
      sub: t(`Out of ${totalClientCount} in client file`, `ક્લાયન્ટ ફાઇલના ${totalClientCount} માંથી`),
      value: tableRowCount,
      icon: Users,
      baseClasses: 'bg-white border-slate-200 hover:border-indigo-300',
      activeClasses: 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200',
      iconColor: 'text-indigo-600',
      textColor: 'text-indigo-900',
    },
    {
      key: 'matched',
      label: t('Matched Ready', 'મેચ થયેલ (તૈયાર)'),
      sub: t('Will be included in Excel', 'ફાઇનલ Excel માં આવશે'),
      value: matchedReadyCount,
      icon: CheckCircle,
      baseClasses: 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-400',
      activeClasses: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-200',
      iconColor: 'text-emerald-600',
      textColor: 'text-emerald-800',
    },
    {
      key: 'needs_attention',
      label: t('Needs Verification', 'ચકાસણી જરૂરી'),
      sub: t('Confirm or exclude', 'મંજૂર અથવા બાકાત કરો'),
      value: needsAttentionCount,
      icon: AlertTriangle,
      baseClasses: 'bg-amber-50/70 border-amber-200 hover:border-amber-400',
      activeClasses: 'bg-amber-50 border-amber-600 ring-2 ring-amber-200',
      iconColor: 'text-amber-600',
      textColor: 'text-amber-800',
    },
  ]

  return (
    <div className="mb-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {filterCards.map((card) => {
          const Icon = card.icon
          const isActive = activeFilter === card.key
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onFilterChange(isActive && card.key !== 'all' ? 'all' : card.key)}
              className={`border rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-xs transition-all cursor-pointer ${
                isActive ? card.activeClasses : card.baseClasses
              }`}
            >
              <Icon className={`h-6 w-6 ${card.iconColor} mb-1`} />
              <p className={`text-3xl font-extrabold tabular-nums ${card.textColor}`}>
                {card.value}
              </p>
              <p className="text-xs font-bold text-slate-800 mt-1">{card.label}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isActive && card.key !== 'all'
                  ? t('Filter active • Click to show all', 'ફિલ્ટર ચાલુ • બધા જોવા ક્લિક કરો')
                  : card.sub}
              </p>
            </button>
          )
        })}

        {/* New Joiners Card — scrolls cleanly to UnmatchedList section */}
        <button
          type="button"
          onClick={onJumpToUnmatched}
          className="border border-rose-200 bg-rose-50/70 hover:border-rose-400 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-xs transition-all cursor-pointer"
        >
          <XCircle className="h-6 w-6 text-rose-600 mb-1" />
          <p className="text-3xl font-extrabold tabular-nums text-rose-800">{unmatchedCount}</p>
          <p className="text-xs font-bold text-slate-800 mt-1">
            {t('New Joiners / Excluded', 'નવા / બાકાત કર્મચારી')}
          </p>
          <p className="text-[11px] text-rose-700 mt-0.5">
            {t('Not in Base • View below ↓', 'બેઝમાં નથી • નીચે જુઓ ↓')}
          </p>
        </button>

        {/* Confirmed Export Totals Tile */}
        <div className="bg-blue-50/90 border border-blue-200 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-xs">
          <div className="flex items-center gap-1.5 mb-2">
            <IndianRupee className="h-5 w-5 text-blue-600" />
            <span className="text-xs font-bold text-blue-900 uppercase tracking-wide">
              {t('Export Wage Totals', 'કુલ પગાર સરવાળો')}
            </span>
          </div>
          <div className="w-full space-y-1 text-left">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-900">
              <span>PF Wage</span>
              <span className="tabular-nums">₹{formatINR(totalPfWage)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-900">
              <span>ESI Wage</span>
              <span className="tabular-nums">₹{formatINR(totalEsiWage)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-blue-950 border-t border-blue-200 pt-1">
              <span>{t('Gross Wage', 'ગ્રોસ પગાર')}</span>
              <span className="tabular-nums">₹{formatINR(totalGross)}</span>
            </div>
          </div>
          {editedCount > 0 && (
            <button
              type="button"
              onClick={() => onFilterChange(activeFilter === 'edited' ? 'all' : 'edited')}
              className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 cursor-pointer"
            >
              {editedCount} {t('edited — click to filter', 'સુધારેલ — જોવા ક્લિક કરો')}
            </button>
          )}
        </div>
      </div>

      {/* Clear Headcount Reconciliation Strip */}
      <div className="mt-3 px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
        <div className="font-medium">
          <strong>{t('Count Summary:', 'કર્મચારી ગણતરી:')}</strong>{' '}
          {t(
            `${totalClientCount} in Client File = ${matchedReadyCount} Matched (Exported) + ${needsAttentionCount} Needs Verification + ${unmatchedCount} New Joiners (Not in Base)`,
            `ક્લાયન્ટ ફાઇલમાં ${totalClientCount} = ${matchedReadyCount} મેચ (Excel માં જશે) + ${needsAttentionCount} ચકાસણી બાકી + ${unmatchedCount} નવા/બાકાત`
          )}
        </div>
        {inactiveMasterCount > 0 && (
          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
            <UserX className="h-3.5 w-3.5 text-slate-500" />
            <span>
              {t(
                `${inactiveMasterCount} old Base staff absent (excluded)`,
                `બેઝના ${inactiveMasterCount} જૂના કર્મચારીઓ ગેરહાજર (બાકાત)`
              )}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
