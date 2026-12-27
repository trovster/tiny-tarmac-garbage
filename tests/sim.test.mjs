import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { modules } from './harness.mjs'

const { server, result: [{ Vehicle, apart }, A, S, { Traffic }, { stickDrive }, Storage, { unlocked }, { Truck }] } =
  await modules(['game/Vehicle', 'world/Streets', 'game/Shift', 'game/Traffic', 'game/Input', 'game/Storage', 'ui/UI', 'models'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
const open = { surfaceAt: () => ({ grip: 1, drag: 1 }), heightAt: () => 0, postsNear: () => [], wallsNear: () => [] }
function truck(boxes = 0, speed = 0) {
  const v = new Vehicle(); v.setBoxes(boxes); v.reset(0, 0, 0); drive(v, 1)
  while (v.speed < speed) v.step(DT, { ...idle, throttle: 1 }, open)
  return v
}
function drive(v, seconds, input = idle, world = open, each) {
  for (let t = 0; t < seconds; t += DT) { v.step(DT, { ...idle, ...(typeof input === 'function' ? input(t) : input) }, world); each?.(v) }
}
/** A swerve: hard one way, then hard the other. */
const flick = t => ({ steer: t < 0.7 ? 1 : t < 1.4 ? -1 : 0, throttle: 1 })
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), name = p => `${p.x.toFixed(0)},${p.z.toFixed(0)}`
const BAYS = [...A.SKIPS, ...A.HOMES].map(b => b.bay)
/** A shift of these jobs and nothing else, with nobody about. */
const shift = (jobs, more = {}) => new S.Shift({ id: 'early', name: '', jobs, homes: 3, each: 2, traffic: 0, seed: 1, par: 99, wake: 1e6, ...more })
const place = (s, p, yaw = Math.PI / 2) => { s.vehicle.reset(p.x, p.z, yaw); s.step(DT, idle) }
const wait = (s, seconds, input = idle, each) => { for (let t = 0; t < seconds; t += DT) { s.step(DT, { ...idle, ...input }); each?.(s) } }
/** Puts these on board. */
const load = (s, ...list) => { s.stack = list.map(kind => ({ kind, look: 0 })); s.vehicle.setBoxes(list.length) }
const kinds = s => s.events.splice(0).map(e => e.type)
test('streets: the map is closed in, has no dead ends, and nothing is out of reach', () => {
  assert(A.MAP.every(r => r.length === A.COLS))
  for (const [c, r] of A.tiles) assert(c > 0 && r > 0 && c < A.COLS - 1 && r < A.ROWS - 1, 'open at the edge')
  const free = A.tiles.filter(t => A.exits(t).length), start = A.tileAt(A.START.x, A.START.z), seen = new Set([start.join()]), queue = [start]
  while (queue.length) { const t = queue.pop(); for (const d of A.exits(t)) { const n = [t[0] + A.DIRS[d][0], t[1] + A.DIRS[d][1]]; if (!seen.has(n.join())) { seen.add(n.join()); queue.push(n) } } }
  for (const t of free) assert(seen.has(t.join()), `can't get to ${t}`)
  for (const t of free.filter(t => A.at(...t) === '.')) assert(A.exits(t).length > 1, `dead end at ${t}`)
})
test('streets: every bay has room for the truck, and there is a way between any two of them', () => {
  for (const a of BAYS) {
    assert(A.room(a, a) > 2.6, `too tight at ${name(a)}: ${A.room(a, a).toFixed(1)}`)
    for (const b of BAYS) for (const d of A.exits(A.tileAt(a.x, a.z))) assert(A.route(A.tileAt(a.x, a.z), A.tileAt(b.x, b.z), d), `${name(a)} to ${name(b)}`)
  }
})
test('streets: lampposts, bins, gnomes and cones stand clear of walls, bays, roads and each other', () => {
  const { things } = new A.Streets()
  assert(things.filter(t => t.kind === 'lamp').length > 25)
  for (const [i, t] of things.entries()) {
    assert(A.room(t, t) > 0, `a ${t.kind} in a wall at ${name(t)}`)
    for (const b of BAYS) assert(far(t, b) > 4, `a ${t.kind} in the bay at ${name(b)}`)
    for (const o of things.slice(i + 1)) assert(far(t, o) > 1, `two things at ${name(t)}`)
  }
})

test('truck: settles level and still', () => {
  for (const n of [0, 13]) { const v = truck(n); drive(v, 3); assert(v.up.y > 0.999); assert(v.speed < 0.02); assert.equal(v.grounded, 4) }
})
test('truck: steering right turns to the driver\'s right', () => {
  const v = truck(0, 5); drive(v, 1, { steer: 1 }) // heading south, so right is west
  assert(v.position.x < -0.5, String(v.position.x))
})
test('truck: bumps into round things with its nose, not only with its tail', () => {
  const v = truck(), wall = { x0: 0, z0: 14, x1: 0, z1: 14, r: 3 }; let hit = 0
  for (let t = 0; t < 4; t += DT) { v.step(DT, { ...idle, throttle: 1 }, { ...open, wallsNear: () => [wall] }); hit = Math.max(hit, v.events.wall) }
  assert(hit > 2); assert(v.position.z < 14 - 3 - 3.4, `the nose is ${(v.position.z + 3.75 - 11).toFixed(1)} m inside it`)
})
test('truck: a full load leans further, and neither ever topples', () => {
  const peak = n => { const v = truck(n, 10); let most = 0; drive(v, 4, flick, open, v => { most = Math.max(most, Math.abs(v.lean)); assert(v.up.y > 0.9) }); return most }
  const empty = peak(0), full = peak(13)
  assert(empty > 0.1 && full > empty * 1.2, `${empty} / ${full}`)
})
test('wheels: nothing shows through the bed, however hard the truck rocks', () => {
  const model = new Truck(), ray = new Raycaster(), down = new Vector3(), at = new Vector3()
  /** Looks straight down on an empty bed: the first thing to be seen has to be the planks. */
  const check = (v, what) => {
    model.update(v, 1, DT, [], 0, 0); model.root.updateMatrixWorld(true)
    const bed = model.root.children[1]
    for (let x = -1.3; x <= 1.31; x += 0.2) for (const z of [-3.4, -2.7, -2.45, -2.2, -1.95, -1.7, -0.6, 0.6, 1.3]) {
      bed.localToWorld(at.set(x, 2.5, z)); down.set(0, -1, 0).transformDirection(bed.matrixWorld)
      ray.set(at, down)
      const [hit] = ray.intersectObject(model.root).filter(h => h.object.visible)
      assert(hit.object.parent === bed && Math.abs(bed.worldToLocal(hit.point).y - 1.12) < 0.02, `${what}: something shows through the bed at ${x.toFixed(2)}, ${z}`)
    }
  }
  for (const n of [0, 13]) {
    const v = truck(n, 12); let k = 0
    check(v, 'level')
    drive(v, 4, flick, open, v => { if (k++ % 6 === 0) check(v, `${n} crates, lean ${v.lean.toFixed(2)}`) })
  }
})


test('round: each home is loaded in turn, one thing at a time, and there is some of everything', () => {
  const s = shift(['round', 'sort']); assert.equal(s.round.length, 3); assert.equal(new Set(s.round.map(r => r.home)).size, 3)
  for (const [i, { home }] of s.round.entries()) {
    assert.deepEqual([s.target.kind, s.target.x, s.target.z], ['home', home.bay.x, home.bay.z])
    place(s, home.bay); wait(s, 0.6); assert(s.busy); assert.equal(s.onboard, i * 2 + 1); wait(s, 0.6); assert(!s.busy); assert.equal(s.onboard, i * 2 + 2)
  }
  assert.equal(s.kind, 'sort'); assert.deepEqual(['paper', 'glass', 'tins'].map(k => s.has(k)), [true, true, true]); assert.equal(s.lost, 0)
})
test('sort: each bay takes its own kind from anywhere in the pile, the wrong one refuses, and the arrow goes to the nearest that is needed', () => {
  const s = shift(['sort']), [paper, glass, tins] = A.SKIPS; load(s, 'paper', 'tins', 'paper', 'tins')
  place(s, glass.bay); wait(s, 1.5); assert.deepEqual(kinds(s), ['wrong'], 'told once'); assert.equal(s.onboard, 4)
  place(s, { x: 130, z: 108 }); assert.equal(s.target.x, paper.bay.x); place(s, { x: 190, z: 108 }); assert.equal(s.target.x, tins.bay.x)
  place(s, paper.bay); wait(s, 1.5); assert.deepEqual(s.stack.map(i => i.kind), ['tins', 'tins']); assert(!s.done); assert(!s.busy); assert.equal(s.target.x, tins.bay.x)
  place(s, tins.bay); wait(s, 1.5); assert(s.done); assert.equal(s.onboard, 0)
})
/** Puts the truck this far behind the bin lorry, going as fast as it is. */
const follow = (s, d) => { const c = s.traffic.cart, v = s.vehicle; v.reset(c.x - Math.sin(c.yaw) * d, c.z - Math.cos(c.yaw) * d, c.yaw); v.velocity.set(Math.sin(c.yaw) * c.v, 0, Math.cos(c.yaw) * c.v) }
test('teddy: stay close behind the bin lorry and it hands the bear over, which then has to go home', () => {
  const s = shift(['teddy']); wait(s, 1); assert(s.captive); assert.equal(s.target.kind, 'cart')
  for (let t = 0; t < 12 && s.captive; t += DT) { follow(s, 11); s.step(DT, idle) }
  assert(!s.captive); const k = kinds(s); assert(k.indexOf('hail') >= 0 && k.indexOf('hail') < k.indexOf('bear')); assert(s.bear); assert.equal(s.dawn < 0.01, true, 'quietly')
  assert.deepEqual([s.target.kind, s.target.x], ['child', s.child.bay.x]); place(s, s.child.bay); wait(s, 1); assert(s.done); assert(kinds(s).includes('hug'))
})
test('teddy: the horn stops the lorry from further off, and wakes people up; out of earshot it does nothing', () => {
  const s = shift(['teddy']); wait(s, 1); s.horn = true; follow(s, 60); s.step(DT, idle); assert(!kinds(s).includes('hail'))
  follow(s, 24); s.step(DT, idle); assert(kinds(s).includes('hail')); assert(s.dawn >= 0.05)
})
/** The furthest the pile leans in a flat-out swerve, and how much of it is lost. */
const swerve = n => { const s = shift(['sort']); load(s, ...Array(n).fill('paper')); place(s, { x: 134, z: 95 }); s.vehicle.velocity.x = 11; let most = 0; for (let t = 0; t < 3; t += DT) { s.step(DT, { ...idle, ...flick(t) }); most = Math.max(most, Math.abs(s.sway)) } return { most, lost: s.lost, seen: kinds(s) } }
test('load: the taller it is the more it sways, a full one warns and then falls in a hard swerve, and a small one never does', () => {
  const small = swerve(4), half = swerve(8), full = swerve(12)
  assert(small.most < half.most && half.most < full.most, `${small.most} / ${half.most} / ${full.most}`); assert.equal(small.lost, 0); assert(full.lost > 0); assert(full.seen.indexOf('wobble') >= 0 && full.seen.indexOf('wobble') < full.seen.indexOf('knock'))
})
test('load: what falls off lands on a clear spot, the arrow points to it, and it can be picked up again', () => {
  const s = shift(['sort']); load(s, 'paper', 'glass'); const top = s.stack.at(-1); place(s, { x: 160, z: 90 }); wait(s, 0.1); s.sway = 1.5; s.step(DT, idle)
  assert.equal(s.lost, 1); assert.equal(s.onboard, 1); const [d] = s.dropped; assert.equal(d.item, top); assert.deepEqual([s.target.kind, s.target.x], ['item', d.x]); assert(A.room(d, d) > 3.4)
  wait(s, 1.2); place(s, d); assert.equal(s.stack.at(-1), top); assert.equal(s.target.kind, 'skip')
})
test('load: the bear always rides on top', () => {
  const s = shift(['round']); load(s, 'bear'); place(s, s.stop.home.bay); wait(s, 1.2); assert.equal(s.onboard, 3); assert.equal(s.stack.at(-1).kind, 'bear')
})
test('dawn: it comes with time and faster with noise; then traffic comes out and every home still to do complains, but the round can be finished', () => {
  const s = shift(['round'], { wake: 100, traffic: 3 }); wait(s, 10); assert.equal(s.dawn, 0, 'nobody wakes before you set off'); s.running = true; wait(s, 10); assert(Math.abs(s.dawn - 0.1) < 0.01)
  s.horn = true; wait(s, 0.5); s.horn = false; assert(s.dawn > 0.16); const before = s.traffic.movers.length; s.dawn = 0.69; wait(s, 40); const k = kinds(s); assert(k.includes('stir') && k.includes('awake')); assert(s.awake); assert.equal(s.traffic.movers.length, before + 3)
  while (!s.done) { place(s, s.stop.home.bay); wait(s, 1.3) }
  assert.equal(s.lost, 3); assert.equal(kinds(s).filter(e => e === 'moan').length, 3)
})
test('throwing the truck about never leaves it stuck or through a wall', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s = shift(['round', 'teddy', 'sort'], { seed }), v = s.vehicle; let k = seed * 7.3, out = 0
    for (let t = 0; t < 60; t += DT) {
      if (Math.floor(t) !== Math.floor(t - DT)) { k = Math.sin(k * 91.7) * 43.1 }
      s.step(DT, { ...idle, steer: Math.sin(k), throttle: k % 1 > -0.6 ? 1 : 0, brake: k % 1 > -0.6 ? 0 : 1 })
      assert(Number.isFinite(v.position.x), 'lost'); out = A.open(...A.tileAt(v.position.x, v.position.z)) ? 0 : out + DT; assert(out < 0.5, `the truck is out at ${name(v.position)}`)
    }
  }
})
test('bills: a cone is £5, a gnome £15 and a bin £25, and none costs you what you carry; a lamppost is £250 and does', () => {
  for (const [kind, cost, lost] of [['cone', 5, 0], ['gnome', 15, 0], ['bin', 25, 0], ['lamp', 250, 1]]) {
    const s = shift(['sort']), free = (t, [x, z]) => A.open(...A.tileAt(t.x - x * 7, t.z - z * 7)) && A.room({ x: t.x - x * 7, z: t.z - z * 7 }, { x: t.x - x * 2.5, z: t.z - z * 2.5 }) > 1.5
    load(s, 'paper', 'glass', 'tins')
    const t = s.streets.things.find(t => t.kind === kind && A.DIRS.some(d => free(t, d))), [x, z] = A.DIRS.find(d => free(t, d))
    s.streets.things.splice(0, Infinity, t) // on its own
    s.vehicle.reset(t.x - x * 7, t.z - z * 7, Math.atan2(x, z)); s.vehicle.velocity.set(x * 9, 0, z * 9)
    for (let k = 0; k < 1.5 && !t.down; k += DT) s.step(DT, { ...idle, throttle: 1 })
    assert(t.down, kind); assert.equal(s.hits[kind], 1); assert.equal(s.owed, cost); assert.equal(s.lost, lost, kind); assert(s.dawn > 0, 'and it is heard')
  }
})
test('recovering puts the truck on clear ground, upright, wherever it was', () => {
  for (const p of [{ x: 90, z: 25 }, { x: 150, z: 25 }, { x: 235, z: 155 }]) { const s = shift(['round']); place(s, p); s.vehicle.rotation.setFromAxisAngle({ x: 0, y: 0, z: 1 }, 3); wait(s, 2.2); assert(s.vehicle.up.y > 0.9); assert(A.exits(A.tileAt(s.vehicle.position.x, s.vehicle.position.z)).length) }
})
test('stars', () => {
  const [d] = S.SHIFTS
  assert.deepEqual(S.starsFor(d, d.par, 0), [true, true, true]); assert.deepEqual(S.starsFor(d, d.par + 1, 2), [true, false, false])
})


