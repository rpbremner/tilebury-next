/* The shape of a district building's art, shared by every key: its numbers (size, sprite height,
   variants, what each stage shows), and the three ways in:
     build(m, variant, stage)    adds the parts to any model with add(), as sprites.js's
                                 BUILDING_MODELS do with its SpriteModel
     paint(p, variant, opts)     sorts the parts for the painter's view and paints them
     massing(variant, stage)     boxes [x, y, w, d, h] for picking, the selection outline and
                                 the town's shadows (building-geometry.ts)
   A look's stage is one of STAGE: what the building is doing. Stage 0 is the everyday working
   look (buildingLook's default), so a building with no driver still shows its activity. */
import { orderParts } from '../farms/model.ts';
import { DistrictModel, type MassBox, type Painter } from './kit.ts';

export type DistrictKey =
  | 'machine_shop' | 'wrecking_yard' | 'cannery' | 'fireworks_plant' | 'cement_works' | 'freight_yard' | 'shipyard' | 'optics_plant'
  | 'town_plaza' | 'sports_field' | 'woodland_park' | 'clinic' | 'public_pool' | 'bus_depot' | 'art_school' | 'city_museum'
  | 'amphitheater' | 'farmers_market' | 'library' | 'school'
  | 'street_sculpture' | 'sculpture_garden' | 'monument' | 'fountain';

export type DistrictFamily = 'industry' | 'parks' | 'services' | 'public_art';

// The look's stage field. OPEN is the default. CLOSED suits an unstaffed or shut building. EVENT
// is each building's occasional highlight (its `stages[3]` says which).
export const STAGE = { OPEN: 0, BUSY: 1, CLOSED: 2, EVENT: 3 } as const;

export interface Stage {
  readonly n: number;
  readonly open: boolean;     // stage 0
  readonly busy: boolean;     // stage 1, or the event (busier still)
  readonly closed: boolean;   // stage 2
  readonly event: boolean;    // stage 3
}

const STAGES: readonly Stage[] = [0, 1, 2, 3].map((n) => Object.freeze({ n, open: n === 0, busy: n === 1 || n === 3, closed: n === 2, event: n === 3 }));

// What a look's stage field (0-3) shows.
export function stageOf(stage: number): Stage { return STAGES[stage & 3]; }

// A smokestack or steam vent: the top of the plume in the lot's coordinates at facing 0.
export interface DistrictPlume { readonly x: number; readonly y: number; readonly z: number; readonly kind: 'smoke' | 'steam' }

export interface DistrictPaintOptions { readonly stage?: number }

// Anything parts can be added to: sprites.js's SpriteModel, farms/model.ts's FarmModel.
export interface ModelLike { add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, draw: (p: Painter) => void): void }

export interface DistrictArt {
  readonly key: DistrictKey;
  readonly name: string;                  // working label for previews; the catalog owns names
  readonly family: DistrictFamily;
  readonly size: 1 | 2 | 3 | 4;           // footprint in tiles
  readonly height: number;                // sprite headroom in world units (BUILDINGS[type].height)
  readonly variants: number;              // art variants (BUILDINGS[type].variants)
  readonly stages: readonly [string, string, string, string];   // what stages 0-3 show
  readonly front: string;                 // what faces +y (south) at facing 0
  readonly lit: 'staff' | 'always';       // staff: lights need LIGHT_LIT; always: lamps glow in any night sprite
  readonly plumes: readonly DistrictPlume[];
  build(m: ModelLike, variant?: number, stage?: number): void;
  paint(p: Painter, variant?: number, opts?: DistrictPaintOptions): void;
  massing(variant?: number, stage?: number): readonly (readonly [number, number, number, number, number])[];
  model(variant?: number, stage?: number): DistrictModel;
}

export interface DistrictSpec {
  readonly key: DistrictKey;
  readonly name: string;
  readonly family: DistrictFamily;
  readonly size: 1 | 2 | 3 | 4;
  readonly height: number;
  readonly variants: number;
  readonly stages: readonly [string, string, string, string];
  readonly front: string;
  readonly lit: 'staff' | 'always';
  readonly plumes?: readonly DistrictPlume[];
  build(m: DistrictModel, variant: number, stage: Stage): void;
}

export function defineDistrict(spec: DistrictSpec): DistrictArt {
  const { size, variants } = spec, masses = new Map<number, readonly (readonly [number, number, number, number, number])[]>();
  const norm = (v: number) => ((Math.trunc(v) % variants) + variants) % variants;
  const model = (variant = 0, stage = 0): DistrictModel => {
    const m = new DistrictModel(size);
    spec.build(m, norm(variant), STAGES[stage & 3]);
    return m;
  };
  return Object.freeze({
    key: spec.key, name: spec.name, family: spec.family, size, height: spec.height, variants,
    stages: spec.stages, front: spec.front, lit: spec.lit, plumes: Object.freeze(spec.plumes ?? []),
    model,
    build(target: ModelLike, variant = 0, stage = 0) {
      for (const q of model(variant, stage).parts) target.add(q.x0, q.y0, q.z0, q.x1, q.y1, q.z1, q.draw);
    },
    paint(p: Painter, variant = 0, opts: DistrictPaintOptions = {}) {
      for (const q of orderParts(model(variant, opts.stage ?? 0).parts, p.rot, size)) q.draw(p);
    },
    massing(variant = 0, stage = 0) {
      const key = norm(variant) * 4 + (stage & 3);
      let boxes = masses.get(key);
      if (!boxes) {
        boxes = Object.freeze(model(variant, stage).mass.map((b) => Object.freeze(b.slice() as MassBox)));
        masses.set(key, boxes);
      }
      return boxes;
    },
  });
}
