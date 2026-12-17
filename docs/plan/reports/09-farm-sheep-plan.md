Status: Full draft, December 17, 2026. Checked against cf4c7b3; final consistency review in progress.

# Tilebury: farms and sheep trading

## 1. What to build first

**Make the player’s move a city-building move.** Put a sheep farm near a working Shop if you want a Music Production Studio. Connect an Office Tower and the farmer can trade for financial services instead. One more road can change the farm’s next deal. The farmer does all the trading. You can see what came back, what that makes possible and what you could change before the last deal. You cannot order a Studio.

1. **Play two versions of that choice on paper now** (section 5). The risk is that you watch the farmer but never change your town. If you would not try another layout, step back and rethink the choice before building anything.
2. **Prove the smallest loop, then put it into the city safely.** First use the actual trade rule on a disposable two-street test. Before live cities can trade, make loading and inspecting a city cost zero time, give a plot a permanent identity, make Undo edit only what you built, and give a month exactly one place to settle deals, money and discoveries. Put the building facts, news and locks on screen. Sections 3 and 4 are the rulebook and the engineering handoff.
3. **First playable town:** one 3×3 sheep plot option, a Shop and an Office Tower as partners, three automatic exchanges, then a working wool mill, Casino or Music Production Studio on the same land. Simple art, the inspector, a saved history, a real Casino payment and the Studio opening new music in the existing song picker. Play it with an ordinary result as well as a spectacular one. No van required to decide whether to continue.
4. **First release, only if that works:** agriculture and livestock in three sizes, sheep as a livestock specialization, six partner types, all four specials including the Space Center and the unsettling lab, visible trade trips and finished art. Then score and a local leaderboard. No general zoning, utility networks, town-wide leveling, manual offers, disaster chores or online service on the path to sheep.

**What changes from the draft:** keep the growing plots, the barn and the surprise. Replace a random partner, a random end date and a random reward with **readable partners, three receipts and one surprise**. Protect the first music discovery against a long run of misses. Separate finding a building from being allowed to place it, and owning music from choosing what plays. The van shows a deal; it never decides one. A seed protects the draw, not the entire city simulation. The draft’s list of foundations becomes a set of changes with tests and a merge order, not a promise that a save extension and a few tables will do it.

These are proposed defaults, not findings about enjoyment or balance. Rob’s variable-reward hypothesis is worth testing against a real opportunity cost: the lot, the investment and the other use of that road.

## 2. What holds up and what needs to change

**The draft has the right reward and the wrong place to take the risk.** A cheap paper turn needs no saves. The first version that can touch a real city does. A disappearing farm is not just a new sprite. A single change can alter jobs, a road network’s staffing, a music entitlement, a unique building, three months’ worth of news and what Undo is allowed to do. None of that should depend on a car arriving, a toast being visible or a music file loading.

- Keep automatic growth, no odds, one transformation on the original land and a useful ordinary result. Cut choosing between offers. Giving out specials at town titles, even as the fallback design, breaks the sheep-only rule. The late update to the draft already fixes the odds instruction; apply it to the paper test too.
- “Any square size” is true of parts of `World`, not the path from a tool to a ghost to a save. A saved building has neither a stable ID nor an explicit size. Undo copies entire records but would share nested arrays. Fire creates a **different** ID, and loading a city can itself charge a month. Fix these before an outcome can matter.
- Elapsed time in the draft is not a promise. With the first deal four months after six months of development, deals three through six land at months 18 through 30: 144 to 240 game seconds, before staff or route delays. At 4x the upper end alone takes a minute. A visible number of completed deals is a better clock.
- The draft alternates between city unlocks and player unlocks. Give each one owner. Once per **standing** special prevents stacking; once per **first discovery** prevents farming rewards. A demolished Studio must not make a record disappear or a replacement impossible.

| Earlier work | Use for sheep | Correction or limit |
|---|---|---|
| 01. Utilities | A bridge joins job markets. Reuse that road test and show local shortfalls. Fix loading, paused estimates and free Bulldoze in debt. | A geometric influence circle or the mere presence of a road is not a trading route. No need to buy a generator, water supply or garbage service first. |
| 02. Buildings and parks | Reuse the procedural models, square footprints, distinct silhouettes and data for building effects. | No present sprite collision. Type 17 starts above the decoration keys. Stages need a wider key **and** a way to retire old ground shadows. The icon scale stops at 4; keep 5×5 out. A displayed kind alone does not specify shopping trips, smoke or pollution. |
| 03. Build menu | Split Work into Commerce and Industry, keep number keys, use the same facts before and after placement. | Deriving a default with an unchecked `find(...).id` still fails for an empty group. A toast is not a touch reference. M is now Music, not free. An earned special is not a locked tool awaiting a future click. |
| 04. Progression | Growing in place, an inspector checklist, local jobs and the test-town builder all help. | A sixth level number in v1 cannot preserve IDs, counters, burn state or receipts. Old code silently skips unknown types. Don’t let an unlock-all switch, title ladder, level losses or a tax increase into this test. The simulated towns are scenarios, not tuned targets. |
| 05. Crime | Separate local state from a map-wide number, and passive cover from an actual route. Reuse the small disconnected-roads test and real `Game.update`. | Crime pressure already affects home happiness. It is not a stream of cases. The small paired patrol comparison is not a general balance result. The test driver needs a music stub now. Don’t make crime a trading requirement. |
| 06. Odd events | A visible, finite scene, place in the message and an optional jump to the site. | No clicking to shoo anything, no forced dialog, closures, cascading damage or fake fire for the lab. Day and night do affect trips. Persist the event at its source, not by capturing whichever toasts survive. |
| 07. Stadiums and landmarks | One understandable job per special. Give the Stadium and Town Hall an honest explanation and useful trade roles now. | The Stadium does **not** cancel the Town Hall throughout its radius: `1.2 × (1 − d/17)` fills the civic cap alone only out to about 2.83 tiles. Roadless parks are not leisure destinations. Neither match arrivals nor a new tax policy is needed. Don’t retroactively outlaw duplicate civic buildings. |
| 08. Differentiation | A small city whose roads tell a story, a reason to try another layout, and protection for the existing city before a challenge. | Rob chose sheep first and wants a score. Don’t substitute a fire drill or an argument about whether to have a goal. `Cars.updateMood()` changes trips with the clock. Repeating a landscape seed is not repeating traffic, fire or occupancy. Store reviews cannot tell us whether Rob will want another farm. |

**What changed on December 17.** There is exactly one commit from the reports’ `45f9251` to `cf4c7b3`. It added three MP3s, streaming playback, Music (M), the song picker and the two volume controls. The switch is not a lock, and the picker is two arrows and one title, not a library. The simulation, vehicles, fire, world format, renderer and sprite code did not change. The reports’ earlier “music later” assumption and old `main.js` and `ui.js` line numbers are obsolete.

## 3. The first version, from empty land to a discovery

### What you buy

Choose **Farms** beside Industry. Two headings: **Agriculture** and **Livestock**. Livestock has a mixed herd or a sheep focus. Choose the focus yourself, not by a second lottery. Mixed farms show different animals by art variant, not a species management screen. Each row has the same three footprint choices. These are **plots that grow in place**, not painted zones. One click reserves the entire square. Nothing annexes a neighbor or needs a larger site later.

Trial values, not tuning. In each cell: **Budget price; job slots at placement → established**. No farm upkeep, pollution stamp or food requirement. All start as industrial jobs. The Factory is still the dense option: 80 slots on four tiles, for $1,500 and pollution.

| What to build and when | 2×2 | 3×3 | 4×4 |
|---|---:|---:|---:|
| Agriculture: cheapest way to add a few clean jobs | $300; 4 → 8 | $675; 9 → 18 | $1,200; 16 → 32 |
| Livestock, mixed: more permanent jobs on scarce land | $640; 8 → 16 | $1,440; 18 → 36 | $2,560; 32 → 64 |
| Livestock, sheep: pay more for a chance at a discovery; the farm **will change use** | $800; 4 → 8 | $1,800; 9 → 18 | $3,200; 16 → 32 |

The same rules run in Sandbox, with no charge. A plot can sit idle. Reject water, roads, buildings, off-map tiles and a height range over one step, just like a Tower Block. Point to Landscape → Level on a slope. Before payment show size, price, jobs now and later, need for a road and workers, and for sheep the reachable contacts and possible change of use. Warn if a large site will only yield ordinary work as things stand. Never penalize a farm for lacking a utility the game doesn’t have.

### What happens each month

1. Count a working month at each calendar close with a road, at least one worker **and** enough labor on the assigned road network to target at least one worker, and no fire. Miss a condition and progress holds. It does not decay. A staffed plot starts as beds or fencing, gets a shed and plants or animals at two working months, and a full field or barn at four. Show the count and missing condition. The extra jobs open for the next tick. Agriculture and mixed livestock stay farms.
2. On close four a sheep farmer offers the first lot. A deal trades one lot (two, three or four sheep according to side length) for one good or service. The flock replenishes between deals. No inventory to pay down, no money deducted, no accept button. A receipt for work performed counts just like equipment. Keep it in the barn history.
3. After each deal wait **two more working closes**. If no partner qualifies when due, stay due and retry at each working close. Never consume a slot, stack missed sales or restart the clock. With uninterrupted work, sales fall on closes 4, 6 and 8. Eight full months are 64 seconds at 1x or 16 at 4x. The first partial month and initial staffing affect wall time. Pause stops progress. Night changes traffic, not the trading schedule.
4. The **third receipt** closes the farm’s story. The farmer converts that exact plot once, automatically, at no additional cost. That is the only award roll. The next plot is a new story, not a chain of further transformations. A fire interrupts work; an actual collapse ends the site as Ruins, as for other buildings. It does not unmake a discovery or revoke a song.

