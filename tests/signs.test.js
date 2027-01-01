import test from 'node:test'
import assert from 'node:assert/strict'
import { createModelBuilder } from '@nbonamy/3d'
import { CircleGeometry, DoubleSide, Mesh, PlaneGeometry, Raycaster, Vector3 } from 'three'
import { configureResort } from '../src/config.js'
import { area } from './mountain.js'

configureResort({ ...area, project: () => [0, 0] })
const { signAtlas, signLayout } = await import('../src/tour/signs.js')
const { buildNetwork } = await import('../src/explore/graph.js')
const { markers } = await import('../src/explore/scenery.js')
const { lifts } = await import('../src/tour/lifts.js')

function mountain(slots, villages = true) {
  const lifts = Array.from({ length: 76 }, (_, i) => ({ id: 'rail/' + i, name: 'Ridge', type: 'chair_lift' }))
  const pistes = Object.fromEntries(Array.from({ length: 155 }, (_, i) => ['trail/' + i, { name: 'Field', colour: 'blue' }]))
  // 76 lifts, 78 paired cells and three shared labels. Repeat a site and a welcome.
  const sites = Array.from({ length: slots - 157 }, (_, i) => ({ name: 'View ' + i }))
  return {
    settings: { resort: area.name, welcomes: [[0, area.name]], finishName: 'ARRIVÉE' },
    network: { lifts, pistes, edges: [], sites: [...sites, sites[0]] },
    terrain: villages ? { blocks: [] } : {},
  }
}

test('Explore packs every unique label above the fixed village strip without growing the texture', () => {
  for (const [slots, columns] of [[380, 10], [381, 11], [418, 11], [451, 11], [452, 12], [540, 12], [541, 13]]) {
    const atlas = signAtlas(mountain(slots))
    assert.equal(atlas.size, 4096)
    assert.equal(atlas.slots, slots)
    assert.equal(atlas.columns, columns)
    assert.equal(atlas.labels.size, slots + 77)
    const used = new Set()
    for (const [key, { x, y, icon }] of atlas.labels) {
      const width = icon === 'round' ? 256 : 512
      assert.ok(x >= 0 && x + width <= columns * 512, key)
      assert.ok(y >= 0 && y + 128 <= columns * 512 * 0.95, key)
      for (let i = x; i < x + width; i += 256) {
        const cell = i + '/' + y
        assert.ok(!used.has(cell), key)
        used.add(cell)
      }
    }
  }
})

test('small courses retain their original resolution and explicit grids still enforce capacity', () => {
  const resort = signAtlas(mountain(400, false))
  assert.equal(resort.columns, 10)
  assert.equal(resort.rows, 40)
  const tour = signAtlas({ settings: { resort: area.name, signs: [[0, 'River', 'blue']] }, lifts: [], terrain: {} })
  assert.deepEqual([tour.size, tour.columns, tour.rows], [2048, 4, 16])
  const grid = signLayout(1, 1)
  assert.deepEqual(grid.reserve(true), { x: 0, y: 0 })
  assert.deepEqual(grid.reserve(true), { x: 256, y: 0 })
  assert.throws(() => grid.reserve(false), /overflow/)
})

function pisteMarkers(path, end, { link, hike } = {}) {
  const id = 'upper/bend', ground = () => 1800
  const catalog = { sectors: area.sectors, pistes: { [id]: { name: 'Bend', colour: 'green' } }, lifts: {} }
  const nodes = { 'upper/start': [0, 0], 'upper/end': end }
  const edges = [{ id, piste: id, width: 20, from: 'upper/start', to: 'upper/end', path }]
  if (link) {
    nodes['upper/a'] = [link, 0]
    nodes['upper/b'] = [link, 50]
    edges.push({ id: 'upper/link', piste: null, width: 8, from: 'upper/a', to: 'upper/b' })
  }
  const network = buildNetwork(catalog, {}, ground, { upper: { nodes, edges, lifts: [] } })
  if (hike) network.hike = { segments: [{ e: hike, n: 0, de: 0, dn: 1, size: 50 }] }
  const b = createModelBuilder(1), draws = [], posts = [], discs = []
  markers({
    ...b,
    group(x, y, z, yaw, draw) {
      draws.push(() => {
        posts.push([Math.round(x), Math.round(-z)])
        b.group(x, y, z, yaw, draw)
      })
    },
  }, { network, ground }, () => discs.push(posts.at(-1)), false)
  for (const draw of draws) draw()
  return { posts, discs }
}

