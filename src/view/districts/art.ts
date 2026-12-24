/* The shape of a district building's art, shared by every key: its numbers (size, sprite height,
   variants, what each stage shows), and the three ways in:
     build(m, variant, stage)    adds the parts to any model with add(), as sprites.js's
                                 BUILDING_MODELS do with its SpriteModel
     paint(p, variant, opts)     sorts the parts for the painter's view and paints them
     massing(variant, stage)     boxes [x, y, w, d, h] for picking, the selection outline and
                                 the town's shadows (building-geometry.ts)
   A look's stage is one of STAGE: what the building is doing. Stage 0 is the everyday working
   look (buildingLook's default), so a building with no driver still shows its activity.

   Two more things are optional. `frames` pictures make a short loop: a sign that blinks, a boat
   that bobs, a line that shuffles forward. Only what moves should differ between them, never the
   massing. `scenes` are looks that depend on what the player built nearby (scenes.ts). Scene 0 is
   the building on its own. A look carries the frame in its level field, which district buildings
   don't otherwise use, and the scene above the variant: variant + variants * scene. */
import type { ExpansionKey } from '../../core/catalog-copy.ts';
import { orderParts } from '../farms/model.ts';
import { DistrictModel, type MassBox, type Painter } from './kit.ts';

export type DistrictKey = ExpansionKey;

export type DistrictFamily = 'homes' | 'farms' | 'commerce' | 'industry' | 'parks' | 'services' | 'public_art';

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

export interface DistrictPaintOptions { readonly stage?: number; readonly frame?: number }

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
  readonly frames: 1 | 2 | 4;             // pictures in its loop
  readonly beat: number;                  // seconds each one holds
  readonly scenes: number;                // looks that depend on what's nearby
  // `variant` is a look's: the art variant plus `variants` for each scene.
  build(m: ModelLike, variant?: number, stage?: number): void;
  paint(p: Painter, variant?: number, opts?: DistrictPaintOptions): void;
  massing(variant?: number, stage?: number): readonly (readonly [number, number, number, number, number])[];
  model(variant?: number, stage?: number, frame?: number): DistrictModel;
}

// What a building is showing besides its variant and stage.
export interface Showing {
  readonly frame: number;                 // 0 to frames - 1
  readonly turn: number;                  // the same as a share of the loop, 0 to just under 1
  readonly scene: number;                 // 0 to scenes - 1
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
  readonly frames?: 1 | 2 | 4;
  readonly beat?: number;
  readonly scenes?: number;
  build(m: DistrictModel, variant: number, stage: Stage, showing: Showing): void;
}

export function defineDistrict(spec: DistrictSpec): DistrictArt {
  const { size, variants, frames = 1, scenes = 1 } = spec, looks = variants * scenes;
  if (looks > 64) throw new RangeError(`${spec.key}: ${looks} looks don't fit in a look's variant`);
  const masses = new Map<number, readonly (readonly [number, number, number, number, number])[]>();
  const norm = (v: number) => ((Math.trunc(v) % looks) + looks) % looks;
  const model = (variant = 0, stage = 0, frame = 0): DistrictModel => {
    const m = new DistrictModel(size), v = norm(variant), k = frame % frames;
    spec.build(m, v % variants, STAGES[stage & 3], { frame: k, turn: k / frames, scene: Math.floor(v / variants) });
    return m;
  };
  return Object.freeze({
    key: spec.key, name: spec.name, family: spec.family, size, height: spec.height, variants,
    stages: spec.stages, front: spec.front, lit: spec.lit, plumes: Object.freeze(spec.plumes ?? []),
    frames, beat: spec.beat ?? 0.5, scenes,
    model,
    build(target: ModelLike, variant = 0, stage = 0) {
      for (const q of model(variant, stage).parts) target.add(q.x0, q.y0, q.z0, q.x1, q.y1, q.z1, q.draw);
    },
    paint(p: Painter, variant = 0, opts: DistrictPaintOptions = {}) {
      for (const q of orderParts(model(variant, opts.stage ?? 0, opts.frame ?? 0).parts, p.rot, size)) q.draw(p);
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
