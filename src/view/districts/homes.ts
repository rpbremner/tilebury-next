/* Homes for the December 23 catalog: Storefront Apartments (1x1). */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  C, CLOTHES, allSides, bench, ctx, faceShade, figure, glowAt, hedge, lampPost, lines, lot, onWall, pane, shrub, span, staffLit, stringLights, tree, umbrella, wallDisc, wallShape,
  type DistrictModel, type FigureOpts, type Painter, type Side,
} from './kit.ts';
import { awning, blink, boat, gable, hip, laundry, ledge, lounger, roofTank, sway } from './props.ts';

const TAU = Math.PI * 2, CREAM = '#f4ead4', INK = '#2c3137', VACANT = '#56636d';

// ---- Shared bits -----------------------------------------------------------------------------------

// Draws [x, y, draw] things back to front, for a part that holds several.
function inDepth(p: Painter, things: readonly (readonly [number, number, () => void])[]): void {
  const far = ([x, y]: readonly [number, number, () => void]) => p.A(x, y) + p.Bv(x, y);
  [...things].sort((a, b) => far(a) - far(b)).forEach((q) => q[2]());
}

// A person who is doing something with their hands, and what they carry.
interface Folk extends FigureOpts { arms?: 'up' | 'out' | 'hips' | 'wave' | 'hold'; bag?: string; apron?: string; baguette?: boolean; cone?: string }
function folk(p: Painter, x: number, y: number, z: number, k: number, o: Folk = {}): void {
  figure(p, x, y, z, k, o);
  if (p.B < 36) return;
  const g = ctx(p), H = (o.h ?? 0.2) * p.zk, X = p.X(x, y), w = H * 0.15, hip = p.Y(x, y, z) - H * (o.seat ? 0.12 : 0.42), sh = hip - H * 0.31;
  if (o.cone) { g.fillStyle = p.col(o.cone); g.beginPath(); g.moveTo(X - H * 0.11, sh - H * 0.23); g.lineTo(X, sh - H * 0.56); g.lineTo(X + H * 0.11, sh - H * 0.23); g.closePath(); g.fill(); }
  if (o.apron) { g.fillStyle = p.col(o.apron); g.fillRect(X - w * 0.7, hip - H * 0.24, w * 1.4, H * 0.36); }
  if (o.arms) {
    const reach = { up: [[1.7, -0.3], [1.7, -0.3]], out: [[2.5, -0.04], [2.5, -0.04]], hips: [[1.95, 0.13, 0.9, 0.24], [1.95, 0.13, 0.9, 0.24]], wave: [[1.25, 0.26], [1.9, -0.32]], hold: [[1.1, 0.16, 0.3, 0.12], [1.1, 0.16, 0.3, 0.12]] }[o.arms];
    g.strokeStyle = p.col(o.shirt ?? CLOTHES[hashInt(k, 7, 3) % CLOTHES.length], 0.88); g.lineWidth = Math.max(0.8, H * 0.085); g.lineCap = 'round';
    g.beginPath();
    reach.forEach((r, i) => { const d = i ? 1 : -1; g.moveTo(X + d * w, sh); for (let j = 0; j < r.length; j += 2) g.lineTo(X + d * w * r[j], sh + H * r[j + 1]); });
    g.stroke(); g.lineCap = 'butt';
  }
  if (o.bag) { g.fillStyle = p.col(o.bag); g.fillRect(X + w * 0.95, hip - H * 0.06, H * 0.17, H * 0.2); }
  if (o.baguette) { g.strokeStyle = p.col('#d79a4a'); g.lineWidth = Math.max(1, H * 0.09); g.beginPath(); g.moveTo(X - w * 1.5, hip - H * 0.02); g.lineTo(X + w * 0.3, sh - H * 0.22); g.stroke(); }
}
function person(m: DistrictModel, x: number, y: number, z: number, k: number, o: Folk = {}): void {
  m.add(x - 0.022, y - 0.022, z, x + 0.022, y + 0.022, z + (o.h ?? 0.2) * (o.arms === 'up' || o.arms === 'wave' ? 1.1 : 1), (p) => folk(p, x, y, z, k, o));
}

function wallOval(p: Painter, s: Side, pl: number, u: number, z: number, ru: number, rz: number, fill: string, n = 10): void {
  const pts: number[] = [];
  for (let k = 0; k < n; k++) pts.push(u + Math.cos(k / n * TAU) * ru, z + Math.sin(k / n * TAU) * rz);
  wallShape(p, s, pl, pts, fill);
}

// Someone at a window: a head and shoulders above the sill.
function bust(p: Painter, s: Side, pl: number, u: number, z: number, k: number): void {
  const f = p.shadeOf(s);
  p.wall(s, pl, u - 0.022, u + 0.022, z, z + 0.036, p.col(CLOTHES[hashInt(k, 7, 3) % CLOTHES.length], f));
  wallOval(p, s, pl, u, z + 0.055, 0.017, 0.018, p.col(['#e0ac82', '#c68a5e', '#8d5a3b', '#f1c9a5'][k & 3], f * 1.05));
  wallShape(p, s, pl, [u - 0.018, z + 0.057, u + 0.018, z + 0.057, u + 0.012, z + 0.075, u - 0.012, z + 0.075], p.col(['#6b4423', '#2b2018', '#d9b96b', '#9a9a9a'][(k >> 2) & 3], f));
}

// A sash window: its frame, glass, bar and sill, with a blind, a flower box or someone at it.
interface Sash { w: number; h: number; share?: number; trim?: string; glass?: string; box?: string; blind?: boolean; who?: boolean; head?: number; light?: string }
function sash(p: Painter, s: Side, pl: number, u: number, z: number, k: number, o: Sash): void {
  const f = p.shadeOf(s), a = u - o.w / 2, b = u + o.w / 2, top = z + o.h, trim = o.trim ?? CREAM, near = p.B >= 56;
  p.wall(s, pl, a - 0.013, b + 0.013, z - 0.012, top + (o.head ?? 0.013), p.col(trim, f));
  if (o.blind) {
    p.wall(s, pl, a, b, z, top, p.col('#a9a394', f));
    if (near) for (let q = 1; q < 6; q++) p.wall(s, pl, a, b, z + q * o.h / 6, z + q * o.h / 6 + 0.004, p.col('#7d786d', f));
  } else {
    p.wall(s, pl, a, b, z, top, pane(p, s, k, o.share ?? 0.6, o.glass, o.light));
    if (near) {
      const drape = hash01(k, 17, 5);
      if (drape < 0.6) for (const [e, d] of [[a, 1], [b, -1]]) wallShape(p, s, pl, [e, z, e + d * o.w * 0.16, z, e + d * o.w * 0.3, top, e, top], staffLit(p) ? 'rgba(255,246,224,0.65)' : p.rgba(drape < 0.3 ? '#fbf6ea' : '#f0d9c0', 0.75, f));
      if (o.who) bust(p, s, pl, u, z, k);
      else p.wall(s, pl, a, b, z + o.h * 0.5 - 0.004, z + o.h * 0.5 + 0.004, p.col(trim, f));
    }
  }
  p.wall(s, pl, a - 0.02, b + 0.02, z - 0.022, z - 0.01, p.col(trim, f * 1.08));
  if (o.box && near) {
    p.wall(s, pl, a - 0.008, b + 0.008, z - 0.03, z - 0.004, p.col('#7d5638', f));
    const n = Math.max(3, Math.round(o.w / 0.026));
    for (let q = 0; q < n; q++) wallDisc(p, s, pl, a + (q + 0.5) * o.w / n, z + 0.004 + 0.006 * (q % 2), 0.015, p.col('#4f9a45', f * 1.1), 7);
    for (let q = 0; q < n; q++) wallDisc(p, s, pl, a + (q + 0.5) * o.w / n, z + 0.01 + 0.007 * (q % 2), 0.0085, p.col(o.box, f * 1.12), 6);
  }
}

// A few bricks from a different firing, so that a wall isn't flat close up.
function bricks(p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number, hex: string, n: number, seed: number): void {
  if (p.B < 72) return;
  for (let k = 0; k < n; k++) {
    const u = lo + 0.006 + hash01(k, 1, seed) * (hi - lo - 0.05), z = z0 + Math.floor(hash01(k, 2, seed) * (z1 - z0) / 0.02) * 0.02;
    p.wall(s, pl, u, u + 0.036, z, z + 0.013, p.col(hex, p.shadeOf(s) * (hash01(k, 3, seed) < 0.55 ? 0.9 : 1.1)));
  }
}

const SHADE = 'rgba(22,26,44,0.17)';

// A smooth line through [u, z, ...] points.
function smooth(q: readonly number[], per = 4): number[] {
  const n = q.length / 2, out: number[] = [], at = (i: number, c: number) => q[Math.max(0, Math.min(n - 1, i)) * 2 + c];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < per; j++) for (const c of [0, 1]) {
    const t = j / per, a = at(i - 1, c), b = at(i, c), d = at(i + 1, c), e = at(i + 2, c);
    out.push(0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t));
  }
  return out.concat(at(n - 1, 0), at(n - 1, 1));
}

// A round lamp, white by day and glowing at night.
function globe(p: Painter, x: number, y: number, z: number, r: number, on: boolean, halo = 3.4): void {
  if (!on) { p.blob(x, y, z, r, '#f4f1ea'); return; }
  const g = ctx(p);
  glowAt(p, x, y, z, r * halo, '#ffe6b0', 0.6);
  g.fillStyle = p.lit('#fff8e4'); g.beginPath(); g.arc(p.X(x, y), p.Y(x, y, z), r * p.S, 0, TAU); g.fill();
}

// A low wall round a flat roof, as four parts, so that what stands on the roof sorts inside it.
function parapet(m: DistrictModel, x: number, y: number, w: number, d: number, z: number, h: number, hex: string, top: string, t = 0.025): void {
  m.box(x, y, z, w, t, h, hex, { top });
  m.box(x, y + d - t, z, w, t, h, hex, { top });
  m.box(x, y + t, z, t, d - 2 * t, h, hex, { top });
  m.box(x + w - t, y + t, z, t, d - 2 * t, h, hex, { top });
}

// Supper on the roof: a long table with candles, neighbors down both sides, and lights strung overhead.
function supper(m: DistrictModel, x: number, y: number, len: number, alongX: boolean, z: number, turn: number, seed: number): void {
  const hw = 0.1, at = (u: number, v: number): [number, number] => (alongX ? [x + u, y + v] : [x + v, y + u]), n = Math.max(3, Math.round(len / 0.085));
  const [ax, ay] = at(0, -hw), [bx, by] = at(len, hw);
  m.add(ax, ay, z, bx, by, z + 0.17, (p) => {
    const things: [number, number, () => void][] = [];
    for (const side of [-1, 1]) for (let k = 0; k < n; k++) {
      const [px, py] = at((k + 0.5) * len / n, side * 0.075), id = seed + k * 7 + (side > 0 ? 3 : 0);
      things.push([px, py, () => folk(p, px, py, z + 0.012 + 0.004 * sway(turn, id), id, { seat: true, h: 0.19, arms: (k + (side > 0 ? 1 : 0)) % 3 === 0 && blink(turn, 0.5, 0.25) ? 'wave' : undefined })]);
    }
    const [tx, ty] = at(len / 2, 0);
    things.push([tx, ty, () => {
      const [x0, y0] = at(0.01, -0.042), [x1, y1] = at(len - 0.01, 0.042);
      p.box(x0, y0, z, x1 - x0, y1 - y0, 0.07, '#fbf6ea');
      for (let k = 0; k < n; k++) {
        const [cx, cy] = at((k + 0.5) * len / n, 0);
        p.disc(cx, cy, z + 0.072, 0.016, p.col(['#d8433a', '#6fae4a', '#e9a93c'][k % 3]));
        if (k % 2 === 0) { if (p.night) glowAt(p, cx, cy, z + 0.1, 0.07, '#ffcf7a', 0.55); p.line(cx, cy, z + 0.072, cx, cy, z + 0.1, p.night ? p.lit('#ffe9b0') : p.col('#fffaf0'), Math.max(0.8, p.B * 0.009)); }
      }
    }]);
    inDepth(p, things);
  });
}
function festoon(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, z: number, h: number, zigs = 2): void {
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) m.add(x - 0.008, y - 0.008, z, x + 0.008, y + 0.008, z + h, (p) => p.line(x, y, z, x, y, z + h, p.col('#6b5a48'), Math.max(0.8, p.B * 0.01)));
  m.add(x0, y0, z + h, x1, y1, z + h + 0.02, (p) => {
    const pts: number[] = [];
    for (let k = 0; k <= zigs; k++) { const t = k / zigs; pts.push(k % 2 ? x1 : x0, y0 + (y1 - y0) * t, z + h); }
    stringLights(p, pts, true);
    stringLights(p, [x0, y0, z + h, x1, y0, z + h, x1, y1, z + h, x0, y1, z + h, x0, y0, z + h], true);
  });
}

// ---- Storefront Apartments ------------------------------------------------------------------------

// What a shop window holds: loaves on shelves, or customers under white capes.
function loaves(p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number): void {
  const f = p.shadeOf(s), on = staffLit(p), c = (hex: string) => (on ? p.lit(hex) : p.col(hex, f * 1.06));
  p.wall(s, pl, lo, hi, z0, z1, on ? p.lit('#ffdf9e') : p.col('#a8c6cf', f));
  for (let r = 0; r < 3; r++) {
    const z = z0 + 0.012 + r * (z1 - z0) / 3, n = Math.max(2, Math.round((hi - lo) / 0.052));
    p.wall(s, pl, lo, hi, z - 0.008, z, c('#7d5638'));
    for (let k = 0; k < n; k++) wallOval(p, s, pl, lo + (k + 0.5) * (hi - lo) / n, z + 0.018, r === 1 ? 0.013 : 0.021, r === 1 ? 0.022 : 0.015, c(['#d9943f', '#c57a2c', '#e8b05c'][(k + r) % 3]));
  }
}

const PRETZEL = smooth([-0.42, -0.66, -0.14, -0.08, 0.2, 0.46, 0.56, 0.68, 0.92, 0.38, 0.88, -0.2, 0.54, -0.66, 0, -0.84, -0.54, -0.66, -0.88, -0.2, -0.92, 0.38, -0.56, 0.68, -0.2, 0.46, 0.14, -0.08, 0.42, -0.66]);

// A bicycle on its stand, with a basket of whatever is being delivered.
function bike(p: Painter, x: number, y: number, z: number, alongX: boolean, hex: string, load?: string): void {
  const at = (u: number, h: number): [number, number, number] => (alongX ? [x + u, y, z + h] : [x, y + u, z + h]), lw = Math.max(0.8, p.B * 0.0085), frame = p.col(hex);
  for (const w of [-0.052, 0.052]) { const ring: number[] = []; for (let k = 0; k < 14; k++) ring.push(...at(w + Math.cos(k / 14 * TAU) * 0.034, 0.036 + Math.sin(k / 14 * TAU) * 0.034)); p.strokePoly(ring, p.col('#30343a'), lw, true); }
  p.strokePoly([...at(-0.052, 0.036), ...at(-0.022, 0.082), ...at(0.03, 0.084), ...at(-0.006, 0.036), ...at(-0.052, 0.036)], frame, lw * 1.2, false);
  p.line(...at(-0.006, 0.036), ...at(-0.026, 0.1), frame, lw * 1.2); p.line(...at(0.052, 0.036), ...at(0.028, 0.108), frame, lw * 1.2);
  p.line(...at(-0.04, 0.102), ...at(-0.012, 0.102), p.col('#30343a'), lw * 1.8); p.line(...at(0.014, 0.112), ...at(0.036, 0.106), p.col('#30343a'), lw * 1.3);
  if (load) { p.poly([...at(0.04, 0.072), ...at(0.08, 0.072), ...at(0.086, 0.104), ...at(0.034, 0.104)], p.col('#b98553')); for (const q of [0.044, 0.056, 0.068]) p.line(...at(q, 0.1), ...at(q + 0.008, 0.142), p.col(load), lw * 1.9); }
}

// A clipped ball in a tub.
function tub(m: DistrictModel, x: number, y: number, z: number, r = 0.04, pot = '#f1e8d4', flower?: string): void {
  m.add(x - r, y - r, z, x + r, y + r, z + r * 3.1, (p) => {
    p.box(x - r * 0.62, y - r * 0.62, z, r * 1.24, r * 1.24, r * 0.95, pot, { top: '#5d4a38' });
    p.blob(x, y, z + r * 1.9, r, '#4f9a45');
    if (flower && p.B >= 40) for (const [a, b, c] of [[-0.4, 0.3, 2.3], [0.45, 0.1, 2.1], [0.05, 0.5, 1.75], [0, -0.2, 2.6]]) p.disc(x + a * r, y + b * r, z + c * r, r * 0.22, p.col(flower));
  });
}

// An iron fire escape down the front: landings joined by stairs, pots of geraniums, and on a warm
// evening most of the neighbors.
function escape(m: DistrictModel, pl: number, u0: number, u1: number, z0: number, floors: number, fh: number, st: Stage, turn: number): void {
  const out = 0.085, top = z0 + (floors - 1) * fh;
  m.add(u0, pl, z0 - 0.03, u1, pl + out, top + 0.2, (p) => {
    if (!p.visible('s')) return;
    const iron = p.col(INK), lw = Math.max(0.7, p.B * 0.0085), f = p.shadeOf('s');
    for (let k = 0; k < floors; k++) {
      const z = z0 + k * fh, near = pl + out;
      p.poly([u0, pl, z, u1, pl, z, u1, near, z, u0, near, z], p.col('#525a62'));
      p.poly([u0, near, z - 0.016, u1, near, z - 0.016, u1, near, z, u0, near, z], p.col(INK, f));
      if (k + 1 < floors) {
        const a = k % 2 ? u1 - 0.02 : u0 + 0.02, b = k % 2 ? u0 + 0.05 : u1 - 0.05, y = pl + 0.022;
        for (const q of [0, 0.022]) p.line(a, y + q, z, b, y + q, z + fh, iron, lw * 1.1);
        if (p.B >= 56) for (let q = 1; q < 9; q++) { const t = q / 9, u = a + (b - a) * t; p.line(u, y, z + fh * t, u, y + 0.022, z + fh * t, iron, lw * 0.9); }
      }
      if (!st.closed) {
        const pot = k % 2 ? u0 + 0.03 : u1 - 0.03;
        p.box(pot - 0.016, pl + 0.045, z, 0.032, 0.028, 0.03, '#c0643f');
        p.blob(pot, pl + 0.06, z + 0.05, 0.026, '#4f9a45');
        p.disc(pot - 0.008, pl + 0.066, z + 0.063, 0.009, p.col('#e5484d')); p.disc(pot + 0.01, pl + 0.06, z + 0.057, 0.008, p.col('#ff8a80'));
        const seats = st.busy ? [[0.3, 1], [0.58, 2]] : k === 1 ? [[0.45, 1]] : [];
        for (const [t, q] of seats) folk(p, u0 + (u1 - u0) * t, pl + 0.052, z, k * 11 + q * 5, { seat: (k + q) % 2 === 0, h: 0.19, arms: q === 1 && k === 2 && blink(turn, 0.5) ? 'wave' : undefined });
      }
      for (let q = 0; q <= 7; q++) { const u = u0 + (u1 - u0) * q / 7; p.line(u, near, z, u, near, z + 0.075, iron, lw * 0.65); }
      p.line(u0, near, z + 0.075, u1, near, z + 0.075, iron, lw * 1.2);
      const [e] = [p.visible('e') ? u1 : u0];
      p.line(e, pl, z + 0.075, e, near, z + 0.075, iron, lw * 1.2);
    }
  });
}

const BRICK = '#b85a40', GREEN = '#1f5f52';

function walkUp(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const x = 0.1, y = 0.08, w = 0.64, d = 0.6, X = x + w, Y = y + d, zr = 1.52, fh = 0.275, z1 = 0.47;
  const share = st.closed ? 0 : st.busy ? 1 : 0.62, live = !st.closed;
  const flat = (p: Painter, s: Side, pl: number, us: readonly number[], salt: number) => us.forEach((u, c) => {
    for (let r = 0; r < 4; r++) {
      const k = salt + c * 7 + r;
      sash(p, s, pl, u, z1 + r * fh, k, { w: 0.092, h: 0.155, share, head: 0.028, glass: live ? undefined : VACANT, blind: !live && (k * 5) % 3 > 0, box: live && hash01(k, 3, 8) < 0.4 ? '#e5484d' : undefined, who: live && hash01(k, 4, 9) < (st.busy ? 0.45 : 0.16) });
    }
  });
  const wall = (p: Painter, s: Side, seed: number) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s);
    bricks(p, s, pl, lo, hi, 0.42, zr - 0.03, BRICK, 46, seed);
    p.wall(s, pl, lo, hi, 0, 0.04, p.col('#8a7f73', f));
    for (let r = 0; r < 4; r++) p.wall(s, pl, lo, hi, 0.415 + r * fh, 0.427 + r * fh, p.col('#cf7a5c', f));
  };
  m.solid(x, y, 0, w, d, zr, BRICK, { top: '#8b857b', faces: {
    s: (p: Painter, s: Side) => {
      const f = p.shadeOf(s);
      wall(p, s, 3);
      p.wall(s, Y, x, X, 0, 0.405, p.col(GREEN, f));
      p.wall(s, Y, x, X, 0.345, 0.405, p.col(GREEN, f * 1.25)); p.wall(s, Y, x + 0.02, X - 0.02, 0.352, 0.36, p.col('#e2b65a', f)); p.wall(s, Y, x + 0.02, X - 0.02, 0.39, 0.397, p.col('#e2b65a', f));
      if (st.closed) {
        p.wall(s, Y, x + 0.03, X - 0.03, 0.01, 0.31, p.col('#a3a8ab', f));
        for (let q = 0; q < 13; q++) p.wall(s, Y, x + 0.03, X - 0.03, 0.03 + q * 0.022, 0.036 + q * 0.022, p.col('#7a8084', f));
      } else {
        for (const [a, b] of [[x + 0.03, x + 0.18], [x + 0.195, x + 0.345], [x + 0.5, X - 0.03]]) { p.wall(s, Y, a - 0.008, b + 0.008, 0.065, 0.318, p.col('#e2b65a', f)); loaves(p, s, Y, a, b, 0.075, 0.31); }
        p.wall(s, Y, x + 0.375, x + 0.47, 0, 0.31, p.col('#e2b65a', f)); p.wall(s, Y, x + 0.383, x + 0.462, 0, 0.3, p.col('#174a40', f));
        p.wall(s, Y, x + 0.397, x + 0.448, 0.09, 0.28, staffLit(p) ? p.lit('#ffe2a0') : p.col('#a8c6cf', f));
      }
      p.wall(s, Y, x, X, 0.215, 0.34, SHADE);
      flat(p, s, Y, [x + 0.095, x + 0.32, X - 0.095], 0);
      p.wall(s, Y, x, X, zr - 0.09, zr, SHADE);
    },
    e: (p: Painter, s: Side) => {
      const f = p.shadeOf(s);
      wall(p, s, 5);
      p.wall(s, X, Y - 0.24, Y, 0, 0.405, p.col(GREEN, f)); p.wall(s, X, Y - 0.24, Y, 0.345, 0.405, p.col(GREEN, f * 1.25)); p.wall(s, X, Y - 0.22, Y - 0.02, 0.352, 0.36, p.col('#e2b65a', f));
      if (st.closed) p.wall(s, X, Y - 0.21, Y - 0.03, 0.07, 0.31, p.col('#a3a8ab', f));
      else { p.wall(s, X, Y - 0.218, Y - 0.022, 0.065, 0.318, p.col('#e2b65a', f)); loaves(p, s, X, Y - 0.21, Y - 0.03, 0.075, 0.31); }
      // The homes' own front door.
      p.wall(s, X, y + 0.09, y + 0.23, 0, 0.31, p.col(CREAM, f)); p.wall(s, X, y + 0.108, y + 0.212, 0, 0.24, p.col('#8f2f2a', f));
      p.wall(s, X, y + 0.108, y + 0.212, 0.25, 0.295, live && staffLit(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', f));
      flat(p, s, X, [y + 0.13, Y - 0.13], 40);
      p.wall(s, X, y + 0.3, y + 0.312, 0.04, zr - 0.02, p.col('#7b4334', f));
    },
    n: (p: Painter, s: Side) => {
      const f = p.shadeOf(s);
      wall(p, s, 7);
      p.wall(s, y, x + 0.08, x + 0.19, 0, 0.25, p.col('#5d6a66', f)); p.wall(s, y, x + 0.3, x + 0.56, 0.16, 0.28, p.col('#3e4a52', f));
      flat(p, s, y, [x + 0.12, x + 0.32, X - 0.12], 80);
    },
    w: (p: Painter, s: Side) => {
      const f = p.shadeOf(s);
      wall(p, s, 9);
      flat(p, s, x, [y + 0.1], 120);
      // A sign painted on the brick long ago: a pretzel, faded.
      p.wall(s, x, y + 0.19, Y - 0.04, 0.5, 1.36, p.rgba('#f0dcae', 0.75, f));
      p.wall(s, x, y + 0.21, Y - 0.06, 0.53, 1.33, p.rgba('#2f6d73', 0.72, f));
      const pts: number[] = [];
      for (let k = 0; k < PRETZEL.length; k += 2) { const [a, b] = onWall(s, x - 0.002, y + 0.375 + PRETZEL[k] * 0.125); pts.push(a, b, 0.94 + PRETZEL[k + 1] * 0.2); }
      const g = ctx(p); g.lineCap = g.lineJoin = 'round';
      p.strokePoly(pts, p.rgba('#f2c878', 0.92, f), p.B * 0.032, false);
      g.lineCap = 'butt'; g.lineJoin = 'round';
    },
  } });
  if (live) awning(m, 's', Y, x + 0.01, X - 0.01, 0.342, 0.15, '#e9a93c', 9);
  else ledge(m, 's', Y, x + 0.01, X - 0.01, 0.03, 0.31, 0.035, '#c08f3c');
  escape(m, Y, x + 0.2, X - 0.2, 0.425, 4, fh, st, turn);
  ledge(m, 'e', X, y + 0.075, y + 0.245, 0.06, 0.31, 0.025, CREAM);
  for (const [u, r] of [[Y - 0.13, 1], [y + 0.13, 2]]) ledge(m, 'e', X, u - 0.036, u + 0.036, 0.04, z1 + r * fh, 0.05, '#d5d9db', { top: '#eceeef' });
  // The cornice on the street side, and plain coping round the rest.
  ledge(m, 's', Y, x - 0.015, X + 0.015, 0.05, zr - 0.045, 0.06, CREAM, { faces: allSides((p: Painter, s: Side) => {
    if (s !== 's' && s !== 'n') return;
    for (let k = 0; k < 9; k++) p.wall(s, Y + 0.05, x + 0.01 + k * (w - 0.04) / 8, x + 0.03 + k * (w - 0.04) / 8, zr - 0.045, zr - 0.015, p.col('#c9b78f', p.shadeOf(s)));
  }) });
  parapet(m, x, y, w, d, zr, 0.05, '#b05640', '#dccbb0');
  roofTank(m, x + 0.15, y + 0.15, zr, 0.085);
  m.solid(X - 0.24, y + 0.06, zr, 0.16, 0.13, 0.15, '#c8bda9', { top: '#a59c8d', faces: { s: (p: Painter, s: Side) => p.wall(s, y + 0.19, X - 0.2, X - 0.12, zr, zr + 0.12, p.col('#5d6a66', p.shadeOf(s))) } });
  // The pretzel over the door, in gold tube.
  const px = x + w / 2, py = Y + 0.02, pz = zr + 0.175;
  m.add(px - 0.16, Y, zr + 0.015, px + 0.16, Y + 0.045, zr + 0.33, (p) => {
    const g = ctx(p), pts: number[] = [], on = live && staffLit(p) && blink(turn, 0.75);
    for (let k = 0; k < PRETZEL.length; k += 2) pts.push(px + PRETZEL[k] * 0.15, py, pz + PRETZEL[k + 1] * 0.145);
    for (const q of [-0.08, 0.08]) p.line(px + q, py, zr + 0.015, px + q, py, pz - 0.06, p.col('#5d6168'), Math.max(0.8, p.B * 0.01));
    if (on) glowAt(p, px, py, pz, 0.3, '#ffb84d', 0.4);
    g.lineCap = 'round';
    p.strokePoly(pts, on ? p.lit('#c4742a') : p.col('#9a5a20'), p.B * 0.05, false);
    p.strokePoly(pts, on ? p.lit('#ffe3a0') : p.col('#e9a647'), p.B * 0.03, false);
    g.lineCap = 'butt';
  });
  if (st.event) { supper(m, x + 0.1, y + 0.42, 0.44, true, zr, turn, 5); festoon(m, x + 0.05, y + 0.27, X - 0.05, Y - 0.04, zr, 0.3); }
  else if (st.busy) { laundry(m, x + 0.07, y + 0.32, 0.5, true, zr, 3, turn); laundry(m, x + 0.07, y + 0.45, 0.5, true, zr, 8, turn); }
}

const LILAC = '#b7a2e2', WHITE = '#fbf7ee', PLUM = '#6a4ca6', SLATE = '#5f5a84', LEAF = '#2f7a48';

// The light of a pane on a wall that isn't square to the lot (kit.ts pane, for any shade).
function lamplight(p: Painter, k: number, share: number, f: number, glass: string = C.glass): string {
  const h = hash01(k * 13 + 11, 3, p.seed);
  if (p.night) return p.lights && h < share ? ['#ffd77a', '#ffe7a3', '#ffc65c', '#fff0c2'][hashInt(k, 1, p.seed) & 3] : p.col(glass, 0.5);
  return p.col(glass, f * (0.94 + h * 0.18));
}

// A canted bay up the front of a house: three glazed sides, painted panels and its own little roof.
function bay(m: DistrictModel, u0: number, u1: number, pl: number, out: number, z0: number, z1: number, floors: number, share: number, closed: boolean): void {
  const c = out * 0.7, q = [[u0, pl], [u1, pl], [u1 - c, pl + out], [u0 + c, pl + out]], zt = z1 + 0.07;
  m.add(u0 - 0.01, pl, z0 - 0.03, u1 + 0.01, pl + out + 0.015, zt, (p) => {
    const fh = (z1 - z0) / floors, near = p.B >= 56;
    for (let k = 1; k < 4; k++) {
      const a = q[k], b = q[(k + 1) & 3], f = faceShade(p, b[1] - a[1], a[0] - b[0]);
      if (f === null) continue;
      const on = (t0: number, t1: number, za: number, zb: number, fill: string) => {
        const x0 = a[0] + (b[0] - a[0]) * t0, y0 = a[1] + (b[1] - a[1]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, y1 = a[1] + (b[1] - a[1]) * t1;
        p.poly([x0, y0, za, x1, y1, za, x1, y1, zb, x0, y0, zb], fill);
      };
      on(0, 1, z0 - 0.03, z1, p.col(WHITE, f));
      const e = k === 2 ? 0.07 : 0.12;
      for (let r = 0; r < floors; r++) {
        const z = z0 + r * fh, id = 200 + k * 9 + r;
        on(e, 1 - e, z + 0.012, z + 0.066, p.col(PLUM, f * 1.1));
        if (near) on(0.5 - e, 0.5 + e, z + 0.024, z + 0.054, p.col('#e9b44c', f));
        on(e, 1 - e, z + 0.088, z + fh - 0.026, closed ? p.col('#8f8a9a', f) : lamplight(p, id, share, f));
        on(0, 1, z + 0.146, z + 0.153, p.col(WHITE, f));
        if (k === 2) on(0.48, 0.52, z + 0.088, z + fh - 0.026, p.col(WHITE, f));
        on(0, 1, z + fh - 0.008, z + fh, p.col('#c9bfd8', f));
      }
      const r0 = [u0 + c, pl], r1 = [u1 - c, pl], ridge = k === 1 ? [...r1, zt] : k === 3 ? [...r0, zt] : [...r0, zt, ...r1, zt];
      p.poly([a[0], a[1], z1, b[0], b[1], z1, ...ridge], p.col(SLATE, f * 1.15));
    }
  });
}

// Fruit and vegetables on sloping trays under the awning: `cols` along, two rows deep.
const PRODUCE = ['#e23d32', '#f59b2e', '#79bd49', '#f6d244', '#8d4fb3', '#f3ead2', '#e8604c', '#4f9f4a'];
function produce(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, h: number, cols: number, seed: number): void {
  m.add(x0, y0, 0, x1, y1, h, (p) => {
    const zb = h - 0.016, zf = 0.06, zs = (t: number) => zb + (zf - zb) * t;
    for (const s of ['e', 'w'] as const) if (p.visible(s)) { const X = s === 'e' ? x1 : x0; p.poly([X, y0, 0, X, y1, 0, X, y1, zf, X, y0, zb], p.col('#a9774a', p.shadeOf(s))); }
    if (p.visible('s')) p.wall('s', y1, x0, x1, 0, zf, p.col('#b98553', p.shadeOf('s')));
    p.poly([x0, y0, zb, x1, y0, zb, x1, y1, zf, x0, y1, zf], p.col('#8a5d3b'));
    const w = (x1 - x0) / cols, d = y1 - y0;
    for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
      const hex = PRODUCE[(c * 3 + r * 5 + seed) % PRODUCE.length], a = x0 + c * w + 0.005, b = a + w - 0.01, t0 = r * 0.5 + 0.04, t1 = t0 + 0.42;
      p.poly([a, y0 + d * t0, zs(t0) + 0.004, b, y0 + d * t0, zs(t0) + 0.004, b, y0 + d * t1, zs(t1) + 0.004, a, y0 + d * t1, zs(t1) + 0.004], p.col(hex, 0.82));
      for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const t = t0 + 0.1 + j * 0.22; p.disc(a + (i + 0.5) * (b - a) / 3, y0 + d * t, zs(t) + 0.014, 0.0145, p.col(hex, 1.06 - 0.09 * ((i + j) % 2))); }
    }
  });
}

