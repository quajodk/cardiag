// Parts of the car the fault map can point at, placed on a schematic 2015
// Corolla (1.8 L, left-hand drive). Positions are in metres and only roughly
// where the parts sit: +x is the front of the car, +y is up, +z is the right
// (passenger) side, and the ground is y = 0.

export type Vec3 = [number, number, number]

export type System = 'engine' | 'exhaust' | 'intake' | 'power' | 'computer' | 'brakes' | 'cabin'

export const PART_IDS = [
  'engine',
  'exhaust_manifold',
  'af_sensor',
  'af_connector',
  'catalyst',
  'o2_sensor',
  'o2_connector',
  'air_box',
  'maf',
  'maf_connector',
  'throttle',
  'battery',
  'fuse_box',
  'efi_main_fuse',
  'efi_main_relay',
  'efi_no2_fuse',
  'ecm',
  'abs_ecu',
  'wss_fl',
  'wss_fr',
  'wss_rl',
  'wss_rr',
  'cluster',
  'obd_port',
] as const

export type PartId = (typeof PART_IDS)[number]

export interface Part {
  id: PartId
  name: string
  /** A short name for labels in the 3D view. */
  short: string
  system: System
  /** Where to find it on the car, in plain words. */
  where: string
  /** What it does. */
  role: string
  pos: Vec3
  /** Direction the camera looks from when it zooms in on this part. */
  view?: Vec3
  /** How far the camera stands from it, in metres. */
  dist?: number
}

const fuseView: Vec3 = [0.5, 1.3, -0.5]
const bayView: Vec3 = [0.7, 1, 0.8]

function wheelSensor(id: PartId, label: string, pos: Vec3): Part {
  const inboard = pos[2] < 0 ? 1 : -1
  return {
    id,
    name: `Wheel-speed sensor, ${label}`,
    short: `${label} wheel sensor`,
    system: 'brakes',
    where: `Behind the ${label} wheel hub`,
    role: 'Reports wheel speed to the ABS computer.',
    pos,
    view: [pos[0] > 0 ? 0.4 : -0.4, 0.9, 0.7 * inboard],
    dist: 0.8,
  }
}

