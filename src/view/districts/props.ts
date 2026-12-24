/* Props for the homes, businesses, farms and services added in the December 23 catalog: neon and
   marquee bulbs, awnings, balconies, fire escapes, rooftop clutter, boats, golf carts and other
   vehicles, lines of people, birds, crops, loungers, masts and dishes. They build on kit.ts and
   keep its rules: lot coordinates, z in world height, the front facing +y, and parts whose boxes
   stay apart so that they sort.

   What moves takes `turn`, the share of a building's loop from 0 to just under 1 (art.ts Showing).
   Motion is small and returns to where it began, so a loop has no jump. Nothing here draws from a
   random stream: the same seed always gives the same picture. */
import { hash01, hashInt } from '../../core/util.js';
import {
  C, CAR_PAINT, allSides, ctx, figure, glowAt, onWall, pane, prism, span, staffLit, vehicle,
  type DistrictModel, type FigureOpts, type Painter, type Side,
} from './kit.ts';

const TAU = Math.PI * 2;
// A wave through the loop, offset so that neighbors don't move together.
export function sway(turn: number, k = 0): number { return Math.sin((turn + hash01(k, 41, 7)) * TAU); }
// On for the first `share` of the loop, starting `lag` of the way through it.
export function blink(turn: number, share = 0.5, lag = 0): boolean { return (turn + 1 - lag) % 1 < share; }

function rgba(hex: string, a: number): string {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}
function pale(hex: string, t: number): string {
  const v = parseInt(hex.slice(1), 16), k = (s: number) => Math.round(((v >> s) & 255) + (255 - ((v >> s) & 255)) * t);
  return `rgb(${k(16)},${k(8)},${k(0)})`;
}

// ---- Light ---------------------------------------------------------------------------------------

// A glass tube on a wall along [u, z, ...]: bright with a halo at night when staffed, plain by day.
export function neon(p: Painter, side: Side, plane: number, path: readonly number[], hex: string,
  o: { on?: boolean; close?: boolean; w?: number; always?: boolean } = {}): void {
  if (!p.visible(side)) return;
  const out = side === 's' || side === 'e' ? 0.008 : -0.008, v: number[] = [], close = !!o.close;
  for (let k = 0; k < path.length; k += 2) { const [x, y] = onWall(side, plane + out, path[k]); v.push(x, y, path[k + 1]); }
  const w = Math.max(0.8, p.B * (o.w ?? 0.013)), g = ctx(p);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (p.night && o.on !== false && (p.lights || o.always)) {
    p.strokePoly(v, rgba(hex, 0.22), w * 5, close);
    p.strokePoly(v, rgba(hex, 0.5), w * 2.4, close);
    p.strokePoly(v, pale(hex, 0.55), w, close);
  } else p.strokePoly(v, p.col(hex, p.night ? 0.8 : 0.96), w, close);
  g.lineCap = 'butt'; g.lineJoin = 'miter';
}

// Pictures a sign can hold, as strokes in a square from -1 to 1. No sign here is written.
const circle = (x: number, y: number, r: number, n = 16, from = 0, to = TAU): number[] => {
  const out: number[] = [];
  for (let k = 0; k <= n; k++) { const a = from + (to - from) * k / n; out.push(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  return out;
};
const SIGNS = {
  cup: [[-0.62, 0.35, -0.5, -0.7, 0.4, -0.7, 0.52, 0.35, -0.62, 0.35], circle(0.56, -0.1, 0.28, 8, -1.3, 1.3), [-0.3, 0.6, -0.18, 0.8, -0.3, 1], [0.1, 0.6, 0.22, 0.8, 0.1, 1]],
  martini: [[-0.75, 0.8, 0.75, 0.8, 0, -0.05, -0.75, 0.8], [0, -0.05, 0, -0.8], [-0.4, -0.85, 0.4, -0.85], circle(0.12, 0.5, 0.13, 8)],
  moon: [[...circle(0, 0, 0.85, 16, 0.9, 5.4), ...circle(0.36, 0, 0.62, 12, 4.9, 1.4)]],
  reel: [circle(0, 0, 0.9), circle(0, 0.42, 0.22, 8), circle(-0.38, -0.24, 0.22, 8), circle(0.38, -0.24, 0.22, 8)],
  fish: [[...circle(-0.1, 0, 0.62, 14, 0.5, TAU - 0.5), 0.9, -0.5, 0.9, 0.5, 0.44, 0.3], circle(-0.42, 0.12, 0.08, 6)],
  fork: [[-0.45, 0.9, -0.45, 0.35, -0.28, 0.15, -0.28, -0.9], [-0.28, 0.9, -0.28, 0.15], [-0.11, 0.9, -0.11, 0.35, -0.28, 0.15], [0.35, -0.9, 0.35, 0.9, 0.55, 0.5, 0.52, 0, 0.35, 0]],
  star: [Array.from({ length: 22 }, (_, i) => { const k = i >> 1, r = k % 2 ? 0.4 : 0.95, a = Math.PI / 2 + k * Math.PI / 5; return i % 2 ? Math.sin(a) * r : Math.cos(a) * r; })],
  note: [circle(-0.4, -0.6, 0.26, 10), circle(0.5, -0.4, 0.26, 10), [-0.14, -0.6, -0.14, 0.7, 0.76, 0.9, 0.76, -0.4]],
  apple: [[0, 0.45, 0.5, 0.6, 0.78, 0.1, 0.5, -0.65, 0.15, -0.8, 0, -0.68, -0.15, -0.8, -0.5, -0.65, -0.78, 0.1, -0.5, 0.6, 0, 0.45, 0.1, 0.9]],
  cart: [[-0.95, 0.7, -0.65, 0.7, -0.4, -0.35, 0.6, -0.35, 0.85, 0.4, -0.56, 0.4], circle(-0.25, -0.7, 0.14, 8), circle(0.48, -0.7, 0.14, 8)],
  crown: [[-0.8, -0.6, -0.9, 0.5, -0.4, 0, 0, 0.8, 0.4, 0, 0.9, 0.5, 0.8, -0.6, -0.8, -0.6]],
  wave: [[-0.95, 0.25, -0.6, 0.55, -0.25, 0.25, 0.1, 0.55, 0.45, 0.25, 0.9, 0.55], [-0.95, -0.35, -0.6, -0.05, -0.25, -0.35, 0.1, -0.05, 0.45, -0.35, 0.9, -0.05]],
  bolt: [[0.2, 0.95, -0.45, 0.05, 0, 0.05, -0.2, -0.95, 0.5, 0.15, 0.05, 0.15, 0.2, 0.95]],
} as const satisfies Record<string, readonly (readonly number[])[]>;
export type SignPicture = keyof typeof SIGNS;

export function neonSign(p: Painter, side: Side, plane: number, u: number, z: number, r: number, picture: SignPicture, hex: string,
  o: { on?: boolean; w?: number; always?: boolean } = {}): void {
  for (const stroke of SIGNS[picture] as readonly (readonly number[])[]) {
    neon(p, side, plane, stroke.map((v, k) => (k % 2 ? z : u) + v * r), hex, o);
  }
}

// Bulbs along [u, z, ...] on a wall. With `turn`, a gap runs along them.
export function bulbs(p: Painter, side: Side, plane: number, path: readonly number[], gap: number, turn: number, hex = '#ffe7a3', on = true): void {
  if (!p.visible(side)) return;
  const g = ctx(p), out = side === 's' || side === 'e' ? 0.01 : -0.01, r = Math.max(0.7, 0.012 * p.S);
  let k = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const len = Math.hypot(path[i + 2] - path[i], path[i + 3] - path[i + 1]), n = Math.max(1, Math.round(len / gap));
    for (let j = 0; j < n; j++, k++) {
      const t = j / n, [x, y] = onWall(side, plane + out, path[i] + (path[i + 2] - path[i]) * t), z = path[i + 1] + (path[i + 3] - path[i + 1]) * t;
      const lit = p.night && p.lights && on && (k + Math.floor(turn * 4)) % 4 !== 0, X = p.X(x, y), Y = p.Y(x, y, z);
      if (lit) { g.fillStyle = rgba(hex, 0.3); g.beginPath(); g.arc(X, Y, r * 2.4, 0, TAU); g.fill(); }
      g.fillStyle = lit ? pale(hex, 0.3) : p.col('#f4ead0', p.night ? 0.8 : 1);
      g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill();
    }
  }
}

// A beam from (x, y, z) across the night sky, leaning `lean` tiles on screen over `h` of height.
export function beam(p: Painter, x: number, y: number, z: number, h: number, lean: number, hex = '#fff6d8', alpha = 0.26): void {
  if (!staffLit(p)) return;
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), X1 = X + lean * p.B, Y1 = Y - h * p.zk, w = 0.09 * p.B;
  const grad = g.createLinearGradient(X, Y, X1, Y1);
  grad.addColorStop(0, rgba(hex, alpha * 1.8)); grad.addColorStop(1, rgba(hex, 0));
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(X - 0.012 * p.B, Y); g.lineTo(X1 - w, Y1); g.lineTo(X1 + w, Y1); g.lineTo(X + 0.012 * p.B, Y); g.closePath(); g.fill();
}