### Which deals the city makes possible

Use the **highest population milestone already reached**, never a title, a current cash balance or the number of days played. Once the town has reached 100 it keeps that access even if it shrinks. It still needs a **working** partner. Show the reached threshold and the next one. No target needs the score, a new civic building or an off-map customer.

These are the minimum mechanical connections, not proposed catalog names or game copy. A partner supplies one class of receipt. Both parties must pass the working test on the **same primary road network**. A large building fronting two unrelated roads does not connect them.

| Partner | First available | What the farmer gets | Possible result |
|---|---:|---|---|
| Shop | Start | Audio equipment (good) | Music Production Studio |
| Factory | Start | Experimental instrument (good) | Lab, except for the large-site change below |
| Office Tower | 100 residents | Financing (service) | Casino on 3×3 or 4×4 |
| Shopping Mall | 250 | Entertainment equipment (good) | Casino on 3×3 or 4×4 |
| Town Hall | 250 | Research permit (service) | Lab |
| Stadium | 250 | Sound engineering (service) | Music Production Studio |
| Factory, on a 4×4 farm’s route | 1,000 | Precision guidance work (service) **instead** of the earlier item | Space Center |

Take the nearest eligible site of each type, then the two closest of those. Use straight-line distance between lot centers on that network, **not** estimated driving time. Break equal distances by map row, then column. Highlight the two sites when previewing or inspecting a sheep farm. With a stable pair the visits are nearest, second, nearest. With one, visit it all three times. Recompute the list at each sale; use the number of completed sales modulo the current list length. A new road, worker or threshold can change the next visit, not an old receipt. A campus of identical Shops can’t crowd out every other type.

**An example you can play.** A 3×3 farm at a working Shop’s end of a street has one audio receipt. A short bridge would bring an Office Tower into second place. Connect it before close six and the next deal buys financing: both the Casino and Studio can now happen. Leave the bridge out and the next purchase reinforces music. You can still use that shoreline for something else. If you cross 1,000 just before the last sale on a 4×4 plot, the next Factory visit can supply guidance work. An experimental instrument already in the barn stays just that.

**What chance decides.** A wool mill is always possible. One matching receipt admits a special that fits the site. Further matching receipts favor it. No receipt, no chance. A small farm can take financing but cannot house a Casino; show that limitation **before** placing it. A special already standing anywhere in town cannot be awarded again. If the eligible list is empty, the mill still pays off. The inspector distinguishes possible, too small, already present and not yet supplied. Don’t show weights, percentages, rarity meters or a promise of a particular draw.

One proposed limit to bad luck: a farm finishing with **at least two music receipts** counts toward the first Studio. If two such conversions have missed and this town has never found one, the next such farm makes the Studio. Show that concrete route and progress from the first locked song. This is one exception for music, not four parallel reward meters. All other awards are chance-led. Exact rule in section 4.

### What the building does

Every result keeps the workers, footprint and road access and opens the same number of slots as mature mixed livestock on that lot. A 3×3 sheep farm goes from 18 slots to 36, not to zero. No outcome is for sale. None is a new trading partner. Each uses normal work trips and worker tax, zero upkeep, no Factory pollution or smoke, and the same proposed fire risk as the farms (0.5, the Town Hall’s rate). Extra effects:

| Result | One reason to want it | What confirms it |
|---|---|---|
| Wool mill, any size, repeatable | More clean industrial jobs | Inspector shows the larger payroll capacity. This is the ordinary result, not a failed roll. |
| Casino, 3×3 or larger | Monthly income | Commercial jobs. While working, add `round($200 × workers / slots)` each settlement, capped at $200. Show its own contribution even in Sandbox; only Budget receives cash. A full Casino covers a Stadium’s monthly upkeep. |
| Music Production Studio, any size | Opens the soundtrack | Commercial jobs. On conversion, release **two new songs in two different new genres**, supplied by Rob. Both open immediately. No timer, separate research, second Studio or need to keep Music on. |
| Space Center, 4×4 | Stages a visible shuttle launch | Industrial jobs. Launch on discovery, then every six working months. Show the countdown; a short ascent above the site ends by itself. No score system needed to see the reward. |
| Evil research laboratory, any size | Makes that neighborhood look unnervingly wrong | Industrial jobs. A local, slow, unnatural glow or low mist, not a warning. Same jobs, tax, crime rule, traffic rule, fire risk and influence as the mill. No job losses, damage, panic, power cuts, spawned disasters, camera grab or audio takeover. Original fiction only. |

Keep **one standing instance per special**, across sizes. After demolition or collapse, the only way to earn a replacement is another sheep farm. Finding it the first time stays recorded. A replacement never awards a second discovery or a duplicate song. Confirm a deliberate clearance of a trading farm or special, including a drag over several buildings, once per action. Say what is being lost and what stays. No confirmations during normal farming, trade or service response.

### How to find things without a guide

- **Before the first plot:** the Farms flyout links to Discoveries. Show four named locked silhouettes, the job of each, plot size, required partner and town threshold, and that trades can end in a wool mill. Show the mill separately, not as a fifth rare prize. Selecting a row explains the route and links to the **farm** or partner tool, never to a special tool. Already discovered rows show the first date and either the current site or how to earn a replacement.
- **While building:** keep purpose, cost and trigger visible on tap as well as hover. The sheep preview names the next contact as a forecast, not a reservation. A preview with no road or partner tells you which connection, workers or building would fix it. The inspector shows growth, workers, next trade, up to three dated receipts with the partner and location, then possible results. After conversion show the actual three trades and why this result was in play. If it was the mill, distinguish a normal miss from no eligible special. Do not claim a receipt guaranteed a lucky result.
- **While looking elsewhere:** put News and Discoveries in the menu with a visible unread mark on the menu button. A short alert for a first trade, a conversion or a new record is enough. Save the detail. An optional jump selects the right building, including its new form. Never pan automatically or demand a response.
- **In the song picker, even with Music off:** show the locked count plus a visible list of every title and genre, a lock symbol **and words**, and instructions next to each locked entry. Explain the sheep focus, a working Shop on those roads, how two music receipts in three trades count, this town’s progress, the first Studio and the resulting release. Show the next missing step and a route back to Farms. Once unlocked the row becomes playable without a reload. Leave the current song, volume, mute and position alone. The three existing songs stay free.

## 4. Foundations and acceptance tests

The game stays a static page with classic deferred scripts. The names below are proposed additions unless identified as existing code. Sizes are estimates in **15 to 45 minute rounds**, not promises of elapsed time. Build the part each play needs, not a framework for every earlier report.

### 4.1 A small test bench using the actual game (two rounds)

**Why:** the riskiest failures cross files. A test that substitutes its own calendar cannot catch a double bill or a sale on load. There is no test suite among the tracked files at this commit.

- In the build repository, put one shared sample in `tests/fixtures` before splitting work: a flat 48-tile map, two roads with a gap, working homes, Shop, Office Tower and the reserved 3×3 plot. Include a saved v1 at tick 15, the expected v2 record, a receipt, an ordinary result, a locked track and a discovered Studio. Publish the field names and the pure trade function signature in that same commit. Use simple test IDs, not a content catalog.
- Use `node:test`, `assert/strict` and `vm` in `tests/game.cjs`. Load the checked-out scripts in `index.html` order from the repository, not a fixed clone path, and expose their real classes in the VM. Suppress the DOM-ready callback. Borrow **05’s** `Object.create(Game.prototype)` approach, small road fixture, assertions and independent test random streams. Keep the real `Game.update`, `endMonth`, `afterChange`, tool actions, save and load. Supply a memory-only `localStorage` that can throw, camera stubs, input, UI spies, sound, particles and **`music.update`**. For audio tests load the real `Music` with fake audio events and a recorded `src` setter. Test startup separately with the real toolbar, not just a stub.
- **Neither old tool is the test suite.** `scratch/05/crime-audit.cjs` invokes `game.update(dt)` on an object without `music`; it will fail at `main.js:682` on this build. Its stale-map and save-reset assertions describe old behavior, not the desired result. `scratch/04/harness.js` has useful town builders and summaries for the slow tier, but no `main.js`, a substitute `endMonth` with no year rollover, its own loop, a hard-coded path and optional source rewriting. Take the fixtures, not that clock or the source patches. Assert **placed** counts, not target counts.

**Done:** a tiny test boots a town, crosses December, charges Budget once and never touches browser storage. A negative control fails if a load steps the sim. Keep fast tests under about a minute, usually run just the relevant case. The slow tier replays a few fixed input traces and checks the large town once per merge. Check invariants inside each test run: IDs and footprints agree, occupants fit their slots, funds reconcile, receipts never duplicate, at most one live special of each kind and no impossible song access. Track CPU time per fixed run, maximum month-close time and save size against the previous merge. Flag regressions in the change that caused them. These checks protect work **after** Rob plays; they are not a vote on fun.

