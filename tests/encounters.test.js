import test from 'node:test'
import assert from 'node:assert/strict'
import { createModelBuilder } from '@nbonamy/3d'
import { Vector3 } from 'three'
import { createRun } from '@nbonamy/3d-engine-snow/run.js'
import { configureResort } from '../src/config.js'
import { area } from './mountain.js'

const edge = 'upper/descent'
const scene = {
  edge, trigger: 20, outfit: 'navy', powder: 0.5,
  frames: [
    { t: 0, at: 40, offset: 2 },
    { t: 2, at: 80, offset: -2, yaw: 90, pitch: 360, roll: -180, height: 0.4, tuck: 1 },
  ],
}
const fall = {
  edge, trigger: 20, powder: 1.25,
  frames: [
    { t: 0, at: 29 },
    { t: 1, at: 34, leftReach: 1, rightReach: 1 },
    { t: 1.5, at: 37, leftReach: 0.3, tuck: 1, sit: 0.8, roll: 62 },
    { t: 2, at: 39, sit: 1, feetUp: 1, yaw: 80 },
    { t: 3, at: 41, sit: 1 },
  ],
  skis: {
    release: 1.25,
    left: [{ t: 2, at: 39, offset: -3, yaw: -42 }, { t: 4, at: 43, offset: -5, yaw: -23 }],
    right: [{ t: 2.5, at: 40, offset: 4, yaw: 30 }],
  },
}
const scenes = [scene]
configureResort({ ...area, project: () => [0, 0], encounters: scenes })
function withScene(definition, create) {
  scenes[0] = definition
  try { return create() } finally { scenes[0] = scene }
}
const { buildNetwork } = await import('../src/explore/graph.js')
const { cast, crowd } = await import('../src/explore/crowd.js')
const { visitor } = await import('../src/explore/visitors.js')
const { encounters } = await import('../src/explore/encounters.js')

const height = (x, s) => 2100 - 0.32 * s - 0.18 * x
const network = buildNetwork({
  sectors: area.sectors, pistes: { [edge]: { name: 'Turn', colour: 'blue' } }, lifts: {},
}, {}, height, {
  upper: {
    nodes: { 'upper/top': [0, 0], 'upper/base': [60, 60] },
    edges: [{ id: edge, piste: edge, from: 'upper/top', to: 'upper/base', path: [[0, 60]], width: 28 }],
    lifts: [],
  },
})
const course = { network, height }
const rider = () => ({ x: 0, s: 10, speed: 9, heading: 0, line: edge, time: 0, leg: 0 })
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' should equal ' + y)

test('an approach follows player distance through bends and hands off to the timed fall once', () => {
  const approach = [
    { from: 5, at: 30, offset: 1, yaw: -15, tuck: 0.2 },
    { from: 25, at: 50, offset: -1, yaw: 15, tuck: 0.6 },
  ]
  const chase = {
    edge, trigger: 45, approach, powder: 0,
    frames: [{ t: 0, at: 70, offset: 1, yaw: 35, roll: 22, tuck: 1 }, { t: 2, at: 90, sit: 1 }],
  }
  const play = encounters(network, [chase])
  const sample = (s, time, leg = 0) => play({ ...rider(), s, time, leg })
  assert.equal(sample(4, 0), undefined)
  const start = sample(5, 1)
  close(start.s, 30)
  close(start.x, 1)
  const mid = sample(15, 2)
  close(mid.s, 40)
  close(mid.x, 0)
  close(mid.encounter.tuck, 0.4)
  assert.deepEqual(sample(15, 50), mid)
  assert.deepEqual(encounters(network, [chase])({ ...rider(), s: 15, time: 0.02, speed: 32 }), mid)
  const turn = sample(35, 51)
  close(turn.s, 60)
  close(turn.x, 0)
  close(turn.heading, Math.PI / 4 + 25 * Math.PI / 180)
  close(turn.encounter.roll, 11 * Math.PI / 180)
  assert.equal(turn.encounter.t, 0)
  assert.ok(!turn.encounter.started)
  assert.equal(turn.encounter.powder, undefined)
  const before = sample(45 - 1e-7, 52)
  const first = sample(45, 53)
  assert.equal(first.encounter.started, true)
  assert.equal(first.encounter.powder.age, 0)
  assert.equal(first.id, mid.id)
  for (const key of ['x', 's', 'heading']) close(before[key], first[key])
  for (const key of ['tuck', 'roll']) close(before.encounter[key], first.encounter[key])
  const timed = sample(46, 54)
  close(timed.encounter.t, 1)
  close(timed.x, 20)
  assert.deepEqual(sample(46, 54), timed)
  assert.equal(sample(20, 56).encounter.sit, 1)
  assert.equal(sample(46, 57, 1), undefined)
  assert.deepEqual(sample(15, 58, 2), mid)
  close(sample(46, 59, 2).encounter.t, 0)
  assert.equal(approach.length, 2)
})

