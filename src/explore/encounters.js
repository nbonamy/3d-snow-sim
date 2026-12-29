import { mix } from '../courses.js'

const radians = Math.PI / 180
const controls = ['tuck', 'leftReach', 'rightReach', 'sit', 'feetUp']
const optional = ['offset', 'yaw', 'pitch', 'roll', 'height', ...controls]
const nonnegative = t => Number.isFinite(t) && t >= 0
export const burstSize = 36

function sample(edge, frames, elapsed) {
  const t = Math.min(elapsed, frames.at(-1).t)
  let i = 1
  while (frames[i].t < t) i++
  const a = frames[i - 1], b = frames[i]
  const u = (t - a.t) / (b.t - a.t)
  const value = key => mix(a[key] ?? 0, b[key] ?? 0, u)
  // Follow the surveyed centreline even between distant keys. Smooth only
  // the tangent so a lateral offset doesn't jump at a survey vertex.
  const at = value('at'), offset = value('offset')
  const { e, n } = edge.at(at)
  const span = 2 + Math.abs(offset)
  const before = edge.at(at - span), after = edge.at(at + span)
  const bearing = Math.atan2(after.e - before.e, after.n - before.n)
  return {
    t, value, bearing,
    x: e + offset * Math.cos(bearing), s: n - offset * Math.sin(bearing),
    heading: bearing + value('yaw') * radians,
  }
}

function actorAt({ edge, frames, outfit, approach, path }, elapsed, progress) {
  const { t, value, x, s, heading } = sample(edge, progress == null ? frames : approach, progress ?? elapsed)
  return {
    id: 'encounter/' + edge.id, ride: 'skis', line: edge.id, speed: 0, turn: 0, look: 0.5,
    x, s, heading,
    encounter: {
      t: progress == null ? t : 0, outfit, paced: !!path,
      pitch: value('pitch') * radians, roll: value('roll') * radians,
      height: value('height'), tuck: value('tuck'),
      leftReach: value('leftReach'), rightReach: value('rightReach'), sit: value('sit'), feetUp: value('feetUp'),
    },
  }
}

// Clamp at the endpoints. The same table maps a joining station to travel
// distance and that distance back to a position and authored pose.
function lookup(rows, key, value) {
  let lo = 0, hi = rows.length - 1
  if (value <= rows[lo][key]) return field => rows[lo][field]
  if (value >= rows[hi][key]) return field => rows[hi][field]
  while (hi > lo + 1) {
    const mid = (lo + hi) >> 1
    if (rows[mid][key] <= value) lo = mid
    else hi = mid
  }
  const a = rows[lo], b = rows[hi]
  const u = (value - a[key]) / (b[key] - a[key])
  return field => mix(a[field], b[field], u)
}

function approachPath(edge, frames, speed, limit, lead) {
  // Measure the actual horizontal line, including changes in lateral offset.
  // Subdivide bends until the interpolated position is within 1 mm. Moving
  // along these chords bounds displacement even at a sharp survey vertex.
  function point(t) {
    const { x, s, value } = sample(edge, frames, t)
    return { t, at: value('at'), x, s, d: 0 }
  }
  const points = [point(frames[0].t)]
  function append(a, b, depth = 0) {
    const m = point((a.t + b.t) / 2)
    const error = Math.hypot(m.x - (a.x + b.x) / 2, m.s - (a.s + b.s) / 2)
    if (depth < 20 && (Math.abs(b.at - a.at) > 1 || error > 0.001)) {
      append(a, m, depth + 1)
      append(m, b, depth + 1)
    } else {
      b.d = a.d + Math.hypot(b.x - a.x, b.s - a.s)
      points.push(b)
    }
  }
  for (const key of frames.slice(1)) append(points.at(-1), point(key.t))
  function join(station, entrySpeed = 0) {
    if (!lead) return lookup(points, 't', station)('d')
    const gap = lookup(lead, 'speed', entrySpeed)('metres')
    return lookup(points, 'at', station + gap)('d')
  }
  const pace = (riderSpeed = 0) => limit ? Math.min(speed, Math.max(0, riderSpeed)) : speed
  return { points, length: points.at(-1).d, pace, join }
}

