import React from 'react'
import { useConnectionStore } from '../store/connection'
import { Wifi, WifiOff, Cpu, Hash } from 'lucide-react'

export default function ConnectionBar() {
  const { status } = useConnectionStore()

  return (
    <footer className="h-8 bg-surface-raised border-t border-surface-overlay flex items-center px-4 gap-6 text-xs text-muted select-none shrink-0">
      {/* Status */}
      <div className="flex items-center gap-1.5">
        {status.connected ? (
          <Wifi size={12} className="text-success" />
        ) : (
          <WifiOff size={12} className="text-gray-600" />
        )}
        <span className={status.connected ? 'text-success' : 'text-gray-500'}>
          {status.connected ? 'Connected' : 'Not connected'}
        </span>
      </div>

      {status.connected && (
        <>
          {/* Port */}
          <div className="flex items-center gap-1">
            <Cpu size={12} />
            <span>{status.port}</span>
          </div>

          {/* Protocol */}
          {status.protocol && (
            <div className="flex items-center gap-1">
              <span className="text-gray-600">Protocol:</span>
              <span className="text-gray-300">{status.protocol}</span>
            </div>
          )}

          {/* VIN */}
          {status.vin && (
            <div className="flex items-center gap-1">
              <Hash size={12} />
              <span className="font-mono">{status.vin}</span>
            </div>
          )}

          {/* Firmware */}
          {status.firmwareVer && (
            <span className="ml-auto text-gray-600">{status.firmwareVer}</span>
          )}
        </>
      )}
    </footer>
  )
}
