/* The sheep farm, 2x2, 3x3 or 4x4, in four looks (model.ts STAGE):
     0  a new plot: a field shelter, a fence still going up, a pile of posts, a couple of sheep
     1  growing: a small barn, the fence finished with a gate, hay, more sheep
     2  grown: a red gambrel barn with a loft and a lamp, wool bales, and on bigger plots a
        farmhouse, a wool shed, a pond and a wind pump; the pasture full of sheep
     3  grown, with the flock out trading: the same farm with an empty pasture and the gate open
   The gate is in the middle of the south side (+y) at facing 0. Facing turns the model so that
   the gate faces the farm's road; sheepFarmGate gives the points the flock walks through. */
import { hash01, mulberry32 } from '../../core/util.js';
import {
  barn, farmhouse, fence, flowerDots, gate, hayStack, pasture, pond, postPile, shelter, trailer, trough,
  windPump, woolStack, yardLight, type BarnOpts, type HouseOpts, type ShadowBox,
} from './farm-parts.ts';
import { ART, FarmModel, STAGE, paintParts, type FarmArt, type Painter } from './model.ts';
import { FLOCK_SCALE, drawSheep, type Pose } from './sheep.ts';

const FENCE_INSET = 0.08;
const GATE_WIDTH = 0.34;
// Sprite canvas height per size, for the tallest look.
export const SHEEP_FARM_HEIGHT: Readonly<Record<number, number>> = { 2: 1.0, 3: 1.05, 4: 1.55 };

type Rect = readonly [number, number, number, number];   // x, y, w, d
interface Layout {
  shelter?: readonly [number, number, number, number, number];
  trailer?: readonly [number, number, boolean];
  barn?: BarnOpts;
  shed?: BarnOpts;
  house?: HouseOpts;
  hay?: readonly (readonly [number, number, boolean, number])[];
  wool?: readonly (readonly [number, number, number])[];
  trough?: readonly (readonly [number, number, boolean])[];
  pond?: readonly [number, number, number];
  pump?: readonly [number, number, number];
  light?: readonly [number, number];
  posts?: readonly [number, number];
  tracks: readonly (readonly [number, number, number, number])[];   // x0, y0, x1, y1
  dirt: number;      // patches of bare earth
  sheep: number;
  bare?: { e?: number; s?: number; n?: number };   // fence sides with rails only up to this fraction
}

const RED_BARN = { wall: '#b8432f', roof: '#4c535c', gambrel: true, loft: true, lamp: true } as const;
const SMALL_BARN = { wall: '#a94a37', roof: '#5b6168', gambrel: false } as const;
const HOUSE = { wall: '#f1ece1', roof: '#3f6b5a' } as const;

