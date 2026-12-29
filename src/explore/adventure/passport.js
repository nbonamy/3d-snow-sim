import { resort as area } from '../../config.js'
import { rides } from '../../rides.js'
import { gateCount, gateRun } from '../stadium.js'
import { logFor, pisteMetres } from '../ski-day.js'
import { places, stars, treasures } from './trail.js'

const { sideHits, counts, hike, stadium, sprint, restaurant } = area
const sectors = Object.keys(area.sectors)
const challenge = stadium?.id
export const rideGoal = 5000
export const tourTravel = hike ? ' Lifts and hikes keep the tour going.' : counts.lifts ? ' Lifts keep the tour going.' : ''

export const guests = [
  { id: 'santa', name: 'Santa', ride: 'skis', slot: 0, hint: 'Look for a red coat and a sack of presents on skis.' },
  { id: 'yeti', name: 'The Yeti', ride: 'board', slot: 10, hint: 'White fur, blue horns and one very large snowboard.' },
  { id: 'disco', name: 'Disco 86', ride: 'skis', slot: 2, hint: 'Follow the neon stripes and the purple mohawk.' },
  { id: 'rex', name: 'T-Rex', ride: 'board', slot: 11, hint: 'A green tail cuts wide turns across the piste.' },
]

const air = stars.filter(p => p.point[3])
const banks = Object.keys(sideHits)
const stamp = id => d => Number(d.stamps.has(id))
function badge(id, name, clue, icon, goal = 1, value = stamp(id), unit = '') {
  const copy = area.badges[id]
  if (!goal || copy === false) return
  return { id, name: copy?.name ?? name, clue: copy?.clue ?? clue, icon: copy?.icon ?? icon, goal, value, unit }
}
const lists = ['stars', 'secrets', 'guests', 'photos', 'rides', 'pistes', 'blacks', 'lifts', 'stamps', 'bumps']
const photoTargets = Object.keys(area.photoTargets)
if (photoTargets.length) lists.push('photoTargets')

// Resorts can combine existing discoveries into local challenges. Use the
// stored sets for both progress and hints, including after a file import.
function collectionBadge([id, { name, clue, icon = 'peaks', items }]) {
  const keys = new Set()
  if (!name || !clue || !Array.isArray(items) || !items.length) throw Error('Incomplete badge ' + id)
  for (const item of items) {
    if (!lists.includes(item.set) || !item.name || !item.id) throw Error('Invalid item for ' + id)
    if (item.set === 'photoTargets' && !photoTargets.includes(item.id)) throw Error('Unknown photo target ' + item.id)
    keys.add(item.set + '/' + item.id)
  }
  if (items.length !== keys.size) throw Error('Duplicate item for ' + id)
  return badge(id, name, clue, icon, items.length, data =>
    items.reduce((n, item) => n + Number(data[item.set].has(item.id)), 0))
}

