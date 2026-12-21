/* The two 3x3 yards.

   Wrecking Yard: outdoor salvage on cheap outer land. A patchwork sheet-metal fence round a dirt
   yard; wrecked cars stacked along the back fence and the west side; a red material handler on
   tracks swinging a round electromagnet over a yellow baler that presses cars into colored cubes,
   stacked in front of it; a scrap heap, tire stacks, a site cabin at the gate and two yard lights.
   Open: a car just lifted on the magnet. Busy: the car over the open baler, more cubes. Closed:
   the magnet resting on the baler. Event: a flatbed of cubes leaving by the gate.

   Freight Yard: a long cross-dock warehouse with dock doors along both sides, tractor-trailers
   backed into them, a gatehouse with a barrier arm, a stack of shipping containers and tall yard
   lights. Open: trucks at about half the doors. Busy: nearly every door and a truck at the gate.
   Closed: two trailers left at the doors, no cabs. Event: every door and a line at the gate. */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Stage } from './art.ts';
import {
  C, CAR_PAINT, allSides, block, fence, floodMast, glowAt, lines, lot, pane, people, rollDoor, span, staffLit, vehicle,
  type DistrictModel, type Painter, type Side,
} from './kit.ts';

// Faded, sun-beaten car paints for wrecks and cubes.
const FADED = ['#a85a4f', '#5f7fa8', '#c9c6bd', '#4a4d52', '#b8964f', '#5d8a64', '#7d6491', '#8f969e', '#9a6a3f'] as const;

// A wreck: a flattened body with a crumpled cabin, lengthwise along x or y, at height z.
function wreck(m: DistrictModel, cx: number, cy: number, z: number, alongX: boolean, hex: string, mass = false): void {
  const L = 0.32, W = 0.16, w = alongX ? L : W, d = alongX ? W : L, x = cx - w / 2, y = cy - d / 2;
  m.add(x, y, z, x + w, y + d, z + 0.1, (p) => {
    p.box(x, y, z, w, d, 0.055, hex, { top: hex });
    const kw = alongX ? 0.15 : w - 0.04, kd = alongX ? d - 0.04 : 0.15, off = 0.02;
    p.box(cx - kw / 2 + (alongX ? off : 0), cy - kd / 2 + (alongX ? 0 : off), z + 0.055, kw, kd, 0.035, '#3a4048', { top: hex });
    if (p.B >= 56) p.disc(cx - (alongX ? 0.09 : 0), cy - (alongX ? 0 : 0.09), z + 0.0565, 0.03, p.rgba('#5a3a2a', 0.35));
  });
  if (mass) m.mark(x, y, w, d, z + 0.1);
}

// Crushed-car cubes in a stepped pile: `cols` along x, two deep along y, `layers` high.
function cubes(m: DistrictModel, x: number, y: number, cols: number, layers: number, seed: number): void {
  const S = 0.12, g = 0.01;
  for (let l = 0; l < layers; l++) {
    const n = cols - l;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < n; c++) {
        const bx = x + (c + l * 0.5) * (S + g), by = y + r * (S + g), hex = FADED[hashInt(c + l * 5, r, seed) % FADED.length];
        const face = (p: Painter, side: Side) => {
          if (p.B < 48) return;
          const [plane, lo, hi] = span(side, bx, by, S, S);
          for (const f of [0.3, 0.62]) p.wall(side, plane, lo + 0.01, hi - 0.01, l * S + S * f, l * S + S * f + 0.008, p.rgba('#2a2420', 0.35));
        };
        m.box(bx, by, l * S, S, S, S, hex, { faces: allSides(face) });
      }
    }
  }
  m.mark(x, y, cols * (S + g), 2 * (S + g), layers * S);
}

