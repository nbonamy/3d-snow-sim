// The egg is a separate cabin model with its own panels and glass.
export const cabinPaint = {
  blue: [0.012, 0.11, 0.34, 8],
  red: [0.95, 0.026, 0.008, 8],
  green: [0.009, 0.37, 0.11, 8],
  white: [0.93, 0.98, 1.08, 23],
  graphite: [0.035, 0.051, 0.07, 8],
  egg: null,
}

export function validateInstallations({ fixed, detachable, cabins, singleTrams = [] } = {}) {
  if (!Array.isArray(singleTrams) || singleTrams.some(id => typeof id !== 'string' || !id.trim()) ||
      new Set(singleTrams).size !== singleTrams.length) throw Error('Expected distinct single tram lift IDs')
  for (const chairs of [fixed, detachable]) {
    for (const [name, seats] of Object.entries(chairs ?? {})) {
      if (!Number.isInteger(seats) || seats < 1 || seats > 8) throw Error('Invalid chair capacity for ' + name)
    }
  }
  for (const [name, colour] of Object.entries(cabins ?? {})) {
    if (typeof colour !== 'string' || !Object.hasOwn(cabinPaint, colour)) throw Error('Unknown cabin colour for ' + name + ': ' + colour)
  }
}