### 4.2 One catalog, fixed sizes, no back door (two rounds for the foundation)

**Why:** `World.canPlace` and `addBuilding` take a size override. `Game.anchor`, `plan`, `commit`, `Renderer.drawGhost`, `buildingIcon` and v1 loading still rely on the **type’s** size. Don’t add an independent size picker state that each of those paths can forget.

In `js/config.js`, leave `BT` 1–13 unchanged. Expand a short list of families into fixed-size `BUILDINGS` records. Assign explicit permanent IDs, never table indexes or display names. Proposed slots in size order 2/3/4: agriculture `14/15/16`, mixed `17/18/19`, sheep `20/21/22`, mill `23/24/25`, Studio `26/27/28`, Casino `none/29/30`, lab `31/32/33`, Space Center `none/none/34`. Reserve unused slots until their models exist. This is eight shared families, not 21 separate pieces of game logic or 21 menu buttons.

- Retain `key, name, kind, size, cost, jobs, upkeep, variants, height, fireRisk`. Add only `family`, optional `farmFocus`, `outcome`, `special`, `tool:{group,row,key}` or **no tool**, and references to purpose and partner rules. Generate the new tools only from an explicit placement allowlist. `kind` controls jobs and crime, **not** permission to build or trade. A Casino is commercial, not a Shop. A lab is industrial, not a Factory. Keep the existing shop, leisure and Factory smoke tests distinct.
- Put the seven old passive stamps in optional `influence:{map,radius,strength}` fields, used by `Sim.recompute` and by building facts. Preserve their exact old behavior, including the Park’s lack of a road requirement. Don’t move the Police and Fire Station staffing code into that table. Use a small partner table keyed by source type, reached milestone and applicable lot size, with permanent offer ID and result tag. Use an outcome lookup by logical result and size. A special’s uniqueness is by **logical result**, not `BT`.
- Use `jobsOf(b)` for the current capacity, with full capacity in `def.jobs` and half before establishment for farms only. Use it in `Sim.step`’s job totals, fill, target, step size and denominators, work-trip eligibility, inspector and validation. Keep `World.addBuilding` for trusted placement, migration, fire and conversion; enforce the tool allowlist in `Game.setTool`, `plan` **and** `commit`, including hotkeys and stale drags. A discovery never inserts a tool.

**Done:** each allowed tool previews and places the same size at the same price in all rotations. Reject fabricated tool IDs, locked outcomes via every input route and an out-of-bounds 4×4. Every permitted result has an exact size match, a model and massing. A fixed pre-farm town has identical passive maps, slots, taxes and trips before and after the catalog change. A lab next to a home behaves like a mill, not a polluting Factory.

### 4.3 Read the town without playing it (three rounds)

**Why:** `Game.loadGame` calls `sim.step()`; at saved tick 15 it reaches 16 and settles a month. Simply deleting that line leaves much of the HUD empty. `Sim.recompute()` rebuilds the road graph, static influences and cover but not the rest of the stats, trips or crime field. A paused player can make a decision from stale figures.

1. In `js/sim.js`, extract `sampleMarket()` from `step`’s first pass: population, capacity, costs, slots by sector, labor, jobs, fill and joblessness by component, and demand. Retain that sample for the inspector. Extract the read-only aggregation of workers, home-weighted stats, trips and quoted income/upkeep. `refreshDerived()` uses these with `recompute()` and `computeCrimeMap()` on load, new city, structural edits and Undo. No occupancy, crime easing, traffic decay, random draw, clock, progress, collection, payment, alert or dispatch in this path. Don’t run a whole road rebuild every frame. Use actual map rebuild revisions for crime and cover in `Renderer.drawOverlay`, not a tick shift that can predate the rebuild.
2. Leave existing tick math alone: take the market sample **before** occupancy changes; homes fill toward target happiness, not the eased display value. The old bill uses that population and the workers **after** staffing. Keep that convention. Expose the current slot target `round(jobsOf(b) × fill[b.comp])` where a road exists and there is no fire, else zero. `operating(b)` requires `b.comp >= 0`, road, no fire, positive target and positive actual workers. Use this same test for farm work, partners and extra income. It excludes residual workers draining out after a road cut. When previewing a lot, use the same perimeter scan as `recompute`: largest adjacent four-way component, first encountered on a tie. Do not join two components through a building. Bridges count.
3. In `js/main.js`, `newCity`, `loadGame` and `afterChange` call the no-time refresh, not `step`. Clear stale previews on an edit, funds change or eligibility change. In both `plan` and `commit` reject a purchase only if `budget && cost > 0 && cost > funds`. Keep inspector Demolish, Delete and Bulldoze on the same edit path. In `UI.updateInspector`, report network joblessness and worker shortage, not townwide `s.unemp` or `s.labor < s.jobs`. Distinguish unstaffed from still filling. Keep the building’s purpose visible even when an urgent note wins.

**Done:** repeated refresh at tick 15 or 16 changes no durable field. A paused road cut updates the forecast, partner reach, worker advice and maps without changing anyone’s occupancy. A disconnected home and workplace disagree correctly with townwide averages. Free removal works in debt on all paths; a paid tool still fails without touching history. Compare a no-edit, no-farm trace across this refactor with controlled inputs. A paused quote can change; past bills cannot.

### 4.4 A city that survives a reload (three rounds plus fire response)

**Why:** the v1 tuple `[type,x,y,variant,occ]` drops identity, progress, happiness, crime and active fires. Its reader silently skips unknown or conflicting buildings. The constructor treats a failed load as no city and `newCity()` immediately saves. Returning `false` for a newer or damaged save is not a migration policy.

**One authoritative write.** Use `tilebury.save.v2` for the live envelope. Read it first; only if absent look for `tilebury.save.v1`. Leave the old key intact as a migration backup, not a second active slot. Keep `tilebury.settings.v1` for preferences. This is the proposed shape, with an example in-progress plot; the map arrays keep their current base64 encoding:

```text
v: 2, name, mode, funds, month, year, timeOfDay, milestone, tick, simAcc, camera
world: {n, seed, style, relief, terrain, deco, road, h, nextId, buildings: [
  {id:41, type:21, x:8, y:5, size:3, variant:18, occ:9, happy:60,
   crime:0.1, fire:0, burn:0,
   farm:{months:4, wait:2, receipts:[
     {close:12, date:24323, partnerId:7, partnerType:3, x:6, y:8,
      offerId:"shop.audio", tag:"music"} ]}}
]}
town: {ruleVersion:1, closedThrough:12, finishesByTile:{}, studioMisses:0,
       found:{}, firstTrade:true, news:[], nextNewsId:1, readThrough:0}
library: {songIds:[]}
fires: {acc:0, trees:[]}
```

`close` is the count of completed months since founding; `date = 12 × year + month` labels the closing month before the calendar turns. `farm.months` caps at 4; derive the art stage. `wait` ranges from 0 (due) to 2. Keep at most two receipts on a working farm. A converted building has **no** `farm`; it has `story:{close,date,receipts[3],reason}` and, only for Space, `launchIn` from 1 to 6. `town.found[result]` records first date, site ID and location, plus the IDs released by this town’s first Studio. Derive the live special index from standing buildings. Historical references can outlive the target. `finishesByTile` is a sparse count of completed conversions keyed by origin tile. No saved odds or pending awards.

- `World.serialize/deserialize` in `js/world.js`: one explicit durable record codec, also used to copy removed buildings for Undo. Restore IDs exactly, reconstruct `bld`, base and derived fields. `nextId` stays above **all IDs ever issued**, even after removals. Do not save road arrays on buildings, component numbers, map caches, trip paths, particles, animation timestamps or edit stacks.
- Validate before swapping in the candidate city: version, dimensions, array lengths, legal terrain and heights, ID uniqueness and bounds, catalog type/size, `canPlace` with no overlaps, valid occupancy, clocks, counters and receipt tags, one standing instance per special, consistent stories and discovery records. A v1 city assigns IDs in stored order; retain raw variants and reconstruct Ruins size from the burned type in `variant`. No `h` means flat. Missing values use old defaults including happy 60, crime/fire/burn zero, empty town progress and no earned music. Keep the old milestone count and set `closedThrough = floor(tick/16)`. Preserve numeric zero, including midnight, rather than using `value || default`. A validated migration writes v2 once; no promise that old code reads v2.
- `Game.loadGame` returns distinguishable loaded, absent and blocked results. On corrupt, unknown or unreadable data **preserve the bytes**, don’t skip buildings, silently fall back or allow the startup, timer, hidden-page or page-hide save to overwrite them. A temporary blank city is fine with writes disabled and an explicit recovery/reset choice. Quota failure leaves the last good record, a visible unsaved warning and retry, not a success toast. Save all trades, discoveries, news and songs together after a complete update, once per changed batch. Keep normal autosave and page-exit saves. Never depend on the next 20-second timer to make a Studio durable.
- New City still explicitly replaces the one city. Preserve `library.songIds` in the new envelope, reset town and site state, fire timers, selection, vehicles, previews and history. A successful replacement is a single write; keep the old city available on failure. A new map seed alone does not carry discoveries. Show the existing seed separately from the proposed new one. A throwaway play fixture uses neither normal save nor settings keys.

