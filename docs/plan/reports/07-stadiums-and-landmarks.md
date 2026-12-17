<!-- Status: Complete -->
# 07: A Clear Function for Stadiums and Landmarks

> **Coordinator's check note (December 17, 2026):** Bug 2 in section 2 is overstated. A Town Hall near the Stadium still adds happiness: the Stadium's civic stamp (1.2 x (1 - d/17)) exceeds the cap of 1 only within about 3 tiles of its center, so overlap wastes only part of the Town Hall's effect. In bug 5, the Stadium's share of leisure trips in the demo town is about 1%, not under 0.8%, because parks without road access aren't trip destinations; the point stands.

## 1. Answer First

Turn **Civic & Landmarks** into a small set of unique (one per city) focal buildings where each member has **one clear job**, not a list of small stat bonuses. Fix the current simulation bug where civic (and commercial/industrial) buildings project influence without a road or staff, then give each existing civic building a distinct role:
- **Stadium (4x4, Entertainment Landmark):** A scheduled **Match Day** event engine. Every few months, the city's home club plays a home match (or hosts a booked concert) on a visible countdown. Real cars surge toward the Stadium on the existing traffic network, floodlights blaze at night, nearby shops boom, and ticket revenue pays out based on how many fans actually beat traffic to reach the gates before kickoff. Wins lift city mood; losses sting; packed crowds spike local crime and traffic.
- **Town Hall (2x2, Civic Seat):** The **policy and budget seat**. One job: once staffed and road-connected, it unlocks city-wide levers (tax rate and 1 to 2 active town ordinances with real tradeoffs) instead of duplicating the Stadium's happiness aura.
- **Future Landmarks (1 to 3 additions later):** Each gets one unmistakable job (for example, a **Regional Rail Depot** for off-map visitors, a **University** for workplace tax/tier boosts, or a **Grand Museum** for quiet prestige without traffic spikes).

The smallest playable slice Rob can try in 3 to 4 hours is **Match Day Core**: fix the road/staff influence bug, tie Stadium floodlights to active matches, run an automatic home match every 3 months with a car surge, ticket payout gated by arrivals, a win/loss mood swing, a fixtures line in the inspector, and result toasts.

---

## 2. How It Works Today (and Fixes Needed)

Today, **Town Hall** and **Stadium** are the only two buildings with `kind: 'civic'` (`js/config.js:83-90`). Both live under the **Services** toolbar category alongside Park, Police Station, and Fire Station (`js/config.js:114-118`).

### Current stats and behavior
| Property | Town Hall (`BT.TOWNHALL`, id 7) | Stadium (`BT.STADIUM`, id 12) | Code reference |
|---|---|---|---|
| Footprint | 2x2 | 4x4 | `js/config.js:84, 88` |
| Build cost | $5,000 | $20,000 | `js/config.js:84, 88` |
| Monthly upkeep | $50/mo | $200/mo | `js/config.js:84, 88` |
| Jobs | 20 | 60 | `js/config.js:84, 88` |
| Fire risk | 0.5 | 0.5 | `js/config.js:84, 88` |
| Influence stamped | `m.civic`, radius 10, strength 1.0 | `m.civic`, radius 16, strength 1.2 | `js/sim.js:97-98` |
| Direct revenue | $0 (only $30/mo worker tax) | $0 (only $90/mo worker tax) | `js/sim.js:265` |
| Inspector note | "Lifts the happiness of homes within about 10 tiles." | "Lifts the happiness of homes within about 16 tiles." | `js/ui.js:615-616` |

In `js/sim.js:150` and `js/sim.js:214`, home happiness reads `civic: Math.min(1, m.civic[i])` and adds `14 * f.civic`. Civic buildings are also pushed into `group(b.comp).fun` (`js/sim.js:256`) alongside every 1x1 Park, so resident cars occasionally drive to them. Visually, `modelStadium()` (`js/sprites.js:930-987`) already renders a 4x4 oval bowl with red/white/blue tiered seating, a striped pitch, and four corner floodlight towers; `modelTownHall()` (`js/sprites.js:710-750`) renders a 2x2 neoclassical stone hall with columns, dome, and flag.