// A balustrade along x or y.
function rail(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, z: number, h = 0.06, hex = WHITE): void {
  const alongX = x1 - x0 > y1 - y0, len = alongX ? x1 - x0 : y1 - y0, n = Math.max(2, Math.round(len / 0.034)), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  m.add(x0, y0, z, x1, y1, z + h, (p) => {
    const at = (t: number): [number, number] => (alongX ? [x0 + len * t, my] : [mx, y0 + len * t]), c = p.col(hex, alongX === (p.rot % 2 === 0) ? 1 : 0.86), lw = Math.max(0.7, p.B * 0.01);
    if (p.B >= 48) for (let k = 0; k <= n; k++) { const [a, b] = at(k / n); p.line(a, b, z, a, b, z + h, c, lw * 0.75); }
    else p.poly([...at(0), z, ...at(1), z, ...at(1), z + h, ...at(0), z + h], p.rgba(hex, 0.45));
    p.line(...at(0), z + h, ...at(1), z + h, c, lw * 1.5);
  });
}

function bayHouse(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const x0 = 0.12, xm = 0.5, x1 = 0.76, y0 = 0.08, ym = 0.26, y1 = 0.66, zg = 0.4, zd = 0.94, ze = 1.21, fh = 0.27;
  const live = !st.closed, share = st.closed ? 0 : st.busy ? 1 : 0.62;
  const win = (p: Painter, s: Side, pl: number, u: number, z: number, k: number) => sash(p, s, pl, u, z, k, {
    w: 0.082, h: 0.16, share, trim: WHITE, head: 0.03, glass: live ? undefined : VACANT, blind: !live && k % 3 > 0, box: live && hash01(k, 3, 4) < 0.45 ? '#f4c542' : undefined, who: live && hash01(k, 4, 6) < (st.busy ? 0.4 : 0.15),
  });
  const boards = (p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number) => {
    if (p.B >= 90) for (let z = z0 + 0.024; z < z1; z += 0.024) p.wall(s, pl, lo, hi, z, z + 0.004, p.col(LILAC, p.shadeOf(s) * 0.9));
    for (const u of [lo, hi - 0.018]) p.wall(s, pl, u, u + 0.018, z0, z1, p.col(WHITE, p.shadeOf(s)));
  };
  m.solid(x0, y0, 0, x1 - x0, y1 - y0, zg, LILAC, { faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, x0, y0, x1 - x0, y1 - y0), f = p.shadeOf(s), on = live && staffLit(p);
    boards(p, s, pl, lo, hi, 0.03, zg);
    p.wall(s, pl, lo, hi, 0, 0.035, p.col('#7d778a', f));
    p.wall(s, pl, lo, hi, 0.375, zg, p.col(WHITE, f));
    if (s === 's') {
      // The greengrocer's front, then the homes' own door at the top of its steps.
      p.wall(s, pl, lo, 0.545, 0, 0.4, p.col(LEAF, f)); p.wall(s, pl, lo + 0.012, 0.533, 0.352, 0.36, p.col('#e9c46a', f)); p.wall(s, pl, lo + 0.012, 0.533, 0.386, 0.392, p.col('#e9c46a', f));
      if (st.closed) {
        p.wall(s, pl, 0.145, 0.525, 0.01, 0.32, p.col('#a3a8ab', f));
        for (let q = 0; q < 13; q++) p.wall(s, pl, 0.145, 0.525, 0.03 + q * 0.022, 0.036 + q * 0.022, p.col('#7a8084', f));
      } else {
        for (const [a, b] of [[0.145, 0.27], [0.285, 0.41], [0.44, 0.52]]) p.wall(s, pl, a, b, a > 0.4 ? 0 : 0.07, 0.33, on ? p.lit('#ffe0a0') : p.col('#a9cbd3', f));
        p.wall(s, pl, 0.44, 0.52, 0, 0.09, p.col('#255f39', f));
      }
      p.wall(s, pl, lo, 0.545, 0.215, 0.345, SHADE);
      p.wall(s, pl, 0.582, 0.738, 0.05, 0.335, p.col(WHITE, f)); p.wall(s, pl, 0.612, 0.708, 0.05, 0.262, p.col('#e5674f', f));
      p.wall(s, pl, 0.612, 0.708, 0.275, 0.318, on ? p.lit('#ffe2a0') : p.col('#86a9bf', f)); p.wall(s, pl, 0.638, 0.682, 0.14, 0.235, on ? p.lit('#ffe2a0') : p.col('#86a9bf', f));
    } else if (s === 'n') { p.wall(s, pl, lo + 0.1, lo + 0.2, 0, 0.25, p.col(PLUM, f)); win(p, s, pl, lo + 0.34, 0.13, 61); win(p, s, pl, lo + 0.5, 0.13, 62); }
    else for (const [i, u] of [0.2, 0.4, 0.55].entries()) win(p, s, pl, u, 0.13, (s === 'e' ? 70 : 74) + i);
  }) });
  // The upper floors: a tall gabled half over the shop, a lower one with a deck beside and behind it.
  const upper = (x: number, y: number, w: number, d: number, top: number, spots: Partial<Record<Side, readonly number[]>>, salt: number) => {
    m.solid(x, y, zg, w, d, top - zg, LILAC, { top: '#b98d62', faces: allSides((p: Painter, s: Side) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s);
      boards(p, s, pl, lo, hi, zg, top);
      for (let r = 1; zg + r * fh <= top + 0.001; r++) p.wall(s, pl, lo, hi, zg + r * fh - 0.012, zg + r * fh, p.col(WHITE, f));
      (spots[s] ?? []).forEach((u, i) => { for (let r = 0; zg + (r + 0.9) * fh <= top; r++) win(p, s, pl, u, zg + 0.062 + r * fh, salt + i * 5 + r + (s === 'n' ? 17 : s === 'w' ? 31 : 0)); });
    }) });
  };
  upper(x0, y0, xm - x0, ym - y0, zd, { n: [0.22, 0.4], w: [0.17] }, 90);
  upper(xm, y0, x1 - xm, y1 - y0, zd, { s: [0.63], e: [0.18, 0.37, 0.56], n: [0.63] }, 130);
  m.solid(x0, ym, zg, xm - x0, y1 - ym, ze - zg, LILAC, { top: SLATE, faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, x0, ym, xm - x0, y1 - ym), f = p.shadeOf(s);
    boards(p, s, pl, lo, hi, zg, ze);
    if (s === 'w') for (let r = 0; r < 3; r++) for (const [i, u] of [0.36, 0.55].entries()) win(p, s, pl, u, zg + 0.062 + r * fh, 170 + i * 5 + r);
    if (s === 'e') { p.wall(s, pl, 0.33, 0.44, zd, zd + 0.215, p.col(WHITE, f)); p.wall(s, pl, 0.342, 0.428, zd, zd + 0.2, p.col('#e5674f', f)); p.wall(s, pl, 0.356, 0.414, zd + 0.08, zd + 0.185, live && staffLit(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', f)); win(p, s, pl, 0.55, zd + 0.062, 181); }
    if (s === 'n') win(p, s, pl, 0.31, zd + 0.062, 186);
    p.wall(s, pl, lo, hi, ze - 0.05, ze, SHADE);
  }) });
  bay(m, x0 + 0.045, xm - 0.045, y1, 0.09, 0.44, 1.14, 3, share, st.closed);
  m.add(x0 - 0.035, ym - 0.035, ze, xm + 0.035, y1 + 0.035, 1.78, (p) => {
    const cx = (x0 + xm) / 2, rh = 0.43, o = 0.035, yf = y1 + o;
    p.gable(x0, ym, ze, xm - x0, y1 - ym, rh, SLATE, LILAC, o, 'y');
    for (const [s, pl, edge] of [['s', y1, yf], ['n', ym, ym - o]] as const) if (p.visible(s)) {
      const f = p.shadeOf(s);
      if (p.B >= 72) for (let r = 0; r < 7; r++) { const half = 0.135 * (1 - r / 7.6), z = ze + 0.03 + r * 0.042, n = Math.max(1, Math.round(half / 0.02)); for (let i = -n; i <= n; i++) wallOval(p, s, pl, cx + i * half / n, z, 0.014, 0.017, p.col(PLUM, f * (1.18 + 0.12 * ((i + r) & 1))), 8); }
      wallOval(p, s, pl, cx, ze + 0.15, 0.064, 0.078, p.col(WHITE, f), 16); wallOval(p, s, pl, cx, ze + 0.15, 0.048, 0.06, live ? lamplight(p, 190, share, f) : p.col('#8f8a9a', f), 16);
      const lw = Math.max(1, p.B * 0.02), c = p.col(WHITE, f * 1.06);
      p.line(x0 - o, edge, ze + 0.004, cx, edge, ze + rh, c, lw); p.line(xm + o, edge, ze + 0.004, cx, edge, ze + rh, c, lw);
    }
    // A finial on the ridge.
    p.line(cx, yf, ze + rh, cx, yf, ze + rh + 0.1, p.col('#e9b44c'), Math.max(1, p.B * 0.013)); p.disc(cx, yf, ze + rh + 0.045, 0.015, p.col('#e9b44c'));
  });
  m.solid(x0 + 0.06, y0 + 0.06, zd, 0.085, 0.075, 0.8, '#bd6248', { top: '#4a3d3a', faces: allSides((p: Painter, s: Side) => { const [pl, lo, hi] = span(s, x0 + 0.06, y0 + 0.06, 0.085, 0.075); p.wall(s, pl, lo, hi, zd + 0.71, zd + 0.8, p.col('#e2c3a6', p.shadeOf(s))); }) });
  // The deck's rails, the cornice under the front one, the shop's awning and the homes' steps.
  ledge(m, 's', y1, xm + 0.036, x1 + 0.015, 0.035, zd - 0.05, 0.05, WHITE);
  rail(m, xm + 0.036, y1 - 0.016, x1, y1, zd); rail(m, x1 - 0.016, y0 + 0.016, x1, y1 - 0.016, zd); rail(m, x0, y0, xm, y0 + 0.016, zd); rail(m, xm, y0, x1, y0 + 0.016, zd); rail(m, x0, y0 + 0.016, x0 + 0.016, ym - 0.036, zd);
  if (live) awning(m, 's', y1, x0 + 0.005, 0.545, 0.345, 0.16, '#3f9b52', 9);
  else ledge(m, 's', y1, x0 + 0.005, 0.545, 0.03, 0.315, 0.035, '#33804a');
  m.box(0.585, y1, 0, 0.15, 0.06, 0.05, '#e4ddec'); m.box(0.585, y1 + 0.06, 0, 0.15, 0.04, 0.025, '#e4ddec');
  m.add(0.565, y1, 0.345, 0.755, y1 + 0.09, 0.43, (p) => {
    p.gable(0.575, y1, 0.345, 0.17, 0.08, 0.075, SLATE, WHITE, 0.008, 'y');
  });
  if (live) {
    produce(m, x0 + 0.02, y1 + 0.004, 0.425, y1 + 0.115, 0.15, 5, 0);
    // Bare bulbs along the edge of the awning.
    m.add(x0 + 0.02, y1 + 0.117, 0.165, 0.53, y1 + 0.125, 0.22, (p) => {
      for (let k = 0; k < 6; k++) { const u = x0 + 0.035 + k * 0.075, on = staffLit(p); p.line(u, y1 + 0.12, 0.22, u, y1 + 0.12, 0.2, p.col(INK), Math.max(0.6, p.B * 0.005)); if (on) glowAt(p, u, y1 + 0.12, 0.19, 0.085, '#ffd27a', 0.5); p.disc(u, y1 + 0.12, 0.19, 0.013, on ? p.lit('#fff3cf') : p.col('#f1ead8')); }
    });
    if (!st.event) { tomato(m, x1 - 0.06, y0 + 0.1, zd); tomato(m, xm + 0.09, y1 - 0.06, zd); }
  }
  if (st.event) { supper(m, 0.64, y0 + 0.1, 0.4, false, zd, turn, 5); festoon(m, xm + 0.042, y0 + 0.06, x1 - 0.03, y1 - 0.05, zd, 0.255); }
  else if (st.busy) { laundry(m, xm + 0.1, y0 + 0.05, 0.46, false, zd, 5, turn); laundry(m, xm + 0.18, y0 + 0.05, 0.46, false, zd, 11, turn); }
}

function tomato(m: DistrictModel, x: number, y: number, z: number): void {
  m.add(x - 0.03, y - 0.03, z, x + 0.03, y + 0.03, z + 0.15, (p) => {
    p.box(x - 0.022, y - 0.022, z, 0.044, 0.044, 0.035, '#c0643f');
    p.blob(x, y, z + 0.06, 0.03, '#4f9a45'); p.blob(x, y, z + 0.1, 0.024, '#5aa64a');
    for (const [a, q] of [[-0.012, 0.055], [0.013, 0.075], [-0.004, 0.1]]) p.disc(x + a, y + 0.012, z + q, 0.008, p.col('#e23d32'));
  });
}

// ---- The corner building -----------------------------------------------------------------------------

// A wall that runs up the east side, round a curve and along the front, `out` from the building.
// Position t along it: 0 to 1 the east side, 1 to n + 1 the curve, n + 1 to n + 2 the front.
type Path = readonly (readonly [number, number])[];
function bend(x0: number, y0: number, X: number, Y: number, r: number, out: number, n: number): Path {
  const q: [number, number][] = [[X + out, y0]];
  for (let k = 0; k <= n; k++) { const a = k / n * Math.PI / 2; q.push([X - r + Math.cos(a) * (r + out), Y - r + Math.sin(a) * (r + out)]); }
  q.push([x0, Y + out]);
  return q;
}
function onBend(q: Path, t: number): [number, number] {
  const i = Math.max(0, Math.min(q.length - 2, Math.floor(t))), f = t - i;
  return [q[i][0] + (q[i + 1][0] - q[i][0]) * f, q[i][1] + (q[i + 1][1] - q[i][1]) * f];
}
// A band of that wall from t0 to t1 and z0 to z1, shaded round the curve. `inner` draws its far side.
function band(p: Painter, q: Path, t0: number, t1: number, z0: number, z1: number, fill: (f: number) => string, inner = false): void {
  for (let i = Math.floor(t0 + 1e-6); i < t1 - 1e-6; i++) {
    const a = onBend(q, Math.max(i, t0)), b = onBend(q, Math.min(i + 1.04, t1)), nx = b[1] - a[1], ny = a[0] - b[0], f = inner ? faceShade(p, -nx, -ny) : faceShade(p, nx, ny);
    if (f !== null) p.poly([...a, z0, ...b, z0, ...b, z1, ...a, z1], fill(f));
  }
}

// A barber's pole: a glass column with red and blue bands that wind up it.
function barberPole(p: Painter, x: number, y: number, z0: number, z1: number, r: number, turn: number, on: boolean): void {
  const g = ctx(p), X = p.X(x, y), R = r * p.S, y0 = p.Y(x, y, z0), y1 = p.Y(x, y, z1), pitch = 0.2, c = (hex: string) => (on ? p.lit(hex) : p.col(hex));
  g.save();
  g.beginPath(); g.moveTo(X - R, y1); g.lineTo(X - R, y0); g.ellipse(X, y0, R, R / 2, 0, Math.PI, 0, true); g.lineTo(X + R, y1); g.ellipse(X, y1, R, R / 2, 0, 0, Math.PI, true); g.closePath();
  g.fillStyle = c('#fdfaf2'); g.fill(); g.clip();
  const th = pitch * 0.27 * p.zk, rise = R * 1.5;
  for (let k = Math.floor(z0 / pitch) - 2; k * pitch < z1 + 0.1; k++) for (const [hex, q] of [['#d8332d', 0], ['#2c5cc5', 0.5]] as const) {
    const yl = p.Y(x, y, (k + q + turn) * pitch);
    g.fillStyle = c(hex);
    g.beginPath(); g.moveTo(X - R, yl); g.quadraticCurveTo(X, yl - rise * 0.3, X + R, yl - rise); g.lineTo(X + R, yl - rise - th); g.quadraticCurveTo(X, yl - th - rise * 0.3, X - R, yl - th); g.closePath(); g.fill();
  }
  const gloss = g.createLinearGradient(X - R, 0, X + R, 0);
  gloss.addColorStop(0, 'rgba(20,24,50,0.12)'); gloss.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gloss.addColorStop(0.55, 'rgba(255,255,255,0)'); gloss.addColorStop(1, on ? 'rgba(30,20,60,0.2)' : 'rgba(20,24,50,0.34)');
  g.fillStyle = gloss; g.fillRect(X - R, y1 - R, 2 * R, y0 - y1 + 2 * R);
  g.restore();
}

const PLASTER = '#f8ecd6', TEAL = '#1f9a97', CORAL = '#ee7a5e';

