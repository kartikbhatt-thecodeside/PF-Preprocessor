import { FileSpreadsheet } from 'lucide-react'
import FileUpload from '../../components/FileUpload'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'

export default function DirectDebitPage() {
  return (
    <div>
      <ModuleBreadcrumb
        moduleName="Direct Debit Update"
        badge="Active Module"
        badgeVariant="active"
      />

      {/* Welcome Section */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-2xl mb-4">
          <FileSpreadsheet className="h-8 w-8 text-indigo-600" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Direct Debit Update
        </h1>
        <p className="text-gray-500 max-w-lg mx-auto">
          Upload your base template and client payroll file to automatically match
          employees, reconcile PF wages, and generate updated output files.
        </p>
      </div>

      {/* File Upload */}
      <FileUpload />
    </div>
  )
}
