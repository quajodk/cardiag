import type { CircuitId } from './circuits'
import type { PartId } from './parts'

// What CarDiag knows about each fault code: where it shows on the car, which
// circuits it involves, which parts are likely at fault, and a step-by-step fix
// the 3D view can act out.
//
// Detection limits, pin functions and specs follow Toyota repair-manual pages
// for closely related engines (see the repair guide's Sources). Resistance
// figures marked "approximate" should be checked against the 2015 Corolla
// manual before replacing parts.

/** The animation each repair step plays in the 3D view. */
export const ACTIONS = [
  'locate',
  'inspect',
  'check-fuse',
  'unplug',
  'reconnect',
  'measure-voltage',
  'measure-resistance',
  'continuity',
  'jumper-test',
  'wiggle',
  'replace',
  'scan-abs',
  'clear-codes',
  'test-drive',
] as const

export type Action = (typeof ACTIONS)[number]

export interface RepairStep {
  action: Action
  target: PartId
  /** Second probe point, for continuity checks. */
  target2?: PartId
  title: string
  detail: string
  /** What a healthy part shows; the 3D meter displays this. */
  reading?: string
  expect?: string
  /** What a bad result means and what to do about it. */
  ifBad?: string
}

export interface SuspectWeight {
  part: PartId
  /** Share of the blame for this code; a code's weights add up to about 1. */
  weight: number
  why: string
}

export interface CodeInfo {
  code: string
  title: string
  summary: string
  /** Where the fault shows on the car. */
  location: PartId
  circuits: CircuitId[]
  suspects: SuspectWeight[]
  steps: RepairStep[]
}

// ─── Shared steps ────────────────────────────────────────────────────────────

const checkNo2Fuse: RepairStep = {
  action: 'check-fuse',
  target: 'efi_no2_fuse',
  title: 'Check the EFI NO.2 fuse (10 A)',
  detail: 'Open the engine bay fuse box, pull the EFI NO.2 fuse and look at the wire inside.',
  reading: 'OK',
  expect: 'Fuse wire unbroken',
  ifBad: 'Blown: find the wire rubbing through to ground first, or the new 10 A fuse will blow too.',
}

const clearCodes: RepairStep = {
  action: 'clear-codes',
  target: 'obd_port',
  title: 'Clear the codes',
  detail: "Connect CarDiag through the WiFi adapter and use Clear All DTCs on the Diagnostics page.",
  reading: 'CLR',
  expect: 'Check-engine light goes out',
}

const checkDrive: RepairStep = {
  action: 'test-drive',
  target: 'engine',
  title: "Run Toyota's check drive",
  detail: 'Idle 5 minutes or more, hold 2,500 rpm for 1 minute, idle 5 more minutes, then drive normally. Scan again.',
  expect: 'No stored or pending codes come back',
  ifBad: 'A code that returns straight away is a hard fault: go back to its first failed check.',
}

function heaterSupply(target: PartId, sensor: string): RepairStep {
  return {
    action: 'measure-voltage',
    target,
    title: 'Measure heater supply voltage',
    detail: `Key on, engine off. On the harness side of the ${sensor} connector, measure from the heater supply pin (+B) to ground.`,
    reading: '12.4 V',
    expect: 'About 12 V (battery voltage)',
    ifBad: '0 V: the fault is in the EFI NO.2 fuse, the EFI-MAIN relay or the wire back to the fuse box.',
  }
}

// ─── Codes ───────────────────────────────────────────────────────────────────

