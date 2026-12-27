import { Group, Mesh, MeshBasicMaterial } from 'three'
import type { BufferGeometry, Object3D } from 'three'
import type { Item } from './game/Shift'
import { KINDS } from './game/Traffic'
import type { Kind } from './game/Traffic'
import { clamp, CAPACITY, TUNING } from './game/Vehicle'
import type { Vehicle } from './game/Vehicle'
import { Batch, flat, shade } from './world/Shapes'
import { SKIPS } from './world/Streets'

const RED = 0xdf3b30
export const DARK = 0x26272d, STEEL = 0x8f949c, CREAM = 0xf3ead6, GLASS = 0x2c3f4d
/** How far the bed and cab stand above the chassis (m), and the underside of the bed in the body's own frame. */
const RAISE = 0.4, UNDER = 0.85, WHEEL = 0.52
const paint = flat() // shared by everything that moves
/** Moving things are lifted and warmed at night, so the truck and its boxes still stand out. */
export const vehicleMood = (glow: number) => { paint.color.setRGB(1 + glow * 1.5, 1 + glow * 1.05, 1 + glow * 0.55) }
const lamps = { head: new MeshBasicMaterial({ color: 0xfff2cf }), tail: new MeshBasicMaterial({ color: 0x7a1d1a }) }
export const solid = (b: Batch) => b.mesh(paint)

export function wheel(r: number, w: number, hub: number) {
  const b = new Batch()
  b.cylinder(DARK, r, w, { x: -w / 2, rz: -Math.PI / 2 }, 14).cylinder(hub, r * 0.55, w + 0.05, { x: -w / 2 - 0.025, rz: -Math.PI / 2 }, 8).box(STEEL, w + 0.08, r * 0.9, 0.12, { y: -r * 0.45 })
  return b.geometry()
}
/** Where each thing sits on the bed: [x, y, z, size, turn]. Three across the bottom, then ever smaller, so that they all show from above. */
const SLOTS: [number, number, number, number, number][] = [
  [0, 1.12, -2.75, 2.4, 0.02], [0, 1.12, -1.02, 2.4, -0.02], [0, 1.12, 0.7, 2.4, 0.03], [0.07, 2.32, -2.45, 2.2, -0.05], [-0.06, 2.32, -0.85, 2.2, 0.06], [0.04, 2.32, 0.72, 2.2, -0.04],
  [-0.05, 3.42, -1.75, 2.1, 0.08], [0.08, 3.42, -0.1, 2.1, -0.07], [0.05, 4.47, -1.6, 2, -0.12], [-0.08, 4.47, -0.15, 2, 0.1], [0.05, 5.47, -0.85, 1.95, 0.2], [-0.05, 6.44, -0.85, 1.8, -0.22], [0, 7.3, -0.85, 1.75, 0],
]
const LAYER = [0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6]
export const BEAR = 1.75 // how tall the bear is, more or less (m)
export const itemSize = (item: Item, i: number) => item.kind === 'bear' ? BEAR : SLOTS[clamp(i, 0, CAPACITY - 1)][3]

/** The colour of each kind of crate. */
const CRATE = Object.fromEntries(SKIPS.map(s => [s.kind, s.colour]))
const items = new Map<string, BufferGeometry>()
let festive = false
/** The day after Christmas, everybody throws out wrapping paper. */
export const wrapPaper = (on: boolean) => { festive = on }

