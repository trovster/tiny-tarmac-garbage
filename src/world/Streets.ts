import { apart } from '../game/Vehicle'
import type { Ground, Post, Surface, Wall } from '../game/Vehicle'
import { at, centre, COLS, DIRS, KERB, KERB_HEIGHT, open, ROWS, solid, TILE, tileAt, tiles } from './Map'
import type { Point, Pose, Tile } from './Map'

export * from './Map'

// Where things are.
export const START: Pose = { x: 130, z: 80, yaw: -Math.PI / 2 }
export const BAY = 4.6 // radius of a yellow ring (m)
/** What gets recycled. Each has its own bay at the depot. */
export type Stuff = 'paper' | 'glass' | 'tins'
export interface Skip extends Point { kind: Stuff; name: string; colour: number; bay: Point }
const skip = (kind: Stuff, name: string, colour: number, x: number): Skip => ({ kind, name, colour, x, z: 119.6, bay: { x, z: 108 } })
/** The three sorting bays at the depot. The colours are the same everywhere: here, on the crates, and in ui/UI.ts. */
export const SKIPS: Skip[] = [skip('paper', 'PAPER', 0x3b82d6, 140), skip('glass', 'GLASS', 0x37a058, 160), skip('tins', 'TINS', 0xf2b632, 180)]

/** Terraces, as x0, x1, z0, z1 and which sides have houses: north, south or both. */
export const TERRACES: { x0: number; x1: number; z0: number; z1: number; sides: number[] }[] = [
  ...[[15, 35], [45, 75], [85, 105], [115, 135]].flatMap(([z0, z1]) => [[15, 55], [65, 105]].map(([x0, x1]) => ({ x0, x1, z0, z1, sides: [-1, 1] }))),
  { x0: 115, x1: 165, z0: 15, z1: 35, sides: [-1] }, { x0: 175, x1: 215, z0: 15, z1: 35, sides: [-1, 1] }, { x0: 175, x1: 215, z0: 45, z1: 75, sides: [-1, 1] },
]
/** How many houses there are along a terrace, how wide each is, and where the first starts. */
export const frontage = ({ x0, x1 }: { x0: number; x1: number }) => { const w = x1 - x0 - 2.4, n = Math.round(w / 5.2); return { n, a: w / n, from: x0 + 1.2 } }
/** Shops, which put out more than most: name, colours, and the middle of the front. */
export const SHOPS = [{ name: 'LAST ORDERS', wall: 0xe8d6b0, board: 0x7a2430, x: 124.4, w: 14.6 }, { name: 'CHIPPY', wall: 0xbfd9dc, board: 0x2b5f8f, x: 140, w: 14.6 }, { name: 'BAKERY', wall: 0xf0c9b8, board: 0x8a4a2a, x: 155.6, w: 14.6 }]

