import { create } from 'zustand'

export interface AdapterInfo {
  port: string
  name: string
  vid: string
  pid: string
  isKnownOBD: boolean
}

export interface ConnectionStatus {
  connected: boolean
  port: string
  baudRate: number
  protocol: string
  firmwareVer: string
  vin: string
  connectedAt: string
}

interface ConnectionStore {
  adapters: AdapterInfo[]
  status: ConnectionStatus
  isScanning: boolean
  isConnecting: boolean
  error: string | null

  setAdapters: (adapters: AdapterInfo[]) => void
  setStatus: (status: ConnectionStatus) => void
  setScanning: (v: boolean) => void
  setConnecting: (v: boolean) => void
  setError: (err: string | null) => void
}

const defaultStatus: ConnectionStatus = {
  connected: false,
  port: '',
  baudRate: 0,
  protocol: '',
  firmwareVer: '',
  vin: '',
  connectedAt: '',
}

export const useConnectionStore = create<ConnectionStore>((set) => ({
  adapters: [],
  status: defaultStatus,
  isScanning: false,
  isConnecting: false,
  error: null,

  setAdapters: (adapters) => set({ adapters }),
  setStatus: (status) => set({ status }),
  setScanning: (v) => set({ isScanning: v }),
  setConnecting: (v) => set({ isConnecting: v }),
  setError: (error) => set({ error }),
}))
