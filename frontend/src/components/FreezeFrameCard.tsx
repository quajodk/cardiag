import React from 'react'
import { Camera, Loader2 } from 'lucide-react'
import type { FreezeFrame } from '../store/dtc'

interface FreezeFrameCardProps {
  frame: FreezeFrame | null
  loading: boolean
  error: string | null
}

// Labels for the PID names the backend uses (internal/protocol/obd/pids.go).
const labels: Record<string, string> = {
  fuelSystemStatus: 'Fuel system',
  engineLoad: 'Engine load',
  coolantTemp: 'Coolant temperature',
  shortFuelTrim1: 'Short-term fuel trim',
  longFuelTrim1: 'Long-term fuel trim',
  map: 'Manifold pressure',
  rpm: 'Engine speed',
  speed: 'Vehicle speed',
  timingAdvance: 'Ignition timing',
  intakeTemp: 'Intake air temperature',
  maf: 'Airflow (MAF)',
  throttle: 'Throttle position',
  runTime: 'Time since engine start',
  distanceWithMIL: 'Distance with check-engine light on',
  fuelLevel: 'Fuel level',
  distanceSinceClear: 'Distance since codes cleared',
  batteryVoltage: 'Control module voltage',
  ambientTemp: 'Outside air temperature',
}

const decimals: Record<string, number> = { '%': 1, '°': 1, 'g/s': 2, V: 2 }

function formatValue(value: number, unit: string): string {
  if (unit === 's' && value >= 60) {
    return `${Math.floor(value / 60)} min ${Math.round(value % 60)} s`
  }
  return `${value.toFixed(decimals[unit] ?? 0)} ${unit}`.trim()
}

export default function FreezeFrameCard({ frame, loading, error }: FreezeFrameCardProps) {
  const status = frame?.readings.filter((r) => r.text) ?? []
  const numbers = frame?.readings.filter((r) => !r.text) ?? []

  return (
    <div className="bg-surface-raised rounded-xl p-4 border border-surface-overlay flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Camera size={16} className="text-accent shrink-0" />
        <span className="font-semibold text-white">Freeze frame</span>
        {loading && <Loader2 size={14} className="text-muted animate-spin" />}
      </div>

      {loading && !frame && <p className="text-sm text-muted">Reading the snapshot stored with the fault code…</p>}

      {error && <p className="text-sm text-red-400">Couldn't read the freeze frame: {error}</p>}

      {frame && !frame.dtc && (
        <p className="text-sm text-muted">No freeze frame is stored. The ECU erases it when codes are cleared.</p>
      )}

      {frame && frame.dtc && (
        <>
          <p className="text-sm text-gray-300">
            Engine data saved when <span className="font-mono font-bold text-white">{frame.dtc}</span> set
            {frame.description ? ` (${frame.description})` : ''}. The ECU keeps one snapshot, normally for the first
            code that set.
          </p>

          {status.map((r) => (
            <div key={r.pid} className="flex justify-between gap-4 text-sm border-t border-surface-overlay pt-2">
              <span className="text-muted">{labels[r.name] ?? r.name}</span>
              <span className="text-white text-right">{r.text}</span>
            </div>
          ))}

          {numbers.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 border-t border-surface-overlay pt-2">
              {numbers.map((r) => (
                <div key={r.pid} className="flex justify-between gap-3 text-sm">
                  <span className="text-muted">{labels[r.name] ?? r.name}</span>
                  <span className="text-white font-mono whitespace-nowrap">{formatValue(r.value, r.unit)}</span>
                </div>
              ))}
            </div>
          )}

          {frame.readings.length === 0 && (
            <p className="text-sm text-muted">The ECU named the code but returned no readings.</p>
          )}
        </>
      )}
    </div>
  )
}