/** Somewhere to collect from. side: the side its door is on, as in DIRS. bin: where the recycling is left out. */
export interface Home extends Point { name: string; side: 1 | 3; bay: Point; door: Point; bin: Point }
const place = (name: string, x: number, r: number, side: 1 | 3): Home => { const [, d] = DIRS[side], z = (r + d) * TILE; return { name, side, x, z: r * TILE, bay: { x, z }, door: { x, z: z - d * 6 }, bin: { x: x + 1.7, z: z - d * 4.5 } } }
/** Lines a bay up with the nearest front door. */
const home = (name: string, c: number, r: number, side: 1 | 3) => {
  const { n, a, from } = frontage(TERRACES.find(t => c * TILE > t.x0 && c * TILE < t.x1 && r * TILE > t.z0 && r * TILE < t.z1)!)
  return place(name, from + a * (0.5 + Math.min(n - 1, Math.floor((c * TILE - from) / a))), r, side)
}
export const HOMES: Home[] = [
  home('Dunbinnin', 3, 2, 3), home("Nan's", 9, 2, 3), home('Cardboard Castle', 14, 2, 3), home('Jam Jar House', 20, 2, 3),
  home('Wheelie Nice House', 4, 3, 1), home('Skip Hop Cottage', 8, 3, 1), place('the Last Orders', SHOPS[0].x, 3, 1), place('the Chippy', SHOPS[1].x, 3, 1), place('the Bakery', SHOPS[2].x, 3, 1), home('Tin Roof', 19, 3, 1),
  home('Takeaway Towers', 3, 5, 3), home('Crumbs', 9, 5, 3), home('Dusty End', 20, 5, 3),
  home('Rubbish View', 4, 7, 1), home('Number 2', 8, 7, 1), home('Bottle Bank', 19, 7, 1),
  home('Refuse to Move', 3, 9, 3), home('Bin There', 9, 9, 3), home('Loose Ends', 4, 10, 1),
  home('Scrap Heap Villa', 3, 12, 3), home('Yesterday’s News', 8, 12, 3), home('Tip Top', 4, 13, 1), home('The Crumples', 9, 13, 1),
]
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const seeded = (n: number) => () => (n = n * 16807 % 2147483647) / 2147483647
/** Trees in the park. */
export const TREES: (Point & { size: number })[] = [[118, 47.5, 1.5], [128.5, 48, 1.2], [148, 47.5, 1.4], [161.5, 49, 1.6], [117.5, 60, 1.3], [118.5, 72.5, 1.6], [133, 72.5, 1.2], [162, 72, 1.4]].map(([x, z, size]) => ({ x, z, size }))
/** The slide in the park. */
export const SLIDE = { x: 158, z: 61, r: 2.2 }
const bar = (x0: number, z0: number, x1: number, z1: number, r: number): Wall => ({ x0, z0, x1, z1, r })

/** Runs of closed tiles along each side of a free row (or column), each as one long wall. */
function edges(free: (c: number, r: number) => boolean): Wall[] {
  const walls: Wall[] = [], h = TILE / 2
  for (const [across, length, width] of [[false, COLS, ROWS], [true, ROWS, COLS]] as const) {
    const test = (i: number, j: number) => across ? free(j, i) : free(i, j)
    for (let j = 0; j < width; j++) for (const s of [-1, 1]) {
      let start = -1
      for (let i = 0; i <= length; i++) {
        const edge = i < length && test(i, j) && !test(i, j + s)
        if (edge && start < 0) start = i
        if (!edge && start >= 0) {
          const a = start * TILE - h, b = i * TILE - h, k = j * TILE + s * h
          walls.push(across ? bar(k, a, k, b, 0.05) : bar(a, k, b, k, 0.05))
          start = -1
        }
      }
    }
  }
  return walls
}
const BAYS = [...SKIPS, ...HOMES].map(b => b.bay)
/** Every solid thing that never moves. */
export const WALLS: Wall[] = [...edges(open), ...TREES.map(t => bar(t.x, t.z, t.x, t.z, 0.45)), bar(SLIDE.x, SLIDE.z, SLIDE.x, SLIDE.z, SLIDE.r)]
/** Room between a line and the nearest of some walls (m). */
export const room = (a: Point, b: Point, walls: Wall[] = WALLS) => walls.reduce((d, w) => Math.min(d, apart(a.x, a.z, b.x, b.z, w)), Infinity)

/** Room either side of the way from the middle of each tile to the middle of the next, in each direction. Negative if it is shut. */
const gaps = new Map(tiles.map(t => [t[1] * COLS + t[0], DIRS.map(([x, z]) => { const n: Tile = [t[0] + x, t[1] + z]; return open(...n) ? room(centre(t), centre(n)) : -1 })]))
const NARROW = 2.1 // the truck needs this much each side
/** Ways out of a tile for the truck. */
export const exits = (t: Tile) => (gaps.get(t[1] * COLS + t[0]) ?? []).flatMap((g, d) => g > NARROW ? [d] : [])
/** Tiles with room to stop, turn and be found in: where the truck is put back and dropped things land. */
export const roomy = tiles.filter(t => at(...t) !== ',' && room(centre(t), centre(t)) > 3.4 && exits(t).length > 1)

