/* The industrial plants.

   Cannery: a cream processing hall with a red trim and roof ventilators, a loading dock where a
   farm truck unloads crates of produce, a row of steel retorts, pallets of cases and a water
   tower painted as a giant can with the produce on its label. Open: a truck of crates at the dock.
   Busy: steam from the ventilators and a forklift with a pallet. Closed: the dock empty and shut.
   Event: two trucks at harvest. Looks: tomatoes, sweet corn, peaches.

   Cement Works: backed against a quarry face cut in two benches into the rising ground behind
   it, with an excavator on the lower bench, a ramp, a crusher and a limestone pile, a preheater
   tower of steel decks and cyclones, a long rotary kiln on piers glowing at its burner end at
   night, a banded stack, three cement silos and a lab. Open: a loaded dump truck at the crusher.
   Busy: rock dropping into the crusher and a tanker loading at the silos. Closed: no trucks, the
   kiln dark. Event: a blast on the lower bench raising a dust cloud.

   Optics Plant: a clean white building with a continuous ribbon of blue glass that glows a cool
   white at night, a glass entry, clean-room air handlers on the roof, a domed test tower, frosted
   nitrogen tanks and a giant lens on a plinth on the front lawn. Open: the dome shut. Busy: the
   dome open and a delivery van at the loading door. Closed: dark. Event: a laser test from the
   dome into the night sky. */
import { hash01 } from '../../core/util.js';
import { defineDistrict, type Stage } from './art.ts';
import {
  C, CAR_PAINT, allSides, block, car, ctx, floodMast, glowAt, hcyl, lampPost, lines, lot, pane, people, pile, puffs, rollDoor,
  span, staffLit, tank, tree, vehicle, wallDisc, type DistrictModel, type Painter, type Side,
} from './kit.ts';

// ---- Cannery ------------------------------------------------------------------------------------

const PRODUCE = [
  { crop: '#d8362b', leaf: '#3f8f3a', label: '#c8362c' },   // tomatoes
  { crop: '#ecc23e', leaf: '#5fa043', label: '#2f8f4e' },   // sweet corn
  { crop: '#f0a04b', leaf: '#4a9a44', label: '#2f5f9f' },   // peaches
] as const;

// A stake-bed farm truck backed up toward -y, its bed heaped with crates of produce.
function produceTruck(m: DistrictModel, cx: number, rearY: number, crop: string, full: number): void {
  const L = 0.58;
  vehicle(m, cx, rearY + L / 2, 2, { L, W: 0.2, H: 0.05, body: '#8a6a44', cab: { L: 0.16, H: 0.18, body: '#4aa36c' } }, true);
  const bodyL = L - 0.16 - 0.014, x0 = cx - 0.09, y0 = rearY + 0.01;
  m.add(cx - 0.1, rearY, 0.08, cx + 0.1, rearY + bodyL, 0.22, (p) => {
    const lw = Math.max(1, p.B * 0.008);
    for (const sx of [cx - 0.095, cx + 0.095]) p.line(sx, rearY + 0.01, 0.15, sx, rearY + bodyL - 0.01, 0.15, p.col('#6b5038'), lw);
    const rows = Math.max(0, Math.round(3 * full));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 2; c++) {
        const bx = x0 + c * 0.09, by = y0 + 0.01 + r * 0.13;
        p.box(bx, by, 0.08, 0.08, 0.11, 0.06, '#b38b5d', { top: crop });
        if (p.B >= 48) for (let k = 0; k < 3; k++) p.disc(bx + 0.02 + k * 0.02, by + 0.055, 0.142, 0.012, p.col(crop, 1.08));
      }
    }
  });
}

