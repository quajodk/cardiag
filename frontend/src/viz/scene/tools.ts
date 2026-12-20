import * as THREE from 'three'
import { at, box, COLORS, cyl, glowSprite, glowTex, metal, plastic, v } from './kit'

// The workshop props the repair steps act out with. All of them are hidden at
// the start of every frame; a step's animation shows the ones it needs.

const UP = v(0, 1, 0)

class Probe {
  readonly group = new THREE.Group()
  /** Where the lead plugs into the probe's handle. */
  readonly tail = new THREE.Object3D()

  constructor(color: number) {
    // Built along +z, with the tip at the origin.
    this.group.add(at(cyl(0.0016, 0.022, metal(0xd9dde3), 'z', 8), 0, 0, -0.011))
    this.group.add(at(cyl(0.006, 0.07, plastic(color), 'z', 12), 0, 0, -0.057))
    this.group.add(at(cyl(0.0085, 0.008, plastic(color), 'z', 12), 0, 0, -0.024))
    this.tail.position.z = -0.092
    this.group.add(this.tail)
  }

  /** Puts the tip at `tip`, with the handle back along `from`. */
  place(tip: THREE.Vector3, from: THREE.Vector3): void {
    this.group.position.copy(tip)
    this.group.lookAt(tip.clone().sub(from))
  }
}

export class Multimeter {
  readonly group = new THREE.Group()
  readonly body = new THREE.Group()
  readonly probes = [new Probe(0xdc2626), new Probe(0x4b5563)]
  private readonly leads: THREE.Mesh[]
  private readonly jacks = [new THREE.Object3D(), new THREE.Object3D()]
  private readonly canvas = document.createElement('canvas')
  private readonly texture: THREE.CanvasTexture
  private shown = ''

  constructor() {
    this.body.add(box(0.11, 0.18, 0.03, plastic(0xfacc15), 0.01))
    this.body.add(at(box(0.09, 0.15, 0.004, plastic(0x1f2329), 0.002), 0, 0, 0.015))
    this.canvas.width = 256
    this.canvas.height = 112
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.078, 0.034),
      new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }),
    )
    screen.position.set(0, 0.043, 0.0175)
    this.body.add(screen)
    this.body.add(at(cyl(0.022, 0.006, plastic(0x4b5563), 'z', 24), 0, -0.018, 0.018))
    this.body.add(at(box(0.004, 0.018, 0.004, plastic(0xe5e7eb)), 0, -0.01, 0.022))
    for (const [i, x, color] of [
      [0, 0.022, 0xdc2626],
      [1, -0.022, 0x1f2329],
    ] as const) {
      const jack = at(cyl(0.006, 0.006, plastic(color), 'z', 12), x, -0.062, 0.018)
      this.body.add(jack)
      this.jacks[i].position.set(x, -0.062, 0.022)
      this.body.add(this.jacks[i])
    }
    this.group.add(this.body)
    this.leads = this.probes.map((p, i) => {
      this.group.add(p.group)
      const lead = new THREE.Mesh(new THREE.BufferGeometry(), plastic(i === 0 ? 0xdc2626 : 0x4b5563))
      this.group.add(lead)
      return lead
    })
    this.setDisplay('')
  }

  setDisplay(text: string): void {
    if (text === this.shown) return
    this.shown = text
    const g = this.canvas.getContext('2d')!
    g.fillStyle = '#b9c7a5'
    g.fillRect(0, 0, 256, 112)
    g.fillStyle = '#121a10'
    g.font = 'bold 62px "JetBrains Mono", Menlo, monospace'
    g.textAlign = 'right'
    g.textBaseline = 'middle'
    g.fillText(text, 240, 60)
    this.texture.needsUpdate = true
  }

  /**
   * Floats the meter in the upper right of the view, as deep as `anchor`, and
   * sized to stay readable however close the camera is.
   */
  placeBody(anchor: THREE.Vector3, camera: THREE.Camera): void {
    const depth = anchor.clone().project(camera).z
    this.body.position.set(0.55, 0.45, depth).unproject(camera)
    this.body.scale.setScalar(camera.position.distanceTo(this.body.position) * 0.6)
    this.body.lookAt(camera.position)
  }

  /** Redraws the leads from the meter to each probe, sagging a little. */
  updateLeads(): void {
    this.group.updateMatrixWorld(true)
    this.leads.forEach((lead, i) => {
      const a = this.jacks[i].getWorldPosition(new THREE.Vector3())
      const b = this.probes[i].tail.getWorldPosition(new THREE.Vector3())
      const mid = a.clone().lerp(b, 0.5).addScaledVector(UP, -0.06 - 0.15 * a.distanceTo(b))
      lead.geometry.dispose()
      lead.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 24, 0.0018, 5, false)
    })
  }
}