// ---- Walls and roofs -----------------------------------------------------------------------------

// A striped canopy out from a wall, over a door or shop window.
export function awning(m: DistrictModel, side: Side, plane: number, a0: number, a1: number, z: number, depth: number, hex: string, stripes = 6): void {
  const out = side === 'n' || side === 'w' ? -depth : depth, lo = Math.min(plane, plane + out), hi = Math.max(plane, plane + out);
  const draw = (p: Painter) => p.awning(side, plane, a0, a1, z, depth, hex, stripes);
  if (side === 'n' || side === 's') m.add(a0, lo, z - 0.12, a1, hi, z, draw);
  else m.add(lo, a0, z - 0.12, hi, a1, z, draw);
}

// A box out from a wall: [u0, u1] along it, `depth` out of it, from z0 up by h.
export function ledge(m: DistrictModel, side: Side, plane: number, u0: number, u1: number, depth: number, z0: number, h: number, hex: string, opt?: object): void {
  if (side === 's') m.box(u0, plane, z0, u1 - u0, depth, h, hex, opt);
  else if (side === 'n') m.box(u0, plane - depth, z0, u1 - u0, depth, h, hex, opt);
  else if (side === 'e') m.box(plane, u0, z0, depth, u1 - u0, h, hex, opt);
  else m.box(plane - depth, u0, z0, depth, u1 - u0, h, hex, opt);
}

// Balconies up a wall: slabs with a railing, some with a plant, a chair or washing over the rail.
export function balconies(m: DistrictModel, side: Side, plane: number, us: readonly number[], half: number, z0: number, floors: number, fh: number,
  o: { depth?: number; slab?: string; rail?: string; life?: number; seed?: number } = {}): void {
  const depth = o.depth ?? 0.07, seed = o.seed ?? 5, rail = o.rail ?? '#e9e6df';
  us.forEach((u, c) => {
    for (let f = 0; f < floors; f++) {
      const z = z0 + f * fh, k = c * 17 + f;
      ledge(m, side, plane, u - half, u + half, depth, z - 0.018, 0.085, o.slab ?? '#d9d5cb', { faces: allSides((p, s) => {
        const [pl, lo, hi] = span(s, ...rectOf(side, plane, u - half, u + half, depth));
        p.wall(s, pl, lo, hi, z, z + 0.067, p.col(rail, p.shadeOf(s) * 0.86));
        p.wall(s, pl, lo + 0.006, hi - 0.006, z + 0.008, z + 0.055, p.col(rail, p.shadeOf(s)));
        if (s === side && hash01(k, 1, seed) < (o.life ?? 0.35)) {
          const w = lo + (hi - lo) * (0.2 + 0.5 * hash01(k, 2, seed)), hue = ['#d64545', '#3f7fd6', '#f4c542', '#4aa36c', '#e98ad0'][hashInt(k, 3, seed) % 5];
          p.wall(s, pl + (s === 's' || s === 'e' ? 0.002 : -0.002), w, w + 0.045, z + 0.012, z + 0.069, p.col(hue, p.shadeOf(s) * 1.05));
        }
      }), top: '#8f8a80' });
    }
  });
}
function rectOf(side: Side, plane: number, u0: number, u1: number, depth: number): [number, number, number, number] {
  if (side === 's') return [u0, plane, u1 - u0, depth];
  if (side === 'n') return [u0, plane - depth, u1 - u0, depth];
  if (side === 'e') return [plane, u0, depth, u1 - u0];
  return [plane - depth, u0, depth, u1 - u0];
}

