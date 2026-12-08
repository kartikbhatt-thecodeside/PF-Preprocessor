import { useState, useRef, useEffect, type DragEvent, type ChangeEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  FileSpreadsheet,
  FileText,
  Upload,
  Loader2,
  ChevronDown,
  CheckCircle2,
  RefreshCw,
  Trash2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { uploadFiles, processSession, getClients } from '../api/client'
import { ClientConfig } from '../types'
import { useLanguage } from '../i18n/translations'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function getFileExt(name: string): string {
  return (name.split('.').pop() || '').toUpperCase()
}

export default function FileUpload() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const baseInputRef = useRef<HTMLInputElement>(null)
  const clientInputRef = useRef<HTMLInputElement>(null)
  const submittingRef = useRef(false)

  const [baseFile, setBaseFile] = useState<File | null>(null)
  const [clientFile, setClientFile] = useState<File | null>(null)
  const [clients, setClients] = useState<ClientConfig[]>([])
  const [selectedClientId, setSelectedClientId] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [progressStage, setProgressStage] = useState<'idle' | 'uploading' | 'processing'>('idle')
  const [submitErrorDetail, setSubmitErrorDetail] = useState<string | null>(null)
  const [hasSubmitError, setHasSubmitError] = useState(false)
  const [baseDragActive, setBaseDragActive] = useState(false)
  const [clientDragActive, setClientDragActive] = useState(false)

  useEffect(() => {
    getClients()
      .then(setClients)
      .catch(() => {
        // Clients list is optional
      })
  }, [])

  const handleDrag = (
    e: DragEvent<HTMLDivElement>,
    setActive: (v: boolean) => void
  ) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragover' || e.type === 'dragenter') {
      setActive(true)
    } else if (e.type === 'dragleave') {
      setActive(false)
    }
  }

  const validateBaseFile = (file: File): boolean => {
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (ext === 'xlsx' || ext === 'xls') return true
    toast.error(
      t(
        'Wrong file type for Base Software Template. Please choose an .xlsx or .xls Excel file.',
        'બેઝ સોફ્ટવેર ટેમ્પલેટ માટે ફક્ત .xlsx અથવા .xls ફાઇલ પસંદ કરો.'
      )
    )
    return false
  }

  const validateClientFile = (file: File): boolean => {
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (['xlsx', 'xls', 'csv', 'pdf'].includes(ext || '')) return true
    toast.error(
      t(
        'Wrong file type for Client Payroll Sheet. Please choose .xlsx, .xls, .csv, or .pdf.',
        'ક્લાયન્ટ પગાર ફાઇલ માટે ફક્ત .xlsx, .xls, .csv અથવા .pdf પસંદ કરો.'
      )
    )
    return false
  }

  const handleBaseDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setBaseDragActive(false)
    const file = e.dataTransfer.files?.[0]
    if (file && validateBaseFile(file)) {
      setBaseFile(file)
      setHasSubmitError(false)
      setSubmitErrorDetail(null)
    }
  }

  const handleClientDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setClientDragActive(false)
    const file = e.dataTransfer.files?.[0]
    if (file && validateClientFile(file)) {
      setClientFile(file)
      setHasSubmitError(false)
      setSubmitErrorDetail(null)
    }
  }

  const handleBaseSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && validateBaseFile(file)) {
      setBaseFile(file)
      setHasSubmitError(false)
      setSubmitErrorDetail(null)
    }
    e.target.value = ''
  }

  const handleClientSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && validateClientFile(file)) {
      setClientFile(file)
      setHasSubmitError(false)
      setSubmitErrorDetail(null)
    }
    e.target.value = ''
  }

  const removeBaseFile = () => {
    setBaseFile(null)
    if (baseInputRef.current) baseInputRef.current.value = ''
  }

  const removeClientFile = () => {
    setClientFile(null)
    if (clientInputRef.current) clientInputRef.current.value = ''
  }

  const handleSubmit = async () => {
    if (!baseFile || !clientFile || loading || submittingRef.current) return
    submittingRef.current = true
    setLoading(true)
    setHasSubmitError(false)
    setSubmitErrorDetail(null)
    setProgressStage('uploading')

    try {
      const sessionId = await uploadFiles(baseFile, clientFile, selectedClientId)
      setProgressStage('processing')
      const summary = await processSession(sessionId)
      toast.success(
        t('Employees matched! Opening review table…', 'કર્મચારીઓ મેચ થઈ ગયા! સમીક્ષા ટેબલ ખુલે છે…')
      )
      navigate(`/process/${sessionId}`, { state: { preloadedSummary: summary } })
    } catch (err: any) {
      const detail = err?.response?.data?.detail || null
      setHasSubmitError(true)
      setSubmitErrorDetail(detail)
      toast.error(
        detail ||
          t(
            'Could not process these files. Check that both Excel/PDF files open properly and are not password-protected.',
            'આ ફાઇલો પ્રોસેસ થઈ શકી નથી. બંને Excel/PDF ફાઇલો બરાબર ખૂલે છે અને પાસવર્ડ-લોક નથી તે ચકાસો.'
          )
      )
    } finally {
      submittingRef.current = false
      setLoading(false)
      setProgressStage('idle')
    }
  }

  const bothUploaded = Boolean(baseFile && clientFile)

  return (
    <div className="w-full max-w-4xl mx-auto">
      {/* Two Upload Boxes (flat single container, no nested cards or extra pills) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
        {/* Slot 1: Base Template */}
        <div
          onDragOver={(e) => handleDrag(e, setBaseDragActive)}
          onDragEnter={(e) => handleDrag(e, setBaseDragActive)}
          onDragLeave={(e) => handleDrag(e, setBaseDragActive)}
          onDrop={handleBaseDrop}
          className={`flex flex-col justify-between p-5 border rounded-xl transition-colors ${
            baseDragActive
              ? 'border-indigo-500 bg-indigo-50 border-dashed'
              : baseFile
                ? 'border-emerald-300 bg-emerald-50/30'
                : 'border-dashed border-slate-300 bg-white hover:border-indigo-400'
          }`}
        >
          <input
            ref={baseInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleBaseSelect}
            className="hidden"
          />

          <div className="mb-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-base font-bold text-slate-900">
                {t('1. Base Software Template', '૧. બેઝ સોફ્ટવેર ટેમ્પલેટ')}
              </h2>
              {baseFile && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  {t('Uploaded', 'અપલોડ')}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t(
                'Exported attendance & master sheet from your software (final Excel uses this format).',
                'તમારા પગાર સોફ્ટવેરમાંથી મળેલી બેઝ શીટ (ફાઇનલ આઉટપુટ આ જ ફોર્મેટમાં બનશે).'
              )}
            </p>
          </div>

          {baseFile ? (
            <div className="pt-3 border-t border-emerald-200/70">
              <div className="flex items-start gap-2.5">
                <FileSpreadsheet className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate" title={baseFile.name}>
                    {baseFile.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {getFileExt(baseFile.name)} &bull; {formatFileSize(baseFile.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 mt-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => baseInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t('Replace File', 'ફાઇલ બદલો')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={removeBaseFile}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('Remove', 'દૂર કરો')}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => baseInputRef.current?.click()}
              className="w-full py-5 px-4 rounded-lg bg-slate-50 hover:bg-indigo-50/70 flex flex-col items-center justify-center text-center transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-8 w-8 text-indigo-600 mb-1.5" />
              <span className="text-sm font-semibold text-indigo-700">
                {t('Choose Base File (.xlsx / .xls)', 'બેઝ ફાઇલ પસંદ કરો (.xlsx / .xls)')}
              </span>
              <span className="text-xs text-slate-500 mt-0.5">
                {t('or drag and drop here', 'અથવા અહીં ડ્રોપ કરો')}
              </span>
            </button>
          )}
        </div>

        {/* Slot 2: Client Payroll File */}
        <div
          onDragOver={(e) => handleDrag(e, setClientDragActive)}
          onDragEnter={(e) => handleDrag(e, setClientDragActive)}
          onDragLeave={(e) => handleDrag(e, setClientDragActive)}
          onDrop={handleClientDrop}
          className={`flex flex-col justify-between p-5 border rounded-xl transition-colors ${
            clientDragActive
              ? 'border-indigo-500 bg-indigo-50 border-dashed'
              : clientFile
                ? 'border-emerald-300 bg-emerald-50/30'
                : 'border-dashed border-slate-300 bg-white hover:border-indigo-400'
          }`}
        >
          <input
            ref={clientInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf"
            onChange={handleClientSelect}
            className="hidden"
          />

          <div className="mb-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-base font-bold text-slate-900">
                {t('2. Client Monthly Payroll File', '૨. ક્લાયન્ટની માસિક પગાર ફાઇલ')}
              </h2>
              {clientFile && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  {t('Uploaded', 'અપલોડ')}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t(
                'Monthly salary, pay days, PF Wage & ESIC Wage register received from the client.',
                'ક્લાયન્ટ તરફથી મળેલી મહિનાની પગાર, દિવસ, PF Wage અને ESIC શીટ.'
              )}
            </p>
          </div>

          {clientFile ? (
            <div className="pt-3 border-t border-emerald-200/70">
              <div className="flex items-start gap-2.5">
                <FileText className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate" title={clientFile.name}>
                    {clientFile.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {getFileExt(clientFile.name)} &bull; {formatFileSize(clientFile.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 mt-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => clientInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t('Replace File', 'ફાઇલ બદલો')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={removeClientFile}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700 hover:underline disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('Remove', 'દૂર કરો')}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => clientInputRef.current?.click()}
              className="w-full py-5 px-4 rounded-lg bg-slate-50 hover:bg-indigo-50/70 flex flex-col items-center justify-center text-center transition-colors cursor-pointer"
            >
              <FileText className="h-8 w-8 text-indigo-600 mb-1.5" />
              <span className="text-sm font-semibold text-indigo-700">
                {t('Choose Client File (.xlsx / .csv / .pdf)', 'ક્લાયન્ટ ફાઇલ પસંદ કરો (.xlsx / .csv / .pdf)')}
              </span>
              <span className="text-xs text-slate-500 mt-0.5">
                {t('or drag and drop here', 'અથવા અહીં ડ્રોપ કરો')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Client Selector (clean compact row) */}
      {clients.length > 0 ? (
        <div className="mb-5 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-sm font-semibold text-slate-800">
              {t('Client PF / ESI Rate Profile (Optional)', 'ક્લાયન્ટ PF / ESI દર (વૈકલ્પિક)')}
            </label>
            <Link to="/settings" className="text-xs font-medium text-indigo-600 hover:underline">
              {t('Manage client rates', 'દર સેટિંગ્સ')}
            </Link>
          </div>
          <div className="relative">
            <select
              value={selectedClientId ?? ''}
              disabled={loading}
              onChange={(e) =>
                setSelectedClientId(e.target.value ? Number(e.target.value) : undefined)
              }
              className="w-full appearance-none rounded-lg border border-slate-300 bg-white px-4 py-2.5 pr-10 text-sm text-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none disabled:bg-slate-50"
            >
              <option value="">
                {t('Standard Statutory Rates (PF 12% / ESI 0.75%)', 'નિયમિત સરકારી દર (PF 12% / ESI 0.75%)')}
              </option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — PF {(c.pf_rate * 100).toFixed(0)}% / ESI{' '}
                  {(c.esi_rate * 100).toFixed(2)}%
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          </div>
        </div>
      ) : (
        <div className="mb-5 text-xs text-slate-500 flex items-center justify-between px-1">
          <span>
            {t('Using standard statutory rates (PF 12% / ESI 0.75%).', 'નિયમિત સરકારી દર (PF 12% / ESI 0.75%) લાગુ થશે.')}
          </span>
          <Link to="/settings" className="font-medium text-indigo-600 hover:underline">
            {t('Add client rates in Settings', 'સેટિંગ્સમાં કંપની દર ઉમેરો')}
          </Link>
        </div>
      )}

      {/* Quiet 1-Line Readiness Prompt (replaces boxed checklist banner) */}
      <div
        className={`mb-3 flex items-center justify-center gap-2 text-sm font-medium ${
          bothUploaded ? 'text-emerald-700' : 'text-slate-600'
        }`}
      >
        {bothUploaded ? (
          <>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              {t(
                'Both required files uploaded — ready to match employees.',
                'બંને જરૂરી ફાઇલો અપલોડ થઈ ગઈ છે — હવે મેચિંગ શરૂ કરવા તૈયાર છે.'
              )}
            </span>
          </>
        ) : (
          <span>
            {!baseFile && !clientFile
              ? t('Upload both files above to continue.', 'આગળ વધવા માટે ઉપરની બંને ફાઇલો અપલોડ કરો.')
              : !baseFile
                ? t('Now upload File 1: Base Software Template.', 'હવે ફાઇલ ૧ (બેઝ સોફ્ટવેર ટેમ્પલેટ) અપલોડ કરો.')
                : t('Now upload File 2: Client Monthly Payroll File.', 'હવે ફાઇલ ૨ (ક્લાયન્ટ પગાર ફાઇલ) અપલોડ કરો.')}
          </span>
        )}
      </div>

      {/* Actionable Error Alert */}
      {hasSubmitError && (
        <div className="mb-4 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">{t('Unable to start processing', 'પ્રોસેસિંગ શરૂ થઈ શક્યું નહીં')}</p>
            <p className="mt-0.5 text-rose-700">
              {submitErrorDetail ||
                t(
                  'Check that both files open normally in Excel/PDF and are not password-protected, then click Retry below.',
                  'બંને ફાઇલો બરાબર ખૂલે છે અને પાસવર્ડ-લોક નથી તે ચકાસી ફરી પ્રયાસ કરો.'
                )}
            </p>
          </div>
        </div>
      )}

      {/* Single Primary CTA */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!bothUploaded || loading}
        className={`w-full h-12 flex items-center justify-center gap-2.5 px-6 rounded-xl text-base font-bold transition-all shadow-sm ${
          !bothUploaded || loading
            ? 'bg-slate-200 text-slate-500 cursor-not-allowed shadow-none'
            : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-md cursor-pointer'
        }`}
      >
        {loading ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            {progressStage === 'uploading'
              ? t('Step 1 of 2: Uploading files to server…', 'પગલું ૧/૨: ફાઇલો સર્વર પર અપલોડ થઈ રહી છે…')
              : t('Step 2 of 2: Matching employees & verifying wages…', 'પગલું ૨/૨: કર્મચારીઓ મેચ અને પગાર ચકાસણી થઈ રહી છે…')}
          </>
        ) : (
          <>
            <Upload className="h-5 w-5" />
            {t('Match Employees & Verify Wages', 'કર્મચારીઓ મેચ કરો અને પગાર તપાસો')}
          </>
        )}
      </button>

      <p className="mt-3 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
        <span>
          {t(
            'Your original Excel and PDF files are never altered. A fresh verified Excel is downloaded at the end.',
            'તમારી મૂળ Excel કે PDF ફાઇલમાં કોઈ ફેરફાર થશે નહીં — અંતે નવી ચકાસાયેલી Excel બનશે.'
          )}
        </span>
      </p>
    </div>
  )
}
