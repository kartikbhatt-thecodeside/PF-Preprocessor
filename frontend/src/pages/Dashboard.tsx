import { FileSpreadsheet } from 'lucide-react'
import FileUpload from '../components/FileUpload'

export default function Dashboard() {
  return (
    <div>
      {/* Welcome Section */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-2xl mb-4">
          <FileSpreadsheet className="h-8 w-8 text-indigo-600" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Payroll & PF Challan Pre-Processor
        </h1>
        <p className="text-gray-500 max-w-lg mx-auto">
          Upload your base template and client payroll file to automatically match
          employees, reconcile PF wages, and generate updated challans.
        </p>
      </div>

      {/* File Upload */}
      <FileUpload />
    </div>
  )
}
