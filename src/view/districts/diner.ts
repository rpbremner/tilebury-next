/* The Diner (1x1): a stainless dining car on a corner lot, or a swept-roof coffee shop.

   Open: a few cars and customers at the counter windows. Busy: the lot full and a line at the
   door. Closed: sign dark, blinds down, one trash can. Event: the lunch rush from the offices.
   Scenes: 1, a Police Station's patrol cars fill every space in the lot. 2, golf carts from the
   Retirement Village do. The loop: steam off the cup on the roof sign, and its neon. */
import { hash01 } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import { C, CAR_PAINT, allSides, car, clearOf, glowAt, lines, lot, people, span, staffLit, type DistrictModel, type Painter, type Side } from './kit.ts';
import { blink, golfCart, hvac, neon, neonSign, patrolCar, planter, queue } from './props.ts';

const CHROME = '#cfd6db', RED = '#d23a35', TEAL = '#2ba6a0', PINK = '#ff5fa2';

// The counter seen through the windows: heads and red stools against the warm room.
function counter(p: Painter, side: Side, plane: number, lo: number, hi: number, z0: number, z1: number, full: number): void {
  const n = Math.max(3, Math.round((hi - lo) / 0.075)), w = (hi - lo) / n;
  for (let k = 0; k < n; k++) {
    const a = lo + k * w + 0.005, b = lo + (k + 1) * w - 0.005;
    p.wall(side, plane, a, b, z0, z1, staffLit(p) ? p.lit('#ffdf98') : p.col('#8fb9cc', p.shadeOf(side) * (0.96 + 0.12 * hash01(k, 3, 9))));
    if (hash01(k, 7, 21) < full) {
      const m = (a + b) / 2, dark = staffLit(p) ? '#6b3a2a' : p.col('#3a4652', p.shadeOf(side));
      p.wall(side, plane, m - 0.012, m + 0.012, z0, z0 + 0.035, dark);
      p.wall(side, plane, m - 0.007, m + 0.007, z0 + 0.035, z0 + 0.052, dark);
    }
  }
}

function sign(m: DistrictModel, x: number, y: number, z: number, picture: 'cup' | 'star', hex: string, trim: string, turn: number, closed: boolean): void {
  m.add(x - 0.15, y - 0.02, z, x + 0.15, y + 0.02, z + 0.3, (p) => {
    const lw = Math.max(0.8, p.B * 0.011), post = p.col('#5d6168');
    p.line(x - 0.1, y, z, x - 0.1, y, z + 0.1, post, lw); p.line(x + 0.1, y, z, x + 0.1, y, z + 0.1, post, lw);
    p.box(x - 0.14, y - 0.015, z + 0.06, 0.28, 0.03, 0.22, trim, { faces: allSides((q, s) => {
      if (s !== 's' && s !== 'n') return;
      const plane = s === 's' ? y + 0.015 : y - 0.015;
      q.wall(s, plane, x - 0.125, x + 0.125, z + 0.072, z + 0.268, q.col('#20303d', q.shadeOf(s)));
      neonSign(q, s, plane, x, z + (picture === 'cup' ? 0.155 : 0.17), picture === 'cup' ? 0.075 : 0.085, picture, hex, { on: !closed && (picture === 'cup' || blink(turn, 0.75)) });
      neon(q, s, plane, [x - 0.125, z + 0.072, x + 0.125, z + 0.072, x + 0.125, z + 0.268, x - 0.125, z + 0.268], trim === RED ? '#ffd36b' : PINK, { close: true, on: !closed && blink(turn, 0.75, 0.25), w: 0.009 });
    }) });
    if (!closed && staffLit(p)) glowAt(p, x, y, z + 0.17, 0.3, hex, 0.3);
  });
}