test('traffic: five minutes with everybody awake never jams or crashes', () => {
  const traffic = new Traffic(true, true), truck = new Vehicle(); truck.reset(160, 108, 0); traffic.wake(4, 160, 108); assert.equal(traffic.movers.length, 6)
  let worst = 0; const metres = traffic.movers.map(() => 0)
  for (let t = 0; t < 300; t += DT) {
    traffic.step(DT, truck)
    traffic.movers.forEach((m, i) => { metres[i] += m.v * DT; worst = Math.max(worst, m.blocked) })
    if (Math.floor(t * 4) !== Math.floor((t - DT) * 4)) for (const [i, a] of traffic.movers.entries()) for (const b of traffic.movers.slice(i + 1)) assert(apart(a.wall.x0, a.wall.z0, a.wall.x1, a.wall.z1, b.wall) - a.wall.r > -0.3, `${a.kind} and ${b.kind} touch at ${name(a)}`)
  }
  assert(worst < 45, `something waited ${worst.toFixed(0)} s`); assert(metres.every(n => n > 500), metres.map(n => n.toFixed(0)).join())
})

test('thumbstick: turns the short way round to the heading, and backs up when pulled behind', () => {
  assert.equal(stickDrive(0.1, 0, 0).throttle, 0)
  assert(stickDrive(1, 0, 0).steer < 0); assert(stickDrive(1, 0, Math.PI).steer > 0)
  const ahead = stickDrive(0, 1, 0); assert.equal(ahead.throttle, 1); assert(Math.abs(ahead.steer) < 1e-6)
  const back = stickDrive(0, -1, 0); assert.equal(back.throttle, 0); assert.equal(back.brake, 1)
})

test('progress: finishing a shift opens the next, stars are kept, and unreadable data starts fresh', () => {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) } })
  assert.deepEqual([0, 1, 2].map(unlocked), [true, false, false])
  Storage.saveBest('early', 100, [true, true, false])
  assert.deepEqual([0, 1, 2].map(unlocked), [true, true, false])
  assert.deepEqual(Storage.saveBest('early', 120, [true, false, true]), { best: { time: 100, stars: [true, true, true] }, record: false })
  for (const bad of ['{oops', '7', '{"time":"x"}', '[]']) { data.set('tt-garbage:best:early', bad); assert.equal(Storage.loadBest('early'), null, bad); assert(!unlocked(1)) }
  globalThis.location = { search: '?unlock' }
  try { assert(S.SHIFTS.every((_, i) => unlocked(i))) } finally { delete globalThis.location }
  assert(!unlocked(1))
})