/** A bear, sitting down, looking up at whoever is driving the camera. */
function bear(b: Batch, s: number) {
  const fur = 0xb9773c, pale = 0xeac48e
  b.blob(fur, 0.36 * s, { y: 0.32 * s, sy: 0.95 }, 2).blob(pale, 0.25 * s, { y: 0.34 * s, z: 0.15 * s }, 2).blob(fur, 0.32 * s, { y: 0.82 * s, z: 0.04 * s }, 2).blob(pale, 0.15 * s, { y: 0.82 * s, z: 0.29 * s, sy: 0.8 }, 2).blob(DARK, 0.06 * s, { y: 0.89 * s, z: 0.42 * s })
  for (const x of [-1, 1]) b.blob(fur, 0.13 * s, { x: x * 0.26 * s, y: 1.08 * s }, 1).blob(pale, 0.08 * s, { x: x * 0.26 * s, y: 1.1 * s, z: 0.07 * s }).blob(DARK, 0.04 * s, { x: x * 0.12 * s, y: 0.95 * s, z: 0.29 * s }).blob(fur, 0.14 * s, { x: x * 0.4 * s, y: 0.42 * s, z: 0.14 * s, sz: 1.6 }, 1).blob(fur, 0.16 * s, { x: x * 0.25 * s, y: 0.13 * s, z: 0.42 * s, sz: 1.5 }, 1).blob(pale, 0.1 * s, { x: x * 0.25 * s, y: 0.17 * s, z: 0.63 * s })
    .cone(0xdf3b30, 0.12 * s, 0.24 * s, { x: x * 0.03 * s, y: 0.57 * s, z: 0.3 * s, rz: x * Math.PI / 2 }, 5)
}
function itemGeometry({ kind, look }: Item, size: number) {
  const key = `${kind}${look},${size},${festive}`
  let g = items.get(key)
  if (g) return g
  const b = new Batch(), w = size, h = size * 0.5, d = size * 0.72
  if (kind === 'bear') bear(b, size)
  else { // an open crate, with whatever is in it sticking out
    const c = CRATE[kind], dark = shade(c, 0.72)
    b.box(dark, w * 0.94, h * 0.5, d * 0.92).box(c, w, h * 0.84, d * 0.07, { z: d * 0.465 }).box(c, w, h * 0.84, d * 0.07, { z: -d * 0.465 }).box(c, w * 0.05, h * 0.84, d, { x: w * 0.475 }).box(c, w * 0.05, h * 0.84, d, { x: -w * 0.475 })
    for (const s of [-1, 1]) b.box(DARK, w * 0.26, h * 0.13, d * 0.02, { y: h * 0.55, z: s * d * 0.505 })
    if (kind === 'paper') {
      const pile = festive ? [0xdf3b30, 0xf3ead6, 0x2f8f5b, 0xf2b632] : look === 1 ? [0xc4925a, 0xb27f49, 0xd0a066, 0xbd8a52] : [0xf6f1e4, 0xe6dfd0, look ? 0xf2c1b4 : 0xf6f1e4, 0xdedacf]
      for (let i = 0; i < 4; i++) { const x = (i % 2 - 0.5) * w * 0.43, z = (i < 2 ? -0.5 : 0.5) * d * 0.42, top = h * (0.86 + ((i * 7 + look * 3) % 4) * 0.07); b.box(pile[i], w * 0.4, top - h * 0.4, d * 0.38, { x, z, y: h * 0.4, ry: (i - 1.5) * 0.05 }); for (let k = 0; k < 2; k++) b.box(festive ? 0xffffff : 0x8d8a86, w * (0.28 - k * 0.1), 0.02, d * 0.05, { x: x - w * 0.03 * k, y: top, z: z - d * 0.07 + k * d * 0.12 }) }
    } else if (kind === 'glass') {
      for (let i = 0; i < 8; i++) { const x = (i % 4 - 1.5) * w * 0.225, z = (i < 4 ? -0.5 : 0.5) * d * 0.44, c = [0x2f7d4a, 0x7a4a1e, 0xcfe8dc, 0x3f9a5c][(i * 3 + look) % 4]; b.cylinder(c, w * 0.088, h * 0.5, { x, y: h * 0.36, z }, 8).cylinder(c, w * 0.036, h * 0.24, { x, y: h * 0.86, z }, 6).cylinder((i + look) % 3 ? 0xf2d27a : 0xdf3b30, w * 0.045, h * 0.05, { x, y: h * 1.06, z }, 6) }
    } else for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * w * 0.3, z = (i < 3 ? -0.5 : 0.5) * d * 0.44, r = w * 0.13, y = h * (0.4 + ((i * 5 + look) % 3) * 0.06); b.cylinder([0xdf3b30, 0xf3ead6, 0x4fb0c9, 0x9aa1ab, 0xee8a2c][(i * 2 + look) % 5], r, h * 0.52, { x, y, z }, 10).cylinder(0xc9cfd6, r * 1.03, h * 0.05, { x, y: y + h * 0.52, z }, 10).cylinder(0x8f969f, r * 0.78, h * 0.02, { x, y: y + h * 0.57, z }, 10) }
  }
  items.set(key, g = b.geometry())
  return g
}
/** Something to recycle (or a bear), `size` metres across. */
export function itemMesh(item: Item, size: number) {
  const m = new Mesh(itemGeometry(item, size), paint)
  m.castShadow = m.receiveShadow = true
  return m
}

