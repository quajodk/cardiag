import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Small building blocks shared by the car model, the wiring and the tools.

export const COLORS = {
  bg: 0x0f1115,
  fault: 0xef4444,
  link: 0xf59e0b,
  ok: 0x22c55e,
  power: 0xfbbf24,
  signal: 0x22d3ee,
  accent: 0x3b82f6,
  bodyEdge: 0x60a5fa,
  inspect: 0x93c5fd,
} as const

export function mat(color: number, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15, ...opts })
}

export const metal = (color: number) => mat(color, { metalness: 0.75, roughness: 0.35 })
export const plastic = (color: number) => mat(color, { metalness: 0.05, roughness: 0.7 })

/** Makes a material see-through. */
export function seeThrough<M extends THREE.Material>(m: M, opacity: number, depthWrite = true): M {
  m.transparent = true
  m.opacity = opacity
  m.depthWrite = depthWrite
  return m
}

export function glowMat(color: number, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false })
}

type Axis = 'x' | 'y' | 'z'

export function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z)
  return o
}

export function box(w: number, h: number, d: number, m: THREE.Material, radius = 0): THREE.Mesh {
  const g = radius > 0 ? new RoundedBoxGeometry(w, h, d, 3, radius) : new THREE.BoxGeometry(w, h, d)
  return new THREE.Mesh(g, m)
}

/** A cylinder along the given axis. */
export function cyl(r: number, len: number, m: THREE.Material, axis: Axis = 'y', segments = 24, rBottom = r): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, rBottom, len, segments), m)
  if (axis === 'x') mesh.rotation.z = Math.PI / 2
  if (axis === 'z') mesh.rotation.x = Math.PI / 2
  return mesh
}

export function v(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z)
}

export function tube(points: THREE.Vector3[], radius: number, m: THREE.Material, radial = 8): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
  const segs = Math.max(8, Math.ceil(curve.getLength() * 60))
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, radial, false), m)
}

let glowTexture: THREE.Texture | null = null

/** A soft round dot, for halos and moving sparks. */
export function glowTex(): THREE.Texture {
  if (glowTexture) return glowTexture
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.8)')
  grad.addColorStop(0.6, 'rgba(255,255,255,0.18)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  glowTexture = new THREE.CanvasTexture(c)
  glowTexture.colorSpace = THREE.SRGBColorSpace
  return glowTexture
}

/** A glowing sprite drawn over everything, so it shows through the engine. */
export function glowSprite(color: number, size: number, opacity = 1): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex(),
      color,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  s.scale.setScalar(size)
  s.renderOrder = 20
  return s
}

// ─── Animation helpers ───────────────────────────────────────────────────────

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** Progress through [a, b] as 0..1. */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))

export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

/** 0 → 1 → 0 over [a, b], for things that appear and then go. */
export function bump(t: number, a: number, b: number, fade = 0.25): number {
  const len = b - a
  return Math.min(span(t, a, a + len * fade), 1 - span(t, b - len * fade, b))
}

export function disposeTree(o: THREE.Object3D): void {
  o.traverse((c) => {
    const m = c as THREE.Mesh
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const x of mats) {
      for (const k of Object.keys(x)) {
        const val = (x as any)[k]
        if (val instanceof THREE.Texture && val !== glowTexture) val.dispose()
      }
      x.dispose()
    }
  })
}
