# Tilebury development plan

December 17, 2026. Work in `rpbremner/tilebury-next`, not the original game. [The technical plan](tech-rebuild.md) records the rebuild's save and launch requirements and the engineering steps behind this plan.

This plan says what to build, why, and in what order. How to build it is up to you: propose an approach, keep each change small, and check with Rob where noted. Work in short rounds that each end with something merged and tested, and give Rob something to play whenever a feature first works. Rob's build rules are kept outside this repository; `AGENTS.md` summarizes the ones that apply here.

## Goals

1. **Fast, safe changes by AI agents as the game grows:** clear structure, type checking, tests and automatic publishing.
2. **Smooth in the browser as towns get busier:** 55 to 60 frames per second on a developed large city by day, dusk and night, with no hitches when turning, zooming or building.
3. **New play:** sheep farms first, then the features in Part 3.

## Ground rules for every feature

These are Rob's decisions.

- **Silly and visual beats complicated.** Tilebury should be fun to watch. Prefer a simple chance-based mechanic with a good animation to a system the player has to manage. Ship a small first version, let Rob play it, then grow what he likes.
- **Design the joke before designing the system.** Describe what the player sees happening in their town, in ordinary language. Let the inhabitants take an absurd situation completely seriously. Follow the premise one step further when that makes it funnier. Give the player enough evidence to discover the joke without explaining it. Do not require dialogue, signage, headlines, mechanical benefits, numerical triggers or reversal conditions unless they are essential to the idea itself.
  - If words help, give them a believable speaker and a reason to exist in the town. A news report can reveal something the player missed rather than captioning the action. Let the speaker and situation set the voice, not sound preferences from older briefs or reports.
- **No chores.** Nothing needs a click to resolve. Fires, events and the like are handled automatically by what's built; if something is missing, the alert says what to build and where.
- **Hidden odds.** Never show probabilities or chance meters.
- **Locked things stay visible.** Locked songs and buildings appear in their lists with a lock and a plain instruction for unlocking them.
- **Every building says what it does and when to build it,** before it's placed, on touch screens too.
- **Nothing breaks for current players.** Old saves keep loading, the game still opens from disk, and it works with touch on phones.
- **New effects need a working building** (a road and staff). Leave existing buildings' effects as they are unless a feature needs to change them.
- **Text:** new text is in American English. Use fictional names only; the lab must not use names, places or creatures from Stranger Things.

## Part 1: Foundation

Players see no change apart from bug fixes. Keep the game's behavior identical, and prove it with the tests below.

| Piece | Why | Done when |
|---|---|---|
| The plan in the repository | Every agent starts from the same facts | This file and the reports listed under References are in `docs/plan/`. A short `AGENTS.md` gives the commands, the code layout, the rules that must always hold, and where the plan lives. |
| Tests and benchmarks in the repository | Agents can check their own work | The real simulation runs headless at fixed steps, with golden replays, invariant checks (money adds up, building IDs and footprints agree, occupants fit) and save round trips. Headless browser runs produce screenshots (day, dusk and night, four rotations) plus frame and hitch timings. The quick tests run in under a minute. The scripts and `plan.md` from Rob's earlier performance analysis are committed too (Rob can say where they are). |
| Seeded randomness | Exact replays in tests; chance results that can't be rerolled | The game's random calls use named, seeded streams, and the same seed and inputs give the same results |
| ES modules, bundled by esbuild | Explicit dependencies instead of one shared global scope and script order | One bundled script; the game still opens from disk; the simulation loads without a browser; replays and screenshots are unchanged |
| TypeScript, gradually | Catch mistakes before they run | Type checking runs on every change. Files move to TypeScript as they're rewritten, building data and the save format first. |
| Automatic build, test and publishing | Nothing broken reaches players | GitHub Actions checks types, runs the tests and publishes `main` to GitHub Pages. Rob switches the Pages source to "GitHub Actions" once. |
| Buildings as data | Farms, levels, unlocks, parks, menus and descriptions all need it | One catalog holds each building's size, levels, unlock rule, purpose text, effects and art. Menus, tooltips, the inspector and the simulation read from it. Art caching leaves room for levels, facing and growth stages. |
| Versioned saves | Every new feature adds state | Saves carry a version and upgrade steps. Per-building state (farm progress, levels), active fires and the news log are saved. Loading refreshes town figures without advancing time or collecting a month's income. A damaged or newer save is never overwritten. |
| Undo that reverses only the action | Today Undo rewinds the whole town and the treasury | Undo puts back only what the action changed and refunds its price; everything else keeps its current state |
| Shared hooks | Features plug in rather than each inventing its own | There's one place where monthly and scheduled things happen, and a saved news log any feature can write to, with a jump to the place. There's also one way to show that something is locked and how to unlock it. |

