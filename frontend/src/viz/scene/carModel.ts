import * as THREE from 'three'
import { PARTS, PART_IDS, type PartId } from '../../diagnosis/parts'
import { at, box, COLORS, cyl, glowMat, metal, mat, plastic, seeThrough, tube, v } from './kit'

// A schematic, see-through compact sedan built from simple shapes, with every
// part the fault map can point at placed and tagged for picking.

export interface MeshBase {
  color: THREE.Color
  opacity: number
  transparent: boolean
  depthWrite: boolean
}

/** One part's meshes, plus the handles its repair animations move. */
export interface PartRig {
  id: PartId
  group: THREE.Group
  meshes: THREE.Mesh[]
  basePos: THREE.Vector3
  baseQuat: THREE.Quaternion
  /** Connectors: the harness-side half, which comes off. */
  plug?: THREE.Object3D
  /** Connectors: direction the plug pulls off, in the plug's parent frame. */
  unplugAxis?: THREE.Vector3
  /** Connectors: two pins on each half. */
  plugPins?: THREE.Object3D[]
  socketPins?: THREE.Object3D[]
  /** Fuse box: the lid. */
  lid?: THREE.Object3D
  /** Fuses: the metal strip that blows. */
  element?: THREE.Mesh
  /** Instrument cluster: the check-engine light. */
  light?: THREE.Mesh
}

export interface CarRig {
  root: THREE.Group
  body: THREE.Group
  parts: Record<PartId, PartRig>
  /** Wheel groups that spin about their local z axis. */
  wheels: THREE.Object3D[]
  tailpipe: THREE.Vector3
  dongle: THREE.Object3D
}

/** How far a plug moves when it is unplugged, in metres. */
export const UNPLUG_DIST = 0.06

const RUNNER_Z = [-0.24, -0.08, 0.08, 0.24]

function pos(id: PartId): THREE.Vector3 {
  return v(...PARTS[id].pos)
}