function diningCar(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const x = 0.09, y = 0.24, w = 0.82, d = 0.32, h = 0.25;
  m.solid(0.24, 0.07, 0, 0.5, 0.165, 0.2, '#d8d0c0', { top: '#a8a39a', faces: allSides((p, s) => {
    const [pl, lo] = span(s, 0.24, 0.07, 0.5, 0.165);
    if (s === 'n') p.wall(s, pl, lo + 0.06, lo + 0.15, 0, 0.14, p.col('#7a6f63', p.shadeOf(s)));
  }) });
  hvac(m, 0.32, 0.09, 0.2, 0.14, 0.1);
  // Fluted steel below the windows, a red belt, a rounded roof edge.
  m.box(x, y, 0, w, d, h, CHROME, { top: '#e4e8ea', faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s);
    p.wall(s, pl, lo, hi, 0, 0.03, p.col('#6b7179', f));
    for (let k = 0; k < 4; k++) p.wall(s, pl, lo, hi, 0.036 + k * 0.013, 0.042 + k * 0.013, p.col('#f4f7f8', f));
    p.wall(s, pl, lo, hi, 0.088, 0.104, p.col(RED, f));
    if (st.closed) p.wall(s, pl, lo + 0.03, hi - 0.03, 0.115, 0.2, p.col('#b9bec2', f));
    else counter(p, s, pl, lo + 0.03, hi - 0.03, 0.115, 0.2, st.busy ? 0.95 : 0.5);
    p.wall(s, pl, lo, hi, 0.212, 0.224, p.col(RED, f));
    neon(p, s, pl, [lo + 0.01, 0.236, hi - 0.01, 0.236], PINK, { on: !st.closed, w: 0.011 });
  }) });
  m.mark(x, y, w, d, h + 0.04);
  m.box(x + 0.025, y + 0.025, h, w - 0.05, d - 0.05, 0.035, '#dfe4e6', { top: '#eef1f2' });
  // A glass-block entry under its own fin.
  m.solid(0.42, y + d, 0, 0.16, 0.085, 0.235, '#c4dbe3', { top: '#e4e8ea', faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, 0.42, y + d, 0.16, 0.085), f = p.shadeOf(s);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
      const u = lo + (hi - lo) * c / 4;
      p.wall(s, pl, u + 0.003, u + (hi - lo) / 4 - 0.003, 0.012 + r * 0.043, 0.049 + r * 0.043, staffLit(p) && !st.closed ? p.lit(r % 2 === c % 2 ? '#ffeec2' : '#ffd98a') : p.col(r % 2 === c % 2 ? '#d5e8ee' : '#b3d0da', f));
    }
    if (s === 's') p.wall(s, pl, 0.465, 0.535, 0, 0.17, p.col(RED, f * 0.9));
  }) });
  sign(m, 0.5, y + 0.12, h + 0.035, 'cup', '#ffe7a3', RED, turn, st.closed);
}

function coffeeShop(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const x = 0.14, y = 0.16, w = 0.6, d = 0.42;
  // Stone end wall and a glass front under a roof that sweeps up toward the street.
  m.solid(x, y, 0, 0.09, d, 0.34, '#a98a6b', { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, 0.09, d);
    for (let r = 0; r < 5; r++) for (let c = 0; c < Math.round((hi - lo) / 0.06); c++) {
      const u = lo + 0.004 + c * 0.06;
      p.wall(s, pl, u, Math.min(hi - 0.002, u + 0.05), 0.008 + r * 0.066, 0.064 + r * 0.066, p.col(['#b79a7a', '#9c7d5e', '#c4a98a'][(r * 5 + c * 3) % 3], p.shadeOf(s)));
    }
  }) });
  m.solid(x + 0.09, y, 0, w - 0.09, d, 0.22, '#f1ead8', { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x + 0.09, y, w - 0.09, d), f = p.shadeOf(s);
    if (s === 'n') { p.wall(s, pl, lo + 0.08, lo + 0.17, 0, 0.16, p.col('#7a6f63', f)); return; }
    p.wall(s, pl, lo, hi, 0, 0.05, p.col(TEAL, f));
    if (st.closed) p.wall(s, pl, lo + 0.02, hi - 0.02, 0.06, 0.2, p.col('#cfc6b2', f));
    else counter(p, s, pl, lo + 0.02, hi - 0.02, 0.06, 0.2, st.busy ? 0.95 : 0.5);
  }) });
  m.add(x + 0.06, y - 0.05, 0.22, x + w + 0.09, y + d + 0.13, 0.42, (p) => {
    const x0 = x + 0.07, x1 = x + w + 0.08, y0 = y - 0.04, y1 = y + d + 0.12, zb = 0.235, zf = 0.385;
    for (const s of ['e', 'w'] as const) if (p.visible(s)) {
      const X = s === 'e' ? x1 : x0;
      p.poly([X, y0, zb - 0.012, X, y1, zf - 0.03, X, y1, zf, X, y0, zb + 0.022], p.col('#f7f3ea', p.shadeOf(s)));
      p.poly([X, y + d, 0.22, X, y + d, zf - 0.075, X, y, zb], p.col('#8fb9cc', p.shadeOf(s) * 0.9));
    }
    if (p.visible('s')) {
      p.poly([x0, y + d, 0.22, x1 - 0.08, y + d, 0.22, x1 - 0.08, y + d, zf - 0.07, x0, y + d, zf - 0.07], staffLit(p) && !st.closed ? p.lit('#ffdf98') : p.col('#8fb9cc', p.shadeOf('s')));
      p.poly([x0, y1, zf - 0.03, x1, y1, zf - 0.03, x1, y1, zf, x0, y1, zf], p.col('#f7f3ea', p.shadeOf('s')));
    }
    p.poly([x0, y0, zb + 0.022, x1, y0, zb + 0.022, x1, y1, zf, x0, y1, zf], p.col(TEAL, 1.08));
    for (let k = 1; k < 5; k++) { const u = x0 + (x1 - x0) * k / 5; p.line(u, y0, zb + 0.023, u, y1, zf + 0.001, p.rgba('#0f5f5b', 0.35), Math.max(0.6, p.B * 0.006)); }
    neon(p, 's', y1, [x0 + 0.01, zf - 0.015, x1 - 0.01, zf - 0.015], PINK, { on: !st.closed, w: 0.011 });
  });
  m.shade(x + 0.06, y - 0.04, w + 0.02, d + 0.15, 0.36);
  // The sign stands on its own pole, taller than the roof.
  m.add(0.845, 0.3, 0, 0.955, 0.36, 0.78, (p) => {
    p.line(0.88, 0.33, 0, 0.88, 0.33, 0.72, p.col('#e9e6df'), Math.max(1.2, p.B * 0.022));
    p.line(0.925, 0.33, 0, 0.925, 0.33, 0.6, p.col(RED), Math.max(1, p.B * 0.014));
  });
  m.mark(0.85, 0.3, 0.1, 0.06, 0.8);
  m.add(0.77, 0.3, 0.78, 0.99, 0.36, 1.02, (p) => {
    for (const s of ['s', 'n'] as const) neonSign(p, s, 0.33, 0.88, 0.89, 0.1, 'star', '#ffd36b', { on: !st.closed && blink(turn, 0.75), w: 0.02 });
    if (staffLit(p) && !st.closed) glowAt(p, 0.88, 0.33, 0.89, 0.22, '#ffd36b', 0.4);
  });
  planter(m, 0.24, 0.6, 0.3, 0.05, '#e5484d');
}