**Done:** round-trip pre-hill v1 and current v1 with 1×1 through 4×4 Ruins, missing IDs in the sequence, midnight, negative funds and a December close. Round-trip v2 at every stage, due with no partner, before and after trade three, active fire, all outcomes, demolition, missing historic partner, unlocked track and full news list. Compare decoded durable state after save/load/save; load twice before advancing one tick. Tick 15 stays 15; one real tick pays one bill and can make exactly one deal per due farm. Wrong version, overlapping sites, invalid receipt, truncated arrays and denied storage never replace the only good city.

### 4.5 Undo the construction, never the town (three rounds)

**Why:** `Game.restoreSnapshot` restores old funds and `World.restore` restores every building **without** restoring the calendar. Two whole-town copies plus a different random generator would still have this bug.

Use a bounded history of **player edits only**:

1. In `Game.commit` and `demolishSelected`, after validation and any confirmation, wrap one successful action in `recordEdit`. Re-plan at commit, including after confirmation. Record `{paid, tiles:[index,before,after], corners:[index,before,after], added:[row], removed:[row]}`. A tile value combines terrain, decoration and road. Include trees cleared by placement, every affected corner including propagated grading **outside the drag**, and whole buildings even when one tile was hit. A simple first implementation diffs temporary before/after copies of the small typed arrays and the changed building IDs synchronously. Keep only the patch and deep durable rows in history. No world, money balance, sim clock, RNG state, found list, news or music in a history entry.
2. In `undo` and `redo`, preflight the entire patch, including expected IDs, form, free footprint, terrain, active special conflicts and price. Undo adds back **only** the amount paid; redo charges exactly that amount if affordable. Sandbox records zero. Insufficient funds leaves redo available. Reverse the actual diff, not a regenerated road or random tree. When an edit removes a live record, capture its current state for the inverse. While absent it earns nothing. Restore the same ID and receipts, never wind `nextId` back. Unrelated buildings keep their live state. Rebuild derived grids and quotes, invalidate affected routes, repair selection, cancel stale drags. Keep the existing 60-action limit and clear redo on a new edit. Clear both on load or New City.
3. **Seal the affected edits at a simulation event.** On each signed deal, protect the farm and partner IDs; protect the site again on conversion. On ignition, collapse or a burned tree, protect that ID or tile too. On each stack, drop the newest entry touching a protected object **and everything below it**; leave more recent, independent edits intact. Index the stack from oldest at the bottom, next undo or redo at the top. A deliberate removal of an active fire or burning tree is itself a history boundary; clear its live response and don’t offer to restore the fire. Never add an automatic event as an undoable edit. If preflight encounters a stale form, changed receipt history, burned footprint or duplicate special, expire that boundary without a partial refund and explain why. An ordinary road can still be undone after a sale: it changes **future** reach only.

This is stricter than letting every old edit survive, but doesn’t clear Undo every 0.5 seconds. If you demolish a mill or Studio and immediately undo that demolition, you restore the **result**, not the old farm. No release or payment fires on restoration. If another Studio now stands, the old one cannot come back alongside it.

**Done:** build a road, settle two Budget months, undo and redo: only the road price changes hands. Place a farm, trade, undo an unrelated action and try to reach the purchase: receipt, count, money earned and date stand. Test both stacks across the final sale, an old partner purchase, a collapsed building, a tree fire, a multi-building drag, a stepped bridge, an unaffordable redo and an absent then restored two-receipt farm. Try to restore a second active Casino. Verify a later land edit cannot reuse an old ID or mutate the saved copy of a receipt.

### 4.6 One close, one decision, one commit (four small rule and integration rounds)

**Why:** `Sim.step` calls `game.endMonth()` before `Game.update` checks milestones, and cars and fires update later in that frame. Adding a second timer would give the same town two answers to what it can trade. A mutable loop could give two farms the last Studio or make a new Casino pay for the month just ended.

Add a small `js/farms.js` before `main.js` in `index.html`. The interface for the test turn and the real game is `planFarmClose(input) → {siteChanges, townChanges, events}`. Input is the closing number/date, map seed and width, reached milestone, an immutable view of eligible sites and farms, live specials and the few town counters. No DOM, audio, wall time, car object or storage in the decision. One preview function calls the same contact and eligibility code without advancing anything.

| Order at a real simulation tick | Owner and rule |
|---|---|
| 1. Finish the tick | `Sim.step` keeps normal easing, work, crime, trips and base tax. Add the operating Casino’s separate contribution to the income quote and nowhere else. Increment tick. Move `checkMilestones` to this single point before settlement, remove its second call from `Game.update`. Advance through every crossed threshold, toast the highest new one only. `milestone` is the **next index**, so the reached value is `POP_MILESTONES[milestone-1]` or zero. Keep the same population sample as the bars. |
| 2. Close the old month | Only on positive multiples of `TICKS_PER_MONTH`. `Game.endMonth` rejects an already processed close **before** changing anything; assert no skipped close. Freeze the old bill and current operating sites. Index partners by primary component and type once; compare squared distances only in that component. No all-pairs paths. On a mature plot decrement `wait` once if working and positive, then trade if due. Set `wait=2` after sale one or two. |
| 3. Resolve in stable order | Process by `y*n+x` ascending, not `Map` insertion order. Append this receipt **before** computing the result. Use a working copy of the occupied-special set, counters and first discoveries. Reserve each result immediately for the rest of this batch. Don’t alter the frozen contact list or labor pool mid-close. A Space Center already in service decrements its launch counter only while working; reset to 6 on launch. No extra tick on its creation. |
| 4. Apply together | Validate all proposed changes. Pay the old bill in Budget once. Apply the patches, receipts, stories, history seals, discoveries, song grants and news; set `closedThrough`, advance month/year once. Queue cosmetic effects separately. One refresh for changed stages/forms, not `afterChange` per farm. Clear the preview and refresh the selected record. A Casino born now first pays **next** close. `Game.update` then continues with cars and fires; flush a requested save at the end of the update. |

**The private draw, not UI content.** For rule version 1 make four ordinary slots followed by one slot per qualifying receipt in receipt order. Its tag maps to exactly one special: music → Studio, finance → Casino, research → lab, guidance → Space Center. Omit specials that don’t fit or are already reserved. City gates are applied when buying the item, not retroactively. For a 3×3 with music, finance, music, the internal list is mill four times, Studio, Casino, Studio. Index it with `floor(hash01(tile, finishesByTile[tile] ?? 0, world.seed ^ 0x53484545) × list.length)` using `js/util.js`. Increment the origin’s completion count exactly once, even for a mill. No draw on hover, refusal, load, Undo, playback or vehicle arrival. Keep the order, rule version and salt fixed for a saved game.

If a Studio is still undiscovered and at least two of the receipts are music, use the first-Studio exception from section 3 when `studioMisses == 2`; otherwise record a miss on a non-Studio result from such a plot. Cap at two. A first Studio from **any** eligible plot resets and retires this rule. Record the reason (ordinary draw, no eligible special, matching trade or first-Studio guarantee), never a roll in public history.

**Change form, not land.** `World.convertBuilding(id,type,story)` validates equal size and ownership of every tile. Keep `id`, origin, size, base, occupancy, happiness and crime. Replace the type, give it a stable art variant, set `born` for the existing pop, remove farm state and attach the story. No charge, clearing, second placement or second entity. Do not call `Fires.destroy`: it removes the old ID and repurposes `variant`. Rebuild the inspector **header** as well as its rows on a type change; `UI.updateInspector` today only checks the ID. A later real fire still creates a new Ruins ID in the usual way.

**Done:** with identical input, permute map insertion order, change frame rate and sound settings, insert redraws, consume unrelated random values and reload immediately before the draw. Results, grants and receipts match. Test each boundary of the internal selection with controlled draws, an ineligible size, all specials present, two farms seeking the same special, the second miss, the guarantee and a second lifetime attempt on the same land. At tick 16 test a just-crossed population gate, an absent partner and an interrupted fire recovery. Repeat a close request and verify no second payment, grant, news or counter. Whole-game replay is a different problem: `Math.random()` still drives occupancy, cars and fire, and traffic is not saved. The promise is **same committed farm inputs, same result**, not a fair competitive replay from a map seed.

### 4.7 Automatic response, including through a save (two rounds)

**Why:** the trading rule excludes burning partners. Reloading must not quietly turn a blocked partner into a working one. A green Fire cover data view shows prevention, not a guaranteed route or a free engine.