// An iron fire escape down a wall: landings at each floor joined by zigzag flights.
export function fireEscape(m: DistrictModel, side: Side, plane: number, u0: number, u1: number, z0: number, floors: number, fh: number, hex = '#2f3338'): void {
  const [x, y, w, d] = rectOf(side, plane, u0, u1, 0.06);
  m.add(x, y, z0 - 0.02, x + w, y + d, z0 + (floors - 1) * fh + 0.1, (p) => {
    if (!p.visible(side)) return;
    const out = side === 's' || side === 'e' ? 0.055 : -0.055, iron = p.col(hex), lw = Math.max(0.6, p.B * 0.008);
    const at = (u: number, z: number, near = false): [number, number, number] => { const [a, b] = onWall(side, plane + (near ? out * 0.15 : out), u); return [a, b, z]; };
    for (let f = 0; f < floors; f++) {
      const z = z0 + f * fh;
      p.poly([...at(u0, z, true), ...at(u1, z, true), ...at(u1, z), ...at(u0, z)], p.col('#4a5058', 0.9));
      p.line(...at(u0, z), ...at(u1, z), iron, lw);
      p.line(...at(u0, z + 0.075), ...at(u1, z + 0.075), iron, lw * 0.8);
      for (let k = 0; k <= 4; k++) { const u = u0 + (u1 - u0) * k / 4; p.line(...at(u, z), ...at(u, z + 0.075), iron, lw * 0.6); }
      if (f + 1 < floors) {
        const a = f % 2 ? u1 - 0.02 : u0 + 0.02, b = f % 2 ? u0 + 0.04 : u1 - 0.04;
        p.line(...at(a, z), ...at(b, z + fh), iron, lw * 1.2);
      }
    }
  });
}

// A gable roof as a part, with a chimney if asked. Its ridge runs along x or y.
export function gable(m: DistrictModel, x: number, y: number, z: number, w: number, d: number, rh: number, roof: string, wall: string, axis: 'x' | 'y', over = 0.03): void {
  m.add(x - over, y - over, z, x + w + over, y + d + over, z + rh, (p) => p.gable(x, y, z, w, d, rh, roof, wall, over, axis));
}
export function hip(m: DistrictModel, x: number, y: number, z: number, w: number, d: number, rh: number, hex: string, over = 0.03): void {
  m.add(x - over, y - over, z, x + w + over, y + d + over, z + rh, (p) => p.hipRoof(x, y, z, w, d, rh, hex, over));
}

// A timber water tank on legs, with its cone.
export function roofTank(m: DistrictModel, x: number, y: number, z: number, r = 0.075): void {
  m.add(x - r, y - r, z, x + r, y + r, z + 0.38, (p) => {
    const lw = Math.max(0.7, p.B * 0.009), leg = p.col('#4b423a');
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.line(x + a * r * 0.7, y + b * r * 0.7, z, x + a * r * 0.7, y + b * r * 0.7, z + 0.13, leg, lw);
    p.cylinder(x, y, z + 0.12, z + 0.29, r, '#8c6a4c', false);
    p.cylinder(x, y, z + 0.16, z + 0.172, r * 1.01, '#5d4634', false);
    p.cylinder(x, y, z + 0.24, z + 0.252, r * 1.01, '#5d4634', false);
    const g = ctx(p), X = p.X(x, y), Yb = p.Y(x, y, z + 0.29), Yt = p.Y(x, y, z + 0.375), R = r * 1.08 * p.S;
    g.beginPath(); g.moveTo(X - R, Yb); g.lineTo(X, Yt); g.lineTo(X + R, Yb); g.ellipse(X, Yb, R, R / 2, 0, 0, Math.PI, false); g.closePath();
    g.fillStyle = p.col('#6d5a49', 0.95); g.fill();
  });
}

export function hvac(m: DistrictModel, x: number, y: number, z: number, w = 0.16, d = 0.13): void {
  m.box(x, y, z, w, d, 0.07, '#b9bcbf', { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d);
    for (let k = 1; k < 4; k++) p.wall(s, pl, lo + 0.015, hi - 0.015, z + k * 0.016, z + k * 0.016 + 0.006, p.col('#7f858b', p.shadeOf(s)));
  }), top: '#c9ccce' });
}

// Tilted solar panels in a grid on a roof.
export function solar(m: DistrictModel, x: number, y: number, z: number, nx: number, ny: number, w = 0.13, d = 0.1): void {
  m.add(x, y, z, x + nx * w, y + ny * d, z + 0.05, (p) => {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = x + i * w, b = y + j * d;
      p.poly([a, b, z + 0.045, a + w - 0.015, b, z + 0.045, a + w - 0.015, b + d - 0.02, z + 0.008, a, b + d - 0.02, z + 0.008], p.col('#27457a', 1.05));
      p.line(a + w / 2 - 0.007, b, z + 0.046, a + w / 2 - 0.007, b + d - 0.02, z + 0.009, p.rgba('#8fb0dd', 0.6), Math.max(0.5, p.B * 0.004));
    }
  });
}