function advanceApproach(active, player, delta) {
  const { path } = active.scene
  if (!path || active.distance >= path.length) return
  const speed = path.pace(player.speed)
  if (speed <= 0) return
  const left = path.length - active.distance
  if (speed * delta < left - 1e-9) active.distance += speed * delta
  else {
    // Spend the unused fraction of this draw in the timed slide.
    active.distance = path.length
    active.started = player.time - Math.max(0, delta - left / speed)
  }
}

function activeSkier({ scene, distance, started }, player) {
  const { path } = scene
  if (!path || distance >= path.length) return playback(scene, player.time - started)
  const point = lookup(path.points, 'd', distance)
  const actor = actorAt(scene, 0, point('t'))
  actor.x = point('x')
  actor.s = point('s')
  actor.speed = path.pace(player.speed)
  return actor
}

function playback(scene, elapsed) {
  const { edge, powder, skis } = scene
  const actor = actorAt(scene, elapsed)
  actor.encounter.started = true
  if (powder && elapsed >= powder.t && elapsed < powder.end) {
    const { x, s, bearing, scale, trail } = powder
    actor.encounter.powder = { x, s, bearing, scale, trail, age: (elapsed - powder.t) / Math.sqrt(scale) }
  }
  if (skis && elapsed >= skis.release) {
    const age = elapsed - skis.release
    const paths = skis.paths.map(path => {
      const { x, s, heading } = sample(edge, path, elapsed)
      return { x, s, heading, u: Math.min(1, age / (path[1].t - skis.release)) }
    })
    actor.encounter.skis = { origin: skis.origin, age, paths }
  }
  return actor
}

function prepare(edge, definition) {
  const { trigger, frames, outfit = 'coral', skis, powder, powderScale = 1, powderDuration = 0, approach,
    approachSpeed, approachLimitToRider = false, approachLead } = definition
  const id = edge.id
  const onEdge = s => nonnegative(s) && s <= edge.length
  if (!onEdge(trigger) || !Array.isArray(frames) || frames.length < 2)
    throw Error('Check encounter trigger and frames on ' + id)
  if (!['coral', 'navy'].includes(outfit)) throw Error('Unknown encounter outfit on ' + id)
  function check(path, start) {
    if (!Array.isArray(path) || !path.length) throw Error('Missing encounter ski path on ' + id)
    for (const [i, frame] of path.entries()) {
      const previous = i ? path[i - 1].t : start
      if (!nonnegative(frame?.t) || (previous == null ? frame.t !== 0 : frame.t <= previous) ||
        !onEdge(frame.at) || optional.some(key => key in frame && !Number.isFinite(frame[key])) ||
        frame.height < 0 || controls.some(key => frame[key] < 0 || frame[key] > 1))
        throw Error('Invalid encounter frame ' + i + ' on ' + id)
    }
  }
  check(frames)
  const scene = { edge, trigger, frames, outfit }
  if (approach !== undefined) {
    if (!Array.isArray(approach) || !approach.length) throw Error('Invalid encounter approach on ' + id)
    // Sample by rider station until the cue. The endpoint is the first
    // timed pose, so neither the path nor the body jumps at the handoff.
    scene.approach = approach.map(key => ({ ...key, t: key?.from }))
    scene.approach.push({ ...frames[0], t: trigger })
    check(scene.approach, -1)
  }
  if (typeof approachLimitToRider !== 'boolean' ||
    (approachSpeed === undefined && (approachLimitToRider || approachLead !== undefined)))
    throw Error('Check encounter approach speed and limit on ' + id)
  if (approachSpeed !== undefined) {
    if (!scene.approach || !Number.isFinite(approachSpeed) || approachSpeed <= 0)
      throw Error('Invalid encounter approach speed on ' + id)
    if (approachLead !== undefined && (!Array.isArray(approachLead) || !approachLead.length ||
      approachLead.some((p, i) => !nonnegative(p?.speed) || !nonnegative(p.metres) || i && p.speed <= approachLead[i - 1].speed) ||
      scene.approach.some((p, i) => i && p.at <= scene.approach[i - 1].at)))
      throw Error('Invalid encounter approach lead on ' + id)
    scene.path = approachPath(edge, scene.approach, approachSpeed, approachLimitToRider, approachLead)
  }
  if (!Number.isFinite(powderScale) || powderScale <= 0 || powderScale > 4)
    throw Error('Invalid encounter powder scale on ' + id)
  if (!nonnegative(powderDuration) || (powderDuration && powder === undefined))
    throw Error('Invalid encounter powder duration on ' + id)
  if (powder !== undefined) {
    if (!nonnegative(powder)) throw Error('Invalid encounter powder time on ' + id)
    const { x, s, bearing } = sample(edge, frames, powder)
    const stretch = Math.sqrt(powderScale)
    scene.powder = { t: powder, x, s, bearing, scale: powderScale, end: powder + powderDuration + 0.65 * stretch }
    // Reserve 12 sprites for the impact. Emit the others along the authored
    // slide, independent of how often the scene was visible or drawn.
    const count = burstSize - 12
    if (powderDuration) scene.powder.trail = Array.from({ length: count }, (_, i) => {
      const delay = powderDuration * ((i + 1) / count)
      const { x, s, bearing } = sample(edge, frames, powder + delay)
      return { x, s, bearing, delay: delay / stretch }
    })
  }
  if (skis !== undefined) {
    const release = skis?.release
    if (!nonnegative(release)) throw Error('Invalid encounter ski release on ' + id)
    const { value } = sample(edge, frames, release)
    const start = { t: release, at: value('at'), offset: value('offset'), yaw: value('yaw') }
    const paths = [skis.left, skis.right].map(path => {
      check(path, release)
      return [start, ...path]
    })
    scene.skis = { release, paths, origin: actorAt(scene, release) }
  }
  return scene
}

