/* The Petting Farm (3.3), an ordinary result of a sheep farm's trading that replaces the farm on
   the same plot. One look ("Built"), in each farm size:
     2x2  a low white fence with string lights, an arch over the gate with a painted sheep on its
          board, a coin-op feed dispenser, a small red barn, a gift shack with a striped awning, a
          picnic table, hay, and a few sheep and lambs
     3x3  the same with a bigger barn, a shade tree, two picnic tables and more of the flock
     4x4  also a pond, a little pen of lambs, a second tree and three picnic tables
   The gate is in the middle of the south side (+y) at facing 0. At night the string lights, the
   barn lamp and the shack's counter glow when the farm is staffed. */
import { mulberry32 } from '../../core/util.js';
import { barn, flowerDots, gate, hayStack, pasture, pond, trough, type BarnOpts, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt } from './model.ts';
import { feedMachine, gateArch, giftShack, picnicTable, whiteFence, type ShackOpts } from './outcome-parts.ts';
import { drawSheep, type Pose } from './sheep.ts';

const FENCE = 0.08, GATE_W = 0.34;
const HEIGHT: Readonly<Record<number, number>> = { 2: 0.95, 3: 1.0, 4: 1.05 };
const BARN = { axis: 'y', wall: '#b8432f', roof: '#4c535c', gambrel: true, loft: true, lamp: true } as const;
const SHACK = { wall: '#f6e3a1', roof: '#3f7d7f', awning: '#d9534f' } as const;

type Rect = readonly [number, number, number, number];   // x, y, w, d
interface Layout {
  barn: BarnOpts;
  shack: ShackOpts;
  hay: readonly (readonly [number, number, boolean, number])[];
  tables: readonly (readonly [number, number, boolean])[];
  trough: readonly [number, number, boolean];
  trees: readonly (readonly [number, number, number])[];   // x, y, scale
  pond?: readonly [number, number, number];
  pen?: readonly [number, number, number, number];         // x0, y0, x1, y1 of the lambs' pen
  sheep: number; lambs: number; penLambs: number;
  paths: readonly (readonly [number, number, number, number])[];
}

function layout(size: number): Layout {
  if (size === 2) return {
    barn: { x: 0.2, y: 0.18, w: 0.56, d: 0.5, wallH: 0.3, roofH: 0.3, ...BARN },
    shack: { x: 1.3, y: 1.1, w: 0.38, d: 0.26, ...SHACK },
    hay: [[1.38, 0.2, true, 2]], tables: [[0.42, 1.5, true]], trough: [0.9, 0.48, false], trees: [],
    sheep: 3, lambs: 2, penLambs: 0,
    paths: [[1.0, 1.92, 1.0, 1.0], [1.0, 1.0, 0.48, 0.72], [1.0, 1.52, 1.49, 1.42]],
  };
  if (size === 3) return {
    barn: { x: 0.2, y: 0.18, w: 0.66, d: 0.6, wallH: 0.34, roofH: 0.34, ...BARN },
    shack: { x: 1.86, y: 1.86, w: 0.42, d: 0.28, ...SHACK },
    hay: [[2.2, 0.2, true, 3], [2.68, 0.4, false, 2]], tables: [[0.5, 2.3, true], [0.92, 2.6, true]],
    trough: [1.02, 0.42, false], trees: [[2.6, 1.3, 0.95]],
    sheep: 6, lambs: 3, penLambs: 0,
    paths: [[1.5, 2.92, 1.5, 1.4], [1.5, 1.4, 0.53, 0.82], [1.5, 2.32, 2.07, 2.22], [1.5, 2.46, 0.9, 2.46]],
  };
  return {
    barn: { x: 0.22, y: 0.2, w: 0.76, d: 0.7, wallH: 0.38, roofH: 0.38, ...BARN },
    shack: { x: 2.44, y: 2.66, w: 0.46, d: 0.3, ...SHACK },
    hay: [[3.2, 0.22, true, 3], [3.62, 0.5, false, 2]], tables: [[0.55, 3.0, true], [1.0, 3.3, true], [0.55, 3.58, true]],
    trough: [1.16, 0.5, false], trees: [[3.55, 2.3, 1.0], [0.4, 1.9, 0.9]], pond: [2.95, 1.45, 0.36], pen: [1.4, 0.3, 2.3, 0.95],
    sheep: 8, lambs: 3, penLambs: 3,
    paths: [[2.0, 3.92, 2.0, 1.4], [2.0, 1.4, 0.6, 0.92], [2.0, 3.12, 2.67, 3.04], [2.0, 3.3, 1.0, 3.3]],
  };
}

