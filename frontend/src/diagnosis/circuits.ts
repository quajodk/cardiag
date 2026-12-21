import type { PartId } from './parts'

// The wiring the fault map draws. Each circuit runs through its nodes in the
// direction current (power) or information (signal) flows.
//
// The power feeds follow Toyota's wiring for its closely related 1.8 L engine:
// battery → EFI-MAIN fuse → EFI-MAIN relay → EFI NO.2 fuse → the two sensor
// heaters and the airflow meter. That shared feed is why one fault there can
// set codes at three different sensors.

export type CircuitKind = 'power' | 'signal'

export const CIRCUIT_IDS = [
  'af_heater',
  'af_signal',
  'o2_heater',
  'o2_signal',
  'maf_power',
  'maf_signal',
  'wss_fl_line',
  'wss_fr_line',
  'wss_rl_line',
  'wss_rr_line',
  'speed_signal',
] as const

export type CircuitId = (typeof CIRCUIT_IDS)[number]

export interface Circuit {
  id: CircuitId
  name: string
  kind: CircuitKind
  nodes: PartId[]
}

const feed: PartId[] = ['battery', 'efi_main_fuse', 'efi_main_relay', 'efi_no2_fuse']

const list: Circuit[] = [
  { id: 'af_heater', name: 'Front sensor heater power', kind: 'power', nodes: [...feed, 'af_connector', 'af_sensor'] },
  { id: 'af_signal', name: 'Front sensor signal', kind: 'signal', nodes: ['af_sensor', 'af_connector', 'ecm'] },
  { id: 'o2_heater', name: 'Rear sensor heater power', kind: 'power', nodes: [...feed, 'o2_connector', 'o2_sensor'] },
  { id: 'o2_signal', name: 'Rear sensor signal', kind: 'signal', nodes: ['o2_sensor', 'o2_connector', 'ecm'] },
  { id: 'maf_power', name: 'Airflow meter power', kind: 'power', nodes: [...feed, 'maf_connector', 'maf'] },
  { id: 'maf_signal', name: 'Airflow and intake temperature signals', kind: 'signal', nodes: ['maf', 'maf_connector', 'ecm'] },
  { id: 'wss_fl_line', name: 'Front-left wheel-speed sensor', kind: 'signal', nodes: ['wss_fl', 'abs_ecu'] },
  { id: 'wss_fr_line', name: 'Front-right wheel-speed sensor', kind: 'signal', nodes: ['wss_fr', 'abs_ecu'] },
  { id: 'wss_rl_line', name: 'Rear-left wheel-speed sensor', kind: 'signal', nodes: ['wss_rl', 'abs_ecu'] },
  { id: 'wss_rr_line', name: 'Rear-right wheel-speed sensor', kind: 'signal', nodes: ['wss_rr', 'abs_ecu'] },
  { id: 'speed_signal', name: 'Road-speed signal', kind: 'signal', nodes: ['abs_ecu', 'cluster', 'ecm'] },
]

export const CIRCUITS: Record<CircuitId, Circuit> = Object.fromEntries(list.map((c) => [c.id, c])) as Record<
  CircuitId,
  Circuit
>
