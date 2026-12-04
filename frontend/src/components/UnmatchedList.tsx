import { UserX, Info, RotateCcw } from 'lucide-react'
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
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <UserX className="h-5 w-5 text-rose-600" />
          <h2 className="text-xl font-bold text-slate-900">
            {t('New Joiners / Excluded from Export', 'નવા જોડાયેલા / Excel માંથી બાકાત કર્મચારીઓ')} ({unmatched.length})
          </h2>
        </div>
      </div>

      {unmatched.length === 0 ? (
        <div className="text-center py-8 bg-white rounded-2xl border border-slate-200">
          <UserX className="h-9 w-9 text-slate-300 mx-auto mb-2" />
          <p className="text-sm text-slate-500">
            {t('All client employees were matched to the Base Template.', 'ક્લાયન્ટ ફાઇલના બધા કર્મચારીઓ બેઝ શીટ સાથે મેચ થઈ ગયા છે.')}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3 p-4 mb-4 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-900">
            <Info className="h-5 w-5 text-blue-600 mt-0.5 shrink-0" />
            <p>
              {t(
                'These staff members from the Client Payroll file did not match any row in the Base Software Template (or were marked Not a Match). They are likely new joiners and are NOT included in the downloaded Excel.',
                'ક્લાયન્ટ પગાર ફાઇલના આ કર્મચારીઓ બેઝ ટેમ્પલેટમાં મળ્યા નથી. તેઓ નવા જોડાયેલા હોઈ શકે છે અને ફાઇનલ Excel માં સામેલ નહીં થાય.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {unmatched.map(({ match: item, index }) => {
              const canRestore = restorableIndices.has(index)
              return (
                <div
                  key={index}
                  className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <p
                      className="font-bold text-slate-900 text-sm mb-2 truncate"
                      title={item.extracted.raw_name}
                    >
                      {item.extracted.raw_name}
                    </p>
                    <div className="space-y-1 text-sm text-slate-600">
                      <p>
                        <span className="text-slate-500 font-medium">{t('PF No:', 'PF નં.:')}</span>{' '}
                        {item.extracted.pf_no || t('N/A', 'નથી')}
                      </p>
                      <p>
                        <span className="text-slate-500 font-medium">{t('Pay Days:', 'Pay Days:')}</span>{' '}
                        {item.extracted.present_days ?? '—'}
                      </p>
                      <p>
                        <span className="text-slate-500 font-medium">PF Wage:</span>{' '}
                        {formatINR(item.extracted.pf_wage)}
                      </p>
                      <p>
                        <span className="text-slate-500 font-medium">ESI Wage:</span>{' '}
                        {formatINR(item.extracted.esi_wage)}
                      </p>
                      <p>
                        <span className="text-slate-500 font-medium">{t('Gross Wage:', 'ગ્રોસ પગાર:')}</span>{' '}
                        {formatINR(item.extracted.gross_wages)}
                      </p>
                    </div>
                  </div>

                  {canRestore && (
                    <button
                      type="button"
                      onClick={() => onRestoreMatch(index)}
                      className="mt-3 pt-2.5 border-t border-slate-100 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t('Undo & Restore to Review Table', 'ભૂલથી બાકાત — ટેબલમાં પાછા લાવો')}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