const cruise = {
  edge, trigger: 25, approachSpeed: 20,
  approach: [
    { from: 5, at: 20, offset: -4 },
    { from: 15, at: 26, offset: 4, tuck: 0.6 },
  ],
  frames: [{ t: 0, at: 46, offset: 4, roll: 20 }, { t: 1, at: 52, sit: 1 }],
}

test('a clocked approach measures the offset path and crosses into timed poses between draws', () => {
  const play = encounters(network, [cruise])
  const at = (time, s, speed = 0) => play({ ...rider(), time, s, speed })
  assert.equal(at(2, 4), undefined)
  const start = at(3, 5)
  const mid = at(3.25, 5)
  // The first 6 m downhill include 8 m of lateral motion.
  close(Math.hypot(mid.x - start.x, mid.s - start.s), 5)
  close(mid.x, 0)
  close(mid.s, 23)
  close(mid.encounter.tuck, 0.3)
  assert.deepEqual(at(3.25, 5), mid)
  const passed = at(3.5, 42, 32)
  close(passed.x, 4)
  close(passed.s, 26)
  assert.ok(!passed.encounter.started)
  const back = at(4, 3)
  close(back.s, 36)
  close(back.encounter.roll, 10 * Math.PI / 180)
  const slipped = at(4.625, 3)
  assert.ok(slipped.encounter.started)
  close(slipped.encounter.t, 0.125)
  close(slipped.s, 46.75)
  assert.equal(at(12, 10).encounter.sit, 1)
  // A new leg starts from the joining position even at a mid-run map start.
  const joined = play({ ...rider(), time: 12, leg: 1, s: 10 })
  close(joined.x, mid.x)
  close(joined.s, mid.s)
  close(play({ ...rider(), time: 13.5, leg: 1, s: 10 }).encounter.t, 0.25)
})

test('the rider cap stops and resumes on the clock, then releases at the slip even while braking', () => {
  const play = encounters(network, [{ ...cruise, approachLimitToRider: true }])
  const at = (time, speed, s = 5) => play({ ...rider(), time, speed, s })
  at(0, 0)
  const held = at(0.5, 10)
  close(held.s, 23)
  close(at(8, 0, 49).s, held.s)
  close(at(8, 40, 4).s, held.s)
  close(at(8.25, 40).s, 26)
  close(at(9.25, 4).s, 30)
  const last = at(10, 20)
  assert.ok(!last.encounter.started)
  close(last.s, 45)
  const slip = at(10.3, 10)
  close(slip.encounter.t, 0.2)
  close(at(10.7, 0).encounter.t, 0.6)
  assert.equal(at(11.5, 0).encounter.sit, 1)
})

test('entry speed selects lead once in edge metres with endpoint clamping and no further sync', () => {
  const approachLead = [{ speed: 10, metres: 12 }, { speed: 20, metres: 24 }, { speed: 30, metres: 50 }]
  const make = () => encounters(network, [{ ...cruise, approachLead, approachLimitToRider: true }])
  const join = speed => make()({ ...rider(), speed })
  close(join(0).s, 22)
  close(make()({ ...rider(), s: 5, speed: 4 }).s, 20)
  close(join(15).s, 28)
  close(join(20).s, 34)
  close(join(40).s, 46)
  assert.ok(join(40).encounter.started)
  const play = make()
  const acquired = play({ ...rider(), speed: 15 })
  close(acquired.x, 4)
  close(acquired.s, 28)
  close(play({ ...rider(), s: 24, time: 0.2, speed: 40 }).s, 32)
  close(play({ ...rider(), s: 2, time: 0.4, speed: 0, heading: Math.PI }).s, 32)
  close(play({ ...rider(), s: 25, time: 0.5, speed: 5, line: 'other/edge' }).s, 32.5)
})

