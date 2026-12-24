/* District art: production artwork for the expansion's industry, parks, services and Public Art,
   for the team that adds the buildings. Pictures only: nothing here changes the town, saves
   anything or draws from its random streams.

   THE MAP
   DISTRICT_ART is keyed by the catalog's lower snake case keys. Each DistrictArt has:
     size, height, variants    the numbers a BUILDINGS definition needs (height is the sprite's
                               headroom in world units, as BUILDINGS[type].height is)
     stages                    what stages 0-3 of a look show (STAGE: OPEN, BUSY, CLOSED, EVENT)
     front, lit, plumes        what faces +y at facing 0, which lights need staff, smokestacks
     build(m, variant, stage)  parts for sprites.js's paintModel (a BUILDING_MODELS entry)
     paint(p, variant, {stage})  the sprite, sorted and painted for the painter's view
     massing(variant, stage)   boxes [x, y, w, d, h] for ordinaryGeometry-style picking and shadows
   Stage 0 is the everyday working look, so a building with no driver still shows its activity.
   The facing field turns the whole model: frontFacing(side) puts its front toward a road, the
   Shipyard's dock toward the water, the Cement Works' quarry face away from the uphill side and
   the Amphitheater's stage away from bedrooms.

   HOW TO ATTACH (outside this folder, owned by the integrating team)
   With BT ids for the keys, either route works:
   1. G5.3 (preferred): const districts = districtBuildingArt({ machine_shop: BT.MACHINE_SHOP, ... });
      in appearance.ts stockArt: if (districts.owns(look)) return districts;
      Both renderers, the WebGL2 atlas (spriteBounds) and the geometry (picking, selection,
      shadows) then follow. A driver can set a look's stage with districts.look(key, v, stage, facing).
   2. sprites.js: BUILDING_MODELS[BT.X] = (m, vc) => DISTRICT_ART.x.build(m, vc);
      buildingMassing case BT.X: return DISTRICT_ART.x.massing(vc);
      BUILDINGS[BT.X].height = DISTRICT_ART.x.height and .variants = DISTRICT_ART.x.variants.
      buildingIcon(BT.X, px) then draws it; this route always shows stage 0.
   Toolbar and inspector pictures without BT ids: districtIcon(key, px) (buildingIcon's scale)
   or districtSprite(key, B, { view, stage, light }).
   Nothing here reads a name from sprites.js or building-art.ts at the top level, so sprites.js
   may import this module.

   WORKING EXAMPLE: example.ts (not imported by the game) draws every asset (drawDistrictSheet)
   and district buildings beside an ordinary town through the real Scene, SpriteCache and
   CanvasBackend (buildDistrictTown, drawDistrictTown). Its DistrictAppearance shows the one
   change stockArt needs: district looks go to districtBuildingArt. */
import { LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, lookFamily, lookLevel, lookStage, lookType, lookVariant, makeLook } from '../../core/look.ts';
import { rotX, rotY } from '../../core/util.js';
import type { BuildingArt } from '../building-art.ts';
import { buildingGeometry } from '../building-geometry.ts';
import { renderSprite } from '../sprites.js';
import { STAGE, type DistrictArt, type DistrictKey } from './art.ts';
import { CANNERY, CEMENT_WORKS, OPTICS_PLANT } from './industry-plants.ts';
import { FIREWORKS_PLANT, MACHINE_SHOP } from './industry-small.ts';
import { FREIGHT_YARD, WRECKING_YARD } from './industry-yards.ts';
import { SPORTS_FIELD, TOWN_PLAZA, WOODLAND_PARK } from './parks.ts';
import { PUBLIC_POOL } from './pool.ts';
import { FOUNTAIN, MONUMENT, SCULPTURE_GARDEN, STREET_SCULPTURE } from './public-art.ts';
import { BUS_DEPOT, CLINIC, LIBRARY, SCHOOL } from './services-civic.ts';
import { AMPHITHEATER, ART_SCHOOL, CITY_MUSEUM, FARMERS_MARKET } from './services-culture.ts';
import { SHIPYARD } from './shipyard.ts';
import { DINER } from './diner.ts';
import { GAS_STATION, MOVIE_THEATER, NIGHTCLUB, SUPERMARKET } from './commerce.ts';
import { BROADCAST_CENTER, HEADQUARTERS, HOTEL } from './commerce-large.ts';
import { APIARY, FISH_FARM, GREENHOUSE, ORCHARD } from './farmland.ts';
import { CORN_MAZE, VINEYARD } from './farmland-large.ts';
import { COURTYARD, RETIREMENT, STOREFRONT, WATERFRONT } from './homes.ts';
import { COMMUTER_TOWER } from './homes-commuter.ts';
import { PENTHOUSE } from './homes-penthouse.ts';
import { LIGHT_FIELD, WIND_SCULPTURE } from './public-art-new.ts';
import { UNIVERSITY } from './services-campus.ts';
import { BOARDWALK, OBSERVATORY, OPERA_HOUSE } from './services-leisure.ts';
import { COACH_STATION, HOSPITAL, METRO_STATION } from './services-travel.ts';

