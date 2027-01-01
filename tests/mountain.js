import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

// A small, fictitious valley with two connected sectors and no external assets.
function grid() {
  const tile = 32
  const meta = {
    id: 'test', tile, levels: [{ step: 16, count: 4 }, { step: 1024, count: 4 }],
    bounds: [-512, -512, 512, 512], origin: [0, 0], treeline: 1600,
    forest: 0, sight: 16000, sun: [-0.69, 0.39, 0.61], map: [0, 0, 4096, 768, 1024],
  }
  const header = Buffer.from(JSON.stringify(meta))
  const length = Buffer.alloc(4)
  length.writeUInt32LE(header.length)
  const data = [length, header]
  for (const { step } of meta.levels) for (const col of [-1, 0]) for (const row of [-1, 0]) {
    const cells = (tile + 1) ** 2
    const bytes = Buffer.alloc(8 + 3 * cells)
    bytes.writeInt16LE(col)
    bytes.writeInt16LE(row, 2)
    bytes.writeInt16LE(1800, 4)
    bytes.writeUInt16LE(10, 6)
    // Row deltas. Only the first value differs from its predecessor.
    for (let j = 0; j <= tile; j++) {
      const n = Math.min(512, Math.max(-512, (tile * row + j) * step))
      bytes.writeUInt16LE(4000 - 2 * n, 8 + 2 * (tile + 1) * j)
    }
    data.push(bytes)
  }
  return gzipSync(Buffer.concat(data))
}

export const area = {
  id: 'test', name: 'Two Hills', sectors: { upper: 'Upper', lower: 'Lower' },
  counts: { pistes: 2, blacks: 0, lifts: 2 },
  installations: { detachable: { Ridge: 8 }, fixed: { Hill: 2 } },
  starts: ['upper', 'lower'].map((id, i) => ({
    id, departure: id + '/descent', name: i ? 'Hill' : 'Ridge', lift: id + '/chair',
    piste: i ? 'River' : 'Field', type: 'chair_lift', resort: i ? 'Lower' : 'Upper',
    altitude: 2260 - i * 60, at: [5000, 2000 + i * 3000],
  })),
  badges: { postcards: { name: 'Both views' } },
}

export const pistesOnly = {
  ...area,
  counts: { ...area.counts, lifts: 0 },
  starts: area.starts.map(({ lift, type, ...start }) => start),
  encounters: [{
    edge: 'upper/descent', trigger: 0, outfit: 'navy', powder: 1.15,
    frames: [
      { t: 0, at: 15, offset: 3 },
      { t: 0.7, at: 21, offset: 3, leftReach: 1, rightReach: 1 },
      { t: 1.15, at: 24, offset: 3, sit: 0.8, tuck: 1, roll: 66 },
      { t: 1.6, at: 26, offset: 3, sit: 1, feetUp: 0.85, yaw: 80, pitch: -40 },
      { t: 2.4, at: 28, offset: 4, sit: 1, yaw: 135 },
    ],
    skis: {
      release: 1.05,
      left: [{ t: 2.5, at: 31, offset: -2, yaw: -36 }],
      right: [{ t: 2.2, at: 29, offset: 7, yaw: 28 }],
    },
  }],
}

export const withActivities = {
  ...area,
  peaks: [
    { name: 'Point', at: [100, -390], altitude: 2278 },
    { name: 'East', at: [90, -250], altitude: 2255 },
  ],
  hike: {
    id: 'upper/bowl', name: 'The bowl', summit: 'Point', pass: 'upper/top', badge: 'bowl',
    approaches: [[[1, 0], [4, -10]]], crest: [[10, -20], [48, -54]], top: [[-6, 8], [0, 0]],
    bowl: [[110, -250], [85, -130]], forest: 240, clearing: 175,
    destination: 'River', returnEdge: 'lower/descent', home: 'lower/chair', finish: 'lower/trail',
  },
  restaurant: {
    id: 'lower/cafe', name: 'Cafe', type: 'restaurant', at: [35, 0],
    exit: 'lower/descent', dishes: ['Soup', 'Pie'],
  },
}

export const withAccess = {
  ...area,
  starts: [{ ...area.starts[0], type: 'funicular' }, area.starts[1]],
}

export const withStadiums = {
  ...area,
  stadium: { id: 'field', name: 'Field', edge: 'upper/descent', gates: [[30, -2], [80, 3]] },
  stadiums: [{ id: 'river', name: 'River', edge: 'lower/descent', gates: [[18, 2], [36, -3], [54, 2]], finish: 72 }],
}