## Part 2: Renderer (after S and Rob's approval of the split)

A separate analysis measured the current drawing on Rob's laptop. Every building, tree and car is a separate canvas call, drawn from 100 to 450 separate images, and dusk draws every sprite twice. Turning or zooming redraws cached ground images, causing hitches of 130 to 270 ms, and a large map holds 70 to 118 MiB of that cache. Most features below add sprites (more looks, levels, farms, crowds, squirrels), so drawing moves to the GPU:

1. **WebGL2 sprites.** The existing art code paints into shared textures, and each frame is one batched draw in the same back-to-front order, with dusk in a single pass. The canvas renderer stays as a fallback. Rob looks at it before it becomes the default.
2. **Ground on the GPU.** Terrain, water, roads, bridges, shadows and data views are drawn directly, replacing the ground image cache.

**Done when** screenshots match the canvas version, the large-city target in Goals holds by day, dusk and night, and turning, zooming or placing never hitches for more than a couple of frames.

## Part 3: Features

### 3.1 Build menu and R/C/I bars (report 3; Rob asked for the bar tooltips)
- Split Work into Commerce (Shop, Office Tower, Shopping Mall) and Industry (Factory), colored to match the R/C/I bars. Add a Farms category. Clicking a bar opens its category.
- Each bar gets a tooltip with the actual numbers behind it and what they mean: R compares jobs with workers, C compares shop and office jobs with residents, and I compares industrial jobs with residents. Negative bars show red.

### 3.2 Clear purpose (Rob's request)
- Every building's tooltip and inspector says what it does, when to build it, and what it costs to buy and run, taken from the catalog and accurate. For example, today's Stadium would read: "Raises happiness of homes within 16 tiles by up to 14 points, for $200 a month."
- This shows before placing on touch screens too.
- The inspector's job and worker notes use the building's own road network, not town-wide figures.

### 3.3 Sheep farms (top priority)
- **Farms.** Crop, livestock (a mix of animals) and sheep farms, each small (2x2), medium (3x3) or large (4x4), in the Farms menu. A farm grows on its own over a few months through three looks. Farms give a few jobs and no pollution. Crop and livestock farms stay farms.
- **Trading.** Every couple of months, a grown sheep farm sends a little flock trotting along the roads to a random building it can reach, and the flock comes back with a silly item.
  - Items depend on the building: from a Shop, a secondhand fiddle, a deck of cards or a garden gnome; from an Office Tower, a drum machine, stock certificates or a cracked laptop.
  - Better items appear as the town grows.
  - Each item leans toward music, money, space or weird.
  - A pop-up shows the item, the farm's inspector lists what's in the barn, and the news log records the trade.
  - The farm gets the item exactly once, when the month closes. The flock shows the trip. Cutting the road, demolishing the Shop or reloading can interrupt the animation, but can't cancel or repeat the trade.
- **Transformation.** From the third trade, any trade may transform the farm; by the sixth, it will.
  - The result is chance, weighted by what's in the barn. It's usually ordinary (a wool mill or a petting farm), sometimes a special.
  - The farm changes in place, across its whole plot, with a puff of dust and scattering sheep.
- **Specials.** These come only from sheep farms. They can repeat; chance keeps them rare.
  - **Casino:** monthly income, and neon at night.
  - **Music Production Studio:** unlocks the next locked song and its genre, with music notes drifting off it.
  - **Space Center:** launches a rocket every so often.
  - **Evil Research Lab:** fog, flickering street lights, an odd hum and a glow at night, with no effect on money, happiness or growth.
- **Songs.**
  - Rob supplies new songs. Each song gets an ID and a genre, and new ones start locked.
  - The song picker lists every song, locked ones with a lock and an instruction such as "Turn a sheep farm into a Music Production Studio; farms that trade for music gear are more likely to become one."
  - The three current songs stay free, and unlocks carry across cities in the same browser.
