/* The farm art's interface for the renderer, mirroring what sprite-cache.ts and sprites.js give
   for the existing looks: paint a sprite from its key, and the massing boxes, shadow shapes and
   top height of a look. The renderer and preview/farms use the same artwork. */
import {
  LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, lookFacing, lookFamily, lookSize, lookStage, lookType,
  lookVariant, makeLook, spriteLight, spriteLook,
} from '../../core/look.ts';
import { buildingSeed, paintBuildingSprite, type BuildingArt } from '../building-art.ts';
import { buildingGeometry } from '../building-geometry.ts';
import { renderSprite } from '../sprites.js';
import { CASINO_ART } from './casino.ts';
import { CROP_FARM_ART } from './crop-farm.ts';
import { LAB_ART } from './lab.ts';
import { LIVESTOCK_FARM_ART } from './livestock-farm.ts';
import { LOOK_ANIMAL, LOOK_PROP, STAGE, type FarmArt, type PropArt } from './model.ts';
import { PETTING_FARM_ART } from './petting-farm.ts';
import { SHEEP_FARM_ART } from './sheep-farm.ts';
import { paintAnimalSprite, trottingSheepHeight } from './sheep.ts';
import { SPACE_CENTER_ART } from './space-center.ts';
import { STUDIO_ART } from './studio.ts';
import { WOOL_MILL_ART } from './wool-mill.ts';

// Every farm building this module draws: the farms, then what a sheep farm can turn into.
export const FARM_ARTS: readonly FarmArt[] = [
  SHEEP_FARM_ART, CROP_FARM_ART, LIVESTOCK_FARM_ART, WOOL_MILL_ART, PETTING_FARM_ART,
  CASINO_ART, STUDIO_ART, SPACE_CENTER_ART, LAB_ART,
];
const BY_ART = new Map<number, FarmArt>(FARM_ARTS.map((a) => [a.art, a]));
const PROPS = new Map<number, PropArt>();
for (const a of FARM_ARTS) {
  for (const pr of a.props || []) {
    if (PROPS.has(pr.type)) throw new Error(`prop type ${pr.type} is used twice`);
    PROPS.set(pr.type, pr);
  }
}

export function farmArt(art: number): FarmArt {
  const a = BY_ART.get(art);
  if (!a) throw new RangeError(`no farm art ${art}`);
  return a;
}

export function propArt(type: number): PropArt {
  const pr = PROPS.get(type);
  if (!pr) throw new RangeError(`no prop ${type}`);
  return pr;
}

// A farm building's look: its art, size, growth stage and facing.
export function farmLook(art: number, size: number, stage: number, facing: number, variant = 0): number {
  return makeLook(LOOK_BUILDING, art, variant, size, 1, stage, facing);
}

// Whether this module paints the look (a farm building, an animal or a prop).
export function ownsLook(look: number): boolean {
  const family = lookFamily(look);
  return family === LOOK_ANIMAL || family === LOOK_PROP || (family === LOOK_BUILDING && BY_ART.has(lookType(look)));
}

// The height in world units of the sprite this module paints for a look (a farm building, an
// animal or a prop), as sprite-cache.ts's spriteHeight gives for the others: spriteBounds needs it
// to lay out a sprite without painting it.
export function farmHeight(look: number): number {
  const family = lookFamily(look);
  if (family === LOOK_ANIMAL) return trottingSheepHeight(lookVariant(look));
  if (family === LOOK_PROP) return propArt(lookType(look)).height;
  return farmArt(lookType(look)).height(lookSize(look));
}

export function paintFarmSprite(key: number, B: number): ReturnType<typeof renderSprite> {
  const look = spriteLook(key), family = lookFamily(look);
  if (family === LOOK_ANIMAL) return paintAnimalSprite(key, B);
  if (family === LOOK_PROP) {
    const pr = propArt(lookType(look)), light = spriteLight(key), vc = lookVariant(look);
    return renderSprite(B, lookSize(look), farmHeight(look), (p) => pr.paint(p, vc, lookStage(look)), light !== LIGHT_DAY,
      light === LIGHT_LIT, lookType(look) * 31 + vc, lookFacing(look));
  }
  return paintBuildingSprite(key, B, farmBuildingArt);
}

export function farmMassing(look: number): number[][] {
  return farmArt(lookType(look)).massing(lookSize(look), lookStage(look));
}

export const farmBuildingArt: BuildingArt = {
  height: farmHeight,
  seed: buildingSeed,
  paint: (p, look) => farmArt(lookType(look)).paint(p, lookVariant(look), lookSize(look), lookStage(look)),
  geometry: buildingGeometry(farmMassing),
};
export const { viewBoxes: farmViewBoxes, shadowShapes: farmShadowShapes, top: farmTop } = farmBuildingArt.geometry;

// The toolbar and inspector picture, as sprites.js's buildingIcon draws the other buildings: a
// farm grown, or what it became, from the default view at the same scale.
export function farmIcon(art: number, size: number, px: number, growthStage?: number): ReturnType<typeof renderSprite>['canvas'] {
  const a = farmArt(art), scale = [0, 0.95, 0.52, 0.36, 0.28][size];
  const stage = growthStage ?? (a.looks.length > STAGE.GROWN ? STAGE.GROWN : 0);
  return renderSprite(Math.round(px * scale), size, a.height(size), (p) => a.paint(p, 0, size, stage), false, false, art * 97, 0).canvas;
}
