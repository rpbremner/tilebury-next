# Question 4: Progression

Status: complete (December 17, 2026).

## 1. Answer first

Keep placing specific buildings, and let them grow on their own ("grow in place"), with town titles as the spine that ties growth, unlocks and income into one loop. Don't switch to zoning now; keep a zoning prototype as the "step back and rethink" option.

- **Levels.** House, Apartments, Tower Block, Shop, Office Tower, Shopping Mall and Factory each have levels 1 to 3. A building levels up by itself after a run of good months: homes need happiness, shops nearby and jobs on their roads (plus a park, police cover and fire cover for level 3); workplaces need full staff and a C or I bar that isn't strongly negative (plus police or fire cover for level 3). Each level adds 50% capacity, pays more tax and looks different. A building that loses its conditions for a year drops one level.
- **Titles.** Hamlet, then Village (250 residents), Town (1,000), Large Town (2,500), City (5,000) and Metropolis (10,000). Each title needs population plus quality (buildings at level 2 or 3, happiness) and unlocks the next buildings. A title chip on the HUD shows what the next title needs.
- **Income.** Higher levels pay more ($2, $2.50 and $3 a month per resident; $1.50, $2 and $2.50 per worker), so income rewards quality, not just headcount. In Budget mode, the money goes on unlocked buildings and, later, service upgrades and landmarks.

Why: it keeps today's build menu and art system, and it turns the R/C/I bars, parks and services into the levers of growth. In a headless run of the game's own code, a balanced town grew 43% in population and income over two game years from levels alone (about 3 minutes at 1x), while a town short of jobs, like the demo town, barely moved until jobs were added. The smallest slice, houses that grow, is a few hours of work. Two other slices to play against it: titles with locked tools, and a rival town to race.

## 2. How it works today

### Progression
- Everything is unlocked from the start. `TOOLS` (`config.js` 100) has no unlock state, and `Game.setTool` (`main.js` 293) accepts any tool.
- The only progression is `POP_MILESTONES` (`config.js` 156: 50, 100, 250, 500, 1,000, 2,500, 5,000, 10,000, 25,000). `checkMilestones` (`main.js` 686) shows a toast and plays the `milestone` sound, then moves the saved index on. Nothing unlocks and nothing else changes.
- A building never changes after placement. Its art variant is a hash of position and a salt (`previewVariant`, `main.js` 493); its record (`World.addBuilding`, `world.js` 95) has no level; its capacity comes from its type (`BUILDINGS`, `config.js` 42). The save stores `[type, x, y, variant, occ]` per building (`world.js` 191).

### Economy and pacing
- A tick is 0.5 game seconds and a month is 16 ticks: 8 seconds at 1x, 2 seconds at 4x (`config.js` 151 to 152, `sim.js` 269).
- Monthly income is $2 per resident plus $1.50 per worker (`config.js` 147 to 148, `sim.js` 265). Upkeep is the buildings' upkeep plus $0.50 per road tile and $2 per bridge tile (`sim.js` 266). Only parks ($10), the Town Hall ($50), Police and Fire Stations ($80) and the Stadium ($200) have upkeep.
- Budget mode starts with $30,000 (`config.js` 146), blocks anything you can't afford, and only shows a toast when the treasury goes into the red (`main.js` 281 to 289). Sandbox keeps funds at zero, shows "∞", and hides the monthly net entirely (`ui.js` 155 to 158).

What buildings cost per resident or job, from the catalogue:

| Building | Cost | Capacity | Cost per place |
|---|---|---|---|
| House | $120 | 6 residents | $20 |
| Apartments | $600 | 60 residents | $10 |
| Tower Block | $6,000 | 360 residents | $16.67 |
| Shop | $250 | 8 jobs | $31.25 |
| Office Tower | $2,000 | 120 jobs | $16.67 |
| Shopping Mall | $8,000 | 240 jobs | $33.33 |
| Factory | $1,500 | 80 jobs | $18.75 |

A resident pays up to $2.83 a month ($2 plus 55% of residents working at $1.50). A full Apartments building earns back its $600 in about 3.5 months (28 seconds at 1x); at the half occupancy typical of the demo town, about 7 months. Apartments are the cheapest homes per resident ($10, against $16.67 for a Tower Block and $20 for a House).

The demo town makes the scale clear. Its buildings cost $239,090 at catalogue prices, plus roughly $8,000 of roads (estimated from its road upkeep), and it nets $12,590 a month: it earns back its entire construction cost in about 20 months, under 3 minutes at 1x.

I measured the early game too, with a headless copy of the game (Section 8): a scripted Budget player starting with $30,000 builds a town with the demo town's building counts as fast as money and the R/C/I bars allow. It reached 250 residents in month 4, 1,000 in month 11, 2,500 in month 25 and 5,000 in month 37. Money stopped it building in months 10 to 34 (about 80 to 270 seconds at 1x). After that, money never mattered again: with every workplace placed and the R bar negative, funds rose by about $13,500 a month to $337,571 at month 60. So Budget mode has real tension for roughly 3 minutes, then none.