- **Fixed results.** Results come from a seed (the map, the farm's tile and the trade number), so Undo, reloading or rebuilding can't reroll them or unlock extra songs.
- **Tuning.** Numbers and item lists are starting points, to tune after Rob plays. Keep item text in data so it can be rewritten.
- **Not in scope:** choosing trades, partner rules tied to road layout, previews of the next trade, bad-luck guarantees, one-per-town limits, a collection panel, and hay or adjacency bonuses.

### 3.4 Progression (report 4)
- **Levels.** Buildings level up on their own through levels 1 to 3, each with a new look, more capacity and more tax.
  - Start with houses: three levels, three looks, and an inspector checklist of what the next level needs (for example, happiness, nearby shops and jobs on its roads).
  - Rob plays that before levels extend to apartments, shops, offices, malls and factories.
- **Titles.** Town titles from Hamlet to Metropolis unlock buildings.
  - Locked buildings show in the menu with what unlocks them, and a title chip shows what the next title needs.
  - Sandbox gets an "All buildings unlocked" switch, on by default.
  - Titles never unlock sheep specials. Sheep items can use titles to measure how developed the town is.
- **Not zoning.**

### 3.5 Random events (report 6)
- Start with "Release the squirrels": a test button that sends squirrels onto the roads near a park, briefly blocks a few tiles and slightly dips nearby happiness. It comes with start and end messages, and an "Odd events" switch like the one for fires.
- Scenes are short and visible, and end on their own: no fire, ruins or chain reactions, and no clicking to shoo anything.
  - Here, "no chain reactions" means a random event must not set off other events. It doesn't rule out a visible comic follow-up that the player can trace back to what they built.
- After Rob plays it, he strikes from the report's 26 scenes. Add the ones he keeps, with random timing.

### 3.6 Stadium match days and Town Hall taxes (report 7)
- **Match days** run on a visible schedule:
  - Crowds drive in on the real traffic.
  - Ticket money comes only from fans who arrive before kickoff.
  - Nearby shops get busy.
  - A win or a loss swings the town's mood.
  - The floodlights light only on match nights; today they glow every night.
- **The Town Hall becomes where you set the tax rate:** higher taxes mean less happiness. Fit this with the level-based taxes from 3.4. Whether the Town Hall keeps its happiness radius is Rob's call; report 7 suggests dropping it.

### 3.7 Buildings and parks (report 2)
- **Variety first:**
  - buildings face their road
  - more looks per building type, houses and apartments first
  - lit windows vary between buildings
  - neighboring park lawns join up
- **Then bigger parks,** 2x2 to 4x4, each doing something different: for example, a plaza, a sports field, or a woodland park that soaks up factory pollution.
  - Set the park bonus so one big park beats many single tiles.
  - Parks shouldn't clear wild trees.
  - No 5x5 parks: toolbar icons break above 4x4.

### 3.8 Bridges (Rob's request)
- Roads over water should read as bridges in all rotations, by day and night:
  - a deck with visible thickness
  - piers into the water
  - railings with posts
  - solid ends at the banks
- This is drawing only, with no change to cost or routing. It's best done as part of moving the ground to the GPU, or sooner on the canvas renderer if that move is a while off.

## Order and checkpoints

**Four lanes can run in parallel.** Extract shared code in the round that first needs it. There is no separate modularization round. The key handoff is the first part of F8, not the end of the foundation.

| Step | Lane | What | Rob |
|---|---|---|---|
| 1 | Core | After seeded randomness (F6) and the first 13-building catalog (F7) are merged, start saves (F8), then Undo (F9) and scheduling (F10) | Switches the Pages source once |
| After S | Renderer and art | Use the shared drawing interfaces (S) for Part 2, then 3.8 bridges, 3.7 variety and art as features need it | Approves the split before G1 and looks before WebGL2 becomes the default |
| After F6 | Balance analysis | Compare building choices with doing nothing in the real simulation. Use its monthly results, without changing the economy or holding up development | Judges the tradeoffs by playing |
| 2, during F8 | Catalog and interface | Once the shared figures below are available, finish the catalog, then build 3.1 menus and demand bars and 3.2 descriptions and inspector | Tries the menus as soon as they work, including on touch |
| 3 | Features | 3.3 sheep farms | Plays when farms first trade, and again when they transform |
| 4 | Features | 3.4, houses that grow | Plays |
| 5 | Features | 3.5, the squirrels | Plays, then picks scenes |
| 6 | Features | 3.6, match days and Town Hall taxes | Plays |
| 7 | Features | 3.4, titles, unlocks and the other building levels | Plays |
| 8 | Features | 3.7, bigger parks | Plays |

- **First F8 handoff:** let the game read population, demand, income, upkeep and jobs and workers by road network without advancing time. Commit one example with two disconnected neighborhoods. The demand bars explain the town totals; the inspector explains the building's own neighborhood. Neither needs to wait for the rest of F8, F9 or F10.
- **Ownership:** one owner per shared file. The coordinator merges into `main` and updates the shared documentation. Contributors leave handoff notes in their commits. If two changes need the same file, do them in order.
- **Sheep farms (step 3):** share a saved receipt for a secondhand fiddle and a separate, temporary trip to the Shop. The barn reads the receipt. The renderer owns the flock and its artwork. Use placeholder art for the first playable trade. Split into a fifth or sixth effort only if the work can finish independently.
- **Rough sizes** in hours of build rounds:

  | Piece | Hours |
  |---|---|
  | Foundation | 10 to 18 |
  | Renderer | 7 to 13 |
  | Sheep farms | 6 to 11 |
  | Menus and descriptions | 3 to 5 |
  | Each other feature's first version | A few (the reports' estimates) |
  | All of it | About 40 to 75 |

  These are estimates of effort, not elapsed time. Parallel work can shorten the wait, but the number of sessions alone doesn't tell us how much.

