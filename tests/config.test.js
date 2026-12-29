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
  for (const settings of [
    { id: 'bad/path' }, { starts: [] }, { starts: [data.starts[0], data.starts[0]] },
    { links: { wrong: 'gone' } }, { defaultStart: 'missing' }, { sectors: {} },
    { tour: { school: { id: 'school' } } }, { trails: { absent: [] } }, { counts: { ...data.counts, blacks: 3 } },
    { installations: { fixed: { Hill: 2.5 } } }, { installations: { fixed: { Hill: 0 } } },
    { installations: { detachable: { Ridge: 9 } } }, { installations: { cabins: { Hill: 'typo' } } },
    { installations: { cabins: { Hill: ['green'] } } },
    { restaurant: { dishes: [] } }, { restaurant: { dishes: Array(7).fill('Soup') } },
    { photoTargets: [] }, { photoTargets: { '': { at: [1, 2] } } },
    ...[null, {}, { at: [2] }, { at: [2, NaN] }, { at: [2, 1], height: -0.5 },
      { at: [2, 1], encounter: 'edge' }, { encounter: '' }, { encounter: 'edge', from: -1 },
      { encounter: 'edge', from: '1' }].map(target => ({ photoTargets: { view: target } })),
  ]) assert.throws(() => configureResort({ ...data, ...settings }))
})

test('links and saved stamps can identify a numbered village', async () => {
  const resort = configureResort(data)
  assert.ok(Object.isFrozen(resort))
  assert.equal(startFrom('?learning'), 'school')
  assert.equal(startFrom('?start=school'), 'school')
  assert.equal(startFrom('?start=unknown'), 'top')
  assert.throws(() => configureResort(data), /already configured/)
  const { passport } = await import('../src/explore/adventure/passport.js')
  const book = passport({ saved: '{"pistes":["village-2000/descent"]}' })
  assert.ok(book.earned('pistes'))
  const { buildNetwork } = await import('../src/explore/graph.js')
  const id = 'village-2000/descent'
  const network = buildNetwork({ sectors: data.sectors, pistes: { [id]: { name: 'Descent', colour: 'blue' } }, lifts: {} }, {}, () => 1800, {
    'village-2000': {
      nodes: { 'village-2000/ridge': [0, 0], 'village-2000/base': [0, 200] },
      edges: [{ id, from: 'village-2000/ridge', to: 'village-2000/base', width: 25, piste: id }], lifts: [],
    },
  })
  assert.equal(network.edges.get(id).sector, 'village-2000')
})
