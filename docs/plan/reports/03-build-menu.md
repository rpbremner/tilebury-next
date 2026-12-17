# Question 3: Separate industrial and commercial buildings in the build menu

Status: complete (December 17, 2026).

## 1. Answer first

**Split Work into two toolbar categories, Commerce (Shop, Office Tower, Shopping Mall) and Industry (Factory), and tie them to the R/C/I bars by color.** Homes, Commerce and Industry each get a stripe in their bar's own color (green, blue, yellow), the open flyout and the bar letters take the same color, and clicking a bar opens its category. The playable core is three edits of about ten lines (the tools' groups and `TOOL_GROUPS` in `config.js`, and the `groupTool` defaults in `main.js`). With the color code, tooltip facts, phone and minimap fixes and new wording it is an hour or two, and it changes no keys and no saves.

For the buildings the other questions will add, sort the menu by the simulation's own kinds from one table: Homes, Commerce, Industry, Utilities, Parks, Services, Landmarks, Landscape. Give color only to R, C and I (more colors fail color-blind players), caption rows inside busy flyouts, switch to two-step number keys (category, then building), add a Building types data view, and fold the categories into one Build palette on phones.

Fixes found along the way: negative demand bars never turn red (a CSS rule that can never win), touch players never see a building's description or price, any new toolbar group without a default crashes the game at startup, and tooltips leave out upkeep, fire risk and what the Office Tower does for nearby homes.

## 2. How it works today

All references are to the read-only clone at commit `45f9251`.

### What the player sees
The toolbar along the bottom has Select, Road and Bulldoze, then four category buttons (Homes, Work, Services, Landscape), then Data (screens 01 and 05). A category button opens a flyout above the toolbar. The Work flyout shows Shop (key 3), Office (4), Mall (no key) and Factory (5) side by side, with nothing to set the factory apart (screen 05). Services shows Park, Town Hall, Police, Fire and Stadium (screen 06).

### How the code builds it
- Every tool in `TOOLS` names its toolbar group (`config.js:100-133`). Shop, Office Tower and Shopping Mall (kind `com`) and Factory (kind `ind`) all say `group: 'work'` (`config.js:110-113`). `TOOL_GROUPS` lists the four categories (`config.js:135-140`).
- `UI.buildToolbar` makes one category button per `TOOL_GROUPS` entry (`ui.js:184-222`). Clicking it selects the tool last used from that group and opens the flyout (`onCategory`, `ui.js:267-274`; `openFlyout`, `ui.js:281-315`). The button shows that last-used building's thumbnail (`onToolChanged`, `ui.js:400-406`), so Work shows a shop until you pick the factory. Thumbnails come from `buildingIcon` (`sprites.js:1258-1264`). The `icon` field of each `TOOL_GROUPS` entry is never read.
- The starting "last used" tool of each group is a hard-coded table, `groupTool` (`main.js:86`); `setTool` updates it (`main.js:298`).
- Hovering a building button shows its name, size, key, catalog `desc` and price (`showTooltip`, `ui.js:378-384`); hovering a category lists its tools (`showGroupTooltip`, `ui.js:386-391`). The hint line gives price, how to place and "Needs a road alongside." (`updateHint`, `ui.js:414-424`).
- The in-game help builds its tool table from `TOOLS` and `TOOL_GROUPS` (`helpHtml`, `ui.js:761-789`), so it follows any regrouping by itself. The README's building list and its Build and Tools rows are hand-written (`README.md:12-15`, `README.md:34`, `README.md:36`).

### The split already exists everywhere except the menu
- **Simulation.** C counts jobs in `com` buildings and I counts jobs in `ind` buildings (`sim.js:178-179`). C wants about one commercial job per four residents (0.25 x population) and I about three industrial jobs per ten residents (0.3 x population) (`sim.js:192-196`).
- **R/C/I bars.** Green `#6fd08c`, blue `#5aa9f0`, yellow `#f0c94a` (`style.css:124-126`), with the tooltip "Demand. R: homes, C: shops and offices, I: factories. Bars above the line mean the town wants more." (`index.html:26`). Clicking a bar does nothing; the panel shows a help cursor (`style.css:118`).
- **Inspector.** The subtitle under a building's name comes from `KIND_LABELS`: Residential, Commercial, Industrial, Leisure, Civic, Public service (`ui.js:83-85`, used at `ui.js:621`).
- **Minimap.** Colors buildings by kind with nearly the same green, blue and yellow, plus darker green for parks, coral for civic and violet for services (`ui.js:668-671`).
- **Data views.** Off, Traffic, Crime, Police cover, Fire cover, Happiness (`config.js:167-174`). None shows building types.

So green, blue and yellow already mean R, C and I in two places, and the inspector already says Commercial and Industrial. Only the menu lumps them together, under a third word, Work.

