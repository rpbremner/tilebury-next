# Tilebury tech stack rebuild: approach

This plan covers Parts 1 (Foundation) and 2 (Renderer) of Rob's `development-plan.md` (December 17,
2026), so that Part 3's features build on the new base. Rob's build rules (`builds.md`) and the
engineering traps in report 09 (section 4) apply throughout. The appendix holds the measurements
behind the renderer choice.

## Decisions from Rob

- The ground rule "nothing breaks for current players" no longer applies. Read here as: existing
  saves need not load, and the game need not open from disk (a local server is fine). Touch on
  phones stays a requirement, because 3.2 and the phone layout depend on it.
- The rebuild lives in a new repository, `rpbremner/tilebury-next`, published at
  https://tilebury.robbremner.com/ (its custom domain; https://rpbremner.github.io/tilebury-next/
  redirects there), so that the original stays as it is. The two don't share browser storage on
  these addresses, but the rebuild uses storage keys of its own anyway, so that no change of
  address can touch the original's city.
- The goals, remaining ground rules, Part 1 and 2 requirements and play checkpoints in
  `development-plan.md` stand. Rob decides when to split off the renderer. Extract shared code
  within the rounds that need it, without a separate modularization milestone.

## The approach in brief

1. **Migrate in place, don't rewrite.** Pin today's behavior with characterization tests first,
   then change the structure in small merged rounds. Intended behavior changes (the plan's bug
   fixes) update the expected results explicitly, in the same change.
2. **Order Part 1 so nothing is built twice.** The browser-level harness comes first because it
   survives the move to modules. Automatic publishing comes before modules, so the live site never
   serves unbuilt source. The Node test tier comes after modules, so it imports the real code
   rather than loading classic scripts into a `vm` (report 09's harness would be discarded one round
   later).
3. **Split a browser-free core from the browser shell early.** Seeded streams, the catalog, saves,
   undo, the hooks and most of Part 3 are core work. Making the core run in Node is what makes agent
   changes fast and safe.
4. **One working example before splitting a task.** S supplies the look and frame-list interfaces
   for drawing. F8 starts with a read-only snapshot of the town's economy so the interface work
   can proceed while the rest of the save work continues.
5. **The renderer becomes a frame list with two back ends.** The scene walk emits sprite and effect
   records once; the canvas back end draws them as today (the fallback) and the WebGL2 back end
   batches them. New art is painted once and works in both.

## What dropping old saves and opening from disk simplifies

- The bundle can be a native ES module, and workers can load from their own files (sprite painting
  in a worker now, a simulation worker later if needed).
- Saves restart at version 2 with no version 1 loader. The flat-terrain path for pre-hills saves and
  the "never bump the version" rule go. An existing version 1 save of this version
  (`tilebury-next.save.v1`) is moved to a backup key once and never loaded or overwritten. The
  original game's keys (`tilebury.save.v1`, `tilebury.settings.v1`), which share the site's
  storage, are never read, moved or written.
- Keep the 13 existing building IDs when extracting the catalog. New types get new IDs.
  From version 2 on, the save format treats all IDs as permanent.
- Local play uses `npm run dev`; the published site works as before.

## Technology choices

| Need | Choice | Reason |
| --- | --- | --- |
| Modules and bundling | esbuild: one ES-module bundle with source maps; dev server with live reload | As in the plan; one fast tool with little configuration |
| Type checking | TypeScript via `tsc --noEmit` on every change. JavaScript files allowed until rewritten; strict mode for TypeScript files; only syntax Node can strip (no enums, namespaces or parameter properties) | Gradual adoption as the plan says, catalog and saves first |
| Fast test tier | Node's built-in test runner, running TypeScript files directly | Checked here: Node 26 runs `.ts` tests with no extra packages, so there is no test framework to install or configure |
| Slow test tier | Playwright: Edge locally (real GPU), Chromium in CI (software WebGL) | Screenshots by day, dusk and night in four rotations; smoke and interaction tests |
| Speed budget | The `bench/` scripts from the performance analysis, extended with simulation CPU per fixed run, month-close time and save size; JSON results compared with the previous merge | Rob's "speed budget" rule. CI has no GPU, so frame timings run locally |
| Build, test, publish | GitHub Actions: type check, fast tier, build, browser smoke tests, deploy `main` to Pages | Rob switches the Pages source once |
| Renderer | Custom WebGL2 compositor; canvas renderer kept as the fallback | Fits the existing back-to-front frame; single-pass dusk in a shader; exact snapping of building-slice edges; no dependency. Benchmark: 65,536 sprites at 60 fps with 0.6 ms of script and 6.8 ms of GPU time |
| Storage | `localStorage`, one slot, versioned | The plan defers a browser database and save slots until the score needs them |

