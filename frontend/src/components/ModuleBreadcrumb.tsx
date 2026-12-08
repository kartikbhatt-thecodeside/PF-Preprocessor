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
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
      <div className="flex items-center gap-2 text-slate-500">
        <Link
          to={parentTo}
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 font-medium text-indigo-700 hover:text-indigo-900 hover:underline transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          {parentLabel || t('All Modules', 'બધા વિભાગો')}
        </Link>
        <span className="text-slate-300">/</span>
        <span className="font-semibold text-slate-800">{moduleName}</span>
      </div>

      {badge && (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              badgeVariant === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
            }`}
          />
          {badge}
        </span>
      )}
    </div>
  )
}
