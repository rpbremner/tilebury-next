# Tilebury development plan

December 21, 2026. Work in `rpbremner/tilebury-next`, not the original game. Start with [current status and decisions](../status.md) for what has shipped, what is local and what is still a design. The [technical plan](tech-rebuild.md) covers the rebuild. Its save reset was a one-time transition, not permission to discard newer cities.

This plan distinguishes decisions from possible implementations. An approved idea is not a release order. Keep changes small, follow [the build instructions](../../AGENTS.md) and give Rob something to play whenever a feature first works.

## Goals

1. **Fast, safe changes by AI agents as the game grows:** clear structure, type checking, tests and automatic publishing.
2. **Smooth in the browser as towns get busier:** 55 to 60 frames per second on a developed large city by day, dusk and night, with no hitches when turning, zooming or building.
3. **A reason to keep building:** a town should give the player something else they want to build, discover or watch. Let different choices produce different towns. Play, not a simulation score, decides whether that works.

## Ground rules for every feature

These are Rob's decisions.

- **Silly and visual beats complicated.** Tilebury should be fun to watch. Prefer a simple chance-based mechanic with a good animation to a system the player has to manage. Ship a small first version, let Rob play it, then grow what he likes.
- **Design the joke before designing the system.** Describe what the player sees happening in their town, in ordinary language. Let the inhabitants take an absurd situation completely seriously. Follow the premise one step further when that makes it funnier. Give the player enough evidence to discover the joke without explaining it. Do not require dialogue, signage, headlines, mechanical benefits, numerical triggers or reversal conditions unless they are essential to the idea itself.
  - If words help, give them a believable speaker and a reason to exist in the town. A news report can reveal something the player missed rather than captioning the action. Let the speaker and situation set the voice, not sound preferences from older briefs or reports.
- **No chores.** Nothing needs a click to resolve. Fires, events and the like are handled automatically by what's built; if something is missing, the alert says what to build and where.
- **Hidden odds.** Never show probabilities or chance meters.
- **Locked things stay visible.** Explain locks in the Encyclopedia and on building choices. Music is for playback, not for browsing locked recordings.
- **Every building says what it does and when to build it,** before it's placed, on touch screens too.
- **Keep it easy to play.** Support touch on phones. Serve the game over HTTP or HTTPS. Never touch the original game's storage. Back up this game's v1 city instead of loading it; upgrade v2 and later supported saves without advancing the clock or replaying rewards.
- **New effects need a working building** (a road and staff). Leave existing buildings' effects as they are unless a feature needs to change them.
- **Text:** use concise American English and fictional names. The lab must not use names, places or creatures from Stranger Things. Tilebury is M-rated. Let people see what is happening without explaining the joke.

## Part 1: Foundation

The foundation is in place. Preserve these guarantees as the game grows.

| Piece | Why | Done when |
|---|---|---|
| The plan in the repository | Every agent starts from the same facts | This file and the reports listed under References are in `docs/plan/`. A short `AGENTS.md` gives the commands, the code layout, the rules that must always hold, and where the plan lives. |
| Tests and benchmarks in the repository | Agents can check their own work | The real simulation runs at fixed steps, with golden replays, invariant checks (money adds up, building IDs and footprints agree, occupants fit) and save round trips. Compare day, dusk and night in four rotations plus a data view. Measure performance separately. |
| Seeded randomness | Exact replays in tests; chance results that can't be rerolled | The game's random calls use named, seeded streams, and the same seed and inputs give the same results |
| ES modules, bundled by esbuild | Explicit dependencies instead of one shared global scope and script order | Serve the bundle locally with `npm run dev`; the simulation loads without a browser |
| TypeScript, gradually | Catch mistakes before they run | Type checking runs on every change. Files move to TypeScript as they're rewritten, building data and the save format first. |
| Automatic build, test and publishing | Check a release before it goes live | GitHub Actions builds, tests and publishes `main` to GitHub Pages after an approved push. Local commits do not publish. |
| Buildings as data | Farms, levels, unlocks, parks, menus and descriptions all need it | One catalog holds each building's size, levels, unlock rule, purpose text, effects and art. Menus, tooltips, the inspector and the simulation read from it. Art caching leaves room for levels, facing and growth stages. |
| Versioned saves | Every new feature adds state | Saves carry a version and upgrade steps. Per-building state (farm progress, levels), active fires and the news log are saved. Loading refreshes town figures without advancing time or collecting a month's income. A damaged or newer save is never overwritten. |
| Undo that reverses only the action | A construction edit must not erase later earnings | Undo puts back only what the action changed and refunds its price; everything else keeps its current state |
| Shared hooks | Features plug in rather than each inventing its own | There's one place where monthly and scheduled things happen, and a saved news log any feature can write to, with a jump to the place. There's also one way to show that something is locked and how to unlock it. |

