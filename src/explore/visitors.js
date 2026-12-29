import { Matrix4, Quaternion } from 'three'
import { skier } from '@nbonamy/3d-engine-snow/skier.js'
import { snowboarder } from '@nbonamy/3d-engine-snow/snowboard.js'
import { forearm, hinge, legSegment, pose, segment, upperArm, v } from '@nbonamy/3d-engine-snow/rig.js'
import { walking } from './hikers.js'
import { guests } from './adventure/passport.js'
import { costume } from './adventure/costumes.js'

const { sin, cos, PI } = Math
const ink = [0.012, 0.02, 0.037, 8], slate = [0.047, 0.074, 0.105, 26], cream = [0.96, 0.93, 0.83, 9]
const wine = [0.24, 0.022, 0.074, 26], pine = [0.013, 0.109, 0.097, 26], navy = [0.013, 0.043, 0.14, 26]
const cherry = [1.32, 0.016, 0.043, 26], lemon = [1.68, 0.96, 0.013, 26], mint = [0.017, 0.9, 0.64, 26]
const coral = [1.83, 0.053, 0.26, 26], iris = [0.4, 0.13, 0.84, 26], teal = [0.004, 0.42, 0.51, 26]
const kits = [
  [cherry, cherry, cherry], [mint, pine, cream], [lemon, iris, mint], [teal, navy, lemon],
  [iris, wine, cream], [cream, cherry, cherry], [pine, slate, mint], [coral, wine, ink],
  [navy, teal, cream], [wine, slate, coral], [cream, cream, cream, teal], [mint, pine, mint, coral],
  [teal, slate, cream, lemon], [coral, navy, cream, mint], [iris, ink, mint, coral], [cherry, wine, cream, iris],
]
const buried = new Matrix4().makeTranslation(0, -400, 0)

// Use the player's leg, pole and edge motion with low resolution clothing.
// Rings share vertices, including around the elbows and knees.
function shell(b, color, rings, sides = 8) {
  b.patch(sides, rings.length - 1, (u, t) => {
    const [y, rx, rz = rx, z = 0] = rings[Math.round(t * (rings.length - 1))]
    return [sin(2 * PI * u) * rx, y, z + cos(2 * PI * u) * rz]
  }, color)
}

function deck(b, skis, color, releasable) {
  const width = skis ? 0.056 : 0.148
  b.box(0, 0.013, 0, width * 2, 0.024, 1.37, color)
  for (const end of [-1, 1]) {
    // Round, upturned ends read clearly when the deck is carried on edge.
    const tip = skis && end === 1 ? 0.1 : 0.21
    b.patch(4, 4, (u, t) => {
      const w = width * Math.sqrt(1 - t ** 4)
      const x = u < 0.5 || u === 1 ? w : -w
      const y = (u === 0 || u === 1 || u === 0.75 ? 0 : 0.026) + 0.067 * t * t
      return [end * x, y, end * (0.68 + tip * t)]
    }, end < 0 ? cream : color)
    if (releasable) {
      b.box(0, 0.057, end < 0 ? -0.196 : 0.104, 0.113, 0.067, 0.075, ink)
      continue
    }
    if (skis && end === 1) continue
    const z = skis ? 0 : end * 0.286
    b.box(0, 0.091, z, skis ? 0.132 : 0.31, 0.135, skis ? 0.32 : 0.14, ink)
    b.box(0, 0.18, z + (skis ? 0.035 : 0), 0.136, 0.097, 0.142, slate)
  }
}