function layout(size: number, stage: number): Layout {
  const grown = stage >= STAGE.GROWN, g = size / 2;
  if (size === 2) {
    if (stage === STAGE.NEW) return {
      shelter: [0.24, 0.22, 0.44, 0.28, 0.24], trough: [[0.9, 0.3, true]], posts: [1.5, 1.64],
      tracks: [[g, 1.92, 0.46, 0.52]], dirt: 4, sheep: 2, bare: { e: 0.45, s: 0 },
    };
    if (!grown) return {
      barn: { x: 0.2, y: 0.2, w: 0.56, d: 0.66, wallH: 0.32, roofH: 0.26, axis: 'y', ...SMALL_BARN },
      hay: [[0.86, 0.24, true, 2]], trough: [[1.36, 0.5, false]],
      tracks: [[g, 1.92, 0.48, 0.88]], dirt: 1, sheep: 4,
    };
    return {
      barn: { x: 0.18, y: 0.16, w: 0.62, d: 0.8, wallH: 0.36, roofH: 0.4, axis: 'y', ...RED_BARN },
      wool: [[0.9, 0.18, 3]], hay: [[0.9, 0.42, true, 2]], trough: [[1.44, 0.64, false]], light: [1.32, 1.74],
      tracks: [[g, 1.92, 0.49, 0.98]], dirt: 0, sheep: 6,
    };
  }
  if (size === 3) {
    if (stage === STAGE.NEW) return {
      shelter: [0.24, 0.22, 0.48, 0.3, 0.26], trailer: [2.25, 0.3, true], trough: [[1.0, 0.32, true]], posts: [2.3, 2.6],
      tracks: [[g, 2.92, 0.48, 0.54], [g, 2.92, 2.45, 0.52]], dirt: 6, sheep: 3, bare: { e: 0.35, s: 0 },
    };
    if (!grown) return {
      barn: { x: 0.2, y: 0.2, w: 0.62, d: 0.74, wallH: 0.34, roofH: 0.28, axis: 'y', ...SMALL_BARN },
      trailer: [2.25, 0.3, true], hay: [[0.94, 0.24, true, 2]], trough: [[1.56, 0.6, false]],
      tracks: [[g, 2.92, 0.51, 0.96], [g, 2.92, 2.45, 0.52]], dirt: 2, sheep: 6,
    };
    return {
      barn: { x: 0.18, y: 0.16, w: 0.7, d: 0.9, wallH: 0.4, roofH: 0.44, axis: 'y', ...RED_BARN },
      house: { x: 2.0, y: 0.2, w: 0.72, d: 0.5, axis: 'x', porch: 's', ...HOUSE },
      wool: [[1.0, 0.18, 5]], hay: [[1.0, 0.52, true, 2]], trough: [[1.62, 0.74, false]], light: [1.86, 2.72],
      tracks: [[g, 2.92, 0.53, 1.08], [g, 2.92, 2.36, 0.84]], dirt: 0, sheep: 9,
    };
  }
  if (stage === STAGE.NEW) return {
    shelter: [0.26, 0.24, 0.52, 0.32, 0.27], trailer: [3.1, 0.3, true], pond: [2.95, 2.75, 0.34],
    trough: [[1.1, 0.34, true]], posts: [1.2, 3.56],
    tracks: [[g, 3.92, 0.52, 0.58], [g, 3.92, 3.3, 0.52]], dirt: 8, sheep: 4, bare: { e: 0.3, s: 0, n: 0.7 },
  };
  if (!grown) return {
    barn: { x: 0.22, y: 0.22, w: 0.7, d: 0.84, wallH: 0.36, roofH: 0.3, axis: 'y', ...SMALL_BARN },
    trailer: [3.1, 0.3, true], pond: [2.95, 2.75, 0.34], hay: [[1.04, 0.26, true, 3]], trough: [[1.62, 0.72, false]],
    tracks: [[g, 3.92, 0.57, 1.08], [g, 3.92, 3.3, 0.52]], dirt: 3, sheep: 8,
  };
  return {
    barn: { x: 0.2, y: 0.18, w: 0.8, d: 1.04, wallH: 0.44, roofH: 0.48, axis: 'y', ...RED_BARN },
    shed: { x: 1.14, y: 0.22, w: 0.9, d: 0.44, wallH: 0.26, roofH: 0.16, axis: 'x', wall: '#9c7a55', roof: '#a7aeb4', gambrel: false, door: '#6b5038' },
    house: { x: 2.9, y: 0.22, w: 0.78, d: 0.56, axis: 'x', porch: 's', ...HOUSE },
    pond: [3.0, 2.8, 0.4], pump: [2.42, 2.26, 1.1],
    wool: [[1.2, 0.76, 5]], hay: [[2.14, 0.26, false, 3]], trough: [[1.86, 1.22, true]], light: [2.46, 3.72],
    tracks: [[g, 3.92, 0.6, 1.24], [g, 3.92, 3.29, 0.9]], dirt: 0, sheep: 12,
  };
}

