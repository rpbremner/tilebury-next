# Bizarre random events

Status: complete (December 17, 2026).

> **Coordinator's check note (December 17, 2026):** Day and night aren't cosmetic. Residents' trips follow the clock: quiet at night, with rush hours around 8:00 and 17:30 (`agents.js` `updateMood`). The error came from the shared overview, since corrected. One day still lasts about 30 game months, so this report's timing advice stands.

## Answer first

Keep odd events as short, visible scenes, one at a time, that expire on their own. Do not build a disaster system, a choice-card loop, or a second crime system.

The thing to play first is one button, "Release the squirrels," that runs Rob's example end to end: a handful of squirrel sprites on the roads by a park, a few tiles marked blocked, a small local happiness dip, a start toast and an end toast, and the same menu toggle pattern as Fires. No ruins, no camera jump, no new building, no save fields. If that scene does not read on the map, stop. The catalog below is range for him to judge, not a build list.

## How it works today

Nothing in the game is a random event except fires. There is no news log, no event timer, and no damaged-building state other than "on fire" and "ruins."

### Fires, the only incident

`js/fire.js` is the model. A `Fires` object is created in `Game` (`main.js` line 105), reset on a new city and on load (lines 144 and 189), and updated from the main loop (`main.js` line 675) as `fires.update(dt, gameDt)`. Simulation uses game time. Flames keep flickering while paused, because `effects` uses real `dt`.

Chance per second for a building is `1/60000 × fire risk × size × (1 − 0.85 × fire cover)` (`fire.js` lines 7 and 64). Cover comes from a staffed fire station with a road, radius 14 (`sim.js` `computeCover`, line 124 skips a station with no road, no staff, or `b.fire > 0`). Left alone, intensity rises until `burn` hits `FIRE_RUIN` and the building becomes ruins. Engines from the nearest stations on the same road network put it out (`call`, `Cars.sendEngine`). Spread can light neighbors and trees. Parks, the fire station, and ruins have `fireRisk: 0`, so they never ignite, including from spread, because spread multiplies by `fireRisk`.

Player-facing pieces, all worth copying for shape and not for severity:

- A toast, throttled to one alarm per 5 real seconds (`fire.js` lines 126 to 128): "House on fire!" It names the type, not the place.
- A second toast when it is out, throttled to 4 real seconds, and "House burned down" when it falls (line 171).
- A bobbing icon (`render.js` `drawStatusIcons`, lines 1510 to 1512). Icons are not drawn below zoom 14. Minimum zoom is 10 (line 37), so a zoomed-out large map in a short window can hide the icon.
- An inspector line (`fire.js` status strings around lines 186 to 189; `ui.js` line 607 asks `fires.status` first).
- Sounds: `alarm` and `collapse` (`audio.js`).
- A menu toggle, "Fires," default on (`main.js` line 17). Turning it off calls `extinguishAll` (line 244). Help text says fires can be turned off (`ui.js` line 786).

Toasts live at most 2.6 seconds, and only three fit (`ui.js` lines 538 to 539). A milestone, a treasury warning, and a fire can push each other off the screen.

### What a fire already does to the town

These couplings are why a comedy event must not set `b.fire`:

- Happiness takes −40 while `b.fire > 0` (`sim.js` line 217). The rest of the formula, for scale: base 50, up to +20 park, +12 shop, +14 civic, +10 nature, +5 police, +4 fire cover, and down to −48 pollution, −25 joblessness, −24 crime, −12 traffic, −35 with no road (lines 214 to 217). Happiness eases 30% toward that target each 0.5 second tick (line 219). A one-shot write to `b.happy` is gone in a few seconds. A lasting dip has to be a term in that formula, or a modifier the formula reads every tick.
- A workplace on fire stops providing jobs and its workers step down (`sim.js` lines 175 and 233). A factory can empty in a few seconds of game time.
- Homes on fire still count their residents, but are much less happy, so occupancy slides.
- Crime is untouched by fires. Crime's only effect is home happiness. Patrol cars halve crime on arrival (`agents.js` `arrived`). That is question 5's system. Odd events should not quietly become a crime system by bumping `b.crime`.

Ruins (`BT.RUINS`, id 13) keep the burned building's type as `variant` so the footprint can be restored on load (`world.js` deserialize, and the comment at `serialize`). The inspector says to bulldoze them. That is a real loss of the building. Rob asked for temporary damage, and for ruins only when the ruin is the joke. The normal event should not call `destroy`.

### Vehicles, particles, roads, drawing

Cars, police, and fire engines are the only moving things (`agents.js`). Up to 240 civilian cars. Emergency vehicles ignore lane queues. `drawVehicle` (`sprites.js`, from line 1150) knows `car`, `police`, and `fire` only. Any other `kind` draws as a civilian car. A squirrel cannot be a new `kind` without a draw branch, or it will be a car.

`RoadRouter.find` (`agents.js` around line 163) adds at most +2 cost for traffic. The traffic map decays 10% per tick (`sim.js` line 163). A "blocked" road cannot be faked by stuffing the traffic map: cars will still take the tile if it is the short path, and the fake jam fades. A closure needs an explicit cost or skip in `find`, applied to civilian searches and not to engines, so a gag cannot trap a fire crew on the only route.

Roads are baked into cached ground tiles (`render.js` `drawRoads`, rebuilt when the map version, rotation, or zoom changes). Flipping `world.road` for a minute would force a ground redraw, change the network, and get copied into undo snapshots (`world.js` `snapshot`, line 163). A temporary closure should be a hatch drawn in the object pass (`tilePath` already exists) plus a router cost. It should not edit `world.road`.

Particles (`agents.js` `Particles`) are flame, soot, smoke, and dust. Cap 800, and smoke stops being added at 450 so fires keep room. `drawParticle` (`render.js` line 1474) draws flame as a sprite and everything else as a circle. An unknown kind is painted as smoke. A new speck (acorn, paper, confetti) needs its own branch, and an event should stay under a few dozen particles so it does not eat the fire budget.

Status icons, selection, and previews are drawn after the world (`render.js` line 333). That pass is where an event badge and a road hatch belong. Building sprites are cached per type, variant, zoom, night, and rotation. A "damaged" look should be a decal in that late pass, not a new tinted sprite, or the cache multiplies.

Trees are decoration values, drawn by `drawTreeCluster` (`sprites.js` line 1122). Burning trees clear the decoration and bump `world.version`. An event that deletes trees will fight undo and force a ground redraw. Shake them or puff particles over them instead.

The minimap is a small canvas in the corner (`index.html`, drawn from `ui.js`). It is the right place for a blip when the player is zoomed out. There is no "pan camera to incident" call in the fire code. `Renderer.centerOn` exists, but fires do not use it.

### Save, undo, and time

Saves store each building as `[type, x, y, variant, occ]` (`world.js` lines 187 to 191). `fire`, `burn`, `happy`, and `crime` are not saved. Autosave runs about every 20 seconds while the clock is moving (`main.js` lines 679 to 681). Reload clears an active fire. Ruins remain if the building has already fallen, because ruins are a building type. Happy and crime rebuild on the next sim steps; happy starts at 60 on `addBuilding` (`world.js` line 101).

Undo snapshots copy building objects and the map arrays (`world.js` line 163). `destroy` does not push an undo step. Undoing the last player action from before a collapse restores that older snapshot, which can bring the burned building back and erase the ruin. An event that edits `world` will get the same treatment: undo can rewind it or preserve it depending on whether the snapshot was taken before or after the event. Event state should live on an `Events` object, not on the map, so undo does not fight the joke.

Time: a month is 8 seconds at 1x, and 2 seconds at 4x. The day/night cycle is 240 seconds at 1x, about 30 game months, and it is cosmetic. An event keyed to the calendar will feel constant. An event keyed to the visual day will feel rare next to the budget. Fires scale with game time, so 4x means more fires. A comedy scene that also scales with game time becomes a blink at 4x, or a pile-up if several are allowed. See the pacing recommendation.

Sandbox money is unlimited. A lost-income event does nothing there. Budget mode can feel a cash hit, but the demo town in the overview was already netting far more than its costs, so a small cash gag will not read as danger. Happiness, traffic, and the picture are the effects that exist in both modes.