/** Somebody in a dressing gown and slippers, or a child in pyjamas. */
export function person(n: number, child = false) {
  const b = new Batch(), gown = [0x8456b8, 0x3b82d6, 0xd8483c, 0x2f8f5b, 0xe98a7a][n % 5], skin = [0xf0c9a8, 0x8a5a3c, 0xd9a47c, 0x6b4430][n % 4], hair = [0x5a3a22, 0xd8d4cc, 0x26272d, 0xc98a3c][(n + 1) % 4]
  b.cylinder(gown, 0.46, 1.2, { y: 0.1 }, 9, 0.3).box(shade(gown, 1.3), 0.12, 1.1, 0.1, { y: 0.15, z: 0.38, rx: -0.12 }).cylinder(CREAM, 0.38, 0.1, { y: 0.72 }, 9).blob(skin, 0.33, { y: 1.62, z: 0.04 }, 2).blob(hair, 0.35, { y: 1.72, z: -0.1, sy: 0.85 }, 1).blob(DARK, 0.05, { x: -0.12, y: 1.68, z: 0.34 }).blob(DARK, 0.05, { x: 0.12, y: 1.68, z: 0.34 })
  for (const s of [-1, 1]) b.box(gown, 0.8, 0.22, 0.24, { x: s * 0.55, y: 1.15, rz: s * (child ? 0.9 : s * 0.35) }).box(0xe98a7a, 0.26, 0.12, 0.44, { x: s * 0.18, y: 0, z: 0.25 })
  if (!child) for (const s of [-1, 1]) b.cylinder(0x4fb0c9, 0.09, 0.3, { x: s * 0.22 - 0.15, y: 1.86, z: -0.06, rz: -Math.PI / 2 }, 7) // curlers
  const m = solid(b), size = child ? 0.95 : 1.3
  m.scale.setScalar(size); return m
}

export class Truck {
  readonly root = new Group()
  private body = new Group()
  private wheels: Object3D[] = []
  private boxes: Mesh[]
  private beacons: Mesh
  private head: Mesh
  private tail: Mesh
  private spin = 0
  /** Extra lean of each layer of the pile (rad) and its speed: each follows the one below. */
  private stack = Array.from({ length: 7 }, () => 0)
  private rate = Array.from({ length: 7 }, () => 0)

