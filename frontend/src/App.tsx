import React, { useState } from 'react'
import Sidebar, { Page } from './components/Sidebar'
import ConnectionBar from './components/ConnectionBar'
import ConnectPage from './pages/ConnectPage'
import DashboardPage from './pages/DashboardPage'
import DiagnosticsPage from './pages/DiagnosticsPage'
import { useConnectionStore } from './store/connection'

export default function App() {
  const [page, setPage] = useState<Page>('connect')
  const { status } = useConnectionStore()

  function renderPage() {
    switch (page) {
      case 'connect':
        return <ConnectPage />
      case 'dashboard':
        return <DashboardPage />
      case 'diagnostics':
        return <DiagnosticsPage />
      default:
        return <ConnectPage />
    }
  }

  return (
    <div className="h-screen flex flex-col bg-surface text-gray-100 overflow-hidden">
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          current={page}
          onNavigate={setPage}
          connected={status.connected}
        />
        <main className="flex-1 overflow-y-auto">
          {renderPage()}
        </main>
      </div>
      <ConnectionBar />
    </div>
  )
}