- Save `fire` and `burn` with the building and `Fires.acc` plus `[tile,secondsLeft]` for live burning trees. Drop invalidated tree entries on edits. In `js/fire.js`, reset city-specific timers and alarm throttles, restore `burning` and trees from durable state, rebuild cover, and retry calls on the **next real fire tick**. Don’t replay ignition, alarms, damage or awards on load. Recreate response routes, not cars. If Fires is off, apply the existing extinguish rule, including trees and recalls. A dispatch in progress can take a different time after reload; don’t promise exact vehicle continuation.
- `Fires.ignite`, `call`, `putOut` and `destroy` emit located state changes to News. `status` and alerts share one reason. Recheck a live Fire Station, road, actual staff, fire state, free engines and reachable frontage at dispatch. Use `Cars.connected`/`sendEngine` for the actual service route, **not** the farm’s stricter primary-component rule. Distinguish no station (build a Fire Station on these roads), disconnected (connect the roads), unstaffed (homes on that network), busy (automatic retry), en route and on site. Keep the existing automatic calls. Do not add a dispatch button. Remove or recall invalid tasks on demolition and Undo. Prioritize the fire note over a waiting farm.

**Done:** disconnected roads inside cover, a reachable station outside cover, no station, no staff, busy engines, a cut route, restoration, fire off and collapse all produce correct advice and no player chore. A mid-fire save keeps accumulated damage, cannot make a sale while burning and never duplicates crews. A collapsed special vacates its live slot but stays in Discoveries.

### 4.8 Menus and facts that agree with the sim (three rounds)

**Why:** adding a Farms button to `TOOL_GROUPS` alone can stop the game before frame one. A player who cannot see what a plot does before buying it cannot steer this mechanic.

- `config.js`, `Game` constructor and `UI.buildToolbar/onCategory/onToolChanged`: build a single list of visible groups and their placeable tools. Omit empty groups; validate every remembered choice against that group or fall back to its first available tool. Guard a missing button or tool before reading `t.id`. Direct tools and Data stay separate. Use Homes, Commerce, Industry, Farms, Services, Landscape. Keep 1–9, R, B, T, L, V and M. Keep the I cue on **both** Industry and Farms. Don’t derive placement from all `BUILDINGS`.
- `UI.openFlyout/refreshFlyout/positionFlyout`, `showTooltip`, `updateHint`, `helpHtml`, `index.html`, `css/style.css`, `js/input.js`: use labeled rows for Farms; refresh actual nested tool buttons, not every child as a tool. Put price, purpose, size, jobs, upkeep, conditions, meaningful fire warning and trading use in one facts function shared with the inspector. Keep an in-flyout caption or pinned selection strip through the next map tap; touch cannot depend on hover, the hidden hint or a toast. Support keyboard focus and activation without Space also pausing. Move the minimap up before it can overlap the wider bar; on narrow phones use one Build button opening labeled categories. Preserve undo, speed and song controls. Update the README and help, including `?` and Ctrl+Shift+Z.
- **Stadium example, facts not copy:** pay $20,000 and $200/month for up to 60 jobs and broad civic coverage for homes within 16 tiles; useful for a district not already near the cap. Town Hall is the smaller $5,000, $50/month, 20-job, 10-tile alternative. Explain partial overlap, no present match income, and that the current passive effect does not require workers but the trading service does. Include the Office Tower’s weaker nearby shop effect. Don’t make an unconditional stamp look like evidence that a farmer can trade.

**R/C/I, exactly.** Replace the static panel title with a live hover/focus/tap explanation. Use the same sample as `Sim.step`, not a second approximate formula in the UI. Let `P` be all home occupants in that sample; `L` is 0.55 times occupants on a road network. `J` is total slots at road-accessible, nonburning workplaces, including civic and services; `C` and `I` count just commercial and industrial slots. They are **not** workers currently filling those slots.

| Bar | Raw value, then clamp to [−1,+1] | Display with it |
|---|---|---|
| R | `(J − L + 24) / (20 + 0.3 × L)` | Jobs vs. labor; positive means room for homes |
| C | `(0.25 × P − C + 8) / (12 + 0.1 × P)` | Commercial slots vs. 0.25 per resident |
| I | `(0.30 × P − I + 8) / (12 + 0.1 × P)` | Industrial slots including farms vs. 0.30 per resident |

Show a signed index and actual counts. The offsets give a small town room to start; the ratios aren’t hard quotas. At 100 residents with 40 industrial slots, I is `−2/22`, about `−0.09`. The bar paints `round(abs(value) × 50)` percent of the full track above or below center. Fix the CSS specificity problem by setting the three colors through variables on the parents and styling negative fills on the child. Keep the letter, minus sign and direction as well as red. Townwide demand is not a promise that a particular road has workers.

**Done:** cold boot with new, empty and misconfigured groups; open all flyouts; choose a size with mouse, keyboard and touch; read the cost before placement. Check at 360, 390, 768 and 1,024 pixels and desktop, minimap on/off. Compare tooltips to both signs, zero and clipping at both ends using the sim’s sample. Confirm eligibility isn’t inferred from the bars.

### 4.9 History, inspector and one way to explain a lock (three rounds)

**Why:** `UI.toast` starts fading at 2.6 seconds and keeps only three entries. Three farms finishing together can erase the only explanation before the player looks up.

- `Game.recordNews` appends typed records to a **32-entry town ring**: `{id,date,kind,siteId,x,y,size,detail}`. Use a monotone local ID. Detail is a receipt, result and reason, track IDs or service state, not markup. Record every sale and conversion, releases, first discoveries, milestones and fire state transitions before throttling alerts. No entry per tick or failed retry. Only the first sale in town, important changes and a grouped summary need farm toasts; prioritize a fire. Keep current fire status and permanent discoveries outside the ring. Mark read through the last ID when opened.
- Add News and Discoveries to `UI.buildMenu` and reuse `openModal` for a voluntary, scrollable history. It pauses the sim as other dialogs do. Jump closes the panel, calls `Renderer.centerOn` and `Game.select` for a matching site. For a lost site show the historical location only; never select a stranger who built there. Save receipt facts, so bulldozing a partner doesn’t rewrite the explanation. Use text nodes or escaping. Bound the inspector’s height and put the long history behind one action. At 4x you can always reconstruct the result.
- `contentState(kind,id,game)` returns `{status, requirements, progress, siteId, action}` for the catalog, inspector and song picker. For a special: undiscovered, present, or found but gone. For a song: locked or available. A locked row is inspectable; the **play** operation is unavailable. Use the same visible lock, reason and next action pattern, not color, a disabled tooltip or an empty slot. Generate instructions from the same gates as trading. Never show draw weights. The optional action opens directions, a relevant build group, or an existing site. No link builds anything automatically.

**Done:** produce more than 32 events, then save and reload. Verify order, cap, unread state, permanent firsts, old receipts, simultaneous fire priority, vanished targets and an open inspector during conversion. Trace a locked song all the way back to a viable farm on a phone without a hover, and a special back to its requirement without ever getting a placement tool.

### 4.10 Make the lock real in the music player (three rounds plus asset check)

**Why:** locking the two arrows alone would still let autoplay, the error handler or a saved index select a locked song. `Music` is constructed **before** the city loads. Its `track` is a numeric index into the full list; `remember()` currently writes it into settings.

1. Extend `MUSIC_TRACKS` with immutable `id`, `genreId` and `requires` (`null` or the Studio release), retaining `name,src`. The three Drift tracks in their current order are the always-open base. Map legacy indices 0/1/2 explicitly to Meditative Drift, Liminal Drift and Gentle Drift IDs. Save a preferred `musicTrackId`, not a filtered index. Unknown or ineligible preference falls back to the first free track. Hydrate the library **before** initializing `Music`, then build `UI`. Reuse the same player/listeners across New City.
2. Grant the two track IDs by set union in the same city transaction as the first Studio. Keep this library across towns **in this browser on this site**; a fresh town still has zero discoveries. A genre becomes available when a track in it does; no second lock. The playlist is the catalog, in order, filtered to free or owned IDs. The visible library is the **whole** catalog. Store no audio bytes. Keep IDs when changing labels, order or file paths. Don’t advertise a release until both real files and genre metadata are in the build.
3. In `js/audio.js` give `Music` one eligibility check for direct selection, previous/next, `advance`, `kick` just before assigning `src`, and retry after an error. Use the playable count for wrap and failure limits. Refuse a direct locked request without changing playback. On a grant refresh eligibility and `UI.onMusicChanged`, not the source, fade or switch. Keep one streamed element, gesture start, four-second gap, media-key hold, visibility handling, existing slider gains and fixed-volume handling. Music continues to use real time. In `UI.buildSongPicker` keep the arrows for playable songs; add a visible title/genre list with the shared lock rows **outside** the part disabled or dimmed by Music off. `applySettings` must not disable browsing.

**Done:** use a fake media element to log every source assignment through direct, arrow, end, error, all-files-failed, saved-index, hidden/resume and locked-ID paths. Not one locked URL is assigned. On the third deal a muted game unlocks both songs quietly, on and off survive reload, the current track doesn’t restart, new songs join rotation, older tracks stay free, a new town keeps playback rights but not a Studio. Check the real MP3s, volumes, M, keyboard sliders, phone layout, gesture and background resume on actual browsers before release. This is an in-game reward, not copy protection for public files.

### 4.11 Stages must change the picture and the ground under it (one cache round, one invalidation round, then art)

**Why:** a different cache key for the barn is not enough. At this commit shadows are baked into ground image tiles. `Renderer.diffGround` compares tile arrays including `bld`, **not** the type or stage inside an unchanged ID. Bumping `world.version` alone can leave the old shadow.

