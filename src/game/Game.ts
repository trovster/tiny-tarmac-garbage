import { Group, Mesh, MeshBasicMaterial, Scene, Vector3, WebGLRenderer } from 'three'
import { itemMesh, itemSize, person, TrafficModel, Truck, vehicleMood, wrapPaper } from '../models'
import { BAY, HOMES, KERB_HEIGHT } from '../world/Streets'
import type { Home, Point } from '../world/Streets'
import { dispose, Scenery } from '../world/Scenery'
import { Batch, snow } from '../world/Shapes'
import { billed, UI, unlocked } from '../ui/UI'
import { Bot } from './Bot'
import { Overhead } from './Camera'
import { headlights, Puffs, SkidMarks } from './Effects'
import { Input } from './Input'
import { Light } from './Mood'
import { SHIFTS, Shift, starsFor } from './Shift'
import type { Item, ShiftEvent } from './Shift'
import { Sound } from './Sound'
import { loadMuted, saveMuted, saveBest } from './Storage'
import { CAPACITY } from './Vehicle'

const STEP = 1 / 120, WHITE = 0xfff6e4, YELLOW = 0xffbe3d, INK = 0x24262c
const DUST = 0xd8cdb8, ORANGE = 0xff8a2e, RED = 0xdf3b30
const COLOURS = { paper: 0x3b82d6, glass: 0x37a058, tins: 0xf2b632, bear: 0xb9773c }
const MOANS = ['“Do you know what time it is?”', '“I was having a lovely dream”', '“You’re late. AND you’re loud”', '“That’s staying on my drive, then”']

interface Flight { mesh: Mesh; from: Vector3; to: () => Vector3; age: number; length: number; height: number; spin: number; size: [number, number]; done: () => void }

/** A dashed yellow ring on the ground, with a dark edge so it shows on tarmac and concrete. */
function ring(radius: number) {
  const g = new Batch(), n = Math.round(radius * 3) * 2, r = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d]
  for (const [colour, grow, y] of [[INK, 0.1, 0], [YELLOW, 0, 0.012]]) for (let i = 0; i < n; i += 2) {
    const e = grow / radius, a = i / n * Math.PI * 2 - e, b = (i + 1.3) / n * Math.PI * 2 + e
    g.poly(colour, [r(a, radius - 0.42 - grow), r(b, radius - 0.42 - grow), r(b, radius + grow), r(a, radius + grow)], { y })
  }
  return new Mesh(g.geometry(), new MeshBasicMaterial({ vertexColors: true }))
}

