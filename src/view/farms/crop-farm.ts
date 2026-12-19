/* The crop farm, 2x2, 3x3 or 4x4, in three looks (model.ts STAGE). Fields fill the plot in
   strips of one crop each; the farmyard sits in the north-west corner, with a track from the
   road on the south side (+y) at facing 0. At normal zoom the looks read by the fields' color:
   brown, then green, then gold.
     0  a new plot: plowed brown furrows, a couple of rows just sown, a tool shed, seed sacks, a
        wheelbarrow and heaps of soil
     1  growing: green rows of young wheat, corn and cabbages, a small barn, a shed, hay and
        scarecrows (each with a crow on its arm)
     2  grown: ripe golden wheat, tall corn and pumpkins (one of them a prize giant), a red barn
        and a silo, a parked tractor and hay, and on the bigger plots a farmhouse (and on the
        4x4 a second silo) */
import { barn, farmhouse, hayStack, yardLight, type BarnOpts, type HouseOpts, type ShadowBox } from './farm-parts.ts';
import { cropGround, cropHeight, standingCrop, type Crop, type Strip } from './crop-fields.ts';
import { giantPumpkin, scarecrow, seedSacks, silo, soilHeap, tractor, wheelbarrow } from './crop-parts.ts';
import { ART, FarmModel, STAGE, paintParts, type FarmArt, type Painter } from './model.ts';

const INSET = 0.04;
const STRIP_GAP = 0.03;
// Sprite canvas height per size, for the tallest look (the silo).
export const CROP_FARM_HEIGHT: Readonly<Record<number, number>> = { 2: 1.0, 3: 1.15, 4: 1.3 };

type Rect = readonly [number, number, number, number];   // x, y, w, d
// A field: its rectangle, the direction of its rows, and strips across it as [share, crop at
// each stage].
interface Field {
  x: number; y: number; w: number; d: number; axis: 'x' | 'y';
  strips: readonly (readonly [number, Crop, Crop, Crop])[];
}
interface Look {
  yard?: Rect;                                                        // a smaller yard than the layout's
  shed?: BarnOpts;
  barn?: BarnOpts;
  house?: HouseOpts;
  silos?: readonly (readonly [number, number, number, number])[];   // cx, cy, r, h
  tractor?: readonly [number, number, boolean, boolean];             // x, y, along x, hood forward
  hay?: readonly (readonly [number, number, boolean, number])[];
  sacks?: readonly (readonly [number, number, number])[];
  barrow?: readonly [number, number, boolean];
  heaps?: readonly (readonly [number, number, number])[];             // cx, cy, r
  giant?: readonly [number, number, number];                           // a prize pumpkin: x, y, r
  scarecrows?: readonly (readonly [number, number, boolean])[];
  light?: readonly [number, number];
}
interface Layout {
  yard: Rect;
  track: readonly [number, number, number, number, number];   // x0, y0, x1, y1, width
  fields: readonly Field[];
  looks: readonly [Look, Look, Look];
}

const SHED = { wall: '#8d7457', roof: '#a3abb1', gambrel: false, door: '#6b5038' } as const;
const SMALL_BARN = { wall: '#a8865c', roof: '#8e979d', gambrel: false, door: '#7a5a3c' } as const;
const RED_BARN = { wall: '#b9412e', roof: '#b0b6ba', gambrel: true, loft: true, lamp: true } as const;
const HOUSE = { wall: '#f4e4b8', roof: '#56657a' } as const;

