import { BAY, exits, headingOf, HOMES, SKIPS, START, Streets, tileAt } from '../world/Streets'
import type { Bill, Home, Point, Skip, Stuff, Thing } from '../world/Streets'
import { seeded } from '../world/Shapes'
import { Traffic } from './Traffic'
import { angle, apart, CAPACITY, clamp, TUNING, Vehicle } from './Vehicle'
import type { DriveInput } from './Vehicle'

export type JobKind = 'round' | 'sort' | 'teddy'
export type ShiftId = 'early' | 'bottles' | 'bear' | 'bank' | 'boxing'
export interface ShiftDef { id: ShiftId; name: string; jobs: JobKind[]; homes: number; each: number; mostly?: Stuff; traffic: number; seed: number; par: number; wake: number }
/**
 * par: the bot's time (s), checked by tests/bots.mjs. Beat it for the second star. homes: how many are on each round, and `each` how much
 * they put out. mostly: what there is twice as much of. traffic: how many vehicles come out when the street wakes up. wake: how long (s) it
 * sleeps if nobody makes a noise.
 */
export const SHIFTS: ShiftDef[] = [
  { id: 'early', name: 'Early Start', jobs: ['round', 'sort'], homes: 3, each: 2, traffic: 2, seed: 5, par: 94, wake: 130 },
  { id: 'bottles', name: 'Bottle Run', jobs: ['round', 'sort'], homes: 5, each: 2, mostly: 'glass', traffic: 2, seed: 4, par: 95, wake: 125 },
  { id: 'bear', name: 'Bear Hunt', jobs: ['teddy', 'round', 'sort'], homes: 4, each: 2, traffic: 3, seed: 2, par: 155, wake: 200 },
  { id: 'bank', name: 'Bank Holiday', jobs: ['round', 'teddy', 'sort'], homes: 6, each: 2, mostly: 'tins', traffic: 3, seed: 5, par: 204, wake: 150 },
  { id: 'boxing', name: 'Boxing Day', jobs: ['round', 'teddy', 'sort', 'round', 'sort'], homes: 4, each: 3, mostly: 'paper', traffic: 4, seed: 5, par: 320, wake: 350 },
]
export const KNOCK_SPEED = 4 // a hit harder than this (m/s) loses the top of the load
const GRACE = 1.2 // seconds before anything else can be lost
export const LAND = 0.9 // seconds something dropped spends in the air
/** How the pile leans: how quickly it comes back, how soon it settles, how hard a full load is thrown about. It falls at 1. */
const SWAY = { spring: 26, damping: 2.8, gain: 4.3, warn: 0.68 }
const CLOSE = 15, EARSHOT = 28 // metres from the bin lorry that count as following it, and from which its driver can hear the horn
/** What each noise does to the street, as a share of a whole night's sleep. */
const NOISE = { horn: 0.05, blare: 0.05, bump: 0.008, fall: 0.03, glass: 0.07 }
export const starsFor = (def: ShiftDef, time: number, lost: number) => [true, time <= def.par, lost === 0]

/** What you pay for hitting, how much (£), why, and how loud it is. */
export const BILLS: Record<Bill, { cost: number; why: string; noise: number }> = {
  cone: { cost: 5, why: 'That was a cone', noise: 0.01 },
  gnome: { cost: 15, why: 'He was only fishing', noise: 0.03 },
  bin: { cost: 25, why: 'That was next week’s round', noise: 0.05 },
  lamp: { cost: 250, why: 'Bill from the council', noise: 0.15 },
}