function wreckingYard(m: DistrictModel, v: number, st: Stage): void {
  lot(m, C.dirt, (p) => {
    // The drive from the gate to the baler, oil stains and tire tracks.
    p.poly([2.08, 2.94, 0.004, 2.52, 2.94, 0.004, 2.4, 1.38, 0.004, 1.4, 1.38, 0.004, 1.4, 1.1, 0.004, 2.0, 1.1, 0.004], p.col('#c6b89c'));
    for (let k = 0; k < 7; k++) p.disc(0.5 + hash01(k, 1, 31) * 2, 0.6 + hash01(k, 2, 31) * 2, 0.005, 0.05 + hash01(k, 3, 31) * 0.06, p.rgba('#3a3028', 0.22));
    lines(p, [2.2, 2.9, 2.12, 1.5, 2.36, 2.9, 2.28, 1.5], 0.006, '#9c8c70', 0.01);
  });
  fence(m, { x0: 0.06, y0: 0.06, x1: 2.94, y1: 2.94, h: 0.22, kind: 'panel', gate: { side: 's', at: 2.3, width: 0.5 },
    colors: v === 0 ? ['#9aa1a6', '#8c5f45', '#a6aeb4', '#7b8a98', '#a3754f'] : ['#7d8a7a', '#8c5f45', '#9aa1a6', '#6f7a86'] });
  for (const [x, y, w, d] of [[0.06, 0.05, 2.88, 0.02], [0.06, 2.93, 1.98, 0.02], [0.05, 0.06, 0.02, 2.88], [2.93, 0.06, 0.02, 2.88]]) m.mark(x, y, w, d, 0.22);

  // Wrecks stacked along the back fence and down the west side.
  const busy = st.busy ? 1 : 0;
  for (let k = 0; k < 7; k++) {
    const cx = 0.32 + k * 0.36, layers = Math.min(3, 1 + (hashInt(k, 7, v) % 3) + busy);
    for (let l = 0; l < layers; l++) wreck(m, cx, 0.22, l * 0.1, true, FADED[hashInt(k, l, 3 + v) % FADED.length]);
  }
  m.mark(0.16, 0.14, 2.48, 0.16, 0.3);
  for (let k = 0; k < 4; k++) {
    const cy = 0.62 + k * 0.38, layers = 1 + (hashInt(k, 11, v) & 1);
    for (let l = 0; l < layers; l++) wreck(m, 0.22, cy, l * 0.1, false, FADED[hashInt(k, l, 9 + v) % FADED.length]);
  }
  m.mark(0.14, 0.46, 0.16, 1.48, 0.2);

  // The baler and its cubes.
  const lidOpen = st.busy;
  const baler = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, 1.5, 0.62, 0.6, 0.3), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0.0, 0.035, p.col('#3a3f45', shade));
    if (side === 's' || side === 'n') {
      for (let u = lo + 0.08; u < hi - 0.04; u += 0.12) p.wall(side, plane, u, u + 0.02, 0.04, 0.17, p.col('#b8902c', shade));
    }
  };
  m.solid(1.5, 0.62, 0, 0.6, 0.3, 0.17, '#e0b13a', { faces: allSides(baler), top: lidOpen ? '#3a3530' : '#cda134' });
  m.solid(2.12, 0.66, 0, 0.12, 0.22, 0.24, '#4a5058', { faces: allSides((p, side) => {
    if (side !== 's' && side !== 'e') return;
    const [plane, lo, hi] = span(side, 2.12, 0.66, 0.12, 0.22);
    p.wall(side, plane, lo + 0.03, hi - 0.03, 0.12, 0.19, staffLit(p) ? p.lit('#ffe2a0') : p.col('#7fa6c0', p.shadeOf(side)));
  }) });
  if (lidOpen) {
    m.add(1.5, 0.6, 0.17, 2.1, 0.64, 0.32, (p) => p.poly([1.52, 0.62, 0.17, 2.08, 0.62, 0.17, 2.08, 0.62, 0.32, 1.52, 0.62, 0.32], p.col('#cda134', p.visible('s') ? 0.95 : 0.8)));
  }
  cubes(m, 2.26, 1.08, 3 + busy, 2 + busy, 17 + v);

  // The scrap heap.
  m.add(2.3, 0.45, 0, 2.86, 1.0, 0.28, (p) => {
    const blobs: [number, number, number, number, string][] = [
      [2.45, 0.6, 0.06, 0.12, '#6b5a4a'], [2.7, 0.62, 0.05, 0.1, '#7d6a58'], [2.56, 0.78, 0.07, 0.16, '#5f5248'],
      [2.42, 0.86, 0.05, 0.1, '#8a7a68'], [2.72, 0.84, 0.06, 0.12, '#6b5a4a'], [2.58, 0.66, 0.1, 0.13, '#7a6a5a'],
    ];
    for (const [x, y, z, r, hex] of blobs) p.blob(x, y, z, r, hex);
    if (p.B >= 40) {
      p.box(2.5, 0.72, 0.16, 0.08, 0.05, 0.03, FADED[(v + 1) % FADED.length]);
      p.box(2.64, 0.8, 0.12, 0.06, 0.08, 0.025, FADED[(v + 4) % FADED.length]);
    }
  });
  m.mark(2.32, 0.5, 0.52, 0.46, 0.26);

  // The material handler: tracks, a red house with its cab, the boom and stick over the baler.
  m.solid(0.95, 1.48, 0, 0.46, 0.32, 0.07, '#2f3237', { top: '#3a3d42' });
  m.solid(1.0, 1.52, 0.07, 0.36, 0.24, 0.22, '#c8362c', { faces: allSides((p, side) => {
    if (side !== 's' && side !== 'e') return;
    const [plane, lo, hi] = span(side, 1.0, 1.52, 0.36, 0.24);
    p.wall(side, plane, side === 's' ? hi - 0.13 : lo + 0.03, side === 's' ? hi - 0.02 : lo + 0.12, 0.15, 0.27, staffLit(p) ? p.lit('#ffe7a3') : p.col('#7fa6c0', p.shadeOf(side)));
  }), top: '#d4473c' });
  const [ex, ey, ez] = [1.62, 1.0, 1.42], [tx, ty, tz] = [1.8, 0.77, 1.18];
  m.add(1.08, 0.74, 0.29, 1.86, 1.62, 1.5, (p) => {
    const lw = Math.max(1.4, p.B * 0.03), dark = p.col('#8f2a22');
    p.line(1.18, 1.56, 0.29, ex, ey, ez, dark, lw * 1.15);
    p.line(1.18, 1.56, 0.29, ex, ey, ez, p.col('#c8362c'), lw * 0.8);
    p.line(ex, ey, ez, tx, ty, tz, dark, lw * 0.9);
    p.line(ex, ey, ez, tx, ty, tz, p.col('#c8362c'), lw * 0.6);
    p.line(1.28, 1.45, 0.29, 1.46, 1.2, 0.95, p.col('#c9ccd0'), Math.max(1, lw * 0.35));
  });
  m.mark(1.74, 0.72, 0.1, 0.1, 1.45);
  // The magnet on its chain, with a car when it has one.
  const magZ = st.closed ? 0.33 : st.busy ? 0.62 : 0.72, carried = !st.closed;
  m.add(tx - 0.17, ty - 0.11, magZ - (carried ? 0.16 : 0), tx + 0.17, ty + 0.11, tz, (p) => {
    p.line(tx, ty, tz, tx, ty, magZ + 0.05, p.col('#3a3d42'), Math.max(1, p.B * 0.012));
    if (carried) {
      const hex = FADED[(v + 2) % FADED.length];
      p.box(tx - 0.16, ty - 0.08, magZ - 0.15, 0.32, 0.16, 0.07, hex);
      p.box(tx - 0.08, ty - 0.065, magZ - 0.08, 0.16, 0.13, 0.04, '#3a4048', { top: hex });
    }
    p.cylinder(tx, ty, magZ - 0.03, magZ + 0.035, 0.1, '#33363b', true);
    p.disc(tx, ty, magZ + 0.036, 0.05, p.col('#6f757c'));
    if (p.night && p.lights && !st.closed) glowAt(p, tx, ty, magZ - 0.03, 0.12, '#a0c8ff', 0.3);
  });

  // Tires in stacks, a site cabin at the gate, a worker in a hard hat.
  m.add(0.32, 2.42, 0, 0.82, 2.86, 0.16, (p) => {
    for (const [x, y, n] of [[0.42, 2.52, 4], [0.6, 2.62, 3], [0.46, 2.74, 2], [0.72, 2.76, 4]] as const) {
      for (let k = 0; k < n; k++) {
        p.cylinder(x, y, k * 0.034, k * 0.034 + 0.03, 0.07, '#26282b', true);
        p.disc(x, y, k * 0.034 + 0.031, 0.032, p.col('#121314'));
      }
    }
  });
  m.mark(0.34, 2.44, 0.46, 0.4, 0.14);
  block(m, 2.52, 1.62, 0, 0.34, 0.46, 0.24, '#e3dccb', {
    top: '#c9c3b7',
    bands: [[0.2, 0.24, '#2f5f9f']],
    windows: { z0: 0.1, z1: 0.19, every: 0.16, lit: 0.95, sides: ['w', 'n', 's', 'e'] },
    doors: [{ side: 'w', u: 1.9, half: 0.04, h: 0.17, hex: '#2f5f9f' }],
  });
  if (!st.closed) people(m, [[2.44, 2.18, 12]], 0, { shirt: '#e8833a', hat: '#f2c230' });
  floodMast(m, 0.2, 2.78, 1.0, true, true);
  floodMast(m, 2.82, 0.36, 1.0, true, true);

  if (st.event) {
    // A flatbed with a load of cubes, leaving by the gate.
    vehicle(m, 2.3, 2.18, 2, { L: 0.66, W: 0.2, H: 0.05, body: '#6f757c', cab: { L: 0.17, H: 0.17, body: '#3f7fd6' } });
    m.add(2.21, 1.86, 0.08, 2.39, 2.32, 0.32, (p) => {
      for (let r = 0; r < 3; r++) for (let l = 0; l < 2 - (r & 1); l++) {
        p.box(2.23 + l * 0.0, 1.88 + r * 0.14, 0.08 + l * 0.12, 0.12, 0.12, 0.12, FADED[(r * 3 + l + v) % FADED.length]);
      }
    });
  }
}

