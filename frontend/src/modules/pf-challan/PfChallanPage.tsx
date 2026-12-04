import { FileCheck2, Upload, FileSpreadsheet, Info } from 'lucide-react'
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

      {/* Module Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-2xl mb-4">
          <FileCheck2 className="h-8 w-8 text-indigo-700" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          {t('PF with Challan', 'PF અને ચલણ (Challan)')}
        </h1>
        <p className="text-base text-slate-600 max-w-xl mx-auto">
          {t(
            'Upload PF Wage and Challan / ECR files here to verify EPFO contributions before filing.',
            'ફાઇલિંગ પહેલાં EPFO ફાળો તપાસવા માટે PF Wage અને ચલણ / ECR ફાઇલો અહીં અપલોડ કરો.'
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
                {t('1. PF / Payroll Source Sheet', '૧. PF / પગાર મૂળ શીટ')}
              </p>
              <p className="text-sm text-slate-500">
                {t(
                  'Monthly PF wage and employee contribution register (.xlsx, .xls, .csv)',
                  'માસિક PF Wage અને ફાળાની શીટ (.xlsx, .xls, .csv)'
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
                {t('2. EPFO ECR / Challan Template', '૨. EPFO ECR / ચલણ ટેમ્પલેટ')}
              </p>
              <p className="text-sm text-slate-500">
                {t(
                  'Target ECR format or previous challan sheet for reconciliation',
                  'ચકાસણી માટે ECR ફોર્મેટ અથવા અગાઉની ચલણ શીટ'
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
              {t('PF with Challan module is ready to be configured', 'PF અને ચલણ વિભાગ ગોઠવવા માટે તૈયાર છે')}
            </p>
            <p className="text-slate-600 leading-relaxed">
              {t(
                'This screen uses the same step-by-step upload, review, audit, and download workflow as Direct Debit Update. Share your sample files and rules whenever ready.',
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
          {t('Check PF & Reconcile Challan (Coming Soon)', 'PF અને ચલણ ચકાસણી કરો (ટૂંક સમયમાં)')}
        </button>
      </div>
    </div>
  )
}