/** Something on the truck. look: which of the few kinds of it (0 to 2). */
export interface Item { kind: Stuff | 'bear'; look: number }
/** Something lying about. from: where it was thrown from. */
export interface Loose extends Point { id: number; age: number; item: Item; from: Point }
export interface Stop { home: Home; items: Item[] }
export type TargetKind = 'item' | 'home' | 'skip' | 'cart' | 'child'
export interface ShiftEvent {
  type: 'job' | 'load' | 'cleared' | 'moan' | 'tip' | 'sorted' | 'wrong' | 'hail' | 'bear' | 'hug' | 'pickup' | 'wobble' | 'knock' | 'bill' | 'bump' | 'honk' | 'stir' | 'awake' | 'done'
  at: Point; power?: number; loose?: Loose; item?: Item; bill?: Bill; home?: Home; skip?: Skip; /** Which place in the pile. */ slot?: number
}
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** One shift: the whole game without any drawing. */
export class Shift {
  readonly def: ShiftDef
  readonly streets = new Streets()
  readonly vehicle = new Vehicle()
  readonly traffic: Traffic
  events: ShiftEvent[] = []
  time = 0
  running = false
  done = false
  /** Index of the job being done. */
  job = 0
  /** Standing in a ring while things are thrown on or off: the truck can't be driven. */
  busy = false
  /** The horn is being pressed. */
  horn = false
  /** On the truck, from the bottom up. The last is the first to be lost. */
  stack: Item[] = []
  dropped: Loose[] = []
  /** The homes on this round, and how many have been cleared. */
  round: Stop[] = []
  cleared = 0
  /** Who the bear belongs to. */
  child: Home
  /** Things that fell off, and homes that were up before you got there. */
  lost = 0
  /** How awake the street is, 0 to 1. */
  dawn = 0
  /** How far over the pile is, positive to the driver's left. It falls at 1. */
  sway = 0
  /** How many of each thing you have hit and have to pay for. */
  readonly hits: Record<Bill, number> = { cone: 0, gnome: 0, bin: 0, lamp: 0 }
  private swaying = 0
  private visited: Home[] = []
  private rescued = false
  private chase = 0
  private grace = 0
  private wait = 0
  private toppled = 0
  private told = false
  private warned = 0
  private tooted = false
  private ids = 0

  constructor(def: ShiftDef) {
    this.def = def
    this.traffic = new Traffic(def.jobs.includes('teddy'), def.traffic > 0)
    this.vehicle.reset(START.x, START.z, START.yaw)
    const rand = seeded(def.seed * 331 + 7); rand()
    this.child = HOMES[Math.floor(rand() * HOMES.length)]
    this.visited.push(this.child)
    this.begin()
  }
  get kind(): JobKind { return this.def.jobs[Math.min(this.job, this.def.jobs.length - 1)] }
  get onboard() { return this.stack.length }
  get awake() { return this.dawn >= 1 }
  /** The bear is on the truck, or has fallen off it. */
  get bear() { return this.stack.some(i => i.kind === 'bear') || this.dropped.some(d => d.item.kind === 'bear') }
  /** The bear is still on the back of the bin lorry. */
  get captive() { return !!this.traffic.cart && !this.rescued }
  /** Everything you have to pay (£). */
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  get stop(): Stop | undefined { return this.round[this.cleared] }
  has(kind: Stuff) { return this.stack.some(i => i.kind === kind) }
  /** Where the arrow points: something dropped first, then whatever the job needs next. */
  get target(): Point & { kind: TargetKind } {
    const [p] = this.dropped
    if (p) return { x: p.x, z: p.z, kind: 'item' }
    if (this.kind === 'round') return { ...this.stop!.home.bay, kind: 'home' }
    if (this.kind === 'teddy') { const c = this.traffic.cart!; return this.captive ? { x: c.x, z: c.z, kind: 'cart' } : { ...this.child.bay, kind: 'child' } }
    const from = this.vehicle.position, left = SKIPS.filter(s => this.has(s.kind))
    return { ...(left.length ? left.reduce((a, b) => far(b.bay, from) < far(a.bay, from) ? b : a) : SKIPS[1]).bay, kind: 'skip' }
  }
  private emit(type: ShiftEvent['type'], more: Partial<ShiftEvent> = {}) { this.events.push({ type, at: { x: this.vehicle.position.x, z: this.vehicle.position.z }, ...more }) }
  /** Puts something on the pile, under the bear if it is there. Returns its place. */
  private add(item: Item) {
    const i = this.stack.at(-1)?.kind === 'bear' ? this.onboard - 1 : this.onboard
    this.stack.splice(i, 0, item); this.vehicle.setBoxes(this.onboard)
    return i
  }
  private take(i: number) { const [item] = this.stack.splice(i, 1); this.vehicle.setBoxes(this.onboard); return item }

