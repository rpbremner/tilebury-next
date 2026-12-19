/* The Evil Research Lab's plan at each size, shared by its sprite (lab.ts) and its effects
   (lab-fx.ts): where the concrete block, its vents, doors and roof gear, the gatehouse, the lot
   and the fence stand, and the banks of ground fog that roll out of the vents. Local coordinates
   at facing 0, the gate on the south side (+y). */
import { hash01 } from '../../core/util.js';
import type { Side } from './outcome-parts.ts';

export interface Box { x: number; y: number; w: number; d: number; h: number }
export interface Vent { side: Side; u: number }
type Quad = readonly [number, number, number, number];

export interface LabLayout {
  block: Box;
  door: number;                       // the loading door's center along the south face
  pdoor: number;                      // the steel side door
  vents: readonly Vent[];             // louvered vents low on the walls, where the fog comes out
  slits: readonly Quad[];             // roof slits, x, y, w, d
  hvac: readonly (readonly [number, number, number, number, number])[];   // x, y, w, d, h on the roof
  stacks: readonly Quad[];            // cx, cy, r, height above the roof
  fan: readonly [number, number, number];        // a round exhaust fan on the roof: cx, cy, r
  antenna: readonly [number, number, number];    // x, y, height above the roof
  dish?: readonly [number, number, number];      // a dish on the roof: cx, cy, r
  annex?: Box & { fans: readonly (readonly [number, number, number])[] };
  tanks: readonly Quad[];             // upright gas tanks: cx, cy, r, h
  gate: number;                       // the gate's center along the south fence
  booth: Quad;                        // the gatehouse, east of the gate
  lot: Quad;                          // asphalt: x0, y0, x1, y1
  stalls: readonly number[];          // stall lines along x
  stallY: readonly [number, number];
  cars: readonly (readonly [number, number, string, boolean])[];   // cx, cy, color, a van
  lights: readonly (readonly [number, number])[];
  signs: readonly (readonly [number, 'notice' | 'hazard'])[];       // along the south fence
}

export const FENCE = 0.07, FENCE_H = 0.27, GATE_W = 0.4, PARAPET = 0.04;
// Sprite canvas height per size: the antenna's tip and its light.
export const LAB_HEIGHT: Readonly<Record<number, number>> = { 2: 1.25, 3: 1.55, 4: 1.85 };

const DARK = ['#2e3238', '#3b4149', '#24272b', '#4a5058'];

