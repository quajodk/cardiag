import { create } from 'zustand'

export interface DTC {
  code: string
  category: string
  description: string
  status: 'stored' | 'pending' | 'permanent'
  firstSeen: string
}

interface DTCStore {
  dtcs: DTC[]
  isScanning: boolean
  isClearing: boolean
  error: string | null
  lastScanTime: number | null

  setDTCs: (dtcs: DTC[]) => void
  setScanning: (v: boolean) => void
  setClearing: (v: boolean) => void
  setError: (err: string | null) => void
  setLastScanTime: (t: number) => void
}

export const useDTCStore = create<DTCStore>((set) => ({
  dtcs: [],
  isScanning: false,
  isClearing: false,
  error: null,
  lastScanTime: null,

  setDTCs: (dtcs) => set({ dtcs }),
  setScanning: (v) => set({ isScanning: v }),
  setClearing: (v) => set({ isClearing: v }),
  setError: (error) => set({ error }),
  setLastScanTime: (t) => set({ lastScanTime: t }),
}))
