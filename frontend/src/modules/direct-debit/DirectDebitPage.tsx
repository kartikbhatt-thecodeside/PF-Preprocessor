import FileUpload from '../../components/FileUpload'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'
import { useLanguage } from '../../i18n/translations'

export default function DirectDebitPage() {
  const { t } = useLanguage()

  return (
    <div>
      <ModuleBreadcrumb
        moduleName={t('Direct Debit Update', 'ડાયરેક્ટ ડેબિટ અપડેટ')}
      />

      {/* Welcome Section */}
      <div className="max-w-4xl mx-auto mb-6">
        <h1 className="text-2xl font-bold text-slate-900 mb-1">
          {t('Direct Debit Update', 'ડાયરેક્ટ ડેબિટ અપડેટ')}
        </h1>
        <p className="text-sm text-slate-600">
          {t(
            'Upload both Excel/payroll files below to match employees, check PF & ESI wages, and download your clean output sheet.',
            'કર્મચારીઓ મેચ કરવા, PF અને ESI પગાર તપાસવા અને ફાઇનલ શીટ બનાવવા માટે નીચે બંને ફાઇલો અપલોડ કરો.'
          )}
        </p>
      </div>

      {/* File Upload */}
      <FileUpload />
    </div>
  )
}