export const badges = [
  stars.length && badge('first', 'Lucky star', 'Collect your first star.', 'star', 1, d => d.stars.size),
  badge('portrait', 'Wish you were here', 'Take a selfie on the mountain.', 'camera'),
  restaurant && badge('lunch', 'À table !', 'Order lunch at ' + restaurant.name + '.', 'lunch'),
  badge('tour', 'Grand tour', 'Ride 30 m in each sector in one outing.' + tourTravel +
    (hike ? ' Teleporting, rejoining or restarting ends it.' : ' Teleporting or restarting ends it.'), 'peaks', sectors.length, d => d.tour),
  sprint && badge('sprint', 'Last lift home', 'Board ' + sprint.first.name + ' and ' + sprint.last.name + ' within ' + sprint.seconds + ' seconds.', 'clock'),
  badge('rides', 'Double threat', `Ride ${rideGoal / 1000} km each on skis and snowboard.`, 'snow', rides.length,
    d => rides.filter(ride => d.rides.has(ride)).length),
  badge('powder', 'Powder hound', 'Ride 5 km beyond the marked pistes.', 'pine', 5000, d => d.powder, 'm'),
  hike && badge(hike.badge, hike.name, 'Hike to ' + hike.summit + ' and ride down to ' + hike.destination + '.', 'boots'),
  badge('bumps', 'Side hits', 'Follow the tracks into powder. Carve back over each bump and land on the piste.', 'bank', banks.length, d => d.bumps.size),
  badge('vertical', 'Vertical madness', 'Descend 10,000 m in one outing.', 'drop', 10000, d => d.vertical, 'm'),
  stadium && badge(challenge, stadium.name, `Clear all ${gateCount} gates and cross the finish at ${stadium.name} in one descent.`, 'gates', gateCount, d => d[challenge]),
  badge('blacks', 'Black diamond', `Ride ${pisteMetres} m in one stretch on each black piste unless a shorter target is listed.`, 'diamond', counts.blacks, d => d.blacks.size),
  badge('pistes', 'Trail master', `Ride ${pisteMetres} m in one stretch on each of the ${counts.pistes} official pistes unless a shorter target is listed.`, 'pistes', counts.pistes, d => d.pistes.size),
  badge('lifts', 'Lift collector', `Board all ${counts.lifts} lifts at their stations.`, 'lift', counts.lifts, d => d.lifts.size),
  badge('postcards', 'Postcards', 'Take a photo in each sector.', 'postcard', sectors.length, d => d.photos.size),
  ...guests.map(g => badge(g.id, g.name, 'Get within 25 m. ' + g.hint, g.id, 1, d => Number(d.guests.has(g.id)))),
  badge('friends', 'Full house', 'Meet all four special riders.', 'people', guests.length, d => d.guests.size),
  badge('snap', 'Paparazzi', 'Photograph a special rider from within 35 m.', 'focus'),
  ...places.map(p => badge(p.sector, p.spot, p.clue, p.model, 1, d => Number(d.secrets.has(p.sector)))),
  badge('hideouts', 'Secret society', 'Find all the hidden places.', 'compass', places.length, d => d.secrets.size),
  badge('air', 'Shooting stars', 'Jump through all the blue stars.', 'jump', air.length,
    d => air.filter(p => d.stars.has(p.id)).length),
  stars.length > 25 && badge('quarter', 'Stargazer', 'Collect 25 stars across the valley.', 'moon', 25, d => d.stars.size),
  badge('constellation', 'Constellation', `Find all ${stars.length} stars.`, 'sky', stars.length, d => d.stars.size),
  ...Object.entries(area.badges).filter(([, b]) => b.items).map(collectionBadge),
].filter(Boolean)
if (new Set(badges.map(b => b.id)).size !== badges.length) throw Error('Duplicate badge ID')

const highScores = { ...(stadium && { [challenge]: gateCount }), tour: sectors.length, powder: 5000, vertical: 10000 }
const known = {
  stars: stars.map(p => p.id), secrets: places.map(p => p.sector), photos: sectors, photoTargets,
  // Keep old mileage and stamps readable in v1 backups. Only the two playable rides count.
  rides: [...rides, ...(area.retiredRides ?? [])],
  guests: guests.map(g => g.id), stamps: badges.map(b => b.id), bumps: banks,
}

// A large area may have more than a hundred pistes or stars. Preserve
// the previous per-list allowance when opening older books.
export const listLimit = Math.max(100, counts.pistes, counts.lifts, stars.length, badges.length, photoTargets.length)