const LAYOUTS: Readonly<Record<number, LabLayout>> = {
  2: {
    block: { x: 0.2, y: 0.2, w: 1.18, d: 0.92, h: 0.6 },
    door: 1.06, pdoor: 0.4,
    vents: [{ side: 's', u: 0.68 }, { side: 'e', u: 0.62 }, { side: 'w', u: 0.66 }, { side: 'n', u: 0.5 }, { side: 'n', u: 1.06 }],
    slits: [[0.62, 0.5, 0.56, 0.055], [0.62, 0.78, 0.56, 0.055]],
    hvac: [[0.3, 0.3, 0.24, 0.18, 0.1]], stacks: [[0.36, 0.95, 0.035, 0.24]], fan: [0.42, 0.68, 0.075],
    antenna: [1.22, 0.36, 0.54],
    tanks: [],
    gate: 1.5, booth: [1.72, 1.6, 0.18, 0.2],
    lot: [0.12, 1.3, 0.92, 1.88], stalls: [0.16, 0.4, 0.64, 0.88], stallY: [1.38, 1.8],
    cars: [[0.28, 1.6, DARK[0], false], [0.76, 1.6, '#e7e7e1', true]],
    lights: [[0.1, 1.24]], signs: [[0.4, 'hazard'], [1.0, 'notice']],
  },
  3: {
    block: { x: 0.22, y: 0.22, w: 1.78, d: 1.4, h: 0.72 },
    door: 1.6, pdoor: 0.48,
    vents: [{ side: 's', u: 1.0 }, { side: 'e', u: 1.36 }, { side: 'w', u: 0.6 }, { side: 'w', u: 1.28 }, { side: 'n', u: 0.7 }, { side: 'n', u: 1.5 }],
    slits: [[0.78, 0.55, 0.98, 0.06], [0.78, 0.86, 0.98, 0.06], [0.78, 1.17, 0.98, 0.06]],
    hvac: [[0.34, 0.34, 0.3, 0.22, 0.12], [0.34, 1.2, 0.26, 0.22, 0.1]], stacks: [[0.48, 0.86, 0.04, 0.3]], fan: [1.84, 1.44, 0.08],
    antenna: [1.84, 0.38, 0.72], dish: [0.52, 1.0, 0.1],
    annex: { x: 2.2, y: 0.3, w: 0.62, d: 0.8, h: 0.36, fans: [[2.51, 0.7, 0.19]] },
    tanks: [[2.54, 1.42, 0.14, 0.5]],
    gate: 2.15, booth: [2.42, 2.5, 0.2, 0.24],
    lot: [0.12, 1.86, 1.62, 2.88], stalls: [0.16, 0.44, 0.72, 1.0, 1.28, 1.56], stallY: [2.12, 2.6],
    cars: [[0.3, 2.36, DARK[0], false], [0.58, 2.36, '#e7e7e1', true], [1.14, 2.36, DARK[2], false]],
    lights: [[0.1, 1.8], [1.62, 2.9]], signs: [[0.7, 'notice'], [1.45, 'hazard']],
  },
  4: {
    block: { x: 0.25, y: 0.25, w: 2.4, d: 1.9, h: 0.85 },
    door: 2.15, pdoor: 0.62,
    vents: [{ side: 's', u: 1.2 }, { side: 'e', u: 1.95 }, { side: 'w', u: 0.75 }, { side: 'w', u: 1.65 }, { side: 'n', u: 0.85 }, { side: 'n', u: 1.85 }],
    slits: [[0.95, 0.6, 1.4, 0.065], [0.95, 0.95, 1.4, 0.065], [0.95, 1.3, 1.4, 0.065], [0.95, 1.65, 1.4, 0.065]],
    hvac: [[0.38, 0.38, 0.34, 0.26, 0.14], [0.38, 1.72, 0.3, 0.24, 0.12]], stacks: [[0.56, 1.2, 0.045, 0.38], [0.72, 1.36, 0.035, 0.28]],
    fan: [1.62, 1.96, 0.09], antenna: [2.46, 0.44, 0.85], dish: [2.34, 1.86, 0.13],
    annex: { x: 2.86, y: 0.3, w: 0.88, d: 1.0, h: 0.42, fans: [[3.1, 0.8, 0.17], [3.5, 0.8, 0.17]] },
    tanks: [[3.12, 1.64, 0.15, 0.62], [3.5, 1.64, 0.15, 0.62]],
    gate: 2.9, booth: [3.2, 3.48, 0.22, 0.26],
    lot: [0.12, 2.5, 2.36, 3.88], stalls: [0.16, 0.44, 0.72, 1.0, 1.28, 1.56, 1.84, 2.12], stallY: [2.66, 3.14],
    cars: [[0.3, 2.9, DARK[0], false], [0.58, 2.9, DARK[1], false], [1.14, 2.9, '#e7e7e1', true], [1.7, 2.9, DARK[2], false], [1.98, 2.9, DARK[3], false]],
    lights: [[0.1, 2.44], [2.4, 3.9]], signs: [[0.8, 'notice'], [1.9, 'hazard']],
  },
};

export function labLayout(size: number): LabLayout { return LAYOUTS[size] || LAYOUTS[2]; }

// Where a vent sits on its wall: x, y at its foot and the outward direction.
export function ventAt(L: LabLayout, v: Vent): [number, number, number, number] {
  const B = L.block;
  if (v.side === 's') return [v.u, B.y + B.d, 0, 1];
  if (v.side === 'n') return [v.u, B.y, 0, -1];
  if (v.side === 'e') return [B.x + B.w, v.u, 1, 0];
  return [B.x, v.u, -1, 0];
}

// Each vent's foot and outward direction, and its lane's offset in the waves of fog (the lanes go
// in the order of the vents).
export interface VentSpot { x: number; y: number; nx: number; ny: number; phase: number }
const ventCache = new Map<number, VentSpot[]>();
export function ventSpots(size: number): readonly VentSpot[] {
  let spots = ventCache.get(size);
  if (!spots) {
    const L = labLayout(size);
    spots = L.vents.map((v, i) => {
      const [x, y, nx, ny] = ventAt(L, v);
      return { x, y, nx, ny, phase: lanePhase(size, i) };
    });
    ventCache.set(size, spots);
  }
  return spots;
}

