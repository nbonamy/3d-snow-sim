import { validateInstallations } from './explore/lift-specs.js'

// A game chooses one area before importing the runtime. No renderer, storage
// or network is touched when registering a resort or running a Node tool.
export let resort

export function configureResort(input) {
  if (resort) throw Error('A resort is already configured for this page')
  if (!input || !/^[a-z][a-z0-9-]*$/.test(input.id) || !input.name?.trim()) throw Error('Invalid resort identity')
  const { starts, sectors, tour = {}, defaultStart = starts?.[0]?.id } = input
  const ids = new Set(starts?.map(p => p.id))
  if (!ids.size || ids.size !== starts.length || !ids.has(defaultStart)) throw Error('Check starts and defaultStart')
  if (Object.keys(tour).some(key => ids.has(key) || key !== tour[key].id)) throw Error('Course IDs must be unique')
  if (typeof input.project !== 'function' || !Object.keys(sectors ?? {}).length) throw Error('Missing map projection or sectors')
  for (const id of Object.values(input.links ?? {})) {
    if (!ids.has(id)) throw Error('Unknown linked start ' + id)
  }
  const numbers = input.counts ?? {}
  for (const key of ['pistes', 'blacks', 'lifts']) {
    if (!Number.isInteger(numbers[key]) || numbers[key] < 0) throw Error('Invalid ' + key + ' count')
  }
  if (numbers.blacks > numbers.pistes) throw Error('More black pistes than pistes')
  validateInstallations(input.installations)
  if (input.restaurant) {
    const { dishes } = input.restaurant
    if (!Array.isArray(dishes) || !dishes.length || dishes.length > 6) throw Error('A menu needs one to six dishes')
  }
  const places = input.places ?? []
  const trails = input.trails ?? {}
  const photoTargets = input.photoTargets ?? {}
  if (typeof photoTargets !== 'object' || Array.isArray(photoTargets)) throw Error('Expected named photo targets')
  for (const [id, target] of Object.entries(photoTargets)) {
    const { at, height = 0.3, encounter, from = 0 } = target ?? {}
    const fixed = Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) &&
      Number.isFinite(height) && height >= 0 && encounter === undefined && target.from === undefined
    const moving = typeof encounter === 'string' && encounter.trim() && Number.isFinite(from) && from >= 0 &&
      at === undefined && target.height === undefined
    if (!id.trim() || !(fixed || moving)) throw Error('Invalid photo target ' + id)
  }
  for (const id of [...Object.keys(trails), ...places.map(p => p.sector)]) {
    if (!Object.hasOwn(sectors, id)) throw Error('Unknown Passport sector ' + id)
  }
  resort = Object.freeze({
    country: '', data: input.id, hints: {}, peaks: [], villages: [], prominent: [], links: {}, decorations: {},
    installations: {}, sideHits: {}, traffic: {}, liftHints: {}, badges: {}, ...input,
    tour, defaultStart, classic: Object.keys(tour)[0], places, trails, photoTargets,
  })
  return resort
}

export function startFrom(search) {
  const params = new URLSearchParams(search)
  for (const [key, id] of Object.entries(resort.links)) if (params.has(key)) return id
  const start = params.get('start')
  return resort.starts.some(s => s.id === start) ? start : resort.defaultStart
}