test('clocked motion follows offset bends without overspeed or a straight cut across the corner', () => {
  const skier = {
    edge, trigger: 20, approachSpeed: 20, approach: [{ from: 5, at: 30, offset: -3 }],
    frames: [{ t: 0, at: 90, offset: -3 }, { t: 1, at: 96, sit: 1 }],
  }
  const play = encounters(network, [skier])
  const at = time => play({ ...rider(), s: 5, time })
  let prev = at(0), distance = 0, corner = false
  for (let i = 1; i < 500; i++) {
    const r = at(i / 120)
    if (r.encounter.started) {
      assert.ok(i / 120 > 3.15 && i / 120 < 3.3)
      break
    }
    const step = Math.hypot(r.x - prev.x, r.s - prev.s)
    assert.ok(step <= 20 / 120 + 1e-8, 'went too fast at tick ' + i)
    distance += step
    if (Math.abs(r.x + 3 / Math.SQRT2) < 0.15 && Math.abs(r.s - 60 - 3 / Math.SQRT2) < 0.15) corner = true
    prev = r
  }
  assert.ok(corner)
  assert.ok(distance > 63 && distance < 66)
})

const straight = buildNetwork({ sectors: area.sectors, pistes: {}, lifts: {} }, {}, height, {
  upper: { nodes: { 'upper/top': [0, 0], 'upper/base': [0, 550] },
    edges: [{ id: edge, from: 'upper/top', to: 'upper/base', piste: null, width: 30 }], lifts: [] },
})
const longApproach = {
  edge, trigger: 260, approachSpeed: 20, approach: [{ from: 10, at: 35 }],
  frames: [{ t: 0, at: 290 }, { t: 1, at: 302, sit: 1 }],
}

test('a clocked finish stays available after leaving draw range until the next lap', () => {
  const play = encounters(straight, [longApproach])
  const at = (s, time, leg = 0) => play({ ...rider(), s, time, leg })
  assert.equal(at(10, 0).s, 35)
  assert.equal(at(10, 7), undefined)
  assert.equal(at(10, 20), undefined)
  const late = at(282, 50)
  assert.equal(late.encounter.sit, 1)
  assert.equal(late.s, 302)
  assert.equal(at(282, 51, 1), undefined)
  assert.equal(at(10, 52, 2).s, 35)
})

test('an 80 m lead is visible immediately in basic mode without adding a crowd slot', () => {
  const definition = {
    ...longApproach, approachLimitToRider: true,
    approachLead: [{ speed: 20, metres: 24 }, { speed: 30, metres: 80 }],
  }
  const local = withScene(definition, () => cast({ network: straight, height }, 21))
  const first = local({ ...rider(), s: 80, speed: 30 }, null, true, null, 0)
  assert.ok(first.length <= 9)
  const skier = first.find(r => r.encounter)
  assert.ok(skier)
  close(skier.s, 160)
  const stopped = local({ ...rider(), s: 80, time: 2, speed: 0 }, null, true, null, 2)
  close(stopped.find(r => r.encounter).s, 160)
  const ahead = local({ ...rider(), s: 110, time: 3, speed: 30 }, null, true, null, 3)
  close(ahead.find(r => r.encounter).s, 180)
})

test('approach and timed photo references are validated on course load', () => {
  const key = { from: 1, at: 23 }
  for (const approach of [true, [], [null], [{ at: 10 }], [key, key], [{ ...key, from: -0.1 }],
    [{ ...key, from: scene.trigger }], [{ ...key, at: 121 }], [{ ...key, tuck: 2 }], [{ ...key, yaw: NaN }]])
    assert.throws(() => encounters(network, [{ ...scene, approach }]), /encounter/)
  for (const target of [{ encounter: 'unknown' }, { encounter: edge, from: 2.1 }])
    assert.throws(() => encounters(network, [scene], { photo: target }), /photo/i)
  assert.throws(() => encounters(network, [], { photo: { encounter: edge } }), /photo/i)
  assert.ok(encounters(network, [{ ...scene, approach: [key] }], { photo: { encounter: edge, from: 2 } }))
  const lead = { speed: 0, metres: 15 }
  for (const invalid of [
    { approach: undefined }, { approachSpeed: 0 }, { approachSpeed: -1 }, { approachSpeed: Infinity },
    { approachSpeed: '20' }, { approachLimitToRider: 1 }, { approachLimitToRider: true, approachSpeed: undefined },
    { approachLead: [lead], approachSpeed: undefined }, { approachLead: [lead], approach: [{ from: 1, at: 50 }] },
    ...[false, [], [null], [lead, lead], [{ speed: -1, metres: 5 }], [{ speed: 1, metres: -1 }],
      [{ speed: NaN, metres: 5 }], [{ speed: 1 }], [{ speed: 3, metres: 1 }, lead]].map(approachLead => ({ approachLead })),
  ]) assert.throws(() => encounters(network, [{ ...cruise, ...invalid }]), /encounter/)
})