### What stops a town growing today
- **Jobs, not homes.** In a copy of the demo town (same building counts, my own layout; 5,600 residents, 62% happiness, 15.6% unemployment, close to the demo's 5,439, 57% and 13%), making every home 50% bigger added only 16% more residents and pushed unemployment to 27%. Making every workplace 50% bigger added 27% more residents and cut unemployment to 2%. Doing both added 48%. Homes fill to a share of capacity set by happiness and the R bar (`sim.js` 220), and joblessness on a home's road network costs up to 25 happiness (`sim.js` 211 to 215). Any level system that only enlarges homes mostly creates jobless residents.
- **Happiness is spread wide.** Home happiness in that town ran from 37 (10th percentile) through 53 (median) to 73 (90th). 31% of homes (63% of residents) were at 60 or more, 21% at 65 or more, 8% at 75 or more. Houses averaged 48 and apartments 66: the outer house blocks had almost no police cover and heavy crime (−24 at full strength). Only 6% of homes had a park, shops, police cover and fire cover nearby all at once. Those numbers set the level thresholds in Section 5.

### Bugs and inconsistencies found
1. **Undo rewinds the treasury and the town, not just the action** (`main.js` 627 to 640, `world.js` 160 to 184). `snapshot()` copies every building record (occupancy, fire, crime) and the funds, and `restoreSnapshot()` puts it all back. Undoing something placed months ago resets funds to their value before it (losing the income since, or erasing losses in the red), refills or empties homes, and brings back buildings that have burned down since. With levels it would also undo growth. Fix: store the action's cost in the undo entry and refund it instead of restoring funds, and in `restore()` carry the live state (occupancy, happiness, crime, fire, level) across for buildings present in both states and leave later ruins alone. The fuller fix is to make each undo entry a diff of what the action changed.
2. **The "Unemployment" chip uses the town-wide rate** (`ui.js` 605), while happiness uses joblessness on the home's own road network (`sim.js` 211). A home on a network with plenty of jobs can show "− Unemployment". Fix: keep the per-network `jobless` array on the `Sim` and use it for the chip (the growth rules need it too).
3. **"Short of workers" compares town-wide labor and jobs** (`ui.js` 612), not the building's network.
4. **Shops, offices, malls, the Town Hall and the Stadium lift happiness with no road and no staff** (`sim.js` 84 to 104); only police and fire cover check road and staff (`sim.js` 115 to 128). If levels depend on "Shops nearby" or civic pride, a roadless, empty Shop would count. Fix: stamp shop and civic influence only for buildings with a road and some staff, and refresh those maps with the cover maps every 8 ticks (`sim.js` 161), since staffing changes without marking the sim dirty.
5. **Office Towers count as shops** (`sim.js` 101: they stamp shop influence at strength 0.5). A level need called "Shops nearby" would be met by an office. Either rename the need or stop offices stamping shop influence.
6. **Sandbox shows no income at all** (`ui.js` 155 to 158). Once income reflects quality, Sandbox players lose their best measure of prosperity. Show monthly income in Sandbox even though funds are unlimited.
7. **Toasts are capped at three, each shown for 2.6 seconds** (`ui.js` 532 to 539), so a fire can push a milestone off screen. Progression news needs a persistent place (the title chip), not only toasts.
8. **Sprite cache keys are tightly packed** (`sprites.js` 1241, 1247, 1253). Building keys must stay below 100,000, where tree keys start. That holds today, but building type 16 with art variant 18 or higher would collide with tree sprites, and adding a level to the key (or many new types from question 2) needs a wider scheme. Fix before adding levels: give buildings, trees and vehicles separate maps or far-apart number ranges.
9. Not bugs, but worth knowing: happiness and crime aren't saved (`world.js` 191), so after loading every home restarts at 60 happiness and zero crime; ruins keep only the burned building's type (`fire.js` 167), so a burned level-3 building would lose its level (which is fine, and gives fire stations a new job); and debt in Budget mode has no consequence beyond blocking spending.

## 3. What other games do, and what players like and dislike

Each claim is marked **verified** (with the page I opened) or **from memory, unverified**.

### Unlocking buildings
| Game | What it does | Status |
|---|---|---|
| Cities: Skylines | Growing past population tiers unlocks services (schools, fire, police, health), tax and government edicts and transit. The game ships with pre-packaged mods that bypass the unlocks ("Unlock All") and give unlimited funds. | Verified: [Wikipedia](https://en.wikipedia.org/wiki/Cities:_Skylines) |
| Cities: Skylines II | Signature buildings unlock at milestones; transport options come from a technology tree the player spends development points on, instead of unlocking by city size. | Verified: [Wikipedia](https://en.wikipedia.org/wiki/Cities:_Skylines_II) |
| Anno 1800 | New buildings unlock as each population tier passes thresholds, which then lets residents move up a tier. | Verified: [GameRant](https://gamerant.com/anno-1800-how-increase-population-upgrade-tier/) |
| Islanders | Points from well-placed buildings restock the inventory and unlock new building types; the HUD shows points to the next pack. A session ends when no more points can be earned. | Verified: [Wikipedia](https://en.wikipedia.org/wiki/Islanders_(video_game)) |
| Pocket City 2 | XP raises the player's level; recreation spots and landmarks unlock; quests and challenges give rewards. Sold with "No microtransactions" as a headline. | Verified: [official site](https://pocketcitygame.com/) |
| Banished | No tech tree; every building is available from the start, limited only by resources. | Verified: [Gamer Matters review](https://gamermatters.com/banished-reviewmalaya/) |
| SimCity 4 | Reward buildings (a mayor's house, statues and so on) unlock at population and mayor-rating thresholds. | From memory, unverified (StrategyWiki's list returned an error) |

### Upgrading buildings: on their own or by hand
| Game | What it does | Status |
|---|---|---|
| SimCity 4 | Zones start empty and fill with buildings by zone type and density. Buildings have wealth levels and size stages driven by the city's condition, and they decay or gentrify. | Verified: [Wikipedia](https://en.wikipedia.org/wiki/SimCity_4) |
| Cities: Skylines | Buildings rise through development levels as the local area improves; higher levels hire more people and pay more tax (for example, a shop levels up when nearby residents are better educated). | Verified: [Wikipedia](https://en.wikipedia.org/wiki/Cities:_Skylines) |
| Anno 1800 | When a tier's needs (goods and buildings such as a market, pub or school) are met and residences are close to full, their housing can be upgraded to the next tier, which adds residents. Each household has its own needs. | Verified: [GameRant](https://gamerant.com/anno-1800-how-increase-population-upgrade-tier/) |
| Anno 1800 | The upgrade is a player action that costs construction materials. | From memory, unverified |
| SimCity BuildIt | Residential plots level up when the player delivers items made in factories and shops; higher levels pay more tax. | Verified: [Pocket Gamer](https://www.pocketgamer.com/simcity-buildit/review/) |
| Frostpunk | A workshop researches technology; existing buildings can then be upgraded with resources. | Verified: [Wikipedia](https://en.wikipedia.org/wiki/Frostpunk) |
| Cities: Skylines II | Services grow through upgrades to existing buildings instead of extra buildings. | Verified: [Wikipedia](https://en.wikipedia.org/wiki/Cities:_Skylines_II) |
| Townscaper | No objective at all; its developer calls it "more of a toy" than a game. Blocks change their own look (spires, arches, balconies) from what is around them. | Verified: [Wikipedia](https://en.wikipedia.org/wiki/Townscaper) |

The pattern: private buildings (homes, shops, factories) grow on their own in the zoning games, explained by a desirability number; public buildings and resource-chain games use manual upgrades, explained by a checklist of needs. Tilebury can borrow both halves: automatic growth for private buildings, with Anno's checklist as the explanation.

### Making more income
- Wealth or level raises tax in SimCity 4 and Cities: Skylines (verified, sources above), and in SimCity BuildIt (verified, Pocket Gamer).
- Tax rates and funding are player levers in SimCity 4's mayor mode (verified, [Wikipedia](https://en.wikipedia.org/wiki/SimCity_4)); Cities: Skylines lets districts raise or cut taxes by class (verified, [Wikipedia](https://en.wikipedia.org/wiki/Cities:_Skylines)).
- Tourists add income in Anno 1800 and dislike pollution and noisy industry (verified, [Wikipedia](https://en.wikipedia.org/wiki/Anno_1800)).
- Frostpunk's laws trade productivity for discontent (verified, [Wikipedia](https://en.wikipedia.org/wiki/Frostpunk)).

### Other layers: goals, rivals, titles
- Anno 1800 has AI opponents building on the same map (verified, [Wikipedia](https://en.wikipedia.org/wiki/Anno_1800)); SimCity 4 has neighbor cities and deals with them (verified, [Wikipedia](https://en.wikipedia.org/wiki/SimCity_4)).
- Pocket City 2 runs quests and challenges for XP (verified, official site); Islanders makes the score the goal (verified).
- Classic SimCity names city sizes from village to megalopolis, and Cities: Skylines names its milestones from a hamlet upward (from memory, unverified).

### What players like and dislike
- **Timers and drip-fed income.** Pocket Gamer's SimCity BuildIt review calls the production timers "too long to ignore, too short to go away and play something else," says daily income looks "designed to ensure your daily income is slightly less than needed to make one essential building," and concludes that the core game is "buried beneath egregious free to play additions," while still praising the pleasure of watching the city grow (verified, [Pocket Gamer](https://www.pocketgamer.com/simcity-buildit/review/)). Pocket City's makers sell its absence of microtransactions as a feature (verified).
- **Gating in a sandbox.** Cities: Skylines built in the "Unlock All" bypass and unlimited money (verified), which says a real share of sandbox players want both off.
- **Scripted goals wear out.** Critics praised Frostpunk's crisis management but criticized its lack of replay value (verified, [Wikipedia](https://en.wikipedia.org/wiki/Frostpunk)).
- **No progression can work.** Townscaper scored 86 on PC at Metacritic with no goals at all (verified, [Wikipedia](https://en.wikipedia.org/wiki/Townscaper)). Progression is a choice, not a requirement.
- Players resent sudden abandonment and decay spirals in SimCity, and money stops mattering in the late game of Cities: Skylines (both from memory, unverified).

What this means for Tilebury: growth on its own for private buildings, explained by a visible checklist; unlocks with an opt-out; no timers, materials or waiting walls; titles as goals with a progress display; and a rival as the cheapest "someone to beat."

## 4. Options

### The key fork: placed buildings that grow, or zoning
Rob's example ("upgrade on their own, like when you lay down zoned areas in Sim City") can be had either way. The difference is who chooses the buildings.

| | Placed buildings that grow (option A) | Zoning (option B) |
|---|---|---|
| What the player places | Specific buildings, as today | Residential, commercial and industrial zone brushes; parks, services and civic buildings by hand |
| Build menu (question 3) | Same categories, plus locked and "new" states as titles unlock tools | Homes and Work collapse into three zone tools, which separates commercial and industrial by construction. New building types from question 2 become things the town grows, not things the player picks |
| Art | Two more looks for each growing type (14 looks for 7 types), drawn by adding a level parameter to the existing model functions | Existing models become the grown buildings, plus a zoned-lot tint, a construction stage, merging lots into 2x2 and 3x3 buildings, and an abandoned look |
| Simulation | Monthly per-building checks and capacity helpers | A growth engine: where to spawn, which type and size, merging and replacing buildings, abandonment |
| Save format | One more number per building | A per-tile zone array plus growth state |
| Control and feel | You choose every building and spot, and growth is the town's answer. Keeps the diorama feel the screenshots show | You choose where and what kind; the town chooses the buildings. Classic SimCity feel; the R/C/I bars already point that way |
| Clicking at scale | Drag rows as today; a 500-building town is a lot of placing | Paint big areas and the town fills them |
| Build size | Medium; the first slice is small | Large |
| Main risk | Growth reads as background noise | Becomes a SimCity clone with less of Tilebury's hand-placed charm; surprise spawns ("why is a factory there?") |

My read: zoning answers "I'm tired of placing every house," which isn't what Rob asked. Placed buildings that grow answer "my town never changes after I build it" and keep the toy pleasure of choosing each building. Zoning stays available later: option A's levels are exactly what a zoned building would need, so nothing built for A is wasted if Rob later wants B.

### Option A: Grow in place (recommended)
- **What the player sees and does.** Places buildings as today. Over the following months, houses gain a second floor and then become a pair of townhouses; apartments grow taller; shops add floors; factories add sheds and then turn into a cleaner modern plant. The inspector shows "Level 2 of 3" with a progress bar and the next level's needs as ticks and crosses. A title chip under the city name shows the next title's conditions; new tools unlock when a title is reached.
- **Decisions it creates.** Where to put parks, shops, police and fire stations so blocks can reach level 3; when to add jobs so homes can grow (the R bar becomes a growth gate); whether to put factories near homes (the I bar needs them, but pollution caps home happiness); in Budget mode, whether to spend on services that unlock growth or on the next unlocked building.
- **Plug-in points.** `config.js` (level and title tables), `world.js` (level field and save), `sim.js` (capacity helpers and a month-end growth step), `sprites.js` (a level parameter in each model function, plus wider cache keys), `ui.js` (inspector rows, title chip, locked tools), `main.js` (save and load, titles, tool locks, the undo fix). Details in Section 5.
- **Build size.** Medium for all of it; small for the houses-only slice.
- **Risks.** Feeling passive (the town grows without you); waves where a hundred buildings level up in the same month (an early version of these rules did exactly that in the headless runs; a monthly cap fixes it, Section 5); toast spam; art workload (14 new looks); level-downs that feel arbitrary. Performance and save compatibility are low risk (Section 5).
- **Smallest playable version.** Houses only: three levels, three looks, the inspector checklist and a toast for the first level-2 and level-3 house.

### Option B: Zoning
- **What the player sees and does.** Picks a Residential, Commercial or Industrial brush and paints tiles beside roads. Each month, empty zoned tiles fill with buildings while that zone's bar is positive, then grow and densify with happiness: houses, then apartments, then tower blocks on merged lots. Parks, services and civic buildings are still placed by hand.
- **Decisions it creates.** How much of each zone and where (pollution, traffic, commutes); which services to place to raise desirability. Far less clicking in a big town.
- **Plug-in points.** A new per-tile `zone` array in `World` (saved like `road`, base64); a growth step in `Sim` that spawns, upgrades and replaces buildings (using `World.canPlace` and `addBuilding`); zone tools in `TOOLS` (rect mode) and a zone tint in `render.js`; `ui.js` inspector for zoned lots; undo snapshots must include zones.
- **Build size.** Large: lot merging, spawn rules and abandonment are each a day or more to make readable.
- **Risks.** Loses the hand-placed look that sets Tilebury apart (question 8); the player can't pick building looks, which undercuts question 2; surprise spawns; abandonment spirals are the kind of unpredictable loop Rob avoids; older saves load as unzoned placed buildings (fine, but mixed).
- **Smallest playable version.** "Zone-lite": three brushes on 1x1 tiles only. Each month, up to five zoned empty tiles with a road and a positive bar become a House, a Shop or (where four industrial tiles make a free 2x2) a Factory. Half a day. This is the "step back and rethink" option to play against A.

### Option C: Mayor's upgrades, by hand
- **What the player sees and does.** Buildings don't change by themselves. When a building meets the next level's needs, its inspector shows an Upgrade button (and a drag "Upgrade" tool covers a block, like Bulldoze). In Budget mode upgrading costs money: about 60% of the building's price for level 2 and 120% for level 3. Titles unlock both buildings and upgrade levels.
- **Decisions it creates.** Which neighborhoods to invest in first; money now against income later; it's the clearest money sink. This is also the hybrid Rob mentioned: the town decides when a building qualifies, and the player decides whether to pay for it.
- **Plug-in points.** As option A without the automatic growth step, plus an `upgrade` tool in `TOOLS` and a branch in `Game.plan` and `Game.commit` (cost, preview, undo), modeled on Bulldoze.
- **Build size.** Medium-small.
- **Risks.** Tedium at scale (hundreds of houses to click); in Sandbox, upgrades are free, so the decision disappears and it becomes chores; no feeling of a town growing by itself, which is what Rob's example asked for.
- **Smallest playable version.** A drag Upgrade tool for houses: $80 to level 2 when happiness is 60 or more, $150 to level 3 when it's 72 or more with police and fire cover.

### Option D: Charters and a rival, with no building levels
- **What the player sees and does.** The title chip shows a charter: three or four goals for the next title (residents, average happiness, crime below Moderate, a particular building). Meeting it grants the title, unlocks buildings and plays a short ceremony. A fictional neighboring town grows on its own curve, shows its population and title on the HUD, and needles you in toasts when it gets somewhere first. Reach City before it does.
- **Decisions it creates.** What to push now (size against quality) to meet the charter before the rival; a reason to play faster or better. It tests Rob's "someone I want to beat" directly.
- **Plug-in points.** `TITLES` and `RIVAL` tables in `config.js`; `checkTitles()` beside `checkMilestones()` in `main.js`; the rival's population updated in `endMonth`; HUD chip and toasts in `ui.js`; `prog` and `rival` objects in the save.
- **Build size.** Small to medium.
- **Risks.** Time pressure may sit badly with a relaxed sandbox; a scripted rival can feel fake; without levels, the town still never changes after placement, which was half of Rob's ask.
- **Smallest playable version.** Five population-only titles and one rival line on the HUD, one to two hours. The rival's population follows a logistic curve from 60 toward 12,000 at 12% a month, which reaches 1,000 in month 24, 2,500 in month 33 and 5,000 in month 42 (5.6 minutes at 1x). My scripted Budget player reached 5,000 in month 37, so a fast player wins narrowly and a slow one loses.

### Other layers considered
- **Challenges and scenarios** (a preset map with a goal and a time limit, such as a smoggy factory town to clean up without losing jobs) need titles and levels to exist first, and Frostpunk's reviews suggest scripted goals wear out. Later, and a good fit for question 8.
- **Policies** beyond taxes (Frostpunk's laws, Cities: Skylines' district rules) add a menu of switches; a single Budget tax dial (Section 5) is the smallest version worth testing.
- **Land value** as a separate number isn't needed: a home's happiness already blends what land value measures elsewhere (parks, shops, civic pride, views, pollution, crime, traffic), so it stands in for land value in the level rules.
- **Experience points** as a separate currency (Pocket City 2 earns them from quests) add a meter to fill; titles that need levels reward the town being good, not just busy, without a new currency.

## 5. Recommendation

### Direction and why
Build option A (grow in place) as the core, with option D's titles as the spine and income tied to levels. Play it against two other slices: the rival race (option D) and zone-lite (option B, the "step back and rethink" option).

- It answers each layer Rob named: buildings upgrade on their own, titles unlock buildings, and higher levels make more income.
- It joins them into one loop instead of three checklists (below).
- It carries stakes: something to lose (levels can drop; a fire can burn a level-3 building to ruins, which gives fire stations a new job) and, with the rival slice, someone to beat.
- It follows the evidence: private buildings grow on their own in SimCity 4 and Cities: Skylines, needs-as-checklist is Anno's clearest idea, and the complaints about SimCity BuildIt (timers, materials, drip-fed income) are all avoided. Cities: Skylines' built-in Unlock All argues for an opt-out.
- It fits the code: capacity helpers, a month-end step, one more number per building in the save, and a level parameter in the art.

### One loop, not three checklists
1. You place buildings, as today.
2. Their surroundings (parks, shops, police, fire, jobs on their roads, the R/C/I bars) decide whether they qualify for the next level.
3. After a run of good months a building levels up: more residents or jobs, more tax, a new look.
4. Levels and population count toward the next title.
5. The title unlocks bigger buildings and services (Office Tower, Town Hall, Mall, Stadium, question 7's landmarks).
6. Those buildings are what the next levels need (police and fire cover for level-3 homes and workplaces, civic pride for a City), and in Budget mode the extra income pays for them. Back to step 1.

The R/C/I bars become the growth engine, as in SimCity: homes only grow when their roads have jobs, and workplaces only grow when the town wants more of them.

### First-pass numbers
Capacity by level (+50% per level):

| Building | Level 1 | Level 2 | Level 3 |
|---|---|---|---|
| House | 6 residents | 9 | 12 |
| Apartments | 60 | 90 | 120 |
| Tower Block | 360 | 540 | 720 |
| Shop | 8 jobs | 12 | 16 |
| Office Tower | 120 | 180 | 240 |
| Shopping Mall | 240 | 360 | 480 |
| Factory | 80 | 120 | 160 |

Rules, checked at each month end (needs use the inspector's own chip thresholds, so the checklist matches the chips players already see):

| Step | Homes | Workplaces |
|---|---|---|
| Level 1 to 2 | 6 months in a row with happiness 60 or more, "Shops nearby," and unemployment on its road network at or below 15% | 6 months in a row fully staffed, with its bar (C for Shop, Office Tower and Mall; I for Factory) above −0.25 |
| Level 2 to 3 | 12 months in a row with happiness 72 or more, shops and a park nearby, police cover, fire cover, and unemployment on its roads at or below 15% | 12 months in a row as above, plus police cover (Shop, Office Tower, Mall) or fire cover (Factory) |
| Keeping a level | Level 2 needs happiness 45 or more; level 3 needs 57 or more and shops nearby. After 12 bad months in a row, drop one level | At least 70% staffed; after 12 bad months in a row, drop one level |

Pace: at most 5% of growing buildings (at least 3) level up each month, longest-qualified first. A home is skipped if its level-up would push its network's projected unemployment over 15%, and a workplace if its bar would fall below −0.25 once its new jobs are counted.

At 1x, level 2 takes 48 seconds of good conditions and level 3 another 96 seconds.

Taxes by level: residents pay $2, $2.50 or $3 a month by home level; workers pay $1.50, $2 or $2.50 by workplace level (service and civic workers stay at $1.50).

Titles:

| Title | Needs | Unlocks |
|---|---|---|
| Hamlet | (start) | Road, House, Shop, Factory, Park, Fire Station, the Landscape tools |
| Village | 250 residents | Apartments, Police Station |
| Town | 1,000 residents and 5 buildings at level 2 or higher | Office Tower, Town Hall |
| Large Town | 2,500 residents and 40 buildings at level 2 or higher | Shopping Mall, Tower Block |
| City | 5,000 residents, average happiness 60 or more, 15 buildings at level 3, and a Town Hall | Stadium, and question 7's landmarks |
| Metropolis | 10,000 residents and 60 buildings at level 3 | Question 7's largest landmarks; a closing celebration |

The Fire Station is open from the start because a fire can break out in the first building (`fire.js`).

What the headless runs say about these numbers (rules as above, Section 8 for method):
- **Balanced town** (the demo-count town with 16 factories, 3 police and 3 fire stations): the first level-ups came in month 6; there were 180 level-ups by month 12, 279 by month 24 and 293 by month 36. Population rose from 6,680 to about 9,500 (+43%) and income from $18,550 to $26,600 (+43%) at today's tax rates, with unemployment at or below about 10% throughout. Two more seeds landed within 1% on population and income. Level 3 reached 13 buildings by month 24 and 16 to 35 by month 36 across the three seeds, so City's "15 at level 3" arrives around months 30 to 36 if the player does nothing more.
- **Demo-count town as built** (6 factories, unemployment 15%, I bar full): only the 6 factories and 58 homes grew, population rose 8%, and growth then waited for jobs. In play, the inspector would say "Needs jobs on these roads," and the fix is more factories. That is the decision the system is meant to create.
- **Without the monthly cap**, whole cohorts leveled in the same month: 118 homes at once, unemployment from 13% to 22%, then a freeze. Keep the cap.
- **With level-based taxes**, the same balanced town's income reached $33,700 by month 36, 82% above the town without levels.

### The economy in Budget and Sandbox modes
- **Budget.** Keep level-1 rates: the measured early game already has tension from month 10 to month 34. Levels then raise income by about 43% at today's rates, or about 80% with level-based taxes, in a balanced town, so the late game needs things worth buying: the unlocked buildings themselves (Tower Block $6,000, Mall $8,000, Stadium $20,000), service upgrades later (for example, a level-2 Police or Fire Station for $5,000 with 4 more tiles of radius and one more car), and question 7's landmarks. Even so, at $13,500 to $19,000 a month a Stadium is about a month and a half of surplus (12 seconds at 1x). If Rob wants late-game pressure, the next levers are a three-step tax rate in Budget only (Low: −25% income, +5 happiness; High: +25% income, −6 happiness) and service upkeep that grows with the residents covered. Both are untested.
- **Sandbox.** The same loop runs on quality and time instead of money: level 3 can't come sooner than 18 months after the conditions are met. Show monthly income on the HUD as a prosperity number. Unlocks: on by default for new cities in both modes, with an "All buildings unlocked" switch in the New City dialog; cities saved before this change load with everything unlocked.

### Where it plugs into the code
- **`config.js`.** A `LEVELS` table (capacity multipliers, taxes, months, thresholds, the 5% cap) and `levels: 3` on the seven growing types. Raise each type's `height` to its tallest level, since it sizes the sprite canvas: Apartments from 2.75 to about 3.9 (13 floors at level 3), Tower Block from 4.6 to about 5.6, Office Tower from 6.6 to about 8. A `TITLES` table (needs and unlocks).
- **`world.js`.** `addBuilding` adds `level: 1, grow: 0, decline: 0`. `serialize` appends the level as a sixth element (`[type, x, y, variant, occ, level]`); `deserialize` reads it with a default of 1. Older saves load at level 1, and older builds ignore the sixth element, so saves stay compatible both ways; keep `v: 1`. Undo snapshots copy the level automatically (records are spread-copied); apply the undo fix from Section 2.
- **`sim.js`.** Add `residentsOf(b)` and `jobsOf(b)` and use them wherever `step()` reads `def.residents` or `def.jobs` (lines 173 to 179, 220 to 235, 242 to 243). My harness made exactly this substitution and the simulation otherwise ran unchanged. Keep the per-network `jobless` array on `this`. Add a month-end growth step, called when `tick % TICKS_PER_MONTH === 0` (line 269), that counts qualifying and failing months per building, applies the cap and checks, and changes levels. On a level-up, set `b.born = game.clock` to replay the pop-in animation (`render.js` 1377) and call `particles.burst(b, 6)`. Compute income by level in the existing loop instead of line 265.
- **`sprites.js`.** Pass the level to the model functions (`BUILDING_MODELS[type](m, vc, size, level)` via `paintModel`); return it from `buildingLook`; add it to the `buildingSprite` key with the wider key scheme (Section 2, item 8); give `buildingMassing` and its three caches a level so picking, shadows, the selection outline and status-icon heights follow the taller looks. `buildingIcon` stays at level 1 for the toolbar.
- **`ui.js`.** Inspector: a "Level 2 of 3" row with a meter for months qualified, the next level's needs as ticks and crosses using the existing chip wording, and a warning in the note line while a building is losing its level. HUD: a title chip in the city-name panel (`index.html` 16 to 19), clickable for the full list of needs. Toolbar: locked tools grayed out with "Unlocks at Town" in the tooltip, and a "new" dot on a category until opened. Toasts only for each type's first level 2 and level 3 and for titles. Update "How the town grows" in Help (`ui.js` 781). Optional later: a "Growth" data view coloring buildings by level, or by ready and blocked.
- **`main.js`.** Save `prog: { title, unlocked, allUnlocked }`, with old saves defaulting to everything unlocked. Add `checkTitles()` beside `checkMilestones()` (line 686). `setTool` (line 293) refuses a locked tool with a toast, which also covers the number keys (`input.js` 150). Add the New City switch.
- **Untouched.** `fire.js` (the "burned down" toast could name the lost level) and `agents.js` (cars are capped at 240, `agents.js` 14 to 15, so bigger towns add no traffic agents).

Art for each level, all in the existing procedural style:

| Building | Level 2 | Level 3 |
|---|---|---|
| House | A second story and a porch or garage | A pair of semi-detached townhouses filling the tile, two roofs and two doors |
| Apartments | Three more floors and balconies | Five more floors, a roof garden and a water tower |
| Tower Block | Taller towers | Taller again, with a lit crown and a glass canopy on the podium |
| Shop | A second story (the two-story look that variants 3 and 4 already draw) | A three-story corner store with a rooftop sign |
| Office Tower | Today's heights (level 1 becomes shorter) | Half again taller, with a spire or crown |
| Shopping Mall | A second wing or a parking deck | A glass dome over the atrium |
| Factory | A second shed and another tank | Clean cladding, a solar roof and one slim stack |

Performance: the growth step runs once a month over every building using `factorsFor` lookups. In the harness, 72 game months of the balanced town took 13.3 seconds in Node with levels against 11.5 seconds without, which is at most about 25 milliseconds per month-end check (unoptimized, and partly the larger town), once every 8 seconds at 1x or every 2 seconds at 4x. Spread the check over several ticks if it ever shows as a stutter. The visible cost is sprites: up to three times as many distinct building sprites per zoom level, created on demand and dropped after 5 seconds unused (`SpriteCache`). Check memory at the closest zoom in a big town.

### The first slice Rob could play within hours
**Houses grow.** Only the House gets levels: 6, 9 and 12 residents; the home rules and monthly cap above; two new looks; the inspector's level row and checklist; a toast for the first level-2 and level-3 house; the level saved as the sixth element. No titles, unlocks, workplace levels or tax changes. Roughly 200 lines across `config.js`, `world.js`, `sim.js`, `sprites.js` and `ui.js`.

A ten-minute test: in a new Sandbox city, build two blocks of houses, one with a shop and park beside it and one without, and enough jobs on the same roads. Then add police and fire cover to one block and watch which houses grow.

Then two more to play against it:
- **Titles and locked tools** (2 to 3 hours): the title chip, locked tools and five titles on population alone; add the level conditions once houses grow.
- **Rival race** (1 to 2 hours): option D's smallest version. It tests "someone to beat" on its own.
- **Step back and rethink: zone-lite** (half a day): option B's smallest version, to check whether Rob would rather paint than place.

### What to watch for
- Does Rob notice a house level up without being told? If not, the looks aren't different enough at normal zoom.
- Does he move or add parks, shops, police or jobs because of the checklist, or ignore it?
- Does he feel the town is answering what he did, or that he's watching it happen without him?
- Can he tell from the inspector alone why a house is stuck?
- Do level-downs feel fair? Are the pops and toasts welcome or noise?

### What would make us drop or change it
- He can't say after ten minutes why one house grew and another didn't: simplify the rule to happiness alone, or switch to manual upgrades (option C).
- He doesn't care whether houses grow: levels aren't a reason to play on their own; lean on the rival (option D) and question 7's landmarks.
- He loves the growth but is tired of placing every house: add zoning (option B) on top of the levels.
- Waves, toasts or level-downs annoy him: slow the cap, cut the toasts, or drop level-downs.

### Riskiest untested assumption
That Rob notices, and wants to cause, a placed building quietly growing a level because of the parks, shops, services and jobs around it. The thresholds, taxes and titles are tuning on top of that; the houses-only slice tests it in an afternoon.

### Sample in-game text (original, for Rob to judge)
- Title: "Tilebury is now a Village. Apartments and Police Stations unlocked."
- First of a kind: "First Level 3 home in Tilebury."
- Inspector: "Level 2 of 3. Next level: Shops nearby ✓, Park nearby ✓, Police cover ✗, Happiness 68 of 72."
- Inspector, stuck: "Can't grow: not enough jobs on these roads."
- Inspector, slipping: "Losing its level in 5 months: happiness below 45."
- Rival (option D), with a fictional town name such as Grudgeworth (a quick search found no real town by that name): "Grudgeworth passed 2,500 residents and named its bypass after its mayor." "Grudgeworth's mayor calls Tilebury 'a parking lot with ambitions.'" "Grudgeworth made City first. Its council voted itself a bonus and blamed your traffic."

## 6. Links to the other seven questions
- **1. Utilities.** Power, water and waste are natural level-3 needs ("needs water" for a level-3 home). To avoid tedium, add them only at level 3 and don't let short outages cause level-downs. Utility buildings fit the title unlocks. Conflict to settle: if every building needs utility coverage from level 1 as well as the level needs here, the checklist gets long.
- **2. Buildings and parks.** Overlap: a new "bigger home" type can duplicate a level (a Terrace building against House level 3). Suggest levels make existing types bigger and new types add new functions. Bigger parks fit as unlocks (Town, City) and as easier ways to meet "Park nearby." New art variants need to work at every level.
- **3. Build menu.** Locked and "new" states; the unlock order decides what a Hamlet's menu shows (four or five buildings, which eases crowding early). Separating commercial and industrial in the menu matches the separate C and I bars that now gate growth. Number keys must respect locks.
- **5. Crime.** Crime lowers happiness, which blocks levels, and police cover is a level-3 need, so crime matters more without designing anything new. If question 5 makes higher-level shops bigger targets, that fits "something to lose." Avoid crime events that knock levels off directly.
- **6. Random events.** Events shouldn't erase levels; at most they damage a building and pause its growth count. Fire already turns a level-3 building into ruins, so event damage should stay lighter than fire.
- **7. Stadiums and landmarks.** Landmarks are the natural late unlocks and City or Metropolis requirements; civic pride could become a level-3 need for workplaces; tourism is the late-game income layer. This report only reserves slots in the title table.
- **8. Differentiation.** Grow in place keeps the hand-placed diorama look, and the rival and title text can carry Tilebury's satirical voice. If question 8 picks an angle such as a story or a rival, the title spine can host it.
- **Soundtrack.** Titles and each type's first level 3 are natural cue points for short stingers.

## 7. Open questions for Rob
1. **Grow on their own, by hand, or zoning?** Default: on their own (option A), with zone-lite as a comparison slice.
2. **Lock buildings behind titles?** Default: yes for new cities in both modes, with an "All buildings unlocked" switch in New City; cities saved before the change stay fully unlocked.
3. **Can buildings lose levels?** Default: yes, one level after 12 bad months in a row, never directly from random events.
4. **Should higher levels pay more tax?** Default: yes ($2, $2.50, $3 per resident; $1.50, $2, $2.50 per worker), with level-1 rates unchanged.
5. **Should Budget mode get harder late?** Default: not yet. Add things to buy first (unlocks, service upgrades, landmarks), then decide on a tax dial after playing.
6. **Show income in Sandbox?** Default: yes, monthly income without funds.
7. **Level names.** Default: "Level 2 of 3" in the inspector, plus a plain name per level in the tooltip (House: Cottage, Family Home, Townhouses).
8. **Spelling.** The game's text uses some British spellings ("Colour the map," "flats"). Default: American English in new text; Rob decides whether to convert the old.
9. **Rival town.** Try it, and how sharp? Default: as the third slice, with a fictional name and taunts with bite, no real people.
10. **Toasts.** Default: titles and each type's first level 2 and level 3 only, not every level-up.

## 8. Evidence and limits

**Files read.** In full: the shared brief, the game-design and creative-work skills, `game-overview.md`, and in the clone (a read-only local clone at commit `45f9251`) `js/config.js`, `js/sim.js`, `js/main.js`, `js/world.js`, `js/ui.js`, `js/fire.js` and `js/util.js`. In part: `js/sprites.js` (house, apartment, shop, office, factory, tower, mall and stadium models, massing, caches, sprite keys, icons), `js/agents.js` (constants, trips, patrols), `js/render.js` (building drawing and status icons), `js/terrain.js` (footprints, height generation), `js/input.js` (tool keys), `js/audio.js` (sound names) and `index.html` (HUD). Screenshots viewed: `01-overview.jpg`, `02-stadium-services-homes.jpg`, `03-closeup-stadium-police-fire.jpg`, `07-crime-view-stadium-inspector.jpg`. The demo town's figures (5,439 residents, 57% happiness, 13% unemployment, $14,784 income, $2,194 upkeep) are from `game-overview.md`.

**Simulation method.** Scripts in `scratch/04/` in the plan folder. `harness.js` loads the clone's `util`, `config`, `terrain`, `world`, `sim`, `sprites` (for constants), `agents` and `fire` files unchanged into a Node VM with a stub game (no DOM, renderer or UI), seeds `Math.random`, keeps fires on and advances time in 0.1-second frames as `Game.update` does, including cars and police patrols. The demo town's exact layout isn't available, so `townPlan` lays out the same building counts on 7 x 7 blocks of 6 x 6 tiles on a flat 96-tile river-valley map, with water cleared inside the town. That copy settled at 5,600 to 5,700 residents, 62% to 65% happiness, 15% to 17% unemployment and about $15,100 income, close to the demo's figures. Runs:
- `baseline.js`: 50 months; happiness distribution and the share of homes meeting each need.
- `whatif.js`: homes and/or workplaces 50% bigger; averages over months 31 to 50; seeds 1 and 2 agree within 1%.
- `growth.js`: the scripted Budget player from $30,000, without and with levels.
- `lv.js` and `levels2.js`: the level rules, patched into a copy of `sim.js` by replacing `def.residents` and `def.jobs` with per-building helpers and, for the tax test, the income line. Rule set D in `lv.js` is the one in Section 5 (set C is the same without the monthly cap). On the balanced town, set D's population and income at month 36 agree within 1% across seeds 1 to 3; level-3 counts vary more (16 to 35), because shops hover near the C-bar gate.
- `notes.md` records every result.

**Assumptions and limits.**
- The scripted Budget player is a stand-in for a fast human: it builds from the R/C/I bars, places up to 8 buildings every 2 game seconds, adds services at fixed populations and parks only when happiness drops below 60. Real players place parks more freely and build more slowly, so the money-bound period would last longer for them. Its town plan caps the number of workplaces, so its growth stops once those are placed.
- The level runs measure capacity, jobs, unemployment and income, not how growth looks or feels. They don't include factory pollution by level, service upgrades, the tax dial or the title conditions' effect on play. No level-downs happened in any run, so the keep rules are untested.
- Simulated numbers vary with the random seed; the ones quoted are seed 1 unless a range is given.

**Sources opened.** [Cities: Skylines (Wikipedia)](https://en.wikipedia.org/wiki/Cities:_Skylines); [Cities: Skylines II (Wikipedia)](https://en.wikipedia.org/wiki/Cities:_Skylines_II); [SimCity 4 (Wikipedia)](https://en.wikipedia.org/wiki/SimCity_4); [Anno 1800 (Wikipedia)](https://en.wikipedia.org/wiki/Anno_1800); [How To Increase Population In Anno 1800 (GameRant, April 18, 2024)](https://gamerant.com/anno-1800-how-increase-population-upgrade-tier/); [Islanders (Wikipedia)](https://en.wikipedia.org/wiki/Islanders_(video_game)); [Townscaper (Wikipedia)](https://en.wikipedia.org/wiki/Townscaper); [Banished review (Gamer Matters, January 23, 2016)](https://gamermatters.com/banished-reviewmalaya/); [Frostpunk (Wikipedia)](https://en.wikipedia.org/wiki/Frostpunk); [SimCity BuildIt review (Pocket Gamer, December 18, 2014)](https://www.pocketgamer.com/simcity-buildit/review/); [Pocket City official site](https://pocketcitygame.com/).

**Couldn't verify.** SimCity 4's reward-building thresholds (StrategyWiki returned an error); the Paradox and Fandom wiki pages for Cities: Skylines (blocked); whether Anno 1800's upgrade is a paid player action; the size names in classic SimCity and Cities: Skylines milestones; complaints about SimCity abandonment spirals and about money mattering little late in Cities: Skylines. Each is marked "from memory, unverified" where it appears.