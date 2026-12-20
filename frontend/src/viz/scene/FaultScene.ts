import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import type { Analysis, FaultLocation } from '../../diagnosis/analyze'
import { CIRCUITS, CIRCUIT_IDS } from '../../diagnosis/circuits'
import type { RepairStep } from '../../diagnosis/knowledge'
import { PARTS, PART_IDS, type PartId } from '../../diagnosis/parts'
import { stateBefore, type RigState } from '../../diagnosis/stepState'
import { buildCar, type CarRig, type MeshBase, type PartRig, UNPLUG_DIST } from './carModel'
import { COLORS, disposeTree, ease, glowSprite, v } from './kit'
import { makeStepAnim, type LabelTone, type StepAnim, type StepCtx } from './steps'
import { Tools } from './tools'
import { buildWiring, type Wiring } from './wiring'

export interface SceneEvents {
  onCodeClick?(code: string): void
  onPartClick?(part: PartId | null): void
  /** A repair step's animation has played through `loops` times. */
  onStepLoop?(loops: number): void
}

export interface Selection {
  code: string | null
  part: PartId | null
}

interface Marker {
  part: PartId
  kind: 'fault' | 'link'
  group: THREE.Group
  halo: THREE.Sprite
  pin: THREE.Mesh
  label: CSS2DObject
  /** The label's contents, which `declutter` slides clear of other labels. */
  inner: HTMLElement
  shift: number
  codes: string[]
  active: boolean
}

interface Arc {
  curve: THREE.QuadraticBezierCurve3
  mesh: THREE.Mesh
  head: THREE.Mesh
  sparks: THREE.Sprite[]
}

const OVERVIEW_TARGET = v(0.45, 0.6, 0)
const OVERVIEW_DIR = v(4.3, 2.4, 3.9).normalize()
/** Radius of the part of the car the overview must fit. */
const OVERVIEW_RADIUS = 2.25
const HOLD = 1.1
const LID_LIFT = 0.09
const NO_STATE: RigState = { unplugged: [], replaced: [], cleared: false }

const TONE_CLASS: Record<LabelTone, string> = {
  info: 'border-sky-400/60',
  ok: 'border-emerald-400/70',
  warn: 'border-amber-400/70',
}

