import { useMemo } from 'react'
import { Check, X } from 'lucide-react'
import { MatchResult, MatchStatus } from '../types'

interface ReviewGridProps {
  matches: MatchResult[]
  onUpdateMatch: (index: number, updates: Partial<MatchResult>) => void
}

const statusOrder: Record<MatchStatus, number> = {
  [MatchStatus.FUZZY_REVIEW]: 0,
  [MatchStatus.EXACT_PF]: 1,
  [MatchStatus.FUZZY_HIGH]: 2,
  [MatchStatus.UNMATCHED]: 3,
}

function StatusBadge({ status }: { status: MatchStatus }) {
  const config: Record<MatchStatus, { label: string; classes: string }> = {
    [MatchStatus.EXACT_PF]: {
      label: 'PF Match',
      classes: 'bg-green-100 text-green-700 border-green-200',
    },
    [MatchStatus.FUZZY_HIGH]: {
      label: 'Name Match',
      classes: 'bg-blue-100 text-blue-700 border-blue-200',
    },
    [MatchStatus.FUZZY_REVIEW]: {
      label: 'Review',
      classes: 'bg-amber-100 text-amber-700 border-amber-200',
    },
    [MatchStatus.UNMATCHED]: {
      label: 'Unmatched',
      classes: 'bg-red-100 text-red-700 border-red-200',
    },
  }
  const { label, classes } = config[status]
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${classes}`}
    >
      {label}
    </span>
  )
}

function PfSourceBadge({
  source,
  confidence,
  reasoning,
}: {
  source?: string | null
  confidence?: string | null
  reasoning?: string | null
}) {
  if (!source) return <span className="text-gray-400 text-xs">—</span>
  const isExtracted = source.toUpperCase() === 'EXTRACTED'
  const isLow = confidence?.toUpperCase() === 'LOW'
  return (
    <span
      title={reasoning || undefined}
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-help ${
        isLow
          ? 'bg-red-100 text-red-700'
          : isExtracted
            ? 'bg-green-100 text-green-700'
            : 'bg-orange-100 text-orange-700'
      }`}
    >
      {source.toUpperCase()}
    </span>
  )
}

export default function ReviewGrid({ matches, onUpdateMatch }: ReviewGridProps) {
  const sortedMatches = useMemo(() => {
    return [...matches]
      .map((m, i) => ({ ...m, _originalIndex: i }))
      .sort((a, b) => statusOrder[a.match_status] - statusOrder[b.match_status])
  }, [matches])

  if (matches.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <p className="text-sm">No matched employees to display.</p>
      </div>
    )
  }

  return (
    <div className="mb-8">
      <h2 className="text-lg font-bold text-gray-800 mb-4">Match Review</h2>
      <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gray-100 text-left">
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-10">
                #
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider">
                Code
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider">
                Base Name
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider">
                Client Name
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-16 text-center">
                Score
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider">
                Status
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-20">
                Pay Days
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-24">
                PF Wage
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-20">
                PF Src
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-24">
                ESI Wage
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-24">
                Gross Wage
              </th>
              <th className="px-3 py-2.5 font-semibold text-gray-600 text-xs uppercase tracking-wider w-28 text-center">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {sortedMatches.map((match, displayIdx) => {
              const idx = match._originalIndex
              const isReview = match.match_status === MatchStatus.FUZZY_REVIEW
              return (
                <tr
                  key={idx}
                  className={`${
                    isReview
                      ? 'bg-amber-50 hover:bg-amber-100/70'
                      : displayIdx % 2 === 0
                        ? 'bg-white hover:bg-gray-50'
                        : 'bg-gray-50/50 hover:bg-gray-100/50'
                  } transition-colors`}
                >
                  <td className="px-3 py-2 text-gray-500 text-xs">{displayIdx + 1}</td>
                  <td className="px-3 py-2 font-mono text-xs text-gray-600">
                    {match.base_code ?? '—'}
                  </td>
                  <td className="px-3 py-2 text-gray-800 font-medium text-xs">
                    {match.base_name ?? '—'}
                  </td>
                  <td className="px-3 py-2 text-gray-700 text-xs">
                    <div className="font-medium text-gray-800">{match.extracted.raw_name}</div>
                    {match.match_reason && (
                      <div className="text-[10px] text-gray-500 font-mono">
                        {match.match_reason.replace(/_/g, ' ')}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {match.match_score != null ? (
                      <span
                        className={`text-xs font-semibold ${
                          match.match_score >= 90
                            ? 'text-green-600'
                            : match.match_score >= 70
                              ? 'text-amber-600'
                              : 'text-red-600'
                        }`}
                      >
                        {match.match_score}
                      </span>
                    ) : (
                      <span className="text-gray-400 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={match.match_status} />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={match.pay_days ?? ''}
                      onChange={(e) =>
                        onUpdateMatch(idx, {
                          pay_days: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-16 px-1.5 py-1 border border-gray-200 rounded text-xs text-center focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={match.pf_wage ?? ''}
                      onChange={(e) =>
                        onUpdateMatch(idx, {
                          pf_wage: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-20 px-1.5 py-1 border border-gray-200 rounded text-xs text-center focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <PfSourceBadge
                      source={match.pf_wage_source}
                      confidence={match.extracted.classification_confidence}
                      reasoning={match.extracted.classification_reasoning}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={match.esi_wage ?? ''}
                      onChange={(e) =>
                        onUpdateMatch(idx, {
                          esi_wage: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-20 px-1.5 py-1 border border-gray-200 rounded text-xs text-center focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={match.gross_wage ?? ''}
                      onChange={(e) =>
                        onUpdateMatch(idx, {
                          gross_wage: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-20 px-1.5 py-1 border border-gray-200 rounded text-xs text-center focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    {match.confirmed ? (
                      <span className="inline-flex items-center gap-1 text-green-600 text-xs font-medium">
                        <Check className="h-3.5 w-3.5" />
                        Done
                      </span>
                    ) : isReview ? (
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => onUpdateMatch(idx, { confirmed: true })}
                          className="inline-flex items-center gap-0.5 px-2 py-1 bg-green-600 text-white text-[11px] font-semibold rounded hover:bg-green-700 transition-colors"
                        >
                          <Check className="h-3 w-3" />
                          Confirm
                        </button>
                        <button
                          onClick={() =>
                            onUpdateMatch(idx, {
                              confirmed: false,
                              match_status: MatchStatus.UNMATCHED,
                            })
                          }
                          className="inline-flex items-center gap-0.5 px-2 py-1 bg-red-600 text-white text-[11px] font-semibold rounded hover:bg-red-700 transition-colors"
                        >
                          <X className="h-3 w-3" />
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-gray-400 text-xs">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
