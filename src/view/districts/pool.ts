/* Public Pool (3x3): a lap pool with lane ropes and a deep end, a diving tower and springboard, a
   yellow water slide, a kiddie pool with a mushroom fountain, lifeguard chairs, loungers and
   umbrellas inside a chain-link fence, and a bathhouse along the west side with changing rooms
   and a snack bar onto the deck, its entrance on the street (+y). Open: lap swimmers. Busy: a
   packed swim, towels on the deck. Closed: still water, no one in. Event: a swim meet with a
   swimmer in every lane, backstroke flags and a crowd along the deck. The water is lit from below
   at night, as public pools are, and the deck lamps glow over an unstaffed pool too. */
import { hash01 } from '../../core/util.js';
import { defineDistrict, type Stage } from './art.ts';
import {
  C, block, clearOf, ctx, fence, figure, lampPost, lines, lot, people, scatter, staffLit, umbrella, water,
  type DistrictModel,
} from './kit.ts';

const POOL = { x: 0.62, y: 0.48, w: 1.76, d: 1.26 };
const TOWELS = ['#d9534f', '#3c9d5d', '#2f7fc1', '#e8a33d', '#8e5bb5'] as const;
const CAPS = ['#d64545', '#f4c542', '#f0f0ec', '#2f6fbf', '#4aa36c'] as const;

function lifeguardChair(m: DistrictModel, x: number, y: number, staffed: boolean): void {
  m.add(x - 0.07, y - 0.05, 0, x + 0.07, y + 0.05, 0.47, (p) => {
    const lw = Math.max(1, p.B * 0.01), c = p.col('#f4f1ea');
    for (const [dx, dy] of [[-0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]]) p.line(x + dx, y + dy, 0, x + dx * 0.4, y + dy * 0.4, 0.3, c, lw);
    p.box(x - 0.03, y - 0.03, 0.3, 0.06, 0.06, 0.02, '#f4f1ea');
    p.line(x, y, 0.32, x, y, 0.44, p.col('#8d959e'), lw);
    if (staffed) figure(p, x, y, 0.32, 61, { shirt: '#d64545', seat: true, h: 0.17 });
    p.poly([x - 0.07, y - 0.05, 0.44, x + 0.07, y - 0.05, 0.44, x + 0.07, y + 0.05, 0.46, x - 0.07, y + 0.05, 0.46], p.col('#d64545'));
  });
}

