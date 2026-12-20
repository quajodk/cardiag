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

export interface DTC {
  code: string
  category: string
  description: string
  status: 'stored' | 'pending' | 'permanent'
  firstSeen: string
}

export interface PIDReading {
  pid: number
  name: string
  value: number
  unit: string
  text?: string
  rawBytes: number[] | string
  timestamp: string
}

export interface FreezeFrame {
  /** Code that triggered the snapshot; empty when none is stored. */
  dtc: string
  description: string
  readings: PIDReading[]
}

export function GetAvailableAdapters(): Promise<AdapterInfo[]>
export function Connect(port: string, baudRate: number): Promise<void>
export function Disconnect(): Promise<void>
export function GetConnectionStatus(): Promise<ConnectionStatus>
export function ReadLivePIDs(pids: string[]): Promise<Record<string, number>>
export function StartLiveData(pids: string[]): Promise<void>
export function StopLiveData(): Promise<void>
export function ReadDTCs(): Promise<DTC[]>
export function ReadFreezeFrame(): Promise<FreezeFrame>
export function ClearDTCs(): Promise<void>
export function ReadVIN(): Promise<string>
