import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { localRooms } from './rooms.js'

const text = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

// Hosts keep their own Vite root, branding, artwork and entry modules.
// The HTML is ready before Vite resolves assets and inserts hashed scripts.
export function snowSim(area) {
  const { name, restaurant, data = area.id } = area
  const course = Object.values(area.tour ?? {})[0]
  const stars = Object.values(area.trails ?? {}).reduce((n, points) => n + points.length, 0)
  const lifts = area.counts?.lifts !== 0
  const actions = lifts
    ? ['Lift', area.hike && 'hike', restaurant && 'lunch'].filter(Boolean).join(' / ')
    : restaurant ? 'Lunch' : ''
  const destinations = restaurant ? 'a piste or ' + text(restaurant.name) : 'a piste'
  const fields = {
    name: text(name), data: text(data), course: text(course?.name ?? name),
    welcome: text(area.welcome ?? 'Choose a starting point on the map and enjoy the ride!'),
    quest: stars ? 'hunt for ' + stars + '&nbsp;stars, spot the Yeti and ' : '',
    restaurant: text(restaurant?.name ?? ''),
    destinations: lifts ? (restaurant ? 'a lift top, ' : 'a lift top or ') + destinations : destinations,
    explore: lifts ? 'Pistes &amp; lifts' : 'Pistes',
    actions, noActions: actions ? '' : ' hidden', noLifts: lifts ? '' : ' hidden',
    noLunch: restaurant ? '' : ' hidden', noCourse: course ? '' : ' hidden',
    menu: (restaurant?.links ?? []).map(([label, url]) => {
      if (new URL(url).protocol !== 'https:') throw Error('Menu links must use HTTPS')
      return '<a href="' + text(url) + '" target="_blank" rel="noopener noreferrer">' + text(label) + ' ↗</a>'
    }).join('\n        '),
  }
  return [localRooms(area.id), {
    name: '@nbonamy/3d-snow-sim',
    config() {
      return {
        build: {
          rolldownOptions: {
            input: { index: 'index.html', backup: 'passport/index.html' },
            // The sector models and WebGPU backend both use Three. Give it
            // one shared chunk so the backend never preloads the game entry.
            output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[/\\]three[/\\]/ }] } },
          },
        },
        resolve: { dedupe: ['@nbonamy/3d-engine-snow'] },
        optimizeDeps: { exclude: ['@nbonamy/3d-snow-sim'] },
        server: { fs: { allow: ['.', fileURLToPath(new URL('.', import.meta.url))] } },
      }
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const match = html.trim().match(/^<!-- snow-sim:(game|backup) -->$/)
        if (!match) return html
        const page = match[1] === 'game' ? 'index' : 'backup'
        return readFileSync(new URL('./templates/' + page + '.html', import.meta.url), 'utf8')
          .replace(/{{(\w+)}}/g, (_, key) => {
            if (!Object.hasOwn(fields, key)) throw Error('Unknown template field ' + key)
            return fields[key]
          })
      },
    },
  }]
}
