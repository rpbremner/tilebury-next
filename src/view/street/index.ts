/* Street art for Factory Row (Complaints A and Smokestack Lofts A), for riots, for match days and
   for the squirrels' visit: the public interface for the team that attaches it. Pictures only:
   nothing here changes the town, saves anything or draws from its random streams, and all time
   comes from the host.

   WHAT IT DRAWS
   - Facades (facades.ts), G5.3 treatments for game.appearance.setTreatment(building, treatment):
       loftTreatment(type, signed)  House (any level: Cottage, Family Home or Townhouses loft),
                                    Apartments or High-Rise; `signed` paints LOFTS on the first.
       complaintsTreatment(side)    Office: the Department of Complaints counter and sign.
       furnaceTreatment(side)       Factory: the furnace mouth the truck tips into.
     Pass null to reveal the building as it is now. Reapply to the replacement record after Undo,
     a conversion or a load, as G5.3 requires. The geometry stays the building's own.
   - Street records (street-art.ts): StreetArt turns StreetItems (items.ts, shaped like the
     playtest's Street.items) and plumes (smoke.ts) into frame records each frame: Karens with
     forms, one with the stained sheet, neighbors walking home, hippie artists, the dump truck
     (load, tilt, beacon), flying forms, the clothesline, the furnace's heat, a move-in's dust,
     drifting smoke over the exposed homes with a brief mustard puff after a tip, and rioters
     (crowd.ts lays out a gathered crowd or a march, with fists, torches, pitchforks, placards,
     tomatoes and a burning trash can).
   - Match days (match-day.ts): fans in the club's red and white scarves get out of the cars that
     brought them, walk to the turnstiles, wait outside the shops hosting them and leave at full
     time, scarves up after a win and heads down after a loss. The Stadium's own stands, players
     and floodlights are its look (../arena/).
   - The squirrels' visit (squirrel-visit.ts, critters.ts): a file of squirrels out of the park,
     holding the road while the cars creep past, and back home again, or scattering if the road
     or park goes.

   HOW IT FITS
   The scene calls game.street.prepare and emit on the same diagonals as the farms, and draws the
   cars on a diagonal among its records (has, emitUntil). Both the sprite cache and the WebGL2
   atlas use the street family from look.ts. A host can attach it next to the building
   appearance:
        game.street = new StreetArt({
          get time() { return town.sim.tick * SIM_STEP + town.simAcc; },   // the playtest's town time
          nightFactor: () => game.nightFactor(),
          groundAt: (x, y) => groundZ(town.world, x, y),
          sample: (frame) => { ...the behavior adds frame.add(item) or frame.addAll(items, n),
                               frame.plume(plume, secondsSinceTip, secondsSinceSmokeBegan) },
        });
   No other canvas, frame loop, entry point or game state is involved.

   WORKING EXAMPLE: example.ts builds a Factory Row town with the player's tools and draws it
   through the real BuildingAppearance, Scene and CanvasBackend with these hooks in place
   (drawFactoryRow), and paints every sprite and facade in four views (drawStreetSheet).

   LIMITS
   - People, the truck and the washing have four facings, like the game's cars: a turn is a snap.
   - The smoke shows the same picture in the day and night passes; StreetArt picks its night tint
     (four steps) and an alpha that keeps its opacity through dusk (duskAlpha).
   - Street sprites are painted once per key and size, like all sprites: a long riot with every
     costume, pose and facing can hold a few megabytes of sprites at the default zoom. */
export { LOOK_STREET, ROLE, THING, RIOT_ROLES, COSTUMES, TILT_MAX, NIGHT_TINTS, FAN_PROP, FAN_HOP, SQUIRREL_POSE, headingFacing,
  walkPose, personLook, fanLook, squirrelLook, truckLook, paperLook, laundryLook, billowLook, trashFireLook, tomatoLook,
  type Role } from './looks.ts';
export { ItemPool, type StreetItem, type StreetKind } from './items.ts';
export { StreetArt, type StreetHost, type StreetFrame } from './street-art.ts';
export { samplePlume, duskAlpha, WIND, MUSTARD_SECONDS, type Plume, type PlumeRoof, type Puff } from './smoke.ts';
export { millingCrowd, marchingCrowd, CHANT, type CrowdSpec, type PathLike } from './crowd.ts';
export { MatchDayFans, EXODUS, MAX_SHOPPERS } from './match-day.ts';
export { SquirrelScene, SQUIRRELS } from './squirrel-visit.ts';
export {
  loftTreatment, complaintsTreatment, furnaceTreatment, COUNTER_DOOR, FURNACE_DOOR, doorPoint, sideHeading, sideToward,
  SIDES, type Side,
} from './facades.ts';
export { ownsStreetLook, streetSpriteHeight, paintStreetSprite, type StreetSprite } from './street-sprites.ts';
export { FIGURE_RATIO, drawFigure } from './figures.ts';
export { SQUIRREL_RATIO, drawSquirrel } from './critters.ts';
export { TRUCK_SCALE, drawTruck } from './truck.ts';
export { drawBillow, drawLaundry, drawPaper, drawTomato, drawTrashFire } from './props.ts';