const LAYOUTS: Readonly<Record<number, Layout>> = {
  2: {
    yard: [0.06, 0.06, 0.92, 0.86],
    track: [1.04, 1.98, 1.04, 0.62, 0.11],
    fields: [
      { x: 1.13, y: 0.06, w: 0.81, d: 1.88, axis: 'y', strips: [[0.55, 'plowed', 'wheat-young', 'wheat'], [0.45, 'plowed', 'corn-young', 'corn']] },
      { x: 0.06, y: 0.99, w: 0.9, d: 0.95, axis: 'x', strips: [[0.3, 'sown', 'cabbage', 'pumpkin'], [0.7, 'plowed', 'wheat-young', 'wheat']] },
    ],
    looks: [
      {
        yard: [0.08, 0.1, 1.02, 0.6],
        shed: { x: 0.14, y: 0.16, w: 0.36, d: 0.28, wallH: 0.2, roofH: 0.13, axis: 'x', ...SHED },
        sacks: [[0.58, 0.2, 3]],
        barrow: [0.56, 0.44, true],
        heaps: [[0.3, 0.66, 0.08]],
      },
      {
        barn: { x: 0.12, y: 0.12, w: 0.48, d: 0.56, wallH: 0.3, roofH: 0.24, axis: 'y', ...SMALL_BARN },
        shed: { x: 0.66, y: 0.14, w: 0.26, d: 0.22, wallH: 0.18, roofH: 0.1, axis: 'x', ...SHED },
        scarecrows: [[1.36, 0.92, true]],
      },
      {
        barn: { x: 0.1, y: 0.1, w: 0.5, d: 0.62, wallH: 0.34, roofH: 0.34, axis: 'y', ...RED_BARN },
        silos: [[0.8, 0.26, 0.12, 0.72]],
        tractor: [0.68, 0.44, false, true],
        hay: [[0.6, 0.82, true, 1]],
        giant: [0.52, 1.13, 0.075],
      },
    ],
  },
  3: {
    yard: [0.06, 0.06, 1.3, 1.12],
    track: [1.45, 2.98, 1.45, 0.7, 0.12],
    fields: [
      { x: 1.55, y: 0.06, w: 1.39, d: 1.36, axis: 'x', strips: [[0.45, 'plowed', 'corn-young', 'corn'], [0.55, 'plowed', 'wheat-young', 'wheat']] },
      { x: 1.55, y: 1.5, w: 1.39, d: 1.44, axis: 'y', strips: [[0.62, 'plowed', 'wheat-young', 'wheat'], [0.38, 'sown', 'cabbage', 'pumpkin']] },
      { x: 0.06, y: 1.26, w: 1.3, d: 1.68, axis: 'x', strips: [[0.4, 'plowed', 'cabbage', 'corn'], [0.6, 'plowed', 'wheat-young', 'wheat']] },
    ],
    looks: [
      {
        yard: [0.1, 0.1, 1.41, 0.7],
        shed: { x: 0.16, y: 0.16, w: 0.42, d: 0.3, wallH: 0.21, roofH: 0.14, axis: 'x', ...SHED },
        sacks: [[0.68, 0.2, 4], [0.7, 0.36, 2]],
        barrow: [0.72, 0.6, true],
        heaps: [[0.36, 0.78, 0.1], [0.56, 0.92, 0.07]],
      },
      {
        barn: { x: 0.12, y: 0.12, w: 0.58, d: 0.66, wallH: 0.32, roofH: 0.26, axis: 'y', ...SMALL_BARN },
        shed: { x: 0.86, y: 0.14, w: 0.36, d: 0.26, wallH: 0.2, roofH: 0.12, axis: 'x', ...SHED },
        hay: [[0.84, 0.62, true, 2]],
        scarecrows: [[2.25, 0.72, true], [2.0, 2.3, false]],
      },
      {
        barn: { x: 0.1, y: 0.1, w: 0.62, d: 0.74, wallH: 0.38, roofH: 0.4, axis: 'y', ...RED_BARN },
        silos: [[0.98, 0.3, 0.14, 0.86]],
        house: { x: 0.84, y: 0.6, w: 0.46, d: 0.36, axis: 'x', porch: 's', ...HOUSE },
        tractor: [0.18, 0.92, true, true],
        hay: [[1.14, 0.12, false, 2]],
        light: [1.33, 1.12],
        giant: [2.68, 2.34, 0.09],
      },
    ],
  },
  4: {
    yard: [0.06, 0.06, 1.62, 1.36],
    track: [1.79, 3.98, 1.79, 0.8, 0.13],
    fields: [
      { x: 1.9, y: 0.06, w: 2.04, d: 1.5, axis: 'x', strips: [[0.42, 'plowed', 'corn-young', 'corn'], [0.58, 'plowed', 'wheat-young', 'wheat']] },
      { x: 1.9, y: 1.66, w: 2.04, d: 2.28, axis: 'y', strips: [[0.5, 'plowed', 'wheat-young', 'wheat'], [0.22, 'sown', 'cabbage', 'pumpkin'], [0.28, 'plowed', 'corn-young', 'corn']] },
      { x: 0.06, y: 1.52, w: 1.62, d: 2.42, axis: 'x', strips: [[0.32, 'plowed', 'cabbage', 'pumpkin'], [0.68, 'plowed', 'wheat-young', 'wheat']] },
    ],
    looks: [
      {
        yard: [0.12, 0.12, 1.74, 0.78],
        shed: { x: 0.18, y: 0.18, w: 0.46, d: 0.32, wallH: 0.22, roofH: 0.15, axis: 'x', ...SHED },
        sacks: [[0.76, 0.22, 4], [0.78, 0.4, 3]],
        barrow: [0.82, 0.66, true],
        heaps: [[0.4, 0.88, 0.11], [0.64, 1.06, 0.08], [1.12, 0.92, 0.09]],
      },
      {
        barn: { x: 0.14, y: 0.14, w: 0.66, d: 0.76, wallH: 0.34, roofH: 0.28, axis: 'y', ...SMALL_BARN },
        shed: { x: 0.96, y: 0.16, w: 0.44, d: 0.3, wallH: 0.22, roofH: 0.14, axis: 'x', ...SHED },
        hay: [[0.98, 0.66, true, 3]],
        scarecrows: [[2.9, 0.82, true], [2.7, 2.7, false], [0.9, 2.9, true]],
      },
      {
        barn: { x: 0.12, y: 0.12, w: 0.72, d: 0.9, wallH: 0.42, roofH: 0.46, axis: 'y', ...RED_BARN },
        silos: [[1.06, 0.3, 0.15, 1.0], [1.4, 0.3, 0.13, 0.86]],
        house: { x: 0.96, y: 0.74, w: 0.58, d: 0.42, axis: 'x', porch: 's', ...HOUSE },
        tractor: [0.22, 1.1, true, true],
        hay: [[0.95, 1.26, true, 2], [1.58, 0.56, false, 2]],
        light: [1.66, 1.4],
        giant: [3.14, 2.86, 0.1],
      },
    ],
  },
};