function cannery(m: DistrictModel, v: number, st: Stage): void {
  const pr = PRODUCE[v], x = 0.1, y = 0.1, w = 1.2, d = 0.92, h = 0.5, rh = 0.22;
  lot(m, C.concrete, (p) => {
    lines(p, [0.62, 1.22, 0.62, 1.95, 0.88, 1.22, 0.88, 1.95, 0.96, 1.22, 0.96, 1.95, 1.22, 1.22, 1.22, 1.95], 0.005, '#e8c547', 0.01);
    p.flat(0.14, 1.18, 0.0045, 0.34, 0.3, p.col('#bdb7ab'));
  });
  const hall = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.05, p.col('#b5452f', shade));
    p.wall(side, plane, lo, hi, h - 0.05, h, p.col(pr.label, shade));
    if (side === 's') {
      for (const u of [0.75, 1.08]) rollDoor(p, side, plane, u, 0.11, 0.1, 0.38, st.closed ? 0 : 0.9, '#ffe0a0');
      p.wall(side, plane, 0.22, 0.32, 0, 0.24, staffLit(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', shade));
      p.wall(side, plane, 0.19, 0.35, 0.24, 0.26, p.col('#efe6d2', shade * 0.8));
      for (let k = 0; k < 2; k++) p.wall(side, plane, 0.4 + k * 0.1, 0.47 + k * 0.1, 0.18, 0.36, pane(p, side, k, 0.8));
    } else {
      const n = Math.round((hi - lo) / 0.16);
      for (let k = 0; k < n; k++) {
        const u = lo + 0.06 + k * (hi - lo - 0.12) / n;
        p.wall(side, plane, u + 0.02, u + (hi - lo - 0.12) / n - 0.02, 0.16, 0.38, pane(p, side, k, 0.8));
      }
    }
  };
  m.box(x, y, 0, w, d, h, '#efe6d2', { faces: allSides(hall) });
  m.add(x - 0.03, y - 0.03, h, x + w + 0.03, y + d + 0.03, h + rh, (p) => p.gable(x, y, h, w, d, rh, '#9aa3ab', '#efe6d2', 0.03, 'x'));
  m.mark(x, y, w, d, h + rh);
  for (const vx of [0.35, 0.7, 1.05]) tank(m, vx, y + d / 2, h + rh, 0.06, 0.035, '#c3c8cc', { cap: 'cone', mass: false });

  // The dock, and what stands on it.
  m.solid(0.55, 1.02, 0, 0.73, 0.14, 0.1, '#c4beb2', { top: '#cfc9bd' });
  const cases = (px: number, py: number, z: number, layers: number) => {
    m.box(px, py, z, 0.16, 0.12, 0.02, '#b38b5d');
    for (let l = 0; l < layers; l++) m.box(px + 0.01, py + 0.01, z + 0.02 + l * 0.05, 0.14, 0.1, 0.05, '#e9e2d2', { top: pr.label });
  };
  if (!st.closed) cases(0.9, 1.03, 0.1, st.busy ? 2 : 1);

  // The retorts on their plinth, and the can-shaped water tower.
  m.solid(1.36, 0.16, 0, 0.24, 0.78, 0.03, '#c4beb2');
  for (const ty of [0.28, 0.55, 0.82]) tank(m, 1.48, ty, 0.03, 0.46, 0.085, '#c3c8cc', { cap: 'dome', bands: [[0.38, 0.41, '#8d959e']] });
  const cx = 1.79, cy = 0.3, cr = 0.15, z0 = 0.78, z1 = 1.18;
  m.add(cx - 0.15, cy - 0.15, 0, cx + 0.15, cy + 0.15, z1 + 0.02, (p) => {
    const lw = Math.max(1, p.B * 0.012), leg = p.col('#6f777f');
    const legs: [number, number][] = [[cx - 0.11, cy - 0.11], [cx + 0.11, cy - 0.11], [cx + 0.11, cy + 0.11], [cx - 0.11, cy + 0.11]];
    for (const [lx, ly] of legs) p.line(lx, ly, 0, cx + (lx - cx) * 0.75, cy + (ly - cy) * 0.75, z0, leg, lw);
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = legs[k], [bx, by] = legs[(k + 1) & 3];
      p.line(ax, ay, 0.05, cx + (bx - cx) * 0.85, cy + (by - cy) * 0.85, z0 * 0.55, leg, lw * 0.6);
    }
    p.cylinder(cx, cy, z0, z1, cr, '#c9ced3', true);
    p.cylinder(cx, cy, z0 + 0.06, z1 - 0.05, cr * 1.004, pr.label, false);
    for (const zr of [z0 + 0.025, z1 - 0.025]) p.cylinder(cx, cy, zr - 0.006, zr + 0.006, cr * 1.006, '#9aa1a8', false);
    // The produce on the label, on the side facing the camera, floodlit at night when staffed.
    const g = ctx(p), X = p.X(cx, cy), Y = p.Y(cx, cy, (z0 + z1) / 2) + cr * p.S * 0.22, R = cr * p.S * 0.42;
    const on = staffLit(p);
    if (on) glowAt(p, cx, cy, (z0 + z1) / 2, 0.28, '#ffecbe', 0.32);
    g.fillStyle = on ? p.lit('#fbf6e8') : p.col('#fbf6e8');
    g.beginPath(); g.ellipse(X, Y, R * 1.15, R * 0.95, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = on ? p.lit(pr.crop) : p.col(pr.crop);
    g.beginPath(); g.arc(X, Y + R * 0.1, R * 0.7, 0, Math.PI * 2); g.fill();
    g.fillStyle = on ? p.lit(pr.leaf) : p.col(pr.leaf);
    g.beginPath(); g.ellipse(X + R * 0.15, Y - R * 0.55, R * 0.35, R * 0.16, -0.4, 0, Math.PI * 2); g.fill();
    p.disc(cx, cy, z1 + 0.001, cr * 0.82, p.col('#dfe3e6'));
  });
  m.mark(cx - 0.12, cy - 0.12, 0.24, 0.24, z1);

  // Finished cases on pallets, the farm truck at the dock, the forklift and the crew.
  cases(0.16, 1.22, 0, 2);
  cases(0.16, 1.36, 0, 1);
  if (!st.closed) {
    produceTruck(m, 0.75, 1.18, pr.crop, st.busy && !st.event ? 0.34 : 1);
    if (st.event) produceTruck(m, 1.09, 1.18, pr.crop, 1);
  }
  if (st.busy && !st.event) {
    vehicle(m, 1.12, 1.34, 0, { L: 0.18, W: 0.1, H: 0.07, body: '#e8b830', cab: { L: 0.07, H: 0.14, body: '#e8b830' } });
    m.box(1.07, 1.16, 0.06, 0.1, 0.06, 0.06, '#e9e2d2', { top: pr.label });
  }
  if (!st.closed) people(m, [[0.45, 1.3, 2], [1.3, 1.6, 8]], 0, { shirt: '#f4f1ea', hat: '#f4f1ea' });
  lampPost(m, 1.45, 1.15, 0.42, true);
  if (st.busy) {
    m.add(0.25, 0.3, 0.82, 1.15, 0.8, 1.38, (p) => {
      for (const vx of [0.35, 0.7, 1.05]) puffs(p, vx, y + d / 2, 0.86, 4, 0.07, Math.round(vx * 10), '#f7f7f4', 0.8, true);
    });
  }
}

