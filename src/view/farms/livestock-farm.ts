/* The livestock farm, 2x2, 3x3 or 4x4, in three looks (model.ts STAGE). It raises a mix of animals:
   black-and-white and brown cows, pink pigs in a pen with a mud wallow, and white hens by a coop.
     0  a new plot: a small paddock with two or three cows, a feed shed and round bales, the rest
        of the plot rough grass and bare earth
     1  growing: the plot fenced with a gate, a timber barn, a pig pen with a mud wallow and a pig
        ark, more cows
     2  grown: a big red barn and a white silo, a hen house with a wire run, the pig pen, a long
        white milking shed with churns, a farmhouse on the bigger plots, and cows everywhere
   The gate is in the middle of the south side (+y) at facing 0, toward the farm's road. */
import { hash01, mulberry32 } from '../../core/util.js';
import {
  barn, farmhouse, fence, flowerDots, gate, pasture, pond, trough, yardLight, type BarnOpts, type HouseOpts, type ShadowBox,
} from './farm-parts.ts';
import { drawChicken, drawCow, drawPig, type ChickenPose, type CowPose, type PigPose } from './livestock-animals.ts';
import { churns, henHouse, mudWallow, pigArk, roundBale, silo, wireRun } from './livestock-parts.ts';
import { ART, FarmModel, STAGE, paintParts, type FarmArt, type Painter } from './model.ts';

const FENCE_INSET = 0.08;
const GATE_WIDTH = 0.34;
// Sprite canvas height per size, for the tallest look (the barn and silo at the back).
const HEIGHT: Readonly<Record<number, number>> = { 2: 0.85, 3: 0.9, 4: 1.0 };

type Rect = readonly [number, number, number, number];   // x0, y0, x1, y1
interface Pen {
  rect: Rect;
  ark: readonly [number, number, number, number, 'x' | 'y'];   // x, y, w, d, ridge
  mud: readonly [number, number, number];                       // center and radius
  pigs: number;
}
interface Coop {
  house: readonly [number, number, number, number];   // x, y, w, d; the pop hole faces south
  run: Rect;
  hens: number;
}
interface Layout {
  paddock?: Rect;               // a new plot's small paddock, instead of the fence round the plot
  shed?: BarnOpts;
  barn?: BarnOpts;
  milking?: BarnOpts;
  house?: HouseOpts;
  silos?: readonly (readonly [number, number, number, number])[];   // cx, cy, r, h
  pen?: Pen;
  coop?: Coop;
  bales?: readonly (readonly [number, number])[];
  troughs?: readonly (readonly [number, number, boolean])[];
  churns?: readonly [number, number, number];
  pond?: readonly [number, number, number];
  light?: readonly [number, number];
  tracks: readonly (readonly [number, number, number, number])[];   // x0, y0, x1, y1
  dirt: number;
  cows: number;
}

const FEED_SHED = { wall: '#9c7a55', roof: '#a7aeb4', gambrel: false, door: '#6b5038' } as const;
const TIMBER_BARN = { wall: '#9a6a43', roof: '#646b72', gambrel: false, door: '#5d4230' } as const;
const BIG_BARN = { wall: '#b3412f', roof: '#3f6b55', gambrel: true, loft: true, lamp: true } as const;
const MILKING = { wall: '#eeeae0', roof: '#8f979e', gambrel: false, door: '#6f7d88', lamp: true } as const;
const HOUSE = { wall: '#f3e2b8', roof: '#7a4a3a' } as const;

