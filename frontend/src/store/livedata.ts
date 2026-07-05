import { create } from 'zustand'

export interface LiveDataMap {
  rpm?: number
  speed?: number
  coolantTemp?: number
  intakeTemp?: number
  throttle?: number
  fuelLevel?: number
  batteryVoltage?: number
  engineLoad?: number
  map?: number
  maf?: number
  [key: string]: number | undefined
}

interface LiveDataStore {
  data: LiveDataMap
  isStreaming: boolean
  lastUpdated: number | null

  updateData: (incoming: Partial<LiveDataMap>) => void
  setStreaming: (v: boolean) => void
  reset: () => void
}

export const useLiveDataStore = create<LiveDataStore>((set) => ({
  data: {},
  isStreaming: false,
  lastUpdated: null,

  updateData: (incoming) =>
    set((state) => ({
      data: { ...state.data, ...incoming },
      lastUpdated: Date.now(),
    })),
  setStreaming: (v) => set({ isStreaming: v }),
  reset: () => set({ data: {}, isStreaming: false, lastUpdated: null }),
}))