// Washing on a line between two posts.
export function laundry(m: DistrictModel, x: number, y: number, len: number, alongX: boolean, z: number, seed: number, turn = 0): void {
  const w = alongX ? len : 0.03, d = alongX ? 0.03 : len;
  m.add(x, y, z, x + w, y + d, z + 0.2, (p) => {
    const at = (t: number, zz: number): [number, number, number] => alongX ? [x + len * t, y + 0.015, zz] : [x + 0.015, y + len * t, zz];
    const lw = Math.max(0.6, p.B * 0.007), n = Math.max(2, Math.round(len / 0.085));
    p.line(...at(0, z), ...at(0, z + 0.19), p.col('#6b6258'), lw); p.line(...at(1, z), ...at(1, z + 0.19), p.col('#6b6258'), lw);
    p.line(...at(0, z + 0.18), ...at(1, z + 0.18), p.rgba('#f4f1ea', 0.8), lw * 0.7);
    for (let k = 0; k < n; k++) {
      const t0 = (k + 0.18) / n, t1 = (k + 0.82) / n, drop = 0.08 + 0.05 * hash01(k, 1, seed), lift = 0.008 * sway(turn, k + seed);
      const hue = ['#f4f1ea', '#d64545', '#3f7fd6', '#f4c542', '#7fb7c9', '#e98ad0'][hashInt(k, 2, seed) % 6];
      p.poly([...at(t0, z + 0.178), ...at(t1, z + 0.178), ...at(t1, z + 0.178 - drop + lift), ...at(t0, z + 0.178 - drop - lift)], p.col(hue));
    }
  });
}

// A curtain-wall tower: graded glass, floors and mullions, and at night a seeded share of lit rooms.
export function glassTower(m: DistrictModel, x: number, y: number, z0: number, w: number, d: number, h: number, glass: string,
  o: { floors?: number; bays?: number; lit?: number; light?: string; line?: string; top?: string; mass?: boolean } = {}): void {
  const floors = o.floors ?? Math.max(1, Math.round(h / 0.22)), z1 = z0 + h;
  m.box(x, y, z0, w, d, h, glass, { top: o.top ?? '#b7bcc2', faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d), bays = o.bays ?? Math.max(2, Math.round((hi - lo) / 0.13)), g = ctx(p);
    const [ax, ay] = onWall(s, pl, lo), grad = g.createLinearGradient(0, p.Y(ax, ay, z1), 0, p.Y(ax, ay, z0)), f = p.shadeOf(s);
    grad.addColorStop(0, p.col(glass, 1.38 * f)); grad.addColorStop(0.5, p.col(glass, 1.04 * f)); grad.addColorStop(1, p.col(glass, 0.8 * f));
    p.wall(s, pl, lo, hi, z0, z1, grad as unknown as string);
    if (staffLit(p)) for (let r = 0; r < floors; r++) for (let c = 0; c < bays; c++) {
      const roll = hash01(c * 13 + (s === 'n' || s === 's' ? 3 : 29), r * 7 + 1, p.seed);
      if (roll < (o.lit ?? 0.4)) p.wall(s, pl, lo + (c + 0.08) * (hi - lo) / bays, lo + (c + 0.92) * (hi - lo) / bays, z0 + (r + 0.16) * h / floors, z0 + (r + 0.84) * h / floors,
        p.lit(o.light ?? ['#ffd77a', '#ffe7a3', '#ffc65c', '#fff0c2'][hashInt(c, r, p.seed) & 3], 0.95));
    }
    const line = p.rgba(o.line ?? '#e8f1f5', p.night ? 0.2 : 0.42), lw = Math.max(0.5, p.B * 0.006);
    for (let r = 1; r < floors; r++) { const z = z0 + r * h / floors, [bx, by] = onWall(s, pl, hi); p.line(ax, ay, z, bx, by, z, line, lw); }
    for (let c = 1; c < bays; c++) { const [cx, cy] = onWall(s, pl, lo + c * (hi - lo) / bays); p.line(cx, cy, z0, cx, cy, z1, line, lw); }
  }) });
  if (o.mass !== false) m.mark(x, y, w, d, z1);
}

// ---- Vehicles and boats --------------------------------------------------------------------------

type Rect = [number, number, number, number];
const HEAD: readonly [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// A point `u` ahead and `v` to the right of (x, y) for something facing `dir` (0 north, 1 east, 2 south, 3 west).
function ahead(x: number, y: number, dir: number, u: number, v: number): [number, number] {
  const [fx, fy] = HEAD[dir & 3];
  return [x + fx * u - fy * v, y + fy * u + fx * v];
}
function deck(x: number, y: number, dir: number, u0: number, u1: number, v0: number, v1: number): Rect {
  const [ax, ay] = ahead(x, y, dir, u0, v0), [bx, by] = ahead(x, y, dir, u1, v1);
  return [Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)];
}

// A golf cart with its canopy and one or two people aboard.
export function golfCart(m: DistrictModel, x: number, y: number, dir: number, hex: string, riders = 1, seed = 1): void {
  const [rx, ry, rw, rd] = deck(x, y, dir, -0.09, 0.09, -0.05, 0.05);
  m.add(rx, ry, 0, rx + rw, ry + rd, 0.17, (p) => {
    p.box(rx, ry, 0.022, rw, rd, 0.04, hex);
    const [sx, sy, sw, sd] = deck(x, y, dir, -0.07, -0.005, -0.045, 0.045);
    p.box(sx, sy, 0.062, sw, sd, 0.02, '#efe7d6');
    for (let k = 0; k < riders; k++) { const [px, py] = ahead(x, y, dir, -0.03, riders > 1 ? (k ? 0.022 : -0.022) : 0); figure(p, px, py, 0.06, seed * 7 + k, { h: 0.13, seat: true, hat: '#f4f1ea' }); }
    const post = p.col('#8d959e'), lw = Math.max(0.6, p.B * 0.007);
    for (const [u, v] of [[-0.075, -0.045], [-0.075, 0.045], [0.05, 0.045], [0.05, -0.045]]) { const [a, b] = ahead(x, y, dir, u, v); p.line(a, b, 0.05, a, b, 0.155, post, lw); }
    const [cx, cy, cw, cd] = deck(x, y, dir, -0.085, 0.06, -0.052, 0.052);
    p.box(cx, cy, 0.153, cw, cd, 0.014, '#f7f3ea');
  });
  m.shade(rx, ry, rw, rd, 0.12);
}

