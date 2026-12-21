import React, { useState, useEffect } from 'react'
import { RefreshCw, Plug, PlugZap, ChevronDown } from 'lucide-react'
import { GetAvailableAdapters, Connect, Disconnect, GetConnectionStatus } from '../wailsjs/go/main/App'
import { useConnectionStore } from '../store/connection'

const BAUD_RATES = [38400, 115200, 9600, 57600, 19200]

export default function ConnectPage() {
  const { adapters, status, isScanning, isConnecting, error, setAdapters, setStatus, setScanning, setConnecting, setError } = useConnectionStore()
  const [selectedPort, setSelectedPort] = useState('')
  const [baudRate, setBaudRate] = useState(38400)

  async function scan() {
    setScanning(true)
    setError(null)
    try {
      const found = await GetAvailableAdapters()
      setAdapters(found)
      if (found.length > 0 && !selectedPort) {
        setSelectedPort(found[0].port)
      }
    } catch (e: any) {
      setError(e?.message ?? String(e))
    } finally {
      setScanning(false)
    }
  }

  async function connect() {
    if (!selectedPort) return
    setConnecting(true)
    setError(null)
    try {
      await Connect(selectedPort, baudRate)
      const s = await GetConnectionStatus()
      setStatus(s)
    } catch (e: any) {
      setError(e?.message ?? String(e))
    } finally {
      setConnecting(false)
    }
  }

  async function disconnect() {
    try {
      await Disconnect()
      setStatus({ connected: false, port: '', baudRate: 0, protocol: '', firmwareVer: '', vin: '', connectedAt: '' })
    } catch (e: any) {
      setError(e?.message ?? String(e))
    }
  }

  useEffect(() => { scan() }, [])

  return (
    <div className="p-6 max-w-lg mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-white mb-1">Connect Adapter</h1>
        <p className="text-sm text-muted">Select your OBD-II adapter and establish a connection.</p>
      </div>

      {/* Adapter list */}
      <div className="bg-surface-raised rounded-xl border border-surface-overlay p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-300">Available Adapters</span>
          <button
            onClick={scan}
            disabled={isScanning}
            className="flex items-center gap-1.5 text-xs text-accent hover:text-accent-hover disabled:opacity-50 transition-colors"
          >
            <RefreshCw size={12} className={isScanning ? 'animate-spin' : ''} />
            {isScanning ? 'Scanning…' : 'Rescan'}
          </button>
        </div>

        {adapters.length === 0 ? (
          <p className="text-sm text-muted py-4 text-center">
            {isScanning ? 'Scanning for adapters…' : 'No adapters found. Plug in a USB/Bluetooth adapter, or join the WiFi adapter\'s network, then rescan.'}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {adapters.map((a) => (
              <label
                key={a.port}
                className={[
                  'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors',
                  selectedPort === a.port
                    ? 'border-accent bg-accent/10'
                    : 'border-surface-overlay hover:border-gray-600',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name="port"
                  value={a.port}
                  checked={selectedPort === a.port}
                  onChange={() => setSelectedPort(a.port)}
                  className="accent-blue-500"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white font-mono">{a.port}</span>
                    {a.isKnownOBD && (
                      <span className="text-xs px-1.5 py-0.5 bg-green-500/20 text-green-400 rounded border border-green-500/30">
                        OBD
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted truncate">{a.name}</span>
                </div>
                {a.vid && (
                  <span className="text-xs font-mono text-gray-600">{a.vid}:{a.pid}</span>
                )}
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Baud rate (serial adapters only) */}
      {!selectedPort.startsWith('tcp://') && (
      <div className="bg-surface-raised rounded-xl border border-surface-overlay p-4 flex flex-col gap-3">
        <span className="text-sm font-medium text-gray-300">Baud Rate</span>
        <div className="relative">
          <select
            value={baudRate}
            onChange={(e) => setBaudRate(Number(e.target.value))}
            className="w-full bg-surface-elevated border border-surface-overlay rounded-lg px-3 py-2 text-sm text-white appearance-none pr-8 focus:outline-none focus:ring-1 focus:ring-accent"
          >
            {BAUD_RATES.map((r) => (
              <option key={r} value={r}>{r.toLocaleString()} bps</option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
        </div>
        <p className="text-xs text-muted">38400 works for most ELM327 adapters. Try 115200 for newer adapters.</p>
      </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Action button */}
      {status.connected ? (
        <div className="flex flex-col gap-3">
          <div className="bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3 text-sm text-green-400 flex items-center gap-2">
            <PlugZap size={16} />
            Connected to {status.port} — {status.protocol}
          </div>
          <button
            onClick={disconnect}
            className="w-full py-2.5 rounded-lg border border-red-500/50 text-red-400 hover:bg-red-500/10 transition-colors text-sm font-medium"
          >
            Disconnect
          </button>
        </div>
      ) : (
        <button
          onClick={connect}
          disabled={!selectedPort || isConnecting}
          className="w-full py-2.5 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
        >
          <Plug size={16} />
          {isConnecting ? 'Connecting…' : 'Connect'}
        </button>
      )}
    </div>
  )
}
