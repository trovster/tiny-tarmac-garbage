import { CREAM, DARK, STEEL } from '../models'
import { frontage, HOMES, KERB_HEIGHT, SHOPS, SKIPS, SLIDE, TERRACES } from './Streets'
import type { Skip } from './Streets'
import { shade } from './Shapes'
import type { Grid } from './Shapes'

type Pick = <T>(list: readonly T[]) => T
/** clean: like solid, but it is lit up at night, for whatever has to be recognised. glass: windows, in groups that light up one after another as the street wakes. */
export interface Kit { ground: Grid; solid: Grid; clean: Grid; leaves: Grid; glass: Grid[]; rand: () => number; pick: Pick }
/** Lettering for Scenery.ts to paint: text, colour, width (m), x, z, turn and height. */
export type Label = [text: string, colour: string, width: number, x: number, z: number, ry: number, y: number]

const WINDOW = 0x5f8494
const Y = KERB_HEIGHT
const WALLS = [0xf2ead8, 0xf0c9b8, 0xbfd9dc, 0xf3dc9c, 0xd9e2c2, 0xe9b9a4, 0xdcd3e6], ROOFS = [0x6b7280, 0xb5614a, 0x5f6d7c, 0xa8583f, 0x79808a], DOORS = [0x2f6f9f, 0xc4452f, 0x2f7d5b, 0xe0a030, 0x6b4f8c]