function kit(b, part, index, skis, lesson, releasable) {
  const [coat, pants, helmet, boardColour = coat] = kits[index % kits.length]
  const bib = lesson === 'pupil' ? [1.01, 1.46, 0.018, 26] : lesson ? cherry : coat
  const pelvis = part(() => b.oval(0, 0, 0, 0.203, 0.148, 0.133, pants, null, 8))
  const torso = part(() => {
    shell(b, bib, [[-0.085, 0.18, 0.13], [0, 0.218, 0.148], [0.17, 0.187, 0.134],
      [0.31, 0.221, 0.15], [0.4, 0.21, 0.124], [0.47, 0.104], [0.535, 0.11]])
    b.oval(0, 0.439, 0.056, 0.183, 0.085, 0.137, coat, null, 8)
    if (lesson || index % 3 === 1) {
      shell(b, lesson === 'pupil' ? ink : cream, [[0.223, 0.209, 0.15], [0.287, 0.224, 0.158]])
    } else if (index % 3 === 0) {
      b.oval(0, 0.207, 0.151, 0.159, 0.218, 0.093, slate, null, 8)
      b.box(0, 0.187, 0.24, 0.042, 0.193, 0.012, helmet)
    }
  })
  const head = part(() => {
    b.oval(0, 0, 0, 0.142, 0.158, 0.153, ink, null, 9)
    b.oval(0, 0.073, 0, 0.157, 0.132, 0.171, helmet, null, 9)
    b.oval(0, 0.027, -0.109, 0.151, 0.068, 0.071, ink, null, 8)
    b.oval(0, 0.03, -0.126, 0.138, 0.051, 0.067, index % 2 ? [0.024, 0.66, 0.98, 3] : [1, 0.32, 0.023, 3], null, 8)
  })
  const board = !skis && part(() => deck(b, false, boardColour))
  const limbs = [-1, 1].map(() => ({
    thigh: part(() => shell(b, pants, [[-0.045, 0.093], [0.11, 0.102], [legSegment, 0.092], [0.46, 0.052]])),
    calf: part(() => shell(b, pants, [[-0.061, 0.048], [0.02, 0.094], [0.25, 0.083], [legSegment + 0.02, 0.093]])),
    sleeve: part(() => shell(b, coat, [[-0.083, 0.04], [-0.025, 0.096], [0.115, 0.093], [upperArm + 0.043, 0.063]])),
    cuff: part(() => {
      shell(b, coat, [[-0.056, 0.04], [0, 0.079], [forearm - 0.03, 0.07]])
      b.oval(0, forearm, 0, 0.068, 0.105, 0.072, ink, null, 7)
    }),
    boot: !lesson && part(() => shell(b, ink, [
      [-0.115, 0.082, 0.167, -0.05], [-0.036, 0.087, 0.169, -0.05],
      [0.049, 0.077, 0.106], [0.126, 0.071, 0.09],
    ], 7)),
    ski: skis && part(() => deck(b, true, index % 2 ? cherry : coat, releasable)),
    pole: skis && part(() => {
      b.cyl(0, -0.52, 0, 0.012, 1.21, slate, 0.012, null, 5)
      b.cyl(0, -1.02, 0, 0.052, 0.022, ink, 0.052, null, 6)
    }),
  }))
  return { pelvis, torso, head, board, limbs }
}

// Board across the hill, hips uphill, hands reaching down to the bindings.
function sitting(r, body, t) {
  const yaw = -r.heading - PI / 2
  const x = r.x + 0.59 * sin(yaw), s = r.s - 0.59 * cos(yaw)
  const seat = v(x, r.course.height(x, s) + 0.117, -s)
  const pelvis = pose(seat, 0, yaw)
  const torso = pose(seat, -0.42 + 0.055 * sin(t * 1.8), yaw)
  const head = pose(v(0, 0.592, -0.041).applyMatrix4(torso), -0.4, yaw + 0.32 * sin(t * 0.86))
  for (const l of body.limbs) {
    l.hip = v(l.side * 0.1, 0, 0).applyMatrix4(pelvis)
    l.knee = hinge(l.hip, l.ankle, v(0, 1, 0), legSegment, legSegment)
    l.shoulder = v(l.side * 0.21, 0.38, 0).applyMatrix4(torso)
    l.hand = l.ankle.clone().add(v(0, 0.07, 0))
    l.elbow = hinge(l.shoulder, l.hand, v(l.side, 0.34, 0).transformDirection(torso), upperArm, forearm)
  }
  return { ...body, pelvis, torso, head }
}