### Bugs and inconsistencies in this area

Rob asked for fixes too. These are the ones in the code this question touches.

1. Active fires do not survive a reload. `serialize` drops `fire` and `burn` (`world.js` line 191). Autosave makes that the on-disk state within about 20 seconds. Ruins persist, the fire in progress does not. Fix when convenient: store `fire` and `burn` on the building tuple, and ignore unknown trailing fields so old saves still load. Do not block the squirrel slice on this.

2. A fire is easy to miss. The toast names the type only (`fire.js` line 128), a second fire within 5 real seconds is silent (line 126), and the icon hides below zoom 14 (`render.js` line 1512). Same trap for any future event if it copies this exactly. The event toast should name a place ("by the north park"), and the minimap should mark it even when icons are hidden.

3. Setting `b.fire` as a generic "damaged" flag would empty workplaces, call engines, and apply −40 happiness. There is no damaged state. Add one only as an overlay, not by reusing `fire`.

4. A road jam is not a closure. Traffic cost caps at +2 and decays (`agents.js` line 163, `sim.js` line 163).

5. Undo can resurrect a building a fire already turned to ruins, if the last snapshot predates the collapse. Optional fix: have `destroy` push its own undo step, if he wants a collapse to be undoable on purpose. Events should not depend on that fix. They should not edit the map.

6. Player-facing spelling is mixed. The data-view tooltip says "Colour the map" (`ui.js` line 218). The apartments description says "flats" (`config.js` line 49). Help text is otherwise plain American. Sample lines below are American. He should decide whether new text follows the tooltip or the help page. This report does not rewrite the old strings.

7. `drawParticle` paints an unknown kind as smoke (`render.js` line 1474 and the style fallback). A new particle without a branch will look like factory smoke.

## What other games do, and what players like and dislike

Claims marked verified come from a page opened for this report. The rest are labeled. I could not open several fandom pages (they returned 403), so SimCity 4's UFO behavior and Two Point Hospital's exact emergency percentages are not stated as fact.

### SimCity: the toy, and the rebuild scenario

Verified, Wikipedia extract for *SimCity* (1989), opened via the Wikipedia API: the player may face floods, tornadoes, fires (often from air disasters or shipwrecks), earthquakes, and monster attacks. Monsters and tornadoes can also wreck trains by running into them.

Verified, Wikipedia extract for *SimCity 2000*: a scenario has a "monster" destroying Hollywood in 2001. The 1994 *Scenarios Vol. I: Great Disasters* pack includes a UFO attack, two nuclear meltdowns, two chemical spills, a large flood, a major hurricane, two firestorms, a volcano, an earthquake, a microwave-beam misfire, riots, and a typhoon. Wikipedia says these disasters generally destroy the city and require a rebuild to meet victory conditions. That is a scenario, not a gag in a sandbox the player is fond of. Tilebury should not copy the rebuild.

The same *SimCity 2000* extract is the best verified model for a news line that can be absurd without becoming a system. The newspaper mixes relevant stories (disasters, aging power plants, polls) with headlines that "have no purpose whatsoever," including "Bald Radio Found" and "Frog Convention," plus a humor column, "Miss Sim." Newer SimCity games replaced that paper with a news ticker. The useful split: some lines are the mechanic, some lines are only the joke, and the joke does not start the next event.

Verified, secondary guide only, not the manual: the Ludo.guide page "Section 2.5: The Disasters Menu" (opened December 17, 2026) says *SimCity 2000* has a disasters menu with Fire, Flood, Air Crash, Tornado, Earthquake, Monster, Hurricane, and Rioters, plus "No Disasters," which stops random disasters but still allows the player to trigger one. I could not open the manual or StrategyWiki (403) to confirm that menu against a primary source. Treat the eight names and the "off, but I can still push the button" pattern as a secondary claim. It matches the shape already in Tilebury's Fires toggle, plus a test button.

Verified, SimCity 2013 wiki page "Disasters" (simcity2013wiki.com, opened): disasters are not available at first. Secret achievements unlock them, and the player can then unleash them from a disasters menu. Sandbox mode can disable them. The page lists earthquake, tornado, meteor strike, UFO encounter, zombie attack, big lizard, and Outworlder 6 (the last from the Cities of Tomorrow expansion). It also lists minor disasters the player cannot trigger: nuclear meltdown and plague. The spectacle ones have a visible end, which is the part worth keeping, and a destructive path, which is the part to drop:

- UFO encounter: destroys a building, abducts Sims, or steals from storage. A visit also encourages level 3 tech industry. (That last coupling is a progression hook. Question 4 owns progression. Do not copy it.)
- Zombie attack: zombies roam at night, police try to control them, and they all perish at sunrise.
- Big lizard: marches toward the nearest garbage dump, destroys buildings on the way, sometimes starts fires, eats the garbage, and goes back underground.
- Outworlder 6: lands in a crater, walks to a power source, may cause blackouts, then leaves. If it cannot find power it leaks radiation on the way out.

I could not verify SimCity 4's UFO (abduct, laser, crater, smaller craft). The Wikipedia extract for *SimCity 4* does not describe it, and the fandom page returned 403. Not used below.

What this is worth to Tilebury: the monster and the UFO are fun in those games as something the player can summon and watch, with an exit. They are punitive when they delete the city. Tilebury's version of the lizard is a creature that crosses, scuffs, and leaves. The version that eats buildings is the joke only if he later asks for one ruin on purpose.

### Cities: Skylines: warnings, a probability dial, and cascades

Verified, Wikipedia *Cities: Skylines* downloadable-content section, opened via the API: the Natural Disasters expansion released November 29, 2016, adds natural disasters and disaster response and recovery services. A free update alongside it added a scenario editor and in-game radio.

Verified, Cities: Skylines Wiki "Disasters," opened via the Internet Archive snapshot of November 30, 2024 (the live wiki did not return article text): disasters can be scenario triggers, random, or placed by the player. The player places them from a Disasters tab, with an intensity slider where one exists, a crosshair, and a cooldown that differs by disaster. The page documents tornado, earthquake, sinkhole, thunderstorm, forest fire, collapse, spreading fire, tsunami, and meteor. One disaster can cause another: the page's example is a meteor hitting water and raising a tsunami.

Warnings are buildings, not a toast. Weather radar covers the whole city for storms and tornadoes. Earthquake sensors have a range and warn for quakes and sinkholes. A deep space radar warns for meteors and shows an approximate impact. Warning time depends on the emergency-services budget. Forest-fire news does not fire until citizens can see the fire, "by which point it is dangerously close." Spreading fire can be disabled in options, but the page says that option turns off if random disasters are on, if random-disaster probability is above zero, or in a scenario.

The tsunami entry is the loop to avoid. Flooding can collapse buildings, block roads, and cut healthcare, fire, police, garbage, power, and water, which then causes more failure. Tilebury has no power or water yet (question 1). A puddle that slows three tiles and then drains does not need that chain.

Verified, Eurogamer, August 18, 2016, "Natural Disasters are coming to Cities Skylines in a new expansion" (opened): the writer calls it "a bit odd to be celebrating natural disasters" and says the community had wanted them. That is an announcement, not a post-release verdict. I did not open a review or a player survey that says whether people later found the random setting annoying or toothless. Not claimed.

What to take: a toggle (Tilebury already has one for fires), a button to start the scene so he does not wait for a roll, a warning that names the place, and no cascade. What not to take: intensity sliders, sensor buildings, shelters, and destruction of pipes and roads as the default.

### Two Point Hospital: the joke is on screen, the penalty is reputation

Verified, Wikipedia extract for *Two Point Hospital*: the game cures fictitious, comical ailments. Developers treated humor as important because real hospitals are unpleasant. Illnesses include "Light-Headedness" (a light bulb for a head), "Pandemic" (a pan on the head), "Mock Star," and "Animal Magnetism." From time to time a group arrives with one disease. Epidemics give the player a limited number of vaccines. Immunizing everyone is rewarded. Otherwise reputation is tarnished. Reputation affects whether new patients come. Patients who die can become ghosts. Janitors with a skill remove them. Critics praised the humor and criticized repetitiveness.