- In `js/sprites.js`, derive one look `{type,vc,size,stage}` in `buildingLook`, including the existing Ruins exception. Use it in `paintModel`, `BUILDING_MODELS`, `buildingMassing`, `buildingSprite`, icon, shadow, view-box and `buildingTop` calls, including `Fires.effects` and `Renderer.silhouette/drawStatusIcons`. One model per family with size and three finite stages, not a sprite per month or farm. Set `height` for the tallest stage. Use a fixed representative toolbar icon and a stage-aware inspector thumbnail; the ghost shows the initial plot.
- Keep numeric hot-path keys. Example: `shape = ((type × 64 + vc) × 8 + size) × 4 + stage`, `view = shape × 4 + rotation`, `sprite = −(view × 3 + light + 1)`. Light is day, dark unlit or dark lit. Assert `vc < 64`, `size < 8`, `stage < 4` and nonnegative integers. Bucket stays external. Buildings now have negative keys; existing positive decoration and vehicle keys cannot overlap them. Use `shape` for top and `view` for box and shadow caches.
- Add an anchor-to-shape snapshot alongside `Renderer.snapGround`; compare it in `diffGround` on a version bump and include the whole old/new footprint in the dirty box. This drives existing `dropTiles`, previous-zoom invalidation and `staticCacheFor` rebuilding. Bump version once per batch with changed geometry, never for an ordinary receipt. Use `drawObjects` or a bounded effects pass for a launch or mist, never terrain, fire or a constantly changing sprite key.

**Done:** enumerate valid look keys and check uniqueness within each cache. Change a selected farm twice without moving the camera; check the old shadow disappears, the right roof is clickable, the icon height and title follow, and adjoining buildings still overlap correctly. Repeat across rotations, day/dusk/night, bucket changes, sloped land, a save and a fire. Check close-zoom memory: cache eviction drops **idle buckets**, not unused sprites inside a busy bucket.

### 4.12 A trip that cannot lose a deal (two rounds)

**Why:** `Cars.launch` can refuse a start, ordinary cars can give up after 12 game seconds stuck, and a route can vanish. A sale due every two months cannot safely depend on a round trip over a 96-tile map.

Show a sample delivery **after the exchange is signed**. In `js/agents.js`, keep a transient `Cars.tradeViews` list, at most four vans townwide and one per plot. For a signed pair, filter both frontages to their shared **assigned** component; ask `RoadRouter.find` for one actual road path, with those starts and ends. Draw a sheep van going out and returning along the reversed path, pausing briefly at the partner. One shared curb tile gets a stationary handoff. Use the existing curve and ground-height helpers and a curb offset. These are illustrations, not vehicles competing for worker trips. Don’t use `Cars.make`’s random speed, claim cells, add traffic, grant emergency priority or touch `arrived`’s patrol effect.

Add the trade kind to `VEHICLE_KINDS`, `drawVehicle` and `HALF_LENGTH` with matching dimensions, and feed the van into `Renderer.drawObjects`’ existing depth buckets. Move with `gameDt`, not frame count. At capacity skip the picture, not the transaction. On a cut path, lost endpoint or fire, drop the picture. Clear on reload, Undo and New City. A last delivery can visit the converted site by the same ID. No path, timer, reservation or callback belongs in the save.

**Done:** compare the same signed inputs with visuals on, off, saturated, a shared stop, a bridge removed mid-trip, a busy junction, a partner demolished and a reload. Identical receipts, outcomes, money and discoveries. No cross-network trip, hidden traffic write, lost engine slot or new sale on return. At normal zoom Rob should recognize which farm and partner dealt. If not, keep the highlight and history rather than add a logistics system.

## 5. Build order and play checkpoints

### First 15 minutes, no code

**Question:** does seeing the next deal make you change the town? The cheapest test is to spend a real lot, see a receipt, make a road decision, then live with the result. No spreadsheet, balance run or art first.

**Paper rules for the host.** Use the map facts below. Hold staffing, population, prices and roads fixed except for Rob’s move. The capital allowance is for this turn only; don’t simulate taxes. Show the map, cash, goal and barn before each decision. Advance directly to each deal. Use the rule in 4.6 with a concealed draw fixed for each lot before the turn. Report the contact, exchange, next contact and eligible uses, **not the odds**. No forced win. For a repeat of the same lot, hold the draw fixed and change the map. If no special appeared, also show a separately identified example of a Studio opening both songs so the payoff gets judged.

| Play now | Starting position and choices | What to learn |
|---|---|---|
| **One plot, one record** (smallest) | Town has reached 100. Two separate streets have workers. One has a Shop, one an Office Tower. You have $1,800 and one 3×3 purchase. Spend it beside the Shop to chase the locked music, beside the Office Tower to chase Casino income, or buy mixed livestock for $1,440 and keep $360 and reliable jobs. Step back and leave the site clear. | Does a song you can see but can’t play justify giving up cash or jobs? After the three visits, what would you try next? |
| **Two farmers, one prize** (recommended contrast) | Same town. Two 3×3 sheep farms on the office side have each traded once for financing. Only one Casino can stand. Both are closer to the Office Tower than to the Shop. Before sale two, spend $160 to span four flat water tiles between existing roads, spend $150 on a Park by the homes instead, or keep the cash. Step back and rethink the street plan. | The bridge adds music to both second visits; the last visit is still finance. Resolve the northern plot first. Was it worth connecting the streets? Would you put the next farm elsewhere rather than just buy three more? |

Debrief without explaining the “right” move. Record the starting position, first choice, why, what was boring or unclear, whether Rob wants another farm and the decision. **Stop** if the reaction is passive or the lot choice has no stakes. Before tuning, compare three genuinely different playable approaches with fresh perspectives, including this one and a step back and rethink choice. Change what the player is trying to do, not the wording or the odds. Keep automatic trade and sheep-only specials fixed.

### If Rob wants another turn

These are build rounds for Copilot Code in the **working project**, not the reference clone. **Read down for merge order. “Needs” is the dependency graph for starting work**, not permission to merge conflicting branches at once. A dash means only Rob’s preceding play verdict. Each row has one purpose and its own stop. The corresponding acceptance cases in section 4 belong to that change. Don’t turn a round into a tuning exercise.

| Round | Minutes | Needs | One deliverable and finish line |
|---|---:|---|---|
| 1 | 15–25 | - | Coordinator commits the interface and two-street sample, including saved rows and a locked item. Consumers can read the same fixture. |
| 2 | 25–40 | 1 | Adapt the Node bench. Real `Game.update` runs through December with stub music and no browser writes. |
| 3 | 20–35 | 1 | Pure farm clock and partner rule. The bridge changes sale two and a missing worker pauses the clock. |
| 4 | 20–35 | 3 | Pure conversion rule. Fixed inputs give one reproducible result, including a collision and music backstop. |
| 5 | 15–25 | 2, 4 | Run the two streets as an interactive, memory-only fixture using that same rule. Change the road and see receipts and a result. No second game engine. **Rob plays.** |

That is roughly **1½ to 2¾ hours of build work** if done serially, after an immediately playable paper turn. It is not an estimate for a shippable town. If the paper turn already answered the question, use round 5 as the permanent regression scenario instead of adding a separate interface.

**Next risk:** can Rob tell the difference between an idle farm and a bad draw, and trust that yesterday’s deal stays made? Protect the live city before exposing farms. Use a test-only entry point on an isolated origin with its own storage namespace; keep incomplete tools and awards out of the normal page. A functional label in a fixture is not release copy.