/** Best way from one tile to another without turning round. `dir` is the way the driver is facing. Keeps to the roads if it can, and out of the tiles in `shut`. */
export function route(from: Tile, to: Tile, dir: number, shut: Tile[] = []): [Tile, number][] | undefined {
  interface State { tile: Tile; dir: number; cost: number; last?: State }
  const key = (t: Tile, d: number) => (t[1] * COLS + t[0]) * 4 + d, best = new Map<number, number>([[key(from, dir), 0]]), edge: State[] = [{ tile: from, dir, cost: 0 }]
  while (edge.length) {
    let k = 0
    for (let i = 1; i < edge.length; i++) if (edge[i].cost < edge[k].cost) k = i
    const [s] = edge.splice(k, 1), { tile: t, dir: d } = s
    if (s.cost > best.get(key(t, d))!) continue
    if (t[0] === to[0] && t[1] === to[1]) {
      const path: [Tile, number][] = []
      for (let q: State | undefined = s; q; q = q.last) path.unshift([q.tile, q.dir])
      return path
    }
    const gap = gaps.get(t[1] * COLS + t[0])
    for (const n of exits(t)) {
      if (n === (d + 2) % 4) continue
      const next: Tile = [t[0] + DIRS[n][0], t[1] + DIRS[n][1]], g = gap![n], ground = at(...next)
      if (shut.some(q => q[0] === next[0] && q[1] === next[1])) continue
      const cost = s.cost + (ground === ',' ? 2.4 : 1) + (n === d ? 0 : 0.4) + (g < 3.6 ? 1.5 : 0)
      if (cost < (best.get(key(next, n)) ?? Infinity)) { best.set(key(next, n), cost); edge.push({ tile: next, dir: n, cost, last: s }) }
    }
  }
}

/** A smooth line through a list of [tile, direction entered], `off` metres left of the middle of the road. */
export function lane(path: [Tile, number][], off: number, loop = false): Point[] {
  const points: Point[] = [], last = path.length - 1
  path.forEach(([tile, into], i) => {
    const out = i < last ? path[i + 1][1] : loop ? path[0][1] : into, c = centre(tile)
    const [ix, iz] = DIRS[into], [ox, oz] = DIRS[out], h = TILE / 2
    // Left of a direction (x, z) is (z, -x).
    const a = { x: c.x - ix * h + iz * off, z: c.z - iz * h - ix * off }, b = { x: c.x + ox * h + oz * off, z: c.z + oz * h - ox * off }
    const m = into === out ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : { x: c.x + (iz + oz) * off, z: c.z - (ix + ox) * off }
    for (let k = 0; k < 6; k++) {
      const t = k / 6, u = 1 - t
      points.push({ x: u * u * a.x + 2 * u * t * m.x + t * t * b.x, z: u * u * a.z + 2 * u * t * m.z + t * t * b.z })
    }
    if (i === last && !loop) points.push(b)
  })
  return points
}

/** True on the flat, false on the pavement beside a road. */
export function flatAt(x: number, z: number) {
  const [c, r] = tileAt(x, z)
  if (at(c, r) !== '.') return !solid(c, r)
  const dx = x - c * TILE, dz = z - r * TILE, ex = Math.abs(dx) > KERB ? Math.sign(dx) : 0, ez = Math.abs(dz) > KERB ? Math.sign(dz) : 0
  if (ex && ez) return !solid(c + ex, r) && !solid(c, r + ez) && !solid(c + ex, r + ez)
  return !solid(c + ex, r + ez)
}