function layout(size: number, stage: number): Layout {
  const g = size / 2, e = size - FENCE_INSET;
  if (size === 2) {
    if (stage === STAGE.NEW) return {
      paddock: [0.2, 0.2, 1.24, 1.32],
      shed: { x: 1.42, y: 0.2, w: 0.36, d: 0.3, wallH: 0.22, roofH: 0.13, axis: 'x', ...FEED_SHED },
      bales: [[1.52, 0.72], [1.7, 0.8]], troughs: [[0.78, 0.32, true]],
      tracks: [[g, 1.96, 0.72, 1.32], [g, 1.96, 1.6, 0.56]], dirt: 4, cows: 2,
    };
    if (stage === STAGE.GROWING) return {
      barn: { x: 0.2, y: 0.2, w: 0.56, d: 0.66, wallH: 0.3, roofH: 0.24, axis: 'y', ...TIMBER_BARN },
      pen: { rect: [1.1, 0.18, 1.84, 0.82], ark: [1.52, 0.26, 0.24, 0.2, 'x'], mud: [1.36, 0.56, 0.17], pigs: 2 },
      bales: [[0.94, 0.3]], troughs: [[1.2, 1.12, true]],
      tracks: [[g, 1.92, 0.48, 0.86]], dirt: 1, cows: 4,
    };
    return {
      barn: { x: 0.16, y: 0.3, w: 0.8, d: 0.48, wallH: 0.34, roofH: 0.36, axis: 'x', ...BIG_BARN },
      silos: [[1.16, 0.3, 0.13, 0.9]],
      pen: { rect: [0.16, 0.98, 0.78, 1.52], ark: [0.5, 1.04, 0.22, 0.18, 'x'], mud: [0.38, 1.3, 0.15], pigs: 2 },
      coop: { house: [1.5, 0.6, 0.26, 0.2], run: [1.3, 0.54, 1.86, 1.2], hens: 5 },
      light: [1.32, 1.8], tracks: [[g, 1.92, 1.08, 0.7]], dirt: 0, cows: 4,
    };
  }
  if (size === 3) {
    if (stage === STAGE.NEW) return {
      paddock: [0.2, 0.2, 1.72, 1.62],
      shed: { x: 2.0, y: 0.22, w: 0.42, d: 0.32, wallH: 0.24, roofH: 0.14, axis: 'x', ...FEED_SHED },
      bales: [[2.12, 0.78], [2.3, 0.86], [2.6, 0.72]], troughs: [[0.8, 0.32, true]],
      tracks: [[g, e + 0.04, 0.96, 1.62], [g, e + 0.04, 2.22, 0.6]], dirt: 6, cows: 3,
    };
    if (stage === STAGE.GROWING) return {
      barn: { x: 0.2, y: 0.2, w: 0.62, d: 0.74, wallH: 0.32, roofH: 0.26, axis: 'y', ...TIMBER_BARN },
      pen: { rect: [1.9, 0.18, 2.84, 0.98], ark: [2.46, 0.26, 0.28, 0.22, 'x'], mud: [2.18, 0.62, 0.22], pigs: 3 },
      bales: [[1.0, 0.26], [1.18, 0.32]], troughs: [[1.36, 1.36, true]],
      tracks: [[g, e, 0.51, 0.94]], dirt: 2, cows: 6,
    };
    return {
      barn: { x: 0.18, y: 0.3, w: 1.1, d: 0.56, wallH: 0.4, roofH: 0.4, axis: 'x', ...BIG_BARN },
      silos: [[1.5, 0.34, 0.16, 1.1]],
      coop: { house: [2.06, 0.26, 0.32, 0.22], run: [1.86, 0.18, 2.84, 0.94], hens: 6 },
      pen: { rect: [0.18, 1.08, 0.92, 1.82], ark: [0.62, 1.14, 0.26, 0.2, 'x'], mud: [0.44, 1.5, 0.2], pigs: 3 },
      milking: { x: 1.14, y: 1.14, w: 0.8, d: 0.34, wallH: 0.24, roofH: 0.15, axis: 'x', ...MILKING },
      churns: [2.0, 1.48, 3],
      house: { x: 2.18, y: 1.2, w: 0.64, d: 0.44, axis: 'x', porch: 's', ...HOUSE },
      light: [1.86, 2.8], tracks: [[g, e, 2.0, 1.4], [g, e, 2.5, 1.76]], dirt: 0, cows: 8,
    };
  }
  if (stage === STAGE.NEW) return {
    paddock: [0.25, 0.25, 2.1, 2.0],
    shed: { x: 2.5, y: 0.28, w: 0.48, d: 0.34, wallH: 0.25, roofH: 0.15, axis: 'x', ...FEED_SHED },
    bales: [[2.6, 0.86], [2.78, 0.94], [3.06, 0.82], [2.92, 1.12]], troughs: [[0.9, 0.38, true]],
    pond: [3.0, 3.0, 0.36],
    tracks: [[g, e + 0.04, 1.18, 2.0], [g, e + 0.04, 2.74, 0.72]], dirt: 8, cows: 3,
  };
  if (stage === STAGE.GROWING) return {
    barn: { x: 0.22, y: 0.22, w: 0.7, d: 0.84, wallH: 0.34, roofH: 0.28, axis: 'y', ...TIMBER_BARN },
    pen: { rect: [2.6, 0.18, 3.84, 1.16], ark: [3.36, 0.28, 0.3, 0.24, 'x'], mud: [2.95, 0.74, 0.26], pigs: 3 },
    bales: [[1.16, 0.3], [1.34, 0.36], [1.52, 0.3]], troughs: [[1.6, 1.5, true]], pond: [3.0, 3.0, 0.36],
    tracks: [[g, e, 0.57, 1.06]], dirt: 3, cows: 8,
  };
  return {
    barn: { x: 0.2, y: 0.32, w: 1.4, d: 0.66, wallH: 0.44, roofH: 0.46, axis: 'x', ...BIG_BARN },
    silos: [[1.86, 0.38, 0.18, 1.25], [2.28, 0.34, 0.14, 1.0]],
    house: { x: 2.95, y: 0.22, w: 0.78, d: 0.56, axis: 'x', porch: 's', ...HOUSE },
    coop: { house: [3.04, 1.3, 0.34, 0.24], run: [2.76, 1.2, 3.84, 1.98], hens: 7 },
    pen: { rect: [0.2, 1.22, 1.16, 2.1], ark: [0.82, 1.28, 0.28, 0.22, 'x'], mud: [0.52, 1.7, 0.24], pigs: 4 },
    milking: { x: 1.42, y: 1.26, w: 1.06, d: 0.38, wallH: 0.26, roofH: 0.16, axis: 'x', ...MILKING },
    churns: [2.56, 1.62, 3], pond: [3.0, 3.0, 0.36], light: [2.42, 3.78],
    tracks: [[g, e, 2.56, 1.5], [g, e, 3.3, 0.9]], dirt: 0, cows: 12,
  };
}