function cornerBlock(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const x0 = 0.1, y0 = 0.08, X = 0.78, Y = 0.7, r = 0.27, n = 12, zr = 1.21, zp = 1.26, fh = 0.268, zg = 0.41, floors = 3;
  const live = !st.closed, share = st.closed ? 0 : st.busy ? 1 : 0.62;
  const wall = bend(x0, y0, X, Y, r, 0, n), lip = bend(x0, y0, X, Y, r, 0.03, n), eave = bend(x0, y0, X, Y, r, 0.12, n);
  const Le = Y - r - y0, La = r * Math.PI / 2, Ls = X - r - x0, all = Le + La + Ls;
  // Distance along the wall as a position on it.
  const T = (s: number) => (s < Le ? s / Le : s < Le + La ? 1 + (s - Le) / La * n : n + 1 + (s - Le - La) / Ls);
  const poleAt: [number, number] = [X - r + (r + 0.05) * Math.SQRT1_2, Y - r + (r + 0.05) * Math.SQRT1_2], pr = 0.044, poleLit = (p: Painter) => live && staffLit(p);
  m.mark(x0, y0, X - x0 - 0.1, Y - y0, zp); m.mark(X - 0.1, y0, 0.1, Y - y0 - 0.12, zp);
  m.add(x0, y0, 0, X + 0.12, Y + 0.12, zp, (p) => {
    const front = p.visible('s') || p.visible('e'), c = (hex: string, k = 1) => (f: number) => p.col(hex, f * k), warm = live && staffLit(p);
    for (const s of ['n', 'w'] as const) if (p.visible(s)) {
      const [pl, lo, hi] = span(s, x0, y0, X - x0, Y - y0), f = p.shadeOf(s);
      p.wall(s, pl, lo, hi, 0, zp, p.col(PLASTER, f)); p.wall(s, pl, lo, hi, 0, 0.05, p.col('#24434d', f));
      for (const z of [zg - 0.03, zg - 0.01]) p.wall(s, pl, lo, hi, z, z + 0.009, p.col(TEAL, f));
      for (let q = 0; q < floors; q++) for (const [i, u] of (s === 'n' ? [0.2, 0.42, 0.64] : [0.2, 0.42, 0.58]).entries()) sash(p, s, pl, u, zg + 0.075 + q * fh, (s === 'n' ? 20 : 50) + q * 7 + i, { w: 0.11, h: 0.125, share, trim: '#cfe3df', glass: live ? undefined : VACANT, blind: !live && (q + i) % 3 > 0 });
      if (s === 'n') p.wall(s, pl, 0.2, 0.3, 0, 0.24, p.col(TEAL, f)); else for (const u of [0.24, 0.4, 0.56]) { wallOval(p, s, pl, u, 0.2, 0.05, 0.056, p.col(TEAL, f), 16); wallOval(p, s, pl, u, 0.2, 0.037, 0.042, warm ? p.lit('#ffe2a0') : p.col('#8fb9cc', f), 16); }
      p.wall(s, pl, lo, hi, zp - 0.02, zp, p.col(CORAL, f));
    }
    // The curved front: a dark tiled base, the shop's glass, then three floors of wrapped windows.
    band(p, wall, 0, n + 2, 0, zp, c(PLASTER));
    band(p, wall, 0, n + 2, 0, 0.36, c('#24434d'));
    const glassAt: [number, number][] = [[Le * 0.55, Le + La * 0.32], [Le + La * 0.35, Le + La * 0.65], [Le + La * 0.68, Le + La + 0.02], [Le + La + 0.17, all - 0.03]];
    for (const [a, b] of glassAt) {
      band(p, wall, T(a - 0.008), T(b + 0.008), 0.062, 0.315, c('#d5dde0'));
      if (st.closed) { band(p, wall, T(a), T(b), 0.07, 0.308, c('#9ba1a5')); for (let q = 0; q < 9; q++) band(p, wall, T(a), T(b), 0.085 + q * 0.024, 0.091 + q * 0.024, c('#757b80')); continue; }
      band(p, wall, T(a), T(b), 0.07, 0.308, (f) => (warm ? p.lit('#ffe4ac') : p.col('#a5d2d4', f)));
      // Customers under white capes.
      for (let s = a + 0.05; s < b - 0.03; s += 0.085) {
        const [cx, cy] = onBend(wall, T(s)), [dx, dy] = (() => { const u = onBend(wall, T(s - 0.01)), w = onBend(wall, T(s + 0.01)), l = Math.hypot(w[0] - u[0], w[1] - u[1]); return [(w[0] - u[0]) / l, (w[1] - u[1]) / l]; })();
        const f = faceShade(p, dy, -dx); if (f === null) continue;
        const at = (u: number, z: number): [number, number, number] => [cx + dx * u, cy + dy * u, z], tone = (hex: string) => (warm ? p.lit(hex, 0.92) : p.col(hex, f * 1.04));
        p.poly([...at(-0.034, 0.075), ...at(0.034, 0.075), ...at(0.012, 0.165), ...at(-0.012, 0.165)], tone('#ffffff'));
        const head: number[] = []; for (let k = 0; k < 9; k++) head.push(...at(Math.cos(k / 9 * TAU) * 0.018, 0.186 + Math.sin(k / 9 * TAU) * 0.02));
        p.poly(head, tone(['#e0ac82', '#8d5a3b', '#f1c9a5'][Math.round(s * 40) % 3]));
        p.poly([...at(-0.02, 0.19), ...at(0.02, 0.19), ...at(0.014, 0.212), ...at(-0.014, 0.212)], tone(['#4b3222', '#d9b96b', '#2b2018'][Math.round(s * 40) % 3]));
      }
    }
    // The shop's door, and the homes' door with its porthole.
    band(p, wall, T(Le + La + 0.045), T(Le + La + 0.145), 0, 0.3, c('#d5dde0')); band(p, wall, T(Le + La + 0.052), T(Le + La + 0.138), 0, 0.29, c('#c9372f')); band(p, wall, T(Le + La + 0.07), T(Le + La + 0.12), 0.1, 0.27, (f) => (warm ? p.lit('#ffe4ac') : p.col('#a5d2d4', f)));
    band(p, wall, T(0.05), T(0.15), 0, 0.3, c('#d5dde0')); band(p, wall, T(0.058), T(0.142), 0, 0.29, c(TEAL));
    if (p.visible('e')) wallOval(p, 'e', X, y0 + 0.1, 0.2, 0.026, 0.03, warm ? p.lit('#ffe2a0') : p.col('#a5d2d4', p.shadeOf('e')), 14);
    band(p, wall, 0, n + 2, 0.36, zg, c(PLASTER)); for (const z of [zg - 0.03, zg - 0.01]) band(p, wall, 0, n + 2, z, z + 0.009, c(TEAL));
    band(p, wall, T(Le * 0.5), T(all - 0.02), 0.2, 0.345, () => SHADE);
    for (let q = 0; q < floors; q++) {
      const z = zg + 0.075 + q * fh;
      for (const [g0, cols, w] of [[0.045, 3, 0.085], [Le + 0.035, 2, 0.08], [Le + La - 0.195, 2, 0.08], [Le + La + 0.05, 4, 0.083]] as const) {
        band(p, wall, T(g0 - 0.012), T(g0 + cols * w + 0.006), z - 0.012, z + 0.137, c('#cfe3df'));
        for (let k = 0; k < cols; k++) {
          const a = g0 + k * w, id = 300 + q * 20 + k + Math.round(g0 * 50), t0 = T(a), t1 = T(a + w - 0.009);
          band(p, wall, t0, t1, z, z + 0.125, (f) => (!live && id % 3 ? p.col('#a9a394', f) : lamplight(p, id, share, f, live ? '#6fb3bd' : VACANT)));
        }
      }
      // A thin concrete brow over each floor's windows.
      const zb = z + 0.147;
      band(p, wall, 0, n + 2, zb - 0.035, zb, () => SHADE);
      for (let i = 0; i < n + 2; i++) { const a = wall[i], b = wall[i + 1]; if (faceShade(p, b[1] - a[1], a[0] - b[0]) !== null) p.poly([...a, zb + 0.014, ...b, zb + 0.014, ...lip[i + 1], zb + 0.014, ...lip[i], zb + 0.014], p.col(PLASTER, 1.04)); }
      band(p, lip, 0, n + 2, zb, zb + 0.014, c(q === floors - 1 ? CORAL : PLASTER));
      if (q < floors - 1) for (const d of [0.034, 0.052]) band(p, wall, 0, n + 2, zb + d, zb + d + 0.008, c(TEAL));
    }
    band(p, wall, 0, n + 2, zp - 0.02, zp, c(CORAL));
    if (live) {
      // The awning follows the curve.
      const s0 = Le * 0.42, s1 = all - 0.015, k = 13;
      for (let i = 0; i < k; i++) {
        const t0 = T(s0 + (s1 - s0) * i / k), t1 = T(s0 + (s1 - s0) * (i + 1) / k), a = onBend(wall, t0), b = onBend(wall, t1), a1 = onBend(eave, t0), b1 = onBend(eave, t1), f = faceShade(p, b[1] - a[1], a[0] - b[0]);
        if (f === null) continue;
        const hex = i % 2 ? '#fbf6ea' : '#d53a34';
        p.poly([...a, 0.352, ...b, 0.352, ...b1, 0.268, ...a1, 0.268], p.col(hex, 0.92 + f * 0.12));
        p.poly([...a1, 0.268, ...b1, 0.268, ...b1, 0.226, ...a1, 0.226], p.col(hex, f));
      }
    } else band(p, lip, T(Le * 0.42), T(all - 0.015), 0.32, 0.352, c('#a8322d'));
    if (front) {
      if (poleLit(p)) glowAt(p, ...poleAt, 0.9, 0.3, '#ff9a8a', 0.22);
      for (const z of [zg + 0.1, 0.8, 1.14]) p.line(...onBend(wall, 1 + n / 2), z, ...poleAt, z, p.col('#aab4b9'), Math.max(1, p.B * 0.022));
      p.cylinder(...poleAt, zg + 0.02, zg + 0.07, pr * 1.18, '#d5dde0', true);
      barberPole(p, ...poleAt, zg + 0.07, zp, pr, turn, poleLit(p));
    }
    // Roof: the parapet's top, then the deck sunk inside it.
    const ring = [[x0, y0], ...wall], hole = [[x0 + 0.026, y0 + 0.026], ...bend(x0 + 0.026, y0 + 0.026, X - 0.026, Y - 0.026, r - 0.026, 0, n)], g = ctx(p);
    p.poly(ring.flatMap(([a, b]) => [a, b, zp]), p.col('#fffaf0'));
    g.save(); g.beginPath(); hole.forEach(([a, b], k) => (k ? g.lineTo(p.X(a, b), p.Y(a, b, zp)) : g.moveTo(p.X(a, b), p.Y(a, b, zp)))); g.closePath(); g.clip();
    p.poly(hole.flatMap(([a, b]) => [a, b, zp]), p.col(PLASTER, 0.78)); p.poly(hole.flatMap(([a, b]) => [a, b, zr]), p.col('#c9a98a'));
    g.restore();
  });
  // Above the roof the parapet steps up behind the pole, which goes on to its lamp.
  const top = 1.72;
  m.add(X - r + 0.08, Y - r + 0.08, zp, X + 0.05, Y + 0.05, top + 0.09, (p) => {
    const front = p.visible('s') || p.visible('e'), a = 1 + n * 0.22, b = 1 + n * 0.78, on = poleLit(p);
    const crest = () => {
      for (const [u, w, h] of [[a, b, 0.05], [1 + n * 0.33, 1 + n * 0.67, 0.1]]) { band(p, wall, u, w, zp, zp + h, (f) => p.col(PLASTER, f), true); band(p, wall, u, w, zp, zp + h, (f) => p.col(PLASTER, f)); band(p, wall, u, w, zp + h - 0.016, zp + h, (f) => p.col(CORAL, f)); }
    };
    const pole = () => {
      if (on) { glowAt(p, ...poleAt, (zp + top) / 2, 0.34, '#ff9a8a', 0.3); }
      barberPole(p, ...poleAt, zp, top, pr, turn, on);
      p.cylinder(...poleAt, top, top + 0.02, pr * 1.18, '#d5dde0', true);
      globe(p, ...poleAt, top + 0.052, 0.038, on);
    };
    if (front) { crest(); pole(); } else { pole(); crest(); }
  });
  m.mark(poleAt[0] - pr, poleAt[1] - pr, pr * 2, pr * 2, top + 0.06);
  // The roof: a stair head with a porthole, deck chairs, and whatever the evening brings.
  m.solid(x0 + 0.07, y0 + 0.06, zr, 0.17, 0.13, 0.17, PLASTER, { top: '#fffaf0', faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, x0 + 0.07, y0 + 0.06, 0.17, 0.13), f = p.shadeOf(s);
    p.wall(s, pl, lo, hi, zr + 0.15, zr + 0.17, p.col(CORAL, f));
    if (s === 's') p.wall(s, pl, lo + 0.03, lo + 0.1, zr, zr + 0.13, p.col(TEAL, f)); else wallOval(p, s, pl, (lo + hi) / 2, zr + 0.09, 0.024, 0.027, p.col('#8fb9cc', f), 12);
  }) });
  if (st.event) { supper(m, x0 + 0.21, y0 + 0.215, 0.36, false, zr, turn, 9); festoon(m, x0 + 0.05, y0 + 0.2, x0 + 0.4, Y - 0.045, zr, 0.3); }
  else if (st.busy) { laundry(m, x0 + 0.05, y0 + 0.27, 0.42, true, zr, 4, turn); laundry(m, x0 + 0.05, y0 + 0.39, 0.42, true, zr, 9, turn); }
  if (live && !st.busy) {
    umbrella(m, x0 + 0.16, y0 + 0.38, 0.1, TEAL, true, true, zr);
    lounger(m, x0 + 0.34, y0 + 0.3, false, '#f4c542', 2, zr); lounger(m, x0 + 0.46, y0 + 0.3, false, CORAL, 0, zr);
  }
}

// Everyone in the neighborhood, still in line at the little shop: along the front, round the
// corner and up the side of the lot.
function longLine(m: DistrictModel, path: readonly number[], turn: number): void {
  let k = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [x0, y0, x1, y1] = path.slice(i, i + 4), len = Math.hypot(x1 - x0, y1 - y0);
    for (let s = i ? 0.065 : 0; s < len - (i ? 0 : 0.02); s += 0.073, k++) {
      const t = (s + 0.006 * sway(turn, k)) / len;
      person(m, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0, 7 + k * 5, { h: k % 6 === 4 ? 0.145 : 0.2, bag: k % 3 === 1 ? '#efe0bd' : k % 7 === 2 ? '#e5674f' : undefined });
    }
  }
}

function storefront(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  lot(m, ['#dcd5c7', '#d9ab93', '#e3dccd'][v], (p) => {
    const segs: number[] = [];
    for (let k = 1; k < 6; k++) segs.push(k / 6, 0.03, k / 6, 0.97, 0.03, k / 6, 0.97, k / 6);
    lines(p, segs, 0.004, ['#c8bfae', '#c08f78', '#cfc6b4'][v], 0.007);
    p.flat(0.03, 0.945, 0.005, 0.94, 0.025, p.col('#b9b1a2'));
  });
  [walkUp, bayHouse, cornerBlock][v](m, st, now);
  m.pool(0.42, 0.84, 0.4, 0.34, true);
  if (st.closed) return;
  if (v !== 1) tub(m, 0.075, 0.9, 0, 0.04, v ? '#f8ecd6' : '#f1e8d4', v ? undefined : '#e5484d');
  if (v === 0) m.add(0.16, 0.885, 0, 0.34, 0.925, 0.15, (p) => bike(p, 0.24, 0.905, 0, true, '#2f7fc1', '#e2a552'));
  // The greengrocer, who has a gift for it, keeps three oranges in the air.
  if (v === 1) m.add(0.05, 0.85, 0, 0.11, 0.91, 0.38, (p) => {
    folk(p, 0.08, 0.88, 0, 32, { shirt: '#f4f1ea', apron: '#2f7a48', arms: 'out' });
    const g = ctx(p), X = p.X(0.08, 0.88), Y = p.Y(0.08, 0.88, 0.16);
    for (let k = 0; k < 3; k++) { const t = (now.turn + k / 3) % 1, u = t < 0.75 ? t / 0.75 : 1 - (t - 0.75) / 0.25, h = t < 0.75 ? Math.sin(t / 0.75 * Math.PI) * 0.19 : 0; g.fillStyle = p.col('#f58a1f'); g.beginPath(); g.arc(X + (u - 0.5) * 0.095 * p.B, Y - h * p.zk, Math.max(1, 0.019 * p.S), 0, TAU); g.fill(); }
  });
  if (now.scene === 1) longLine(m, [[0.5, 0.87, 0.935, 0.87, 0.935, 0.05], [0.49, 0.87, 0.93, 0.87, 0.93, 0.05], [0.4, 0.88, 0.935, 0.88, 0.935, 0.05]][v], now.turn);
  else {
    person(m, 0.46, 0.89, 0, 12, { bag: '#efe0bd' });
    person(m, 0.7, 0.89, 0, 21, { baguette: v === 0, bag: v === 1 ? '#e5674f' : undefined });
    if (st.busy) for (const [x, y, k] of [[0.9, 0.62, 33], [0.58, 0.9, 41], [0.92, 0.3, 57]]) person(m, x, y, 0, k, { bag: k === 57 ? '#efe0bd' : undefined });
  }
}

export const STOREFRONT = defineDistrict({
  key: 'storefront', name: 'Storefront Apartments', family: 'homes', size: 1, height: 2.1, variants: 3, frames: 4, beat: 0.5, scenes: 2,
  stages: ['Shoppers below, plants in the windows', 'Washing on the roof, neighbors on the fire escape', 'Shutter down and dark', 'Supper on the roof under string lights'],
  front: 'The shop, its awning and the queue face +y.',
  lit: 'staff',
  build: storefront,
});

// ---- Courtyard Apartments -------------------------------------------------------------------------

// The hopscotch line runs straight along x at HOP_Y, over whatever is in the way: rows of STEP,
// single and double squares in turn, each HOP from its middle to its edge.
const HOP_Y = 0.9, HOP = 0.058, STEP = 0.145, CHALK = ['#ffffff', '#ffa6c6', '#ffe566', '#9ad6ff'];
type OnSurface = (along: number, across: number) => readonly [number, number, number];
function hopscotch(p: Painter, at: OnSurface, from: number, rows: number, first: number): void {
  for (let k = 0; k < rows; k++) {
    const n = first + k, a = from + k * STEP + 0.0145, b = a + STEP - 0.029;
    (n % 2 ? [-HOP - 0.013, HOP + 0.013] : [0]).forEach((v, j) => {
      const c = (a + b) / 2, q = [...at(a, v - HOP), ...at(c, v - HOP), ...at(b, v - HOP), ...at(b, v + HOP), ...at(c, v + HOP), ...at(a, v + HOP)];
      p.poly(q, p.rgba(CHALK[(n * 2 + j) % 4], 0.9)); if (p.B >= 72) p.strokePoly(q, p.rgba('#ffffff', 0.96), p.B * 0.01, true);
    });
  }
}

// A flat shape [u, z, ...] standing up, drawn counterclockwise and as thick as v0 to v1: along x, or along y.
function plaque(p: Painter, pts: readonly number[], v0: number, v1: number, hex: string, alongX = true, edge = hex): void {
  const at = (u: number, v: number, z: number): [number, number, number] => (alongX ? [u, v, z] : [v, u, z]), n = pts.length / 2;
  const s: Side = alongX ? (p.visible('s') ? 's' : 'n') : p.visible('e') ? 'e' : 'w', near = s === 's' || s === 'e' ? v1 : v0, far = near === v1 ? v0 : v1, face: number[] = [];
  for (let k = 0; k < n; k++) {
    const u0 = pts[2 * k], z0 = pts[2 * k + 1], u1 = pts[(2 * k + 2) % (2 * n)], z1 = pts[(2 * k + 3) % (2 * n)], nu = z1 - z0, nz = u0 - u1;
    const a = alongX ? p.A(nu, 0) - p.A(0, 0) : p.A(0, nu) - p.A(0, 0), b = alongX ? p.Bv(nu, 0) - p.Bv(0, 0) : p.Bv(0, nu) - p.Bv(0, 0), wa = Math.max(0, a), wb = Math.max(0, b), wz = Math.max(0, nz);
    face.push(...at(u0, near, z0));
    if (a + b + 0.8165 * nz > 1e-6) p.poly([...at(u0, near, z0), ...at(u1, near, z1), ...at(u1, far, z1), ...at(u0, far, z0)], p.col(edge, (wa * 0.7 + wb * 0.9 + wz * 1.04) / (wa + wb + wz || 1)));
  }
  p.poly(face, p.col(hex, p.shadeOf(s)));
}
// An archway: two legs and a round head, its opening `r` either side of the middle, `t` thick.
function archway(cx: number, r: number, t: number, spring: number, top: number, z0 = 0): number[] {
  const q = [cx - r - t, z0, cx - r, z0];
  for (let k = 0; k <= 10; k++) { const a = Math.PI * (1 - k / 10); q.push(cx + Math.cos(a) * r, spring + Math.sin(a) * r); }
  return q.concat([cx + r, z0, cx + r + t, z0, cx + r + t, top, cx - r - t, top]);
}

// A block of apartments: `at` places columns of windows on each side, and `doors` picks the ones
// that open onto a balcony.
const FOOT = 0.06, FLOOR = 0.27;
interface Flats {
  x: number; y: number; w: number; d: number; floors: number; wall: string; trim: string; top?: string; salt: number;
  at: Partial<Record<Side, readonly number[]>>; doors?: Partial<Record<Side, readonly number[]>>; shutters?: string; flower: string;
  skip?: (s: Side, u: number, floor: number) => boolean; under?: (p: Painter, s: Side, pl: number, lo: number, hi: number, f: number) => void; over?: Partial<Record<Side, (p: Painter, pl: number, f: number) => void>>;
}
function flats(m: DistrictModel, st: Stage, q: Flats): void {
  const h = FOOT + q.floors * FLOOR, live = !st.closed, share = live ? (st.busy ? 1 : 0.6) : 0;
  m.solid(q.x, q.y, 0, q.w, q.d, h, q.wall, { top: q.top, faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, q.x, q.y, q.w, q.d), f = p.shadeOf(s);
    q.under?.(p, s, pl, lo, hi, f);
    (q.at[s] ?? []).forEach((u, c) => {
      for (let r = 0; r < q.floors; r++) {
        if (q.skip?.(s, u, r)) continue;
        const k = q.salt + 'nesw'.indexOf(s) * 41 + c * 5 + r, z = FOOT + r * FLOOR, door = r > 0 && !!q.doors?.[s]?.includes(u), w = door ? 0.1 : 0.084, z0 = z + (door ? 0.01 : 0.066), h0 = door ? 0.2 : 0.142;
        if (q.shutters && !door) for (const d of [-1, 1]) p.wall(s, pl, u + d * (w / 2 + 0.028) - 0.017, u + d * (w / 2 + 0.028) + 0.017, z0 - 0.004, z0 + h0 + 0.004, p.col(q.shutters, f));
        sash(p, s, pl, u, z0, k, { w, h: h0, share, trim: q.trim, head: 0.026, glass: live ? undefined : VACANT, blind: !live && k % 3 > 0, box: live && !door && hash01(k, 3, 12) < 0.34 ? q.flower : undefined, who: live && !door && hash01(k, 4, 13) < (st.busy ? 0.34 : 0.1) });
      }
    });
    q.over?.[s]?.(p, pl, f);
  }) });
}

// Balconies on one column of doors, with a pot or a towel, and someone out on them when it's full.
function perches(m: DistrictModel, st: Stage, side: Side, pl: number, u: number, half: number, floors: readonly number[], hex: string, seed: number, depth = 0.08): void {
  const lo = side === 'n' || side === 'w' ? pl - depth : pl, alongX = side === 'n' || side === 's', [x, y, w, d] = alongX ? [u - half, lo, half * 2, depth] : [lo, u - half, depth, half * 2];
  for (const r of floors) {
    const z = FOOT + r * FLOOR, k = seed + r * 3;
    m.add(x, y, z - 0.026, x + w, y + d, z + 0.21, (p) => {
      p.box(x, y, z - 0.026, w, d, 0.026, hex, { top: '#d9cdb6' });
      if (!st.closed) {
        const at = (t: number): [number, number] => (alongX ? [x + w * t, y + d * 0.5] : [x + w * 0.5, y + d * t]), [px, py] = at(0.82), [qx, qy] = at(0.36);
        if (hash01(k, 5, 6) < 0.75) { p.box(px - 0.015, py - 0.015, z, 0.03, 0.03, 0.032, '#c0643f'); p.blob(px, py, z + 0.062, 0.032, '#4f9a45'); if (k % 2) p.disc(px, py, z + 0.085, 0.013, p.col('#e5484d')); }
        if (hash01(k, 2, 6) < (st.busy ? 0.8 : 0.2)) folk(p, qx, qy, z, k * 7, { h: 0.19 });
      }
      for (const s of ['n', 'e', 's', 'w'] as const) {
        if (!p.visible(s) || (s + side === 'ns' || s + side === 'sn' || s + side === 'ew' || s + side === 'we')) continue;
        const [q, a, b] = span(s, x, y, w, d), f = p.shadeOf(s);
        p.wall(s, q, a, b, z, z + 0.064, p.rgba(hex, p.B < 56 ? 0.75 : 0.42, f));
        if (p.B >= 56) for (let i = 0, n = Math.max(2, Math.round((b - a) / 0.022)); i <= n; i++) { const [ax, ay] = onWall(s, q, a + (b - a) * i / n); p.line(ax, ay, z, ax, ay, z + 0.064, p.col(hex, f), Math.max(0.6, p.B * 0.0065)); }
        p.wall(s, q, a, b, z + 0.058, z + 0.074, p.col(hex, f * 1.05));
        if (s === side && !st.closed && hash01(k, 8, 6) < 0.3) { const t = a + (b - a) * 0.3; p.wall(s, q + (s === 's' || s === 'e' ? 0.002 : -0.002), t, t + 0.05, z + 0.012, z + 0.078, p.col(['#d64545', '#3f7fd6', '#f4c542', '#4aa36c'][k & 3], f)); }
      }
    });
  }
}

const COURT_BRICK = '#c8694c', STONE = '#f8eeda';

