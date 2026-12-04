import { FileCheck2, Upload, FileSpreadsheet, ShieldCheck } from 'lucide-react'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'

export default function PfChallanPage() {
  return (
    <div>
      <ModuleBreadcrumb
        moduleName="PF with Challan"
        badge="Phase 2 • Ready"
        badgeVariant="phase2"
      />

      {/* Module Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-emerald-100 rounded-2xl mb-4">
          <FileCheck2 className="h-8 w-8 text-emerald-600" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          PF with Challan
        </h1>
        <p className="text-gray-500 max-w-lg mx-auto">
          Segregated workspace for PF wage verification, EPFO ECR generation, and challan reconciliation.
        </p>
      </div>

      {/* Modular Placeholder Shell (matching Direct Debit upload layout) */}
      <div className="w-full max-w-3xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
          <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-200 rounded-xl bg-white/80 text-center">
            <FileSpreadsheet className="h-10 w-10 mb-3 text-emerald-400" />
            <p className="text-sm font-semibold text-gray-700 mb-1">Source Input File 1</p>
            <p className="text-xs text-gray-400">
              Upload slot reserved for PF / Payroll input sheet
            </p>
          </div>

          <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-200 rounded-xl bg-white/80 text-center">
            <Upload className="h-10 w-10 mb-3 text-emerald-400" />
            <p className="text-sm font-semibold text-gray-700 mb-1">Challan / Output Format</p>
            <p className="text-xs text-gray-400">
              Upload slot reserved for ECR / Challan template
            </p>
          </div>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-900">
            <p className="font-semibold mb-1">PF with Challan Workspace Initialized</p>
            <p className="text-emerald-700 text-xs leading-relaxed">
              This module lives in its own isolated folder (<code className="font-mono bg-emerald-100 px-1 rounded">frontend/src/modules/pf-challan/</code>) and is ready for your exact column rules, deterministic math, and export format.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
