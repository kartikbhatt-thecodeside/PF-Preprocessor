import { Link } from 'react-router-dom'
import { FileSpreadsheet, FileCheck2, Database, ArrowRight } from 'lucide-react'

interface WorkspaceModule {
  id: string
  title: string
  subtitle: string
  description: string
  to: string
  statusLabel: string
  isReady: boolean
  icon: typeof FileSpreadsheet
  accentBg: string
  accentText: string
  accentBorder: string
}

const WORKSPACE_MODULES: WorkspaceModule[] = [
  {
    id: 'direct-debit',
    title: 'Direct Debit Update',
    subtitle: 'Monthly Payroll & Base Sync',
    description:
      'Upload base software template and monthly client salary sheet to match active staff, audit PF/ESI wages, and export updated Excel.',
    to: '/direct-debit',
    statusLabel: 'Active',
    isReady: true,
    icon: FileSpreadsheet,
    accentBg: 'bg-indigo-100',
    accentText: 'text-indigo-600',
    accentBorder: 'hover:border-indigo-400',
  },
  {
    id: 'pf-challan',
    title: 'PF with Challan',
    subtitle: 'EPFO ECR & Challan Reconciliation',
    description:
      'Dedicated workspace for PF with Challan preparation, ECR validation, and statutory challan reconciliation.',
    to: '/pf-challan',
    statusLabel: 'Module Ready',
    isReady: false,
    icon: FileCheck2,
    accentBg: 'bg-emerald-100',
    accentText: 'text-emerald-600',
    accentBorder: 'hover:border-emerald-400',
  },
  {
    id: 'master-update',
    title: 'Master Update',
    subtitle: 'Employee Master & UAN Sync',
    description:
      'Dedicated workspace for updating employee master sheets, onboarding new joiners, and keeping base rosters accurate.',
    to: '/master-update',
    statusLabel: 'Module Ready',
    isReady: false,
    icon: Database,
    accentBg: 'bg-amber-100',
    accentText: 'text-amber-600',
    accentBorder: 'hover:border-amber-400',
  },
]

export default function HubPage() {
  return (
    <div>
      {/* Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-2xl mb-4">
          <FileSpreadsheet className="h-8 w-8 text-indigo-600" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Payroll & PF Challan Pre-Processor
        </h1>
        <p className="text-gray-500 max-w-xl mx-auto">
          Select a workflow module below to begin processing files or managing payroll updates.
        </p>
      </div>

      {/* 3-Option Module Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
        {WORKSPACE_MODULES.map((mod) => {
          const Icon = mod.icon
          return (
            <Link
              key={mod.id}
              to={mod.to}
              className={`group flex flex-col justify-between bg-white border border-gray-200 ${mod.accentBorder} rounded-2xl p-6 shadow-sm hover:shadow-md transition-all duration-150`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className={`inline-flex items-center justify-center w-12 h-12 ${mod.accentBg} rounded-xl`}>
                    <Icon className={`h-6 w-6 ${mod.accentText}`} />
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      mod.isReady
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {mod.statusLabel}
                  </span>
                </div>

                <h2 className="text-lg font-bold text-gray-900 group-hover:text-indigo-700 transition-colors">
                  {mod.title}
                </h2>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mt-0.5 mb-3">
                  {mod.subtitle}
                </p>
                <p className="text-sm text-gray-600 leading-relaxed">
                  {mod.description}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-sm font-semibold text-indigo-600 group-hover:text-indigo-700">
                <span>Open {mod.title}</span>
                <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