function diner(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  lot(m, C.asphalt, (p) => {
    p.flat(0.03, 0.03, 0.004, 0.94, 0.62, p.col('#cfc9bc'));
    lines(p, [0.1, 0.72, 0.1, 0.95, 0.285, 0.72, 0.285, 0.95, 0.47, 0.72, 0.47, 0.95, 0.655, 0.72, 0.655, 0.95, 0.84, 0.72, 0.84, 0.95], 0.005, C.line, 0.012);
  });
  if (v === 0) diningCar(m, st, now); else coffeeShop(m, st, now);
  m.pool(0.5, 0.7, 0.42, 0.24, true);
  const bays = [0.192, 0.377, 0.562, 0.747];
  if (st.closed) {
    m.add(0.9, 0.7, 0, 0.95, 0.75, 0.09, (p) => p.cylinder(0.925, 0.725, 0, 0.085, 0.022, '#5d6168'));
    return;
  }
  bays.forEach((x, k) => {
    if (now.scene === 1) patrolCar(m, x, 0.835, 0);
    else if (now.scene === 2) golfCart(m, x, 0.8, 0, ['#e7d9b8', '#9fd0c0', '#e9b7a2', '#b9c7e6'][k], 0);
    else if (st.busy || k % 2 === v) car(m, x, 0.83, false, CAR_PAINT[(k * 3 + v) % CAR_PAINT.length]);
  });
  const shirt = now.scene === 1 ? '#27406b' : undefined, hat = now.scene === 1 ? '#1d2f52' : now.scene === 2 ? '#f4f1ea' : undefined;
  if (st.busy) queue(m, v === 0 ? [0.62, 0.62, 0.95, 0.62] : [0.56, 0.65, 0.95, 0.65], 4, 3 + v, now.turn, { shirt, hat, gap: v === 0 ? 0.085 : 0.075 });
  else people(m, clearOf(m, [[0.66, 0.65, 12 + v]], 0.02), 0, { shirt, hat });
}

export const DINER = defineDistrict({
  key: 'diner', name: 'Diner', family: 'commerce', size: 1, height: 1.08, variants: 2, frames: 4, beat: 0.45, scenes: 3,
  stages: ['A few at the counter', 'A full lot and a line at the door', 'Sign dark, blinds down', 'The lunch rush from the offices'],
  front: 'The windows, the door and the parking face +y.',
  lit: 'staff',
  plumes: [{ x: 0.42, y: 0.14, z: 0.3, kind: 'steam' }],
  build: diner,
});