test('a skier waits upstream, follows the surveyed bend, pauses and replays on the next leg', () => {
  const people = cast(course, 21)
  const r = rider()
  function sample(time, s, clock = time) {
    Object.assign(r, { time, s })
    const crowd = people(r, null, true, true, clock, clock)
    assert.ok(crowd.length <= 9)
    assert.equal(new Set(crowd.map(p => p.slot)).size, crowd.length)
    return crowd.find(p => p.encounter)
  }
  const waiting = sample(0, 10)
  assert.ok(waiting)
  assert.equal(waiting.ride, 'skis')
  assert.equal(waiting.slot, 8)
  assert.equal(waiting.guest, undefined)
  close(waiting.x, 2)
  close(waiting.s, 40)
  const first = sample(1, 20)
  assert.equal(first.slot, waiting.slot)
  close(first.s, 40)
  const bend = sample(2, 30)
  close(bend.x, 0)
  close(bend.s, 60)
  close(bend.heading, Math.PI / 2)
  close(bend.encounter.pitch, Math.PI)
  close(bend.encounter.roll, -Math.PI / 2)
  close(bend.encounter.tuck, 0.5)
  close(bend.encounter.height, 0.2)
  assert.deepEqual(sample(2, 30, 302), bend)
  const end = sample(3, 35)
  close(end.x, 20)
  close(end.s, 62)
  assert.deepEqual(sample(10, 10).encounter, end.encounter)
  assert.deepEqual(sample(11, 20).encounter, end.encounter)
  r.leg++
  close(sample(12, 10).s, 40)
  close(sample(13, 20).s, 40)
  close(sample(14, 30).s, 60)
  // A fresh run can reuse the same course and leg number.
  close(sample(0, 10).s, 40)
})

test('a nearby piste, an uphill pass or a spawn beyond the trigger cannot start a scene', () => {
  const people = cast(course, 21)
  const r = rider()
  const sample = props => {
    Object.assign(r, props)
    return people(r, null, false, true, r.time).find(p => p.encounter)
  }
  assert.equal(sample({ line: 'lower/descent' }), undefined)
  assert.equal(sample({ line: edge, s: 28 }), undefined)
  assert.equal(sample({ s: 20, heading: Math.PI }), undefined)
  assert.equal(sample({ s: 14, x: 25, heading: 0 }), undefined)
  assert.ok(sample({ s: 14, x: 0 }))
  assert.equal(sample({ leg: 1, s: 32 }), undefined)
  assert.ok(sample({ leg: 2, s: 10 }))
  assert.equal(sample({ s: 20, x: 200 }), undefined)
})

test('a trigger at the start of an edge can be crossed between rendered frames', () => {
  const approach = 'upper/approach'
  const edges = new Map(network.edges)
  edges.set(approach, { to: edges.get(edge).from })
  const play = encounters({ ...network, edges }, [{ ...scene, trigger: 0 }])
  const player = rider()
  assert.equal(play({ ...player, line: approach, s: -1 }), undefined)
  assert.ok(play({ ...player, s: 0.6, time: 0.1 }))
  assert.equal(play({ ...player, s: 0.6, time: 0.2, leg: 1 }), undefined)
})

