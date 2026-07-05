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

export function GetAvailableAdapters(): Promise<AdapterInfo[]>
export function Connect(port: string, baudRate: number): Promise<void>
export function Disconnect(): Promise<void>
export function GetConnectionStatus(): Promise<ConnectionStatus>
export function ReadLivePIDs(pids: string[]): Promise<Record<string, number>>
export function StartLiveData(pids: string[]): Promise<void>
export function StopLiveData(): Promise<void>
export function ReadDTCs(): Promise<DTC[]>
export function ClearDTCs(): Promise<void>
export function ReadVIN(): Promise<string>