export const CANNERY = defineDistrict({
  key: 'cannery', name: 'Cannery', family: 'industry', size: 2, height: 1.4, variants: 3,
  stages: ['Farm truck of crates at the dock', 'Steam from the roof, forklift unloading', 'Dock shut and empty', 'Two trucks in at harvest'],
  front: 'The loading dock and the farm trucks face +y.',
  lit: 'staff',
  plumes: [{ x: 0.7, y: 0.56, z: 0.82, kind: 'steam' }],
  build: cannery,
});

// ---- Cement Works -------------------------------------------------------------------------------

const ROCK = ['#c4b496', '#a99a80', '#bfae90', '#b3a386'] as const;

// A quarry bench: cut rock faces in strata with cracks on the yard side and the ends, a grassy
// bank on the uphill side behind it, and the top of the rise.
function bench(m: DistrictModel, x: number, y: number, w: number, d: number, h: number, top: string, seed: number): void {
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    if (side === 'n') {
      p.wall(side, plane, lo, hi, 0, h, p.col('#7d9a56', shade));
      p.wall(side, plane, lo, hi, 0, Math.min(h, 0.1), p.col('#8a7a5c', shade));
      return;
    }
    const bands = Math.max(2, Math.round(h / 0.12));
    for (let k = 0; k < bands; k++) p.wall(side, plane, lo, hi, h * k / bands, h * (k + 1) / bands, p.col(ROCK[(k + seed) % ROCK.length], shade));
    if (p.B >= 40) {
      const n = Math.round((hi - lo) / 0.22);
      for (let k = 0; k < n; k++) {
        const u = lo + (k + 0.5) * (hi - lo) / n + (hash01(k, 1, seed) - 0.5) * 0.08, z = h * (0.25 + hash01(k, 2, seed) * 0.6);
        const [ax, ay] = side === 's' ? [u, plane] : [plane, u];
        const [bx, by] = side === 's' ? [u + 0.03, plane] : [plane, u + 0.03];
        p.line(ax, ay, z, bx, by, z - 0.1, p.rgba('#5a4a38', 0.45), Math.max(0.6, p.B * 0.006));
      }
    }
  };
  m.solid(x, y, 0, w, d, h, ROCK[seed % ROCK.length], { faces: allSides(face), top });
}