// Footprints of what stands on the plot, for keeping sheep clear of it.
function obstacles(L: Layout): Rect[] {
  const out: Rect[] = [];
  if (L.shelter) out.push([L.shelter[0], L.shelter[1], L.shelter[2], L.shelter[3]]);
  if (L.trailer) out.push(L.trailer[2] ? [L.trailer[0] - 0.1, L.trailer[1], 0.54, 0.2] : [L.trailer[0], L.trailer[1] - 0.1, 0.2, 0.54]);
  for (const b of [L.barn, L.shed]) if (b) out.push([b.x, b.y, b.w, b.d]);
  if (L.house) out.push([L.house.x, L.house.y - 0.05, L.house.w, L.house.d + 0.2]);
  for (const [x, y, along] of L.hay || []) out.push(along ? [x, y, 0.36, 0.075] : [x, y, 0.075, 0.36]);
  for (const [x, y, n] of L.wool || []) out.push([x, y, 0.33 + (n > 3 ? 0.05 : 0), 0.12]);
  for (const [x, y, along] of L.trough || []) out.push(along ? [x, y, 0.26, 0.08] : [x, y, 0.08, 0.26]);
  if (L.pond) out.push([L.pond[0] - L.pond[2], L.pond[1] - L.pond[2], 2 * L.pond[2], 2 * L.pond[2]]);
  if (L.pump) out.push([L.pump[0] - 0.08, L.pump[1] - 0.08, 0.16, 0.16]);
  if (L.light) out.push([L.light[0] - 0.03, L.light[1] - 0.03, 0.06, 0.06]);
  if (L.posts) out.push([L.posts[0] - 0.12, L.posts[1] - 0.06, 0.24, 0.12]);
  return out;
}

interface PlacedSheep { x: number; y: number; angle: number; pose: Pose }

// Sheep scattered over the open pasture, seeded so a look always has the same flock. They are the
// flock's size (FLOCK_SCALE), so they keep that much further from the fence, the buildings and
// each other.
function placeSheep(size: number, L: Layout, seed: number): PlacedSheep[] {
  const rnd = mulberry32(seed), out: PlacedSheep[] = [], blocks = obstacles(L), k = FLOCK_SCALE;
  const lo = FENCE_INSET + 0.17 * k, hi = size - FENCE_INSET - 0.17 * k, clear = 0.13 * k;
  for (let tries = 0; out.length < L.sheep && tries < 600; tries++) {
    const x = lo + rnd() * (hi - lo), y = lo + rnd() * (hi - lo);
    if (blocks.some(([bx, by, bw, bd]) => x > bx - clear && x < bx + bw + clear && y > by - clear && y < by + bd + clear)) continue;
    if (out.some((s) => Math.hypot(s.x - x, s.y - y) < 0.24 * k)) continue;
    const r = rnd();
    out.push({ x, y, angle: rnd() * Math.PI * 2, pose: r < 0.5 ? 'graze' : r < 0.78 ? 'stand' : 'lie' });
  }
  return out;
}

// A strip of track between two points, as a polygon.
function band(x0: number, y0: number, x1: number, y1: number, w: number): number[] {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len * w / 2, ny = (x1 - x0) / len * w / 2;
  return [x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny];
}