/** One painted house with a pitched roof, its front to the south (or the north, turned round). Each has its own bedtime. */
export function house(kit: Kit, x: number, z: number, w: number, d: number, ry: number) {
  const { solid, rand, pick } = kit, b = solid.put({ x, z }, ry, Y), g = pick(kit.glass).put({ x, z }, ry, Y), H = 3.4 + rand() * 1.2, roof = pick(ROOFS), wall = pick(WALLS), door = pick(DOORS), rise = 1.7 + rand() * 0.5
  b.box(wall, w, H, d).gable(roof, wall, w + 0.1, rise, d + 0.8, { y: H }).box(shade(roof, 0.75), w + 0.1, 0.14, 0.24, { y: H + rise - 0.06 })
  for (let k = 1; k < 4; k++) for (const s of [-1, 1]) b.box(shade(roof, 0.86), w + 0.12, 0.05, 0.07, { y: H + rise * (1 - k / 4) - 0.02, z: s * (d + 0.8) / 2 * k / 4, rx: s * Math.atan2(rise, d / 2 + 0.4) })
  const c = (rand() < 0.5 ? -1 : 1) * (w / 2 - 0.5)
  b.box(0xa8604a, 0.7, 1.4, 0.8, { x: c, y: H + rise - 0.6 }).cylinder(0xd08a5c, 0.16, 0.4, { x: c - 0.15, y: H + rise + 0.8 }, 7).cylinder(0xd08a5c, 0.16, 0.4, { x: c + 0.18, y: H + rise + 0.8 }, 7)
  const f = d / 2, u = rand() < 0.5 ? -1 : 1
  b.box(door, 0.9, 2, 0.12, { x: u * w * 0.26, z: f + 0.02 }).box(CREAM, 1.2, 0.14, 0.4, { x: u * w * 0.26, y: 2.1, z: f + 0.1 })
  for (const [a, h] of [[-u * w * 0.2, 0.9], [-0.25 * w, H - 1.3], [0.25 * w, H - 1.3]]) { b.box(0xffffff, 1.3, 1.1, 0.1, { x: a, y: h, z: f }); g.box(WINDOW, 1.05, 0.85, 0.16, { x: a, y: h + 0.12, z: f }) }
  if (rand() < 0.4) g.box(0x8fb9c6, 0.8, 0.06, 0.9, { x: -c * 0.4, y: H + rise * 0.5, z: f * 0.52, rx: Math.atan2(rise, d / 2 + 0.4) })
}
/** A row of houses along the north or south of a block, or both, with gardens and washing behind them. */
function terrace(kit: Kit, block: typeof TERRACES[number]) {
  const { solid, ground, rand } = kit, { x0, x1, z0, z1, sides } = block, { n, a, from } = frontage(block), both = sides.length > 1, mid = both ? (z0 + z1) / 2 : z0 + 10
  ground.at((x0 + x1) / 2, mid).quad(0x7f9452, x1 - x0 - 2.4, both ? z1 - z0 - 12 : 5, 0, 0, Y + 0.03)
  for (let i = 0; i < n; i++) {
    const x = from + a * (i + 0.5)
    for (const s of sides) house(kit, x, s > 0 ? z1 - 4.4 : z0 + 4.4, a, 5.8, s > 0 ? 0 : Math.PI)
    if (!both) continue
    if (i) solid.at(x - a / 2, mid).box(0xb59a78, 0.1, 1, z1 - z0 - 14)
    if (z1 - z0 > 20) for (const s of [-1, 1]) { // vegetables, at the end of a long garden
      ground.at(x, mid + s * 5).quad(0x6b4d36, a * 0.7, 4, 0, 0, Y + 0.05)
      for (let k = 0; k < 9; k++) kit.leaves.at(x + (k % 3 - 1) * a * 0.22, mid + s * 5 + (Math.floor(k / 3) - 1) * 1.2).blob(shade(0xffffff, 0.9 + rand() * 0.4), 0.3 + rand() * 0.15, { y: Y + 0.2 })
    }
    if (rand() < 0.4) { tree(kit, x + rand() - 0.5, mid + rand() - 0.5, 0.8 + rand() * 0.3); continue }
    const b = solid.at(x, mid)
    b.box(STEEL, a * 0.7, 0.03, 0.03, { y: 1.9 }); for (const s of [-1, 1]) b.cylinder(STEEL, 0.05, 1.9, { x: s * a * 0.35 }, 5)
    for (let k = 0; k < 4; k++) b.box([0xffffff, 0xe98a7a, 0x4fb0c9, 0xf0d060][k], 0.5, 0.7, 0.05, { x: -a * 0.26 + k * a * 0.17, y: 1.2 })
  }
}
/** A long shed with a ribbed roof, doors along the south (front: -1 for the north) and its name on a board over them, `off` to one side. */
function shed(kit: Kit, labels: Label[], x: number, z: number, w: number, d: number, name: string, wall: number, roof: number, board = 0x2b3f63, size = Math.min(w - 2, name.length * 0.95), front = 1, off = 0) {
  const b = kit.solid.put({ x, z }, 0, Y), g = kit.glass[0].put({ x, z }, 0, Y), c = kit.clean.put({ x, z }, 0, Y), H = 3.6, rise = 2, f = d / 2
  b.box(wall, w, H, d).gable(roof, wall, w + 0.6, rise, d + 0.8, { y: H }).box(shade(roof, 0.78), w + 0.7, 0.16, 0.4, { y: H + rise - 0.06 })
  const pitch = Math.atan2(rise, f + 0.4), slope = Math.hypot(rise, f + 0.4)
  for (let u = -w / 2 + 0.4; u < w / 2; u += 0.95) for (const s of [-1, 1]) b.box(shade(roof, 1.1), 0.12, 0.05, slope, { x: u, y: H + rise / 2, z: s * (f + 0.4) / 2, rx: s * pitch })
  for (let u = -w / 2 + 3; u < w / 2 - 1; u += 5) g.box(0x9cc3cf, 1.3, 0.08, slope * 0.4, { x: u, y: H + rise * 0.56, z: (f + 0.4) * 0.46, rx: pitch })
  const n = Math.max(2, Math.floor(w / 5.5)), a = w / n
  for (let i = 0; i < n; i++) { const u = -w / 2 + a * (i + 0.5); b.box(shade(board, 1.25), a * 0.6, 2.7, 0.14, { x: u, z: front * (f + 0.02) }); for (let k = 0; k < 4; k++) b.box(shade(board, 0.95), a * 0.6, 0.06, 0.18, { x: u, y: 0.5 + k * 0.6, z: front * (f + 0.02) }) }
  c.box(board, size + 1.1, 0.2, 1.9, { x: off, y: H + 0.5, z: front * (f + 0.55), rx: front * 0.12 }).box(shade(board, 0.7), size + 1.1, 0.3, 0.14, { x: off, y: H + 0.16, z: front * (f + 1.46) })
  labels.push([name, '#fff6e4', size, x + off, z + front * (f + 0.55), 0, Y + H + 0.86])
}

