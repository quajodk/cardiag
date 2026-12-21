import * as THREE from 'three'
import type { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import type { RepairStep } from '../../diagnosis/knowledge'
import { CONNECTOR_OF, type PartId } from '../../diagnosis/parts'
import type { CarRig } from './carModel'
import { UNPLUG_DIST } from './carModel'
import { bump, COLORS, ease, easeOut, span, v } from './kit'
import type { Tools } from './tools'

// What each repair action looks like. An animation is a pure function of the
// time since the step started: the scene resets the car every frame, then the
// animation poses it, so steps loop and replay without drift.

export interface StepCtx {
  rig: CarRig
  tools: Tools
  camera: THREE.PerspectiveCamera
  /** World position of a part. */
  partPos(id: PartId): THREE.Vector3
  /** World position of a plug's pin: the harness half ('plug') or the part's half ('socket'). */
  pinPos(id: PartId, half: 'plug' | 'socket', i: number): THREE.Vector3
  glow(id: PartId, color: number, intensity: number): void
  tint(id: PartId, color: number, amount: number): void
  fade(id: PartId, opacity: number): void
  /** Moves a part by `offset` (world) and turns it by `turn` (local Euler). */
  move(id: PartId, offset: THREE.Vector3, turn?: THREE.Euler, scale?: number): void
  /** How far a plug is pulled off, in metres. */
  setPlug(id: PartId, dist: number): void
  /** Fuse box lid: 0 shut, 1 off. */
  setLid(open: number): void
  /** Check-engine light: 1 on, 0 off. */
  setWarningLight(on: number): void
  /** Fault markers: 0 red, 1 green (codes cleared). */
  setCleared(amount: number): void
  setWheels(angle: number, road: number): void
  label(html: string, at: THREE.Vector3, tone?: LabelTone): CSS2DObject
  isUnplugged(id: PartId): boolean
}

export type LabelTone = 'info' | 'ok' | 'warn'

export interface StepAnim {
  /** Seconds of motion; the scene then holds the last frame before looping. */
  duration: number
  /**
   * Where the camera should look: from `dist` metres, or far enough back that
   * a sphere of `radius` fits the view, or as `part` is usually framed.
   */
  focus: { center: THREE.Vector3; dist?: number; radius?: number; view?: THREE.Vector3; part?: PartId }
  update(t: number): void
}

const UP = v(0, 1, 0)

export function makeStepAnim(ctx: StepCtx, step: RepairStep): StepAnim {
  const build = ANIMS[step.action] ?? locate
  return build(ctx, step)
}

type Builder = (ctx: StepCtx, step: RepairStep) => StepAnim

/** Label element contents: a tick or a cross, then text. */
function says(text: string, ok = true): string {
  const mark = ok ? '✓' : '•'
  return `<span class="opacity-80 mr-1">${mark}</span>${escape(text)}`
}

function escape(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}

function show(label: CSS2DObject, alpha: number): void {
  label.visible = alpha > 0.01
  label.element.style.opacity = alpha.toFixed(2)
}

/** A reading such as "12.4 V", split so the meter can count up to it. */
export function parseReading(r: string | undefined): { value: number; unit: string; decimals: number } | null {
  const m = r?.match(/^(-?\d+(?:\.(\d+))?)\s*(.*)$/)
  if (!m) return null
  return { value: parseFloat(m[1]), unit: m[3], decimals: m[2]?.length ?? 0 }
}

function cameraRight(camera: THREE.Camera): THREE.Vector3 {
  return new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
}

function towardCamera(camera: THREE.Camera, from: THREE.Vector3): THREE.Vector3 {
  return camera.position.clone().sub(from).normalize()
}

function partFocus(ctx: StepCtx, id: PartId): StepAnim['focus'] {
  return { center: ctx.partPos(id), part: id }
}

// ─── Showing where ───────────────────────────────────────────────────────────

const locate: Builder = (ctx, step) => {
  const p = ctx.partPos(step.target)
  const tag = ctx.label(says(step.title, false), p.clone().addScaledVector(UP, 0.2), 'info')
  return {
    duration: 2.4,
    focus: partFocus(ctx, step.target),
    update(t) {
      const { arrow, halo } = ctx.tools
      arrow.visible = true
      arrow.position.copy(p).addScaledVector(UP, 0.04 + 0.025 * (1 + Math.sin(t * 5)))
      halo.visible = true
      halo.position.copy(p)
      halo.scale.setScalar(0.14 + 0.05 * Math.sin(t * 5))
      ctx.glow(step.target, COLORS.accent, 0.5 + 0.3 * Math.sin(t * 5))
      show(tag, span(t, 0.4, 0.8))
    },
  }
}

const inspect: Builder = (ctx, step) => {
  const p = ctx.partPos(step.target)
  const tag = ctx.label(says(step.expect ?? 'Look closely', false), p.clone().addScaledVector(UP, 0.12), 'info')
  return {
    duration: 3.4,
    focus: partFocus(ctx, step.target),
    update(t) {
      const { magnifier } = ctx.tools
      const toCam = towardCamera(ctx.camera, p)
      const right = cameraRight(ctx.camera)
      const a = t * 1.8
      magnifier.group.visible = true
      magnifier.group.position
        .copy(p)
        .addScaledVector(toCam, 0.06)
        .addScaledVector(right, 0.05 * Math.cos(a))
        .addScaledVector(UP, 0.015 + 0.03 * Math.sin(a))
      magnifier.group.lookAt(ctx.camera.position)
      ctx.glow(step.target, COLORS.inspect, 0.35 + 0.25 * Math.sin(t * 4))
      show(tag, span(t, 1.2, 1.6))
    },
  }
}

// ─── Fuses ───────────────────────────────────────────────────────────────────

const checkFuse: Builder = (ctx, step) => {
  const p = ctx.partPos(step.target)
  const tag = ctx.label(says(step.expect ?? 'Fuse OK'), p.clone().addScaledVector(UP, 0.16), 'ok')
  return {
    duration: 4.4,
    focus: partFocus(ctx, step.target),
    update(t) {
      const lid = ease(span(t, 0, 0.6)) * (1 - ease(span(t, 3.8, 4.4)))
      ctx.setLid(lid)
      const lift = ease(span(t, 0.6, 1.4)) * (1 - ease(span(t, 3.0, 3.7)))
      const toCam = towardCamera(ctx.camera, p)
      const yaw = Math.atan2(-toCam.z, toCam.x)
      ctx.move(
        step.target,
        UP.clone().multiplyScalar(0.1 * lift).addScaledVector(toCam, 0.05 * lift),
        new THREE.Euler(0, yaw * lift, 0),
        1 + 0.9 * lift,
      )
      const checking = bump(t, 1.5, 3.2)
      if (checking > 0) ctx.glow(step.target, COLORS.ok, (0.4 + 0.3 * Math.sin(t * 6)) * checking)
      show(tag, checking)
    },
  }
}

// ─── Plugs ───────────────────────────────────────────────────────────────────

const unplug: Builder = (ctx, step) => {
  const p = ctx.partPos(step.target)
  const tag = ctx.label(says('Unplugged: test the harness side', false), p.clone().addScaledVector(UP, 0.1), 'info')
  return {
    duration: 2.6,
    focus: partFocus(ctx, step.target),
    update(t) {
      const press = bump(t, 0, 0.7)
      ctx.glow(step.target, COLORS.accent, 0.6 * press)
      ctx.setPlug(step.target, UNPLUG_DIST * ease(span(t, 0.5, 1.4)))
      show(tag, span(t, 1.4, 1.8))
    },
  }
}

const reconnect: Builder = (ctx, step) => {
  const p = ctx.partPos(step.target)
  const tag = ctx.label(says('Click: latched'), p.clone().addScaledVector(UP, 0.1), 'ok')
  const start = ctx.isUnplugged(step.target) ? UNPLUG_DIST : UNPLUG_DIST * 0.5
  return {
    duration: 2.2,
    focus: partFocus(ctx, step.target),
    update(t) {
      ctx.setPlug(step.target, start * (1 - ease(span(t, 0.2, 1.1))))
      const click = bump(t, 1.05, 1.8, 0.15)
      ctx.glow(step.target, COLORS.ok, 0.8 * click)
      const { halo } = ctx.tools
      if (click > 0) {
        halo.visible = true
        halo.position.copy(p)
        halo.scale.setScalar(0.06 + 0.18 * span(t, 1.05, 1.8))
        ;(halo.material as THREE.SpriteMaterial).color.setHex(COLORS.ok)
      }
      show(tag, span(t, 1.1, 1.4))
    },
  }
}

const wiggle: Builder = (ctx, step) => {
  const p = ctx.partPos(step.target)
  const r = parseReading(step.reading)
  const tag = ctx.label('', p.clone().addScaledVector(UP, 0.12), 'ok')
  const points = (t: number) =>
    Array.from({ length: 24 }, (_, i) => {
      const y = 14 + 2 * Math.sin(i * 1.3 + t * 9) * Math.sin(i * 0.7)
      return `${i * 4},${y.toFixed(1)}`
    }).join(' ')
  return {
    duration: 3.6,
    focus: partFocus(ctx, step.target),
    update(t) {
      const shake = bump(t, 0.3, 3.0, 0.1)
      ctx.move(step.target, new THREE.Vector3(), new THREE.Euler(0.18 * Math.sin(t * 30) * shake, 0, 0.12 * Math.cos(t * 23) * shake))
      ctx.glow(step.target, COLORS.inspect, 0.3 * shake)
      const value = r ? `${r.value.toFixed(r.decimals)} ${r.unit}` : step.reading ?? ''
      tag.element.innerHTML =
        `<div class="text-[10px] uppercase tracking-wide opacity-70">Live data</div>` +
        `<div class="flex items-center gap-2"><span class="font-mono">${escape(value)}</span>` +
        `<svg width="92" height="28" viewBox="0 0 92 28"><polyline fill="none" stroke="#22c55e" stroke-width="2" points="${points(t)}"/></svg>` +
        `<span>steady ✓</span></div>`
      show(tag, span(t, 0.4, 0.8))
    },
  }
}

// ─── Meter tests ─────────────────────────────────────────────────────────────

/** Where the meter's probes go for a test at `target`. */
function probePoints(ctx: StepCtx, step: RepairStep): [THREE.Vector3, THREE.Vector3] {
  const t = step.target
  const plugOf = CONNECTOR_OF[t]
  switch (step.action) {
    case 'measure-resistance':
      // Across the part's own two pins, at its half of the plug.
      if (plugOf) return [ctx.pinPos(plugOf, 'socket', 0), ctx.pinPos(plugOf, 'socket', 1)]
      if (ctx.rig.parts[t].socketPins) return [ctx.pinPos(t, 'socket', 0), ctx.pinPos(t, 'socket', 1)]
      break
    case 'continuity': {
      const a = ctx.rig.parts[t].plugPins ? ctx.pinPos(t, 'plug', 0) : ctx.partPos(t)
      const b = ctx.partPos(step.target2 ?? 'ecm').add(v(0.1, 0, 0.035))
      return [a, b]
    }
    case 'measure-voltage': {
      const a = ctx.rig.parts[t].plugPins ? ctx.pinPos(t, 'plug', 0) : ctx.partPos(t)
      // Black lead on bare metal nearby.
      return [a, a.clone().add(v(-0.04, -0.07, -0.05))]
    }
  }
  const p = ctx.partPos(t)
  return [p.clone().add(v(0, 0, 0.01)), p.clone().add(v(0, 0, -0.01))]
}

const meterTest: Builder = (ctx, step) => {
  const [a, b] = probePoints(ctx, step)
  const r = parseReading(step.reading)
  const mid = a.clone().lerp(b, 0.5)
  const spread = a.distanceTo(b)
  const continuity = step.action === 'continuity'
  const idle = step.action === 'measure-voltage' ? '0.00' : 'OL'
  const unit = r?.unit ?? ''
  const tag = ctx.label(says(step.expect ?? 'Reading OK'), mid.clone().addScaledVector(UP, 0.12 + spread * 0.2), 'ok')

  let wire: THREE.QuadraticBezierCurve3 | null = null
  if (continuity) {
    wire = new THREE.QuadraticBezierCurve3(a, mid.clone().addScaledVector(UP, 0.12 + spread * 0.25), b)
    ctx.tools.setPath(wire, `${step.target}>${step.target2}`)
  }

  return {
    duration: continuity ? 4.6 : 4.0,
    focus: continuity
      ? { center: mid, radius: Math.max(0.25, spread * 0.6), view: v(0.3, 1, 0.2) }
      : { center: mid, part: step.action === 'measure-resistance' ? CONNECTOR_OF[step.target] ?? step.target : step.target },
    update(t) {
      const { meter } = ctx.tools
      meter.group.visible = true
      meter.placeBody(mid, ctx.camera)
      // Probes come in from either side, so they are seen side-on.
      const approach = easeOut(span(t, 0.2, 1.0))
      const right = cameraRight(ctx.camera)
      const fromA = right.clone().add(v(0, 0.7, 0)).normalize()
      const fromB = right.clone().negate().add(v(0, 0.7, 0)).normalize()
      meter.probes[0].place(a.clone().addScaledVector(fromA, 0.12 * (1 - approach)), fromA)
      meter.probes[1].place(b.clone().addScaledVector(fromB, 0.12 * (1 - approach)), fromB)
      meter.updateLeads()

      let text = `${idle} ${unit}`.trim()
      if (t > 1.0 && r) {
        const p = span(t, 1.0, 2.0)
        if (step.action === 'measure-voltage') {
          text = `${(r.value * easeOut(p)).toFixed(r.decimals)} ${unit}`
        } else if (p < 1) {
          // Resistance settles from a jumpy reading.
          text = `${(r.value * (1 + 0.6 * Math.abs(Math.sin(t * 13)) * (1 - p))).toFixed(r.decimals)} ${unit}`
        } else {
          text = `${r.value.toFixed(r.decimals)} ${unit}`
        }
      } else if (t > 1.0 && step.reading) {
        text = step.reading
      }
      meter.setDisplay(text)

      if (continuity && wire && t > 1.0) {
        ctx.tools.path.visible = true
        for (let i = 0; i < 3; i++) ctx.tools.bead(i, wire.getPointAt(((t - 1.0) * 0.7 + i / 3) % 1), COLORS.signal, 0.05)
      }
      ctx.glow(step.target, COLORS.accent, 0.25 * approach)
      show(tag, span(t, 2.1, 2.5))
    },
  }
}

const jumperTest: Builder = (ctx, step) => {
  const t0 = step.target
  const a = ctx.pinPos(t0, 'plug', 0)
  const b = ctx.pinPos(t0, 'plug', 1)
  const ecm = ctx.partPos('ecm')
  const from = ctx.partPos(t0)
  const signal = new THREE.QuadraticBezierCurve3(from, from.clone().lerp(ecm, 0.5).addScaledVector(UP, 0.2), ecm)
  ctx.tools.setPath(signal, `${t0}>ecm-jumper`)
  const tag = ctx.label(
    says(`CarDiag reads ${step.reading ?? 'the jumped value'}: wiring good`),
    from.clone().addScaledVector(UP, 0.14),
    'ok',
  )
  return {
    duration: 4.4,
    focus: partFocus(ctx, t0),
    update(t) {
      if (!ctx.isUnplugged(t0)) ctx.setPlug(t0, UNPLUG_DIST)
      ctx.tools.setJumper(a, b, ease(span(t, 0.3, 1.2)))
      if (t > 1.3) {
        ctx.tools.path.visible = true
        for (let i = 0; i < 3; i++) ctx.tools.bead(i, signal.getPointAt(((t - 1.3) * 0.6 + i / 3) % 1), COLORS.signal, 0.05)
        ctx.glow('ecm', COLORS.signal, 0.3 + 0.2 * Math.sin(t * 6))
      }
      show(tag, span(t, 2.0, 2.4))
    },
  }
}

// ─── Parts ───────────────────────────────────────────────────────────────────

const replace: Builder = (ctx, step) => {
  const id = step.target
  const p = ctx.partPos(id)
  const tag = ctx.label(says('New part fitted'), p.clone().addScaledVector(UP, 0.14), 'ok')
  return {
    duration: 3.8,
    focus: partFocus(ctx, id),
    update(t) {
      const toCam = towardCamera(ctx.camera, p)
      const away = UP.clone().multiplyScalar(0.22).addScaledVector(toCam, 0.08)
      if (t < 1.4) {
        // The old part comes out, greying and fading.
        const out = ease(span(t, 0.2, 1.1))
        ctx.move(id, away.clone().multiplyScalar(out))
        ctx.tint(id, 0x6b7280, 0.7 * out)
        ctx.fade(id, 1 - 0.85 * span(t, 0.6, 1.3))
      } else {
        // The new one goes in.
        const inn = easeOut(span(t, 1.4, 2.4))
        ctx.move(id, away.clone().multiplyScalar(1 - inn))
        ctx.tint(id, COLORS.ok, 0.35)
        ctx.fade(id, 0.3 + 0.7 * span(t, 1.4, 1.8))
        const flash = bump(t, 2.3, 3.3, 0.2)
        ctx.glow(id, COLORS.ok, 0.9 * flash)
      }
      show(tag, span(t, 2.4, 2.8))
    },
  }
}

// ─── The diagnostic port ─────────────────────────────────────────────────────

const scanAbs: Builder = (ctx, step) => {
  const dongle = ctx.rig.dongle.getWorldPosition(new THREE.Vector3())
  const target = ctx.partPos(step.target)
  const link = new THREE.QuadraticBezierCurve3(dongle, dongle.clone().lerp(target, 0.5).addScaledVector(UP, 0.45), target)
  ctx.tools.setPath(link, `obd>${step.target}`)
  const tag = ctx.label(says('Read ABS codes here: needs an ABS-capable scanner', false), target.clone().addScaledVector(UP, 0.14), 'info')
  return {
    duration: 3.6,
    focus: { center: dongle.clone().lerp(target, 0.5), radius: dongle.distanceTo(target) * 0.6, view: v(-0.2, 1, 0.5) },
    update(t) {
      ctx.tools.waves(dongle, t, ctx.camera)
      ctx.tools.path.visible = true
      for (let i = 0; i < 3; i++) ctx.tools.bead(i, link.getPointAt((t * 0.5 + i / 3) % 1), COLORS.accent, 0.06)
      ctx.glow(step.target, COLORS.accent, 0.3 + 0.25 * Math.sin(t * 5))
      show(tag, span(t, 1.0, 1.4))
    },
  }
}

const clearCodes: Builder = (ctx, step) => {
  const dongle = ctx.rig.dongle.getWorldPosition(new THREE.Vector3())
  const ecm = ctx.partPos('ecm')
  const cluster = ctx.partPos('cluster')
  const link = new THREE.QuadraticBezierCurve3(dongle, dongle.clone().lerp(ecm, 0.5).addScaledVector(UP, 0.35), ecm)
  ctx.tools.setPath(link, 'obd>ecm')
  const tag = ctx.label(says(step.expect ?? 'Codes cleared'), cluster.clone().lerp(dongle, 0.45), 'ok')
  return {
    duration: 4.0,
    // From above the driver's head, looking over the wheel at the cluster.
    focus: { center: cluster.clone().lerp(dongle, 0.35), dist: 1.05, view: v(-1, 0.8, -0.05) },
    update(t) {
      ctx.tools.waves(dongle, t, ctx.camera, 1 - span(t, 1.4, 1.8))
      if (t > 0.4 && t < 1.6) {
        ctx.tools.path.visible = true
        ctx.tools.bead(0, link.getPointAt(span(t, 0.4, 1.4)), COLORS.accent, 0.07)
      }
      ctx.glow('ecm', COLORS.accent, 0.5 * bump(t, 1.2, 1.9))
      const off = span(t, 1.6, 2.0)
      ctx.setWarningLight(1 - off)
      ctx.setCleared(span(t, 1.6, 2.4))
      show(tag, span(t, 1.8, 2.2))
    },
  }
}

const testDrive: Builder = (ctx, step) => {
  const tag = ctx.label(says(step.expect ?? 'No codes come back'), v(0.2, 1.75, 0), 'ok')
  return {
    duration: 4.8,
    focus: { center: v(0, 0.6, 0), radius: 2.5, view: v(0.25, 0.32, 1) },
    update(t) {
      const drive = 1 - ease(span(t, 3.6, 4.6))
      // Speed up, cruise, slow down: integrate so the wheels don't jump.
      const dist = 3 * Math.min(t, 3.6) + (t > 3.6 ? 3 * (t - 3.6) * (1 - span(t, 3.6, 4.6) / 2) : 0)
      ctx.setWheels(-dist / 0.31, dist)
      if (drive > 0.05) ctx.tools.exhaust(ctx.rig.tailpipe, t)
      ctx.glow(step.target, COLORS.accent, 0.2)
      show(tag, span(t, 3.4, 3.8))
    },
  }
}

const ANIMS: Partial<Record<RepairStep['action'], Builder>> = {
  locate,
  inspect,
  'check-fuse': checkFuse,
  unplug,
  reconnect,
  wiggle,
  'measure-voltage': meterTest,
  'measure-resistance': meterTest,
  continuity: meterTest,
  'jumper-test': jumperTest,
  replace,
  'scan-abs': scanAbs,
  'clear-codes': clearCodes,
  'test-drive': testDrive,
}