## Part 2: Renderer

1. **Released:** WebGL2 draws the whole scene by default after Rob's comparison. Preserve the Canvas fallback, scene order, mixed lighting and the dawn/dusk placement fix.
2. **G5.3, shared appearance:** House growth, changes of farm use and reversible facades need consistent artwork, shadows, picking and selection in both renderers. Temporary effects must not change permanent geometry or saved levels. This does not activate any city reaction.
3. **Still open:** measure the G5.1 profiler's own overhead before deciding how to reduce rotation and zoom hitches. Direct GPU drawing of terrain, water, roads, bridges, shadows and data views is separate from G5.3. Keep the bridge work in 3.8.

**Done when** screenshots match the canvas version, the large-city target in Goals holds by day, dusk and night, and turning, zooming or placing never hitches for more than a couple of frames.

## Part 3: Features

### 3.1 Build menu and RACI demand
- **December 20 play decision, implemented locally:** both bars and menus follow Residential (Homes), Agriculture, Commerce, Industry. Only the Farms heading changes to Agriculture. Offices stay in Commerce. Keep services, recreation and transit in City Statistics, not additional demand bars.
- Activating a bar by mouse, touch or keyboard opens details only. No construction shortcuts or “Click to open” hints. The toolbar builds.
- R compares jobs with job seekers, A compares residents with local food before imports, C compares commercial jobs including offices with population, and I compares industrial jobs with population. C and I guide, not compel, development. Show negative demand in red.

### 3.2 Clear purpose (Rob's request)
- Explain what the selected building does, when and where to build it, and what it costs to buy and run. Use its own catalog numbers. Do not repeat the heading, recommend an unrelated building or confuse pollution generated with exposure at a home.
- This shows before placing on touch screens too.
- The inspector's job and worker notes use the building's own road network, not town-wide figures.
- How to play opens at the top with short topics, search, details and Back. The Encyclopedia lists buildings, tools, levels, trade goods, transformations, songs, effects and discoveries. Show what each does, availability and how to get it, without revealing hidden odds.

### 3.3 Agriculture, sheep trading and music

**Agriculture approved December 20, implemented locally.** Six tools replace the nine choices in `d51f5f8`. Version 6 preserves existing Sheep Farms. Livestock still growing in an older save matures as Livestock.

- Offer only Crop Farms and Livestock Farms in three sizes each (2x2, 3x3, 4x4), even in Sandbox. Crops stay crops. New Livestock can become Sheep by hidden chance. The local build makes a single repeatable draw at first maturity, independent of trades, never on load or for an already mature farm.
- Use existing growth and staffing. Equal-sized working Crop and Livestock Farms have equal food potential. Count local supply against actual residents, not empty capacity. Sheep keep producing food while trading. Every change of use ends production on that plot.
- Grocers automatically cover shortages; surplus leaves automatically. Neither adds a city expense, windfall, starvation, happiness effect or growth restriction. No inventory or manual deliveries. A processor can benefit from a farm without being required or consuming the town's meals. Local production is not a measure of neighborhood delivery.
- Keep existing farms, IDs, stages, trade clocks (including due trades), receipts, partners, transformed history, news and earned music. Protect settled changes from Undo. Yields, odds and bar scaling are illustrative, not balance targets. Watch whether many small plots dominate and whether the extra step makes Studios too rare.

**Preserve the existing trading loop:**

- **Trading.** Every two working months a grown Sheep Farm trades with an eligible partner on its road network. A due trade waits if none is available. The illustrated flock shows the trip.
  - Items depend on the building: from a Shop, a secondhand fiddle, a deck of cards or a garden gnome; from an Office Tower, a drum machine, stock certificates or a cracked laptop.
  - Better items appear as the town grows.
  - Each item leans toward music, money, space or weird.
  - A pop-up shows the item, the farm's inspector lists what's in the barn, and the news log records the trade.
  - The farm gets the item exactly once, when the month closes. The flock shows the trip. Cutting the road, demolishing the Shop or reloading can interrupt the animation, but can't cancel or repeat the trade.
- **Transformation.** From the third trade, any trade may transform the farm; by the sixth, it will.
  - The result is chance, weighted by what's in the barn. It's usually ordinary (a wool mill or a petting farm), sometimes a special.
  - The farm changes in place, across its whole plot, with a puff of dust and scattering sheep.