// Each local rider has a private playback clock. Nothing enters a physics
// checkpoint, a room message or the Passport.
export function encounters(network, definitions = [], photoTargets = {}) {
  if (!Array.isArray(definitions)) throw Error('Expected an array of encounters')
  const byEdge = new Map()
  for (const definition of definitions) {
    const id = definition?.edge
    const edge = network.edges.get(id)
    if (!edge || byEdge.has(id)) throw Error('Unknown or duplicate encounter edge ' + id)
    byEdge.set(id, prepare(edge, definition))
  }
  for (const [id, target] of Object.entries(photoTargets)) {
    if (!target.encounter) continue
    const scene = byEdge.get(target.encounter)
    if (!scene || target.from > scene.frames.at(-1).t) throw Error('Invalid encounter for photo target ' + id)
  }
  if (!byEdge.size) return
  const played = new Set()
  let leg, last, previousLine, waiting, active
  return player => {
    const { x, s, heading, line, time } = player
    if (leg !== player.leg || time < last) {
      played.clear()
      waiting = active = null
      previousLine = undefined
      leg = player.leg
    }
    if (active) advanceApproach(active, player, time - last)
    last = time
    const next = byEdge.get(line)
    const here = next && !played.has(next) && network.locate(x, s, line, heading)
    const approaching = here && here.edge === next.edge && here.distance <= next.edge.width / 2 &&
      Math.cos(heading - here.bearing) > 0
    // At a junction the first sample may be a few metres past the cue.
    // Only accept that crossing from a connected approach on the same leg.
    const entered = approaching && previousLine !== line && network.edges.get(previousLine)?.to === next.edge.from
    previousLine = line
    const joining = approaching && next.path && here.s >= next.approach[0].t && here.s <= next.trigger
    const crossed = approaching && here.s >= next.trigger && (waiting === next || entered || here.s === next.trigger)
    if (joining || crossed) {
      const distance = joining ? next.path.join(here.s, player.speed) : next.path?.length
      active = { scene: next, started: time, distance }
      played.add(next)
    }
    waiting = approaching && !joining && here.s < next.trigger ? next : null
    if (!waiting && !active) return
    if (waiting?.approach && here.s < waiting.approach[0].t) return
    // A slow rider may lose sight of the finish for some time. Keep only a
    // range check running until there is a reason to sample the pose again.
    const rest = !waiting && active?.rest
    if (rest && Math.hypot(rest.x - x, rest.s - s) >= 102) return
    const actor = waiting ? actorAt(waiting, 0, waiting.approach && here.s) : activeSkier(active, player)
    actor.distance = Math.hypot(actor.x - x, actor.s - s)
    if (actor.distance < 102) return actor
    if (!waiting && actor.encounter.t === active.scene.frames.at(-1).t) {
      if (active.scene.path) active.rest = { x: actor.x, s: actor.s }
      else active = null
    }
  }
}