export const WRECKING_YARD = defineDistrict({
  key: 'wrecking_yard', name: 'Wrecking Yard', family: 'industry', size: 3, height: 1.7, variants: 2,
  stages: ['Magnet lifting a wreck', 'Wreck over the open baler, cubes piling up', 'Magnet down, yard still', 'Flatbed of cubes leaving'],
  front: 'The gate and drive are on +y, at the east end.',
  lit: 'staff',
  build: wreckingYard,
});

// ---- Freight Yard --------------------------------------------------------------------------------

const TRAILERS = ['#eceae4', '#dfe3e6', '#f2efe6', '#d9dcd5'] as const;
const STRIPES = ['#d64545', '#2f6fbf', '#3f8a4c', '#e8833a', '#2e3238'] as const;
const DOCK = { x: 0.3, y: 1.02, w: 2.4, d: 0.48, h: 0.4 };
const DOORS = [0.45, 0.75, 1.05, 1.35, 1.65, 1.95, 2.25, 2.55];

function semi(m: DistrictModel, x: number, door: 'n' | 's', k: number, cab: boolean): void {
  const L = cab ? 0.74 : 0.56, dir = door === 's' ? 2 : 0;
  const cy = door === 's' ? DOCK.y + DOCK.d + 0.02 + L / 2 : DOCK.y - 0.02 - L / 2;
  vehicle(m, x, cy, dir, {
    L, W: 0.19, H: 0.24, body: TRAILERS[k % TRAILERS.length], roof: '#f4f2ec', stripe: [0.2, 0.235, STRIPES[k % STRIPES.length]],
    cab: cab ? { L: 0.16, H: 0.2, body: CAR_PAINT[(k * 3 + 1) % CAR_PAINT.length] } : undefined,
  }, true);
}