export class FaultScene {
  private readonly renderer: THREE.WebGLRenderer
  private readonly labels: CSS2DRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.02, 60)
  private readonly controls: OrbitControls
  private readonly car: CarRig
  private readonly wiring: Wiring
  private readonly tools = new Tools()
  private readonly grid: THREE.GridHelper
  private readonly resize: ResizeObserver
  private readonly clock = new THREE.Clock()
  private readonly raycaster = new THREE.Raycaster()
  private readonly pickables: THREE.Mesh[] = []
  private readonly plugHome = new Map<PartId, THREE.Vector3>()
  private lidHome = new THREE.Vector3()
  private readonly hoverLabel: CSS2DObject
  private readonly overlay = new THREE.Group()

  private elapsed = 0
  private analysis: Analysis | null = null
  private selection: Selection = { code: null, part: null }
  private hovered: PartId | null = null
  private markers: Marker[] = []
  private badges: CSS2DObject[] = []
  private arcs: Arc[] = []
  private allWiring = false
  /** Pixels hidden behind an overlay at the bottom of the view. */
  private bottomInset = 0
  private tween: { from: THREE.Vector3; to: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; start: number; dur: number } | null =
    null

  // Step playback.
  private rigState: RigState = NO_STATE
  private step: { anim: StepAnim; start: number; loops: number } | null = null
  private stepLabels: CSS2DObject[] = []

  // Per-frame pose, rebuilt every frame.
  private glowMap = new Map<PartId, { color: number; intensity: number }>()
  private tintMap = new Map<PartId, { color: THREE.Color; amount: number }>()
  private fadeMap = new Map<PartId, number>()
  private lidOpen = 0
  private warning = 1
  private cleared = 0

  private pointerDown: { x: number; y: number } | null = null
  private pointer = new THREE.Vector2()
  private hoverDirty = false
  private disposed = false

  constructor(
    private readonly container: HTMLElement,
    private events: SceneEvents = {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.1
    this.renderer.domElement.style.display = 'block'
    container.appendChild(this.renderer.domElement)

    this.labels = new CSS2DRenderer()
    Object.assign(this.labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' })
    container.appendChild(this.labels.domElement)

    this.scene.background = new THREE.Color(COLORS.bg)
    this.scene.fog = new THREE.Fog(COLORS.bg, 9, 18)
    this.scene.add(new THREE.HemisphereLight(0xc7dbff, 0x1a1d26, 1.1))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(3, 5, 2.5)
    this.scene.add(sun)
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.6)
    rim.position.set(-4, 2, -3)
    this.scene.add(rim)
    // A soft lamp on the camera, so whatever is being looked at is lit.
    const lamp = new THREE.PointLight(0xffffff, 1.4, 0, 0)
    this.camera.add(lamp)
    this.scene.add(this.camera)

    this.grid = new THREE.GridHelper(16, 64, 0x223047, 0x161d2a)
    this.scene.add(this.grid)
    this.scene.add(shadowDisc())

    this.car = buildCar()
    this.ctx.rig = this.car
    this.scene.add(this.car.root)
    for (const rig of Object.values(this.car.parts)) {
      this.pickables.push(...rig.meshes)
      if (rig.plug) this.plugHome.set(rig.id, rig.plug.position.clone())
      if (rig.lid) this.lidHome = rig.lid.position.clone()
    }

    this.wiring = buildWiring()
    this.scene.add(this.wiring.group)
    this.scene.add(this.tools.group)
    this.scene.add(this.overlay)

    const hover = document.createElement('div')
    hover.className = 'px-2 py-0.5 rounded bg-black/80 text-white text-[11px] border border-white/10 whitespace-nowrap'
    this.hoverLabel = new CSS2DObject(hover)
    this.hoverLabel.visible = false
    this.scene.add(this.hoverLabel)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.target.copy(OVERVIEW_TARGET)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.minDistance = 0.3
    this.controls.maxDistance = 10
    this.controls.maxPolarAngle = Math.PI * 0.58
    this.controls.addEventListener('start', () => (this.tween = null))

    const el = this.renderer.domElement
    el.addEventListener('pointerdown', this.onPointerDown)
    el.addEventListener('pointerup', this.onPointerUp)
    el.addEventListener('pointermove', this.onPointerMove)
    el.addEventListener('pointerleave', this.onPointerLeave)

    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(container)
    this.fit()
    this.camera.position.copy(OVERVIEW_TARGET).addScaledVector(OVERVIEW_DIR, this.fitDistance(OVERVIEW_RADIUS))
    this.renderer.setAnimationLoop(this.tick)
  }

  setEvents(events: SceneEvents): void {
    this.events = events
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  setAnalysis(a: Analysis): void {
    this.analysis = a
    this.buildMarkers()
    this.buildArcs()
    this.applySelection()
  }

  setSelection(sel: Selection): void {
    this.selection = sel
    this.applySelection()
  }

  setShowBody(on: boolean): void {
    this.car.body.visible = on
  }

  /** Keeps what the camera looks at clear of an overlay covering the bottom `px` of the view. */
  setBottomInset(px: number): void {
    this.bottomInset = px
    this.fit()
  }

  setAllWiring(on: boolean): void {
    this.allWiring = on
    this.applySelection()
  }

  focusPart(id: PartId): void {
    const p = PARTS[id]
    this.flyTo(v(...p.pos), p.dist ?? 0.9, p.view ? v(...p.view) : undefined)
  }

  /** Frames where a code shows together with its likeliest causes. */
  focusCode(code: string): void {
    const f = this.analysis?.faults.find((x) => x.code === code)
    if (!f) return
    const parts: PartId[] = [f.location]
    if (f.info) parts.push(...[...f.info.suspects].sort((a, b) => b.weight - a.weight).slice(0, 3).map((s) => s.part))
    const sphere = new THREE.Box3().setFromPoints(parts.map((p) => v(...PARTS[p].pos))).getBoundingSphere(new THREE.Sphere())
    const view = PARTS[f.location].view
    this.flyTo(sphere.center, this.fitDistance(Math.max(0.45, sphere.radius + 0.2)), view ? v(...view) : undefined)
  }

  /** Frames every fault marker and its label, or the whole car if there are none. */
  focusOverview(): void {
    const pts: THREE.Vector3[] = []
    for (const m of this.markers) {
      const p = v(...PARTS[m.part].pos)
      pts.push(p, p.clone().add(v(0, m.label.position.y + 0.08, 0)))
    }
    if (pts.length === 0) return this.flyTo(OVERVIEW_TARGET, this.fitDistance(OVERVIEW_RADIUS), OVERVIEW_DIR)
    const sphere = new THREE.Box3().setFromPoints(pts).getBoundingSphere(new THREE.Sphere())
    this.flyTo(sphere.center, this.fitDistance(Math.max(0.9, sphere.radius + 0.15)), OVERVIEW_DIR)
  }

  /** How far back a sphere of `radius` fits in view, however narrow the window. */
  private fitDistance(radius: number): number {
    const vert = THREE.MathUtils.degToRad(this.camera.fov) / 2
    const horiz = Math.atan(Math.tan(vert) * this.camera.aspect)
    return radius / Math.sin(Math.min(vert, horiz))
  }

  /** Acts out one step, with the car as the earlier steps left it. */
  playStep(steps: RepairStep[], index: number): void {
    this.clearStep()
    this.rigState = stateBefore(steps, index)
    this.beginFrame()
    this.car.root.updateMatrixWorld(true)
    const anim = makeStepAnim(this.ctx, steps[index])
    this.step = { anim, start: this.elapsed, loops: 0 }
    const f = anim.focus
    const part = f.part ? PARTS[f.part] : null
    const dist = f.dist ?? (f.radius ? this.fitDistance(f.radius) : part?.dist ?? 0.9)
    this.flyTo(f.center, dist, f.view ?? (part?.view ? v(...part.view) : undefined))
    this.applySelection()
  }

  /** Restarts the current step from the beginning. */
  replayStep(): void {
    if (this.step) this.step.start = this.elapsed
  }

  stopPlan(): void {
    this.clearStep()
    this.rigState = NO_STATE
    this.applySelection()
  }

  dispose(): void {
    this.disposed = true
    this.renderer.setAnimationLoop(null)
    this.resize.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('pointermove', this.onPointerMove)
    el.removeEventListener('pointerleave', this.onPointerLeave)
    this.controls.dispose()
    this.clearStep()
    this.clearOverlay()
    this.scene.traverse((o) => {
      if (o instanceof CSS2DObject) o.element.remove()
    })
    disposeTree(this.scene)
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.labels.domElement.remove()
  }

  // ─── Markers, arcs, badges ─────────────────────────────────────────────────

  private clearOverlay(): void {
    for (const m of this.markers) m.label.element.remove()
    for (const b of this.badges) b.element.remove()
    disposeTree(this.overlay)
    this.overlay.clear()
    this.markers = []
    this.badges = []
    this.arcs = []
  }

  private buildMarkers(): void {
    this.clearOverlay()
    const a = this.analysis
    if (!a) return
    // Stagger the pins so neighbouring labels don't sit on top of each other.
    a.locations.forEach((loc, i) => this.markers.push(this.marker(loc.part, 'fault', loc, 0.42 + 0.16 * (i % 3))))
    if (a.commonLink) this.markers.push(this.marker(a.commonLink.part, 'link', null, 0.66))
  }

  private marker(part: PartId, kind: 'fault' | 'link', loc: FaultLocation | null, height: number): Marker {
    const color = kind === 'fault' ? COLORS.fault : COLORS.link
    const p = v(...PARTS[part].pos)
    const group = new THREE.Group()
    group.position.copy(p)
    const halo = glowSprite(color, 0.2)
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0025, 0.0025, height, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthTest: false, toneMapped: false }),
    )
    pin.position.y = height / 2
    pin.renderOrder = 19
    group.add(halo, pin)

    const el = document.createElement('div')
    const inner = document.createElement('div')
    inner.className = 'flex flex-col items-center gap-1 pointer-events-auto select-none'
    el.appendChild(inner)
    const codes = loc?.faults.map((f) => f.code) ?? []
    if (kind === 'fault' && loc) {
      const chips = loc.faults
        .map((f) => {
          const tone = f.active ? 'bg-red-500/90 text-white border-red-300/40' : 'bg-gray-800/90 text-amber-200 border-amber-400/40'
          return `<button data-code="${f.code}" title="${escapeHtml(f.title)}" class="fm-chip px-1.5 py-0.5 rounded border font-mono text-[11px] font-semibold shadow ${tone} hover:brightness-125">${f.code}</button>`
        })
        .join('')
      inner.innerHTML =
        `<div class="flex gap-1">${chips}</div>` +
        `<div class="px-1.5 py-px rounded bg-black/70 text-[10px] text-gray-200 whitespace-nowrap">${PARTS[part].short}</div>`
    } else {
      inner.innerHTML =
        `<button data-part="${part}" class="px-2 py-0.5 rounded border border-amber-300/50 bg-amber-500/90 text-black text-[11px] font-semibold shadow whitespace-nowrap hover:brightness-110">Check first</button>` +
        `<div class="px-1.5 py-px rounded bg-black/70 text-[10px] text-amber-100 whitespace-nowrap">${PARTS[part].short} · shared feed</div>`
    }
    inner.addEventListener('click', (e) => {
      const t = e.target as HTMLElement
      const code = t.closest<HTMLElement>('[data-code]')?.dataset.code
      if (code) return this.events.onCodeClick?.(code)
      this.events.onPartClick?.(part)
    })
    inner.addEventListener('pointerdown', (e) => e.stopPropagation())
    const label = new CSS2DObject(el)
    label.position.set(0, height + 0.05, 0)
    group.add(label)
    this.overlay.add(group)
    return { part, kind, group, halo, pin, label, inner, shift: 0, codes, active: loc?.faults.some((f) => f.active) ?? true }
  }

  /** Arcs from the shared cause to each place it feeds. */
  private buildArcs(): void {
    const link = this.analysis?.commonLink
    if (!link) return
    const from = v(...PARTS[link.part].pos)
    for (const loc of link.locations) {
      const to = v(...PARTS[loc].pos)
      const ctrl = from.clone().lerp(to, 0.5).add(v(0, 0.35 + 0.1 * from.distanceTo(to), 0))
      const curve = new THREE.QuadraticBezierCurve3(from, ctrl, to)
      const mat = new THREE.MeshBasicMaterial({
        color: COLORS.link,
        transparent: true,
        opacity: 0.45,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      })
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0035, 6, false), mat)
      mesh.renderOrder = 18
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.036, 12), mat.clone())
      head.renderOrder = 18
      const end = curve.getPointAt(0.94)
      head.position.copy(end)
      head.quaternion.setFromUnitVectors(v(0, 1, 0), curve.getTangentAt(0.94))
      const sparks = [0, 1, 2].map(() => glowSprite(COLORS.link, 0.05))
      this.overlay.add(mesh, head, ...sparks)
      this.arcs.push({ curve, mesh, head, sparks })
    }
  }

  private applySelection(): void {
    const a = this.analysis
    const { code, part } = this.selection
    const selected = code ? a?.faults.find((f) => f.code === code) ?? null : null
    const playing = this.step !== null

    // Numbered badges on the selected code's likely causes.
    for (const b of this.badges) {
      b.element.remove()
      this.overlay.remove(b)
    }
    this.badges = []
    if (selected?.info && !playing) {
      const ranked = [...selected.info.suspects].sort((x, y) => y.weight - x.weight).slice(0, 4)
      ranked.forEach((s, i) => {
        const el = document.createElement('button')
        el.className =
          'pointer-events-auto w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shadow border ' +
          (i === 0 ? 'bg-amber-400 text-black border-amber-200' : 'bg-gray-900/90 text-amber-200 border-amber-400/60')
        el.textContent = String(i + 1)
        el.title = `${PARTS[s.part].short}: ${Math.round(s.weight * 100)}% · ${s.why}`
        el.addEventListener('click', () => this.events.onPartClick?.(s.part))
        el.addEventListener('pointerdown', (e) => e.stopPropagation())
        const badge = new CSS2DObject(el)
        badge.position.copy(v(...PARTS[s.part].pos)).add(v(0, 0.055, 0))
        this.overlay.add(badge)
        this.badges.push(badge)
      })
    }

    // Wiring: what the faults involve, with the selection brought forward.
    const involved = new Set(a?.circuits ?? [])
    const active = new Set(a?.activeCircuits ?? [])
    const focus = new Set(
      selected?.info?.circuits ??
        (part ? CIRCUIT_IDS.filter((c) => CIRCUITS[c].nodes.includes(part)) : []),
    )
    for (const id of CIRCUIT_IDS) {
      const w = this.wiring.wires[id]
      const inFocus = focus.has(id)
      if (focus.size > 0) {
        w.state = inFocus ? (playing ? 'on' : 'fault') : involved.has(id) || this.allWiring ? 'dim' : 'off'
        // While a repair plays, the wires stay in the background.
        w.emphasis = inFocus ? (playing ? 0.1 : 1) : 0
      } else if (involved.has(id)) {
        w.state = active.has(id) ? 'fault' : 'dim'
        w.emphasis = 0.35
      } else {
        w.state = this.allWiring ? 'on' : 'off'
        w.emphasis = 0
      }
    }
  }

  // ─── Camera ────────────────────────────────────────────────────────────────

  private flyTo(center: THREE.Vector3, dist: number, view?: THREE.Vector3): void {
    const dir = (view ?? this.camera.position.clone().sub(this.controls.target)).clone().normalize()
    this.tween = {
      from: this.camera.position.clone(),
      to: center.clone().addScaledVector(dir, dist),
      fromT: this.controls.target.clone(),
      toT: center.clone(),
      start: this.elapsed,
      dur: 1.1,
    }
  }

  private fit(): void {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(w, h)
    this.labels.setSize(w, h)
    this.camera.aspect = w / h
    // Shift the picture up so its centre sits in the uncovered part.
    if (this.bottomInset > 0) this.camera.setViewOffset(w, h, 0, this.bottomInset / 2, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  // ─── Picking ───────────────────────────────────────────────────────────────

  private pick(): PartId | null {
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects(this.pickables, false)
    for (const h of hits) {
      if (!h.object.visible) continue
      return (h.object.userData.partId as PartId) ?? null
    }
    return null
  }

  private setPointer(e: PointerEvent): void {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY }
  }

  private onPointerUp = (e: PointerEvent) => {
    const d = this.pointerDown
    this.pointerDown = null
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return
    this.setPointer(e)
    this.events.onPartClick?.(this.pick())
  }

  private onPointerMove = (e: PointerEvent) => {
    this.setPointer(e)
    this.hoverDirty = true
  }

  private onPointerLeave = () => {
    this.hovered = null
    this.hoverDirty = false
  }

  // ─── Frame ─────────────────────────────────────────────────────────────────

  private tick = () => {
    if (this.disposed) return
    const dt = Math.min(this.clock.getDelta(), 0.05)
    this.elapsed += dt
    const t = this.elapsed

    if (this.tween) {
      const k = ease(Math.min(1, (t - this.tween.start) / this.tween.dur))
      this.camera.position.lerpVectors(this.tween.from, this.tween.to, k)
      this.controls.target.lerpVectors(this.tween.fromT, this.tween.toT, k)
      if (k >= 1) this.tween = null
    }
    this.controls.update()

    if (this.hoverDirty && !this.pointerDown) {
      this.hoverDirty = false
      this.hovered = this.pick()
      this.renderer.domElement.style.cursor = this.hovered ? 'pointer' : 'grab'
    }

    this.beginFrame()
    this.highlight(t)
    this.wiring.update(t, this.camera.position)

    if (this.step) {
      const s = this.step
      let local = t - s.start
      if (local > s.anim.duration + HOLD) {
        s.loops += 1
        s.start = t
        local = 0
        this.events.onStepLoop?.(s.loops)
      }
      s.anim.update(Math.min(local, s.anim.duration))
    }

    this.endFrame()
    this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    this.declutter()
  }

  /** Slides marker labels up until none overlap on screen. */
  private declutter(): void {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    const p = new THREE.Vector3()
    const items = this.markers.map((m) => {
      m.label.getWorldPosition(p).project(this.camera)
      return { m, x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, w: m.inner.offsetWidth + 6, h: m.inner.offsetHeight + 4 }
    })
    // Lowest on screen first; anything above it that collides moves higher.
    items.sort((a, b) => b.y - a.y)
    const placed: { l: number; r: number; t: number; b: number }[] = []
    for (const it of items) {
      let y = it.y
      for (let guard = 0; guard < 8; guard++) {
        const hit = placed.find((r) => it.x - it.w / 2 < r.r && it.x + it.w / 2 > r.l && y - it.h / 2 < r.b && y + it.h / 2 > r.t)
        if (!hit) break
        y = hit.t - it.h / 2
      }
      placed.push({ l: it.x - it.w / 2, r: it.x + it.w / 2, t: y - it.h / 2, b: y + it.h / 2 })
      const shift = Math.round(y - it.y)
      if (shift !== it.m.shift) {
        it.m.shift = shift
        it.m.inner.style.transform = shift ? `translateY(${shift}px)` : ''
      }
    }
  }

  /** Puts every part back where it belongs, given what earlier steps did. */
  private beginFrame(): void {
    for (const rig of Object.values(this.car.parts)) {
      rig.group.position.copy(rig.basePos)
      rig.group.quaternion.copy(rig.baseQuat)
      rig.group.scale.setScalar(1)
      if (rig.plug && rig.unplugAxis) {
        const out = this.rigState.unplugged.includes(rig.id) ? UNPLUG_DIST : 0
        rig.plug.position.copy(this.plugHome.get(rig.id)!).addScaledVector(rig.unplugAxis, out)
      }
    }
    this.glowMap.clear()
    this.tintMap.clear()
    this.fadeMap.clear()
    for (const id of this.rigState.replaced) this.tint(id, COLORS.ok, 0.25)
    this.lidOpen = 0
    this.warning = this.rigState.cleared ? 0 : 1
    this.cleared = this.rigState.cleared ? 1 : 0
    for (const w of this.car.wheels) w.rotation.z = 0
    this.grid.position.x = 0
    this.tools.hideAll()
    ;(this.tools.halo.material as THREE.SpriteMaterial).color.setHex(COLORS.accent)
  }

  private highlight(t: number): void {
    const a = this.analysis
    const { code, part } = this.selection
    const playing = this.step !== null
    const selected = code ? a?.faults.find((f) => f.code === code) ?? null : null
    const pulse = 0.5 + 0.5 * Math.sin(t * 3)

    for (const m of this.markers) {
      const isSelected = selected ? m.codes.includes(selected.code) : m.kind === 'link' && part === m.part
      const dimmed = playing || (selected !== null && !isSelected) || (part !== null && !selected && m.part !== part)
      const ok = this.cleared > 0.5 && m.kind === 'fault'
      const color = ok ? COLORS.ok : m.kind === 'fault' ? (m.active ? COLORS.fault : COLORS.link) : COLORS.link
      const haloMat = m.halo.material as THREE.SpriteMaterial
      haloMat.color.setHex(color)
      haloMat.opacity = dimmed ? 0.25 : 0.65 + 0.35 * pulse
      // Shrink up close so the glow marks the part instead of filling the view.
      const near = Math.min(1, this.camera.position.distanceTo(m.group.position) / 3)
      m.halo.scale.setScalar((isSelected ? 0.26 : 0.18) * (0.85 + 0.3 * pulse) * (0.3 + 0.7 * near))
      const pinMat = m.pin.material as THREE.MeshBasicMaterial
      pinMat.color.setHex(color)
      pinMat.opacity = dimmed ? 0.2 : 0.65
      m.label.element.style.opacity = dimmed ? '0.45' : '1'
      if (m.kind === 'fault') {
        for (const chip of m.label.element.querySelectorAll<HTMLElement>('.fm-chip')) {
          chip.style.background = ok ? '#16a34a' : ''
          chip.style.outline = selected?.code === chip.dataset.code ? '2px solid white' : ''
        }
      }
      if (m.kind === 'fault' && m.active && !ok) {
        this.glow(m.part, COLORS.fault, playing ? 0.05 : dimmed ? 0.12 : 0.35 + 0.3 * pulse)
      } else if (ok) {
        this.glow(m.part, COLORS.ok, 0.25)
      } else {
        this.glow(m.part, COLORS.link, (dimmed ? 0.12 : 0.3) + (dimmed ? 0 : 0.3 * pulse))
      }
    }

    const linkCodes = new Set(a?.commonLink?.codes ?? [])
    const arcsDim = playing || (selected !== null && !linkCodes.has(selected.code))
    for (const arc of this.arcs) {
      ;(arc.mesh.material as THREE.MeshBasicMaterial).opacity = arcsDim ? 0.12 : 0.5
      ;(arc.head.material as THREE.MeshBasicMaterial).opacity = arcsDim ? 0.12 : 0.85
      arc.sparks.forEach((s, i) => {
        s.visible = !arcsDim
        if (arcsDim) return
        s.position.copy(arc.curve.getPointAt((t * 0.35 + i / arc.sparks.length) % 1))
        s.scale.setScalar(0.05 * (0.4 + 0.6 * Math.min(1, this.camera.position.distanceTo(s.position) / 3)))
      })
    }

    if (part && !playing) this.glow(part, COLORS.accent, 0.4 + 0.2 * pulse)
    if (this.hovered && this.hovered !== part) this.glow(this.hovered, 0xffffff, 0.18)

    if (this.hovered) {
      this.hoverLabel.visible = true
      this.hoverLabel.element.textContent = PARTS[this.hovered].short
      this.hoverLabel.position.copy(v(...PARTS[this.hovered].pos)).add(v(0, 0.08, 0))
    } else {
      this.hoverLabel.visible = false
    }
  }

  /** Writes this frame's glow, tint and fade onto the materials. */
  private endFrame(): void {
    for (const id of PART_IDS) {
      const rig = this.car.parts[id]
      const g = this.glowMap.get(id)
      const tint = this.tintMap.get(id)
      const fade = this.fadeMap.get(id) ?? 1
      for (const mesh of rig.meshes) {
        if (mesh.userData.keepColor) continue
        const base = mesh.userData.base as MeshBase
        const m = mesh.material as THREE.MeshStandardMaterial
        m.color.copy(base.color)
        if (tint) m.color.lerp(tint.color, tint.amount)
        if (m.emissive) {
          if (g) {
            m.emissive.setHex(g.color)
            m.emissiveIntensity = g.intensity
          } else {
            m.emissive.setHex(0x000000)
          }
        }
        const opacity = base.opacity * fade
        const transparent = base.transparent || opacity < 0.999
        if (m.transparent !== transparent) {
          m.transparent = transparent
          m.needsUpdate = true
        }
        m.opacity = opacity
        m.depthWrite = base.depthWrite && opacity > 0.98
      }
    }

    const box = this.car.parts.fuse_box
    if (box.lid) {
      box.lid.position.copy(this.lidHome).add(v(0, LID_LIFT * this.lidOpen, 0))
      const lidMesh = box.lid.children[0] as THREE.Mesh
      const m = lidMesh.material as THREE.MeshStandardMaterial
      m.opacity = (lidMesh.userData.base as MeshBase).opacity * (1 - 0.8 * this.lidOpen)
    }
    const light = this.car.parts.cluster.light
    if (light) {
      ;(light.material as THREE.MeshBasicMaterial).color.setHex(COLORS.link).lerp(new THREE.Color(0x1a1d23), 1 - this.warning)
    }
  }

  private glow(id: PartId, color: number, intensity: number): void {
    const cur = this.glowMap.get(id)
    if (!cur || intensity >= cur.intensity) this.glowMap.set(id, { color, intensity })
  }

  private tint(id: PartId, color: number, amount: number): void {
    this.tintMap.set(id, { color: new THREE.Color(color), amount })
  }

  private clearStep(): void {
    for (const l of this.stepLabels) {
      l.element.remove()
      l.removeFromParent()
    }
    this.stepLabels = []
    this.step = null
  }

  /** What step animations can do to the scene. */
  private readonly ctx: StepCtx = {
    // Set in the constructor, once the car is built.
    rig: null as unknown as CarRig,
    tools: this.tools,
    camera: this.camera,
    partPos: (id) => v(...PARTS[id].pos),
    pinPos: (id, half, i) => {
      const rig: PartRig = this.car.parts[id]
      const pins = half === 'plug' ? rig.plugPins : rig.socketPins
      const pin = pins?.[i]
      if (!pin) return v(...PARTS[id].pos)
      pin.updateWorldMatrix(true, false)
      return pin.getWorldPosition(new THREE.Vector3())
    },
    glow: (id, color, intensity) => this.glow(id, color, intensity),
    tint: (id, color, amount) => this.tint(id, color, amount),
    fade: (id, opacity) => this.fadeMap.set(id, opacity),
    move: (id, offset, turn, scale) => {
      const rig = this.car.parts[id]
      rig.group.position.copy(rig.basePos).add(offset)
      if (turn) rig.group.quaternion.copy(rig.baseQuat).multiply(new THREE.Quaternion().setFromEuler(turn))
      if (scale !== undefined) rig.group.scale.setScalar(scale)
    },
    setPlug: (id, dist) => {
      const rig = this.car.parts[id]
      if (rig.plug && rig.unplugAxis) rig.plug.position.copy(this.plugHome.get(id)!).addScaledVector(rig.unplugAxis, dist)
    },
    setLid: (open) => (this.lidOpen = open),
    setWarningLight: (on) => (this.warning = on),
    setCleared: (amount) => (this.cleared = Math.max(this.cleared, amount)),
    setWheels: (angle, road) => {
      for (const w of this.car.wheels) w.rotation.z = angle
      this.grid.position.x = -(road % 0.25)
    },
    label: (html, at, tone = 'info') => {
      const el = document.createElement('div')
      el.className = `max-w-[240px] px-2 py-1 rounded-md bg-black/80 text-white text-[11px] leading-snug border-l-2 shadow-lg ${TONE_CLASS[tone]}`
      el.innerHTML = html
      const obj = new CSS2DObject(el)
      obj.position.copy(at)
      obj.visible = false
      this.scene.add(obj)
      this.stepLabels.push(obj)
      return obj
    },
    isUnplugged: (id) => this.rigState.unplugged.includes(id),
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}

/** A soft dark patch under the car. */
function shadowDisc(): THREE.Mesh {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,0.55)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 2.6),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.002
  return mesh
}
