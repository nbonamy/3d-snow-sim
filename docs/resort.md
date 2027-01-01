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
| `peaks` | Optional summits with `name`, `at: [east, north]` in metres and the published `altitude` in metres. In clear daylight, **V** places pins on the rendered terrain and shows each visible summit’s published elevation. **F** keeps the same framing in Photo mode. |
| `installations` | Key `fixed` and `detachable` by lift name with an integer from 1 to 8 seats. Use `cabins` by name for blue, red, green, white, graphite or egg. Full names take priority over short names that omit a prefix such as `TSD8` or `TCD10`. The default chair is a detachable six-seater and the default gondola is blue. `custom` lists IDs whose station models are supplied by the resort. [`singleTrams`](#valley-access) lists cable car IDs with one cabin per line. |
| `decorations` | Builders keyed by sector, called with `(builder, site, sign, night, localGround)`. Local +Z faces the front of a site. |
| `tour` | Optional classic course keyed by its ID, with terrain URL, texture URL, finish, signs, park and course settings. Set `public/setup/<id>.webp` and the matching overview line. Without a course the picker shows Explore alone. |

## Offline mountain

All horizontal coordinates are metres east and north from one survey origin. Elevations are metres. World Z is negative north. All sectors use one grid. The [loader](../src/explore/index.js) reads these files under `public/<data>/`.

- `catalog.json` lists `sectors`, `pistes`, optional `mapPistes` and `lifts`. A piste has a name and a colour. For a short run, set `visitMetres` on its catalog entry to a positive distance up to 100. The default is 100 m. A lift has a name and a `source` key into the survey. Keep piste and lift IDs independent.
- `survey.json` contains `lines` and `lifts` keyed by source. Each has `points`. Lift points run from load to unload and include the lift `type`. Supported types are in [lift-signs.js](../src/explore/lift-signs.js).
- `foundation.json` owns shared nodes and links. `sectors/<id>/network.json` contains local `nodes`, `edges` and `lifts`. A node maps an ID to `[east,north]` or `[lineKey,index]`. An edge has `{id, from, to, width, piste, path}`. Use `piste: null` for an unmarked link. Width is the full width in metres. Paths accept intermediate coordinates and inclusive survey slices `[key,first,last]`. Lifts have `{id, from, to, exit}` where the exit edge begins at the top node. Validate exits, transfer nodes and queues with [buildNetwork](../src/explore/graph.js).
- `sectors/<id>/scenery.json` supplies `landmarks`, `features` and `villages`. Use an empty object for a sector without scenery. A custom feature has a model and a position `at`. Add `front` in degrees, `clearance` in metres and `distant: true` for a compact permanent skyline model.
- `terrain.bin` uses [the compressed terrain format](../src/tour/course.js). The [fixture writer](../tests/mountain.js) demonstrates little-endian tile headers, row deltas, signed cover and gzip. `valley-floor.bin` is a gzipped list of [street and stream tiles](../src/explore/landscape.js). An empty gzip payload works. `valley.json` contains building footprints and can be an empty array.
- `overview.json` has `pistes` as `[id,colour,points]` and `lifts` as `[id,points]`. Map coordinates range from 0 to 10,000. Include the optional classic route under its course ID. Pair with `panorama.webp`, `welcome.webp`, `larches.webp` and `credits.html`. The texture atlas, photos and direction signs never set the live piste name.

Explore fits the signs on one 4096 × 4096 texture. It pairs circular piste markers and increases the grid density only when the current grid fills up. Valley façades retain the bottom 5% of the texture. For a coverage test, import `signAtlas` from `@nbonamy/3d-snow-sim/tour/signs.js` after configuring the resort. `signAtlas(course)` returns a `labels` map keyed by sign ID, the texture `size` in pixels, the occupied `slots`, and the available `columns` and `rows` above the façades.

For placement checks, `network.onPiste(e, n, inset = 0)` tests every nearby piste and unmarked link, including both legs of a hairpin. The inset reduces each side's width in metres. Explore allows 1 m at the shoulder for marker poles and keeps them 4 m from the optional hike descent. A piste disc uses the right pole when the left is blocked.

## Valley access

Keep one lift ID, survey line, overview line and network entry for the whole service. Use `returnExit` to enable downhill boarding at the upper station. Use `stops` to let a skier board partway up the line. Both options are independent.

```js
{
  id: 'upper/rail', from: 'hub/base', to: 'upper/top',
  exit: 'upper/descent', returnExit: 'lower/link',
  stops: ['upper/middle'],
}
```

The uphill exit starts at `to`. The return exit starts at `from`. Intermediate stops are node IDs along the survey and take riders to the uphill exit. The downhill trip goes directly to the return exit. Place each boarding node within 26 m of its station or, for a stop, of the interior of the survey line. Supply a skiable approach to each queue.

The map has one list entry with a pin for each queue. Lift-top teleports still go to the uphill exit. Each boarding counts for the day and the Passport credits the lift once. `network.lifts` holds the inventory. `network.queues` and `network.boarding(e, n, preferredId)` expose the directed trips with the same lift number.

In multiplayer, use the same resort build for both riders. Both peers need the extended lift numbers to board services numbered 64 and above.

Use survey type `funicular` for a railway. Snow Sim supplies the sign, map label and boarding action. Provide the track, vehicles and stations as resort scenery features with `decorations` builders. A gondola with `returnExit` keeps its ordinary cable and cabin models.

For a `cable_car` with its own single span, list the lift ID in `installations.singleTrams`. One cabin shuttles on the centreline between the first and last survey points with no intermediate pylons. For two separately listed services, survey each axis in its boarding direction so the cabins travel in opposition. Add the same IDs to `installations.custom` to supply your own terminals. Other cable cars keep their twin cabins.

## Ambient skiers

Pass an optional `encounters` array to `startGame` to choreograph a skier on an Explore edge. Keep the frames in the resort's game entry, alongside its model builders.

```js
startGame({
  ...area,
  encounters: [{
    edge: 'upper/descent', trigger: 40, outfit: 'navy',
    approachSpeed: 20, approachLimitToRider: true,
    approachLead: [{ speed: 10, metres: 20 }, { speed: 20, metres: 25 }],
    approach: [
      { from: 5, at: 30, offset: 2, yaw: 8, roll: 5 },
      { from: 22, at: 47, offset: 4, yaw: -6, tuck: 0.3 },
    ],
    powder: 1.15, powderScale: 3.5, powderDuration: 0.9,
    frames: [
      { t: 0, at: 65, offset: 3 },
      { t: 0.7, at: 71, offset: 3, leftReach: 1, rightReach: 1 },
      { t: 1.15, at: 74, offset: 3, sit: 0.8, tuck: 1, roll: 66 },
      { t: 1.6, at: 76, offset: 3, sit: 1, feetUp: 0.85, yaw: 80, pitch: -40 },
      { t: 2.4, at: 78, offset: 4, sit: 1, yaw: 135 },
    ],
    skis: {
      release: 1.05,
      left: [{ t: 2.5, at: 81, offset: -2, yaw: -36 }],
      right: [{ t: 2.2, at: 79, offset: 7, yaw: 28 }],
    },
  }],
})
```

Use one encounter per edge. Measure `trigger` and each `at` in metres from the start of that edge. Choose a trigger uphill of the action. Starting beyond it skips the scene. The local ride clock pauses with play. The skier holds the final pose and can play again after a lift, restart or teleport.

Use the optional `approach` to let the player follow the skier. Each key uses `from` for the player's distance along the edge and `at` for the skier's distance. Supply at least one key with increasing `from` values strictly below the trigger. The simulator adds the first timed pose at the trigger as the endpoint. Approach keys take the same pose controls as timed frames.

- By default the skier follows the player's downhill progress from the first `from` until the player reaches `trigger`. Without an approach the skier waits in the opening pose.
- Set `approachSpeed` to a positive speed in m/s for an independent approach. The first downhill sample between the first `from` and `trigger`, including a mid-run map start, selects the opening pose by interpolating `from` to `at`. The skier then travels the offset path on the ride clock. Speed includes turns and lateral motion in horizontal metres, like the player's speedometer. Overtaking or reversing never moves the skier back.
- With `approachLimitToRider: true`, the skier travels at the slower of `approachSpeed` and the rider's current speed, stopping with the rider. The timed frames start when the skier reaches the first timed pose. Put the entire run-in in `approach` to keep the cap until the slip. Braking after the slip leaves the timed action unchanged. A late rider can still catch up to the held finish.
- With `approachSpeed`, optional `approachLead` chooses the opening gap once using entry speed. Supply increasing speeds in m/s and nonnegative gaps in metres along the edge. Gaps interpolate linearly and hold at the two ends of the speed range. The skier starts at the player's distance plus the gap, clamped to the first and last approach positions. For this option increase `at` strictly through `frames[0]`.

Supply at least two frames with increasing times `t` in seconds starting at zero. Values interpolate linearly along the surveyed bends. Each omitted control defaults to zero on that frame.

- `offset` is metres to the right of the downhill path. Use negative values for the left.
- `yaw`, `pitch` and `roll` are degrees clockwise from the path, forward and to the right respectively. Angles are continuous, so use 360 for a complete turn.
- `height` adds nonnegative vertical clearance above the local snow. `tuck` folds the arms and legs from 0 to 1.
- `leftReach` and `rightReach` extend each leg sideways from 0 to 1. Set both to 1 for a low split. Reduce reach and increase `tuck` to fold the knees.
- `sit` moves the boots forward and raises the torso into a seated slide. `feetUp` lifts the boots. Both range from 0 to 1. End with just `sit: 1` for legs out and head up.

Choose `outfit` from `'coral'` (default) or `'navy'`. Set `powder` to the impact time in seconds from the first timed pose. Optional `powderScale` defaults to 1 and accepts values above 0 through 4. For a taller plume, set `powderScale: 3.5` and `powderDuration: 0.9`. This emits snow along the slide for 0.9 seconds. Each cloud rises and fades where it was kicked up, lingering up to another 1.2 seconds. Omit `powderDuration` or set it to zero for a single burst. Both use at most 36 sprites. Photo mode freezes the plume in the viewfinder and saved shot while filtering ordinary spray and weather.

Omit `skis` to keep both skis attached. To release them, supply `release` in seconds and a `left` and `right` path. Each starts at its own binding automatically. Supply at least one key per path with `t` and `at`, plus optional `offset` and `yaw`. Use the same edge coordinates and clock as the body frames. Times must increase strictly from the release instant. Each ski follows the snow and holds its final key independently.

The skier uses one ordinary crowd slot with skis and poles. Keep the opening gap inside the 102 m viewing range for a paced skier, including in basic mode. Each rider sees a local performance. Following the skier gives no score or Passport credit.

## Photo collections

Define `photoTargets` and the badge in the area shared by the game and backup pages. The encounter frames can stay in the game entry. Use stable target IDs for saved progress and put each missing-item hint in `detail`.

```js
photoTargets: {
  marker: { at: [-4, -280], height: 0.45 },
  slide: { encounter: 'upper/descent', from: 1.1 },
},
badges: {
  album: {
    name: 'Two frames', clue: 'Photograph the marker and the seated skier.', icon: 'prints',
    items: [
      { set: 'photoTargets', id: 'marker', name: 'Marker', detail: 'Find the low marker.' },
      { set: 'photoTargets', id: 'slide', name: 'Skier', detail: 'After the turn.' },
    ],
  },
},
```

- A fixed target uses `at: [east, north]` and `height` in metres above the snow (default 0.3). Aim near the visible surface. The sightline allows the last 35 cm for the subject's own mesh.
- A moving target uses the encounter's edge ID. `from` is the first eligible second of the timed frames (default 0), inclusive through the held final pose. The camera checks the rendered torso. The approach, waiting pose and culled skiers give no credit.
- Either lens can capture a subject in frame within 35 m of the rider. Snow and intervening scenery block the shot. Each successful shutter capture credits all eligible subjects in that frame. These IDs are independent of sector photos and special riders and travel with Passport backups.

## Adventures and saves

By default the Passport counts skis and snowboard at 5 km each, a continuous 100 m per piste, sectors in one outing, lift boardings and one photo in each sector. The remaining piste lists show any shorter `visitMetres` targets. The sector challenge always requires 30 m. Official counts, equipped activities and placements determine which cards appear.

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

- Stable progress sets include `pistes`, `blacks`, `lifts`, `photos`, `photoTargets`, `rides`, `stars`, `guests`, `secrets`, `bumps` and `stamps`. A combination is evaluated from the matching set and ID. Use a unique lowercase badge ID. The [Passport tests](../tests/passport.test.js) cover reloads and import.
- `trails` maps sector IDs to `[edge, metres, offset, jump]` entries. Prefix local edge names automatically or supply a full edge ID. One star per edge. Positive offsets are skier’s right. `places` holds at most one secret per sector with `sector`, `name`, `spot`, `point`, `clue` and a model key from [hideouts.js](../src/explore/adventure/hideouts.js). `hints` maps each full star edge and secret sector ID to `[pisteName, roundedAltitude]`.
- `sideHits` supplies `{edge, at, side, altitude}` per piste. `sprint` specifies `first` and `last` lift hints, `seconds` and a destination label.
- A `hike` links a `pass` node to a named `summit` in `peaks`. The walkers use optional `approaches` and a common `crest` relative to the pass, plus `top` relative to the summit. The descent runs through absolute `bowl` coordinates to the start of `returnEdge`. Set `home` to a lift ID, `finish` to a piste ID and `badge` to a unique challenge ID. See [the working example](../tests/mountain.js), [route](../src/explore/hike.js) and [walkers](../src/explore/hikers.js).
- For lunch, supply a `restaurant` with a name, location, exit edge and one to six `dishes`. Give the entrance node an incoming ski edge. Add `ardoise.webp` for the menu board and `plates.webp` for a 2 by 3 sheet of dishes in menu order, under the resort’s public data directory. Supply a `tableView(course, camera)` builder in the game entry. Omit activities without local evidence.
- Keep stored IDs stable and list old ride keys in `retiredRides` for a lossless backup. Only the two playable rides count toward the ride badge. The backup format includes the resort ID and rejects files from another area.
- Vite serves local rooms. A static copy also supports two tabs through a SharedWorker. Never assign a second resort the same ID or API namespace. Stub analytics in browser tests and leave production infrastructure out of the repository.

## Explore slaloms

Mark each training piste with `training: true` in the catalog. Keep an existing `stadium` and list additional scored courses in `stadiums`, or supply just the array. Include the same definitions in the game and backup pages.

```js
stadium: {
  id: 'ridge', name: 'Ridge', edge: 'upper/ridge',
  gates: [[30, -2], [80, 3]],
  poles: ['upper/practice'],
  practice: {
    'upper/first': [[20, 2], [70, -3]],
    'upper/last': [[25, -2], [73, 3]],
  },
},
stadiums: [{
  id: 'glade', name: 'Glade', edge: 'upper/glade',
  gates: [[30, 2], [60, -3], [95, 2]], finish: 124,
}],
```

Each scored course needs a unique edge and a stable lowercase ID. The ID names its badge and its best gate count in Passport. Override the card with `badges[id]`. Crossing the finish records the best single descent. Earning the badge requires every gate and the finish in that descent. After `configureResort`, `resort.gateChallenges` lists all scored courses, starting with `stadium` when supplied.

Each pair is `[metresAlongEdge, insidePoleOffset]`. Use increasing distances and nonzero offsets, negative to the skier’s left and positive to the right. The other post sits 7 m farther out. Set `finish` in metres from the start of the edge, after the last gate. By default the finish sits 47 m before the end of the piste, or 24 m before the edge ends if the piste continues. Check both posts of each gate and the finish with [trainingLines](../src/explore/stadium.js). A scored layout that overlaps another edge at a post raises an error.

For unscored training, `practice` maps edge IDs to the same gate pairs. An empty array leaves that edge free of gates. Unlisted edges keep automatic gates. Only the last edge of a practice piste gets a finish. List **piste IDs** in `poles` to use single poles and an inflatable finish arch.