| Round | Minutes | Needs | One deliverable and finish line |
|---|---:|---|---|
| 6 | 25–40 | 5 | Fixed family/size definitions and tool allowlist. No outcome can be placed. |
| 7 | 20–35 | 6 | Move existing influence facts into the catalog. Old stamps match exactly. |
| 8 | 30–45 | 6, 7 | Extract the market sample and current capacity helper. Unchanged no-farm tick trace. |
| 9 | 30–45 | 8 | No-time refresh for load and paused edits, including crime and overlay revisions. Tick 15 stays put. |
| 10 | 15–20 | 9 | One affordability rule. Bulldoze works in debt, paid work remains blocked. |
| 11 | 30–45 | 6 | Durable site codec. IDs, sizes, corners, Ruins and nested state round-trip without aliases. |
| 12 | 30–45 | 9, 11 | Versioned, protected city load/save and New City carryover. Old saves migrate; a bad record is untouched. |
| 13 | 25–40 | 12 | Persist fire and tree state. Resume automatic calls, not ignition, after reload. |
| 14 | 30–45 | 10, 11 | Capture one structural patch per real edit including terrain propagation and inspector demolition. |
| 15 | 35–45 | 14 | Apply Undo/Redo atomically with price deltas. Old income, IDs and unrelated occupants survive. |
| 16 | 25–40 | 13, 15 | Protect history at sales and fire events. Neither stack restores a pre-trade farm or a duplicate special. |
| 17 | 20–35 | 6 | Safe defaults and Commerce/Industry split. Cold boot with empty groups and all old keys. **Rob can try the split.** |
| 18 | 30–45 | 7, 17 | Purpose and price before placement, including touch layout and grouped Farms controls in the fixture. |
| 19 | 25–40 | 8, 18 | Live bar explanation, negative style and local job advice. A farm changes I by the quoted slots. |
| 20 | 25–40 | 12 | Persistent News with jump and stale-target handling. A fourth message never loses a story. |
| 21 | 20–35 | 13, 20 | Fire alerts use real reach, staffing and capacity. Information only, never a dispatch prompt. |
| 22 | 25–40 | 6, 12, 20 | Common lock state and Discoveries. Requirements lead to eligible tools, not rewards. |
| 23 | 30–45 | 12, 22 | Music access and ID migration. Every selection and retry path skips locked sources. |
| 24 | 25–40 | 22, 23 | Full song list in the picker. Browse requirements with Music off; arrows remain safe. |
| 25 | 15–30 | 24, Rob’s files | Verify and register two approved tracks and genre labels. Both play in an unlocked fixture. No invented audio. |
| 26 | 25–40 | 6 | Stage-aware sprite and geometry keys. Old and new looks coexist at one zoom. |
| 27 | 20–35 | 26 | Ground invalidation. Same-ID, same-camera stage change removes the old shadow. |
| 28 | 25–40 | 26, 27 | First 3×3 models and massing, simple distinct shapes for the farm, mill, Casino and Studio. No finished art. |
| 29 | 30–45 | 4, 8, 12, 16, 20 | One month-close entry and milestone order. A two-sale fixture reloads due and cannot double-settle. |
| 30 | 30–45 | 27, 28, 29 | In-place conversion and reservation. Selection follows the result, final receipt stays, same-tick duplicates fail. |
| 31 | 15–25 | 30 | Casino income line. First payment next month, quoted in Sandbox, never duplicated. |
| 32 | 20–30 | 23, 24, 30 | First-Studio grant. Both IDs and discovery save atomically; no audio or settings surprise. |
| 33 | 30–45 | 18, 22, 30 | Contact preview and inspector. Explain each block, next exchange and actual outcome before and after a reload. |
| 34 | 20–35 | 19, 21, 25, 31–33 | Expose only the first playable town on the test origin. The full route from a locked song through a 3×3 farm to playback works. **Rob plays.** |

**Don’t wait for round 34 to show something playable.** At round 5 ask whether Rob changed the road for the next trade. At 17–19 show the build decision. At 24 let him find the path from a silent picker. At 30 let him play the first rough conversion immediately, even if files are still coming. At 34 play about ten minutes, once in Budget and once in Sandbox if useful. Can he get music into the barn, explain a mill, hear a song, find the old farm and deliberately try a different street? If he cannot explain a block, fix that one signal. If he doesn’t want another attempt, step back; don’t start the rest.

**Only after the first town earns it:** does the choice still work at city scale and do the unusual outcomes read from the map? Leave the rest of the city alone while testing that.

| Round | Minutes | Needs | One deliverable and finish line |
|---|---:|---|---|
| 35 | 25–40 | 34 | All three plot sizes and family choices. Preview, placement, capacity and save agree, including hilly edges. |
| 36 | 25–45 each | 35 | One art round per farm family. All three stages read at normal zoom and all rotations. |
| 37 | 20–35 | 35 | Full six-partner table. Check 99/100, 249/250, 999/1,000 and post-peak declines on either side of the bridge. |
| 38 | 25–45 each | 35 | One art round per mill, Casino and Studio family. Size, massing, icons and night lights agree. |
| 39 | 30–45 | 36–38 | Lab outcome. A/B against the mill: same sim inputs and effects, unmistakably different appearance. |
| 40 | 30–45 | 36–38 | Space Center. Only 4×4 guidance work qualifies; a launch ends on its own and the counter survives reload. **Rob plays.** |
| 41 | 25–40 | 30, 34 | Transient trip path and lifetime. Missing, cut and shared stops never change a trade. |
| 42 | 25–40 | 26, 41 | Draw the van in the correct depth and light. Recognizable without changing traffic or response. |
| 43 | 20–35 | 39, 40, 42, approved text | Apply the checked text and catalog, help and README. No odds, silent locks, fake tools or unsupported claims. |
| 44 | 25–45 | 43 | Release check on the merged build: old save, real audio, touch, rotations, 1x/4x, two concurrent farms and a fire. Record defects, don’t tune. |
| 45 | 15–25 | 44, Rob’s verdict | Enable the complete feature in normal play only after the safety cases pass. Remove the test entry from the player path, retain fixtures. |

**Parallel work and ownership.** After the shared sample, the bench and pure rules are independent. After 6, catalog consumers, the codec, toolbar and sprite work can start independently on that interface. After 12, audio and News can use fixture state while the edit history is finished. Art and the visual trip can proceed against a frozen event sample. Use separate files or serialize edits to the same `config.js`, `ui.js`, `sprites.js` or `main.js`; one integrator owns clock, save and final wiring. Do not run multiple experiments that move jobs, income, trading or progression. Do not start later branches days ahead of their merge.

**Build discipline.** Each helper has its own short branch, worktree and output outside the shared checkout and chat folders. Checkpoint on that branch at least every 30 minutes. Only the coordinator merges each finished round into the working main line, refreshes shared generated files and checks the assembled static page and **full suite after every merge**, before the next. Run focused fast tests constantly and slow replays once per merge. Split an overrun at 45 minutes, report what works and park the rest. Keep fixtures, decisions, play verdicts and handoff status in the build project once authorized, one chat per milestone. At each checkpoint surface playable work and human concerns directly, with helpers idle or committed. Ask what remains untested, why this round comes first, when Rob can play and what would stop the work. Don’t start a messaging job or automation as part of this review.

**Text and music.** After the crude play wins another turn, agree the brief, number of candidates, helpers, judging time and stopping rule with Rob. Before 18/22/24 settle any player-facing directions those screens need. After 34 do the same for the full set of trades, discoveries and lab material. Use separate 15–45 minute writing, checking and application rounds. Newest Grok writes game text and catalogs. For important creative drafts use a contrasting writer on another model in parallel unless Rob agrees to a smaller round; a third model, newest GPT Sol at high effort, checks mechanics, facts and language. Recheck availability then. Give all writers one brief; keep the voice with the writer. Fictional people, companies, brands and places; no names, places or creatures from the lab’s inspiration. American English, no em dashes. Satire with teeth, not a lecture or a pun in every alert.

For each catalog Rob judges, start with **6 to 8 different directions total**, not per helper. Pre-screen broken work. Present neutral contrasts with authors, room for a verdict and the reason; keep two or three directions, vary one thing at a time, compare finalists directly and stop when one meets the brief. Include step back and rethink. Log reasons in the project. Rob supplies and judges the actual tracks by ear; file and playback checks are not taste judgments. Don’t generate a soundtrack to populate a mockup.

**Experiments come last, if needed.** Only after Rob likes the loop and identifies a problem. One owner, one frozen, fixed build, one tuning lane for sheep, jobs, income and later score or levels. First a 15–30 minute question and measurement design (decision, smallest difference worth acting on, whole-town sample size, time budget and stop). Then a separate measurement round; coordinator owns any long run, with about two hours of machine time as a ceiling, not a required wait. Compare variants to one shared baseline with paired seeds and inputs; screen, then confirm the survivor on fresh seeds. Extend rather than repeat runs. Record build, seeds, differences and uncertainty by town, not by individual trade. A separate tuning round merges only the chosen change. Test the comparison and timing tools before tuning. Freeze scripted behavior while varying rules. No simulation gates Rob’s play. After a pass, play again, don’t start another sweep.

## 6. What waits and what to cut

### Bug triage at the music commit

| When | Fix or deliberate limit |
|---|---|
| **Before entering a real city** | No stepping or paying on load, protected migration, stable IDs, active fires restored, edit-only Undo including redo, free Bulldoze in debt, accurate paused totals and crime map, safe category defaults. No accidental overwrite when an unsupported save is encountered. |
| **Before asking Rob to judge a live farm** | Local unemployment and worker advice, an operating-partner check independent of passive influence, signed numeric R/C/I, correct negative styling, persistent touch facts and prices, a located service alert, a recoverable trade history, same-ID inspector and shadow refresh, real playback filtering. These are part of understanding and trusting the feature. |
| **Next clarity pass, not a prerequisite** | Tie an empty Stadium’s floodlights to its operating state in `drawStadiumBowl` and `drawFloodlight`. Separately test whether to require staff and a road for the *existing* commercial, industrial and civic stamps. That changes happiness and growth everywhere. Preserve parks without roads. Don’t silently rebalance the old city to fix sheep. |
| **Only with the triggering feature** | Fix `buildingIcon` for sizes over 4 before a 5×5 park. Protect a separate save before any challenge mode. A suspected dusk tint delay after a large zoom change is unconfirmed; reproduce before changing the cache budget. Today’s building key collision is not a bug to fix. |

### Rob’s five points