export { STAGE, defineDistrict, type DistrictArt, type DistrictFamily, type DistrictKey, type DistrictPaintOptions,
  type DistrictPlume, type ModelLike, type Stage } from './art.ts';
export { DistrictModel, type MassBox, type Painter } from './kit.ts';

const ARTS: readonly DistrictArt[] = [
  MACHINE_SHOP, WRECKING_YARD, CANNERY, FIREWORKS_PLANT, CEMENT_WORKS, FREIGHT_YARD, SHIPYARD, OPTICS_PLANT,
  TOWN_PLAZA, SPORTS_FIELD, WOODLAND_PARK, CLINIC, PUBLIC_POOL, BUS_DEPOT, ART_SCHOOL, CITY_MUSEUM,
  AMPHITHEATER, FARMERS_MARKET, LIBRARY, SCHOOL,
  STREET_SCULPTURE, SCULPTURE_GARDEN, MONUMENT, FOUNTAIN,
  STOREFRONT, COURTYARD, RETIREMENT, WATERFRONT, COMMUTER_TOWER, PENTHOUSE,
  ORCHARD, APIARY, FISH_FARM, VINEYARD, CORN_MAZE, GREENHOUSE,
  GAS_STATION, DINER, SUPERMARKET, MOVIE_THEATER, NIGHTCLUB, HOTEL, BROADCAST_CENTER, HEADQUARTERS,
  COACH_STATION, METRO_STATION, HOSPITAL, BOARDWALK, OBSERVATORY, OPERA_HOUSE, UNIVERSITY, WIND_SCULPTURE, LIGHT_FIELD,
];

export const DISTRICT_ART = Object.freeze(Object.fromEntries(ARTS.map((a) => [a.key, a]))) as Readonly<Record<DistrictKey, DistrictArt>>;
export const DISTRICT_KEYS: readonly DistrictKey[] = Object.freeze(ARTS.map((a) => a.key));

function artOf(key: DistrictKey): DistrictArt {
  const art = DISTRICT_ART[key];
  if (!art) throw new RangeError(`no district art ${key}`);
  return art;
}

// The facing that turns a model's front (+y at facing 0) toward side `side`: 0 north, 1 east,
// 2 south, 3 west (houseFacingToward in houses/house-sprites.ts).
export function frontFacing(side: number): number { return (side + 2) & 3; }

// A building look for district art under the catalog's type id `type`, in one of its scenes.
export function districtLook(type: number, key: DistrictKey, variant = 0, stage: number = STAGE.OPEN, facing = 0, scene = 0): number {
  const art = artOf(key), v = ((Math.trunc(variant) % art.variants) + art.variants) % art.variants;
  return makeLook(LOOK_BUILDING, type, v + art.variants * (scene < art.scenes ? scene : 0), art.size, 1, stage & 3, facing & 3);
}