// Footprints of what stands on the plot, for keeping the flock clear of it.
function obstacles(size: number, L: Layout): Rect[] {
  const b = L.barn, s = L.shack, out: Rect[] = [[b.x, b.y, b.w, b.d + 0.08], [s.x, s.y, s.w, s.d + 0.1]];
  for (const [x, y, along] of L.hay) out.push(along ? [x, y, 0.36, 0.075] : [x, y, 0.075, 0.36]);
  for (const [x, y] of L.tables) out.push([x - 0.12, y - 0.12, 0.24, 0.24]);
  const [tx, ty, ta] = L.trough;
  out.push(ta ? [tx, ty, 0.26, 0.08] : [tx, ty, 0.08, 0.26]);
  for (const [x, y] of L.trees) out.push([x - 0.08, y - 0.08, 0.16, 0.16]);
  if (L.pond) out.push([L.pond[0] - L.pond[2], L.pond[1] - L.pond[2], 2 * L.pond[2], 2 * L.pond[2]]);
  if (L.pen) out.push([L.pen[0] - 0.05, L.pen[1] - 0.05, L.pen[2] - L.pen[0] + 0.1, L.pen[3] - L.pen[1] + 0.1]);
  out.push([size / 2 - GATE_W / 2 - 0.06, size - FENCE - 0.4, GATE_W + 0.12, 0.4]);
  out.push([size / 2 - 0.3, size - FENCE - 0.27, 0.1, 0.1]);
  return out;
}

interface PlacedSheep { x: number; y: number; angle: number; pose: Pose; scale: number }

// The flock: grown sheep and lambs, seeded so the farm always shows the same ones, clear of what
// stands on the plot and of each other; lambs in the pen if there is one.
function placeSheep(size: number, L: Layout, seed: number): PlacedSheep[] {
  const rnd = mulberry32(seed), out: PlacedSheep[] = [], blocks = obstacles(size, L);
  const lo = FENCE + 0.17, hi = size - FENCE - 0.17, clear = 0.12;
  const drop = (n: number, x0: number, y0: number, x1: number, y1: number, scale: number, avoid: boolean) => {
    for (let tries = 0, placed = 0; placed < n && tries < 600; tries++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
      if (avoid && blocks.some(([bx, by, bw, bd]) => x > bx - clear && x < bx + bw + clear && y > by - clear && y < by + bd + clear)) continue;
      if (out.some((s) => Math.hypot(s.x - x, s.y - y) < 0.2 * Math.max(scale, s.scale))) continue;
      const r = rnd(), pose: Pose = scale < 1 ? (r < 0.6 ? 'stand' : 'lie') : (r < 0.45 ? 'graze' : r < 0.8 ? 'stand' : 'lie');
      out.push({ x, y, angle: rnd() * Math.PI * 2, pose, scale });
      placed++;
    }
  };
  drop(L.sheep, lo, lo, hi, hi, 1, true);
  drop(L.lambs, lo, lo, hi, hi, 0.66, true);
  if (L.pen) drop(L.penLambs, L.pen[0] + 0.12, L.pen[1] + 0.12, L.pen[2] - 0.12, L.pen[3] - 0.12, 0.66, false);
  return out;
}

// A strip of path between two points, as a polygon.
function band(x0: number, y0: number, x1: number, y1: number, w: number): number[] {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len * w / 2, ny = (x1 - x0) / len * w / 2;
  return [x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny];
}