function brickCourt(m: DistrictModel, st: Stage, { scene, turn }: Showing): void {
  const chalked = scene === 1, zb = FOOT + 4 * FLOOR, zw = FOOT + 3 * FLOOR;
  const under = (p: Painter, s: Side, pl: number, lo: number, hi: number, f: number) => {
    const top = s === 'n' || (hi - lo > 1.2) || (lo < 0.2 && hi < 0.6 && (s === 'e' || s === 'w')) ? zb : zw;
    bricks(p, s, pl, lo, hi, 0.36, top - 0.06, COURT_BRICK, Math.round((hi - lo) * 60), 'nesw'.indexOf(s) * 9 + Math.round(lo * 50));
    p.wall(s, pl, lo, hi, 0, FOOT, p.col('#d9ccb2', f)); p.wall(s, pl, lo, hi, 0.318, 0.336, p.col(STONE, f)); p.wall(s, pl, lo, hi, top - 0.05, top, p.col(STONE, f)); p.wall(s, pl, lo, hi, top - 0.06, top - 0.05, SHADE);
    if (p.B >= 48) for (let k = 0; k < Math.floor((top - 0.1) / 0.05); k++) { const w = k % 2 ? 0.024 : 0.036, z = FOOT + 0.004 + k * 0.05; p.wall(s, pl, lo, lo + w, z, z + 0.036, p.col(STONE, f)); p.wall(s, pl, hi - w, hi, z, z + 0.036, p.col(STONE, f)); }
  };
  const wall = { wall: COURT_BRICK, trim: STONE, top: '#a39a8c', flower: '#ffd24a', under };
  const climb = (side: Side) => (p: Painter, pl: number, f: number) => {
    // Lozenges in paler brick up the plain part of the wall.
    for (let r = 0; r < 3; r++) for (const k of [1, 0.55]) wallShape(p, side, pl, [HOP_Y - 0.07 * k, 0.2 + r * FLOOR, HOP_Y, 0.2 + r * FLOOR - 0.085 * k, HOP_Y + 0.07 * k, 0.2 + r * FLOOR, HOP_Y, 0.2 + r * FLOOR + 0.085 * k], p.col(k === 1 ? '#e0977a' : COURT_BRICK, f));
    if (chalked) hopscotch(p, (u, v) => [pl + (side === 'e' ? 0.003 : -0.003), HOP_Y + v, u], 0, 6, 0);
  };
  flats(m, st, { ...wall, x: 0.06, y: 0.1, w: 1.72, d: 0.46, floors: 4, salt: 10,
    at: { s: [0.28, 0.64, 0.92, 1.2, 1.56], n: [0.2, 0.42, 0.64, 0.86, 1.08, 1.3, 1.52, 1.66], e: [0.22, 0.44], w: [0.22, 0.44] }, doors: { s: [0.64, 1.2] },
    skip: (s, u, r) => s === 's' && ((r < 3 && (u < 0.5 || u > 1.34)) || (u === 0.92 && r === 0)),
    over: { s: (p, pl, f) => {
      // The way in from the court: a white surround, a fanlight and a blue door.
      p.wall('s', pl, 0.82, 1.02, 0, 0.3, p.col('#ffffff', f)); p.wall('s', pl, 0.86, 0.98, 0, 0.21, p.col('#2f6fa8', f));
      wallShape(p, 's', pl, [0.86, 0.222, 0.98, 0.222, 0.965, 0.262, 0.94, 0.28, 0.9, 0.28, 0.875, 0.262], !st.closed && staffLit(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', f));
    } } });
  flats(m, st, { ...wall, x: 0.06, y: 0.56, w: 0.44, d: 0.8, floors: 3, salt: 210, at: { s: [0.13, 0.28, 0.43], e: [0.65, 1.2], w: [0.65, 1.2] }, doors: { s: [0.28], e: [1.2] }, over: { e: climb('e'), w: climb('w') } });
  flats(m, st, { ...wall, x: 1.34, y: 0.56, w: 0.44, d: 0.66, floors: 3, salt: 410, at: { s: [1.41, 1.56, 1.71], e: [0.65, 1.13], w: [0.65, 1.13] }, doors: { s: [1.56], e: [1.13] }, over: { e: climb('e'), w: climb('w') } });
  // Each roof carries the line across.
  for (const x of [0.06, 1.34]) if (chalked) m.add(x + 0.025, 0.74, zw, x + 0.415, 1.06, zw, (p) => hopscotch(p, (u, v) => [u, HOP_Y + v, zw + 0.002], x + 0.003, 3, x < 1 ? 0 : 1));
  perches(m, st, 's', 0.56, 0.64, 0.085, [1, 2, 3], '#ffffff', 3); perches(m, st, 's', 0.56, 1.2, 0.085, [1, 2, 3], '#ffffff', 21);
  perches(m, st, 'e', 0.5, 1.2, 0.085, [1, 2], '#ffffff', 33); perches(m, st, 's', 1.36, 0.28, 0.085, [1, 2], '#ffffff', 45);
  perches(m, st, 's', 1.22, 1.56, 0.085, [1, 2], '#ffffff', 57); perches(m, st, 'e', 1.78, 1.13, 0.075, [1, 2], '#ffffff', 69);
  // Roof edges, with a curved gable over the court.
  m.box(0.06, 0.1, zb, 1.72, 0.025, 0.05, COURT_BRICK, { top: STONE }); m.box(0.06, 0.125, zb, 0.025, 0.41, 0.05, COURT_BRICK, { top: STONE }); m.box(1.755, 0.125, zb, 0.025, 0.41, 0.05, COURT_BRICK, { top: STONE });
  m.box(0.06, 0.535, zb, 0.68, 0.025, 0.05, COURT_BRICK, { top: STONE }); m.box(1.1, 0.535, zb, 0.68, 0.025, 0.05, COURT_BRICK, { top: STONE });
  m.add(0.74, 0.525, zb, 1.1, 0.575, zb + 0.27, (p) => {
    const half = smooth([0, 0.26, 0.05, 0.245, 0.075, 0.19, 0.105, 0.135, 0.17, 0.11, 0.18, 0.06], 5), q = [0.74, zb, 1.1, zb], inset: number[] = [];
    for (let k = half.length - 2; k >= 0; k -= 2) q.push(0.92 + half[k], zb + half[k + 1]);
    for (let k = 0; k < half.length; k += 2) q.push(0.92 - half[k], zb + half[k + 1]);
    plaque(p, q, 0.53, 0.57, STONE);
    for (let k = 0; k < q.length; k += 2) inset.push(0.92 + (q[k] - 0.92) * 0.86, zb + (q[k + 1] - zb) * 0.88);
    for (const [s, pl] of [['s', 0.57], ['n', 0.53]] as const) if (p.visible(s)) { wallShape(p, s, pl, inset, p.col(COURT_BRICK, p.shadeOf(s))); wallOval(p, s, pl, 0.92, zb + 0.13, 0.05, 0.055, p.col(STONE, p.shadeOf(s)), 16); wallOval(p, s, pl, 0.92, zb + 0.13, 0.036, 0.04, !st.closed && staffLit(p) ? p.lit('#ffe2a0') : p.col('#7d9fb8', p.shadeOf(s)), 16); }
  });
  parapet(m, 0.06, 0.56, 0.44, 0.8, zw, 0.05, COURT_BRICK, STONE); parapet(m, 1.34, 0.56, 0.44, 0.66, zw, 0.05, COURT_BRICK, STONE);
  for (const x of [0.24, 1.5]) m.solid(x, 0.2, zb, 0.13, 0.09, 0.22, COURT_BRICK, { top: '#4a3d3a', faces: allSides((p: Painter, s: Side) => { const [pl, lo, hi] = span(s, x, 0.2, 0.13, 0.09); p.wall(s, pl, lo, hi, zb + 0.17, zb + 0.22, p.col(STONE, p.shadeOf(s))); }) });
  if (st.busy && !st.event) { laundry(m, 0.5, 0.3, 0.42, true, zb, 5, turn); laundry(m, 1.0, 0.3, 0.42, true, zb, 12, turn); }
  // The street side: a low wall, and the arched gate with its lantern.
  for (const [x, w] of [[0.06, 0.69], [1.09, 0.8]]) m.box(x, 1.865, 0, w, 0.05, 0.1, COURT_BRICK, { top: STONE });
  m.add(0.75, 1.855, 0, 1.09, 1.925, 0.5, (p) => {
    const q = archway(0.92, 0.1, 0.07, 0.25, 0.4), top = q.length - 4;
    q.splice(top, 4, 1.09, 0.38, 1.1, 0.38, 1.1, 0.41, 1.03, 0.42, 0.92, 0.48, 0.81, 0.42, 0.74, 0.41, 0.74, 0.38, 0.75, 0.38);
    plaque(p, q, 1.86, 1.92, STONE);
    const on = p.night, [x, y] = [0.92, 1.89];
    p.line(x, y, 0.35, x, y, 0.31, p.col(INK), Math.max(0.8, p.B * 0.008)); if (on) glowAt(p, x, y, 0.29, 0.16, '#ffd98a', 0.6); p.box(x - 0.016, y - 0.016, 0.27, 0.032, 0.032, 0.04, on ? '#ffe9b0' : '#f1ead8', { glow: on });
  });
  m.pool(0.92, 1.8, 0.4, 0.3);
  tree(m, 0.62, 1.64, 1, 1.0, 5); tree(m, 0.16, 1.62, 1, 0.72, 9);
}

function courtyard(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const chalked = now.scene === 1, { turn } = now, live = !st.closed;
  lot(m, C.lawn, (p) => {
    const pave = p.col(v ? '#e8b893' : '#ead9b8');
    p.flat(0.84, 0.56, 0.004, 0.16, 1.41, pave); p.flat(0.5, 0.56, 0.004, 0.84, 0.6, pave); p.flat(1.78, 0.03, 0.004, 0.19, 1.94, pave);
    if (p.B >= 56) {
      const segs: number[] = [];
      for (let k = 1; k < 7; k++) segs.push(0.5 + k * 0.12, 0.56, 0.5 + k * 0.12, 1.16); for (let k = 1; k < 5; k++) segs.push(0.5, 0.56 + k * 0.12, 1.34, 0.56 + k * 0.12);
      for (let k = 0; k < 7; k++) segs.push(0.84, 1.16 + k * 0.12, 1.0, 1.16 + k * 0.12); for (let k = 1; k < 16; k++) segs.push(1.78, 0.03 + k * 0.12, 1.97, 0.03 + k * 0.12);
      lines(p, segs, 0.0045, v ? '#cf9a76' : '#d6c29c', 0.007);
    }
    if (chalked) { const at: OnSurface = (u, w) => [u, HOP_Y + w, 0.0062]; hopscotch(p, at, 0.555, 5, 1); hopscotch(p, at, 1.8, 1, 0); }
  });
  (v ? tileCourt : brickCourt)(m, st, now);
  // The court itself: sandbox, swings, bicycles, benches and a lamp or two.
  sandbox(m, 1.06, 1.44, live); swings(m, 1.58, 1.64, turn, live, st.busy, v ? '#2f80b9' : '#e5484d');
  if (live) m.add(1.36, 1.3, 0, 1.76, 1.44, 0.15, (p) => inDepth(p, ['#e5484d', '#2f80b9', '#f4c542', '#3f9b52', '#8c5bb8'].slice(0, st.busy ? 5 : 3).map((hex, k) => [1.4 + k * 0.075, 1.37, () => bike(p, 1.4 + k * 0.075, 1.37, 0, false, hex)] as const)));
  bench(m, 0.79, 1.32, false); bench(m, 1.05, 1.24, false);
  lampPost(m, 0.79, 1.13, 0.34, false); lampPost(m, 1.08, 1.77, 0.34, false);
  for (const [x, y, r, hex] of [[0.13, 1.79, 0.045, '#e98ad0'], [0.24, 1.8, 0.05, '#ffffff'], [0.36, 1.79, 0.045, '#f4c542'], [1.24, 1.8, 0.045, '#e98ad0'], [1.36, 1.8, 0.05, '#f4c542'], [1.7, 1.8, 0.05, '#ffffff']] as const) shrub(m, x, y, r, '#4c9645', hex);
  if (!live) return;
  if (chalked) {
    // One child is halfway over the building. The next few are waiting their turn, and the artist is still drawing.
    const top = v ? 1.045 : FOOT + 3 * FLOOR, s = Math.cos(turn * TAU), h = Math.abs(Math.sin(turn * TAU)) * 0.085, x = 1.56 + 0.0725 * s, z = v ? 0.87 + 0.16 * (1 - Math.abs(x - 1.56) / 0.255) : top;
    m.add(1.45, HOP_Y - 0.03, top, 1.67, HOP_Y + 0.03, top + 0.32, (p) => {
      folk(p, x, HOP_Y, z + 0.004 + h, 77, { h: 0.19, shirt: '#ff4f8b', legs: '#2f6fbf', arms: 'up' });
    });
    [[0.62, 1.13, 5, '#f4c542'], [0.69, 1.14, 9, '#3f9bd6'], [0.76, 1.13, 14, '#4aa36c']].forEach(([a, b, k, shirt], i) => person(m, a as number, (b as number) + 0.004 * sway(turn, i), 0, k as number, { h: 0.135 + 0.01 * i, shirt: shirt as string }));
    m.add(1.84, 1.0, 0, 1.94, 1.09, 0.14, (p) => { folk(p, 1.89, 1.045, 0, 40, { h: 0.15, seat: true, shirt: '#f28c28', arms: 'hold' }); for (const [q, hex] of CHALK.entries()) p.disc(1.86 + q * 0.02, 1.075, 0.004, 0.01, p.col(hex)); });
  } else if (!st.event) {
    // Two of them have a ball.
    const t = turn < 0.5 ? turn * 2 : 2 - turn * 2;
    person(m, 0.6, 1.14, 0, 5, { h: 0.14, shirt: '#f4c542', arms: 'up' }); person(m, 1.02, 1.13, 0, 9, { h: 0.145, shirt: '#3f9bd6', arms: 'up' });
    m.add(0.63, 1.11, 0.1, 0.99, 1.16, 0.4, (p) => p.blob(0.64 + 0.34 * t, 1.135, 0.16 + 0.17 * Math.sin(t * Math.PI), 0.026, '#ff5a4f'));
  }
  if (st.event) party(m, now);
  else {
    person(m, 0.93, 1.5 + 0.01 * sway(turn, 2), 0, 61, { bag: '#efe0bd' });
    if (st.busy) for (const [x, y, k] of [[0.96, 1.66, 23], [0.9, 0.66, 31], [0.72, 0.66, 38], [1.12, 1.34, 45], [0.66, 1.4, 52], [0.3, 1.62, 66], [0.37, 1.63, 71], [1.86, 1.5, 83], [1.88, 0.5, 90]]) person(m, x, y, 0, k, { h: k % 3 ? 0.2 : 0.14, arms: k % 4 === 1 ? 'hips' : undefined });
  }
}

function sandbox(m: DistrictModel, x: number, y: number, live: boolean): void {
  m.add(x, y, 0, x + 0.25, y + 0.22, 0.16, (p) => {
    p.box(x, y, 0, 0.25, 0.22, 0.028, '#b98553', { top: '#c9975f' }); p.flat(x + 0.018, y + 0.018, 0.029, 0.214, 0.184, p.col('#f3dfa2'));
    const castle = () => { for (const [a, b, h] of [[0.055, 0.05, 0.05], [0.1, 0.05, 0.035], [0.055, 0.09, 0.035]]) p.cylinder(x + a, y + b, 0.029, 0.029 + h, 0.018, '#e5c983', true); p.line(x + 0.055, y + 0.05, 0.08, x + 0.055, y + 0.05, 0.115, p.col('#8a5d3b'), Math.max(0.6, p.B * 0.005)); p.disc(x + 0.066, y + 0.05, 0.108, 0.011, p.col('#e5484d')); };
    const kids: (readonly [number, number, () => void])[] = live ? [[x + 0.17, y + 0.07, () => folk(p, x + 0.17, y + 0.07, 0.029, 3, { h: 0.14, seat: true, shirt: '#e98ad0', arms: 'hold' })], [x + 0.09, y + 0.16, () => folk(p, x + 0.09, y + 0.16, 0.029, 8, { h: 0.14, seat: true, shirt: '#3f9b52', hat: '#f4c542' })]] : [];
    inDepth(p, [[x + 0.07, y + 0.06, castle], [x + 0.2, y + 0.16, () => p.cylinder(x + 0.2, y + 0.16, 0.029, 0.058, 0.014, '#e5484d', true)], ...kids]);
  });
}

function swings(m: DistrictModel, x: number, y: number, turn: number, live: boolean, both: boolean, hex: string): void {
  m.add(x - 0.17, y - 0.12, 0, x + 0.17, y + 0.12, 0.36, (p) => {
    const lw = Math.max(1, p.B * 0.013), top = 0.33, leg = (e: number, d: number) => p.line(x + e * 0.165, y + d * 0.09, 0, x + e * 0.15, y, top, p.col(hex), lw), things: [number, number, () => void][] = [];
    for (const e of [-1, 1]) for (const d of [-1, 1]) things.push([x + e * 0.165, y + d * 0.09, () => leg(e, d)]);
    for (const [i, u] of [-0.06, 0.07].entries()) {
      const rider = live && (i === 0 || both), a = rider ? 0.62 * Math.sin((turn + i * 0.25) * TAU) : 0, sy = y + Math.sin(a) * 0.23, sz = top - Math.cos(a) * 0.23;
      things.push([x + u, y + 0.001, () => {
        for (const q of [-0.02, 0.02]) p.line(x + u + q, y, top, x + u + q, sy, sz, p.col('#5d6168'), Math.max(0.6, p.B * 0.005));
        p.box(x + u - 0.026, sy - 0.012, sz - 0.008, 0.052, 0.024, 0.008, '#8a5d3b');
        if (rider) folk(p, x + u, sy, sz, 21 + i * 4, { h: 0.14, seat: true, shirt: i ? '#8c5bb8' : '#f4c542' });
      }]);
    }
    inDepth(p, things);
    p.line(x - 0.155, y, top, x + 0.155, y, top, p.col(hex, 1.06), lw * 1.2);
  });
}

// Bunting from [x, y, z] to [x, y, z]: little flags in turn along a sagging line, in short lengths so
// that it sorts among the balconies and lamps.
function bunting(m: DistrictModel, a: readonly [number, number, number], b: readonly [number, number, number], sag = 0.09): void {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.062)), at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)];
  for (let k = 0; k < n; k++) {
    const q0 = at(k / n), q1 = at((k + 1) / n), lo = (i: 0 | 1 | 2) => Math.min(q0[i], q1[i]), hi = (i: 0 | 1 | 2) => Math.max(q0[i], q1[i]), hex = ['#e5484d', '#f4c542', '#3f9bd6', '#4aa36c', '#e98ad0', '#ffffff'][k % 6];
    m.add(lo(0), lo(1), lo(2) - 0.06, hi(0), hi(1), hi(2), (p) => {
      const [x0, y0, z0] = at((k + 0.1) / n), [x1, y1, z1] = at((k + 0.9) / n);
      p.poly([x0, y0, z0, x1, y1, z1, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 - 0.058], staffLit(p) ? p.lit(hex, 0.85) : p.col(hex));
      p.line(...q0, ...q1, p.col('#f7f3ea'), Math.max(0.6, p.B * 0.006));
    });
  }
}

// A birthday: a long table down the path, a tall cake, hats, balloons, and bunting from wing to wing.
function party(m: DistrictModel, { turn }: Showing): void {
  m.add(0.79 + 0.03, 1.4, 0, 1.03, 1.82, 0.24, (p) => {
    const things: [number, number, () => void][] = [[0.92, 1.61, () => {
      p.box(0.885, 1.43, 0, 0.07, 0.36, 0.075, '#ffffff', { faces: allSides((q: Painter, s: Side) => { const [pl, lo, hi] = span(s, 0.885, 1.43, 0.07, 0.36); q.wall(s, pl, lo, hi, 0.05, 0.075, q.col('#ff8fb8', q.shadeOf(s))); }) });
      for (let k = 0; k < 5; k++) if (k !== 2) p.disc(0.92, 1.47 + k * 0.07, 0.077, 0.016, p.col(['#3f9bd6', '#f4c542', '#4aa36c', '#e5484d'][k & 3]));
      for (const [r, z, h, hex] of [[0.034, 0.075, 0.035, '#ffd3e2'], [0.024, 0.11, 0.03, '#ffffff'], [0.014, 0.14, 0.022, '#ff8fb8']] as const) p.cylinder(0.92, 1.61, z, z + h, r, hex, true);
      const flame = 0.012 * (blink(turn, 0.5) ? 1 : 0.8); if (p.night) glowAt(p, 0.92, 1.61, 0.19, 0.2, '#ffcf7a', 0.6); p.line(0.92, 1.61, 0.162, 0.92, 1.61, 0.182, p.col('#3f9bd6'), Math.max(0.8, p.B * 0.008)); p.disc(0.92, 1.61, 0.19, flame, p.lit('#ffb52e'));
    }]];
    for (const d of [-1, 1]) for (let k = 0; k < 4; k++) { const x = 0.92 + d * 0.072, y = 1.47 + k * 0.095, i = k * 5 + (d > 0 ? 3 : 0); things.push([x, y, () => folk(p, x, y, 0.004 + 0.008 * Math.max(0, sway(turn, i)), i + 2, { h: 0.145, cone: ['#e5484d', '#3f9bd6', '#f4c542', '#4aa36c'][i & 3], arms: k % 2 ? 'up' : undefined })]); }
    inDepth(p, things);
  });
  for (const [x, y, seed] of [[0.68, 1.28, 0], [1.17, 1.28, 3]]) m.add(x - 0.07, y - 0.05, 0, x + 0.07, y + 0.05, 0.46, (p) => {
    const g = ctx(p), hex = ['#e5484d', '#f4c542', '#3f9bd6', '#ff8fb8', '#4aa36c', '#8c5bb8'];
    [[-0.045, 0.3], [0.045, 0.31], [0, 0.35], [-0.03, 0.4], [0.03, 0.41]].forEach(([u, z], k) => {
      const X = p.X(x, y) + (u + 0.004 * sway(turn, k + seed)) * p.B, Y = p.Y(x, y, z);
      g.strokeStyle = p.rgba('#5d6168', 0.7); g.lineWidth = Math.max(0.5, p.B * 0.004); g.beginPath(); g.moveTo(p.X(x, y), p.Y(x, y, 0.02)); g.lineTo(X, Y); g.stroke();
      g.fillStyle = p.col(hex[(k + seed) % 6]); g.beginPath(); g.ellipse(X, Y, 0.032 * p.B, 0.037 * p.B, 0, 0, TAU); g.fill();
      g.fillStyle = p.rgba('#ffffff', 0.55); g.beginPath(); g.ellipse(X - 0.011 * p.B, Y - 0.014 * p.B, 0.007 * p.B, 0.01 * p.B, 0.5, 0, TAU); g.fill();
    });
  });
  bunting(m, [0.51, 1.33, 0.74], [1.33, 1.19, 0.74]); bunting(m, [0.57, 0.66, 0.98], [0.92, 1.84, 0.56]); bunting(m, [1.27, 0.66, 0.98], [0.94, 1.84, 0.56]);
  for (const [x, y, k] of [[1.0, 1.32, 4], [0.84, 1.3, 15], [1.13, 1.38, 26]]) person(m, x, y, 0, k, { arms: k === 15 ? 'wave' : 'up' });
}

const STUCCO = '#fff3da', TILE = '#dd7a4f', AZURE = '#2f80b9';

// A roof over [x0, y0]-[x1, y1], its ridge along x or y, with the walls' gable ends inside it at `ends`:
// clay tiles, or shingles laid in courses. The hopscotch line goes up one side and down the other.
interface Pitch { hue?: readonly [string, string, string, string]; courses?: boolean; trim?: string; gable?: (p: Painter, s: Side, pl: number, mid: number, f: number) => void; front?: (p: Painter) => void }
function tiled(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, z: number, rh: number, alongX: boolean, ends: readonly [number, number], wall: string, chalk = -1, o: Pitch = {}): void {
  const [hue, dark, light, eave] = o.hue ?? [TILE, '#b4532f', '#f0a077', '#a94e2c'];
  m.add(x0, y0, z, x1, y1, z + rh + 0.014, (p) => {
    const sides = alongX ? ['n', 's'] as const : ['w', 'e'] as const, near = p.visible(sides[1]) ? 1 : 0, lo = alongX ? x0 : y0, hi = alongX ? x1 : y1, c0 = alongX ? y0 : x0, c1 = alongX ? y1 : x1, mid = (c0 + c1) / 2;
    // A point `t` of the way up slope i (0 toward the low side of the axis across it) and `u` along the ridge.
    const at = (i: number, t: number, u: number): [number, number, number] => { const c = i ? c1 + (mid - c1) * t : c0 + (mid - c0) * t; return alongX ? [u, c, z + rh * t] : [c, u, z + rh * t]; };
    const slope = (i: 0 | 1) => {
      const s = sides[i], back = !p.visible(s), other = sides[1 - i], tone = back ? (other === p.left ? 0.8 : 0.97) : s === p.left ? 1.06 : 0.8, n = Math.round((hi - lo) / 0.042), lw = Math.max(0.6, p.B * 0.008);
      p.poly([...at(i, 0, lo), ...at(i, 0, hi), ...at(i, 1, hi), ...at(i, 1, lo)], p.col(hue, tone));
      if (o.courses) { if (p.B >= 56) for (let k = 1; k < 10; k++) p.line(...at(i, k / 10, lo), ...at(i, k / 10, hi), p.col(dark, tone), lw * 0.8); } else if (p.B >= 48) for (let k = 0; k < n; k++) { const u = lo + (k + 0.5) * (hi - lo) / n; p.line(...at(i, 0, u), ...at(i, 1, u), p.col(dark, tone), lw); p.line(...at(i, 0, u + 0.012), ...at(i, 1, u + 0.012), p.col(light, tone), lw * 0.7); }
      if (!back) { const [a, b] = [at(i, 0, lo), at(i, 0, hi)]; p.poly([...a, ...b, b[0], b[1], z - 0.022, a[0], a[1], z - 0.022], p.col(eave, p.shadeOf(s))); }
    };
    slope((1 - near) as 0 | 1);
    const end = alongX ? (p.visible('e') ? 'e' : 'w') : p.visible('s') ? 's' : 'n', far = end === 'e' || end === 's', pl = far ? ends[1] : ends[0], w0 = c0 + 0.035, w1 = c1 - 0.035, f = p.shadeOf(end);
    wallShape(p, end, pl, [w0, z - 0.001, w1, z - 0.001, mid, z + rh * (1 - 0.035 / (mid - c0))], p.col(wall, f));
    if (o.gable) o.gable(p, end, pl, mid, f); else wallOval(p, end, pl, mid, z + rh * 0.36, 0.026, 0.03, p.col('#6b5a4a', f), 12);
    slope(near as 0 | 1);
    p.line(...at(near, 1, lo), ...at(near, 1, hi), p.col(light), Math.max(1.2, p.B * 0.02));
    if (o.trim) { const u = far ? hi : lo, c = p.col(o.trim, f * 1.06), lw = Math.max(1, p.B * 0.02); p.line(...at(0, 0, u), ...at(0, 1, u), c, lw); p.line(...at(1, 0, u), ...at(1, 1, u), c, lw); }
    o.front?.(p);
    if (chalk >= 0) hopscotch(p, (u, v) => [u, HOP_Y + v, z + 0.004 + rh * (1 - Math.abs(u - mid) / (mid - c0))], mid - 1.5 * STEP, 3, chalk);
  });
}

// A palm: a leaning ringed trunk and a head of drooping fronds.
function palm(m: DistrictModel, x: number, y: number, h: number, seed: number, z = 0): void {
  m.add(x - 0.05, y - 0.05, z, x + 0.05, y + 0.05, z + h + 0.12, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), top = Y - h * p.zk, lean = (hash01(seed, 1, 3) - 0.5) * 0.14 * p.B, w = 0.017 * p.B, R = 0.19 * p.B, tx = X + lean;
    g.fillStyle = p.col('#a9825a'); g.beginPath(); g.moveTo(X - w * 1.2, Y); g.quadraticCurveTo(X - w * 0.7, (Y + top) / 2, tx - w * 0.6, top); g.lineTo(tx + w * 0.6, top); g.quadraticCurveTo(X + w * 0.9, (Y + top) / 2, X + w * 1.2, Y); g.closePath(); g.fill();
    if (p.B >= 56) { g.strokeStyle = p.col('#86633f'); g.lineWidth = Math.max(0.6, p.B * 0.005); g.beginPath(); for (let k = 1; k < 9; k++) { const t = k / 9, cx = X + lean * t * t, yy = Y + (top - Y) * t; g.moveTo(cx - w * 0.9, yy); g.lineTo(cx + w * 0.9, yy); } g.stroke(); }
    for (let k = 0; k < 11; k++) {
      const a = (k * 0.618 + hash01(seed, 2, 3)) * TAU, ex = Math.cos(a) * R, ey = Math.sin(a) * R * 0.45 + R * 0.34, nx = Math.cos(a + 1.57) * R * 0.13, up = -R * 0.42;
      g.fillStyle = p.col(['#3f8f45', '#57a94e', '#2f7a3d'][k % 3], Math.sin(a) < 0 ? 0.92 : 1.06);
      g.beginPath(); g.moveTo(tx, top); g.quadraticCurveTo(tx + ex * 0.5 + nx, top + up * 0.9 + ey * 0.3, tx + ex, top + ey); g.quadraticCurveTo(tx + ex * 0.55 - nx, top + up * 0.35 + ey * 0.42, tx, top); g.closePath(); g.fill();
    }
    g.fillStyle = p.col('#c98a3a'); for (const d of [-1, 1]) { g.beginPath(); g.arc(tx + d * w * 0.7, top + w * 1.1, w * 0.62, 0, TAU); g.fill(); }
  });
  m.softShadow(x, y, 0.14, h * 0.9);
}

// Bougainvillea up a wall.
function climber(p: Painter, s: Side, pl: number, u0: number, u1: number, z0: number, z1: number, n: number, seed: number): void {
  const f = p.shadeOf(s);
  for (let k = 0; k < n; k++) {
    const t = hash01(k, 1, seed), wide = 1 - 0.55 * t, mid = (u0 + u1) / 2, u = mid + (hash01(k, 2, seed) - 0.5) * (u1 - u0) * wide;
    wallDisc(p, s, pl, u, z0 + (z1 - z0) * t, 0.022 + 0.014 * hash01(k, 3, seed), p.col(k % 4 === 0 ? '#4f9a45' : ['#d92f8a', '#f05aa8', '#c42379'][k % 3], f * 1.05), 8);
  }
}

function tileCourt(m: DistrictModel, st: Stage, { scene }: Showing): void {
  const chalked = scene === 1, live = !st.closed, zb = FOOT + 4 * FLOOR, zw = FOOT + 3 * FLOOR;
  const under = (p: Painter, s: Side, pl: number, lo: number, hi: number, f: number) => { p.wall(s, pl, lo, hi, 0, 0.05, p.col('#d39a72', f)); };
  const wall = { wall: STUCCO, trim: '#ffffff', flower: '#ff5a8f', shutters: AZURE, under };
  const climb = (side: Side) => (p: Painter, pl: number) => { if (chalked) hopscotch(p, (u, v) => [pl + (side === 'e' ? 0.003 : -0.003), HOP_Y + v, u], 0, 6, 0); };
  const vault = (p: Painter, s: Side, pl: number, u: number, r: number, z0: number, spring: number) => {
    const f = p.shadeOf(s), shape = (q: number) => { const v = [u - q, z0, u + q, z0]; for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; v.push(u + Math.cos(a) * q, spring + Math.sin(a) * q); } return v; };
    wallShape(p, s, pl, shape(r + 0.014), p.col('#ffffff', f)); wallShape(p, s, pl, shape(r), live && staffLit(p) ? p.lit('#ffd990') : p.col('#7d5f4b', f));
  };
  // The tower at the corner, with an open belvedere under its own little roof.
  flats(m, st, { ...wall, x: 0.06, y: 0.1, w: 0.4, d: 0.44, floors: 4, salt: 10, at: { n: [0.17, 0.35], w: [0.2, 0.42], s: [0.36] }, skip: (s, _u, r) => s === 's' && r < 3 });
  m.solid(0.06, 0.1, zb, 0.4, 0.44, 0.24, STUCCO, { faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, 0.06, 0.1, 0.4, 0.44), f = p.shadeOf(s);
    p.wall(s, pl, lo, hi, zb, zb + 0.02, p.col('#ffffff', f)); for (const t of [0.27, 0.73]) vault(p, s, pl, lo + (hi - lo) * t, 0.062, zb + 0.05, zb + 0.12);
  }) });
  m.add(0.02, 0.06, zb + 0.24, 0.5, 0.58, zb + 0.5, (p) => {
    p.hipRoof(0.06, 0.1, zb + 0.24, 0.4, 0.44, 0.2, TILE, 0.04);
    p.line(0.26, 0.32, zb + 0.44, 0.26, 0.32, zb + 0.49, p.col('#e2b65a'), Math.max(1, p.B * 0.012)); p.disc(0.26, 0.32, zb + 0.47, 0.014, p.col('#e2b65a'));
  });
  flats(m, st, { ...wall, x: 0.46, y: 0.1, w: 1.32, d: 0.44, floors: 4, salt: 90, at: { s: [0.64, 0.82, 1.0, 1.2, 1.56], n: [0.6, 0.82, 1.04, 1.26, 1.48, 1.68], e: [0.22, 0.43] }, doors: { s: [1.0, 1.2] },
    skip: (s, u, r) => s === 's' && ((u > 1.34 && r < 3) || r === 0),
    over: { s: (p, pl) => { for (const u of [1.08, 1.25]) vault(p, 's', pl, u, 0.055, 0, 0.17); } } });
  flats(m, st, { ...wall, x: 0.06, y: 0.54, w: 0.44, d: 0.82, floors: 3, salt: 250, at: { s: [0.17, 0.39], e: [0.65, 1.2], w: [0.65, 1.2] }, doors: { s: [0.17, 0.39] },
    over: { e: (p, pl) => { climber(p, 'e', pl, 1.06, 1.36, 0, 0.74, 60, 5); climb('e')(p, pl); }, w: climb('w'), s: (p, pl) => climber(p, 's', pl, 0.4, 0.5, 0, 0.5, 18, 8) } });
  flats(m, st, { ...wall, x: 1.34, y: 0.54, w: 0.44, d: 0.68, floors: 3, salt: 430, at: { s: [1.45, 1.67], e: [0.65, 1.13], w: [0.65, 1.13] }, doors: { s: [1.45, 1.67], e: [1.13] }, over: { e: climb('e'), w: climb('w') } });
  tiled(m, 0.46, 0.065, 1.815, 0.575, zb, 0.17, true, [0.46, 1.78], STUCCO);
  tiled(m, 0.025, 0.54, 0.535, 1.395, zw, 0.16, false, [0.54, 1.36], STUCCO, chalked ? 0 : -1); tiled(m, 1.305, 0.54, 1.815, 1.255, zw, 0.16, false, [0.54, 1.22], STUCCO, chalked ? 1 : -1);
  // The outside stair, up along the court wall to a gallery on arches.
  m.add(0.52, 0.54, 0, 0.98, 0.665, 0.42, (p) => {
    const n = 8, w = 0.46 / n, steps: [number, number, () => void][] = [];
    for (let k = 0; k < n; k++) { const x = 0.52 + k * w, h = (k + 1) * 0.33 / n; steps.push([x, 0.6, () => p.box(x, 0.54, 0, w, 0.125, h, STUCCO, { top: '#dd8a5f', faces: { w: (q: Painter, s: Side) => q.wall(s, x, 0.54, 0.665, h - 0.034, h - 0.008, q.col(AZURE, q.shadeOf(s))) } })]); }
    inDepth(p, steps);
    if (p.visible('s')) { p.poly([0.52, 0.665, 0.1, 0.98, 0.665, 0.4, 0.98, 0.665, 0.415, 0.52, 0.665, 0.115], p.col('#8a5d3b')); for (let k = 0; k < 7; k++) { const t = k / 6, x = 0.53 + t * 0.44; p.line(x, 0.665, 0.33 * t + 0.02, x, 0.665, 0.107 + 0.3 * t, p.col('#8a5d3b'), Math.max(0.7, p.B * 0.007)); } }
  });
  m.add(0.98, 0.54, 0, 1.34, 0.665, 0.42, (p) => {
    const posts = () => { for (const x of [1.0, 1.165, 1.32]) p.box(x - 0.014, 0.637, 0, 0.028, 0.028, 0.31, STUCCO); };
    if (p.visible('s')) posts();
    p.box(0.98, 0.54, 0.31, 0.36, 0.125, 0.022, '#8a5d3b', { top: '#dd8a5f' });
    if (p.visible('s')) { p.wall('s', 0.665, 0.98, 1.34, 0.395, 0.41, p.col('#8a5d3b')); for (let k = 0; k <= 10; k++) { const x = 0.985 + k * 0.035; p.line(x, 0.665, 0.332, x, 0.665, 0.4, p.col('#8a5d3b'), Math.max(0.7, p.B * 0.007)); } }
  });
  perches(m, st, 's', 0.54, 1.0, 0.075, [2, 3], '#8a5d3b', 3, 0.07); perches(m, st, 's', 0.54, 1.2, 0.075, [2, 3], '#8a5d3b', 21, 0.07);
  perches(m, st, 's', 1.36, 0.17, 0.08, [1, 2], '#8a5d3b', 33, 0.07); perches(m, st, 's', 1.36, 0.39, 0.08, [1, 2], '#8a5d3b', 45, 0.07);
  perches(m, st, 's', 1.22, 1.45, 0.08, [1, 2], '#8a5d3b', 57, 0.07); perches(m, st, 's', 1.22, 1.67, 0.08, [1, 2], '#8a5d3b', 69, 0.07); perches(m, st, 'e', 1.78, 1.13, 0.075, [1, 2], '#8a5d3b', 77, 0.03);
  // The street side: white walls with a clay coping, open in the middle, and two palms.
  for (const [x, w] of [[0.06, 0.7], [1.08, 0.81]]) m.box(x, 1.865, 0, w, 0.05, 0.1, STUCCO, { top: '#dd8a5f' });
  for (const x of [0.76, 1.0]) m.add(x, 1.85, 0, x + 0.08, 1.93, 0.27, (p) => { p.box(x + 0.005, 1.855, 0, 0.07, 0.07, 0.16, STUCCO, { top: '#dd8a5f' }); globe(p, x + 0.04, 1.89, 0.2, 0.026, !!p.night, 3.6); });
  palm(m, 0.63, 1.66, 0.78, 3); palm(m, 0.2, 1.6, 0.6, 8);
  m.pool(0.92, 1.8, 0.4, 0.3);
}