test('busy pistes keep one ordinary skier slot for the encounter within both crowd caps', () => {
  const edges = new Map(network.edges)
  for (let i = 0; i < 30; i++) {
    const id = 'upper/parallel-' + i
    edges.set(id, { ...edges.get(edge), id })
  }
  const busy = { ...course, network: { ...network, edges } }
  for (const basic of [true, false]) {
    const people = cast(busy, 21)
    const player = rider()
    let slot
    for (let i = 0; i < 40; i++) {
      player.time = i / 10
      player.s = 10 + i
      const crowd = people(player, null, basic, true, player.time)
      assert.ok(crowd.length <= (basic ? 9 : 15))
      assert.equal(new Set(crowd.map(p => p.slot)).size, crowd.length)
      const actors = crowd.filter(p => p.encounter)
      assert.equal(actors.length, 1)
      slot ??= actors[0].slot
      assert.equal(actors[0].slot, slot)
      assert.equal(actors[0].guest, undefined)
      assert.equal(actors[0].ox, undefined)
    }
  }
})

test('encounter data is optional and checked against the loaded edge', () => {
  assert.equal(encounters(network), undefined)
  assert.equal(encounters(network, []), undefined)
  const [a, b] = scene.frames
  for (const invalid of [
    { edge: 'unknown' }, { trigger: -1 }, { trigger: 121 }, { frames: [a] },
    { frames: [b, a] }, { frames: [a, a] }, { frames: [a, { ...b, at: 121 }] },
    { frames: [a, { ...b, pitch: NaN }] }, { frames: [a, { ...b, offset: Infinity }] },
    { frames: [a, { ...b, height: -1 }] }, { frames: [a, { ...b, tuck: 1.1 }] },
    ...['leftReach', 'rightReach', 'sit', 'feetUp'].flatMap(key =>
      [-0.01, 1.01, NaN].map(value => ({ frames: [a, { ...b, [key]: value }] }))),
    { outfit: 'unknown' }, { powder: -0.1 }, { powder: NaN }, { skis: {} },
    ...[0, -1, 4.01, NaN, Infinity, '1.5'].map(powderScale => ({ powderScale })),
    ...[-0.1, NaN, Infinity, '0.9'].map(powderDuration => ({ powderDuration })),
    { powder: undefined, powderDuration: 0.9 },
    { skis: { ...fall.skis, release: -1 } }, { skis: { ...fall.skis, left: [] } },
    { skis: { ...fall.skis, right: [{ t: 1.25, at: 35 }] } },
    { skis: { ...fall.skis, left: [{ t: 2, at: 121 }] } },
    { skis: { ...fall.skis, left: [{ t: 2, at: 36, yaw: Infinity }] } },
    { skis: { ...fall.skis, right: fall.skis.left.toReversed() } },
  ]) assert.throws(() => encounters(network, [{ ...scene, ...invalid }]), /encounter/)
  assert.throws(() => encounters(network, [scene, scene]), /duplicate encounter/)
})

test('powder and loose skis run on the ride clock, even after the last body key', () => {
  const play = encounters(network, [fall])
  const player = { ...rider(), s: 20 }
  const at = time => play({ ...player, time }).encounter
  assert.equal(at(0).skis, undefined)
  assert.equal(at(1).powder, undefined)
  const release = at(1.25)
  close(release.leftReach, 0.65)
  close(release.rightReach, 0.5)
  close(release.sit, 0.4)
  close(release.powder.s, 35.5)
  const sliding = at(1.5)
  assert.deepEqual(at(1.5), sliding)
  close(sliding.powder.s, release.powder.s)
  close(sliding.powder.age, 0.25)
  assert.equal(at(2).powder, undefined)
  close(at(2).feetUp, 1)
  assert.equal(at(4).t, 3)
  assert.equal(at(4).sit, 1)
  const next = play({ ...player, time: 10, leg: 1 })
  assert.equal(next.encounter.skis, undefined)
  assert.equal(next.encounter.powder, undefined)
  const instant = encounters(network, [{ ...fall, powder: 0, skis: { ...fall.skis, release: 0 } }])
  const waiting = instant(rider())
  assert.equal(waiting.encounter.skis, undefined)
  assert.equal(waiting.encounter.powder, undefined)
  assert.ok(instant(player).encounter.powder)
})

function powderPhoto(powderScale, powderDuration) {
  const b = createModelBuilder(64)
  const visitors = withScene({ ...scene, powderScale, powderDuration }, () =>
    crowd(b, { ...course, depth: () => 0.1 }, 'snow', false, null, 0, 21))
  const view = { mode: 'basic', model: b.finish() }
  const player = { ...rider(), s: 20 }
  const photo = (time, capturing = false) =>
    visitors(view, { ...player, time }, null, 0, [{ rival: true }], { isPhoto: () => true, capturing })
  assert.deepEqual(photo(0), [])
  assert.deepEqual(photo(0.49), [])
  return photo
}