  /** Sets up the current job. */
  private begin() {
    this.told = false; this.wait = 0
    if (this.kind !== 'round') return
    // Pick some homes, then visit whichever is nearest next. What they put out is dealt round, so there is always some of everything.
    const { homes, each, mostly, seed } = this.def, rand = seeded(seed * 7919 + this.job * 104729 + 1), mix = <T>(list: T[]) => list.map(v => ({ v, k: (rand(), rand()) })).sort((a, b) => a.k - b.k).map(o => o.v)
    const left = mix(HOMES.filter(h => !this.visited.includes(h))).slice(0, homes), deck: Stuff[] = ['paper', 'glass', 'tins', ...mostly ? [mostly, mostly] : []]
    const items = mix(Array.from({ length: homes * each }, (_, i): Item => ({ kind: deck[i % deck.length], look: Math.floor(i / 2) % 3 })))
    this.round = []; this.cleared = 0; this.visited.push(...left)
    for (let from: Point = this.vehicle.position; left.length;) { left.sort((a, b) => far(from, a.bay) - far(from, b.bay)); const home = left.shift()!; this.round.push({ home, items: items.splice(0, each) }); from = home.bay }
  }
  private finish() {
    this.job++
    this.done = this.job === this.def.jobs.length
    if (!this.done) this.begin()
    this.emit(this.done ? 'done' : 'job')
  }
  /** Standing within `r` of a place. */
  private at(p: Point, r: number, slow = 1.3) { return far(this.vehicle.position, p) < r && this.vehicle.speed < slow }
  /** Something the neighbours can hear. */
  private noise(share: number) {
    if (this.awake || this.done) return
    const was = this.dawn
    this.dawn = Math.min(1, this.dawn + share)
    if (this.awake) { this.traffic.wake(this.def.traffic, this.vehicle.position.x, this.vehicle.position.z); this.emit('awake') } else if (was < 0.7 && this.dawn >= 0.7) this.emit('stir')
  }

  step(dt: number, input: DriveInput) {
    const v = this.vehicle, { streets, traffic } = this
    if (this.busy || this.done) input = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) { this.time += dt; this.noise(dt / this.def.wake) }
    streets.movers = traffic.movers.map(m => m.wall)
    v.step(dt, input, streets)
    traffic.step(dt, v)
    for (const m of traffic.honks) this.emit('honk', { at: { x: m.x, z: m.z } })
    this.toppled = v.up.y < 0.4 ? this.toppled + dt : 0
    if (this.toppled > 1.5 || !Number.isFinite(v.position.x)) this.recover()
    this.grace -= dt; this.warned -= dt
    for (const b of this.dropped) b.age += dt
    if (this.done) return

    if (this.horn) this.noise(this.tooted ? NOISE.blare * dt : NOISE.horn)
    this.tooted = this.horn
    const { wall, bump, post } = v.events, felled = v.events.felled as Thing[]
    for (const p of felled) { this.hits[p.kind]++; this.emit('bill', { bill: p.kind, at: { x: p.x, z: p.z } }); this.noise(BILLS[p.kind].noise) }
    if (wall > 1) {
      this.emit('bump', { power: wall }); this.noise(wall * NOISE.bump)
      for (const m of traffic.movers) if (far(m, v.position) < 8) m.leanSpeed += wall * 0.12
    } else if (post > 1 && !felled.length) { this.emit('bump', { power: post }); this.noise(post * NOISE.bump) }
    else if (bump > 0.8) this.emit('bump', { power: bump * 0.5 })
    this.lean(dt, wall)
    if (wall > KNOCK_SPEED || felled.some(p => p.kind === 'lamp') || Math.abs(this.sway) > 1) this.knock()