export function patrolCar(m: DistrictModel, x: number, y: number, dir: number, flash = false): void {
  vehicle(m, x, y, dir, { L: 0.3, W: 0.14, H: 0.1, body: '#f2f2ee', roof: '#23272e', stripe: [0.05, 0.075, '#2f63d6'], bar: ['#d63b3b', '#2f63d6'], flash });
}
export function limo(m: DistrictModel, x: number, y: number, dir: number, hex = '#1f2227'): void {
  vehicle(m, x, y, dir, { L: 0.62, W: 0.15, H: 0.1, body: hex, band: [0.075, 0.115] });
}
export function coach(m: DistrictModel, x: number, y: number, dir: number, hex: string, stripe = '#f4f1ea', mass = false): void {
  vehicle(m, x, y, dir, { L: 0.72, W: 0.21, H: 0.24, body: hex, roof: '#e9e6df', band: [0.13, 0.22], stripe: [0.075, 0.1, stripe], sign: '#ffcf5a' }, mass);
}
export function van(m: DistrictModel, x: number, y: number, dir: number, hex: string, stripe?: string): void {
  vehicle(m, x, y, dir, { L: 0.4, W: 0.17, H: 0.19, body: hex, stripe: stripe ? [0.08, 0.12, stripe] : undefined });
}

export type BoatKind = 'skiff' | 'sail' | 'cruiser' | 'yacht';
const HULLS: Readonly<Record<BoatKind, { L: number; W: number; H: number }>> = {
  skiff: { L: 0.24, W: 0.1, H: 0.045 }, sail: { L: 0.36, W: 0.13, H: 0.06 }, cruiser: { L: 0.52, W: 0.18, H: 0.09 }, yacht: { L: 1.12, W: 0.3, H: 0.13 },
};
// A boat afloat at (x, y), its bow toward `dir`, riding `turn` through a gentle swell.
export function boat(m: DistrictModel, x: number, y: number, dir: number, kind: BoatKind, hex: string, turn = 0, seed = 1): void {
  const { L, W, H } = HULLS[kind], [rx, ry, rw, rd] = deck(x, y, dir, -L / 2, L / 2, -W / 2, W / 2), tall = { skiff: 0.09, sail: 0.62, cruiser: 0.26, yacht: 0.62 }[kind];
  m.add(rx, ry, 0, rx + rw, ry + rd, tall + 0.02, (p) => {
    const z = 0.006 + 0.008 * sway(turn, seed);
    const outline = [[-L / 2, -W / 2], [L * 0.18, -W / 2], [L / 2, 0], [L * 0.18, W / 2], [-L / 2, W / 2]].flatMap(([u, v]) => ahead(x, y, dir, u, v));
    prism(p, outline, z, z + H, kind === 'skiff' ? hex : '#f4f1ea', kind === 'skiff' ? '#c9a46a' : '#e4d7bd');
    if (kind !== 'skiff') prism(p, outline, z, z + H * 0.3, hex, hex);
    const block = (u0: number, u1: number, v: number, z0: number, h: number, wall: string, glass = true) => {
      const [bx, by, bw, bd] = deck(x, y, dir, u0, u1, -v, v);
      p.box(bx, by, z0, bw, bd, h, wall, glass ? { faces: allSides((q: Painter, s: Side) => {
        const [pl, lo, hi] = span(s, bx, by, bw, bd);
        q.wall(s, pl, lo + 0.012, hi - 0.012, z0 + h * 0.35, z0 + h * 0.8, staffLit(q) ? q.lit('#ffe2a0') : q.col('#33475a', q.shadeOf(s)));
      }) } : undefined);
    };
    if (kind === 'skiff') { const [px, py] = ahead(x, y, dir, -0.03, 0); figure(p, px, py, z + 0.02, seed, { h: 0.12, seat: true }); }
    if (kind === 'sail') {
      block(-L * 0.18, L * 0.12, W * 0.24, z + H, 0.035, '#ffffff');
      const [mx, my] = ahead(x, y, dir, L * 0.08, 0), [bx, by] = ahead(x, y, dir, -L * 0.42, 0), [fx, fy] = ahead(x, y, dir, L * 0.44, 0);
      p.line(mx, my, z + H, mx, my, z + tall - 0.02, p.col('#d9d5cb'), Math.max(0.8, p.B * 0.009));
      p.poly([mx, my, z + tall - 0.05, mx, my, z + 0.13, bx, by, z + 0.13], p.col('#f9f6ee'));
      p.poly([mx, my, z + tall - 0.12, mx, my, z + 0.1, fx, fy, z + 0.08], p.col(hex, 1.05));
    }
    if (kind === 'cruiser') { block(-L * 0.24, L * 0.14, W * 0.34, z + H, 0.07, '#ffffff'); block(-L * 0.2, L * 0.02, W * 0.28, z + H + 0.07, 0.055, '#ffffff'); }
    if (kind === 'yacht') {
      block(-L * 0.36, L * 0.2, W * 0.38, z + H, 0.1, '#ffffff'); block(-L * 0.28, L * 0.1, W * 0.32, z + H + 0.1, 0.09, '#ffffff'); block(-L * 0.18, L * 0.0, W * 0.24, z + H + 0.19, 0.07, '#ffffff');
      const [tx, ty] = ahead(x, y, dir, -L * 0.1, 0);
      p.line(tx, ty, z + H + 0.26, tx, ty, z + tall - 0.05, p.col('#8d959e'), Math.max(0.8, p.B * 0.01)); p.disc(tx, ty, z + H + 0.33, 0.04, p.col('#f4f1ea'));
      const [hx, hy] = ahead(x, y, dir, L * 0.29, 0);
      p.disc(hx, hy, z + H + 0.004, 0.07, p.col('#5d6670')); p.line(hx - 0.03, hy, z + H + 0.006, hx + 0.03, hy, z + H + 0.006, p.col('#f4f1ea'), Math.max(0.6, p.B * 0.008));
    }
  });
}

// ---- People and animals ---------------------------------------------------------------------------