/** The arrow round the truck, the marker over the target, and whatever is lying about. All drawn, never felt. */
class Pointers {
  readonly root = new Group()
  private arrow = new Group()
  private marker = new Group()
  private rings = { item: ring(2.4), bay: ring(BAY) }
  private tint = new MeshBasicMaterial({ color: WHITE, depthTest: false, transparent: true })
  private items = new Map<number, Mesh>()
  constructor() {
    const arrow = (grow: number): [number, number][] => [[0, 1.5 + grow * 1.5], [1.25 + grow * 1.3, -0.35 - grow * 0.4], [0.5 + grow, -0.35 - grow * 0.4], [0.5 + grow, -1.2 - grow], [-0.5 - grow, -1.2 - grow], [-0.5 - grow, -0.35 - grow * 0.4], [-1.25 - grow * 1.3, -0.35 - grow * 0.4]]
    const dark = new MeshBasicMaterial({ color: INK, depthTest: false, transparent: true })
    const outline = new Mesh(new Batch().poly(INK, arrow(0.24)).geometry(), dark), face = new Mesh(new Batch().poly(WHITE, arrow(0)).geometry(), this.tint)
    outline.renderOrder = 20; face.renderOrder = 21
    this.arrow.add(outline, face)
    const cone = new Mesh(new Batch().cone(WHITE, 1, 1.5, { y: 1.5, rx: Math.PI }, 4).geometry(), this.tint), shell = new Mesh(new Batch().cone(INK, 1.32, 1.95, { y: 1.72, rx: Math.PI }, 4).geometry(), dark)
    shell.renderOrder = 18; cone.renderOrder = 19
    this.marker.add(shell, cone)
    this.root.add(this.arrow, this.marker, ...Object.values(this.rings))
  }
  update(run: Shift, truck: Vector3, time: number, visible: boolean) {
    const t = run.target, pick = t.kind === 'item' || t.kind === 'home' || t.kind === 'cart', high = t.kind === 'cart', bay = t.kind === 'item' ? 'item' : high ? '' : 'bay'
    const distance = Math.hypot(t.x - truck.x, t.z - truck.z) || 1, dx = (t.x - truck.x) / distance, dz = (t.z - truck.z) / distance, near = distance < (high ? 19 : 11) || run.done
    this.arrow.visible = visible && !near; this.marker.visible = visible && !run.done && !run.busy
    this.tint.color.set(pick ? WHITE : YELLOW)
    this.arrow.position.set(truck.x + dx * 6.4, truck.y + 3.5 + run.onboard * 0.3, truck.z + dz * 6.4)
    this.arrow.rotation.y = Math.atan2(dx, dz); this.arrow.scale.setScalar(1.05 + Math.sin(time * 6) * 0.06)
    this.marker.position.set(t.x, (high ? 7.6 : t.kind === 'item' ? 2.6 : 4.4) + Math.abs(Math.sin(time * 4)) * 0.9, t.z); this.marker.rotation.y = time * 2
    for (const [name, m] of Object.entries(this.rings)) {
      m.visible = visible && !run.done && name === bay // over the pavement, as a bay is wider than the road
      m.position.set(t.x, KERB_HEIGHT + 0.04, t.z); m.rotation.y = -time * (name === 'bay' ? 0.4 : 1); m.scale.setScalar(1 + Math.sin(time * 5) * 0.03)
    }
    const live = run.dropped
    for (const [id, m] of this.items) if (!live.some(b => b.id === id)) { m.removeFromParent(); this.items.delete(id) }
    for (const b of live) {
      let m = this.items.get(b.id)
      if (!m) { this.items.set(b.id, m = itemMesh(b.item, itemSize(b.item, LYING))); this.root.add(m) }
      m.visible = b.age > 0.9
      m.position.set(b.x, 0.02, b.z); m.rotation.y = b.id * 1.3
    }
    return near || !visible ? null : { x: this.arrow.position.x + dx * 2.6, y: this.arrow.position.y, z: this.arrow.position.z + dz * 2.6, metres: Math.max(10, Math.round(distance / 10) * 10) }
  }
  clear() { for (const m of this.items.values()) m.removeFromParent(); this.items.clear() }
}
const LYING = 6 // things on the ground are drawn as big as in this place in the pile

