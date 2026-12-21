import React from 'react'
import { ScanLine, Trash2, AlertCircle, CheckCircle2, Car } from 'lucide-react'
import { ReadDTCs, ClearDTCs, ReadFreezeFrame } from '../wailsjs/go/main/App'
import { useDTCStore, DTC } from '../store/dtc'
import DTCCard from '../components/DTCCard'
import FreezeFrameCard from '../components/FreezeFrameCard'

export default function DiagnosticsPage({ onShowFaultMap }: { onShowFaultMap?: () => void }) {
  const {
    dtcs, isScanning, isClearing, error, lastScanTime, setDTCs, setScanning, setClearing, setError, setLastScanTime,
    freezeFrame, isReadingFreeze, freezeError, setFreezeFrame, setReadingFreeze, setFreezeError,
  } = useDTCStore()
  const busy = isScanning || isReadingFreeze || isClearing

  async function readFreezeFrame() {
    setReadingFreeze(true)
    setFreezeError(null)
    try {
      setFreezeFrame(await ReadFreezeFrame())
    } catch (e: any) {
      setFreezeFrame(null)
      setFreezeError(e?.message ?? String(e))
    } finally {
      setReadingFreeze(false)
    }
  }

  async function scan() {
    setScanning(true)
    setError(null)
    let found: DTC[] = []
    try {
      found = await ReadDTCs()
      setDTCs(found)
      setLastScanTime(Date.now())
    } catch (e: any) {
      setError(e?.message ?? String(e))
    } finally {
      setScanning(false)
    }
    // The freeze frame only exists alongside a fault code.
    if (found.length > 0) {
      await readFreezeFrame()
    } else {
      setFreezeFrame(null)
      setFreezeError(null)
    }
  }

  async function clearAll() {
    if (!window.confirm('Clear all stored DTCs from the ECU? This cannot be undone.')) return
    setClearing(true)
    setError(null)
    try {
      await ClearDTCs()
      setDTCs([])
      setFreezeFrame(null) // mode 04 erases the freeze frame too
      setFreezeError(null)
      setLastScanTime(Date.now())
    } catch (e: any) {
      setError(e?.message ?? String(e))
    } finally {
      setClearing(false)
    }
  }

  const stored = dtcs.filter((d) => d.status === 'stored')
  const pending = dtcs.filter((d) => d.status === 'pending')
  const permanent = dtcs.filter((d) => d.status === 'permanent')

  return (
    <div className="p-6 flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Diagnostics</h1>
          <p className="text-sm text-muted">
            {lastScanTime
              ? `Last scan: ${new Date(lastScanTime).toLocaleTimeString()}`
              : 'Scan to read Diagnostic Trouble Codes from your vehicle.'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={scan}
            disabled={busy}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            <ScanLine size={14} className={isScanning ? 'animate-pulse' : ''} />
            {isScanning ? 'Scanning…' : 'Scan for DTCs'}
          </button>
          {dtcs.length > 0 && onShowFaultMap && (
            <button
              onClick={onShowFaultMap}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-accent/50 text-accent hover:bg-accent/10 text-sm font-medium transition-colors"
            >
              <Car size={14} />
              Show on 3D map
            </button>
          )}
          {dtcs.length > 0 && (
            <button
              onClick={clearAll}
              disabled={busy}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-red-500/50 text-red-400 hover:bg-red-500/10 disabled:opacity-50 text-sm font-medium transition-colors"
            >
              <Trash2 size={14} />
              {isClearing ? 'Clearing…' : 'Clear All DTCs'}
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* No DTCs */}
      {!isScanning && lastScanTime && dtcs.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <CheckCircle2 size={40} className="text-green-500" />
          <p className="text-lg font-medium text-white">No fault codes found</p>
          <p className="text-sm text-muted">Your vehicle's ECU reported no stored, pending, or permanent DTCs.</p>
        </div>
      )}

      {/* Summary */}
      {dtcs.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Stored', count: stored.length, color: 'border-red-500/30 text-red-400' },
            { label: 'Pending', count: pending.length, color: 'border-yellow-500/30 text-yellow-400' },
            { label: 'Permanent', count: permanent.length, color: 'border-orange-500/30 text-orange-400' },
          ].map(({ label, count, color }) => (
            <div key={label} className={`bg-surface-raised rounded-xl border ${color} p-3 text-center`}>
              <div className="text-2xl font-bold text-white">{count}</div>
              <div className="text-xs text-muted mt-1">{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Freeze frame: the engine data saved when the first code set */}
      {dtcs.length > 0 && (freezeFrame || isReadingFreeze || freezeError) && (
        <FreezeFrameCard frame={freezeFrame} loading={isReadingFreeze} error={freezeError} />
      )}

      {/* DTC list */}
      {dtcs.length > 0 && (
        <div className="flex flex-col gap-3">
          {dtcs.map((dtc, i) => (
            <DTCCard key={`${dtc.code}-${dtc.status}-${i}`} dtc={dtc} />
          ))}
        </div>
      )}

      {/* Idle state */}
      {!lastScanTime && !isScanning && (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <AlertCircle size={40} className="text-muted" />
          <p className="text-lg font-medium text-white">Ready to scan</p>
          <p className="text-sm text-muted">Press "Scan for DTCs" to read fault codes from your vehicle.</p>
        </div>
      )}
    </div>
  )
}
