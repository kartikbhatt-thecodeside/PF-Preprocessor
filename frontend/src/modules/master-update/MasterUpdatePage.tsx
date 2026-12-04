import { Database, Upload, FileSpreadsheet, Layers } from 'lucide-react'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'

export default function MasterUpdatePage() {
  return (
    <div>
      <ModuleBreadcrumb
        moduleName="Master Update"
        badge="Phase 2 • Ready"
        badgeVariant="phase2"
      />

      {/* Module Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-amber-100 rounded-2xl mb-4">
          <Database className="h-8 w-8 text-amber-600" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Master Update
        </h1>
        <p className="text-gray-500 max-w-lg mx-auto">
          Segregated workspace for employee master record updates, UAN/ESIC synchronization, and roster maintenance.
        </p>
      </div>

      {/* Modular Placeholder Shell (matching Direct Debit upload layout) */}
      <div className="w-full max-w-3xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
          <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-200 rounded-xl bg-white/80 text-center">
            <FileSpreadsheet className="h-10 w-10 mb-3 text-amber-400" />
            <p className="text-sm font-semibold text-gray-700 mb-1">Existing Master Sheet</p>
            <p className="text-xs text-gray-400">
              Upload slot reserved for current employee master workbook
            </p>
          </div>

          <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-200 rounded-xl bg-white/80 text-center">
            <Upload className="h-10 w-10 mb-3 text-amber-400" />
            <p className="text-sm font-semibold text-gray-700 mb-1">Employee Updates File</p>
            <p className="text-xs text-gray-400">
              Upload slot reserved for joiner/exit/UAN update sheet
            </p>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex items-start gap-3">
          <Layers className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-semibold mb-1">Master Update Workspace Initialized</p>
            <p className="text-amber-700 text-xs leading-relaxed">
              This module lives in its own isolated folder (<code className="font-mono bg-amber-100 px-1 rounded">frontend/src/modules/master-update/</code>) and is ready for your exact column mapping, matching rules, and output template specs.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