export function modelSheepFarm(m: FarmModel, vc: number, size: number, stage: number): void {
  const L = layout(size, Math.min(stage, STAGE.FLOCK_AWAY)), seed = size * 101 + stage * 7 + vc * 1009;
  const away = stage === STAGE.FLOCK_AWAY, shadows: ShadowBox[] = [];
  const f0 = FENCE_INSET, f1 = size - FENCE_INSET, gx = size / 2;

  const patches: [number, number, number, string][] = [];
  const rnd = mulberry32(seed + 5);
  for (let k = 0; k < L.dirt; k++) {
    patches.push([0.35 + rnd() * (size - 0.7), 0.35 + rnd() * (size - 0.7), 0.07 + rnd() * 0.1, k % 2 ? '#c4a574' : '#bb9c6c']);
  }
  if (stage >= STAGE.GROWING) {
    for (let k = 0; k < size * 2; k++) {
      patches.push([0.3 + hash01(k, 7, seed) * (size - 0.6), 0.3 + hash01(k, 8, seed) * (size - 0.6), 0.09 + hash01(k, 9, seed) * 0.12, '#80b755']);
    }
    patches.push(...flowerDots(size, f0, size * size * (stage >= STAGE.GROWN ? 4 : 2), seed));
  }
  pasture(m, size, {
    inset: 0.04, grass: stage === STAGE.NEW ? '#98c964' : '#8cc55d', patches, shadows,
    tracks: L.tracks.map(([x0, y0, x1, y1]) => band(x0, y0, x1, y1, 0.12)),
  });

  fence(m, {
    x0: f0, y0: f0, x1: f1, y1: f1,
    gate: { side: 's', at: gx, width: GATE_WIDTH },
    bare: L.bare ? (side, t) => {
      const upTo = L.bare![side as 'e' | 's' | 'n'];
      return upTo !== undefined && t > upTo;
    } : undefined,
  });
  if (stage !== STAGE.NEW) gate(m, 's', f1, gx, GATE_WIDTH, -1, away);

  if (L.shelter) { const [x, y, w, d, h] = L.shelter; shelter(m, x, y, w, d, h, 's', shadows); }
  if (L.trailer) trailer(m, L.trailer[0], L.trailer[1], L.trailer[2], shadows);
  if (L.barn) barn(m, L.barn, shadows);
  if (L.shed) barn(m, L.shed, shadows);
  if (L.house) farmhouse(m, L.house, shadows);
  for (const [x, y, along, rows] of L.hay || []) hayStack(m, x, y, along, rows);
  for (const [x, y, n] of L.wool || []) woolStack(m, x, y, n);
  for (const [x, y, along] of L.trough || []) trough(m, x, y, along);
  if (L.pond) pond(m, L.pond[0], L.pond[1], L.pond[2], seed);
  if (L.pump) windPump(m, L.pump[0], L.pump[1], L.pump[2], shadows);
  if (L.light) yardLight(m, L.light[0], L.light[1]);
  if (L.posts) postPile(m, L.posts[0], L.posts[1]);

  if (!away) {
    // Each sorts by a box round the middle of its body, smaller than their spacing.
    const k = FLOCK_SCALE, r = 0.08 * k;
    for (const s of placeSheep(size, L, seed)) {
      m.add(s.x - r, s.y - r, 0, s.x + r, s.y + r, 0.16 * k, (p) => drawSheep(p, s.x, s.y, 0, s.angle, { pose: s.pose, scale: k }));
    }
  }
}

export function paintSheepFarm(p: Painter, vc: number, size: number, stage: number): void {
  const m = new FarmModel();
  modelSheepFarm(m, vc, size, stage);
  paintParts(p, m, size);
}

// Massing boxes [x, y, w, d, h] of a look, as sprites.js's buildingMassing gives for the others:
// they drive the town's shadows, picking, the selection outline and the height of status icons.
export function sheepFarmMassing(size: number, stage: number): number[][] {
  const L = layout(size, Math.min(stage, STAGE.FLOCK_AWAY));
  const out: number[][] = [[FENCE_INSET, FENCE_INSET, size - 2 * FENCE_INSET, size - 2 * FENCE_INSET, 0.12]];
  if (L.shelter) out.push([L.shelter[0], L.shelter[1], L.shelter[2], L.shelter[3], L.shelter[4] + 0.08]);
  for (const b of [L.barn, L.shed]) if (b) out.push([b.x, b.y, b.w, b.d, b.wallH + b.roofH]);
  if (L.house) out.push([L.house.x, L.house.y, L.house.w, L.house.d, 0.58]);
  if (L.pump) out.push([L.pump[0] - 0.08, L.pump[1] - 0.08, 0.16, 0.16, L.pump[2] + 0.19]);
  return out;
}

// Where the flock leaves and comes home, in the farm's local coordinates at facing 0: the yard
// inside the gate, and the gate itself on the fence line.
export function sheepFarmGate(size: number): { yardX: number; yardY: number; gateX: number; gateY: number } {
  return { yardX: size / 2, yardY: size - 0.5, gateX: size / 2, gateY: size - FENCE_INSET };
}

// How many sheep a farm of this size sends out to trade.
export function flockSize(size: number): number { return size + 3; }

export const SHEEP_FARM_ART: FarmArt = {
  art: ART.SHEEP_FARM, name: 'Sheep Farm', looks: ['New plot', 'Growing', 'Grown', 'Flock out trading'],
  height: (size) => SHEEP_FARM_HEIGHT[size],
  paint: paintSheepFarm,
  massing: sheepFarmMassing,
};