  constructor() {
    const base = new Batch(), b = new Batch(), head = new Batch(), tail = new Batch(), lift = -0.92
    // Chassis: stays with the wheels while the body sways above it.
    base.box(DARK, 0.3, 0.16, 0.7, { y: 0.45, z: -3.8 }).box(DARK, 1.5, 0.3, 7, { y: 0.45 }).box(DARK, 2.7, 0.34, 0.3, { y: 0.4, z: 3.55 }).box(STEEL, 0.5, 0.45, 1.2, { x: 1.1, y: 0.35, z: 0.2 }).box(STEEL, 0.5, 0.45, 1.2, { x: -1.1, y: 0.35, z: 0.2 })
    // Bed: planks, side rails and a headboard.
    b.box(0x9b3029, 2.9, 0.22, 5.3, { y: 0.85, z: -1.1 })
    for (let i = 0; i < 9; i++) b.box(shade(0x9a7550, 0.9 + (i % 3) * 0.08), 0.29, 0.06, 5.1, { x: -1.24 + i * 0.31, y: 1.06, z: -1.1 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.5, 5.3, { x: s * 1.44, y: 1.05, z: -1.1 }).box(shade(RED, 0.72), 0.16, 0.08, 5.3, { x: s * 1.44, y: 1.55, z: -1.1 })
      for (let i = 0; i < 5; i++) b.box(shade(RED, 0.72), 0.17, 0.5, 0.14, { x: s * 1.45, y: 1.05, z: -3.6 + i * 1.25 })
    }
    b.box(RED, 2.9, 0.5, 0.12, { y: 1.05, z: -3.7 }).box(CREAM, 1.6, 0.26, 0.06, { y: 1.16, z: -3.78 })
    b.box(shade(RED, 0.8), 2.9, 1.5, 0.14, { y: 1.05, z: 1.5 })
    // Cab: a fat, round-shouldered box with a big windscreen.
    b.taper(RED, 2.94, 1.15, 2.1, 2.94, 2.1, { y: 0.7, z: 2.68 }).taper(GLASS, 2.84, 0.78, 2.1, 2.5, 1.0, { y: 1.85, z: 2.58 })
    b.taper(0x7fa3b0, 2.3, 0.64, 2.14, 2.06, 1.16, { y: 1.93, z: 2.62 }) // sky in the windscreen
    b.taper(RED, 2.58, 0.24, 1.24, 2.4, 1.02, { y: 2.6, z: 2.42 }).box(CREAM, 0.5, 0.03, 0.96, { y: 2.83, z: 2.42 }).box(CREAM, 2.96, 0.16, 2.12, { y: 1.5, z: 2.68 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.85, 0.12, { x: s * 1.32, y: 1.84, z: 3.52, rx: -0.6 }).box(RED, 0.12, 0.85, 0.12, { x: s * 1.3, y: 1.84, z: 1.75 })
      b.box(DARK, 0.4, 0.07, 0.07, { x: s * 1.62, y: 2.1, z: 3.3 }).box(DARK, 0.1, 0.5, 0.34, { x: s * 1.78, y: 1.8, z: 3.3 })
      head.box(0xffffff, 0.5, 0.3, 0.1, { x: s * 1.02, y: 0.98, z: 3.72 })
      tail.box(0xffffff, 0.42, 0.18, 0.08, { x: s * 1.15, y: 0.88, z: -3.78 })
    }
    b.box(DARK, 1.3, 0.42, 0.08, { y: 0.88, z: 3.73 }).cylinder(STEEL, 0.13, 2.1, { x: -1.22, y: 1.1, z: 1.68 }, 8).cylinder(DARK, 0.16, 0.2, { x: -1.22, y: 3.2, z: 1.68 }, 8)
    b.box(DARK, 1.5, 0.08, 0.34, { y: 2.84, z: 2.08 })
    b.box(DARK, 2, RAISE, 6.6, { y: UNDER - RAISE, z: -0.2 }) // the frame, never taller than the bed's floor
    const lights = new Batch()
    for (const s of [-1, 1]) lights.cylinder(0xff9d2e, 0.17, 0.2, { x: s * 0.55, y: 2.92, z: 2.08 }, 8)
    this.beacons = lights.mesh(new MeshBasicMaterial({ vertexColors: true }), false)
    this.head = head.mesh(lamps.head.clone(), false); this.tail = tail.mesh(lamps.tail.clone(), false)
    this.boxes = SLOTS.map(() => new Mesh(undefined, paint))
    for (const m of this.boxes) m.castShadow = m.receiveShadow = true
    this.body.add(solid(b), this.head, this.tail, this.beacons, ...this.boxes)
    const chassis = solid(base), g = wheel(WHEEL, 0.44, CREAM)
    this.wheels = [[-1, TUNING.rearAxle], [1, TUNING.rearAxle], [-1, TUNING.frontAxle], [1, TUNING.frontAxle]].map(([s, z]) => {
      const pivot = new Group(), m = new Mesh(g, paint)
      m.castShadow = true; pivot.add(m); pivot.position.set(s * TUNING.wheelX, 0, z); return pivot
    })
    chassis.position.y = lift; this.body.position.y = lift + RAISE
    this.root.add(chassis, this.body, ...this.wheels)
  }
  /** World position of a place in the pile, for things hopping on and off. */
  slot(i: number) {
    const [x, y, z] = SLOTS[clamp(i, 0, CAPACITY - 1)]
    this.root.updateMatrixWorld()
    return this.body.localToWorld(this.root.position.clone().set(x, y, z))
  }
  /** Headlamps on or off. */
  lights(on: boolean) { (this.head.material as MeshBasicMaterial).color.set(on ? 0xfff2cf : 0x8f8b80) }
  /**
   * The highest a wheel's middle can be drawn: just under the bed as it leans. A hard sway would carry the wheels up through
   * the planks, so past this they sink into the road instead, which can't be seen from above. See "wheels" in tests/sim.test.mjs.
   */
  private ceiling(x: number) {
    const a = this.body.rotation.z, low = x - Math.sign(a) * 0.25 // the edge of the tyre that the bed comes down on
    return this.body.position.y + UNDER * Math.cos(a) + (low + UNDER * Math.sin(a)) * Math.tan(a) - WHEEL - 0.02
  }
  /** sway: how far over the pile is; it falls at 1. */
  update(v: Vehicle, alpha: number, dt: number, load: Item[], time: number, sway = 0) {
    const { position, rotation } = v.interpolated(alpha)
    this.root.position.copy(position); this.root.quaternion.copy(rotation)
    this.body.rotation.z = v.roll - v.lean
    this.stack.forEach((_, i) => { // each layer chases the one below: further, and a little later
      const goal = (i ? this.stack[i - 1] : 0) + sway * 0.075 + v.lean * 0.03
      this.rate[i] += ((goal - this.stack[i]) * 240 - this.rate[i] * 18) * dt
      this.stack[i] += this.rate[i] * dt
    })
    let x = 0
    const out = this.stack.map(tilt => { const was = x; x += Math.sin(tilt); return was })
    this.boxes.forEach((m, i) => {
      const [x, y, z, size, turn] = SLOTS[i], l = LAYER[i]
      m.visible = i < load.length
      if (m.visible) m.geometry = itemGeometry(load[i], load[i].kind === 'bear' ? BEAR : size)
      m.position.set(x + out[l], y, z)
      m.rotation.set(0, turn, -this.stack[l] * 0.8)
    })
    this.spin += v.signedSpeed * dt / WHEEL
    this.wheels.forEach((w, i) => {
      w.position.y = Math.min(v.wheels[i].mount.y - v.wheels[i].length + 0.09, this.ceiling(w.position.x))
      w.rotation.set(0, i > 1 ? -v.steerAngle : 0, 0); w.children[0].rotation.x = this.spin
    })
    ;(this.tail.material as MeshBasicMaterial).color.set(v.reversing ? 0xffffff : v.braking ? 0xff4a3a : 0x7a1d1a)
    ;(this.beacons.material as MeshBasicMaterial).color.setScalar(load.length || v.reversing ? 0.55 + 0.6 * Math.max(0, Math.sin(time * 9)) : 0.6)
  }
}

