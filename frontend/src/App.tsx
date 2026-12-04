import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import HubPage from './pages/HubPage'
import ClientSettings from './pages/ClientSettings'
import DirectDebitPage from './modules/direct-debit/DirectDebitPage'
import DirectDebitProcess from './modules/direct-debit/DirectDebitProcess'
import PfChallanPage from './modules/pf-challan/PfChallanPage'
import MasterUpdatePage from './modules/master-update/MasterUpdatePage'

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HubPage />} />
        <Route path="/direct-debit" element={<DirectDebitPage />} />
        <Route path="/process/:sessionId" element={<DirectDebitProcess />} />
        <Route path="/pf-challan" element={<PfChallanPage />} />
        <Route path="/master-update" element={<MasterUpdatePage />} />
        <Route path="/settings" element={<ClientSettings />} />
      </Routes>
    </Layout>
  )
}

export default App