## Target layout

```
src/core/       browser-free: rng, catalog, world, terrain, sim, traffic, fire, economy,
                scheduler, news, unlocks, saves, undo, town (state, tools, update)
src/view/       camera, scene walk and frame list, canvas and WebGL2 back ends, ground,
                sprites and art models, particles and effects
src/ui/         HUD, toolbar and menus, inspector, dialogs, input, audio and music
src/app.ts      wires core, view and ui; storage; the frame loop
tests/fast/     Node: unit, scenario, invariant, determinism and save tests
tests/browser/  Playwright: screenshots, smoke and interaction tests
bench/          performance scenarios and comparison
docs/plan/      development plan, reports, performance analysis; docs/status.md for handovers
```

- The core never imports from `view` or `ui` (a test checks this). It reports what happened as
  events (alerts, news, sounds, effects); the shell turns them into toasts, sounds and particles.
- `render.js` (1,694 lines) and `sprites.js` (1,336) split into smaller modules along these lines,
  so a change touches less code.
- The game stays reachable from tests through `window.tilebury`.

## Part 1: foundation rounds

Each round has one purpose, ends merged and tested, and is split further if it grows. Behavior stays
identical except where a round says otherwise.

| Round | Purpose | Done when |
| --- | --- | --- |
| F1 | Plan and rules in the repository | `docs/plan/` holds the development plan, reports 02, 03, 04, 06, 07 and 09, `game-overview.md` and the performance analysis (this plan's measurements and scripts). A short `AGENTS.md` gives the commands, layout, invariants and where the plan lives. `docs/status.md` exists for handovers |
| F2 | Characterization harness on today's code | Playwright drives the current build with `Math.random` and `requestAnimationFrame` replaced from an init script (seeded numbers, fixed time steps; no game change). It records digests of the map, buildings, money and statistics after scripted builds and a fixed number of ticks, plus screenshots by day, dusk and night in four rotations. Bench scripts committed; baseline recorded |
| F3 | Automatic publishing | An Actions workflow deploys the repository as it is to Pages; Rob switches the Pages source to "GitHub Actions"; the live site is verified. `package.json` and the tool skeleton are in place |
| F4 | ES modules, esbuild and type checking | Same digests and screenshots as F2; no shared global names left; `tsc --noEmit` and the harness run in CI; the workflow builds before it deploys; README updated |
| F5 | Browser-free core and the fast tier | The town (state, tools, update, month close) runs in Node without a DOM; interface, sound and particles react to core events. A fast test boots a town, crosses December, charges Budget once and never touches storage. Invariant checks (funds reconcile, IDs and footprints agree, occupants fit) run in every test; the core-import check passes. Free Bulldoze works in debt |
| S | Shared drawing interfaces | The coordinator commits the look interface (type, variant, size, level, stage, facing, with the numeric sprite-key scheme) and the frame-list interface, each with one sample and a test. Rob decides when to split off the renderer |
| F6 | Seeded randomness | Named streams for occupancy, traffic, fire, events and farm results (seeded by tile and trade number); cosmetic particles may stay unseeded. The same seed and inputs give the same digests in Node, and a determinism test compares short seeded runs |
| F7 | Buildings as data | First, put the 13 existing definitions in a typed catalog, preserving IDs and exports. That is enough to start F8 after F6. The catalog and interface lane finishes size, levels, unlocks, purpose, effects and art keys for the simulation, menus, tooltips and inspector. The renderer resolves the keys using S |
| F8 | Shared town figures, then versioned saves | Commit the snapshot below first. Version 2 saves per-building state, active fires and the news log. Loading refreshes figures without advancing time. Never overwrite a damaged or newer save. Back up `tilebury-next.save.v1` and never touch the original game's `tilebury.` keys |
| F9 | Undo of one action | Undo reverses only the action's changes and refunds its price, following report 09 section 4.5 (patches, preflight, seals at simulation events) |
| F10 | Shared hooks | One scheduler defines the order around the existing `Sim.step` to `Town.endMonth` path (report 09 section 4.6). Keep one settlement per month, a saved news log with a jump to the place, and one helper that shows a lock and how to unlock it |

The plan's small bugs are fixed in the round that touches them: free Bulldoze in debt (F5), loading
stepping the simulation and unsaved fires (F8), whole-town undo (F9).

### F8: read the town without advancing it

1. **Extract the figures first** (report 09 section 4.3). Reuse the calculation in `Sim.step`
   for population, capacity, sector jobs, labor, demand, income and upkeep. Include jobs, workers
   and unemployment by road network. Preserve the timing: demand uses the population before
   occupancy changes; the bill uses that population and the worker count after staffing. With
   the same seed and actions, the extraction alone must leave the tick-by-tick results unchanged.
2. **Hand off one example.** Commit the read-only values for a town with two disconnected road
   networks: homes without reachable jobs on one and unfilled jobs on the other. The demand bars
   use the town totals; the inspector uses the selected building's network. Once this example and
   its interface are merged, the catalog and interface lane can start 3.1 and 3.2 without editing
   `sim.js` or waiting for the rest of F8, F9 or F10.
3. **Refresh on load and paused edits.** Replace the extra simulation step on load with a refresh
   of derived figures. Repeat it without changing occupancy, random streams, clock, funds or events.
   Save one tick before December closes. Reopening paused in the browser and loading in Node must
   show the same figures and no payment. The next tick closes December once, enters January and
   applies the net only in Budget mode. Cutting a road while paused updates local job advice.

### Live figures and closed months

- **Interface:** keep the on-screen monthly forecast live (`income - upkeep`), including after
  edits and Undo. Do not replace it with the last settled bill.
- **Balance analysis (B1):** reuse the ledger subscribed through `Town.on`. The `month` event
  names the new month; `net` belongs to the one just closed. Use the town's current statistics
  for comparisons and adopt F8's snapshot when available. Never recalculate taxes in the tool.
  At B1 integration, compare identical replays with and without an extra observer. Monthly
  results, funds and town state must match. Record the revision, seed, settings and actions,
  and flag local changes to the core, the balance tool or its shared helpers in `tests/fast/lib/`.
- **Undo (F9):** reverse only the purchase or edit, never a settled month. Reconcile funds
  using purchases and undo/redo changes as well as monthly nets.
- **Scheduling (F10):** `Town.endMonth(net)` remains the only place that advances the calendar,
  pays the net in Budget mode and emits `month`. Scheduled features use this path, not another
  timer. Reading the result must never trigger a second settlement.

## Part 2: renderer lane

G1 can start after S is merged and Rob approves the renderer split, independently of the core
and balance work. The renderer has its own session, branch and worktree.

| Round | Purpose | Done when |
| --- | --- | --- |
| G1 | Frame list on the canvas renderer | The scene walk emits sprite and effect records and the canvas back end draws them; screenshots identical to F2's; `render.js` and `sprites.js` split |
| G2 | WebGL2 sprites | Atlases (a texture array per sprite size) painted by the existing art code, spread over frames or in a worker; one instanced draw in back-to-front order; dusk in one pass; behind a switch. Compare pixels with canvas in the same run, within an anti-aliasing tolerance. [Measure speed separately](#performance-benchmarking) |
| G3 | The rest of the frame in WebGL2 | Ground tiles as textures; ripples, foam, street lights, particles, data views, previews, selection, status icons and screenshots; context loss handled |
| G4 | Rob looks | WebGL2 becomes the default if Rob agrees; canvas remains the fallback |
| G5 | Ground on the GPU | Terrain, water, roads (with the 3.8 bridge look), shadows and data views drawn directly; the WebGL2 path drops the ground image cache |

Part 2 is done (as the plan defines it) when screenshots match the canvas version, a developed large
city runs at 55–60 fps by day, dusk and night, and turning, zooming or placing never hitches for
more than a couple of frames, measured with the bench scenarios on Rob's laptop. The lane then
continues with 3.8 bridges, 3.7 variety and feature art, as in the plan's order.

## Lanes, merging and checkpoints

| Lane | Start condition | Owns |
| --- | --- | --- |
| Renderer | S merged and Rob approves the split | `src/view/`, G1 to G5, then feature art and animation |
| Core | F6 and the initial F7 catalog merged | F8 to F10 in order, including `sim.js`, `town.ts` and the shared helper `tests/fast/lib/towns.ts` |
| Catalog and interface | First F8 snapshot and example merged | Remaining F7 data and descriptions, then 3.1 and 3.2 in `src/ui/` while core work continues. Use art keys, not edits to the renderer |
| Balance | F6 available | B1 and follow-up measurements outside the game. Compare like-for-like runs on the same revision. No other lane waits for these results |

**Integration.** One owner per shared file. The coordinator merges each shared interface and
example before dependent contributors branch from it. Use a branch and worktree per contributor;
sequence edits that need the same file. Keep branches short, hours rather than days. Contributors
put handoff notes in their commits. Only the coordinator updates `AGENTS.md`, `README.md` and
`docs/status.md` at integration, merges into `main` and runs the full suite after each merge.
Push only with Rob's approval; Actions publishes after the checks pass.

**Sheep trades (3.3).** Agree on the receipt fields before finalizing F8's per-building save
format. Build the feature after the menus and descriptions. Start from one Shop trade with two
distinct records:

- **Saved receipt:** the farm tile and trade number identify the exchange. At month close the
  simulation records the partner, closing month and item (a secondhand fiddle) and adds it once.
  The barn and news log read this outcome.
- **Temporary trip:** the renderer owns the flock, route and animation timing. Never save the
  route or award anything on arrival. A blocked road, missing Shop, reload or skipped animation
  must leave the receipt and item intact.

Use placeholder art for the first playable trade. Add a fifth or sixth effort only when the
sample lets it finish independently. Keep Rob's checkpoints: Pages (F3), the renderer split
after S, the first playable menus and features, and approval before WebGL2 becomes default (G4).

## Test and measurement tiers

- **Fast (under a minute, Node):** unit tests, short seeded scenarios, invariants, determinism and
  save round trips. Run filtered to the area being changed, and in full in CI.
- **Slow (each merge):** seeded replays of fixed input traces, the large town, Playwright screenshots
  and smoke tests, and the bench scenarios compared with the previous merge: frame and hitch
  timings on a local GPU, simulation CPU per fixed run, month-close time and save size.
- Screenshot goldens are compared on Rob's laptop (Edge, real GPU); CI compares digests and runs
  smoke tests, since its software rendering differs slightly in pixels.

### Performance benchmarking

1. **Reserve the machine.** The coordinator schedules one benchmark at a time across all sessions
   and worktrees on the same computer. Before warm-up, confirm that other benchmarks, heavy balance
   simulations and browser-intensive jobs have finished. Queue new ones until the comparison ends.
   Ordinary coding and review can continue.
2. **Take a fresh G1 baseline.** The original G1 and F6/F7 profiles overlapped, so their timings
   are provisional. Measure G1 with Canvas again before judging G2 with WebGL2. Keep non-renderer
   code, city seed, scenario, camera settings, viewport, browser and warm-up identical. Use the
   same laptop plugged in at the same power setting.
3. **Run both orders.** Time G1 then G2, then repeat with G2 first and G1 second. Record the
   revision, active renderer, start and finish times and run order for each profile. Compare frame
   rates, frame times and hitches within each pair. If the winner changes with the order, report
   the result as inconclusive.
4. **Flag interference.** If competing work overlaps a run, mark that comparison provisional.
   Repeat it on a quiet machine before claiming a speedup or regression.

## Risks and notes

- Characterization screenshots fix today's pixels; a round that changes pixels on purpose updates
  them in the same change, with a note.
- CI has no GPU: WebGL2 runs on a software renderer there, so CI checks correctness and the local
  bench checks speed.
- Keeping the canvas fallback costs some upkeep; the frame list confines it to the back end, and
  GPU-only effects (a water shader, bridge piers) can be simpler on the fallback.
- WebGL2 is in all current major browsers (Safari since 15). Mobile browsers can drop the WebGL
  context in the background, hence the context-loss handling.
- Rob's main local checkout has an untracked `AGENTS.md` and is behind `main`. Once a tracked
  `AGENTS.md` lands, `git pull` there will refuse until the local file is moved.
- Measurements come from one laptop in headless Edge; phones and other GPUs will differ.

## Appendix: measurements behind the renderer choice

Headless Edge 159 on Rob's laptop (Snapdragon X Elite, Adreno X1-85 via Direct3D 11), viewport
1664×1000 at 150% scaling. Developed cities at top speed. Scripts: `bench/profile.ts` (frame
rates, hitches, memory and costs; the starting figures are in `bench/baseline-large.json`) and
`bench/sprites.ts` (ways of drawing).

**Frame rate at the default zoom (day / dusk / night):**

| City | fps | Script per frame (day) | Sprite draw calls per frame (day / dusk) |
| --- | --- | --- | --- |
| Medium 64×64 (1,228 buildings, 11,200 residents) | 45 / 24 / 45 | 3.5 ms | 1,920 / 4,148 |
| Large 96×96 (2,890 buildings, 25,000 residents) | 24 / 12 / 24 | 13.3 ms | 4,037 / 8,764 |
| Either, zoomed in close | 60 | about 2.3 ms | about 450 |

- Simulation, traffic, particles and HUD cost under 1 ms a frame (simulation tick 0.46 ms on the
  large city; full recompute 2.3 ms). Drawing is the limit: on the medium city the browser's raster
  work on the GPU side; on the large city also the 12 ms of draw calls.
- Dusk and dawn (about 19% of each game day) draw every sprite twice.
- Stalls: turning 130–200 ms; zooming 130–270 ms (in the worst frame, 137 ms of 166 was the browser
  stalling while copying freshly drawn ground tiles to the screen); placing a building 33–50 ms.
- Large-city memory: ground tile canvases 70 MiB by day, 118 MiB at dusk and night; sprites 3–28
  MiB; JS heap 16 MB; save 89 KB; each undo snapshot about 510 KB (up to 60 kept).

**Drawing methods, whole map in view, one sprite per tile (the game's own sprites):**

| Map in view (sprites) | Current: separate sprite canvases | Canvas, one atlas | WebGL2, instanced |
| --- | --- | --- | --- |
| 64×64 (4,096) | 44 fps | 60 | 60 (script 0.14 ms, GPU 2.7 ms) |
| 96×96 (9,216) | 18 | 47.6 | 60 (0.19 ms, 2.9 ms) |
| 128×128 (16,384) | 9.5 | 23.2 | 60 (0.23 ms, 3.4 ms) |
| 256×256 (65,536) | 2.3 | 6.1 | 60 (0.63 ms, 6.8 ms) |

The canvas costs about 2.0–2.5 µs of main-thread time per sprite even from one atlas, so it cannot
hold 60 fps above roughly 7,000 sprites a frame. WebGL2 costs about 1% of that in script time.
ImageBitmaps gave no gain over canvases.

Options weighed and set aside: tuning the canvas only (about doubles large-map frame rates, then
hits the same ceiling); PixiJS (similar speed, but its scene graph fits the back-to-front frame less
directly, and it adds a dependency); true 3D with three.js (highest ceiling, but replaces the sprite
art and changes the look); a game engine such as Godot or Unity (rewrite of all ~7,750 lines including
art, multi-megabyte download, slower start); a WebAssembly language (no gain for drawing; the logic
it could speed up takes about 1 ms).
