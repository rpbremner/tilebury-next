# Status

Updated at the end of every round, so that a new session can pick up the work.

## Now

- **City catalog and economy, December 23, 2026: approved for publication.** Rob, 11:31 AM: "If you look at the
  number of buildings in each category, it's terribly lopsided. Far more industrial than in other
  categories. Add additional content that is research-backed and exceeds the level of quality of
  existing assets and content to all other categories, keeping in mind the importance of progression,
  unlocks, and balance. Once we've done that, let's publish everything to the live game." That covers
  this round and the economy round below. It replaces `883f762`.
  - **29 buildings.** Homes 3 to 9, Agriculture 2 kinds to 8, Commerce 3 to 11, Services 21 to 30, with
    Industry still at 9. Each has one rule about its surroundings that can be read off the map
    (`src/core/visits.ts`, `homes.ts`), art of its own with sight gags that react to what's nearby
    (`src/view/districts/`) and a checked fact in the Encyclopedia. Metropolis had nothing new to
    offer, and now has the three grandest buildings.
  - **Existing rules changed:** Art Schools earn Culture every third month if half full. A Cannery can also pair with
    an Orchard, Fish Farm or Greenhouse. Customers and dollars can now be fractions at a site, and
    only the city's monthly bill is rounded, so rivals split a crowd exactly.
  - **Saves** are version 8. Building IDs 65 to 93 are new and must never be renumbered. A city from an
    earlier version opens with a notice of what it now makes or loses a month, before time runs.
    Gas Stations keep their usual traffic in `pumps`. `emptied` stops a town that's reopened every
    month from holding it forever.
  - **Balance.** The same seven mayors on maps they weren't tuned on (808, 909, 1201), before the new
    buildings and after: City in month 105 and 117 for Steady, 70 and 78 for Dense center, 76 and 95 for
    Skyline, 93 and 108 for Mill town, 167 and 163 for Farm country (two of three got there) and 126 and
    131 for Collector. No losing months. The new buildings give a mayor more to choose from, not more
    money: in a reviewer's 42 paired games they left year-15 income about 2 to 3% lower and
    population 10 to 13% lower than for the same mayor without them. The most profitable late plan
    anyone found, dug canals for Waterfront Homes and raised hills behind Vineyards, earns 3.5 times
    a mixed city's income but takes more than twice as long to get there.
  - **Drawing.** Buildings used to be painted on the graphics chip and copied back, up to 12 ms each.
    They're now painted where the copy is free, within a time budget, and a building keeps its last
    picture until the next is ready. The texture they go to grows with the screen, from 96 to 256 MiB,
    because at dusk every building needs its day and night pictures at once. When it's full it
    empties one layer instead of starting over, and what the view needs next tries again every 120
    frames. Measured in Edge on a quiet machine, in a city of 11,000 with 140 of the new buildings
    against the old game without them: at 1600 × 900 and normal zoom, a second of play takes 207 ms
    of work instead of 554. At 1280 × 800 on a 2x screen, evening falls at 57 frames a second instead
    of 35. A view too big for the texture still falls back to Canvas.
  - **Download.** The game script grew from 386 to 660 KB compressed, nearly all of it art.
  - **Phone menus** keep one height for every card instead of the longest card's, and only the longest
    scroll, with a glow along the bottom edge while there's more. Every menu now leaves at least 44
    pixels to tap the map at 360 × 740 and up. On live, Industry covered the News bar there.
    `7ff959e` reached GitHub first, but two phone tests failed in its wider font, so nothing was
    deployed until this was fixed. `TILEBURY_FONT=Verdana` reproduces that font here.
  - **Not done:** nobody has played it but simulated mayors, on any speed. The new Services have effects
    of their own, but the Clinic, Library, School and Bus Depot matter only to the homes that ask for them.
- **December 21, 2026:** `883f762`, deployed at 5:51 PM Pacific over that
  morning's `210d87a`. It had everything described below except the two December 23 rounds.
  `1acca87` reached GitHub but did not deploy. Do not merge the old music history again.