function lanePhase(size: number, lane: number): number { return lane * 0.53 + hash01(lane, size, 41) * 0.6; }

// Boxes that hide what lies behind them, [x, y, w, d, h]: the block, the annex, the tanks and the
// gatehouse.
export function occluders(size: number): number[][] {
  const L = labLayout(size), B = L.block, out: number[][] = [[B.x, B.y, B.w, B.d, B.h + PARAPET]];
  if (L.annex) out.push([L.annex.x, L.annex.y, L.annex.w, L.annex.d, L.annex.h]);
  for (const [cx, cy, r, h] of L.tanks) out.push([cx - r, cy - r, 2 * r, 2 * r, h + r * 0.8]);
  const [bx, by, bw, bd] = L.booth;
  out.push([bx, by, bw, bd, 0.25]);
  return out;
}

// ---- Fog --------------------------------------------------------------------------------

// A bank of ground fog: a soft patch that stays put while waves of fog roll through it, so that it
// can be hidden exactly where the building stands in front of it in every view.
export interface Bank {
  x: number; y: number;
  s: number;        // tiles from its vent, along its lane
  len: number;      // the lane's length
  r: number;        // radius in tiles
  phase: number;    // the lane's offset in its waves, in tiles
  green: number;    // how much of the lab's green light it catches at night, 0-1
  seed: number;
  vent: number;     // the vent it rolls from (vents, then the loading door)
}

// The lanes the fog rolls along: out of each vent, under the fence, and (on the south side) out
// over the road in front, with the loading door's seep running down the drive and out of the gate.
function lanes(size: number, L: LabLayout): number[][][] {
  const B = L.block, e = size, out: number[][][] = [];
  let south = 0;
  for (const v of L.vents) {
    const [px, py] = ventAt(L, v);
    if (v.side === 's') {
      const dir = south++ % 2 === 0 ? -1 : 1;
      out.push([[px, py + 0.1], [px, e + 0.42], [px + dir * 1.6, e + 0.6]]);
    } else if (v.side === 'e') out.push([[px + 0.1, py], [e + 0.3, py + 0.1], [e + 0.5, Math.min(py + 1.45, e + 0.35)]]);
    else if (v.side === 'w') out.push([[px - 0.1, py], [-0.3, py + 0.1], [-0.5, Math.min(py + 1.45, e + 0.35)]]);
    else out.push([[px, py - 0.1], [px + 0.1, -0.45], [px + 0.35, -0.72]]);
  }
  out.push([[L.door, B.y + B.d + 0.1], [L.gate, e - 0.35], [L.gate, e + 0.45], [L.gate + 1.7, e + 0.62]]);
  return out;
}

function distToBlock(B: Box, x: number, y: number): number {
  const dx = Math.max(B.x - x, 0, x - B.x - B.w), dy = Math.max(B.y - y, 0, y - B.y - B.d);
  return Math.hypot(dx, dy);
}

const bankCache = new Map<number, Bank[]>();
export function fogBanks(size: number): readonly Bank[] {
  let banks = bankCache.get(size);
  if (banks) return banks;
  banks = [];
  const L = labLayout(size), sp = 0.28 + 0.03 * (size - 2);
  lanes(size, L).forEach((pts, lane) => {
    const seg: number[] = [0];
    for (let k = 1; k < pts.length; k++) seg.push(seg[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const len = seg[seg.length - 1], phase = lanePhase(size, lane);
    for (let s = 0; s <= len + 1e-6; s += Math.min(0.5, sp * (1 + 0.16 * s))) {
      let k = 1;
      while (k < seg.length - 1 && seg[k] < s) k++;
      const t = (s - seg[k - 1]) / (seg[k] - seg[k - 1] || 1);
      const x = pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, y = pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t;
      const d = distToBlock(L.block, x, y);
      banks!.push({
        x, y, s, len, r: Math.min(0.62, 0.26 + 0.12 * s), phase, seed: banks!.length,
        green: 0.15 + 0.85 * Math.max(0, 1 - d / 1.25), vent: lane,
      });
    }
  });
  bankCache.set(size, banks);
  return banks;
}