// The preheater tower: steel decks stacked round a concrete core, with cyclones on every deck;
// back cyclones go behind the core and front ones in front of it, in every view.
function preheater(p: Painter, x: number, y: number, w: number, d: number): void {
  const levels = 4, step = 0.5, cx = x + w / 2, cy = y + d / 2, core = 0.3;
  const spots: [number, number][] = [[x + 0.1, y + 0.1], [x + w - 0.1, y + 0.1], [x + w - 0.1, y + d - 0.1], [x + 0.1, y + d - 0.1]];
  const depth = (sx: number, sy: number) => p.A(sx, sy) + p.Bv(sx, sy), mid = depth(cx, cy);
  const cyclone = (sx: number, sy: number, z: number) => {
    const g = ctx(p), X = p.X(sx, sy), R = 0.075 * p.S;
    g.beginPath(); g.moveTo(X - R, p.Y(sx, sy, z + 0.16)); g.lineTo(X, p.Y(sx, sy, z + 0.04)); g.lineTo(X + R, p.Y(sx, sy, z + 0.16)); g.closePath();
    g.fillStyle = p.col('#9aa1a8'); g.fill();
    p.cylinder(sx, sy, z + 0.16, z + 0.4, 0.075, '#bfc4c9', true);
  };
  for (let l = 0; l < levels; l++) {
    const z = l * step;
    p.box(x, y, z, w, d, 0.04, '#7d858e', { top: '#8d959e' });
    for (const [sx, sy] of spots) if (depth(sx, sy) < mid) cyclone(sx, sy, z + 0.04);
    p.box(cx - core / 2, cy - core / 2, z + 0.04, core, core, step - 0.04, '#c8c4ba');
    for (const [sx, sy] of spots) if (depth(sx, sy) >= mid) cyclone(sx, sy, z + 0.04);
  }
  p.box(x, y, levels * step, w, d, 0.3, '#a9aeb3', { top: '#b9bec3', faces: allSides((q, side) => {
    const [plane, lo, hi] = span(side, x, y, w, d);
    q.wall(side, plane, lo + 0.06, hi - 0.06, levels * step + 0.12, levels * step + 0.2, pane(q, side, 3, 0.9));
  }) });
}

function tanker(m: DistrictModel, cx: number, cy: number, hex: string): void {
  vehicle(m, cx, cy, 1, { L: 0.68, W: 0.19, H: 0.04, body: '#4a5058', cab: { L: 0.16, H: 0.2, body: hex } }, true);
  const x0 = cx - 0.34 + 0.02, x1 = cx - 0.34 + 0.5;
  m.add(x0, cy - 0.095, 0.07, x1, cy + 0.095, 0.27, (p) => hcyl(p, x0 + 0.04, cy, 0.165, x1 - 0.04, cy, 0.165, 0.09, '#c9ced3', '#b0b6bb'));
}