test('poles and discs stay off both legs of a hairpin on one edge', () => {
  assert.deepEqual(pisteMarkers([[0, 60], [10, 60]], [10, 0]), {
    posts: [[-10, 23], [-10, 55], [20, 43], [20, 11]], discs: [[-10, 23]],
  })
  // The return passes within 25 cm of the first disc just 14 m further along.
  assert.deepEqual(pisteMarkers([[0, 25], [-10.25, 25]], [-10.25, 0]), {
    posts: [[10, 23]], discs: [[10, 23]],
  })
})

test('a gentle bend keeps both shoulder poles and the inside disc', () => {
  assert.deepEqual(pisteMarkers([[0, 23]], [-10, 53]), {
    posts: [[-10, 23], [10, 23]], discs: [[-10, 23]],
  })
})

test('a nearer narrow link cannot hide the wide return of a hairpin', () => {
  assert.deepEqual(pisteMarkers([[0, 40], [18, 40]], [18, 0], { link: 14 }), {
    posts: [[-10, 23], [28, 11]], discs: [[-10, 23]],
  })
})

test('a hike descent can block a disc without adding a pole in a crossing', () => {
  assert.deepEqual(pisteMarkers([], [0, 50], { hike: -12, link: 10 }), { posts: [], discs: [] })
})

test('lift signs, direction boards and piste markers keep the printed faces clear of their supports', () => {
  const fork = [-1, 1].map(side => ({
    piste: 'trail/' + side, sign: [0, 'River', 'blue'], at: d => ({ e: 4900 + side * d, n: 5080 + d }),
  }))
  const edge = {
    length: 80, width: 20, piste: 'trail', sign: [0, 'Hill', 'red'],
    at: d => ({ e: 4900, n: 5000 + d, bearing: 0 }), to: { point: [4900, 5080], out: fork },
  }
  const lift = {
    id: 'upper/rail', type: 'chair_lift', points: [[4900, 5140], [4900, 5200]],
    from: { point: [4900, 5120], in: [edge] },
  }
  const network = { edges: [edge], queues: [lift], sites: [], locate: () => null, onPiste: () => false }
  const b = createModelBuilder(1), faces = [], ground = () => 1800
  function panel(builder, key, x, y, z, w, h) {
    const face = key === 'trail' ? new CircleGeometry(w / 2, 18) : new PlaneGeometry(w, h)
    builder.emit(face.translate(x, y, z), [1, 1, 1, 30])
    faces.push({ key, face, w })
  }
  markers(b, { network, ground }, panel, true)
  const carpet = {
    id: 'upper/carpet', type: 'magic_carpet', name: 'Meadow',
    points: [5000, 5040].map(n => ({ e: 4860, n, z: ground() })),
  }
  lifts(b, { network, ground, lifts: [carpet] }, panel, false)
  const mesh = new Mesh(b.finish().geometry)
  mesh.material.side = DoubleSide
  assert.equal(faces.filter(f => f.key === 'lift/upper/rail').length, 2)
  assert.equal(faces.filter(f => f.key === 'lift/upper/carpet').length, 1)
  assert.equal(faces.filter(f => f.key.startsWith('dir/')).length, 2)
  assert.equal(faces.filter(f => f.key === 'trail').length, 1)
  // Sample the centre and both ends, including 8 cm behind the print.
  for (const { key, face, w } of faces) {
    face.computeBoundingSphere()
    const normal = new Vector3().fromBufferAttribute(face.attributes.normal, 0)
    const across = new Vector3(normal.z, 0, -normal.x)
    for (const x of [-w * 0.43, 0, w * 0.43]) {
      const start = face.boundingSphere.center.clone().addScaledVector(across, x).addScaledVector(normal, 0.5)
      const hits = new Raycaster(start, normal.clone().negate(), 0, 0.58).intersectObject(mesh)
      assert.ok(hits.length && hits.every(hit => Math.abs(hit.distance - 0.5) < 0.001), key)
    }
  }
})
