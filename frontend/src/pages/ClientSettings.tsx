import { useState, useEffect } from 'react'
import { Settings, Plus, Pencil, Trash2, Check, X, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { getClients, createClient, updateClient, deleteClient } from '../api/client'
import { ClientConfig } from '../types'

export default function ClientSettings() {
  const [clients, setClients] = useState<ClientConfig[]>([])
  const [loading, setLoading] = useState(true)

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
      const data = await getClients()
      setClients(data)
    } catch {
      toast.error('Failed to load clients')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchClients()
  }, [])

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
            <h1 className="text-2xl font-bold text-gray-900">Client Configuration</h1>
            <p className="text-sm text-gray-500">
              Configure PF and ESI rates for each client
            </p>
          </div>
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
