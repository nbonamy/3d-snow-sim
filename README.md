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

The browser checks build a small two-sector resort with pistes and lifts, with a hike and restaurant, and with pistes alone. They exercise the public game and backup pages with local assets and an analytics stub. [The fixture](tests/mountain.js) is a compact example of the offline data format.

## Build a resort

Place the resort and simulator next to each other. In the resort, use `"@nbonamy/3d-snow-sim": "file:../3d-snow-sim"` and `install-links=true` in `.npmrc`. Install the peers in [package.json](package.json) in the resort and pin both lower engines to full Git revisions. Run `npm ci` in the resort to pack the current simulator. No game repository is required to develop or test the simulator.

- [Resort contract](docs/resort.md) covers the pages, terrain, network, activities, badges and storage.
- [Ownership](AGENTS.md) lists the boundaries with the resort, snow engine and renderer.
- [Runtime entry](src/game.js) and [backup entry](src/passport.js) register one area per page before loading the game. The backup needs no meshes or 3D scene.
- [Local relay](rooms.js) and [the same-browser relay](src/explore/room-worker.js) use the same [room protocol](src/explore/relay.js).

Leave the package local while its consumers use `file:`. A release must have a dependency that works on a clean machine.
