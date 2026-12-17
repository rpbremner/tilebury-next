# Tilebury: how the game works today

Reviewed December 17, 2026 from GitHub `rpbremner/tilebury`, branch `main`, commit `45f9251` (December 16, 2026, "Draw the ground from cached image tiles"). Read-only reference: a local clone at that commit. Live build: https://rpbremner.github.io/tilebury/. File and line references below are to that commit.

## What it is
A small isometric city-building sandbox in the browser: plain HTML, CSS and JavaScript on a `<canvas>`, no build step, no dependencies, all art drawn in code. About 355 KB of source. Saves to the browser's `localStorage` (one city per site). A soundtrack is being built in a separate chat; nothing here covers music.

| File | Size | What it holds |
|---|---|---|
| `js/config.js` | 9 KB | Building catalogue (`BUILDINGS`), tools (`TOOLS`), toolbar groups (`TOOL_GROUPS`), economy and pacing constants, data views (`OVERLAYS`) |
| `js/sim.js` | 14 KB | Road networks, influence maps, happiness, occupancy, jobs, crime, demand (R/C/I), monthly budget, data-view values |
| `js/main.js` | 25 KB | `Game`: city lifecycle, tools and placement plans, undo/redo, time, milestones, save/load, main loop |
| `js/world.js` | 14.5 KB | Map arrays, placement rules (`canPlace`), building records, save format, landscape generation |
| `js/fire.js` | 10 KB | Fires: outbreaks, growth, spread, engine call-outs, ruins |
| `js/agents.js` | 41 KB | Cars, police patrols, fire engines (routing, queues, give-way), particles |
| `js/sprites.js` | 66 KB | Procedural isometric art: one model function per building type, variants, vehicles, trees, icons |
| `js/render.js` | 75 KB | Camera, rotation, cached ground tiles, buildings, overlays (data views), previews |
| `js/ui.js` | 43 KB | HUD, toolbar and flyout menus, tooltips, inspector, minimap, dialogs (welcome, help, new city) |
| `js/terrain.js` | 18 KB | Hills, Raise/Lower/Level, road grading |
| `js/audio.js` | 3.5 KB | Synthesized sound effects |
| `js/input.js`, `js/util.js` | 7 KB, 5 KB | Input; random numbers, noise, color, geometry |

## The player's loop
1. Start a new city: landscape (river valley, lakeland, coastline, island), terrain (flat, rolling, hilly), map size (48, 64 or 96 tiles square), mode (Sandbox with unlimited money, or Budget starting with $30,000), seed.
2. Lay roads (L-shaped drags; ramps on slopes, bridges on water). Shape land (raise, lower, level, water, land, sand, trees).
3. Place buildings one by one, or drag rectangles of 1x1 buildings. There is **no zoning**: the player places each specific building. Every building needs an adjacent road to work (parks work without one).
4. Watch homes fill, workplaces staff up, cars drive, fires break out and get put out. Check data views and the inspector.
5. Everything is unlocked from the start. **There is no progression system** beyond population milestones (50, 100, 250, 500, 1,000, 2,500, 5,000, 10,000, 25,000), which only show a toast and play a sound (`main.js` `checkMilestones`, `config.js` `POP_MILESTONES`). Buildings never upgrade; each building's art variant is fixed at placement.

## Building catalogue (`config.js`)
| Building | Kind | Size | Cost | Capacity | Upkeep/mo | Notes |
|---|---|---|---|---|---|---|
| House | res | 1x1 | $120 | 6 residents | | 6 art variants |
| Apartments | res | 1x1 | $600 | 60 | | 4 variants |
| Tower Block | res | 3x3 | $6,000 | 360 | | 2 variants |
| Shop | com | 1x1 | $250 | 8 jobs | | Shop influence r6 |
| Office Tower | com | 2x2 | $2,000 | 120 jobs | | Small shop influence r5 |
| Shopping Mall | com | 3x3 | $8,000 | 240 jobs | | Shop influence r11 |
| Factory | ind | 2x2 | $1,500 | 80 jobs | | Pollution r7; fire risk 4x |
| Park | park | 1x1 | $150 | | $10 | Park influence r5; 4 variants |
| Town Hall | civic | 2x2 | $5,000 | 20 jobs | $50 | Civic influence r10 |
| Police Station | service | 2x2 | $2,500 | 20 jobs | $80 | Police cover r14; 2 patrol cars |
| Fire Station | service | 2x2 | $2,500 | 20 jobs | $80 | Fire cover r14; 2 engines |
| Stadium | civic | 4x4 | $20,000 | 60 jobs | $200 | Civic influence r16, strength 1.2 |
| Ruins | ruins | burned building's size | | | | Left by a fire; bulldoze to clear |