const codes: CodeInfo[] = [
  {
    code: 'P0031',
    title: 'Front A/F sensor heater current too low',
    summary: 'The heater in the front air-fuel sensor draws less than 0.8 A, so the engine computer has switched it off.',
    location: 'af_sensor',
    circuits: ['af_heater'],
    suspects: [
      { part: 'af_connector', weight: 0.35, why: 'Unplugged, corroded or damaged connector or wiring' },
      { part: 'af_sensor', weight: 0.3, why: 'Heater element inside the sensor has failed' },
      { part: 'efi_no2_fuse', weight: 0.2, why: 'Shared heater fuse blown or loose' },
      { part: 'efi_main_relay', weight: 0.1, why: 'Relay feeding the heater fuse sticking' },
      { part: 'ecm', weight: 0.05, why: 'Engine computer heater driver (rare)' },
    ],
    steps: [
      checkNo2Fuse,
      {
        action: 'inspect',
        target: 'af_connector',
        title: 'Inspect the front sensor connector',
        detail: 'Engine cold. Look for a half-latched plug, green corrosion, pushed-back pins, or melted or chewed wire.',
        expect: 'Fully latched, clean and undamaged',
        ifBad: 'Repair the wiring or connector, clear the codes and re-test before buying a sensor.',
      },
      {
        action: 'unplug',
        target: 'af_connector',
        title: 'Unplug the connector',
        detail: 'Press the locking tab and pull the two halves apart. Never pull on the wires.',
      },
      heaterSupply('af_connector', 'front sensor'),
      {
        action: 'measure-resistance',
        target: 'af_sensor',
        title: 'Measure the heater resistance',
        detail: "Across the sensor side's two heater pins (+B and HA1A), at room temperature.",
        reading: '2.6 Ω',
        expect: 'About 1.8–3.4 Ω (approximate; confirm in the manual)',
        ifBad: 'No reading (OL): the heater is open. Replace the sensor.',
      },
      {
        action: 'replace',
        target: 'af_sensor',
        title: 'Replace the front A/F sensor (only if the heater is open)',
        detail: 'Use a genuine Toyota or Denso sensor. An oxygen-sensor socket and anti-seize on the new threads help.',
      },
      {
        action: 'reconnect',
        target: 'af_connector',
        title: 'Reconnect the plug',
        detail: 'Push it home until the tab clicks, then tug gently to make sure it is latched.',
      },
      clearCodes,
      checkDrive,
    ],
  },
  {
    code: 'P2237',
    title: 'Front A/F sensor signal circuit open',
    summary:
      'The engine computer found a break between the front sensor and itself while the engine ran. Toyota needs it on two drives to store it.',
    location: 'af_sensor',
    circuits: ['af_signal'],
    suspects: [
      { part: 'af_connector', weight: 0.45, why: 'Open or loose connector or wiring between sensor and computer' },
      { part: 'af_sensor', weight: 0.4, why: 'Sensor element has failed' },
      { part: 'ecm', weight: 0.05, why: 'Engine computer input (rare)' },
    ],
    steps: [
      {
        action: 'inspect',
        target: 'af_connector',
        title: 'Inspect the front sensor connector',
        detail: 'One bad connection here breaks both the heater and the signal, which sets P0031 and P2237 together.',
        expect: 'Fully latched, clean and undamaged',
      },
      {
        action: 'unplug',
        target: 'af_connector',
        title: 'Unplug the connector',
        detail: 'Press the locking tab and pull the halves apart.',
      },
      {
        action: 'continuity',
        target: 'af_connector',
        target2: 'ecm',
        title: 'Check the wires to the engine computer',
        detail: 'With the ECM connector unplugged too, measure each signal wire (A1A+ and A1A−) from end to end.',
        reading: '0.3 Ω',
        expect: 'Below 1 Ω on each wire',
        ifBad: 'High or OL: a wire is broken between the connector and the computer. Repair it.',
      },
      {
        action: 'replace',
        target: 'af_sensor',
        title: 'Replace the front A/F sensor (if the wiring is good)',
        detail: 'Toyota-specific sensors are recommended here; universal ones often bring the code back.',
      },
      {
        action: 'reconnect',
        target: 'af_connector',
        title: 'Reconnect the plug',
        detail: 'Push it home until the tab clicks.',
      },
      clearCodes,
      checkDrive,
    ],
  },
  {
    code: 'P0037',
    title: 'Rear oxygen sensor heater circuit low',
    summary: 'The heater in the rear oxygen sensor draws too little current, so the engine computer has switched it off.',
    location: 'o2_sensor',
    circuits: ['o2_heater'],
    suspects: [
      { part: 'o2_connector', weight: 0.35, why: 'Corroded or damaged connector under the car' },
      { part: 'o2_sensor', weight: 0.3, why: 'Heater element inside the sensor has failed' },
      { part: 'efi_no2_fuse', weight: 0.2, why: 'Shared heater fuse blown or loose' },
      { part: 'efi_main_relay', weight: 0.1, why: 'Relay feeding the heater fuse sticking' },
      { part: 'ecm', weight: 0.05, why: 'Engine computer heater driver (rare)' },
    ],
    steps: [
      checkNo2Fuse,
      {
        action: 'inspect',
        target: 'o2_connector',
        title: 'Inspect the rear sensor connector under the car',
        detail: 'Support the car safely on stands. Water, salt and road debris reach this connector, so check it closely.',
        expect: 'Latched, dry and free of corrosion',
      },
      {
        action: 'unplug',
        target: 'o2_connector',
        title: 'Unplug the connector',
        detail: 'Press the tab and pull the halves apart.',
      },
      heaterSupply('o2_connector', 'rear sensor'),
      {
        action: 'measure-resistance',
        target: 'o2_sensor',
        title: 'Measure the heater resistance',
        detail: "Across the sensor side's two heater pins, at room temperature.",
        reading: '13.4 Ω',
        expect: 'About 11–16 Ω (approximate; confirm in the manual)',
        ifBad: 'No reading (OL): the heater is open. Replace the sensor.',
      },
      {
        action: 'replace',
        target: 'o2_sensor',
        title: 'Replace the rear oxygen sensor (only if the heater is open)',
        detail: 'Use a genuine Toyota or Denso sensor.',
      },
      {
        action: 'reconnect',
        target: 'o2_connector',
        title: 'Reconnect the plug',
        detail: 'Push it home until the tab clicks, and clip the wire back to the floor away from the exhaust.',
      },
      clearCodes,
      checkDrive,
    ],
  },
  {
    code: 'P0138',
    title: 'Rear oxygen sensor voltage stuck high',
    summary:
      'The rear sensor said "rich" while the computer was running the engine lean, or read above 1.2 V for 10 seconds. A faulty front sensor can cause this.',
    location: 'o2_sensor',
    circuits: ['o2_signal'],
    suspects: [
      { part: 'o2_sensor', weight: 0.35, why: 'Sensor element stuck high' },
      { part: 'o2_connector', weight: 0.3, why: 'Heater wire shorted onto the signal wire' },
      { part: 'af_sensor', weight: 0.25, why: 'Faulty front sensor making the engine run rich' },
      { part: 'ecm', weight: 0.05, why: 'Engine computer input (rare)' },
    ],
    steps: [
      {
        action: 'locate',
        target: 'af_sensor',
        title: 'Fix the front sensor first',
        detail: 'The car can only re-test this code once the front sensor (P0031, P2237) and the rear heater (P0037) work.',
      },
      {
        action: 'inspect',
        target: 'o2_connector',
        title: "Inspect the rear sensor's wiring",
        detail: 'Look for insulation rubbed through between wires. A short from the 12 V heater wire holds the signal high.',
        expect: 'No bare or melted wire',
      },
      {
        action: 'test-drive',
        target: 'o2_sensor',
        title: 'Drive so the car re-runs the test',
        detail: 'With a warm engine, drive at steady speeds. The computer runs this test for 15–20 seconds while cruising.',
        expect: 'The permanent code clears itself once the test passes',
      },
      {
        action: 'replace',
        target: 'o2_sensor',
        title: 'Replace the rear sensor if the code returns',
        detail: 'Only after everything else is fixed.',
      },
    ],
  },
  {
    code: 'P0102',
    title: 'Airflow meter signal too low',
    summary: "The airflow meter's signal dropped below 0.2 V for 3 seconds. The meter read normally during the scan, so it comes and goes.",
    location: 'maf',
    circuits: ['maf_power', 'maf_signal'],
    suspects: [
      { part: 'maf_connector', weight: 0.4, why: 'Loose or corroded 5-pin connector' },
      { part: 'maf', weight: 0.3, why: 'Airflow meter has failed' },
      { part: 'efi_no2_fuse', weight: 0.15, why: 'Shared fuse feeding the meter' },
      { part: 'efi_main_relay', weight: 0.1, why: 'Relay feeding the meter fuse' },
      { part: 'ecm', weight: 0.05, why: 'Engine computer input (rare)' },
    ],
    steps: [
      checkNo2Fuse,
      {
        action: 'inspect',
        target: 'maf_connector',
        title: "Inspect the airflow meter's connector",
        detail: 'Check the pins and the locking tab, then press it back until it clicks.',
        expect: 'Clean pins, tab clicks',
      },
      {
        action: 'unplug',
        target: 'maf_connector',
        title: 'Unplug the connector',
        detail: 'Press the tab and lift the plug off the meter.',
      },
      {
        action: 'measure-voltage',
        target: 'maf_connector',
        title: 'Measure the power pin',
        detail: 'Key on. From pin 3 (+B) on the harness side to body ground.',
        reading: '12.1 V',
        expect: '11–14 V (Toyota spec)',
        ifBad: 'Low or none: repair the wiring between the EFI-MAIN relay and the meter.',
      },
      {
        action: 'continuity',
        target: 'maf_connector',
        target2: 'ecm',
        title: 'Check the signal wires',
        detail: 'VG (pin 5) and E2G (pin 4) from the connector to the engine computer.',
        reading: '0.4 Ω',
        expect: 'Below 1 Ω each; VG to ground 10 kΩ or more',
        ifBad: 'Repair the broken or shorted wire.',
      },
      {
        action: 'reconnect',
        target: 'maf_connector',
        title: 'Reconnect the plug',
        detail: 'Press it on until it clicks.',
      },
      {
        action: 'wiggle',
        target: 'maf_connector',
        title: 'Wiggle test with live data',
        detail: 'Engine idling. Watch airflow live in CarDiag while you flex the harness and tap the connector.',
        reading: '3.0 g/s',
        expect: 'Stays steady (about 3 g/s at idle)',
        ifBad: 'Drops to 0 g/s: the bad spot is where you were flexing. Repair it there.',
      },
      {
        action: 'replace',
        target: 'maf',
        title: 'Replace the airflow meter (if the wiring is good)',
        detail: 'Two screws hold it in the duct. It includes the intake temperature sensor, so this also fixes P0113 if that sensor is at fault.',
      },
      clearCodes,
      checkDrive,
    ],
  },
  {
    code: 'P0113',
    title: 'Intake air temperature circuit open',
    summary:
      'The temperature sensor inside the airflow meter read as a broken circuit (above 4.91 V). It read a plausible 72 °C during the scan, so the break comes and goes.',
    location: 'maf',
    circuits: ['maf_signal'],
    suspects: [
      { part: 'maf_connector', weight: 0.45, why: 'Intermittent connection at the shared connector' },
      { part: 'maf', weight: 0.4, why: 'Temperature sensor inside the meter has failed' },
      { part: 'ecm', weight: 0.05, why: 'Engine computer input (rare)' },
    ],
    steps: [
      {
        action: 'wiggle',
        target: 'maf_connector',
        title: 'Wiggle test with live data',
        detail: 'Engine idling. Watch intake air temperature in CarDiag while you wiggle the connector and harness.',
        reading: '72 °C',
        expect: 'Stays believable',
        ifBad: 'Jumps to −40 °C: that is an open circuit, and you have found where it happens.',
      },
      {
        action: 'unplug',
        target: 'maf_connector',
        title: 'Unplug the meter',
        detail: 'Press the tab and lift the plug off.',
      },
      {
        action: 'jumper-test',
        target: 'maf_connector',
        title: "Toyota's harness test",
        detail: 'Join pin 1 (THA) and pin 2 (E2) on the harness side with a jumper wire, turn the key on and read intake temperature.',
        reading: '140 °C',
        expect: 'Reads 140 °C: the wiring is good, so the meter is faulty',
        ifBad: 'Still −40 °C: repair the two wires between the meter and the engine computer.',
      },
      {
        action: 'replace',
        target: 'maf',
        title: 'Replace the airflow meter (if the harness test passed)',
        detail: 'The temperature sensor is built in, so the whole meter is replaced.',
      },
      {
        action: 'reconnect',
        target: 'maf_connector',
        title: 'Reconnect the plug',
        detail: 'Press it on until it clicks.',
      },
      clearCodes,
      checkDrive,
    ],
  },
  {
    code: 'P0500',
    title: 'Vehicle speed signal fault',
    summary:
      'The engine computer is not getting a valid road-speed signal. It travels from the wheel sensors, through the ABS computer and the instrument cluster.',
    location: 'abs_ecu',
    circuits: ['wss_fl_line', 'wss_fr_line', 'wss_rl_line', 'wss_rr_line', 'speed_signal'],
    suspects: [
      { part: 'cluster', weight: 0.25, why: "Cluster's speed output" },
      { part: 'abs_ecu', weight: 0.2, why: 'ABS computer not sending the speed signal' },
      { part: 'wss_fl', weight: 0.1, why: 'Wheel-speed sensor or its wire' },
      { part: 'wss_fr', weight: 0.1, why: 'Wheel-speed sensor or its wire' },
      { part: 'wss_rl', weight: 0.1, why: 'Wheel-speed sensor or its wire' },
      { part: 'wss_rr', weight: 0.1, why: 'Wheel-speed sensor or its wire' },
      { part: 'ecm', weight: 0.05, why: 'Engine computer input (rare)' },
    ],
    steps: [
      {
        action: 'test-drive',
        target: 'cluster',
        title: 'Check the dashboard while driving',
        detail: 'Does the speedometer work? Is the ABS, VSC or traction light on? Have a passenger watch the speed reading in CarDiag.',
        expect: 'Speedometer working tells you the fault is between the cluster and the engine computer',
      },
      {
        action: 'scan-abs',
        target: 'abs_ecu',
        title: 'Read the ABS codes',
        detail: 'CarDiag reads only the engine computer, so use a scanner that reads ABS, or a shop. A C-code names the wheel at fault.',
        reading: 'ABS',
        expect: 'No ABS codes, or one naming a wheel',
      },
      {
        action: 'inspect',
        target: 'wss_fl',
        title: "Inspect each wheel-speed sensor's wire",
        detail: 'At each wheel, look for damage where the wire flexes with the suspension and gets hit by debris.',
        expect: 'Wires intact at all four wheels',
      },
      {
        action: 'inspect',
        target: 'cluster',
        title: "Check the cluster's connectors",
        detail: 'If the speedometer works and there is no ABS light, suspect the link from the cluster to the engine computer.',
      },
      clearCodes,
      checkDrive,
    ],
  },
]