export function buildCar(): CarRig {
  const root = new THREE.Group()
  const decor = new THREE.Group()
  root.add(decor)
  const parts = {} as Record<PartId, PartRig>

  function part(id: PartId, build: (g: THREE.Group, rig: PartRig) => void): PartRig {
    const group = new THREE.Group()
    group.position.copy(pos(id))
    const rig: PartRig = { id, group, meshes: [], basePos: group.position.clone(), baseQuat: new THREE.Quaternion() }
    build(group, rig)
    rig.baseQuat.copy(group.quaternion)
    group.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.userData.partId = id
      const material = m.material as THREE.MeshStandardMaterial
      // Each mesh gets its own material so it can glow on its own.
      const own = material.clone()
      m.material = own
      const base: MeshBase = {
        color: own.color.clone(),
        opacity: own.opacity,
        transparent: own.transparent,
        depthWrite: own.depthWrite,
      }
      m.userData.base = base
      rig.meshes.push(m)
    })
    root.add(group)
    parts[id] = rig
    return rig
  }

  /** Anything decorative: shown, but not pickable and never highlighted. */
  function add(o: THREE.Object3D): THREE.Object3D {
    decor.add(o)
    return o
  }

  // ── Engine ────────────────────────────────────────────────────────────────
  part('engine', (g) => {
    g.add(at(box(0.4, 0.4, 0.7, metal(0x5b6472), 0.02), 0, -0.07, 0))
    g.add(at(box(0.36, 0.1, 0.68, metal(0x7b8494), 0.015), 0, 0.18, 0))
    g.add(at(box(0.3, 0.06, 0.62, plastic(0x2b303b), 0.02), -0.01, 0.26, 0))
    g.add(at(box(0.05, 0.012, 0.5, metal(0xa8b0bd)), -0.01, 0.295, 0))
    g.add(at(box(0.34, 0.08, 0.6, metal(0x3f4652), 0.01), 0, -0.31, 0))
    g.add(at(box(0.3, 0.5, 0.03, plastic(0x2b303b), 0.01), 0, -0.02, -0.365))
    g.add(at(cyl(0.075, 0.03, metal(0x9aa3af), 'z'), 0.04, -0.15, -0.39))
    g.add(at(cyl(0.05, 0.03, metal(0x9aa3af), 'z'), 0.06, 0.12, -0.39))
    // Intake manifold on the back of the engine.
    g.add(at(box(0.1, 0.22, 0.6, plastic(0x4b5260), 0.03), -0.27, 0.06, 0))
    for (const z of RUNNER_Z) g.add(at(cyl(0.025, 0.08, plastic(0x4b5260), 'x'), -0.2, 0.13, z))
  })

  part('exhaust_manifold', (g) => {
    const m = metal(0x8a6f5c)
    for (const z of RUNNER_Z) {
      g.add(tube([v(-0.07, 0.09, z), v(0, 0.07, z * 0.85), v(0.04, 0, z * 0.4 + 0.03), v(0.05, -0.08, 0.06)], 0.022, m))
    }
    g.add(at(cyl(0.04, 0.12, m, 'y'), 0.05, -0.12, 0.06))
  })

  // ── Sensors and their plugs ───────────────────────────────────────────────
  /** A threaded oxygen-type sensor pointing along `dir`. */
  function sensor(g: THREE.Group, dir: THREE.Vector3): void {
    const holder = new THREE.Group()
    holder.quaternion.setFromUnitVectors(v(0, 1, 0), dir.clone().normalize())
    holder.add(at(cyl(0.015, 0.012, metal(0xc0c6cf), 'y', 6), 0, 0, 0))
    holder.add(at(cyl(0.0095, 0.045, metal(0xd5dae1)), 0, 0.028, 0))
    holder.add(at(cyl(0.008, 0.02, plastic(0x1f2937)), 0, 0.06, 0))
    g.add(holder)
  }

  /** Two-part plug, built along `axis`; the plug half pulls off along it. */
  function connector(g: THREE.Group, rig: PartRig, axis: THREE.Vector3, w = 0.034): void {
    const holder = new THREE.Group()
    holder.quaternion.setFromUnitVectors(v(0, 0, 1), axis.clone().normalize())
    g.add(holder)

    const socket = new THREE.Group()
    socket.position.z = -0.016
    socket.add(box(w, 0.028, 0.032, plastic(0x8b95a3), 0.004))
    holder.add(socket)

    const plug = new THREE.Group()
    plug.position.z = 0.017
    plug.add(box(w + 0.002, 0.03, 0.034, plastic(0x4a5568), 0.004))
    plug.add(at(box(0.012, 0.006, 0.018, plastic(0x60a5fa)), 0, 0.017, 0))
    holder.add(plug)

    rig.plugPins = []
    rig.socketPins = []
    for (const x of [-0.008, 0.008]) {
      const pin = at(cyl(0.0022, 0.01, metal(0xd4a72c), 'z', 8), x, 0, 0.018)
      socket.add(pin)
      rig.socketPins.push(pin)
      const anchor = at(new THREE.Object3D(), x, 0, -0.018)
      plug.add(anchor)
      rig.plugPins.push(anchor)
    }
    rig.plug = plug
    rig.unplugAxis = v(0, 0, 1)
  }

  const afDir = v(0.62, 0.3, 0.72)
  part('af_sensor', (g) => sensor(g, afDir))
  part('af_connector', (g, rig) => connector(g, rig, v(0, 0, 1)))

  part('catalyst', (g) => {
    const m = metal(0xa3abb6)
    g.add(cyl(0.075, 0.24, m, 'x', 28))
    g.add(at(cyl(0.075, 0.05, m, 'x', 24, 0.03), 0.145, 0, 0))
    g.add(at(cyl(0.03, 0.05, m, 'x', 24, 0.075), -0.145, 0, 0))
  })

  const o2Dir = v(0, 0.65, 0.76)
  part('o2_sensor', (g) => sensor(g, o2Dir))
  part('o2_connector', (g, rig) => connector(g, rig, v(1, 0, 0)))

  // ── Intake ────────────────────────────────────────────────────────────────
  part('air_box', (g) => {
    g.add(at(box(0.26, 0.11, 0.3, plastic(0x23272f), 0.02), 0, -0.035, 0))
    g.add(at(box(0.27, 0.07, 0.31, plastic(0x2d323c), 0.02), 0, 0.055, 0))
    g.add(at(cyl(0.04, 0.16, plastic(0x23272f), 'x'), 0.2, -0.02, -0.05))
    g.add(at(cyl(0.045, 0.06, plastic(0x2d323c), 'x'), -0.15, 0.06, 0))
  })

  part('maf', (g) => {
    g.add(cyl(0.045, 0.16, plastic(0x30353f), 'x'))
    g.add(at(box(0.05, 0.04, 0.04, plastic(0x15181d), 0.005), 0, 0.045, 0))
    for (const x of [-0.018, 0.018]) g.add(at(cyl(0.004, 0.006, metal(0xc0c6cf)), x, 0.068, 0.012))
  })
  part('maf_connector', (g, rig) => connector(g, rig, v(0, 1, 0), 0.04))

  part('throttle', (g) => {
    g.add(box(0.07, 0.08, 0.05, metal(0x9aa3af), 0.01))
    g.add(at(cyl(0.035, 0.055, metal(0xb5bcc6), 'z'), 0, 0, 0.01))
  })

  // ── Power ─────────────────────────────────────────────────────────────────
  part('battery', (g) => {
    g.add(at(box(0.18, 0.18, 0.26, plastic(0x1c1f26), 0.01), 0, -0.01, 0))
    g.add(at(box(0.185, 0.02, 0.265, plastic(0x2e3440), 0.005), 0, 0.09, 0))
    g.add(at(box(0.003, 0.06, 0.16, mat(COLORS.accent)), 0.092, 0, 0))
    g.add(at(cyl(0.012, 0.02, metal(0xc8a24a)), -0.05, 0.11, 0.08))
    g.add(at(box(0.03, 0.014, 0.03, plastic(0xdc2626)), -0.05, 0.125, 0.08))
    g.add(at(cyl(0.012, 0.02, metal(0xc8a24a)), -0.05, 0.11, -0.08))
    g.add(at(box(0.02, 0.01, 0.27, metal(0x555c66)), 0.02, 0.105, 0))
  })

  /** A blade fuse: coloured see-through body with the metal strip inside. */
  function fuse(g: THREE.Group, color: number, rig?: PartRig): void {
    g.add(box(0.009, 0.032, 0.028, seeThrough(plastic(color), 0.78)))
    g.add(at(box(0.011, 0.008, 0.03, plastic(color)), 0, 0.018, 0))
    const element = at(box(0.003, 0.016, 0.016, metal(0xd9dde3)), 0, -0.002, 0)
    g.add(element)
    for (const z of [-0.008, 0.008]) g.add(at(box(0.002, 0.012, 0.005, metal(0xd9dde3)), 0, -0.021, z))
    if (rig) rig.element = element
  }

  part('fuse_box', (g, rig) => {
    g.add(box(0.26, 0.09, 0.2, plastic(0x15181d), 0.008))
    const spares: [number, number, number][] = [
      [-0.06, -0.01, 0xeab308],
      [-0.1, -0.06, 0x2563eb],
      [-0.1, -0.01, 0xdc2626],
      [-0.1, 0.04, 0xeab308],
      [-0.02, -0.06, 0x16a34a],
      [-0.02, -0.01, 0xd6b98c],
      [-0.02, 0.04, 0x2563eb],
    ]
    for (const [x, z, color] of spares) {
      const f = at(new THREE.Group(), x, 0.07, z)
      fuse(f, color)
      g.add(f)
    }
    for (const z of [-0.065, 0.065]) g.add(at(box(0.045, 0.05, 0.045, plastic(0x2a2f38), 0.004), 0.06, 0.075, z))
    const lid = at(new THREE.Group(), 0, 0.085, 0)
    lid.add(box(0.27, 0.05, 0.21, seeThrough(plastic(0x2a2f38), 0.3, false), 0.01))
    g.add(lid)
    rig.lid = lid
  })

  part('efi_main_fuse', (g, rig) => fuse(g, 0xe5e7eb, rig))
  part('efi_no2_fuse', (g, rig) => fuse(g, 0xdc2626, rig))
  part('efi_main_relay', (g) => {
    g.add(box(0.045, 0.05, 0.045, plastic(0x2a2f38), 0.004))
    g.add(at(box(0.046, 0.01, 0.03, plastic(0x9ca3af)), 0, 0.02, 0))
  })

  // ── Computers ─────────────────────────────────────────────────────────────
  part('ecm', (g) => {
    g.add(box(0.17, 0.035, 0.15, metal(0xaeb6c2), 0.006))
    for (let i = 0; i < 5; i++) g.add(at(box(0.15, 0.006, 0.004, metal(0xaeb6c2)), 0, 0.02, -0.05 + i * 0.025))
    for (const z of [-0.035, 0.035]) g.add(at(box(0.03, 0.025, 0.05, plastic(0x15181d), 0.004), 0.095, 0, z))
  })

  part('abs_ecu', (g) => {
    g.add(box(0.1, 0.08, 0.09, metal(0xb5bcc6), 0.006))
    g.add(at(cyl(0.032, 0.06, metal(0x6b7280), 'z'), 0, -0.01, -0.07))
    g.add(at(box(0.1, 0.035, 0.09, plastic(0x1c1f26), 0.005), 0, 0.057, 0))
  })

  // ── Wheels and wheel-speed sensors ────────────────────────────────────────
  const wheels: THREE.Object3D[] = []
  const tireGeo = new THREE.LatheGeometry(
    [
      [0.2, -0.1],
      [0.27, -0.1],
      [0.3, -0.09],
      [0.31, -0.06],
      [0.31, 0.06],
      [0.3, 0.09],
      [0.27, 0.1],
      [0.2, 0.1],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    48,
  )
  tireGeo.rotateX(Math.PI / 2)
  const tireMat = plastic(0x14161a)
  const rimMat = metal(0x9aa3af)
  for (const x of [1.35, -1.35]) {
    for (const z of [-0.74, 0.74]) {
      const out = Math.sign(z)
      const wheel = at(new THREE.Group(), x, 0.31, z)
      const spin = new THREE.Group()
      spin.add(new THREE.Mesh(tireGeo, tireMat))
      spin.add(cyl(0.2, 0.18, rimMat, 'z', 32))
      for (let k = 0; k < 5; k++) {
        const spoke = at(box(0.03, 0.17, 0.012, rimMat), 0, 0, out * 0.092)
        spoke.rotation.z = (k * Math.PI * 2) / 5
        spoke.geometry.translate(0, 0.085, 0)
        spin.add(spoke)
      }
      spin.add(at(cyl(0.04, 0.02, rimMat, 'z'), 0, 0, out * 0.095))
      spin.add(at(cyl(0.15, 0.02, metal(0x6b7280), 'z', 32), 0, 0, -out * 0.07))
      const tone = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 40), metal(0x8b94a1))
      tone.position.z = -out * 0.12
      spin.add(tone)
      wheel.add(spin)
      wheel.add(at(box(0.06, 0.08, 0.04, mat(0x374151)), -0.1, 0.1, -out * 0.07))
      wheel.add(at(cyl(0.02, 0.15, metal(0x555c66), 'z'), 0, 0, -out * 0.15))
      add(wheel)
      wheels.push(spin)
    }
  }

  for (const id of ['wss_fl', 'wss_fr', 'wss_rl', 'wss_rr'] as const) {
    part(id, (g) => {
      g.add(at(cyl(0.011, 0.05, plastic(0x1c1f26)), 0, 0.03, 0))
      g.add(at(box(0.03, 0.008, 0.02, metal(0x9aa3af)), 0, 0.045, 0))
    })
  }

  // ── Cabin ─────────────────────────────────────────────────────────────────
  part('cluster', (g, rig) => {
    g.add(box(0.05, 0.11, 0.28, plastic(0x1a1d23), 0.01))
    g.add(at(box(0.07, 0.015, 0.3, plastic(0x1a1d23)), -0.01, 0.062, 0))
    for (const z of [-0.065, 0.065]) {
      const dial = at(new THREE.Mesh(new THREE.CircleGeometry(0.04, 32), mat(0x0b1220)), -0.026, 0.005, z)
      dial.rotation.y = -Math.PI / 2
      g.add(dial)
      const ring = at(new THREE.Mesh(new THREE.RingGeometry(0.038, 0.043, 40), glowMat(0x93c5fd)), -0.027, 0.005, z)
      ring.rotation.y = -Math.PI / 2
      ring.userData.keepColor = true
      g.add(ring)
      const needle = at(box(0.002, 0.03, 0.003, glowMat(0xf97316)), -0.028, 0.012, z)
      needle.rotation.x = z > 0 ? 0.9 : -0.6
      needle.userData.keepColor = true
      g.add(needle)
    }
    const light = at(new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), glowMat(0xf59e0b)), -0.027, -0.036, 0)
    light.rotation.y = -Math.PI / 2
    light.userData.keepColor = true
    g.add(light)
    rig.light = light
  })

  let dongle: THREE.Object3D = new THREE.Object3D()
  part('obd_port', (g) => {
    g.add(box(0.025, 0.03, 0.05, plastic(0x111318), 0.003))
    const d = at(new THREE.Group(), -0.045, 0, 0)
    d.add(box(0.06, 0.035, 0.05, plastic(0x1e293b), 0.006))
    const led = at(new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), glowMat(0x60a5fa)), -0.03, 0.01, 0.012)
    led.userData.keepColor = true
    d.add(led)
    g.add(d)
    dongle = d
  })

  // ── Decor: pipes, cables, cabin, lights ───────────────────────────────────
  const pipe = metal(0x9ca3af)
  add(tube([v(1.82, 0.4, 0.06), v(1.83, 0.3, 0.06), v(1.74, 0.22, 0.07), v(1.4, 0.2, 0.08), v(1.23, 0.24, 0.08)], 0.025, pipe))
  add(
    tube(
      [v(0.93, 0.24, 0.08), v(0.6, 0.22, 0.08), v(0, 0.21, 0.1), v(-1.2, 0.21, 0.12), v(-1.7, 0.24, 0.3), v(-1.8, 0.26, 0.35)],
      0.025,
      pipe,
    ),
  )
  const muffler = at(cyl(0.1, 0.42, metal(0x8b94a1), 'z', 28), -1.95, 0.27, 0.36)
  muffler.scale.set(1, 1, 0.6)
  add(muffler)
  add(tube([v(-2.02, 0.25, 0.52), v(-2.2, 0.24, 0.52), v(-2.33, 0.24, 0.52)], 0.022, pipe))
  const tailpipe = v(-2.36, 0.24, 0.52)

  const cable = plastic(0x1a1d24)
  const afTop = pos('af_sensor').add(afDir.clone().normalize().multiplyScalar(0.07))
  add(tube([afTop, v(1.92, 0.62, 0.22), v(1.9, 0.74, 0.27)], 0.004, cable))
  const o2Top = pos('o2_sensor').add(o2Dir.clone().normalize().multiplyScalar(0.07))
  add(tube([o2Top, v(0.88, 0.38, 0.2), v(0.93, 0.42, 0.24)], 0.004, cable))
  add(tube([v(1.81, 0.74, -0.47), v(1.74, 0.8, -0.5), v(1.66, 0.79, -0.56)], 0.008, plastic(0xb91c1c)))
  add(tube([v(1.48, 0.78, 0.5), v(1.38, 0.78, 0.5), v(1.28, 0.75, 0.46), v(1.235, 0.705, 0.41)], 0.04, plastic(0x1b1e24)))
  add(at(box(0.04, 0.32, 1.1, metal(0x3f4652), 0.01), 2.12, 0.55, 0))

  const ghost = seeThrough(plastic(0x2a2f38), 0.35, false)
  add(at(box(0.32, 0.12, 1.5, ghost, 0.04), 0.8, 0.92, 0))
  for (const z of [-0.38, 0.38]) {
    add(at(box(0.5, 0.12, 0.5, ghost, 0.04), 0, 0.42, z))
    const back = at(box(0.12, 0.62, 0.48, ghost, 0.04), -0.27, 0.78, z)
    back.rotation.z = 0.18
    add(back)
  }
  add(at(box(0.5, 0.12, 1.3, ghost, 0.04), -0.85, 0.42, 0))
  const rearBack = at(box(0.12, 0.55, 1.3, ghost, 0.04), -1.1, 0.75, 0)
  rearBack.rotation.z = 0.22
  add(rearBack)

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 12, 48), plastic(0x1f2329))
  wheelRim.position.set(0.42, 0.92, -0.38)
  wheelRim.quaternion.setFromUnitVectors(v(0, 0, 1), v(-1, -0.45, 0).normalize())
  add(wheelRim)
  add(tube([v(0.43, 0.915, -0.38), v(0.55, 0.86, -0.38), v(0.66, 0.82, -0.38)], 0.02, plastic(0x1f2329)))

  for (const z of [-0.58, 0.58]) {
    add(at(box(0.06, 0.05, 0.3, glowMat(0xdbeafe, 0.7), 0.01), 2.27, 0.66, z))
    add(at(box(0.04, 0.06, 0.32, glowMat(0xef4444, 0.6), 0.01), -2.33, 0.86, z))
  }

  const body = buildBody()
  root.add(body)

  for (const id of PART_IDS) if (!parts[id]) throw new Error(`car model is missing ${id}`)
  return { root, body, parts, wheels, tailpipe, dongle }
}

