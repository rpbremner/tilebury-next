/* The Shipyard: a waterfront dry dock on a 4x4 lot whose +y side meets the water at facing 0.

   A graving dock runs from the back of the yard to a steel gate at the water's edge. A cargo ship
   stands on keel blocks inside it with staging along its sides, under a yellow gantry crane that
   straddles the dock on rails. Beside it: a long fabrication hall, a brick workshop with a
   sawtooth roof, the yard office with a flag, stacks of steel plate and a prefabricated hull block
   in primer. Open: the crane lowers the superstructure onto the hull. Busy: the crane lifts a hull
   block forward while welders work along the hull. Closed: the crane parked at the back. Event:
   launch day: the dock flooded, the gate open with white water at it, the ship afloat, bunting on
   the crane and a crowd along the dock walls. At night the hall glows when staffed and the crane
   carries red warning lights. */
import { defineDistrict, type Stage } from './art.ts';
import {
  C, allSides, block, ctx, faceShade, flagpole, lampPost, lines, lot, pane, people, puffs, rollDoor, sawtooth, sparks, span,
  staffLit, tank, water, type DistrictModel, type Painter, type Side,
} from './kit.ts';

const DOCK = { x0: 1.45, x1: 2.55, y0: 0.9, y1: 3.97 };
const HULL = [1.69, 1.22, 2.31, 1.22, 2.31, 3.08, 2.0, 3.56, 1.69, 3.08];
const YELLOW = '#e8b830', PRIMER = '#c8643a';
const HULL_BANDS: readonly [number, number, string][] = [[0, 0.14, '#a83a2c'], [0.14, 0.39, '#2f3d55'], [0.39, 0.42, '#f4f1ea']];

// The hull: its visible sides in bands (antifouling, topsides, sheer stripe), then the deck.
function hull(p: Painter, z0: number): void {
  const n = HULL.length / 2;
  for (let k = 0; k < n; k++) {
    const x0 = HULL[2 * k], y0 = HULL[2 * k + 1], x1 = HULL[(2 * k + 2) % (2 * n)], y1 = HULL[(2 * k + 3) % (2 * n)];
    const shade = faceShade(p, y1 - y0, -(x1 - x0));
    if (shade === null) continue;
    for (const [a, b, hex] of HULL_BANDS) p.poly([x0, y0, z0 + a, x1, y1, z0 + a, x1, y1, z0 + b, x0, y0, z0 + b], p.col(hex, shade));
  }
  const deck: number[] = [];
  for (let k = 0; k < n; k++) deck.push(HULL[2 * k], HULL[2 * k + 1], z0 + 0.42);
  p.poly(deck, p.col('#8a5a46', 1.0));
  if (p.B >= 48) p.strokePoly([...deck, deck[0], deck[1], deck[2]], p.col('#f4f1ea', 0.9), Math.max(0.6, p.B * 0.006), false);
}

// The ship's superstructure: a white deckhouse with bridge windows, and its funnel.
function deckhouse(p: Painter, z: number): void {
  const x = 1.78, y = 1.3, w = 0.44, d = 0.42, h = 0.3;
  p.box(x, y, z, w, d, h, '#f1efe8', { top: '#d9d6cc', faces: allSides((q, side) => {
    const [plane, lo, hi] = span(side, x, y, w, d);
    for (const zr of [z + 0.06, z + 0.17]) q.wall(side, plane, lo + 0.04, hi - 0.04, zr, zr + 0.06, pane(q, side, Math.round(zr * 50), 0.8, '#4f6f8a'));
  }) });
  p.cylinder(2.0, 1.4, z + h, z + h + 0.16, 0.06, '#c8362c', false);
  p.cylinder(2.0, 1.4, z + h + 0.12, z + h + 0.18, 0.06, '#2e3238', true);
}