export const withPhotos = {
  ...pistesOnly,
  encounters: [{
    edge: 'upper/descent', trigger: 28, outfit: 'navy',
    approachSpeed: 20, approachLimitToRider: true,
    approachLead: [{ speed: 10, metres: 20 }, { speed: 20, metres: 25 }, { speed: 30, metres: 50 }],
    approach: [{ from: 0, at: 20, offset: 2 }, { from: 18, at: 38, offset: 4, yaw: 10, roll: 8, tuck: 0.3 }],
    powder: 1.1, powderScale: 3.5, powderDuration: 0.9,
    frames: [
      { t: 0, at: 50, offset: 3 }, { t: 0.8, at: 64, offset: 2, tuck: 0.7 },
      { t: 1.1, at: 70, offset: 3, sit: 0.6, roll: 45 }, { t: 2.1, at: 78, offset: 4, sit: 1, yaw: 130 },
    ],
    skis: {
      release: 1.05,
      left: [{ t: 2.3, at: 81, offset: -3, yaw: -35 }],
      right: [{ t: 2.2, at: 80, offset: 10, yaw: 45 }],
    },
  }],
  photoTargets: {
    marker: { at: [-4, -280], height: 0.45 },
    slide: { encounter: 'upper/descent', from: 1.1 },
  },
  badges: {
    album: {
      name: 'Two frames', clue: 'Photograph the marker and the seated skier.', icon: 'prints',
      items: [
        { set: 'photoTargets', id: 'marker', name: 'Marker', detail: 'Find the low marker.' },
        { set: 'photoTargets', id: 'slide', name: 'Skier', detail: 'After the turn.' },
      ],
    },
  },
}

export function fixture(resort = area) {
  const write = (file, value) => writeFileSync(file, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value))
  const save = (name, value) => write('public/test/' + name + '.json', value)
  mkdirSync('passport')
  mkdirSync('public/test', { recursive: true })
  mkdirSync('src')
  write('index.html', '<!-- snow-sim:game -->')
  write('passport/index.html', '<!-- snow-sim:backup -->')
  write('src/area.js', 'export default { ...' + JSON.stringify(resort) + ", texture: 'test/panorama.webp', tableView() {}, project: (x, n) => [0.5 + x / 1000, 0.5 + n / 1000] }")
  write('src/game.js', "import area from './area.js'; import { startGame } from '@nbonamy/3d-snow-sim/game.js'; startGame(area)")
  write('passport/main.js', "import area from '../src/area.js'; import { openBackup } from '@nbonamy/3d-snow-sim/passport.js'; openBackup(area)")
  write('public/peak.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="24"/>')
  const menu = resort.restaurant ? ['ardoise', 'plates'] : []
  for (const name of ['panorama', 'welcome', 'larches', ...menu]) {
    copyFileSync(new URL('../assets/powder.webp', import.meta.url), 'public/test/' + name + '.webp')
  }
  write('public/test/terrain.bin', grid())
  write('public/test/valley-floor.bin', gzipSync(''))
  save('valley', [])
  const catalog = { sectors: resort.sectors, pistes: {}, lifts: {} }
  const overview = { pistes: [], lifts: [] }
  const survey = { lines: {}, lifts: {} }
  save('foundation', { nodes: { 'hub/pass': [0, 0] }, edges: [], lifts: [] })
  for (const [i, start] of resort.starts.entries()) {
    const { id, lift, departure } = start
    const piste = id + '/trail'
    const from = i ? 'hub/pass' : 'upper/top', to = i ? 'lower/base' : 'hub/pass'
    const lifts = []
    if (lift) {
      const points = [[-18, 300 * i], [-18, 300 * i - 150], [-18, 300 * i - 300]]
      survey.lifts[id] = { type: start.type, points }
      catalog.lifts[lift] = { name: start.name, source: id }
      overview.lifts.push([lift, points.map(([x, n]) => [5000 + 10 * x, 5000 + 10 * n])])
      lifts.push({ id: lift, from: to, to: from, exit: departure })
    }
    const colour = i ? 'blue' : 'green'
    catalog.pistes[piste] = { name: start.piste, colour }
    if ([resort.stadium, ...(resort.stadiums ?? [])].some(c => c?.edge === departure)) catalog.pistes[piste].training = true
    overview.pistes.push([piste, colour, [start.at, [5000, 5000 + 3000 * i]]])
    const dir = 'sectors/' + id
    mkdirSync('public/test/' + dir, { recursive: true })
    const marker = !i && resort.photoTargets?.marker
    save(dir + '/scenery', marker ? { landmarks: [{ name: 'Marker', type: 'summit', at: marker.at }] } : {})
    const network = {
      nodes: i ? { 'lower/base': [0, 300] } : { 'upper/top': [0, -300] },
      edges: [{ id: departure, piste, from, to, width: 28 }],
      lifts,
    }
    if (start.type === 'funicular') {
      const stop = 'upper/middle'
      network.nodes[stop] = [0, -240]
      network.edges[0].to = stop
      network.edges.push({ id: 'upper/link', from: stop, to, piste: null, width: 20 })
      catalog.pistes[piste].visitMetres = 40
      Object.assign(lifts[0], { returnExit: 'lower/descent', stops: [stop] })
    }
    save(dir + '/network', network)
  }
  save('catalog', catalog)
  save('overview', overview)
  save('survey', survey)
}
