import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Points, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three'
import type { Material, Object3D } from 'three'
import { pool, Things } from '../game/Effects'
import { buildings, house, tree } from './Buildings'
import type { Kit } from './Buildings'
import { Batch, flat, Grid, seeded, shade, snowy } from './Shapes'
import { at, centre, COLS, DIRS, HOMES, KERB, KERB_HEIGHT, ROWS, SHOPS, SKIPS, solid, TILE, TREES } from './Streets'
import type { Tile, Streets } from './Streets'

type XZ = [number, number]
const TARMAC = 0x4c4d58, PAVING = 0xa39a90, KERBSTONE = 0xc4bbae, PAINT = 0xe4dfd2, GRASS = 0x7d8a50, POND = 0x4f8fb0, YARD = 0x7f7d80
const OUT = 5 // tiles of town drawn round the edge

/** How awake the street is when each group of windows lights up. The first belongs to the shops, which never sleep. */
const BEDTIMES = [0, 0.3, 0.55, 0.75, 0.92, 1]
/** Painted along the roads: text, x, z and turn. */
const STREETS: [string, number, number, number][] = [['GLASS HALF FULL ROW', 60, 10, 0], ['TIPPING STREET', 188, 40, 0], ['LITTER LANE', 50, 40, 0], ['BINLEY ROAD', 62, 80, 0], ['ROTTEN ROW', 60, 110, 0], ['WASTE NOT, WANT NOT', 120, 140, 0], ['NO TIPPING', 220, 100, Math.PI / 2]]

/** Everything that isn't a vehicle. Colours are neutral: the shift's light sets the mood. */
export class Scenery {
  readonly root = new Group()
  private leaves = flat()
  private clean = flat()
  private names: MeshLambertMaterial[] = []
  private glow = 0
  /** One material for each group of windows. */
  private glass = Array.from({ length: BEDTIMES.length }, () => new MeshLambertMaterial({ vertexColors: true }))
  private pools: InstancedMesh
  private things: Things
  private flakes = flakes()
  private time = 0

  constructor(streets: Streets) {
    const rand = seeded(4711), kit: Kit = { ground: new Grid(), solid: new Grid(), clean: new Grid(), leaves: new Grid(), glass: this.glass.map(() => new Grid()), rand, pick: list => list[Math.floor(rand() * list.length)] }, { ground } = kit
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) (({ '.': road, ',': field, o: pond, ':': yard, '#': plot }) as Record<string, typeof road>)[at(c, r)]?.(ground, [c, r], rand)
    markings(ground); ducks(kit)
    const labels = buildings(kit)
    for (const t of TREES) tree(kit, t.x, t.z, t.size)
    surroundings(kit)
    this.pools = lights(); this.things = new Things(streets.things)
    this.root.add(...ground.meshes(snowy(), false), ...kit.solid.meshes(snowy()), ...kit.clean.meshes(this.clean), ...kit.leaves.meshes(this.leaves), ...kit.glass.flatMap((g, i) => g.meshes(this.glass[i], false)), this.pools, this.things.root, this.flakes)
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      const names = labels.map(l => words(...l, 1))
      this.names = names.map(m => m.material); this.shine()
      this.root.add(...names, ...STREETS.map(([text, x, z, ry]) => words(text, '#d8d3c6', text.length * 1.35, x, z, ry)))
    })
  }
  /** leaves: tint for every tree. glow: how brightly the lamps are lit, 0 to 1. dawn: how awake everybody is, 0 to 1. falling: how much snow is in the air, 0 to 1. */
  mood(leaves: number, glow: number, dawn: number, falling: number) {
    this.leaves.color.set(leaves).multiplyScalar(1 + glow * 0.4)
    this.glass.forEach((m, i) => { const lit = dawn >= BEDTIMES[i] ? 1 : 0; m.color.set(lit ? 0x6b5a48 : 0xffffff); m.emissive.set(0xffb04a).multiplyScalar(lit * (0.45 + 0.55 * glow)) })
    this.pools.visible = glow > 0; (this.pools.material as MeshBasicMaterial).opacity = glow ** 2
    this.flakes.material.uniforms.level.value = falling
    this.things.mood(glow); this.glow = glow; this.shine()
  }
  /** Names and the things they are on stand out after dark. */
  private shine() { this.clean.color.setRGB(1 + this.glow * 1.5, 1 + this.glow, 1 + this.glow * 0.5); for (const m of this.names) m.emissive.setScalar(this.glow * 0.75) }
  /** at: what the camera is looking at, for the falling snow. */
  update(dt: number, at: Vector3) {
    this.time += dt
    this.things.update(dt)
    const u = this.flakes.material.uniforms; u.time.value = this.time; u.at.value.copy(at)
  }
}

