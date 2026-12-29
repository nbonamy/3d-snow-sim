# Resort contract

## Entry points

Supply two one-line HTML files in the resort root.

| File | Contents |
| --- | --- |
| `index.html` | `<!-- snow-sim:game -->` |
| `passport/index.html` | `<!-- snow-sim:backup -->` |

Use the same area data for both pages. This example keeps the sector meshes out of the backup bundle.

```js
// vite.config.js
import { snowEngine } from '@nbonamy/3d-engine-snow/vite.js'
import { snowSim } from '@nbonamy/3d-snow-sim/vite.js'
import area from './src/area.js'

export default { plugins: [snowEngine(), snowSim(area)] }
```

```js
// src/game.js
import { startGame } from '@nbonamy/3d-snow-sim/game.js'
import area from './area.js'
import { decorations } from './models.js'

startGame({ ...area, decorations })
```

```js
// passport/main.js
import { openBackup } from '@nbonamy/3d-snow-sim/passport.js'
import area from '../src/area.js'

openBackup(area)
```

For Node tools, make an ESM setup module that calls `configureResort(area)` from `@nbonamy/3d-snow-sim`. Import that module **before** any modules that read resort data. Each page or Node module graph has a single resort. The two browser entry functions do their own registration.

## Area

See [the two-sector example](../tests/mountain.js) and [input validation](../src/config.js).

| Field | Value |
| --- | --- |
| `id` | Permanent lowercase slug. Scopes local progress, exports, preferences, room endpoints and analytics. |
| `data` | Directory below `public/`. Defaults to `id`. |
| `name`, `country`, `welcome` | Player-facing copy. Supply local credits and `public/peak.svg`. |
| `sectors` | Object mapping stable IDs to display names. Use lowercase ASCII letters, numbers and hyphens, beginning with a letter. Reserve `hub` for shared junctions. |
| `counts` | Official totals for `pistes`, `blacks` and `lifts`. Exclude map extras and fragments. Check against the catalog during the host's build. |
| `starts` | Array of `{id, name, resort, departure, lift, type, piste, altitude, at}`. Use the sector name for `resort` and the downhill edge ID for `departure`. Omit `lift` and `type` for a start without a lift. `at` is the map position in ten-thousandths. |
| `defaultStart`, `links` | Start ID and optional query flag to start ID mapping. `?start=ID` also works. |
| `project(e,n,z)`, `texture` | Function returning normalized map coordinates from east, north and elevation. Use one projection for all lines and pins. Landscape texture URL from `new URL('./relief.webp', import.meta.url).href`. |
| `villages`, `prominent` | Optional map labels as `[name,u,v]` and priority start or lift IDs. |
| `peaks` | Optional surveyed points with `name`, `at` and `altitude`. |
| `installations` | Key `fixed` and `detachable` by lift name with an integer from 1 to 8 seats. Use `cabins` by name for blue, red, green, white, graphite or egg. Full names take priority over short names that omit a prefix such as `TSD8` or `TCD10`. The default chair is a detachable six-seater and the default gondola is blue. `custom` lists IDs whose station models are supplied by the resort. |
| `decorations` | Builders keyed by sector, called with `(builder, site, sign, night, localGround)`. Local +Z faces the front of a site. |
| `tour` | Optional classic course keyed by its ID, with terrain URL, texture URL, finish, signs, park and course settings. Set `public/setup/<id>.webp` and the matching overview line. Without a course the picker shows Explore alone. |

## Offline mountain

All horizontal coordinates are metres east and north from one survey origin. Elevations are metres. World Z is negative north. All sectors use one grid. The [loader](../src/explore/index.js) reads these files under `public/<data>/`.

