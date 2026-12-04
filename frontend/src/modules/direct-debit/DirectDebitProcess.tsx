import ProcessPage from '../../pages/ProcessPage'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'
import { useLanguage } from '../../i18n/translations'

export default function DirectDebitProcess() {
  const { t } = useLanguage()

  return (
    <div>
      <ModuleBreadcrumb
        moduleName={t('Review & Download', 'સમીક્ષા અને ડાઉનલોડ')}
        badge={t('Direct Debit Update', 'ડાયરેક્ટ ડેબિટ અપડેટ')}
        badgeVariant="active"
        parentTo="/direct-debit"
        parentLabel={t('Direct Debit Update', 'ડાયરેક્ટ ડેબિટ અપડેટ')}
      />
      <ProcessPage />
    </div>
  )
}