export const CODES: Record<string, CodeInfo> = Object.fromEntries(codes.map((c) => [c.code, c]))

/** Steps to check a part that several fault locations share. */
export const SHARED_PLANS: Partial<Record<PartId, RepairStep[]>> = {
  efi_no2_fuse: [
    checkNo2Fuse,
    {
      action: 'check-fuse',
      target: 'efi_main_fuse',
      title: 'Check the EFI-MAIN fuse (25 A)',
      detail: 'Same fuse box. It feeds the EFI-MAIN relay, which feeds the EFI NO.2 fuse.',
      reading: 'OK',
      expect: 'Fuse wire unbroken',
    },
    {
      action: 'measure-voltage',
      target: 'af_connector',
      title: 'Power at the front sensor',
      detail: 'Key on. Heater supply pin (+B) to ground, harness side.',
      reading: '12.4 V',
      expect: 'About 12 V',
    },
    {
      action: 'measure-voltage',
      target: 'o2_connector',
      title: 'Power at the rear sensor',
      detail: 'Key on. Heater supply pin (+B) to ground, harness side.',
      reading: '12.4 V',
      expect: 'About 12 V',
    },
    {
      action: 'measure-voltage',
      target: 'maf_connector',
      title: 'Power at the airflow meter',
      detail: 'Key on. Pin 3 (+B) to ground, harness side.',
      reading: '12.1 V',
      expect: '11–14 V',
      ifBad: 'Missing at all three: the EFI-MAIN relay or the shared wire. Missing at one: the wire to that part.',
    },
    clearCodes,
    checkDrive,
  ],
}

// The relay sits on the same feed, so it is checked the same way.
SHARED_PLANS.efi_main_relay = SHARED_PLANS.efi_no2_fuse