    this.collect()
    if (this.kind === 'round') this.load(dt)
    else if (this.kind === 'teddy') this.rescue(dt)
    else this.sort(dt)
  }

  /** The pile swings like an upside-down pendulum: a corner throws it outwards, and the more there is on it the further it goes. */
  private lean(dt: number, wall: number) {
    const v = this.vehicle, tall = this.onboard / CAPACITY, throwing = clamp(-v.angularVelocity.y * v.signedSpeed, -12, 12)
    this.swaying += (throwing * SWAY.gain * tall ** 1.2 - this.sway * SWAY.spring - this.swaying * SWAY.damping) * dt
    if (wall > 1) this.swaying += Math.sign(this.sway || 1) * Math.min(5, wall) * 0.5 * tall
    this.sway += this.swaying * dt
    if (Math.abs(this.sway) > SWAY.warn && this.warned < 0) { this.warned = 3; this.emit('wobble') }
  }
  /** One home after another, one thing at a time. */
  private load(dt: number) {
    const { home, items } = this.stop!
    if (!this.busy && !this.dropped.length && this.at(home.bay, BAY)) {
      this.busy = true; this.wait = 0.4
      if (this.awake) { this.lost++; this.emit('moan', { home }) }
    }
    if (!this.busy || (this.wait -= dt) > 0) return
    this.wait = 0.42
    const item = items.shift()!
    this.emit('load', { item, home, slot: this.add(item) })
    if (items.length) return
    this.busy = false; this.cleared++
    if (this.cleared === this.round.length) this.finish()
    else this.emit('cleared', { home })
  }
  /** Each bay takes its own kind and nothing else, from anywhere in the pile. */
  private sort(dt: number) {
    if (!this.dropped.length && !SKIPS.some(s => this.has(s.kind))) { this.finish(); return }
    const skip = SKIPS.find(s => far(this.vehicle.position, s.bay) < BAY)
    if (!skip) { this.told = false; return }
    if (!this.busy) {
      if (this.vehicle.speed > 1.3) return
      if (!this.has(skip.kind)) { if (!this.told) this.emit('wrong', { skip }); this.told = true; return }
      this.busy = this.told = true; this.wait = 0.35
    }
    if ((this.wait -= dt) > 0) return
    this.wait = 0.34
    const slot = this.stack.findLastIndex(i => i.kind === skip.kind), item = this.take(slot)
    this.emit('tip', { item, skip, slot })
    if (!this.has(skip.kind)) { this.busy = false; this.emit('sorted', { skip }) }
  }
  /** Follow the bin lorry for a moment, or sound the horn, and it stops. Then the bear has to go home. */
  private rescue(dt: number) {
    const cart = this.traffic.cart!, v = this.vehicle
    if (this.captive) {
      const d = far(cart, v.position)
      this.chase = Math.max(0, this.chase + (d < CLOSE ? dt : -dt))
      if (!cart.hold && (this.chase > 2 || this.horn && d < EARSHOT)) { cart.hold = true; this.wait = 0.8; this.emit('hail', { at: { x: cart.x, z: cart.z } }) }
      if (!cart.hold || d > CLOSE + 2 || cart.v > 0.1 || (this.wait -= dt) > 0) return
      cart.hold = false; this.rescued = true; this.wait = 0
      const item: Item = { kind: 'bear', look: 0 }
      this.emit('bear', { item, slot: this.add(item), at: { x: cart.x - Math.sin(cart.yaw) * 4, z: cart.z - Math.cos(cart.yaw) * 4 } })
      return
    }
    const slot = this.stack.findIndex(i => i.kind === 'bear')
    if (!this.busy && slot >= 0 && !this.dropped.length && this.at(this.child.bay, BAY)) { this.busy = true; this.wait = 0.45 }
    if (!this.busy || (this.wait -= dt) > 0) return
    this.busy = false
    this.emit('hug', { item: this.take(slot), home: this.child, slot })
    this.finish()
  }
  private collect() {
    const v = this.vehicle, f = v.forward
    for (const b of [...this.dropped]) {
      if (b.age < LAND || this.onboard === CAPACITY || this.busy) continue
      const dx = b.x - v.position.x, dz = b.z - v.position.z
      if (Math.abs(dx * f.x + dz * f.z) > TUNING.halfLength + 0.9 || Math.abs(dx * f.z - dz * f.x) > TUNING.halfWidth + 0.9) continue
      this.dropped.splice(this.dropped.indexOf(b), 1)
      this.emit('pickup', { loose: b, item: b.item, slot: this.add(b.item) })
    }
  }
  /** Throws whatever is on top on to a clear spot near by, away from the truck and from anything else lying about. */
  private knock() {
    if (this.grace > 0 || !this.onboard || this.busy) return
    const { x, z } = this.vehicle.position, slot = this.onboard - 1, item = this.take(slot)
    const spot = this.streets.clearNear(x, z, 7, p => !this.dropped.some(b => far(b, p) < 3) && this.space(p))
    const loose: Loose = { ...spot, id: ++this.ids, age: 0, from: { x, z }, item }
    this.dropped.push(loose)
    this.grace = GRACE; this.lost++; this.swaying *= 0.2; this.sway *= 0.5
    this.emit('knock', { loose, item, slot }); this.noise(item.kind === 'glass' ? NOISE.glass : item.kind === 'bear' ? 0 : NOISE.fall)
  }
  /** Nowhere near anybody else. */
  private space(p: Point) { return this.traffic.movers.every(m => apart(p.x, p.z, p.x, p.z, m.wall) > 4.2) }
  /** Puts the truck back in the middle of the nearest clear spot, facing a way it can go. */
  recover(yaw = this.vehicle.yaw || 0) {
    const v = this.vehicle, x = Number.isFinite(v.position.x) ? v.position.x : START.x, z = Number.isFinite(v.position.z) ? v.position.z : START.z
    let ways: number[] = []
    const turn = (a: number) => Math.abs(angle(a - yaw)), p = this.streets.clearNear(x, z, 0, q => {
      const list = exits(tileAt(q.x, q.z)).map(headingOf)
      if (list.length) ways = list
      return list.length > 0 && this.space(q) && !this.dropped.some(d => far(d, q) < 6)
    })
    v.reset(p.x, p.z, ways.reduce((a, b) => turn(b) < turn(a) ? b : a, ways[0] ?? START.yaw))
    this.toppled = this.sway = this.swaying = 0
  }
}