// A line of people along [x, y, ...], shifting from foot to foot. The first stands at the start.
export function queue(m: DistrictModel, path: readonly number[], n: number, seed: number, turn = 0, o: FigureOpts & { gap?: number } = {}): void {
  const gap = o.gap ?? 0.085, h = o.h ?? 0.2;
  let left = 0, i = 0;
  for (let k = 0; k < n; k++) {
    let at = k * gap - left;
    while (i + 3 < path.length) {
      const len = Math.hypot(path[i + 2] - path[i], path[i + 3] - path[i + 1]);
      if (at <= len) break;
      left += len; at -= len; i += 2;
    }
    if (i + 3 >= path.length) return;
    const len = Math.hypot(path[i + 2] - path[i], path[i + 3] - path[i + 1]) || 1, t = (at + 0.011 * sway(turn, seed + k)) / len;
    const x = path[i] + (path[i + 2] - path[i]) * t, y = path[i + 1] + (path[i + 3] - path[i + 1]) * t;
    m.add(x - 0.025, y - 0.025, 0, x + 0.025, y + 0.025, h, (p) => figure(p, x, y, 0, seed * 13 + k * 5, o));
  }
}

// Someone resting on a lounger, or only the towel that saves it.
export function lounger(m: DistrictModel, x: number, y: number, alongX: boolean, towel: string | null, person = 0, z = 0): void {
  const w = alongX ? 0.17 : 0.065, d = alongX ? 0.065 : 0.17;
  m.add(x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + 0.085, (p) => {
    const x0 = x - w / 2, y0 = y - d / 2;
    p.box(x0, y0, z + 0.018, w, d, 0.014, '#f4f1ea');
    if (alongX) p.poly([x0, y0, z + 0.032, x0, y0 + d, z + 0.032, x0 + 0.045, y0 + d, z + 0.075, x0 + 0.045, y0, z + 0.075], p.col('#f4f1ea', 0.92));
    if (towel) p.flat(x0 + (alongX ? 0.05 : 0.008), y0 + (alongX ? 0.008 : 0.05), z + 0.034, alongX ? w - 0.06 : w - 0.016, alongX ? d - 0.016 : d - 0.06, p.col(towel));
    if (person) {
      const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z + 0.045), skin = ['#e0ac82', '#c68a5e', '#8d5a3b', '#f1c9a5'][person % 4], [hx, hy] = alongX ? [x + 0.05, y] : [x, y - 0.05];
      p.line(x0 + (alongX ? 0.03 : w / 2), y0 + (alongX ? d / 2 : 0.03), z + 0.045, x0 + (alongX ? w - 0.03 : w / 2), y0 + (alongX ? d / 2 : d - 0.03), z + 0.045, p.col(skin), Math.max(1.4, p.B * 0.028));
      g.fillStyle = p.col(['#d64545', '#2f8f8f', '#f4c542'][person % 3]); g.fillRect(X - 0.014 * p.B, Y - 0.012 * p.B, 0.028 * p.B, 0.02 * p.B);
      p.disc(hx, hy, z + 0.055, 0.02, p.col(skin));
    }
  });
}

// A pelican: hunched on a post, or with its wings out for part of the loop.
export function pelican(p: Painter, x: number, y: number, z: number, k: number, turn = 0, s = 1): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), u = 0.1 * s * p.S, flap = blink(turn, 0.25, hash01(k, 9, 3)), left = hash01(k, 2, 5) < 0.5 ? -1 : 1;
  g.strokeStyle = p.col('#e8833a'); g.lineWidth = Math.max(0.7, u * 0.12);
  g.beginPath(); g.moveTo(X - u * 0.12, Y); g.lineTo(X - u * 0.12, Y - u * 0.35); g.moveTo(X + u * 0.12, Y); g.lineTo(X + u * 0.12, Y - u * 0.35); g.stroke();
  if (flap) {
    g.fillStyle = p.col('#dfe3e4');
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(X, Y - u * 0.9); g.lineTo(X + d * u * 1.5, Y - u * 1.45); g.lineTo(X + d * u * 0.7, Y - u * 0.6); g.closePath(); g.fill(); }
  }
  g.fillStyle = p.col('#f4f3ee');
  g.beginPath(); g.ellipse(X - left * u * 0.1, Y - u * 0.7, u * 0.52, u * 0.42, -left * 0.35, 0, TAU); g.fill();
  g.fillStyle = p.col('#4a5058');
  g.beginPath(); g.ellipse(X - left * u * 0.34, Y - u * 0.62, u * 0.26, u * 0.16, -left * 0.6, 0, TAU); g.fill();
  g.strokeStyle = p.col('#f4f3ee'); g.lineWidth = u * 0.26;
  g.beginPath(); g.moveTo(X + left * u * 0.28, Y - u * 0.85); g.quadraticCurveTo(X + left * u * 0.58, Y - u * 1.2, X + left * u * 0.3, Y - u * 1.45); g.stroke();
  g.fillStyle = p.col('#f4f3ee'); g.beginPath(); g.arc(X + left * u * 0.32, Y - u * 1.5, u * 0.2, 0, TAU); g.fill();
  g.fillStyle = p.col('#f0a03a');
  g.beginPath(); g.moveTo(X + left * u * 0.42, Y - u * 1.58); g.lineTo(X + left * u * 1.25, Y - u * 1.2); g.quadraticCurveTo(X + left * u * 0.8, Y - u * 1.0, X + left * u * 0.42, Y - u * 1.38); g.closePath(); g.fill();
}

export function dog(p: Painter, x: number, y: number, z: number, hex: string, turn = 0, coat?: string): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), u = 0.075 * p.S, wag = sway(turn, 3) * u * 0.18;
  g.strokeStyle = p.col(hex, 0.8); g.lineWidth = Math.max(0.7, u * 0.18);
  g.beginPath(); for (const d of [-0.45, -0.25, 0.25, 0.45]) { g.moveTo(X + d * u, Y); g.lineTo(X + d * u, Y - u * 0.4); } g.moveTo(X - u * 0.55, Y - u * 0.65); g.lineTo(X - u * 0.85, Y - u * 1.0 + wag); g.stroke();
  g.fillStyle = p.col(coat ?? hex); g.beginPath(); g.ellipse(X, Y - u * 0.58, u * 0.6, u * 0.28, 0, 0, TAU); g.fill();
  g.fillStyle = p.col(coat ?? hex, 1.05); g.beginPath(); g.arc(X + u * 0.62, Y - u * 0.85, u * 0.26, 0, TAU); g.fill();
  g.fillStyle = p.col(hex, 0.7); g.beginPath(); g.ellipse(X + u * 0.86, Y - u * 0.78, u * 0.14, u * 0.1, 0, 0, TAU); g.fill();
}