I could not open the fandom Emergencies page (403). Search snippets described timed VIP groups, rewards in cash and kudosh, and a reputation hit if fewer than half are cured. Those details are unverified and are not used as fact.

The structure that matters: the gag is visible on the person, the player can respond, failure is a dent to reputation rather than a demolished hospital, and the same joke repeated forever is what critics got tired of. Tilebury's equivalent of reputation is local happiness, already on screen in the HUD and the Happiness data view. A catalog of 26 events that all look like "dust on a roof" would hit the repetition complaint. The catalog below is split by what moves on the map so he can pick different pictures, not 26 names for one picture.

The pun style ("Pandemic," a pan on the head) is not the voice to copy. His content rules prefer harsh, consonant-heavy lines over round, open-vowel jokes. Sample lines below stay dry and short, closer to "House on fire!" than to a pun.

### Tropico: factions and a missing downside

Verified, Wikipedia extract for *Tropico 6*: the player appeases citizens and factions with opposed demands. Neglect brings penalties. Support keeps the player in office. A designer quoted on the page says citizens are simulated and government actions can cut productivity or lead to a revolt. The campaign's last mission has El Presidente destroy a British aristocrat's weather-control machine. That is a scripted mission, not a sandbox roll. I did not open a Tropico disaster list (the fandom page was not fetched). Hurricane, drought, and similar disasters are not described here.

Reception on that page, which is the player-facing evidence I could verify: Shacknews praised the comedy. PC Gamer wrote, of raids, "If there's a downside to raids, it's that there's no major downside," and said foreign powers do not really answer piracy in a game that pokes at international relations. Push Square called unclear objectives a source of frustration.

Two opposite complaints, both verified for that game: a system that threatens and then does not bite, and a goal the player cannot read. Tilebury's events should bite lightly and visibly (a blocked tile he can see, a number on the inspector) and should not pretend to be a political crisis. A toast that says the treasury is ruined, while Sandbox money is infinite, is the "no major downside" problem. Say what actually changed.

### Frostpunk: the meter that ends the game

