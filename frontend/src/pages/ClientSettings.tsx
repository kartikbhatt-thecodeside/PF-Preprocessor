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
  ChevronDown,
  ChevronRight,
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
import { useLanguage } from '../i18n/translations'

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
  const { t } = useLanguage()
  const [clients, setClients] = useState<ClientConfig[]>([])
  const [loading, setLoading] = useState(true)

  // System LAN URL & Gemini AI config (collapsed by default for daily office users)
  const [showAdminSetup, setShowAdminSetup] = useState(false)
  const [sysInfo, setSysInfo] = useState<SystemSettingsInfo | null>(null)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [savingKey, setSavingKey] = useState(false)
  const [testingKey, setTestingKey] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)

  // New client form (user enters % values like 12 and 0.75; stored as 0.12 and 0.0075)
  const [newName, setNewName] = useState('')
  const [newPfPct, setNewPfPct] = useState('12')
  const [newEsiPct, setNewEsiPct] = useState('0.75')
  const [adding, setAdding] = useState(false)

  // Edit state (% strings)
  const [editId, setEditId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editPfPct, setEditPfPct] = useState('')
  const [editEsiPct, setEditEsiPct] = useState('')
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
      toast.error(t('Failed to load settings', 'સેટિંગ્સ લોડ કરવામાં ભૂલ આવી'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchClients()
  }, [])

  const validateRatesPct = (pfPctStr: string, esiPctStr: string): { pf: number; esi: number } | null => {
    const pfPct = Number(pfPctStr)
    const esiPct = Number(esiPctStr)
    if (!Number.isFinite(pfPct) || pfPct < 0 || pfPct > 100) {
      toast.error(
        t('Please enter a valid PF % (for example: 12)', 'કૃપા કરીને માન્ય PF % દાખલ કરો (દા.ત. 12)')
      )
      return null
    }
    if (!Number.isFinite(esiPct) || esiPct < 0 || esiPct > 100) {
      toast.error(
        t('Please enter a valid ESI % (for example: 0.75)', 'કૃપા કરીને માન્ય ESI % દાખલ કરો (દા.ત. 0.75)')
      )
      return null
    }
    return {
      pf: Number((pfPct / 100).toFixed(4)),
      esi: Number((esiPct / 100).toFixed(6)),
    }
  }

  const handleCopyUrl = async (url: string) => {
    const ok = await copyTextSafe(url)
    if (ok) {
      setCopiedUrl(url)
      toast.success(t(`Copied ${url} — share with office PCs`, `${url} કોપી થઈ ગઈ — ઓફિસ PC પર શેર કરો`))
      setTimeout(() => setCopiedUrl(null), 2500)
    } else {
      toast.error(
        t(
          'Could not copy automatically. Select the link and copy manually.',
          'આપમેળે કોપી થઈ શક્યું નથી. લિંક સિલેક્ટ કરીને જાતે કોપી કરો.'
        )
      )
    }
  }

  const handleSaveApiKey = async () => {
    if (!apiKeyInput.trim()) {
      toast.error(t('Please enter your Gemini API key', 'કૃપા કરીને Gemini API કી દાખલ કરો'))
      return
    }
    setSavingKey(true)
    setTestResult(null)
    try {
      const updated = await saveAiKey(apiKeyInput.trim())
      setSysInfo(updated)
      setApiKeyInput('')
      window.dispatchEvent(new Event('system-settings-updated'))
      toast.success(
        t('Gemini API key saved! AI audit is now active.', 'Gemini API કી સેવ થઈ ગઈ! હવે AI ચકાસણી ચાલુ છે.')
      )
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || t('Failed to save API key', 'API કી સેવ કરવામાં ભૂલ આવી'))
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
      toast.success(
        t(
          'Gemini API key removed. Switched to standard offline rules.',
          'Gemini API કી દૂર કરાઈ. નિયમિત ઓફલાઇન મોડ ચાલુ છે.'
        )
      )
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || t('Failed to remove API key', 'API કી દૂર કરવામાં ભૂલ આવી'))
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
      toast.error(t('Failed to test Gemini connection', 'Gemini કનેક્શન તપાસવામાં ભૂલ આવી'))
    } finally {
      setTestingKey(false)
    }
  }

  const handleAdd = async () => {
    if (!newName.trim()) {
      toast.error(t('Company / client name is required', 'કંપની / ક્લાયન્ટનું નામ જરૂરી છે'))
      return
    }
    const rates = validateRatesPct(newPfPct, newEsiPct)
    if (!rates) return

    setAdding(true)
    try {
      const created = await createClient({
        name: newName.trim(),
        pf_rate: rates.pf,
        esi_rate: rates.esi,
      })
      setClients((prev) => [...prev, created])
      setNewName('')
      setNewPfPct('12')
      setNewEsiPct('0.75')
      toast.success(t(`Client "${created.name}" added`, `"${created.name}" ઉમેરાયું`))
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || t('Failed to add client', 'ક્લાયન્ટ ઉમેરવામાં ભૂલ આવી'))
    } finally {
      setAdding(false)
    }
  }

  const startEdit = (client: ClientConfig) => {
    setEditId(client.id!)
    setEditName(client.name)
    setEditPfPct(String(Number((client.pf_rate * 100).toFixed(2))))
    setEditEsiPct(String(Number((client.esi_rate * 100).toFixed(3))))
  }

  const cancelEdit = () => {
    setEditId(null)
    setEditName('')
    setEditPfPct('')
    setEditEsiPct('')
  }

  const saveEdit = async () => {
    if (editId == null) return
    if (!editName.trim()) {
      toast.error(t('Company / client name is required', 'કંપની / ક્લાયન્ટનું નામ જરૂરી છે'))
      return
    }
    const rates = validateRatesPct(editPfPct, editEsiPct)
    if (!rates) return

    setSavingEdit(true)
    try {
      const updated = await updateClient(editId, {
        name: editName.trim(),
        pf_rate: rates.pf,
        esi_rate: rates.esi,
      })
      setClients((prev) => prev.map((c) => (c.id === editId ? updated : c)))
      cancelEdit()
      toast.success(t('Client updated', 'માહિતી અપડેટ થઈ ગઈ'))
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || t('Failed to update client', 'અપડેટ કરવામાં ભૂલ આવી'))
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await deleteClient(id)
      setClients((prev) => prev.filter((c) => c.id !== id))
      setDeleteConfirmId(null)
      toast.success(t('Client removed', 'ક્લાયન્ટ દૂર કરાયું'))
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || t('Failed to delete client', 'દૂર કરવામાં ભૂલ આવી'))
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      {/* Page Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="bg-indigo-100 p-2.5 rounded-xl">
            <Settings className="h-6 w-6 text-indigo-700" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {t('Client PF/ESI Rates & Settings', 'ક્લાયન્ટ PF/ESI દર અને સેટિંગ્સ')}
            </h1>
            <p className="text-sm text-slate-600">
              {t(
                'Save custom PF & ESI percentages per company, or manage office LAN sharing and AI setup.',
                'કંપની મુજબ PF અને ESI ટકાવારી સેવ કરો, અથવા ઓફિસ LAN લિંક અને AI સેટિંગ્સ જુઓ.'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Add Client Form (Primary everyday office setting) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-6 shadow-xs">
        <h2 className="text-sm font-bold text-slate-800 mb-4 uppercase tracking-wide">
          {t('Add Company / Client Rate Profile', 'નવી કંપની / ક્લાયન્ટ દર ઉમેરો')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              {t('Company / Client Name', 'કંપની / ક્લાયન્ટનું નામ')}
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('e.g., Uma Vidh Pvt Ltd', 'દા.ત. ઉમા વિધ પ્રા. લિ.')}
              className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              {t('PF Rate (%)', 'PF દર (%)')}
            </label>
            <input
              type="number"
              step="0.5"
              value={newPfPct}
              onChange={(e) => setNewPfPct(e.target.value)}
              className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm tabular-nums focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              {t('ESI Rate (%)', 'ESI દર (%)')}
            </label>
            <input
              type="number"
              step="0.05"
              value={newEsiPct}
              onChange={(e) => setNewEsiPct(e.target.value)}
              className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm tabular-nums focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {t(
              'Standard statutory rates are 12% for PF and 0.75% for ESI.',
              'સામાન્ય સરકારી દર PF માટે 12% અને ESI માટે 0.75% છે.'
            )}
          </p>
          <button
            type="button"
            onClick={handleAdd}
            disabled={adding}
            className="inline-flex items-center gap-2 h-10 px-5 text-sm font-bold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs transition-colors disabled:bg-slate-300 cursor-pointer"
          >
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {t('Add Client', 'ક્લાયન્ટ ઉમેરો')}
          </button>
        </div>
      </div>

      {/* Clients Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden mb-8">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
            {t('Saved Client Profiles', 'સેવ કરેલી કંપનીઓ')}
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
          </div>
        ) : clients.length === 0 ? (
          <div className="text-center py-10 text-slate-500">
            <Settings className="h-9 w-9 mx-auto mb-2 text-slate-300" />
            <p className="text-sm">
              {t('No custom clients saved yet. Standard 12% / 0.75% rates are used automatically.', 'હજુ કોઈ અલગ કંપની સેવ નથી. નિયમિત 12% / 0.75% દર આપમેળે લાગુ પડે છે.')}
            </p>
          </div>
        ) : (
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="px-6 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider">
                  {t('Company Name', 'કંપનીનું નામ')}
                </th>
                <th className="px-6 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider text-center">
                  {t('PF Rate', 'PF દર')}
                </th>
                <th className="px-6 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider text-center">
                  {t('ESI Rate', 'ESI દર')}
                </th>
                <th className="px-6 py-3 font-bold text-slate-600 text-xs uppercase tracking-wider text-right">
                  {t('Actions', 'કાર્યવાહી')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((client) => (
                <tr key={client.id} className="hover:bg-slate-50 transition-colors">
                  {editId === client.id ? (
                    <>
                      <td className="px-6 py-3">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-indigo-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200"
                        />
                      </td>
                      <td className="px-6 py-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            step="0.5"
                            value={editPfPct}
                            onChange={(e) => setEditPfPct(e.target.value)}
                            className="w-20 px-2 py-1.5 border border-indigo-300 rounded-lg text-sm text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-200"
                          />
                          <span className="text-xs text-slate-500">%</span>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            step="0.05"
                            value={editEsiPct}
                            onChange={(e) => setEditEsiPct(e.target.value)}
                            className="w-20 px-2 py-1.5 border border-indigo-300 rounded-lg text-sm text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-200"
                          />
                          <span className="text-xs text-slate-500">%</span>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={saveEdit}
                            disabled={savingEdit}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 cursor-pointer"
                          >
                            {savingEdit ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                            {t('Save', 'સેવ')}
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-300 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                            {t('Cancel', 'પાછા')}
                          </button>
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-6 py-3 font-semibold text-slate-900">{client.name}</td>
                      <td className="px-6 py-3 text-center text-slate-700 font-mono">
                        {(client.pf_rate * 100).toFixed(1)}%
                      </td>
                      <td className="px-6 py-3 text-center text-slate-700 font-mono">
                        {(client.esi_rate * 100).toFixed(2)}%
                      </td>
                      <td className="px-6 py-3 text-right">
                        {deleteConfirmId === client.id ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="text-xs text-rose-700 font-semibold mr-1">
                              {t('Remove?', 'દૂર કરવું?')}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDelete(client.id!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded-lg hover:bg-rose-700 cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                              {t('Yes', 'હા')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-300 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                              {t('No', 'ના')}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(client)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-lg border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              {t('Edit', 'સુધારો')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(client.id!)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-50 text-rose-700 text-xs font-semibold rounded-lg border border-rose-200 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              {t('Delete', 'દૂર કરો')}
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

      {/* Collapsible Office Network & AI Admin Setup */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => setShowAdminSetup((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between gap-3 bg-slate-50 hover:bg-slate-100 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Network className="h-5 w-5 text-indigo-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-slate-900">
                {t('Office Network Link & AI Setup (Host PC / Admin)', 'ઓફિસ નેટવર્ક લિંક અને AI સેટઅપ (એડમિન માટે)')}
              </p>
              <p className="text-xs text-slate-500">
                {t(
                  'Share app URL with teammates on office Wi-Fi or configure Gemini API key.',
                  'ઓફિસ Wi-Fi પર અન્ય PC સાથે લિંક શેર કરવા અથવા Gemini API કી ગોઠવવા માટે.'
                )}
              </p>
            </div>
          </div>
          {showAdminSetup ? (
            <ChevronDown className="h-5 w-5 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="h-5 w-5 text-slate-500 shrink-0" />
          )}
        </button>

        {showAdminSetup && (
          <div className="p-6 space-y-6 border-t border-slate-200">
            {/* Office LAN Share URL Card */}
            {sysInfo && (
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-5">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="bg-indigo-600 text-white p-2 rounded-lg">
                      <Network className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-indigo-950">
                        {t('Office LAN Share URL', 'ઓફિસ LAN શેર લિંક')}
                      </h3>
                      <p className="text-xs text-indigo-700">
                        {t(
                          `Open this link on other office PCs on the same Wi-Fi/LAN (${sysInfo.hostname})`,
                          `આ લિંક ઓફિસના અન્ય PC ના બ્રાઉઝરમાં ખોલો (${sysInfo.hostname})`
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white text-indigo-700 border border-indigo-200">
                    Port {sysInfo.port}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={sysInfo.share_url}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="flex-1 px-3.5 py-2 bg-white border border-indigo-200 rounded-lg font-mono text-sm font-semibold text-indigo-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(sysInfo.share_url)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
                  >
                    {copiedUrl === sysInfo.share_url ? (
                      <>
                        <Check className="h-4 w-4" />
                        {t('Copied!', 'કોપી થઈ!')}
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        {t('Copy Link', 'લિંક કોપી કરો')}
                      </>
                    )}
                  </button>
                </div>

                {!sysInfo.has_lan_ip && (
                  <p className="mt-2.5 text-xs text-amber-800 font-medium">
                    {t(
                      'No active LAN adapter detected — connect to office Wi-Fi/LAN and refresh.',
                      'કોઈ LAN નેટવર્ક મળ્યું નથી — ઓફિસ Wi-Fi/LAN કનેક્ટ કરી રિફ્રેશ કરો.'
                    )}
                  </p>
                )}
              </div>
            )}

            {/* Gemini AI Key Card */}
            <div className="border border-slate-200 rounded-xl p-5">
              <div className="flex items-start justify-between gap-4 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="bg-indigo-100 text-indigo-700 p-2 rounded-lg">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {t('Gemini AI Integration (Optional)', 'Gemini AI સેટઅપ (વૈકલ્પિક)')}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {t(
                        'Standard Excel & structured PDFs work offline. Add a Gemini key for scanned PDFs and extra AI review.',
                        'સામાન્ય Excel ઓફલાઇન જ ચાલે છે. સ્કેન કરેલી PDF અને વધારાની AI તપાસ માટે Gemini કી અહીં ઉમેરો.'
                      )}
                    </p>
                  </div>
                </div>

                {sysInfo && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border shrink-0 ${
                      sysInfo.ai_configured
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {sysInfo.ai_configured
                      ? t('AI Active', 'AI ચાલુ')
                      : t('Offline Mode', 'ઓફલાઇન મોડ')}
                  </span>
                )}
              </div>

              {sysInfo?.ai_configured && (
                <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3 flex-wrap text-xs">
                  <div className="text-emerald-900">
                    <span className="font-semibold">{t('Saved Key:', 'સેવ કરેલ કી:')}</span>{' '}
                    <code className="bg-white px-2 py-0.5 rounded border border-emerald-200 font-mono">
                      {sysInfo.masked_api_key}
                    </code>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTestAi}
                      disabled={testingKey}
                      className="px-3 py-1 bg-white border border-emerald-300 text-emerald-700 font-semibold rounded hover:bg-emerald-100 cursor-pointer"
                    >
                      {testingKey ? t('Testing…', 'તપાસી રહ્યા છીએ…') : t('Test Connection', 'કનેક્શન તપાસો')}
                    </button>
                    <button
                      type="button"
                      onClick={handleClearApiKey}
                      disabled={savingKey}
                      className="px-3 py-1 bg-white border border-rose-200 text-rose-700 font-semibold rounded hover:bg-rose-50 cursor-pointer"
                    >
                      {t('Remove Key', 'કી દૂર કરો')}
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
                    placeholder={t('Paste Gemini API key (starts with AIza...)', 'Gemini API કી અહીં પેસ્ટ કરો')}
                    className="w-full pl-3.5 pr-10 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showKey ? t('Hide key', 'કી છુપાવો') : t('Show key', 'કી બતાવો')}
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleSaveApiKey}
                  disabled={savingKey}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-300 cursor-pointer shrink-0"
                >
                  {savingKey && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('Save API Key', 'કી સેવ કરો')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