type Mode = 'title' | 'playing' | 'paused' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  run!: Shift
  mode: Mode = 'title'
  private scene = new Scene()
  private view = new Overhead()
  private light: Light
  private scenery?: Scenery
  private truck = new Truck()
  private beams = headlights()
  private pointers = new Pointers()
  private skids = new SkidMarks()
  private puffs = new Puffs()
  private flights: Flight[] = []
  private dock = new Group()
  /** What has been left out at each home on this round, and whoever is standing at the door. */
  private crates = new Map<Item, Mesh>()
  private people = new Map<Home, Mesh>()
  private traffic: TrafficModel[] = []
  private smokes = 0
  private sound?: Sound
  private muted = loadMuted()
  private bot?: Bot
  private index = 0
  private shown = 0
  private accumulator = 0
  private last = 0
  private time = 0
  private admiring = 0 // no arrow until then, so that nothing covers the reunion
  private ending = 0
  private lampsBy?: 'hand'
  private id = SHIFTS[0].id
  private dawn = -1
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.scene.add(this.truck.root, this.pointers.root, this.beams, this.skids.mesh, this.puffs.mesh, this.dock)
    this.ui = new UI(parent, this.input, {
      start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(i),
    })
    this.ui.muted(this.muted)
    const { signal } = this.controller
    const sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the road sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    // Sound needs a tap or key press first, which ?shift= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
    this.draw()
  }
  private get aside() { return this.mode === 'title' ? innerWidth > innerHeight ? 0.2 : 0.0001 : 0 }
  private wake() {
    try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ }
  }
  /** The truck's headlamps. They come on by themselves after dark, and L switches them. */
  private lights(on: boolean) { this.beams.visible = on; this.truck.lights(on) }
  private mood(i: number) {
    this.id = SHIFTS[i].id; this.dawn = this.run.dawn; this.lampsBy = undefined
    const boxing = this.id === 'boxing'
    wrapPaper(boxing); snow.value = boxing ? 0.85 : 0
    this.brighten()
  }
  /** Night turns into morning, as the street wakes up. */
  private brighten() {
    const m = this.light.set(this.id, this.dawn)
    this.scenery?.mood(m.leaves, m.glow, this.dawn, m.falling); vehicleMood(m.glow)
    if (!this.lampsBy) this.lights(m.glow > 0.3)
    this.beams.material.opacity = Math.max(0.3, m.glow ** 2) * (this.id === 'boxing' ? 0.45 : 0.9) // snow is bright already
  }
  private load(run: Shift) {
    this.run = run
    if (this.scenery) { this.scenery.root.removeFromParent(); dispose(this.scenery.root) }
    this.scenery = new Scenery(run.streets)
    for (const m of [...this.traffic.map(t => t.root), ...this.crates.values(), ...this.people.values()]) m.removeFromParent()
    this.traffic = []; this.crates.clear(); this.people.clear()
    this.scene.add(this.scenery.root)
    this.flights.forEach(f => f.mesh.removeFromParent()); this.flights = []
    this.dock.clear(); this.pointers.clear(); this.skids.clear()
    this.shown = run.onboard; this.accumulator = 0; this.ending = 0; this.last = performance.now()
    this.input.clear()
  }
  title() { this.mode = 'title'; this.sound?.setActive(false); this.demo(); this.ui.title() }
  /** The bot drives the latest shift behind the title, over and over. */
  private demo() {
    const i = Math.max(0, SHIFTS.findLastIndex((_, i) => unlocked(i)))
    this.load(new Shift(SHIFTS[i])); this.bot = new Bot(this.run)
    for (let t = 0; t < 90 && this.run.onboard < 5 && !this.run.awake; t += STEP) this.run.step(STEP, this.bot.input(STEP)) // start with something on board
    this.run.events = []; this.shown = this.run.onboard; this.mood(i)
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Shift(SHIFTS[i])); this.mood(i); this.ui.play(this.run)
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true)
    setTimeout(() => { if (this.mode === 'playing' && this.run.time < 1) this.brief() }, 500)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(); this.sound?.setActive(false) }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(this.run); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says what the job is. */
  private brief() {
    const { kind, round, child } = this.run
    this.ui.toast(kind === 'round' ? `Collect from ${round.length} homes. Shh!` : kind === 'teddy' ? `A bear from ${child.name} went out by mistake! Catch the bin lorry` : 'Back to the depot, and sort it by colour')
  }
  private finish() {
    const { def, time, lost } = this.run, stars = starsFor(def, time, lost), { best, record } = saveBest(def.id, time, stars)
    this.mode = 'results'
    this.ui.results(this.index, this.run, stars, best, record, i => this.sound?.play('star', i))
    this.input.clear()
  }

  private fly(item: Item, size: number, from: Vector3, to: () => Vector3, length: number, height: number, done: () => void, end = size, spin = 0) {
    const mesh = itemMesh(item, size); mesh.position.copy(from); this.scene.add(mesh)
    this.flights.push({ mesh, from, to, age: 0, length, height, spin, size: [1, end / size], done })
  }
  private react(e: ShiftEvent) {
    const { x, z } = e.at, s = this.run, n = s.onboard, quiet = this.mode === 'title', near = Math.max(0, 1 - Math.hypot(x - s.vehicle.position.x, z - s.vehicle.position.z) / 70)
    const say = (text: string, warn = false) => { if (!quiet) this.ui.toast(text, warn) }, sound = (...a: Parameters<Sound['play']>) => { if (!quiet) this.sound?.play(...a) }
    const lands = (slot: number) => () => { this.shown = Math.max(this.shown, Math.min(slot + 1, s.onboard)) }
    if (['bump', 'done', 'honk', 'wrong', 'wobble', 'stir', 'awake', 'bear'].includes(e.type)) sound(e.type as 'bump', e.power, near)
    switch (e.type) {
      case 'job': this.later(s.kind === 'sort' && s.def.jobs[s.job - 1] === 'round' ? 0.6 : 2.4); break
      case 'pickup': {
        const slot = e.slot!, item = e.item!
        this.fly(item, itemSize(item, LYING), new Vector3(e.loose!.x, 0.1, e.loose!.z), () => this.truck.slot(slot), 0.34, 2.6, lands(slot), itemSize(item, slot))
        this.puffs.burst(e.loose!.x, 0.6, e.loose!.z, [YELLOW, WHITE], 8, 0.2, 5)
        sound('pickup', Math.min(6, n)); break
      }
      case 'load': { // thrown on by the crew, who are much too quick to be seen
        const slot = e.slot!, item = e.item!, { bin } = e.home!
        this.fly(item, itemSize(item, 9), new Vector3(bin.x, 0.6, bin.z), () => this.truck.slot(slot), 0.42, 2.5 + slot * 0.2, () => { lands(slot)(); sound(item.kind as 'glass'); const p = this.truck.slot(slot); this.puffs.burst(p.x, p.y + 0.6, p.z, [COLOURS[item.kind], WHITE], 6, 0.16, 4) }, itemSize(item, slot), 0.8)
        break
      }
      case 'cleared': say(`Next: ${s.stop!.home.name}`); break
      case 'moan': say(MOANS[s.lost % MOANS.length], true); sound('knock'); break
      case 'tip': {
        this.shown = n
        const item = e.item!, { x, z } = e.skip!, spot = new Vector3(x + (Math.random() - 0.5) * 9, 1.6, z + (Math.random() - 0.5) * 2.4)
        this.fly(item, itemSize(item, e.slot!), this.truck.slot(e.slot!), () => spot, 0.6, 4, () => { this.puffs.burst(spot.x, 2, spot.z, [COLOURS[item.kind], WHITE], 10, 0.2, 5); sound(item.kind as 'glass') }, 1.4, 7)
        break
      }
      case 'sorted': if (!s.done && s.kind === 'sort' && n) say(`That’s the ${e.skip!.kind} done`); sound('full'); break
      case 'wrong': say(`You have no ${e.skip!.kind} on board`, true); break
      case 'hail': say('He’s stopped! Pull up beside him'); sound('honk', 1, 1); break
      case 'bear': this.fly(e.item!, 1.9, new Vector3(x, 3, z), () => this.truck.slot(e.slot!), 0.7, 4, lands(e.slot!), itemSize(e.item!, 0), 6.3); say(`Got the bear! Take it home to ${s.child.name}`); break
      case 'hug': {
        this.shown = n; this.admiring = this.time + 2.4
        const { door, side } = e.home!, spot = new Vector3(door.x - 1.1, KERB_HEIGHT, door.z + (side === 1 ? 0.3 : -0.3))
        this.fly(e.item!, 1.75, this.truck.slot(e.slot!), () => spot, 0.6, 4, () => { const m = itemMesh(e.item!, 1.75); m.position.copy(spot); this.dock.add(m); this.puffs.burst(spot.x, 1.6, spot.z, [RED, 0xff9ec0, WHITE], 18, 0.2, 5); sound('bear') }, 1.75, 6.3)
        say('Reunited! It smells a bit, but nobody minds'); sound('full'); break
      }
      case 'wobble': say('Steady! It’s going to topple', true); break
      case 'knock': {
        this.shown = Math.min(this.shown, n)
        const b = e.loose!, { kind } = e.item!, size = itemSize(e.item!, e.slot!)
        this.fly(e.item!, size, this.truck.slot(e.slot!), () => new Vector3(b.x, 0.05, b.z), 0.9, 5, () => { this.puffs.burst(b.x, 0.3, b.z, [COLOURS[kind], WHITE], 12, 0.26, 5); sound(kind === 'glass' ? 'smash' : kind === 'bear' ? 'bear' : 'land') }, itemSize(e.item!, LYING), 9)
        sound('knock'); if (!quiet) this.view.shake(0.8)
        say(kind === 'bear' ? 'Bear overboard! Go back!' : `The ${kind} fell off! Go back for ${kind === 'tins' ? 'them' : 'it'}`, true); break
      }
      case 'stir': say('Curtains are twitching…', true); break
      case 'awake': say(s.kind === 'round' ? 'Everybody’s up, and they’re not happy' : 'Good morning! Everybody’s up', true); break
      case 'bump': if (!quiet && e.power! > 2) this.view.shake(e.power! * 0.09); break
      case 'bill':
        this.puffs.burst(x, 1, z, e.bill === 'lamp' ? [0x8f949c, 0xffe3a6] : e.bill === 'gnome' ? [RED, 0x3f7fc1, WHITE] : e.bill === 'bin' ? [0x37a058, 0x3d4a44, WHITE, 0xc4925a] : [0xf07a22, WHITE], e.bill === 'cone' ? 6 : 16, 0.22, 6)
        sound(e.bill === 'lamp' ? 'felled' : e.bill === 'bin' ? 'tins' : 'knock'); if (!quiet) this.view.shake(e.bill === 'cone' ? 0.15 : 0.5)
        say(billed(e.bill!), true); break
      case 'done':
        this.puffs.burst(x, 2, z, [YELLOW, WHITE, 0x4fb0c9, ORANGE], 40, 0.28, 11)
        this.ending = 2
        break
    }
  }
  /** Gives the last thing that was said time to be read before the next job. */
  private later(seconds: number) { const s = this.run; setTimeout(() => { if (this.run === s && this.mode === 'playing' && !s.done) this.brief() }, seconds * 1000) }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause') && (this.mode === 'playing' || this.mode === 'paused')) this.pause()
    if (this.mode === 'paused' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lampsBy = 'hand'; this.lights(!this.beams.visible); this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing') { this.run.recover(); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true) }
    const s = this.run, v = s.vehicle
    this.time += dt; this.accumulator += dt
    s.horn = !this.bot && this.input.isHeld('horn')
    while (this.accumulator >= STEP) {
      this.input.update(STEP, v.yaw)
      s.step(STEP, this.bot ? this.bot.input(STEP) : this.input)
      this.accumulator -= STEP
    }
    for (const e of s.events.splice(0)) this.react(e)

    const at = this.truck.root.position
    this.truck.update(v, this.accumulator / STEP, dt, s.stack.slice(0, this.shown), this.time, s.sway)
    this.beams.position.set(at.x, 0, at.z); this.beams.rotation.y = v.yaw
    this.scenery!.update(dt, this.view.focus)
    if (Math.abs(s.dawn - this.dawn) > 0.002) { this.dawn += Math.sign(s.dawn - this.dawn) * Math.min(Math.abs(s.dawn - this.dawn), dt * 0.25); this.brighten() }
    s.traffic.movers.forEach((m, i) => {
      if (!this.traffic[i]) this.scene.add((this.traffic[i] = new TrafficModel(m)).root)
      if (m === s.traffic.cart) this.traffic[i].hostage(s.captive)
      this.traffic[i].update(m, dt)
    })
    this.kerbside()
    this.skids.update(v)
    this.smoke(dt)
    this.puffs.update(dt)
    const landed: Flight[] = []
    this.flights = this.flights.filter(f => {
      f.age += dt
      const t = Math.min(1, f.age / f.length), to = f.to()
      f.mesh.position.lerpVectors(f.from, to, t); f.mesh.position.y += Math.sin(Math.PI * t) * f.height
      f.mesh.rotation.set(f.spin * t * 0.7, f.spin * t, 0); f.mesh.scale.setScalar(f.size[0] + (f.size[1] - f.size[0]) * t)
      if (t < 1) return true
      f.mesh.removeFromParent(); landed.push(f); return false
    })
    for (const f of landed) f.done() // which may send it off again
    this.view.update(v, at, dt, this.aside)
    const label = this.pointers.update(s, at, this.time, this.mode === 'playing' && this.time > this.admiring)
    if (this.mode === 'playing') {
      this.sound?.update(v, this.input.throttle, this.input.isHeld('horn'), s.dawn, Math.abs(s.sway))
      const p = label && new Vector3(label.x, label.y, label.z).project(this.view.camera)
      this.ui.update(s, this.shown, p && { x: (p.x + 1) / 2 * this.canvas.clientWidth, y: (1 - p.y) / 2 * this.canvas.clientHeight, metres: label.metres })
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update(v, 0, false, 0, 0)
    if (this.mode === 'title' && s.done && (this.ending -= dt) <= 0) this.demo()
    this.draw()
    this.adapt(raw)
  }
  /** Crates wait at the kerb until they are collected. The child waits for the bear, and once they have been woken so does everybody else. */
  private kerbside() {
    const s = this.run, stops = s.kind === 'round' && !s.done ? s.round.slice(s.cleared) : [], left = new Set(stops.flatMap(p => p.items))
    for (const [item, m] of this.crates) if (!left.has(item)) { m.removeFromParent(); this.crates.delete(item) }
    for (const { home, items } of stops) items.forEach((item, i) => {
      if (this.crates.has(item)) return
      const m = itemMesh(item, itemSize(item, 9)), d = home.side === 1 ? -1 : 1
      m.position.set(home.bin.x + (i % 2 ? 2.2 : 0), KERB_HEIGHT + (i > 1 ? 0.95 : 0), home.bin.z + d * 0.1); m.rotation.y = (i - 0.5) * 0.24
      this.crates.set(item, m); this.scene.add(m)
    })
    const child = s.kind === 'teddy' && !s.captive, up = [...child ? [s.child] : [], ...s.awake ? stops.map(p => p.home) : []]
    for (const [home, m] of this.people) if (home !== s.child && !up.includes(home)) { m.removeFromParent(); this.people.delete(home) }
    for (const home of up) if (!this.people.has(home)) {
      const m = person(HOMES.indexOf(home), home === s.child); m.position.set(home.door.x, KERB_HEIGHT, home.door.z); this.people.set(home, m); this.scene.add(m)
    }
    for (const [home, m] of this.people) { m.position.y = KERB_HEIGHT + Math.abs(Math.sin(this.time * (home === s.child ? 7 : 3.5) + home.x)) * (home === s.child ? 0.5 : 0.12); m.rotation.y = Math.sin(this.time * 2 + home.x) * 0.3 }
  }
  private smoke(dt: number) {
    const s = this.run, v = s.vehicle, f = v.forward, { x, z } = v.position
    v.wheels.forEach((w, i) => {
      const side = i % 2 ? 1 : -1, grass = w.surface.drag > 1
      if ((w.skid > 0.25 || grass && v.speed > 3) && w.grounded && Math.random() < dt * 20) this.puffs.add(w.point.x, 0.2, w.point.z, grass ? 0x7d6a42 : DUST, 0.25 + Math.random() * 0.3, 0.6, v.velocity.x * 0.18 + side * f.z * 0.6, 0.7, v.velocity.z * 0.18 - side * f.x * 0.6)
    })
    if ((this.smokes -= dt) < 0) { // chimneys, once people are up
      this.smokes = 0.3
      if (s.dawn > 0.6) for (const c of HOMES as Point[]) if (Math.hypot(c.x - x, c.z - z) < 40) this.puffs.add(c.x + 2, 6.6, c.z, 0xdde0e6, 0.36 + Math.random() * 0.25, 2.2, 0.7, 1.1, 0.2)
    }
    if (Math.random() < dt * (this.input.throttle && this.mode === 'playing' ? 9 : 2.5)) { // exhaust, from the stack behind the cab
      this.puffs.add(x + f.x * 1.68 - f.z * 1.22, 3.3, z + f.z * 1.68 + f.x * 1.22, 0x8d8a88, 0.2 + Math.random() * 0.14, 0.7, 0, 1.4, 0)
    }
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() } // not resize(), which makes the camera jump
  }
  /** For development and artwork: puts this many things on board, with a bear on top if there are ten or more. */
  boxes(n: number) {
    this.run.stack = Array.from({ length: Math.min(CAPACITY, n) }, (_, i): Item => i > 8 && i === n - 1 ? { kind: 'bear', look: 0 } : { kind: (['paper', 'glass', 'tins'] as const)[(i * 2 + (i > 5 ? 1 : 0)) % 3], look: i % 3 })
    this.run.vehicle.setBoxes(n); this.shown = this.run.onboard
  }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); if (this.scenery) dispose(this.scenery.root); this.renderer.dispose(); this.ui.root.remove() }
}
