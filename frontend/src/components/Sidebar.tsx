import React from 'react'
import { Plug, LayoutDashboard, AlertTriangle, Wrench } from 'lucide-react'

export type Page = 'connect' | 'dashboard' | 'diagnostics'

interface SidebarProps {
  current: Page
  onNavigate: (page: Page) => void
  connected: boolean
}

const navItems: { id: Page; label: string; Icon: typeof Plug }[] = [
  { id: 'connect', label: 'Connect', Icon: Plug },
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'diagnostics', label: 'Diagnostics', Icon: AlertTriangle },
]

export default function Sidebar({ current, onNavigate, connected }: SidebarProps) {
  return (
    <aside className="w-16 lg:w-48 bg-surface-raised border-r border-surface-overlay flex flex-col py-4 gap-1 select-none shrink-0">
      {/* Logo */}
      <div className="px-3 mb-4 flex items-center gap-2">
        <Wrench size={20} className="text-accent shrink-0" />
        <span className="hidden lg:block font-bold text-white tracking-tight">CarDiag</span>
      </div>

      {navItems.map(({ id, label, Icon }) => {
        const active = current === id
        const disabled = !connected && id !== 'connect'
        return (
          <button
            key={id}
            onClick={() => !disabled && onNavigate(id)}
            disabled={disabled}
            className={[
              'flex items-center gap-3 px-3 py-2 rounded-lg mx-2 transition-colors text-sm font-medium',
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
        <div className="flex items-center gap-2 text-xs text-muted">
          <div className={`w-2 h-2 rounded-full ${connected ? 'bg-success' : 'bg-gray-600'}`} />
          <span className="hidden lg:block">{connected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </div>
    </aside>
  )
}
