import { configureResort } from '../src/config.js'

export const area = configureResort({
  id: 'snow-test', name: 'Test valley', country: 'Test',
  starts: [{ id: 'top', name: 'Summit', departure: 'north/begin' }],
  sectors: { north: 'North', south: 'South' },
  counts: { pistes: 123, blacks: 0, lifts: 3 },
  project: (x, y) => [x, y],
  badges: {
    circuit: {
      name: 'Local legend', clue: 'Ski the first piste and take a photo in the south.', icon: 'peaks',
      items: [
        { set: 'pistes', id: 'north/piste-1', name: 'First piste' },
        { set: 'photos', id: 'south', name: 'South', detail: 'Take a photo' },
      ],
    },
  },
  tour: { sprint: { id: 'sprint', finish: 1020 } },
})
