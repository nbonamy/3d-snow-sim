import test from 'node:test'
import assert from 'node:assert/strict'
import { configureResort } from '../src/config.js'
import { area } from './mountain.js'

const service = 'upper/rail', short = 'upper/school', long = 'upper/trail'
const top = 'upper/top', mid = 'upper/middle', base = 'upper/base', link = 'upper/link'
const grid = { sample: (x, n) => 2100 - n / 4, map: [0, 0, 4096, 768, 1024] }
const catalog = {
  sectors: area.sectors,
  pistes: {
    [short]: { name: 'Meadow', colour: 'green', visitMetres: 40 },
    [long]: { name: 'Woods', colour: 'blue' },
  },
  lifts: { [service]: { name: 'Ridge', source: 'rail' } },
}
const survey = { lifts: { rail: { type: 'funicular', points: [[12, 180], [12, 105], [12, 0]] } } }
const connection = { id: service, from: base, to: top, exit: short, returnExit: link, stops: [mid] }
const sector = {
  nodes: { [top]: [0, 0], [mid]: [0, 60], [base]: [0, 180], 'upper/end': [0, 230] },
  edges: [
    { id: short, from: top, to: mid, piste: short, width: 20 },
    { id: long, from: mid, to: base, piste: long, width: 20 },
    { id: link, from: base, to: 'upper/end', piste: null, width: 16 },
  ],
}
configureResort({ ...area, counts: { ...area.counts, lifts: 1 }, project: () => [0, 0] })
const { buildNetwork } = await import('../src/explore/graph.js')
const { openCourse } = await import('../src/explore/course.js')
const { hint, itinerary, liftGoal } = await import('../src/explore/routing.js')
const { liftTypes, liftPaths } = await import('../src/explore/lift-signs.js')
const { logFor } = await import('../src/explore/ski-day.js')
const { passport } = await import('../src/explore/adventure/passport.js')
const { remainingFor } = await import('../src/explore/adventure/remaining.js')
const { start, advance } = await import('../src/run.js')
const { Heat } = await import('../src/duel.js')

function build(lift = connection, labels = catalog, nodes = sector.nodes) {
  return buildNetwork(labels, survey, grid.sample, { upper: { ...sector, nodes, lifts: [lift] } })
}
const course = openCourse(build(), grid, short)

test('a short piste has a continuous visit target and the next piste still needs 100 m', () => {
  const book = passport()
  const r = start('explore', course)
  const day = logFor(r)
  const list = remainingFor({ id: 'pistes' }, book, catalog)
  const goal = list.groups[0].items.find(item => item.id === short)
  assert.match(goal.detail, /40 m/)
  const move = (s, distance, x = 0) => {
    const { x: beforeX, s: beforeS } = r
    r.s = s
    r.x = x
    r.travelled += distance
    r.y = course.height(x, s)
    course.follow(r, beforeX, beforeS)
    book.track(r)
  }
  move(25, 25)
  move(26, 1, 50)
  move(39, 13)
  move(50, 11)
  assert.equal(day.pistes.size, 0)
  advance(r, { recover: true })
  move(39.9, 39.9)
  assert.equal(day.pistes.size, 0)
  move(40.1, 0.2)
  assert.deepEqual([...day.pistes], [short])
  assert.ok(book.data.pistes.has(short))
  move(60, 19.9)
  move(159.9, 99.9)
  assert.equal(day.pistes.size, 1)
  move(160.1, 0.2)
  assert.ok(book.earned('pistes'))
  assert.ok(passport({ saved: book.save() }).earned('pistes'))
})

test('a visit under 30 m does not truncate the separate sector challenge', () => {
  const labels = structuredClone(catalog)
  labels.pistes[short].visitMetres = 20
  const piste = openCourse(build(connection, labels), grid, short)
  const r = start('explore', piste)
  const book = passport()
  for (const s of [20, 30]) {
    const previous = r.s
    r.s = r.travelled = s
    piste.follow(r, 0, previous)
    book.track(r)
    assert.ok(book.data.pistes.has(short))
    assert.equal(book.data.tour, s === 30 ? 1 : 0)
  }
})

test('a single inventory entry handles downhill, uphill and intermediate boarding', () => {
  const network = course.network
  assert.equal(liftTypes.funicular, 'Funicular')
  assert.ok(liftPaths.funicular)
  assert.equal(network.lifts.size, 1)
  assert.equal(course.lifts.length, 1)
  assert.equal(course.travel.lifts.length, 1)
  assert.equal(course.travel.lifts[0].from.id, top)
  assert.equal(network.boarding(0, 105), null)
  const r = start('explore', course)
  const book = passport()
  book.track(r)
  for (const [from, to, exit] of [[top, base, link], [base, top, short], [mid, top, short]]) {
    const origin = network.nodes.get(from)
    r.x = origin.point[0]
    r.s = origin.point[1]
    const queue = network.boarding(r.x, r.s)
    assert.equal(liftGoal(network.lifts.get(service), origin), queue)
    assert.equal(queue.id, service)
    assert.equal(queue.number, 1)
    assert.equal(queue.from, origin)
    assert.equal(queue.to.id, to)
    assert.equal(queue.exit.id, exit)
    assert.equal(course.boarding({ ...r, air: 1 }, 1), undefined)
    assert.equal(course.boarding(r, 2), undefined)
    assert.equal(course.boarding(r, 1), queue.exit)
    advance(r, { lift: 1 })
    book.track(r)
    assert.equal(r.exit, exit)
    assert.deepEqual([r.x, r.s], network.nodes.get(to).point)
    assert.equal(book.data.lifts.size, 1)
    assert.ok(book.earned('lifts'))
  }
  assert.equal(logFor(r).boardings, 3)
  assert.deepEqual([...logFor(r).lifts], [service])
  assert.equal(logFor(r).vertical, 0)
  const next = hint(network, network.edges.get(short))
  assert.equal(next.from.id, mid)
  assert.deepEqual(next.points, [[12, 60], [12, 0]])
  assert.deepEqual(itinerary(next.from, next.to), [next])
})

