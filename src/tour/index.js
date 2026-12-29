import { resort as area } from '../config.js'
import { starts, explore } from '../explore/index.js'
import { buildTour, decode } from './course.js'

export const tour = area.tour
export const destinations = { ...starts, ...tour }

let cached
async function read(id) {
  const response = await fetch(tour[id].terrain)
  if (!response.ok) throw Error('Terrain unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const data = decode(new Uint8Array(await new Response(stream).arrayBuffer()))
  if (data.id !== id || data.finish !== tour[id].finish) throw Error('Unexpected mountain')
  return data
}
export async function courseFor(id, mode) {
  if (starts[id]) return explore(id)
  if (cached?.id !== id) cached = await read(id)
  return buildTour(cached, mode, tour[id])
}