export const COURTYARD = defineDistrict({
  key: 'courtyard', name: 'Courtyard Apartments', family: 'homes', size: 2, height: 1.66, variants: 2, frames: 4, beat: 0.45, scenes: 2,
  stages: ['Children playing in the court', 'Everyone out on the balconies and in the court', 'Empty and dark', 'A birthday party under bunting'],
  front: 'The court and its gate open to +y.',
  lit: 'staff',
  build: courtyard,
});

// ---- Retirement Village ----------------------------------------------------------------------------

// Whatever `build` adds is only there by day, or only at night.
function during(m: DistrictModel, night: boolean, build: () => void): void {
  const n = m.parts.length, cast = m.shadows.length, soft = m.soft.length;
  build();
  for (const q of m.parts.slice(n)) { const draw = q.draw.bind(q); q.draw = (p) => { if (!!p.night === night) draw(p); }; }
  if (night) { m.shadows.length = cast; m.soft.length = soft; }
}

// Someone in a chair on a porch or a lawn, facing `side`: rocking, holding up a score, or fast asleep.
interface Sitter { k: number; rock?: number; nap?: boolean; glow?: string; hat?: string; score?: string; up?: boolean; empty?: boolean }
function seated(p: Painter, x: number, y: number, z: number, side: Side, hex: string, o: Sitter): void {
  const [fx, fy] = side === 's' ? [0, 1] : side === 'n' ? [0, -1] : side === 'e' ? [1, 0] : [-1, 0], alongX = fx === 0, w = 0.062, front = p.visible(side), lean = o.rock ?? 0, lw = Math.max(0.8, p.B * 0.009);
  const at = (u: number, v: number, h: number): [number, number, number] => (alongX ? [x + u, y + fy * v, z + h] : [x + fx * v, y + u, z + h]);
  const back = () => { p.poly([...at(-w / 2, -0.024, 0.045), ...at(w / 2, -0.024, 0.045), ...at(w / 2, -0.042 - lean, 0.13), ...at(-w / 2, -0.042 - lean, 0.13)], p.col(hex, front ? 0.86 : 0.96)); };
  const frame = () => { for (const u of [-w / 2, w / 2]) { p.line(...at(u, -0.03, 0), ...at(u, 0.012, 0.05), p.col('#c9ced2'), lw); p.line(...at(u, 0.028, 0), ...at(u, -0.02, 0.05), p.col('#c9ced2'), lw); p.line(...at(u, -0.03, 0.072), ...at(u, 0.026, 0.072), p.col('#c9ced2'), lw); } p.poly([...at(-w / 2, -0.024, 0.045), ...at(w / 2, -0.024, 0.045), ...at(w / 2, 0.026, 0.05), ...at(-w / 2, 0.026, 0.05)], p.col(hex)); };
  const body = () => {
    if (o.empty) return;
    const [bx, by] = at(0, -0.004 - lean * 0.6, 0), H = 0.19;
    folk(p, bx, by, z + 0.045, o.k, { h: H, seat: true, hat: o.hat, arms: o.nap ? 'hold' : o.score && o.up ? undefined : 'hold' });
    const g = ctx(p), X = p.X(bx, by), hip = p.Y(bx, by, z + 0.045) - H * p.zk * 0.12, u = H * p.zk;
    // Shins and shoes, out in front of the seat.
    p.line(...at(-0.012, 0.026, 0.055), ...at(-0.012, 0.04, 0.008), p.col('#5d6b80'), lw * 1.6); p.line(...at(0.014, 0.026, 0.055), ...at(0.014, 0.04, 0.008), p.col('#5d6b80'), lw * 1.6);
    if (o.glow) { g.strokeStyle = p.lit(o.glow); g.lineWidth = Math.max(1, u * 0.09); g.beginPath(); g.ellipse(X, hip - u * 0.33, u * 0.13, u * 0.07, 0, 0, Math.PI); g.stroke(); }
    if (o.nap) { g.fillStyle = p.col('#ecd28e'); g.beginPath(); g.ellipse(X, hip - u * 0.46, u * 0.2, u * 0.115, -0.25, 0, TAU); g.fill(); g.fillStyle = p.col('#c9a45c'); g.beginPath(); g.ellipse(X, hip - u * 0.49, u * 0.1, u * 0.06, -0.25, 0, TAU); g.fill(); }
    if (o.score) {
      const [px, py, pz] = at(0.036, 0.03, o.up ? 0.275 : 0.1), plane = alongX ? py : px, u0 = alongX ? px : py;
      p.line(...at(0.03, 0.006, 0.12), px, py, pz - 0.05, p.col('#8a5d3b'), lw * 1.3);
      if (o.up) { wallDisc(p, side, plane, u0, pz, 0.074, p.col('#ffffff', 1.04), 18); wallDisc(p, side, plane + (fx + fy) * 0.001, u0, pz, 0.05, front ? (p.night ? p.lit(o.score, 0.75) : p.col(o.score)) : p.col('#f4f1ea'), 18); }
      else p.poly([...at(-0.02, 0.02, 0.085), ...at(0.05, 0.02, 0.085), ...at(0.05, 0.034, 0.06), ...at(-0.02, 0.034, 0.06)], p.col('#f4f1ea'));
    }
  };
  if (front) { back(); frame(); body(); } else { body(); frame(); back(); }
}

// Where things are on a small house that faces south or east: u along its front, v out from its back.
interface Plot { x: number; y: number; east: boolean }
const spot = (q: Plot, u: number, v: number): [number, number] => (q.east ? [q.x + v, q.y + u] : [q.x + u, q.y + v]);
const patch = (q: Plot, u0: number, u1: number, v0: number, v1: number): [number, number, number, number] => { const [x, y] = spot(q, u0, v0), [a, b] = spot(q, u1, v1); return [x, y, a - x, b - y]; };

interface Villager { st: Stage; now: Showing; k: number }
// Who is on this porch: two chairs, rocking, asleep after a night out, or empty while their owners are.
function porchChairs(p: Painter, q: Plot, us: readonly number[], v: number, z: number, hex: string, { st, now, k }: Villager): readonly (readonly [number, number, () => void])[] {
  const out = st.closed || now.scene === 1 || (now.scene === 2 && !!p.night) || st.busy, nap = now.scene === 2;
  return us.map((u, i) => { const [x, y] = spot(q, u, v); return [x, y, () => seated(p, x, y, z, q.east ? 'e' : 's', hex, { k: k + i * 3, empty: out || (!nap && (k + i) % 3 === 2), nap, glow: nap ? ['#ff4fa3', '#39e0ff', '#8dff5a', '#ffd23f'][(k + i) & 3] : undefined, hat: (k + i) % 2 ? '#e9e9ee' : '#c9c9d2', rock: nap ? 0.018 : 0.008 * sway(now.turn, k + i) })] as const; });
}

const PORCH = '#fffaf0', DOVE = '#7f90b0';

// A pastel cottage under a hipped roof, with a white porch across its front.
function cottage(m: DistrictModel, q: Plot, hue: string, door: string, who: Villager): void {
  const W = 0.44, D = 0.29, out = 0.13, h = 0.27, { st, now, k } = who, live = !st.closed, face: Side = q.east ? 'e' : 's', side = q.east ? ['n', 's'] : ['e', 'w'];
  const [x, y, w, d] = patch(q, 0, W, 0, D), base = q.east ? q.y : q.x, deep = q.east ? q.x : q.y;
  const gone = (p: Painter) => now.scene === 2 && !!p.night, share = (p: Painter) => (!live || gone(p) ? 0 : st.busy ? 0.9 : 0.75);
  m.solid(x, y, 0, w, d, h, hue, { faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), win = (u: number, i: number, wide = 0.075) => sash(p, s, pl, u, 0.1, k * 13 + i, { w: wide, h: 0.115, share: share(p), trim: PORCH, blind: !live, glass: live ? undefined : VACANT, box: live && s !== face ? '#ff8fb0' : undefined });
    if (p.B >= 90) for (let z = 0.05; z < h; z += 0.024) p.wall(s, pl, lo, hi, z, z + 0.004, p.col(hue, f * 0.93));
    p.wall(s, pl, lo, hi, 0, 0.03, p.col('#cfc6ba', f)); for (const u of [lo, hi - 0.014]) p.wall(s, pl, u, u + 0.014, 0.03, h, p.col(PORCH, f));
    if (s === face) {
      win(base + 0.085, 1, 0.082); win(base + W - 0.085, 2, 0.082);
      p.wall(s, pl, base + W / 2 - 0.048, base + W / 2 + 0.048, 0.03, 0.215, p.col(PORCH, f)); p.wall(s, pl, base + W / 2 - 0.034, base + W / 2 + 0.034, 0.03, 0.2, p.col(door, f));
      p.wall(s, pl, base + W / 2 - 0.018, base + W / 2 + 0.018, 0.13, 0.18, live && staffLit(p) && !gone(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', f)); p.wall(s, pl, lo, hi, 0.19, h, SHADE);
    } else if (side.includes(s)) win(deep + D * 0.5, s === 'e' || s === 's' ? 3 : 4, 0.09);
    else { win(lo + W * 0.28, 5); win(lo + W * 0.72, 6); }
  }) });
  const [ax, ay, aw, ad] = patch(q, 0, W, D, D + out);
  m.add(ax, ay, 0, ax + aw, ay + ad, h - 0.01, (p) => {
    const lw = Math.max(1, p.B * 0.017), white = p.col(PORCH), front = p.visible(face), posts = [0.012, W * 0.36, W * 0.64, W - 0.012];
    const post = (u: number) => { const [a, b] = spot(q, u, D + out - 0.012); p.line(a, b, 0.03, a, b, 0.215, white, lw); };
    const rails = () => { for (const [a, b] of [[posts[0], posts[1]], [posts[2], posts[3]]]) { const [x0, y0] = spot(q, a, D + out - 0.012), [x1, y1] = spot(q, b, D + out - 0.012); for (const z of [0.05, 0.078]) p.line(x0, y0, z, x1, y1, z, white, lw * 0.6); if (p.B >= 64) for (let i = 1; i < 6; i++) p.line(x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6, 0.05, x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6, 0.078, white, lw * 0.45); } };
    p.box(ax, ay, 0, aw, ad, 0.03, '#e2d8cb', { top: '#d8c7ae' });
    if (!front) { posts.forEach(post); rails(); }
    inDepth(p, porchChairs(p, q, [W * 0.17, W * 0.83], D + 0.07, 0.03, ['#ffffff', '#f4c542', '#ff9f8a', '#8fd0c4'][k & 3], who));
    if (front) { rails(); posts.forEach(post); }
    // The porch roof slopes out from under the eaves.
    const [c0, c1, c2, c3] = [spot(q, -0.004, D), spot(q, W + 0.004, D), spot(q, W + 0.004, D + out), spot(q, -0.004, D + out)];
    p.poly([...c0, h - 0.012, ...c1, h - 0.012, ...c2, 0.222, ...c3, 0.222], p.col(DOVE, q.east === (p.left === 's' || p.left === 'n') ? 0.92 : 1.12));
    if (front) p.poly([...c3, 0.222, ...c2, 0.222, ...c2, 0.205, ...c3, 0.205], p.col(PORCH, p.shadeOf(face)));
    for (const s of side as Side[]) if (p.visible(s)) { const far = s === 'e' || s === 's', [a, b] = far ? [c1, c2] : [c0, c3]; p.poly([...a, h - 0.012, ...b, 0.222, ...b, 0.205, ...a, h - 0.03], p.col(PORCH, p.shadeOf(s))); }
    if (staffLit(p) && live && !gone(p) && front) { const [a, b] = spot(q, W / 2, D + 0.05); glowAt(p, a, b, 0.19, 0.13, '#ffdf9a', 0.55); }
  });
  hip(m, x, y, h, w, d, 0.17, DOVE, 0.035);
  const [cx, cy] = spot(q, W * 0.8, D * 0.24);
  m.shade(x - 0.03, y - 0.03, w + 0.06, d + 0.06, h + 0.06); void cx; void cy;
  for (const [u, hex] of [[0.06, '#ff7f9f'], [0.13, '#ffffff'], [W - 0.13, '#ffd24a'], [W - 0.06, '#c58be8']] as const) { const [a, b] = spot(q, u, D + out + 0.036); shrub(m, a, b, 0.034, '#4c9645', hex); }
}

// The clubhouse: a white hall with a wide porch and a cupola.
function clubhouse(m: DistrictModel, who: Villager): void {
  const x = 0.66, y = 0.08, w = 0.68, d = 0.32, h = 0.32, { st, now } = who, live = !st.closed, on = (p: Painter) => live && staffLit(p) && now.scene !== 2;
  m.solid(x, y, 0, w, d, h, '#fdf6e6', { faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), n = s === 's' || s === 'n' ? 6 : 2;
    p.wall(s, pl, lo, hi, 0, 0.03, p.col('#cfc6ba', f));
    for (let k = 0; k < n; k++) { const a = lo + 0.03 + k * (hi - lo - 0.06) / n, b = a + (hi - lo - 0.06) / n - 0.022; p.wall(s, pl, a - 0.008, b + 0.008, 0.05, 0.262, p.col('#d9cfbd', f)); p.wall(s, pl, a, b, 0.058, 0.254, on(p) ? p.lit(k % 2 ? '#ffe2a0' : '#ffd98a') : live ? p.col('#8fb9cc', f) : p.col(VACANT, f)); p.wall(s, pl, a, b, 0.19, 0.198, p.col('#fdf6e6', f)); }
    p.wall(s, pl, lo, hi, 0.25, h, SHADE);
  }) });
  m.add(x - 0.02, y + d, 0, x + w + 0.02, y + d + 0.13, h - 0.01, (p) => {
    const x0 = x - 0.02, x1 = x + w + 0.02, y1 = y + d + 0.13, lw = Math.max(1.2, p.B * 0.02), post = () => { for (let k = 0; k < 7; k++) { const u = x0 + 0.02 + k * (w) / 6; p.line(u, y1 - 0.014, 0.03, u, y1 - 0.014, 0.25, p.col(PORCH), lw); } };
    p.box(x0, y + d, 0, w + 0.04, 0.13, 0.03, '#e2d8cb', { top: '#d8c7ae' });
    if (p.visible('n')) post();
    if (!st.closed && now.scene === 2 && !p.night) for (const u of [0.8, 1.2]) seated(p, u, y + d + 0.075, 0.03, 's', '#ffffff', { k: Math.round(u * 20), nap: true, glow: u < 1 ? '#39e0ff' : '#ff4fa3' });
    if (p.visible('s')) post();
    p.poly([x0, y + d, h - 0.012, x1, y + d, h - 0.012, x1, y1, 0.255, x0, y1, 0.255], p.col('#5fa596', 1.08));
    if (p.visible('s')) p.wall('s', y1, x0, x1, 0.236, 0.255, p.col(PORCH, p.shadeOf('s')));
    for (const [s, u] of [['e', x1], ['w', x0]] as const) if (p.visible(s)) p.poly([u, y + d, h - 0.012, u, y1, 0.255, u, y1, 0.236, u, y + d, h - 0.032], p.col(PORCH, p.shadeOf(s)));
  });
  m.add(x - 0.035, y - 0.035, h, x + w + 0.035, y + d + 0.035, 0.9, (p) => {
    const cx = x + w / 2, cy = y + d / 2;
    p.hipRoof(x, y, h, w, d, 0.19, '#5fa596', 0.035);
    p.box(cx - 0.058, cy - 0.058, 0.44, 0.116, 0.116, 0.17, '#fdf6e6', { faces: allSides((q: Painter, s: Side) => { const [pl, lo, hi] = span(s, cx - 0.058, cy - 0.058, 0.116, 0.116); q.wall(s, pl, lo + 0.022, hi - 0.022, 0.48, 0.58, on(q) ? q.lit('#ffe2a0') : q.col('#6f8fa3', q.shadeOf(s))); }) });
    p.hipRoof(cx - 0.058, cy - 0.058, 0.61, 0.116, 0.116, 0.11, '#5fa596', 0.018);
    // A golf pin on the cupola.
    const lw = Math.max(0.9, p.B * 0.011);
    p.line(cx, cy, 0.71, cx, cy, 0.89, p.col('#f7f3ea'), lw); p.poly([cx, cy, 0.89, cx + 0.095, cy, 0.852, cx, cy, 0.815], p.col('#e5383b'));
  });
  m.mark(x + w / 2 - 0.06, y + d / 2 - 0.06, 0.12, 0.12, 0.7);
}

const CARTS = ['#ff9d8a', '#7fd3bd', '#ffd561', '#86b8f2', '#d79be6', '#ffffff', '#a5dc7c', '#ff8fb8'];
const GLOWS = ['#ff4fa3', '#39e0ff', '#a45bff', '#8dff5a'];

// A golf cart along x, heading east or west, with its canopy in its own color: parked, out for a
// drive, or dressed for a night out with a lit skirt.
function buggy(m: DistrictModel, x: number, y: number, east: boolean, hue: string, o: { riders?: number; seed?: number; neon?: string; bright?: boolean; nap?: boolean } = {}): void {
  const e = east ? 1 : -1, slab = (u0: number, u1: number): [number, number] => [Math.min(x + e * u0, x + e * u1), Math.abs(u1 - u0)];
  m.add(x - 0.1, y - 0.055, 0, x + 0.1, y + 0.055, 0.2, (p) => {
    const lw = Math.max(0.7, p.B * 0.008), box = (u0: number, u1: number, v: number, z: number, h: number, hex: string, top?: string) => { const [a, w] = slab(u0, u1); p.box(a, y - v, z, w, v * 2, h, hex, top ? { top } : undefined); }, near: Side = p.visible('s') ? 's' : 'n', side = near === 's' ? y + 0.047 : y - 0.047;
    if (o.neon) glowAt(p, x, y, 0.01, 0.18, o.neon, o.bright ? 0.8 : 0.45);
    box(-0.095, 0.092, 0.045, 0.024, 0.034, hue);
    for (const u of [-0.062, 0.06]) { wallDisc(p, near, side, x + e * u, 0.024, 0.025, p.col('#2f3338'), 12); wallDisc(p, near, side + (near === 's' ? 0.001 : -0.001), x + e * u, 0.024, 0.012, p.col('#e4e7e9'), 10); }
    const things: [number, number, () => void][] = [[x + e * 0.075, y, () => box(0.052, 0.092, 0.045, 0.058, 0.032, hue)], [x - e * 0.03, y, () => { box(-0.05, 0.01, 0.042, 0.058, 0.02, '#fff6e6'); }], [x - e * 0.056, y, () => box(-0.06, -0.05, 0.042, 0.078, 0.038, '#fff6e6')],
      [x - e * 0.082, y, () => { for (const [v, hex] of [[-0.02, '#c2453f'], [0.02, '#2f6f9f']] as const) { p.cylinder(x - e * 0.08, y + v, 0.058, 0.115, 0.014, hex, true); p.line(x - e * 0.08, y + v, 0.11, x - e * 0.084, y + v, 0.142, p.col('#cfd4d8'), lw * 1.3); } }]];
    for (let k = 0; k < (o.riders ?? 0); k++) { const v = (o.riders ?? 0) > 1 ? (k ? 0.022 : -0.022) : 0; things.push([x - e * 0.018, y + v, () => folk(p, x - e * 0.018, y + v, 0.072, (o.seed ?? 1) * 7 + k * 4, { h: 0.145, seat: true, hat: '#ffffff', arms: o.nap ? undefined : 'hold' })]); }
    inDepth(p, things);
    for (const [u, v] of [[-0.088, -0.042], [-0.088, 0.042], [0.05, 0.042], [0.05, -0.042]]) p.line(x + e * u, y + v, 0.055, x + e * (u * 0.94), y + v, 0.165, p.col('#aab2b8'), lw);
    const [cx, cw] = slab(-0.1, 0.068);
    p.box(cx, y - 0.053, 0.165, cw, 0.106, 0.014, '#fffaf0', { top: hue });
    if (o.neon) { const c = p.lit(o.neon), y0 = near === 's' ? y + 0.047 : y - 0.047, [bx, bw] = slab(-0.095, 0.092), end = p.visible('e') ? bx + bw : bx; p.line(bx, y0, 0.03, bx + bw, y0, 0.03, c, lw * 2.2); p.line(end, y - 0.045, 0.03, end, y + 0.045, 0.03, c, lw * 2.2); p.line(cx, near === 's' ? y + 0.053 : y - 0.053, 0.168, cx + cw, near === 's' ? y + 0.053 : y - 0.053, 0.168, c, lw * 1.4); }
  });
  m.shade(x - 0.09, y - 0.045, 0.18, 0.09, 0.13);
}

// The golf carts: in their row beside the green, or, on club night, nose to tail along the curb with their lights on.
function cartRow(m: DistrictModel, { st, now }: Villager): void {
  if (st.closed) return;
  const row = () => { for (let k = 0; k < 7; k++) if (k !== 3 || now.scene > 0 || st.event) buggy(m, 1.83, 0.7 + k * 0.128, false, CARTS[k]); };
  if (now.scene !== 2) { row(); return; }
  during(m, false, row);
  during(m, true, () => { for (let k = 0; k < 8; k++) buggy(m, 0.14 + k * 0.245, 1.885, true, CARTS[k], { neon: GLOWS[k & 3], bright: blink(now.turn, 0.75, (k & 3) / 4) }); });
}

// Someone flat out on the grass with a hat over their face and last night's necklace still glowing.
function flatOut(m: DistrictModel, x: number, y: number, k: number, glow: string): void {
  m.add(x - 0.1, y - 0.04, 0, x + 0.1, y + 0.04, 0.06, (p) => {
    const lw = p.B * 0.03, z = 0.02, skin = p.col(['#f1c9a5', '#c68a5e', '#8d5a3b', '#e0ac82'][k & 3]), g = ctx(p);
    g.lineCap = 'round';
    for (const d of [-1, 1]) p.line(x - 0.085, y + d * 0.022, z, x - 0.02, y + d * 0.01, z, p.col('#f1ead8'), lw * 0.62);
    p.line(x + 0.03, y, z, x + 0.01, y + 0.045, z, skin, lw * 0.45); p.line(x + 0.03, y, z, x + 0.05, y - 0.045, z, skin, lw * 0.45);
    p.line(x - 0.01, y, z + 0.004, x + 0.038, y, z + 0.004, p.col('#ffffff'), lw * 1.15);
    p.line(x + 0.054, y - 0.014, z + 0.008, x + 0.054, y + 0.014, z + 0.008, p.lit(glow), lw * 0.3);
    g.lineCap = 'butt';
    p.disc(x + 0.074, y, z + 0.012, 0.02, skin); p.disc(x + 0.074, y, z + 0.024, 0.034, p.col('#ecd28e')); p.disc(x + 0.074, y, z + 0.034, 0.018, p.col('#d3ad63'));
  });
}

// Eight judges on lawn chairs along the front hedge. Every passing car gets a score, and one of them never agrees.
function judges(m: DistrictModel, turn: number): void {
  for (let k = 0; k < 8; k++) {
    const x = 0.17 + k * 0.237, y = 1.86, up = turn < 0.7, sour = k === 5;
    m.add(x - 0.07, y - 0.06, 0, x + 0.09, y + 0.05, 0.37, (p) => seated(p, x, y, 0.004 * Math.max(0, sway(turn, k)), 's', ['#5cc08a', '#ffffff', '#f6b73c', '#7db8f0'][k & 3], { k: k * 7 + 2, score: sour ? '#ee1d24' : '#12b84b', up, hat: ['#ffffff', '#f6dc93', '#e9e9ee', '#ffb3c4'][(k * 3) & 3] }));
  }
}

// A dance class: partners in two colors step round in a ring behind their teacher's lead. In one loop
// everyone moves up two places, so the ring closes on itself.
function danceRing(m: DistrictModel, cx: number, cy: number, r: number, turn: number, teacher: boolean): void {
  const n = 12;
  for (let k = 0; k < n; k++) {
    const a = (k + turn * 2) / n * TAU, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, pink = k % 2 === 0, lift = Math.round(turn * 4) % 2 === (pink ? 0 : 1);
    m.add(x - 0.022, y - 0.022, 0, x + 0.022, y + 0.022, 0.23, (p) => folk(p, x, y, lift ? 0.014 : 0, pink ? 12 : 9, { h: 0.19, shirt: pink ? '#ff7fb0' : '#2fb3ae', legs: pink ? '#ff7fb0' : '#2fb3ae', hat: '#ececf2', arms: lift ? 'up' : 'out' }));
  }
  if (teacher) person(m, cx, cy, 0, 4, { h: 0.21, shirt: '#ffd23f', legs: '#7a4fc0', arms: Math.round(turn * 4) % 2 ? 'wave' : 'up' });
}