- **Economy round, December 23, published with the city catalog:** Numbers
  only, no new rules. Rob found that cash piled up far too quickly. In the Economy Lab
  (`bench/economy.ts`) the build then live left a typical mayor with $610,000 after ten years,
  and almost never short of money. An Office paid for itself in 5 to 8 months, now 15 to 19.
  - Taxes: $1, $1.50 and $2 per resident by House level and $0.75 per worker. Low and High
    now move happiness by 10 points instead of 5, since High cost almost no residents.
  - Prices rose for homes and jobs that paid back fastest: Apartments, Office Tower, Factory,
    Machine Shop, Cannery, Fireworks Plant, Cement Works, Freight Yard and Shipyard.
  - Every staffed public building costs less to run, by at least what its staff no longer pay
    in tax, so none became dearer. Stations, the Stadium, both schools, the Bus Depot and the
    Farmers Market fell by more. Town Plaza, Sports Field and Woodland Park cost less to build
    and run, to be worth choosing over single Parks. The Pool and Farmers Market reach 10 road
    steps, and the Optics Plant returns $150.
  - Maps 7001 to 7003, seven styles and two commands a month, new against live: Town in month 39
    instead of 22, City in 116 instead of 76, $111,000 after ten years instead of $610,000,
    short of money in 52% of a Village's months instead of 7%, 47% of money spent instead of
    26%, and happiness 62 against 63. A mayor who can't afford anything usually waits a month,
    eight at worst. After the first quarter no game had a losing month, and none ran out of
    money. The lab's default maps, four more and three landscapes agree.
  - Speed matters. A command every four seconds is two a month at normal speed and one every
    other month at 4x. At that slower pace nobody is ever short of money, new or live, though ten
    years leave $62,000 instead of $148,000. Ask how fast Rob plays before tightening further.
  - A town of mostly Houses no longer becomes a City within 15 years at Normal taxes. With Low
    taxes once it can afford them, five of six did, around month 168.
  - A town saved by the live build keeps its residents and about 70% of its monthly surplus,
    or about 60% in its first year.
  - Farm prices didn't change. A mayor who feeds the whole town spends about $19,000 on farms in
    ten years, reaches Town just as soon as one with no farms and Large Town 7 months later.
    Half-price plots barely changed that. On money alone small plots do crowd out larger ones:
    they pay back in about 5 years and the others in 9 or more, if at all. Live has the same gap.
  - Still open: from Large Town on, money is plentiful (about 6 months of income in hand, 12
    in a City), so a late sink such as gold streets matters. The Clinic, Library, School, Art
    School and Bus Depot still cost money and do nothing measurable for residents. A shared
    happiness bonus for all of them was built and tested on `scout/economy-services`, then
    left out: the plan rules out a generic bonus for every service.
  - Also open: the month's tax uses whatever rate is set as the month ends. Low taxes all month
    and High for the last moment earn 27% more than Normal, and 24% more on live. Charging the
    month's average rate would close it, but that is a rule change.
  - Simulated mayors read the bars and previews a player sees. They can't say whether it's fun.
  - Checks: `npm run verify` passed (286 fast and 47 browser tests) with every reference picture
    identical to live. Only money figures changed in the Budget replays. A city saved by the
    live build is now a permanent test that old towns still open.
