import { resort as area } from '../../config.js'
export const { places } = area
export const stars = Object.entries(area.trails).flatMap(([sector, points]) => points.map(point => ({
  sector, point, id: point[0].includes('/') ? point[0] : sector + '/' + point[0],
})))

const cache = new WeakMap()
const cell = (x, s) => Math.floor(x / 100) * 65536 + Math.floor(s / 100)
const empty = []
export function treasures(network) {
  if (cache.has(network)) return cache.get(network)
  const bins = new Map(), all = []
  function add(sector, id, [, metre, offset, jump = false], secret) {
    const edge = network.edges.get(id)
    if (!edge) return // Isolated sectors in the validation harness
    const { e, n, bearing } = edge.at(metre)
    const x = e + offset * Math.cos(bearing), s = n - offset * Math.sin(bearing)
    const p = { x, s, bearing, sector, id: secret ? sector : id, edge, metre, offset, jump, secret }
    all.push(p)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const key = cell(x + i * 100, s + j * 100)
      if (!bins.has(key)) bins.set(key, [])
      bins.get(key).push(p)
    }
  }
  for (const { sector, id, point } of stars) add(sector, id, point)
  for (const place of places) add(place.sector, place.sector + '/' + place.point[0], place.point, place)
  const trail = { all, near: (x, s) => bins.get(cell(x, s)) ?? empty }
  cache.set(network, trail)
  return trail
}