// Only persist a bounded set of discoveries and personal bests. No rider,
// simulation clock, position or multiplayer checkpoint goes into storage.
export function passport({ saved, changed = () => {}, notify = () => {} } = {}) {
  const data = Object.fromEntries(Object.keys(highScores).map(key => [key, 0]))
  data.rideMetres = Object.fromEntries(rides.map(ride => [ride, 0]))
  for (const key of lists) data[key] = new Set()
  const earned = new Set()
  let session, countdown
  function jumpCue(metres) {
    if (metres === countdown) return
    countdown = metres
    notify({ type: 'jump', metres })
  }
  function merge(raw) {
    let source
    try { source = JSON.parse(raw) } catch { return }
    if (!source || typeof source !== 'object') return
    for (const key of lists) if (Array.isArray(source[key])) {
      for (const id of source[key].slice(0, listLimit)) {
        if (typeof id === 'string' && (known[key]?.includes(id) ?? /^[a-z][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/.test(id))) data[key].add(id)
      }
    }
    for (const [key, limit] of Object.entries(highScores)) {
      if (Number.isFinite(source[key])) data[key] = Math.max(data[key], Math.min(source[key], limit))
    }
    // Older passports only stored completed ride IDs. Keep those stamps
    // without assigning a distance to rides we never measured.
    for (const ride of known.rides) {
      const metres = source.rideMetres?.[ride]
      if (!Number.isFinite(metres)) continue
      data.rideMetres[ride] = Math.max(data.rideMetres[ride] ?? 0, Math.min(metres, rideGoal))
      if (data.rideMetres[ride] === rideGoal) data.rides.add(ride)
    }
    evaluate(false)
  }
  merge(saved)
  function save() {
    return JSON.stringify(data, (_, v) => v instanceof Set ? [...v] : v)
  }
  function evaluate(announce = true) {
    for (const b of badges) if (!earned.has(b.id) && b.value(data) >= b.goal) {
      earned.add(b.id)
      if (announce) notify({ type: 'badge', ...b })
    }
    if (announce) changed()
  }
  function add(key, id) {
    const set = data[key]
    if (set.has(id)) return
    set.add(id)
    evaluate()
  }
  function sector(r) {
    const { network } = r.course
    if (network.hike?.position(r)) return network.hike.id.split('/')[0]
    const here = network.edges.get(r.line)?.sector
    if (network.catalog.sectors[here]) return here
    if (area.sectorByEdge?.[r.line]) return area.sectorByEdge[r.line]
    if (here === 'hub' && area.hubSector) return area.hubSector
    if (session?.r === r && session.sector) return session.sector
    const exit = network.edges.get(r.exit)
    return exit?.sign ? exit.sector : exit?.id.split('/')[0]
  }
  function shoot(area, selfie, guest, targets = []) {
    if (known.photos.includes(area)) add('photos', area)
    if (selfie) add('stamps', 'portrait')
    if (guest) add('stamps', 'snap')
    for (const id of targets) if (photoTargets.includes(id)) add('photoTargets', id)
  }

  function track(r) {
    if (!r.course.network || r.dining) return
    const { network } = r.course, log = logFor(r)
    if (session?.r !== r) {
      jumpCue()
      session = {
        r, leg: 0, boardings: 0, distance: 0, pistes: 0, bumps: 0, tour: new Set(),
        trail: treasures(network), deadline: 0, sector: sector(r),
      }
    }
    const day = session
    // Replayed inputs must never count twice. A lift or hike keeps the tour alive.
    // A recovery or a map jump starts a new tour at the destination.
    if (r.leg < day.leg || r.travelled < day.distance) return
    const moved = r.travelled - day.distance
    day.distance = r.travelled
    const warp = r.leg !== day.leg
    if (warp) {
      jumpCue()
      if (log.boardings - day.boardings === r.leg - day.leg) {
        const id = log.lastLift
        add('lifts', id)
        if (sprint && id === sprint.first.id) day.deadline = r.time + sprint.seconds
        if (sprint && id === sprint.last.id && day.deadline >= r.time) {
          add('stamps', 'sprint')
          day.deadline = 0
        }
      } else if (log.lastHike !== r.leg || r.leg !== day.leg + 1) {
        day.tour.clear()
        day.deadline = 0
      }
      day.leg = r.leg
      day.boardings = log.boardings
    }
    if (warp || day.line !== r.line) {
      day.training = stadium && r.line === stadium.edge ? gateRun(r) : null
      day.line = r.line
      day.sector = sector(r)
    }
    if (log.bumps.size !== day.bumps) {
      day.bumps = log.bumps.size
      for (const id of log.bumps) if (!data.bumps.has(id)) {
        add('bumps', id)
        if (data.bumps.size < banks.length) {
          notify({ type: 'bump', name: network.pistes[id].name, count: data.bumps.size, total: banks.length })
        }
      }
    }
    if (!moved) return
    // Rejoining the powder tracks keeps the summit exit. Taking a lift
    // or teleporting to a piste replaces it.
    if (hike && log.piste === hike.finish && log.lastHike && r.exit === network.hike?.id && !r.air) {
      add('stamps', hike.badge)
    }
    if (day.training) {
      const hits = day.training.update()
      if (hits != null) {
        if (hits < gateCount || data[challenge] === gateCount) notify({ type: challenge, count: hits, total: gateCount })
        if (hits > data[challenge]) {
          data[challenge] = hits
          evaluate()
        }
      }
    }
    const before = data.rideMetres[r.ride]
    if (before < rideGoal && !data.rides.has(r.ride)) {
      const metres = Math.min(rideGoal, before + moved)
      data.rideMetres[r.ride] = metres
      if (metres === rideGoal) add('rides', r.ride)
      else if (Math.floor(before / 50) !== Math.floor(metres / 50)) changed()
    }
    if (log.pistes.size !== day.pistes) {
      day.pistes = log.pistes.size
      for (const id of log.pistes) {
        const piste = network.catalog.pistes[id]
        if (!piste) continue
        add('pistes', id)
        if (piste.colour === 'black') add('blacks', id)
      }
    }
    if (log.length >= 30 && log.piste && day.tour.size < sectors.length && known.photos.includes(day.sector)) {
      day.tour.add(day.sector)
      if (data.tour < day.tour.size) {
        data.tour = day.tour.size
        evaluate()
      }
    }
    if (log.vertical > data.vertical && data.vertical < 10000) {
      const was = data.vertical
      data.vertical = Math.min(10000, Math.floor(log.vertical))
      if (Math.floor(data.vertical / 100) !== Math.floor(was / 100)) evaluate()
    }
    if (!r.label && !r.air && !warp && data.powder < 5000 && r.course.depth(r.x, r.s) > 0.75) {
      const was = data.powder
      data.powder = Math.min(5000, was + moved)
      if (Math.floor(data.powder / 50) !== Math.floor(was / 50)) evaluate()
    }
    if (warp) return
    let cue
    for (const p of day.trail.near(r.x, r.s)) {
      const set = p.secret ? 'secrets' : 'stars'
      if (data[set].has(p.id)) continue
      const dx = p.x - r.x, ds = p.s - r.s, d2 = dx * dx + ds * ds
      if (p.jump && d2 < 36 ** 2 && !r.air) {
        // The skier can mask a star directly ahead. Allow for a key tap
        // and roughly half a second of flight, even on a fast descent.
        const sin = Math.sin(r.heading), cos = Math.cos(r.heading)
        const ahead = dx * sin + ds * cos
        const toJump = Math.max(0, Math.round(ahead - r.speed * 0.68))
        if (ahead > 0 && Math.abs(dx * cos - ds * sin) <= 3.6 + toJump * 0.35) cue = toJump
      }
      if (d2 > (p.secret ? 12 : 3.6) ** 2 || (p.jump && !r.air)) continue
      if (!p.secret) notify({ type: 'star', jump: p.jump, count: data.stars.size + 1 })
      add(set, p.id)
    }
    jumpCue(cue)
  }
  return {
    data, track, shoot, sector, save, merge, earned: id => earned.has(id),
    lunch: () => add('stamps', 'lunch'),
    meet: id => add('guests', id),
    get outing() { return session },
  }
}