function cementWorks(m: DistrictModel, v: number, st: Stage): void {
  lot(m, '#cbc6bb', (p) => {
    for (let k = 0; k < 6; k++) p.disc(0.5 + hash01(k, 1, 7) * 2, 1.4 + hash01(k, 2, 7) * 1.3, 0.004, 0.1 + hash01(k, 3, 7) * 0.12, p.col('#dcd8cf'));
    lines(p, [0.4, 2.62, 1.6, 2.62, 0.4, 2.84, 1.6, 2.84], 0.005, '#e8c547', 0.01);
  });
  bench(m, 0.04, 0.04, 2.92, 0.34, 0.78, '#8fae5e', v);
  bench(m, 0.04, 0.38, 2.92, 0.32, 0.4, '#bdb39f', v + 1);
  // Scree at the foot of the face.
  m.add(0.36, 0.71, 0, 1.36, 0.8, 0.07, (p) => {
    for (let k = 0; k < 9; k++) p.blob(0.42 + k * 0.11, 0.75 + (k % 2) * 0.02, 0.02, 0.035 + (k % 3) * 0.008, ROCK[(k + 1) % 4]);
  });
  // The haul ramp down from the lower bench.
  m.add(0.06, 0.7, 0, 0.32, 1.16, 0.4, (p) => {
    p.poly([0.06, 0.7, 0.4, 0.32, 0.7, 0.4, 0.32, 1.16, 0.005, 0.06, 1.16, 0.005], p.col('#bdb39f', 0.98));
    if (p.visible('e')) p.poly([0.32, 0.7, 0, 0.32, 0.7, 0.4, 0.32, 1.16, 0.005], p.col(ROCK[1], p.shadeOf('e')));
    if (p.visible('w')) p.poly([0.06, 0.7, 0, 0.06, 0.7, 0.4, 0.06, 1.16, 0.005], p.col(ROCK[1], p.shadeOf('w')));
  });
  m.mark(0.06, 0.7, 0.26, 0.46, 0.2);
  if (!st.closed) {
    // An excavator working the lower bench.
    m.add(0.4, 0.44, 0.4, 0.66, 0.64, 0.66, (p) => {
      p.box(0.42, 0.46, 0.4, 0.18, 0.14, 0.04, '#2f3237');
      p.box(0.44, 0.48, 0.44, 0.13, 0.1, 0.1, '#e8b830');
      p.box(0.52, 0.49, 0.54, 0.05, 0.08, 0.06, '#e8b830', { faces: allSides((q, side) => {
        if (side === 's' || side === 'e') { const [pl, lo, hi] = span(side, 0.52, 0.49, 0.05, 0.08); q.wall(side, pl, lo + 0.01, hi - 0.01, 0.56, 0.59, q.col('#7fa6c0')); }
      }) });
      const lw = Math.max(1.2, p.B * 0.016);
      p.line(0.5, 0.53, 0.52, 0.6, 0.47, 0.64, p.col('#c9a22c'), lw);
      p.line(0.6, 0.47, 0.64, 0.64, 0.46, 0.48, p.col('#c9a22c'), lw);
      p.box(0.62, 0.45, 0.43, 0.04, 0.04, 0.04, '#4a5058');
    });
  }

  // Crusher and hopper, the limestone pile.
  m.solid(0.42, 0.82, 0, 0.36, 0.3, 0.26, '#8d959e', { top: '#7d858e', faces: allSides((p, side) => {
    const [plane, lo, hi] = span(side, 0.42, 0.82, 0.36, 0.3);
    p.wall(side, plane, lo, hi, 0.2, 0.23, p.col('#e8b830', p.shadeOf(side)));
  }) });
  m.add(0.44, 0.84, 0.26, 0.76, 1.1, 0.4, (p) => {
    p.poly([0.44, 0.84, 0.4, 0.76, 0.84, 0.4, 0.68, 0.92, 0.26, 0.52, 0.92, 0.26], p.col('#7d858e', 0.8));
    p.poly([0.76, 0.84, 0.4, 0.76, 1.1, 0.4, 0.68, 1.02, 0.26, 0.68, 0.92, 0.26], p.col('#7d858e', p.visible('e') ? 0.7 : 0.9));
    p.poly([0.44, 1.1, 0.4, 0.76, 1.1, 0.4, 0.68, 1.02, 0.26, 0.52, 1.02, 0.26], p.col('#8d959e', 0.95));
    p.poly([0.44, 0.84, 0.4, 0.44, 1.1, 0.4, 0.52, 1.02, 0.26, 0.52, 0.92, 0.26], p.col('#8d959e', 0.85));
    if (st.busy) {
      for (let k = 0; k < 5; k++) p.blob(0.55 + (k % 3) * 0.05, 0.94 + (k % 2) * 0.04, 0.34 + k * 0.012, 0.03, ROCK[k % 4]);
      puffs(p, 0.6, 0.97, 0.44, 3, 0.06, 3, '#dcd6c8', 0.6);
    }
  });
  m.mark(0.44, 0.84, 0.32, 0.26, 0.4);
  m.add(0.81, 0.82, 0, 1.29, 1.3, 0.3, (p) => pile(p, 1.05, 1.06, 0.24, 0.3, '#d8cfb8'));
  m.mark(0.92, 0.95, 0.26, 0.24, 0.22);

  // The preheater tower, the stack, the kiln on its piers and the hood at its burner end.
  m.add(1.4, 0.82, 0, 1.9, 1.32, 2.3, (p) => preheater(p, 1.4, 0.82, 0.5, 0.5));
  m.mark(1.4, 0.82, 0.5, 0.5, 2.3);
  tank(m, 2.06, 0.86, 0, 2.5, 0.06, '#d2cdc4', { bands: [[2.22, 2.3, '#d0312d'], [2.38, 2.46, '#d0312d']] });
  m.add(2.02, 0.82, 2.5, 2.1, 0.9, 2.58, (p) => {
    const on = !!p.night;
    if (on) glowAt(p, 2.06, 0.86, 2.53, 0.08, '#ff5046', 0.55);
    p.disc(2.06, 0.86, 2.53, 0.018, on ? p.lit('#ff5a4a') : p.col('#a33'));
  });
  const k0: [number, number, number] = [1.92, 1.1, 0.44], k1: [number, number, number] = [2.8, 1.1, 0.33], kr = 0.12;
  m.add(1.9, 0.97, 0, 2.82, 1.23, 0.57, (p) => {
    for (const [px, ph] of [[2.12, 0.27], [2.44, 0.23], [2.72, 0.2]] as const) p.box(px - 0.04, 1.01, 0, 0.08, 0.18, ph, '#c4beb2');
    hcyl(p, ...k0, ...k1, kr, '#b8743a', '#8a5a34');
    for (const px of [2.12, 2.44, 2.72]) {
      const t = (px - k0[0]) / (k1[0] - k0[0]), z = k0[2] + (k1[2] - k0[2]) * t;
      hcyl(p, px - 0.025, 1.1, z + 0.002, px + 0.025, 1.1, z - 0.002, kr * 1.12, '#5a4a3e', '#4a3c32');
    }
    if (staffLit(p) && !st.closed) {
      glowAt(p, 2.8, 1.1, 0.33, 0.2, '#ff8c3c', 0.55);
      p.disc(2.8, 1.1, 0.33, 0.05, p.lit('#ffb24a'));
    }
  });
  m.mark(1.92, 0.98, 0.88, 0.24, 0.56);
  block(m, 2.82, 0.96, 0, 0.15, 0.28, 0.5, '#9aa1a8', { top: '#8d959e', faces: { w: (p, side) => {
    if (staffLit(p) && !st.closed) p.wall(side, 2.82, 1.04, 1.16, 0.26, 0.4, p.lit('#ffb24a'));
  } } });

  // Three cement silos with a catwalk, the lab, the yard lights.
  for (const sx of [0.45, 0.85, 1.25]) tank(m, sx, 2.3, 0, 1.15, 0.18, '#d6d1c7', { cap: 'cone', bands: [[1.05, 1.08, '#b5afa4']] });
  m.add(0.45, 2.28, 1.26, 1.25, 2.32, 1.3, (p) => p.line(0.45, 2.3, 1.27, 1.25, 2.3, 1.27, p.col('#6f777f'), Math.max(1, p.B * 0.012)));
  block(m, 1.95, 2.1, 0, 0.65, 0.5, 0.34, '#e4dfd3', {
    top: '#b9b4aa', bands: [[0.3, 0.34, '#7d858e']],
    windows: { z0: 0.1, z1: 0.27, every: 0.13, lit: 0.8 },
    doors: [{ side: 's', u: 2.12, half: 0.045, h: 0.2, hex: '#5d6168', glass: true }],
  });
  floodMast(m, 0.15, 1.6, 1.05, true, true);
  floodMast(m, 2.85, 1.66, 1.05, true, true);
  if (!st.closed) {
    const loaded = !st.busy || st.event;
    vehicle(m, 0.6, 1.43, 0, { L: 0.58, W: 0.2, H: 0.13, body: '#e8b830', cab: { L: 0.15, H: 0.18, body: '#e8b830' } }, true);
    if (loaded) m.add(0.52, 1.31, 0.16, 0.68, 1.7, 0.26, (p) => { p.blob(0.6, 1.58, 0.17, 0.07, '#d8cfb8'); p.blob(0.6, 1.46, 0.17, 0.06, '#cfc4a8'); });
    people(m, [[0.95, 1.55, 9], [1.7, 1.6, 14]], 0, { shirt: '#e8833a', hat: '#f2c230' });
  }
  if (st.busy) tanker(m, 0.85, 2.72, CAR_PAINT[(v * 3 + 1) % CAR_PAINT.length]);
  if (st.event) {
    m.add(0.9, 0.4, 0.42, 2.3, 0.7, 1.4, (p) => {
      puffs(p, 1.3, 0.62, 0.48, 5, 0.16, 11, '#d9cfbd', 0.85);
      puffs(p, 1.75, 0.6, 0.46, 5, 0.18, 23, '#cfc4ae', 0.8);
      puffs(p, 2.05, 0.64, 0.44, 4, 0.12, 5, '#ddd4c2', 0.75);
    });
  }
}