// As the skier lands on their front or back, the legs fold and the hands
// reach out. Otherwise a single ski tip holds the whole torso off the snow.
function brace(body, normal, { tuck, leftReach = 0, rightReach = 0, sit = 0, feetUp = 0, skis }, releasable) {
  const prone = normal.z ** 2
  const low = Math.max(leftReach, rightReach, sit, feetUp)
  const center = v().setFromMatrixPosition(body.pelvis)
  const chest = new Quaternion().setFromRotationMatrix(body.torso)
  chest.slerp(new Quaternion(), prone)
  if (sit) chest.slerp(new Quaternion().setFromAxisAngle(v(1, 0, 0), 0.2 - 0.36 * tuck), sit)
  body.torso.makeRotationFromQuaternion(chest).setPosition(center)
  body.head.setPosition(v(0, 0.601, -0.055).applyMatrix4(body.torso))
  for (const l of body.limbs) {
    const side = l.side
    const lower = Math.max(0, -side * normal.x) ** 2
    l.shoulder.set(side * 0.203, 0.387, 0).applyMatrix4(body.torso)
    if (low) l.hand.lerp(l.shoulder.clone().add(v(side * 0.32, -0.21, -0.29)), low)
    l.hand.lerp(l.shoulder.clone().add(v(side * 0.49, 0.17, 0.07 * normal.z)), prone)
    l.hand.lerp(l.shoulder.clone().add(v(-side * 0.08, -0.25, -0.48)), lower)
    l.elbow = hinge(l.shoulder, l.hand, v(side * (0.38 - lower), -1, 0.78), upperArm, forearm)

    // Pivot each ski with its boot, then solve the knee at fixed bone lengths.
    const binding = v().setFromMatrixPosition(l.ski).sub(l.ankle)
    const bend = pose(v(), -normal.z * (0.99 + side * 0.08))
    l.ankle.lerp(l.hip.clone().add(v(side * 0.13, -0.56 + tuck * 0.14, 0.45 * normal.z)), prone)
    const knee = v(side * 0.09, 0, -1)
    if (low) {
      // Lower both hips together. Each boot can slide out independently,
      // then swing forward or up without changing the lengths of the bones.
      const reach = side < 0 ? leftReach : rightReach
      l.ankle.x += (l.hip.x + side * 0.803 - l.ankle.x) * reach
      l.ankle.y += (l.hip.y - 0.012 - l.ankle.y) * low + 0.72 * feetUp
      l.ankle.z += (l.hip.z - l.ankle.z) * reach
      l.ankle.z += (l.hip.z - (0.79 - 0.41 * tuck) * (1 - 0.64 * feetUp) - l.ankle.z) * sit
      knee.lerp(v(side * 0.09, l.hip.z - l.ankle.z, l.ankle.y - l.hip.y), Math.max(sit, feetUp))
    }
    l.knee = hinge(l.hip, l.ankle, knee, legSegment, legSegment)
    l.ski.premultiply(bend).setPosition(binding.applyMatrix4(bend).add(l.ankle))
    if (releasable) {
      const lift = skis ? Math.min(1, skis.age / 0.18) : 0
      l.boot = l.ski.clone().setPosition(l.ankle).multiply(new Matrix4().makeRotationX(lift * (sit + 0.4 * feetUp)))
      l.boot.multiply(new Matrix4().makeTranslation(0, -0.04, 0))
    }
  }
}

function surface({ x, s, heading }, snow, frame) {
  const up = v(snow(x - 0.5, s) - snow(x + 0.5, s), 1, snow(x, s + 0.5) - snow(x, s - 0.5)).normalize()
  const back = v(-sin(heading), 0, cos(heading))
  back.y = -back.dot(up) / up.y
  back.normalize()
  frame.makeBasis(up.clone().cross(back), up, back).setPosition(x, snow(x, s), -s)
  return up
}

function skiContact(ski, contact) {
  for (const z of [-0.89, -0.68, -0.34, 0, 0.34, 0.68, 0.78]) {
    const y = Math.abs(z) > 0.68 ? 0.08 : 0.013
    // Include the underside of the curl between the flat base and tip.
    for (const side of [-1, 1]) contact(v(side * 0.056, y, z).applyMatrix4(ski), 0.03)
  }
}

