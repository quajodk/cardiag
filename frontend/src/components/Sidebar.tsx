import React from 'react'
import { Plug, LayoutDashboard, AlertTriangle, Wrench, Car } from 'lucide-react'

export type Page = 'connect' | 'dashboard' | 'diagnostics' | 'faultmap'

interface SidebarProps {
  current: Page
  onNavigate: (page: Page) => void
  connected: boolean
}

// `offline` pages work without a connection to the car.
const navItems: { id: Page; label: string; Icon: typeof Plug; offline?: boolean }[] = [
  { id: 'connect', label: 'Connect', Icon: Plug, offline: true },
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'diagnostics', label: 'Diagnostics', Icon: AlertTriangle },
  { id: 'faultmap', label: 'Fault Map', Icon: Car, offline: true },
]

// On macOS the window has no title bar, so its close, minimise and full-screen
// buttons are drawn over the sidebar's top-left corner (about 80 x 34 px).
// Leave them a clear row, and keep the collapsed sidebar wide enough for them.
const isMac = /Mac/.test(navigator.userAgent)

export default function Sidebar({ current, onNavigate, connected }: SidebarProps) {
  return (
    <aside
      className={[
        'lg:w-48 bg-surface-raised border-r border-surface-overlay flex flex-col pb-4 gap-1 select-none shrink-0',
        isMac ? 'w-[88px] pt-14' : 'w-16 pt-4',
      ].join(' ')}
    >
      {/* Logo */}
      <div className="px-3 mb-4 flex items-center justify-center lg:justify-start gap-2">
        <Wrench size={20} className="text-accent shrink-0" />
        <span className="hidden lg:block font-bold text-white tracking-tight">CarDiag</span>
      </div>

      {navItems.map(({ id, label, Icon, offline }) => {
        const active = current === id
        const disabled = !connected && !offline
        return (
          <button
            key={id}
            onClick={() => !disabled && onNavigate(id)}
            disabled={disabled}
            className={[
              'flex items-center justify-center lg:justify-start gap-3 px-3 py-2 rounded-lg mx-2 transition-colors text-sm font-medium',
              active
                ? 'bg-accent text-white'
                : disabled
                  ? 'text-muted cursor-not-allowed opacity-40'
                  : 'text-gray-400 hover:bg-surface-elevated hover:text-white',
            ].join(' ')}
          >
            <Icon size={18} className="shrink-0" />
            <span className="hidden lg:block">{label}</span>
          </button>
        )
      })}

      <div className="mt-auto px-3">
        <div className="flex items-center justify-center lg:justify-start gap-2 text-xs text-muted">
          <div className={`w-2 h-2 rounded-full ${connected ? 'bg-success' : 'bg-gray-600'}`} />
          <span className="hidden lg:block">{connected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </div>
    </aside>
  )
}