const list: Part[] = [
  {
    id: 'engine',
    name: 'Engine (1.8 L)',
    short: 'Engine',
    system: 'engine',
    where: 'Engine bay, mounted sideways',
    role: 'Burns fuel and air. The sensors around it keep the mixture right.',
    pos: [1.5, 0.6, 0],
    view: [1, 0.8, 0.9],
    dist: 2.2,
  },
  {
    id: 'exhaust_manifold',
    name: 'Exhaust manifold',
    short: 'Exhaust manifold',
    system: 'exhaust',
    where: 'Front of the engine, behind the radiator',
    role: 'Collects exhaust from the four cylinders.',
    pos: [1.77, 0.57, 0],
    view: [0.55, 1, 0.5],
    dist: 1,
  },
  {
    id: 'af_sensor',
    name: 'Front A/F sensor (bank 1 sensor 1)',
    short: 'Front A/F sensor',
    system: 'exhaust',
    where: 'In the exhaust manifold, before the catalytic converter',
    role: 'Measures the air-fuel ratio so the engine computer can adjust fuel. Has a built-in heater.',
    pos: [1.87, 0.47, 0.12],
    view: [0.55, 1, 0.45],
    dist: 0.8,
  },
  {
    id: 'af_connector',
    name: 'Front A/F sensor connector',
    short: 'Front sensor plug',
    system: 'exhaust',
    where: "Follow the sensor's wire up from the manifold to its plug",
    role: 'Carries heater power and the sensor signal.',
    pos: [1.9, 0.76, 0.3],
    view: [0.5, 1, 0.6],
    dist: 0.6,
  },
  {
    id: 'catalyst',
    name: 'Catalytic converter',
    short: 'Catalytic converter',
    system: 'exhaust',
    where: 'In the exhaust, between the two oxygen sensors',
    role: 'Cleans the exhaust.',
    pos: [1.08, 0.24, 0.08],
    view: [0.4, -0.12, 1],
    dist: 1,
  },
  {
    id: 'o2_sensor',
    name: 'Rear oxygen sensor (bank 1 sensor 2)',
    short: 'Rear O2 sensor',
    system: 'exhaust',
    where: 'In the exhaust just after the catalytic converter, reached from under the car',
    role: 'Checks that the converter is cleaning the exhaust. Has a built-in heater.',
    pos: [0.84, 0.27, 0.08],
    view: [0.3, -0.12, 1],
    dist: 0.75,
  },
  {
    id: 'o2_connector',
    name: 'Rear oxygen sensor connector',
    short: 'Rear sensor plug',
    system: 'exhaust',
    where: "Follow the rear sensor's wire to its plug, under the car",
    role: 'Carries heater power and the sensor signal. Water and road salt can reach it.',
    pos: [0.95, 0.42, 0.24],
    view: [0.3, -0.05, 1],
    dist: 0.6,
  },
  {
    id: 'air_box',
    name: 'Air filter box',
    short: 'Air filter box',
    system: 'intake',
    where: 'Engine bay, beside the engine',
    role: 'Filters the air going into the engine.',
    pos: [1.8, 0.72, 0.5],
    view: bayView,
    dist: 1,
  },
  {
    id: 'maf',
    name: 'Airflow meter (MAF) with intake air temperature sensor',
    short: 'Airflow meter (MAF)',
    system: 'intake',
    where: 'On the air filter box outlet, where the intake duct starts',
    role: 'Measures how much air enters the engine, and its temperature.',
    pos: [1.56, 0.78, 0.5],
    view: bayView,
    dist: 0.75,
  },
  {
    id: 'maf_connector',
    name: 'Airflow meter connector (5-pin)',
    short: 'Airflow meter plug',
    system: 'intake',
    where: 'On top of the airflow meter',
    role: 'Power, the airflow signal and the temperature signal all pass through it.',
    pos: [1.56, 0.85, 0.5],
    view: bayView,
    dist: 0.55,
  },
  {
    id: 'throttle',
    name: 'Throttle body',
    short: 'Throttle body',
    system: 'intake',
    where: 'Where the intake duct meets the engine',
    role: 'Controls how much air the engine gets.',
    pos: [1.23, 0.7, 0.37],
    view: bayView,
    dist: 0.8,
  },
  {
    id: 'battery',
    name: 'Battery',
    short: 'Battery',
    system: 'power',
    where: 'Engine bay, driver side',
    role: '12 V supply for everything.',
    pos: [1.86, 0.62, -0.55],
    view: fuseView,
    dist: 0.9,
  },
  {
    id: 'fuse_box',
    name: 'Engine bay fuse and relay box',
    short: 'Fuse box',
    system: 'power',
    where: 'Engine bay, next to the battery',
    role: 'Holds the fuses and relays for the engine systems.',
    pos: [1.55, 0.72, -0.6],
    view: fuseView,
    dist: 0.75,
  },
  {
    id: 'efi_main_fuse',
    name: 'EFI-MAIN fuse (25 A)',
    short: 'EFI-MAIN fuse',
    system: 'power',
    where: 'Engine bay fuse and relay box',
    role: 'Protects the feed to the EFI-MAIN relay.',
    pos: [1.49, 0.79, -0.66],
    view: fuseView,
    dist: 0.8,
  },
  {
    id: 'efi_main_relay',
    name: 'EFI-MAIN relay',
    short: 'EFI-MAIN relay',
    system: 'power',
    where: 'Engine bay fuse and relay box',
    role: 'Switched on by the engine computer. Powers the EFI NO.2 fuse.',
    pos: [1.61, 0.795, -0.6],
    view: fuseView,
    dist: 0.8,
  },
  {
    id: 'efi_no2_fuse',
    name: 'EFI NO.2 fuse (10 A)',
    short: 'EFI NO.2 fuse',
    system: 'power',
    where: 'Engine bay fuse and relay box',
    role: 'Feeds the front sensor heater, the rear sensor heater and the airflow meter.',
    pos: [1.49, 0.79, -0.56],
    view: fuseView,
    dist: 0.8,
  },
  {
    id: 'ecm',
    name: 'Engine computer (ECM)',
    short: 'Engine computer',
    system: 'computer',
    where: 'Engine bay, near the firewall (position shown is schematic)',
    role: 'Reads every engine sensor, controls the heaters and stores the fault codes.',
    pos: [1.1, 0.8, -0.42],
    view: [0.3, 1, -0.6],
    dist: 0.75,
  },
  {
    id: 'abs_ecu',
    name: 'ABS actuator and skid control computer',
    short: 'ABS computer',
    system: 'brakes',
    where: 'Engine bay, passenger side (position shown is schematic)',
    role: 'Reads the four wheel-speed sensors and sends out the road-speed signal.',
    pos: [1.15, 0.72, 0.56],
    view: [0.4, 1, 0.8],
    dist: 0.8,
  },
  wheelSensor('wss_fl', 'front-left', [1.35, 0.39, -0.61]),
  wheelSensor('wss_fr', 'front-right', [1.35, 0.39, 0.61]),
  wheelSensor('wss_rl', 'rear-left', [-1.35, 0.39, -0.61]),
  wheelSensor('wss_rr', 'rear-right', [-1.35, 0.39, 0.61]),
  {
    id: 'cluster',
    name: 'Instrument cluster',
    short: 'Instrument cluster',
    system: 'cabin',
    where: 'Behind the steering wheel',
    role: 'Shows speed and warning lights, and passes the speed signal to the engine computer.',
    pos: [0.62, 1, -0.38],
    view: [-1, 0.35, 0.15],
    dist: 0.9,
  },
  {
    id: 'obd_port',
    name: 'Diagnostic port (OBD-II) with WiFi adapter',
    short: 'OBD port and adapter',
    system: 'cabin',
    where: 'Under the dashboard, driver side',
    role: 'Where CarDiag reads the codes through the WiFi adapter.',
    pos: [0.58, 0.55, -0.45],
    view: [-0.8, 0.25, -0.6],
    dist: 0.7,
  },
]

export const PARTS: Record<PartId, Part> = Object.fromEntries(list.map((p) => [p.id, p])) as Record<PartId, Part>

/** The plug each sensor's wiring meets, for tests done at the plug. */
export const CONNECTOR_OF: Partial<Record<PartId, PartId>> = {
  af_sensor: 'af_connector',
  o2_sensor: 'o2_connector',
  maf: 'maf_connector',
}