Building type ids (`BT`) are stored in saves and must never be renumbered.

## Simulation (`sim.js`, one tick = 0.5 game seconds)
- **Road networks.** Connected road components. Workers only take jobs on their own network, and trips stay on it.
- **Influence maps** stamped around buildings, fading with distance: park, shop (shops, malls, offices), civic (town hall, stadium), pollution (factories), nature (water and trees within 2 tiles), police cover and fire cover (staffed stations with a road), crime, traffic.
- **Home happiness** (target, then eased 30% a tick): `50 + 20 park + 12 shop + 14 civic + 10 nature + 5 police + 4 fire − 48 pollution − 25 joblessness − 24 crime − 12 traffic`, minus 35 without a road, minus 40 while on fire, clamped 0 to 100. Each factor is 0 to 1 at the home's central tile.
- **Occupancy.** A home's target share is `0.15 + 0.85 × target happiness/100 + 0.25 × R demand` of capacity (the target before easing); it moves toward it in random steps. 55% of residents look for work. Workplaces fill to `jobs × min(1, labor/jobs)` on their network.
- **Demand bars (R/C/I).** R = jobs versus labor; C = 0.25 × population versus commercial jobs (shops, offices, malls); I = 0.3 × population versus industrial jobs (factories). Each is −1 to +1. Service and civic jobs count toward total jobs but not toward C or I.
- **Crime.** Each building has a crime level that eases 15% a tick toward `pressure × (1 − 0.85 × police cover)`. Pressure: homes `0.06 + 0.3 × fullness + 0.45 × network joblessness + max(0, 55 − happiness)/120`; commercial `0.1 + 0.3 × staffing`; industrial 0.16; civic and parks 0.06; ruins 0.2; police and fire stations 0. Buildings above 0.03 stamp a neighborhood crime map (radius 4), capped at 1. **Crime's only effect is on home happiness (up to −24)**, and through happiness on occupancy and on crime itself. Police patrol cars (up to 2 per station, scaled by staffing) drive to buildings within 14 tiles on the same network, picked by a weighted random draw (`0.02 + crime²`), with sirens when crime is above 0.45; **each arrival halves that building's crime** (`agents.js` `arrived`). No crime events, theft, money loss, arrests or jail. The inspector shows Low, Moderate or High; a Crime data view exists.
- **Fires** (`fire.js`). Chance per second per building = `1/60000 × fire risk × size × (1 − 0.85 × fire cover)`. A fire grows until engines arrive (1 or 2, from the nearest stations on the same network), can spread to neighbors and trees, and burns a building to ruins if left. Toasts and sounds announce fires. Fires can be switched off in the menu.
- **Traffic** (`agents.js`). Up to 240 cars (0.08 per resident) make trips home to work, shops, parks and civic buildings by time of day, with A* routing that avoids busy roads, lane queues and give-way rules at junctions. Jammed roads lower happiness of homes beside them.
- **Economy.** Monthly income = $2 per resident + $1.50 per worker; upkeep = building upkeep + $0.50 per road tile + $2 per bridge tile. Budget mode blocks spending you can't afford; going into the red only shows a toast. Sandbox mode has unlimited money.
- **Time.** A month passes every 8 seconds at 1x (speeds 1x, 2x, 4x). The day/night clock is separate from the calendar: one full day/night cycle lasts 240 seconds at 1x, about 30 game months. The clock sets the traffic pattern (quiet at night, rush hours around 8:00 and 17:30 in `agents.js` `updateMood`) as well as lit windows and street lights; it doesn't enter the crime, fire or happiness formulas directly. (Corrected December 17, 2026: an earlier version called day/night cosmetic.)