// Pose the normal skier in local coordinates so the knees, elbows, skis and
// pole grips stay connected as the whole body rotates about the hips.
const flat = { height: () => 0 }
function tumble(draw, r, frame, releasable) {
  const { t, pitch, roll, height, tuck, skis } = r.encounter
  const body = draw({
    ...r, x: 0, s: 0, y: height, course: flat, board: 0, heading: 0,
    time: t, speed: 0, tuck, air: height > 0 ? 1 : 0,
  }, t)
  const snow = r.course.height
  const up = surface(r, snow, frame)
  const pivot = v().setFromMatrixPosition(body.pelvis)
  const spin = pose(v(), -pitch, 0, -roll)
  spin.setPosition(pivot.clone().sub(pivot.applyMatrix4(spin)))
  frame.multiply(spin)
  const normal = up.clone().transformDirection(frame.clone().invert())
  brace(body, normal, r.encounter, releasable)

  // Find the lowest support against the actual snow, including both ends
  // of each ski. The supporting part changes throughout a roll.
  let rise = -Infinity
  const point = v()
  function contact(p, radius) {
    point.copy(p).applyMatrix4(frame)
    rise = Math.max(rise, snow(point.x, -point.z) + radius / up.y - point.y)
  }
  contact(v().setFromMatrixPosition(body.pelvis), 0.19)
  contact(v(0, 0.439, 0.056).applyMatrix4(body.torso), 0.16)
  contact(v(0, 0.03, -0.01).applyMatrix4(body.head), 0.2)
  for (const l of body.limbs) {
    contact(l.hip, 0.13)
    contact(l.knee, 0.11)
    contact(l.ankle, 0.105)
    contact(l.shoulder, 0.105)
    contact(l.elbow, 0.10)
    contact(l.hand, 0.11)
    if (l.boot) {
      for (const z of [-0.15, 0.05]) contact(v(0, -0.04, z).applyMatrix4(l.boot), 0.115)
      contact(v(0, 0.06, 0).applyMatrix4(l.boot), 0.115)
    }
  }
  // Ease off the support of a raised ski as the binding opens.
  if (!skis || skis.age < 0.12) {
    const resting = rise
    for (const l of body.limbs) skiContact(l.ski, contact)
    if (skis) rise += (resting - rise) * (skis.age / 0.12)
  }
  frame.elements[13] += rise + height

  // A planted pole can swivel at the hand. It should never prop the
  // skier up in the air or extend through the slope during a fall.
  for (const l of body.limbs) {
    const shaft = v(0, -1, 0).transformDirection(l.pole)
    // Swinging the basket can move it onto a different patch of snow.
    for (let i = 0; i < 2; i++) {
      const tip = point.copy(l.hand).addScaledVector(shaft, 1.125).applyMatrix4(frame)
      const lift = (snow(tip.x, -tip.z) + height - tip.y) * up.y + 0.055
      if (lift <= 0) break
      const tilt = Math.min(1, shaft.dot(normal) + lift / 1.125)
      shaft.projectOnPlane(normal).setLength(Math.sqrt(1 - tilt * tilt)).addScaledVector(normal, tilt)
    }
    l.pole = segment(l.hand, shaft.add(l.hand), -1)
  }
  return body
}

// Reconstruct the binding pose at the exact release time. It may fall between
// two renders, or the actor may have been outside the camera at that instant.
function bindings(r, origin) {
  const frame = new Matrix4()
  const body = tumble(skier(), { ...r, ...origin }, frame, true)
  return body.limbs.map(l => {
    const anchor = frame.clone().multiply(l.ski)
    // On uneven ground each binding has its own tangent plane.
    const start = v().setFromMatrixPosition(anchor)
    const plane = new Matrix4()
    surface({ x: start.x, s: -start.z, heading: origin.heading }, r.course.height, plane)
    const clearance = start.y - plane.elements[13]
    const tilt = new Quaternion().setFromRotationMatrix(plane.invert().multiply(anchor))
    return { anchor, start, clearance, tilt }
  })
}

function slideSki({ anchor, start, clearance, tilt }, { x, s, heading, u }, { origin, age }, snow) {
  if (!age) return anchor
  // Fade the binding's offset into the first edge key, then follow the path
  // independently of the rider's subsequent heading and position.
  x += (start.x - origin.x) * (1 - u)
  s += (-start.z - origin.s) * (1 - u)
  const frame = new Matrix4()
  const up = surface({ x, s, heading }, snow, frame)
  const settle = Math.min(1, Math.max(u, age / 0.24))
  const rotation = tilt.clone().slerp(new Quaternion(), settle)
  frame.multiply(new Matrix4().makeRotationFromQuaternion(rotation))
  let rise = -Infinity
  skiContact(frame, (p, radius) => {
    rise = Math.max(rise, snow(p.x, -p.z) + radius / up.y - p.y)
  })
  const drop = clearance - 4.9 * age * age
  frame.elements[13] += Math.max(rise, drop * (1 - u))
  return frame
}

