import test from 'node:test'
import assert from 'node:assert/strict'
import { configureResort } from '../src/config.js'
import { area } from './mountain.js'

const ridge = {
  id: 'ridge', name: 'Ridge', edge: 'upper/ridge', gates: [[30, -2], [80, 3]],
  poles: ['upper/poles'],
  practice: {
    'upper/first': [[20, 2], [70, -3]],
    'upper/last': [[25, -2], [73, 3]],
    'upper/empty': [],
  },
}
const glade = {
  id: 'glade', name: 'Glade', edge: 'upper/glade', gates: [[30, 2], [60, -3], [95, 2]], finish: 124,
}
configureResort({
  ...area, project: () => [0, 0], stadium: ridge, stadiums: [glade],
  badges: { glade: { name: 'Through the trees', clue: 'Make three turns.', icon: 'pine' } },
})
const { buildNetwork } = await import('../src/explore/graph.js')
const { trainingLines, gateCount, gateTurns } = await import('../src/explore/stadium.js')
const { passport, badges } = await import('../src/explore/adventure/passport.js')
const { remainingFor, remainingLabel } = await import('../src/explore/adventure/remaining.js')
const { snapshot, exportFile, importFile, compare } = await import('../src/explore/adventure/backup.js')

const ground = () => 1800
const nodes = {}, edges = [], pistes = {}
function lane(id, x, from, to, piste = id) {
  const top = 'upper/p' + x + '-' + from, end = 'upper/p' + x + '-' + to
  nodes[top] = [x, from]
  nodes[end] = [x, to]
  if (piste) pistes[piste] = { name: id, colour: 'blue', training: true }
  edges.push({ id, from: top, to: end, piste, width: 28 })
}
lane(ridge.edge, 0, 0, 200)
lane(glade.edge, 50, 0, 200)
// The automatic finish's right post would land on the adjacent link.
lane('upper/link', 57, 145, 190, null)
lane('upper/first', 100, 0, 100, 'upper/poles')
lane('upper/last', 100, 100, 250, 'upper/poles')
lane('upper/plain', 150, 0, 200)
lane('upper/empty', 200, 0, 200)
const network = buildNetwork({ sectors: area.sectors, pistes, lifts: {} }, {}, ground, {
  upper: { nodes, edges, lifts: [] },
})
const marks = id => trainingLines(network, ground, [network.edges.get(id)])
const badge = id => badges.find(b => b.id === id)

test('each scored lane uses its own gate planes and finish, leaving the original exports intact', () => {
  assert.equal(gateCount, 2)
  assert.deepEqual(gateTurns, ['Left', 'Right'])
  assert.equal(network.locate(57, 153).edge.id, 'upper/link')
  for (const stadium of [ridge, glade]) {
    const lines = marks(stadium.edge)
    assert.deepEqual(lines.slice(0, -1).map(g => [g.s, g.posts[0].offset]), stadium.gates)
    assert.equal(lines.at(-1).kind, 'finish')
    assert.equal(lines.at(-1).s, stadium.finish ?? 153)
    assert.deepEqual(lines.at(-1).posts.map(p => p.offset), [-7, 7])
    assert.equal(badge(stadium.id).goal, stadium.gates.length)
    assert.equal(remainingLabel(stadium.id), 'Check gates')
  }
  assert.equal(badge('glade').name, 'Through the trees')
  assert.equal(badge('glade').clue, 'Make three turns.')
  assert.equal(badge('glade').icon, 'pine')
})

test('practice gates turn away from the centre, retain pole styling and finish only on the last edge', () => {
  const first = marks('upper/first'), last = marks('upper/last')
  assert.deepEqual(first.map(g => g.s), [20, 70])
  assert.deepEqual(last.map(g => g.s), [25, 73, 103])
  assert.equal(last.at(-1).kind, 'finish')
  assert.ok([...first, ...last].every(g => g.poles))
  assert.deepEqual([...first, ...last.slice(0, -1)].map(g => g.posts.map(p => p.offset)),
    [[2, 9], [-3, -10], [-2, -9], [3, 10]])
  assert.deepEqual(marks('upper/empty').map(g => g.kind), ['finish'])
  assert.deepEqual(marks('upper/plain').map(g => g.s), [31, 56, 81, 106, 153])
  const book = passport()
  attempt(book, 'upper/first')
  assert.equal(book.outing.training, null)
  assert.deepEqual(badges.filter(b => b.icon === 'gates').map(b => b.id), ['ridge'])
})