/** Falling snow: a box of dots that goes wherever the camera does, and wraps round so that nobody can tell. */
function flakes() {
  const n = 900, rand = seeded(91), g = new BufferGeometry(), box = 90
  g.setAttribute('position', new BufferAttribute(Float32Array.from({ length: n * 3 }, () => rand() * box), 3))
  g.setAttribute('kind', new BufferAttribute(Float32Array.from({ length: n }, () => rand()), 1))
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, level: { value: 0 }, at: { value: new Vector3() } },
    vertexShader: `uniform float time, level; uniform vec3 at; attribute float kind; varying float a;
      void main() {
        vec3 p = position + vec3(time * 1.6 + sin(time * 0.9 + kind * 40.0) * 0.9, -time * (3.0 + kind * 2.5), time * 0.7);
        p.xz = mod(p.xz - at.xz, ${box}.0) - ${box / 2}.0 + at.xz; p.y = at.y + mod(p.y, 34.0);
        a = kind < level ? 0.85 : 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = projectionMatrix[1][1] * (90.0 + 90.0 * kind) / gl_Position.w;
      }`,
    fragmentShader: `varying float a; void main() { if (a == 0.0) discard; float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(0.95, 0.97, 1.0, a * smoothstep(1.0, 0.45, d)); }`,
  })
  const p = new Points(g, m)
  p.frustumCulled = false; p.renderOrder = 6
  return p
}

/** Painted lettering that lies flat, worn unless it is `fresh`. */
function words(text: string, colour: string, width: number, x: number, z: number, ry: number, y = 0.03, fresh = 0) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  ctx.globalCompositeOperation = 'destination-out'
  const rand = seeded(text.length * 97 + 5)
  if (!fresh) for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map, emissive: 0x000000, emissiveMap: map, transparent: true, depthWrite: false, opacity: fresh ? 1 : 0.85 }))
  m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true
  return m
}
/** Repairs, laid one way or the other, on any hard ground. */
function patches(b: Batch, colour: number, rand: () => number, n: number, along: boolean, deep = 0.18) {
  for (let i = 0; i < n; i++) {
    const l = 1.2 + rand() * 5.5, w = 0.5 + rand() * 2, x = (rand() - 0.5) * (TILE - (along ? l : w)), z = (rand() - 0.5) * (TILE - (along ? w : l))
    b.quad(shade(colour, 1 - deep + rand() * deep * 2), along ? l : w, along ? w : l, x, z, 0.003 + i * 0.0008)
  }
}
const tileOf = (g: Grid, t: Tile) => { const c = centre(t); return g.at(c.x, c.z) }

