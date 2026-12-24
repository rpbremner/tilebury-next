import { BUILDINGS } from '../core/config.js';
import {
  LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, lookFacing, lookLevel, lookSize, lookStage, lookType,
  lookVariant, makeLook, spriteLight, spriteLook,
} from '../core/look.ts';
import { buildingGeometry, MAX_BUILDING_HEIGHT } from './building-geometry.ts';
import { ordinaryGeometry, paintModel, renderSprite } from './sprites.js';

type Painter = Parameters<Parameters<typeof renderSprite>[3]>[0];

export interface BuildingArt {
  height(look: number): number; // canvas headroom, not the height of the clickable roof
  seed(look: number): number;
  paint(p: Painter, look: number): void;
  geometry: ReturnType<typeof buildingGeometry>;
  next?(look: number): number;  // the look after this one in its loop, or 0 if it holds still
}

export function buildingSeed(look: number): number {
  return lookType(look) * 97 + lookVariant(look);
}

export const ordinaryArt: BuildingArt = {
  height: look => BUILDINGS[lookType(look)].height,
  seed: buildingSeed,
  paint: (p, look) => paintModel(p, lookType(look), lookVariant(look), lookSize(look), lookStage(look), lookLevel(look)),
  geometry: ordinaryGeometry,
};

export function paintBuildingSprite(key: number, B: number, art: BuildingArt): ReturnType<typeof renderSprite> {
  const look = spriteLook(key), light = spriteLight(key);
  return renderSprite(B, lookSize(look), art.height(look), p => art.paint(p, look),
    light !== LIGHT_DAY, light === LIGHT_LIT, art.seed(look), lookFacing(look));
}

// One immutable definition per base model and treatment, shared across sites.
// Call drawBase between background and foreground details, or replace the paint.
// Only an architectural change supplies local massing. Supply height for extra
// headroom beyond the roof. Art and boxes must fit the existing camera envelope.
export interface BuildingTreatment {
  readonly base: number;
  paint(p: Painter, baseLook: number, drawBase: () => void): void;
  height?(baseLook: number): number;
  massing?(baseLook: number): readonly (readonly [number, number, number, number, number])[];
}

// Never store a pre-treatment look. The underlying building can grow, turn or
// change stage while the treatment is active.
export function withArt(look: number, art: number): number {
  return makeLook(LOOK_BUILDING, art, lookVariant(look), lookSize(look), lookLevel(look), lookStage(look), lookFacing(look));
}

export function treatedArt(base: BuildingArt, t: BuildingTreatment): BuildingArt {
  const original = (look: number) => withArt(look, t.base);
  const geometry: BuildingArt['geometry'] = t.massing ? buildingGeometry(look => {
    const boxes = t.massing!(original(look));
    for (const box of boxes) {
      if (!(box[4] >= 0 && box[4] <= MAX_BUILDING_HEIGHT)) throw new RangeError('treatment massing outside camera bounds');
    }
    return boxes;
  }) : {
    viewBoxes: (look, rot) => base.geometry.viewBoxes(original(look), rot),
    shadowShapes: (look, rot) => base.geometry.shadowShapes(original(look), rot),
    top: look => base.geometry.top(original(look)),
  };
  return {
    height(look) {
      const l = original(look);
      const h = t.height ? t.height(l) : base.height(l);
      return Math.max(h, t.massing ? geometry.top(look) : base.height(l));
    },
    seed: look => base.seed(original(look)),
    paint(p, look) {
      const l = original(look);
      t.paint(p, l, () => base.paint(p, l));
    },
    geometry,
  };
}
