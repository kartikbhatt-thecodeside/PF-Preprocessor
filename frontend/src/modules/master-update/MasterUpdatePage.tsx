import { Database, Upload, FileSpreadsheet, Info } from 'lucide-react'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'
import { useLanguage } from '../../i18n/translations'

export default function MasterUpdatePage() {
  const { t } = useLanguage()

  return (
    <div>
      <ModuleBreadcrumb
        moduleName={t('Master Update', 'માસ્ટર અપડેટ')}
        badge={t('Coming Soon • Phase 2', 'ટૂંક સમયમાં • તબક્કો ૨')}
        badgeVariant="phase2"
      />

      {/* Module Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-2xl mb-4">
          <Database className="h-8 w-8 text-indigo-700" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          {t('Master Update', 'માસ્ટર અપડેટ')}
        </h1>
        <p className="text-base text-slate-600 max-w-xl mx-auto">
          {t(
            'Upload existing master software files and new employee update sheets to keep employee codes, UAN, and ESIC numbers synced.',
            'કર્મચારી કોડ, UAN અને ESIC નંબર અપડેટ રાખવા માટે હાલની માસ્ટર ફાઇલ અને નવા ફેરફારની શીટ અહીં અપલોડ કરો.'
          )}
        </p>
      </div>

      {/* Standardized Two-Slot Workflow Layout */}
      <div className="w-full max-w-4xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="flex flex-col justify-between p-6 border-2 border-dashed border-slate-200 rounded-2xl bg-white text-center min-h-[210px]">
            <div className="flex flex-col items-center my-auto">
              <FileSpreadsheet className="h-11 w-11 mb-3 text-indigo-300" />
              <p className="text-base font-bold text-slate-700 mb-1">
                {t('1. Existing Master Sheet', '૧. હાલની માસ્ટર શીટ')}
              </p>
              <p className="text-sm text-slate-500">
                {t(
                  'Current employee master exported from payroll software (.xlsx, .xls)',
                  'પગાર સોફ્ટવેરમાંથી મળેલી હાલની કર્મચારી માસ્ટર ફાઇલ (.xlsx, .xls)'
                )}
              </p>
            </div>
            <span className="mt-4 inline-block text-xs font-semibold text-slate-400">
              {t('Input slot reserved for Phase 2 workflow rules', 'તબક્કા ૨ ના નિયમો માટે અનામત')}
            </span>
          </div>

          <div className="flex flex-col justify-between p-6 border-2 border-dashed border-slate-200 rounded-2xl bg-white text-center min-h-[210px]">
            <div className="flex flex-col items-center my-auto">
              <Upload className="h-11 w-11 mb-3 text-indigo-300" />
              <p className="text-base font-bold text-slate-700 mb-1">
                {t('2. Employee Update Sheet', '૨. કર્મચારી ફેરફાર શીટ')}
              </p>
              <p className="text-sm text-slate-500">
                {t(
                  'Sheet with new joiners, exited employees, or UAN / ESIC updates',
                  'નવા જોડાયેલા, છૂટા થયેલા અથવા UAN / ESIC અપડેટની શીટ'
                )}
              </p>
            </div>
            <span className="mt-4 inline-block text-xs font-semibold text-slate-400">
              {t('Input slot reserved for Phase 2 workflow rules', 'તબક્કા ૨ ના નિયમો માટે અનામત')}
            </span>
          </div>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 flex items-start gap-3 mb-6">
          <Info className="h-5 w-5 text-indigo-700 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-800">
            <p className="font-bold text-indigo-900 mb-1">
              {t('Master Update module is ready to be configured', 'માસ્ટર અપડેટ વિભાગ ગોઠવવા માટે તૈયાર છે')}
            </p>
            <p className="text-slate-600 leading-relaxed">
              {t(
                'This screen follows the same consistent upload, review, and verified download workflow as Direct Debit Update. Share your sample master template and rules whenever ready.',
                'આ વિભાગ ડાયરેક્ટ ડેબિટ અપડેટ જેવી જ સરળ અપલોડ, ચકાસણી અને ડાઉનલોડ પ્રક્રિયાનો ઉપયોગ કરશે.'
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled
          className="w-full h-12 flex items-center justify-center gap-2 px-6 rounded-xl text-base font-semibold bg-slate-200 text-slate-500 cursor-not-allowed"
        >
          <Upload className="h-5 w-5" />
          {t('Compare & Update Master Sheet (Coming Soon)', 'માસ્ટર શીટ સરખાવો અને અપડેટ કરો (ટૂંક સમયમાં)')}
        </button>
      </div>
    </div>
  )
}