## Interface (`ui.js`, `index.html`)
- HUD: city name, date and clock; population, jobs filled/available, average happiness, funds and monthly net; R/C/I demand bars (tooltip: "R: homes, C: shops and offices, I: factories").
- Toolbar: Select, Road, Bulldoze; then four categories that open flyout menus: **Homes** (House, Apartments, Tower), **Work** (Shop, Office, Mall, Factory), **Services** (Park, Town Hall, Police, Fire, Stadium), **Landscape** (Trees, Raise, Lower, Level, Water, Land, Sand); then **Data** (Off, Traffic, Crime, Police cover, Fire cover, Happiness). Keys 1 to 9 pick house, apartments, shop, office, factory, park, town hall, police, fire.
- Building buttons show thumbnails rendered from the building sprites. The inspector already labels buildings Residential, Commercial, Industrial, Leisure, Civic or Public service (`KIND_LABELS`), but the toolbar puts commercial and industrial together under Work.
- Inspector: occupancy, happiness, crime level, fire damage, upkeep, "+" and "−" factor chips (park nearby, pollution, and so on), and a one-line note.
- Undo/redo, autosave, screenshots, minimap, help and welcome dialogs.

## Art (`sprites.js`)
Each building type has a model function built from boxes, gable and hip roofs, windows, awnings, cylinders, domes, discs, trees and parked cars (`modelHouse`, `modelPark`, `modelStadium` and so on), drawn for four view rotations and cached per zoom level and for night. "Massing" boxes per type drive shadows, click picking and selection. New building types need a model function, massing boxes, a catalogue entry, a tool entry and, if they have effects, sim code.

## Save format (`world.js`)
`serialize()` stores each building as `[type, x, y, variant, occ]` plus base64 map arrays. Any new per-building state (a level, a stock of garbage, a team record) needs a save-format extension that still loads older saves.

## A populated demo town (December 17, 2026)
Built with a script on a flat river-valley map: a 7 x 7 grid of road blocks with 322 houses, 131 apartments, 2 tower blocks, 68 shops, 8 offices, 2 malls, 6 factories, 129 parks, 1 town hall, 1 police station, 2 fire stations and 1 stadium, then run for about 50 game months. Result: 5,439 residents (capacity 10,512), 2,604 jobs all filled, 13% unemployment, 57% happiness, average crime 0.245 (the resident-weighted mean of homes' own crime scores, not the neighborhood crime map), demand R −0.40, C −1, I +1, income $14,784 a month against $2,194 upkeep. The simulation uses random numbers, so reruns vary.

Screenshots in `screens/`:
- `01-overview.jpg`: the whole demo town.
- `02-stadium-services-homes.jpg`: mid zoom with the stadium, police and fire stations, town hall, offices, mall and factories.
- `03-closeup-stadium-police-fire.jpg`: close-up of the stadium, police station, fire station, houses and apartments.
- `04-closeup-factories-offices-townhall.jpg`: close-up of factories, office towers, the town hall, a mall, shops and parks.
- `05-menu-work.jpg`: the Work menu (Shop, Office, Mall, Factory), at dusk.
- `06-menu-services.jpg`: the Services menu (Park, Town Hall, Police, Fire, Stadium), at night.
- `07-crime-view-stadium-inspector.jpg`: the Crime data view and the stadium's inspector.

## Things a planner should know
- Stadium and Town Hall do the same thing at different sizes: a happiness radius (civic influence). The stadium's inspector says only "Lifts the happiness of homes within about 16 tiles."
- Influence from parks, shops, offices, malls, factories, the town hall and the stadium is stamped whether or not the building has a road or any staff (`sim.js` `recompute`); only police and fire cover need a road and staff. So an unstaffed stadium with no road still lifts happiness.
- Parks are 1x1 only; their effect stacks but is capped at 1 per home.
- Pollution is the strongest single happiness factor (−48 at full strength).
- In the demo town, money piled up fast in proportion to costs (net +$12,600 a month at 5,400 residents, with a month every 8 seconds), so Budget mode had little financial tension at that size.
- The game's player-facing text uses some British spellings ("Colour the map", "flats").