function field(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  b.quad(shade(GRASS, 0.95 + rand() * 0.06), TILE, TILE, 0, 0)
  for (let i = 0; i < 12; i++) b.quad(shade(GRASS, 0.75 + rand() * 0.45), 0.5 + rand() * 1.2, 0.15 + rand() * 0.2, (rand() - 0.5) * 8.5, (rand() - 0.5) * 9.4, 0.007, rand() * 0.5)
}
function pond(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  b.quad(shade(GRASS, 0.9), TILE, TILE, 0, 0)
  const west = at(t[0] - 1, t[1]) === 'o', s = west ? 1 : -1
  b.disc(0xa8987c, 4.9, 0, 0, 0.01, 20).quad(0xa8987c, 5.2, 9.8, -s * 2.6, 0, 0.011).disc(POND, 4.5, 0, 0, 0.02, 20).quad(POND, 5.2, 9, -s * 2.6, 0, 0.021)
  for (let i = 0; i < 6; i++) b.quad(shade(POND, 1.35), 0.8 + rand() * 1.4, 0.09, (rand() - 0.5) * 5, (rand() - 0.5) * 6, 0.03)
}
/** Asleep on the pond. */
function ducks({ solid: s, leaves }: Kit) {
  for (const [x, z, ry] of [[131, 58, 0.6], [134, 61.5, 2], [141, 59, 4], [145, 62, 5.4], [139, 62.6, 1]]) s.put({ x, z }, ry).blob(0xf6f1e4, 0.45, { y: 0.2, sz: 1.4, sy: 0.7 }).blob(0x2f7d4a, 0.24, { y: 0.55, z: 0.45 }).cone(0xf2a02c, 0.1, 0.3, { y: 0.52, z: 0.62, rx: Math.PI / 2 }, 5)
  for (const [x, z] of [[128.4, 63], [147, 57.4], [130, 56.6]]) for (let i = 0; i < 4; i++) leaves.at(x, z).cone(0xffffff, 0.12, 1.5, { x: (i - 1.5) * 0.3, z: (i % 2) * 0.3 }, 5)
}
/** Under the buildings. */
function plot(g: Grid, t: Tile) { tileOf(g, t).quad(shade(PAVING, 0.9), TILE, TILE, 0, 0, KERB_HEIGHT) }
/** Oily concrete, in slabs. */
function yard(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.quad(shade(YARD, 0.95 + rand() * 0.1), 4.94, 4.94, x * 2.5, z * 2.5, 0.004)
  b.quad(shade(YARD, 0.7), TILE, TILE, 0, 0)
  patches(b, 0x727074, rand, 2, rand() < 0.5, 0.1)
}
/** Everything painted on the ground: a coloured bay in front of each skip, and room to stop at each home. */
function markings(g: Grid) {
  for (const { bay, colour } of SKIPS) {
    const b = g.at(bay.x, bay.z)
    b.quad(shade(colour, 0.8), 13, 11, 0, 0, 0.022)
    for (const s of [-1, 1]) { b.quad(PAINT, 0.35, 11, s * 6.6, 0, 0.026); for (let i = 0; i < 3; i++) b.quad(shade(colour, 1.2), 4.2, 0.9, s * 4, -3.6 + i * 3.6, 0.025, s * 0.6) }
  }
  for (const { bay } of HOMES) for (const s of [-1, 1]) g.at(bay.x, bay.z).quad(PAINT, 0.18, 6, s * 4.6, 0, 0.026)
}

/** The rest of the town. */
function surroundings(kit: Kit) {
  const { ground: g, solid: s, rand } = kit
  for (let r = -OUT; r < ROWS + OUT; r++) for (let c = -OUT; c < COLS + OUT; c++) {
    const rim = c >= 0 && r >= 0 && c < COLS && r < ROWS
    if (rim && at(c, r) !== 'x') continue
    const x = c * TILE, z = r * TILE, b = g.at(x, z)
    b.quad(shade(GRASS, 0.9), TILE, TILE, 0, 0, 0.05)
    if (rim) { // a garden wall
      const across = r === 0 || r === ROWS - 1, corner = across && (c === 0 || c === COLS - 1)
      if (!corner) s.at(x, z).box(0xa8604a, across ? TILE : 0.5, 1, across ? 0.5 : TILE, { x: across ? 0 : c ? -4.4 : 4.4, z: across ? r ? -4.4 : 4.4 : 0 })
      if (rand() < 0.6) tree(kit, x + (across ? (rand() - 0.5) * 7 : c ? 1.6 : -1.6), z + (across ? r ? 1.6 : -1.6 : (rand() - 0.5) * 7), 1 + rand() * 0.6)
      continue
    }
    const row = ((r % 3) + 3) % 3
    if (row === 1) { b.quad(TARMAC, TILE, 7, 0, 0, 0.06); continue }
    for (const u of [-2.5, 2.5]) house(kit, x + u, z + (row ? -0.6 : 0.6), 5, 5.8, row ? Math.PI : 0)
  }
}