## Bugs to fix along the way

| Bug | Fix with |
|---|---|
| Undo rewinds the whole town and the treasury | Part 1, undo |
| Loading a save runs a simulation step, so a month can be charged on load | Part 1, saves |
| Active fires aren't saved | Part 1, saves |
| Free Bulldoze is blocked while funds are negative | Part 1 (small) |
| A new toolbar group without a default tool crashes startup | 3.1 |
| Negative R/C/I bars never turn red (a CSS priority problem) | 3.1 |
| Touch players can't see descriptions before placing; tooltips leave out upkeep | 3.2 |
| The inspector's unemployment and worker notes use town-wide numbers | 3.2 |
| Stadium floodlights glow every night, even with no staff | 3.6 |
| Toolbar icons break above 4x4 | 3.7 (keep parks to 4x4) |
| Small: the crime map doesn't refresh after demolishing while paused; New City doesn't show the current seed and overwrites the only save; help leaves out `?` and Ctrl+Shift+Z | When convenient |

## Defaults to confirm with Rob when they come up

- **Timing:** one rule for scheduled things (trades, matches, events). Use game time, with a minimum real-time gap so 4x speed doesn't turn them into a blink.
- **Unlocks and repeats:** unlocked songs carry across cities, sheep specials can repeat, and Sandbox has everything unlocked by default.
- **Spelling:** Rob decides whether existing British spellings ("Colour the map", "flats") change.

## Not in this plan

- Utilities (report 1), crime incidents (report 5), and the score and leaderboard (report 8; Rob asked for one earlier). The score is the likely next feature after this plan.
- Zoning, a browser database, and multiple save slots (until the score needs them).

## References

These were kept in Rob's plan folder, outside this repository, and are copied into `docs/plan/`. The superseded files stay outside.

- **Reports 02, 03, 04, 06 and 07** (`reports/`) hold the detail for 3.7, 3.1, 3.4, 3.5 and 3.6. Where a report differs from this plan, this plan applies; for example, events never need a click.
- **Report 09** (`reports/09-farm-sheep-plan.md`): its section 4 lists engineering traps worth knowing, covering saves, undo, music locks and refreshing a building that changes form. Ignore its sheep design and build order, which section 3.3 here replaces.
- **`game-overview.md`** describes how the game works today.
- **Superseded:** `sheep-trading-plan.md`, the next steps in `synthesis.md`, and `archive/development-plan-v1-2026-12-17.md`.