// ---- Growing things -------------------------------------------------------------------------------

export type Season = 'blossom' | 'leaf' | 'fruit' | 'young';
// An orchard tree: a short trunk and a round crown, in flower, in leaf or hung with fruit.
export function fruitTree(m: DistrictModel, x: number, y: number, s: number, season: Season, seed: number, fruit = '#d8392f'): void {
  const r = 0.045;
  m.add(x - r, y - r, 0, x + r, y + r, 0.56 * s, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0), young = season === 'young', trunk = (young ? 0.12 : 0.17) * s;
    g.fillStyle = p.col('#6b4a2f'); g.fillRect(X - 0.013 * p.B, Y - trunk * p.zk, 0.026 * p.B, trunk * p.zk);
    const base = season === 'blossom' ? ['#f7c9d9', '#fbe3ea', '#f3b3ca'][seed % 3] : ['#5aa64a', '#4f9a45', '#66ad50'][seed % 3], cr = (young ? 0.075 : 0.14) * s, cz = trunk + cr * 0.95;
    p.blob(x + 0.045 * s, y - 0.02, cz - cr * 0.1, cr * 0.78, base); p.blob(x - 0.045 * s, y + 0.03, cz - cr * 0.12, cr * 0.8, base); p.blob(x, y, cz + cr * 0.3, cr * 0.84, base);
    if (season === 'fruit' || season === 'blossom') for (let k = 0; k < 9; k++) {
      const a = hash01(k, 1, seed) * TAU, q = 0.35 + 0.6 * hash01(k, 2, seed), R = Math.max(0.8, (season === 'fruit' ? 0.017 : 0.014) * p.S);
      g.fillStyle = season === 'fruit' ? p.col(fruit, 0.95 + 0.2 * hash01(k, 3, seed)) : p.col('#ffffff');
      g.beginPath(); g.arc(X + Math.cos(a) * cr * q * p.S, p.Y(x, y, cz + cr * 0.12) + Math.sin(a) * cr * q * p.S * 0.8, R, 0, TAU); g.fill();
    }
  });
  if (season !== 'young') m.softShadow(x, y, 0.13 * s, 0.4 * s);
}

// A row of vines on wires along x or y, in short lengths so that people and carts sort among them.
export function vines(m: DistrictModel, x: number, y: number, len: number, alongX: boolean, season: Season, seed: number, z = 0): void {
  const n = Math.max(1, Math.round(len / 0.24));
  for (let k = 0; k < n; k++) {
    const a = len * k / n, b = len * (k + 1) / n, x0 = alongX ? x + a : x - 0.03, y0 = alongX ? y - 0.03 : y + a, x1 = alongX ? x + b : x + 0.03, y1 = alongX ? y + 0.03 : y + b;
    m.add(x0, y0, z, x1, y1, z + 0.17, (p) => {
      const g = ctx(p), at = (t: number): [number, number] => alongX ? [x0 + (x1 - x0) * t, y] : [x, y0 + (y1 - y0) * t];
      const [px, py] = at(0.5);
      p.line(px, py, z, px, py, z + 0.15, p.col('#7a5a3c'), Math.max(0.7, p.B * 0.009));
      const leaf = season === 'young' ? '#8dbb5e' : season === 'fruit' ? '#7d9a3a' : '#4f8f3c', puff = season === 'young' ? 0.024 : 0.042;
      for (let j = 0; j < 4; j++) { const [lx, ly] = at((j + 0.5) / 4); p.blob(lx, ly, z + 0.1 + 0.018 * hash01(j + k * 5, 1, seed), puff, leaf); }
      if (season === 'fruit') { g.fillStyle = p.col('#5b2a63'); for (let j = 0; j < 4; j++) { const [lx, ly] = at((j + 0.4) / 4); g.beginPath(); g.arc(p.X(lx, ly), p.Y(lx, ly, z + 0.066), Math.max(0.8, 0.017 * p.S), 0, TAU); g.fill(); } }
    });
  }
}

// A beehive: stacked boxes under a lid, with a few bees about it while the colony is out.
export function hive(m: DistrictModel, x: number, y: number, boxes: number, hex: string, seed: number, turn = 0, bees = true): void {
  const h = 0.045 * boxes + 0.03;
  m.add(x - 0.045, y - 0.04, 0, x + 0.045, y + 0.04, h + 0.12, (p) => {
    p.box(x - 0.04, y - 0.035, 0, 0.08, 0.07, 0.02, '#8a7b66');
    for (let k = 0; k < boxes; k++) p.box(x - 0.038, y - 0.033, 0.02 + k * 0.045, 0.076, 0.066, 0.042, k % 2 ? '#f4f1ea' : hex);
    p.box(x - 0.043, y - 0.038, 0.02 + boxes * 0.045, 0.086, 0.076, 0.012, '#cfd3d6');
    if (!bees || p.night) return;
    const g = ctx(p);
    for (let k = 0; k < 5; k++) {
      const a = (turn + hash01(k, 1, seed)) * TAU, r = 0.04 + 0.05 * hash01(k, 2, seed), bx = x + Math.cos(a) * r, by = y + 0.03 + Math.sin(a) * r * 0.7;
      g.fillStyle = k % 2 ? '#2b2018' : '#e8b23a';
      g.beginPath(); g.arc(p.X(bx, by), p.Y(bx, by, 0.05 + 0.1 * hash01(k, 3, seed) + 0.012 * Math.sin(a * 2)), Math.max(0.7, 0.009 * p.S), 0, TAU); g.fill();
    }
  });
}

export function crates(m: DistrictModel, x: number, y: number, fill: string, n = 1): void {
  for (let k = 0; k < n; k++) m.add(x + k * 0.1, y, 0, x + k * 0.1 + 0.09, y + 0.075, 0.06, (p) => {
    const a = x + k * 0.1;
    p.box(a, y, 0, 0.09, 0.075, 0.045, '#c39a62');
    for (let j = 0; j < 5; j++) p.disc(a + 0.018 + (j % 3) * 0.027, y + 0.022 + (j > 2 ? 0.03 : 0), 0.052, 0.014, p.col(fill, 0.95 + 0.06 * (j % 2)));
  });
}