function pastelVillage(m: DistrictModel, who: Villager): void {
  const { st, now } = who, { turn } = now, live = !st.closed;
  cottage(m, { x: 0.08, y: 0.08, east: false }, '#f9bfb6', '#3f8fa8', { ...who, k: 1 }); clubhouse(m, who); cottage(m, { x: 1.48, y: 0.08, east: false }, '#a9d8f0', '#e8705a', { ...who, k: 6 });
  cottage(m, { x: 0.07, y: 0.62, east: true }, '#b3e2c4', '#d9628a', { ...who, k: 11 }); cottage(m, { x: 0.07, y: 1.15, east: true }, '#fbe29a', '#5a7fc0', { ...who, k: 16 });
  for (const [x, w] of [[0.06, 0.86], [1.12, 0.84]]) hedge(m, x, 1.68, w, 0.065, 0.09);
  // Bulbs strung round the green, for bowls after supper.
  for (const [x0, y0, x1, y1] of [[0.61, 0.67, 1.63, 0.67], [0.61, 1.55, 1.63, 1.55], [0.61, 0.67, 0.61, 1.55], [1.63, 0.67, 1.63, 1.55]] as const) {
    const alongX = y0 === y1, t = 0.006;
    m.add(alongX ? x0 + t : x0 - t, alongX ? y0 - t : y0 + t, 0.15, alongX ? x1 - t : x1 + t, alongX ? y1 + t : y1 - t, 0.25, (p) => { const dark = st.closed || (now.scene === 2 && !!p.night), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; if (!dark) stringLights(p, [x0, y0, 0.25, mx, my, 0.25, x1, y1, 0.25], true); });
  }
  if (live) for (const [x, y] of [[0.61, 0.67], [1.12, 0.67], [1.63, 0.67], [0.61, 1.55], [1.12, 1.55], [1.63, 1.55], [0.61, 1.11], [1.63, 1.11]] as const) m.add(x - 0.005, y - 0.005, 0, x + 0.005, y + 0.005, 0.15, (p) => p.line(x, y, 0, x, y, 0.25, p.col('#fffaf0'), Math.max(0.8, p.B * 0.009)));
  if (!live) return;
  if (st.event) { const lesson = () => danceRing(m, 1.12, 1.08, 0.31, turn, true); if (now.scene === 2) during(m, false, lesson); else lesson(); return; }
  // The rink: bowls round the jack, and one more on its way.
  m.add(0.78, 0.86, 0, 1.0, 1.04, 0.05, (p) => {
    for (const [x, y, hex] of [[0.86, 0.94, '#2b2f3a'], [0.93, 0.9, '#a3262f'], [0.9, 1.0, '#a3262f'], [0.82, 1.0, '#2b2f3a'], [0.96, 0.98, '#2b2f3a']] as const) p.blob(x, y, 0.02, 0.022, hex);
    p.blob(0.885, 0.96, 0.014, 0.014, '#ffffff');
  });
  if (now.scene === 2) { sleepers(m, [[0.78, 0.8], [0.72, 1.16], [0.8, 1.42], [1.08, 1.44], [1.18, 0.79], [1.5, 0.86], [1.42, 1.42], [1.5, 1.14]], turn); during(m, false, () => { flatOut(m, 1.12, 1.06, 2, '#39e0ff'); flatOut(m, 1.24, 1.22, 1, '#8dff5a'); }); return; }
  if (now.scene === 1) return;
  const t = Math.min(1, turn / 0.75), bx = 1.3 - 0.27 * t, by = 1.24 - 0.17 * t;
  m.add(1.02, 1.05, 0, 1.31, 1.25, 0.05, (p) => p.blob(bx, by, 0.02, 0.022, '#a3262f'));
  person(m, 1.36, 1.29, 0, 33, { shirt: '#ffffff', legs: '#f1ead8', hat: '#f6dc93', arms: turn < 0.5 ? 'hold' : 'hips' });
  for (const [x, y, k, arms] of [[1.46, 1.18, 40, 'hips'], [1.44, 1.38, 47, undefined]] as const) person(m, x, y, 0, k, { shirt: '#ffffff', legs: '#f1ead8', hat: k === 40 ? '#ffffff' : '#ececf2', arms });
  if (st.busy) {
    const crowd = [[0.74, 0.76, 3], [0.84, 0.76, 8], [1.1, 0.8, 14], [1.2, 0.84, 19], [1.32, 0.78, 25], [1.48, 0.84, 31], [0.74, 1.2, 36], [0.8, 1.32, 43], [0.92, 1.24, 49], [1.0, 1.36, 55], [1.12, 1.4, 60], [1.2, 1.1, 66], [1.3, 1.0, 72], [1.5, 1.02, 78], [0.74, 1.42, 85], [1.24, 1.42, 91]] as const;
    for (const [x, y, k] of crowd) person(m, x, y + 0.004 * sway(turn, k), 0, k, { shirt: k % 3 ? '#ffffff' : ['#ffc3d0', '#bfe4ff', '#fff0a8'][k % 4 % 3], legs: '#f1ead8', hat: ['#f6dc93', '#ececf2', '#ffffff'][k % 3], arms: k % 5 === 1 ? 'wave' : k % 5 === 3 ? 'hips' : undefined });
  }
}

// The morning after: the porch recliners are all out in the sun, with somebody asleep under a blanket
// in each. At night the chairs are empty.
function sleepers(m: DistrictModel, spots: readonly (readonly [number, number])[], turn: number): void {
  spots.forEach(([x, y], k) => {
    const alongX = k % 3 !== 1, w = alongX ? 0.2 : 0.09, d = alongX ? 0.09 : 0.2, hex = ['#e5484d', '#2fa7a4', '#ffcb3d', '#8c6bd8', '#ff8a5c'][k % 5];
    m.add(x - w / 2, y - d / 2, 0, x + w / 2, y + d / 2, 0.12, (p) => {
      // `u` runs from the head of the chair to its foot.
      const at = (u: number, v: number, z: number): [number, number, number] => (alongX ? [x - 0.1 + u, y + v, z] : [x + v, y - 0.1 + u, z]), sheet = (u0: number, u1: number, v: number, z0: number, z1: number, fill: string) => p.poly([...at(u0, -v, z0), ...at(u1, -v, z1), ...at(u1, v, z1), ...at(u0, v, z0)], fill), lw = Math.max(0.8, p.B * 0.009);
      for (const u of [0.03, 0.17]) for (const v of [-0.036, 0.036]) p.line(...at(u, v, 0), ...at(u, v, 0.035), p.col('#e4e0d6'), lw);
      sheet(0.06, 0.195, 0.04, 0.035, 0.03, p.col('#ffffff')); sheet(0, 0.06, 0.04, 0.085, 0.035, p.col('#ffffff', 0.94));
      if (p.night) return;
      const breath = 0.003 * sway(turn, k), [hx, hy, hz] = at(0.026, 0, 0.085), skin = ['#f1c9a5', '#c68a5e', '#8d5a3b', '#e0ac82'][k & 3];
      sheet(0.05, 0.19, 0.036, 0.064 + breath, 0.046, p.col(hex)); for (const u of [0.085, 0.12, 0.155]) sheet(u, u + 0.012, 0.036, 0.061 + breath - (u - 0.05) * 0.12, 0.06 + breath - (u - 0.05) * 0.12, p.rgba('#ffffff', 0.7));
      p.disc(hx, hy, hz, 0.022, p.col(skin)); p.line(...at(0.046, -0.024, 0.07), ...at(0.046, 0.024, 0.07), p.lit(GLOWS[(k + 1) & 3]), lw * 1.7);
      p.disc(hx, hy, hz + 0.014, 0.038, p.col('#ecd28e')); p.disc(hx, hy, hz + 0.024, 0.02, p.col('#d3ad63'));
    });
  });
}

// ---- The adobe community

const ADOBE = ['#f3c695', '#edb583', '#f6d2a4', '#e9ac7e'], SKY = '#2fa7a4', TIMBER = '#8a5d3b';

function casita(m: DistrictModel, q: Plot, hue: string, who: Villager): void {
  const { st, now, k } = who, live = !st.closed, face: Side = q.east ? 'e' : 's', gone = (p: Painter) => now.scene === 2 && !!p.night, h = 0.26, D = 0.29, out = 0.12;
  const [x, y, w, d] = patch(q, 0, 0.3, 0, D), [wx, wy, ww, wd] = patch(q, 0.3, 0.46, 0.05, 0.27), [px, py, pw, pd] = patch(q, 0, 0.3, D, D + out), base = q.east ? q.y : q.x;
  const walls = (bx: number, by: number, bw: number, bd: number, top: number, i: number, front: readonly number[]) => allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, bx, by, bw, bd), f = p.shadeOf(s), on = live && !gone(p);
    p.wall(s, pl, lo, hi, 0, 0.035, p.col('#c98a5e', f));
    const us = s === face ? front.map((u) => base + u) : (hi - lo > 0.2 ? [lo + (hi - lo) * 0.5] : []);
    us.forEach((u, j) => {
      const door = s === face && i === 0 && j === 1, z0 = door ? 0.03 : 0.1, z1 = door ? 0.19 : 0.19, r = 0.034;
      p.wall(s, pl, u - r - 0.012, u + r + 0.012, z0 - (door ? 0 : 0.01), z1 + 0.012, p.col(SKY, f)); p.wall(s, pl, u - r, u + r, z0, z1, door ? p.col('#1f7f86', f) : live ? lamplight(p, k * 17 + i * 5 + j + 'nesw'.indexOf(s) * 3, on ? (st.busy ? 0.95 : 0.8) : 0, f) : p.col('#a89a86', f));
      if (!door) p.wall(s, pl, u - 0.003, u + 0.003, z0, z1, p.col(SKY, f)); else p.wall(s, pl, u - 0.016, u + 0.016, 0.12, 0.165, on && staffLit(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', f));
    });
    if (i === 1) for (let n = 0; n < Math.round((hi - lo) / 0.035); n++) wallDisc(p, s, pl, lo + 0.018 + n * 0.035, top - 0.045, 0.0085, p.col(TIMBER, f * 0.9), 8);
    else p.wall(s, pl, lo, hi, top - 0.05, top, SHADE);
  });
  m.solid(x, y, 0, w, d, h, hue, { faces: walls(x, y, w, d, h, 0, [0.065, 0.15, 0.235]) });
  m.solid(wx, wy, 0, ww, wd, 0.2, hue, { top: '#dcb184', faces: walls(wx, wy, ww, wd, 0.2, 1, [0.38]) });
  parapet(m, wx, wy, ww, wd, 0.2, 0.022, hue, '#fbe0ba', 0.018);
  tiled(m, x - 0.03, y - 0.03, x + w + 0.03, y + d + 0.03, h, 0.105, !q.east, q.east ? [y, y + d] : [x, x + w], hue);
  m.add(px, py, 0, px + pw, py + pd, h - 0.022, (p) => {
    const front = p.visible(face), lw = Math.max(1.2, p.B * 0.022), post = () => { for (const u of [0.014, 0.105, 0.195, 0.286]) { const [a, b] = spot(q, u, D + out - 0.014); p.line(a, b, 0.02, a, b, 0.195, p.col(TIMBER), lw); } };
    p.box(px, py, 0, pw, pd, 0.02, '#d98b62', { top: '#e7a27c' });
    if (!front) post();
    inDepth(p, porchChairs(p, q, [0.06, 0.24], D + 0.068, 0.02, ['#ffffff', '#f4c542', '#ff9f8a', '#7fcfc0'][k & 3], who));
    if (front) post();
    const [c0, c1, c2, c3] = [spot(q, -0.004, D), spot(q, 0.304, D), spot(q, 0.304, D + out), spot(q, -0.004, D + out)], zt = h - 0.024, zf = 0.2, tone = q.east ? (p.left === 's' ? 0.82 : 1) : p.left === 's' ? 1.04 : 0.9;
    p.poly([...c0, zt, ...c1, zt, ...c2, zf, ...c3, zf], p.col(TILE, tone));
    if (p.B >= 48) for (let i = 0; i < 8; i++) { const u = 0.018 + i * 0.038, a = spot(q, u, D), b = spot(q, u, D + out); p.line(...a, zt, ...b, zf, p.col('#b4532f', tone), Math.max(0.6, p.B * 0.008)); }
    if (front) p.poly([...c3, zf, ...c2, zf, ...c2, zf - 0.018, ...c3, zf - 0.018], p.col('#a94e2c', p.shadeOf(face)));
    if (front && live && staffLit(p) && !gone(p)) { const [a, b] = spot(q, 0.15, D + 0.05); glowAt(p, a, b, 0.17, 0.12, '#ffdf9a', 0.55); }
  });
}

function mission(m: DistrictModel, { st, now }: Villager): void {
  const x = 0.7, y = 0.06, w = 0.6, d = 0.35, h = 0.33, pale = '#fff0d4', live = !st.closed, on = (p: Painter) => live && staffLit(p) && now.scene !== 2;
  const arch = (p: Painter, s: Side, pl: number, u: number, r: number, z0: number, spring: number, fill: string) => { const v = [u - r, z0, u + r, z0]; for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; v.push(u + Math.cos(a) * r, spring + Math.sin(a) * r); } wallShape(p, s, pl, v, fill); };
  m.solid(x, y, 0, w, d, h, pale, { faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s);
    p.wall(s, pl, lo, hi, 0, 0.035, p.col('#c98a5e', f));
    for (const t of s === 's' ? [0.09, 0.91] : s === 'n' ? [0.15, 0.38, 0.62, 0.85] : [0.3, 0.7]) { const u = lo + (hi - lo) * t; arch(p, s, pl, u, 0.036, 0.08, 0.19, p.col(SKY, f)); arch(p, s, pl, u, 0.026, 0.09, 0.19, on(p) ? p.lit('#ffdc92') : live ? p.col('#7da7b8', f) : p.col(VACANT, f)); }
    p.wall(s, pl, lo, hi, h - 0.06, h, SHADE);
  }) });
  tiled(m, x - 0.03, y - 0.03, x + w + 0.03, y + d + 0.03, h, 0.13, true, [x, x + w], pale);
  // The front wall rises into a curved gable with a gold sun on it.
  m.add(0.79, y + d + 0.03, 0, 1.21, y + d + 0.085, 0.7, (p) => {
    const half = smooth([0, 0.665, 0.06, 0.65, 0.1, 0.6, 0.118, 0.535, 0.15, 0.51, 0.17, 0.46, 0.2, 0.43, 0.205, 0.38], 5), q = [0.795, 0, 1.205, 0], y0 = y + d + 0.032, y1 = y + d + 0.083;
    for (let k = half.length - 2; k >= 0; k -= 2) q.push(1 + half[k], half[k + 1]);
    for (let k = 2; k < half.length; k += 2) q.push(1 - half[k], half[k + 1]);
    plaque(p, q, y0, y1, pale, true, '#f0a077');
    for (const [s, pl] of [['s', y1], ['n', y0]] as const) if (p.visible(s)) {
      const f = p.shadeOf(s);
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, b = 0.14; wallShape(p, s, pl, [1 + Math.cos(a - b) * 0.046, 0.515 + Math.sin(a - b) * 0.05, 1 + Math.cos(a + b) * 0.046, 0.515 + Math.sin(a + b) * 0.05, 1 + Math.cos(a) * 0.078, 0.515 + Math.sin(a) * 0.084], p.col(k % 2 ? TILE : '#f0b429', f * 1.08)); }
      wallOval(p, s, pl, 1, 0.515, 0.04, 0.044, p.col('#ffcb3d', f * 1.08), 16);
      if (s === 's') { arch(p, s, pl, 1, 0.1, 0, 0.2, p.col(SKY, f)); arch(p, s, pl, 1, 0.082, 0, 0.2, on(p) ? p.lit('#ffd98a') : live ? p.col('#8fbccb', f) : p.col(VACANT, f)); for (const u of [-0.041, 0, 0.041]) p.line(1 + u, pl + 0.003, 0, 1 + u, pl + 0.003, 0.2 + Math.sqrt(0.082 * 0.082 - u * u), p.col(SKY, f), Math.max(0.8, p.B * 0.01)); p.wall(s, pl, 0.918, 1.082, 0.195, 0.206, p.col(SKY, f)); }
    }
  });
  m.mark(0.8, y + d + 0.03, 0.4, 0.05, 0.55);
}

// A saguaro: a ribbed column with its arms up.
function saguaro(m: DistrictModel, x: number, y: number, h: number, seed: number): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, h + 0.03, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0), H = h * p.zk, w = 0.048 * p.B, limb = (pts: readonly number[], lw: number, hex: string, dx = 0) => { g.strokeStyle = hex; g.lineWidth = lw; g.beginPath(); g.moveTo(X + pts[0] * w + dx, Y - pts[1] * H); for (let k = 2; k < pts.length; k += 2) g.lineTo(X + pts[k] * w + dx, Y - pts[k + 1] * H); g.stroke(); }, flip = seed % 2 ? 1 : -1;
    const limbs: [number[], number][] = [[[0, 0.02, 0, 0.97], 1], [[0, 0.36, 1.35 * flip, 0.4, 1.35 * flip, 0.74], 0.72], [[0, 0.5, -1.25 * flip, 0.54, -1.25 * flip, 0.84], 0.66]];
    g.lineCap = g.lineJoin = 'round';
    for (const [q, t] of limbs) limb(q, w * t, p.col('#3f8b56'));
    for (const [q, t] of limbs) { limb(q, w * t * 0.36, p.col('#62b073'), -w * t * 0.2); }
    g.lineCap = 'butt';
    g.fillStyle = p.col('#ff8fb8'); for (const [q] of limbs) { g.beginPath(); g.arc(X + q[q.length - 2] * w, Y - q[q.length - 1] * H - w * 0.42, w * 0.24, 0, TAU); g.fill(); }
  });
  m.softShadow(x, y, 0.045, h * 0.8);
}
function barrel(m: DistrictModel, x: number, y: number, r: number, bloom: string): void {
  m.add(x - r, y - r, 0, x + r, y + r, r * 1.6, (p) => { p.blob(x, y, r * 0.7, r, '#5aa36a'); p.disc(x, y, r * 1.5, r * 0.36, p.col(bloom)); });
}

// The pool: a kidney, blue by day and lit from below at night.
const KIDNEY = (() => { const q = [-1, -0.05, -0.8, -0.72, -0.25, -0.92, 0.4, -0.88, 0.92, -0.5, 1, 0.18, 0.72, 0.78, 0.3, 0.7, 0, 0.34, -0.32, 0.6, -0.76, 0.62]; return smooth([...q.slice(-2), ...q, ...q.slice(0, 4)], 5).slice(10, -10); })();
function kidney(p: Painter, cx: number, cy: number, rx: number, ry: number, grow: number, z: number, fill: string): void {
  const v: number[] = [];
  for (let k = 0; k < KIDNEY.length; k += 2) v.push(cx + KIDNEY[k] * (rx + grow), cy + KIDNEY[k + 1] * (ry + grow), z);
  p.poly(v, fill);
}

function adobeVillage(m: DistrictModel, who: Villager): void {
  const { st, now } = who, { turn } = now, live = !st.closed;
  casita(m, { x: 0.08, y: 0.08, east: false }, ADOBE[0], { ...who, k: 1 }); mission(m, who); casita(m, { x: 1.46, y: 0.08, east: false }, ADOBE[1], { ...who, k: 6 });
  casita(m, { x: 0.07, y: 0.62, east: true }, ADOBE[3], { ...who, k: 11 }); casita(m, { x: 0.07, y: 1.15, east: true }, ADOBE[2], { ...who, k: 16 });
  for (const [x, w] of [[0.06, 0.86], [1.12, 0.84]]) m.box(x, 1.68, 0, w, 0.065, 0.085, ADOBE[2], { top: TILE });
  // The fountain, in front of the clubhouse.
  const fx = 1.0, fy = 0.8;
  m.add(fx - 0.11, fy - 0.11, 0, fx + 0.11, fy + 0.11, 0.27, (p) => {
    const wet = p.night ? p.lit('#5fd3e6') : p.col('#7fd9e8'), g = ctx(p);
    p.cylinder(fx, fy, 0, 0.05, 0.11, '#f6e3c0', true); p.cylinder(fx, fy, 0.018, 0.034, 0.111, SKY, false); p.disc(fx, fy, 0.051, 0.092, wet);
    p.cylinder(fx, fy, 0.05, 0.13, 0.018, '#f6e3c0', false); p.cylinder(fx, fy, 0.125, 0.145, 0.052, '#f6e3c0', true); p.disc(fx, fy, 0.146, 0.042, wet); p.cylinder(fx, fy, 0.145, 0.19, 0.011, '#f6e3c0', true);
    if (!live) return;
    const X = p.X(fx, fy), Y = p.Y(fx, fy, 0.2), S = p.S; g.strokeStyle = p.night ? 'rgba(210,248,255,0.85)' : p.rgba('#ffffff', 0.92); g.lineWidth = Math.max(0.8, p.B * 0.01); g.beginPath();
    for (let k = 0; k < 6; k++) { const a = (k + turn) / 6 * TAU, r = 0.05 * S; g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * r * 0.8, Y - 0.055 * p.zk, X + Math.cos(a) * r, p.Y(fx, fy, 0.146) + Math.sin(a) * r * 0.5); }
    for (let k = 0; k < 6; k++) { const a = (k + 0.5 - turn) / 6 * TAU, r0 = 0.05 * S, r1 = 0.074 * S, y0 = p.Y(fx, fy, 0.14); g.moveTo(X + Math.cos(a) * r0, y0 + Math.sin(a) * r0 * 0.5); g.quadraticCurveTo(X + Math.cos(a) * r1 * 1.05, y0 + Math.sin(a) * r0 * 0.5 + 0.01 * p.zk, X + Math.cos(a) * r1, p.Y(fx, fy, 0.052) + Math.sin(a) * r1 * 0.5); }
    g.stroke();
  });
  for (const [x, y, h, s] of [[0.56, 0.6, 0.5, 1], [1.6, 0.66, 0.42, 2], [0.62, 1.58, 0.36, 4], [0.22, 1.645, 0.3, 3]] as const) saguaro(m, x, y, h, s);
  for (const [x, y, r, hex] of [[0.63, 0.66, 0.034, '#ffd23f'], [0.49, 0.57, 0.028, '#ff7fb0'], [1.52, 0.7, 0.03, '#ff7fb0'], [1.63, 1.45, 0.034, '#ffd23f'], [1.47, 1.57, 0.03, '#ff7fb0'], [0.7, 1.6, 0.03, '#ffd23f']] as const) barrel(m, x, y, r, hex);
  if (!live) return;
  if (st.event) { const lesson = () => danceRing(m, fx, fy, 0.27, turn, false); if (now.scene === 2) { during(m, false, lesson); return; } lesson(); }
  if (now.scene === 2) { sleepers(m, [[0.7, 0.68], [0.68, 0.98], [1.3, 0.62], [1.34, 0.98], [0.64, 1.3], [0.98, 1.56], [1.5, 1.1], [1.22, 1.56]], turn); during(m, false, () => { flatOut(m, 1.02, 1.02, 2, '#39e0ff'); flatOut(m, 1.46, 0.88, 1, '#8dff5a'); }); return; }
  // Loungers round the pool, and the water aerobics class in it.
  umbrella(m, 0.63, 1.3, 0.09, '#ff7f6a', true, false); lounger(m, 0.66, 1.16, true, '#ffd23f', 2); lounger(m, 0.64, 1.44, true, '#ff7fb0', now.scene === 1 ? 0 : 3); lounger(m, 1.02, 1.57, true, '#7fcfc0', now.scene === 1 ? 0 : 1); lounger(m, 1.24, 1.57, true, '#ffd23f', 0);
  if (now.scene === 1) return;
  const up = Math.round(turn * 4) % 2 === 0;
  for (const [x, y, k] of [[0.86, 1.22, 1], [0.98, 1.18, 6], [1.1, 1.16, 11], [1.22, 1.2, 16], [1.32, 1.28, 22], ...(st.busy ? [[0.92, 1.32, 27], [1.24, 1.34, 33], [1.36, 1.38, 38], [1.04, 1.28, 43], [1.16, 1.27, 47]] : [])]) m.add(x - 0.028, y - 0.028, 0.006, x + 0.028, y + 0.028, 0.11, (p) => {
    figure(p, x, y, 0.006, k, { swim: true, shirt: ['#ff5a8f', '#ffd23f', '#ffffff', '#ff8a3d'][k & 3] });
    const g = ctx(p), H = 0.2 * p.zk, X = p.X(x, y), Y = p.Y(x, y, 0.006); g.strokeStyle = p.col(['#f1c9a5', '#c68a5e', '#8d5a3b', '#e0ac82'][k & 3]); g.lineWidth = Math.max(0.9, H * 0.085); g.lineCap = 'round'; g.beginPath();
    for (const d of [-1, 1]) { g.moveTo(X + d * H * 0.12, Y); g.lineTo(X + d * H * (up ? 0.17 : 0.36), Y - H * (up ? 0.42 : 0.1)); } g.stroke(); g.lineCap = 'butt';
  });
  if (!st.event) person(m, 1.12, 1.02, 0, 52, { shirt: '#ff5a8f', legs: '#3f3a6b', arms: up ? 'up' : 'out', hat: '#ffd23f' });
  if (st.busy && !st.event) for (const [x, y, k] of [[0.8, 0.66, 3], [0.88, 0.62, 8], [1.16, 0.66, 14], [1.24, 0.72, 19], [0.76, 0.86, 25], [0.84, 1.0, 31], [1.24, 0.9, 36], [1.42, 0.86, 43], [1.5, 0.98, 49], [1.46, 1.2, 55], [0.72, 1.04, 60], [1.36, 1.56, 66], [0.86, 1.56, 72]] as const) person(m, x, y + 0.004 * sway(turn, k), 0, k, { hat: ['#f6dc93', '#ececf2', '#ffffff'][k % 3], arms: k % 5 === 1 ? 'wave' : k % 5 === 3 ? 'hips' : undefined });
}

