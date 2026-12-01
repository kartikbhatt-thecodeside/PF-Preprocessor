import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import ProcessPage from './pages/ProcessPage'
import ClientSettings from './pages/ClientSettings'

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/process/:sessionId" element={<ProcessPage />} />
        <Route path="/settings" element={<ClientSettings />} />
      </Routes>
    </Layout>
  )
}

export default App