export type Bill = 'cone' | 'gnome' | 'bin' | 'lamp'
/** Something that gives way when it is hit. `facing`: the way a lamp's arm or a gnome's nose points. */
export interface Thing extends Post { kind: Bill; facing: number }
const RADIUS = { cone: 0.3, gnome: 0.4, bin: 0.42, lamp: 0.12 }
const thing = (kind: Bill, x: number, z: number, facing = 0): Thing => ({ kind, x, z, facing, r: RADIUS[kind], dx: 0, dz: 0, down: false, wobble: 0, soft: kind !== 'lamp' })
/** The sides of a road tile that have a pavement, unless it is a junction or a bend. */
const sidesOf = ([c, r]: Tile) => { const list = DIRS.map((_, d) => d).filter(d => solid(c + DIRS[d][0], r + DIRS[d][1])); return at(c, r) !== '.' || !list.length || list.length > 2 || list.length === 2 && (list[0] + list[1]) % 2 ? [] : list }
/** Beside every other stretch of road, half a metre behind the kerb. */
const lamps = () => tiles.flatMap((t, i) => {
  const sides = sidesOf(t)
  if (i % 2 || !sides.length || BAYS.some(b => far(b, centre(t)) < 6)) return []
  const d = sides[(i / 2) % sides.length], [x, z] = DIRS[d]
  return [thing('lamp', t[0] * TILE + x * (KERB + 0.5), t[1] * TILE + z * (KERB + 0.5), Math.atan2(-x, -z))]
})
/** It is bin day, so there are wheelie bins all along the kerbs, in ones and twos, and the odd gnome in between. */
const litter = () => {
  const rand = seeded(29), post = lamps(), list: Thing[] = []
  for (const t of tiles) for (const d of sidesOf(t)) {
    if (rand() > 0.62) continue
    const [x, z] = DIRS[d], along = (rand() - 0.5) * 7, n = rand() < 0.4 ? 2 : 1, kind: Bill = rand() < 0.16 ? 'gnome' : 'bin'
    for (let k = 0; k < (kind === 'bin' ? n : 1); k++) {
      const u = along + k * 1.15, p = { x: t[0] * TILE + x * (KERB + 0.9) + (x ? 0 : u), z: t[1] * TILE + z * (KERB + 0.9) + (z ? 0 : u) }
      if (![...HOMES.map(h => h.bin), ...post, ...list].some(o => far(o, p) < 1.1) && !HOMES.some(h => far(h.bin, p) < 2.6 || far(h.bay, p) < 7)) list.push(thing(kind, p.x, p.z, Math.atan2(-x, -z) + (rand() - 0.5) * 0.5))
    }
  }
  return list
}
/** Fishing, mostly. */
const GNOMES: [number, number][] = [[127.5, 54.2], [133, 53.6], [139.5, 54], [146, 53.8], [151.6, 57], [126.6, 66.4], [135, 66.2], [143.6, 66.6]]
/** Either side of the sorting bays, and round a hole in the pavement. */
const CONES: [number, number][] = [[130.4, 113.6], [189.6, 113.6], [132, 14.4], [133.6, 14.1], [135.2, 14.4]]

/** The streets as the truck feels them. `movers` holds whatever is solid and moves. */
export class Streets implements Ground {
  readonly things: Thing[] = [...lamps(), ...litter(), ...GNOMES.map(([x, z], i) => thing('gnome', x, z, z < 60 ? 0 : Math.PI + i)), ...CONES.map(([x, z]) => thing('cone', x, z))]
  movers: Wall[] = []
  surfaceAt(x: number, z: number): Surface { return at(...tileAt(x, z)) === ',' ? { grip: 0.72, drag: 2.6 } : { grip: 1, drag: 1 } }
  heightAt(x: number, z: number) { return flatAt(x, z) ? 0 : KERB_HEIGHT }
  postsNear(x: number, z: number) { return this.things.filter(p => !p.down && Math.abs(p.x - x) < 7 && Math.abs(p.z - z) < 7) }
  wallsNear(x: number, z: number, reach = 5) {
    const near = (w: Wall) => x > Math.min(w.x0, w.x1) - w.r - reach && x < Math.max(w.x0, w.x1) + w.r + reach && z > Math.min(w.z0, w.z1) - w.r - reach && z < Math.max(w.z0, w.z1) + w.r + reach
    return [...WALLS, ...this.movers].filter(near)
  }
  /** Middle of the closest roomy tile that is at least `min` metres away and passes the test. */
  clearNear(x: number, z: number, min = 0, ok: (p: Point) => boolean = () => true): Point {
    let best: Point = START, distance = Infinity
    for (const t of roomy) {
      const p = centre(t), d = Math.hypot(p.x - x, p.z - z)
      if (d >= min && d < distance && ok(p)) { best = p; distance = d }
    }
    return best
  }
}