1. **What and when to build:** rounds 7, 18, 19 and 33, including the Stadium, not only new buildings. Keep a permanent purpose line separate from the immediate problem.
2. **Bridges:** a small visual pass as soon as round 27’s renderer work is integrated, independent of farm rules. `Renderer.staticCacheFor/drawRoads` already draw a deck, shadow and some rails. In one 25–40 minute round try a stronger contrasting deck edge, uprights and clear bank transitions over water only. Compare straight, turning and joining spans in all rotations, day and night. No road cost, elevation or routing change. Keep this out of the shared renderer file while the cache change is in flight.
3. **Automatic fire and disaster response:** rounds 13 and 21. Missing infrastructure prompts construction or connection. Later disasters must use suitable existing services automatically or clear themselves. A jump to inspect is optional. No response buttons.
4. **Score and leaderboard:** first follow-up after the complete sheep loop, not a prerequisite. Start with a local same-map Budget challenge in a separate slot. Suggested test: at close 60, count residents in homes with happiness at least 60, with distinct specials found as a visible tiebreaker. Show the rule and live total. Compare against a recorded previous attempt with the same seed, size, relief, landscape, mode, rules version and fixed fire/day settings. No points per sale, duplicate or browser-wide song. Try the score on paper, then separate rounds for a protected challenge save, scoring and a local best list. Never call that a verified competition. A shared board needs its own decision on repeatable city timing, isolated random streams, run validation and hosting; a browser save and a seeded sheep draw do not provide them.
5. **R/C/I with numbers and calculation:** round 19, section 4.8. Keep the actual input counts, including the difference between a job opening and a worker.

### Original eight questions, in priority order now

| Question | Where it lands |
|---|---|
| 08. What sets Tilebury apart | Test the road-to-receipt-to-landmark story first. A small town that can trade its way into a soundtrack is the proposed identity, not a claim of market uniqueness. |
| 03. Commercial vs. industrial menu | In the foundation. Don’t change number keys, add a building-types data view or reorganize every category yet. |
| 04. Progression | Farm stages, reached milestones, discoveries, music and Casino income now; score next. Try growing Houses later only if Rob wants the rest of town to change too. No title ladder, declining levels, rival, tax dial or blanket unlock switch first. |
| 02. Variety and bigger parks | Farm looks and four unmistakable payoffs first. After score, try road-facing variants and **one** larger park with a distinct use before a catalog or park-cap rebalance. |
| 07. Stadium and Town Hall | Honest purchasing advice and trade services now. A scheduled match with arrivals is a later, independent test. Don’t build league tables or ordinances to get a sound crew or a permit. |
| 06. Bizarre events | The lab is the first harmless visual test. Only if Rob wants more, try one self-ending scene. Cut manual shooing, the disaster chain and the 26-scene build. |
| 05. Crime | Existing background pressure and automatic patrols stay. Fix the local readings and paused map. Park incidents, arrests and a second dispatch system. |
| 01. Power, water and waste | Reuse road reach, not a utility system. If the town later needs a supply constraint, play power on roads first, garbage next, water only if siting changes. No pipes or waste fleets for farms. |

Also cut the hay adjacency accelerator, painted farmland, roaming animal agents, a materials economy, record-production timers and trade-related damage. Each adds an explanation, counter or dependency without improving the first question: **would you build that street differently for the next deal?**

## 7. Risks and decisions for Rob

**The first decision is a move, not plan approval.** Try the single plot, then the two farmers, or step back and rethink the stakes. After that, bring one real decision to each play checkpoint. The build coordinator can settle engineering details that don’t change the rules.

| What could go wrong | Suggested default and what would change it |
|---|---|
| The bridge changes too little, or the dominant move is a row of cheap sheep farms beside identical Shops. | Try the nearest two **different** contacts and a useful mill. If you buy plots indiscriminately, compare competing uses for one valuable site against a townwide collection chase. Don’t add manual trades, a seventh ingredient or longer waits. |
| A farm on a 4×4 hillside is impossible to place cheaply, or the city runs out of workers. | Keep 2×2 viable for music and the lab. Explain Level, show staffing before declaring a stall, and test on rolling and hilly terrain before changing placement rules. |
| Forecasts change unexpectedly when roads merge or a milestone is reached. | Highlight the primary network and predicted contacts. Keep receipts immutable. If the nearest straight-line site feels wrong around water, compare actual road distance **after** Rob notices it, not a new routing simulation by default. |
| The record is tantalizing at first and frustrating on a run of mills. | Default to the third music-focused finish guarantee, visible as progress, and two tracks immediately. If it feels like a checklist, compare a version without the backstop. Don’t hide the locked tracks or show probabilities. |
| A discovery disappears, or starting over makes the player earn the same music again. | One live instance, permanent credit in that town, songs retained across that site’s cities. Let Rob decide whether a fresh town should also start a fresh library **before** publishing the save policy. Never revoke a previously released song as a side effect of demolition. |
| The Casino is meaningless in a rich city, or budget testing accidentally balances the whole game around luck. | Cap it at one Stadium’s upkeep; no multiplier. If it’s still negligible, revisit the payoff after the score test, not taxes, housing and sheep together. |
| Many farms finish at 4x, hiding history or stalling the map. | Batch site changes, group alerts, bound the vans, keep each site’s three receipts and check a crowded 96×96 month end. Cut simultaneous pictures before changing who can trade. Test storage failure before adding more state. |
| The space launch or lab is a curiosity, not a prize. | Play each once at normal zoom. Keep only a legible payoff. If a visual doesn’t earn its place, defer it rather than attach an unrelated penalty or a new resource. |

**Calls worth bringing back:** after the paper turn, which placement would you repeat and why (default: the competing plots)? After the first town, did a visible path to a Studio improve the chase (default: keep the backstop)? Before release, should songs carry across New City (default: yes, locally), and which two tracks should mark the first release (default: Rob’s most distinct pair)? After sheep, does the suggested score change what you build (default: local board first)? At any of these, **step back and rethink** is preferable to polishing a version you wouldn’t play again.

## 8. Evidence and limits

**Reference point.** I checked a local read-only clone. `git show --stat cf4c7b3`, `rev-parse HEAD`, the log and diff from `45f9251`, a source diff against HEAD and `ls-files` establish the revision and tracked inventory. HEAD was `cf4c7b3617484deb9cfd7d22202a94689a822c8c`, “Add background music and volume sliders.” The source diff against that commit was empty. The music change touched `README.md`, `css/style.css`, `js/audio.js`, `js/config.js`, `js/input.js`, `js/main.js`, `js/ui.js` and three MP3s. No inference about the deployed site is needed.

| Code checked at this revision | What matters to the plan |
|---|---|
| `README.md`, `index.html:16–71`, `js/config.js:5–6,32–183` | Static page, script order, storage keys, permanent IDs, actual capacities, costs, placement modes, time scales, milestones and the three name/source pairs. |
| `js/main.js:73–217,302–339,383–438,532–715`; `js/world.js:78–125,148–216` | Startup order, unconditional save on new city, load step, double affordability check, tool and inspector deletion, whole-world Undo, autosave, calendar, milestone order, size override, shallow records and lossy v1 reconstruction. |
| `js/sim.js:53–154,157–269,292–339`; `js/util.js:11–31` | Assigned network, geometry vs. service reach, sample timing, happiness, crime and staffing, demand equations, budget rounding, trip pools, seeded helpers vs. unseeded occupancy. |
| `js/fire.js:16–202`; `js/agents.js:14–25,127–174,204–247,440–539,545–720,800–905` | Burning state and spread, calls, Ruins, traffic clock, routing and frontage, lane refusal, patience, crew counts, arrival behavior and invalidation. |
| `js/ui.js:116–177,188–424,494–675,748–881`; `js/input.js:119–155`; `css/style.css:118–127,155–205,300–357,493–535` | Bar height and CSS priority, missing default dereference, mouse-only tooltips, small screens, song and volume controls, toast limits, stale inspector title risk, citywide chips, modal behavior and seed field. |
| `js/audio.js:121–299`; `js/main.js:109–115,240–270,679–704` | Initialization before load, numeric preference, all-track wrap and failure bounds, gesture and visibility handling, fades and real-time gap. |
| `js/sprites.js:352–475,597–738,917–1264`; `js/render.js:306–345,457–487,555–675,947–1047,1169–1335,1374–1472,1510–1694`; `js/terrain.js:51–106,173–219,297–370` | Model ordering, night pitch and lamps, massing and cache keys, size limit of icons, shadows in cached ground, bridges, overlay stamps, preview and picking, leveling and road grading. |

**Reading scope.** Read the helper rules, game-design skill with builds and experiments, creative-work skill with evaluation budget and model evidence, the project’s `progress.md`, `sheep-trading-plan.md`, `synthesis.md`, `game-overview.md`, `brief.md` and all eight reports including their corrections. The later sheep and music decisions supersede the old brief’s exclusions. Read all of config, sim, main, world, UI, audio, fire, agents, HTML and README, plus util, input, terrain and CSS. Consulted sprites and rendering in the relevant ranges. Read `scratch/04/harness.js` and `scratch/05/crime-audit.cjs` in full. In particular compare the latter’s `gameFor` and line 104 to `Game.update` at `main.js:682`.

**Limits.** This was a source review and build plan. I didn’t change the game, run a browser, listen to tracks, run the old scenarios or simulate the new rules. The harness incompatibility follows from the call path, not a claimed test run. I didn’t recheck other games’ store figures, infer what players prefer from them or treat reports 04 and 05 as calibration. Rob’s new files, real device behavior, budget and performance impact, and whether the chase is worth repeating remain unverified. The tests above are acceptance criteria, not results.
