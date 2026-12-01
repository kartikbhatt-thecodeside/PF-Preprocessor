import { useState, useRef, useEffect, type DragEvent, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileSpreadsheet, FileText, Upload, Loader2, ChevronDown } from 'lucide-react'
import toast from 'react-hot-toast'
import { uploadFiles, processSession, getClients } from '../api/client'
import { ClientConfig } from '../types'

export default function FileUpload() {
  const navigate = useNavigate()
  const baseInputRef = useRef<HTMLInputElement>(null)
  const clientInputRef = useRef<HTMLInputElement>(null)

  const [baseFile, setBaseFile] = useState<File | null>(null)
  const [clientFile, setClientFile] = useState<File | null>(null)
  const [clients, setClients] = useState<ClientConfig[]>([])
  const [selectedClientId, setSelectedClientId] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [baseDragActive, setBaseDragActive] = useState(false)
  const [clientDragActive, setClientDragActive] = useState(false)

  useEffect(() => {
    getClients()
      .then(setClients)
      .catch(() => {
        // Silently fail – clients are optional
      })
  }, [])

  const handleDrag = (
    e: DragEvent<HTMLDivElement>,
    setActive: (v: boolean) => void,
    active: boolean
  ) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragover' || e.type === 'dragenter') {
      setActive(true)
    } else if (e.type === 'dragleave') {
      setActive(false)
    }
  }

  const handleBaseDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setBaseDragActive(false)
    const file = e.dataTransfer.files?.[0]
    if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
      setBaseFile(file)
    } else {
      toast.error('Base template must be an .xlsx or .xls file')
    }
  }

  const handleClientDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setClientDragActive(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      const ext = file.name.split('.').pop()?.toLowerCase()
      if (['xlsx', 'xls', 'csv', 'pdf'].includes(ext || '')) {
        setClientFile(file)
      } else {
        toast.error('Client file must be .xlsx, .xls, .csv, or .pdf')
      }
    }
  }

  const handleBaseSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) setBaseFile(file)
  }

  const handleClientSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) setClientFile(file)
  }

  const handleSubmit = async () => {
    if (!baseFile || !clientFile) return
    setLoading(true)
    try {
      const sessionId = await uploadFiles(baseFile, clientFile, selectedClientId)
      toast.success('Files uploaded! Processing...')
      navigate(`/process/${sessionId}`)
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'Upload failed. Please try again.'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-3xl mx-auto">
      {/* Drop Zones */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
        {/* Base Template Zone */}
        <div
          onDragOver={(e) => handleDrag(e, setBaseDragActive, baseDragActive)}
          onDragEnter={(e) => handleDrag(e, setBaseDragActive, baseDragActive)}
          onDragLeave={(e) => handleDrag(e, setBaseDragActive, baseDragActive)}
          onDrop={handleBaseDrop}
          onClick={() => baseInputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200 ${
            baseDragActive
              ? 'border-indigo-500 bg-indigo-50 scale-[1.02]'
              : baseFile
                ? 'border-green-400 bg-green-50'
                : 'border-gray-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/50'
          }`}
        >
          <input
            ref={baseInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleBaseSelect}
            className="hidden"
          />
          <FileSpreadsheet
            className={`h-10 w-10 mb-3 ${
              baseFile ? 'text-green-500' : 'text-gray-400'
            }`}
          />
          <p className="text-sm font-semibold text-gray-700 mb-1">Base Template</p>
          {baseFile ? (
            <p className="text-xs text-green-600 font-medium truncate max-w-full px-2">
              {baseFile.name}
            </p>
          ) : (
            <p className="text-xs text-gray-400 text-center">
              Drop .xlsx or .xls file here or click to browse
            </p>
          )}
        </div>

        {/* Client Payroll Zone */}
        <div
          onDragOver={(e) => handleDrag(e, setClientDragActive, clientDragActive)}
          onDragEnter={(e) => handleDrag(e, setClientDragActive, clientDragActive)}
          onDragLeave={(e) => handleDrag(e, setClientDragActive, clientDragActive)}
          onDrop={handleClientDrop}
          onClick={() => clientInputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200 ${
            clientDragActive
              ? 'border-indigo-500 bg-indigo-50 scale-[1.02]'
              : clientFile
                ? 'border-green-400 bg-green-50'
                : 'border-gray-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/50'
          }`}
        >
          <input
            ref={clientInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf"
            onChange={handleClientSelect}
            className="hidden"
          />
          <FileText
            className={`h-10 w-10 mb-3 ${
              clientFile ? 'text-green-500' : 'text-gray-400'
            }`}
          />
          <p className="text-sm font-semibold text-gray-700 mb-1">Client Payroll File</p>
          {clientFile ? (
            <p className="text-xs text-green-600 font-medium truncate max-w-full px-2">
              {clientFile.name}
            </p>
          ) : (
            <p className="text-xs text-gray-400 text-center">
              Drop .xlsx, .xls, .csv, or .pdf here
            </p>
          )}
        </div>
      </div>

      {/* Client Selector */}
      {clients.length > 0 && (
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Client Profile (optional)
          </label>
          <div className="relative">
            <select
              value={selectedClientId ?? ''}
              onChange={(e) =>
                setSelectedClientId(e.target.value ? Number(e.target.value) : undefined)
              }
              className="w-full appearance-none rounded-lg border border-gray-300 bg-white px-4 py-2.5 pr-10 text-sm text-gray-700 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none transition-all"
            >
              <option value="">No client (default rates)</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — PF {(c.pf_rate * 100).toFixed(0)}% / ESI{' '}
                  {(c.esi_rate * 100).toFixed(2)}%
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          </div>
        </div>
      )}

      {/* Submit Button */}
      <button
        onClick={handleSubmit}
        disabled={!baseFile || !clientFile || loading}
        className={`w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-200 shadow-md ${
          !baseFile || !clientFile || loading
            ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
            : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-lg active:scale-[0.98]'
        }`}
      >
        {loading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            Processing… This may take a minute
          </>
        ) : (
          <>
            <Upload className="h-5 w-5" />
            Upload & Process
          </>
        )}
      </button>
    </div>
  )
}
