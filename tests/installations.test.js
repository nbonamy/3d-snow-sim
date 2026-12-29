import test from 'node:test'
import assert from 'node:assert/strict'
import { createModelBuilder } from '@nbonamy/3d'
import { configureResort } from '../src/config.js'
import { lifts, spans } from '../src/tour/lifts.js'
import { installation } from '../src/explore/terminals.js'
import { seatWidth } from '../src/explore/lift-riders.js'
import { hikers, footpath } from '../src/explore/hikers.js'
import { area } from './mountain.js'

configureResort({
  ...area, project: () => [0, 0],
  installations: {
    ...area.installations,
    detachable: { Ridge: 8, 'TSD8 Hill': 8 },
    cabins: { Valley: 'green', 'TCD10 Valley': 'red' },
  },
})

test('a full lift name takes precedence over the shared short name', () => {
  const chair = name => installation({ type: 'chair_lift', name })
  const cabin = name => installation({ type: 'gondola', name })
  assert.deepEqual(chair('TSD8 Hill'), { type: 'detachable', seats: 8 })
  assert.deepEqual(chair('Hill'), { type: 'fixed', seats: 2 })
  assert.deepEqual(chair('TSD8 Ridge'), { type: 'detachable', seats: 8 })
  assert.equal(cabin('TCD10 Valley').colour, 'red')
  assert.equal(cabin('TCD8 Valley').colour, 'green')
  assert.equal(cabin('Unknown').colour, 'blue')
  assert.equal(chair('Unknown').seats, 6)
})

test('chairs with different seat counts and a coloured gondola have independent moving carriers', () => {
  const ground = (e, n) => 2000 + n / 4
  const lines = ['Hill', 'Ridge', 'Valley'].map((name, i) => ({
    name, type: i === 2 ? 'gondola' : 'chair_lift',
    points: [0, 200].map(n => ({ e: i * 50, n, z: ground(0, n), stop: true })),
  }))
  const b = createModelBuilder(1)
  const move = lifts(b, { lifts: lines, ground, network: {}, finish: Infinity }, () => {}, false)
  const model = b.finish()
  const counts = [0, 0, 0]
  move({
    updateTransform(item, transform) {
      const [x, y] = transform.elements.slice(12)
      if (y < 0) return
      const i = Math.round(x / 50)
      counts[i]++
      const [geometry] = model.copyParts(item)
      assert.ok(geometry.attributes.position.array.every(Number.isFinite))
      if (i !== 2) {
        const halfSeat = (i ? 8 : 2) * seatWidth / 2
        const { gauge } = spans(lines[i], ground)
        assert.ok(gauge - halfSeat > 0.6)
        geometry.computeBoundingBox()
        assert.ok(geometry.boundingBox.max.x >= halfSeat)
      }
    },
  }, 50, 100, 8)
  assert.deepEqual(counts, [10, 10, 4])
})

test('a single hiking approach carries walkers onto the common ridge', () => {
  const path = footpath({
    col: { point: [0, 0] }, from: { point: [0, 60] },
    route: { approaches: [[[0, 0], [1, 10]]], crest: [[2, 20], [3, 35]], top: [[1, -6], [0, 0]] },
  }, (e, n) => 1200 + n / 4)
  const group = []
  hikers(path, { x: 0, s: 8 }, 0, group)
  assert.ok(group.length)
  assert.deepEqual(new Set(group.map(w => w.ride)), new Set(['skis', 'board']))
  assert.ok(group.every(w => w.path === path.paths[0] && Number.isFinite(w.distance)))
})

test('a hike can start directly on the ridge or less than a step from it', () => {
  for (const approaches of [undefined, [], [[]], [[[0, 0]]], [[[0, -0.2]]]]) {
    const path = footpath({
      col: { point: [0, 0] }, from: { point: [0, 60] },
      route: { approaches, crest: [[0, 0], [1, 25]], top: [[0, 0]] },
    }, (e, n) => 1200 + n / 4)
    const group = []
    hikers(path, { x: 0, s: 8 }, 0, group)
    assert.ok(group.length)
    assert.equal(path.prints.length, path.ridge.length)
    assert.ok(group.every(w => Number.isFinite(w.distance)))
  }
})
