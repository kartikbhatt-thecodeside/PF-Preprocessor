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
  Circle,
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
      {/* Two Upload Boxes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Slot 1: Base Template */}
        <div
          onDragOver={(e) => handleDrag(e, setBaseDragActive)}
          onDragEnter={(e) => handleDrag(e, setBaseDragActive)}
          onDragLeave={(e) => handleDrag(e, setBaseDragActive)}
          onDrop={handleBaseDrop}
          className={`flex flex-col justify-between p-6 border-2 rounded-2xl transition-all ${
            baseDragActive
              ? 'border-indigo-500 bg-indigo-50 border-dashed'
              : baseFile
                ? 'border-emerald-300 bg-emerald-50/40'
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

          <div>
            <div className="flex items-start justify-between gap-2 mb-3">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                {t('File 1 (Required)', 'ફાઇલ ૧ (જરૂરી)')}
              </span>
              {baseFile ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t('Uploaded', 'અપલોડ થયેલ')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                  <Circle className="h-3 w-3" />
                  {t('Waiting for file', 'ફાઇલ બાકી')}
                </span>
              )}
            </div>

            <h2 className="text-lg font-bold text-slate-900 mb-1">
              {t('Base Software Template', 'બેઝ સોફ્ટવેર ટેમ્પલેટ')}
            </h2>
            <p className="text-sm text-slate-600 mb-4 leading-snug">
              {t(
                'Exported attendance & master sheet from your software (output file will match this format).',
                'તમારા પગાર સોફ્ટવેરમાંથી મળેલી બેઝ શીટ (ફાઇનલ આઉટપુટ આ જ ફોર્મેટમાં બનશે).'
              )}
            </p>
          </div>

          {baseFile ? (
            <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="h-7 w-7 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate" title={baseFile.name}>
                    {baseFile.name}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded font-semibold text-slate-700">
                      {getFileExt(baseFile.name)}
                    </span>
                    <span>{formatFileSize(baseFile.size)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => baseInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t('Replace File', 'ફાઇલ બદલો')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={removeBaseFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition-colors disabled:opacity-50"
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
              className="w-full py-6 px-4 rounded-xl bg-slate-50 hover:bg-indigo-50/70 border border-slate-200 hover:border-indigo-300 flex flex-col items-center justify-center text-center transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-9 w-9 text-indigo-500 mb-2" />
              <span className="text-sm font-semibold text-indigo-700">
                {t('Click to Choose Base File', 'બેઝ ફાઇલ પસંદ કરવા ક્લિક કરો')}
              </span>
              <span className="text-xs text-slate-500 mt-1">
                {t('Supports .xlsx or .xls (or drag & drop here)', 'ફક્ત .xlsx અથવા .xls ફાઇલ (અહીં ડ્રોપ પણ કરી શકો)')}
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
          className={`flex flex-col justify-between p-6 border-2 rounded-2xl transition-all ${
            clientDragActive
              ? 'border-indigo-500 bg-indigo-50 border-dashed'
              : clientFile
                ? 'border-emerald-300 bg-emerald-50/40'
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

          <div>
            <div className="flex items-start justify-between gap-2 mb-3">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                {t('File 2 (Required)', 'ફાઇલ ૨ (જરૂરી)')}
              </span>
              {clientFile ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t('Uploaded', 'અપલોડ થયેલ')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                  <Circle className="h-3 w-3" />
                  {t('Waiting for file', 'ફાઇલ બાકી')}
                </span>
              )}
            </div>

            <h2 className="text-lg font-bold text-slate-900 mb-1">
              {t('Client Monthly Payroll File', 'ક્લાયન્ટની માસિક પગાર ફાઇલ')}
            </h2>
            <p className="text-sm text-slate-600 mb-4 leading-snug">
              {t(
                'Monthly salary, pay days, PF Wage & ESIC Wage register sent by the client.',
                'ક્લાયન્ટ તરફથી મળેલી મહિનાની પગાર, દિવસ, PF Wage અને ESIC શીટ.'
              )}
            </p>
          </div>

          {clientFile ? (
            <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-start gap-3">
                <FileText className="h-7 w-7 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate" title={clientFile.name}>
                    {clientFile.name}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded font-semibold text-slate-700">
                      {getFileExt(clientFile.name)}
                    </span>
                    <span>{formatFileSize(clientFile.size)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => clientInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t('Replace File', 'ફાઇલ બદલો')}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={removeClientFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition-colors disabled:opacity-50"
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
              className="w-full py-6 px-4 rounded-xl bg-slate-50 hover:bg-indigo-50/70 border border-slate-200 hover:border-indigo-300 flex flex-col items-center justify-center text-center transition-colors cursor-pointer"
            >
              <FileText className="h-9 w-9 text-indigo-500 mb-2" />
              <span className="text-sm font-semibold text-indigo-700">
                {t('Click to Choose Client File', 'ક્લાયન્ટ ફાઇલ પસંદ કરવા ક્લિક કરો')}
              </span>
              <span className="text-xs text-slate-500 mt-1">
                {t('Supports .xlsx, .xls, .csv, or .pdf', '.xlsx, .xls, .csv અથવા .pdf ફાઇલ માન્ય છે')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Client Selector */}
      {clients.length > 0 ? (
        <div className="mb-6 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-sm font-semibold text-slate-800">
              {t('Client PF / ESI Rate Profile (Optional)', 'ક્લાયન્ટ PF / ESI દર (વૈકલ્પિક)')}
            </label>
            <Link to="/settings" className="text-xs font-semibold text-indigo-600 hover:underline">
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
        <div className="mb-6 text-xs text-slate-500 flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-2.5">
          <span>
            {t('Using standard statutory rates (PF 12% / ESI 0.75%).', 'નિયમિત સરકારી દર (PF 12% / ESI 0.75%) લાગુ થશે.')}
          </span>
          <Link to="/settings" className="font-semibold text-indigo-600 hover:underline">
            {t('Add client rates in Settings', 'સેટિંગ્સમાં કંપની દર ઉમેરો')}
          </Link>
        </div>
      )}

      {/* Upload Readiness Confirmation Banner */}
      <div
        className={`mb-5 px-4 py-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-sm ${
          bothUploaded
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-slate-100 border-slate-200 text-slate-700'
        }`}
      >
        <div className="flex items-center gap-2.5 font-medium">
          {bothUploaded ? (
            <>
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>
                {t(
                  'Both required files are uploaded and ready to match.',
                  'બંને જરૂરી ફાઇલો અપલોડ થઈ ગઈ છે. હવે મેચિંગ શરૂ કરવા તૈયાર છે.'
                )}
              </span>
            </>
          ) : (
            <>
              <AlertCircle className="h-5 w-5 text-slate-500 shrink-0" />
              <span>
                {!baseFile && !clientFile
                  ? t('Please upload both files above to continue.', 'આગળ વધવા માટે ઉપરની બંને ફાઇલો અપલોડ કરો.')
                  : !baseFile
                    ? t('Almost ready — upload the Base Software Template (File 1).', 'લગભગ તૈયાર — હવે બેઝ સોફ્ટવેર ટેમ્પલેટ (ફાઇલ ૧) અપલોડ કરો.')
                    : t('Almost ready — upload the Client Monthly Payroll File (File 2).', 'લગભગ તૈયાર — હવે ક્લાયન્ટની માસિક પગાર ફાઇલ (ફાઇલ ૨) અપલોડ કરો.')}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className={baseFile ? 'text-emerald-700' : 'text-slate-500'}>
            {baseFile ? '✓' : '○'} {t('Base Template', 'બેઝ ફાઇલ')}
          </span>
          <span className={clientFile ? 'text-emerald-700' : 'text-slate-500'}>
            {clientFile ? '✓' : '○'} {t('Client File', 'ક્લાયન્ટ ફાઇલ')}
          </span>
        </div>
      </div>

      {/* Actionable Error Alert */}
      {hasSubmitError && (
        <div className="mb-5 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-sm text-rose-800">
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