test('scaled powder widens and lingers at the impact point within the same frozen photo budget', () => {
  const normal = powderPhoto(), scaled = powderPhoto(1.5)
  assert.equal(normal(0.5).length, 36)
  assert.equal(scaled(0.5).length, 36)
  const standard = normal(0.7)
  const mist = scaled(0.5 + 0.2 * Math.sqrt(1.5))
  assert.deepEqual(scaled(0.5 + 0.2 * Math.sqrt(1.5), true), mist)
  assert.equal(mist.filter(p => p.textured).length, 12)
  for (const [i, p] of mist.entries()) {
    const before = standard[i]
    close(p.x - 1, (before.x - 1) * 1.5)
    close(p.z + 50, (before.z + 50) * 1.5)
    assert.ok(p.y > height(p.x, -p.z))
    if (p.textured) assert.ok(p.size > before.size)
  }
  assert.deepEqual(normal(1.2), [])
  assert.ok(scaled(1.2).some(p => p.textured))
  assert.deepEqual(scaled(1.3), [])
})

test('sustained powder rises, follows the slide around a bend and hangs behind the skier in paused photos', () => {
  const photo = powderPhoto(3.5, 0.9)
  const mist = frame => frame.filter(p => p.textured)
  const aboveSnow = p => p.y - height(p.x, -p.z)
  assert.ok(mist(photo(0.5)).length >= 6)
  for (let i = 0; i <= 90; i++) {
    const frame = photo(0.5 + i / 100)
    assert.ok(frame.length <= 36)
    assert.ok(frame.every(p => aboveSnow(p) > 0 && p.opacity > 0 && p.opacity <= 1))
    assert.ok(mist(frame).length >= 6)
  }
  const plume = photo(1.4)
  assert.ok(mist(plume).length > 12)
  assert.ok(mist(plume).some(p => aboveSnow(p) > 1.25))
  assert.ok(mist(plume).some(p => -p.z < 54), 'no plume behind the bend')
  assert.ok(mist(plume).some(p => Math.hypot(p.x - 8, p.z + 60.8) < 1), 'no fresh snow at the skier')
  assert.deepEqual(photo(1.4, true), plume)
  assert.deepEqual(powderPhoto(3.5, 0.9)(1.4, true), plume)
  assert.ok(mist(photo(1.9)).length > 0)
  assert.deepEqual(photo(2.7), [])
  const single = powderPhoto(4, 0)
  assert.equal(single(0.5).length, 36)
  assert.deepEqual(single(1.81), [])
})