// The strips of a field at a stage, with the crop each one shows.
function strips(f: Field, stage: number): Strip[] {
  const out: Strip[] = [], across = f.axis === 'y' ? f.w : f.d, gaps = (f.strips.length - 1) * STRIP_GAP;
  let u = 0;
  for (const s of f.strips) {
    const span = (across - gaps) * s[0], crop = s[1 + stage] as Crop;
    out.push(f.axis === 'y'
      ? { x: f.x + u, y: f.y, w: span, d: f.d, axis: 'y', crop }
      : { x: f.x, y: f.y + u, w: f.w, d: span, axis: 'x', crop });
    u += span + STRIP_GAP;
  }
  return out;
}

export function modelCropFarm(m: FarmModel, size: number, stage: number): void {
  const L = LAYOUTS[size] || LAYOUTS[2], st = Math.max(0, Math.min(STAGE.GROWN, stage)), look = L.looks[st];
  const shadows: ShadowBox[] = [], all = L.fields.flatMap((f) => strips(f, st));
  const flat = all.filter((s) => cropHeight(s.crop) === 0);
  cropGround(m, size, { inset: INSET, verge: st === STAGE.NEW ? '#a3bd6b' : '#8fc05c', yard: look.yard || L.yard, tracks: [L.track], flat, shadows });
  for (const s of all) if (cropHeight(s.crop) > 0) standingCrop(m, s, shadows);

  if (look.shed) barn(m, look.shed, shadows);
  if (look.barn) barn(m, look.barn, shadows);
  if (look.house) farmhouse(m, look.house, shadows);
  for (const [cx, cy, r, h] of look.silos || []) silo(m, cx, cy, r, h, shadows);
  if (look.tractor) tractor(m, look.tractor[0], look.tractor[1], look.tractor[2], look.tractor[3], shadows);
  for (const [x, y, along, n] of look.hay || []) hayStack(m, x, y, along, n);
  for (const [x, y, n] of look.sacks || []) seedSacks(m, x, y, n);
  if (look.barrow) wheelbarrow(m, look.barrow[0], look.barrow[1], look.barrow[2]);
  for (const [cx, cy, r] of look.heaps || []) soilHeap(m, cx, cy, r);
  if (look.giant) giantPumpkin(m, look.giant[0], look.giant[1], look.giant[2]);
  for (const [x, y, along] of look.scarecrows || []) scarecrow(m, x, y, along);
  if (look.light) yardLight(m, look.light[0], look.light[1]);
}

export function paintCropFarm(p: Painter, _vc: number, size: number, stage: number): void {
  const m = new FarmModel();
  modelCropFarm(m, size, stage);
  paintParts(p, m, size);
}

// Massing boxes [x, y, w, d, h] of a look: its buildings and silos (the plot has no fence), for
// the town's shadows, picking, the selection outline and the height of status icons.
export function cropFarmMassing(size: number, stage: number): number[][] {
  const L = LAYOUTS[size] || LAYOUTS[2], look = L.looks[Math.max(0, Math.min(STAGE.GROWN, stage))];
  const out: number[][] = [];
  for (const b of [look.shed, look.barn]) if (b) out.push([b.x, b.y, b.w, b.d, b.wallH + b.roofH]);
  if (look.house) out.push([look.house.x, look.house.y, look.house.w, look.house.d, 0.58]);
  for (const [cx, cy, r, h] of look.silos || []) out.push([cx - r, cy - r, 2 * r, 2 * r, h + r * 1.2]);
  return out;
}

export const CROP_FARM_ART: FarmArt = {
  art: ART.CROP_FARM, name: 'Crop Farm', looks: ['New plot', 'Growing', 'Grown'],
  height: (size) => CROP_FARM_HEIGHT[size] || CROP_FARM_HEIGHT[2],
  paint: paintCropFarm,
  massing: cropFarmMassing,
};
