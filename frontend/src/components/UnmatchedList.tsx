import { UserX, Info } from 'lucide-react'
import { MatchResult } from '../types'

interface UnmatchedListProps {
  unmatched: MatchResult[]
}

function formatINR(value: number | null | undefined): string {
  if (value == null) return '—'
  return '₹' + value.toLocaleString('en-IN', { maximumFractionDigits: 0 })
}

export default function UnmatchedList({ unmatched }: UnmatchedListProps) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <UserX className="h-5 w-5 text-red-500" />
        <h2 className="text-lg font-bold text-gray-800">
          Unmatched / New Joiners in Client File
        </h2>
      </div>

      {unmatched.length === 0 ? (
        <div className="text-center py-10 bg-gray-50 rounded-xl border border-gray-200">
          <UserX className="h-10 w-10 text-gray-300 mx-auto mb-2" />
          <p className="text-sm text-gray-400">No unmatched employees</p>
        </div>
      ) : (
        <>
          {/* Info Banner */}
          <div className="flex items-start gap-3 p-4 mb-4 bg-blue-50 border border-blue-200 rounded-xl">
            <Info className="h-5 w-5 text-blue-500 mt-0.5 shrink-0" />
            <p className="text-sm text-blue-700">
              These employees from the client file could not be matched to any base
              template entry. They may be new joiners.
            </p>
          </div>

          {/* Card Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {unmatched.map((item, idx) => (
              <div
                key={idx}
                className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow"
              >
                <p className="font-semibold text-gray-800 mb-2 truncate">
                  {item.extracted.raw_name}
                </p>
                <div className="space-y-1 text-sm text-gray-600">
                  <p>
                    <span className="text-gray-400 font-medium">PF No:</span>{' '}
                    {item.extracted.pf_no || 'N/A'}
                  </p>
                  <p>
                    <span className="text-gray-400 font-medium">Present Days:</span>{' '}
                    {item.extracted.present_days ?? '—'}
                  </p>
                  <p>
                    <span className="text-gray-400 font-medium">Gross Wages:</span>{' '}
                    {formatINR(item.extracted.gross_wages)}
                  </p>
                  <p>
                    <span className="text-gray-400 font-medium">PF Deduction:</span>{' '}
                    {formatINR(item.extracted.pf_deduction)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
