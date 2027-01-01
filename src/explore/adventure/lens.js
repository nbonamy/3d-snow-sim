import { resort } from '../../config.js'
import { Vector3 } from 'three'
import { unobstructed } from '@nbonamy/3d-engine-snow/lookout.js'

const point = new Vector3()
export function inFrame(camera, x, height, s) {
  point.set(x, height, -s).project(camera)
  return Math.abs(point.x) <= 0.97 && Math.abs(point.y) <= 0.96 && Math.abs(point.z) <= 1
}

// Scenery tiles don't contain the snow surface. Check the short sightline
// from the actual lens, which can be several metres away from the player.
function clearSnow(snow, origin, x, height, s) {
  const dx = x - origin.x, ds = s + origin.z
  const steps = Math.ceil(Math.hypot(dx, ds) * 2)
  for (let i = 1; i < steps; i++) {
    const u = i / steps
    if (snow(origin.x + dx * u, -origin.z + ds * u) > origin.y + (height - origin.y) * u) return false
  }
  return true
}

// Resolve the exact rendered frame before the shutter starts encoding its JPEG.
export function photoSubjects(r, camera, { tiles, guest, actor, covered } = {}) {
  if (r.dining) return { guest: false, targets: [] }
  const special = guest && { at: [guest.x, guest.s], height: guest.y + 1 }
  const subjects = special ? [special] : []
  for (const [id, target] of Object.entries(resort.photoTargets)) {
    if (target.encounter && !(actor?.edge === target.encounter && actor.t >= (target.from ?? 0))) continue
    const at = target.at ?? actor.at
    const [x, s] = at
    if (Math.hypot(r.x - x, r.s - s) > 35) continue
    const height = target.at ? r.course.height(x, s) + (target.height ?? 0.3) : actor.height
    if (!inFrame(camera, x, height, s) || !clearSnow(r.course.height, camera.position, x, height, s)) continue
    // A baked prop can have its own jacket or face in front of its centre.
    subjects.push({ id, at, height, subjectRadius: target.at ? 0.35 : 0 })
  }
  const visible = unobstructed(subjects, camera.position, tiles, covered)
  return { guest: visible.includes(special), targets: visible.filter(p => p !== special).map(p => p.id) }
}

export function selfie(camera, r, heading, tilt, fov) {
  // Orbit the actual rider, including a grab or a mid-air trick. Tilt moves
  // the lens on the same sphere and the terrain sets its lower limit.
  const close = Math.max(0, 1 - (fov - 14) / 32)
  const reach = 3.55 * Math.max(1, 0.61 / camera.aspect)
  const distance = reach * Math.cos(tilt)
  const x = r.x - Math.sin(heading) * distance, s = r.s - Math.cos(heading) * distance
  const centre = r.y + 0.93 + 0.46 * close - 0.22 * r.tuck
  const eye = Math.max(centre - reach * Math.sin(tilt), r.course.ground(x, s) + 0.38)
  camera.position.set(x, eye, -s)
  camera.lookAt(r.x, centre, -r.s)
  camera.fov = fov
}

export function caption(book, r) {
  const sector = book.sector(r)
  const area = r.course.network.catalog.sectors[sector] ?? resort.name
  const piste = r.course.piste(r)?.[1] ?? (r.line ? 'Liaison' : 'Off piste')
  return { sector, area, piste, altitude: Math.round(r.y) }
}