test('a scored course cannot silently lose a gate or finish', () => {
  const edge = network.edges.get(glade.edge)
  const blocked = { ...network, locate: (e, n) => n === 124 ? null : network.locate(e, n) }
  assert.throws(() => trainingLines(blocked, ground, [edge]), /finish.*upper\/glade/)
  assert.throws(() => trainingLines(network, ground, [{ ...edge, length: 120 }]), /finish.*upper\/glade/)
  assert.throws(() => trainingLines(network, ground, [{ ...edge, training: false }]), /training.*upper\/glade/)
})

function attempt(book, line, ride = 'skis') {
  const edge = network.edges.get(line)
  const r = {
    course: { network, ground }, line, label: line, exit: line, ride,
    leg: 0, travelled: 0, time: 0, x: edge.at(0).e, s: 0, y: ground(),
  }
  book.track(r)
  return (s, offset) => {
    for (const n of [s - 1, s + 1]) {
      r.travelled += n - r.s
      r.time++
      r.x = edge.at(n).e + offset
      r.s = n
      book.track(r)
    }
  }
}

test('the active attempt, missing turns and finish reward belong only to the selected stadium', () => {
  const events = []
  const book = passport({ notify: event => events.push(event) })
  const pass = attempt(book, glade.edge)
  assert.equal(book.outing.training.total, 3)
  pass(30, 5)
  pass(60, 0)
  const remaining = id => remainingFor(badge(id), book).groups[0].items
  assert.deepEqual(remaining('glade').map(row => row.name), ['Gate 2 · Left', 'Gate 3 · Right', 'Cross the finish'])
  assert.equal(remaining('glade')[0].detail, 'Missed')
  assert.deepEqual(remaining('ridge').map(row => row.name), ['Gate 1 · Left', 'Gate 2 · Right', 'Cross the finish'])
  assert.equal(remaining('ridge')[0].detail, '')
  pass(95, 6)
  assert.equal(book.data.glade, 0)
  pass(124, 0)
  assert.deepEqual(events.find(e => e.type === 'glade'), { type: 'glade', count: 2, total: 3 })
  assert.equal(book.data.glade, 2)
  assert.equal(book.earned('glade'), false)
  const other = attempt(book, ridge.edge)
  other(30, -5)
  other(80, 5)
  other(153, 0)
  assert.equal(book.earned('ridge'), true)
  assert.equal(book.data.glade, 2)
  assert.equal(book.earned('glade'), false)
  for (const finish of [8, 0, 0]) {
    const retry = attempt(book, glade.edge, 'board')
    retry(30, 5)
    retry(60, -5)
    retry(95, 5)
    retry(124, finish)
    assert.equal(book.earned('glade'), finish === 0)
  }
  assert.deepEqual(events.filter(e => e.type === 'badge').map(e => e.id), ['ridge', 'glade'])
})

test('a restart clears the current gates and a single sample can cover the last turn and finish', () => {
  const book = passport()
  const pass = attempt(book, glade.edge)
  pass(30, 5)
  const r = book.outing.r
  r.leg++
  r.s = 0
  book.track(r)
  assert.equal(book.outing.training.hits, 0)
  pass(30, 5)
  pass(60, -5)
  r.s = 90
  r.x = 55
  r.travelled += 29
  book.track(r)
  r.s = 125
  r.travelled += 35
  book.track(r)
  assert.ok(book.earned('glade'))
  assert.equal(book.data.ridge, 0)
})

test('older Passports and backups merge each stadium best independently', async () => {
  const old = await snapshot('{"ridge":2}', [])
  assert.equal(old.book.data.glade, 0)
  assert.ok(old.book.earned('ridge'))
  const newer = await importFile(exportFile(await snapshot('{"ridge":1,"glade":3}', [])))
  const change = compare(old, newer)
  assert.deepEqual(change.newBadges.map(b => b.id), ['glade'])
  const merged = passport({ saved: change.next })
  assert.equal(merged.data.ridge, 2)
  assert.equal(merged.data.glade, 3)
  assert.ok(merged.earned('ridge') && merged.earned('glade'))
  await assert.rejects(snapshot('{"glade":4}', []), /Passport backup/)
})
