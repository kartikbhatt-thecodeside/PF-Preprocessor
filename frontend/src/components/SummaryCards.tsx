import { CheckCircle, AlertTriangle, XCircle, IndianRupee, UserX } from 'lucide-react'
import { MatchResult, MatchStatus, SessionSummary } from '../types'

interface SummaryCardsProps {
  summary: SessionSummary
  matches?: MatchResult[]
}

function formatINR(value: number): string {
  return value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

export default function SummaryCards({ summary, matches }: SummaryCardsProps) {
  const activeMatches = matches ?? summary.matches ?? []
  const confirmedMatches = activeMatches.filter(
    (m) => m.confirmed && m.match_status !== MatchStatus.UNMATCHED
  )

  const totalBase = summary.base_employees?.length || 0
  const matchedBaseIndices = new Set(
    confirmedMatches
      .filter((m) => m.base_row_index != null)
      .map((m) => m.base_row_index)
  )
  const inactiveMasterCount = Math.max(0, totalBase - matchedBaseIndices.size)

  const totalGross = matches
    ? confirmedMatches.reduce((acc, m) => acc + (m.gross_wage ?? 0), 0)
    : summary.total_gross
  const totalPfWage = matches
    ? confirmedMatches.reduce((acc, m) => acc + (m.pf_wage ?? 0), 0)
    : summary.total_pf_wage
  const totalEsiWage = matches
    ? confirmedMatches.reduce((acc, m) => acc + (m.esi_wage ?? 0), 0)
    : (summary.total_esi_wage ?? 0)

  const cards = [
    {
      label: 'Matched Active',
      value: summary.matched,
      icon: CheckCircle,
      bg: 'bg-green-50',
      border: 'border-green-200',
      iconColor: 'text-green-500',
      textColor: 'text-green-700',
    },
    {
      label: 'Needs Review',
      value: summary.needs_review,
      icon: AlertTriangle,
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      iconColor: 'text-amber-500',
      textColor: 'text-amber-700',
    },
    {
      label: 'New Joiners (Client)',
      value: summary.unmatched,
      icon: XCircle,
      bg: 'bg-red-50',
      border: 'border-red-200',
      iconColor: 'text-red-500',
      textColor: 'text-red-700',
    },
    {
      label: 'Totals',
      value: null,
      icon: IndianRupee,
      bg: 'bg-blue-50',
      border: 'border-blue-200',
      iconColor: 'text-blue-500',
      textColor: 'text-blue-700',
    },
  ]

  return (
    <div className="mb-8">
      {inactiveMasterCount > 0 && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs text-slate-700 shadow-xs">
          <div className="flex items-center gap-2">
            <UserX className="h-4 w-4 text-slate-500 shrink-0" />
            <span>
              <strong>{inactiveMasterCount} inactive records</strong> in custom software master (not in client file) are <strong>ignored & excluded</strong> from the final exported Excel.
            </span>
          </div>
          <span className="font-semibold text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded text-[11px]">
            Master Table Outdated &bull; Auto-Cleaned
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className={`${card.bg} ${card.border} border rounded-xl p-5 flex flex-col items-center justify-center text-center shadow-sm`}
            >
              <Icon className={`h-8 w-8 ${card.iconColor} mb-2 opacity-80`} />
              {card.value !== null ? (
                <p className={`text-3xl font-bold ${card.textColor}`}>{card.value}</p>
              ) : (
                <div className="w-full max-w-[200px] space-y-1 text-left">
                  <div className={`flex items-center justify-between gap-2 text-xs font-semibold ${card.textColor}`}>
                    <span>PF Wage</span>
                    <span className="tabular-nums">₹{formatINR(totalPfWage)}</span>
                  </div>
                  <div className={`flex items-center justify-between gap-2 text-xs font-semibold ${card.textColor}`}>
                    <span>ESI Wage</span>
                    <span className="tabular-nums">₹{formatINR(totalEsiWage)}</span>
                  </div>
                  <div className={`flex items-center justify-between gap-2 text-xs font-semibold ${card.textColor} border-t border-blue-200/70 pt-1`}>
                    <span>Gross</span>
                    <span className="tabular-nums">₹{formatINR(totalGross)}</span>
                  </div>
                </div>
              )}
              <p className="text-xs text-gray-500 mt-1 font-medium uppercase tracking-wide">
                {card.label}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
