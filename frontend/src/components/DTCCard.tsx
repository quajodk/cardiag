import React from 'react'
import { AlertTriangle, Clock, Info } from 'lucide-react'
import { DTC } from '../store/dtc'

interface DTCCardProps {
  dtc: DTC
}

const statusColor = {
  stored: 'bg-red-500/20 text-red-400 border-red-500/30',
  pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  permanent: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
}

const categoryColor = {
  Powertrain: 'text-blue-400',
  Body: 'text-purple-400',
  Chassis: 'text-green-400',
  Network: 'text-yellow-400',
}

export default function DTCCard({ dtc }: DTCCardProps) {
  const sColor = statusColor[dtc.status] ?? statusColor.stored
  const cColor = categoryColor[dtc.category as keyof typeof categoryColor] ?? 'text-gray-400'

  return (
    <div className="bg-surface-raised rounded-xl p-4 border border-surface-overlay flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
          <span className="font-mono font-bold text-white text-lg">{dtc.code}</span>
          <span className={`text-xs font-medium ${cColor}`}>{dtc.category}</span>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded border font-medium capitalize ${sColor}`}>
          {dtc.status}
        </span>
      </div>

      <p className="text-sm text-gray-300 leading-relaxed">{dtc.description}</p>

      {dtc.firstSeen && (
        <div className="flex items-center gap-1 text-xs text-muted mt-1">
          <Clock size={11} />
          <span>{new Date(dtc.firstSeen).toLocaleString()}</span>
        </div>
      )}
    </div>
  )
}