### Keys
- `1` to `9`: House, Apartments, Shop, Office Tower, Factory, Park, Town Hall, Police Station, Fire Station (`config.js:107-117`), matched in `input.js:150-151`. Tower Block, Shopping Mall and Stadium have no key. The keys follow the order the buildings were added, not the menu: the first commit had seven buildings on `1` to `7`, and the three bigger buildings came later without keys.
- Letters in use: W A S D (pan), Q E (turn), R (road), B (bulldoze), T (trees), L (level), V (data views), G (grid), H and ? (help). Free: C, F, I, J, K, M, N, O, P, U, X, Y, Z and 0.

### Touch and small screens
- Tooltips appear only for a mouse (`ui.js:205`, `ui.js:217`, `ui.js:249`), so touch players never see a building's description before placing it. The hint line, which gives price and how to place, is hidden while a flyout is open (`style.css:294`) and always on screens 860 px wide or less (`style.css:488`). On a phone, then, nothing shows a building's description or price before you place it, apart from the label beside your finger while dragging (price in Budget mode) and the help dialog. On a larger touch screen the hint appears once the flyout closes.
- At 480 px or less the toolbar drops its labels and shows 40 x 42 px icons (`style.css:499-511`), so category buttons are recognized only by the last-used building's thumbnail.
- Today's toolbar is 540 px wide on desktop (it measures 540 px in screen 05) and 363 px on phones. It fits every phone from 360 px wide up, and at 1,001 px wide, the narrowest window where the minimap sits beside it, the two are about 4 px apart. Any extra category changes that (section 4, Option A).

### Bugs and inconsistencies found
| # | What | Where | Suggested fix |
|---|---|---|---|
| 1 | Work mixes Commercial (Shop, Office Tower, Shopping Mall) and Industrial (Factory). This is the question itself. | `config.js:110-113` | Option A |
| 2 | Services mixes three inspector kinds: Leisure (Park), Civic (Town Hall, Stadium) and Public service (Police, Fire). Same mismatch as Work. | `config.js:114-118`, `ui.js:83-85` | Option C |
| 3 | Negative R/C/I bars never turn red. The rule `.rci .bar i[data-neg="1"]` (`style.css:127`) loses to `#rciR`, `#rciC` and `#rciI` (`style.css:124-126`), because ID selectors outrank classes and attributes. In screen 01 the C bar sits below the line (C was negative in the demo town) and is blue (sampled pixel 93, 168, 236), not red. | `style.css:124-127` | Decide which is intended. I suggest keeping each bar in its own color, since that carries the color code, dimming the part below the line, and deleting the dead rule. |
| 4 | Adding a toolbar group without a `groupTool` entry crashes the game at startup: `onToolChanged` reads `t.id` of an undefined tool (`ui.js:401-403`), and the `Game` constructor calls it before the main loop starts. | `main.js:86` | Build the defaults from `TOOLS` (first tool of each group). |
| 5 | Touch players never see a building's description, and on phones not its price either, before building (above). | `ui.js:205, 217, 249`; `style.css:294, 488` | Show the tooltip's facts in a toast when a building is picked by touch (Option A, step 6), or a caption strip in the palette (Option D). |
| 6 | Tooltips leave out what the simulation does. Office Tower says only "120 jobs in a glass tower.", though it makes nearby homes happier (shop influence, radius 5, half strength, `sim.js:101`) and the inspector shows "Shops nearby" for homes near it. The factory's fire risk (4, `config.js:68`; the chance also scales with footprint side, `fire.js:64`, so 8 times a house) appears nowhere. Tooltips give the price but not the upkeep (Park $10, Town Hall $50, Police and Fire Station $80, Stadium $200 a month), which shows only in the inspector after building. | `config.js:57-89`; `ui.js:55-62, 378-384` | A generated facts line in each tooltip (Option A, step 6). |
| 7 | Keys skip Tower Block, Shopping Mall and Stadium, and run across groups (1-2 Homes, 3-5 Work, 6-9 Services). | `config.js:107-118` | Keep for now; two-step keys in Option C or D. |
| 8 | `?` opens help (`input.js:138`) and Ctrl+Shift+Z redoes (`input.js:128`), but neither the help dialog nor the README lists them. | `ui.js:768-778`; `README.md:30-42` | List them. |
| 9 | Different words for the same thing: the welcome text says the bars show "homes, shops or factories" (`ui.js:753`); the bar tooltip says "shops and offices" (`index.html:26`); the inspector says Commercial; the menu says Work. | as listed | One set of words (Option A, step 5). |
| 10 | Two "towers" in different menus: Tower Block's short label is "Tower" (Homes, `ui.js:49`), while Office Tower's is "Office". Someone looking for the office tower may pick "Tower". | `ui.js:47-50` | Short label "Towers" (35 px) or "High-rise" (45 px); both fit the 54 px button. |
| 11 | `TOOL_GROUPS` icons (`home`, `jobs`, `shield`, `land`) are never used. | `config.js:135-140` | Drop them, or use them in Option D's tabs. |
| 12 | The flyout has `role="menu"` (`index.html:48`), but its building buttons carry no menu-item role (data views use `menuitemradio`, `ui.js:293`), so a screen reader may announce an empty menu. | `ui.js:299-303` | Give building buttons `role="menuitemradio"`, or make the flyout a `group`. |

