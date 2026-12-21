/* Street art for Factory Row (Complaints A and Smokestack Lofts A) and for riots: the public
   interface for the team that attaches it. Pictures only: nothing here changes the town, saves
   anything or draws from its random streams, and all time comes from the host.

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
     drifting smoke and the mustard cloud over the exposed homes, and rioters (crowd.ts lays out
     a gathered crowd or a march, with fists, torches, pitchforks, placards, tomatoes and a
     burning trash can).

   HOW TO ATTACH IT (three small edits outside this folder, all owned by Coordination)
   1. src/view/sprite-cache.ts: import { LOOK_STREET, paintStreetSprite, streetSpriteHeight }
      from './street/index.ts', then add
        case LOOK_STREET: return streetSpriteHeight(look);   to the switch in spriteHeight
        case LOOK_STREET: return paintStreetSprite(key, B);   to the switch in paintSprite
      Both renderers (and the WebGL2 atlas, through spriteBounds) then draw street sprites.
      look.ts reserves no family for this yet: LOOK_STREET is 6, free per docs/status.md. If
      Coordination adds the constant to look.ts, import it into looks.ts instead.
   2. src/view/scene.ts: give SceneView.game an optional
        street?: { prepare(N: number, rot: number, r: Range): void; emit(list: FrameList, d: number): void }
      and call game.street?.prepare(N, rot, r) right after appearance?.prepare(N, rot, r), and
      game.street?.emit(list, d) right after appearance?.emit(list, d). (Or make the same two
      calls from BuildingAppearance.prepare and emit, as example.ts's ExampleAppearance does.)
   3. The game shell (src/main.js), next to its appearance:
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
export { LOOK_STREET, ROLE, THING, RIOT_ROLES, COSTUMES, TILT_MAX, NIGHT_TINTS, headingFacing, walkPose,
  personLook, truckLook, paperLook, laundryLook, billowLook, trashFireLook, tomatoLook, type Role } from './looks.ts';
export { ItemPool, type StreetItem, type StreetKind } from './items.ts';
export { StreetArt, type StreetHost, type StreetFrame } from './street-art.ts';
export { samplePlume, duskAlpha, WIND, type Plume, type PlumeRoof, type Puff } from './smoke.ts';
export { millingCrowd, marchingCrowd, CHANT, type CrowdSpec, type PathLike } from './crowd.ts';
export {
  loftTreatment, complaintsTreatment, furnaceTreatment, COUNTER_DOOR, FURNACE_DOOR, doorPoint, sideHeading, sideToward,
  SIDES, type Side,
} from './facades.ts';
export { ownsStreetLook, streetSpriteHeight, paintStreetSprite, type StreetSprite } from './street-sprites.ts';
export { FIGURE_RATIO, drawFigure } from './figures.ts';
export { TRUCK_SCALE, drawTruck } from './truck.ts';
export { drawBillow, drawLaundry, drawPaper, drawTomato, drawTrashFire } from './props.ts';
