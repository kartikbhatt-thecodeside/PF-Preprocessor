import { useState, useEffect } from 'react'
import {
  Settings,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2,
  Network,
  Copy,
  KeyRound,
  Sparkles,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  getClients,
  createClient,
  updateClient,
  deleteClient,
  getSystemSettings,
  saveAiKey,
  clearAiKey,
  testAiConnection,
} from '../api/client'
import { ClientConfig, SystemSettingsInfo } from '../types'

async function copyTextSafe(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall back below
    }
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export default function ClientSettings() {
  const [clients, setClients] = useState<ClientConfig[]>([])
  const [loading, setLoading] = useState(true)

  // System LAN URL & Gemini AI config
  const [sysInfo, setSysInfo] = useState<SystemSettingsInfo | null>(null)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [savingKey, setSavingKey] = useState(false)
  const [testingKey, setTestingKey] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)

  // New client form
  const [newName, setNewName] = useState('')
  const [newPfRate, setNewPfRate] = useState('0.12')
  const [newEsiRate, setNewEsiRate] = useState('0.0075')
  const [adding, setAdding] = useState(false)

  // Edit state
  const [editId, setEditId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editPfRate, setEditPfRate] = useState('')
  const [editEsiRate, setEditEsiRate] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  // Delete state
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null)

  const fetchClients = async () => {
    setLoading(true)
    try {
      const [clientsData, sysData] = await Promise.all([
        getClients(),
        getSystemSettings().catch(() => null),
      ])
      setClients(clientsData)
      if (sysData) setSysInfo(sysData)
    } catch {
      toast.error('Failed to load clients')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchClients()
  }, [])

  const handleCopyUrl = async (url: string) => {
    const ok = await copyTextSafe(url)
    if (ok) {
      setCopiedUrl(url)
      toast.success(`Copied ${url} — share this with office PCs!`)
      setTimeout(() => setCopiedUrl(null), 2500)
    } else {
      toast.error('Could not copy automatically. Select and copy the URL manually.')
    }
  }

  const handleSaveApiKey = async () => {
    if (!apiKeyInput.trim()) {
      toast.error('Please enter your Gemini API key')
      return
    }
    setSavingKey(true)
    setTestResult(null)
    try {
      const updated = await saveAiKey(apiKeyInput.trim())
      setSysInfo(updated)
      setApiKeyInput('')
      window.dispatchEvent(new Event('system-settings-updated'))
      toast.success('Gemini API key saved! AI mode is now active for all LAN users.')
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save API key')
    } finally {
      setSavingKey(false)
    }
  }

  const handleClearApiKey = async () => {
    setSavingKey(true)
    setTestResult(null)
    try {
      const updated = await clearAiKey()
      setSysInfo(updated)
      window.dispatchEvent(new Event('system-settings-updated'))
      toast.success('Gemini API key removed. Switched to Offline Rule Engine mode.')
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to remove API key')
    } finally {
      setSavingKey(false)
    }
  }

  const handleTestAi = async () => {
    setTestingKey(true)
    setTestResult(null)
    try {
      const res = await testAiConnection()
      setTestResult(res)
      if (res.ok) {
        toast.success(res.message)
      } else {
        toast.error(res.message)
      }
    } catch {
      toast.error('Failed to test Gemini connection')
    } finally {
      setTestingKey(false)
    }
  }

  const handleAdd = async () => {
    if (!newName.trim()) {
      toast.error('Client name is required')
      return
    }
    setAdding(true)
    try {
      const created = await createClient({
        name: newName.trim(),
        pf_rate: parseFloat(newPfRate),
        esi_rate: parseFloat(newEsiRate),
      })
      setClients((prev) => [...prev, created])
      setNewName('')
      setNewPfRate('0.12')
      setNewEsiRate('0.0075')
      toast.success(`Client "${created.name}" created`)
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to create client')
    } finally {
      setAdding(false)
    }
  }

  const startEdit = (client: ClientConfig) => {
    setEditId(client.id!)
    setEditName(client.name)
    setEditPfRate(String(client.pf_rate))
    setEditEsiRate(String(client.esi_rate))
  }

  const cancelEdit = () => {
    setEditId(null)
    setEditName('')
    setEditPfRate('')
    setEditEsiRate('')
  }

  const saveEdit = async () => {
    if (editId == null) return
    setSavingEdit(true)
    try {
      const updated = await updateClient(editId, {
        name: editName.trim(),
        pf_rate: parseFloat(editPfRate),
        esi_rate: parseFloat(editEsiRate),
      })
      setClients((prev) => prev.map((c) => (c.id === editId ? updated : c)))
      cancelEdit()
      toast.success('Client updated')
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update client')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await deleteClient(id)
      setClients((prev) => prev.filter((c) => c.id !== id))
      setDeleteConfirmId(null)
      toast.success('Client deleted')
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete client')
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      {/* Page Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="bg-indigo-100 p-2.5 rounded-xl">
            <Settings className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Settings & Office Sharing</h1>
            <p className="text-sm text-gray-500">
              Share your LAN URL with teammates, manage Gemini AI key, and configure client rates
            </p>
          </div>
        </div>
      </div>

      {/* Office LAN Share URL Card */}
      {sysInfo && (
        <div className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200 rounded-xl p-6 mb-6 shadow-sm">
          <div className="flex items-start justify-between gap-4 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="bg-indigo-600 text-white p-2 rounded-lg">
                <Network className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-indigo-950">
                  Office LAN Share URL
                </h2>
                <p className="text-xs text-indigo-700">
                  Open this link on any PC on the same office Wi-Fi / LAN (Host: {sysInfo.hostname})
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white text-indigo-700 border border-indigo-200">
              Port {sysInfo.port}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={sysInfo.share_url}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 px-3.5 py-2.5 bg-white border border-indigo-200 rounded-lg font-mono text-sm font-semibold text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
            <button
              onClick={() => handleCopyUrl(sysInfo.share_url)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors cursor-pointer shrink-0"
            >
              {copiedUrl === sysInfo.share_url ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy URL
                </>
              )}
            </button>
          </div>

          {sysInfo.all_lan_urls.length > 1 && (
            <div className="mt-3 flex items-center gap-2 flex-wrap text-xs text-indigo-800">
              <span className="font-medium">Other adapters:</span>
              {sysInfo.all_lan_urls.slice(1).map((altUrl) => (
                <button
                  key={altUrl}
                  onClick={() => handleCopyUrl(altUrl)}
                  className="px-2 py-0.5 rounded bg-white/80 hover:bg-white border border-indigo-200 font-mono text-xs transition-colors cursor-pointer"
                >
                  {altUrl}
                </button>
              ))}
            </div>
          )}

          {!sysInfo.has_lan_ip && (
            <p className="mt-2.5 text-xs text-amber-700 font-medium">
              No active LAN IPv4 adapter detected — connect to office Wi-Fi/Ethernet and refresh.
            </p>
          )}
          <p className="mt-2.5 text-[11px] text-indigo-700/80">
            Note: If teammates cannot connect, allow port {sysInfo.port} once in Windows Defender Firewall on this host PC.
          </p>
        </div>
      )}

      {/* Gemini AI Configuration Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-8 shadow-sm">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="bg-purple-100 text-purple-700 p-2 rounded-lg">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Gemini AI Integration (Optional)
              </h2>
              <p className="text-xs text-gray-500">
                Structured Excel/CSV & PF PDFs work 100% offline. Add a Gemini API key once here for scanned PDFs & AI forensic audits.
              </p>
            </div>
          </div>

          {sysInfo && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border shrink-0 ${
                sysInfo.ai_configured
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-gray-600 border-gray-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {sysInfo.ai_configured ? 'AI Active' : 'Offline Mode'}
            </span>
          )}
        </div>

        {sysInfo?.ai_configured && (
          <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3 flex-wrap text-xs">
            <div className="text-emerald-900">
              <span className="font-semibold">Saved Key:</span>{' '}
              <code className="bg-white px-2 py-0.5 rounded border border-emerald-200 font-mono">
                {sysInfo.masked_api_key}
              </code>{' '}
              <span className="text-emerald-700">
                (Model: {sysInfo.gemini_model} &bull; Source:{' '}
                {sysInfo.ai_source === 'environment' ? 'Windows Env' : 'Saved Settings'})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleTestAi}
                disabled={testingKey}
                className="px-3 py-1 bg-white border border-emerald-300 text-emerald-700 font-semibold rounded hover:bg-emerald-100 transition-colors cursor-pointer"
              >
                {testingKey ? 'Testing…' : 'Test Connection'}
              </button>
              <button
                onClick={handleClearApiKey}
                disabled={savingKey}
                className="px-3 py-1 bg-white border border-rose-200 text-rose-600 font-semibold rounded hover:bg-rose-50 transition-colors cursor-pointer"
              >
                Remove Key
              </button>
            </div>
          </div>
        )}

        {testResult && (
          <div
            className={`mb-4 px-3.5 py-2 rounded-lg text-xs flex items-center gap-2 border ${
              testResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                sysInfo?.ai_configured
                  ? 'Enter a new Gemini API key to replace the current one'
                  : 'Paste Gemini API key (starts with AIza...)'
              }
              className="w-full pl-3.5 pr-10 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              title={showKey ? 'Hide key' : 'Show key'}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <button
            onClick={handleSaveApiKey}
            disabled={savingKey}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer shrink-0 ${
              savingKey
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {savingKey && <Loader2 className="h-4 w-4 animate-spin" />}
            Save API Key
          </button>
        </div>
      </div>

      {/* Add Client Form */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-8 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-700 mb-4 uppercase tracking-wide">
          Add New Client
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Client Name
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., ABC Industries"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              PF Rate
            </label>
            <input
              type="number"
              step="0.01"
              value={newPfRate}
              onChange={(e) => setNewPfRate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              ESI Rate
            </label>
            <input
              type="number"
              step="0.0001"
              value={newEsiRate}
              onChange={(e) => setNewEsiRate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none transition-all"
            />
          </div>
        </div>
        <div className="mt-4">
          <button
            onClick={handleAdd}
            disabled={adding}
            className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg transition-all ${
              adding
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm hover:shadow-md'
            }`}
          >
            {adding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add Client
          </button>
        </div>
      </div>

      {/* Clients Table */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
            Existing Clients
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 text-indigo-400 animate-spin" />
          </div>
        ) : clients.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <Settings className="h-10 w-10 mx-auto mb-2 opacity-40" />
            <p className="text-sm">No clients configured yet</p>
          </div>
        ) : (
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left">
                <th className="px-6 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wider text-center">
                  PF Rate
                </th>
                <th className="px-6 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wider text-center">
                  ESI Rate
                </th>
                <th className="px-6 py-3 font-semibold text-gray-600 text-xs uppercase tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {clients.map((client) => (
                <tr
                  key={client.id}
                  className="hover:bg-gray-50 transition-colors"
                >
                  {editId === client.id ? (
                    <>
                      {/* Edit Mode */}
                      <td className="px-6 py-3">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-2 py-1 border border-indigo-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-indigo-300"
                        />
                      </td>
                      <td className="px-6 py-3 text-center">
                        <input
                          type="number"
                          step="0.01"
                          value={editPfRate}
                          onChange={(e) => setEditPfRate(e.target.value)}
                          className="w-20 px-2 py-1 border border-indigo-300 rounded text-sm text-center focus:outline-none focus:ring-1 focus:ring-indigo-300"
                        />
                      </td>
                      <td className="px-6 py-3 text-center">
                        <input
                          type="number"
                          step="0.0001"
                          value={editEsiRate}
                          onChange={(e) => setEditEsiRate(e.target.value)}
                          className="w-24 px-2 py-1 border border-indigo-300 rounded text-sm text-center focus:outline-none focus:ring-1 focus:ring-indigo-300"
                        />
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={saveEdit}
                            disabled={savingEdit}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-green-600 text-white text-xs font-semibold rounded hover:bg-green-700 transition-colors"
                          >
                            {savingEdit ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                            Save
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gray-200 text-gray-600 text-xs font-semibold rounded hover:bg-gray-300 transition-colors"
                          >
                            <X className="h-3 w-3" />
                            Cancel
                          </button>
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      {/* Display Mode */}
                      <td className="px-6 py-3 font-medium text-gray-800">
                        {client.name}
                      </td>
                      <td className="px-6 py-3 text-center text-gray-600 font-mono">
                        {(client.pf_rate * 100).toFixed(1)}%
                      </td>
                      <td className="px-6 py-3 text-center text-gray-600 font-mono">
                        {(client.esi_rate * 100).toFixed(2)}%
                      </td>
                      <td className="px-6 py-3 text-right">
                        {deleteConfirmId === client.id ? (
                          <div className="flex items-center justify-end gap-1">
                            <span className="text-xs text-red-600 mr-1">Delete?</span>
                            <button
                              onClick={() => handleDelete(client.id!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded hover:bg-red-700 transition-colors"
                            >
                              <Check className="h-3 w-3" />
                              Yes
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(null)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gray-200 text-gray-600 text-xs font-semibold rounded hover:bg-gray-300 transition-colors"
                            >
                              <X className="h-3 w-3" />
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => startEdit(client)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-100 text-indigo-700 text-xs font-semibold rounded hover:bg-indigo-200 transition-colors"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(client.id!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-100 text-red-700 text-xs font-semibold rounded hover:bg-red-200 transition-colors"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
