import { FileSpreadsheet } from 'lucide-react'
import FileUpload from '../../components/FileUpload'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'
import { useLanguage } from '../../i18n/translations'

export default function DirectDebitPage() {
  const { t } = useLanguage()

  return (
    <div>
      <ModuleBreadcrumb
        moduleName={t('Direct Debit Update', 'ડાયરેક્ટ ડેબિટ અપડેટ')}
        badge={t('Active Module', 'સક્રિય વિભાગ')}
        badgeVariant="active"
      />

      {/* Welcome Section */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-2xl mb-4">
          <FileSpreadsheet className="h-8 w-8 text-indigo-700" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">
          {t('Direct Debit Update', 'ડાયરેક્ટ ડેબિટ અપડેટ')}
        </h1>
        <p className="text-base text-slate-600 max-w-xl mx-auto">
          {t(
            'Upload both Excel/payroll files below to match employees, check PF Wage & ESI Wage, and prepare your clean output sheet.',
            'કર્મચારીઓ મેચ કરવા, PF Wage અને ESI Wage તપાસવા અને ફાઇનલ શીટ બનાવવા માટે નીચે બંને ફાઇલો અપલોડ કરો.'
          )}
        </p>
      </div>

      {/* File Upload */}
      <FileUpload />
    </div>
  )
}
