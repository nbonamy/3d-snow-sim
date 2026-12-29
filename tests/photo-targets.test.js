import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute, PerspectiveCamera } from 'three'
import { configureResort } from '../src/config.js'
import { area } from './mountain.js'

const edge = 'upper/descent'
const photoTargets = {
  marker: { at: [0, 20], height: 0.45 },
  slide: { encounter: edge, from: 1.1 },
}
const items = [
  { set: 'photoTargets', id: 'marker', name: 'Marker', detail: 'Find the low marker.' },
  { set: 'photoTargets', id: 'slide', name: 'Skier', detail: 'After the turn.' },
]
const badge = { name: 'Two frames', clue: 'Photograph both subjects.', icon: 'prints', items }
configureResort({ ...area, project: () => [0, 0], photoTargets, badges: { album: badge } })
const { photoSubjects, selfie } = await import('../src/explore/adventure/lens.js')
const { passport, badges } = await import('../src/explore/adventure/passport.js')
const { remainingFor } = await import('../src/explore/adventure/remaining.js')
const { compare, exportFile, importFile, snapshot } = await import('../src/explore/adventure/backup.js')
const { emblem } = await import('../src/explore/adventure/emblems.js')

const snow = () => 0
const rider = { x: 0, y: 0, s: 0, tuck: 0, course: { height: snow, ground: snow } }
const actor = { edge, t: 1.1, at: [3, 18], height: 0.28 }
function lens(s = 0) {
  const camera = new PerspectiveCamera(54, 1, 0.2, 200)
  camera.position.set(0, 2.5, -s)
  camera.lookAt(0, 0.45, -20)
  camera.updateMatrixWorld()
  return camera
}

function wall(n) {
  const tile = new BufferGeometry()
  tile.setAttribute('position', new Float32BufferAttribute([-20, -5, -n, 20, -5, -n, 0, 12, -n], 3))
  tile.setAttribute('pigment', new Float32BufferAttribute(new Float32Array(12), 4))
  tile.setIndex([0, 1, 2])
  return new Map([[0, tile]])
}

test('only a drawn matching encounter qualifies from the authored instant through the seated hold', () => {
  const targets = actor => photoSubjects(rider, lens(), { actor }).targets
  for (const hidden of [null, { ...actor, t: 1.09 }, { ...actor, edge: 'lower/descent' },
    { ...actor, at: [0, -8] }, { ...actor, at: [22, 10] }, { ...actor, height: 30 }, { ...actor, at: [0, 36] }])
    assert.deepEqual(targets(hidden), ['marker'])
  assert.deepEqual(targets(actor), ['marker', 'slide'])
  assert.deepEqual(targets({ ...actor, t: 3 }), ['marker', 'slide'])
  assert.deepEqual(photoSubjects({ ...rider, dining: true }, lens(), { actor }).targets, [])
})

test('subject range is measured from the player, with both scenery and selfie framing', () => {
  const at = s => photoSubjects({ ...rider, s }, lens(s)).targets
  assert.deepEqual(at(-15), ['marker'])
  assert.deepEqual(at(-15.01), [])
  const camera = lens()
  selfie(camera, rider, Math.PI + 0.26, -0.15, 46)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const subject = { ...actor, at: [-1, -32] }
  assert.deepEqual(photoSubjects(rider, camera, { actor: subject }).targets, ['slide'])
  assert.deepEqual(photoSubjects(rider, camera, { actor }).targets, [])
})

test('baked subject surfaces count from the front while intervening scenery and snow block a shot', () => {
  const shoot = (tiles, r = rider) => photoSubjects(r, lens(), { tiles, actor }).targets
  assert.deepEqual(shoot(wall(19.8)), ['marker', 'slide'])
  assert.deepEqual(shoot(wall(19)), ['slide'])
  assert.deepEqual(shoot(wall(10)), [])
  assert.deepEqual(shoot(wall(30)), ['marker', 'slide'])
  const ridge = { ...rider, course: { height: (e, n) => n > 9 && n < 11 ? 4 : 0 } }
  assert.deepEqual(shoot(null, ridge), [])
})

test('gaps between branches reveal targets and a special rider without granting credit through the tree', () => {
  const tiles = wall(10), tree = tiles.get(0)
  tree.attributes.pigment.setW(0, 22)
  tree.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
  const guest = { x: -3, s: 17, y: 0 }
  const shoot = covered => photoSubjects(rider, lens(), { tiles, actor, guest, covered })
  assert.deepEqual(shoot(() => true), { guest: false, targets: [] })
  assert.deepEqual(shoot(u => u < 0.5), { guest: false, targets: ['marker', 'slide'] })
  assert.deepEqual(shoot(() => false), { guest: true, targets: ['marker', 'slide'] })
})

test('named shots are independent of guests and sector photos, with missing hints and a dedicated pin', () => {
  const announced = []
  const book = passport({ saved: '{"photos":["upper"],"stamps":["snap"]}', notify: event => announced.push(event) })
  const card = badges.find(b => b.id === 'album')
  const missing = () => remainingFor(card, book).groups[0].items
  assert.equal(card.icon, 'prints')
  assert.doesNotMatch(emblem(card.icon), /undefined/)
  assert.notEqual(emblem(card.icon), emblem('postcard'))
  book.meet('santa')
  book.shoot('lower', true, true)
  assert.deepEqual(missing(), items)
  book.shoot('upper', false, false, ['marker', 'unknown'])
  book.shoot('upper', false, false, ['marker'])
  assert.deepEqual([...book.data.photoTargets], ['marker'])
  assert.deepEqual(missing(), [items[1]])
  assert.equal(book.earned('album'), false)
  book.shoot('lower', true, false, ['slide'])
  assert.equal(book.earned('album'), true)
  assert.equal(announced.filter(event => event.id === 'album').length, 1)
  assert.ok(passport({ saved: book.save() }).earned('album'))
})

test('v1 backups merge complementary subjects and reject unknown IDs without awarding guest credit', async () => {
  const a = passport(), b = passport()
  a.shoot('upper', false, false, ['marker'])
  b.shoot('upper', false, false, ['slide'])
  const file = await importFile(exportFile(await snapshot(b.save(), [])))
  const merged = compare(await snapshot(a.save(), []), file)
  const book = passport({ saved: merged.next })
  assert.deepEqual([...book.data.photoTargets], ['marker', 'slide'])
  assert.deepEqual(merged.newBadges.map(b => b.id), ['album'])
  assert.equal(book.earned('snap'), false)
  const legacy = await importFile(exportFile(await snapshot('{"photos":["upper"]}', [])))
  assert.equal(legacy.book.data.photoTargets.size, 0)
  await assert.rejects(snapshot('{"photoTargets":["unknown"]}', []), /Passport backup/)
})
