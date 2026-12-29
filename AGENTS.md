# Snow Sim ownership

Work on `main`. Keep work local unless Nicolas explicitly authorizes publication. Preserve other work. Never touch another repository to fix a simulator issue.

## What lives here

- The playable resort game and its screens. This includes course loading, Explore, boarding, wayfinding, the HUD, Photo mode, Passport, multiplayer, the crowd, records and the optional timed course.
- The [public resort contract](docs/resort.md), common assets, Vite integration, synthetic fixtures and game-rule tests.
- Two playable rides, `skis` and `board`. A resort can declare retired save keys. They can round-trip through a backup and never earn credit toward playable rides.

Keep resort names, survey data, peaks, piste and lift IDs, feature coordinates, badge copy, challenge routes, trial courses, art, logos and venue links in the resort repo. The resort owns its real-world checks and end-to-end plays. A host should only need data, artwork, specific model builders and small entry modules.

The Snow Engine owner maintains `@nbonamy/3d-engine-snow`. Request shared physics, ride input, rig, camera, sound, grooming, weather and effects changes there. The 3D Engine owner maintains `@nbonamy/3d`. Use public exports. Keep those packages' unit tests with them.

## Before handoff

1. Run `npm ci`, `npm test`, `npm run smoke` and `npm run smoke -- --webkit` here. Ensure `npm pack --dry-run` contains all runtime files and no checkout data or test artifacts.
2. Keep the simulator free of back-imports to any game. Exercise new optional features both enabled and absent. Preserve namespace isolation and compatibility with existing Passport data.
3. Document contract changes. Give the relevant resort owners the exact consuming change when coordination is authorized. A consumer that uses `file:` and `install-links=true` tests the packed snapshot from its last `npm ci`.
4. Keep browser checks local and stub analytics. Do not write live plays, scores, rooms or photos. No credentials or host-specific deployment instructions in the repository.

Local integration uses three siblings. The renderer and snow engine stay pinned in consumers. Snow Sim uses the same pins as dev dependencies and declares its runtime dependencies as peers. Never install dependencies in either lower engine from this repo.