// The plumes of a placed building, as offsets from its origin tile corner (b.x, b.y) for its
// facing, with the height above its base: where the game's smoke or steam particles start.
export function districtPlumes(key: DistrictKey, facing = 0): { x: number; y: number; z: number; kind: 'smoke' | 'steam' }[] {
  const art = artOf(key), f = facing & 3;
  return art.plumes.map((q) => ({ x: rotX(f, art.size, q.x, q.y), y: rotY(f, art.size, q.x, q.y), z: q.z, kind: q.kind }));
}

export interface DistrictBuildingArt extends BuildingArt {
  owns(look: number): boolean;
  keyOf(look: number): DistrictKey | undefined;
  look(key: DistrictKey, variant?: number, stage?: number, facing?: number, scene?: number): number;
}

// G5.3 BuildingArt for district looks, given the catalog's type id for each key it should own.
export function districtBuildingArt(types: Readonly<Partial<Record<DistrictKey, number>>>): DistrictBuildingArt {
  const byType = new Map<number, DistrictArt>(), typeOf = new Map<DistrictKey, number>();
  for (const key of Object.keys(types) as DistrictKey[]) {
    const type = types[key];
    if (type === undefined) continue;
    const art = artOf(key);
    if (!Number.isInteger(type) || type < 0 || type > 255) throw new RangeError(`district type ${type} for ${key} is not a look type`);
    if (byType.has(type)) throw new RangeError(`district type ${type} is given to two keys`);
    byType.set(type, art);
    typeOf.set(key, type);
  }
  const of = (look: number): DistrictArt => {
    const art = byType.get(lookType(look));
    if (!art) throw new RangeError(`look ${look} is not district art`);
    return art;
  };
  return {
    height: (look) => of(look).height,
    // The same windows stay lit through a loop, and whatever is nearby.
    seed: (look) => lookType(look) * 97 + lookVariant(look) % of(look).variants,
    paint: (p, look) => of(look).paint(p, lookVariant(look), { stage: lookStage(look), frame: lookLevel(look) - 1 }),
    geometry: buildingGeometry((look) => of(look).massing(lookVariant(look), lookStage(look))),
    owns: (look) => lookFamily(look) === LOOK_BUILDING && byType.has(lookType(look)),
    keyOf: (look) => (lookFamily(look) === LOOK_BUILDING ? byType.get(lookType(look))?.key : undefined),
    next: (look) => {
      const { frames } = of(look), frame = lookLevel(look) - 1;
      return frames === 1 || lookStage(look) === STAGE.CLOSED ? 0 : (look & ~(3 << 4)) | ((frame + 1) % frames) << 4;
    },
    look(key, variant = 0, stage = 0, facing = 0, scene = 0) {
      const type = typeOf.get(key);
      if (type === undefined) throw new RangeError(`no type id for ${key}`);
      return districtLook(type, key, variant, stage, facing, scene);
    },
  };
}

export interface DistrictPictureOptions { view?: number; variant?: number; stage?: number; light?: number; frame?: number; scene?: number }

// A painted sprite of the art at bucket B (as sprite-cache.ts paints), without a type id.
export function districtSprite(key: DistrictKey, B: number, o: DistrictPictureOptions = {}): ReturnType<typeof renderSprite> {
  const art = artOf(key), light = o.light ?? LIGHT_DAY, variant = o.variant ?? 0;
  return renderSprite(B, art.size, art.height,
    (p) => art.paint(p, variant + art.variants * (o.scene ?? 0), { stage: o.stage ?? STAGE.OPEN, frame: o.frame ?? 0 }),
    light !== LIGHT_DAY, light === LIGHT_LIT, DISTRICT_KEYS.indexOf(key) * 97 + variant, (o.view ?? 0) & 3);
}

const ICON_SCALE = [0, 0.95, 0.52, 0.36, 0.28];

// The toolbar and inspector picture at a fixed pixel size from the default view, as sprites.js's
// buildingIcon draws the other buildings.
export function districtIcon(key: DistrictKey, px: number, o: DistrictPictureOptions = {}): ReturnType<typeof renderSprite>['canvas'] {
  const art = artOf(key);
  return districtSprite(key, Math.round(px * ICON_SCALE[art.size]), o).canvas;
}
