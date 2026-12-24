# Tilebury

A small isometric city-building sandbox that runs in the browser. Shape a procedurally generated landscape of hills, rivers and coastline, lay roads, and build homes, farms, workplaces and public services, then watch the town fill up with residents, traffic, crime and the occasional fire.

**[Play the published version in your browser](https://tilebury.robbremner.com/)**, or [run this source locally](#run-locally).

This repository is Tilebury's rebuild. The original version stays playable at https://rpbremner.github.io/tilebury/ (repository [rpbremner/tilebury](https://github.com/rpbremner/tilebury)).

JavaScript and TypeScript modules drawn on a `<canvas>`, bundled by esbuild, with no runtime dependencies. All art is generated in code.

## Features

- **Procedural landscapes**: river valley, lakeland, coastline or island, on flat, rolling or hilly terrain, with forests, beaches and rock outcrops. Choose Small (48×48), Medium (64×64), Large (96×96), Wide (128×128) or Vast (160×160) when starting a city. The same size, terrain, landscape and seed recreate the same map.
- **Building**: roads (drag an L-shaped path; roads climb slopes on ramps and cross water on bridges with railings, piers and lamps at the banks) and buildings from 1×1 to 4×4, in menus that follow the demand bars:
  - Homes (R): House, Apartments and High-Rise (3×3), then six for particular people, from Storefront Apartments to a Penthouse Tower;
  - Agriculture (A): Crop and Livestock Farms (2×2, 3×3 or 4×4), Orchard, Bee Yard, Fish Farm, Vineyard, Corn Maze and Greenhouse;
  - Commerce (C): eleven kinds, from a one-tile Shop or Gas Station to a 4×4 Corporate Headquarters;
  - Industry (I): nine kinds, from a one-tile Machine Shop to a 4×4 Shipyard;
  - Services: thirty kinds on six shelves, Safety & Care, Transit, Parks & Recreation, Culture & Shows, Civic & Learning and Public Art.
- **Demand bars**: R compares jobs with job seekers, with a head start for small towns. A high R helps homes fill up. The copper A compares local food with what residents eat before imports. The yellow I compares industrial jobs with population. C shows whichever is greater: the shortage of commercial jobs or the share of residents without a working store. With every home covered, C can show a jobs surplus. Bars below the line turn red. Select any bar for its numbers in City Statistics, not to open a build menu.
- **Homes for particular people**: families fill a Courtyard once a school and a library reach it, and retired people want a doctor. A Commuter High-Rise has no parking and needs a ride in reach. Waterfront Homes need the shore, and nobody moves into a Penthouse Tower until its corner of town is very happy. The people over a Storefront run the shop downstairs.
- **Commerce**: Office Towers provide many jobs without smoke. Only working Shops, Supermarkets and Shopping Malls, and Storefront Apartments with people in them, give nearby homes a shopping bonus and help Houses grow. Select Happiness, then **Working shops nearby** in Residents to find occupied homes without a store. The newer businesses live on customers, and two of a kind that reach the same people share them: a Gas Station on passing cars, a Diner on people at work nearby, a Hotel on the different sights in reach, a Broadcast Center on how far its signal carries and a Corporate Headquarters on how many of its demands the city meets. A Movie Theater keeps crime down around it, and a Nightclub does the opposite.
- **Agriculture**: farms start producing after four working months and reach full output after eight. A month counts if the plot has a road and workers and isn't burning at month-end. Work can pause without erasing progress. Grocers cover any shortfall with imports at no cost and surplus food leaves automatically. Neither changes funds, happiness or growth. Six kinds of farm follow the seasons and, in Budget mode, earn money of their own: a Vineyard does best against a hillside away from smoke, bees from a Bee Yard help the fields around it grow more, and a Corn Maze sells tickets in the fall.
- **Sheep trading**: some Livestock Farms turn out to be Sheep Farms as they finish growing. A grown flock normally trades every five to seven working months. It waits for an eligible partner on its roads: an occupied home, a Park or a staffed Shop, Office Tower, Shopping Mall, Factory, Town Hall, Police Station, Fire Station or Stadium. Select a farm for its progress, next trade and barn. A farm that changes use keeps its trade receipts.
- **Houses that grow**: a House grows on its own from a Cottage into a Family Home and then Townhouses, with room for more residents and higher taxes, when its residents are happy, a working Shop or Shopping Mall is nearby and its roads have jobs. Townhouses also need a park nearby and police and fire cover. Select a House to see its level, what the next level needs and what would help. After a year in a row of poor conditions, a House drops a level. Houses come in 12 styles and face their street.
- **Town titles**: the town's title follows the most residents it has ever had, from Hamlet to Metropolis. In Budget mode, new titles open more buildings in every menu; Sandbox opens them from the start.
- **Industry**: besides the Factory, a Machine Shop, Wrecking Yard, Cannery, Fireworks Plant, Cement Works, Freight Yard, Shipyard and Optics Plant, each on its own kind of site. Each needs a road and workers. In Budget mode, each earns operating income for the crew on shift. A Cannery does best paired with its own nearby Crop or Livestock Farm, Orchard, Fish Farm or Greenhouse, a Cement Works backed against rising ground and a Freight Yard with a road to the edge of the map, and a Shipyard earns only with a whole side on open water.
- **Services**: a Neighborhood Clinic sends its ambulance to homes on its roads, a Bus Depot runs buses between homes and workplaces, and the Town Plaza, Sports Field, Woodland Park, Public Pool, Art School, City Museum, Amphitheater, Farmers Market, Public Library and Elementary School serve the occupied homes within reach. The placement preview shows who a site would serve and what helps it. In Budget mode, swim fees, admissions, concert tickets and stall rent bring in money. In bigger towns, a General Hospital halves the harm smoke does to the homes it reaches, a Coach Station takes people without work here to jobs in other towns, two or more Metro Stations put each other's neighborhoods in reach and take cars off the road, and a University makes skilled work nearby pay more. An Observatory is only worth having under a dark sky, and a Boardwalk is packed in summer and shut in winter.
- **Stadium matches**: a staffed Stadium hosts home matches. Residents drive in from homes on its roads and must arrive by kickoff, nearby working shops get busy, the Stadium stays dark on nights without a match, and each result lifts or dents happiness across town for a while. In Budget mode, ticket money is paid when the match month closes.
- **Town Hall taxes**: in Budget mode, select a working Town Hall to set taxes Low, Normal or High for residents and workers. Lower taxes lift happiness and higher taxes reduce it, while the Town Hall's own civic pride stays the same. Taxes return to Normal while all Town Halls are closed. Your choice resumes when one reopens. Removing the last Town Hall clears it.
- **Factory smoke, Culture and Public Art**: smoke drifts over lived-in homes near a working Factory. After many months, artists may move in, and if a smoky home and a working Office Tower share the Factory's roads, residents may line up there to complain. Occupied artist lofts, busy Art Schools and busy Opera Houses earn Culture, which unlocks Public Art in both Budget and Sandbox; placing art doesn't spend it. The palette at the top shows Culture, grouped with Population on narrow screens. Select it to see the next unlock. When city happiness falls below 10%, residents riot until it recovers.
- **Odd events**: now and then something odd slows ordinary traffic on the road by a park for a while. Roads stay open and emergency vehicles aren't slowed. Odd events are on by default and have their own switch in the menu.
- **Building cards**: point at or tap a building to see its effects, pollution output, placement tips and costs. Select a home to see how local exposure affects its happiness. Placement previews show which homes would receive more smoke or a bigger nearby bonus and which buildings would gain stronger station coverage. Farms show their mature harvest and its effect on imports. Industry and services preview their crew or reach and, in Budget mode, their income.
- **Landscaping**: raise, lower and level the ground (nearby land slopes to meet it), plant trees, dig water, fill land and lay sand. Buildings need fairly level ground.
- **Camera rotation**: turn the view a quarter at a time to see the city from all four sides.
- **Simulation**: residents and workers need an adjacent road. People only take jobs on their own road network. Select a building to see the jobs and job seekers on its roads. Select a home to see how parks, shops, civic buildings, views, public safety, pollution, traffic and unemployment affect happiness.
- **Traffic**: residents drive by the quickest route to work, shops, parks and public buildings, most of all in the morning and evening rush. Cars queue, give way at junctions and back up on busy roads, alongside buses, ambulances and freight trucks.
- **Crime and police**: crime rises with crowding, joblessness and unhappiness. Police stations cut it nearby and send patrol cars where it is worst.
- **Fires**: buildings now and then catch fire, much less often near a staffed fire station. Fire engines drive out from the nearest station on the same roads; an unattended fire can spread to neighboring buildings and trees and leaves ruins behind. Fires can be switched off in the menu.
- **News**: a new headline briefly appears at the top right without marking the story read. Stories with their own alarm or fanfare don't play a second sound. Channel 3 and Channel 6 cover the same events from opposite sides. Open News to read the last 32 reports. Choose **Show on map** to visit a reported place and **Previous view** to go back.
- **Notifications**: the bell beside News keeps recent notices for the current visit. Repeated messages share one entry. A returning flock's illustrated slip announces its trade and any new song when it arrives.
- **City Statistics**: select population, jobs, happiness, Culture or funds at the top, or a demand bar, for pages on Population, Jobs, Residents, Finances and Demand.
- **How to play and the Encyclopedia**: short help topics in groups, and an Encyclopedia of buildings, tools, levels, trade goods, transformations, songs and happiness effects that says what each does, whether it's unlocked and how to get it. Both are searchable.
- **Data views**: color the map by traffic, crime, police cover, fire cover, happiness or smoke. Happiness colors the homes themselves, from red to blue, in both renderers.
- **Two modes**: Sandbox (unlimited money) or Budget (start with $30,000; taxes and upkeep are settled monthly; bulldozing is free, even in the red).
- **Living city**: cars, buses and freight trucks; patrol cars, ambulances and fire engines with flashing lights; smoke and flames; and a day and night cycle with lit windows and street lights.
- **Music**: start with Meditative Drift, Liminal Drift and Gentle Drift. Earn 12 more instrumentals as Sheep Farms become Music Production Studios, one per distinct Studio, in either mode and even with music off. Phase Drift is the second unlock and Phase Drift (Alternate) is the eighth. The arrows under Music cycle through available tracks, including each new song as soon as you earn it. The full catalog and unlock instructions are in the Encyclopedia. Songs carry across cities in the same browser.
- **Undo and Redo**: reverse one edit at its original price without rewinding the calendar, earnings or the rest of the town. If a fire makes an earlier edit unsafe to reverse, newer independent edits remain available.
- **Quality of life**: building inspector, a minimap that turns with the view, autosave in the browser, screenshots, and mouse, keyboard and touch support. Reopening a city restores active fires and building state without advancing the clock or settling another month.

## Controls

| Action | Input |
| --- | --- |
| Move the map | Drag with the Select tool, right- or middle-drag, or `W` `A` `S` `D` / arrow keys |
| Zoom | Mouse wheel, pinch, or `+` / `-` |
| Turn the view | `Q` / `E`, or the turn buttons at the top right |
| Build | Choose Homes, Agriculture, Commerce, Industry or Services (under Build on narrow screens), or Landscape. Pick a tool, then click or drag on the map |
| Build on touch screens | Tap a building to read its card. Tap it again or tap outside to close the menu. The next tap on the map builds |
| Cancel a drag | `Esc` or right-click |
| Tools | `R` road, `B` bulldoze, `1`–`9` house, apartments, shop, office tower, factory, park, town hall, police station, fire station, `T` trees, `L` level, `Esc` select |
| Data views | `V` steps through them, or use the Data button on the toolbar |
| Undo / redo | `Ctrl`+`Z` / `Ctrl`+`Y` or `Ctrl`+`Shift`+`Z` |
| Pause | `Space` |
| Grid lines | `G` |
| Music on or off | `M` (volume and track arrows are under Music) |
| Demolish selected building | `Delete` or `Backspace` |
| How to play and the Encyclopedia | `H` or `?`, then `/` to search |
| News | `C` switches channels; `[` shows a newer report and `]` an older one, opening News if needed; `J` shows the open report on the map |
| City Statistics | Select population, jobs, happiness, Culture or funds at the top, or a demand bar |

## Publish on GitHub Pages

Pushing to `main` runs `.github/workflows/publish.yml`, which checks the types, builds the game, tests it and, when the tests pass, publishes the build to GitHub Pages. Pull requests get the checks and tests without publishing.

To publish your own copy:

1. Push the repository to GitHub.
2. On GitHub, open the repository's **Settings → Pages**, and under **Build and deployment** set **Source** to **GitHub Actions**.
3. Push to `main`, or run the workflow from the **Actions** tab. When it finishes, the game is live at `https://<your-username>.github.io/<repository>/`, or at the repository's custom domain if it has one.

## Run locally

With [Node.js](https://nodejs.org/) 24 or later:

```sh
npm install
npm run dev
```

Then open http://127.0.0.1:8000/. The page reloads itself when a file changes. `npm run build` writes the site to `dist/`, which any static web server can serve. The game is an ES module, so it doesn't run from `index.html` opened straight from disk.

Tilebury uses WebGL2 by default. If WebGL2 is unavailable, loses its context or runs out of texture space, Canvas draws the complete frame instead. To use Canvas from the start, open [the Canvas version](https://tilebury.robbremner.com/?renderer=canvas) or add `?renderer=canvas` to the local address.

**Try the expansion locally:** run `node preview/expansion/build.ts` and open the printed file in a browser. Press Space to start Farm Country, a Budget town on a 160×160 map with nine new farms. **Menu > Choose a start** opens seven other scenes, including Alder Bend, a night match and Factory Row. Reloading or switching starts replaces the temporary town.

**Try automatic House growth locally:** run `node preview/market-street/build.ts` and open `preview/market-street/out/tilebury-market-street.html` in a browser. Choose **Play June** and compare the houses at opposite ends of the street. Try a Shop at the east end, then police and fire stations. **Explore Orchard Park** opens a larger Sandbox town where Houses in many styles grow side by side. These towns use the real game but keep saves in memory. Reload to restart.

`npm test` runs the fast tests, which run the town in Node without a browser (about a second), and `npm run test:browser` the characterization tests in the real game (about 2 minutes).

Saves are kept in the browser's `localStorage`, separately for each site (so the published copy and a local copy have separate saves). This version stores its city and settings under keys of its own (`tilebury-next.…`), so it can never read or overwrite a city saved by the original Tilebury, even if the two are ever served from the same site.

**Save upgrades:** Cities from versions 2 through 7 open automatically and are saved in version 8. The first time one opens, the game says that prices, taxes and running costs have changed and what the city now makes in a month. Older Houses keep their original style. Farms retain their growth stage, receipts and any pending trade. Livestock planted before version 6 stays Livestock. Eligible growing herds planted in version 6 keep their chance at first maturity. The storage key stays `tilebury-next.save.v2`. Version 1 cities are set aside as `tilebury-next.save.v1.backup` instead of being converted. If a save is damaged or from a newer version, the game explains why it can't open it and disables saving rather than writing over it.

## Project layout

The town itself (`src/core/`) runs without a browser. It reports what happens as events, which the browser shell (`src/main.js`) turns into toasts, sounds and particles.

```
public/index.html      Page structure
public/css/style.css   Interface styling
public/music/          Background music (MP3)
src/main.js            The browser shell and entry point: settings and saves in the browser's
                       storage, the frame loop, and the town wired to the view, interface and sound
src/storage.ts         Browser save slot, backups and protection for unreadable or newer saves
src/core/town.ts       The town: its state, tools, undo/redo, time, month close and saved form,
                       and the events it reports
src/core/saves.ts      Version 8 save format, upgrades from versions 2 through 7 and validation before loading
src/core/houses.ts     House growth, decline and the next level's neighborhood requirements
src/core/homes.ts      Homes that wait for a school, a doctor, a ride or a very good life before they fill
src/core/farms.ts      Farm growth, trade receipts, transformations and launch schedule
src/core/trade-items.ts  Trade goods and their sources
src/core/scheduler.ts  Recurring rules that use the same closing figures before the month is paid
src/core/news.ts       Saved town reports, dates, locations and headlines
src/core/undo.ts       Recording and reversing the tiles, terrain and buildings changed by an edit
src/core/rng.ts        Independent random streams for each town, seeded by its map
src/core/economy.ts    Demand, staffing and monthly figures for the town and its road networks
src/core/industry.ts   Industry shifts, site requirements and processor pairings
src/core/services.ts   Attendance, local reach and service income
src/core/visits.ts     The newer businesses, services and farms: who comes, what stops them and what they pay
src/core/service-access.ts  Which buildings each place reaches on its own roads, on foot or by Metro
src/core/matches.ts    Stadium fixtures, admissions and results
src/core/squirrels.ts  Short visits near parks
src/core/street.ts     Factory districts, Culture and riots
src/core/city-history.ts  Resident observations and monthly statistics
src/core/util.js       Seeded random numbers, noise, color, geometry and view-rotation helpers
src/core/catalog.ts    Building types, footprints, costs, categories, effects, art and descriptions
src/core/effects.ts    Happiness points and effect ranges for building cards and the inspector
src/core/config.js     Constants, tools, economy and pacing
src/core/world.js      Map data, landscape generation, placement rules, save format
src/core/terrain.js    Ground heights: hill generation, landscaping tools and road grading
src/core/sim.js        Road networks, population, jobs, happiness, crime, services, demand and budget
src/core/traffic.js    Traffic, police patrols and fire engines
src/core/fire.js       Fires: outbreaks, spread, fire engine call-outs and ruins
src/core/look.ts       Looks: what each drawn thing is, as one number, and the numeric keys of its sprites
src/view/sprites.js    Procedural isometric art and icons
src/view/appearance.ts  Shared building appearance, treatments and redraws for both renderers
src/view/building-art.ts  Base models and reversible building artwork
src/view/building-geometry.ts  Shapes for shadows, selection and picking
src/view/farms/        Farm buildings, flock routes, item illustrations and special effects
src/view/houses/       House models, level-aware sprite dimensions, picking and shadows
src/view/districts/    Everything added since the original buildings: homes, farms, businesses, industry, services and art
src/view/street/       Residents, visitors, street scenes and smoke
src/view/arena/        Stadium lights, stands and matches
src/view/bridges.ts    Bridge decks, rails, bank ends and supports
src/view/sprite-cache.ts  Sprite lookup and painting by numeric key and zoom bucket
src/view/scene.ts      Back-to-front order of buildings, trees, rocks, vehicles and particles
src/view/frame.ts      Reusable sprite, column and effect records and the canvas back end
src/view/sprite-atlas.ts   Texture slots for the visible sprites
src/view/webgl-sprites.ts  WebGL2 back end for the ordered scene
src/view/webgl-layers.ts   Ground textures, water, sky, overlays and tool images for WebGL2
src/view/render.js     Camera, ground, street lights, overlays, previews and frame composition
src/view/particles.js  Dust, factory smoke, and the flames and soot of fires
src/ui/ui.js           HUD, toolbar and tool menus, data views, inspector, minimap and dialogs
src/ui/guide.ts        How to play and the Encyclopedia
src/ui/city-statistics.ts  Population, Jobs, Residents, Finances and Demand
src/ui/news-panel.ts   Two interpretations of one town log and timed headlines
src/ui/news-notices.ts Recent messages for the current session
src/ui/song-picker.ts  Previous and next controls for playable tracks
src/ui/build-info.ts   Building cards, placement hints and demand bar explanations
src/ui/inspector.ts    Local job advice and happiness factors
src/ui/house-inspector.ts  A House's level, next-level checklist, advice and decline warning
src/ui/house-pictures.ts   The inspector's House pictures for each level
src/ui/farm-reports.ts  Barn and trade presentation shared with the farm preview
src/ui/input.js        Mouse, touch and keyboard
src/ui/audio.js        Synthesized sound effects (Web Audio) and the music player
scripts/               Build, development server and repository checks
tests/fast/            Fast tests: the town in Node, without a browser
tests/browser/         Characterization tests: scripted towns run in the real game
bench/                 Performance diagnostics, the Economy Lab and the older Balance Lab
docs/                  The development plan and the status of the work
```

Building costs, capacities, sizes, upkeep and House tax rates by level are in `src/core/catalog.ts`. Tool costs, starting funds, worker taxes, road and bridge upkeep and game speed are in `src/core/config.js`. Traffic and fire settings are at the top of `src/core/traffic.js` and `src/core/fire.js`; the crime and happiness weights are in `Sim.step` in `src/core/sim.js`; the music's song list and the pause between songs are at the top of `src/ui/audio.js`.

The music files are as mastered, about as loud as Spotify plays music; that is 100% on the music slider, and the default is 50%. The sound effects start at 75%. Safari on iPhone ignores the volume of audio elements, so there the music plays at 100% and the menu leaves out its slider.