// Footprints [x, y, w, d] that the cows keep clear of.
function obstacles(L: Layout): number[][] {
  const out: number[][] = [];
  for (const b of [L.shed, L.barn, L.milking]) if (b) out.push([b.x, b.y, b.w, b.d]);
  if (L.house) out.push([L.house.x, L.house.y - 0.05, L.house.w, L.house.d + 0.2]);
  for (const [cx, cy, r] of L.silos || []) out.push([cx - r, cy - r, 2 * r, 2 * r]);
  if (L.pen) { const [x0, y0, x1, y1] = L.pen.rect; out.push([x0, y0, x1 - x0, y1 - y0]); }
  if (L.coop) { const [x0, y0, x1, y1] = L.coop.run; out.push([x0, y0, x1 - x0, y1 - y0]); }
  for (const [x, y] of L.bales || []) out.push([x - 0.07, y - 0.07, 0.14, 0.14]);
  for (const [x, y, along] of L.troughs || []) out.push(along ? [x, y, 0.26, 0.08] : [x, y, 0.08, 0.26]);
  if (L.churns) out.push([L.churns[0] - 0.03, L.churns[1] - 0.03, L.churns[2] * 0.05 + 0.03, 0.09]);
  if (L.pond) out.push([L.pond[0] - L.pond[2], L.pond[1] - L.pond[2], 2 * L.pond[2], 2 * L.pond[2]]);
  if (L.light) out.push([L.light[0] - 0.03, L.light[1] - 0.03, 0.06, 0.06]);
  return out;
}

// Seeded spots in an area, clear of the blocks and of each other.
function scatter(n: number, area: Rect, blocks: readonly number[][], clear: number, apart: number, rnd: () => number): [number, number][] {
  const out: [number, number][] = [], [x0, y0, x1, y1] = area;
  for (let tries = 0; out.length < n && tries < 800; tries++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
    if (blocks.some(([bx, by, bw, bd]) => x > bx - clear && x < bx + bw + clear && y > by - clear && y < by + bd + clear)) continue;
    if (out.some(([ox, oy]) => Math.hypot(ox - x, oy - y) < apart)) continue;
    out.push([x, y]);
  }
  return out;
}

// A strip of track between two points, as a polygon.
function band(x0: number, y0: number, x1: number, y1: number, w: number): number[] {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len * w / 2, ny = (x1 - x0) / len * w / 2;
  return [x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny];
}

