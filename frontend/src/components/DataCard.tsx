import React from 'react'

interface DataCardProps {
  label: string
  value: number | undefined
  unit: string
  min?: number
  max?: number
  decimals?: number
  color?: 'default' | 'blue' | 'green' | 'yellow' | 'red'
}

const colorMap = {
  default: 'text-white',
  blue: 'text-blue-400',
  green: 'text-green-400',
  yellow: 'text-yellow-400',
  red: 'text-red-400',
}

export default function DataCard({
  label,
  value,
  unit,
  min = 0,
  max = 100,
  decimals = 1,
  color = 'default',
}: DataCardProps) {
  const pct = value !== undefined ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0
  const display = value !== undefined ? value.toFixed(decimals) : '—'

  return (
    <div className="bg-surface-raised rounded-xl p-4 flex flex-col gap-3 border border-surface-overlay">
      <div className="text-xs font-medium text-muted uppercase tracking-wider">{label}</div>

      <div className={`text-3xl font-bold font-mono ${colorMap[color]}`}>
        {display}
        <span className="text-sm font-normal text-muted ml-1">{unit}</span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-surface-overlay rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            color === 'red'
              ? 'bg-red-500'
              : color === 'yellow'
                ? 'bg-yellow-500'
                : color === 'green'
                  ? 'bg-green-500'
                  : 'bg-accent'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex justify-between text-xs text-muted">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  )
}