function retirement(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const who: Villager = { st, now, k: 0 }, live = !st.closed;
  lot(m, v ? '#efd3a0' : C.lawn, (p) => {
    const walk = p.col(v ? '#f8e6c4' : '#f0dfcb');
    p.flat(0.55, 0.56, 0.004, 1.42, 1.05, walk); p.flat(1.66, 0.03, 0.004, 0.1, 0.6, walk); p.flat(0.03, 1.77, 0.004, 1.94, 0.2, p.col('#e4dccd')); p.flat(0.95, 1.6, 0.004, 0.14, 0.18, walk);
    if (p.B >= 56) lines(p, Array.from({ length: 15 }, (_, k) => [0.12 + k * 0.125, 1.77, 0.12 + k * 0.125, 1.97]).flat(), 0.0045, '#cfc5b3', 0.007);
    if (v) {
      // A tiled round for the fountain, and the pool in its coping.
      p.disc(1.0, 0.8, 0.0046, 0.24, p.col('#e29f77')); p.disc(1.0, 0.8, 0.0048, 0.19, p.col('#f3c9a4'));
      kidney(p, 1.12, 1.29, 0.36, 0.2, 0.035, 0.005, p.col('#ffffff')); kidney(p, 1.12, 1.29, 0.36, 0.2, 0.018, 0.0052, p.col(SKY));
      kidney(p, 1.12, 1.29, 0.36, 0.2, 0, 0.0054, p.night ? p.lit('#35b4d2') : p.col('#4cc6e0')); kidney(p, 1.13, 1.285, 0.27, 0.13, 0, 0.0056, p.night ? p.lit('#7fe4f2') : p.col('#7cdcec'));
      for (let k = 0; k < 14; k++) { const a = 0.84 + 0.56 * hash01(k, 1, 9), b = 1.17 + 0.17 * hash01(k, 2, 9) + 0.006 * sway(now.turn, k); p.line(a, b, 0.0058, a + 0.05, b - 0.014, 0.0058, p.night ? 'rgba(230,252,255,0.75)' : p.rgba('#ffffff', 0.8), Math.max(0.7, p.B * 0.007)); }
    } else {
      // The bowling green, mown in stripes inside its ditch.
      p.flat(0.62, 0.68, 0.0045, 1.0, 0.86, p.col('#fffaf0')); p.flat(0.635, 0.695, 0.005, 0.97, 0.83, p.col('#4f9f4c'));
      for (let k = 0; k < 8; k++) p.flat(0.655 + k * 0.11625, 0.715, 0.0055, 0.1165, 0.79, p.col(k % 2 ? '#79d566' : '#67c659'));
    }
    p.flat(1.7, 0.62, 0.0045, 0.26, 0.95, p.col('#c9c6c4')); lines(p, Array.from({ length: 8 }, (_, k) => [1.72, 0.636 + k * 0.128, 1.95, 0.636 + k * 0.128]).flat(), 0.005, '#ffffff', 0.009);
  });
  (v ? adobeVillage : pastelVillage)(m, who);
  cartRow(m, who);
  if (now.scene === 1 && live) judges(m, now.turn);
  lampPost(m, 0.58, 1.635, 0.34, false); lampPost(m, 1.65, 1.635, 0.34, false);
  if (live && now.scene === 0 && !st.event) {
    // A cart out for a drive, and a couple out for a walk.
    buggy(m, 0.72 + 0.008 * sway(now.turn, 1), 1.87, true, CARTS[3], { riders: 2, seed: 5 });
    if (!st.busy) { person(m, 1.3, 1.87, 0, 17, { hat: '#ececf2' }); person(m, 1.37, 1.87, 0, 24, { hat: '#f6dc93', arms: 'hold' }); }
  }
}

export const RETIREMENT = defineDistrict({
  key: 'retirement', name: 'Retirement Village', family: 'homes', size: 2, height: 0.95, variants: 2, frames: 4, beat: 0.5, scenes: 3,
  stages: ['Porch chairs, a stroll and a few bowls', 'Everyone out on the green', 'Porches bare, blinds down', 'A dance class in a ring'],
  front: 'The hedge, the gate and the curb face +y.',
  lit: 'staff',
  build: retirement,
});

// ---- Waterfront Homes -------------------------------------------------------------------------------

const CEDAR = '#c08250', CHALKY = '#fbf8f1', QUAY = 1.42, DECK = 0.05;

// A wall of glass in a frame: sky in it by day, and at night the room behind, with a lamp and whoever is home.
function glazing(p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number, cols: number, k: number, live: boolean, frame = '#3a434b'): void {
  const f = p.shadeOf(s), w = (hi - lo) / cols, on = live && staffLit(p), t = 0.006;
  p.wall(s, pl, lo - t, hi + t, z0 - t, z1 + t, p.col(frame, f));
  for (let c = 0; c < cols; c++) {
    const a = lo + c * w + t / 2, b = lo + (c + 1) * w - t / 2, r = hash01(k * 7 + c, 5, 11), mid = (a + b) / 2;
    if (!live) { p.wall(s, pl, a, b, z0, z1, p.col('#d6cfc2', f * 0.92)); continue; }
    p.wall(s, pl, a, b, z0, z1, on ? p.lit(['#ffdb8e', '#ffe6ac', '#ffd07a'][Math.floor(r * 3)]) : p.night ? p.col('#5f8296', 0.5) : p.col('#8cc4da', f * (0.96 + 0.14 * r)));
    if (p.B < 56) continue;
    if (on) {
      p.wall(s, pl, a, b, z0, z0 + 0.012, p.lit('#b98a52'));
      if (r < 0.3) { p.line(...onWall(s, pl, mid), z0 + 0.01, ...onWall(s, pl, mid), z0 + 0.075, p.lit('#8a6038'), Math.max(0.6, p.B * 0.005)); wallOval(p, s, pl, mid, z0 + 0.09, 0.016, 0.014, p.lit('#fff8e2')); } else if (r < 0.62) { p.wall(s, pl, mid - 0.016, mid + 0.016, z0 + 0.01, z0 + 0.075, p.lit('#7a4a34')); wallOval(p, s, pl, mid, z0 + 0.092, 0.013, 0.014, p.lit('#7a4a34')); } else if (r < 0.8) p.wall(s, pl, a + 0.012, b - 0.012, z0 + 0.012, z0 + 0.04, p.lit('#c4593f'));
    } else if (!p.night) {
      p.wall(s, pl, a, b, z0, z0 + (z1 - z0) * 0.3, p.rgba('#33566a', 0.28));
      wallShape(p, s, pl, [a + (b - a) * 0.18, z0, a + (b - a) * 0.42, z0, a + (b - a) * 0.86, z1, a + (b - a) * 0.62, z1], p.rgba('#ffffff', 0.26));
    }
  }
}
function planks(p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number, hex: string, upright = true): void {
  if (p.B < 64) return;
  const c = p.col(hex, p.shadeOf(s) * 0.86);
  if (upright) for (let u = lo + 0.022; u < hi - 0.004; u += 0.022) p.wall(s, pl, u, u + 0.0035, z0, z1, c); else for (let z = z0 + 0.024; z < z1; z += 0.024) p.wall(s, pl, lo, hi, z, z + 0.0035, c);
}
// A glass balustrade along x or y.
function glassRail(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, z: number, h = 0.062): void {
  const alongX = x1 - x0 > y1 - y0, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  m.add(x0, y0, z, x1, y1, z + h, (p) => { const a: [number, number] = alongX ? [x0, my] : [mx, y0], b: [number, number] = alongX ? [x1, my] : [mx, y1]; p.poly([...a, z, ...b, z, ...b, z + h, ...a, z + h], p.rgba('#cfeaf2', p.night ? 0.25 : 0.42)); p.line(...a, z + h, ...b, z + h, p.col('#8d99a1'), Math.max(0.8, p.B * 0.009)); });
}
function edgeRail(m: DistrictModel, x: number, y: number, w: number, d: number, z: number, sides = 'nesw'): void {
  const t = 0.008;
  if (sides.includes('n')) glassRail(m, x, y, x + w, y + t, z); if (sides.includes('s')) glassRail(m, x, y + d - t, x + w, y + d, z);
  if (sides.includes('w')) glassRail(m, x, y + t, x + t, y + d - t, z); if (sides.includes('e')) glassRail(m, x + w - t, y + t, x + w, y + d - t, z);
}

// White boxes, glass and cedar, stacked a little out of true.
function modernRow(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const live = !st.closed;
  const cube = (x: number, y: number, z: number, w: number, d: number, h: number, wood: boolean, k: number, o: { front?: readonly (readonly [number, number, number])[]; side?: number; top?: string } = {}) => {
    const hex = wood ? CEDAR : CHALKY;
    m.solid(x, y, z, w, d, h, hex, { top: o.top ?? '#d9d4ca', faces: allSides((p: Painter, s: Side) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s);
      if (wood) planks(p, s, pl, lo, hi, z, z + h, hex);
      if (s === 's') { for (const [a, b, n] of o.front ?? [[0.05, 0.95, 4]]) glazing(p, s, pl, lo + (hi - lo) * a, lo + (hi - lo) * b, z + 0.03, z + h - 0.045, n, k + n, live); }
      else if (s === 'n') { glazing(p, s, pl, lo + 0.06, lo + 0.17, z + 0.1, z + h - 0.07, 2, k + 9, live); if (z < 0.1) p.wall(s, pl, hi - 0.24, hi - 0.06, 0, 0.2, p.col('#8d99a1', f)); else glazing(p, s, pl, hi - 0.17, hi - 0.06, z + 0.1, z + h - 0.07, 2, k + 12, live); }
      else { const n = o.side ?? 2; for (let i = 0; i < n; i++) { const u = lo + (hi - lo) * (i + 0.5) / n; glazing(p, s, pl, u - 0.052, u + 0.052, z + 0.06, z + h - 0.06, 2, k + 20 + i, live); } }
      p.wall(s, pl, lo, hi, z + h - 0.02, z + h, p.col(wood ? '#d79a66' : '#ffffff', f)); if (z > 0) p.wall(s, pl, lo, hi, z, z + 0.012, p.col(wood ? '#8f5c36' : '#d9d2c4', f));
    }) });
  };
  // West: a white box over a cedar one, with a deck on top.
  cube(0.09, 0.26, 0, 0.51, 0.64, 0.28, true, 1, { front: [[0.06, 0.94, 5]] }); cube(0.07, 0.14, 0.28, 0.55, 0.8, 0.3, false, 5, { front: [[0.06, 0.94, 4]], side: 3 });
  edgeRail(m, 0.07, 0.14, 0.55, 0.8, 0.58); m.solid(0.1, 0.18, 0.58, 0.18, 0.15, 0.15, CEDAR, { top: '#d9d4ca', faces: { s: (p: Painter, s: Side) => p.wall(s, 0.33, 0.14, 0.23, 0.58, 0.7, p.col('#8cc4da', p.shadeOf(s))) } });
  // Middle: three stories stepping back, the tallest in the row.
  cube(0.71, 0.22, 0, 0.55, 0.66, 0.28, false, 11, { front: [[0.05, 0.62, 3], [0.68, 0.95, 1]] }); cube(0.71, 0.14, 0.28, 0.55, 0.6, 0.28, true, 15, { front: [[0.05, 0.95, 4]] }); cube(0.71, 0.14, 0.56, 0.33, 0.5, 0.3, false, 19, { front: [[0.08, 0.92, 2]] });
  edgeRail(m, 0.71, 0.74, 0.55, 0.14, 0.28, 'esw'); edgeRail(m, 1.04, 0.14, 0.22, 0.6, 0.56, 'nes'); glassRail(m, 0.71, 0.732, 1.04, 0.74, 0.56);
  // East: cedar over white, a pergola and a hot tub on the roof.
  cube(1.35, 0.28, 0, 0.56, 0.62, 0.28, false, 23, { front: [[0.05, 0.95, 5]], side: 2 }); cube(1.39, 0.14, 0.28, 0.54, 0.82, 0.3, true, 27, { front: [[0.06, 0.94, 4]], side: 3 });
  edgeRail(m, 1.39, 0.14, 0.54, 0.82, 0.58);
  m.add(1.45, 0.2, 0.58, 1.87, 0.5, 0.84, (p) => {
    const lw = Math.max(1, p.B * 0.016), wood = p.col('#a86c3f'), legs = ([[1.46, 0.21], [1.86, 0.21], [1.86, 0.49], [1.46, 0.49]] as const).map(([a, b]) => [a, b, () => p.line(a, b, 0.58, a, b, 0.8, wood, lw)] as const);
    inDepth(p, [...legs, [1.66, 0.35, () => { p.box(1.52, 0.3, 0.58, 0.28, 0.1, 0.045, '#f1ead8', { top: '#e2806a' }); p.box(1.52, 0.27, 0.58, 0.28, 0.03, 0.09, '#f1ead8'); }]]);
    for (let k = 0; k <= 8; k++) p.box(1.45 + k * 0.05, 0.2, 0.81, 0.014, 0.3, 0.018, '#c08250');
  });
  m.add(1.52, 0.6, 0.58, 1.74, 0.82, 0.68, (p) => { p.cylinder(1.63, 0.71, 0.58, 0.655, 0.1, CEDAR, true); p.disc(1.63, 0.71, 0.656, 0.083, p.night ? p.lit('#49c9e0') : p.col('#7fdcea')); if (live && p.night) glowAt(p, 1.63, 0.71, 0.66, 0.2, '#7fe4f2', 0.4); if (live) for (const [a, b, k] of [[1.6, 0.68, 4], [1.67, 0.73, 9]]) figure(p, a, b, 0.656 + 0.003 * sway(turn, k), k, { swim: true, shirt: k > 5 ? '#6b4423' : '#e9e9ee' }); });
  if (!live) return;
  umbrella(m, 0.46, 0.72, 0.11, '#ff7f5f', true, true, 0.58); lounger(m, 0.2, 0.62, false, '#ffd23f', 1, 0.58); lounger(m, 0.3, 0.62, false, '#5cc0d0', st.busy ? 2 : 0, 0.58);
  tub(m, 0.56, 0.2, 0.58, 0.036, '#6b7780'); tub(m, 1.22, 0.2, 0.56, 0.036, '#6b7780'); tub(m, 1.22, 0.68, 0.56, 0.036, '#6b7780'); lounger(m, 1.14, 0.42, false, '#ff7fa8', 3, 0.56);
}

// Shingles in courses, with white boards at the corners.
function shingled(p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number, hex: string, seed: number): void {
  const f = p.shadeOf(s);
  if (p.B >= 72) {
    for (let z = z0 + 0.026; z < z1; z += 0.026) p.wall(s, pl, lo, hi, z, z + 0.0045, p.col(hex, f * 0.86));
    for (let k = 0; k < (hi - lo) * 60; k++) { const u = lo + 0.02 + hash01(k, 1, seed) * (hi - lo - 0.06), z = z0 + Math.floor(hash01(k, 2, seed) * (z1 - z0) / 0.026) * 0.026; p.wall(s, pl, u, u + 0.018, z + 0.004, Math.min(z1, z + 0.026), p.col(hex, f * (hash01(k, 3, seed) < 0.5 ? 0.92 : 1.07))); }
  }
  for (const u of [lo, hi - 0.018]) p.wall(s, pl, u, u + 0.018, z0, z1, p.col('#ffffff', f));
  p.wall(s, pl, lo, hi, z1 - 0.018, z1, p.col('#ffffff', f));
}

const SHINGLE = ['#6f9fcb', '#fbf8f0', '#a5aeb6'] as const, SLATES = ['#56616f', '#434d59', '#76828f', '#3a434e'] as const, SHAKES = ['#8d7a66', '#6f5e4c', '#a8947d', '#66564a'] as const;

// Steep gables to the water in blue, white and gray shingle, with a roof walk, dormers and porches.
function gableRow(m: DistrictModel, st: Stage, { scene }: Showing): void {
  const live = !st.closed;
  const house = (x: number, y: number, w: number, d: number, h: number, hue: string, k: number, front: (p: Painter, pl: number, f: number) => void) => m.solid(x, y, 0, w, d, h, hue, { faces: allSides((p: Painter, s: Side) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), n = s === 'n' ? 3 : Math.round((hi - lo) / 0.24);
    shingled(p, s, pl, lo, hi, 0.03, h, hue, k + 'nesw'.indexOf(s)); p.wall(s, pl, lo, hi, 0, 0.03, p.col('#cfc8ba', f));
    if (s === 's') front(p, pl, f);
    else for (let r = 0; r < Math.round(h / 0.27); r++) for (let i = 0; i < n; i++) sash(p, s, pl, lo + (hi - lo) * (i + 0.5) / n, 0.08 + r * 0.26, k * 9 + r * 7 + i + 'nesw'.indexOf(s) * 23, { w: 0.085, h: 0.13, share: live ? (st.busy ? 1 : 0.75) : 0, trim: '#ffffff', head: 0.022, blind: !live, box: live && (i + r + k) % 3 === 0 ? '#ff8fb0' : undefined });
  }) });
  const peak = (z: number, rh: number, half: number, k: number): Pitch['gable'] => (p, s, pl, mid, f) => {
    // A window that fills the gable on the water side, and a small one behind.
    if (s === 's') { const q = (t: number, e: number) => [mid - half * t, z + 0.03, mid + half * t, z + 0.03, mid + half * t, z + 0.05 + rh * (0.72 - t) + e, mid, z + rh * 0.72 + e, mid - half * t, z + 0.05 + rh * (0.72 - t) + e]; wallShape(p, s, pl, q(0.5, 0.016), p.col('#ffffff', f)); wallShape(p, s, pl, q(0.43, 0), live ? (staffLit(p) ? p.lit('#ffdf98') : p.night ? p.col('#5f8296', 0.5) : p.col('#8cc4da', f * 1.04)) : p.col('#d6cfc2', f * 0.92)); for (const u of [-0.15, 0.15]) p.wall(s, pl, mid + half * u - 0.004, mid + half * u + 0.004, z + 0.03, z + rh * 0.6, p.col('#ffffff', f)); p.wall(s, pl, mid - half * 0.43, mid + half * 0.43, z + 0.03 + rh * 0.27, z + 0.038 + rh * 0.27, p.col('#ffffff', f)); }
    else { wallOval(p, s, pl, mid, z + rh * 0.36, 0.05, 0.056, p.col('#ffffff', f), 16); wallOval(p, s, pl, mid, z + rh * 0.36, 0.037, 0.043, live ? lamplight(p, k + 40, 0.7, f) : p.col('#d6cfc2', f * 0.92), 16); }
  };
  // West: blue, its gable to the water over a balcony.
  house(0.09, 0.2, 0.5, 0.68, 0.52, SHINGLE[0], 3, (p, pl, f) => { glazing(p, 's', pl, 0.13, 0.55, 0.07, 0.235, 5, 31, live, '#ffffff'); glazing(p, 's', pl, 0.2, 0.48, 0.29, 0.475, 4, 37, live, '#ffffff'); void f; });
  tiled(m, 0.055, 0.2, 0.625, 0.915, 0.52, 0.34, false, [0.2, 0.88], SHINGLE[0], -1, { hue: SLATES, courses: true, trim: '#ffffff', gable: peak(0.52, 0.34, 0.285, 1) });
  // Middle: white and broad, with dormers, and a walk along the ridge where someone can look out to sea.
  house(0.71, 0.16, 0.55, 0.68, 0.5, SHINGLE[1], 13, (p, pl, f) => { glazing(p, 's', pl, 0.75, 0.93, 0.07, 0.235, 2, 41, live, '#7f8c96'); glazing(p, 's', pl, 1.04, 1.22, 0.07, 0.235, 2, 45, live, '#7f8c96'); p.wall('s', pl, 0.945, 1.025, 0.02, 0.245, p.col('#d9d2c4', f)); p.wall('s', pl, 0.953, 1.017, 0.02, 0.235, p.col('#e2604a', f)); for (const u of [0.8, 0.985, 1.17]) sash(p, 's', pl, u, 0.31, Math.round(u * 40), { w: 0.095, h: 0.14, share: live ? 0.9 : 0, trim: '#dfe5e8', head: 0.02, blind: !live, box: live ? '#ff8fb0' : undefined }); });
  tiled(m, 0.675, 0.125, 1.295, 0.875, 0.5, 0.28, true, [0.71, 1.26], SHINGLE[1], -1, { hue: SLATES, courses: true, trim: '#ffffff', gable: (p, s, pl, mid, f) => { wallOval(p, s, pl, mid, 0.6, 0.05, 0.056, p.col('#dfe5e8', f), 16); wallOval(p, s, pl, mid, 0.6, 0.037, 0.043, live ? lamplight(p, 77, 0.7, f) : p.col('#d6cfc2', f * 0.92), 16); }, front: (p) => {
    if (!p.visible('s')) return;
    for (const x of [0.84, 1.13]) {
      const w = 0.075, y = 0.78, zb = 0.5 + 0.28 * (0.875 - y) / 0.375, z1 = zb + 0.1, zt = z1 + 0.085, back = (z: number) => 0.875 - 0.375 * (z - 0.5) / 0.28, o = 0.016, f = p.shadeOf('s');
      for (const e of p.visible('e') ? [-1, 1] : [1, -1]) {
        if (p.visible(e > 0 ? 'e' : 'w')) p.poly([x + e * w, y, zb, x + e * w, y, z1, x + e * w, back(z1), z1], p.col(SHINGLE[1], p.shadeOf(e > 0 ? 'e' : 'w')));
        p.poly([x + e * (w + o), y + o, z1 - 0.014, x + e * (w + o), back(z1), z1 - 0.014, x, back(zt), zt, x, y + o, zt], p.col(SLATES[0], p.visible(e > 0 ? 'e' : 'w') ? 0.8 : 1.02));
      }
      p.poly([x - w, y, zb, x + w, y, zb, x + w, y, z1, x, y, zt - 0.01, x - w, y, z1], p.col(SHINGLE[1], f)); p.wall('s', y, x - 0.048, x + 0.048, zb + 0.02, z1 + 0.012, p.col('#dfe5e8', f)); p.wall('s', y, x - 0.038, x + 0.038, zb + 0.028, z1 + 0.004, live ? lamplight(p, Math.round(x * 90), 0.85, f, '#8cc4da') : p.col('#d6cfc2', f * 0.92)); p.wall('s', y, x - 0.004, x + 0.004, zb + 0.028, z1 + 0.004, p.col('#dfe5e8', f));
    }
  } });
  m.box(0.85, 0.42, 0.795, 0.27, 0.16, 0.02, '#ffffff', { top: '#c9a67a' }); rail(m, 0.85, 0.42, 1.12, 0.432, 0.815, 0.055); rail(m, 0.85, 0.568, 1.12, 0.58, 0.815, 0.055); rail(m, 0.85, 0.432, 0.862, 0.568, 0.815, 0.055); rail(m, 1.108, 0.432, 1.12, 0.568, 0.815, 0.055);
  // East: gray, lower, with a deck on its side wing.
  house(1.36, 0.24, 0.4, 0.68, 0.46, SHINGLE[2], 23, (p, pl) => { glazing(p, 's', pl, 1.4, 1.72, 0.07, 0.235, 4, 51, live, '#ffffff'); glazing(p, 's', pl, 1.44, 1.68, 0.28, 0.42, 3, 57, live, '#ffffff'); });
  tiled(m, 1.325, 0.205, 1.795, 0.955, 0.46, 0.3, false, [0.24, 0.92], SHINGLE[2], -1, { hue: SHAKES, courses: true, trim: '#ffffff', gable: peak(0.46, 0.3, 0.235, 2) });
  house(1.76, 0.36, 0.17, 0.5, 0.29, SHINGLE[2], 29, (p, pl) => glazing(p, 's', pl, 1.785, 1.905, 0.07, 0.22, 2, 61, live, '#ffffff'));
  rail(m, 1.797, 0.848, 1.93, 0.86, 0.29, 0.055); rail(m, 1.918, 0.372, 1.93, 0.848, 0.29, 0.055); rail(m, 1.797, 0.36, 1.93, 0.372, 0.29, 0.055);
  m.box(0.285, 0.12, 0, 0.11, 0.08, 1.0, '#bd6248', { top: '#4a3d3a', faces: allSides((p: Painter, s: Side) => { const [pl, lo, hi] = span(s, 0.285, 0.12, 0.11, 0.08); p.wall(s, pl, lo, hi, 0.93, 1.0, p.col('#e2c3a6', p.shadeOf(s))); bricks(p, s, pl, lo, hi, 0.02, 0.92, '#bd6248', 14, 4); }) });
  if (live) { tub(m, 1.86, 0.43, 0.29, 0.034, '#f1e8d4', '#ff7fa8'); lounger(m, 1.86, 0.68, false, '#ffd23f', st.busy ? 2 : 0, 0.29); if (scene !== 3) person(m, 0.985, 0.5, 0.815, 36, { hat: '#ffffff', arms: 'wave' }); }
}

// The quay: a timber deck along the water and the private dock at its east end.
const BERTH = 1.82;
function quay(m: DistrictModel, v: number, st: Stage, { turn, scene }: Showing): void {
  const live = !st.closed, wood = v ? '#c9bca8' : '#cfa679';
  m.add(0.04, 0.97, 0, 1.96, QUAY, DECK, (p) => {
    p.box(0.04, 0.97, 0, 1.92, QUAY - 0.97, DECK, '#9a7048', { top: wood, faces: { s: (q: Painter, s: Side) => { for (let k = 0; k < 14; k++) q.wall(s, QUAY, 0.08 + k * 0.142, 0.1 + k * 0.142, 0, DECK, q.col('#5f4430', q.shadeOf(s))); q.wall(s, QUAY, 0.04, 1.96, DECK - 0.018, DECK, q.col('#b98b5e', q.shadeOf(s))); } } });
    for (let k = 1; k < 10; k++) p.line(0.04, 0.97 + k * 0.045, DECK + 0.001, 1.96, 0.97 + k * 0.045, DECK + 0.001, p.col(v ? '#a89a85' : '#a67d52', 1), Math.max(0.6, p.B * 0.0055));
  });
  m.add(BERTH, QUAY, 0, BERTH + 0.13, 1.92, 0.13, (p) => {
    const posts = [[BERTH + 0.008, 1.58], [BERTH + 0.122, 1.58], [BERTH + 0.008, 1.75], [BERTH + 0.122, 1.75], [BERTH + 0.008, 1.91], [BERTH + 0.122, 1.91]] as const, post = ([a, b]: readonly [number, number]) => { p.line(a, b, 0, a, b, 0.105, p.col('#6f5138'), Math.max(1.2, p.B * 0.022)); p.disc(a, b, 0.106, 0.013, p.col('#efe7d6')); }, back = posts.filter(([a]) => (p.visible('e') ? a < BERTH + 0.06 : a > BERTH + 0.06));
    back.forEach(post);
    p.box(BERTH, QUAY, 0.026, 0.13, 0.5, 0.024, '#a67d52', { top: wood });
    for (let k = 1; k < 11; k++) p.line(BERTH, QUAY + k * 0.045, DECK + 0.001, BERTH + 0.13, QUAY + k * 0.045, DECK + 0.001, p.col(v ? '#a89a85' : '#a67d52'), Math.max(0.6, p.B * 0.0055));
    posts.filter((q) => !back.includes(q)).forEach(post);
  });
  // Low chairs round a fire, a table, and grasses in pots.
  const fire = (x: number, y: number) => m.add(x - 0.05, y - 0.05, DECK, x + 0.05, y + 0.05, DECK + 0.13, (p) => {
    p.cylinder(x, y, DECK, DECK + 0.035, 0.046, '#77706a', true); p.disc(x, y, DECK + 0.036, 0.034, p.col('#3a3532'));
    if (!live || !p.night) return;
    glowAt(p, x, y, DECK + 0.06, 0.2, '#ff9a3d', 0.7);
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, DECK + 0.036), h = 0.07 * p.zk * (blink(turn, 0.5) ? 1.15 : 0.9), w = 0.022 * p.B; for (const [c, q] of [['#ff8a2b', 1], ['#ffd76a', 0.55]] as const) { g.fillStyle = p.lit(c); g.beginPath(); g.moveTo(X - w * q, Y); g.quadraticCurveTo(X - w * q, Y - h * q * 0.6, X + w * 0.2 * (blink(turn, 0.5) ? 1 : -1), Y - h * q); g.quadraticCurveTo(X + w * q, Y - h * q * 0.5, X + w * q, Y); g.closePath(); g.fill(); }
  });
  fire(0.42, 1.19);
  const chairs = [[0.3, 1.19, 'e', '#ff7f5f', 3], [0.42, 1.09, 's', '#ffffff', 8], [0.54, 1.19, 'w', '#5cc0d0', 14]] as const;
  if (live) for (const [x, y, side, hex, k] of chairs) m.add(x - 0.05, y - 0.05, DECK, x + 0.05, y + 0.05, DECK + 0.2, (p) => seated(p, x, y, DECK, side, hex, { k, empty: (!st.busy && k !== 8) || scene === 3 }));
  for (const [x, y] of [[0.09, 1.02], [0.66, 1.02], [1.3, 1.02], [1.9, 1.02]] as const) m.add(x - 0.035, y - 0.035, DECK, x + 0.035, y + 0.035, DECK + 0.2, (p) => {
    p.box(x - 0.024, y - 0.024, DECK, 0.048, 0.048, 0.05, v ? '#ffffff' : '#5d6870', { top: '#5d4a38' });
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, DECK + 0.05); g.lineCap = 'round'; g.lineWidth = Math.max(0.8, p.B * 0.009); for (let k = 0; k < 11; k++) { const a = (k / 10 - 0.5) * 1.7, len = (0.1 + 0.04 * hash01(k, 1, 4)) * p.zk; g.strokeStyle = p.col(['#7fae4f', '#a8c46a', '#5f9444'][k % 3]); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.sin(a) * len * 0.35, Y - len * 0.8, X + Math.sin(a) * len * 0.95 + 0.003 * p.B * sway(turn, k), Y - len * Math.cos(a) * 0.95); g.stroke(); } g.lineCap = 'butt';
  });
  if (live) for (const [k, hex] of ['#ffcb3d', '#ff7f5f', '#36b3b0'].entries()) m.add(0.72 + k * 0.05, 0.975, DECK, 0.75 + k * 0.05, 0.99, DECK + 0.24, (p) => { const x = 0.735 + k * 0.05; wallOval(p, p.visible('s') ? 's' : 'n', 0.982, x, DECK + 0.12, 0.022, 0.12, p.col(hex), 16); p.line(x, 0.985, DECK + 0.02, x, 0.985, DECK + 0.22, p.col('#ffffff'), Math.max(0.7, p.B * 0.008)); });
  if (!live) return;
  if (scene === 3) return;
  // Supper is on: a table, a cook at the grill, and a child with a line in the water.
  m.add(1.0, 1.08, DECK, 1.3, 1.24, DECK + 0.2, (p) => inDepth(p, [[1.15, 1.16, () => { p.box(1.05, 1.125, DECK, 0.2, 0.07, 0.07, '#efe7d6', { top: '#ffffff' }); for (let k = 0; k < 4; k++) p.disc(1.08 + k * 0.047, 1.16, DECK + 0.072, 0.014, p.col(['#e5484d', '#f4c542', '#5aa64a'][k % 3])); }], ...[[1.08, 1.1, 5], [1.2, 1.1, 12], [1.1, 1.22, 19], [1.22, 1.22, 27]].filter((_, k) => st.busy || k % 3 === 0).map(([a, b, k]) => [a, b, () => folk(p, a, b, DECK + 0.03, k, { seat: true, h: 0.18 })] as const)]));
  m.add(1.47, 1.02, DECK, 1.57, 1.09, DECK + 0.13, (p) => { p.box(1.48, 1.035, DECK, 0.08, 0.045, 0.07, '#3b4046', { top: '#ff8a4a' }); p.box(1.48, 1.03, DECK + 0.07, 0.08, 0.012, 0.045, '#4d545b'); });
  person(m, 1.52, 1.14, DECK, 44, { apron: '#ffffff', arms: 'hold', hat: '#ffffff' });
  m.add(0.16, 1.34, DECK, 0.24, 1.42, DECK + 0.2, (p) => { folk(p, 0.2, 1.39, DECK, 9, { seat: true, h: 0.15, shirt: '#ffcb3d', hat: '#e5484d', arms: 'hold' }); p.line(0.2, 1.4, DECK + 0.07, 0.22, 1.58, DECK + 0.17, p.col('#8a5d3b'), Math.max(0.8, p.B * 0.007)); p.line(0.22, 1.58, DECK + 0.17, 0.22, 1.6, 0.01, p.rgba('#ffffff', 0.8), Math.max(0.5, p.B * 0.003)); });
  m.add(0.19, 1.58, 0, 0.25, 1.63, 0.04, (p) => { const z = 0.012 + 0.007 * sway(turn, 5); p.disc(0.22, 1.605, 0.004, 0.026, p.rgba('#ffffff', p.night ? 0.2 : 0.45)); p.blob(0.22, 1.605, z, 0.013, '#e5484d'); });
  if (st.busy) for (const [x, y, k] of [[0.62, 1.3, 23], [0.7, 1.28, 30], [0.86, 1.12, 37], [1.36, 1.3, 45], [1.44, 1.34, 51], [1.66, 1.16, 58], [0.78, 1.36, 64]] as const) person(m, x, y, DECK, k, { arms: k % 3 === 0 ? 'wave' : k % 3 === 1 ? 'hips' : undefined });
}