function modelLivestockFarm(m: FarmModel, vc: number, size: number, stage: number): void {
  const L = layout(size, Math.min(stage, STAGE.GROWN)), seed = size * 131 + stage * 17 + vc * 1013;
  const shadows: ShadowBox[] = [], f0 = FENCE_INSET, f1 = size - FENCE_INSET, gx = size / 2;
  const rnd = mulberry32(seed);

  // Ground: rough grass and bare earth on a new plot, grazed grass later; the pig pen's trampled
  // earth and wallow, and the hens' scratched run.
  const patches: [number, number, number, string][] = [];
  for (let k = 0; k < L.dirt; k++) {
    patches.push([0.35 + rnd() * (size - 0.7), 0.35 + rnd() * (size - 0.7), 0.07 + rnd() * 0.1, k % 2 ? '#c4a574' : '#bb9c6c']);
  }
  if (stage === STAGE.NEW) {
    for (let k = 0; k < size * 3; k++) {
      patches.push([0.25 + hash01(k, 3, seed) * (size - 0.5), 0.25 + hash01(k, 4, seed) * (size - 0.5), 0.08 + hash01(k, 5, seed) * 0.1, '#b4c96e']);
    }
  } else {
    for (let k = 0; k < size * 2; k++) {
      patches.push([0.3 + hash01(k, 7, seed) * (size - 0.6), 0.3 + hash01(k, 8, seed) * (size - 0.6), 0.09 + hash01(k, 9, seed) * 0.12, '#80b755']);
    }
    patches.push(...flowerDots(size, f0, size * size * 2, seed));
  }
  if (L.pen) {
    const [x0, y0, x1, y1] = L.pen.rect, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    for (const [dx, dy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25], [0, 0]]) {
      patches.push([cx + dx * (x1 - x0) * 0.8, cy + dy * (y1 - y0) * 0.8, Math.min(x1 - x0, y1 - y0) * 0.36, '#b09466']);
    }
    patches.push(...mudWallow(L.pen.mud[0], L.pen.mud[1], L.pen.mud[2], seed + 3));
  }
  const tracks = L.tracks.map(([x0, y0, x1, y1]) => band(x0, y0, x1, y1, 0.13));
  if (L.coop) { const [x0, y0, x1, y1] = L.coop.run; tracks.push([x0, y0, x1, y0, x1, y1, x0, y1]); }
  pasture(m, size, { inset: 0.04, grass: stage === STAGE.NEW ? '#a2c866' : '#8cc55d', patches, shadows, tracks });

  // Fences: a new plot's paddock, or the plot's fence with its gate, and the pig pen.
  if (L.paddock) {
    const [x0, y0, x1, y1] = L.paddock, at = (x0 + x1) / 2;
    fence(m, { x0, y0, x1, y1, gate: { side: 's', at, width: 0.3 } });
    gate(m, 's', y1, at, 0.3, -1, false);
  } else {
    fence(m, { x0: f0, y0: f0, x1: f1, y1: f1, gate: { side: 's', at: gx, width: GATE_WIDTH } });
    gate(m, 's', f1, gx, GATE_WIDTH, -1, false);
  }
  if (L.pen) {
    const [x0, y0, x1, y1] = L.pen.rect;
    fence(m, { x0, y0, x1, y1, rails: '#8b7b66' });
    const [ax, ay, aw, ad, axis] = L.pen.ark;
    pigArk(m, ax, ay, aw, ad, axis, shadows);
    trough(m, x1 - 0.36, y1 - 0.16, true);
  }
  if (L.coop) {
    const [hx, hy, hw, hd] = L.coop.house, [x0, y0, x1, y1] = L.coop.run;
    henHouse(m, hx, hy, hw, hd, 's', shadows);
    wireRun(m, x0, y0, x1, y1);
  }

  if (L.shed) barn(m, L.shed, shadows);
  if (L.barn) barn(m, L.barn, shadows);
  if (L.milking) barn(m, L.milking, shadows);
  if (L.house) farmhouse(m, L.house, shadows);
  for (const [cx, cy, r, h] of L.silos || []) silo(m, cx, cy, r, h, shadows);
  for (const [x, y] of L.bales || []) roundBale(m, x, y);
  for (const [x, y, along] of L.troughs || []) trough(m, x, y, along);
  if (L.churns) churns(m, L.churns[0], L.churns[1], L.churns[2]);
  if (L.pond) pond(m, L.pond[0], L.pond[1], L.pond[2], seed);
  if (L.light) yardLight(m, L.light[0], L.light[1]);

  // The animals: cows in the paddock or the pasture, pigs in their pen (one wallowing), hens in
  // their run. Each sorts by a box round the middle of its body, smaller than scatter's spacing:
  // boxes as big as the bodies would overlap each other's and the fences', and overlapping boxes
  // can't always be put in order.
  const area: Rect = L.paddock ? [L.paddock[0] + 0.16, L.paddock[1] + 0.16, L.paddock[2] - 0.16, L.paddock[3] - 0.16]
    : [f0 + 0.18, f0 + 0.18, f1 - 0.18, f1 - 0.18];
  for (const [x, y] of scatter(L.cows, area, obstacles(L), 0.17, 0.32, rnd)) {
    const r = rnd(), pose: CowPose = r < 0.45 ? 'graze' : r < 0.8 ? 'stand' : 'lie';
    const breed = rnd() < 0.62 ? 'holstein' : 'hereford', angle = rnd() * Math.PI * 2, spots = (rnd() * 4) | 0;
    m.add(x - 0.1, y - 0.1, 0, x + 0.1, y + 0.1, 0.2, (p) => drawCow(p, x, y, 0, angle, { breed, pose, spots }));
  }
  if (L.pen) {
    const [x0, y0, x1, y1] = L.pen.rect, [mx, my, mr] = L.pen.mud, [ax, ay, aw, ad] = L.pen.ark;
    const lie = { x: mx - mr * 0.15, y: my + mr * 0.1, angle: rnd() * Math.PI * 2 };
    m.add(lie.x - 0.06, lie.y - 0.06, 0, lie.x + 0.06, lie.y + 0.06, 0.1, (p) => drawPig(p, lie.x, lie.y, 0, lie.angle, { pose: 'lie' }));
    const blocks = [[ax, ay, aw, ad], [x1 - 0.36, y1 - 0.16, 0.26, 0.08], [lie.x - 0.06, lie.y - 0.06, 0.12, 0.12]];
    for (const [x, y] of scatter(L.pen.pigs - 1, [x0 + 0.13, y0 + 0.13, x1 - 0.13, y1 - 0.13], blocks, 0.1, 0.2, rnd)) {
      const pose: PigPose = rnd() < 0.5 ? 'root' : 'stand', angle = rnd() * Math.PI * 2;
      const muddy = Math.hypot(x - mx, y - my) < mr * 1.3;
      m.add(x - 0.07, y - 0.07, 0, x + 0.07, y + 0.07, 0.1, (p) => drawPig(p, x, y, 0, angle, { pose, muddy }));
    }
  }
  if (L.coop) {
    const [hx, hy, hw, hd] = L.coop.house, [x0, y0, x1, y1] = L.coop.run;
    const blocks = [[hx, hy, hw, hd + 0.16]];
    for (const [x, y] of scatter(L.coop.hens, [x0 + 0.07, y0 + 0.07, x1 - 0.07, y1 - 0.07], blocks, 0.05, 0.09, rnd)) {
      const r = rnd(), pose: ChickenPose = r < 0.5 ? 'peck' : r < 0.88 ? 'stand' : 'sit', angle = rnd() * Math.PI * 2;
      m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.09, (p) => drawChicken(p, x, y, 0, angle, { pose, scale: 1.15 }));
    }
  }
}