/** The see-through body: a full-width lower half and a narrower cabin. */
function buildBody(): THREE.Group {
  const body = new THREE.Group()

  const lower = new THREE.Shape()
  lower.moveTo(2.24, 0.2)
  for (const [x, y] of [
    [2.33, 0.3],
    [2.36, 0.52],
    [2.3, 0.72],
    [2.2, 0.82],
    [1.05, 1.0],
    [-1.65, 1.03],
    [-2.22, 1.01],
    [-2.33, 0.92],
    [-2.36, 0.56],
    [-2.3, 0.3],
    [-2.2, 0.2],
  ]) {
    lower.lineTo(x, y)
  }
  // Wheel arches, rear then front, going over the top of each wheel.
  for (const cx of [-1.35, 1.35]) {
    const a0 = (197.3 * Math.PI) / 180
    const a1 = (-17.3 * Math.PI) / 180
    for (let i = 0; i <= 24; i++) {
      const a = a0 + ((a1 - a0) * i) / 24
      lower.lineTo(cx + 0.37 * Math.cos(a), 0.31 + 0.37 * Math.sin(a))
    }
  }
  lower.lineTo(2.24, 0.2)

  const cabin = new THREE.Shape()
  cabin.moveTo(1.12, 0.97)
  cabin.lineTo(1.05, 1.0)
  cabin.quadraticCurveTo(0.6, 1.28, 0.2, 1.41)
  cabin.quadraticCurveTo(-0.3, 1.48, -0.85, 1.43)
  cabin.quadraticCurveTo(-1.3, 1.32, -1.68, 1.04)
  cabin.lineTo(-1.72, 0.97)
  cabin.lineTo(1.12, 0.97)

  const shell = (shape: THREE.Shape, depth: number, bevel: number, color: number, opacity: number) => {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 16,
    })
    g.translate(0, 0, -depth / 2)
    const fill = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        roughness: 0.3,
        metalness: 0,
      }),
    )
    fill.renderOrder = 5
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(g, 28),
      new THREE.LineBasicMaterial({ color: COLORS.bodyEdge, transparent: true, opacity: 0.3, depthWrite: false }),
    )
    edges.renderOrder = 6
    body.add(fill, edges)
  }

  shell(lower, 1.7, 0.03, 0x9cc8ff, 0.05)
  shell(cabin, 1.32, 0.07, 0x7dd3fc, 0.07)
  return body
}
