# Tilebury: notes for coding agents

Tilebury is an isometric city-building sandbox for the browser. This repository,
`rpbremner/tilebury-next`, is its rebuild: `main` is published through GitHub Pages at
https://tilebury.robbremner.com/ (the repository's custom domain;
https://rpbremner.github.io/tilebury-next/ redirects there), so a push to `main` changes that live
game once the tests pass. The original version stays as it is in `rpbremner/tilebury`
(https://rpbremner.github.io/tilebury/); never push to it. The two are on different sites today,
so they don't share browser storage, but this version's storage keys start with `tilebury-next.`
and it must never read or write the original's `tilebury.` keys, so that a change of address can
never touch the original's city.

## Where things are

- **Plan:** `docs/plan/` (see its README). `development-plan.md` says what to build and in what
  order; `tech-rebuild.md` says how the foundation and renderer are being rebuilt, round by round,
  with each round's done criteria.
- **Status and handover:** `docs/status.md`. Update it at the end of every round.
- **Code:** the files are listed under "Project layout" in `README.md`. The game is ES modules in
  `src/` (entry point `src/main.js`), bundled by esbuild into the site in `dist/` with everything in
  `public/`. `src/core/` is the town without a browser: `town.ts` holds its state, tools, update,
  month close and saved form, and reports what happens as events (`TownEvent`). `src/view/` draws
  it, `src/ui/` is the interface, input and sound, and `src/main.js` is the browser shell: it owns
  storage and the frame loop, turns the town's events into toasts, sounds and particles, and passes
  the town's state through to the view, the interface and `window.tilebury`.
- **Shared interfaces (round S):** `src/core/look.ts` says what each drawn thing is (its look:
  one number holding family, type, variant, size, level, stage and facing) and makes the numeric
  keys of its sprites. `src/view/frame.ts` holds the frame list, the records the scene walk emits
  each frame, and the canvas back end that draws them.
- **Rendering (G4):** the ordinary URL and `?renderer=webgl2` try the whole-scene WebGL2
  renderer. Canvas is the automatic fallback. `?renderer=canvas` bypasses WebGL2 entirely.
  Keep the Canvas screenshot references and compare the default renderer against Canvas.
- **Town figures (F8):** read `game.sim.figures` at `changed` or later. Use the town totals for
  demand bars and `networkOf` and `staffTarget` from `src/core/economy.ts` for local job advice.
  Do not recalculate these figures in the interface.
- **Saves:** `src/core/saves.ts` validates the whole town and upgrades versions 2 through 7 to 8.
  `src/storage.ts` owns `SaveSlot`. Keep the `tilebury-next.save.v2` key across upgrades; the
  version is inside the save. Set v1 aside as `tilebury-next.save.v1.backup`, not converted.
  Refresh without a tick. Leave `tilebury-next.settings.v1` separate. A save is checked against
  today's numbers. Lowering a building's residents or jobs or the Stadium's 32 fans, giving a home
  room for more than 600 residents, or changing the ticket price or any timing repeated at the top of
  `saves.ts` makes real cities unreadable without a new save version. Prices, upkeep, taxes and
  other returns are safe to change. Building IDs are saved too: never renumber or reuse one.
- **Adding a building:** a type and its numbers in `src/core/catalog.ts`, its words and a checked
  fact in `catalog-copy.ts`, one rule about its surroundings in `visits.ts` (or `homes.ts`), its art
  in `src/view/districts/` and, if it reacts to what's nearby, a line in that folder's `scenes.ts`
  and `driver.ts`. The preview has to promise what the finished building does, so test the two
  against each other as `tests/fast/visits.test.ts` does. Give it a `SITE_GROUPS` entry in
  `src/ui/news-copy.ts` or its fires get no headlines. No words, letters or numbers on signs.
- **Undo (F9):** `src/core/undo.ts` records edits, not snapshots of the town. Use `Town.commit`
  for player edits. When a simulation event makes an edit irreversible, use `Town.sealBuilding`
  or `Town.sealTree` for the affected IDs or tiles. Never replay a settlement on Redo.
- **Shared hooks (F10):** register monthly rules with `town.schedule.every(months, plan)`.
  `Town.endMonth` alone advances the calendar and pays the bill. `Town.recordNews` stores
  facts, not rewards: only the latest 32 reports survive. Use `buildingLock(type, town)` and `lockText`
  in `src/core/catalog.ts` for availability and unlock instructions.
- **Farms (3.3):** `src/core/farms.ts` settles trades at month close. The barn is
  `farm.receipts`, then `tradeHistory` after a change of use. Keep saved item IDs readable.
  `src/view/farms/farm-driver.ts` owns the temporary trip and effects, not the outcome.
  A farm can change appearance without changing ID. Include its footprint in ground updates.
- **Houses (3.4):** `building.house.level` is the saved level (1 to 3). Use `houseProgress`
  for the live checklist and `residentCapacity` and `residentTaxRate` for placed homes.
  Keep level, variant and farm stage separate. See the [shared example](docs/status.md#market-street-34).

## Commands

- `npm ci` once (Node 24 or later): it installs exactly what `package-lock.json` lists and leaves
  the file as it is. `npm run dev` serves the game at http://127.0.0.1:8000/ and reloads it on
  every change; `npm run build` writes the site to `dist/`.
- On Rob's laptop, company policy blocks the public npm registry, and npm installs through a
  company feed that npm's own settings name (outside this repository). The lockfile still names the
  public registry, and npm swaps in the configured feed when it installs. Installing or updating a
  package through the feed writes the feed's addresses into `package-lock.json`: run `npm run
  fix:lockfile` afterwards. Never run `npx` for a package that isn't installed.
- `npm run verify` (about 2 minutes): everything a commit needs, in one command: the type check,
  the fast tests, the check for local paths and internal addresses, and the browser tests.
- `npm run typecheck`: TypeScript's check of every file. JavaScript files are allowed but not
  checked until they are rewritten in TypeScript; TypeScript files are checked strictly. Use only
  syntax that can be stripped (no enums, namespaces or parameter properties): Node runs the tools
  in TypeScript directly, and esbuild builds the game.
- `npm test` (about a second): the fast tests in `tests/fast/`, which import the core straight
  into Node, with no browser or build. Small Budget towns are built with the town's own tools and
  run across months using their own seeded streams; the rules below, and the balance of the funds with
  the town's events, are checked after every step (`tests/fast/lib/towns.ts`). The core-import
  check is here too. Run one test with `node --test --test-name-pattern="<part of its name>"
  tests/fast/<file>.test.ts`.
- The browser tests and benchmarks build the current source into a temporary folder and use the
  installed Microsoft Edge. Set `CI=true` to use Playwright's Chromium instead, as CI does (`npx
  playwright install chromium` first), or `TILEBURY_SITE=<folder>` to test a built site as it is.
  After changing the interface, also run them with `TILEBURY_FONT=Verdana` before pushing. CI draws
  text about that wide, and that has stopped two releases that passed here.
- `npm run test:browser` (about 2 minutes): the characterization tests. Two scripted towns run in
  the real game with a paused clock driven in exact 16 ms frames and seeded random numbers. The
  game's state at each checkpoint must match `tests/browser/golden/digests.json`, the rules below
  must hold, the page must log no errors or warnings, and the pictures (day, dusk and night in four
  rotations, and a data view) must match the local baseline in `.golden/screens`.
- `npm run golden`: records a new baseline from the current code: the digests (committed) and the
  pictures (local only). For a change that shouldn't alter play, run it on the commit you start
  from, make the change, then run `npm run test:browser`. After a change that should alter play,
  run it again and give the reason in the commit.
- Before a benchmark, balance simulation or heavy browser run, check with the coordinator and
  follow the [performance benchmarking protocol](docs/plan/tech-rebuild.md#performance-benchmarking).
- `node bench/profile.ts --size large --label <name>` (about 4 minutes, real GPU): frame rates,
  hitches, memory and simulation costs in a developed city; writes `bench/results/`.
  Select `--renderer webgl2` (default) or `--renderer canvas`. Use `--diagnostics` only when
  tracing individual frames; compare against the same build without it to measure its overhead.
  `node bench/compare.ts <before.json> <after.json>` flags anything more than 10% worse.
  `bench/baseline-large.json` is the starting point of the rebuild on Rob's laptop.
- `node bench/sprites.ts`: how many sprites each way of drawing manages per frame.
- `node bench/economy.ts` (about half a minute, most processor cores): seven simulated mayors play
  15-year Budget games on this source. Run it before and after changing a price, tax, upkeep or
  return. `--against <commit>` plays an earlier version on the same maps, `--tuning <file>` tries
  numbers without editing the game, `--trials` adds one building at a time to real towns and
  `--taxes` compares the three rates. Confirm a change on seeds it wasn't tuned on and at more than
  one `--pace`: at 4x a month lasts 2 seconds, so a player gives far fewer commands in each. The
  mayors read the same bars and previews as a player, but they can't say whether a town is fun.
- `node tests/browser/repeat.ts [runs] [seconds]`: checks that the harness repeats exactly, frame
  by frame, and shows the first frame where runs part if they don't. Run it after changing the
  harness, or when a digest differs for no visible reason.
- The tests and benchmarks reach the game only through `window.tilebury`, the shell, which passes
  the town's state through (`world`, `sim`, `funds`, `clock` and so on). If its structure changes,
  update `state()` in `tests/browser/lib/page-lib.ts`, not the golden files.

## Rules that must always hold

- The repository is public, so no file or commit may contain a local path or an internal address:
  no drive-letter paths, home or user-profile folders, synced-cloud or app-data folders, folders of
  local tools, or company package feeds' hosts, and every download address in `package-lock.json`
  is the public registry's. Name things plainly instead ("Rob's build rules, kept outside this
  repository"). `npm run check:paths` checks the files and runs in CI; before every push, also run
  `npm run check:paths -- <remote>/main..HEAD`, which checks every commit being pushed. A path in
  an unpushed commit is removed by rewriting that commit, not by a later one. (Two published
  commits, 680e92f and 6a8c582, have feed addresses in their lockfiles; Rob chose to keep the
  published history as it is.)
- Every change to the map bumps `world.version`. The ground image cache (`Renderer.diffGround`), the
  data-view tiles and traffic validation rely on it.
- Building records and the `bld` tile grid agree: each footprint tile holds its building's ID, and
  no other tile does.
- Corner heights are whole steps from 0 to `MAX_HEIGHT`; a tile's four corners differ by at most one
  step; water corners are 0. `HEIGHT_STEP` stays below 1 / (4 × `ZK`) so that slopes never hide
  objects, which lets the renderer draw all the ground first.
- No allocations in per-frame loops (drawing, traffic, particles): reuse arrays, and look sprites up
  by number, not by text key.
- Sprite keys are made only by `src/core/look.ts`, which checks each of a look's fields against its
  range. Both lanes rely on its layout, so a change to it goes through the coordinating session.
- The core (`src/core/`) runs without a browser: it imports only from `src/core/`, and never uses
  the page, storage, sound, canvases or animation frames (`npm test` checks both). It reports what
  happens as events, and listeners act on each one at once. The simulation draws from the town's
  seeded streams (`src/core/rng.ts`), separate from `Math.random` in particles and sound effects.
  Keep the frame order: each frame runs the simulation ticks, then traffic, fire ticks, fire effects
  and the particles' update, and every burst of particles comes where its event happens.
- Each module imports what it uses and exports what others use; the game's names stay out of the
  page's global scope (the characterization run checks a sample), and the game is reachable only
  through `window.tilebury`. Top-level code must not read a name from a module that imports it
  back (`world.js` and `terrain.js` import each other; only functions may use those names).
- Behavior changes are deliberate. A change that shouldn't alter play leaves the characterization
  results identical (`npm run test:browser`); a change that should alters them in the same commit,
  which says why.
- Never overwrite a damaged, unreadable or newer save. Keep every city write behind `SaveSlot`,
  including autosave and page exit. The storage tests cover protection and recovery.

## Design rules (from the development plan)

- Silly and visual beats complicated. No chores: nothing needs a click to resolve.
- Hidden odds: never show probabilities or chance meters.
- Locked things stay visible, with a lock and a plain instruction for unlocking them.
- Every building says what it does and when to build it before it's placed, on touch screens too.
- New effects need a working building (a road and staff).
- New text is in American English. Fictional names only.

## How work is done

- One purpose per round, merged into `main` when its done criteria pass. Branches live hours, not
  days, and only the coordinating session writes `main`.
- Test at the smallest scope that proves a change; run the full suite after every merge.
- Rob's checkpoints are listed in `docs/plan/tech-rebuild.md`. Anything newly playable goes to Rob.
- Commits carry the trailer `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.