Verified, Wikipedia extract for *Frostpunk*: hope and discontent move with decisions. If hope stays too low, or discontent stays too high, for long enough, the city revolts and the game ends. Laws, shortages, and story events feed those meters. Individual prompts ask the player to choose (a hurt child reprimanded or given a day off, in the extract's example). The generator can explode if overloaded. Critics praised the crisis management and the ethical choices, and criticized replay value.

That is the loop his rule names, in a game built to be that loop. A comedy event in Tilebury must not raise the chance of the next event, must not feed a town-wide meter that ends the game, and must not open a modal whose wrong answer starts another modal. One scene, a timer, an end. Frostpunk's choices are the game. Tilebury's choices are where to put the road and the factory. An event card that pauses the map would compete with that, and it is the pattern to avoid first.

### What I am treating as the design lesson

From the pages above, not from a general "players hate disasters" claim (I did not verify that claim):

- A summoned spectacle with a clear exit is a different toy from a random punishment. SimCity's menu and Skylines' Disasters tab both let the player start the thing. Tilebury's first slice should too.
- A warning that arrives late, or a toast that does not say where, fails the way Skylines' forest-fire announcement fails: the player learns when it is already on top of them, and still may not see which block.
- Cascades (meteor to tsunami, flood to dead services, hope to revolt) are the unpredictable loop. One event must not start another, and must not change the odds of the next.
- Flavor text with no mechanic is already a known pleasure (*SimCity 2000*'s useless headlines). It is not a substitute for a picture on the map. He asked for things he can see.
- Repetition of one gag is a recorded complaint (Two Point Hospital). Range of pictures matters more than range of names.
- A threat that does not change a number he can see is also a recorded complaint (Tropico 6 raids). Say the real effect, and keep it small.

## Options

Four directions, plus a stop. They differ in what he does, not in adjective. The catalog after them is shared material. He judges which names are worth a picture. I am not ranking them by how funny they are.

Shared limits, whichever direction he plays: American English in new lines; fictional papers, teams, and products; no real people's names; no em dashes. Existing UI spelling stays as it is until he decides (see bug 6).

### A. One visible scene at a time, while he builds

What he sees: now and then the town does one absurd thing he can point at. Squirrels on a road, geese on a bridge, a rock in a park, cones with no crew. A toast names the place. A mark sits on the minimap. The inspector, if he clicks the building, says what is wrong and that it will pass. Then it ends, on a timer, even if he does nothing.

What he does: mostly keep building. Optional click to shoo, hose, or wave the thing off, which shortens the scene. Ignoring it is a complete strategy. No new building is required. No modal. The clock does not pause.

Decisions it creates: almost none in the first slice, on purpose. The decision is whether the picture is worth having in the town he is already playing. Later, if he likes it, the only ongoing decision is the toggle, plus the occasional click. That is a small decision. It is not a new layer of mayor policy. If a test shows he is bored because he cannot choose, that is a failed test of this direction, and direction B or D is the rethink, not a longer timer.

How it plugs in: a new `js/events.js`, loaded after `fire.js` in `index.html` (fire is line 67). `Game` constructs it next to `this.fires`, resets it where fires reset, and calls `events.update(dt, gameDt)` beside `fires.update` (`main.js` line 675). The happiness formula (`sim.js` line 214) adds `events.happyMod(b)`, a number from about −8 to +8, only while the scene is up. `ui.js` line 507 gains a toggle, "Odd events," and `setSetting` (`main.js` line 244) calls `events.clearAll()` when it goes off, the same shape as `extinguishAll`. Inspector note at `ui.js` line 607, after the fire line, so a real fire still wins the sentence. Drawing: critters blitted in the same depth loop as cars (`render.js` lines 1465 to 1466), a hatch via `tilePath`, a decal in the status-icon pass (line 1510). Router: `RoadRouter.find` (`agents.js` line 163) takes an optional civilian penalty for marked tiles. Engines and patrols ignore it, so a gag cannot trap the only fire crew.

Build size: the machinery that can host the catalog is medium. One scene on a button is small (see the first slice). All 26 with unique art is large. Do not build the catalog as a batch.

Risks: clutter if two scenes overlap (cap at one). Punishment if a block cuts the only path (do not block a tile whose removal would split a road network; slow it instead). Performance is not the risk at 12 critters next to a 240-car cap. Save compatibility is fine if no new fields are written. The real risk is unreadability at overview zoom, which the fire icon already has.

Smallest playable version: the squirrel button in the recommendation. Not this whole direction.

### B. He summons the gag, the way SimCity's disasters menu does

What he sees: the same pictures as A. They do not start by themselves. A menu item, "Stir up trouble," lists three scenes. He picks one, aims it with a click on the map, and watches. Random rolls stay off until he asks for them.

What he does: he chooses the joke, the place, and the moment. That is the decision A does not have. It matches the verified SimCity and Skylines pattern of a button that still works when random disasters are off. It also matches "something wild he gets to do," which a timer he has to wait for does not test.

How it plugs in: the same `Events` object. `start(id, x, y)` instead of a roll in `update`. The menu item sits in `buildMenu` (`ui.js`, the list that already has New city, Save, Screenshot, How to play), not in the build bar, so it does not collide with question 3's menu work. A cooldown of about 45 real seconds after a scene ends, so he cannot stack them. No intensity slider in the first version. Skylines has one. Tilebury does not need it to test the picture.

Build size: small, if only one scene is wired. The menu is a few buttons.

Risks: it can feel like a cheat, or like a toy that is not part of the town. If he only uses it once and goes back to roads, the feature is a novelty, not a system. That is a useful result, not a failure to patch. Sandbox already has unlimited money, so a "toy" reading is plausible. The other risk is aim: a click that starts squirrels on the tile under the cursor must refuse water and the map edge, and say so in a toast, using the existing `bad` toast style.

Smallest playable version: one menu row, "Release the squirrels," no aim yet (it picks a park with a road, or the map center if there is no park). Aiming is the second hour, not the first.

### C. News only

What he sees: lines under the date, or in the menu, in the dry voice of the toasts. The map does not change, or it changes by a number only (a one-month income blip in Budget mode, a happiness tick he might not notice).

What he does: he reads. He does not chase, click, or reroute.

How it plugs in: `ui.toast` plus a list of the last 12 strings on the menu. No `events.js` drawing. A few hours, mostly writing.

Build size: small. Smaller than B.

Risks: this tests the sentences, not the fantasy he described ("on the map," "squirrel invasions"). *SimCity 2000*'s useless headlines are a verified pleasure, and also a verified non-mechanic. If the lines are the part he likes and the sprites are clutter, this is the right cut. He can judge the lines in the catalog now, without a build. I would not spend the first playable hour on a ticker alone, because a tame version tests the machinery, not the scene.

Smallest playable version: he reads the sample lines in this report. No code.

### D. A card with two or three responses

What he sees: the game pauses, a dialog offers choices ("Shoo them," "Leave them," "Pay them off"), and a stated result follows. Tropico and Frostpunk work this way. Tilebury's only dialogs today are welcome, help, and new city.

What he does: he picks a policy, then goes back to the map. The decision is real if the results differ and he can see them. It is not real if every pick is a toast and the same happiness dip.

How it plugs in: `openModal` in `ui.js`, a new dialog kind, and `modalOpen` already freezes the sim (`main.js` `update` sets speed to 0 while a modal is open). That part is free. The map picture still has to be built, or the card is direction C with buttons.

Build size: medium, because the card, the pause, and the need to state consequences pull in writing and UI that A and B do not need.

Risks: this is the closest shape to the unpredictable loop he does not want, if a result can start another card, or if the "wrong" pick lowers happiness which raises the chance of the next card. Even a single card pulls his eyes off the map, which is the opposite of a squirrel he can see. Unclear consequences are a verified frustration (Tropico 6, Push Square, on that game's objectives, not on this design). I would not build this first. If A and B feel passive after he has played them, a single non-chaining card is the rethink, with the results written on the card before he clicks.

Smallest playable version: one card, three lines, no map art, played in chat. Not worth a build until the squirrel scene has been seen.

### Step back

Do not add an event system. Play the squirrel button. If the sprites do not read as squirrels, or he does not want a second one, stop. Do not tune rates, add a log, or write the other 25 into code. A failed scene sends the work back to the picture, not to a framework.

### Catalog

Twenty-six numbered scenes, plus four short good-news extras after them. Each numbered scene says what is on the map, how long it lasts, what it damages, what he can do, and two or three lines in the town's voice. Lines are original, written for this report. Durations are unpaused real time, so 4x does not turn a scene into a blink. Damage is light. "Block" means a civilian routing penalty and a hatch, not a deleted road. "Dip" means a happiness term of about −6 to −8 on homes in the stated radius, held only while the scene lasts. "Bump" is the same size, positive. No ruins unless the line says so, and none of these use ruins.

Tags: nuisance, good, light disaster. Good scenes matter because a system that only taxes the town will feel like a finer fire. He can throw out any name.

A local dip or bump will not move the town-average happiness in the HUD once the city is large. The overview's demo town was already past 5,000 residents. Judge a local change on the inspector and the Happiness data view, not on that average.

Bounds for every scene, so they stay readable: at most 12 critters, 4 marked tiles, 40 particles, one decal. Never the only path in a road network (slow those tiles instead of penalizing them hard). Never set `b.fire`. Never edit `world.road`, terrain, or decorations. Never start another scene. Never change the odds of the next scene. In Sandbox, cash lines do not move money; the toast says so. In Budget mode, any cash hit is capped at the smaller of $250 and 15% of last month's income, and the first slice has no cash hit at all.

#### Creatures on the roads or the roof

**1. Squirrel invasion** (nuisance). His example.
Sees: 8 to 12 small sprites run the roads beside one park, or the densest clump of trees if there is no park. Acorn specks (dust-sized, not smoke) over the park and one nearby shop or house. Three or four road tiles hatch as blocked. Trees stay. No fire icon.
Lasts: 50 to 70 seconds.
Damage: those tiles cost extra for new civilian trips. Homes within 6 tiles take a dip. Shops do not lose jobs. If a tower is in the radius, it takes the same percent dip as a house, which can move more residents. That matches how pollution already scales. Call it out when he plays, and cap occupancy loss if the tower slide feels mean.
Response: click a squirrel to shoo it. Each click removes one sprite and 8 seconds. Ignoring them works. Police do not need a new order.
Lines:
- "Squirrels hold the roads by the north park. Cars sit. The squirrels do not."
- "Acorns on the shop roof. Shoppers turned back. The squirrels look fed."
- "The squirrels left. They took the bird feed and a strip of pride."

**2. Goose occupation** (nuisance).
Sees: 4 to 6 geese stand on one bridge or one coastal road tile and the tile beside it. They do not pathfind across town. Cars that are already on the tile drive through slowly (the slice does not queue them; see the recommendation). New trips prefer another bridge.
Lasts: 40 to 60 seconds.
Damage: two tiles marked. Dip on homes within 5 tiles, from the noise, not from injury. If that road is the only link in the network, the tiles slow traffic instead of taking the hard penalty.
Response: click the lead goose. It takes the flock. Or wait.
Lines:
- "Geese have shut the east bridge. Traffic stacks. The geese hiss at the cars."
- "A goose stands in the lane and will not move. Honks did nothing."
- "The geese left for the water. The bridge is open. The cars still look braced."

**3. Raccoon night shift** (nuisance).
Sees: if day/night is on and it is night, 5 raccoons at one shop or the mall, with trash specks. If day/night is off, do not run this one. Bins are particles, not a new building.
Lasts: until dawn, or 45 seconds, whichever is sooner. Dawn on the 240-second cycle can be far away, so the cap matters.
Damage: that shop's inspector says trade is off. A small income cut for one month in Budget mode only, capped. Homes next door take a dip from the mess, not from crime. Do not raise `b.crime`. That coupling belongs to question 5.
Response: click to clang a lid. They leave early. Bulldoze is the wrong tool and should not be hinted.
Lines:
- "Raccoons cracked the shop bins. Stock is short. The raccoons are not."
- "Night shift at the mall: six raccoons, no clerk, bins on their side."
- "Dawn. The raccoons clocked out. The shops smell like a dare."

**4. Goat on the roof** (nuisance).
Sees: one goat sprite planted on the town hall, or on a shop if there is no town hall. It does not walk. A status badge, same size as the fire icon, so it reads at the zoom where buildings read.
Lasts: 40 seconds.
Damage: civic influence is not removed (that would be a hidden system change). Homes within 8 tiles take a dip. The building still works. Workers stay.
Response: click the goat. It hops down and the scene ends. Waiting also works.
Lines:
- "A goat is on the town hall roof. It will not come down for speeches."
- "The goat has eaten the banner. Civic pride is dented. The goat is not."
- "The goat left. It took the flowers. The roof is clear."

**5. Crab march** (nuisance). Coast and island maps only. Skip on a dry map.
Sees: a line of 8 crabs crosses from a water tile onto one coast road, then back. They use a short path, not the car lane rules.
Lasts: 35 seconds.
Damage: one or two tiles marked. No building damage. A dip only if homes front that road.
Response: none required. Clicking scatters them.
Lines:
- "Crabs crossed the coast road. Cars yield. The crabs do not."
- "A crab column holds the shore lane. Trade waits. Claws do not."
- "The crabs went back to the water. The road is no longer theirs."

**6. Pigeon court** (nuisance).
Sees: a knot of bird particles and 6 small sprites on the town hall steps, or the stadium gate if he has one and no town hall. They do not block the road network. The building's door reads as shut: a decal, not a removed road.
Lasts: 40 seconds.
Damage: that civic building is skipped as a "fun" trip target while the scene lasts (`sim.js` already groups parks and civic as fun trips, around the trip-building loop). Homes in its civic radius take a small dip, smaller than losing the building. Staff stay at work.
Response: click to clap them off. They leave in a particle burst.
Lines:
- "Pigeons have the town hall steps. No one gets in. The pigeons vote no."
- "A gray court sits on the dome. Civic cheer is down. The birds stay."
- "The pigeons lifted off. The steps are foul. The town is quieter."

**7. Cat on the steps** (good).
Sees: one cat sprite at the town hall or a park. People-particles are unnecessary. A few hearts would be cheesy. Use nothing but the cat and a small dust sit.
Lasts: 30 seconds.
Damage: none. Homes within 8 tiles take a bump of about +6. Read it on a nearby house's inspector, or on the Happiness data view. The town average will barely move.
Response: click to pet. It ends with the same bump, sooner. No cash.
Lines:
- "A cat has the town hall steps. People stopped to look. Happiness ticked up."
- "The cat accepts no petitions. Residents seem fine with that."
- "The cat left. The steps are warm. The town misses the tyrant."

**8. Bees at the mall** (nuisance). Needs a mall or a shop.
Sees: a tight particle swarm at the doors, tinted so it is not factory smoke (new particle branch, or the flame sprite at low alpha, which is a risk: it can read as fire). Prefer a distinct speck. No fire icon, no engine, and the toast says it is not a fire.
Lasts: 40 seconds.
Damage: that shop or mall does not count as a shop trip target for the duration. Jobs stay filled, so it is not a strike. Homes within 6 tiles take a small dip.
Response: wait. Clicking swats nothing and the toast says "Do not swat." That click is flavor, not a tool.
Lines:
- "Bees hold the mall doors. Shoppers fled. The bees did not sting. They might."
- "A hum over the mall. Trade is down. Do not swat."
- "The bees left for the park. The mall is open. Staff still flinch."

#### Weather and the ground, played small

**9. Hard hail** (light disaster).
Sees: a short burst of specks across one block, dust puffs on two or three roofs, a dent decal on one shop awning. No flames.
Lasts: 20 seconds of falling, decal fades over the next 30.
Damage: cars on those tiles slow. No ruins, no injuries, no job loss. A dip of −4, gone with the decal.
Response: none. Going indoors is not a verb the game has.
Lines:
- "Hard hail on the roofs. Dents, no fires, no ruins. Cars crawled."
- "The hail stopped. Roofs look chewed. No one is hurt."
- "Ice on the shops. Awnings sag. It will pass."

**10. Soft asphalt** (light disaster).
Sees: a heat shimmer is hard in this renderer. Use a wavy overlay on 4 straight road tiles, and extra factory smoke if a staffed factory is in view (the smoke loop already emits when `occ > 0`). Do not add a new sky system for the slice.
Lasts: 40 seconds.
Damage: those tiles cost a little more, so traffic bends. No closure. Homes on those tiles take the existing traffic penalty if cars bunch, plus a −4 heat dip. Factories keep working.
Response: none.
Lines:
- "The asphalt softened. Cars creep. Factories still smoke."
- "Heat sits on the roads. Traffic drags. It breaks at dusk."
- "The roads hardened. The day cost a crawl, not a collapse."

**11. Fog bank** (light disaster).
Sees: a wide, low-alpha disc drawn in the late pass over a 6-tile patch. Not a terrain change. Street lights, if it is night, still draw.
Lasts: 30 seconds.
Damage: cars spawned during the fog prefer routes around the patch (small extra cost). No crashes. The sim does not have crashes. Do not add them for this. A −3 dip only on homes inside the patch.
Response: none. The toast is the warning. It should fire at the start, not when the fog is already gone.
Lines:
- "Fog on the west roads. Cars guess. It lifts."
- "A bank of fog. Junctions crawl. No crash, just doubt."
- "The fog burned off. The roads were there the whole time."

**12. A puddle, not a flood** (light disaster).
Sees: two or three low road tiles get a flat blue sheen in the late pass. Water terrain does not change. Bridges do not break.
Lasts: 45 seconds, then it drains.
Damage: slow, not blocked. If the tiles are the only path, the penalty is tiny so jobs still connect. No service collapse, no pollution left behind. That is the Skylines tsunami failure, scaled down until it is a joke about scale.
Response: none. Bulldozing the road would be the player punishing himself. Do not suggest it.
Lines:
- "A puddle took the low road. Cars creep through it. It is a puddle."
- "Water on three tiles. Not a flood. The town may stop writing ballads."
- "The puddle drained. The road is wet and ordinary."

**13. A polite quake** (light disaster).
Sees: buildings in one 8-tile radius bob for a few seconds (a draw offset, not a terrain edit). Dust bursts. One crack decal on a single house or shop. No collapse, no fire, no ruined road.
Lasts: 8 seconds of shake, 25 seconds of decal.
Damage: −4 dip in that radius for the decal's life. Nothing structural. The joke is the size. If he wants a quake that breaks things, that is a different feature, and it should stay off until the polite one has been seen.
Response: none.
Lines:
- "A small shake. Dust, a crack, no collapse. The town felt brave."
- "The ground shrugged. Buildings stood. One shop lost a sign."
- "The quake is over. It was rude, not ruinous."

**14. Lawn meteor** (good, and the light disaster).
Sees: a dust burst in one park, then a rock. Prefer a particle and a decal, not a new `deco` value, so undo and the ground cache stay out of it. If a later slice uses `drawRocks`, that is a world edit and needs an undo boundary. Not for the first build.
Lasts: the burst is 3 seconds. The rock decal lasts 60 seconds. Visitors are the existing fun trips, steered toward that park for 30 seconds.
Damage: none. Homes within 8 tiles take a bump. The inspector on the park says the stone does nothing.
Response: click the rock for a closer toast. It does not pick up.
Lines:
- "A rock fell in the park. It is a rock. The town is thrilled."
- "Impact in the north park: dust, a stone, no crater worth the name."
- "Visitors came for the stone. Homes nearby are happier. The stone does nothing."

**15. Locust pass** (nuisance).
Sees: specks over tree tiles in one clump, for a short pass. Trees are not deleted. Nature happiness already comes from trees within 2 tiles (`computeNature`). Do not zero the decorations or that bonus collapses and the ground redraws.
Lasts: 25 seconds.
Damage: homes that were getting the nature bonus from those trees take a −6 dip for the pass, as if the view is spoiled. Trees remain. No crop system exists, so do not invent lost harvest.
Response: none.
Lines:
- "Locusts crossed the north trees. The trees still stand. The view does not."
- "A gray pass over the canopy. Homes nearby like it less, for a minute."
- "The locusts moved on. The trees were not the meal."

#### Civic nonsense

**16. Parade that will not end** (nuisance, with a bump).
Sees: 6 cars in one color, spawned as a separate list, not counted against the 240 civilian cap, crawling a loop of 8 to 12 road tiles. They are emergency-style for lanes so they do not deadlock the junction code, and they do not use sirens. A fire-engine sprite would be the wrong joke. Use ordinary car art in one color first. A band sprite can wait.
Lasts: 50 seconds.
Damage: that loop is slower for other cars. Homes along it take a +6 bump and the traffic penalty if the road jams. Net effect should be small. If the jam's −12 eats the bump, shorten the loop. Check that when he plays.
Response: click the lead car to disperse them. Waiting works.
Lines:
- "A parade has the main street and will not end. Cheer is up. Traffic is not."
- "Horns, one lane, no schedule. Homes along it like the noise. Cars do not."
- "The parade turned off. The street is clear. Someone is still clapping."

**17. Factory stoppage** (nuisance).
Sees: one staffed factory stops emitting smoke for the duration. Workers are drawn as a few standing sprites in the yard, not by zeroing `occ`. Zeroing `occ` would cut jobs, cut income, stop smoke as a side effect, and get saved if a save happened to store `occ`. Do not do that.
Lasts: 40 seconds.
Damage: none to jobs or income. Smoke stops and the yard sprites are the bite. Do not copy the fire rule that drops a workplace's job target to zero (`sim.js` lines 233 to 234). That steps occupancy down by about 10% of jobs each tick, so a factory would empty in a few seconds, cut the HUD job count, and move income. That is a fire, not a stoppage. A −6 dip on homes within 6 tiles is enough if the picture needs a number.
Response: click the yard to send them back early. No negotiation card.
Lines:
- "The factory stopped. Smoke is out. Workers stand in the yard. It will not last."
- "No goods this stretch. The picket is small. The chimney is cold."
- "The stoppage broke. Smoke is back. Boredom ended it, not a deal."

**18. Stain on the glass** (nuisance).
Sees: a blot decal on one office tower, or a shop if there is no office. The inspector names it.
Lasts: 50 seconds, or until clicked.
Damage: −6 on homes within 6 tiles, from talk, not from structural damage. The office keeps its workers.
Response: click to hose it. The decal goes. The dip ends. If he waits, both end together. No fine.
Lines:
- "A stain spread on the office glass. The town is talking. The stain is not explained."
- "Hose it, or wait. It fades. The talk lasts about as long as the mark."
- "The stain is gone. The rumor is thinner. Happiness is still a bit sour."

**19. Sheet on the statue** (nuisance).
Sees: the town hall's dome or steps get a pale decal. No second building.
Lasts: 45 seconds.
Damage: the town hall still stamps civic influence. Homes in that radius take a −6 dip so the argument is visible in the Happiness view. Do not zero civic influence. That would be a hidden nerf of a $5,000 building.
Response: click to pull the sheet. The dip ends.
Lines:
- "The town hall statue is under a sheet. No one agrees what it was."
- "Civic cheer dipped. The sheet stays until someone pulls it, or until the timer does."
- "The sheet came off. The statue is the same statue. The argument is not."

**20. Lights at the stadium** (good). Hook only. Question 7 owns what the stadium is for.
Sees: if a stadium exists, its floodlights flash (a tint in the late pass, not a new model) and civilian trips toward "fun" prefer it for one burst, using the existing trip pools. Extra cars are the current spawner, not a new parade. If there is no stadium, this scene does not run.
Lasts: 40 seconds.
Damage: traffic near the gates rises, so nearby homes can take the traffic penalty. A +8 bump inside the civic radius should beat that for homes a street or two away. If it does not, the scene is a traffic bug with lights. Watch the Happiness view when he plays.
Response: none. He already built the stadium. This does not add a match calendar. If question 7 adds one, this scene should call that, not keep a second schedule.
Lines:
- "Lights on at the stadium. Cars headed for the gates. Homes in range are louder and happier."
- "A match, or something like one. Traffic at the gates. It ends."
- "The lights went dark. The street is sticky. The bump fades with the noise."

**21. Lost blimp** (good).
Sees: one sprite crosses the sky in a straight line, drawn after buildings, with a soft shadow on the ground. It does not follow roads. It does not land. No new vehicle kind in the car list.
Lasts: 25 seconds, the time to cross the view, not the whole map. If he is zoomed out, it crosses the town. If he is zoomed in, he may only see the shadow. The toast still fires. A minimap blip tracks it.
Damage: none. A +4 bump on homes the shadow crosses, so there is a number, not only a flyby. If the bump is invisible, drop it and keep the picture. Do not add a crash.
Response: none.
Lines:
- "A blimp crossed the town. It dropped nothing. People looked up."
- "Shadow, then gone. No damage. A few homes are oddly pleased."
- "The blimp left the map. It did not land. It did not need to."

#### Roads and services, without a new utility

**22. Cone bloom** (nuisance).
Sees: cone marks on three road tiles that are not a junction and not the only path. No workers. The absence is the joke.
Lasts: 40 seconds.
Damage: civilian routes avoid them if a parallel street exists. Otherwise they slow. No cash to clear them. Paying to clear a fake work site is a toll, and a toll is a different design.
Response: click a cone to pick it up. Each click clears one tile.
Lines:
- "Cones appeared on three tiles. No crew. Cars go around."
- "A work site with no work. The cones leave on their own."
- "Cones gone. The road was fine. The detour was the event."

**23. Hot-tub pothole** (good and nuisance).
Sees: one road tile with a round decal and a wisp of steam (one smoke particle, anchored to the tile, not to a factory).
Lasts: 40 seconds.
Damage: cars avoid it if they can. Homes on the four adjacent tiles take a +6 bump. The rest of the street takes nothing. If the avoid-path jams a neighbor, the traffic penalty can cancel the bump. Keep it to one tile so that is unlikely.
Response: click to "close" it. The bump ends with the click. Waiting keeps the bump for the full time.
Lines:
- "A pothole filled and steamed. Cars avoid it. The nearest homes seem pleased."
- "Not a collapse. A puddle with ambitions. Traffic bends. Mood ticks up next door."
- "The pothole cooled. The detour ends. Someone will miss it."

**24. Window flicker** (light disaster, and a hook for question 1).
Sees: at night, lit windows on one block blink for a few seconds. The art already has night windows. This is a flash flag in the building draw, or a late-pass overlay if the sprite cache cannot blink without a new cache key. Prefer the overlay. If day/night is off, skip this scene. There is no power grid to cut. Do not invent an outage.
Lasts: 12 seconds.
Damage: none. The toast says it was a blink, not a blackout. When question 1 adds power, this same scene can become a one-cycle outage. Not before.
Response: none. Building a plant does nothing today, so do not tell him to.
Lines:
- "Lights blinked across the west blocks. No outage worth a crew. Windows stuttered, then held."
- "A flicker, not a blackout. Night traffic did not stop."
- "The lights steadied. Tonight it was a blink."

**25. Figure on the bridge** (nuisance).
Sees: one tall sprite on a bridge that has another route around it. If every bridge is a cut-vertex of the network, do not run this scene. The figure does not have a name, a faction, or a demand menu.
Lasts: 30 seconds.
Damage: that bridge tile is expensive for civilian routing, so cars take the other bridge. No fee in the first version. A fee is a toll, and a toll on the only bridge is a trap. Budget-mode cash can be a later experiment, capped, and only if he liked the picture.
Response: click to wave it off. Waiting works. Do not open a pay dialog.
Lines:
- "Something sits on the east bridge. Cars take the other span."
- "It takes a click, or a minute. It does not take the only road."
- "The bridge is clear. The figure left no name."

**26. False grill** (nuisance, and a fire-shaped joke).
Sees: soot and a little flame-colored particle on one factory, with no fire icon and no engine. `b.fire` stays 0. The inspector says it is a grill. This one is risky: if it reads as a broken fire alarm, it fails. The toast has to be immediate and plain.
Lasts: 20 seconds.
Damage: none. No happiness dip. The test is whether he trusts the fire system afterward. If he does not, cut this scene. It is the one most likely to be annoying rather than light.
Response: none. Do not send him to build another fire station.
Lines:
- "Smoke at the factory. It is a grill. Engines were not called."
- "The alarm did not sound. The smoke is meat. It clears."
- "Grill out. The chimney is the real one again."

#### Good news that is not a creature

These can replace a nuisance roll, not stack on one. Suggested mix, if random rolls are turned on later: about one good scene in three. Not a moral balance. A system of only dents will feel like a second fire.

**Garden ribbon.** A park gets a small decal and homes within 6 tiles take +6 for 40 seconds. Lines: "The north park won a grim little prize. Homes nearby are pleased. The plaque is small." "Judges came, scowled, and still gave the park the ribbon." "The ribbon fades. The mood bump fades with it."

**A hard review.** Budget mode only, and only if there is at least one shop. One month of income rises by the capped amount, from slightly higher shop takings, not from a gift. Sandbox: the toast fires and money does not move, and the toast says that. Lines: "A hard little paper called the shops adequate. Trade ticked up for a month." "Not praise. A refusal to condemn. The shops will take it." "The notice expired. Income is back to ordinary."

**Quiet stretch.** For 30 seconds the civilian spawn rate drops (the mood multiplier in `spawnCivilians` is the hook). Homes on jammed roads get a rest from the traffic term, which is the existing system doing the work. Lines: "The roads went thin for a minute. No one knows why. Homes on the jammed streets got a rest." "Rush hour failed to show. It will be back." "Traffic returned. The quiet was a glitch, not a policy."

**Found purse.** Budget mode, early town only (under 200 residents), $50, once per city, so it cannot become a salary. Sandbox skips it. Lines: "A purse turned up at the town hall. Fifty dollars, no owner. The treasury is not saved." "The clerk is smug. The books moved by fifty." Skip this if $50 feels like a cheat rather than a joke. It is the weakest of the good scenes.

#### Scenes I would not build

A city-eating lizard, a UFO that deletes a block, a tsunami, a volcano, a meltdown, a plague, a riot that burns buildings, and any event that leaves ruins as the normal result. Those are the punitive disasters the other games already did. A single ruin as a punchline ("the goat ate the park shed, and the shed is now ruins") is a later joke, only if he asks, and only on a 1x1 park prop, never on a house or a station.

A second crime wave, a power blackout, a garbage strike, and a stadium season are hooks for questions 1, 5, and 7. They are named above only where the picture can exist before those systems do.

## Recommendation

Build direction B's trigger first, on direction A's machinery, and only for the squirrel scene. Random rolls, the log, and the rest of the catalog wait until he has played that scene and wants more. Direction D waits until he has played and still feels passive. Direction C is already in this report as the sample lines. He can reject the voice without a build.

The riskiest untested assumption is that a few moving sprites on the isometric roads read as squirrels, and as a scene, at the zoom he actually uses. The close-up screens show cars and trees clearly. The overview shrinks them to specks. This round tests that picture, not a framework. The cheapest test is the button below, playable in a short session the same day it is built. Drop it if he cannot tell what happened without the toast, or if he can tell and does not want a second scene. Do not respond to a failed scene by adding more event types.

### The first slice, within hours

One menu row: "Release the squirrels." It does not roll, aim, or wait for a park to "qualify" beyond "there is a road."

What it does:

1. Pick a park that touches a road, or any road tile near trees. If the map has no road, toast "Lay a road first" and stop.
2. Toast: "Squirrels hold the roads by the park. Cars sit. The squirrels do not." If there are two parks, name the rough side (north, east, south, west of the camera center), not a tile coordinate.
3. Spawn 8 squirrel sprites on the road tiles around that park. They follow a short loop from `RoadRouter.find`, stored once. They are not cars: they do not take lane cells, do not count toward the 240 cap, and do not use sirens.
4. Mark up to 4 of those tiles. Draw a hatch in the late pass. For new civilian trips, add a routing penalty on those tiles inside `RoadRouter.find`. Fire engines and police ignore the penalty. Do not edit `world.road`. Do not split a network: if the penalty would apply to a tile that is the only link, skip the penalty and keep the sprites.
5. Homes within 6 tiles get −8 happiness while the scene lasts, as a term read by the formula at `sim.js` line 214, not a write to `b.happy`.
6. Clicking a squirrel removes it. At 0 squirrels, or after 60 real seconds, end the scene, clear the hatch and the dip, and toast: "The squirrels left. They took the bird feed and a strip of pride."
7. Menu toggle "Odd events," default on, same pattern as Fires. Off clears the scene immediately.
8. A dot on the minimap for the duration. No camera move.

What it does not do: no ruins, no `b.fire`, no crime bump, no cash, no second scene, no save fields, no ground-cache rebuild, no undo entry. Pause freezes the sprites (use `gameDt` for their movement) but the 60-second clock should use unpaused real time, so 4x does not end the joke before he can turn the camera.

Watch when he plays, for about 10 minutes, with the question "can you see what the town is doing, and do you want to hit the button again?":

- At his usual zoom, are they squirrels or clutter or broken cars?
- Does the hatch read as a block, given that cars already on the tile will drive through? If the drive-through kills the joke, the next hour is a wait-and-reroute in `Cars.step`, not a new event.
- Does −8 on a tower feel mean next to −8 on a house? If yes, cap the occupancy slide, not the happiness percent.
- Does the toast vanish under a fire toast before he reads it? If yes, the log (below) comes before any second event.
- Does he turn the toggle off at once? That is a result. Do not argue him back to on.

Drop or change it if he cannot find the scene, if he thinks the fire system broke, or if he shrugs. A shrug sends the work back to the picture or to stopping, not to rates and a catalog implementation.

### Pacing, if he wants them in the background

Only after the button lands. Until then, no timer.

- One scene at a time. A scene cannot start another. Ending a scene does not raise the chance of the next.
- The gap counts unpaused real time, not game months. Suggested default: no scene in the first 2 real minutes of a city, then a mean gap of about 6 minutes at a few hundred residents, about 4 minutes above 2,000, never under 3 minutes. At 4x the gap does not shrink. Fires already speed up with game time. Comedy should not.
- Do not scale the number of scenes with building count. Fires do that, which is why a large town has more fires. Twenty squirrel invasions at once is the failure mode. Scale only the gap, and cap concurrency at 1.
- Do not start a scene in a town with fewer than about 40 residents or with no connected road of a dozen tiles. An empty map stays quiet.
- Weight the roll toward a picture the map can show. No crabs without a coast. No stadium lights without a stadium. No night raccoons if day/night is off. If the weighted list is empty, skip the roll. Do not substitute a toast with no picture.
- About one in three rolls is a good scene, once more than one scene exists. Not before.
- A 45-second cooldown after any scene, including one he summoned, so the button cannot stack them.

### Warnings, the log, and the toggle

Warning is one toast at the start, with a place, plus the minimap dot. No modal, no radio building, no sensor to unlock. Skylines' forest-fire warning arrives late and still fails to point. Do not copy the late part. Do not steal the camera in the first slice. If he says he cannot find the park, a "look at it" button that calls `centerOn` is the fix, as a click he chose, not a jump the game takes.

Toasts die in 2.6 seconds and only three fit. After the first slice, if he wants history, add "Recent news" to the menu: the last 12 lines, plain text, including fire toasts if that is easy (`ui.toast` is the one function to wrap). A ticker under the date competes with the clock. Prefer the menu list until he asks for a ticker. *SimCity 2000*'s paper is the verified example of jokes mixed with real news. Tilebury does not need a newspaper UI to get that. Twelve lines in the menu is enough.

The toggle sits with Fires, labeled "Odd events," default on. Off means off, including a scene already running. Help gets one sentence next to the fires paragraph (`ui.js` line 786): odd events come and go, they do not burn buildings down, and the menu turns them off. Welcome tips do not need a line until the feature has survived a play.

### What to reuse, and what is new

Reuse, do not fork:

- `Fires` as the object shape: construct, reset, `update(dt, gameDt)`, a status line, a clear-all on the toggle. Do not put squirrels inside `fire.js`. A grill joke that sets `b.fire` will call engines and can burn the factory down.
- `ui.toast` and the `good` / `bad` classes.
- `RoadRouter.find` for critter paths and for the civilian penalty.
- The car depth loop for drawing movers.
- `Particles.burst` and dust for acorns, hail, and the rock impact. A new color needs a branch in `drawParticle`.
- The status-icon pass for a badge and for decals.
- The minimap draw for a dot.
- The happiness formula for the dip and the bump.
- Trip pools (`trips.byComp` fun and shops) if a later scene redirects cars. Not in the squirrel slice.
- `sfx.play` for a short chirp if he wants a noise. Name the cue `critter` and leave the sound as a stub. The soundtrack chat can hook that name. This report does not design the sound.

Do not reuse:

- Ruins, except a later punchline he asks for.
- `b.fire`, `b.burn`, fire spread, or engine dispatch.
- `world.road`, terrain, and tree decorations, because of the ground cache and undo.
- The traffic map as a fake closure.
- Crime, police arrests, or a new service building.

New, in order. Only the first three are the slice.

1. `Events` plus the menu button and the toggle. Small.
2. A critter draw (`drawCritter` beside `drawVehicle`) and a list that is not `Cars.list`. Small. A squirrel can be a few boxes and a disc in the same painter the cars use. It does not need a new art pipeline.
3. A blocked-tile set, a hatch, and a civilian-only cost in `find`. Small.
4. A building or ground decal in the late pass. Small. Needed for hail, the stain, the rock, the sheet. Not for squirrels.
5. A sky sprite. Small, and only for the blimp.
6. The news list. Small.
7. A wait-and-reroute so cars already on a marked tile actually stop. Medium relative to the slice, and only if drive-through fails the play.
8. Unique art for all 26. Large. Do not schedule it.

Save compatibility of the slice: none. Settings gain `events: true` through `Object.assign` in `loadSettings` (`main.js` lines 16 to 19). Old cities load. A scene in progress is dropped on reload, same as a fire today. If he fixes fire saving (bug 1), events can keep dying on load. They are short.

### Two other things he could play, if the squirrels land

Not instead of the slice. After it.

- The lawn meteor (catalog 14): a burst and a decal, no critters. It tests whether a still picture is enough, which the squirrels do not test.
- Goose occupation (catalog 2): a second critter, on water, so the squirrel art is not a one-off hack inside the squirrel function. If the second critter needs a rewrite, the "kind" switch was too narrow. Better to learn that on geese than on event 12.

I am not saying those two are funnier. They use different slots (decal, water edge), so a pass on them tells him whether the machinery is a squirrel trick or a scene system.

## Links to the other seven questions

1. Power, water, and waste. The window flicker is a picture only, until a grid exists. Do not invent an outage here. A puddle is not sewage and must not become standing pollution. Raccoon bins are not a garbage system. If question 1 adds garbage, the raccoon scene can target a full bin later. It should not require one.

2. Buildings and parks. Squirrels and the ribbon want a park to stand on. Bigger parks would make a better stage. This report does not design them. New building art should keep a door or a roof the decal pass can sit on, or stains and goats have nowhere to read.

3. Build menu. The summon button lives in the game menu, not the build bar, so it does not take a slot from the industrial and commercial split. No new tool icon in the slice.

4. Progression. Events are not an unlock, and they should not be held back until a population milestone. A late-game-only gag hides the thing being tested. If buildings start upgrading on their own, an event decal must not look like a downgrade. Keep event state off the building record so a level-up and a stain cannot share a field.

5. Crime. Fires exist. Crime exists and only moves happiness. Odd events are not the crime system. Do not raise `b.crime` for raccoons or a "crime wave." Police may drive past a scene because they already patrol. They do not need an arrest action here. A riot that burns buildings would also collide with fires. Not in this catalog.

6. This question.

7. Stadiums and landmarks. "Lights at the stadium" sends existing fun trips to a building that today only stamps civic influence. That is a hook, not a function. If question 7 gives the stadium a match, a crowd, or a calendar, this scene should call that instead of keeping a second schedule. The town hall goat and the pigeon court assume the town hall stays a civic building with a roof and steps. They do not define what the town hall is for.

8. Differentiation. A town that suffers short, visible, absurd incidents is one possible angle. It is not, by itself, a reason the game is different. SimCity and Skylines already have spectacles. The difference would be the tone and the cap: temporary, local, and not a death spiral. Question 8 decides whether that is the angle. This system should stay light enough that the city builder remains the game if he picks a different angle. Nothing here should become mandatory infrastructure.

## Open questions for Rob

Each has a default so work can continue if he does not answer. None of these need an answer before the squirrel button.

1. New lines in American English, while the tooltip still says "Colour" and apartments still say "flats"? Default: American for new lines, do not rewrite old UI in the same pass.

2. Toggle default on or off? Default: on, like Fires, with the row in the same menu.

3. Camera jump when a scene starts? Default: no. Minimap dot and a place in the toast. Add a "look" click only if he cannot find the scene.

4. Should summoned scenes stay in the menu after the test, or was the button only for him? Default: keep one row, "Release the squirrels," until he says it feels like a cheat. Do not add a full "Stir up trouble" list until at least one random scene has also been played.

5. Random rolls at all? Default: off until he has played the button and asks for surprises. Then the gap rules above.

6. Cash effects in Budget mode? Default: none in the slice. Later, cap at the smaller of $250 and 15% of monthly income, and never on the only route. Sandbox never moves money for a gag.

7. Which later scenes, if any? Default if he wants two more pictures: lawn meteor, then geese. He should strike names from the catalog rather than treat it as a backlog. I am not proposing a funny ranking.

8. Fire-save bug (active fires vanish on reload) and the undo quirk (undo can bring back a burned building)? Default: fix the save when next touching `serialize`, because it is a real loss of state. Leave the undo quirk unless he wants a collapse to be its own undo step. Do not block the squirrel slice on either.

9. Car behavior on a marked tile: drive through, or stop and reroute? Default: drive through in the slice, and change it only if he says the block does not read.

10. Good scenes in the mix, if rolls are enabled? Default: one in three, after more than one scene exists. The found purse ($50) stays out unless he likes it. It is the easiest to read as a cheat.

## Evidence and limits

### Code read

A read-only local clone at commit `45f9251`. Read in full: `js/fire.js`, `js/sim.js`, `js/config.js`, `js/main.js`, `js/agents.js`, `js/audio.js`, `index.html`. Read the parts used for drawing and UI: `js/sprites.js` (ruins, trees, vehicles, flame and status-icon painters), `js/render.js` (particle draw, status icons, zoom limits, the object pass), `js/ui.js` (menu toggles, toasts, inspector, help, the "Colour" tooltip), `js/world.js` (`addBuilding`, snapshot, serialize, deserialize). Screenshots viewed: `screens/01-overview.jpg`, `02-stadium-services-homes.jpg`, `03-closeup-stadium-police-fire.jpg`, `04-closeup-factories-offices-townhall.jpg`. Overview numbers (month length, happiness weights, fire rate, demo-town income) were checked against that code where this report uses them. They match.

No simulation was run. A number that would change the recommendation, and was not measured: whether −8 happiness on a tower moves enough residents to feel mean, and whether a +6 parade bump survives the −12 traffic term. Both are called out as things to watch in play, not as tuned values.

### Sources opened

- Wikipedia API extract, *SimCity* (1989), gameplay section. Disasters include monster attacks. https://en.wikipedia.org/wiki/SimCity_(1989_video_game)
- Wikipedia API extract, *SimCity 2000*. Monster scenario, Great Disasters pack including a UFO attack, newspaper headlines with no mechanic ("Bald Radio Found," "Frog Convention"). https://en.wikipedia.org/wiki/SimCity_2000
- Ludo.guide, "Section 2.5: The Disasters Menu," opened December 17, 2026. Secondary, thin. Eight menu disasters and "No Disasters" still allowing a manual trigger. Not the manual. https://www.ludo.guide/guide/simcity-2000/section-2-5-the-disasters-menu
- SimCity 2013 wiki, "Disasters," opened. Unlock, then manual unleash; sandbox can disable; UFO, zombies, big lizard, Outworlder 6, and the minor meltdown and plague. https://simcity2013wiki.com/wiki/Disasters
- Wikipedia API, *Cities: Skylines*, downloadable-content section. Natural Disasters expansion, November 29, 2016. https://en.wikipedia.org/wiki/Cities:_Skylines
- Cities: Skylines Wiki, "Disasters," Internet Archive snapshot November 30, 2024. The live page did not return article text. Types, player placement, cooldowns, warnings, forest-fire announcement timing, random-disaster probability, cascading meteor-to-tsunami. https://web.archive.org/web/20241130074855/https://skylines.paradoxwikis.com/Disasters
- Eurogamer, August 18, 2016, announcement. Community had wanted disasters. Not a post-release verdict. https://www.eurogamer.net/natural-disasters-are-coming-to-cities-skylines-in-a-new-expansion
- Wikipedia API extract, *Two Point Hospital*. Comical illnesses, epidemics, reputation, humor as a stated goal, repetitiveness as a criticism. https://en.wikipedia.org/wiki/Two_Point_Hospital
- Wikipedia API extract, *Tropico 6*. Factions, revolt risk, reception lines from PC Gamer and Push Square used above. https://en.wikipedia.org/wiki/Tropico_6
- Wikipedia API extract, *Frostpunk*. Hope and discontent can end the game. https://en.wikipedia.org/wiki/Frostpunk
- Wikipedia API extract, *SimCity 4*. Does not describe the UFO. Not used for UFO claims. https://en.wikipedia.org/wiki/SimCity_4

### Could not verify

- SimCity 4 UFO behavior. Fandom returned 403. Not described above.
- Two Point Hospital emergency timers, accept or decline, and the "fewer than half cured" reputation hit. Fandom returned 403. Search snippets only. Not used as fact.
- The *SimCity 2000* manual, and StrategyWiki's disaster page (403). The disasters-menu list rests on the secondary guide plus Wikipedia's scenario and expansion names.
- Any post-release survey or review, opened by me, that says Cities: Skylines players found random disasters annoying or toothless. Not claimed.
- Whether players in general dislike a camera jump to an incident. Stated as a risk, not as a finding.
- Tropico's disaster roster (hurricane, drought, and the rest). The fandom disaster page was not opened. Not listed as fact.

Sample toasts are original, not quotations. Other games' titles are named only in this evidence section and in the comparisons. They do not appear in the sample lines.