**British usages in player-facing text, for Rob to decide (not changed in any proposal here):** "Colour the map..." in the Data tooltip (`ui.js:218`); "Mid-rise flats" in the Apartments description (`config.js:49`); "Tower Block" (`config.js:52`), a British term (American players would say high-rise or apartment tower). The README also has "colour", "neighbouring", "Synthesised" and "catalogue".

## 3. What other games do, and what players like and dislike

Each claim is marked verified (with the source I opened) or unverified.

**SimCity 4 (2003).** Verified in the game's manual (archive.org text copy, https://ia801507.us.archive.org/24/items/SimCity_4_Manual/SimCity_4_Manual_text.pdf):
- The manual's Mayor mode sections group the tools by job: Zoning (residential, commercial and industrial at low, medium and high density, with farms as low-density industry), Transportation, Utilities (power, water, sanitation), Civic services (police, fire, education, health), Landmarks, Rewards, Parks and recreation, and Bulldoze.
- Offices are commercial: low-density commercial is "strip malls and small office parks" and high-density commercial is office towers.
- Clicking the RCI indicator opens a detailed demand graph, and advisor messages "include links to the tools you need to respond to the situation."

**Cities: Skylines (2015).** Verified in the official manual (https://cdn.akamai.steamstatic.com/steam/apps/255710/manuals/CitiesSkylines-UserManual_EN.pdf):
- One build panel per city service: Roads, Zoning, Districts, Electricity, Water & Sewage, Garbage, Healthcare, Fire Department, Police Department, Education, Public Transport, Decoration, Unique Buildings and Monuments.
- Zones are colored green (residential), blue (commercial) and yellow ("Industrial and office zones"); offices count toward industrial demand.
- Locked items stay in the menu: "You can check the requirements by clicking or hovering over a menu item."

Verified on the Skylines wiki's Zoning page (read through the wiki's API, https://skylines.fandom.com/wiki/Zoning): the wiki warns that reading the R/C/I meter as demand for more of each zone type is a common misconception (per the wiki, green tracks demand for workers, blue the share of commercial workers and free visitor space, and yellow unemployment). The same page says the developers chose zoning over placing each building because placing them all would make the game "an editor rather than a city builder" and leave players upgrading every building by hand. Tilebury is the place-every-building kind, so its build menu does more of the work than a zoning menu does.

Verified on the Steam Workshop (https://steamcommunity.com/workshop/filedetails?id=2133885971): Find It! 2, a mod that lets players "search, filter, select, and place assets," has 8,150 ratings. A search snippet put its subscribers near 1.2 million, which I couldn't see on the page (unverified). Players add search once menus hold hundreds of items; Tilebury will hold a few dozen.

**Cities: Skylines II (2023).** Verified in Paradox's development diary "Zones & Signature Buildings" (July 10, 2023, https://www.paradoxinteractive.com/games/cities-skylines-ii/features/zones-signature-buildings):
- Offices became their own zone type with their own demand, and residential grew to six zone types.
- Signature buildings are "unique, ploppable zoned buildings that fall into the familiar categories of residential, commercial, industrial, and office buildings," each with unlock requirements and placed once. These are the closest match to Tilebury's buildings: placed by hand, but sorted by kind.
- "Each zone type has a Zone Suitability infoview which activates when you start zoning": picking a tool switches on the map view that matters for it.

Verified in GamerMatters (July 11, 2023, https://gamermatters.com/cities-skylines-ii-adds-mixed-zoning-more-zone-types-signature-buildings/): offices are purple next to residential green, commercial blue and industry yellow.

Unverified (seen only in a search snippet; the Paradox forum blocked my fetch): players in a 2026 feedback thread complained about inconsistent ordering inside a build menu (they wanted small to large) and about items that live in only one sub-menu taking extra clicks to get back to.

**Pocket City 2 (mobile).** Verified in an Android Police guide (Daniel Allen, updated December 7, 2023, https://www.androidpolice.com/pocket-city-2-guide/):
- The demand bars are green (residential), blue (commercial) and orange (industrial).
- A Zones map overlay paints zones in the same three colors because "when looking at your city from a distance it can be hard to distinguish between its different zones."
- Power, Water and Services are separate build menus, and the overlay menu has a Find Building option.
- I didn't check the first Pocket City.

**Townscaper (2021).** Verified on Steam (https://store.steampowered.com/app/1291340/Townscaper/): there is no build menu. You pick a color from a palette and place colored blocks, and the game decides what each block becomes. 95% of 10,650 English reviews are positive.

**Islanders (2019).** Verified on Steam (https://store.steampowered.com/app/1046030/ISLANDERS/) and in Polygon's review (Cass Marshall, April 5, 2019, https://www.polygon.com/reviews/2019/4/5/18296250/islanders-game-review): you place buildings from a small inventory, choose between two themed sets of buildings each time you score enough points to refill it, and score points that depend on what surrounds each building. 95% of 10,235 English reviews are positive. Polygon found it repetitive early and wanted more control over placement, and praised how focused it is.

**Accessibility.** Verified in WCAG 2.2: color must not be the only way information is shown (Use of Color, https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html), and touch targets should be at least 24 x 24 CSS px (Target Size, https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

**A color check of Tilebury's own palette (computed).** I simulated color-vision deficiency with the Machado, Oliveira and Fernandes (2009) matrices (verified on the authors' page, https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html) and measured how far apart the colors stay (CIE76 delta E; bigger is easier to tell apart):
- The R/C/I bar colors hold up: the closest pair is green and yellow at 60 with normal vision, 38 and 44 under protanopia and deuteranopia. Only tritanopia (rare) brings green and blue close (15).
- The minimap's six kind colors do not: homes and parks are only 17 apart even with normal vision; commerce blue and services violet fall to 4 to 6 under protanopia and deuteranopia; homes green and civic coral fall to 7 under deuteranopia.
- A seven-color palette I tried for future categories failed the same way (blue and violet at 4 under deuteranopia).

So three strong colors work. More categories need words and icons, not more colors.

**What this adds up to**
1. Every game whose colors I could verify (Cities: Skylines I and II, Pocket City 2) uses green for residential and blue for commercial; industrial is yellow (Cities: Skylines I and II) or orange (Pocket City 2). Tilebury's bars already follow this convention; the menu doesn't use it.
2. Games disagree on offices: commercial in SimCity 4, industrial in Cities: Skylines, their own zone in Cities: Skylines II. Tilebury counts offices as C, so the commercial category should say "shops and offices" in words.
3. The big builders sort the menu by what a building does for the city (zones, utilities, safety, parks, landmarks), one panel per job. The small, highly rated ones show only a handful of choices at once.
4. Map views in the menu's colors (Pocket City 2) and tools that switch on their view (Cities: Skylines II) tie the menu to the map.
5. Players misread demand bars (Cities: Skylines wiki). SimCity 4 made its indicator clickable and linked advisor messages to tools.

## 4. Options

Four directions. A and B fix today's menu and can be played within the hour. C and D are structures for when the other questions add buildings, and both build on A.

### Option A: Split Work into Commerce and Industry (two toolbar buttons)
**What the player sees.** The toolbar reads Select, Road, Bulldoze | Homes, Commerce, Industry, Services, Landscape | Data. Homes, Commerce and Industry each have a short stripe under the label in their bar's color (green, blue, yellow), the open flyout has the same color along its top edge, and the R, C and I letters under the bars take the same colors. Commerce opens Shop (3), Office (4) and Mall; Industry opens Factory (5). Hovering Commerce lists Shop, Office Tower and Shopping Mall and adds "Shops and offices fill the C bar." Clicking a demand bar opens the matching category. Keys don't change.

```
 [Select][Road][Bulldoze] | [Homes][Commerce][Industry][Services][Landscape] | [Data]
                              ====    ====      ====
                              green   blue      yellow
```

**What it changes for the player's choices.** "The C bar is high" now leads to one button, and the factory, the only building that pollutes, sits apart from the buildings that make homes happier.

**Exact edits.**
1. *Regroup (required).* `config.js:110-113`: Shop, Office Tower and Shopping Mall get `group: 'commerce'`; Factory gets `group: 'industry'`. `config.js:135-140`:
   ```js
   const TOOL_GROUPS = [
     { id: 'homes', name: 'Homes', kind: 'res', tip: 'Homes fill the R bar.' },
     { id: 'commerce', name: 'Commerce', kind: 'com', tip: 'Shops and offices fill the C bar.' },
     { id: 'industry', name: 'Industry', kind: 'ind', tip: 'Factories fill the I bar.' },
     { id: 'services', name: 'Services' },
     { id: 'land', name: 'Landscape' },
   ];
   ```
   `main.js:86`, so a new group can never crash the game (bug 4): `this.groupTool = Object.fromEntries(TOOL_GROUPS.map(g => [g.id, TOOLS.find(t => t.group === g.id).id]));` This gives the same defaults as today (house, park, trees) plus shop and factory.
2. *Color code.* In `style.css` `:root`, add `--res: #6fd08c; --com: #5aa9f0; --ind: #f0c94a;` and `[data-kind="res"] { --kind: var(--res); }` (likewise `com`, `ind`). Add `.tool.cat[data-kind]::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: 2px; height: 3px; border-radius: 2px; background: var(--kind); }` (the caret already uses `::before`) and `#flyout[data-kind] { border-top: 3px solid var(--kind); }`. In `ui.js` `buildToolbar`, after `makeCategoryButton`, add `if (g.kind) btn.dataset.kind = g.kind;`; in `openFlyout`, set `const kind = (TOOL_GROUPS.find(x => x.id === g) || {}).kind; if (kind) fly.dataset.kind = kind; else delete fly.dataset.kind;` (an empty `data-kind` would still match the border rule and strip the panel's top border). In `index.html:27-29`, give each `.rci` a `data-kind` (`res`, `com`, `ind`) and a `data-group` (`homes`, `commerce`, `industry`); in `style.css`, replace `#rciR`, `#rciC`, `#rciI` (`style.css:124-126`) with `.rci .bar i { background: var(--kind); }` and `.rci b { color: var(--kind); }`, and replace the dead red rule (`style.css:127`, bug 3) with `.rci .bar i[data-neg="1"] { opacity: 0.5; }` (or with red, if Rob prefers; see open questions). Optionally set the minimap's `res`, `com` and `ind` colors (`ui.js:668-671`) to the same three values.
3. *Bars open menus.* In `ui.js` `buildHud` (`ui.js:119-125`): `for (const el of document.querySelectorAll('#rciPanel .rci')) el.addEventListener('click', () => this.onCategory(el.dataset.group));`. In `onDocumentPointer` (`ui.js:363-367`), treat `.rci` like `.cat` (`t.closest('.cat, .rci')`) so a second click closes the flyout instead of reopening it. In `style.css:118`, change `cursor: help` to `cursor: pointer`. The flyout still opens above its toolbar button, which lights up, so the eye can follow.
4. *Screen sizes.* The toolbar grows from 540 to 604 px on desktop and from 363 to 406 px on phones. Without changes it would cover the minimap on windows 1,001 to 1,055 px wide (1,024 px is common) and scroll sideways on phones 360 to 414 px wide. In `style.css`, change `@media (max-width: 1000px)` (`style.css:476`) to `1080px`; in the 480 px block (`style.css:505-506`) use `gap: 2px` for `#toolbar .tool-group` and `width: 36px` for `#toolbar .tool`; in the 380 px block (`style.css:517`) use `width: 33px` and add `#toolbar .tool .thumb { width: 31px; height: 27px; }`. Computed from the CSS, the toolbar is then 364 px at 390 to 480 px and 337 px at 360 to 380 px, so it fits every phone from 360 px up, as today. Buttons stay above WCAG's 24 px minimum.
5. *Words.* `index.html:26`: "Demand. R: homes, C: shops and offices, I: industry. Bars above the line mean the town wants more. Click a bar to build." `ui.js:753`: "The R C I bars show whether your town wants more homes, shops and offices, or industry. Click a bar to build." Category tooltip (`showGroupTooltip`, `ui.js:386-391`): add `g.tip` after the list of names. README: `README.md:13-15` becomes "homes: house, apartments, tower block (3×3); commerce: shop, office tower (2×2), shopping mall (3×3); industry: factory (2×2); services: ...", and `README.md:34` names Homes, Commerce, Industry, Services and Landscape and says the R, C and I bars open their menus. The help dialog's tool table needs no edit; it regroups itself from `TOOL_GROUPS`.
6. *Tooltips that say what a building does.* In `showTooltip` (`ui.js:378-384`), add a line built from catalog fields, so it can't drift from the numbers: kind and letter ("Commercial (C)"), residents or jobs, "Fire risk: high" when `fireRisk x size` is 6 or more (Factory 8, Tower Block 6), and upkeep after the price ("$2,500 + $80/mo"; `toolCostText`, `ui.js:55-62`). Fix Office Tower's description (`config.js:61`) to say nearby homes are a little happier. Example:
   ```
   Factory  2×2                         [5]
   Industrial (I) · 80 jobs · Fire risk: high
   80 jobs, but its pollution upsets nearby homes.
   $1,500
   ```
   On touch, where tooltips never show, put the same line in a toast when a building is picked from a flyout (`ui.toast` exists, `ui.js:532-540`; `onDocumentPointer` already sees every pointer press, so it can record whether the last one was a mouse).
7. *Small fixes from section 2.* Bugs 8 (list `?` and Ctrl+Shift+Z), 10 ("Towers"), 11 (drop unused icons) and 12 (menu roles).

**Build size.** Small: step 1 is about ten lines; all seven steps are an hour or two.

**Risks.** Industry holds one building until question 2 adds more, so its flyout has a single button (harmless: clicking Industry already selects the factory). Rob's muscle memory for Work. Stripes may look busy; Rob judges by eye. No save impact: groups and last-used tools aren't saved, and building ids don't change. No performance impact.

**Smallest playable version.** Step 1 alone (three edits, about ten lines). Rob reloads and plays.

### Option B: Keep one Work button, with two labeled rows inside
**What the player sees.** The toolbar is unchanged. The Work flyout shows two rows: "Commercial (C)" in blue with Shop, Office and Mall, and below it "Industrial (I)" in yellow with Factory. The Work tooltip lists both rows.

**What it changes for the player's choices.** Same separation as A inside the flyout, but "Work" still doesn't match a bar, so "the C bar is high" still leads to a button with a different name.

**How it plugs in.** `openFlyout` (`ui.js:299-303`): when a group's buildings span more than one kind, wrap each kind's buttons in a `div` with a caption from `KIND_LABELS` plus the letter; CSS for the rows and caption colors (the variables from A step 2). About 30 lines. Steps 3 (bars open Work), 5, 6 and 7 of A apply unchanged.

**Build size.** Small.

**Risks.** The flyout gets taller and covers more of the map; the Industrial row has one button; the top-level word still says Work. Toolbar width doesn't change, which is its one advantage over A. No save or performance impact.

**Smallest playable version.** The two-row flyout alone (about an hour).

### Option C: Categories that mirror the simulation's kinds, from one table
This is the structure for when questions 1, 2, 4 and 7 add buildings. It starts from A.

**What the player sees.** One toolbar category per kind of building, in a fixed order, with the R/C/I three first to match the bars left to right:

| Key | Category | Today | Later | Marker beyond label and thumbnail |
|---|---|---|---|---|
| 1 | Homes | House, Apartments, Tower Block | new homes (question 2); zone brushes if question 4 adopts growth | green stripe, R |
| 2 | Commerce | Shop, Office Tower, Shopping Mall | new shops and offices (question 2) | blue stripe, C |
| 3 | Industry | Factory | new industry (question 2) | yellow stripe, I |
| 4 | Utilities | (hidden until it has buildings) | power, water and waste buildings and any line or pipe tools (question 1) | none |
| 5 | Parks | Park | bigger parks and plazas (question 2) | none |
| 6 | Services | Police Station, Fire Station | anything question 5 adds | none |
| 7 | Landmarks | Town Hall, Stadium | landmarks (question 7) | none |
| 8 | Landscape | the seven terrain tools | | none |

- **Colors.** Only R, C and I get a color. The color check in section 3 shows a fourth to seventh color collides for color-blind players (blue and violet merge under deuteranopia), so the other categories rely on their label and picture instead.
- **Icons.** Toolbar buttons keep showing the last-used building's thumbnail, as today, which already tells a factory from a shop. Fixed icons are needed only where no building is shown (Option D's tabs, and the help dialog's headings if wanted): the existing `trees` (Parks), `shield` (Services) and `land` (Landscape) icons, plus a new bolt (Utilities) and flag (Landmarks).
- **Rows.** A category whose buildings carry more than one `row` value shows captioned rows: Commerce "Shops" and "Offices"; Utilities "Power", "Water" and "Waste"; Parks by size. Inside a row, buildings run small to large, then cheapest to most expensive.
- **Keys.** With more than nine buildings, single keys run out. Digits pick categories (as the table), and while a flyout is open, digits pick inside it: `2` then `3` is Shopping Mall, `1` then `1` is House. Each category button and flyout item shows its digit where the key hint sits now. Esc backs out. R, B, T, L, V and Esc keep their meanings. This changes today's keys (3 becomes Industry, not Shop).
- **Tooltips.** As A step 6, plus the radius of each effect ("Homes within about 6 tiles are happier"; "Pollutes homes within about 7 tiles"), read from the catalog.
- **Inspector.** The subtitle comes from the same table, with a colored dot for R, C and I, so it always matches the menu.
- **Data views.** A new "Building types" view tints homes, commerce and industry in their colors and every other building gray, like Pocket City 2's Zones overlay. Optionally, picking a tool switches on the view that matters for it (Police Station: Police cover; Fire Station: Fire cover; Factory: Building types, to see where the homes are), as Cities: Skylines II does, and puts the old view back afterward.
- **Locked and one-of-a-kind buildings.** If question 4 adds unlocks, locked buildings stay in the flyout, grayed, with the requirement in the tooltip (as in Cities: Skylines). If question 7 makes landmarks unique, a built landmark shows "Built" and can't be picked again (as Cities: Skylines II's signature buildings). Upgrades belong in the inspector, not the menu.

**What it changes for the player's choices.** Every building sits where its inspector label, its bar and its map color say it should, so new buildings from the other questions are easy to find and place.

**How it plugs in.**
- `config.js`: one `KINDS` table (label, category name, letter, color, icon, order). `TOOL_GROUPS` (skipping kinds with no buildings yet), `KIND_LABELS` (`ui.js:83-85`), the minimap colors (`ui.js:668-671`) and the R/C/I bar colors (set as CSS variables at startup) all come from it.
- `config.js`: building tools are generated from `BUILDINGS` (group = the building's kind; order by size, then cost), so a new building needs no `TOOLS` entry. Optional `row` and `influence` fields per building; `influence` replaces the `switch` in `Sim.recompute` (`sim.js:95-103`) with `stampInfluence(m[inf.map], n, cx, cy, inf.r, inf.s)`, which behaves the same and lets tooltips read the radius.
- `ui.js` `openFlyout`: rows with captions; digit labels. `input.js:150-151`: two-step keys.
- Building types view: an `OVERLAYS` entry; `Sim.overlayValue` (`sim.js:273-289`) returns one value per kind; `Renderer.renderOverlayTile` uses the palette's length instead of its fixed six colors (`render.js:1299`, `cols = 6`); `UI.onOverlayChanged` (`ui.js:438-453`) shows swatches with names instead of a gradient for this view.
- New kinds need defaults where kinds are listed: crime pressure (`sim.js:241-246`) and the minimap.

**Build size.** Medium: a day or two of Copilot work, plus checking the help dialog, minimap, inspector and data views.

**Risks.**
- The toolbar grows to 12 buttons (796 px). On desktop the minimap breakpoint moves to about 1,250 px, so on windows narrower than that the minimap sits higher. On phones the toolbar scrolls sideways by 71 to 161 px unless the categories fold into one Build button below 480 px (Option D's palette).
- More buttons to scan. The key change costs muscle memory.
- The `influence` move touches the simulation: check that the influence maps match before and after.
- Saves are unaffected as long as building ids (`BT`) don't change. The Building types view costs nothing while it is off, and is drawn into the same cached tiles as the other data views when on.

**Smallest playable version.** A plus the Building types view (about an hour on top of A). That tests the riskiest part, whether one color code across menu, bars and map helps Rob read his town. The rest waits until there are buildings to sort.

### Option D: One Build button with a palette (bolder)
**What the player sees.** The toolbar shrinks to Select, Road, Bulldoze | Build, Landscape | Data (412 px on desktop, 277 px on phones). Build opens a palette above the toolbar: a row of category tabs across the top (Homes, Commerce and Industry first, in their colors with their letters; then Utilities, Parks, Services and Landmarks with icons), the active tab's buildings below in captioned rows, and a caption strip at the bottom describing the selected building, which also works on touch. Build shows the last-used building's thumbnail. The palette remembers its tab, and clicking a demand bar opens it on that tab. Keys as in C.

**What it changes for the player's choices.** The same as C; categories are one click further away, and the toolbar never grows.

**How it plugs in.** `ui.js`: a palette in place of the per-group flyouts for buildings (tabs, rows, caption), reusing `positionFlyout` and `refreshFlyout`; `buildToolbar` makes one Build button; the last-used tool becomes per tab. With or without C's `KINDS` table. Roughly 150 to 250 lines of JavaScript and CSS.

**Build size.** Medium: a day.

**Risks.** Switching category costs one more click when the palette is closed (Build, tab, building instead of category, building), which adds up when laying out a block of homes, shops and parks. You can't see the category list without opening Build. The palette is two or three rows tall and covers more of the map. Best of the four on phones. No save or performance impact.

**Smallest playable version.** Keep today's category buttons and add the tab row to the top of every flyout, so any category is one tap away from any open flyout (one to two hours). If Rob ends up using the tabs rather than the toolbar, fold the categories into Build.

## 5. Recommendation

**Do Option A now; move to Option C when questions 1, 2 and 7 add buildings, and add Option D's palette for phones if phone play matters.**

Why:
- A makes the split visible where the player looks first (the toolbar), and lines the three categories up one for one with the R/C/I bars, the inspector's Commercial and Industrial labels and the minimap. Every game whose colors I could verify in section 3 uses the same green and blue, with yellow or orange for industry, and Tilebury's bars already do.
- A changes no keys and no saves. Step 1 alone is playable in minutes, and every later step can be judged on its own.
- B is cheaper on width but keeps "Work", a word that matches no bar. D is the best layout for phones but costs desktop players a click every time they switch category, and that cost only pays off once there are many more buildings.
- C is the structure that keeps the menu, inspector, bars, minimap and data views from drifting apart as buildings are added: one table, with color reserved for R, C and I (the color check shows more colors fail color-blind players).

**First slice Rob can play within hours.**
1. Step 1 of A (regroup, `TOOL_GROUPS`, `groupTool`): about ten minutes. Play 10 minutes.
2. Steps 2 and 3 (color stripes and bar letters; bars open menus): under an hour. Play 10 minutes and compare with step 1 alone.
3. Next test, about an hour more: the Building types data view from C.

**What to watch for when he plays.**
- When C or I is high, does he go straight to the right button (from the bar or the toolbar), or still hunt?
- Does he click the bars, or ignore them?
- Do the stripes read at a glance, by day and at night, and on a phone where labels are hidden?
- Does a one-button Industry flyout grate?
- Does he miss "Work"?

**What would make us drop or change it.**
- He still picks the wrong category, or finds the stripes noisy: keep the split, drop the stripes.
- He never clicks a bar: harmless, but don't build on it (no per-bar numbers).
- The one-button flyout grates: let single-building categories select directly, without a flyout.
- Once question 2's buildings land, scanning eight or more categories feels slow: switch to D.

**Riskiest untested assumption.** That Rob decides what to build by reading the R/C/I bars, so that matching the menu to the bars is what makes the split "clear." If he builds by looking at the town instead, the bar link and stripes add little and the split itself does the work. Playing step 1 alone and then with steps 2 and 3 added tests exactly this.

**Step back and rethink.** If question 4 moves Tilebury to SimCity-style zoning, most of today's per-building buttons give way to a few zone brushes per category (colored like the bars) plus a row of special buildings. A still holds; C's rows and keys would be sized very differently. Settle question 4's direction before building C.

## 6. Links to the other seven questions
- **1, Utilities.** Adds a Utilities category, probably line or pipe tools in it, and power and water data views. A new building kind needs defaults where kinds are listed (crime pressure, `sim.js:241-246`; minimap colors, `ui.js:668-671`). Picking a utility tool could switch on its coverage view (Option C).
- **2, Buildings and parks.** Supplies most of the new buttons, so it drives the need for C's rows, ordering and keys. Each new building's kind decides its category. Anything that feeds two bars (homes over shops, say) needs a rule: list it under its main kind and show both letters in the tooltip.
- **4, Progression.** Locked buildings should stay in the flyout, grayed, with their requirement in the tooltip, so positions and two-step keys don't shift as things unlock. Upgrades belong in the inspector. If zoning is adopted, see "Step back and rethink" above.
- **5, Crime.** Any new crime buildings go in Services; the Crime data view already exists.
- **6, Random events.** No direct link. An event could flash the category that answers it.
- **7, Stadiums and landmarks.** The Landmarks category; a "Built" state if landmarks are one of a kind; the tooltip's effect line should state whatever function the stadium gets.
- **8, Differentiation.** Tooltips stay factual; any flavor lines carrying the game's voice should go through the creative-work process. Sound: placing a building could play a slightly different tone per kind to back up the color code (a hook only; no music design here).

## 7. Open questions for Rob
1. **Name for the C category:** Commerce, Shops or Business? Default: Commerce (matches the C and the inspector's "Commercial"; "Shops" leaves out Office Tower).
2. **Negative demand bars:** keep each bar's own color, dimmed below the line, or turn them red as the unused style rule intended? Default: dimmed own color.
3. **Keys past nine buildings:** two-step digits (category, then building), or keep today's nine fixed keys and give new buildings none? Default: two-step digits when Option C lands; nothing changes in A.
4. **Phones:** fold the categories into one Build palette below 480 px? Default: yes, once there are more than five categories.
5. **Single-building categories** (Industry today): open a one-button flyout or select the building directly? Default: one-button flyout, for consistency, until question 2 adds industry.
6. **Picking a tool switches on its data view** (Police Station shows Police cover, and so on)? Default: try it in C, easy to remove.
7. **Stripes on building buttons too,** or only on category buttons? Default: category buttons only.
8. **Short label for Tower Block:** "Towers" or keep "Tower"? Default: "Towers".
9. **British usages** ("Colour", "flats", "Tower Block"): keep or switch to American English? Default: decide separately; none of the options here depends on it.

## 8. Evidence and limits

**Sources.** The web sources are linked where they are cited, in section 3.

**Files read.** In full: the brief, `game-overview.md`, the game-design and creative-work skills, and from the clone `js/config.js`, `js/ui.js`, `css/style.css`, `index.html`, `js/main.js`, `js/input.js` and `README.md`. In part: `js/sprites.js` (`buildingIcon` and the shop, office, factory and mall models), `js/render.js` (overlay palettes, `renderOverlayTile`, `drawPreview`), `js/sim.js` (influence stamping, demand, crime pressure, `overlayValue`) and `js/fire.js` (outbreak chance). Screens 01, 05, 06 and 07, with enlarged crops of the R/C/I panel and the toolbar. Git history of the clone (five commits; the first commit's key list).

**Checks I ran** (scripts in `scratch/03/` in the plan folder; the clone was not modified):
- `crop_screens.py`: pixel samples of the R/C/I bars in screen 01 (the C bar below the line is blue, 93, 168, 236).
- `toolbar_width.js` and `toolbar_fix_check.js`: toolbar widths from the CSS rules for each layout and screen width. The formula gives 540 px for today's toolbar, which matches screen 05.
- `label_width.py`: label widths in Segoe UI at the toolbar's 10.5 px (Commerce 52 px, Industry 39 px, Commercial 58 px, Residential 55 px, against 54 px buttons on screens 860 px or less).
- `color_check.py`: color distances under simulated color-vision deficiency.
- `check_option_a.js`: loads `config.js` in a Node sandbox with Option A's step 1 applied in memory. Every tool's group exists, Homes, Commerce and Industry each hold one kind (res, com, ind), Services holds three (park, civic, service), the derived defaults are house, shop, factory, park and trees, and the keys are unchanged.
- `cs1_manual.py` and `pdf_text.py`: text from the Cities: Skylines and SimCity 4 manuals, kept as `.txt`; the PDFs were deleted after extraction and can be downloaded again from the links in section 3.

**Assumptions.**
- Widths are computed from the CSS, not measured in a browser. Phones use other system fonts than Segoe UI (San Francisco on iOS, Roboto on Android), so label widths there differ slightly.
- The minimap overlap rule assumes its default size (200 x 112 px plus padding).
- Line numbers refer to commit `45f9251`.

**Not verified.**
- The Paradox forum and the Paradox wiki blocked my fetches, so the Cities: Skylines II player complaints are from a search snippet only.
- Find It! 2's subscriber count.
- The first Pocket City's menus.
- SimCity 4's zone colors (not in the manual text).
- I didn't run the game with any of the edits (no browser); only the configuration change was exercised, in Node.