// A yacht far too big for the dock, longer than the houses are wide: a navy hull, three white decks,
// a pool aft, a helicopter forward, and the old rowing skiff hung on its side.
const YACHT = { x: 0.045, y: 1.71, bow: 1.8 };
function megayacht(m: DistrictModel, turn: number, live: boolean, party: boolean): void {
  const { x: xs, y: yc, bow } = YACHT;
  m.add(xs, yc - 0.17, 0, bow, yc + 0.17, 0.98, (p) => {
    const lift = 0.006 + 0.005 * sway(turn, 1), on = live && staffLit(p), g = ctx(p), H = 0.17 + lift;
    const ring = (q: readonly (readonly [number, number])[], z: number) => q.map(([u, w]) => [u, yc + w, z] as const);
    const skin = (a: readonly (readonly [number, number, number])[], b: readonly (readonly [number, number, number])[], hex: string, mul = 1) => a.forEach((q, k) => { const r = a[(k + 1) % a.length], f = faceShade(p, r[1] - q[1], q[0] - r[0]); if (f !== null) p.poly([...q, ...r, ...b[(k + 1) % b.length], ...b[k]], p.col(hex, f * mul)); });
    const top = [[xs, -0.15], [1.22, -0.165], [1.52, -0.115], [1.7, -0.05], [bow, 0], [1.7, 0.05], [1.52, 0.115], [1.22, 0.165], [xs, 0.15]] as const, low = [[xs + 0.03, -0.125], [1.16, -0.13], [1.4, -0.08], [1.54, -0.03], [1.61, 0], [1.54, 0.03], [1.4, 0.08], [1.16, 0.13], [xs + 0.03, 0.125]] as const;
    const at = (t: number) => low.map(([u, w], k) => [u + (top[k][0] - u) * t, yc + w + (top[k][1] - w) * t, lift + (H - lift) * t] as const);
    if (live && p.night) for (let k = 0; k < 7; k++) glowAt(p, 0.2 + k * 0.23, yc + (p.visible('s') ? 0.17 : -0.17), 0.004, 0.15, '#3fe0ff', 0.6);
    skin(at(0), at(0.16), '#c23b36'); skin(at(0.16), at(0.8), '#27406f'); skin(at(0.8), at(1), '#ffffff');
    // Portholes along the hull.
    for (const e of [1, -1]) if (p.visible(e > 0 ? 's' : 'n')) for (let k = 0; k < 12; k++) wallDisc(p, e > 0 ? 's' : 'n', yc + e * (0.143 + k * 0.0006), 0.16 + k * 0.092, lift + 0.098, 0.014, on ? p.lit('#ffe6a8') : p.col('#a9c6d8'), 9);
    p.poly(ring(top, H).flat(), p.col('#dcb27a')); p.poly(top.map(([u, w]) => [u + (u > 1.2 ? -0.03 : 0.02), yc + w * 0.86, H + 0.001]).flat(), p.col('#e9c793'));
    // One deck: rounded forward, a band of glass, and a roof that carries on aft.
    const tier = (x0: number, x1: number, w: number, z: number, h: number, aft: number) => {
      const q = [[x0, -w], [x1 - 0.16, -w], [x1 - 0.045, -w * 0.62], [x1, 0], [x1 - 0.045, w * 0.62], [x1 - 0.16, w], [x0, w]] as const, a = ring(q, z), b = ring(q, z + h), mid = (t: number) => a.map((c, k) => [c[0] + (b[k][0] - c[0]) * t, c[1], c[2] + (b[k][2] - c[2]) * t] as const);
      skin(a, b, '#ffffff'); a.forEach((c, k) => { const r = a[(k + 1) % a.length], f = faceShade(p, r[1] - c[1], c[0] - r[0]); if (f === null) return; const lo = mid(0.26), hi = mid(0.8), n = Math.max(1, Math.round(Math.hypot(r[0] - c[0], r[1] - c[1]) / 0.07)); for (let i = 0; i < n; i++) { const s0 = (i + 0.06) / n, s1 = (i + 0.94) / n, L = (v0: readonly number[], v1: readonly number[], s: number): [number, number, number] => [v0[0] + (v1[0] - v0[0]) * s, v0[1] + (v1[1] - v0[1]) * s, v0[2]], j = (k + 1) % a.length; p.poly([...L(lo[k], lo[j], s0), ...L(lo[k], lo[j], s1), ...L(hi[k], hi[j], s1), ...L(hi[k], hi[j], s0)], on ? p.lit(['#ffdb8e', '#ffe9b4', '#ffd07a'][(i * 5 + k) % 3]) : p.col('#33506b', f * 1.1)); } });
      const roof = [[x0 - aft, -w - 0.008], [x1 - 0.16, -w - 0.008], [x1 - 0.035, -w * 0.64], [x1 + 0.01, 0], [x1 - 0.035, w * 0.64], [x1 - 0.16, w + 0.008], [x0 - aft, w + 0.008]] as const;
      skin(ring(roof, z + h), ring(roof, z + h + 0.014), '#ffffff', 1.03); p.poly(ring(roof, z + h + 0.014).flat(), p.col('#f3eee3'));
      if (aft > 0.05) p.poly([x0 - aft + 0.012, yc - w * 0.86, z + h + 0.015, x0 - 0.01, yc - w * 0.86, z + h + 0.015, x0 - 0.01, yc + w * 0.86, z + h + 0.015, x0 - aft + 0.012, yc + w * 0.86, z + h + 0.015], p.col('#e9c793'));
    };
    const crew = (x: number, w: number, z: number, k: number, o: Folk = {}) => [x, yc + w, () => folk(p, x, yc + w, z + lift, k, { h: 0.15, ...o })] as const;
    const aft = () => {
      p.cylinder(0.24, yc, H, H + 0.03, 0.075, '#ffffff', true); p.disc(0.24, yc, H + 0.031, 0.062, p.night && live ? p.lit('#49d3ea') : p.col('#7fdcea'));
      if (live) inDepth(p, [[0.22, yc - 0.02, () => figure(p, 0.22, yc - 0.02, H + 0.031, 3, { swim: true, shirt: '#ff5a8f' })], [0.27, yc + 0.02, () => figure(p, 0.27, yc + 0.02, H + 0.031, 8, { swim: true, shirt: '#ffd23f' })], crew(0.12, 0.09, 0.17, 21, { arms: 'wave' }), crew(0.36, -0.1, 0.17, 27)]);
      for (const e of [-1, 1]) { p.line(xs + 0.01, yc + e * 0.145, H + 0.04, 0.42, yc + e * 0.15, H + 0.04, p.col('#c9d2d8'), Math.max(0.6, p.B * 0.006)); }
    };
    const mid = () => {
      tier(0.42, 1.24, 0.13, H, 0.11, 0.04); tier(0.56, 1.1, 0.112, H + 0.124, 0.1, 0.16);
      if (live) inDepth(p, [crew(0.45, -0.05, 0.294, 33, { arms: party ? 'up' : 'hips' }), crew(0.5, 0.06, 0.294, 38, { arms: 'wave' }), crew(0.43, 0.04, 0.294, 47)]);
      tier(0.68, 0.98, 0.09, H + 0.238, 0.085, 0.13);
      const z = H + 0.337; p.box(0.7, yc - 0.075, z, 0.025, 0.15, 0.05, '#ffffff'); p.box(0.69, yc - 0.082, z + 0.05, 0.05, 0.164, 0.012, '#ffffff');
      p.dome(0.79, yc - 0.045, z, 0.03, '#ffffff'); p.dome(0.79, yc + 0.045, z, 0.03, '#ffffff');
      p.line(0.715, yc, z + 0.06, 0.715, yc, z + 0.27, p.col('#dfe5e8'), Math.max(1, p.B * 0.012)); for (const [q, w] of [[0.13, 0.05], [0.19, 0.035]]) p.line(0.715, yc - w, z + q, 0.715, yc + w, z + q, p.col('#dfe5e8'), Math.max(0.8, p.B * 0.008));
      if (p.night) { glowAt(p, 0.715, yc, z + 0.27, 0.09, '#ffffff', 0.6); p.disc(0.715, yc, z + 0.27, 0.012, p.lit('#ffffff')); }
      p.poly([0.715, yc, z + 0.25, 0.63, yc, z + 0.235 + 0.008 * sway(turn, 4), 0.63, yc, z + 0.185 + 0.008 * sway(turn, 4), 0.715, yc, z + 0.2], p.col('#e5383b'));
    };
    const fore = () => {
      // The helicopter, on its pad.
      p.disc(1.44, yc, H + 0.002, 0.13, p.col('#5d7384')); p.disc(1.44, yc, H + 0.003, 0.112, p.col('#ffffff')); p.disc(1.44, yc, H + 0.004, 0.098, p.col('#5d7384'));
      const z = H + 0.03; for (const e of [-1, 1]) p.line(1.37, yc + e * 0.035, H + 0.006, 1.52, yc + e * 0.035, H + 0.006, p.col('#2f3a45'), Math.max(0.8, p.B * 0.009));
      p.poly([1.4, yc, z + 0.05, 1.27, yc, z + 0.062, 1.27, yc, z + 0.046, 1.4, yc, z + 0.022], p.col('#e5383b')); p.poly([1.285, yc, z + 0.05, 1.255, yc, z + 0.105, 1.275, yc, z + 0.105, 1.305, yc, z + 0.05], p.col('#e5383b'));
      const X = p.X(1.455, yc), Y = p.Y(1.455, yc, z + 0.036), flip = p.X(1.6, yc) > X ? 1 : -1; g.fillStyle = p.col('#f04a4c'); g.beginPath(); g.ellipse(X, Y, 0.052 * p.B, 0.03 * p.B, flip * 0.42, 0, TAU); g.fill(); g.fillStyle = p.col('#bfe2ee'); g.beginPath(); g.ellipse(X + flip * 0.023 * p.B, Y + 0.004 * p.B, 0.025 * p.B, 0.02 * p.B, flip * 0.42, 0, TAU); g.fill();
      p.line(1.45, yc, z + 0.07, 1.45, yc, z + 0.092, p.col('#2f3a45'), Math.max(1, p.B * 0.012)); const a = 0.5; for (const e of [0, Math.PI / 2]) p.line(1.45 - Math.cos(a + e) * 0.12, yc - Math.sin(a + e) * 0.12, z + 0.093, 1.45 + Math.cos(a + e) * 0.12, yc + Math.sin(a + e) * 0.12, z + 0.093, p.col('#2f3a45'), Math.max(0.9, p.B * 0.01));
      for (const e of [-1, 1]) p.strokePoly([1.28, yc + e * 0.15, H + 0.035, 1.52, yc + e * 0.108, H + 0.035, 1.7, yc + e * 0.045, H + 0.035, bow - 0.02, yc, H + 0.035], p.col('#c9d2d8'), Math.max(0.6, p.B * 0.006), false);
    };
    inDepth(p, [[0.24, yc, aft], [0.84, yc, mid], [1.5, yc, fore]]);
    // The skiff, small again, on its davits.
    const e = p.visible('s') ? 1 : -1, y = yc + e * 0.165, hull = [0.5, y, H + 0.03, 0.72, y, H + 0.03, 0.69, y, H - 0.012, 0.53, y, H - 0.012]; p.poly(hull, p.col('#e2574c')); p.line(0.49, y, H + 0.03, 0.73, y, H + 0.03, p.col('#f1dcb4'), Math.max(1, p.B * 0.012)); for (const u of [0.54, 0.68]) p.line(u, y, H + 0.03, u, y, H + 0.08, p.col('#dfe5e8'), Math.max(0.7, p.B * 0.007));
    if (live) stringLights(p, [bow - 0.03, yc, H + 0.05, 0.98, yc, H + 0.43, 0.715, yc, H + 0.58, 0.42, yc, H + 0.36, xs + 0.02, yc, H + 0.07], true);
  });
  m.shade(xs + 0.1, yc - 0.13, 1.3, 0.26, 0.4);
}

// A neighbor up a stepladder with a spyglass, trying to see round it.
function peeper(m: DistrictModel, x: number, y: number, z: number, k: number, turn: number): void {
  m.add(x - 0.05, y - 0.04, z, x + 0.05, y + 0.06, z + 0.36, (p) => {
    const h = 0.125, lw = Math.max(0.9, p.B * 0.01), c = p.col('#e2a13c'), sag = 0.006 * sway(turn, k);
    for (const e of [-0.03, 0.03]) { p.line(x + e, y - 0.032, z, x + e * 0.7, y, z + h, c, lw); p.line(x + e, y + 0.032, z, x + e * 0.7, y, z + h, c, lw); }
    for (const t of [0.3, 0.6]) p.line(x - 0.028, y + 0.032 * (1 - t), z + h * t, x + 0.028, y + 0.032 * (1 - t), z + h * t, c, lw);
    folk(p, x + sag, y, z + h, k, { h: 0.19 });
    const g = ctx(p), X = p.X(x + sag, y), Y = p.Y(x + sag, y, z + h) - 0.19 * p.zk * 0.88, d = p.X(x, y + 1) > p.X(x, y) ? 1 : -1; g.strokeStyle = p.col('#2f3338'); g.lineWidth = Math.max(1.2, p.B * 0.016); g.beginPath(); g.moveTo(X + d * 0.01 * p.B, Y); g.lineTo(X + d * 0.062 * p.B, Y - 0.008 * p.B); g.stroke(); g.strokeStyle = p.col('#e2b04a'); g.lineWidth = Math.max(1.6, p.B * 0.022); g.beginPath(); g.moveTo(X + d * 0.056 * p.B, Y - 0.0075 * p.B); g.lineTo(X + d * 0.068 * p.B, Y - 0.009 * p.B); g.stroke();
  });
}

// Whoever is at the dock: a skiff, a sailboat, a cruiser, or that.
function fleet(m: DistrictModel, st: Stage, { turn, scene }: Showing): void {
  const live = !st.closed, owner = (x: number, y: number, z: number) => person(m, x, y, z, 71, { shirt: '#23406e', legs: '#ffffff', hat: '#ffffff', arms: 'hips' });
  if (scene === 3) { megayacht(m, turn, live, st.event); if (live) { owner(BERTH + 0.07, 1.84, DECK); person(m, BERTH + 0.06, 1.56, DECK, 78, { arms: 'up', shirt: '#ff7fa8' }); } return; }
  const y = 1.76, z = 0.006 + 0.008 * sway(turn, 2), over = (draw: (p: Painter) => void) => { const q = m.parts[m.parts.length - 1], boatDraw = q.draw.bind(q); q.draw = (p) => { boatDraw(p); draw(p); }; };
  if (scene === 0) {
    if (!live) return;
    boat(m, 1.62, y, 1, 'skiff', '#e2574c', turn, 2);
    // Its oars, and a line to the dock.
    over((p) => { const c = p.col('#f1dcb4'), lw = Math.max(1, p.B * 0.011), dip = 0.012 * sway(turn, 6); for (const e of [-1, 1]) p.line(1.6, y + e * 0.03, z + 0.055, 1.56, y + e * 0.115, 0.02 + dip, c, lw); p.strokePoly([1.735, y, z + 0.04, 1.77, y, 0.03, BERTH - 0.004, y, 0.06], p.col('#f4ead4'), Math.max(0.6, p.B * 0.005), false); });
    return;
  }
  if (scene === 1) {
    boat(m, 1.57, y, 1, 'sail', '#e2574c', turn, 2);
    // Dressed overall for the occasion.
    over((p) => {
      if (!live) return;
      for (const x0 of [1.755, 1.39]) for (let k = 0; k < 7; k++) { const L = (t: number): [number, number, number] => [x0 + (1.6 - x0) * t, y, z + 0.08 + 0.5 * t], [ax, , az] = L((k + 0.1) / 7), [bx, , bz] = L((k + 0.9) / 7); p.poly([ax, y, az, bx, y, bz, (ax + bx) / 2, y, (az + bz) / 2 - 0.045], p.col(['#ffcb3d', '#3f9bd6', '#ffffff', '#4aa36c'][k & 3])); }
    });
  } else boat(m, 1.51, y, 1, 'cruiser', '#2f6fa8', turn, 2);
  if (live) owner(BERTH + 0.06, 1.8, DECK);
}

// The party: bulbs over the deck, a crowd, and one guest after another off the edge with their knees up.
function deckParty(m: DistrictModel, { turn, scene }: Showing): void {
  for (const x of [0.1, 0.7, 1.3, 1.9]) m.add(x - 0.007, QUAY - 0.014, DECK, x + 0.007, QUAY, DECK + 0.4, (p) => p.line(x, QUAY - 0.007, DECK, x, QUAY - 0.007, DECK + 0.4, p.col('#7a5a3c'), Math.max(1, p.B * 0.012)));
  m.add(0.1, 1.26, DECK + 0.33, 1.9, QUAY, DECK + 0.41, (p) => stringLights(p, [0.1, QUAY - 0.007, DECK + 0.4, 0.4, 1.27, DECK + 0.4, 0.7, QUAY - 0.007, DECK + 0.4, 1.0, 1.27, DECK + 0.4, 1.3, QUAY - 0.007, DECK + 0.4, 1.6, 1.27, DECK + 0.4, 1.9, QUAY - 0.007, DECK + 0.4], true));
  if (scene === 3) return;
  const beat = Math.round(turn * 4), x = 0.8, y = 1.8;
  if (beat === 3) person(m, x, 1.385, DECK, 13, { h: 0.17, shirt: '#e0ac82', legs: '#ff5a4f', arms: 'up' });
  m.add(x - 0.17, y - 0.15, 0, x + 0.17, y + 0.15, 0.5, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0.004), white = (a: number) => (p.night ? `rgba(205,232,245,${a * 0.8})` : `rgba(255,255,255,${a})`), ring = (r: number, a: number) => { g.strokeStyle = white(a); g.lineWidth = Math.max(0.9, p.B * 0.012); g.beginPath(); g.ellipse(X, Y, r * p.S, r * p.S / 2, 0, 0, TAU); g.stroke(); };
    if (beat === 0) {
      // Knees up, holding their nose, at the top of the arc.
      const cy = p.Y(x, y, 0.23), u = 0.24 * p.zk; p.disc(x, y, 0.005, 0.05, p.rgba('#17495f', 0.3));
      g.fillStyle = p.col('#e0ac82'); g.beginPath(); g.arc(X, cy - u * 0.36, u * 0.15, 0, TAU); g.fill(); g.beginPath(); g.ellipse(X, cy, u * 0.24, u * 0.22, 0, 0, TAU); g.fill();
      g.fillStyle = p.col('#ff5a4f'); g.beginPath(); g.ellipse(X, cy + u * 0.13, u * 0.22, u * 0.13, 0, 0, TAU); g.fill(); g.fillStyle = p.col('#6b4423'); g.beginPath(); g.arc(X, cy - u * 0.4, u * 0.15, Math.PI, TAU); g.fill();
      g.strokeStyle = p.col('#c98f64'); g.lineWidth = Math.max(1, u * 0.1); g.beginPath(); g.moveTo(X - u * 0.22, cy - u * 0.12); g.lineTo(X + u * 0.18, cy + u * 0.1); g.moveTo(X + u * 0.22, cy - u * 0.12); g.lineTo(X - u * 0.18, cy + u * 0.1); g.stroke();
    } else if (beat === 1) {
      ring(0.13, 0.9); ring(0.09, 0.9); g.lineCap = 'round';
      for (let k = 0; k < 15; k++) { const a = (k / 14 - 0.5) * 2.1, h = (0.2 + 0.17 * hash01(k, 1, 6)) * p.zk * Math.cos(a * 0.8), ex = Math.sin(a) * 0.12 * p.B; g.strokeStyle = white(0.95); g.lineWidth = Math.max(1.2, p.B * (0.012 + 0.012 * hash01(k, 2, 6))); g.beginPath(); g.moveTo(X + ex * 0.35, Y); g.quadraticCurveTo(X + ex * 0.6, Y - h * 0.8, X + ex, Y - h); g.stroke(); g.fillStyle = white(0.95); g.beginPath(); g.arc(X + ex * 1.12, Y - h * 1.12, Math.max(1, p.B * 0.009), 0, TAU); g.fill(); }
      g.lineCap = 'butt';
    } else { ring(beat === 2 ? 0.12 : 0.155, beat === 2 ? 0.75 : 0.4); ring(beat === 2 ? 0.07 : 0.1, 0.7); figure(p, x, y, 0.006, 13, { swim: true, shirt: '#6b4423' }); }
  });
  for (const [sx, sy, k] of [[0.46, 1.64, 5], [1.12, 1.68, 12]] as const) m.add(sx - 0.03, sy - 0.03, 0.004, sx + 0.03, sy + 0.03, 0.07, (p) => figure(p, sx, sy, 0.004, k, { swim: true, shirt: ['#ffcb3d', '#ff5a8f'][k & 1] }));
}

function waterfront(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn, scene } = now, live = !st.closed;
  lot(m, C.lawn, (p) => {
    p.flat(0.03, 0.96, 0.004, 1.94, 0.48, p.col('#b9b1a1')); for (const x of [0.62, 1.26]) p.flat(x + 0.01, 0.03, 0.004, 0.08, 0.96, p.col('#e6dac2'));
    // The water: deeper by the quay, with moving glints and, after dark, the homes' lights in it.
    p.flat(0, QUAY, 0.002, 2, 2 - QUAY, p.col(C.water)); p.flat(0, QUAY, 0.0024, 2, 0.1, p.rgba('#1f5f7f', 0.35)); p.flat(0, QUAY + 0.1, 0.0024, 2, 0.08, p.rgba('#1f5f7f', 0.14));
    const lw = Math.max(0.7, p.B * 0.007);
    for (let k = 0; k < 30; k++) { const x = 0.03 + 1.86 * hash01(k, 1, 21), y = QUAY + 0.05 + (1.94 - QUAY - 0.05) * hash01(k, 2, 21) + 0.008 * sway(turn, k), w = 0.04 + 0.05 * hash01(k, 3, 21); p.line(x, y, 0.003, x + w, y - w * 0.12, 0.003, p.rgba('#ffffff', p.night ? 0.16 : 0.5), lw); }
    if (staffLit(p) && live) for (let k = 0; k < 14; k++) {
      // Each lit window lies on the water as a broken column, straight toward whoever is looking.
      const [dx, dy] = p.visible('s') ? [p.visible('e') ? 1 : -1, 1] : [0, 0], x = 0.06 + 1.7 * hash01(k, 4, 23), y = QUAY + 0.05 + 0.04 * hash01(k, 5, 21), n = 4 + Math.floor(7 * hash01(k, 7, 21)), a0 = 0.3 + 0.35 * hash01(k, 8, 21);
      if (dy) for (let j = 0; j < n; j++) { const t = j * 0.036, w = 0.034 * (1 - j / n * 0.5) * (0.6 + 0.7 * hash01(k * 9 + j, 6, 21)), a = x + dx * t + 0.014 * (hash01(k * 9 + j, 9, 21) - 0.5) + 0.006 * sway(turn, k * 3 + j), b = y + dy * t; if (b < 1.95 && a - w > 0.02 && a + w < 1.98) p.line(a - w, b, 0.0032, a + w, b, 0.0032, `rgba(255,214,140,${(a0 * (1 - j / n * 0.8)).toFixed(3)})`, Math.max(1, p.B * 0.012)); }
    }
  });
  (v ? gableRow : modernRow)(m, st, now); quay(m, v, st, now); fleet(m, st, now);
  if (st.event) deckParty(m, now);
  if (scene === 3 && live) for (const [x, y, z, k] of v ? [[0.985, 0.5, 0.815, 5], [1.86, 0.78, 0.29, 12], [0.74, 1.2, DECK, 19]] as const : [[0.56, 0.87, 0.58, 5], [1.86, 0.87, 0.58, 12], [0.98, 0.8, 0.28, 19]] as const) peeper(m, x, y, z, k, turn);
}

export const WATERFRONT = defineDistrict({
  key: 'waterfront', name: 'Waterfront Homes', family: 'homes', size: 2, height: 1.2, variants: 2, frames: 4, beat: 0.5, scenes: 4,
  stages: ['Out on the decks', 'A full house on every roof', 'Shutters down, the dock bare', 'A cannonball off the dock at a party'],
  front: 'The water, the dock and the glass face +y.',
  lit: 'staff',
  build: waterfront,
});
