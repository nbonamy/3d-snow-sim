import test from 'node:test'
import assert from 'node:assert/strict'
import * as engine from '@nbonamy/3d-engine-snow/lookout.js'
import { configureResort } from '@nbonamy/3d-snow-sim'
import { skyline, crestVertices, visiblePeaks } from '@nbonamy/3d-snow-sim/explore/peaks.js'
import { ridgeDetails } from '@nbonamy/3d-snow-sim/explore/ridges.js'
import { treeCover, unobstructed } from '@nbonamy/3d-snow-sim/explore/sightlines.js'
import { withActivities } from './mountain.js'

test('resort survey tools share the engine panorama through existing Sim imports', () => {
  for (const [name, fn] of Object.entries({ crestVertices, visiblePeaks, ridgeDetails, treeCover, unobstructed })) {
    assert.equal(fn, engine[name])
  }
  const area = configureResort({ ...withActivities, project: () => [0, 0] })
  const sample = (e, n) => 2200 - n / 5
  assert.deepEqual(skyline(sample).peaks, area.peaks.map(p => ({ ...p, height: sample(...p.at) })))
})