/** The pools of light that windows and doors make after dark. */
function lights() {
  const spots: [number, number, number, number][] = [
    ...HOMES.map((h): [number, number, number, number] => [h.door.x, h.door.z, 5, 0xffc27a]), ...SHOPS.map((h): [number, number, number, number] => [h.x, 36, 8, 0xc99a60]),
    ...SKIPS.map((k): [number, number, number, number] => [k.x, 112, 13, 0xfff0d0]), [160, 92, 18, 0xffe0a0], [142, 60, 14, 0xa9c4ff],
  ]
  const pools = new InstancedMesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), pool(0xffffff), spots.length), m = new Matrix4()
  spots.forEach(([x, z, r, colour], i) => {
    pools.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(x, 0.13 + i * 0.0002, z)); pools.setColorAt(i, new Color(colour).multiplyScalar(0.3))
  })
  pools.frustumCulled = false
  return pools
}

/** Patched tarmac, kerbs, pavements and road markings for one tile of road. */
function road(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t), h = TILE / 2, side = (TILE - 2 * KERB) / 2, y = KERB_HEIGHT
  const beside = (d: number) => at(t[0] + DIRS[d][0], t[1] + DIRS[d][1]), all = [0, 1, 2, 3], ways = all.filter(d => beside(d) === '.'), shut = all.filter(d => solid(t[0] + DIRS[d][0], t[1] + DIRS[d][1]))
  const straight = ways.length === 2 && (ways[0] + ways[1]) % 2 === 0, eastWest = ways.includes(0) && ways.includes(2)
  b.quad(shade(TARMAC, 0.97 + rand() * 0.06), TILE, TILE, 0, 0); patches(b, TARMAC, rand, 9, eastWest)
  if (straight) for (const lane of [-2.55, -1.0, 1.0, 2.55]) for (let i = 0; i < 2; i++) { // old tyre streaks
    const l = 2 + rand() * 6, a = (rand() - 0.5) * (TILE - l), o = lane + (rand() - 0.5) * 0.3
    b.quad(shade(TARMAC, 0.72), eastWest ? l : 0.14, eastWest ? 0.14 : l, eastWest ? a : o, eastWest ? o : a, 0.011)
  }
  if (rand() < 0.3) { const x = (rand() - 0.5) * 4, z = (rand() - 0.5) * 4; b.disc(shade(TARMAC, 0.6), 0.48, x, z, 0.012).disc(shade(TARMAC, 1.25), 0.38, x, z, 0.0125).disc(shade(TARMAC, 0.75), 0.3, x, z, 0.013) }

  // Pavement along each closed side, a line along each open one, then each corner.
  for (const d of all) {
    const [dx, dz] = DIRS[d], across = dx !== 0, o = KERB + side / 2
    if (!shut.includes(d)) { if (beside(d) !== '.') b.quad(PAINT, across ? 0.2 : TILE, across ? TILE : 0.2, dx * 4.6, dz * 4.6, 0.014); continue }
    b.quad(shade(PAVING, 0.97 + rand() * 0.06), across ? side : 2 * KERB, across ? 2 * KERB : side, dx * o, dz * o, y)
    b.quad(KERBSTONE, across ? 0.22 : 2 * KERB, across ? 2 * KERB : 0.22, dx * (KERB + 0.11), dz * (KERB + 0.11), y + 0.004)
    for (let i = -3; i <= 3; i++) b.quad(shade(PAVING, 0.84), across ? side - 0.3 : 0.05, across ? 0.05 : side - 0.3, dx * (o + 0.13) + (across ? 0 : i), dz * (o + 0.13) + (across ? i : 0), y + 0.003)
    if (rand() < 0.4) b.quad(shade(TARMAC, 0.5), across ? 0.35 : 0.8, across ? 0.8 : 0.35, dx * (KERB - 0.22), dz * (KERB - 0.22), 0.014) // drain
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const ex = !solid(t[0] + sx, t[1]), ez = !solid(t[0], t[1] + sz), o = KERB + side / 2
    const arc = (cx: number, cz: number, r: number, from: number, to: number, n = 7): XZ[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] })
    if (ex && ez) {
      if (!solid(t[0] + sx, t[1] + sz)) continue
      const a = Math.atan2(-sz, -sx), edge = arc(sx * h, sz * h, side, a - Math.PI / 4, a + Math.PI / 4), inner = arc(sx * h, sz * h, side - 0.22, a + Math.PI / 4, a - Math.PI / 4)
      b.poly(KERBSTONE, [...edge, [sx * h, sz * h]], { y }).poly(PAVING, [...inner, [sx * h, sz * h]], { y: y + 0.004 })
      continue
    }
    b.quad(PAVING, side, side, sx * o, sz * o, y)
    if (ex || ez) b.quad(KERBSTONE, ex ? side : 0.22, ex ? 0.22 : side, ex ? sx * o : sx * (KERB + 0.11), ex ? sz * (KERB + 0.11) : sz * o, y + 0.004)
    else { // outside of a bend: round it off
      const r = 2.6, k = KERB - r, a = Math.atan2(sz, sx), edge = arc(sx * k, sz * k, r, a - Math.PI / 4, a + Math.PI / 4), outer = arc(sx * k, sz * k, r + 0.22, a + Math.PI / 4, a - Math.PI / 4)
      const far = KERB + 0.24, ends: XZ[] = [[sx * k, sz * far], [sx * far, sz * far], [sx * far, sz * k]] // wide enough to cover the straight kerbs
      b.poly(PAVING, [...edge, ...(sx === sz ? ends : ends.reverse())], { y: y + 0.006 }).poly(KERBSTONE, [...edge, ...outer], { y: y + 0.008 })
    }
  }

  const dash = (x: number, z: number, l: number, w: number, ew: boolean) => b.quad(shade(PAINT, 0.88 + rand() * 0.16), ew ? l : w, ew ? w : l, x, z, 0.016)
  if (straight) for (const o of [-2.5, 2.5]) dash(eastWest ? o : 0, eastWest ? 0 : o, 2.4, 0.16, eastWest)
  else if (ways.length > 2) for (const d of ways) { // a junction: give way from the side road
    if (ways.length === 3 ? ways.includes((d + 2) % 4) : d % 2 === 0) continue
    const [dx, dz] = DIRS[d]
    if ([-1, 1].some(s => at(t[0] + dz * s, t[1] + dx * s) === '.' && at(t[0] + dx + dz * s, t[1] + dz + dx * s) === '.')) continue // two roads wide
    for (const row of [0, 0.32]) for (let i = 0; i < 4; i++) { const o = 0.55 + i * 0.85; dash(dx * (h - 0.5 + row) + dz * -o, dz * (h - 0.5 + row) + dx * o, 0.5, 0.14, dz !== 0) }
  }
}

export function dispose(o: Object3D) {
  o.traverse(c => { const m = c as Mesh; m.geometry?.dispose(); (m as InstancedMesh).isInstancedMesh && (m as InstancedMesh).dispose(); for (const x of [m.material ?? []].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
}