- **Specials.** These come only from sheep farms. They can repeat; chance keeps them rare.
  - **Casino:** monthly income while working in Budget mode, and neon at night.
  - **Music Production Studio:** unlocks the next locked song once per spot on the same map seed and size, with music notes drifting off it.
  - **Space Center:** launches a rocket every so often.
  - **Evil Research Lab:** fog, flickering street lights, an odd hum and a glow at night, with no effect on money, happiness or growth.
- **Instrumental soundtrack.** Keep Meditative Drift, Liminal Drift and Gentle Drift free. Each distinct Studio award unlocks the next of 12 recordings, even with music off. No shortcuts in Sandbox or playtests. Menu > Songs offers playable recordings. The Encyclopedia lists all 15, their genres, lock status and how to earn the next one.
  - Phase Drift is unlock 2 and its longer alternate is unlock 8. They replace both Split Rail recordings without changing saved IDs. Earned songs persist across cities in the same browser. Keep the marked listening list in sync with the selected takes.
- **Fixed results.** Results come from a seed (the map, the farm's tile and the trade number), so Undo, reloading or rebuilding can't reroll them or unlock extra songs.
- **Tuning.** Numbers and item lists are starting points, to tune after Rob plays. Keep item text in data so it can be rewritten.
- **Not in scope:** choosing partners or trades, previewing the next trade, bad-luck guarantees, one-per-town limits, a collection panel, or hay and adjacency bonuses.

### 3.4 Progression (report 4)
- **Released:** only Houses grow, from Cottage to Family Home to Townhouses. Capacity and tax value rise with level. The illustrated inspector explains progress, local requirements and possible decline. Show taxes in Budget mode only. Keep the saved `building.house.level` independent of style and farm growth.
  - Rob plays Houses before extending levels to apartments, shops, offices, malls or factories.
- **Local:** the highest population milestone reached sets the title, from Hamlet through Village, Town, Large Town and City to Metropolis. Titles open new Industry and Services tools without taking away earlier buildings.
  - Locked buildings show in the menu with what unlocks them, and a title chip shows what the next title needs.
  - Sandbox can unlock ordinary building tools. It never grants songs, sheep specials or a way around 3.3.
  - Titles are separate from scoring and well-being.
- **Culture:** occupied Smokestack Lofts build Culture over time and unlock increasingly ambitious works of art (3.7). Show progress in City Statistics and the build menu, without another demand bar. Other ways to attract artists in clean cities remain open.
- **Not zoning.**

### 3.5 Random events (report 6, first event playable locally)
- Squirrels briefly slow ordinary traffic on roads by a park, with a small local happiness dip, start and end reports and a separate Odd events switch. Emergency vehicles still get through. Park Street opens during a visit. Forced release is for development checks, not the production menu.
- Scenes are short and visible, and end on their own: no fire, ruins or chain reactions, and no clicking to shoo anything.
  - Here, "no chain reactions" means a random event must not set off other events. It doesn't rule out a visible comic follow-up that the player can trace back to what they built.
- After Rob plays it, he strikes from the report's 26 scenes. Add the ones he keeps, with random timing.

### 3.6 Stadium match days and Town Hall taxes (report 7)
- **Match days** run on a visible schedule:
  - Crowds drive in on the real traffic.
  - Ticket money comes only from fans who arrive before kickoff.
  - Nearby shops get busy.
  - A win or a loss swings the town's mood.
  - Floodlights turn on during play at night. The Budget gate is paid once at full time.
- **Local Town Hall:** compare Low, Normal and High before changing resident and worker taxes in Budget. Higher taxes mean less happiness. A temporary closure suspends the choice; removing the last Hall clears it. Keep the existing happiness radius unless Rob changes it.

### 3.7 Buildings and parks (report 2)
- **Local:** Houses face their street, have varying night windows and use 12 styles, including the original six. Older Houses keep their style. Neighboring park lawns join up. Wider architectural variety beyond Houses, including Apartments, remains separate.
- **Bigger parks,** 2x2 to 4x4: Town Plaza, Sports Field and Woodland Park. The local build varies reach, attendance and site benefits. No pollution filtering.
  - Check in play whether a big park is more attractive than filling the same space with single tiles. No new cap is assumed.
  - Parks shouldn't clear wild trees.
  - No 5x5 parks: toolbar icons break above 4x4.
- **Public Art (working name).** In this build a shelf under Services offers Street Sculpture, Sculpture Garden, Monument and Fountain. Culture unlocks the works in both modes without being spent. Finished art has no added happiness bonus and does not remove smoke.

### 3.8 Bridges (Rob's request)
- Roads over water should read as bridges in all rotations, by day and night:
  - a deck with visible thickness
  - piers into the water
  - railings with posts
  - solid ends at the banks
- Implemented locally in both renderers, without changing costs or routing. The separate GPU ground work is still open.

### 3.9 City Statistics and Residents (approved design)
- Open details from Population, Jobs, Happiness, Finances and Demand. Happiness opens Residents. Demand opens statistics only, including on touch.
- Rob wants citizens to riot below 10% happiness. The local implementation uses the rounded citywide reading in an occupied town and ends on recovery. It adds no fee or permanent damage. Geography and further consequences are not settled.
- First extend placement hints and add a Smoke map **without changing balance**. Show affected homes and residents, distinguishing more smoke for an already exposed home from first exposure. Use the same underlying figures on the map and in the inspector.
- Residents shows changes, map links, why happiness changed, overlapping problems, annual outcomes, trends and comparisons by home type and road network. The six topics are Jobs on these roads, Factory smoke, Parks nearby, Working shops nearby, Crime and fire, and Roads and traffic. Show missing or locked readings as such, not zero. Version 6 retains up to 24 monthly readings. Live comparisons start afresh after reopening.
- Name neighborhoods automatically and share the names with News and complaints. Explore both Places to meet and a clinic in the actual town. Add later topics only alongside visible activity. No separate well-being index, goals or medals now.
- **Separate gameplay decision:** make nearby retail consistent. Happiness currently includes offices and idle retail; House growth requires a working Shop or Mall. The proposed resolution counts working Shops and Malls for both, offices for jobs only. Applying the road, staffing and no-fire test to Town Hall, Stadium and factory smoke as well, excepting parks, trees and water, still needs agreement. Do not adopt it as part of a display change.

### 3.10 Industry (shortlist approved for in-game play)
The nine local roles are Factory, Machine Shop, Wrecking Yard, Cannery, Fireworks Plant, Cement Works, Freight Yard, Shipyard and Optics Plant. Operating income follows the crew and site. The optional Cannery pairs with one nearby working Crop or Livestock Farm, Orchard, Fish Farm or Greenhouse on the same roads. Cement benefits from a rise, freight from an exit, and shipbuilding requires open water. No mandatory chains, rival town or replacement of earlier choices with strictly better ones. Variants, returns, prices, unlocks and timing need play.

### 3.11 Services (direction approved)
Use recognizable institutions whose placement matters. No buildable Supper Hall, generic bonus for every service or separate comparison demo. One Services button has Safety & Care, Transit, Parks & Recreation, Culture & Shows, Civic & Learning and Public Art. Local choices include:

1. Match days and Town Hall taxes (3.6), joined lawns and larger parks (3.7).
2. Neighborhood Clinic, Public Pool and Bus Depot.
3. Art School, City Museum, Amphitheater, Farmers Market, Public Library and Elementary School.

These are playable candidates, not final rates or a locked roster. Market occupancy effects, changes to House requirements and education tax effects are not approved by this list. The Clinic, Library, School, Art School and Bus Depot still need an effect of their own that residents would notice. Since December 23, 2026 the Art School earns Culture, and some of the homes in 3.15 wait for the other four.

### 3.12 How the town reacts (visual selections, not live)
Factory Row is playable locally. Rob asked for smaller billows and independent delays, not an automatic pair of instant reactions. Get his reaction at ordinary zoom before extending the other four families. Riots and odd events are separate.

| Selected family | What the player sees |
|---|---|
| Complaints A | Green sweaters, gold jewelry, mustard-yellow forms, the truck and furnace, a cloud and a stained sheet. |
| Smokestack Lofts A | A loft district in the smoke, with visible artists carrying no tiles. Keep the underlying building level. See Culture in 3.4. |
| Gridlock | Ordinary jams or one of nine scenes: Drive-In, Aerobics, Stretcher, Assembly Line, Traveling Car Wash, White-Tablecloth Hoods, Airlift, Par-Three Commute or Barbers. Persistent jams can attract businesses: six treatments for the first two scenes and six paired with the others. Not all at once. |
| Independence A and I1 | Border post, peaceful early reconnection or late trench war, evacuation, one-time cleanup cost on reconnection and a memorial. |
| Park scene B | Open-air drug scene, parked squad cars, officers chatting with campers and a stakeout targeting wealthy jaywalkers. |
| Vanity B | Surplus spent on gold streets, theft and replacement crews. |

The target is for each family to appear in more than half of developed large-map playthroughs, not for each variant to appear or for each opportunity to succeed. Exact triggers, probabilities, costs and selection are open. The ferry, mayoral statues and roll-up crosswalk are out.

### 3.13 Channel 3 and Channel 6 (playable locally)
Use the same town log for two opposing interpretations, not duplicate events. One top-right control expands from an unread pill to one story with a desk line to a full feed. Never put the channels side by side. Coordinate with the inspector. Glide and zoom to the location, check the site's identity and offer a return to the previous view.

Channel 3 is hard right, Channel 6 hard left. Each headline makes a clear, plausible, exaggerated point on its own. Occasional rivalry is welcome. Do not spoil visual surprises or announce every obvious recurring scene. Exclude rejected scenes from sample stories, location data and artwork; retain the war memorial and gold streets.

### 3.14 Town score (separate design question)
Explore population, happiness, Culture and cash as board-game-style inputs. No formula is approved. Happiness already affects population, occupied lofts can keep earning Culture, and Sandbox has unlimited funds. Keep titles and descriptive well-being separate. The earlier leaderboard request is deferred, not canceled.

### 3.15 City catalog (requested and approved for publication December 23, 2026)
Rob asked for more content in every category but Industry, "research-backed" and better than what was there, with progression, unlocks and balance in mind. The 29 buildings follow a few rules worth keeping for the next ones:

- **One rule each, about what's around it, that can be read off the map** and that the preview states before you build. Rivals share customers, so a second one belongs somewhere else.
- **A reason to unlock it.** The late titles have the grandest buildings: a Commuter High-Rise and a University at City, and a Penthouse Tower, Corporate Headquarters and Opera House at Metropolis.
- **Real, recognizable places with fictional names,** at most 4x4. No chores, no hidden odds and no second version of something the game already has.
- **Sight gags react to what the player built nearby** and are never explained. No words, letters or numbers on signs.
- **A checked fact in the Encyclopedia** about why the place works as it does.

| Menu | New |
|---|---|
| Homes | Storefront Apartments, Courtyard Apartments, Retirement Village, Waterfront Homes, Commuter High-Rise, Penthouse Tower |
| Agriculture | Orchard, Bee Yard, Fish Farm, Vineyard, Corn Maze, Greenhouse. They earn a little money and need nothing from the player |
| Commerce | Gas Station, Diner, Supermarket, Movie Theater, Nightclub, Hotel, Broadcast Center, Corporate Headquarters |
| Services | General Hospital, Coach Station, Metro Station, Boardwalk, Observatory, Opera House, University, Wind Sculpture, Field of Light |

Considered and left out: buildings that need a movement or placement system of their own (Regional Airfield, Fireboat Station, Footbridge) and near-doubles (Aquarium, Symphony Hall, Department Store). Laundromat, Day Care, Bookstore and Motel are good small ideas for a later round.

## Order and checkpoints

- **December 20 authorization:** the G5.3 and soundtrack release was published at `d51f5f8`. Rob subsequently authorized local development toward Milestone C using subagents in Coordination, not a new publication.
- Retired conversations and existing worktrees are not active assignments. Coordination owns `main`, shared examples and the measurement schedule. One owner per shared file; integrate one change at a time. No separate modularization round.
- Parallel work may proceed once its inputs and owner are agreed. Use the two-network town, Meadowbank and Market Street examples for shared behavior. Keep view-only changes separate from balance changes. Rob judges new features in play.
- Keep the G5.1 diagnostics comparison separate from B3's paired Budget openings. Preserve historical results. The old pre-farm baseline cannot answer questions about the current economy. No tuning from a scope preview.
- Keep timing legible at 4x speed. The local expansion checks covered paused crime data, the New city seed and replacement warning, and Help shortcuts. Keep these behaviors when revising the interface.

## Deferred

Utilities, additional crime incidents, zoning, a browser database and multiple save slots are not part of this round.

## References

See [the plan index](README.md) for reports in this repository. The later decision records, catalogs and prototypes are kept separately. The well-being report is on the local design branch, not a production feature.

- **Reports 02, 03, 04, 06 and 07** (`reports/`) hold the detail for 3.7, 3.1, 3.4, 3.5 and 3.6. Where a report differs from this plan, this plan applies; for example, events never need a click.
- **Report 09** (`reports/09-farm-sheep-plan.md`): its section 4 lists engineering traps worth knowing, covering saves, undo, music locks and refreshing a building that changes form. Ignore its sheep design and build order, which section 3.3 here replaces.
- **`game-overview.md`** describes the original game at `45f9251`, not the current release.
- **Superseded:** `sheep-trading-plan.md`, the next steps in `synthesis.md`, and `archive/development-plan-v1-2026-12-17.md`.