export function paintLivestockFarm(p: Painter, vc: number, size: number, stage: number): void {
  const m = new FarmModel();
  modelLivestockFarm(m, vc, size, stage);
  paintParts(p, m, size);
}

// Massing boxes [x, y, w, d, h] of a look: the fenced ground as a low box, and what stands on it.
export function livestockFarmMassing(size: number, stage: number): number[][] {
  const L = layout(size, Math.min(stage, STAGE.GROWN)), out: number[][] = [];
  if (L.paddock) {
    const [x0, y0, x1, y1] = L.paddock;
    out.push([x0, y0, x1 - x0, y1 - y0, 0.12]);
  } else {
    out.push([FENCE_INSET, FENCE_INSET, size - 2 * FENCE_INSET, size - 2 * FENCE_INSET, 0.12]);
  }
  for (const b of [L.shed, L.barn, L.milking]) if (b) out.push([b.x, b.y, b.w, b.d, b.wallH + b.roofH]);
  if (L.house) out.push([L.house.x, L.house.y, L.house.w, L.house.d, 0.58]);
  for (const [cx, cy, r, h] of L.silos || []) out.push([cx - r, cy - r, 2 * r, 2 * r, h + r * 0.9]);
  if (L.pen) { const [x, y, w, d] = L.pen.ark; out.push([x, y, w, d, 0.165]); }
  if (L.coop) { const [x, y, w, d] = L.coop.house; out.push([x, y, w, d, 0.3]); }
  return out;
}

export const LIVESTOCK_FARM_ART: FarmArt = {
  art: ART.LIVESTOCK_FARM, name: 'Livestock Farm', looks: ['New plot', 'Growing', 'Grown'],
  height: (size) => HEIGHT[size],
  paint: paintLivestockFarm,
  massing: livestockFarmMassing,
};