export function visitor(b, index, ride, lesson, releasable = false) {
  const parts = []
  function part(draw) {
    const item = {}
    parts.push(item)
    b.movable(item, draw)
    return item
  }
  const skis = ride === 'skis'
  const suit = kit(b, part, index, skis, lesson, releasable)
  const special = guests.find(g => g.slot === index)
  const extras = special && costume(b, part, special.id)
  let dressed = !!extras
  const size = new Matrix4(), scaled = new Matrix4()
  let draw, last, origin, anchors, hidden = false, boots = true
  return (scene, r, capturing) => {
    const put = scene.model.updateTransform
    if (!r) {
      if (!hidden) for (const item of parts) put(item, buried)
      dressed = false
      hidden = true
      last = null
      return
    }
    hidden = false
    if (!r.walk && last !== r.id) draw = skis ? skier() : snowboarder()
    last = r.id
    const t = r.walk ? 0 : r.time + r.look * 7
    let body = r.walk ? walking(r) : r.encounter ? tumble(draw, r, size, releasable) : draw(r, t)
    const loose = r.encounter?.skis
    if (loose && loose.origin !== origin) {
      origin = loose.origin
      anchors = bindings(r, origin)
    }
    if (r.seated) body = sitting(r, body, t)
    else if (r.waiting) {
      body.head.multiply(new Matrix4().makeRotationY((r.side ?? 1) * (0.85 + 0.33 * sin(1.37 * t))))
      for (const l of body.limbs) {
        const tip = l.hand.clone().add(v(l.side * 0.26, -1.1, 0.2).applyAxisAngle(v(0, 1, 0), -r.heading))
        tip.y = r.course.height(tip.x, -tip.z) - 0.04
        l.pole = segment(l.hand, tip, -1)
      }
    }
    const scale = r.walk || r.encounter ? 1 : r.guest === 'yeti' ? 1.36 : r.guest ? 1.11
      : r.lesson === 'pupil' ? 0.72 + r.look * 0.1 : 0.91 + r.look * 0.17
    if (!r.encounter) size.makeScale(scale, scale, scale).setPosition((1 - scale) * r.x, (1 - scale) * r.y, (scale - 1) * r.s)
    const place = (part, matrix) => put(part, scaled.multiplyMatrices(size, matrix))
    place(suit.pelvis, body.pelvis)
    place(suit.torso, body.torso)
    place(suit.head, body.head)
    if (capturing && r.encounter?.started) {
      const chest = v(0, 0.24, 0).applyMatrix4(body.torso).applyMatrix4(size)
      r.subject = { edge: r.line, t: r.encounter.t, at: [chest.x, -chest.z], height: chest.y }
    }
    if (extras && r.guest) {
      place(extras.head, body.head)
      place(extras.torso, body.torso)
      dressed = true
    } else if (dressed) {
      put(extras.head, buried)
      put(extras.torso, buried)
      dressed = false
    }
    if (!skis) place(suit.board, body.base)
    for (const [i, l] of body.limbs.entries()) {
      const part = suit.limbs[i]
      if (l.boot) place(part.boot, l.boot)
      else if (releasable) place(part.boot, l.ski.clone().multiply(new Matrix4().makeTranslation(0, 0.162, 0.015)))
      else if (boots && part.boot) put(part.boot, buried)
      if (skis) {
        if (loose) put(part.ski, slideSki(anchors[i], loose.paths[i], loose, r.course.height))
        else place(part.ski, l.ski)
        place(part.pole, l.pole)
      }
      place(part.thigh, segment(l.hip, l.knee))
      place(part.calf, segment(l.knee, l.ankle))
      place(part.sleeve, segment(l.shoulder, l.elbow))
      place(part.cuff, segment(l.elbow, l.hand))
    }
    boots = !!body.limbs[0].boot
    if (skis && !r.walk) return body.spread * scale
  }
}