- **Offline preview:** run
  `node preview/expansion/build.ts`, open the printed file and press Space in Farm Country,
  a Budget town with nine new plots on a Vast map. **Menu > Choose a start** has seven
  other towns. The preview keeps settings and saves in memory. The production game
  uses SaveSlot. See [controls](../README.md#controls).
- **December 21 playtest changes:** the Commerce bar responds to homes without
  working retail as well as jobs. Working Shops and Malls help happiness and House
  growth; Offices provide jobs, not shopping. That release set taxes of $1.50, $2 and
  $2.50 per resident by House level and $1.25 per worker. The opening treasury, prices,
  upkeep and operating receipts did not change then. Matching old towns against the new
  rates checks the immediate bill, not the long-run balance.
- **Pacing:** first harvest after four working months, full output after eight, with
  the same chance of Sheep. New trades take five to seven working months. Early
  conversions and special results are rarer. Shorter, lighter yellow puffs and fewer
  early complaint visits leave modeled pollution and the artists' draw intact.
  Spontaneous fires and park visits are less frequent.
- **Interface:** passive headlines and a short sound, separate Notifications history,
  songs on the Music arrows and in the Encyclopedia, copper Agriculture, Happiness
  coloring the homes themselves, and Culture beside the town figures. Wide (128) and
  Vast (160) keep two terrain triangles per tile within the 16-bit drawing index.
  These local changes supersede the pre-playtest timing and menu examples in the plan.
- **Local checks:** 283 fast and 47 browser checks passed with none skipped. The 13
  Canvas references reflect deliberate changes to taxes, shopping, traffic and street
  timing. Keep the image tolerances. In software Chromium, compare the Happiness tint
  with and without it on the same frame: some uncolored scenes already differ between
  renderers. The preview ran all eight starts offline in desktop WebGL2 and emulated
  phone Canvas. No physical-phone test or large-city performance measurement.
- **Play decisions:** get Rob's reaction to Factory Row at normal zoom before extending
  the four other neighborhood reactions. Levels for other building types, town scoring,
  a leaderboard and other odd events remain open. No rival or manual disaster response.
  Pacing and prices are provisional.
- **Ownership:** Rob retired the earlier conversations and requested subagents here for
  this expansion. Coordination owns `main`, shared records and exclusive measurements.
  Each publication requires Rob's separate approval.

## December 21 expansion history

- `1585cbc`: Homes, Agriculture, Commerce and Industry in matching order. Demand opens
  City Statistics only. How to play opens at the top; the searchable Encyclopedia lists
  unlocks. The song picker lists playable tracks. Six farm tools, food before automatic
  imports, and hidden Sheep emergence only for newly planted Livestock at first maturity.
- `18ccd78` and `8161b09`: independently timed complaints and artist lofts. Occupied
  lofts at working Factories earn Culture. Populated cities riot below 10% displayed
  happiness and recover automatically. Statistics retain 24 months. Channels 3 and 6
  interpret one saved report; opening a story and traveling to it are distinct actions.
- `0da039a`: nine industrial roles including the Factory, three larger parks, nine
  additional services, four works of Public Art and titles from Hamlet to Metropolis.
  Occupied lofts unlock the four works in both modes. Culture is not spent. Bus, clinic,
  freight and market vehicles use the actual roads. The same operating figures supply the
  inspector, the bill and Statistics. Houses face streets and use 12 styles. Bridges have
  visible decks, piers, rails and bank ends. Retained park trees change local views.
- `27641ac` and `88cd70a`: inspect Town Hall in Budget to compare Low, Normal and High.
  A temporary closure suspends the chosen rate. Losing the last Hall clears it. Only fans
  reaching the Stadium by kickoff count toward its gate. Shops see visitors, the lights
  follow the match and results affect happiness briefly. The Odd events switch controls
  squirrels separately from fires. A visit slows traffic by a park and clears on its own.
- The reviewed picture changes cover smoke, facades, housing, lawns, bridges, match-day
  crowds and lighting. Digests now also cover house and farm state, operations, street
  history, Culture, statistics, news, taxes, fixtures and park events. The two reference
  cities each kept trees on three park tiles. Staffed returns change Budget receipts;
  fixtures, fan traffic and short visits change subsequent activity. Do not loosen image
  tolerances or substitute historical benchmarks for performance or balance on this build.
- `88cd70a` on local `main`: build and verification passed, 274 fast and 42 browser
  checks, none skipped, including all 13 local picture comparisons. Separate checks
  covered the seven portable openings, real WebGL2 and Canvas street scenes, both game
  modes, the paused crime overlay, New city seed and replacement warning, the three
  mature farm yields, Help shortcuts and the live tax choice. Touch checks used browser
  emulation, not a physical phone. No new large-city performance claim or balance verdict.

## Implementation history and outstanding measurements

- The [technical plan](plan/tech-rebuild.md#lanes-merging-and-checkpoints) separates core,
  renderer, catalog and interface, and balance work. There is no separate modularization round.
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
    To bench an older commit, build it in a clean worktree of its own and set `TILEBURY_SITE`
    to its fresh `dist/`. The G3 profiler records the commit of that worktree.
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
  - G2, initially opt-in WebGL2 sprites and effects.
  - F8, shared town figures, paused refresh and version 2 saves.
  - F7 first used category shortcuts on demand bars. The expansion replaces those shortcuts
    with read-only details. Building cards and local job explanations remain.
  - F9, action-specific Undo and Redo. Version 2 saves are unchanged.
  - G3, WebGL2 for the whole scene, context recovery and the fix for the yellow flash
    when placing roads and buildings at dawn or dusk in either renderer.
  - F10, monthly scheduling, Menu > News, shared building and music unlocks and the upgrade
    from version 2 to version 3 saves. The three original songs remain available.
  - G4, WebGL2 by default after Rob's comparison. Canvas remains the automatic fallback and
    can be forced with `?renderer=canvas`. Existing `?renderer=webgl2` links still work.
  - 3.3, nine farm choices, automatic growth, sheep trades and six transformations. The game
    now uses the farm artwork, illustrated barn and trade notices. Version 4 keeps the receipts.
    The landscape palette fits all nine choices and the description at 568x320 with both
    the default font and wider system fonts.
  - 3.4, automatic House growth, six classic styles and the illustrated inspector.
    Version 5 saves keep each House's level and progress. See [Market Street](#market-street-34).
- G5.1 (`9ecf3f4`, merged) added optional profiler diagnostics, not new drawing behavior. Measure the cost of
  `--diagnostics` against the same `871f38a` large WebGL2 city, off/on/on/off, before deciding
  what to change for rotation and zoom. Keep this separate from the Balance Lab runs.
- The B3 Balance Lab (`ee52f3f`, merged) is in `bench/balance.ts`. The Economy Lab
  replaces it for prices, taxes and pacing. It still runs its original layouts, now with
  larger opening budgets, and opens its own recordings with `--archive`. Its full-catalog site
  already failed on `883f762`, because the Shipyard needs open water. Use `--prepare` for
  scope only. The historical paired Budget comparison still needs its own window:
  pre-farm game `871f38a`, lab `ee52f3f`, 12 buildable entries, v3 saves. At `378a8be`
  there are 21 entries and v5 saves. Keep these separate. The ferry in the old scenario
  suggestions was dropped. No tuning or heavy runs are part of the integration.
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
- The published site has HTTPS enforcement enabled.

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
  - Farm growth, gate direction and effects use the stage and facing fields. Families 4 and 5
    are animals and props. Families 6 and 7 remain free. Levels still start at 1.
  - Shadows live in the ground tiles. Use `BuildingAppearance.consumeReshapes` for changes
    from both drivers and from reversible architecture, even when plot IDs stay the same.
    Invalidate both zoom caches. See [shared appearance](#shared-appearance-g53).
- **The frame list** (`src/view/frame.ts`). `render.js` adds street light glows first.
  `scene.ts` then visits each diagonal from back to front: single-tile buildings and decorations,
  wide building slices, farm effects and sheep, vehicles, then particles. The canvas back end consumes the list once.
  Keep that order, including ties. An anchored flame or puff goes in front of its building.
  - Sprite records include the view key, light, position, depth, opacity and vertical scale.
    Slices also carry inclusive half-tile columns. Snap shared edges to device pixels, but
    include the full sprite padding at the outside edges. `Renderer.depthAt` uses the same
    depths for picking. Effect records carry position, depth, opacity and radius.
  - The day sprite is visible below 0.999 night, the dark one above 0.001. At 0.999 and above
    buildings are fully opaque; trees and cars still use the night factor for the dark pass.
  - `src/view/sprite-cache.ts` chooses the size bucket and paints a sprite from its key with
    the original artwork in `sprites.js`. The placement preview always uses the day image.

## G1 comparison with S (December 17, 2026)

- `npm run verify` matched the town digests and all 13 pictures recorded on S. In 16 additional
  views at 1.5 device scale, all four rotations matched pixel for pixel with a growing stadium,
  a fading fire engine, anchored effects and a placement preview. No tolerance changes.
- Large-city profiles (seed 31337, Edge, default zoom): dusk ran at 15.2 fps on S then 11.6 on
  G1. In reverse order it ran at 15.4 on G1 then 12.6 on S. No comparison flag over 10% repeated
  in both pairs. These runs overlapped the F6/F7 profiles on the same machine. The timings are
  provisional; use a fresh, uncontested G1 baseline for comparison with G2.

## WebGL2 sprites (G2)

- G2 batched sprites and effects in WebGL2, leaving the ground, previews and overlays to Canvas.
  The ordinary URL needs no WebGL context.
- `sprite-atlas.ts` reuses slots as traffic moves. Keep the Canvas sprite cache available through
  idle periods and failed repacks so an oversized scene can fall back without repainting every frame.
- `bench/profile.ts --renderer webgl2` distinguishes real batches from fallback frames. Compare
  both renderers on the same town before drawing conclusions about speed.

## Full scene in WebGL2 (G3, December 18, 2026)

- WebGL2 composes the whole scene in one batch. Canvas draws a complete frame
  if WebGL2 is unavailable, loses its context or runs out of texture space. Both renderers
  paint the day and night layers together before showing an edited tile at dawn or dusk.
- In the first comparison (`coord3f8f`), G3 `84888d4` improved turning and zooming but spent
  about 40 ms in `getError` at dusk and 15 to 18 ms on placement. G3 now prepares up to one
  spare ground texture page after presentation and polls its fence before new uploads. Cold
  allocations still get checked. Adding a building reuses existing road and terrain geometry.
- Final exclusive comparison: G2 `bd364f2` and G3 `b0e76bd`, both using the `b0e76bd` profiler
  and WebGL2 in Edge on AC power (seed 31337, 2,890 buildings). The `final3f8f` profiles ran
  G2, G3, G3, G2 from 16:13 to 16:22 Pacific. Placement now uses `Town.commit` and Undo, so
  only the new G2 runs are a baseline. `29485c5` adds tests and notes only.
- In both pairs, expressed as G2 to G3 in ms, peak script time fell at dusk (29.1 to 19.8;
  35.6 to 18.3) and on daytime house placement (50.6 to 7.4; 44.1 to 10.3). Worst frame
  intervals fell at dusk (33.4 to 16.8; 33.7 to 17.0) and on placement (50.0 to 16.8;
  33.3 to 16.9). Turning at default zoom still reached 150.0 and 133.5 ms.
- All nine steady views ran at about 60 fps with less script time in both orders. All 5,518
  measured G3 frames used one batch. Ground textures plus reserved sprite storage rose from
  27 to 139 MiB at default dusk and from 102 to 202 MiB at the highest sampled values. These
  are steady-view allocations, not total GPU memory.
- Independent review found no correctness blockers. The first road and house frames matched
  settled and full redraws at dawn and dusk in both renderers. Watch repeated fallback at the
  ground texture limit and resizing large drag previews on lower-memory devices.

## Seeded randomness (F6)

- Each town has separate streams for occupancy, traffic, fires, events and planted trees. The same
  city options, actions and time steps repeat in Node without seeding `Math.random`. The browser
  baseline changes because the town no longer shares a sequence with sounds and particles, so a
  local picture baseline recorded before F6 has to be recorded again (`npm run golden`).
- Saves since version 2 require the stream positions in `rng`. Undo doesn't rewind the streams.
- `town.rng.sheepTrade(tile, tradeNumber)` returns a fresh generator for that trade. Use the
  farm's origin tile, not its building ID.

## Building catalog and interface (F7, 3.1 and 3.2)

- `src/core/catalog.ts` keeps the 13 original IDs including ruins, 27 farm and outcome
  types and 24 district entries. Sheep and outcomes have no tool, even in Sandbox.
- `src/ui/build-info.ts` supplies demand explanations, building cards and placement hints.
  Commercial and industrial demand are guides, not quotas. Cards report pollution output;
  the inspector distinguishes exposure at a home. Farms are arranged by type and size.

## Town figures (F8)

- The demand bars use `game.sim.figures` for the whole town. The inspector uses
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
- `src/core/saves.ts` validates the town before loading. It keeps building IDs and state,
  fires on buildings and trees, the partial tick, random streams and a news log. Versions 2
  through 6 upgrade to 7 in the same slot. Older Houses retain their classic style.
  Pre-v6 Livestock keep their identity. Stage and pending trade dates carry over.
  The temporary flock trip is not saved. The stadium
  saves tickets and admissions, not individual cars. No gate is collected on reopening.
- `src/storage.ts` stores the city under `tilebury-next.save.v2`. On first use, the game sets
  aside `tilebury-next.save.v1` under `tilebury-next.save.v1.backup` and starts fresh rather
  than importing it. A failed backup leaves v1 intact. The original game's keys are untouched.
- The save slot blocks writes over a damaged, unreadable or newer save. Starting a new city
  can set aside a damaged save, but not one from a newer version. The slot checks for changes
  from another window before writing; that check is not an atomic lock across windows.

## Undo and Redo (F9)

- Keep up to 60 edits in the open city. `src/core/undo.ts` records changed tiles, corners,
  buildings and the amount paid. Redo uses the original price and stays available if the town
  can't afford it. Neither direction rewinds time, earnings or random streams.
- A fire seals the affected history on both stacks; newer independent edits survive. Clearing
  an active fire ends that history. A fire engine already at work finishes its call even if its
  station disappears. The Budget replay now records the sealed purchase after a house fire.
- Trades call `Town.sealBuilding` for both participants at settlement. Record the
  receipt once, before animation. Reloading or replaying an edit must not pay it out again.

## Monthly rules, news and unlocks (F10)

- `Sim.step` calls `Town.finishTick`. At month close, `town.schedule.every(months, plan)`
  rules see the same figures, milestones and sites in tile order. Return an action to run
  after the bill is paid, before the `month` event. Only `Town.endMonth` advances the calendar.
  The saved tick determines which months have already closed.
- `Town.recordNews` stores milestones, debt warnings, fire reports, trades, transformations
  and street or civic reports. Pass the closing date for monthly stories. The News dock
  shares the last read ID and 32 latest entries across both channels. Show on map selects
  a building only if its ID still matches. Previous view restores the original camera.
  Keep trade receipts with the farm, not in the bounded log.
- Building tools and Redo use `buildingLock`; the song picker and playback use the same
  `lockText` convention. `Music.unlock(id)` persists by song ID in browser settings, not
  in the town. Unlocking all buildings in Sandbox does not grant songs.

## Farms and trading (3.3, December 19, 2026)

- `src/core/farms.ts` plans each trade against operating sites on the farm's road network.
  The barn reads `farm.receipts`, then `tradeHistory` on the same site after it changes.
  Keep item IDs readable in `trade-items.ts` when tuning the catalog.
- `FarmDriver` uses the temporary `flock` and `launch` events and the plot's changing look.
  Long routes speed up to fit between trades. A broken route drops the trip, not the reward.
  Show the final item with the transformation notice and retain both reports in News.
- The current Meadowbank fixture gets the Secondhand Fiddle from a Shop in March 2027
  and changes into a Wool Mill in February 2028. `node preview/sheep-ui/check-sample.ts .` compares the fixture
  and the interface examples. `preview/` is for local development, not the published site.
- December 20, 2026: the three original tracks stay free. Each distinct Studio award opens
  one more instrumental in catalog order. Phase Drift and Phase Drift (Alternate)
  replace both Split Rail recordings at the second and eighth Studios respectively.
  Keep the saved IDs `split-rail-a` and `split-rail-b` so existing unlocks carry over.
  The trade notice names the release when the flock returns. The Encyclopedia lists
  genres and the next unlock even when music is off.
  `siteId` associates the notice with the right flock. The claim key still uses the
  map seed, width and origin tile, so reloading the same transformation cannot earn
  the next song. The claim and unlocked ID stay in settings, not the city save.

## Market Street (3.4)

- `236d777` is the common growth and artwork base for G5.3 and the inspector. It includes
  `4a6f2de` and `0aab206`. The wiring patch has already been applied and removed.
- The inspector (`0a7e7a8`) uses the House's own style for all three level pictures.
  `src/ui/house-pictures.ts` reads the variant from `game.houses.look()` and uses `houseIcon`.
  The picture patch is applied and removed. The checklist explains growth, delays and how
  to prevent a drop. The Taxes row is Budget-only.
- Progression owns `building.house.level` and its consecutive months. Use `houseProgress`
  from `src/core/houses.ts` to explain growth without advancing it. The closing bill uses the
  old level; the new capacity and rate enter the next forecast. Only Houses grow.
- Art uses `HOUSE_ROLLOUT_3_7` (12 styles, road-facing and varied night windows). Pass
  the resolved variant, not the raw saved variant, to `houseIcon`. A temporary effect
  or facade is not a saved level.
- `marketStreet()` in `tests/fast/lib/towns.ts` builds the two-House example with real tools.
  Run `node preview/market-street/build.ts` and open the printed path. The June close promotes
  the west House. Add a Shop in July and the east House grows at the December close. Staff
  both stations to see level 3. The guide pauses after promotions; the ordinary game does not.
  Orchard Park has mixed levels and styles. Both openings use memory-only storage.
- The Budget replay changed after the first promotions because occupancy, taxes and sealed
  edits changed. The artwork changed only the running Budget particle digest. The Sandbox
  replay and the thirteen original reference pictures are unchanged.

## Shared appearance (G5.3)

- `src/view/appearance.ts` brings the House and farm drivers together in both renderers.
  Use `game.appearance.frameLook` for artwork in motion and `restingLook` for persistent
  geometry. Shadows, selection, roof picking and status heights refer to the same model.
- `setTreatment(building, definition)` takes a shared definition for a base model and
  style. Supply `massing` only if the shape changes. Passing `null` reveals the current
  model, including any growth since the treatment started. Reapply to replacement records
  after Undo, a conversion or a load. These view-only bindings do not belong in a save.
- Keep `game.houses.look()` for the inspector and `game.farms.awaitingReveal()` for trade
  notices. The integration does not turn on a city reaction, implement GPU terrain or
  establish a performance improvement.

## Decisions

### December 19 and 20, 2026

- **Agriculture, approved and implemented locally.** December 19: rename just the Farms heading
  and match the menus to Residential, Agriculture, Commerce, Industry (RACI). Offices
  stay in Commerce. December 20: Rob approved the lightweight food model. Only Crop
  and Livestock Farms are placed, in three sizes each, even in Sandbox. Sheep can emerge
  from Livestock by hidden chance. Keep existing Sheep Farms, clocks, receipts, history
  and music. The A bar measures residents' need before automatic imports. No city bill,
  shortage penalty, surplus windfall or growth cap. Processing is optional. See 3.1 and 3.3.
- **Music:** the earlier deferral ended. Keep three free instrumentals and earn twelve
  through Studios. Phase Drift and its longer alternate replace the two rejected takes.
  Keep ordinary locks during playtests, including Sandbox.
- **Industry and Services:** the nine-role Industry shortlist includes the existing
  Factory. Rob wants recognizable services whose placement matters, not a Supper Hall.
  Try these in the game. The variants, numbers and proposed waves in 3.10 and 3.11
  are not separate approvals. No rival town.
- **City Statistics:** all five display areas, not just happiness. Placement previews
  and a Smoke view first, then Residents. Use automatic neighborhood names and explore
  both Places to meet and a clinic. Report 10 (`scout/well-being`, `10b330c`) is a
  design, not implementation. Rob asked to simplify retail. Extending the working-shop
  rule to civic buildings and factory smoke needs agreement as a separate gameplay change.
- **Factory Row:** `bdefad7` is a revision to try, not a verdict on smoke or timing.
  `a091941` records Culture and the working Public Art category on `scout/factory-row`.
  Preserve House levels under the art. The branch also contains an isolated playtest.
- **Reactions:** the original 14 were candidates. The six selected families, nine jam
  alternatives and twelve supporting-business treatments are in 3.12. The competing
  News prototype (`34046e9`) is a reference for 3.13, not production code. Its ferry,
  mayoral statues and roll-up crosswalk are superseded.
- **Score:** a separate design question using population, happiness, Culture and cash.
  No well-being goals or medals. The leaderboard remains deferred. See 3.14.

### Earlier decisions

- December 18, 2026: use the current `sheep-trading-content.md` as the starting catalog.
  It has 44 items across the 12 existing building types, not the archived 241-item draft.
  Keep the text editable after play. The creative references are in the separate Tilebury
  Enhancement Plan folder. The trade items are in the game; the city reactions are not.
- December 17, 2026: Rob approved the tech rebuild in `docs/plan/tech-rebuild.md`. No
  migration from the original game or launch from disk is required. Keep phone touch
  controls and the rebuild's own supported saves (see [saving](#saving-and-reopening-f8)).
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
