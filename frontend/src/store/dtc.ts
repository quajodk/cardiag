import { create } from 'zustand'
import type { FreezeFrame } from '../wailsjs/go/main/App'

export type { FreezeFrame }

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

  freezeFrame: FreezeFrame | null
  isReadingFreeze: boolean
  freezeError: string | null

  setDTCs: (dtcs: DTC[]) => void
  setScanning: (v: boolean) => void
  setClearing: (v: boolean) => void
  setError: (err: string | null) => void
  setLastScanTime: (t: number) => void
  setFreezeFrame: (ff: FreezeFrame | null) => void
  setReadingFreeze: (v: boolean) => void
  setFreezeError: (err: string | null) => void
}

export const useDTCStore = create<DTCStore>((set) => ({
  dtcs: [],
  isScanning: false,
  isClearing: false,
  error: null,
  lastScanTime: null,

  freezeFrame: null,
  isReadingFreeze: false,
  freezeError: null,

  setDTCs: (dtcs) => set({ dtcs }),
  setScanning: (v) => set({ isScanning: v }),
  setClearing: (v) => set({ isClearing: v }),
  setError: (error) => set({ error }),
  setLastScanTime: (t) => set({ lastScanTime: t }),
  setFreezeFrame: (freezeFrame) => set({ freezeFrame }),
  setReadingFreeze: (v) => set({ isReadingFreeze: v }),
  setFreezeError: (freezeError) => set({ freezeError }),
}))