### Bugs and inconsistencies to fix
1. **Influence works without a road, staff, or even while on fire (`js/sim.js:81-103`).** `Sim.recompute()` stamps `m.civic` (and `m.shop`, `m.poll`, `m.park`) for every building in `world.buildings` without checking `b.road`, `b.occ > 0`, or `b.fire <= 0`. Only `computeCover()` (`js/sim.js:115-128`) gates police and fire cover on road access, staffing, and fire status. Worse, `recompute()` only runs when `this.dirty` is true (on structural edits), never when a building loses staff or catches fire. *Fix:* Gate non-park influence stamping on `b.road && b.fire <= 0 && b.occ > 0` (scaled by staffing ratio `0.4 + 0.6 * (b.occ / def.jobs)`, matching `computeCover()`), and recompute influence maps periodically (for example every 8 ticks alongside `computeCover()`).
2. **Stadium and Town Hall cannibalize each other on one capped channel (`js/sim.js:97-98, 150`).** Both write to `m.civic`, which caps at `1.0` (`+14` happiness). A Stadium stamps `1.2` across radius 16, so a Town Hall anywhere nearby adds zero happiness inside that overlap.
3. **Stadium is a pure money sink in Budget mode (`js/config.js:88`, `js/sim.js:265`).** At $20,000 upfront and $200/mo upkeep against $90/mo in worker taxes, a fully staffed Stadium loses $110/mo forever while giving at most `+14` happiness (less than a few $150 Parks, which give up to `+20` happiness at `$10/mo` each).
4. **Floodlights and pitch stay blazing every night even when empty (`js/sprites.js:957-960, 976-981`).** `drawStadiumBowl()` and `drawFloodlight()` check `p.night` instead of `p.lights` (`night && b.occ > 0` in `js/sprites.js:1241`). An unstaffed, roadless Stadium still lights up like a championship final every night.
5. **Stadium gets almost zero traffic (`js/sim.js:256`, `js/agents.js:368-379`).** `grp.fun` mixes every 1x1 Park with every Civic building in an unweighted array. In the 5,400-resident demo town (129 parks, 1 town hall, 1 stadium), the Stadium receives under 0.8% of leisure trips, and `sim.js:256` even puts unstaffed civic buildings (`b.occ === 0`) into `grp.fun`.
6. **No cap on duplicate civic landmarks (`js/world.js:76-92`).** Players can plop multiple Town Halls or Stadiums, paying upkeep for redundant capped influence.
7. **Inspector hides crime on civic buildings (`js/ui.js:581`).** `sim.js:245` simulates `b.crime` for `civic` buildings (`pressure = 0.06`), and police patrols can respond to them (`js/agents.js:409`), but `ui.js:581` only renders the Crime bar for `res`, `com`, and `ind`. Adding `civic` to that check is needed if match days spike stadium crime.

---

## 3. What Other Games Do, and What Players Like and Dislike