export function planter(m: DistrictModel, x: number, y: number, w: number, d: number, flower?: string, pot = '#b9b2a4', z = 0): void {
  m.add(x, y, z, x + w, y + d, z + 0.12, (p) => {
    p.box(x, y, z, w, d, 0.05, pot, { top: '#5d4a38' });
    const n = Math.max(1, Math.round(Math.max(w, d) / 0.06));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, a = w > d ? x + w * t : x + w / 2, b = w > d ? y + d / 2 : y + d * t;
      p.blob(a, b, z + 0.07, 0.032, '#4f9a45');
      if (flower && p.B >= 32) p.disc(a, b, z + 0.098, 0.013, p.col(flower));
    }
  });
}

// ---- Masts, dishes and pools ----------------------------------------------------------------------

// A lattice mast in red and white, with a beacon that blinks at night.
export function mast(m: DistrictModel, x: number, y: number, z0: number, h: number, turn: number, r = 0.06, lag = 0): void {
  m.add(x - r, y - r, z0, x + r, y + r, z0 + h + 0.03, (p) => {
    const lw = Math.max(0.7, p.B * 0.01), n = Math.max(3, Math.round(h / 0.16)), legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    const at = (k: number, t: number): [number, number, number] => { const q = r * (1 - 0.8 * t); return [x + legs[k][0] * q, y + legs[k][1] * q, z0 + h * t]; };
    for (let i = 0; i < n; i++) {
      const hue = p.col(i % 2 ? '#f4f1ea' : '#d0392f'), t0 = i / n, t1 = (i + 1) / n;
      for (let k = 0; k < 4; k++) { p.line(...at(k, t0), ...at(k, t1), hue, lw); p.line(...at(k, t0), ...at((k + 1) & 3, t1), hue, lw * 0.6); }
    }
    const on = p.night && blink(turn, 0.5, lag);
    if (on) glowAt(p, x, y, z0 + h, 0.16, '#ff4a3a', 0.6);
    p.disc(x, y, z0 + h + 0.01, 0.022, on ? p.lit('#ff6a55') : p.col('#a8332a'));
  });
}

// A dish on a stand, open toward `dir` and tipped up.
export function dish(m: DistrictModel, x: number, y: number, z: number, r: number, dir: number, hex = '#eceae4'): void {
  m.add(x - r * 0.75, y - r * 0.75, z, x + r * 0.75, y + r * 0.75, z + r * 2.3, (p) => {
    const [fx, fy] = HEAD[dir & 3], g = ctx(p), n = 18, cz = z + r * 1.25;
    p.line(x, y, z, x, y, cz - r * 0.2, p.col('#7a8088'), Math.max(1, p.B * 0.018));
    const ring = (q: number, push: number) => {
      g.beginPath();
      for (let k = 0; k < n; k++) {
        const a = k / n * TAU, across = Math.cos(a) * r * q, up = Math.sin(a) * r * q;
        const px = x - fy * across + fx * (push - up * 0.45), py = y + fx * across + fy * (push - up * 0.45), pz = cz + up * 0.86 + push * 0.4;
        if (k) g.lineTo(p.X(px, py), p.Y(px, py, pz)); else g.moveTo(p.X(px, py), p.Y(px, py, pz));
      }
      g.closePath();
    };
    const facing = p.A(fx, fy) - p.A(0, 0) + p.Bv(fx, fy) - p.Bv(0, 0) > 0;
    ring(1, 0); g.fillStyle = p.col(hex, facing ? 0.98 : 0.72); g.fill();
    if (facing) { ring(0.72, -r * 0.12); g.fillStyle = p.col(hex, 0.84); g.fill(); p.line(x, y, cz, x + fx * r * 0.7, y + fy * r * 0.7, cz + r * 0.35, p.col('#7a8088'), Math.max(0.7, p.B * 0.009)); }
    g.strokeStyle = p.col('#9aa1a8'); g.lineWidth = Math.max(0.6, p.B * 0.006); ring(1, 0); g.stroke();
  });
}

// A deck sunk with a pool, on the ground or a roof: blue by day, lit from below at night.
export function plunge(p: Painter, x: number, y: number, w: number, d: number, z: number, seed = 3, turn = 0): void {
  p.flat(x - 0.02, y - 0.02, z + 0.001, w + 0.04, d + 0.04, p.col('#eee8da'));
  const lit = !!p.night;
  p.flat(x, y, z + 0.002, w, d, lit ? p.lit('#38b6d0') : p.col(C.pool));
  const lw = Math.max(0.6, p.B * 0.006), n = Math.max(3, Math.round(w * d * 60));
  for (let k = 0; k < n; k++) {
    const a = x + 0.02 + hash01(k, 1, seed) * (w - 0.08), b = y + 0.02 + hash01(k, 2, seed) * (d - 0.04) + 0.006 * sway(turn, k);
    p.line(a, b, z + 0.003, a + 0.045, b - 0.012, z + 0.003, lit ? 'rgba(220,250,255,0.7)' : p.rgba('#ffffff', 0.6), lw);
  }
}

// Rows of windows up a wall, every pane drawn on its own so that a loop can light one.
export function windowWall(p: Painter, side: Side, plane: number, lo: number, hi: number, z0: number, z1: number, rows: number, cols: number,
  o: { fx?: number; fz?: number; glass?: string; lit?: number; light?: string; frame?: string; salt?: number } = {}): void {
  const cw = (hi - lo) / cols, rh = (z1 - z0) / rows, fx = o.fx ?? 0.56, fz = o.fz ?? 0.6;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = lo + c * cw + cw * (1 - fx) / 2, z = z0 + r * rh + rh * (1 - fz) * 0.45;
    if (o.frame) p.wall(side, plane, a - 0.012, a + cw * fx + 0.012, z - 0.014, z + rh * fz + 0.012, p.col(o.frame, p.shadeOf(side)));
    p.wall(side, plane, a, a + cw * fx, z, z + rh * fz, pane(p, side, (o.salt ?? 0) + r * 31 + c, o.lit ?? 0.62, o.glass, o.light));
  }
}

export { CAR_PAINT };
