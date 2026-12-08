import { FileSpreadsheet, Upload } from 'lucide-react'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'
import { useLanguage } from '../../i18n/translations'

export default function PfChallanPage() {
  const { t } = useLanguage()

  return (
    <div>
      <ModuleBreadcrumb
        moduleName={t('PF with Challan', 'PF અને ચલણ (Challan)')}
        badge={t('Coming Soon • Phase 2', 'ટૂંક સમયમાં • તબક્કો ૨')}
        badgeVariant="phase2"
      />

      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900 mb-1">
            {t('PF with Challan', 'PF અને ચલણ (Challan)')}
          </h1>
          <p className="text-sm text-slate-600">
            {t(
              'Upload PF Wage and Challan / ECR files here to verify EPFO contributions before filing.',
              'ફાઇલિંગ પહેલાં EPFO ફાળો તપાસવા માટે PF Wage અને ચલણ / ECR ફાઇલો અહીં અપલોડ કરો.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
          <div className="flex flex-col justify-center p-6 border border-dashed border-slate-300 rounded-xl bg-white text-center min-h-[150px]">
            <FileSpreadsheet className="h-9 w-9 mx-auto mb-2.5 text-slate-400" />
            <p className="text-sm font-bold text-slate-700 mb-1">
              {t('1. PF / Payroll Source Sheet', '૧. PF / પગાર મૂળ શીટ')}
            </p>
            <p className="text-xs text-slate-500">
              {t(
                'Monthly PF wage and employee contribution register (.xlsx, .xls, .csv)',
                'માસિક PF Wage અને ફાળાની શીટ (.xlsx, .xls, .csv)'
              )}
            </p>
          </div>

          <div className="flex flex-col justify-center p-6 border border-dashed border-slate-300 rounded-xl bg-white text-center min-h-[150px]">
            <Upload className="h-9 w-9 mx-auto mb-2.5 text-slate-400" />
            <p className="text-sm font-bold text-slate-700 mb-1">
              {t('2. EPFO ECR / Challan Template', '૨. EPFO ECR / ચલણ ટેમ્પલેટ')}
            </p>
            <p className="text-xs text-slate-500">
              {t(
                'Target ECR format or previous challan sheet for reconciliation',
                'ચકાસણી માટે ECR ફોર્મેટ અથવા અગાઉની ચલણ શીટ'
              )}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-500 mb-4 px-1">
          {t(
            'This module follows the same upload, review, and verified download workflow as Direct Debit Update. Share sample files whenever ready to activate.',
            'આ વિભાગ ડાયરેક્ટ ડેબિટ અપડેટ જેવી જ સરળ અપલોડ, ચકાસણી અને ડાઉનલોડ પ્રક્રિયાનો ઉપયોગ કરશે.'
          )}
        </p>

        <button
          type="button"
          disabled
          className="w-full h-12 flex items-center justify-center gap-2 px-6 rounded-xl text-base font-semibold bg-slate-200 text-slate-500 cursor-not-allowed"
        >
          <Upload className="h-5 w-5" />
          {t('Check PF & Reconcile Challan (Coming Soon)', 'PF અને ચલણ ચકાસણી કરો (ટૂંક સમયમાં)')}
        </button>
      </div>
    </div>
  )
}
