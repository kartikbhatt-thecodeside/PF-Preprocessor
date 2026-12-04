import { type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useLanguage } from '../i18n/translations'
import { useUnsavedChanges } from '../context/UnsavedChangesContext'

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
  parentLabel,
}: ModuleBreadcrumbProps) {
  const { t } = useLanguage()
  const { confirmNavigationIfDirty } = useUnsavedChanges()

  const handleBack = (e: MouseEvent) => {
    const ok = confirmNavigationIfDirty(
      t(
        'You have unsaved changes in this payroll review. Leave without saving?',
        'આ પગાર સમીક્ષામાં સાચવ્યા વગરના ફેરફારો છે. સાચવ્યા વિના બહાર જવું છે?'
      )
    )
    if (!ok) {
      e.preventDefault()
    }
  }

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link
          to={parentTo}
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-semibold text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300 transition-colors shadow-xs"
        >
          <ArrowLeft className="h-4 w-4" />
          {parentLabel || t('All Modules', 'બધા વિભાગો')}
        </Link>
        <span className="text-slate-300">/</span>
        <span className="font-semibold text-slate-800 text-base">{moduleName}</span>
      </div>

      {badge && (
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${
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