### Verified comparisons (from opened sources)
- **Cities: Skylines, Match Day DLC** ([Guide Strats Football Stadium Guide](https://guidestrats.com/cities-skylines-football-stadium/)):
  - *Mechanics:* A free interactive Unique Building ($200,000 build, $4,000/week upkeep, 750 visitor capacity, 100 noise pollution). Matches run automatically on a fixed schedule (every 48 weeks, lasting about a month) between your city's named club (`<City Name> FC`) and rival cities. Winning pays a large cash prize; ticket sales offset upkeep. The inspector shows the next fixture, last 5 results, visitor count, a ticket price slider (20 to 40, default 30), club color picker, and three stadium-specific policies: **Come One, Come All** (free public transit during matches to boost attendance and win odds), **Increased Security** ($500/week to stop high crime from canceling matches), and **Subsidized Youth** ($9,000/week to improve win rate).
  - *Takeaway for Tilebury:* Automatic fixtures plus a few crisp inspector controls (ticket price, club identity, match result history) make a stadium feel alive without forcing the player to click "Start Match" every minute. Tying attendance to win odds and crime to match cancellation connects the stadium directly to traffic and police.
- **SimCity (2013), Pro Stadium** ([SimCity 2013 Wiki: Pro Stadium](https://simcity2013wiki.com/wiki/Pro_Stadium)):
  - *Mechanics:* Holds 15,000 Sims, unlocked by City Hall + Department of Tourism. The player chooses which event to host from a small menu with distinct costs, max payouts, and crowd tiers: **Monster Truck Rally** (cost §150k, max profit §300k, low wealth), **World Championship** (cost §225k, max profit §450k, med/high wealth), and **Legends of Rock** (cost §300k, max profit §600k, med/high wealth). Crucially, **tickets are fully refundable if fans fail to arrive in time**, so the road and transit network around the stadium directly determines whether an event makes or loses money.
  - *Takeaway for Tilebury:* Refundable tickets for gridlocked fans is the sharpest city-builder stadium mechanic ever shipped. It turns "where do I place the Stadium and how do I wire its roads?" into an immediate, readable spatial puzzle that uses Tilebury's existing `Cars` queue and junction simulation.

### Additional comparisons (from memory, unverified)
- **Cities: Skylines, Base Unique Buildings & Monuments** *(from memory, unverified)*: Base unique buildings are mostly passive tourism/land-value stat sticks unlocked by city milestones (some intentionally awkward, like letting crime or unemployment spike). Endgame **Monuments** (Hadron Collider, Medical Center, Eden Project) solve entire city systems globally; players frequently complain on community forums that Monuments are overpowered "cheat buttons" that delete the core simulation once built.
- **SimCity 4, Stadiums, City Hall, and Reward Buildings** *(from memory, unverified)*: Reward buildings unlock at population and Mayor Rating thresholds (City Hall, Minor League and Major League Stadiums, Convention Center, Opera House). They lift residential or commercial demand caps and local desirability, and players liked earning them as visual trophies, though stadiums themselves had little active gameplay beyond cap relief and a static aura.
- **SimCity (2013), City Hall & Great Works** *(from memory, unverified)*: City Hall upgrades with population to bolt on governance departments (Finance, Safety, Utilities, Tourism) that unlock higher-tier buildings. Regional Great Works (Arcology, Solar Farm, Space Center) gave players a huge late-game sink, though players disliked when Great Works choked regional highway entrances with single-lane traffic jams.
- **Tropico 6, Stadium** *(from memory, unverified)*: Acts as high-capacity entertainment for well-off citizens and tourists with work-mode tradeoffs (for example, higher ticket fees and a chaotic "May We All Win" mode that risks building damage from rowdy visitors) and local security drops from drinking and fighting.
- **Anno 1800, Grand Stadium & World's Fair** *(from memory, unverified)*: Monuments require multi-stage construction using materials and workforce, then host repeatable exhibitions or football championships that award island-wide festivals and influence. Players love the sense of occasion and multi-stage payoff, though Anno's logistics model is much heavier than Tilebury's sandbox.
- **Pocket City 1 & 2, Stadiums & Events** *(from memory, unverified)*: Lets players trigger timed city events (Block Party, Concert, Rocket Launch) directly from civic/recreation buildings for bursts of XP, cash, and happiness, keeping the loop snappy for short sessions.

### Design lessons: what works vs. what fails
- **Works:** Visible surge of real vehicles on the map; a simple, legible schedule ("Next match in 2 months"); placement and road geometry deciding event profit; tangible win/loss mood swings; clear downside (traffic jam + local crime spike) that makes police and road layout matter.
- **Fails:** Passive radius stat sticks (what Tilebury has today); overpowered endgame monuments that turn off core systems; opaque RNG with no player counterplay; micromanagement chores where you must re-book every single match by hand.

---

## 4. Options

### First: what "that category" should be (one building, one job)

Today, **Services** lumps Parks, Police, Fire, Town Hall, and Stadium together (`js/config.js:114-118`). Going forward, **Civic & Landmarks** should be a distinct group of **unique focal buildings (one per city)** where each member owns **one unmistakable job** rather than stacking overlapping happiness radii:

| Building | Footprint | One clear job | Why it earns a slot |
|---|---|---|---|
| **Town Hall** *(exists)* | 2x2 | **City policy & tax seat.** Unlocks the city tax rate and 1 to 2 active town ordinances (with real tradeoffs) while staffed and road-connected. | Replaces its redundant radius-10 happiness aura with actual governance. |
| **Stadium** *(exists)* | 4x4 | **Scheduled event engine.** Hosts recurring home matches (and optional booked concerts/derbies) that pull real traffic surges, boom nearby shops, pay ticket revenue based on fan arrivals, and swing city mood on results. | Turns a $20,000 dead-weight aura into the city's loudest pulse and sharpest road-layout puzzle. |
| **Regional Rail Depot** *(future)* | 3x2 | **Off-map visitors.** Spawns outside visitor cars onto its adjacent road (especially during Stadium events and into Malls/Shops), letting towns earn tourism cash beyond local population. | Gives big venues and commercial cores an external demand spigot without inflating local housing. |
| **Technical College** *(future)* | 3x3 | **Workforce productivity.** Lifts tax yield per worker in Offices and Factories on the same road network (and can gate high-tier building unlocks under Question 4). | Gives industrial/office districts a dedicated civic anchor. |
| **Grand Museum** *(future)* | 3x2 | **Quiet prestige anchor.** High-radius residential happiness and land prestige with *zero* traffic surges, crime spikes, or noise. | Clean design foil to the Stadium: quiet, steady, upscale vs. loud, profitable, chaotic. |
| **Broadcast Tower** *(future, milestone)* | 2x2 | **City-wide amplifier.** Extends Stadium event reach across all road networks and cuts emergency dispatch delay (police/fire) without turning off core simulation rules. | Gives late-game milestones a real visual landmark without creating a Cities: Skylines "cheat button." |

Below are three genuinely different directions for implementing this category, starting with the Stadium and Town Hall.

---

### Option A: Match Day Core + Policy Town Hall (Targeted Enhancement)

Fix the influence/staffing bug, give **Town Hall** a clean policy/tax panel, and turn the **Stadium** into an automatic **Match Day** event engine that hooks directly into Tilebury's existing car simulation, floodlights, audio, inspector, and toasts.

- **What the player sees and does:**
  - **Schedule & fixtures:** Once a Stadium has a road and at least 50% staff, the city's fictional home club (named after the city, e.g., *Tilebury Grinders* or `<CityName> FC`) plays a home match every **3 game months** (24 seconds at 1x, 6 seconds at 4x) against rotating fictional rivals (*Cragford Wreckers*, *Brimstone United*, *Rustwick Iron*, *Saltmarsh Dredgers*, *Cinderport Crushers*). The Stadium inspector shows: next fixture and countdown ("vs. Cragford Wreckers in 2 mo"), club record (W-D-L), last match attendance and gate receipts, and a **Ticket Price** 3-way toggle (**Cheap $10** for packed stands and higher win odds / **Standard $20** balanced / **Gouge $35** for max cash per fan, smaller crowd, slight mood drag). Optionally, a one-click **Book Special Event** button (e.g., *Iron Riff Rock Show* or *Scrapyard Monster Derby*, on a 6-month cooldown) lets the player trigger a bigger crowd and bigger payout on demand.
  - **Match Day on the map:** Half a month before kickoff, a subtle pre-match phase begins: `Cars` redirects a burst of resident trips (plus extra match-day cars up to a dedicated slice of `CAR_CAP`) from homes on the same road network straight to the Stadium's adjacent road tiles. Nearby roads visibly turn yellow/red in the Traffic data view. If night falls during a match, the Stadium's four floodlights and pitch light up brightly (off-nights stay dim). A short synthesized crowd roar / horn sound plays at kickoff and full-time (`audio.js`).
  - **Refundable tickets & outcomes:** Every fan car that physically reaches a Stadium road tile before kickoff counts toward attendance; cars that despawn in gridlock (`CAR_PATIENCE`) or never arrive refund their tickets (inspired by SimCity 2013's Pro Stadium). Gate receipts pay out at full-time directly into `game.funds` (and appear in the inspector's last-match summary).
  - **Nearby shop boom & match-day downsides:** During a match month, Shops and Malls within 8 tiles of the Stadium earn a visible **+50% match-day tax bonus** (shown as a chip in their inspector: `+ Match-day trade`). On the flip side, traffic backs up around the Stadium (hurting homes directly on jammed streets via the existing `-12 * f.traffic` rule), and Stadium + adjacent-block `b.crime` spikes during and right after the match, drawing nearby Police Station patrol cars with sirens.
  - **Win/loss mood swing:** Win probability scales with staffing + attendance share (a packed home crowd gives a real home-field edge; an empty stadium from bad roads or gouged tickets hurts the team). Result triggers a punchy toast ("Tilebury FC crushed Cragford Wreckers 3-1! Gate: $4,200" or "Brimstone United stole it 0-2. Fans are fuming.") and a temporary city-wide happiness modifier (`+8` for a win, `-5` for a loss, decaying over 2 months).
  - **Town Hall's one job:** Clicking a staffed, road-connected Town Hall opens two simple controls in its inspector: a **Tax Rate** selector (`Low 80%` / `Normal 100%` / `High 120%`, trading monthly income against city-wide happiness) and **1 active Town Ordinance** (e.g., *Transit Priority*: cuts road traffic penalty on homes by 30% for `$150/mo`; *Night Watch*: boosts police cover by 15% for `$120/mo`; *Open Market*: +15% commercial tax, +0.05 commercial crime). Without a staffed Town Hall, taxes stay locked at Normal and no ordinance can be active.
- **Decisions it creates:**
  - *Placement & road geometry:* Put the Stadium near a central avenue with multiple road approaches and nearby Shops/Malls to harvest the shop boom without trapping residential streets in gridlock. Keep Police coverage over it.
  - *Pricing vs. winning:* Gouge tickets for cash in Budget mode, or keep tickets cheap to fill the bowl, boost win odds, and lift town happiness.
  - *Governance tradeoffs:* Build Town Hall early when you want tax control or an ordinance, not for a duplicate happiness bubble.
- **Code plug-in points:**
  - `js/config.js`: Add `unique: true` flag to `BT.TOWNHALL` and `BT.STADIUM`; add stadium match constants (interval, ticket tiers, rival names, event types) and Town Hall ordinance definitions.
  - `js/world.js`: In `canPlace()`, reject a second placement if `def.unique` and one already exists. In `serialize()` / `deserialize()`, add an optional trailing `meta` object (or version-safe field on the root save payload in `main.js`, e.g., `d.civic`) storing `stadium: { nextMatchMonth, ticketTier, wins, draws, losses, lastGate, lastAtt, moodBoost, moodLeft }` and `townHall: { taxTier, ordinance }`. Old saves load cleanly with defaults.
  - `js/sim.js`: Fix `recompute()` so non-park influence requires `b.road && b.fire <= 0 && b.occ > 0` (scaled by staffing) and re-run periodically; separate `m.civic` or replace Town Hall's aura with policy effects; add `stepEvents()` in `step()` to advance match countdown, resolve kickoff/full-time, apply shop-boom tax bonus within 8 tiles, apply temporary city mood swing, and spike stadium/neighbor crime on match day.
  - `js/agents.js`: In `spawnCivilians()` / `spawnTrip()`, when a match is in its pre-match arrival window, bias a share of new trips (e.g., 35% of spawns, plus temporary cap bump from `240` to `280` if needed) toward the Stadium, increment `stadium.arrivals` when a fan car reaches `dest === stadium.id`, and trigger a post-match outbound surge from the Stadium back to homes at full-time. Fix `grp.fun` weighting so staffed civic buildings aren't drowned out by 1x1 Parks.
  - `js/sprites.js` & `js/render.js`: In `buildingSprite()`, pass an `active` lighting state for `BT.STADIUM` (lit only when `night && stadium.matchActive`, instead of every night). In `drawStadiumBowl()` and `drawFloodlight()`, check `p.lights` instead of `p.night` so off-nights look dark and match nights glow unmistakably. Optionally emit celebratory firework/confetti particles via `Particles.add()` on a home win.
  - `js/audio.js`: Add two short synthesized cues (`kickoff` whistle/horn chord and `crowd` filtered noise swell).
  - `js/ui.js`: Add `civic` to the Crime inspector row (`ui.js:581`); extend `showInspector()` / `updateInspector()` with compact Stadium controls (next match, record, ticket tier buttons, Book Event button) and Town Hall controls (tax tier + ordinance buttons).
- **Rough build size:** **Medium** (1 to 2 days for the full Option A; 3 to 4 hours for the smallest playable slice).
- **Risks:**
  - *Clock mismatch:* A game month is 8 seconds at 1x (2 seconds at 4x), while a full day/night cycle is 240 seconds at 1x. If a match lasts only half a month (4 seconds at 1x, 1 second at 4x), cars may not have time to cross a 64x64 map before kickoff. *Mitigation:* Give the pre-match arrival window a fixed minimum in game-seconds (e.g., 16 game seconds = 2 months of calendar time, or decouple match duration from month length so arrivals always have time to drive across town).
  - *Gridlock despawn frustration:* `CAR_PATIENCE` is 12 seconds (`agents.js:15`). If fans despawn too easily, players may not understand why gate receipts were low. *Mitigation:* Show `"38 / 50 fans beat traffic"` directly in the inspector and post-match toast so the cause is crystal clear.
  - *Save compatibility:* Keep `v: 1` and store civic state in an optional `d.civic` field so existing saves never break.
- **Smallest playable version (3 to 4 hours):** Fix the road/staff influence bug (`sim.js`), make floodlights toggle on match nights (`sprites.js`), add an automatic home match every 3 months with a car surge to the Stadium (`agents.js`), gate payout by arrivals, win/loss mood toast, and a 3-line fixtures block in the Stadium inspector. No Town Hall policies, no special events, no ticket slider yet.

---

### Option B: Minimalist Passive Specialization (Low-Touch / Sandbox-First)

Keep Tilebury's calm, zero-micromanagement toy-town feel: no match schedules, no win/loss RNG, no extra inspector buttons. Fix the road/staff bug, enforce uniqueness, and give each civic/landmark building a single clean, continuous simulation job.

- **What the player sees and does:**
  - **Town Hall (2x2):** Provides a **+10% city-wide tax collection efficiency** bonus (representing competent administration) as long as it has a road and staff, plus displays a simple city summary in its inspector. No happiness aura.
  - **Stadium (4x4):** Acts as a **Commercial & Leisure Magnet**. While staffed and road-connected, it boosts tax revenue from all Shops and Malls within 12 tiles by **+35%**, attracts a steady, weighted stream of leisure cars (fixing the `grp.fun` weighting bug so the Stadium gets 15x the traffic of a 1x1 Park), and lights its floodlights at night whenever staffed (`p.lights`). It keeps a modest local happiness bonus (`+10` within 12 tiles) only if surrounding road traffic stays below jammed levels.
  - **Future Landmarks (Museum, Technical College, Rail Depot):** Each stamps one distinct single-stat modifier (residential happiness, industrial/office worker tax, or baseline leisure traffic) with zero active UI.
- **Decisions it creates:**
  - Purely spatial placement: put the Stadium next to your Mall and Shop district with strong road access so it stays unjammed and multiplies commercial income; place Town Hall anywhere road-connected once your city's tax base exceeds `$500/mo` (where +10% pays back its `$50/mo` upkeep).
- **Code plug-in points:**
  - `js/config.js`: `unique: true`, updated descriptions.
  - `js/sim.js`: Fix road/staff gating on influence; replace `m.civic` overlap with `m.stadiumTrade` (for commercial tax multiplier) and a Town Hall tax multiplier in `s.income`; weight `grp.fun` entries so Stadium draws visible traffic.
  - `js/sprites.js`: Change `p.night` to `p.lights` in `drawStadiumBowl()` and `drawFloodlight()`.
  - `js/ui.js`: Update inspector notes and show commercial bonus chip on nearby Shops/Malls.
  - `js/world.js`: Enforce `unique: true` in `canPlace()`. Zero save-format changes required.
- **Rough build size:** **Small** (2 to 3 hours total).
- **Risks:**
  - *Too quiet:* Without a schedule, sound, or event surge, the Stadium still looks mostly static on screen; players may not *feel* what it does unless they read the inspector numbers.
  - *Weak differentiation:* Feels closer to a SimCity 4 passive stat building than a memorable centerpiece.
- **Smallest playable version (2 hours):** The whole Option B for Town Hall + Stadium fits in a single short session.

---

### Option C: Full Civic & Entertainment District System (Bold / Deep)

Build out a complete **Civic & Landmarks** pillar that turns the Stadium and Town Hall into multi-part city centerpieces with progression, district companions, and season arcs.

- **What the player sees and does:**
  - **Stadium + Fictional League Season:** Every 12 game months (one full year = 96 seconds at 1x) is a 4-match home season against 4 named regional rivals, culminating in a **Cup Final** if the home club finishes top two. Includes a mini league table in the inspector, customizable club colors (which repaint the Stadium's seating bands in `drawStadiumBowl()`!), ticket pricing, event booking (concerts, monster rallies, derby cups), and a companion **Parking Lot (2x2)** ploppable that buffers match-day cars off main streets so they don't gridlock adjacent junctions.
  - **Match-Day Consequences:** Rowdy post-match crowds trigger localized crime spikes (hooliganism) that require Police coverage or can trigger a "Match Postponed: Unsafe District" penalty; massive crowds can even attract a celebratory parade or tie into Question 6's bizarre events (e.g., *Squirrel Pitch Invasion*).
  - **Town Hall Upgrade & Departments:** Town Hall starts as a 2x2 Civic Seat unlocking basic tax control and ordinances, and unlocks milestone-gated companion landmarks: **Regional Rail Depot** (external visitors), **Technical College** (workplace productivity), and **Grand Museum** (quiet prestige).
- **Decisions it creates:**
  - Long-term district planning (building an entertainment quarter with Stadium + Parking Lots + Malls + Police Station + Rail Depot), seasonal budget planning around home matches and Cup Finals, and choosing which landmark unlocks to prioritize.
- **Code plug-in points:**
  - Everything in Option A, plus:
  - `js/config.js` & `js/sprites.js`: New `BT` ids (appended after `BT.RUINS = 13`, never renumbered) for `PARKING`, `RAIL_DEPOT`, `COLLEGE`, `MUSEUM`, plus procedural models and massing boxes for each; dynamic seat-color palette parameter in `drawStadiumBowl()`.
  - `js/sim.js` & `js/agents.js`: Off-map car spawning from `RAIL_DEPOT` road tiles; Parking Lot trip-buffer absorption; 4-match seasonal state machine and league standings.
  - `js/world.js` & `js/main.js`: Extended `d.civic` save block (league table, season year, club color, unlocked landmarks).
  - `js/ui.js`: Expanded inspector modal/drawer for league standings and Town Hall policies; HUD pill or subtle ticker badge when a match is live.
- **Rough build size:** **Large** (4 to 6 days across simulation, procedural art for 3 to 4 new buildings, and UI).
- **Risks:**
  - *Scope creep & UI clutter:* Tilebury's inspector is a compact 240px floating card (`07-crime-view-stadium-inspector.jpg`). Cramming a league table, color picker, and 4 policy sliders into it risks breaking the clean diorama feel.
  - *Overlaps with Questions 2, 3, 4, 5, and 6:* Building a whole landmark tree and Parking Lot before Rob tests whether basic Match Days are fun risks investing heavily in unvalidated machinery.
- **Smallest playable version:** Start with Option A's 3 to 4 hour Match Day Core, then layer Parking Lots and customizable seat colors only if Rob likes the match-day traffic loop.

## 5. Recommendation

### Chosen direction: Option A (Match Day Core + Policy Town Hall)

Option A gives the Stadium and Town Hall two completely different, unmistakable jobs without bloating Tilebury's lightweight UI or committing to four new building sprites before Rob has played a single match. It turns Tilebury's existing `Cars` pathfinding and lane-queue engine into a real spatial puzzle (can your roads deliver fans to kickoff without gridlocking?), makes the Stadium's night floodlights mean something, and gives Budget mode an active revenue/risk lever instead of a permanent -$110/mo drain.

### First playable slice (3 to 4 hours)

Build and test **Match Day Core** first, before touching Town Hall policies or future landmarks:
1. **Fix the influence & uniqueness bugs (`sim.js`, `world.js`):** Gate non-park influence stamping on `b.road && b.fire <= 0 && b.occ > 0` (scaled by staffing), re-run every 8 ticks, and enforce `unique: true` on Stadium and Town Hall.
2. **Match-reactive floodlights (`sprites.js`):** Light the Stadium's pitch and four floodlights at night only during an active match (`p.lights` driven by match state, not blindly by `p.night`).
3. **3-month match loop + car surge (`sim.js`, `agents.js`):** Once staffed and road-connected, schedule a home match every 3 months (with a 16-game-second pre-match arrival window so cars can cross a 64x64 map at 1x or 4x). Bias 35% of civilian spawns toward the Stadium; count arrivals at the Stadium's road tiles before kickoff; spawn an outbound wave at full-time.
4. **Gate payout, shop boom, crime spike, and mood swing (`sim.js`, `audio.js`):** Pay gate receipts proportional to fan arrivals (`$80` per arriving fan car at Standard pricing, scaled by Cheap/Standard/Gouge); give Shops/Malls within 8 tiles +50% tax during match month; spike Stadium `b.crime` by `+0.35` on match day; resolve win/draw/loss weighted by attendance share and apply a 2-month city happiness boost (`+8`) or dip (`-5`). Play a short horn/crowd cue on kickoff and result.
5. **Compact inspector + result toasts (`ui.js`):** Show next match countdown, W-D-L record, last gate & arrivals (`"42 / 55 fans beat traffic"`), Crime bar, and 3-way Ticket Price buttons in the Stadium inspector, plus punchy result toasts (`"Tilebury FC beat Cragford Wreckers 2-0! Gate: $3,840."`).

### Riskiest untested assumption

**Can Tilebury's traffic engine (`CAR_CAP = 240`, `CAR_PATIENCE = 12s`) and fast calendar (1 month = 8s at 1x, 2s at 4x; day/night = 240s) produce a readable, exciting match-day surge without either looking invisible or causing frustrating car despawns at 4x speed?** If players mostly play at 2x or 4x, a match window tied naively to calendar months could finish in 2 real seconds before cars even arrive. Decoupling the arrival window to at least 16 game-seconds (and testing it at both 1x and 4x) is the first thing to watch.

### What to watch when Rob plays the slice

- **Visibility:** Does Rob notice the surge of cars heading to the Stadium and the floodlights snapping on without having to stare at the inspector?
- **Spatial feedback:** If Rob places the Stadium on a single dead-end street vs. a four-way avenue near Shops, does the difference in `"fans beat traffic"` and gate receipts feel obvious and fair?
- **Pacing & noise:** Is a match every 3 months (24s at 1x, 6s at 4x) exciting, or do toasts feel spammy at 4x speed?

### When to stop, change, or step back

- **Change pacing/tuning:** If Rob enjoys watching the surge and checking results, but toasts fire too often at 4x, lengthen the interval to 6 months (twice a year) or make only wins/finals toast while normal matches log quietly in the inspector.
- **Step back and rethink:** If Rob ignores the Stadium after placing it, finds the traffic surge unreadable, or dislikes watching random match scores swing happiness, drop the event-engine angle and pivot to **Option B** (quiet, continuous commercial-magnet specialization with zero popups) or move event triggers to a player-initiated button only.

---

## 6. Links to the Other Seven Questions

- **Q1 (Power, water, waste):** Match nights are a natural peak-load hook if utilities are added (floodlights spike power demand during a match; post-match crowds generate a burst of garbage). Not required for the first slice.
- **Q2 (More buildings and bigger parks):** Keep Parks as quiet, stackable local leisure and keep Civic & Landmarks unique. If Q2 adds a small **Parking Lot** or **Plaza**, the Stadium can use it later as a traffic buffer.
- **Q3 (Build menu):** Separate **Civic & Landmarks** (Town Hall, Stadium, future unique landmarks) from **Public Services** (Police, Fire) and **Leisure/Parks** so players immediately understand why Town Hall and Stadium are one-per-city centerpieces rather than coverage buildings.
- **Q4 (Progression & unlocks):** Town Hall and Stadium are natural progression anchors. Town Hall can unlock at the first milestone (e.g., 100 or 250 residents) and Stadium at a mid-game milestone (e.g., 1,000 residents), while future landmarks (Technical College, Grand Museum, Broadcast Tower) can tie into later population or building-tier unlocks.
- **Q5 (Crime):** Match-day crime spikes at the Stadium (and showing the Crime bar on `civic` buildings in `ui.js:581`) directly give Police Stations a dramatic, visible job: dispatching siren-blaring patrol cars to the Stadium on match nights.
- **Q6 (Bizarre random events):** A scheduled Stadium match is an ideal stage for comical random events (for example, a sudden squirrel invasion halting play, or a rival mascot heist) that temporarily pause or twist a fixture without destroying the building.
- **Q8 (Differentiation):** Giving the town a named home club, rival towns, and punchy match-day headlines feeds directly into city personality and replayable identity.
- **Soundtrack (separate track):** Match kickoff and full-time win/loss moments are clean hooks for a brief stadium fanfare or crowd swell if the audio track later supports stingers.

---

## 7. Open Questions for Rob

1. **Uniqueness cap:** Should Town Hall and Stadium be strictly **one per city** (`unique: true`), or should players in Sandbox mode be allowed to build multiple Stadiums? *Suggested default:* One per city in both modes (keeps landmarks special and avoids split match schedules).
2. **Match frequency vs. 4x speed:** At 4x speed, 3 game months pass in 6 real seconds. Should matches run every **3 months** (lively at 1x, brisk at 4x) or every **6 months** (calmer at 4x, slower at 1x)? *Suggested default:* Every 3 months for the first test, with a simple constant (`MATCH_INTERVAL_MONTHS = 3`) so Rob can feel it and adjust in seconds.
3. **Day/night sync:** Today, day/night (240s) is decoupled from calendar months (8s). Should a match simply light the floodlights whenever it happens to overlap night (or dusk), or should matches wait for dusk when `dayNight` is enabled? *Suggested default:* Run on the calendar and light floodlights whenever `nightFactor() > 0.25` during an active match (never stall the schedule waiting for night).
4. **Sandbox mode behavior:** In Sandbox mode, money is infinite, so ticket revenue doesn't matter. Should Sandbox still run matches, traffic surges, shop-boom chips, and win/loss mood swings? *Suggested default:* Yes, keep all visual, traffic, and mood mechanics active in Sandbox so diorama builders still see a living stadium.
5. **American vs. British spelling:** Existing in-game text has a few British spellings (`"flats"` in `config.js:46`, `"Colour the map"` in `ui.js:228`). Should new Stadium/Landmark text standardize on American English (and clean up the older strings), or keep the current British flavor? *Suggested default:* Standardize on American English across all new text and do a quick cleanup pass on existing strings.

---

## 8. Evidence and Limits

### Code files read in full (a read-only local clone at commit `45f9251`)
- `js/config.js` (building definitions, `BT`, `TOOLS`, `TOOL_GROUPS`, pacing constants, `OVERLAYS`)
- `js/sim.js` (`recompute()`, `computeCover()`, `factorsFor()`, `step()`, `stampInfluence()`, `trips.byComp`)
- `js/agents.js` (`Cars`, `RoadRouter`, `spawnCivilians()`, `spawnTrip()`, `patrolTarget()`, `arrived()`, `Particles`)
- `js/main.js` (`Game`, `saveGame()`, `loadGame()`, `endMonth()`, `checkMilestones()`, main loop)
- `js/ui.js` (`buildToolbar()`, `showInspector()`, `updateInspector()`, `KIND_LABELS`, `toast()`)
- `js/world.js` (`canPlace()`, `addBuilding()`, `serialize()`, `deserialize()`)
- `js/fire.js` (`Fires`, fire spread and engine dispatch)
- `js/audio.js` (`Sfx` synthesized cues)

### Code files consulted in relevant sections
- `js/sprites.js` (`modelTownHall`, `drawStadiumBowl`, `drawFloodlight`, `modelStadium`, `buildingMassing`, `buildingSprite`)
- `js/render.js` (`drawBuilding`, `drawObjects`, night blending and sprite cache lookups)

### Screenshots viewed (`Tilebury Enhancement Plan/screens/`)
- `02-stadium-services-homes.jpg`, `03-closeup-stadium-police-fire.jpg`, `04-closeup-factories-offices-townhall.jpg`, `06-menu-services.jpg`, `07-crime-view-stadium-inspector.jpg`

### External sources opened and verified
- Guide Strats, *Cities: Skylines Football Stadium Guide (Uses + Policies)*: `https://guidestrats.com/cities-skylines-football-stadium/`
- SimCity 2013 Wiki, *Pro Stadium*: `https://simcity2013wiki.com/wiki/Pro_Stadium`

### Limits and unverified items
- Paradox Wiki (`skylines.paradoxwikis.com/Match_Day`, `Monuments`), StrategyWiki (`strategywiki.org/wiki/SimCity_4/Reward_Buildings`), and Anno 1800 Fandom Wiki blocked `web_fetch` (JS gate or HTTP 403). Accordingly, all comparisons to Cities: Skylines base monuments, SimCity 4, SimCity 2013 City Hall/Great Works, Tropico 6, Anno 1800, and Pocket City are explicitly labeled *(from memory, unverified)* in Section 3.
- No live simulation script was run to measure exact car arrival rates at the Stadium across map sizes and speeds; that measurement is flagged as the riskiest untested assumption for the first playable slice.