test('a split folds into a seated slide while each ski leaves its binding and follows its own path', () => {
  const b = createModelBuilder(64)
  const draw = visitor(b, 8, 'skis', null, true)
  const model = b.finish()
  const moves = new Map(), meshes = new Map()
  const view = { model: { updateTransform(item, transform) { moves.set(item, transform.clone()) } } }
  const point = new Vector3()
  const snow = (x, s) => height(x, s) + 0.1 * Math.cos(x * 0.9) * Math.cos(s * 1.1)
  const run = createRun('explore', { height: snow, launch: 0 }, 'skis')
  const above = p => p.y - snow(p.x, -p.z)
  const position = m => new Vector3().setFromMatrixPosition(m)
  function playback(definition) {
    const play = encounters(network, [definition])
    const player = { ...rider(), s: 20 }
    play(player)
    return time => {
      const actor = play({ ...player, time })
      draw(view, { ...run, ...actor, y: snow(actor.x, actor.s), course: { height: snow } })
      assert.equal(moves.size, 17)
      for (const [part, matrix] of moves) {
        if (!meshes.has(part)) meshes.set(part, model.copyParts(part)[0].attributes.position)
        const vertices = meshes.get(part)
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(matrix)
          assert.ok(above(point) >= 0, 'through the snow at t=' + time)
        }
      }
      const [hips, , head, leftBoot, left, , , leftCalf, , , rightBoot, right] = moves.values()
      return { hips: position(hips), head: position(head), boots: [position(leftBoot), position(rightBoot)],
        left, right, calf: position(leftCalf) }
    }
  }
  const attached = playback({ ...fall, skis: undefined })(fall.skis.release)
  const at = playback(fall)
  const wide = at(1)
  assert.ok(wide.boots[1].x - wide.boots[0].x > 1.7)
  assert.ok(above(wide.hips) < 0.36)
  const release = at(fall.skis.release)
  for (const side of ['left', 'right']) assert.deepEqual(release[side], attached[side])
  assert.deepEqual(release.hips, attached.hips)
  const after = at(fall.skis.release + 1e-6)
  for (const side of ['left', 'right'])
    assert.ok(after[side].elements.every((v, i) => Math.abs(v - release[side].elements[i]) < 0.001), side + ' jumps at release')
  for (let i = 126; i < 300; i++) at(i / 100)
  const raised = playback(fall)(2)
  assert.ok(raised.boots.every(p => above(p) > 0.6))
  const seated = at(3)
  assert.ok(above(seated.hips) < 0.3)
  assert.ok(above(seated.head) > above(seated.hips) + 0.5)
  assert.ok(seated.boots.every(p => seated.hips.z - p.z > 0.55 && above(p) < 0.35))
  assert.ok(seated.calf.distanceTo(seated.boots[0]) < 0.5)
  const final = at(4)
  assert.ok(position(seated.left).x > position(final.left).x)
  close(position(final.left).x, -5)
  close(position(final.left).z, -43)
  close(position(final.right).x, 4)
  close(position(final.right).z, -40)
  assert.deepEqual(at(10), final)
  // The next render can skip the release entirely, e.g. after camera culling.
  const skipped = playback(fall)(1.6)
  const replay = playback(fall)
  assert.deepEqual(replay(1), wide)
  replay(1.25)
  assert.deepEqual(replay(1.6), skipped)
})

test('the articulated visitor tumbles with both skis and poles clear of sloping snow', () => {
  const b = createModelBuilder(64)
  const moves = new Map()
  const skier = cast(course, 21)(rider(), null, true, false, 0).find(person => person.encounter)
  const draw = visitor(b, skier.slot, skier.ride)
  const model = b.finish()
  const view = { model: { updateTransform(item, transform) { moves.set(item, transform.clone()) } } }
  const r = { ...createRun('explore', { height, launch: 0 }, 'skis'), course, id: 'test', look: 0.5 }
  const point = new Vector3()
  const meshes = new Map()
  function render(pitch, roll, lift, tuck) {
    r.encounter = { pitch, roll, height: lift, tuck, t: 1 }
    draw(view, r)
    let gap = Infinity, visible = 0
    for (const [part, matrix] of moves) {
      if (matrix.elements[13] < 0) continue
      visible++
      if (!meshes.has(part)) meshes.set(part, model.copyParts(part)[0].attributes.position)
      const vertices = meshes.get(part)
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(matrix)
        gap = Math.min(gap, point.y - r.course.height(point.x, -point.z))
      }
    }
    // Hips, trunk, helmet and six moving parts per side, including each ski and pole.
    assert.equal(visible, 15)
    assert.ok(gap >= lift && gap < lift + 0.08, 'snow clearance ' + gap + ' at pitch ' + pitch + ', roll ' + roll)
    return [...moves.values()].slice(0, 3).map(m => new Vector3().setFromMatrixPosition(m))
  }
  const [hips, , head] = render(0, 0, 0, 0)
  assert.ok(head.y > hips.y + 0.4)
  const [inverted, , helmet] = render(Math.PI, 0, 0, 0)
  assert.ok(helmet.y < inverted.y - 0.4)
  for (const angle of [-Math.PI / 2, Math.PI / 2]) {
    for (const pose of [render(angle, 0, 0, 0), render(0, angle, 0, 0.5)]) {
      for (const p of pose) assert.ok(p.y - height(p.x, -p.z) < 0.4, 'a fallen skier should rest on the snow')
    }
  }
  for (const bump of [0, 0.12, -0.12]) {
    r.course = { height: (x, s) => height(x, s) + bump * Math.cos(x * 0.9) * Math.cos(s * 1.1) }
    r.y = r.course.height(r.x, r.s)
    for (let i = 0; i <= 48; i++) {
      const angle = i * Math.PI / 24
      r.heading = r.board = angle / 2
      render(angle, 0, 0, 0.5)
      render(0, angle, 0, 0)
      render(-angle, angle * 0.7, 0.33, i / 48)
    }
  }
})
