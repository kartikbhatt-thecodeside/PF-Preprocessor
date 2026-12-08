import { Link } from 'react-router-dom'
import { FileSpreadsheet, FileCheck2, Database, ArrowRight } from 'lucide-react'
import { useLanguage } from '../i18n/translations'

export default function HubPage() {
  const { t } = useLanguage()

  const workspaceModules = [
    {
      id: 'direct-debit',
      title: t('Direct Debit Update', 'ડાયરેક્ટ ડેબિટ અપડેટ'),
      subtitle: t('Monthly Payroll & Base Sheet Sync', 'માસિક પગાર અને બેઝ શીટ મેચિંગ'),
      description: t(
        'Upload your base software file and client salary sheet to match staff, verify PF & ESI wages, check rules, and download clean Excel.',
        'તમારી બેઝ સોફ્ટવેર ફાઇલ અને ક્લાયન્ટ પગાર શીટ અપલોડ કરી કર્મચારીઓ મેચ કરો, PF અને ESI પગાર તપાસો અને ફાઇનલ Excel ડાઉનલોડ કરો.'
      ),
      to: '/direct-debit',
      statusLabel: t('Ready to Use', 'ઉપયોગ માટે તૈયાર'),
      isReady: true,
      icon: FileSpreadsheet,
      accentText: 'text-indigo-700',
    },
    {
      id: 'pf-challan',
      title: t('PF with Challan', 'PF અને ચલણ (Challan)'),
      subtitle: t('EPFO ECR & Challan Reconciliation', 'EPFO ECR અને ચલણ ચકાસણી'),
      description: t(
        'Dedicated module for preparing EPFO ECR files, checking challan totals, and reconciling PF contributions.',
        'EPFO ECR ફાઇલ તૈયાર કરવા, ચલણ સરવાળો તપાસવા અને PF ફાળાની ચકાસણી માટેનો વિભાગ.'
      ),
      to: '/pf-challan',
      statusLabel: t('Setup Pending', 'સેટઅપ બાકી'),
      isReady: false,
      icon: FileCheck2,
      accentText: 'text-blue-700',
    },
    {
      id: 'master-update',
      title: t('Master Update', 'માસ્ટર અપડેટ'),
      subtitle: t('Employee Master & UAN Sync', 'કર્મચારી માસ્ટર અને UAN અપડેટ'),
      description: t(
        'Dedicated module for updating employee master sheets, adding new joiners, and keeping UAN / ESIC details clean.',
        'કર્મચારી માસ્ટર શીટ અપડેટ કરવા, નવા કર્મચારી ઉમેરવા અને UAN / ESIC માહિતી અદ્યતન રાખવા માટેનો વિભાગ.'
      ),
      to: '/master-update',
      statusLabel: t('Setup Pending', 'સેટઅપ બાકી'),
      isReady: false,
      icon: Database,
      accentText: 'text-sky-700',
    },
  ]

  return (
    <div className="py-4">
      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          {t('What work do you want to do today?', 'આજે તમે કયું કામ કરવા માંગો છો?')}
        </h1>
        <p className="text-base text-slate-600 max-w-2xl mx-auto">
          {t(
            'Choose a module below. All numbers and rules are verified before you download the final Excel.',
            'નીચેના વિભાગોમાંથી એક પસંદ કરો. ફાઇનલ Excel ડાઉનલોડ કરતા પહેલાં બધી ગણતરી અને નિયમો તપાસવામાં આવશે.'
          )}
        </p>
      </div>

      {/* 3-Option Module Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-6xl mx-auto">
        {workspaceModules.map((mod) => {
          const Icon = mod.icon
          return (
            <Link
              key={mod.id}
              to={mod.to}
              className={`group flex flex-col justify-between bg-white border rounded-2xl p-6 transition-all ${
                mod.isReady
                  ? 'border-indigo-200 hover:border-indigo-400 shadow-xs hover:shadow-md'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3 mb-4">
                  <Icon className={`h-7 w-7 ${mod.accentText}`} />
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      mod.isReady ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        mod.isReady ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    {mod.statusLabel}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                  {mod.title}
                </h2>
                <p className="text-xs font-medium text-slate-500 mt-1 mb-3">
                  {mod.subtitle}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {mod.description}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-semibold text-indigo-700 group-hover:text-indigo-800">
                <span>{t('Open Module', 'વિભાગ ખોલો')}</span>
                <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