export class Magnifier {
  readonly group = new THREE.Group()
  constructor() {
    this.group.add(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0035, 8, 40), metal(0x374151)))
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(0.03, 32),
      new THREE.MeshBasicMaterial({ color: COLORS.inspect, transparent: true, opacity: 0.22, depthWrite: false }),
    )
    this.group.add(glass)
    const handle = at(cyl(0.005, 0.06, plastic(0x1f2329), 'y', 10), 0, -0.062, 0)
    this.group.add(handle)
  }
}

export class Tools {
  readonly group = new THREE.Group()
  readonly meter = new Multimeter()
  readonly magnifier = new Magnifier()
  readonly arrow = new THREE.Group()
  readonly halo = glowSprite(COLORS.accent, 0.2)
  readonly rings: THREE.Mesh[] = []
  readonly beads: THREE.Sprite[] = []
  readonly puffs: THREE.Sprite[] = []
  readonly path: THREE.Mesh
  readonly jumper: THREE.Mesh
  private jumperKey = ''
  private pathKey = ''

  constructor() {
    this.group.add(this.meter.group, this.magnifier.group, this.halo)

    const arrowMat = new THREE.MeshBasicMaterial({ color: COLORS.accent, toneMapped: false, depthTest: false, transparent: true })
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 20), arrowMat)
    cone.rotation.x = Math.PI
    cone.position.y = 0.025
    const shaft = at(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 10), arrowMat), 0, 0.085, 0)
    this.arrow.add(cone, shaft)
    this.arrow.renderOrder = 30
    cone.renderOrder = shaft.renderOrder = 30
    this.group.add(this.arrow)

    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 48),
        new THREE.MeshBasicMaterial({
          color: COLORS.accent,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      )
      ring.renderOrder = 25
      this.rings.push(ring)
      this.group.add(ring)
    }
    for (let i = 0; i < 6; i++) {
      const b = glowSprite(COLORS.signal, 0.06)
      this.beads.push(b)
      this.group.add(b)
    }
    for (let i = 0; i < 12; i++) {
      const p = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex(), color: 0xcbd5e1, transparent: true, depthWrite: false }),
      )
      this.puffs.push(p)
      this.group.add(p)
    }

    this.path = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: COLORS.signal, transparent: true, opacity: 0.5, depthTest: false, toneMapped: false }),
    )
    this.path.renderOrder = 24
    this.jumper = new THREE.Mesh(new THREE.BufferGeometry(), plastic(0xdc2626))
    this.group.add(this.path, this.jumper)
    this.hideAll()
  }

  hideAll(): void {
    for (const c of this.group.children) c.visible = false
    this.meter.group.visible = false
  }

  /** A faint wire between two points, which beads can then travel along. */
  setPath(curve: THREE.Curve<THREE.Vector3>, key: string): void {
    if (key === this.pathKey) return
    this.pathKey = key
    this.path.geometry.dispose()
    this.path.geometry = new THREE.TubeGeometry(curve, 48, 0.0035, 6, false)
  }

  /** A jumper wire from `a` to `b`, drawn up to `progress` of its length. */
  setJumper(a: THREE.Vector3, b: THREE.Vector3, progress: number): void {
    const key = `${a.toArray()}|${b.toArray()}`
    if (key !== this.jumperKey) {
      this.jumperKey = key
      const lift = a.clone().lerp(b, 0.5).addScaledVector(UP, 0.05)
      this.jumper.geometry.dispose()
      this.jumper.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, lift, b), 40, 0.002, 6, false)
    }
    const total = this.jumper.geometry.index?.count ?? 0
    const perSegment = total / 40
    this.jumper.geometry.setDrawRange(0, Math.floor(progress * 40) * perSegment)
    this.jumper.visible = progress > 0
  }

  /** Expanding rings from `origin`, as from a radio. */
  waves(origin: THREE.Vector3, t: number, camera: THREE.Camera, strength = 1): void {
    this.rings.forEach((r, i) => {
      const phase = (t * 0.9 + i / this.rings.length) % 1
      r.visible = true
      r.position.copy(origin)
      r.scale.setScalar(0.02 + 0.2 * phase)
      r.lookAt(camera.position)
      ;(r.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.8 * strength
    })
  }

  bead(i: number, at: THREE.Vector3, color: number, size = 0.06): void {
    const b = this.beads[i]
    b.visible = true
    b.position.copy(at)
    b.scale.setScalar(size)
    ;(b.material as THREE.SpriteMaterial).color.setHex(color)
  }

  /** Exhaust puffs drifting back from the tailpipe. */
  exhaust(origin: THREE.Vector3, t: number): void {
    this.puffs.forEach((p, i) => {
      const phase = (t * 0.8 + i / this.puffs.length) % 1
      p.visible = true
      p.position.set(origin.x - phase * 0.7, origin.y + phase * 0.12, origin.z + Math.sin(i * 1.7) * phase * 0.1)
      p.scale.setScalar(0.04 + phase * 0.22)
      ;(p.material as THREE.SpriteMaterial).opacity = (1 - phase) * 0.35
    })
  }
}
