# Snow Sim

A resort supplies a mountain and its challenges. Snow Sim turns them into a ski game with a starting map, connected runs, lifts, navigation, a crowd, Passport, Photo mode and two-player rooms. Players can ride skis or a snowboard. A resort with a timed course also gets Freeride, Race, Freestyle, records and ghost replays.

## Run the independent test mountain

Use Node.js 22.12 or newer and Playwright's browser binaries.

```sh
npm ci
npm test
npm run smoke
npm run smoke -- --webkit
```

To test a sibling Snow Engine checkout, run `npm install --no-save --no-install-links @nbonamy/3d-engine-snow@file:../3d-engine-snow` after `npm ci`. The next `npm ci` restores the pinned engine.

The [two-sector fixture](tests/mountain.js) runs with pistes alone, lifts, optional activities, a two-way funicular and a photo challenge with an animated skier. The browser checks exercise the mountain panorama, Photo mode, Passport and backup pages with local assets and an analytics stub.

## Build a resort

Install the peers in [package.json](package.json) in your resort. Use the full Git revisions listed in `devDependencies` for `@nbonamy/3d` and `@nbonamy/3d-engine-snow`. Pin Snow Sim to a [commit on main](https://github.com/nbonamy/3d-snow-sim/commits/main/) and commit the resulting lockfile.

```sh
npm install 'git+https://github.com/nbonamy/3d-snow-sim.git#<full-commit-sha>'
```

For local development, place the checkouts next to each other and use `"@nbonamy/3d-snow-sim": "file:../3d-snow-sim"` with `install-links=true` in the resort's `.npmrc`. Refresh the resort's lockfile when switching sources. Run `npm ci` in the resort to pack the latest local simulator changes.

- [Resort contract](docs/resort.md) covers the pages, terrain, network, activities, badges and storage.
- [Ownership](AGENTS.md) lists the boundaries with the resort, snow engine and renderer.
- [Runtime entry](src/game.js) and [backup entry](src/passport.js) register one area per page before loading the game. The backup needs no meshes or 3D scene.
- [Local relay](rooms.js) and [the same-browser relay](src/explore/room-worker.js) use the same [room protocol](src/explore/relay.js).