- `catalog.json` lists `sectors`, `pistes`, optional `mapPistes` and `lifts`. A piste has a name and a colour. A lift has a name and a `source` key into the survey. Keep piste and lift IDs independent.
- `survey.json` contains `lines` and `lifts` keyed by source. Each has `points`. Lift points run from load to unload and include the lift `type`. Supported types are in [lift-signs.js](../src/explore/lift-signs.js).
- `foundation.json` owns shared nodes and links. `sectors/<id>/network.json` contains local `nodes`, `edges` and `lifts`. A node maps an ID to `[east,north]` or `[lineKey,index]`. An edge has `{id, from, to, width, piste, path}`. Use `piste: null` for an unmarked link. Width is the full width in metres. Paths accept intermediate coordinates and inclusive survey slices `[key,first,last]`. Lifts have `{id, from, to, exit}` where the exit edge begins at the top node. Validate exits, transfer nodes and queues with [buildNetwork](../src/explore/graph.js).
- `sectors/<id>/scenery.json` supplies `landmarks`, `features` and `villages`. Use an empty object for a sector without scenery. A custom feature has a model and a position `at`. Add `front` in degrees, `clearance` in metres and `distant: true` for a compact permanent skyline model.
- `terrain.bin` uses [the compressed terrain format](../src/tour/course.js). The [fixture writer](../tests/mountain.js) demonstrates little-endian tile headers, row deltas, signed cover and gzip. `valley-floor.bin` is a gzipped list of [street and stream tiles](../src/explore/landscape.js). An empty gzip payload works. `valley.json` contains building footprints and can be an empty array.
- `overview.json` has `pistes` as `[id,colour,points]` and `lifts` as `[id,points]`. Map coordinates range from 0 to 10,000. Include the optional classic route under its course ID. Pair with `panorama.webp`, `welcome.webp`, `larches.webp` and `credits.html`. The texture atlas, photos and direction signs never set the live piste name.

## Adventures and saves

By default the Passport counts skis and snowboard at 5 km each, a continuous 100 m per piste, sectors in one outing, lift boardings and one photo in each sector. Official counts, equipped activities and placements determine which cards appear.

Use `badges` to override a card’s name, clue or icon. An entry with `items` defines an additional card using saved progress. The simulator derives the total and generates the list of missing items. No new save schema is needed.

```js
badges: {
  ridge: {
    name: 'Ridge explorer', clue: 'Ride the chair and photograph the upper sector.', icon: 'peaks',
    items: [
      { set: 'lifts', id: 'upper/chair', name: 'Ridge chair' },
      { set: 'photos', id: 'upper', name: 'Upper', detail: 'Take a photo' },
    ],
  },
}
```

- Stable progress sets include `pistes`, `blacks`, `lifts`, `photos`, `rides`, `stars`, `guests`, `secrets`, `bumps` and `stamps`. A combination is evaluated from the matching set and ID. Use a unique lowercase badge ID. The [Passport tests](../tests/passport.test.js) cover reloads and import.
- `trails` maps sector IDs to `[edge, metres, offset, jump]` entries. Prefix local edge names automatically or supply a full edge ID. One star per edge. Positive offsets are skier’s right. `places` holds at most one secret per sector with `sector`, `name`, `spot`, `point`, `clue` and a model key from [hideouts.js](../src/explore/adventure/hideouts.js). `hints` maps each full star edge and secret sector ID to `[pisteName, roundedAltitude]`.
- `sideHits` supplies `{edge, at, side, altitude}` per piste. `stadium` supplies `{id, name, edge, poles, gates}`. Gates are distance and signed offset pairs. `sprint` specifies `first` and `last` lift hints, `seconds` and a destination label.
- A `hike` links a `pass` node to a named `summit` in `peaks`. The walkers use optional `approaches` and a common `crest` relative to the pass, plus `top` relative to the summit. The descent runs through absolute `bowl` coordinates to the start of `returnEdge`. Set `home` to a lift ID, `finish` to a piste ID and `badge` to a unique challenge ID. See [the working example](../tests/mountain.js), [route](../src/explore/hike.js) and [walkers](../src/explore/hikers.js).
- For lunch, supply a `restaurant` with a name, location, exit edge and one to six `dishes`. Give the entrance node an incoming ski edge. Add `ardoise.webp` for the menu board and `plates.webp` for a 2 by 3 sheet of dishes in menu order, under the resort’s public data directory. Supply a `tableView(course, camera)` builder in the game entry. Omit activities without local evidence.
- Keep stored IDs stable and list old ride keys in `retiredRides` for a lossless backup. Only the two playable rides count toward the ride badge. The backup format includes the resort ID and rejects files from another area.
- Vite serves local rooms. A static copy also supports two tabs through a SharedWorker. Never assign a second resort the same ID or API namespace. Stub analytics in browser tests and leave production infrastructure out of the repository.