function publicPool(m: DistrictModel, v: number, st: Stage): void {
  const { x, y, w, d } = POOL, meet = st.event, lanes = 6, ld = d / lanes;
  lot(m, C.lawn, (p) => {
    p.flat(0.42, 0.08, 0.004, 2.5, 2.86, p.col('#e9e3d6'));
    // The pool: coping, lane stripes on the floor, the deep end, lane ropes, the far wall in shade.
    p.flat(x - 0.05, y - 0.05, 0.005, w + 0.1, d + 0.1, p.col('#f7f4ec'));
    water(p, x, y, w, d, 0.006, { hex: C.pool, glow: true, seed: 11 + v });
    p.flat(x + w - 0.4, y, 0.0065, 0.4, d, p.night ? p.lit('#2f9fbf') : p.col('#46b7cf'));
    for (let k = 0; k < lanes; k++) lines(p, [x + 0.12, y + (k + 0.5) * ld, x + w - 0.12, y + (k + 0.5) * ld], 0.0068, '#2f6f8f', 0.01);
    for (let k = 1; k < lanes; k++) {
      const ly = y + k * ld, segs: number[] = [];
      for (let u = x + 0.03; u < x + w - 0.05; u += 0.1) segs.push(u, ly, u + 0.05, ly);
      lines(p, segs, 0.007, k % 2 ? '#d64545' : '#f2f1ec', 0.012);
    }
    p.flat(x, y, 0.0072, w, 0.025, p.col('#2f6f8f', 0.8));
    // The kiddie pool, and towels on the deck when it's busy.
    p.disc(1.0, 2.32, 0.006, 0.3, p.col('#f7f4ec'));
    p.disc(1.0, 2.32, 0.0065, 0.25, p.night ? p.lit('#5fd0e3') : p.col('#7fdcea'));
    if (st.busy && !meet) for (const [tx, ty, k] of [[1.42, 2.05, 0], [1.78, 2.08, 1], [2.12, 2.02, 2], [2.46, 2.06, 3]] as const) p.flat(tx, ty, 0.0075, 0.16, 0.08, p.col(TOWELS[(k + v) % 5]));
  });
  fence(m, { x0: 0.44, y0: 0.08, x1: 2.92, y1: 2.92, h: 0.2, open: ['w'] });
  // The bathhouse along the west side: changing rooms and a snack bar onto the deck, the entrance on the street.
  block(m, 0.08, 0.25, 0, 0.34, 2.5, 0.3, '#f1ede4', {
    top: '#d9d4ca', bands: [[0.25, 0.3, '#2f8fbf']],
    doors: [{ side: 'e', u: 0.7, half: 0.05, h: 0.2, hex: '#2f6fbf' }, { side: 'e', u: 1.0, half: 0.05, h: 0.2, hex: '#e98ad0' },
      { side: 's', u: 0.25, half: 0.08, h: 0.22, hex: '#2f8fbf', glass: true }],
    windows: { z0: 0.12, z1: 0.2, every: 0.22, lit: 0.7, sides: ['w', 'n'] },
    faces: { e: (p, side) => p.wall(side, 0.42, 1.9, 2.3, 0.1, 0.2, staffLit(p) ? p.lit('#ffe2a0') : p.col('#5d4a3a', p.shadeOf(side))) },
  });
  m.add(0.42, 1.88, 0.17, 0.54, 2.32, 0.29, (p) => p.awning('e', 0.42, 1.88, 2.32, 0.28, 0.11, '#e8a33d', 6));
  // The diving tower with its platform, the springboard, the slide.
  m.add(2.48, 0.9, 0, 2.72, 1.32, 0.52, (p) => {
    p.box(2.5, 0.92, 0, 0.18, 0.38, 0.46, '#f4f1ea', { top: '#2f8fbf' });
    const lw = Math.max(1, p.B * 0.008);
    for (let z = 0.06; z < 0.44; z += 0.06) p.line(2.7, 1.0, z, 2.7, 1.06, z, p.col('#8d959e'), lw);
  });
  m.mark(2.5, 0.92, 0.18, 0.38, 0.46);
  m.add(2.14, 1.07, 0.43, 2.5, 1.15, 0.47, (p) => p.box(2.14, 1.08, 0.44, 0.36, 0.06, 0.018, '#2f8fbf'));
  m.add(2.12, 0.72, 0.12, 2.48, 0.78, 0.18, (p) => {
    p.box(2.4, 0.72, 0.12, 0.06, 0.06, 0.04, '#8d959e');
    p.box(2.12, 0.73, 0.155, 0.32, 0.05, 0.015, '#f4f1ea');
  });
  m.add(2.3, 0.14, 0, 2.84, 0.6, 0.58, (p) => {
    p.box(2.62, 0.16, 0, 0.18, 0.18, 0.48, '#e8c547', { top: '#f4f1ea' });
    const pts = [2.71, 0.36, 0.48, 2.69, 0.5, 0.36, 2.56, 0.56, 0.24, 2.43, 0.56, 0.12, 2.33, 0.52, 0.03];
    p.strokePoly(pts, p.col('#c98a1a'), Math.max(2.5, p.B * 0.055), false);
    p.strokePoly(pts, p.col('#f4c542'), Math.max(1.6, p.B * 0.036), false);
  });
  m.mark(2.62, 0.16, 0.18, 0.18, 0.5);
  // The mushroom fountain in the kiddie pool.
  m.add(0.92, 2.24, 0, 1.08, 2.4, 0.2, (p) => {
    p.cylinder(1.0, 2.32, 0.006, 0.12, 0.018, '#f4f1ea', true);
    p.dome(1.0, 2.32, 0.12, 0.08, '#e8833a');
    if (!st.closed) {
      const g = ctx(p), X = p.X(1.0, 2.32), Y = p.Y(1.0, 2.32, 0.12), R = 0.08 * p.S;
      g.strokeStyle = p.rgba('#ffffff', p.night ? 0.4 : 0.8); g.lineWidth = Math.max(0.6, p.B * 0.006);
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.moveTo(X + Math.cos(a) * R, Y + Math.sin(a) * R * 0.5); g.lineTo(X + Math.cos(a) * R * 1.6, Y + Math.sin(a) * R * 0.8 + R * 0.6); }
      g.stroke();
    }
  });
  lifeguardChair(m, 1.5, 1.88, !st.closed);
  lifeguardChair(m, 2.52, 1.6, !st.closed && st.busy);
  // Loungers, umbrellas, lamps.
  for (let k = 0; k < 3; k++) {
    const lx = 1.5 + k * 0.48;
    m.box(lx, 2.3, 0, 0.22, 0.08, 0.035, '#f4f1ea', { top: '#fbf8f0' });
    umbrella(m, lx + 0.12, 2.6, 0.12, TOWELS[(k + v) % 5], !st.closed, false);
  }
  for (const [lx, ly] of [[0.55, 0.2], [2.85, 0.68], [0.55, 2.82], [2.85, 2.82]] as const) lampPost(m, lx, ly, 0.36);
  // Swimmers, and the crowd when there's a meet.
  if (!st.closed) {
    const swim: [number, number, number][] = [];
    if (meet) for (let k = 0; k < lanes; k++) swim.push([x + 0.3 + hash01(k, 1, 7) * 0.5, y + (k + 0.5) * ld, k * 3]);
    else {
      const n = st.busy ? 20 : 6;
      for (let k = 0; k < n; k++) swim.push([x + 0.12 + hash01(k, 1, 9 + v) * (w - 0.6), y + 0.08 + hash01(k, 2, 9 + v) * (d - 0.16), k * 5 + 1]);
      for (let k = 0; k < (st.busy ? 4 : 2); k++) {
        const a = 0.4 + k * 1.55;
        swim.push([1.0 + Math.cos(a) * 0.17, 2.32 + Math.sin(a) * 0.15, k * 7 + 2]);
      }
    }
    for (const [sx, sy, k] of swim) m.add(sx - 0.03, sy - 0.03, 0.006, sx + 0.03, sy + 0.03, 0.06, (p) => figure(p, sx, sy, 0.006, k, { swim: true, shirt: CAPS[k % 5] }));
    if (st.busy) people(m, clearOf(m, scatter(1.4, 1.9, 1.45, 0.9, meet ? 30 : 16, 21 + v, 0.09), 0.035).slice(0, meet ? 14 : 8));
    if (meet) {
      m.add(x + 0.26, y - 0.02, 0.29, x + w - 0.26, y + d + 0.02, 0.36, (p) => {
        for (const fx of [x + 0.28, x + w - 0.28]) {
          const pts: number[] = [];
          for (let k = 0; k <= 8; k++) pts.push(fx, y + k * d / 8, 0.34 - 0.02 * Math.sin(k / 8 * Math.PI));
          p.strokePoly(pts, p.col('#5d6168'), Math.max(0.6, p.B * 0.004), false);
          for (let k = 0; k < 8; k++) {
            const fy = y + (k + 0.5) * d / 8;
            p.poly([fx, fy - 0.03, 0.335, fx, fy + 0.03, 0.335, fx, fy, 0.3], p.col(['#d64545', '#f4f1ea', '#2f6fbf'][k % 3]));
          }
        }
      });
    }
  }
}

export const PUBLIC_POOL = defineDistrict({
  key: 'public_pool', name: 'Public Pool', family: 'parks', size: 3, height: 0.7, variants: 2,
  stages: ['Lap swimmers', 'A packed swim, towels on the deck', 'Still water, no one in', 'Swim meet, a swimmer in every lane'],
  front: 'The bathhouse entrance faces the street on +y; the deck lies east of it.',
  lit: 'always',
  build: publicPool,
});
