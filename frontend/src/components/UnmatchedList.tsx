import { UserX, RotateCcw } from 'lucide-react'
import { MatchResult } from '../types'
import { useLanguage } from '../i18n/translations'

interface UnmatchedListProps {
  unmatched: Array<{ match: MatchResult; index: number }>
  restorableIndices: Set<number>
  onRestoreMatch: (index: number) => void
}

function formatINR(value: number | null | undefined): string {
  if (value == null) return '—'
  return '₹' + value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

export default function UnmatchedList({
  unmatched,
  restorableIndices,
  onRestoreMatch,
}: UnmatchedListProps) {
  const { t } = useLanguage()

  return (
    <div id="unmatched-section" className="mb-8 scroll-mt-6">
      <div className="mb-3">
        <div className="flex items-center gap-2">
          <UserX className="h-5 w-5 text-slate-500" />
          <h2 className="text-lg font-bold text-slate-900">
            {t('New Joiners / Excluded from Export', 'નવા જોડાયેલા / Excel માંથી બાકાત કર્મચારીઓ')} ({unmatched.length})
          </h2>
        </div>
        {unmatched.length > 0 && (
          <p className="text-xs text-slate-500 mt-1">
            {t(
              'These staff members from the Client Payroll file did not match any row in Base (or were marked Not a Match) and are excluded from the downloaded Excel.',
              'ક્લાયન્ટ પગાર ફાઇલના આ કર્મચારીઓ બેઝ ટેમ્પલેટમાં મળ્યા નથી અને ફાઇનલ Excel માં સામેલ નહીં થાય.'
            )}
          </p>
        )}
      </div>

      {unmatched.length === 0 ? (
        <div className="py-5 px-4 bg-white rounded-xl border border-slate-200 text-sm text-slate-500">
          {t('All client employees were matched to the Base Template.', 'ક્લાયન્ટ ફાઇલના બધા કર્મચારીઓ બેઝ શીટ સાથે મેચ થઈ ગયા છે.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {unmatched.map(({ match: item, index }) => {
            const canRestore = restorableIndices.has(index)
            return (
              <div
                key={index}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
              >
                <div>
                  <p
                    className="font-bold text-slate-900 text-sm mb-2 truncate"
                    title={item.extracted.raw_name}
                  >
                    {item.extracted.raw_name}
                  </p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-600">
                    <p>
                      <span className="text-slate-400">{t('PF No:', 'PF નં.:')}</span>{' '}
                      {item.extracted.pf_no || t('N/A', 'નથી')}
                    </p>
                    <p>
                      <span className="text-slate-400">Pay Days:</span>{' '}
                      {item.extracted.present_days ?? '—'}
                    </p>
                    <p>
                      <span className="text-slate-400">PF Wage:</span>{' '}
                      {formatINR(item.extracted.pf_wage)}
                    </p>
                    <p>
                      <span className="text-slate-400">ESI Wage:</span>{' '}
                      {formatINR(item.extracted.esi_wage)}
                    </p>
                    <p className="col-span-2">
                      <span className="text-slate-400">{t('Gross Wage:', 'ગ્રોસ પગાર:')}</span>{' '}
                      <span className="font-semibold text-slate-800">
                        {formatINR(item.extracted.gross_wages)}
                      </span>
                    </p>
                  </div>
                </div>

                {canRestore && (
                  <button
                    type="button"
                    onClick={() => onRestoreMatch(index)}
                    className="mt-3 pt-2 border-t border-slate-100 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t('Undo & Restore to Table', 'ભૂલથી બાકાત — ટેબલમાં પાછા લાવો')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