function modelPettingFarm(m: FarmModel, size: number): void {
  const L = layout(size), seed = size * 131 + 18, shadows: ShadowBox[] = [], gx = size / 2, f1 = size - FENCE;
  const patches: [number, number, number, string][] = [];
  const rnd = mulberry32(seed + 3);
  for (let k = 0; k < size * 2; k++) patches.push([0.3 + rnd() * (size - 0.6), 0.3 + rnd() * (size - 0.6), 0.09 + rnd() * 0.12, '#80b755']);
  patches.push(...flowerDots(size, FENCE, size * size * 4, seed));
  // Flower beds along the front fence either side of the gate.
  const beds = ['#e5484d', '#f4c542', '#e98ad0', '#ffffff', '#9a6be0'];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3 + size * 2; k++) {
      const x = gx + s * (GATE_W / 2 + 0.1 + k * 0.09 + rnd() * 0.03), y = f1 - 0.07 - rnd() * 0.05;
      if (x < FENCE + 0.08 || x > f1 - 0.08) continue;
      patches.push([x, y, 0.022 + rnd() * 0.01, beds[(k + (s > 0 ? 2 : 0)) % beds.length]]);
    }
  }
  pasture(m, size, {
    inset: 0.04, grass: '#8cc55d', patches, shadows,
    tracks: L.paths.map(([x0, y0, x1, y1]) => band(x0, y0, x1, y1, 0.13)),
  });
  for (const [x, y, s] of L.trees) m.add(x - 0.3, y - 0.3, -0.005, x + 0.3, y + 0.3, 0, (p) => { if (!p.night) p.shadowDisc(x, y, 0.15 * s, 0.7 * s, 0); });

  whiteFence(m, { x0: FENCE, y0: FENCE, x1: f1, y1: f1, gate: { side: 's', at: gx, width: GATE_W }, lights: true });
  gate(m, 's', f1, gx, GATE_W, -1, true);
  gateArch(m, f1, gx, GATE_W, '#2f8f5b', shadows);
  if (L.pen) whiteFence(m, { x0: L.pen[0], y0: L.pen[1], x1: L.pen[2], y1: L.pen[3] });

  barn(m, L.barn, shadows);
  giftShack(m, L.shack, shadows);
  for (const [x, y, along, rows] of L.hay) hayStack(m, x, y, along, rows);
  for (const [x, y, along] of L.tables) picnicTable(m, x, y, along);
  trough(m, L.trough[0], L.trough[1], L.trough[2]);
  feedMachine(m, gx - 0.25, f1 - 0.22);
  if (L.pond) pond(m, L.pond[0], L.pond[1], L.pond[2], seed);
  for (const [x, y, s] of L.trees) {
    const r = 0.17 * s;
    m.add(x - r, y - r, 0, x + r, y + r, 0.6 * s, (p) => p.tree(x, y, 1, s, Math.round(x * 31 + y * 17), 0));
  }
  for (const s of placeSheep(size, L, seed)) {
    const r = 0.12 * s.scale;
    m.add(s.x - r, s.y - r, 0, s.x + r, s.y + r, 0.16 * s.scale, (p) => drawSheep(p, s.x, s.y, 0, s.angle, { pose: s.pose, scale: s.scale }));
  }
}

// Massing boxes [x, y, w, d, h]: the fence round the plot, the barn, the shack and the gate arch.
function pettingFarmMassing(size: number): number[][] {
  const L = layout(size), b = L.barn, s = L.shack;
  return [
    [FENCE, FENCE, size - 2 * FENCE, size - 2 * FENCE, 0.12],
    [b.x, b.y, b.w, b.d, b.wallH + b.roofH],
    [s.x, s.y, s.w, s.d, 0.42],
    [size / 2 - GATE_W / 2 - 0.05, size - FENCE - 0.02, GATE_W + 0.1, 0.04, 0.52],
  ];
}

export const PETTING_FARM_ART: FarmArt = {
  art: ART.PETTING_FARM, name: 'Petting Farm', looks: ['Built'],
  height: (size) => HEIGHT[size],
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelPettingFarm(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => pettingFarmMassing(size),
};