function freightYard(m: DistrictModel, v: number, st: Stage): void {
  lot(m, C.asphalt, (p) => {
    const bays: number[] = [];
    for (const u of DOORS) {
      bays.push(u - 0.13, DOCK.y + DOCK.d + 0.02, u - 0.13, 2.3, u + 0.13, DOCK.y + DOCK.d + 0.02, u + 0.13, 2.3);
      bays.push(u - 0.13, 0.22, u - 0.13, DOCK.y - 0.02, u + 0.13, 0.22, u + 0.13, DOCK.y - 0.02);
    }
    lines(p, bays, 0.005, '#e9e6dc', 0.008);
    lines(p, [0.08, 2.42, 2.92, 2.42], 0.005, '#e8c547', 0.012);
    p.flat(0.4, 2.82, 0.0045, 0.6, 0.12, p.col('#5d636b'));
  });
  // The cross-dock: dock doors along both long sides, shut where no truck stands.
  const docked = new Set<string>();
  const southAt = st.closed ? [1, 4] : st.busy ? [0, 1, 2, 3, 4, 6, 7] : [1, 3, 4, 6];
  const northAt = st.closed ? [] : st.busy ? [0, 2, 3, 5, 6] : [2, 5];
  for (const k of southAt) docked.add(`s${k}`);
  for (const k of northAt) docked.add(`n${k}`);
  const dockFace = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, DOCK.x, DOCK.y, DOCK.w, DOCK.d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0.33, 0.37, p.col(v === 0 ? '#2f5f9f' : '#c0392b', shade));
    if (side === 'n' || side === 's') {
      DOORS.forEach((u, k) => {
        const open = docked.has(`${side}${k}`) && !st.closed;
        p.wall(side, plane, u - 0.115, u + 0.115, 0.08, 0.31, p.col('#2a2c30', shade));
        rollDoor(p, side, plane, u, 0.09, 0.1, 0.29, open ? 0.92 : 0, '#ffe0a0');
        p.wall(side, plane, u - 0.1, u - 0.07, 0.05, 0.09, p.col('#1d1f22', shade));
        p.wall(side, plane, u + 0.07, u + 0.1, 0.05, 0.09, p.col('#1d1f22', shade));
        if (staffLit(p)) p.wall(side, plane, u - 0.02, u + 0.02, 0.31, 0.325, p.lit('#fff1c2'));
      });
    } else {
      p.wall(side, plane, lo + 0.12, lo + 0.2, 0, 0.2, p.col('#5d6168', shade));
      for (let k = 0; k < 2; k++) p.wall(side, plane, lo + 0.26 + k * 0.1, lo + 0.33 + k * 0.1, 0.18, 0.27, pane(p, side, k, 0.9));
    }
  };
  m.solid(DOCK.x, DOCK.y, 0, DOCK.w, DOCK.d, DOCK.h, '#e4dfd3', { faces: allSides(dockFace), top: '#c4c6c4' });
  m.box(0.7, 1.14, DOCK.h, 0.24, 0.2, 0.08, '#a9aeb3');
  m.box(1.9, 1.14, DOCK.h, 0.24, 0.2, 0.08, '#a9aeb3');

  southAt.forEach((k) => semi(m, DOORS[k], 's', k + v, !st.closed));
  northAt.forEach((k) => semi(m, DOORS[k], 'n', k + 2 + v, true));

  // The gatehouse and its barrier, raised for a truck when the yard is busy.
  block(m, 0.1, 2.5, 0, 0.22, 0.24, 0.22, '#e8e4da', {
    top: '#9aa0a6', bands: [[0.18, 0.22, '#2f5f9f']],
    windows: { z0: 0.09, z1: 0.18, every: 0.1, fx: 0.8, lit: 1, sides: ['e', 's', 'n', 'w'] },
  });
  const raised = st.busy;
  m.add(0.33, 2.6, 0, 0.95, 2.66, 0.62, (p) => {
    p.box(0.33, 2.61, 0, 0.04, 0.04, 0.1, '#e8e4da');
    const lw = Math.max(1.2, p.B * 0.014), x1 = raised ? 0.48 : 0.92, z1 = raised ? 0.58 : 0.09;
    for (let k = 0; k < 6; k++) {
      const t0 = k / 6, t1 = (k + 1) / 6;
      p.line(0.35 + (x1 - 0.35) * t0, 2.63, 0.09 + (z1 - 0.09) * t0, 0.35 + (x1 - 0.35) * t1, 2.63, 0.09 + (z1 - 0.09) * t1, p.col(k % 2 ? '#f4f1ea' : '#d0312d'), lw);
    }
  });
  if (raised) {
    vehicle(m, 0.75, 2.8, 1, { L: 0.74, W: 0.19, H: 0.24, body: TRAILERS[v], roof: '#f4f2ec', stripe: [0.2, 0.235, STRIPES[(3 + v) % STRIPES.length]],
      cab: { L: 0.16, H: 0.2, body: CAR_PAINT[(5 + v) % CAR_PAINT.length] } }, true);
  }
  if (st.event) {
    vehicle(m, 1.6, 2.8, 1, { L: 0.74, W: 0.19, H: 0.24, body: TRAILERS[(v + 2) % 4], roof: '#f4f2ec', stripe: [0.2, 0.235, STRIPES[(1 + v) % STRIPES.length]],
      cab: { L: 0.16, H: 0.2, body: CAR_PAINT[(2 + v) % CAR_PAINT.length] } }, true);
  }

  // Shipping containers, two high, at the yard's east end.
  const BOXES = ['#c8462f', '#2f6fbf', '#3f8a4c', '#e08a2a', '#7d8a98', '#c8462f'];
  const box = (x: number, y: number, z: number, hex: string) => {
    const ribs = (p: Painter, side: Side) => {
      if (p.B < 56) return;
      const [plane, lo, hi] = span(side, x, y, 0.62, 0.14);
      for (let u = lo + 0.03; u < hi - 0.01; u += 0.035) p.wall(side, plane, u, u + 0.006, z + 0.01, z + 0.13, p.rgba('#1d1f22', 0.25));
    };
    m.box(x, y, z, 0.62, 0.14, 0.14, hex, { faces: allSides(ribs) });
  };
  if (!st.event) {
    box(2.24, 2.5, 0, BOXES[v]); box(2.24, 2.66, 0, BOXES[v + 1]);
    box(2.24, 2.5, 0.14, BOXES[v + 2]); box(2.24, 2.66, 0.14, BOXES[v + 3]);
    m.mark(2.24, 2.5, 0.62, 0.3, 0.28);
  }
  for (const [x, y] of [[0.14, 0.16], [2.86, 0.16], [0.14, 1.96], [2.86, 1.96]] as const) floodMast(m, x, y, 1.08, true, true);
  if (!st.closed) people(m, [[0.38, 2.42, 21], [1.18, 1.56, 6]], 0, { shirt: '#e8c547' });
}

export const FREIGHT_YARD = defineDistrict({
  key: 'freight_yard', name: 'Freight Yard', family: 'industry', size: 3, height: 1.2, variants: 2,
  stages: ['Trucks at half the dock doors', 'Nearly every door busy, a truck at the gate', 'Trailers parked, no cabs', 'Every door busy, a line at the gate'],
  front: 'The gate and gatehouse face +y at the west end.',
  lit: 'staff',
  build: freightYard,
});
