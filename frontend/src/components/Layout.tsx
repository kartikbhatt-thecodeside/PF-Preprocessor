import { ReactNode, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FileSpreadsheet, Home, Settings, Sparkles, Cpu } from 'lucide-react'
import { getSystemSettings } from '../api/client'
import { SystemSettingsInfo } from '../types'

interface LayoutProps {
  children: ReactNode
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation()
  const [sysInfo, setSysInfo] = useState<SystemSettingsInfo | null>(null)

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

  const navLinks = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Top Navbar */}
      <header className="bg-indigo-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo / Title */}
            <Link to="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
              <div className="bg-indigo-700 p-2 rounded-lg">
                <FileSpreadsheet className="h-6 w-6 text-indigo-100" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight leading-tight">
                  Payroll & PF Challan
                </h1>
                <p className="text-xs text-indigo-300 leading-tight">Pre-Processor</p>
              </div>
            </Link>

            {/* Nav Links & Live Engine Mode Badge */}
            <div className="flex items-center gap-3">
              {sysInfo && (
                <Link
                  to="/settings"
                  title={
                    sysInfo.ai_configured
                      ? `Gemini AI active (${sysInfo.masked_api_key || 'configured'}). Click to manage.`
                      : 'Running offline rule engine (no Gemini key). Click to configure.'
                  }
                  className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    sysInfo.ai_configured
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100 hover:bg-emerald-500/30'
                      : 'bg-indigo-800/80 border-indigo-600 text-indigo-200 hover:bg-indigo-700'
                  }`}
                >
                  {sysInfo.ai_configured ? (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Gemini AI: ON</span>
                    </>
                  ) : (
                    <>
                      <Cpu className="h-3.5 w-3.5 text-indigo-300" />
                      <span>Offline Engine</span>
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
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
                      isActive
                        ? 'bg-indigo-700 text-white shadow-inner'
                        : 'text-indigo-200 hover:bg-indigo-800 hover:text-white'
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
      <footer className="border-t border-gray-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <p className="text-center text-xs text-gray-400">
            v1.0.0 • Local Network Tool
          </p>
        </div>
      </footer>
    </div>
  )
}
