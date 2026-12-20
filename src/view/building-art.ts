import { BUILDINGS } from '../core/config.js';
import {
  LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, lookFacing, lookLevel, lookSize, lookStage, lookType,
  lookVariant, makeLook, spriteLight, spriteLook,
} from '../core/look.ts';
import { buildingGeometry } from './building-geometry.ts';
import { ordinaryGeometry, paintModel, renderSprite } from './sprites.js';

type Painter = Parameters<Parameters<typeof renderSprite>[3]>[0];

export interface BuildingArt {
  height(look: number): number; // canvas headroom, not the height of the clickable roof
  seed(look: number): number;
  paint(p: Painter, look: number): void;
  geometry: ReturnType<typeof buildingGeometry>;
}

export function buildingSeed(look: number): number {
  return lookType(look) * 97 + lookVariant(look);
}

export const ordinaryArt: BuildingArt = {
  height: look => BUILDINGS[lookType(look)].height,
  seed: buildingSeed,
  paint: (p, look) => paintModel(p, lookType(look), lookVariant(look), lookSize(look)),
  geometry: ordinaryGeometry,
};

export function paintBuildingSprite(key: number, B: number, art: BuildingArt): ReturnType<typeof renderSprite> {
  const look = spriteLook(key), light = spriteLight(key);
  return renderSprite(B, lookSize(look), art.height(look), p => art.paint(p, look),
    light !== LIGHT_DAY, light === LIGHT_LIT, art.seed(look), lookFacing(look));
}

// One immutable definition per base model and treatment, shared across sites.
// Painters can draw over the current model or replace its paint. Only an architectural
// change supplies local massing. Supply height for extra headroom beyond the roof.
export interface BuildingTreatment {
  readonly art: number;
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
  const geometry = t.massing ? buildingGeometry(look => t.massing!(original(look))) : base.geometry;
  return {
    height(look) {
      const l = original(look);
      if (t.height) return t.height(l);
      return t.massing ? Math.max(base.height(l), geometry.top(look)) : base.height(l);
    },
    seed: look => base.seed(original(look)),
    paint(p, look) {
      const l = original(look);
      t.paint(p, l, () => base.paint(p, l));
    },
    geometry,
  };
}
