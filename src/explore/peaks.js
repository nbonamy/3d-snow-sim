import { skyline as terrainSkyline } from '@nbonamy/3d-engine-snow/lookout.js'
import { resort as area } from '../config.js'

export { crestVertices, visiblePeaks } from '@nbonamy/3d-engine-snow/lookout.js'

export function skyline(sample) {
  return terrainSkyline(sample, area.peaks)
}