/** A round tree, about two `size`s across. */
export function tree({ solid, leaves, rand }: Kit, x: number, z: number, size: number) {
  solid.at(x, z).cylinder(0x5b4636, 0.2, size * 1.6, {}, 6)
  const b = leaves.at(x, z), turn = rand() * 6
  for (let i = 0; i < 4; i++) { const a = turn + i * 2.1, r = i < 3 ? 0.55 : 0; b.blob(shade(0xffffff, 0.82 + rand() * 0.3), size * (i < 3 ? 0.85 : 1), { x: Math.cos(a) * r * size, y: size * (i < 3 ? 1.7 : 2.3), z: Math.sin(a) * r * size, sy: 0.8, ry: a }) }
}
/** An open skip the size of a lorry, full of one thing, with its name along the front. */
function skip(kit: Kit, labels: Label[], { x, z, kind, name, colour }: Skip) {
  const b = kit.clean.put({ x, z }, 0, Y), { rand } = kit, w = 14, d = 6, h = 2.2, f = -d / 2
  b.box(shade(colour, 0.55), w - 0.4, 1.3, d - 0.4)
  for (const s of [-1, 1]) b.box(colour, 0.3, h, d, { x: s * (w / 2 - 0.15) }).box(shade(colour, s < 0 ? 1 : 0.9), w, h, 0.3, { z: s * (d / 2 - 0.15) }).box(shade(colour, 0.7), w + 0.2, 0.2, 0.42, { y: h, z: s * (d / 2 - 0.15) }).box(shade(colour, 0.7), 0.42, 0.2, d, { x: s * (w / 2 - 0.15), y: h })
  for (let i = 0; i < 7; i++) b.box(shade(colour, 0.8), 0.24, h, 0.12, { x: -w / 2 + 1 + i * 2, z: f - 0.04 })
  for (let i = 0; i < 46; i++) {
    const u = (rand() - 0.5) * (w - 2.4), v = (rand() - 0.5) * (d - 2), y = 1.1 + rand() * 0.6, ry = rand() * 3
    if (kind === 'paper') b.box([0xf6f1e4, 0xc4925a, 0xe6dfd0, 0xb27f49][i % 4], 0.8 + rand() * 0.7, 0.4, 0.7 + rand() * 0.4, { x: u, y, z: v, ry, rx: rand() * 0.5 })
    else if (kind === 'glass') b.cylinder([0x2f7d4a, 0x7a4a1e, 0xcfe8dc, 0x3f9a5c][i % 4], 0.24, 0.9, { x: u, y: y + 0.2, z: v, rx: 1.2 + rand(), ry }, 7)
    else b.cylinder([0xdf3b30, 0xc9cfd6, 0x4fb0c9, 0x9aa1ab][i % 4], 0.32, 0.6, { x: u, y: y + 0.2, z: v, rx: rand() * 2, ry }, 8)
  }
  const size = name.length * 1.15
  b.box(DARK, size + 1.2, 0.2, 1.9, { y: h + 0.35, z: f - 0.2, rx: -0.1 })
  labels.push([name, '#fff6e4', size, x, z + f - 0.2, 0, Y + h + 0.72])
}
/** Swings, a slide and a bench. */
function playground(kit: Kit) {
  const b = kit.solid.at(SLIDE.x, SLIDE.z)
  kit.ground.at(SLIDE.x, SLIDE.z).disc(0xc98a5a, 3.6, 0, 0, 0.012, 18)
  b.box(0xf2b632, 0.9, 0.1, 3.4, { y: 1.1, z: 0.5, rx: 0.62 }).box(0xdf3b30, 1.1, 0.12, 1.1, { y: 2.05, z: -1.4 })
  for (const s of [-1, 1]) b.box(0xdf3b30, 0.1, 0.3, 3.4, { x: s * 0.45, y: 1.15, z: 0.5, rx: 0.62 }).box(0x3b82d6, 0.12, 2.9, 0.12, { x: s * 0.5, z: -0.9 }).box(0x3b82d6, 0.12, 2.9, 0.12, { x: s * 0.5, z: -1.9 })
}

/** Everything built, and the names to paint on it. */
export function buildings(kit: Kit): Label[] {
  const labels: Label[] = [], { solid: s, ground: g } = kit
  for (const t of TERRACES) terrace(kit, t)
  for (const { name, wall, board, x, w } of SHOPS) shed(kit, labels, x, 28.4, w, 9, name, wall, 0x6b7280, board)
  for (const h of HOMES) { // a mat, a step and a coloured door for everybody who puts their recycling out
    const d = h.side === 1 ? 1 : -1
    g.at(h.x, h.door.z).quad(0x9b9188, 1.4, 1.6, 0, 0, Y + 0.02).quad(0xb5614a, 1.1, 0.6, 0, -d * 0.3, Y + 0.03)
  }
  for (const k of SKIPS) skip(kit, labels, k)
  shed(kit, labels, 165, 129.4, 92, 8, 'IT ALL HAS TO GO SOMEWHERE', 0xc9c2b4, 0x4f7a6a, 0x24513f, 34, -1)
  // The weighbridge hut, and what is waiting to go: bales of paper and a stack of old fridges.
  shed(kit, labels, 205, 95, 16, 13, 'TEA HUT', 0xe8d6b0, 0x7d5d43, 0x8a4a2a, 7)
  for (let i = 0; i < 9; i++) s.at(119.6 + (i % 2) * 2.4, 88 + Math.floor(i / 2) * 3.2).box(shade([0xc4925a, 0xd9c7a0, 0x9ab0c0][i % 3], 0.95), 2.1, 1.7, 2.7, { y: Y }).box(DARK, 2.14, 1.74, 0.08, { y: Y, z: 0.6 }).box(DARK, 2.14, 1.74, 0.08, { y: Y, z: -0.6 })
  for (let i = 0; i < 4; i++) s.at(119.8 + (i % 2) * 2, 103.4 + Math.floor(i / 2) * 2.4).box(0xf0f2f2, 1.3, 2.6, 1.2, { y: Y }).box(STEEL, 0.08, 0.8, 0.08, { x: 0.45, y: 1.4, z: 0.62 })
  playground(kit)
  return labels
}