export const CEMENT_WORKS = defineDistrict({
  key: 'cement_works', name: 'Cement Works', family: 'industry', size: 3, height: 2.65, variants: 2,
  stages: ['Loaded dump truck at the crusher', 'Rock into the crusher, tanker at the silos', 'Trucks gone, kiln dark', 'Blast on the quarry bench'],
  front: 'The quarry face backs onto the rise on -y; the silos and the lab face +y.',
  lit: 'staff',
  plumes: [{ x: 2.06, y: 0.86, z: 2.5, kind: 'smoke' }],
  build: cementWorks,
});

// ---- Optics Plant -------------------------------------------------------------------------------

const RIBBON = '#9cc3d6', COOL = '#e4f4ff';

function opticsPlant(m: DistrictModel, v: number, st: Stage): void {
  const x = 0.12, y = 0.16, w = 1.18, d = 0.94, h = 0.56;
  lot(m, C.lawn, (p) => {
    p.flat(0.56, 1.1, 0.004, 0.22, 0.87, p.col('#dcd6ca'));
    p.flat(1.36, 1.3, 0.004, 0.6, 0.66, p.col(C.asphalt));
    lines(p, [1.58, 1.34, 1.58, 1.9, 1.78, 1.34, 1.78, 1.9], 0.005, '#e9e6dc', 0.008);
    p.flat(1.36, 0.14, 0.004, 0.58, 1.12, p.col('#d6d1c6'));
  });
  const shell = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side), lit = staffLit(p);
    p.wall(side, plane, lo, hi, 0, 0.04, p.col('#5d6168', shade));
    p.wall(side, plane, lo + 0.03, hi - 0.03, 0.15, 0.45, lit ? p.lit(COOL) : p.col(RIBBON, shade * 1.02));
    if (p.B >= 40) {
      const n = Math.round((hi - lo) / 0.09), g = ctx(p);
      g.beginPath();
      for (let k = 1; k < n; k++) {
        const u = lo + 0.03 + (hi - lo - 0.06) * k / n, [ax, ay] = side === 'n' || side === 's' ? [u, plane] : [plane, u];
        g.moveTo(p.X(ax, ay), p.Y(ax, ay, 0.15)); g.lineTo(p.X(ax, ay), p.Y(ax, ay, 0.45));
      }
      g.strokeStyle = lit ? 'rgba(120,150,170,0.5)' : p.rgba('#f2f3f0', 0.8); g.lineWidth = Math.max(0.6, p.B * 0.006); g.stroke();
    }
    if (side === 's') rollDoor(p, side, plane, 1.15, 0.08, 0, 0.14, st.busy ? 0.9 : 0, COOL);
  };
  m.box(x, y, 0, w, d, h, '#f2f3f0', { faces: allSides(shell), top: '#dfe2e4' });
  m.mark(x, y, w, d, h);
  for (const [ax, ay] of [[0.28, 0.32], [0.72, 0.32]] as const) {
    m.solid(ax, ay, h, 0.34, 0.24, 0.1, '#c9ced3', { top: '#d6dadd' });
  }
  m.add(0.3, 0.68, h, 1.1, 0.86, h + 0.06, (p) => {
    for (let k = 0; k < 5; k++) { p.cylinder(0.36 + k * 0.17, 0.77, h, h + 0.04, 0.05, '#b9bec3', true); p.disc(0.36 + k * 0.17, 0.77, h + 0.041, 0.035, p.col('#4a5058')); }
  });
  // The glass entry.
  m.add(0.48, y + d, 0, 0.84, y + d + 0.14, 0.32, (p) => {
    const lit = staffLit(p);
    p.box(0.48, y + d, 0, 0.36, 0.14, 0.3, lit ? '#d8f0ff' : '#a9cfe0', { glow: lit, top: '#e4e7e9' });
    p.box(0.47, y + d - 0.005, 0.3, 0.38, 0.15, 0.02, '#e4e7e9');
  });
  m.mark(0.48, y + d, 0.36, 0.14, 0.32);

  // The domed test tower, its slit open when testing.
  const tx = 1.62, ty = 0.42, tr = 0.2, th = 0.62, open = st.busy;
  tank(m, tx, ty, 0, th, tr, '#eef0ef', { bands: [[0.02, 0.05, '#5d6168']] });
  m.add(tx - tr, ty - tr, th, tx + tr, ty + tr, th + tr * 1.17, (p) => {
    p.dome(tx, ty, th, tr, '#c9ced4');
    if (open) {
      const g = ctx(p), X = p.X(tx, ty), Y = p.Y(tx, ty, th), R = tr * p.S;
      g.beginPath(); g.moveTo(X - R * 0.14, Y - R * 0.05); g.lineTo(X - R * 0.1, Y - R * 0.98); g.lineTo(X + R * 0.1, Y - R * 0.98); g.lineTo(X + R * 0.14, Y - R * 0.05); g.closePath();
      g.fillStyle = staffLit(p) ? p.lit('#cfe9ff') : p.col('#2a3038'); g.fill();
    }
  });
  // Nitrogen tanks, frosted at the foot.
  for (const nx of [1.52, 1.76]) tank(m, nx, 0.95, 0, 0.46, 0.065, '#f4f5f3', { cap: 'dome', bands: [[0, 0.09, '#e6f0f4']] });

  // The giant lens on its plinth.
  const lx = 0.32, ly = 1.52, lz = 0.25, lr = 0.15;
  m.add(lx - 0.17, ly - 0.07, 0, lx + 0.17, ly + 0.07, lz + lr + 0.02, (p) => {
    p.box(lx - 0.1, ly - 0.05, 0, 0.2, 0.1, 0.06, '#b9b4aa', { top: '#c9c4ba' });
    p.line(lx, ly, 0.06, lx, ly, lz - lr, p.col('#6f777f'), Math.max(1, p.B * 0.014));
    const ring: number[] = [], inner: number[] = [];
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      ring.push(lx + Math.cos(a) * lr, ly, lz + Math.sin(a) * lr);
      inner.push(lx + Math.cos(a) * lr * 0.86, ly, lz + Math.sin(a) * lr * 0.86);
    }
    p.poly(ring, p.col('#7d858e'));
    p.poly(inner, p.night ? p.rgba('#bfe6f5', 0.6) : p.rgba('#cfeef8', 0.85));
    const hi: number[] = [];
    for (let k = 0; k <= 8; k++) { const a = Math.PI * (0.55 + k * 0.05); hi.push(lx + Math.cos(a) * lr * 0.6, ly, lz + Math.sin(a) * lr * 0.6); }
    p.strokePoly(hi, p.rgba('#ffffff', p.night ? 0.4 : 0.95), Math.max(1, p.B * 0.012), false);
    if (p.night) glowAt(p, lx, ly, lz, 0.22, '#bee6ff', 0.22);
  });
  m.mark(lx - 0.1, ly - 0.05, 0.2, 0.1, lz + lr);
  tree(m, 0.16, 1.86, 1, 0.65, 41);
  tree(m, 1.2, 1.84, 3, 0.6, 43);
  lampPost(m, 0.86, 1.6, 0.36, true, '#e8f4ff');
  if (!st.closed) {
    for (const [cxp, k] of [[1.48, 0], [1.68, 1], [1.88, 2]] as const) if (k < 2 || st.busy) car(m, cxp, 1.62, false, CAR_PAINT[(k * 2 + v) % CAR_PAINT.length]);
    people(m, [[0.67, 1.38, 4]], 0, { shirt: '#f4f5f3' });
  }
  if (st.busy && !st.event) vehicle(m, 1.15, 1.36, 2, { L: 0.36, W: 0.16, H: 0.16, body: '#f4f5f3', cab: { L: 0.1, H: 0.13 }, stripe: [0.12, 0.14, '#2f6fbf'] }, true);
  if (st.event) {
    m.add(tx - 0.06, ty - 0.3, th + tr * 1.17, tx + 0.06, ty + 0.02, 1.9, (p) => {
      const g = ctx(p), X0 = p.X(tx, ty - 0.02), Y0 = p.Y(tx, ty - 0.02, th + 0.18), X1 = p.X(tx, ty - 0.28), Y1 = p.Y(tx, ty - 0.28, 1.88);
      g.lineCap = 'round';
      g.strokeStyle = p.night ? 'rgba(120,255,140,0.25)' : 'rgba(80,220,110,0.25)';
      g.lineWidth = Math.max(2, p.B * 0.05);
      g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X1, Y1); g.stroke();
      g.strokeStyle = p.lit(p.night ? '#9dffae' : '#5fe07a');
      g.lineWidth = Math.max(0.8, p.B * 0.01);
      g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X1, Y1); g.stroke();
    });
  }
}

export const OPTICS_PLANT = defineDistrict({
  key: 'optics_plant', name: 'Optics Plant', family: 'industry', size: 2, height: 1.95, variants: 1,
  stages: ['Dome shut, cars in the lot', 'Dome open, delivery at the loading door', 'Closed and dark', 'Laser test from the dome'],
  front: 'The glass entry, the lens and the parking face +y.',
  lit: 'staff',
  build: opticsPlant,
});
