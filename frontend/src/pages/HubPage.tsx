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
        'Upload your base software file and client salary sheet to match staff, check PF Wage & ESI Wage, verify rules, and download the clean Excel.',
        'તમારી બેઝ સોફ્ટવેર ફાઇલ અને ક્લાયન્ટ પગાર શીટ અપલોડ કરી કર્મચારીઓ મેચ કરો, PF Wage અને ESI Wage તપાસો અને ફાઇનલ Excel ડાઉનલોડ કરો.'
      ),
      to: '/direct-debit',
      statusLabel: t('Ready to Use', 'ઉપયોગ માટે તૈયાર'),
      isReady: true,
      icon: FileSpreadsheet,
      accentBg: 'bg-indigo-100',
      accentText: 'text-indigo-700',
      accentBorder: 'hover:border-indigo-400',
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
      accentBg: 'bg-blue-100',
      accentText: 'text-blue-700',
      accentBorder: 'hover:border-blue-400',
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
      accentBg: 'bg-sky-100',
      accentText: 'text-sky-700',
      accentBorder: 'hover:border-sky-400',
    },
  ]

  return (
    <div className="py-2">
      {/* Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-2xl mb-4">
          <FileSpreadsheet className="h-8 w-8 text-indigo-700" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          {t('What work do you want to do today?', 'આજે તમે કયું કામ કરવા માંગો છો?')}
        </h1>
        <p className="text-base text-slate-600 max-w-2xl mx-auto">
          {t(
            'Choose one of the 3 modules below. All numbers and statutory rules are checked before you download the final Excel.',
            'નીચેના 3 વિભાગોમાંથી એક પસંદ કરો. ફાઇનલ Excel ડાઉનલોડ કરતા પહેલાં બધી ગણતરી અને નિયમો તપાસવામાં આવશે.'
          )}
        </p>
      </div>

      {/* 3-Option Module Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl mx-auto">
        {workspaceModules.map((mod) => {
          const Icon = mod.icon
          return (
            <Link
              key={mod.id}
              to={mod.to}
              className={`group flex flex-col justify-between bg-white border-2 border-slate-200 ${mod.accentBorder} rounded-2xl p-6 shadow-xs hover:shadow-md transition-all`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-5">
                  <div className={`inline-flex items-center justify-center w-12 h-12 ${mod.accentBg} rounded-xl`}>
                    <Icon className={`h-6 w-6 ${mod.accentText}`} />
                  </div>
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${
                      mod.isReady
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {mod.statusLabel}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                  {mod.title}
                </h2>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mt-1 mb-3">
                  {mod.subtitle}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {mod.description}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-bold text-indigo-700 group-hover:text-indigo-800">
                <span>
                  {t('Open Module', 'વિભાગ ખોલો')}
                </span>
                <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
