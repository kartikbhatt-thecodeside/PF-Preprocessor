import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

interface ModuleBreadcrumbProps {
  moduleName: string
  badge?: string
  badgeVariant?: 'active' | 'phase2'
  parentTo?: string
  parentLabel?: string
}

export default function ModuleBreadcrumb({
  moduleName,
  badge,
  badgeVariant = 'phase2',
  parentTo = '/',
  parentLabel = 'All Modules',
}: ModuleBreadcrumbProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link
          to={parentTo}
          className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          {parentLabel}
        </Link>
        <span className="text-gray-300">/</span>
        <span className="font-semibold text-gray-800">{moduleName}</span>
      </div>

      {badge && (
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
            badgeVariant === 'active'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-indigo-50 text-indigo-700 border-indigo-200'
          }`}
        >
          {badge}
        </span>
      )}
    </div>
  )
}
