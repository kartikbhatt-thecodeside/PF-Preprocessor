import { ReactNode, useEffect, useState, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FileSpreadsheet, Home, Settings, Sparkles, Cpu, Languages } from 'lucide-react'
import { getSystemSettings } from '../api/client'
import { SystemSettingsInfo } from '../types'
import { useLanguage } from '../i18n/translations'
import { useUnsavedChanges } from '../context/UnsavedChangesContext'

interface LayoutProps {
  children: ReactNode
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation()
  const [sysInfo, setSysInfo] = useState<SystemSettingsInfo | null>(null)
  const { lang, setLang, t } = useLanguage()
  const { confirmNavigationIfDirty } = useUnsavedChanges()

  useEffect(() => {
    const refresh = () => {
      getSystemSettings()
        .then(setSysInfo)
        .catch(() => {})
    }
    refresh()
    window.addEventListener('system-settings-updated', refresh)
    return () => window.removeEventListener('system-settings-updated', refresh)
  }, [])

  const guardNav = (e: MouseEvent, targetPath: string) => {
    if (location.pathname === targetPath) return
    const ok = confirmNavigationIfDirty(
      t(
        'You have unsaved changes in this payroll review. Leave without saving?',
        'આ પગાર સમીક્ષામાં સાચવ્યા વગરના ફેરફારો છે. સાચવ્યા વિના બહાર જવું છે?'
      )
    )
    if (!ok) {
      e.preventDefault()
    }
  }

  const navLinks = [
    { to: '/', label: t('Home', 'હોમ'), icon: Home },
    { to: '/settings', label: t('Settings', 'સેટિંગ્સ'), icon: Settings },
  ]

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="bg-indigo-900 text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-3">
            {/* Logo / Title */}
            <Link
              to="/"
              onClick={(e) => guardNav(e, '/')}
              className="flex items-center gap-3 hover:opacity-90 transition-opacity shrink-0"
            >
              <div className="bg-indigo-700 p-2 rounded-lg">
                <FileSpreadsheet className="h-6 w-6 text-indigo-100" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight leading-tight">
                  {t('Payroll & PF Challan', 'પગાર અને PF ચલણ')}
                </h1>
                <p className="text-xs text-indigo-200 leading-tight">
                  {t('Excel Verification Tool', 'પગાર અને Excel તૈયારી ટૂલ')}
                </p>
              </div>
            </Link>

            {/* Controls: Language, Engine Status, Nav */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Language Selector (EN / GU) */}
              <div
                className="inline-flex items-center bg-indigo-950/60 border border-indigo-700 rounded-lg p-0.5 text-xs font-semibold"
                role="group"
                aria-label={t('Language selection', 'ભાષા પસંદગી')}
              >
                <Languages className="h-3.5 w-3.5 text-indigo-300 mx-1.5 hidden sm:block" />
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    lang === 'en'
                      ? 'bg-white text-indigo-900 shadow-xs'
                      : 'text-indigo-200 hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('gu')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    lang === 'gu'
                      ? 'bg-white text-indigo-900 shadow-xs'
                      : 'text-indigo-200 hover:text-white'
                  }`}
                >
                  ગુજરાતી
                </button>
              </div>

              {sysInfo && (
                <Link
                  to="/settings"
                  onClick={(e) => guardNav(e, '/settings')}
                  title={
                    sysInfo.ai_configured
                      ? t(
                          `Gemini AI active (${sysInfo.masked_api_key || 'configured'}). Click to manage.`,
                          `Gemini AI ચાલુ છે (${sysInfo.masked_api_key || 'સેટ કરેલ'}). સેટિંગ્સ ખોલવા ક્લિક કરો.`
                        )
                      : t(
                          'Running standard offline rule engine (no Gemini key). Click to configure.',
                          'નિયમિત ઓફલાઇન નિયમો ચાલુ છે. સેટિંગ્સ ખોલવા ક્લિક કરો.'
                        )
                  }
                  className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    sysInfo.ai_configured
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100 hover:bg-emerald-500/30'
                      : 'bg-indigo-800/80 border-indigo-600 text-indigo-100 hover:bg-indigo-700'
                  }`}
                >
                  {sysInfo.ai_configured ? (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                      <span>{t('AI Audit: ON', 'AI ચકાસણી: ચાલુ')}</span>
                    </>
                  ) : (
                    <>
                      <Cpu className="h-3.5 w-3.5 text-indigo-200" />
                      <span>{t('Standard Rules', 'નિયમ આધારિત')}</span>
                    </>
                  )}
                </Link>
              )}

              <nav className="flex items-center gap-1">
                {navLinks.map((link) => {
                  const isActive =
                    link.to === '/'
                      ? location.pathname === '/'
                      : location.pathname.startsWith(link.to)
                  const Icon = link.icon

                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      onClick={(e) => guardNav(e, link.to)}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-indigo-700 text-white shadow-inner'
                          : 'text-indigo-100 hover:bg-indigo-800 hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {link.label}
                    </Link>
                  )
                })}
              </nav>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <p className="text-center text-xs text-slate-400">
            v1.0.0 • {t('Office Local Network Tool • Deterministic EPFO / ESIC Rules', 'ઓફિસ લોકલ નેટવર્ક ટૂલ • EPFO / ESIC નિયમ આધારિત')}
          </p>
        </div>
      </footer>
    </div>
  )
}