type Build = (b: Batch, colour: number) => void
const BODIES: Record<Kind, Build> = {
  cart(b, c) { // the council's bin lorry, with a mouth at the back. The bear is on the roof
    b.box(c, 2.5, 1.5, 1.9, { y: 0.5, z: 2.9 }).taper(GLASS, 2.4, 0.8, 1.7, 2.1, 1.2, { y: 2, z: 2.9 }).box(shade(c, 1.15), 2.2, 0.16, 1.2, { y: 2.8, z: 2.85 }).box(DARK, 2.3, 0.4, 7.4, { y: 0.5 })
    b.box(CREAM, 2.6, 2.1, 4.9, { y: 0.9, z: -0.7 }).box(c, 2.64, 0.5, 4.92, { y: 1.5, z: -0.7 }).taper(CREAM, 2.6, 0.35, 4.9, 2.2, 4.5, { y: 3, z: -0.7 })
    for (let i = 0; i < 4; i++) b.box(shade(CREAM, 0.8), 2.3, 0.06, 0.14, { y: 3.34, z: 1 - i * 1.15 })
    b.taper(c, 2.6, 2.2, 0.9, 2.5, 0.4, { y: 0.7, z: -3.45 }).box(DARK, 2, 1, 0.1, { y: 0.9, z: -3.9 })
    for (let i = 0; i < 6; i++) b.box(i % 2 ? DARK : 0xffbe3d, 0.42, 0.2, 0.12, { x: -1.05 + i * 0.42, y: 0.6, z: -3.92 })
    for (const s of [-1, 1]) b.cylinder(0xff9d2e, 0.16, 0.2, { x: s * 0.7, y: 2.95, z: 2.9 }, 8)
  },
  float(b, c) { // milk, in very quiet crates
    b.box(0x4f8fc4, 2, 0.35, 4.7, { y: 0.5 }).box(c, 2, 1.2, 1, { y: 0.8, z: 1.75 }).taper(GLASS, 1.9, 0.7, 0.9, 1.7, 0.6, { y: 1.9, z: 1.75 }).box(c, 2.1, 0.12, 4.6, { y: 2.6, z: 0.05 }).box(0x4f8fc4, 2.12, 0.1, 0.5, { y: 2.65, z: 0.9 }).box(0x4f8fc4, 2.12, 0.1, 0.5, { y: 2.65, z: -0.9 })
    for (const x of [-0.95, 0.95]) for (const z of [-2.1, -0.4]) b.box(c, 0.08, 1.8, 0.08, { x, y: 0.85, z })
    for (let i = 0; i < 6; i++) { const x = i % 2 ? 0.5 : -0.5, z = -1.9 + Math.floor(i / 2) * 1.05; b.box(0x3b82d6, 0.9, 0.35, 0.95, { x, y: 0.85, z }); for (const u of [-0.22, 0.22]) for (const w of [-0.25, 0.25]) b.cylinder(0xffffff, 0.12, 0.5, { x: x + u, y: 1, z: z + w }, 6) }
  },
  van(b, c) { // the post
    b.box(c, 2.2, 1, 5.5, { y: 0.4 }).box(c, 2.2, 1.3, 3.8, { y: 1.4, z: -0.85 }).taper(GLASS, 2.1, 0.8, 1.5, 1.8, 0.7, { y: 1.4, z: 1.75 }).box(shade(c, 1.15), 1.9, 0.12, 3.9, { y: 2.7, z: -0.8 }).box(0xf2b632, 2.22, 0.2, 5.52, { y: 0.95 }).box(0xf2b632, 1.2, 0.03, 0.7, { y: 2.82, z: -0.6 })
  },
  lorry(b, c) { // somebody is moving out, with a sofa on the back
    b.box(c, 2.4, 1.6, 1.8, { y: 0.5, z: 2.7 }).taper(GLASS, 2.3, 0.7, 1.6, 2, 1.1, { y: 2.1, z: 2.7 }).box(shade(c, 1.15), 2.1, 0.14, 1.1, { y: 2.8, z: 2.7 }).box(DARK, 2.2, 0.4, 7.2, { y: 0.5 }).box(0x9a7550, 2.5, 0.2, 5.1, { y: 0.9, z: -1.05 })
    for (const s of [-1, 1]) b.box(c, 0.1, 0.5, 5.1, { x: s * 1.2, y: 1, z: -1.05 })
    b.box(0x8456b8, 2, 0.5, 1, { y: 1.1, z: -2.6 }).box(0x8456b8, 2, 1, 0.35, { y: 1.1, z: -3.2 }).box(0xb98a57, 1.1, 1.5, 0.9, { x: -0.4, y: 1.1, z: 0.7 }).box(0xf3ead6, 1.7, 0.4, 1.9, { x: 0.1, y: 1.1, z: -1 }).cylinder(0x3b4048, 0.06, 1.4, { x: 0.7, y: 1.1, z: 0.6 }, 6).cone(0xffe3a6, 0.4, 0.5, { x: 0.7, y: 2.4, z: 0.6 }, 9)
  },
  car(b, c) { // late for work, with the coffee still on the roof
    b.taper(c, 2.1, 0.75, 3.9, 1.98, 3.7, { y: 0.35 }).taper(GLASS, 1.86, 0.55, 2.3, 1.45, 1.45, { y: 1.1, z: -0.25 }).taper(c, 1.5, 0.14, 1.5, 1.25, 1.2, { y: 1.64, z: -0.25 })
    b.box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: 1.97 }).box(STEEL, 2, 0.2, 0.16, { y: 0.4, z: -1.97 }).cylinder(0xffffff, 0.2, 0.42, { x: 0.3, y: 1.78, z: 0 }, 9).cylinder(0x6b4028, 0.17, 0.02, { x: 0.3, y: 2.2, z: 0 }, 9).cylinder(0xb98a57, 0.215, 0.18, { x: 0.3, y: 1.88, z: 0 }, 9)
  },
}
/** The other vehicles: oversized, and they sway too. */
export class TrafficModel {
  readonly root = new Group()
  private body = new Group()
  private wheels: Mesh[] = []
  private brakes: Mesh
  private bear?: Mesh
  private spin = 0
  constructor(m: { kind: Kind; colour: number }) {
    const { length, width, axle } = KINDS[m.kind], head = new Batch(), tail = new Batch(), small = m.kind === 'car' || m.kind === 'float', r = small ? 0.4 : 0.48, g = wheel(r, 0.34, STEEL)
    const add = (to: Group, x: number, z: number) => { const w = new Mesh(g, paint); w.position.set(x, r, z); w.castShadow = true; this.wheels.push(w); to.add(w) }
    const lights = (w: number, l: number) => { for (const s of [-1, 1]) { head.box(0xffffff, 0.42, 0.24, 0.08, { x: s * (w / 2 - 0.36), y: 0.72, z: l / 2 + 0.02 }); tail.box(0xffffff, 0.34, 0.2, 0.08, { x: s * (w / 2 - 0.3), y: 0.75, z: -l / 2 - 0.02 }) } }
    const b = new Batch()
    BODIES[m.kind](b, m.colour); lights(width, length)
    this.body.add(solid(b))
    for (const s of [-1, 1]) for (const z of [-axle, axle]) add(this.root, s * (width / 2 - 0.2), z)
    this.root.add(this.body)
    this.brakes = tail.mesh(lamps.tail.clone(), false)
    this.body.add(head.mesh(lamps.head, false), this.brakes)
  }
  /** The bear, on the roof of the bin lorry, where it can be seen. */
  hostage(on: boolean) {
    this.bear ??= (() => { const m = itemMesh({ kind: 'bear', look: 0 }, 2.2); m.position.set(0, 3.3, -1.6); m.rotation.y = 0.5; this.body.add(m); return m })()
    this.bear.visible = on
  }
  update(m: { x: number; z: number; yaw: number; v: number; lean: number }, dt: number) {
    this.root.position.set(m.x, 0, m.z); this.root.rotation.y = m.yaw; this.body.rotation.z = -m.lean
    this.spin += m.v * dt / 0.48
    for (const w of this.wheels) w.rotation.x = this.spin
    ;(this.brakes.material as MeshBasicMaterial).color.set(m.v < 0.3 ? 0xff4a3a : 0x7a1d1a)
  }
}
