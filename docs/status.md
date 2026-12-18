# Status

Updated at the end of every round, so that a new session can pick up the work.

## Now

- The foundation and renderer now have separate rounds (`docs/plan/tech-rebuild.md`).
- Done:
  - F1, the plan and rules in the repository.
  - F2, the characterization harness (`npm run test:browser`, `npm run golden`) and the
    benchmarks (`bench/`, starting figures in `bench/baseline-large.json`). Runs repeat exactly
    (`node tests/browser/repeat.ts` checks this frame by frame), in Edge and in Chromium.
  - A check that no local paths are committed (`npm run check:paths`; with a range before a push).
  - Storage keys of this version's own, so that it never touches the original game's city.
  - F3, automatic publishing: `rpbremner/tilebury-next` runs `.github/workflows/publish.yml` on
    every push and publishes `main` to https://tilebury.robbremner.com/ when the tests pass.
  - F4, ES modules: the game is modules in `src/`, bundled by esbuild into `dist/` with
    `public/`; `npm run dev` serves it with live reload; `npm run typecheck` runs in CI. Same
    digests and pictures as the classic scripts, and none of the game's names in the global scope.
  - F5, the browser-free core and the fast tests. The source is in `src/core/` (the town, without
    a browser), `src/view/` and `src/ui/`. The town (`src/core/town.ts`: state, tools, update,
    month close, saved form) runs in Node and reports what happens as events, which the shell in
    `src/main.js` turns into toasts, sounds and particles. `npm test` (about a second, in CI) runs
    Budget towns across December with the rules and the balance of the funds checked after every
    step, a run with the browser's storage blocked, a save round trip, the order of the tools'
    events, and the core-import check. Free Bulldoze works in debt. Same digests and pictures as F4.
  - S, the shared interfaces (below). Same digests and pictures as F5. Speed on Rob's laptop,
    measured back to back with the commit before S (`bench/compare.ts`): nothing more than 10%
    worse except the longest script frame while turning the whole map (81 to 97 ms), a figure that
    varies from run to run (80 ms in S's first run). Against `bench/baseline-large.json` (F2),
    `compare.ts` flagged twelve figures, among them the simulation step and saving, which S doesn't
    touch: the laptop's figures vary that much between sessions, so compare runs made back to back.
    To bench an older commit, build it in a worktree of its own and set `TILEBURY_SITE` to its
    `dist/` (the result then names the checkout's commit, not the one built).
  - F6, seeded randomness (below), made in Scout and merged after S. It changes play on purpose:
    the town no longer shares `Math.random` with sounds and particles, so digests and pictures
    from before F6 no longer match. The merged code gives F6's own digests and pictures.
  - F7, first part: the 13 existing building definitions in a typed catalog (below), made in
    Scout. Same data, digests and pictures as F6.
  - Speed of F6 and F7 against S, in two back-to-back pairs run in opposite orders while other
    agents were using the laptop: most figures that `compare.ts` flagged in one pair weren't
    flagged in the other, and the frame rates changed direction with the order. Two were flagged
    in both: the heap at the end of the run (29 against 22 MB, then 19 against 11 MB; S's own two
    runs differ by 11 MB) and the time to take an undo snapshot (0.6 against 0.3 ms, then 0.3
    against 0.2 ms), whose code F6 and F7 don't touch. Check both again in the next comparison.
  - G1, the complete canvas scene list, developed from S and merged after F6, the initial F7
    catalog and the screenshot clock fix. The game still uses Canvas. No changes to gameplay,
    artwork or reference images.
  - G2, opt-in WebGL2 sprites and effects. Canvas remains the default and fallback.
  - F8, shared town figures, paused refresh and version 2 saves. The catalog and interface work
    (3.1 and 3.2) can use the figures now.
- G3 is on the renderer branch. Canvas remains the default and fallback until the G4 decision.
  Turning and zooming can still hitch. See the comparison and outstanding timing work below.
- Next for the core: F9, undoing one action without rewinding the rest of the town.
- Fixed: the rotation-2 pictures that now and then differed from the baseline while every digest
  matched (seen in F5, one of seven browser runs, and in S, one of five: day, dusk and night, 3,000
  to 6,000 pixels, by up to 48 of 255). It wasn't the GPU anti-aliasing edges differently, as
  guessed here before. Animation frames fall on multiples of 16 ms of Playwright's clock, which
  starts a few milliseconds in (it counts the real time between its `install` and `pauseAt`, which
  varies from run to run), and the harness ran the clock 500 ms, 31.25 frames, for each picture.
  Below 4 ms the four rotations got 31, 31, 31 and 32 frames, as the baseline did; from 4 ms
  rotation 2 got 32 and rotation 3 got 31, so rotation 2 was drawn a frame later, and the water and
  stars, which move with the game clock, had moved on. Each picture now runs the clock to a whole
  frame (`characterize.ts`), which keeps 31, 31, 31 and 32 whatever the offset. With the offset
  forced, the code before the fix matched the baseline at 3 ms and differed in exactly the three
  rotation-2 pictures at 4 ms; with the fix, all 13 pictures matched exactly at 3, 4, 8 and 12 ms,
  with every digest unchanged.
- Seen once while checking that fix, in the first of nine runs: all 13 pictures differed (150,000
  to 830,000 pixels each, over the drawn map), while the frames and every digest were right. The
  next eight passed exactly, two of them run side by side, and Windows logged no display driver
  reset. Other sessions were using the laptop at the time; the cause isn't known.
- Commands on Rob's laptop: Autopilot isn't available in Code there, and every command run through
  the agent's PowerShell tool asks Rob first ("allow once" only). Commands run in the session's
  visible terminal panel are allowed for the project, so routine work (checks, tests, commits)
  goes there; pushes are still asked for first. Helper agents' commands ask too, so command-heavy
  work isn't delegated. The terminal panel sometimes drops the first character of a command sent
  to it, so commands there start with a space.
- Suggestion for Rob: the published site works over HTTPS, so "Enforce HTTPS" can be switched on
  in the repository's Pages settings; the github.io address redirects to the plain HTTP one today.

## The shared interfaces (S and G1)

- **Looks** (`src/core/look.ts`). A look is one whole number: what a drawn thing is (its family,
  type, variant, size, level, stage and facing), each field checked against its range. A sprite
  key is the look turned to the camera, with the light (day, dark, or dark with the lights on).
  Keys stay below 2^28, so V8 keeps them unboxed and a lookup allocates nothing; the family is the
  top field, so building keys can't reach those of trees, rocks and vehicles (report 02's
  collision at building type 16 is gone). Every sprite is keyed this way, and the sprite cache
  paints a sprite from its key alone. Both lanes use the layout, so changes to it go through the
  coordinator.
  - Facing f turns a model so that its side that faces north at facing 0 faces direction f
    (north -y, east +x, south +y, west -x, numbered as cars' directions are). Facing and the
    camera's rotation combine into one view, (facing + rotation) & 3, as cars' directions always
    did, so art needs nothing for facing: a sprite is painted for its view.
  - Buildings are level 1, stage 0 and facing 0 until 3.4, 3.3 and 3.7 add those fields to the
    records; `buildingLook` is where they go in. Levels count from 1, as the plan does.
  - Families 4 to 7 are free for new kinds of drawn things, and the layout has two spare bits
    before keys would reach 2^30, where V8 would stop keeping them unboxed.
  - Report 09 section 4.11 still applies to the first round that changes a building's look in
    place (a farm's stage or a building's level): shadows are baked into the ground image tiles,
    which are drawn again only where the map's tiles change, so a new look under the same building
    ID needs the snapshot that section describes.
- **The frame list** (`src/view/frame.ts`). `render.js` adds street light glows first.
  `scene.ts` then visits each diagonal from back to front: single-tile buildings and decorations,
  wide building slices, vehicles, then particles. The canvas back end consumes the list once.
  Keep that order, including ties. An anchored flame or puff goes in front of its building.
  - Sprite records include the view key, light, position, depth, opacity and vertical scale.
    Slices also carry inclusive half-tile columns. Snap shared edges to device pixels, but
    include the full sprite padding at the outside edges. `Renderer.depthAt` uses the same
    depths for picking. Effect records carry position, depth, opacity and radius.
  - The day sprite is visible below 0.999 night, the dark one above 0.001. At 0.999 and above
    buildings are fully opaque; trees and cars still use the night factor for the dark pass.
  - `src/view/sprite-cache.ts` chooses the size bucket and paints a sprite from its key with
    the original artwork in `sprites.js`. The placement preview always uses the day image.

## Full scene in WebGL2 (G3 branch, December 18, 2026)

- In the four `coord3f8f` large-city WebGL2 profiles (G2, G3, G3, G2), G3 `84888d4` used
  less script time than G2 `bd364f2` in all nine steady views in both orders. The peak script
  time at dusk rose from 30.2 to 43.3 ms and from 28.9 to 43.1 ms. Placement rose from 46.4
  to 53.4 ms and from 40.5 to 44.7 ms. The worst placement interval increased in only one
  pair (33.5 to 50.2 ms; 33.4 to 33.3 ms).
- On those G3 frames, `getError` took 39.5 and 40.3 ms at dusk, 18.3 and 15.0 ms at placement.
  The follow-up queues at most one spare ground texture page after presentation and polls its
  fence before new uploads. Cold growth still checks storage before display. Building additions
  extend existing shadow and foundation paths instead of rebuilding the road network. Both
  renderers still paint both required lights before showing an edited tile.
- The final independent review of `bd364f2..b0e76bd` found no correctness blockers. The first
  road and house frames matched settled and full redraws at dawn and dusk in Canvas and WebGL2.
  Repeated fallback at the ground texture limit and resizing large drag previews remain risks
  outside the measured cases.
- Timing request for Tilebury Coordination: use the `b0e76bd` profiler for **both** `bd364f2`
  and `b0e76bd` in an exclusive G2, G3, G3, G2 comparison with the same large city and WebGL2.
  It places the house and undoes it through the town tools, compatible with F9. Do not reuse the
  old placement timings as a baseline. Compare peak script time and frame intervals separately
  and check batching, `getError` time and texture memory. No post-change timings yet.

## G1 comparison with S (December 17, 2026)

- `npm run verify` matched the town digests and all 13 pictures recorded on S. In 16 additional
  views at 1.5 device scale, all four rotations matched pixel for pixel with a growing stadium,
  a fading fire engine, anchored effects and a placement preview. No tolerance changes.
- Large-city profiles (seed 31337, Edge, default zoom): dusk ran at 15.2 fps on S then 11.6 on
  G1. In reverse order it ran at 15.4 on G1 then 12.6 on S. No comparison flag over 10% repeated
  in both pairs. These runs overlapped the F6/F7 profiles on the same machine. The timings are
  provisional; use a fresh, uncontested G1 baseline for comparison with G2.

## WebGL2 sprites (G2)

- `?renderer=webgl2` draws the ordered scene in one instanced batch when the textures are ready.
  Canvas still draws the ground, previews and overlays. The ordinary URL needs no WebGL context.
- `sprite-atlas.ts` reuses slots as traffic moves. Keep the Canvas sprite cache available through
  idle periods and failed repacks so an oversized scene can fall back without repainting every frame.
- `bench/profile.ts --renderer webgl2` distinguishes real batches from fallback frames. Compare
  both renderers on the same town before drawing conclusions about speed.

## Seeded randomness (F6)

- Each town has separate streams for occupancy, traffic, fires, events and planted trees. The same
  city options, actions and time steps repeat in Node without seeding `Math.random`. The browser
  baseline changes because the town no longer shares a sequence with sounds and particles, so a
  local picture baseline recorded before F6 has to be recorded again (`npm run golden`).
- Version 2 saves require the stream positions in `rng`. Undo doesn't rewind the streams.
- `town.rng.sheepTrade(tile, tradeNumber)` returns a fresh generator for that trade. Use the
  farm's origin tile, not its building ID. No trading rules or artwork are included.

## Building catalog (F7, existing buildings)

- `src/core/catalog.ts` holds the 13 existing definitions, including ruins. `src/core/config.js`
  re-exports the same `BT` and `BUILDINGS` objects for existing callers. Saved IDs, tool IDs,
  prices, capacities, descriptions and sprite metadata are unchanged.
- This step only moves the existing data. It doesn't add new artwork, levels or unlock rules.

## Town figures (F8)

- The demand bars should use `game.sim.figures` for the whole town. A building's inspector should use
  `networkOf(figures, building)` for its own road network and `staffTarget` for staffing.
  Network numbers can change with an edit. Read the refreshed figures at `changed`, not at
  `commit`, `undo` or `redo`. See `tests/fast/fixtures/two-networks.json` for a town where a
  job shortage on one street coexists with unfilled jobs on the other.
- Read a closed month's income and upkeep at the `month` event. An edit or fire can change the
  current forecast without changing that payment.

## Saving and reopening (F8)

- `Sim.refresh()` updates the figures after a paused edit or load without advancing time or
  drawing random numbers. Reopening the budget town stays at tick 480, not 481. The changed
  digests reflect the refreshed figures and saved state, not a new screenshot baseline.
- `src/core/saves.ts` validates version 2 before replacing the town. It keeps building IDs and
  state, fires on buildings and trees, the partial tick, random streams and a news log. F10
  will write the news. Farm receipts need a future format upgrade.
- `src/storage.ts` stores the city under `tilebury-next.save.v2`. On first use, the game sets
  aside `tilebury-next.save.v1` under `tilebury-next.save.v1.backup` and starts fresh rather
  than importing it. A failed backup leaves v1 intact. The original game's keys are untouched.
- The save slot blocks writes over a damaged, unreadable or newer save. Starting a new city
  can set aside a damaged save, but not one from a newer version. The slot checks for changes
  from another window before writing; that check is not an atomic lock across windows.

## Known behavior the harness records (to be fixed by plan, not by accident)

- Undo and redo put back the whole map and the funds as they were before the action, so undoing
  also takes back the net of any month closed since (fix in F9, which undoes only the action).
- Removing a burning tree clears its fire immediately so a paused save remains valid. Undoing
  the removal restores an unlit tree, even before the next fire tick.

## Decisions

- December 17, 2026: Rob approved the tech rebuild approach in `docs/plan/tech-rebuild.md`. Old
  saves don't need to keep loading and the game doesn't need to open from disk; touch on phones
  stays.
- December 17, 2026: the rebuild lives in a new repository, `rpbremner/tilebury-next`, so that the
  original (`rpbremner/tilebury`) is preserved. It is published at https://tilebury.robbremner.com/,
  the custom domain set on the repository; https://rpbremner.github.io/tilebury-next/ redirects
  there. On these addresses the two versions don't share browser storage, but this version uses
  storage keys of its own anyway (`tilebury-next.save.v2`, `tilebury-next.settings.v1`), so that
  no change of address can touch the original's city. It starts with a fresh city.
- December 17, 2026: company policy blocks the public npm registry on Rob's laptop, where npm
  installs through a company feed. The lockfile names the public registry (CI and anyone forking
  the public repository download from there; npm on the laptop swaps in the feed), and the check
  rejects internal addresses. Two published commits, 680e92f and 6a8c582, have the feed's
  addresses in their lockfiles; Rob chose to keep the published history as it is.

## Open questions for Rob

- G1 ran separately after S. The later renderer decision is whether WebGL2 should become the
  default after Rob sees it (G4). Canvas remains the fallback.
