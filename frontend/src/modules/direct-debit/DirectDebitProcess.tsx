import ProcessPage from '../../pages/ProcessPage'
import ModuleBreadcrumb from '../../components/ModuleBreadcrumb'

export default function DirectDebitProcess() {
  return (
    <div>
      <ModuleBreadcrumb
        moduleName="Review & Export"
        badge="Direct Debit Update"
        badgeVariant="active"
        parentTo="/direct-debit"
        parentLabel="Direct Debit Update"
      />
      <ProcessPage />
    </div>
  )
}
