import * as THREE from 'three'
import { CIRCUITS, CIRCUIT_IDS, type CircuitId } from '../../diagnosis/circuits'
import { PARTS, type PartId } from '../../diagnosis/parts'
import { COLORS, glowSprite, v } from './kit'

// The circuits as glowing wires with sparks flowing along them, routed round
// the engine instead of through it.

/** Bends between two parts, keyed "from>to". Reversed for the other way. */
const ROUTES: Record<string, [number, number, number][]> = {
  'battery>efi_main_fuse': [[1.76, 0.8, -0.6]],
  'efi_main_fuse>efi_main_relay': [[1.55, 0.83, -0.64]],
  'efi_main_relay>efi_no2_fuse': [[1.55, 0.83, -0.57]],
  'efi_no2_fuse>af_connector': [
    [1.55, 0.87, -0.42],
    [1.78, 0.87, -0.1],
    [1.86, 0.82, 0.2],
  ],
  'efi_no2_fuse>maf_connector': [
    [1.45, 0.9, -0.4],
    [1.4, 0.94, 0.1],
    [1.5, 0.92, 0.45],
  ],
  'efi_no2_fuse>o2_connector': [
    [1.3, 0.86, -0.5],
    [1.05, 0.8, -0.3],
    [1.0, 0.55, 0.05],
  ],
  'af_connector>af_sensor': [[1.93, 0.62, 0.22]],
  'o2_connector>o2_sensor': [[0.89, 0.36, 0.2]],
  'af_connector>ecm': [
    [1.8, 0.89, 0.15],
    [1.6, 0.91, -0.05],
    [1.3, 0.9, -0.3],
  ],
  'maf_connector>ecm': [
    [1.45, 0.93, 0.4],
    [1.3, 0.93, 0],
    [1.15, 0.88, -0.3],
  ],
  'o2_connector>ecm': [
    [1.0, 0.56, 0.05],
    [1.04, 0.78, -0.3],
  ],
  'wss_fl>abs_ecu': [
    [1.3, 0.55, -0.6],
    [1.2, 0.72, -0.25],
    [1.15, 0.76, 0.3],
  ],
  'wss_fr>abs_ecu': [[1.3, 0.55, 0.62]],
  'wss_rl>abs_ecu': [
    [-1.3, 0.29, -0.66],
    [0.95, 0.29, -0.66],
    [1.05, 0.5, 0.2],
    [1.12, 0.66, 0.5],
  ],
  'wss_rr>abs_ecu': [
    [-1.3, 0.29, 0.66],
    [0.95, 0.29, 0.66],
    [1.1, 0.55, 0.62],
  ],
  'abs_ecu>cluster': [
    [1.05, 0.86, 0.5],
    [0.85, 0.97, 0],
    [0.7, 1.0, -0.3],
  ],
  'cluster>ecm': [
    [0.75, 0.96, -0.4],
    [0.95, 0.86, -0.42],
  ],
}

function bends(a: PartId, b: PartId): THREE.Vector3[] {
  const fwd = ROUTES[`${a}>${b}`]
  if (fwd) return fwd.map((p) => v(...p))
  const back = ROUTES[`${b}>${a}`]
  if (back) return back.map((p) => v(...p)).reverse()
  // Unrouted: a gentle arc.
  const pa = v(...PARTS[a].pos)
  const pb = v(...PARTS[b].pos)
  return [pa.lerp(pb, 0.5).add(v(0, 0.06 + 0.06 * pa.distanceTo(pb), 0))]
}

/** The path a circuit takes through its parts, in the direction it flows. */
export function circuitPath(id: CircuitId): THREE.CatmullRomCurve3 {
  const nodes = CIRCUITS[id].nodes
  const pts: THREE.Vector3[] = [v(...PARTS[nodes[0]].pos)]
  for (let i = 1; i < nodes.length; i++) {
    pts.push(...bends(nodes[i - 1], nodes[i]), v(...PARTS[nodes[i]].pos))
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal')
}

export type WireState = 'off' | 'dim' | 'on' | 'fault'

export interface Wire {
  id: CircuitId
  curve: THREE.CatmullRomCurve3
  length: number
  mesh: THREE.Mesh
  sparks: THREE.Sprite[]
  state: WireState
  /** Extra brightness, 0..1, for the selected fault's circuits. */
  emphasis: number
}

export interface Wiring {
  group: THREE.Group
  wires: Record<CircuitId, Wire>
  update(elapsed: number, eye: THREE.Vector3): void
}

export function buildWiring(): Wiring {
  const group = new THREE.Group()
  const wires = {} as Record<CircuitId, Wire>

  CIRCUIT_IDS.forEach((id, i) => {
    const kind = CIRCUITS[id].kind
    const color = kind === 'power' ? COLORS.power : COLORS.signal
    const curve = circuitPath(id)
    // Lift each circuit a hair so shared runs sit side by side, like a harness.
    curve.points.forEach((p, k) => {
      if (k > 0 && k < curve.points.length - 1) p.y += i * 0.004
    })
    const length = curve.getLength()
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.ceil(length * 80), 0.0035, 6, false),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }),
    )
    mesh.renderOrder = 8
    const sparks: THREE.Sprite[] = []
    const n = Math.max(3, Math.round(length * 7))
    for (let k = 0; k < n; k++) {
      const s = glowSprite(color, 0.045)
      s.renderOrder = 9
      sparks.push(s)
      group.add(s)
    }
    group.add(mesh)
    wires[id] = { id, curve, length, mesh, sparks, state: 'off', emphasis: 0 }
  })

  const tmp = new THREE.Vector3()

  function update(elapsed: number, eye: THREE.Vector3): void {
    for (const w of Object.values(wires)) {
      const on = w.state !== 'off'
      w.mesh.visible = on
      const m = w.mesh.material as THREE.MeshBasicMaterial
      m.opacity = w.state === 'dim' ? 0.18 : 0.55 + 0.4 * w.emphasis
      const flowing = w.state === 'on' || w.state === 'fault'
      const speed = CIRCUITS[w.id].kind === 'power' ? 0.28 : 0.45
      w.sparks.forEach((s, k) => {
        s.visible = flowing
        if (!flowing) return
        const u = (k / w.sparks.length + (elapsed * speed) / w.length) % 1
        w.curve.getPointAt(u, tmp)
        s.position.copy(tmp)
        // Smaller up close, so sparks don't hide the parts.
        s.scale.setScalar(0.045 * (0.3 + 0.7 * Math.min(1, eye.distanceTo(tmp) / 2.5)))
        const sm = s.material as THREE.SpriteMaterial
        // A faulty circuit stutters, like the intermittent fault it carries.
        const stutter = w.state === 'fault' ? (Math.sin(elapsed * 9 + k * 2.3) > 0.2 ? 1 : 0.15) : 1
        sm.opacity = (0.45 + 0.55 * w.emphasis) * stutter
      })
    }
  }

  return { group, wires, update }
}