// A gantry leg: an A-frame on a bogie, straddling its rail at x, the crane centered on yc.
function leg(m: DistrictModel, x: number, yc: number): void {
  m.add(x - 0.06, yc - 0.3, 0, x + 0.06, yc + 0.3, 2.02, (p) => {
    p.box(x - 0.05, yc - 0.3, 0, 0.1, 0.6, 0.07, '#4a5058');
    const lw = Math.max(1.5, p.B * 0.03), col = p.col(YELLOW), dark = p.col('#b88f1f');
    p.line(x, yc - 0.24, 0.07, x, yc - 0.02, 2.02, dark, lw * 1.1);
    p.line(x, yc + 0.24, 0.07, x, yc + 0.02, 2.02, col, lw);
    for (const z of [0.7, 1.35]) {
      const t = (z - 0.07) / 1.95, off = 0.24 - 0.22 * t;
      p.line(x, yc - off, z, x, yc + off, z, col, lw * 0.6);
    }
  });
  m.mark(x - 0.05, yc - 0.3, 0.1, 0.6, 2.2);
}

function shipyard(m: DistrictModel, v: number, st: Stage): void {
  const flooded = st.event, hb = flooded ? 0.1 : 0.04;
  const yc = st.event ? 1.0 : st.closed ? 0.62 : st.busy ? 2.6 : 1.51;
  lot(m, C.pad, (p) => {
    // Crane rails, the dock floor and its keel blocks (or the flooded dock), safety lines.
    lines(p, [1.17, 0.5, 1.17, 3.95, 1.25, 0.5, 1.25, 3.95, 2.75, 0.5, 2.75, 3.95, 2.83, 0.5, 2.83, 3.95], 0.005, '#5d6168', 0.01);
    p.flat(DOCK.x0, DOCK.y0, 0.004, DOCK.x1 - DOCK.x0, DOCK.y1 - DOCK.y0, p.col('#8f969a'));
    if (flooded) {
      water(p, DOCK.x0, DOCK.y0, DOCK.x1 - DOCK.x0, DOCK.y1 - DOCK.y0, 0.09, { hex: '#4f9fc9', seed: 5 });
    } else {
      for (let k = 0; k < 9; k++) p.flat(1.96, 1.3 + k * 0.25, 0.006, 0.08, 0.06, p.col('#4a4038'));
      for (let k = 0; k < 5; k++) for (const bx of [1.75, 2.17]) p.flat(bx, 1.4 + k * 0.38, 0.006, 0.08, 0.06, p.col('#4a4038'));
    }
    lines(p, [1.3, 0.85, 1.3, 3.95, 2.7, 0.85, 2.7, 3.95], 0.005, '#e8c547', 0.012);
    p.flat(0.15, 2.45, 0.004, 0.9, 1.4, p.col('#bdb7ab'));
  });
  // The dock walls and the gate.
  m.solid(1.35, 0.8, 0, 0.1, 3.17, 0.14, '#bdb7ab', { top: '#d6d0c4' });
  m.solid(2.55, 0.8, 0, 0.1, 3.17, 0.14, '#bdb7ab', { top: '#d6d0c4' });
  m.solid(1.45, 0.8, 0, 1.1, 0.1, 0.14, '#bdb7ab', { top: '#d6d0c4' });
  if (!flooded) {
    m.solid(1.45, 3.84, 0, 1.1, 0.12, 0.16, '#4f5b55', { top: '#5f6b65', faces: allSides((p, side) => {
      const [plane, lo, hi] = span(side, 1.45, 3.84, 1.1, 0.12);
      if (side === 's' || side === 'n') for (let u = lo + 0.1; u < hi - 0.05; u += 0.18) p.wall(side, plane, u, u + 0.02, 0.01, 0.15, p.col('#3a4440', p.shadeOf(side)));
    }) });
  } else {
    m.add(1.45, 3.8, 0.09, 2.55, 3.99, 0.32, (p) => {
      puffs(p, 1.7, 3.92, 0.1, 3, 0.07, 4, '#ffffff', 0.8, true);
      puffs(p, 2.0, 3.9, 0.1, 3, 0.09, 9, '#ffffff', 0.85, true);
      puffs(p, 2.3, 3.93, 0.1, 3, 0.07, 14, '#ffffff', 0.8, true);
    });
  }

  // The ship, its staging, and what the crane carries.
  m.add(1.69, 1.22, hb, 2.31, 3.56, hb + 0.42, (p) => hull(p, hb));
  m.mark(1.69, 1.22, 0.62, 2.34, hb + 0.42);
  for (const [hx, hy] of [[1.8, 1.85], [1.8, 2.22], [1.8, 2.59]]) m.box(hx, hy, hb + 0.42, 0.4, 0.3, 0.05, '#5f7f5a');
  m.add(1.98, 2.98, hb + 0.42, 2.02, 3.02, hb + 0.86, (p) => {
    p.line(2.0, 3.0, hb + 0.42, 2.0, 3.0, hb + 0.84, p.col('#e9e6dc'), Math.max(1, p.B * 0.01));
    p.line(1.92, 3.0, hb + 0.74, 2.08, 3.0, hb + 0.74, p.col('#e9e6dc'), Math.max(1, p.B * 0.008));
  });
  const placed = !st.open;
  if (placed) m.add(1.78, 1.3, hb + 0.42, 2.22, 1.72, hb + 0.92, (p) => deckhouse(p, hb + 0.42));
  if (placed) m.mark(1.78, 1.3, 0.44, 0.42, hb + 0.9);
  if (!flooded) {
    // Staging along both sides of the hull, with welders' sparks on it when the yard is busy.
    const welding = st.busy && !st.event;
    for (const sx of [1.6, 2.34]) {
      m.add(sx, 1.3, 0, sx + 0.06, 3.0, 0.46, (p) => {
        const lw = Math.max(1, p.B * 0.008), c = p.col('#b9a27a');
        for (let y = 1.32; y <= 2.98; y += 0.24) p.line(sx + 0.03, y, 0, sx + 0.03, y, 0.44, p.col('#8d959e'), lw);
        for (const z of [0.15, 0.3, 0.44]) p.line(sx + 0.03, 1.32, z, sx + 0.03, 2.98, z, c, lw * 1.4);
        if (welding && sx < 2) sparks(p, 1.66, 2.1, 0.32, 0.09, 3, 7);
        if (welding && sx > 2) { sparks(p, 2.36, 2.8, 0.28, 0.09, 8, 7); sparks(p, 2.36, 2.0, 0.4, 0.07, 13, 6); }
      });
    }
  }

  // The gantry crane: legs on the rails, the girder, the trolley, the hoist and its load.
  leg(m, 1.21, yc);
  leg(m, 2.79, yc);
  m.add(1.1, yc - 0.09, 2.02, 2.9, yc + 0.09, 2.32, (p) => {
    p.box(1.1, yc - 0.08, 2.02, 1.8, 0.16, 0.17, YELLOW, { faces: allSides((q, side) => {
      if (q.B < 40 || (side !== 's' && side !== 'n')) return;
      const plane = side === 's' ? yc + 0.08 : yc - 0.08, g = ctx(q);
      g.beginPath();
      for (let u = 1.16; u < 2.86; u += 0.12) {
        g.moveTo(q.X(u, plane), q.Y(u, plane, 2.035)); g.lineTo(q.X(u + 0.06, plane), q.Y(u + 0.06, plane, 2.175));
        g.lineTo(q.X(u + 0.12, plane), q.Y(u + 0.12, plane, 2.035));
      }
      g.strokeStyle = q.rgba('#9c7a1a', 0.6); g.lineWidth = Math.max(0.6, q.B * 0.006); g.stroke();
    }) });
    p.box(1.12, yc - 0.06, 1.88, 0.14, 0.12, 0.14, YELLOW, { faces: allSides((q, side) => {
      if (side === 's' || side === 'e') {
        const [plane, lo, hi] = span(side, 1.12, yc - 0.06, 0.14, 0.12);
        q.wall(side, plane, lo + 0.02, hi - 0.02, 1.93, 1.99, staffLit(q) ? q.lit('#ffe7a3') : q.col('#7fa6c0', q.shadeOf(side)));
      }
    }) });
    p.box(1.92, yc - 0.07, 2.19, 0.16, 0.14, 0.1, '#c8362c');
    for (const ex of [1.12, 2.88]) {
      if (p.night) { p.disc(ex, yc, 2.22, 0.02, p.lit('#ff4a3a')); }
    }
    if (flooded) {
      // Bunting along the girder.
      const cols = ['#d64545', '#f4c542', '#3f7fd6', '#4aa36c', '#f0f0ec'];
      for (let k = 0; k < 14; k++) {
        const u0 = 1.16 + k * 0.12, u1 = u0 + 0.1, um = (u0 + u1) / 2;
        p.poly([u0, yc + 0.09, 2.03, u1, yc + 0.09, 2.03, um, yc + 0.09, 1.93], p.col(cols[k % cols.length]));
      }
    }
  });
  if (st.open) {
    // Lowering the superstructure onto the hull.
    m.add(1.78, 1.3, 0.62 + hb, 2.22, 1.72, 2.02, (p) => {
      p.line(2.0, 1.51, 2.02, 2.0, 1.51, 1.3, p.col('#3a3d42'), Math.max(1, p.B * 0.008));
      for (const [cx, cy] of [[1.8, 1.32], [2.2, 1.32], [2.2, 1.7], [1.8, 1.7]]) p.line(2.0, 1.51, 1.3, cx, cy, 0.95 + hb + 0.3, p.col('#3a3d42'), Math.max(0.6, p.B * 0.005));
      deckhouse(p, 0.92 + hb);
    });
  } else if (st.busy && !st.event) {
    m.add(1.84, 2.44, 0.6, 2.16, 2.76, 2.02, (p) => {
      p.line(2.0, 2.6, 2.02, 2.0, 2.6, 0.95, p.col('#3a3d42'), Math.max(1, p.B * 0.008));
      p.box(1.86, 2.46, 0.62, 0.28, 0.28, 0.26, PRIMER, { top: '#d47a52' });
    });
  } else {
    m.add(1.97, yc - 0.03, 1.5, 2.03, yc + 0.03, 2.02, (p) => {
      p.line(2.0, yc, 2.02, 2.0, yc, 1.55, p.col('#3a3d42'), Math.max(1, p.B * 0.008));
      p.box(1.975, yc - 0.025, 1.5, 0.05, 0.05, 0.05, '#c8362c');
    });
  }

  // The fabrication hall, open toward the dock.
  const hx = 0.12, hy = 0.15, hw = 0.94, hd = 2.2, hh = 0.72;
  const hall = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, hx, hy, hw, hd), shade = p.shadeOf(side);
    if (p.B >= 56) {
      const g = ctx(p);
      g.beginPath();
      for (let u = lo + 0.04; u < hi - 0.01; u += 0.04) {
        const [x, y] = side === 'n' || side === 's' ? [u, plane] : [plane, u];
        g.moveTo(p.X(x, y), p.Y(x, y, 0)); g.lineTo(p.X(x, y), p.Y(x, y, hh));
      }
      g.strokeStyle = p.rgba('#2f3a46', 0.16); g.lineWidth = Math.max(0.5, p.B * 0.004); g.stroke();
    }
    p.wall(side, plane, lo, hi, hh - 0.1, hh - 0.02, pane(p, side, 1, 0.9, '#8fb3c8'));
    if (side === 'e') rollDoor(p, side, plane, 1.25, 0.38, 0, 0.56, st.closed ? 0 : 0.8, '#ffd27e', () => {
      if (!st.closed) p.wall(side, plane, 1.0, 1.4, 0.04, 0.24, p.col(PRIMER));
    });
    if (side === 's') rollDoor(p, side, plane, 0.59, 0.3, 0, 0.52, st.closed ? 0 : 0.6, '#ffd27e');
  };
  m.box(hx, hy, 0, hw, hd, hh, '#a9b7c4', { faces: allSides(hall) });
  m.add(hx - 0.03, hy - 0.03, hh, hx + hw + 0.03, hy + hd + 0.03, hh + 0.16, (p) => p.gable(hx, hy, hh, hw, hd, 0.16, '#6f7a86', '#a9b7c4', 0.03, 'y'));
  m.mark(hx, hy, hw, hd, hh + 0.16);

  // A prefabricated hull block in primer, and stacks of steel plate.
  m.solid(0.28, 2.62, 0, 0.56, 0.42, 0.26, PRIMER, { top: '#d47a52', faces: allSides((p, side) => {
    const [plane, lo, hi] = span(side, 0.28, 2.62, 0.56, 0.42);
    for (const f of [0.33, 0.66]) { const u = lo + (hi - lo) * f; p.wall(side, plane, u, u + 0.01, 0, 0.26, p.col('#8a3f22', p.shadeOf(side))); }
  }) });
  for (let k = 0; k < 3; k++) {
    const px = 2.98 + k * 0.24, layers = 3 + ((k + v) % 3);
    for (let l = 0; l < layers; l++) m.box(px, 1.92, l * 0.025, 0.2, 0.38, 0.025, l % 2 ? '#7a5a48' : '#6b4f40');
    m.mark(px, 1.92, 0.2, 0.38, layers * 0.025);
  }

  // The workshop with its sawtooth roof, and the office with its flag.
  const bx = 2.95, by = 0.15, bw = 0.93, bd = 1.4, bh = 0.5;
  m.box(bx, by, 0, bw, bd, bh, C.brick, { faces: allSides((p, side) => {
    const [plane, lo, hi] = span(side, bx, by, bw, bd), shade = p.shadeOf(side);
    const n = Math.round((hi - lo) / 0.18);
    for (let k = 0; k < n; k++) {
      const u = lo + 0.06 + k * (hi - lo - 0.12) / n;
      p.wall(side, plane, u + 0.02, u + (hi - lo - 0.12) / n - 0.02, 0.18, 0.4, pane(p, side, k, 0.8));
    }
    p.wall(side, plane, lo, hi, bh - 0.03, bh, p.col('#e7dccb', shade));
  }) });
  sawtooth(m, bx, by, bw, bd, bh, 3, 0.18, '#6f7680', C.brick);
  block(m, 3.0, 2.75, 0, 0.88, 0.64, 0.5, '#e8e2d4', {
    top: '#bdb7ab', bands: [[0.46, 0.5, '#2f5f9f']],
    windows: { z0: 0.08, z1: 0.42, rows: 2, every: 0.15, lit: 0.75 },
    doors: [{ side: 'w', u: 3.07, half: 0.05, h: 0.2, hex: '#2f5f9f', glass: true }],
  });
  flagpole(m, 3.72, 3.62, 0.62, v === 0 ? ['#2f5f9f', '#f4f1ea', '#2f5f9f'] : ['#d64545', '#f4f1ea', '#d64545']);
  lampPost(m, 1.28, 3.7, 0.42, true);
  lampPost(m, 2.72, 3.7, 0.42, true);
  if (st.event) {
    const crowd: [number, number, number][] = [];
    for (let k = 0; k < 6; k++) crowd.push([1.4, 2.4 + k * 0.22, 30 + k], [2.6, 2.5 + k * 0.2, 50 + k]);
    people(m, crowd, 0.14);
    people(m, [[0.9, 3.5, 70], [1.0, 3.62, 71], [3.1, 3.5, 72], [3.25, 3.6, 73]]);
  } else if (!st.closed) {
    people(m, [[0.95, 3.22, 3], [2.95, 2.5, 5]], 0, { shirt: '#e8833a', hat: '#f2c230' });
  }
  // A tank for the welding gases by the hall.
  tank(m, 1.16, 0.21, 0, 0.36, 0.05, '#e9e6dc', { cap: 'dome' });
}

export const SHIPYARD = defineDistrict({
  key: 'shipyard', name: 'Shipyard', family: 'industry', size: 4, height: 2.4, variants: 2,
  stages: ['Crane lowering the superstructure onto the hull', 'Hull block on the crane, welders at work', 'Crane parked, yard quiet', 'Launch: dock flooded, ship afloat, crowd and bunting'],
  front: 'The dry dock and its gate open onto the water on +y.',
  lit: 'staff',
  build: shipyard,
});
