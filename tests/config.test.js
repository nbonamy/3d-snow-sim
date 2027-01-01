import test from 'node:test'
import assert from 'node:assert/strict'
import { configureResort, startFrom } from '../src/config.js'

const data = {
  id: 'high-valley', name: 'High Valley', sectors: { 'village-2000': 'Village' },
  counts: { pistes: 1, blacks: 0, lifts: 1 }, project: (x, y) => [x, y],
  starts: [{ id: 'top', departure: 'village-2000/descent' }, { id: 'school', departure: 'village-2000/school' }],
  links: { learning: 'school' },
}

test('bad area data cannot publish an ambiguous or broken start list', () => {
  const stadium = { id: 'ridge', name: 'Ridge', edge: 'village-2000/descent', gates: [[30, 2], [60, -3]] }
  for (const settings of [
    { id: 'bad/path' }, { starts: [] }, { starts: [data.starts[0], data.starts[0]] },
    { links: { wrong: 'gone' } }, { defaultStart: 'missing' }, { sectors: {} },
    { tour: { school: { id: 'school' } } }, { trails: { absent: [] } }, { counts: { ...data.counts, blacks: 3 } },
    { installations: { fixed: { Hill: 2.5 } } }, { installations: { fixed: { Hill: 0 } } },
    { installations: { detachable: { Ridge: 9 } } }, { installations: { cabins: { Hill: 'typo' } } },
    { installations: { cabins: { Hill: ['green'] } } },
    ...['upper/tram', [null], [''], ['upper/tram', 'upper/tram']].map(singleTrams => ({ installations: { singleTrams } })),
    { restaurant: { dishes: [] } }, { restaurant: { dishes: Array(7).fill('Soup') } },
    { stadiums: {} }, { stadiums: [null] },
    { stadium, stadiums: [{ ...stadium, id: 'field' }] },
    { stadium, stadiums: [{ ...stadium, edge: 'village-2000/field' }] },
    ...[{ id: 'stars' }, { id: 'tour' }, { id: 'jump' }, { name: '' }, { edge: '' }, { gates: [] },
      { gates: [[0, 3]] }, { gates: [[30, 0]] }, { gates: [[30, NaN]] }, { gates: [[50, 3], [40, -2]] },
      { finish: 60 }, { finish: '90' }, { practice: [] }, { practice: { [stadium.edge]: [] } },
      { practice: { 'village-2000/field': [[10, 0]] } }].map(change => ({ stadiums: [{ ...stadium, ...change }] })),
    { photoTargets: [] }, { photoTargets: { '': { at: [1, 2] } } },
    ...[null, {}, { at: [2] }, { at: [2, NaN] }, { at: [2, 1], height: -0.5 },
      { at: [2, 1], encounter: 'edge' }, { encounter: '' }, { encounter: 'edge', from: -1 },
      { encounter: 'edge', from: '1' }].map(target => ({ photoTargets: { view: target } })),
  ]) assert.throws(() => configureResort({ ...data, ...settings }))
})

test('links, saved stamps and a standalone slalom can identify a numbered village', async () => {
  const id = 'village-2000/descent'
  const course = { id: 'sprint', name: 'School sprint', edge: id, gates: [[30, 2]] }
  const resort = configureResort({ ...data, stadiums: [course] })
  assert.ok(Object.isFrozen(resort))
  assert.deepEqual(resort.gateChallenges, [course])
  assert.equal(startFrom('?learning'), 'school')
  assert.equal(startFrom('?start=school'), 'school')
  assert.equal(startFrom('?start=unknown'), 'top')
  assert.throws(() => configureResort(data), /already configured/)
  const { passport, badges } = await import('../src/explore/adventure/passport.js')
  const { remainingFor } = await import('../src/explore/adventure/remaining.js')
  const book = passport({ saved: '{"pistes":["village-2000/descent"]}' })
  assert.ok(book.earned('pistes'))
  // There is no timed lift sprint here. This ID belongs to the slalom.
  const hints = remainingFor(badges.find(b => b.id === course.id), book)
  assert.deepEqual(hints.groups[0].items.map(t => t.name), ['Gate 1 · Right', 'Cross the finish'])
  const { buildNetwork } = await import('../src/explore/graph.js')
  const network = buildNetwork({ sectors: data.sectors, pistes: { [id]: { name: 'Descent', colour: 'blue', training: true } }, lifts: {} }, {}, () => 1800, {
    'village-2000': {
      nodes: { 'village-2000/ridge': [0, 0], 'village-2000/base': [0, 200] },
      edges: [{ id, from: 'village-2000/ridge', to: 'village-2000/base', width: 25, piste: id }], lifts: [],
    },
  })
  assert.equal(network.edges.get(id).sector, 'village-2000')
})