test('a shared lift number replays from the correct station for each rider', () => {
  const [host, guest] = [true, false].map(lead => new Heat(lead, start('explore', course)))
  for (const tick of [1, 2, 3]) {
    host.step(tick, () => ({ lift: tick === 1 ? 0 : 1 }))
    guest.step(tick, () => ({ lift: 1 }))
    const keys = guest.inputs()
    host.accept(keys)
    host.accept(keys)
    assert.equal(host.other.exit, tick % 2 ? link : short)
    assert.equal(host.me.exit, tick % 2 ? short : link)
    assert.ok(guest.sync(structuredClone(host.snapshot(true))))
    assert.equal(guest.me.exit, host.other.exit)
    assert.equal(guest.other.exit, host.me.exit)
    assert.equal(logFor(guest.me).boardings, tick)
    assert.deepEqual([...logFor(host.other).lifts], [service])
  }
})

test('multiplayer can board lift 64 and above without triggering recovery or losing the selected service', () => {
  const lifts = Array.from({ length: 76 }, (_, i) => ({ ...connection, id: 'upper/rail-' + (i + 1), stops: [] }))
  const labels = Object.fromEntries(lifts.map(l => [l.id, catalog.lifts[service]]))
  const network = buildNetwork({ ...catalog, lifts: labels }, survey, grid.sample, { upper: { ...sector, lifts } })
  const large = openCourse(network, grid, short)
  const [host, guest] = [true, false].map(lead => new Heat(lead, start('explore', large)))
  for (const number of [63, 64, 67, 68, 76]) {
    const read = () => ({ lift: number })
    host.step(host.tick + 1, read)
    guest.step(guest.tick + 1, read)
    host.accept(guest.inputs())
    for (const rider of [host.me, host.other, guest.me]) assert.equal(logFor(rider).lastLift, lifts[number - 1].id)
    assert.ok(guest.sync(structuredClone(host.snapshot(true))))
    assert.equal(guest.other.exit, host.me.exit)
  }
  host.step(host.tick + 1, () => ({}))
  guest.step(guest.tick + 1, () => ({ lift: 77 }))
  host.accept(guest.inputs())
  assert.equal(host.peerTick, host.tick - 1)
})

test('existing multiplayer actions keep their codes and map travel is exclusive of lift taps', () => {
  const [host, guest] = [true, false].map(lead => new Heat(lead, start('explore', course)))
  const neutral = 127 + (1 << 8) + (1 << 10)
  const teleport = course.travel.lifts[0].teleport
  for (const input of [{ lift: 1 }, { recover: true }, { dine: true }, { teleport, lift: 1 }]) {
    guest.step(guest.tick + 1, () => input)
  }
  const packet = guest.inputs()
  assert.deepEqual(packet.keys, [neutral + 2 ** 18, neutral + 2 ** 24, neutral + 2 ** 25, 2 ** 26 + teleport])
  host.step(4, () => ({}))
  host.accept({ from: 0, keys: [2 ** 27 + 2 ** 26 + teleport] })
  assert.equal(host.peerTick, 0)
  host.accept(packet)
  assert.equal(host.peerTick, 4)
  assert.equal(host.other.exit, short)
  assert.equal(logFor(host.other).boardings, 1)
})

test('an overlapping queue respects a selected service without booking the wrong lift', () => {
  const other = 'upper/gondola'
  const labels = { ...catalog, lifts: { ...catalog.lifts, [other]: { source: 'air', name: 'Air' } } }
  const lines = { lifts: { ...survey.lifts, air: { type: 'gondola', points: [[-12, 180], [-12, 0]] } } }
  const network = buildNetwork(labels, lines, grid.sample, {
    upper: { ...sector, lifts: [connection, { ...connection, id: other, stops: [] }] },
  })
  const c = openCourse(network, grid, short)
  const r = start('explore', c)
  assert.equal(network.boarding(0, 0).id, service)
  assert.equal(network.boarding(0, 0, other).id, other)
  advance(r, { lift: 2 })
  assert.equal(r.exit, link)
  assert.equal(logFor(r).lastLift, other)
  advance(r, { lift: 2 })
  assert.equal(r.exit, short)
  r.s = 60
  assert.equal(c.boarding(r, 2), undefined)
  assert.equal(c.boarding(r, 1).id, short)
})

test('a standard lift still boards only at its base and malformed stops fail at load', () => {
  const standard = build({ id: service, from: base, to: top, exit: short })
  assert.equal(standard.boarding(0, 0), null)
  assert.equal(standard.boarding(0, 60), null)
  assert.equal(standard.boarding(0, 180), standard.lifts.get(service))
  for (const settings of [
    { returnExit: short }, { returnExit: 'upper/missing' }, { stops: mid },
    { stops: [mid, mid] }, { stops: [top] }, { stops: [base] }, { stops: ['upper/missing'] },
    { stops: ['upper/end'] },
  ]) assert.throws(() => build({ ...connection, ...settings }), /upper\/rail/)
  for (const [station, point] of [[top, [42, 0]], [mid, [42, 60]]])
    assert.throws(() => build(connection, catalog, { ...sector.nodes, [station]: point }), /upper\/rail/)
  for (const visitMetres of [0, -1, 101, NaN, '40', null]) {
    const labels = structuredClone(catalog)
    labels.pistes[short].visitMetres = visitMetres
    assert.throws(() => build(connection, labels), /visitMetres/)
  }
})
