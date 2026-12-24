/* Three landmark businesses, the ones a big city saves up for.

   Hotel (3x3): a grand old one in cream stone under steep green roofs, with flags and a red canopy,
   or a white resort whose balconies climb round a lagoon like a wave. Open: a doorman, bellhops with
   trolleys, a taxi, some of the loungers taken. Busy: every bed and lounger full. Closed: shutters
   down, the pool under its cover. Event: dawn, and every lounger already has a towel on it and nobody
   is there. Scene 1, with an Amphitheater or Opera House nearby: a concert grand is stuck in the
   revolving door, with two bellhops pushing from inside and two from the street. The loop: the door,
   the flags or the lift, and the water.

   Broadcast Center (3x3): the town's two news stations, one red and one blue, mirror images either side
   of a hedge: striped concrete of the seventies, or tinted glass wearing giant pictures. One forecasts
   sun and the other rain. Each has its own newsroom window, truck, mast and dishes aimed at the other's
   offices. Busy: trucks up, crews running. Closed: shutters down, the dishes hanging their heads.
   Event: both crews interview the same startled person, whose face is on both stations. Scenes: 0, the
   masts are level. 1, red has built higher, with the riggers still up there. 2, blue has put a mast on
   top of its mast, and red is carrying in more steel. The loop: the beacons take turns, and so do the
   lookouts on their ladders either side of the hedge.

   Corporate Headquarters (4x4): five rings of glass and garden stepping up like a hillside round a pond,
   or two long bars stacked crosswise with a spiral slide from the top one to the lawn. Open: laptops on
   the grass, food trucks, bikes. Busy: the whole office is outdoors. Closed: dark, sprinklers on. Event:
   the chairman's helicopter has landed, he steps out with a coffee, and the lawn has formed ranks and
   is typing very hard. Scene 1, with a livestock or sheep farm nearby: the staff are at yoga in their
   office clothes, with a goat standing on every back. After hours only the goats are left. */
import { convexHull, hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  C, CLOTHES, SIDES, allSides, clearOf, ctx, faceShade, figure, glowAt, lines, lot, onWall, prism, scatter, shrub, span, sparks, staffLit, tree, wallDisc, wallShape,
  type DistrictModel, type Painter, type Side,
} from './kit.ts';
import { blink, bulbs, queue, sway } from './props.ts';

const TAU = Math.PI * 2;
type P2 = readonly [number, number];
type P3 = [number, number, number];
type Wall = (p: Painter, side: Side, plane: number, lo: number, hi: number) => void;

// ---- Shared pieces --------------------------------------------------------------------------------

const rgb = (hex: string): number[] => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
// A see-through color that keeps its own light at night.
const clear = (hex: string, a: number): string => `rgba(${rgb(hex).join(',')},${a})`;
const mix = (a: string, b: string, t: number): string => { const v = rgb(b); return `#${rgb(a).map((c, i) => Math.round(c + (v[i] - c) * t).toString(16).padStart(2, '0')).join('')}`; };
// A wall under floodlights: at night `g` of the dark is taken back out of its color.
function flood(p: Painter, hex: string, f: number, g: number, a = 1): string {
  if (!staffLit(p) || g <= 0) return a < 1 ? p.rgba(hex, a, f) : p.col(hex, f);
  const dark = [12, 20, 48], t = 0.62 * (1 - g);
  return `rgba(${rgb(hex).map((c, i) => Math.round(Math.min(255, c * f) * (1 - t) + dark[i] * t)).join(',')},${a})`;
}
const near = (p: Painter, x: number, y: number): number => p.A(x, y) + p.Bv(x, y);
const pen = (p: Painter, w: number, least = 0.6): number => Math.max(least, w * p.B);
// Lamps washing a wall from its foot at night, fading by z1.
function wash(p: Painter, side: Side, plane: number, lo: number, hi: number, z0: number, z1: number, hex: string, a: number): void {
  if (!staffLit(p)) return;
  const [x, y] = onWall(side, plane, (lo + hi) / 2), [ax, ay] = onWall(side, plane, lo), [bx, by] = onWall(side, plane, hi);
  // The gradient runs square to the wall's foot on screen, so it stays level along the wall.
  const dx = p.X(bx, by) - p.X(ax, ay), dy = p.Y(bx, by, 0) - p.Y(ax, ay, 0), rise = (z1 - z0) * p.zk, k = rise * dx / (dx * dx + dy * dy), X = p.X(x, y), Y = p.Y(x, y, z0);
  const grad = ctx(p).createLinearGradient(X, Y, X + dy * k, Y - dx * k);
  grad.addColorStop(0, clear(hex, a)); grad.addColorStop(0.5, clear(hex, a * 0.38)); grad.addColorStop(1, clear(hex, 0));
  p.wall(side, plane, lo, hi, z0, z1, grad as unknown as string);
}
// Colored light lying on the ground at night when staffed, kept to the lot.
function spill(p: Painter, x: number, y: number, r: number, hex: string, a: number): void {
  if (!staffLit(p)) return;
  const g = ctx(p), s = p.size - 0.03, R = r * p.S;
  g.save(); g.beginPath();
  ([[0.03, 0.03], [s, 0.03], [s, s], [0.03, s]] as const).forEach(([u, v], k) => (k ? g.lineTo(p.X(u, v), p.Y(u, v, 0)) : g.moveTo(p.X(u, v), p.Y(u, v, 0))));
  g.clip(); g.translate(p.X(x, y), p.Y(x, y, 0)); g.scale(1, 0.5);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
  grad.addColorStop(0, clear(hex, a)); grad.addColorStop(0.5, clear(hex, a * 0.45)); grad.addColorStop(1, clear(hex, 0));
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.restore();
}
// Small steady bulbs along [x, y, z, ...], `gap` apart.
function beads(p: Painter, pts: readonly number[], gap: number, hex: string, r = 0.01): void {
  const g = ctx(p), R = Math.max(0.6, r * p.S), on = staffLit(p);
  for (let i = 0; i + 5 < pts.length; i += 3) {
    const n = Math.max(1, Math.round(Math.hypot(pts[i + 3] - pts[i], pts[i + 4] - pts[i + 1], pts[i + 5] - pts[i + 2]) / gap));
    for (let k = 0; k < n; k++) {
      const t = k / n, x = pts[i] + (pts[i + 3] - pts[i]) * t, y = pts[i + 1] + (pts[i + 4] - pts[i + 1]) * t, X = p.X(x, y), Y = p.Y(x, y, pts[i + 2] + (pts[i + 5] - pts[i + 2]) * t);
      if (on) { g.fillStyle = clear(hex, 0.25); g.beginPath(); g.arc(X, Y, R * 2.6, 0, TAU); g.fill(); }
      g.fillStyle = on ? p.lit(mix(hex, '#ffffff', 0.4)) : p.col('#f1e7cd'); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
    }
  }
}
// A direction in the lot as pixels on screen, a tile long.
function heading(p: Painter, dx: number, dy: number): [number, number] {
  const a = p.A(dx, dy) - p.A(0, 0), b = p.Bv(dx, dy) - p.Bv(0, 0);
  return [(a - b) * p.hw, (a + b) * p.hq];
}
const HEAD: readonly P2[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// The spot `u` ahead and `v` to the right of (x, y) for something facing `dir`, and a box between two such spots.
function ahead(x: number, y: number, dir: number, u: number, v: number): [number, number] {
  const [fx, fy] = HEAD[dir & 3];
  return [x + fx * u - fy * v, y + fy * u + fx * v];
}
function plot(x: number, y: number, dir: number, u0: number, u1: number, v0: number, v1: number): [number, number, number, number] {
  const [ax, ay] = ahead(x, y, dir, u0, v0), [bx, by] = ahead(x, y, dir, u1, v1);
  return [Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)];
}

// Boxes stacked from z up, each with its own overhang and its own walls.
interface Layer { h: number; hex: string; out?: number; top?: string; wall?: Wall }
function stack(p: Painter, x: number, y: number, z: number, w: number, d: number, layers: readonly Layer[]): void {
  for (const { h, hex, out: o = 0, top, wall } of layers) {
    p.box(x - o, y - o, z, w + 2 * o, d + 2 * o, h, hex, { top, faces: wall && allSides((q, s) => wall(q, s, ...span(s, x - o, y - o, w + 2 * o, d + 2 * o))) });
    z += h;
  }
}

// A box whose top is smaller than its foot: a car's cabin, a hopper, a plinth.
type Rect = readonly [number, number, number, number];
function taper(p: Painter, foot: Rect, z0: number, head: Rect, z1: number, hex: string, top: string): void {
  const q = p.vrect(...foot), r = p.vrect(...head);
  p.vpoly([q.a0, q.b1, z0, q.a1, q.b1, z0, r.a1, r.b1, z1, r.a0, r.b1, z1], p.col(hex, 0.98));
  p.vpoly([q.a1, q.b0, z0, q.a1, q.b1, z0, r.a1, r.b1, z1, r.a1, r.b0, z1], p.col(hex, 0.76));
  p.vflat(r.a0, r.b0, z1, r.a1 - r.a0, r.b1 - r.b0, p.col(top, 1.04));
}

// The faces of an upright wall round an outline that the camera can see, the far ones first. The
// outline runs the way a box's corners do: (x0, y0), (x1, y0), (x1, y1), (x0, y1).
interface Facet { i: number; a: P2; b: P2; f: number }
function facets(p: Painter, pts: readonly P2[]): Facet[] {
  const out: Facet[] = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], f = faceShade(p, b[1] - a[1], a[0] - b[0]);
    if (f !== null) out.push({ i, a, b, f });
  });
  return out.sort((s, t) => near(p, s.a[0] + s.b[0], s.a[1] + s.b[1]) - near(p, t.a[0] + t.b[0], t.a[1] + t.b[1]));
}
const upright = (p: Painter, a: P2, b: P2, z0: number, z1: number, fill: string): void => p.poly([a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z1], fill);
const level = (p: Painter, pts: readonly P2[], z: number, fill: string): void => p.poly(pts.flatMap(([x, y]) => [x, y, z]), fill);
function slab(p: Painter, pts: readonly P2[], z0: number, z1: number, hex: string, top = hex): void {
  for (const { a, b, f } of facets(p, pts)) upright(p, a, b, z0, z1, p.col(hex, f));
  level(p, pts, z1, p.col(top, 1.04));
}

// ---- People ---------------------------------------------------------------------------------------

const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5e', '#8d5a3b', '#f6d7bd', '#a86f4c'] as const;
const HAIR = ['#6b4423', '#2b2018', '#d9b96b', '#9a9a9a', '#a0522d'] as const;
interface Act {
  h?: number; shirt?: string; legs?: string; hat?: string; cap?: 'pillbox' | 'top' | 'hard'; hair?: string;
  lean?: P2;                                         // which way the body leans, in body heights
  arms?: readonly (readonly [number, number, number])[];   // where each hand is from the shoulder, in body heights
  coat?: boolean;                                    // to the knee
  hold?: string;                                     // something round in the first hand: a microphone, a drink
  fright?: boolean;                                  // hair on end, eyes wide
  lamp?: number;                                     // how well lit they are at night, 0 to 1
}
// Someone in the middle of doing something; returns where their first hand is on screen. Standing still is kit.ts's figure().
function actor(p: Painter, x: number, y: number, z: number, k: number, o: Act = {}): [number, number] {
  const g = ctx(p), h = o.h ?? 0.2, H = h * p.zk, X = p.X(x, y), Y = p.Y(x, y, z), ink = (hex: string, f = 1): string => flood(p, hex, f, o.lamp ?? 0), skin = ink(SKIN[hashInt(k, 3, 5) % 6]);
  const to = (dx: number, dy: number, dz = 0): [number, number] => { const [sx, sy] = heading(p, dx * h, dy * h); return [sx, sy - dz * H]; };
  const [lx, ly] = o.lean ? to(...o.lean) : [0, 0], shirt = o.shirt ?? CLOTHES[hashInt(k, 7, 3) % CLOTHES.length];
  const hip = [X + lx * 0.3, Y - H * 0.4 + ly * 0.3], neck = [X + lx, Y - H * 0.78 + ly + Math.hypot(lx, ly) * 0.25];
  if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.22)'; g.beginPath(); g.ellipse(X + H * 0.12, Y, H * 0.22, H * 0.09, 0, 0, TAU); g.fill(); }
  const limb = (a: number[], b: number[], w: number, c: string): void => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
  const dot = (cx: number, cy: number, r: number, c: string): void => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
  const legs = ink(o.legs ?? '#2f3d55'), gap = H * (o.lean ? 0.09 : 0.055);
  limb([hip[0] - H * 0.05, hip[1] - H * 0.03], [X - gap - lx * 0.2, Y - ly * 0.2], H * 0.12, legs);
  limb([hip[0] + H * 0.05, hip[1] - H * 0.03], [X + gap, Y], H * 0.12, legs);
  limb([hip[0], hip[1] + (o.coat ? H * 0.2 : 0)], neck, H * 0.3, ink(shirt));
  const head = [neck[0] + lx * 0.12, neck[1] - H * 0.11 + ly * 0.1], hat = ink(o.hat ?? o.hair ?? HAIR[hashInt(k, 13, 9) % 5]);
  dot(head[0], head[1], H * 0.12, skin);
  g.fillStyle = hat;
  if (o.cap === 'pillbox') g.fillRect(head[0] - H * 0.1, head[1] - H * 0.19, H * 0.2, H * 0.12);
  else if (o.cap === 'top') { g.fillRect(head[0] - H * 0.09, head[1] - H * 0.31, H * 0.18, H * 0.25); g.fillRect(head[0] - H * 0.15, head[1] - H * 0.1, H * 0.3, H * 0.045); }
  else { g.beginPath(); g.arc(head[0], head[1] - H * 0.03, H * (o.cap === 'hard' ? 0.145 : 0.12), Math.PI, TAU); g.fill(); }
  if (o.fright) {
    for (const d of [-0.1, -0.035, 0.035, 0.1]) limb([head[0] + d * H, head[1] - H * 0.08], [head[0] + d * H * 1.7, head[1] - H * 0.25], H * 0.045, hat);
    for (const d of [-0.05, 0.05]) dot(head[0] + d * H, head[1] + H * 0.015, H * 0.042, '#ffffff');
    dot(head[0], head[1] + H * 0.075, H * 0.03, ink('#7a2620'));
  }
  let hand: [number, number] = [X, Y];
  for (const [i, arm] of (o.arms ?? []).entries()) {
    const s = [neck[0] + H * 0.12 * (i ? 1 : -1) * (o.lean ? 0.6 : 1), neck[1] + H * 0.06], [dx, dy] = to(...arm), e: [number, number] = [s[0] + dx, s[1] + dy];
    limb(s, e, H * 0.1, ink(shirt, 0.86)); dot(e[0], e[1], H * 0.06, skin);
    if (i) continue;
    hand = e;
    if (o.hold) { const d = Math.sign(dx) || 1; limb(e, [e[0] + d * H * 0.08, e[1] - H * 0.05], H * 0.05, ink('#23262c')); dot(e[0] + d * H * 0.11, e[1] - H * 0.07, H * 0.075, flood(p, o.hold, 1, 0.8)); }
  }
  return hand;
}
function cast(m: DistrictModel, x: number, y: number, k: number, o: Act = {}, z = 0): void {
  m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + (o.h ?? 0.2) * 1.1, (p) => actor(p, x, y, z, k, o));
}

// ---- Things people bring ----------------------------------------------------------------------------

function wheel(p: Painter, side: Side, plane: number, u: number, r: number): void {
  const g = ctx(p), [x, y] = onWall(side, plane, u), X = p.X(x, y), Y = p.Y(x, y, r * 0.82);
  for (const [q, hex] of [[1, '#1f2124'], [0.42, '#c9ced3']] as const) { g.fillStyle = p.col(hex); g.beginPath(); g.ellipse(X, Y, r * q * 0.72 * p.S, r * q * p.S, 0, 0, TAU); g.fill(); }
}
// A car with a cabin, wheels and lamps; a taxi has a belt of checks and a lamp on its roof.
function sedan(m: DistrictModel, x: number, y: number, dir: number, hex: string, o: { L?: number; taxi?: boolean } = {}): void {
  const L = o.L ?? 0.36, W = 0.155, [bx, by, bw, bd] = plot(x, y, dir, -L / 2, L / 2, -W / 2, W / 2), nose = SIDES[dir & 3], tail = SIDES[(dir + 2) & 3];
  m.add(bx, by, 0, bx + bw, by + bd, 0.185, (p) => {
    p.box(bx, by, 0.022, bw, bd, 0.058, hex, { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, bx, by, bw, bd), f = q.shadeOf(s), len = hi - lo - 0.1;
      q.wall(s, pl, lo, hi, 0.022, 0.034, q.col('#2c2f33', f));
      if (s === nose || s === tail) { for (const u of [lo + 0.025, hi - 0.025]) q.wall(s, pl, u - 0.014, u + 0.014, 0.05, 0.066, q.night ? q.lit(s === nose ? '#fff3c4' : '#ff4a3a') : q.col(s === nose ? '#fdf6dc' : '#c5352c', f)); return; }
      if (o.taxi) for (let k = 0; k < 9; k++) q.wall(s, pl, lo + 0.05 + len * k / 9, lo + 0.05 + len * (k + 0.5) / 9, 0.052 + (k % 2) * 0.008, 0.06 + (k % 2) * 0.008, q.col('#26282c', f));
      for (const u of [lo + 0.075, hi - 0.075]) wheel(q, s, pl, u, 0.036);
    }) });
    taper(p, plot(x, y, dir, -L * 0.36, L * 0.22, -W * 0.44, W * 0.44), 0.08, plot(x, y, dir, -L * 0.27, L * 0.07, -W * 0.36, W * 0.36), 0.135, '#3d5263', hex);
    if (o.taxi) p.box(x - 0.022, y - 0.022, 0.136, 0.044, 0.044, 0.02, '#fff6d8', { glow: !!p.night });
  });
  m.shade(bx, by, bw, bd, 0.1);
}

// A bellhop's brass trolley under a hoop, heaped with cases.
function trolley(m: DistrictModel, x: number, y: number, k: number): void {
  m.add(x - 0.07, y - 0.045, 0, x + 0.07, y + 0.045, 0.24, (p) => {
    const brass = p.col('#dba93c', 1.05), w = pen(p, 0.011, 0.8);
    p.box(x - 0.065, y - 0.042, 0.022, 0.13, 0.084, 0.012, '#dba93c', { top: '#b3352e' });
    const back = near(p, x + 1, y) > near(p, x, y) ? -1 : 1, zs = [0.034, 0.034];
    const hoop = (s: number): void => p.strokePoly([x + s * 0.058, y, 0.034, x + s * 0.058, y, 0.16, x + s * 0.035, y, 0.21, x, y, 0.225], brass, w, false);
    hoop(back);
    ([[-0.055, -0.03, 0.05, 0.06, 0.055], [0.0, -0.034, 0.055, 0.066, 0.04], [-0.05, -0.026, 0.045, 0.05, 0.034], [0.004, -0.028, 0.045, 0.05, 0.045]] as const).forEach(([cx, cy, cw, cd, ch], i) => {
      p.box(x + cx, y + cy, zs[i % 2], cw, cd, ch, ['#7a4a2c', '#2f7f86', '#c9973f', '#8f3d5a', '#b4483a', '#3f6fb5'][(i + k * 3) % 6]);
      zs[i % 2] += ch + 0.002;
    });
    hoop(-back);
  });
}

// A concert grand, `L` from its keys to its tail and `W` across, its keys toward +y at (x, y) and its lid up.
function grandPiano(p: Painter, x: number, y: number, W: number, L: number): void {
  const z0 = 0.1, z1 = 0.175, black = p.col('#15161a'), ivory = flood(p, '#fdfbf4', 1.03, 0.6);
  const plan: P2[] = [[0, 0.92], [0.12, 0.99], [0.3, 1], [0.44, 0.94], [0.5, 0.82], [0.58, 0.66], [0.74, 0.52], [0.92, 0.42], [1, 0.3], [1, 0], [0, 0]];
  const at = ([s, t]: P2): [number, number] => [x + (s - 0.5) * W, y - t * L];
  for (const q of [[0.3, 0.9], [0.06, 0.06], [0.94, 0.06]] as const) {
    const [lx, ly] = at(q);
    p.line(lx, ly, 0.012, lx, ly, z0, p.col('#101116'), pen(p, 0.03, 1.4)); p.disc(lx, ly, 0.012, 0.016, flood(p, '#e2b34a', 1, 0.5));
  }
  slab(p, plan.map(at), z0, z1, '#1d1e24', '#2a2b33');
  // The gold frame and its strings, the keys, the music.
  level(p, plan.slice(0, 10).map(([s, t]) => at([0.5 + (s - 0.5) * 0.86, 0.24 + (Math.max(t, 0.24) - 0.24) * 0.94])), z1 + 0.001, flood(p, '#d09a3e', 1, 0.6));
  for (let k = 1; k < 7; k++) { const a = at([k / 7, 0.26]), b = at([0.08 + k / 7 * 0.5, Math.min(0.92, 1.05 - k * 0.085)]); p.line(a[0], a[1], z1 + 0.002, b[0], b[1], z1 + 0.002, flood(p, '#f6d58d', 1, 0.6), pen(p, 0.005, 0.5)); }
  level(p, [at([0.05, 0.015]), at([0.95, 0.015]), at([0.95, 0.15]), at([0.05, 0.15])], z1 + 0.002, ivory);
  if (p.visible('s')) upright(p, at([0.05, -0.002]), at([0.95, -0.002]), z1 - 0.022, z1, flood(p, '#fdfbf4', p.shadeOf('s') * 1.05, 0.6));
  for (let k = 0; k < 11; k++) if (k % 4 !== 3) { const s = 0.1 + k * 0.075; level(p, [at([s, 0.065]), at([s + 0.036, 0.065]), at([s + 0.036, 0.15]), at([s, 0.15])], z1 + 0.003, black); }
  const [mx0, my] = at([0.2, 0.19]), [mx1] = at([0.8, 0.19]);
  p.poly([mx0, my, z1, mx1, my, z1, mx1, my, z1 + 0.055, mx0, my, z1 + 0.055], black);
  p.poly([mx0 + 0.04, my + 0.002, z1 + 0.01, mx1 - 0.04, my + 0.002, z1 + 0.01, mx1 - 0.04, my + 0.002, z1 + 0.062, mx0 + 0.04, my + 0.002, z1 + 0.062], ivory);
  // The lid, hinged on the long side and propped open over the strings.
  const c = Math.cos(0.92), s0 = Math.sin(0.92), under = p.visible('e');
  const lid = plan.slice(0, 10).map(([s, t]) => { const [, ly] = at([s, Math.max(t, 0.22)]); return [x - W / 2 + s * W * c, ly, z1 + s * W * s0] as P3; });
  const [px, py] = at([0.66, 0.5]);
  p.line(px, py, z1, x - W / 2 + 0.6 * W * c, py, z1 + 0.6 * W * s0, p.col('#8a6a35'), pen(p, 0.01, 0.7));
  p.poly(lid.flat(), p.col(under ? '#34363f' : '#24252c', under ? 1 : 1.1));
  p.strokePoly(lid.flat(), p.col('#6d707c'), pen(p, 0.007, 0.6), true);
}

// ---- Hotel ----------------------------------------------------------------------------------------

const TOWELS = ['#e5484d', '#ffb01f', '#2f80ed', '#22a06b', '#ff7ab0', '#7b5cd6', '#ff7a2f'] as const;

// A sun lounger whose guest looks along the angle `a`, with a towel, someone on it, or neither.
function sunbed(m: DistrictModel, x: number, y: number, a: number, towel: string | null, guest = 0): void {
  m.add(x - 0.04, y - 0.04, 0, x + 0.04, y + 0.04, 0.1, (p) => {
    const c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number, z: number): P3 => [x + c * u - s * v, y + s * u + c * v, z];
    const quad = (u0: number, z0: number, u1: number, z1: number, v: number, fill: string): void => p.poly([...at(u0, -v, z0), ...at(u1, -v, z1), ...at(u1, v, z1), ...at(u0, v, z0)], fill);
    if (!p.night) p.poly([...at(-0.1, -0.03, 0.001), ...at(0.12, -0.03, 0.001), ...at(0.12, 0.055, 0.001), ...at(-0.1, 0.055, 0.001)], 'rgba(60,40,20,0.22)');
    const seat = (): void => {
      prism(p, [...at(-0.03, -0.038, 0).slice(0, 2), ...at(0.1, -0.038, 0).slice(0, 2), ...at(0.1, 0.038, 0).slice(0, 2), ...at(-0.03, 0.038, 0).slice(0, 2)], 0.014, 0.03, '#f7f3ea');
      if (towel) { quad(-0.03, 0.031, 0.092, 0.031, 0.034, p.col(towel, 1.04)); quad(0.06, 0.032, 0.076, 0.032, 0.034, p.col('#fff8ea')); }
    };
    const back = (): void => { quad(-0.03, 0.03, -0.1, 0.082, 0.038, p.col('#f7f3ea', 0.95)); if (towel) quad(-0.03, 0.032, -0.102, 0.085, 0.034, p.col(towel, 1.1)); };
    const facing = near(p, x + c, y + s) > near(p, x, y);
    if (facing) back();
    seat();
    if (!facing) back();
    if (guest) {
      const skin = p.col(SKIN[guest % 6]), suit = p.col(['#1f3f77', '#c22f5a', '#0f8f86', '#f0b62e'][guest % 4]);
      for (const v of [-0.013, 0.013]) p.line(...at(-0.01, v, 0.042), ...at(0.088, v, 0.04), skin, pen(p, 0.014, 0.9));
      p.line(...at(0.02, 0, 0.044), ...at(-0.062, 0, 0.068), suit, pen(p, 0.036, 1.5));
      p.disc(...at(-0.082, 0, 0.09), 0.021, skin); p.disc(...at(-0.09, 0, 0.099), 0.019, p.col(HAIR[guest % 5]));
    }
  });
}

// A striped parasol on a pole, open or furled for the night.
function parasol(m: DistrictModel, x: number, y: number, r: number, hex: string, open: boolean, z = 0, h = 0.31): void {
  m.add(x - 0.02, y - 0.02, z, x + 0.02, y + 0.02, z + h + 0.03, (p) => {
    const top = z + h, rim = top - r * 0.62, n = 10;
    p.line(x, y, z, x, y, top + 0.018, p.col('#e9dcc0'), pen(p, 0.012, 0.8));
    if (!open) {
      // Furled and tied: a slim cone, the same from every side.
      const g = ctx(p), X = p.X(x, y), T = p.Y(x, y, top), Y = p.Y(x, y, z + 0.12), w = 0.027 * p.B;
      for (const [d, f] of [[-1, 1.02], [1, 0.8]]) { g.fillStyle = p.col(hex, f); g.beginPath(); g.moveTo(X, T); g.quadraticCurveTo(X + d * w * 0.75, (T + Y) / 2, X + d * w, Y); g.lineTo(X, Y + w * 0.45); g.closePath(); g.fill(); }
      const tie = Y - (Y - T) * 0.24; g.strokeStyle = p.col('#fffaf0'); g.lineWidth = pen(p, 0.01, 0.7); g.beginPath(); g.moveTo(X - w * 0.9, tie); g.quadraticCurveTo(X, tie + w * 0.4, X + w * 0.9, tie); g.stroke();
      return;
    }
    const rib = (k: number, q = r): [number, number] => [x + Math.cos(k / n * TAU) * q, y + Math.sin(k / n * TAU) * q];
    Array.from({ length: n }, (_, k) => k).sort((a, b) => near(p, ...rib(a + 0.5)) - near(p, ...rib(b + 0.5))).forEach((k) => {
      const a = rib(k), b = rib(k + 1), c = rib(k + 0.5), f = faceShade(p, c[0] - x, c[1] - y), hue = k % 2 ? '#fffaf0' : hex, lean = f ?? 1.02;
      p.poly([x, y, top, ...a, rim, ...b, rim], p.col(hue, 0.42 + 0.62 * lean));
      if (f !== null) p.poly([...a, rim, ...b, rim, ...b, rim - 0.022, ...rib(k + 0.5, r * 0.98), rim - 0.032, ...a, rim - 0.022], p.col(hue, lean));
    });
    p.disc(x, y, top + 0.012, 0.012, p.col('#fffaf0'));
  });
  if (open) m.softShadow(x, y, r * 0.8, h * 0.8);
}

// Water in any outline: tiled sides, a bright floor, ripples that drift with the loop. Lit from
// below at night when staffed. `dawn` warms it with a low sun.
function basin(p: Painter, pts: readonly P2[], turn: number, seed: number, o: { dawn?: boolean; dark?: boolean; cover?: string; edge?: string } = {}): void {
  const g = ctx(p), z = 0.006, path = pts.flatMap(([x, y]) => [x, y, z]), night = staffLit(p) && !o.dark;
  p.strokePoly(path, p.col(o.edge ?? '#fffaf0'), pen(p, 0.075, 2), true);
  const X = pts.map(([x, y]) => p.X(x, y)), Y = pts.map(([x, y]) => p.Y(x, y, z)), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const trace = (dy: number): void => { g.beginPath(); X.forEach((v, k) => (k ? g.lineTo(v, Y[k] + dy) : g.moveTo(v, Y[k] + dy))); g.closePath(); };
  g.save(); trace(0); g.clip();
  g.fillStyle = night ? p.lit('#1f8fb0') : p.col('#2f8fb3'); g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const drop = 0.022 * p.zk, grad = g.createLinearGradient(x0, y0, x1, y1), tint = (hex: string) => (night ? p.lit(hex) : p.col(hex));
  grad.addColorStop(0, tint(o.dawn ? '#ffd2b0' : '#8becf2')); grad.addColorStop(0.45, tint(o.dawn ? '#ffb7a8' : '#5bd6e8')); grad.addColorStop(1, tint(o.dawn ? '#8fc4e6' : '#37b4dc'));
  g.fillStyle = grad; trace(drop); g.fill();
  g.lineCap = 'round'; g.lineWidth = pen(p, 0.009); g.strokeStyle = night || !p.night ? clear('#ffffff', night ? 0.55 : 0.62) : p.rgba('#ffffff', 0.25);
  const area = (Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0]))) * (Math.max(...pts.map((q) => q[1])) - Math.min(...pts.map((q) => q[1])));
  g.beginPath();
  for (let k = 0; k < Math.round(area * 60); k++) {
    const u = x0 + hash01(k, 1, seed) * (x1 - x0) + 0.02 * p.B * sway(turn, k), v = y0 + hash01(k, 2, seed) * (y1 - y0) + drop, w = (0.02 + 0.03 * hash01(k, 3, seed)) * p.B;
    g.moveTo(u - w, v); g.quadraticCurveTo(u - w / 2, v - w * 0.35, u, v); g.quadraticCurveTo(u + w / 2, v + w * 0.35, u + w, v);
  }
  g.stroke(); g.lineCap = 'butt';
  if (o.cover) {
    g.fillStyle = p.col(o.cover); trace(0); g.fill();
    g.strokeStyle = p.rgba('#ffffff', 0.35); g.lineWidth = pen(p, 0.01); g.beginPath();
    for (let k = 1; k < 9; k++) { const u = x0 + (x1 - x0) * k / 9; g.moveTo(u, y0); g.lineTo(u + (y1 - y0) * 0.2, y1); }
    g.stroke();
  }
  g.restore();
}

// Someone in the water: a head in a cap, or on an air mattress.
function swimmer(m: DistrictModel, x: number, y: number, k: number, turn: number): void {
  const dx = 0.012 * sway(turn, k), dy = 0.008 * sway(turn, k + 9);
  m.add(x - 0.03, y - 0.03, 0.006, x + 0.03, y + 0.03, 0.06, (p) => {
    if (k % 4 === 1) {
      const q: number[] = []; for (let i = 0; i < 12; i++) q.push(x + dx + Math.cos(i / 12 * TAU) * 0.06, y + dy + Math.sin(i / 12 * TAU) * 0.06, 0.008);
      p.poly(q, p.col(['#ff7ab0', '#ffcf3a', '#ff7a2f'][k % 3], 1.05));
    }
    figure(p, x + dx, y + dy, 0.006, k, { swim: true, shirt: TOWELS[k % 7] });
  });
}

// A flag flying toward +x from the top of its pole, rippling through the loop.
function flag(p: Painter, x: number, y: number, z: number, h: number, w: number, fh: number, hexes: readonly string[], turn: number, k = 0): void {
  p.line(x, y, z, x, y, z + h, p.col('#d9c9a0'), pen(p, 0.012, 0.8)); p.disc(x, y, z + h, 0.013, p.col('#e5b84c', 1.1));
  const n = 6, at = (i: number): number => 0.016 * Math.sin((turn + k * 0.31 - i / n) * TAU) * Math.min(1, i / 2) - 0.018 * i / n, top = z + h - 0.008;
  for (let i = 0; i < n; i++) hexes.forEach((hex, j) => {
    const a = top - j * fh / hexes.length, b = a - fh / hexes.length, u0 = x + w * i / n, u1 = x + w * (i + 1) / n;
    p.poly([u0, y, a + at(i), u1, y, a + at(i + 1), u1, y, b + at(i + 1), u0, y, b + at(i)], p.col(hex, 1 + 9 * (at(i + 1) - at(i))));
  });
}

interface Sash { w?: number; lit?: number; shut?: boolean; rail?: boolean; awning?: string; glass?: string; frame?: string }
const LAMPLIGHT = ['#ffd77a', '#ffe7a3', '#ffc65c', '#fff0c2', '#ffcf8a'] as const;
// Tall sash windows in pale frames, with a sill. At night some rooms are lit, some with their curtains half drawn.
function sashes(p: Painter, side: Side, plane: number, lo: number, hi: number, z: number, h: number, n: number, salt: number, o: Sash = {}): void {
  const f = p.shadeOf(side), half = (o.w ?? 0.1) / 2, d = side === 's' || side === 'e' ? 0.02 : -0.02, wall = (u0: number, u1: number, z0: number, z1: number, fill: string, out = 0) => p.wall(side, plane + out, u0, u1, z0, z1, fill);
  for (let k = 0; k < n; k++) {
    const u = lo + (k + 0.5) * (hi - lo) / n, roll = hash01(k * 13 + salt, side.charCodeAt(0), p.seed), on = staffLit(p) && !o.shut && roll < (o.lit ?? 0.62);
    wall(u - half - 0.014, u + half + 0.014, z - 0.01, z + h + 0.016, p.col(o.frame ?? '#fffaf0', f));
    if (o.shut) { wall(u - half, u + half, z, z + h, p.col('#a9b0ad', f)); for (let j = 1; j < 5; j++) wall(u - half, u + half, z + h * j / 5, z + h * j / 5 + 0.005, p.col('#828b89', f)); }
    else if (on) {
      wall(u - half, u + half, z, z + h, p.lit(LAMPLIGHT[hashInt(k + salt, 1, p.seed) % 5]));
      if (roll < 0.26) for (const s of [-1, 1]) wall(Math.min(u + s * half, u + s * half * 0.4), Math.max(u + s * half, u + s * half * 0.4), z, z + h, p.lit('#d98f4a'));
    } else {
      wall(u - half, u + half, z, z + h, p.col(o.glass ?? '#6f93a8', f * (p.night ? 0.6 : 0.92 + roll * 0.16)));
      if (!p.night) wall(u - half, u + half, z + h * 0.62, z + h, p.col('#a9cbd8', f * (0.95 + roll * 0.12)));
    }
    if (p.B >= 56) wall(u - half, u + half, z + h * 0.58, z + h * 0.58 + 0.007, p.col(o.frame ?? '#fffaf0', f));
    wall(u - half - 0.02, u + half + 0.02, z - 0.02, z - 0.008, p.col('#cdbf9f', f));
    if (o.rail) { wall(u - half - 0.018, u + half + 0.018, z - 0.008, z + h * 0.33, p.rgba('#262b2f', 0.72, f), d); wall(u - half - 0.022, u + half + 0.022, z + h * 0.33, z + h * 0.33 + 0.009, p.col('#262b2f', f), d); }
    if (o.awning && p.visible(side)) p.awning(side, plane, u - half - 0.02, u + half + 0.02, z + h + 0.03, 0.07, o.awning, 4);
  }
}

// A steep roof that flares at its eaves, with dormers along the sides the camera can see. `sides`
// gives a side its own slope: 0 where it meets a neighbor.
interface Mansard { hex: string; inset: number; sides?: Partial<Record<Side, number>>; dormers?: (s: Side) => number; dw?: number; dh?: number; dz?: number; eye?: boolean; shut?: boolean; crest?: boolean; salt?: number }
const ACROSS: Readonly<Record<Side, Side>> = { n: 's', s: 'n', e: 'w', w: 'e' };
function mansard(p: Painter, x: number, y: number, z: number, w: number, d: number, h: number, o: Mansard): void {
  const r = p.vrect(x, y, w, d), L = p.left as Side, R = p.right as Side, slope = (s: Side) => o.sides?.[s] ?? o.inset, N = 6, uplit = (t: number) => (o.shut ? 0 : 0.8 * (1 - t) ** 1.4);
  const run = (t: number) => 1 - (1 - t) ** 2.1, [iL, iR, iA, iB] = [slope(L), slope(R), slope(ACROSS[R]), slope(ACROSS[L])];
  const ring = (t: number) => { const q = run(t); return { a0: r.a0 + iA * q, a1: r.a1 - iR * q, b0: r.b0 + iB * q, b1: r.b1 - iL * q, z: z + h * t }; };
  for (let i = 0; i < N; i++) {
    const u = ring(i / N), v = ring((i + 1) / N), lift = 0.16 * (1 - i / (N - 1));
    p.vpoly([u.a0, u.b1, u.z, u.a1, u.b1, u.z, v.a1, v.b1, v.z, v.a0, v.b1, v.z], flood(p, o.hex, 0.92 + lift, uplit(i / N)));
    p.vpoly([u.a1, u.b0, u.z, u.a1, u.b1, u.z, v.a1, v.b1, v.z, v.a1, v.b0, v.z], flood(p, o.hex, 0.68 + lift, uplit(i / N)));
    if (i && p.B >= 48) p.vpoly([u.a0, u.b1, u.z, u.a1, u.b1, u.z, u.a1, u.b0, u.z, u.a1, u.b0, u.z + 0.006, u.a1, u.b1, u.z + 0.006, u.a0, u.b1, u.z + 0.006], p.rgba('#17382e', 0.2));
  }
  const top = ring(1), hip: number[] = [];
  for (let i = 0; i <= N; i++) { const q = ring(i / N); hip.push(q.a1, q.b1, q.z); }
  const g = ctx(p); g.strokeStyle = p.col(mix(o.hex, '#ffffff', 0.35)); g.lineWidth = pen(p, 0.012, 0.7); g.beginPath();
  for (let i = 0; i < hip.length; i += 3) { const X = p.sx(hip[i], hip[i + 1]), Y = p.sy(hip[i], hip[i + 1], hip[i + 2]); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
  g.stroke();
  p.vflat(top.a0, top.b0, top.z, top.a1 - top.a0, top.b1 - top.b0, p.col(mix(o.hex, '#5f6f6c', 0.45), 1.04));
  const dw = o.dw ?? 0.11, dh = o.dh ?? 0.16, dz = o.dz ?? 0.05;
  for (const [s, right, incline] of [[L, false, iL], [R, true, iR]] as const) {
    const lo = right ? r.b0 : r.a0, hi = right ? r.b1 : r.a1, n = o.dormers?.(s) ?? 0;
    if (!incline) continue;
    const at = (u: number, off: number, zz: number): P3 => (right ? [r.a1 - off, u, zz] : [u, r.b1 - off, zz]), back = (zz: number) => incline * run((zz - z) / h);
    const front = right ? 0.72 : 0.92, cheek = right ? 0.92 : 0.72, zb = z + dz, zt = zb + dh, za = zt + 0.05, f = back(zb) * 0.5;
    for (let k = 0; k < n; k++) {
      const u = lo + (hi - lo) * (k + 0.5) / n, half = dw / 2, on = staffLit(p) && !o.shut && hash01(k * 7 + (o.salt ?? 0), s.charCodeAt(0), p.seed) < 0.6, eave = half + 0.016;
      p.vpoly([...at(u + half, f, zb), ...at(u + half, f, zt), ...at(u + half, back(zt), zt), ...at(u + half, back(zb), zb)], p.col('#efe3cb', cheek));
      p.vpoly([...at(u - eave, f - 0.014, zt), ...at(u, f - 0.014, za), ...at(u, back(za), za), ...at(u - eave, back(zt), zt)], p.col(o.hex, 0.98));
      p.vpoly([...at(u + eave, f - 0.014, zt), ...at(u, f - 0.014, za), ...at(u, back(za), za), ...at(u + eave, back(zt), zt)], p.col(o.hex, 0.8));
      p.vpoly([...at(u - half, f, zb), ...at(u + half, f, zb), ...at(u + half, f, zt), ...at(u, f, za - 0.008), ...at(u - half, f, zt)], p.col('#fffaf0', front));
      p.vpoly([...at(u - half * 0.58, f, zb + 0.018), ...at(u + half * 0.58, f, zb + 0.018), ...at(u + half * 0.58, f, zt - 0.02), ...at(u, f, zt + 0.004), ...at(u - half * 0.58, f, zt - 0.02)],
        on ? p.lit(LAMPLIGHT[(k + 1) % 5]) : p.col(o.shut ? '#a9b0ad' : '#6f93a8', front * (p.night ? 0.7 : 1.05)));
    }
    if (o.eye) {
      const zc = z + h * 0.72, u = (lo + hi) / 2, e: number[] = [], q: number[] = [], oc = back(zc) - 0.02;
      for (let i = 0; i < 14; i++) { const c = Math.cos(i / 14 * TAU), v = Math.sin(i / 14 * TAU); e.push(...at(u + c * 0.062, oc, zc + v * 0.075)); q.push(...at(u + c * 0.04, oc, zc + v * 0.05)); }
      p.vpoly(e, p.col('#fffaf0', front)); p.vpoly(q, staffLit(p) && !o.shut ? p.lit('#ffe7a3') : p.col('#6f93a8', front));
    }
  }
  if (o.crest) {
    const iron = p.col('#2f3b38'), lw = pen(p, 0.007), hx = [top.a0, top.b1, top.a1, top.b1, top.a1, top.b0];
    g.strokeStyle = iron; g.lineWidth = lw; g.beginPath();
    for (let i = 0; i < 2; i++) {
      const [a, b, c, e] = hx.slice(i * 2, i * 2 + 4), n = Math.max(3, Math.round((Math.abs(c - a) + Math.abs(e - b)) / 0.05));
      g.moveTo(p.sx(a, b), p.sy(a, b, top.z + 0.035)); g.lineTo(p.sx(c, e), p.sy(c, e, top.z + 0.035));
      for (let k = 0; k <= n; k++) { const s = a + (c - a) * k / n, t = b + (e - b) * k / n; g.moveTo(p.sx(s, t), p.sy(s, t, top.z)); g.lineTo(p.sx(s, t), p.sy(s, t, top.z + (k % 2 ? 0.05 : 0.066))); }
    }
    g.stroke();
  }
}

const BELLHOP: Act = { shirt: '#d5302b', legs: '#23262c', hat: '#d5302b', cap: 'pillbox', h: 0.21, lamp: 0.55 };

// The way in: a revolving door in a glass porch against the wall at y = y0. Scene 1 is what's stuck in it.
function porch(m: DistrictModel, cx: number, y0: number, st: Stage, now: Showing, frame: string): void {
  const jam = now.scene === 1, crew = jam && !st.closed, heave = crew ? [0, 0.012, 0.018, 0.006][now.frame] : 0;
  const x0 = cx - 0.34, x1 = cx + 0.34, yf = y0 + 0.26, yc = y0 + 0.28, R = 0.175, top = 0.4;
  m.add(x0, y0, 0, x1, y0 + (jam ? 0.97 : 0.5), 0.5, (p) => {
    const on = staffLit(p) && !st.closed, metal = p.col(frame, 1.05), lw = pen(p, 0.014, 0.9), east = p.visible('e');
    p.wall('s', y0, cx - 0.29, cx + 0.29, 0, 0.42, on ? p.lit('#ffcf80') : p.col(st.closed ? '#3b3a3a' : '#5b4636', p.shadeOf('s')));
    if (!st.closed) for (let k = 0; k < 5; k++) p.disc(cx - 0.2 + k * 0.1, y0 + 0.004, 0.34 - 0.03 * (k % 2), 0.02, on ? p.lit('#fffbe6') : p.col('#ffdf9a'));
    p.flat(cx - 0.29, y0, 0.004, 0.58, 0.27, p.col('#e9ddc4')); p.flat(cx - 0.13, y0, 0.005, 0.26, 0.5, p.col('#b8272a'));
    if (on) glowAt(p, cx, y0 + 0.3, 0.1, 0.7, '#ffce86', 0.4);
    if (crew) for (const s of [-1, 1]) actor(p, cx + s * 0.13, y0 + 0.07 - heave, 0, 3 + s, { ...BELLHOP, lean: [0, 0.32], arms: [[0, 0.42, -0.06], [0, 0.42, -0.02]] });
    const glass = (side: Side, plane: number, a: number, b: number): void => {
      p.wall(side, plane, a, b, 0, 0.42, on ? clear('#ffe6b0', 0.16) : p.rgba('#d5eef3', p.night ? 0.1 : 0.2));
      const [ax, ay] = onWall(side, plane, a), [bx, by] = onWall(side, plane, b);
      p.strokePoly([ax, ay, 0, ax, ay, 0.42, bx, by, 0.42, bx, by, 0], metal, lw, false);
    };
    // The drum: its far half, its leaves, whatever is inside, then its near half and crown.
    const rim = (a: number, z: number, q = R): P3 => [cx + Math.cos(a) * q, yc + Math.sin(a) * q, z];
    const pane = (a0: number, a1: number): void => {
      const v: number[] = [], e: number[] = [];
      for (let i = 0; i <= 5; i++) { v.push(...rim(a0 + (a1 - a0) * i / 5, 0.01)); e.push(...rim(a1 + (a0 - a1) * i / 5, top)); }
      p.poly([...v, ...e], on ? clear('#fff0c8', 0.24) : p.rgba('#e3f4f7', p.night ? 0.14 : 0.36));
      for (const a of [a0, a1]) p.line(...rim(a, 0), ...rim(a, top), metal, lw);
    };
    glass(east ? 'w' : 'e', east ? cx - 0.29 : cx + 0.29, y0, yf);
    p.disc(cx, yc, 0.006, R, p.col(frame, 0.8)); p.disc(cx, yc, 0.007, R * 0.9, p.col('#8f2023'));
    const wings = [[-0.66, 0.66], [Math.PI - 0.66, Math.PI + 0.66]];
    const [far, close] = near(p, cx + 1, y0) > near(p, cx, y0) ? [wings[1], wings[0]] : wings;
    pane(far[0], far[1]);
    const tip = (a: number): number => { const [x, y] = rim(a, 0); return near(p, x, y); };
    for (const a of (jam ? [-2.5, -0.65] : [0, 1, 2, 3].map((k) => (k + now.turn) * Math.PI / 2)).sort((s, t) => tip(s) - tip(t))) {
      const e = rim(a, 0, R * 0.94);
      p.poly([cx, yc, 0.01, e[0], e[1], 0.01, e[0], e[1], top, cx, yc, top], on ? clear('#fff4d6', 0.42) : p.rgba('#cfe8ee', p.night ? 0.2 : 0.55));
      p.strokePoly([cx, yc, 0.01, e[0], e[1], 0.01, e[0], e[1], top, cx, yc, top], metal, lw * 0.8, true);
    }
    if (!jam) pane(close[0], close[1]);
    glass('s', yf, cx - 0.29, cx - R); glass('s', yf, cx + R, cx + 0.29); glass(east ? 'e' : 'w', east ? cx + 0.29 : cx - 0.29, y0, yf);
    p.box(cx - 0.3, y0, 0.42, 0.6, 0.27, 0.03, frame, { top: '#8a7a55' });
    if (jam) {
      grandPiano(p, cx, y0 + 0.87 - heave, 0.37, 0.6);
      pane(close[0], close[1]);
    }
    p.cylinder(cx, yc, top, top + 0.06, R * 1.05, frame, true);
    if (on) p.disc(cx, yc, top + 0.061, R * 0.5, p.lit('#ffe7a3'));
    if (crew) for (const s of [-1, 1]) actor(p, cx + s * 0.125, y0 + 0.95 - heave, 0, 8 + s, { ...BELLHOP, lean: [0, -0.34], arms: [[-0.04, -0.4, -0.04], [0.04, -0.4, -0.02]] });
  });
}

const CREAM = '#fff0d3', TRIM = '#fffaf0', COPPER = '#3f9d7f', RED = '#d1322d', GOLD = '#e5b84c';

// The old hotel: cream stone under a steep copper-green roof, three pavilions and a red canopy.
function grandHotel(m: DistrictModel, st: Stage, now: Showing): void {
  const shut = st.closed, fh = 0.27, ground = 0.4, floors = (n: number): number => ground + 0.03 + n * fh + 0.05;
  const wing = (x: number, y: number, w: number, d: number, n: number, nx: number, ny: number, salt: number, roof: (p: Painter, z: number) => void, rise: number, center = false): void => {
    const z = floors(n);
    m.add(x, y, 0, x + w, y + d, z, (p) => stack(p, x, y, 0, w, d, [
      { h: ground, hex: '#e6d9bf', wall: (q, s, pl, lo, hi) => {
        const f = q.shadeOf(s), cols = s === 'n' || s === 's' ? nx : ny;
        q.wall(s, pl, lo, hi, 0, 0.055, q.col('#bba98a', f));
        if (!shut) wash(q, s, pl, lo, hi, 0, 0.4, '#ffb45a', 0.42);
        if (q.B >= 48) for (const jz of [0.13, 0.205, 0.28, 0.355]) q.wall(s, pl, lo, hi, jz, jz + 0.007, q.rgba('#b9a57f', 0.55, f));
        if (center && s === 's') { sashes(q, s, pl, lo, lo + 0.12, 0.1, 0.2, 1, salt, { w: 0.07, lit: 1, shut }); sashes(q, s, pl, hi - 0.12, hi, 0.1, 0.2, 1, salt + 3, { w: 0.07, lit: 1, shut }); }
        else sashes(q, s, pl, lo, hi, 0.09, 0.2, cols, salt, { w: 0.115, lit: 0.9, shut, awning: shut ? undefined : RED });
      } },
      { h: 0.03, hex: TRIM, out: 0.022 },
      { h: n * fh, hex: CREAM, wall: (q, s, pl, lo, hi) => {
        const f = q.shadeOf(s), cols = s === 'n' || s === 's' ? nx : ny;
        if (!shut) wash(q, s, pl, lo, hi, 0.43, 0.43 + n * fh * 0.8, '#ffa94a', 0.62);
        if (w > 0.5 && q.B >= 48) for (let k = 0; k < n * 3; k++) for (const [a, b] of [[lo, lo + (k % 2 ? 0.05 : 0.035)], [hi - (k % 2 ? 0.05 : 0.035), hi]]) q.wall(s, pl, a, b, 0.434 + k * fh / 3, 0.434 + (k + 0.86) * fh / 3, q.rgba('#e2cfa6', 0.6, f));
        for (let k = 0; k < n; k++) sashes(q, s, pl, lo + 0.03, hi - 0.03, ground + 0.075 + k * fh, 0.165, cols, salt + k * 31, { w: 0.092, shut, rail: k === 0 || k === n - 1 });
      } },
      { h: 0.018, hex: '#cbbb99', out: 0.012 },
      { h: 0.032, hex: TRIM, out: 0.045 },
    ]));
    m.add(x, y, z, x + w, y + d, z + rise, (p) => {
      if (!shut && staffLit(p)) for (const s of ['n', 'e', 's', 'w'] as const) if (p.visible(s)) {
        const [pl, lo, hi] = span(s, x - 0.045, y - 0.045, w + 0.09, d + 0.09), [ax, ay] = onWall(s, pl, lo), [bx, by] = onWall(s, pl, hi);
        beads(p, [ax, ay, z - 0.012, bx, by, z - 0.012], 0.062, '#ffcf73', 0.008);
      }
      roof(p, z);
    });
    m.mark(x, y, w, d, z + rise * 0.86);
  };
  const pavilion = (x: number, salt: number): void => wing(x, 0.1, 0.64, 1.02, 5, 3, 4, salt, (p, z) => {
    mansard(p, x - 0.03, 0.07, z, 0.7, 1.08, 0.6, { hex: COPPER, inset: 0.19, dormers: (s) => (s === 'n' || s === 's' ? 2 : 3), dw: 0.13, dh: 0.17, eye: true, shut, crest: true, salt });
    if (!shut) flag(p, x + 0.32, 0.61, z + 0.6, 0.3, 0.2, 0.13, salt % 2 ? ['#fffaf0', '#2f80ed'] : ['#2f80ed', '#fffaf0'], now.turn, salt);
  }, 0.93);
  const link = (x: number, salt: number): void => wing(x, 0.2, 0.34, 0.84, 5, 2, 3, salt, (p, z) => {
    mansard(p, x, 0.17, z, 0.34, 0.9, 0.36, { hex: COPPER, inset: 0.14, sides: { e: 0, w: 0 }, dormers: (s) => (s === 'n' || s === 's' ? 2 : 0), dw: 0.11, dh: 0.15, shut, salt });
    stack(p, x + 0.12, 0.5, z + 0.36, 0.1, 0.22, [{ h: 0.12, hex: '#e6d9bf' }, { h: 0.02, hex: TRIM, out: 0.012 }]);
  }, 0.52);
  pavilion(0.1, 4); link(0.74, 11);
  wing(1.08, 0.13, 0.84, 1.07, 6, 5, 5, 21, (p, z) => {
    mansard(p, 1.05, 0.1, z, 0.9, 1.13, 0.66, { hex: COPPER, inset: 0.23, dormers: (s) => (s === 'n' || s === 's' ? 3 : 3), dw: 0.15, dh: 0.2, eye: true, shut, crest: true, salt: 9 });
    const zt = z + 0.66;
    stack(p, 1.4, 0.565, zt, 0.2, 0.2, [{ h: 0.03, hex: TRIM, out: 0.02 }, { h: 0.12, hex: TRIM, wall: (q, s, pl, lo, hi) => q.wall(s, pl, lo + 0.04, hi - 0.04, zt + 0.045, zt + 0.135, staffLit(q) && !shut ? q.lit('#ffe7a3') : q.col('#6f93a8', q.shadeOf(s))) }, { h: 0.02, hex: TRIM, out: 0.02 }]);
    p.dome(1.5, 0.665, zt + 0.17, 0.115, COPPER);
    if (!shut) flag(p, 1.5, 0.665, zt + 0.26, 0.26, 0.26, 0.15, [RED, TRIM, RED], now.turn, 2);
  }, 1.2, true);
  link(1.92, 13); pavilion(2.26, 5);
  porch(m, 1.5, 1.2, st, now, GOLD);
  // The canopy over the door: a red vault with a gold crown on its end.
  for (const s of [-1, 1]) m.add(1.5 + s * 0.4 - 0.018, 1.62, 0, 1.5 + s * 0.4 + 0.018, 1.656, 0.5, (p) => p.cylinder(1.5 + s * 0.4, 1.638, 0, 0.5, 0.016, GOLD, false));
  m.add(1.06, 1.2, 0.5, 1.94, 1.68, 0.78, (p) => {
    const y0 = 1.2, y1 = 1.67, n = 12, at = (k: number): P2 => { const t = Math.PI * (1 - k / n); return [1.5 + Math.cos(t) * 0.43, 0.54 + Math.sin(t) * 0.2]; };
    const order = Array.from({ length: n }, (_, k) => k), flip = near(p, 2, 1) < near(p, 1, 1);
    for (const k of flip ? order.reverse() : order) {
      const [ax, az] = at(k), [bx, bz] = at(k + 1), t = Math.PI * (1 - (k + 0.5) / n), c = Math.cos(t), v = Math.sin(t), f = (Math.abs(c) * p.shadeOf(c > 0 ? 'e' : 'w') + v * 1.04) / (Math.abs(c) + v);
      p.poly([ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az], flood(p, k % 3 === 1 ? '#e4463d' : RED, f, shut ? 0 : 0.45));
    }
    const arch = Array.from({ length: n + 1 }, (_, k) => at(k)), glow = shut ? 0 : 0.95;
    if (p.visible('s')) {
      wallShape(p, 's', y1, [...arch.flat(), 1.93, 0.5, 1.07, 0.5], flood(p, RED, 0.95, glow));
      wallShape(p, 's', y1, [1.07, 0.5, 1.93, 0.5, 1.93, 0.545, 1.07, 0.545], flood(p, GOLD, 1, glow));
      for (let k = 0; k < 11; k++) wallShape(p, 's', y1, [1.07 + k * 0.86 / 11, 0.502, 1.07 + (k + 1) * 0.86 / 11, 0.502, 1.07 + (k + 0.5) * 0.86 / 11, 0.462], flood(p, k % 2 ? RED : GOLD, 1, glow));
      wallShape(p, 's', y1, [1.41, 0.58, 1.59, 0.58, 1.62, 0.69, 1.55, 0.635, 1.5, 0.715, 1.45, 0.635, 1.38, 0.69], staffLit(p) && !shut ? p.lit('#ffdf80') : p.col(GOLD, 1.08));
      bulbs(p, 's', y1, arch.flat(), 0.075, now.turn, '#ffe7a3', !shut);
    }
    for (const s of ['e', 'w'] as const) if (p.visible(s)) p.wall(s, s === 'e' ? 1.93 : 1.07, y0, y1, 0.5, 0.545, flood(p, GOLD, p.shadeOf(s), glow * 0.7));
  });
  m.shade(1.07, 1.2, 0.86, 0.47, 0.6);
}

type Bed = readonly [number, number, number];   // x, y and the angle it looks along
const DOORMAN: Act = { shirt: '#23407a', legs: '#1d2230', hat: '#1d2230', cap: 'top', coat: true, h: 0.22, arms: [[0, 0.1, -0.3], [0.2, 0.1, 0.42]] };

// The loungers and who has them. At dawn every one has a towel and nobody.
function sunDeck(m: DistrictModel, st: Stage, beds: readonly Bed[], seed: number): void {
  if (!st.closed) beds.forEach(([x, y, a], k) => {
    const taken = !st.event && hash01(k, 3, seed) < (st.busy ? 0.92 : 0.42);
    sunbed(m, x, y, a, st.event || taken ? TOWELS[(k * 3 + (k >> 2)) % 7] : null, taken ? k + 1 : 0);
  });
}
// Someone arriving or leaving, with a case at their side.
function guest(m: DistrictModel, x: number, y: number, k: number): void {
  m.add(x - 0.045, y - 0.03, 0, x + 0.045, y + 0.03, 0.2, (p) => {
    figure(p, x - 0.018, y, 0, k * 7 + 1, k % 3 ? {} : { hat: '#f3dfae' });
    p.box(x + 0.012, y - 0.012, 0.008, 0.03, 0.024, 0.05, ['#b4483a', '#2f7f86', '#7a4a2c', '#8f3d5a', '#3f6fb5'][k % 5]);
  });
}
// Clipped box in a white tub: a ball on a stem or a cone.
function topiary(m: DistrictModel, x: number, y: number, cone: boolean, s = 1): void {
  m.add(x - 0.04, y - 0.04, 0, x + 0.04, y + 0.04, 0.33 * s, (p) => {
    p.box(x - 0.034, y - 0.034, 0, 0.068, 0.068, 0.055, '#f3ece0', { top: '#6b5138' });
    if (!cone) { p.line(x, y, 0.05, x, y, 0.16 * s, p.col('#6b4a2f'), pen(p, 0.014)); p.blob(x, y, 0.2 * s, 0.065 * s, '#3f8f45'); return; }
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0.06), T = p.Y(x, y, 0.32 * s), R = 0.056 * p.S;
    for (const [d, f] of [[-1, 1.12], [1, 0.8]]) { g.beginPath(); g.moveTo(X, T); g.lineTo(X + d * R, Y); g.quadraticCurveTo(X + d * R * 0.5, Y + R * 0.5, X, Y + R * 0.5); g.closePath(); g.fillStyle = p.col('#3f8f45', f); g.fill(); }
  });
  m.softShadow(x, y, 0.05, 0.2);
}
// A post with a pair of globes.
function globes(m: DistrictModel, x: number, y: number, h = 0.34): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, h + 0.05, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, h), w = 0.042 * p.B, iron = p.col('#33413d');
    p.line(x, y, 0, x, y, h, iron, pen(p, 0.016, 1)); p.line(x, y, 0, x, y, 0.05, iron, pen(p, 0.03, 1.4));
    g.strokeStyle = iron; g.lineWidth = pen(p, 0.01); g.beginPath(); g.moveTo(X - w, Y); g.quadraticCurveTo(X, Y + w * 0.7, X + w, Y); g.stroke();
    if (p.night) glowAt(p, x, y, h, 0.15, '#ffe2a0', 0.5);
    for (const [dx, dy] of [[-w, 0], [w, 0], [0, -w * 0.5]]) { g.fillStyle = p.night ? p.lit('#fff3c8') : p.col('#fffdf4'); g.beginPath(); g.arc(X + dx, Y + dy - 0.01 * p.B, Math.max(0.9, 0.017 * p.B), 0, TAU); g.fill(); }
  });
  m.pool(x, y, 0.36, 0.34);
}
// A formal bed: lawn inside a clipped hedge, with a ribbon of flowers and topiary.
function parterre(m: DistrictModel, x: number, y: number, w: number, d: number): void {
  const t = 0.035, h = 0.06, green = '#3f8a43', top = '#57a64f';
  m.box(x, y, 0, w, t, h, green, { top }); m.box(x, y + d - t, 0, w, t, h, green, { top });
  m.box(x, y + t, 0, t, d - 2 * t, h, green, { top }); m.box(x + w - t, y + t, 0, t, d - 2 * t, h, green, { top });
  m.add(x + 0.05, y + d - 0.11, 0, x + w - 0.05, y + d - 0.05, 0.05, (p) => {
    const n = Math.round((w - 0.1) / 0.035);
    for (let k = 0; k < n; k++) p.disc(x + 0.065 + (w - 0.13) * k / (n - 1), y + d - 0.09 + 0.018 * (k % 2), 0.03, 0.02, p.col(k % 2 ? '#ff5b6e' : '#ffd0d8'));
  });
  for (let k = 0; k < 3; k++) topiary(m, x + w * (k + 0.5) / 3, y + 0.12, k !== 1);
}

function grandForecourt(m: DistrictModel, st: Stage, now: Showing): void {
  const shut = st.closed, dawn = st.event, awake = !shut && !dawn, pool: P2[] = [];
  for (let k = 0; k <= 10; k++) pool.push([0.98 - Math.sin(k / 10 * Math.PI) * 0.18, 2.36 + 0.33 * k / 10]);
  for (let k = 0; k <= 10; k++) pool.push([2.02 + Math.sin(k / 10 * Math.PI) * 0.18, 2.69 - 0.33 * k / 10]);
  lot(m, '#c9bca3', (p) => {
    p.flat(0.03, 0.03, 0.002, 2.94, 1.25, p.col(C.lawn));
    p.flat(0.06, 1.2, 0.003, 2.88, 0.5, p.col('#f0e5ce'));
    p.flat(0.42, 2.07, 0.003, 2.16, 0.9, p.col('#f0e5ce')); p.flat(0.45, 2.1, 0.004, 2.1, 0.87, p.col('#f6e3b9'));
    lines(p, [0.06, 1.7, 2.94, 1.7, 0.42, 2.07, 2.58, 2.07, 0.42, 2.07, 0.42, 2.97, 2.58, 2.07, 2.58, 2.97], 0.005, '#a99b80', 0.014);
    // The carpet runs from the door over the drive to the water.
    p.flat(1.37, 1.6, 0.005, 0.26, 0.1, p.col('#b8272a')); p.flat(1.4, 2.08, 0.005, 0.2, 0.24, p.col('#e6cf9b'));
    for (let k = 0; k < 6; k++) p.flat(1.36, 1.74 + k * 0.053, 0.0045, 0.28, 0.026, p.col('#e9dfca'));
    if (!shut) spill(p, 1.5, 2.52, 1.25, '#3fd6ea', 0.42);
    basin(p, pool, now.turn, 5, { dawn, cover: shut ? '#6d8494' : undefined });
  });
  m.pool(1.5, 1.75, 0.8, 0.42, true);
  for (const x of [0.13, 2.0]) parterre(m, x, 1.24, 0.87, 0.36);
  const beds: Bed[] = [];
  for (let k = 0; k < 14; k++) for (const [y, a] of [[2.215, Math.PI / 2], [2.845, -Math.PI / 2]]) if (a < 0 || Math.abs(k - 6.5) > 2) beds.push([0.55 + k * 0.146, y, a]);
  for (const y of [2.42, 2.53, 2.64]) beds.push([0.6, y, 0], [2.4, y, Math.PI]);
  sunDeck(m, st, beds, 8);
  if (!shut) for (let k = 0; k < 7; k++) for (const y of [2.115, 2.955]) if (y > 2.5 || Math.abs(k - 3) > 1) parasol(m, 0.623 + k * 0.292, y, 0.105, k % 2 ? '#2f80ed' : RED, !dawn);
  for (const [x, y] of [[1.02, 1.66], [1.98, 1.66], [0.38, 2.12], [2.62, 2.12]]) globes(m, x, y);
  if (shut) return;
  sedan(m, 2.76, 2.42, 2, '#ffc21f', { taxi: true });
  sedan(m, 0.24, 2.5, 0, '#8e2f3c');
  if (!awake) return;
  for (let k = 0; k < (st.busy ? 11 : 5); k++) swimmer(m, 0.95 + hash01(k, 1, 4) * 1.1, 2.42 + hash01(k, 2, 4) * 0.2, k, now.turn);
  trolley(m, 1.02, 1.8, 1);
  cast(m, 0.9, 1.8, 2, { ...BELLHOP, arms: [[0.3, 0, -0.05], [0.3, 0, 0]] });
  cast(m, 1.93, 1.77, 5, DOORMAN);
  guest(m, 2.1, 1.68, 3); guest(m, 0.66, 1.74, 4);
  if (st.busy) {
    sedan(m, 2.26, 1.89, 1, '#ffc21f', { taxi: true }); sedan(m, 0.66, 1.93, 1, '#23262c', { L: 0.52 });
    trolley(m, 2.5, 1.69, 2); cast(m, 2.38, 1.69, 4, { ...BELLHOP, arms: [[0.3, 0, -0.05], [0.3, 0, 0]] });
    ([[0.3, 1.68], [0.46, 1.74], [2.26, 1.69], [2.66, 1.76], [2.8, 1.7], [0.16, 1.76], [1.24, 1.78], [1.26, 2.12], [1.72, 2.13], [1.75, 1.92], [1.2, 1.94], [2.68, 2.72], [2.84, 2.8], [2.7, 2.88]] as const).forEach(([x, y], k) => {
      if (now.scene === 1 && Math.abs(x - 1.5) < 0.42) return;
      if (k % 3 === 2) cast(m, x, y, k + 20, { arms: [[0.1, 0.1, 0.35], [0, 0.1, -0.3]] }); else guest(m, x, y, k + 5);
    });
  }
}

// A palm: a leaning trunk and a crown of fronds that stir with the loop.
function palm(m: DistrictModel, x: number, y: number, h: number, seed: number, turn: number, z0 = 0): void {
  m.add(x - 0.03, y - 0.03, z0, x + 0.03, y + 0.03, z0 + h + 0.08, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z0), bend = (hash01(seed, 1, 3) - 0.5) * 0.3 * h * p.B, T = [X + bend + 0.007 * p.B * sway(turn, seed), Y - h * p.zk], R = (0.17 + 0.03 * hash01(seed, 2, 3)) * p.B, n = 9;
    g.lineCap = 'round';
    for (const [w, hex, off] of [[0.036, '#8f6d46', 0], [0.016, '#c49c68', -0.006]] as const) {
      g.strokeStyle = p.col(hex); g.lineWidth = pen(p, w, 1); g.beginPath(); g.moveTo(X + off * p.B, Y); g.quadraticCurveTo(X + bend * 0.15 + off * p.B, Y - h * p.zk * 0.55, T[0] + off * p.B, T[1]); g.stroke();
    }
    g.lineCap = 'butt';
    Array.from({ length: n }, (_, k) => (k + 0.5 + hash01(seed, 4, 3)) / n * TAU).sort((a, b) => Math.sin(a) - Math.sin(b)).forEach((a, k) => {
      const c = Math.cos(a), s = Math.sin(a), stir = 0.05 * R * sway(turn, seed + k), tip = [T[0] + c * R + stir, T[1] + s * R * 0.42 + R * 0.34], mid = [T[0] + c * R * 0.6, T[1] + s * R * 0.25 - R * 0.3];
      g.fillStyle = p.col(k < 3 ? '#2f8a48' : k < 6 ? '#3fa552' : '#5cc063'); g.beginPath(); g.moveTo(T[0], T[1]);
      g.quadraticCurveTo(mid[0], mid[1] - R * 0.08, tip[0], tip[1]); g.quadraticCurveTo(mid[0] + c * R * 0.02, mid[1] + R * 0.26, T[0], T[1]); g.fill();
    });
    g.fillStyle = p.col('#7a5230'); for (const d of [-1, 0, 1]) { g.beginPath(); g.arc(T[0] + d * 0.018 * p.B, T[1] + 0.014 * p.B, 0.012 * p.B, 0, TAU); g.fill(); }
  });
  m.softShadow(x, y, 0.13, h * 0.9);
}

// The resort: a crescent of white balconies that climbs like a wave, terrace by terrace.
const BAY = { x: 1.5, y: 1.74, front: 1.1, back: 1.6, half: 62 * Math.PI / 180, n: 30, z: 0.42, fh: 0.22, floors: 12 } as const;
const bay = (i: number, r: number): [number, number] => { const a = BAY.half * (2 * i / BAY.n - 1); return [BAY.x + Math.sin(a) * r, BAY.y - Math.cos(a) * r]; };
// How many of the crescent's bays have a floor `f`: the wave runs down from its crest in the west.
const crest = Array.from({ length: BAY.n }, (_, s) => { const t = Math.min(1, Math.max(0, ((s + 0.5) / BAY.n - 0.2) / 0.8)); return Math.round(3.6 + (BAY.floors - 3.6) * (1 - t * t * (3 - 2 * t))); });
const reach = (f: number): number => { let s = 0; while (s < BAY.n && crest[s] > f) s++; return s; };

function crescent(p: Painter, st: Stage, turn: number): void {
  const { n, front, back, z: z0, fh, floors } = BAY, on = staffLit(p) && !st.closed, frontal = near(p, 0, 1) > near(p, 0, 0), lw = pen(p, 0.007), water = on ? p.lit('#43d3e6') : p.col(st.closed ? '#8fb3bf' : '#5fd8ea');
  const lip = (i: number, f: number) => front - 0.035 - 0.05 * (1 + Math.sin((i / n * 2.6 - f * 0.105) * TAU)), rear = (i: number, f: number) => back + 0.03 + 0.012 * (1 + Math.sin((i / n * 2.6 + f * 0.105) * TAU));
  for (let f = 0; f <= floors; f++) {
    const z = z0 + f * fh, below = f ? reach(f - 1) : n, here = f < floors ? reach(f) : 0, plate: P2[] = [], rooms: P2[] = [];
    for (let i = 0; i <= below; i++) plate.push(bay(i, rear(i, f)));
    for (let i = below; i >= 0; i--) plate.push(bay(i, lip(i, f)));
    const edges = facets(p, plate), hue = mix('#27dfe6', '#b07bff', f / floors);
    for (const q of edges) upright(p, q.a, q.b, z, z + 0.045, on ? p.lit(hue, 0.55 + 0.5 * q.f) : p.col('#ffffff', Math.min(1.02, q.f + 0.1)));
    level(p, plate, z + 0.045, p.col('#ece6d8', 1.04));
    // Terraces where the floor above stops short: each has its own plunge pool among the planting.
    const garden = (): void => {
      if (below - here < 1) return;
      const a = here + 0.25, b = below - 0.3, zt = z + 0.047;
      if (f < floors) {
        level(p, [bay(a, back - 0.06), bay(b, back - 0.06), bay(b, back - 0.2), bay(a, back - 0.2)], zt, p.col('#4f9f4a'));
        level(p, [bay(a, front + 0.24), bay(b, front + 0.24), bay(b, front + 0.05), bay(a, front + 0.05)], zt, water);
        for (let k = 0; k < (b - a) * 2; k++) { const [x, y] = bay(a + (k + 0.5) / 2, back - 0.13); p.blob(x, y, zt + 0.035, 0.05, k % 2 ? '#4c9a47' : '#62b357'); }
      } else {
        const ring: P2[] = []; for (let i = 0; i <= 8; i++) ring.push(bay(1 + (below - 2.4) * i / 8, back - 0.09)); for (let i = 8; i >= 0; i--) ring.push(bay(1 + (below - 2.4) * i / 8, front + 0.1));
        level(p, ring, zt, water); p.strokePoly(ring.flatMap(([x, y]) => [x, y, zt]), p.col('#ffffff'), pen(p, 0.02), true);
        for (let k = 0; k < 5; k++) { const [x, y] = bay(1.6 + (below - 3.4) * k / 4, front + 0.16 + 0.2 * hash01(k, 1, 5)); p.line(x - 0.03, y, zt + 0.001, x + 0.03, y, zt + 0.001, p.rgba('#ffffff', 0.7), lw); }
      }
    };
    const [gx, gy] = bay(here + 0.5, 1.35), [hx, hy] = bay(here - 0.5, 1.35), after = near(p, gx, gy) > near(p, hx, hy);
    if (!after) garden();
    if (here) {
      for (let i = 0; i <= here; i++) rooms.push(bay(i, back));
      for (let i = here; i >= 0; i--) rooms.push(bay(i, front));
      const fins: [number, () => void][] = [];
      for (const q of facets(p, rooms)) {
        const inner = q.i > here, i = inner ? 2 * here + 1 - q.i - 1 : q.i, room = Math.floor(i / 2) + (inner ? 40 : 0), roll = hash01(room * 7 + 3, f, p.seed), end = q.i === here || q.i === 2 * here + 1;
        const glass = end ? p.col('#f7f4ec', q.f) : on && roll < 0.6 ? p.lit(LAMPLIGHT[hashInt(room, f, p.seed) % 5], 0.92 + 0.08 * (i % 2)) : st.closed && !p.night ? p.col('#8fa0a6', q.f) : p.col(mix('#2f7690', '#9fd3e0', 0.16 + 0.5 * f / floors + 0.2 * roll), q.f * (p.night ? 0.7 : 1.05));
        upright(p, q.a, q.b, z + 0.045, z + fh, glass);
        // The ends are white walls with a stair window up them.
        if (end) { const at = (t: number): P2 => [q.a[0] + (q.b[0] - q.a[0]) * t, q.a[1] + (q.b[1] - q.a[1]) * t]; upright(p, at(0.36), at(0.64), z + 0.045, z + fh, on ? p.lit(f % 3 ? '#ffe3a0' : '#ffd07a') : p.col(st.closed ? '#8fa0a6' : mix('#3f86a0', '#9fd3e0', f / floors), q.f * (p.night ? 0.7 : 1.1))); }
        if (!end && p.B >= 48) upright(p, q.a, q.b, z + fh - 0.03, z + fh, p.col('#f7f4ec', q.f * 0.92));
      }
      if (frontal) for (let i = 0; i <= here; i += 2) {
        const a = bay(i, front), b = bay(i, lip(i, f) + 0.012), s = faceShade(p, b[1] - a[1], a[0] - b[0]) ?? faceShade(p, a[1] - b[1], b[0] - a[0]) ?? 0.8;
        fins.push([near(p, ...a), () => upright(p, a, b, z + 0.045, z + fh, on ? flood(p, '#fff1d8', s, 0.4) : p.col('#fbf8f0', s))]);
      }
      for (const [, draw] of fins.sort((s, t) => s[0] - t[0])) draw();
      // Glass rails, and what hangs over them.
      for (const q of edges) if (q.i !== below && q.i !== 2 * below + 1) {
        const inner = q.i > below, i = inner ? 2 * below - q.i : q.i;
        if (i >= here) continue;
        upright(p, q.a, q.b, z + 0.045, z + 0.105, p.night ? (on ? clear(hue, 0.2) : p.rgba('#cfe6ee', 0.2)) : p.rgba('#d9f3f8', 0.55, q.f + 0.15));
        p.line(...q.a, z + 0.106, ...q.b, z + 0.106, p.col('#ffffff', q.f + 0.1), lw);
        if (!st.closed && hash01(i, f, 77) < 0.13) upright(p, q.a, [q.a[0] + (q.b[0] - q.a[0]) * 0.7, q.a[1] + (q.b[1] - q.a[1]) * 0.7], z + 0.05, z + 0.108, p.col(TOWELS[hashInt(i, f, 5) % 7], q.f + 0.1));
      }
    }
    if (after) garden();
  }
  // The glass lift up the front, and its car.
  if (frontal) {
    const [x, y] = bay(12, front - 0.17), top = z0 + crest[12] * fh + 0.06, z = z0 + 0.08 + (top - z0 - 0.4) * [0, 0.5, 1, 0.5][Math.round(turn * 4) & 3], g = ctx(p), X = p.X(x, y), R = 0.07 * p.S;
    g.fillStyle = on ? clear('#bff4ff', 0.24) : p.rgba('#cfeaf2', p.night ? 0.25 : 0.6); g.fillRect(X - R, p.Y(x, y, top), 2 * R, (top - z0) * p.zk);
    if (!st.closed) p.cylinder(x, y, z, z + 0.17, 0.056, on ? '#fff3c4' : '#ff7a4f', true);
    if (on) { glowAt(p, x, y, z + 0.09, 0.2, '#ffe9a8', 0.7); p.disc(x, y, z + 0.17, 0.05, p.lit('#fff3c4')); g.fillStyle = p.lit('#fff0bd'); g.fillRect(X - 0.05 * p.S, p.Y(x, y, z + 0.17), 0.1 * p.S, 0.17 * p.zk); }
    for (const d of [-1, 1]) { g.strokeStyle = p.col('#ffffff'); g.lineWidth = pen(p, 0.012); g.beginPath(); g.moveTo(X + d * R, p.Y(x, y, z0)); g.lineTo(X + d * R, p.Y(x, y, top)); g.stroke(); }
    p.cylinder(x, y, top, top + 0.035, 0.085, '#ffffff', true);
  }
}

function resort(m: DistrictModel, st: Stage, now: Showing): void {
  const shut = st.closed, dawn = st.event, awake = !shut && !dawn, cx = 0.92, cy = 2.24, door = 2.39, wall = 1.46;
  const shore = (a: number, dx = 0, dy = dx): [number, number] => { const k = 1 + 0.1 * Math.sin(2 * a + 0.8) + 0.07 * Math.sin(3 * a - 0.5); return [cx + Math.cos(a) * (0.58 * k + dx), cy + Math.sin(a) * (0.35 * k + dy)]; };
  const pool = Array.from({ length: 44 }, (_, k) => shore(k / 44 * TAU));
  lot(m, C.lawn, (p) => {
    const sand = Array.from({ length: 44 }, (_, k) => shore(k / 44 * TAU, 0.27, 0.3)).map(([x, y]) => [Math.max(0.05, x), Math.min(2.95, y)] as P2);
    level(p, sand, 0.003, p.col('#f8e6b8'));
    p.flat(1.78, 1.4, 0.004, 1.16, 1.57, p.col('#c9c2b6')); p.flat(1.78, 1.4, 0.0045, 1.16, 0.6, p.col('#f3eee2'));
    p.flat(2.14, 2.48, 0.005, 0.5, 0.49, p.col('#f3eee2')); p.flat(2.17, 2.51, 0.0055, 0.44, 0.46, p.col(C.lawn));
    lines(p, [1.78, 2.0, 2.94, 2.0], 0.006, '#a9a294', 0.014);
    p.flat(door - 0.12, 1.86, 0.006, 0.24, 0.14, p.col('#f2643d'));
    if (!shut) spill(p, cx, cy, 1.3, '#3fd6ea', 0.5);
    basin(p, pool, now.turn, 9, { dawn, cover: shut ? '#7b8f9b' : undefined, edge: '#fff6df' });
    p.disc(0.72, 2.2, 0.009, 0.13, p.col('#f8e6b8')); p.disc(0.72, 2.2, 0.0095, 0.09, p.col('#6cc05c'));
  });
  // The ground floor: glass under a white brow, bowed out from the crescent to meet the garden.
  const foot: P2[] = [];
  for (let i = 0; i <= BAY.n; i += 1.5) foot.push(bay(i, 1.61));
  foot.push([2.93, 1.3], [2.9, 1.38], [2.83, 1.44]);
  for (let k = 0; k <= 22; k++) foot.push([2.74 - 2.48 * k / 22, wall]);
  foot.push([0.17, 1.44], [0.1, 1.38], [0.07, 1.3]);
  m.add(0.04, 0.09, 0, 2.96, wall, BAY.z, (p) => {
    const on = staffLit(p) && !shut, brow = foot.map(([x, y]) => [1.5 + (x - 1.5) * 1.012, 0.8 + (y - 0.8) * 1.03] as P2);
    for (const q of facets(p, foot)) {
      upright(p, q.a, q.b, 0, 0.36, on ? p.lit(q.i % 3 ? '#ffdf9a' : '#ffd07a', 0.96) : p.col(shut ? '#8fa0a6' : q.i % 3 ? '#5f9fb4' : '#74b2c4', q.f * 1.05));
      if (!on && !shut) upright(p, q.a, q.b, 0.2, 0.36, p.rgba('#cdeef3', 0.35));
      upright(p, q.a, q.b, 0, 0.035, p.col('#e6dcc6', q.f)); p.line(...q.a, 0, ...q.a, 0.36, p.col('#ffffff', q.f + 0.08), pen(p, 0.012));
    }
    for (const q of facets(p, brow)) upright(p, q.a, q.b, 0.35, 0.42, on ? p.lit('#27dfe6', 0.6 + 0.4 * q.f) : p.col('#ffffff', Math.min(1, q.f + 0.1)));
    level(p, brow, 0.42, p.col('#e9dfc8'));
  });
  m.mark(0.1, 0.8, 2.8, 0.66, 0.42);
  m.add(0.04, 0.09, BAY.z, 2.96, 1.22, 3.3, (p) => crescent(p, st, now.turn));
  for (let i = 0; i < BAY.n; i += 5) {
    const ring = [0, 2.5, 5].flatMap((d) => [bay(i + d, BAY.back), bay(i + d, BAY.front)]), xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
    m.mark(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0, BAY.z + crest[i + 2] * BAY.fh);
  }
  for (const [x, k] of [[0.3, 1], [0.62, 2], [1.02, 3], [1.46, 4], [1.86, 5]]) palm(m, x, 1.36, 0.36 + 0.06 * (k % 3), k + 20, now.turn, BAY.z);
  porch(m, door, wall, st, now, '#e3ac3f');
  // A white shell of a canopy on two columns, just inside its rim and clear of a piano on its way out.
  for (const s of [-1, 1]) { const x = door + s * 0.365, y = 1.815; m.add(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, 0.5, (p) => p.line(x, y, 0, x, y, 0.5, p.col('#ffffff'), pen(p, 0.026, 1.2))); }
  m.add(door - 0.46, wall, 0.5, door + 0.46, 2.02, 0.6, (p) => {
    const pts: P2[] = [[door - 0.44, wall], [door + 0.44, wall]];
    for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI; pts.push([door + Math.cos(a) * 0.45, 1.66 + Math.sin(a) * 0.34]); }
    const on = staffLit(p) && !shut;
    for (const q of facets(p, pts)) { upright(p, q.a, q.b, 0.5, 0.56, on ? p.lit('#ff7a4f') : p.col('#f2643d', q.f + 0.06)); upright(p, q.a, q.b, 0.56, 0.585, p.col('#ffffff', q.f + 0.08)); }
    level(p, pts, 0.585, p.col('#fffdf6', 1.04));
  });
  m.shade(door - 0.4, wall, 0.8, 0.5, 0.56);
  m.pool(door, 1.9, 0.8, 0.42, true);
  const beds: Bed[] = [], N = 25;
  for (let k = 0; k < N; k++) { const a = (k + 0.5) / N * TAU, [x, y] = shore(a, 0.17, 0.18); if (y < 2.86 && x > 0.1) beds.push([x, y, Math.atan2(cy - y, (cx - x) * 0.6)]); }
  sunDeck(m, st, beds, 12);
  if (!shut) for (let k = 0; k < N; k += 2) { const [x, y] = shore((k + 1) / N * TAU, 0.27, 0.27); if (y < 2.95 && y > 1.6 && x > 0.1) parasol(m, x, y, 0.11, k % 4 ? '#e2b263' : '#f2643d', !dawn, 0, 0.33); }
  for (const [x, y, k] of [[0.72, 2.2, 1], [0.12, 1.62, 2], [1.68, 1.66, 3], [1.4, 2.9, 4], [0.14, 2.84, 5], [2.4, 2.64, 6], [2.4, 2.88, 7]]) palm(m, x, y, 0.56 + 0.08 * (k % 3), k, now.turn);
  for (const [x, y] of [[1.84, 1.55], [2.92, 1.55], [2.12, 2.94]]) globes(m, x, y);
  if (shut) return;
  sedan(m, 2.83, 2.6, 2, '#ffc21f', { taxi: true });
  if (!awake) return;
  for (let k = 0; k < (st.busy ? 12 : 5); k++) { const [x, y] = shore(hash01(k, 1, 6) * TAU, -0.2 - 0.3 * hash01(k, 2, 6), -0.12 - 0.18 * hash01(k, 3, 6)); if (Math.hypot(x - 0.72, y - 2.2) > 0.16) swimmer(m, x, y, k, now.turn); }
  trolley(m, 1.9, 1.84, 1); cast(m, 1.78, 1.84, 2, { ...BELLHOP, shirt: '#f2643d', hat: '#f2643d', arms: [[0.3, 0, -0.05], [0.3, 0, 0]] });
  cast(m, 2.82, 1.93, 5, { ...DOORMAN, shirt: '#fffaf0', legs: '#fffaf0', hat: '#23407a' });
  if (st.busy) {
    sedan(m, 1.95, 2.66, 0, '#f0f0ec', { L: 0.5 });
    // Guests at the door, on the walk and up on the terrace over the lobby.
    ([[1.92, 1.62], [2.82, 1.78], [2.88, 1.98], [2.78, 2.14], [2.3, 2.62], [2.52, 2.66], [2.46, 2.84], [1.82, 2.12]] as const).forEach(([x, y], k) => { if (now.scene !== 1 || Math.abs(x - door) > 0.35 || y > 2.5) guest(m, x, y, k + 3); });
    for (const [x, y, k] of [[0.46, 1.34, 1], [0.8, 1.4, 2], [1.2, 1.36, 3], [1.28, 1.4, 4], [1.66, 1.34, 5], [2.08, 1.36, 6], [2.18, 1.4, 7]]) cast(m, x, y, k * 5, { arms: [[0.1, 0.1, k & 1 ? 0.3 : -0.05], [0, 0.1, -0.3]], hold: k & 1 ? undefined : '#ffcf3a' }, BAY.z);
  }
}

function hotel(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  if (v === 0) { grandHotel(m, st, now); grandForecourt(m, st, now); } else resort(m, st, now);
}

export const HOTEL = defineDistrict({
  key: 'hotel', name: 'Hotel', family: 'commerce', size: 3, height: 3.3, variants: 2, frames: 4, beat: 0.45, scenes: 2,
  stages: ['Guests coming and going', 'A full house', 'Dark, the pool covered', 'Dawn, and every lounger is already taken'],
  front: 'The door, the drive and the pool deck face +y.',
  lit: 'staff',
  build: hotel,
});

// ---- Broadcast Center -------------------------------------------------------------------------------

// The two stations: whatever one has, the other has facing it, in its own color. `s` is the way
// each lies from the line between them.
interface Team { s: 1 | -1; main: string; deep: string; bright: string; pale: string; hair: string }
const TEAMS: readonly Team[] = [
  { s: -1, main: '#dd3a2f', deep: '#98231f', bright: '#ff8f57', pale: '#ffe4d5', hair: '#e9c34f' },
  { s: 1, main: '#2b70dc', deep: '#1b4593', bright: '#58c4f5', pale: '#d9eafc', hair: '#2b2018' },
];
const off = (t: Team, u: number): number => 1.5 + t.s * u;
const across = (t: Team, u0: number, u1: number): readonly [number, number] => [Math.min(off(t, u0), off(t, u1)), u1 - u0];
const RIGGER: Act = { shirt: '#ff8a1f', legs: '#3b4a63', hat: '#ffd23f', cap: 'hard', h: 0.2, lamp: 0.5 };

// A length of lattice mast from half-width r0 at z to r1 at z + h, in bays of two colors.
function lattice(p: Painter, x: number, y: number, z: number, h: number, r0: number, r1: number, hexes: readonly [string, string], bays: number, first: number, g: number): void {
  const A = p.A(x, y), B = p.Bv(x, y), k = ctx(p), lw = pen(p, 0.01, 0.75);
  const seg = (a0: number, b0: number, z0: number, a1: number, b1: number, z1: number, ink: string, w: number): void => {
    k.strokeStyle = ink; k.lineWidth = w; k.beginPath(); k.moveTo(p.sx(A + a0, B + b0), p.sy(A + a0, B + b0, z0)); k.lineTo(p.sx(A + a1, B + b1), p.sy(A + a1, B + b1, z1)); k.stroke();
  };
  for (let i = 0; i < bays; i++) {
    const a = r0 + (r1 - r0) * i / bays, b = r0 + (r1 - r0) * (i + 1) / bays, u = z + h * i / bays, v = z + h * (i + 1) / bays, hex = hexes[(i + first) & 1];
    const dim = flood(p, hex, 0.5, g * 0.7, 0.8), left = flood(p, hex, 1, g), right = flood(p, hex, 0.74, g);
    seg(-a, -a, u, b, -b, v, dim, lw); seg(-a, -a, u, -b, b, v, dim, lw); seg(-a, -a, u, -b, -b, v, dim, lw);
    p.vpoly([A - a, B + a, u, A + a, B + a, u, A + b, B + b, v, A - b, B + b, v], flood(p, hex, 0.95, g, 0.4));
    p.vpoly([A + a, B - a, u, A + a, B + a, u, A + b, B + b, v, A + b, B - b, v], flood(p, hex, 0.7, g, 0.4));
    seg(-a, a, u, b, b, v, left, lw); seg(a, a, u, -b, b, v, left, lw); seg(-b, b, v, b, b, v, left, lw);
    seg(a, a, u, b, -b, v, right, lw); seg(a, -a, u, b, b, v, right, lw); seg(b, b, v, b, -b, v, right, lw);
    seg(-a, a, u, -b, b, v, left, lw * 1.7); seg(a, -a, u, b, -b, v, right, lw * 1.7); seg(a, a, u, b, b, v, left, lw * 2);
  }
}
function beacon(p: Painter, x: number, y: number, z: number, hex: string, on: boolean): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = Math.max(1.4, 0.034 * p.S);
  if (on) glowAt(p, x, y, z, p.night ? 0.42 : 0.16, hex, p.night ? 0.85 : 0.6);
  g.fillStyle = on ? p.lit(mix(hex, '#ffffff', 0.55)) : p.col(hex, 0.8); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
}

// Each side's mast. Red has the taller one in scene 1, blue in scene 2.
function rivalMast(m: DistrictModel, t: Team, st: Stage, now: Showing, roof: number, clearZ: number): void {
  const red = t.s < 0, x = off(t, 0.23), y = 0.46, level = 2.55, grown = now.scene >= (red ? 1 : 2), top = grown ? (red ? 3.18 : 3.8) : level, coat = [t.main, '#fbf6ec'] as const;
  const lamp = !st.closed && blink(now.turn, 0.5, red ? 0 : 0.5), rig = red && grown, z0 = level - 0.17, step = (3.18 - z0) / 3, beat = now.frame & 1;
  m.add(x - 0.17, y - 0.17, roof, x + 0.17, y + 0.17, rig ? 3.56 : top + 0.07, (p) => {
    const bays = Math.round((level - roof) / 0.155);
    const rungs = (z: number, h: number, r0: number, r1: number, n: number, first = 0): void => lattice(p, x, y, z, h, r0, r1, coat, n, first, st.closed ? 0 : 0.85);
    if (!rig) rungs(roof, level - roof, 0.13, 0.05, bays); else rungs(roof, z0 - roof, 0.13, 0.057, bays - 1);
    // Two decks on the way up, with their drums.
    for (const [q, s] of [[0.36, 1], [0.62, -1]] as const) {
      const zd = roof + (level - roof) * q; p.box(x - 0.09, y - 0.09, zd, 0.18, 0.18, 0.014, '#aab2b9'); rungs(zd + 0.014, 0.12, 0.13 - 0.08 * q, 0.12 - 0.08 * q, 1, q > 0.5 ? 0 : 1);
      for (const d of [-1, 1]) p.cylinder(x + d * 0.075, y + s * 0.06, zd + 0.02, zd + 0.075, 0.026, '#f4f1ea', true);
    }
    if (!rig) {
      if (grown) rungs(level, top - level, 0.036, 0.018, 9, 1);
      beacon(p, x, y, top + 0.03, t.main, lamp);
      if (grown && !st.closed) flag(p, x, y, top - 0.18, 0.2, 0.17, 0.1, [t.main, t.bright], now.turn, 3);
      return;
    }
    // The new length going up: planks, poles and the people on them.
    const A = p.A(x, y), B = p.Bv(x, y), r = 0.15, steel = p.col('#8d959e'), lw = pen(p, 0.01, 0.8);
    const pole = (a: number, b: number, u: number, v: number): void => { const g = ctx(p); g.strokeStyle = steel; g.lineWidth = lw * 1.3; g.beginPath(); g.moveTo(p.sx(A + a * r, B + b * r), p.sy(A + a * r, B + b * r, u)); g.lineTo(p.sx(A + a * r, B + b * r), p.sy(A + a * r, B + b * r, v)); g.stroke(); };
    const hands: [number, number, Act][] = [
      [0.09, 0.1, { ...RIGGER, arms: [[-0.2, -0.15, beat ? 0.4 : 0.05], [-0.25, -0.15, 0.05]] }], [-0.1, 0.1, { ...RIGGER, arms: [[0.05, 0.1, -0.28], [0.35, 0, 0.3]] }],
      [0.1, 0.09, { ...RIGGER, lean: [-0.12, -0.05], arms: [[-0.3, -0.1, 0.1], [-0.3, -0.1, 0]] }], [-0.06, 0.1, { ...RIGGER, arms: [[-0.12, 0.05, beat ? 0.42 : 0.36], [0.12, 0.05, beat ? 0.36 : 0.42]] }],
    ];
    for (let i = 0; i < 4; i++) {
      const z = z0 + i * step, hi = i < 3 ? z + step : z + 0.2;
      p.box(x - r - 0.008, y - r - 0.008, z - 0.016, 2 * r + 0.016, 2 * r + 0.016, 0.016, '#c4924d', { top: '#e6bd7c' });
      pole(-1, -1, z, hi); pole(-1, 1, z, hi); pole(1, -1, z, hi);
      const [dx, dy, act] = hands[i], front = near(p, dx, dy) > near(p, 0, 0), who = (): void => { if (!st.closed) actor(p, x + dx, y + dy, z, i * 3 + 1, act); };
      if (!front) who();
      if (i < 3) rungs(z, step, 0.057 - 0.004 * i, 0.053 - 0.004 * i, 1, i + bays);
      if (front) who();
      pole(1, 1, z, hi);
      if (i < 3) { const g = ctx(p); g.strokeStyle = steel; g.lineWidth = lw; g.beginPath(); g.moveTo(p.sx(A - r, B + r), p.sy(A - r, B + r, i % 2 ? z : hi)); g.lineTo(p.sx(A + r, B + r), p.sy(A + r, B + r, i % 2 ? hi : z)); g.lineTo(p.sx(A + r, B - r), p.sy(A + r, B - r, i % 2 ? z : hi)); g.stroke(); }
    }
    if (!st.closed && !beat) sparks(p, x + 0.02, y + 0.02, z0 + 2 * step + 0.12, 0.13, now.frame + 3);
    beacon(p, x, y, 3.22, t.main, lamp);
  });
  m.mark(x - 0.09, y - 0.09, 0.18, 0.18, top);
  // The mast on top of a mast needs holding up.
  if (!red && grown) m.add(1.53, 0.12, clearZ, 2.97, 1.5, top, (p) => {
    const wire = p.night ? clear('#d6e6ff', 0.4) : p.rgba('#f4f8fb', 0.85), lw = pen(p, 0.007, 0.7);
    for (const [ax, ay, az] of [[off(t, 0.05), 0.16, roof], [off(t, 1.36), 0.24, clearZ - 0.28], [off(t, 1.36), 1.28, clearZ - 0.28], [off(t, 0.05), 1.2, roof]]) for (const zz of [top - 0.1, (level + top) / 2]) {
      p.line(ax, ay, az, x, y, zz, wire, lw);
      if (zz > 3.5) p.disc(ax + (x - ax) * 0.5, ay + (y - ay) * 0.5, az + (zz - az) * 0.5, 0.012, p.col(t.main));
    }
  });
}

// A big dish facing `dx` along x, tipped up by `tilt`. Below zero it hangs its head: nobody's in.
function bowl(m: DistrictModel, x: number, y: number, z: number, r: number, dx: number, hue: string, tilt: number): void {
  const hz = z + r * 1.2, c = Math.cos(tilt), s = Math.sin(tilt);
  m.add(x - r * 0.8, y - r * 0.95, z, x + r * 0.8, y + r * 0.95, hz + r * 1.1, (p) => {
    const g = ctx(p), at = (a: number, q: number, push: number): P3 => [x + dx * c * push - dx * s * Math.sin(a) * q, y + Math.cos(a) * q, hz + s * push + c * Math.sin(a) * q], trim = flood(p, hue, 1, tilt < 0 ? 0 : 0.75);
    const ring = (q: number, push: number): number[] => Array.from({ length: 24 }, (_, k) => at(k / 24 * TAU, q, push)).flat(), edge = (): void => p.strokePoly(ring(r, 0), trim, pen(p, r * 0.13, 1), true);
    const horn = (): void => { const [fx, fy, fz] = at(0, 0, r * 0.75); g.fillStyle = trim; g.beginPath(); g.arc(p.X(fx, fy), p.Y(fx, fy, fz), Math.max(1, r * 0.13 * p.S), 0, TAU); g.fill(); };
    const yoke = (): void => {
      p.box(x - r * 0.4, y - r * 0.4, z, r * 0.8, r * 0.8, r * 0.22, '#9aa1a8');
      for (const d of [-0.3, 0.3]) p.line(x, y + d * r, z + r * 0.2, x - dx * c * r * 0.25, y, hz - s * r * 0.25, p.col('#6d757d'), pen(p, r * 0.13, 1));
    };
    const open = near(p, x + dx * c, y) - near(p, x, y) + 0.8165 * s > 0, X0 = p.X(x, y - r), X1 = p.X(x, y + r), Y = p.Y(x, y, hz), grad = g.createLinearGradient(Math.min(X0, X1), Y - r * 0.2 * p.B, Math.max(X0, X1), Y + r * 0.2 * p.B);
    for (const [t, hex] of open ? [[0, '#c3c8cb'], [0.55, '#eef0ef'], [1, '#ffffff']] as const : [[0, '#ece9e1'], [1, '#b9b8b2']] as const) grad.addColorStop(t, p.col(hex));
    if (open) {
      yoke(); p.poly(ring(r, 0), grad as unknown as string); p.poly(ring(r * 0.62, -r * 0.2), p.rgba('#a9b0b5', 0.45)); p.poly(ring(r * 0.28, -r * 0.3), p.rgba('#8d959b', 0.5)); edge();
      for (const a of [0.5, 2.6, 4.7]) p.line(...at(a, r * 0.8, 0), ...at(0, 0, r * 0.75), p.col('#6d757d'), pen(p, 0.007));
      horn();
    } else {
      horn(); edge(); p.poly(ring(r, 0), grad as unknown as string);
      p.poly(ring(r * 0.74, -r * 0.16), p.rgba('#ffffff', 0.3)); p.poly(ring(r * 0.42, -r * 0.28), p.rgba('#ffffff', 0.4)); yoke();
    }
  });
}

// What a station puts on its pictures: its own idea of the weather, or the face both have just found.
function broadcast(p: Painter, side: Side, plane: number, u0: number, u1: number, z0: number, z1: number, t: Team, now: Showing, show: 'weather' | 'face' | 'off'): void {
  if (!p.visible(side)) return;
  const ink = (hex: string, f = 1): string => (staffLit(p) ? p.lit(hex, f) : p.col(hex, f)), w = u1 - u0, h = z1 - z0, u = (u0 + u1) / 2, z = (z0 + z1) / 2, r = Math.min(w, h) / 2, dot = (du: number, dz: number, q: number, hex: string, n = 18): void => wallDisc(p, side, plane, u + du * r, z + dz * r, q * r, ink(hex), n);
  if (show === 'off') { wallShape(p, side, plane, [u0, z0, u1, z0, u1, z1, u0, z1], p.col('#20252c')); wallShape(p, side, plane, [u0, z1, u0 + w * 0.45, z1, u0 + w * 0.2, z0, u0, z0], p.rgba('#ffffff', 0.07)); return; }
  const red = t.s < 0, [ax, ay] = onWall(side, plane, u), grad = ctx(p).createLinearGradient(0, p.Y(ax, ay, z1), 0, p.Y(ax, ay, z0));
  grad.addColorStop(0, ink(red ? '#ff6a3d' : '#2558b8')); grad.addColorStop(1, ink(red ? '#ffc36b' : '#7fb9ee'));
  wallShape(p, side, plane, [u0, z0, u1, z0, u1, z1, u0, z1], grad as unknown as string);
  const g = ctx(p), corner = (a: number, c: number): void => { const [x, y] = onWall(side, plane, a); if (a === u0 && c === z0) g.moveTo(p.X(x, y), p.Y(x, y, c)); else g.lineTo(p.X(x, y), p.Y(x, y, c)); };
  g.save(); g.beginPath(); corner(u0, z0); corner(u1, z0); corner(u1, z1); corner(u0, z1); g.closePath(); g.clip();
  if (show === 'face') {
    dot(0, -1.2, 0.74, '#ffd23f');
    for (let k = 0; k < 7; k++) { const a = Math.PI * (0.14 + 0.12 * k); wallShape(p, side, plane, [u + Math.cos(a + 0.16) * r * 0.5, z + r * 0.1 + Math.sin(a + 0.16) * r * 0.5, u + Math.cos(a) * r * 0.95, z + r * 0.1 + Math.sin(a) * r * 0.86, u + Math.cos(a - 0.16) * r * 0.5, z + r * 0.1 + Math.sin(a - 0.16) * r * 0.5], ink('#6b4423')); }
    dot(0, 0.02, 0.56, '#f1c9a5'); for (const d of [-1, 1]) { dot(d * 0.23, 0.14, 0.18, '#ffffff', 12); dot(d * 0.23, 0.14, 0.07, '#20252c', 10); }
    wallDisc(p, side, plane, u, z - r * 0.28, r * (now.frame & 1 ? 0.15 : 0.12), ink('#7a2620'), 12);
  } else if (red) {
    for (let k = 0; k < 8; k++) { const a = (k + now.turn) / 8 * TAU; wallShape(p, side, plane, [u + Math.cos(a - 0.13) * r * 0.58, z + Math.sin(a - 0.13) * r * 0.58, u + Math.cos(a) * r * 0.88, z + Math.sin(a) * r * 0.88, u + Math.cos(a + 0.13) * r * 0.58, z + Math.sin(a + 0.13) * r * 0.58], ink('#fff3a8')); }
    dot(0, 0, 0.48, '#ffe14d', 22);
  } else {
    for (let k = 0; k < 4; k++) { const du = (k - 1.5) * 0.36, dz = -0.32 - 0.5 * ((now.turn + k * 0.25) % 1); wallShape(p, side, plane, [u + du * r, z + (dz + 0.12) * r, u + (du + 0.07) * r, z + dz * r, u + du * r, z + (dz - 0.09) * r, u + (du - 0.07) * r, z + dz * r], ink('#dff4ff')); }
    dot(-0.4, 0.14, 0.3, '#e8eef4'); dot(0.38, 0.1, 0.28, '#dbe4ec'); dot(-0.02, 0.32, 0.4, '#f7fafc'); wallShape(p, side, plane, [u - r * 0.62, z - r * 0.16, u + r * 0.6, z - r * 0.16, u + r * 0.6, z + r * 0.12, u - r * 0.62, z + r * 0.12], ink('#e3eaf1'));
  }
  g.restore();
}

// A street-side studio with the news being read in it.
function newsroom(p: Painter, plane: number, u0: number, u1: number, z0: number, z1: number, t: Team, st: Stage, now: Showing): void {
  const f = p.shadeOf('s'), ink = (hex: string, k = 1): string => (staffLit(p) ? p.lit(hex, k) : p.col(hex, k * f * 1.05)), box = (a: number, b: number, c: number, d: number, fill: string): void => wallShape(p, 's', plane, [a, c, b, c, b, d, a, d], fill), w = u1 - u0, h = z1 - z0;
  box(u0 - 0.022, u1 + 0.022, z0 - 0.02, z1 + 0.022, p.col('#fffaf0', f));
  if (st.closed) { box(u0, u1, z0, z1, p.col('#8f9396', f)); for (let k = 1; k < 7; k++) box(u0, u1, z0 + h * k / 7, z0 + h * k / 7 + 0.006, p.col('#74797d', f)); return; }
  box(u0, u1, z0, z1, ink(t.pale)); broadcast(p, 's', plane, u0 + w * 0.58, u1 - w * 0.05, z0 + h * 0.42, z1 - h * 0.08, t, now, st.event ? 'face' : 'weather');
  const x = u0 + w * 0.32, nod = now.frame & 1 ? 0.004 : 0;
  wallShape(p, 's', plane, [x - w * 0.13, z0 + h * 0.3, x + w * 0.13, z0 + h * 0.3, x + w * 0.1, z0 + h * 0.56, x - w * 0.1, z0 + h * 0.56], ink(t.main));
  wallShape(p, 's', plane, [x - w * 0.03, z0 + h * 0.56, x + w * 0.03, z0 + h * 0.56, x, z0 + h * 0.36], ink('#ffffff'));
  wallDisc(p, 's', plane, x, z0 + h * 0.7 - nod, h * 0.135, ink('#f1c9a5'), 14); wallShape(p, 's', plane, [x - h * 0.15, z0 + h * 0.7 - nod, x + h * 0.15, z0 + h * 0.7 - nod, x + h * 0.11, z0 + h * 0.87 - nod, x - h * 0.11, z0 + h * 0.87 - nod], ink(t.hair)); wallDisc(p, 's', plane, x, z0 + h * 0.67 - nod, h * 0.1, ink('#f1c9a5'), 12);
  wallShape(p, 's', plane, [u0 + w * 0.06, z0, u1 - w * 0.06, z0, u1 - w * 0.12, z0 + h * 0.3, u0 + w * 0.12, z0 + h * 0.3], ink(t.deep)); box(u0 + w * 0.09, u1 - w * 0.09, z0 + h * 0.27, z0 + h * 0.33, ink('#ffffff'));
}

// A live truck, nose to the street, with its mast up when there's news.
function liveVan(m: DistrictModel, t: Team, u: number, y: number, st: Stage, now: Showing): void {
  const x = off(t, u), W = 0.19, L = 0.46, x0 = x - W / 2, y0 = y - L / 2, up = st.busy;
  m.add(x0, y0, 0, x0 + W, y0 + L, 0.24, (p) => {
    const cargo = (): void => p.box(x0, y0, 0.028, W, L - 0.15, 0.2, '#f7f4ec', { top: t.main, faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x0, y0, W, L - 0.15), f = q.shadeOf(s); q.wall(s, pl, lo, hi, 0.028, 0.1, q.col(t.main, f)); q.wall(s, pl, lo, hi, 0.1, 0.12, q.col(t.bright, f));
      if (s === 'e' || s === 'w') { wallDisc(q, s, pl, (lo + hi) / 2, 0.165, 0.034, q.col(t.main, f), 12); wallDisc(q, s, pl, (lo + hi) / 2, 0.165, 0.016, q.col('#ffffff', f), 10); } else if (s === 'n' && q.night) for (const v of [lo + 0.02, hi - 0.02]) q.wall(s, pl, v - 0.012, v + 0.012, 0.05, 0.075, q.lit('#ff4a3a'));
    }) });
    const cab = (): void => {
      p.box(x0, y0 + L - 0.15, 0.028, W, 0.15, 0.092, t.main, { faces: allSides((q, s) => { const [pl, lo, hi] = span(s, x0, y0 + L - 0.15, W, 0.15); if (s === 's') for (const v of [lo + 0.03, hi - 0.03]) q.wall(s, pl, v - 0.016, v + 0.016, 0.06, 0.082, q.night ? q.lit('#fff3c4') : q.col('#fdf6dc')); }) });
      taper(p, [x0 + 0.006, y0 + L - 0.15, W - 0.012, 0.11], 0.12, [x0 + 0.012, y0 + L - 0.15, W - 0.024, 0.045], 0.215, '#3d5263', t.main);
    };
    if (near(p, 0, 1) > near(p, 0, 0)) { cargo(); cab(); } else { cab(); cargo(); }
    for (const s of ['e', 'w'] as const) if (p.visible(s)) for (const v of [y0 + 0.1, y0 + L - 0.09]) wheel(p, s, s === 'e' ? x0 + W : x0, v, 0.042);
  });
  m.shade(x0, y0, W, L, 0.22);
  const top = up ? 0.92 : 0.36;
  m.add(x - 0.06, y0 + 0.06, 0.24, x + 0.06, y0 + 0.2, top + 0.09, (p) => {
    p.cylinder(x, y0 + 0.13, 0.24, up ? 0.55 : top, 0.02, '#c9ced3', true); if (up) p.cylinder(x, y0 + 0.13, 0.55, top, 0.013, '#e4e8ea', true);
    p.disc(x, y0 + 0.13, top + 0.012, 0.045, p.col('#f7f4ec')); p.disc(x, y0 + 0.13, top + 0.024, 0.02, p.col(t.main));
    if (up) beacon(p, x, y0 + 0.13, top + 0.05, '#ff3b30', !st.closed && blink(now.turn, 0.5, t.s < 0 ? 0 : 0.5));
  });
}

// Someone on a stepladder with field glasses, up for a look over the hedge and down again.
function lookout(m: DistrictModel, t: Team, y: number, up: boolean): void {
  const x = off(t, 0.15);
  m.add(x - 0.045, y - 0.05, 0, x + 0.045, y + 0.05, 0.42, (p) => {
    const wood = p.col('#d9a85c'), lw = pen(p, 0.012, 0.8);
    for (const d of [-0.035, 0.035]) { p.line(x - 0.04, y + d, 0, x, y + d, 0.17, wood, lw); p.line(x + 0.04, y + d, 0, x, y + d, 0.17, wood, lw); }
    for (const z of [0.05, 0.1]) p.line(x + t.s * (0.04 - z * 0.22), y - 0.035, z, x + t.s * (0.04 - z * 0.22), y + 0.035, z, wood, lw);
    p.box(x - 0.022, y - 0.036, 0.165, 0.044, 0.072, 0.012, '#d9a85c');
    if (!up) return;
    actor(p, x, y, 0.175, 4 + t.s, { shirt: t.main, legs: '#2b2f38', h: 0.2, arms: [[-t.s * 0.12, 0.06, 0.13], [-t.s * 0.12, -0.06, 0.13]] });
    const [sx, sy] = heading(p, -t.s, 0), g = ctx(p), X = p.X(x, y) + Math.sign(sx) * 0.018 * p.B, Y = p.Y(x, y, 0.175 + 0.178) + Math.sign(sy) * 0.004 * p.B;
    g.fillStyle = p.col('#15171b'); g.fillRect(X - 0.014 * p.B, Y - 0.008 * p.B, 0.032 * p.B, 0.016 * p.B);
  });
}

// Both crews have found the same person.
function interview(m: DistrictModel, now: Showing): void {
  const y = 2.83, wave = now.frame & 1;
  m.add(1.475, y - 0.025, 0, 1.525, y + 0.025, 0.38, (p) => actor(p, 1.5, y, 0, 3, { h: 0.28, shirt: '#ffd23f', legs: '#4a5568', hair: '#6b4423', fright: true, lamp: 0.75, arms: [[-0.16, 0.02, wave ? 0.42 : 0.35], [0.16, -0.02, wave ? 0.35 : 0.42]] }));
  m.add(1.46, 2.89, 0, 1.56, 2.95, 0.06, (p) => { p.poly([1.49, 2.92, 0, 1.53, 2.92, 0, 1.54, 2.92, 0.05, 1.485, 2.92, 0.055], p.col('#c99a5e')); for (const [x, yy] of [[1.47, 2.93], [1.555, 2.925], [1.52, 2.945]]) p.blob(x, yy, 0.012, 0.014, '#ff8a1f'); });
  for (const t of TEAMS) {
    cast(m, off(t, 0.19), y, 7 + t.s, { h: 0.26, shirt: t.main, legs: t.deep, hair: t.hair, hold: t.bright, lamp: 0.65, arms: [[-t.s * 0.34, 0, 0.02], [0, 0.05, -0.3]] });
    // The boom, held clear over the head of whoever is talking.
    m.add(off(t, 0.36) - 0.03, 2.68, 0, off(t, 0.36) + 0.03, 2.73, 0.5, (p) => {
      const x = off(t, 0.36); actor(p, x, 2.705, 0, 12 + t.s, { h: 0.25, shirt: t.deep, legs: '#23262c', lamp: 0.5, arms: [[-t.s * 0.1, 0, 0.32], [-t.s * 0.02, 0, 0.3]] });
      p.line(off(t, 0.46), 2.68, 0.24, off(t, 0.07), 2.79, 0.44, p.col('#23262c'), pen(p, 0.012, 0.8)); const g = ctx(p); g.fillStyle = flood(p, t.main, 1, 0.8); g.beginPath(); g.ellipse(p.X(off(t, 0.07), 2.79), p.Y(off(t, 0.07), 2.79, 0.44), 0.036 * p.S, 0.024 * p.S, 0.4 * t.s, 0, TAU); g.fill();
    });
    m.add(off(t, 0.55) - 0.09, y - 0.045, 0, off(t, 0.55) + 0.09, y + 0.045, 0.3, (p) => {
      const x = off(t, 0.51), op = off(t, 0.61), leg = p.col('#23262c'), g = ctx(p);
      const rig = (): void => {
        for (const [dx, dy] of [[-0.035, -0.035], [0.035, -0.035], [0, 0.04]]) p.line(x + dx, y + dy, 0, x, y, 0.17, leg, pen(p, 0.012, 0.8));
        p.box(x - 0.05, y - 0.024, 0.165, 0.1, 0.048, 0.062, '#2b2f36', { top: t.main });
        const lens = x - t.s * 0.06, X = p.X(lens, y), Y = p.Y(lens, y, 0.196); g.fillStyle = p.col('#15171b'); g.beginPath(); g.arc(X, Y, 0.026 * p.S, 0, TAU); g.fill(); g.fillStyle = p.col('#8fb4c8'); g.beginPath(); g.arc(X, Y, 0.015 * p.S, 0, TAU); g.fill();
        g.fillStyle = p.lit('#ff4a3a'); g.beginPath(); g.arc(p.X(x, y), p.Y(x, y, 0.24), Math.max(0.8, 0.012 * p.S), 0, TAU); g.fill();
      };
      const who = (): void => { actor(p, op, y, 0, 20 + t.s, { h: 0.25, shirt: '#f4f1ea', legs: t.deep, hat: t.main, lamp: 0.5, arms: [[-t.s * 0.24, 0, 0.02]] }); };
      if (near(p, op, y) > near(p, x, y)) { rig(); who(); } else { who(); rig(); }
    });
    m.add(off(t, 0.24) - 0.03, 2.67, 0, off(t, 0.24) + 0.03, 2.73, 0.46, (p) => {
      const x = off(t, 0.24); p.line(x, 2.7, 0, x, 2.7, 0.38, p.col('#5d6168'), pen(p, 0.011, 0.8)); if (p.night) glowAt(p, x - t.s * 0.03, 2.74, 0.36, 0.42, '#fff6d2', 0.75); p.box(x - 0.03, 2.685, 0.37, 0.06, 0.03, 0.06, '#fff6d2', { glow: !!p.night });
    });
  }
}

// A station's round sign, the same as the other one's but for the color.
function emblem(m: DistrictModel, t: Team, x: number, y: number, z: number, r: number, st: Stage): void {
  m.add(x - r, y - 0.02, z, x + r, y + 0.02, z + 2 * r + 0.04, (p) => {
    const s: Side = p.visible('s') ? 's' : 'n', d = s === 's' ? 1 : -1, zc = z + r + 0.04, on = staffLit(p) && !st.closed, ink = (hex: string): string => (on ? p.lit(hex) : p.col(hex, p.shadeOf(s) + 0.08));
    for (const u of [-0.5, 0.5]) p.line(x + u * r, y, z, x + u * r, y, zc, p.col('#5d6168'), pen(p, 0.012, 0.8));
    if (on) glowAt(p, x, y, zc, r * 2.6, t.main, 0.5);
    wallDisc(p, s, y - d * 0.018, x, zc, r, p.col(t.deep), 24);
    for (const [q, hex] of [[1, t.main], [0.76, '#ffffff'], [0.54, t.main], [0.24, '#ffffff']] as const) wallDisc(p, s, y + d * 0.014, x, zc, r * q, ink(hex), 24);
  });
}

// More steel on its way in, on the shoulders of four.
function moreSteel(m: DistrictModel, t: Team, now: Showing): void {
  const x = off(t, 0.98), y0 = 1.8, y1 = 2.76, bob = now.frame & 1 ? 0.006 : 0;
  m.add(x - 0.07, y0, 0, x + 0.07, y1, 0.28, (p) => {
    const crew = [0, 1, 2, 3].map((k) => [x + (k & 1 ? 0.045 : -0.045), y0 + 0.13 + k * 0.23, k] as const).sort((a, b) => near(p, a[0], a[1]) - near(p, b[0], b[1])), close = (hx: number) => near(p, hx, 0) > near(p, x, 0);
    const lift = ([hx, hy, k]: readonly [number, number, number]): void => { actor(p, hx, hy, 0, k * 5 + 2, { ...RIGGER, h: 0.22, lean: [0, (k + now.frame) & 1 ? -0.08 : -0.02], arms: [[(x - hx) * 3, 0, -0.13], [(x - hx) * 3, 0.1, -0.13]] }); };
    crew.filter((c) => !close(c[0])).forEach(lift);
    for (let i = 0; i < 9; i++) { const k = near(p, 0, 1) > near(p, 0, 0) ? i : 8 - i, yy = y0 + k * (y1 - y0) / 9; p.box(x - 0.024, yy, 0.092 + bob, 0.048, (y1 - y0) / 9, 0.05, k % 2 ? '#fbf6ec' : t.main); }
    crew.filter((c) => close(c[0])).forEach(lift);
  });
}

const CONCRETE = '#dcd1bf';
// A band of office windows, with people at some of them.
function officeBand(q: Painter, s: Side, pl: number, lo: number, hi: number, z: number, h: number, shut: boolean, salt: number): void {
  const n = Math.round((hi - lo) / 0.105), w = (hi - lo) / n, f = q.shadeOf(s);
  for (let k = 0; k < n; k++) {
    const roll = hash01(k + s.charCodeAt(0), salt, q.seed), on = staffLit(q) && !shut && roll < 0.8, a = lo + k * w;
    q.wall(s, pl, a + 0.007, a + w - 0.007, z + 0.005, z + h - 0.005, on ? q.lit(roll < 0.4 ? '#ffe7a3' : '#ffd27a') : q.col(shut ? '#8f9a9f' : mix('#4f7f98', '#a8d0de', roll), f));
    if (!shut && roll > 0.45 && roll < 0.7) { const c = a + w / 2, ink = on ? '#7a3f2a' : q.col('#22323d', f); q.wall(s, pl, c - 0.018, c + 0.018, z + 0.005, z + h * 0.42, ink); wallDisc(q, s, pl, c, z + h * 0.54, 0.017, ink, 10); }
  }
}
// The door, and the lamp over it that says they're on the air.
function stageDoor(q: Painter, pl: number, x: number, w: number, h: number, t: Team, st: Stage): void {
  const f = q.shadeOf('s'), on = staffLit(q) && !st.closed;
  q.wall('s', pl, x - 0.018, x + w + 0.018, 0, h + 0.02, q.col(t.main, f)); q.wall('s', pl, x, x + w, 0, h, on ? q.lit('#ffe0a0') : q.col(st.closed ? '#6b6f73' : '#86a9bf', f)); q.wall('s', pl, x + w / 2 - 0.004, x + w / 2 + 0.004, 0, h, q.col(t.main, f));
  q.wall('s', pl, x + 0.03, x + w - 0.03, h + 0.045, h + 0.09, st.busy ? q.lit('#ff3b30') : q.col('#7a2620', f)); if (st.busy) glowAt(q, x + w / 2, pl, h + 0.07, 0.14, '#ff3b30', 0.6);
}

// A station of the seventies: board-marked concrete, a jutting block of offices, and stripes.
function concreteStation(m: DistrictModel, t: Team, st: Stage, now: Showing): void {
  const shut = st.closed, roof = 0.7, [hx, hw] = across(t, 0.02, 1.4), [bx, bw] = across(t, 0.68, 1.44), [lx, lw] = across(t, 0.14, 1.3), deck = mix(t.main, '#d8c6b4', 0.22), attic = roof + 0.74;
  const ribs = (q: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number): void => { if (q.B >= 40) for (let u = lo + 0.045; u < hi - 0.02; u += 0.075) q.wall(s, pl, u, u + 0.014, z0, z1, q.rgba('#a3937c', 0.5, q.shadeOf(s))); };
  m.add(hx, 0.12, 0, hx + hw, 1.25, roof, (p) => stack(p, hx, 0.12, 0, hw, 1.13, [
    { h: 0.64, hex: CONCRETE, wall: (q, s, pl, lo, hi) => {
      if (!shut) wash(q, s, pl, lo, hi, 0, 0.64, t.main, 0.55);
      ribs(q, s, pl, lo, hi, 0, 0.4);
      [t.deep, t.main, t.bright].forEach((hex, i) => q.wall(s, pl, lo, hi, 0.405 + i * 0.075, 0.47 + i * 0.075, flood(q, hex, q.shadeOf(s) + 0.06, shut ? 0 : 0.85)));
    } },
    { h: 0.06, hex: CONCRETE, top: deck },
  ]));
  m.mark(hx, 0.12, hw, 1.13, roof);
  // The offices, their windows trained on the neighbors.
  const band = (z: number, h: number, stripe = false): Layer => ({ h, hex: t.main, wall: (q, s, pl, lo, hi) => {
    const f = q.shadeOf(s); if (!shut && staffLit(q)) q.wall(s, pl, lo, hi, z, z + h, flood(q, t.main, f, 0.7));
    if (stripe) q.wall(s, pl, lo, hi, z + h * 0.4, z + h * 0.68, flood(q, t.bright, f + 0.05, shut ? 0 : 0.85));
  } });
  const panes = (z: number, salt: number): Layer => ({ h: 0.2, hex: '#39505f', out: -0.02, wall: (q, s, pl, lo, hi) => officeBand(q, s, pl, lo, hi, z, 0.2, shut, salt + t.s) });
  m.add(bx, 0.2, roof, bx + bw, 1.36, attic, (p) => stack(p, bx, 0.2, roof, bw, 1.16, [
    band(roof, 0.1), panes(roof + 0.1, 3), band(roof + 0.3, 0.09, true), panes(roof + 0.39, 7), band(roof + 0.59, 0.1), { h: 0.05, hex: CONCRETE, out: 0.012, top: '#cbbfab' },
  ]));
  m.mark(bx, 0.2, bw, 1.16, attic);
  const [px, pw] = across(t, 1.0, 1.32);
  m.add(px, 0.42, attic, px + pw, 0.84, attic + 0.22, (p) => stack(p, px, 0.42, attic, pw, 0.42, [{ h: 0.17, hex: CONCRETE, wall: (q, s, pl, lo, hi) => ribs(q, s, pl, lo, hi, attic, attic + 0.17) }, { h: 0.04, hex: t.main, out: 0.012 }]));
  const face = -t.s, head = shut ? -0.7 : 0.12;
  bowl(m, off(t, 0.3), 1.02, roof, 0.18, face, t.main, head);
  bowl(m, off(t, 0.84), 0.5, attic, 0.105, face, t.main, head); bowl(m, off(t, 0.84), 1.08, attic, 0.105, face, t.main, head);
  // The front: the news behind glass, and the door.
  m.add(lx, 1.25, 0, lx + lw, 1.68, 0.5, (p) => {
    p.box(lx, 1.25, 0, lw, 0.37, 0.42, CONCRETE, { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, lx, 1.25, lw, 0.37), f = q.shadeOf(s);
      if (!shut) wash(q, s, pl, lo, hi, 0, 0.42, t.main, 0.4);
      ribs(q, s, pl, lo, hi, 0, 0.42);
      if (s !== 's') return;
      const [wx, ww] = across(t, 0.2, 0.76), [dx, dw] = across(t, 0.9, 1.06), [gx, gw] = across(t, 1.13, 1.24);
      newsroom(q, pl, wx, wx + ww, 0.075, 0.35, t, st, now); stageDoor(q, pl, dx, dw, 0.25, t, st);
      q.wall(s, pl, gx, gx + gw, 0.05, 0.36, staffLit(q) && !shut ? q.lit('#ffd27a') : q.col('#6f93a8', f));
    }) });
    p.box(lx - 0.03, 1.25, 0.42, lw + 0.06, 0.43, 0.075, CONCRETE, { top: deck, faces: allSides((q, s) => { const [pl, lo, hi] = span(s, lx - 0.03, 1.25, lw + 0.06, 0.43); q.wall(s, pl, lo, hi, 0.435, 0.475, flood(q, t.main, q.shadeOf(s) + 0.05, shut ? 0 : 0.9)); }) });
  });
  m.mark(lx, 1.25, lw, 0.4, 0.5);
  emblem(m, t, off(t, 0.98), 1.56, 0.5, 0.13, st);
  rivalMast(m, t, st, now, roof, attic + 0.28);
}

// A station of today: a drum of tinted glass on a clear ground floor, wearing two giant pictures.
function glassStation(m: DistrictModel, t: Team, st: Stage, now: Showing): void {
  const shut = st.closed, roof = 1.3, plan: P2[] = [[0.035, 0.14]];
  for (let k = 1; k <= 10; k++) plan.push([0.035 + k * 0.12, 0.14]);
  for (let k = 1; k <= 3; k++) { const a = k / 3 * Math.PI / 2; plan.push([1.235 + Math.sin(a) * 0.165, 0.305 - Math.cos(a) * 0.165]); }
  for (let k = 1; k <= 6; k++) plan.push([1.4, 0.305 + k * 0.136]);
  for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; plan.push([1.02 + Math.cos(a) * 0.38, 1.12 + Math.sin(a) * 0.38]); }
  for (let k = 1; k <= 8; k++) plan.push([1.02 - k * 0.123, 1.5]);
  const shape = (grow: number): P2[] => { const q = plan.map(([u, y]) => [off(t, u + (u > 0.1 ? grow * Math.sign(u - 0.7) : 0)), y + (y > 0.8 ? grow : -grow)] as P2); return t.s < 0 ? q.reverse() : q; };
  const wall = shape(0), slabs = shape(0.025), show = shut ? 'off' : st.event ? 'face' : 'weather', [x0, w0] = across(t, 0.02, 1.4);
  m.add(x0, 0.11, 0, x0 + w0, 1.5, roof, (p) => {
    const on = staffLit(p) && !shut, g = ctx(p);
    for (const q of facets(p, wall)) {
      upright(p, q.a, q.b, 0, 0.42, on ? p.lit(q.i % 2 ? '#ffe2a8' : '#ffd68c') : p.col(shut ? '#8f9a9f' : q.i % 2 ? '#a9ccd8' : '#98c0cf', q.f * 1.04));
      upright(p, q.a, q.b, 0, 0.03, p.col('#d9d5cb', q.f)); p.line(...q.a, 0, ...q.a, 0.42, p.col('#ffffff', q.f), pen(p, 0.012));
    }
    if (p.visible('s')) { const [wx, ww] = across(t, 0.1, 0.72), [dx, dw] = across(t, 0.82, 0.98); newsroom(p, 1.5, wx, wx + ww, 0.06, 0.37, t, st, now); stageDoor(p, 1.5, dx, dw, 0.26, t, st); }
    for (const q of facets(p, slabs)) upright(p, q.a, q.b, 0.42, 0.48, p.col('#ffffff', q.f + 0.06));
    level(p, slabs, 0.48, p.col('#e6e2d8'));
    // The drum, brighter toward the top, crossed by its bracing.
    for (const q of facets(p, wall)) {
      const X = (p.X(...(q.a as [number, number])) + p.X(...(q.b as [number, number]))) / 2, grad = g.createLinearGradient(X, p.Y(q.a[0], q.a[1], 1.24), X, p.Y(q.a[0], q.a[1], 0.48)), tone = (hex: string, k: number): string => (on ? p.lit(hex, 0.5 + 0.55 * k * q.f) : p.col(shut ? mix(hex, '#8f9396', 0.45) : hex, q.f * k));
      grad.addColorStop(0, tone(mix(t.main, '#ffffff', on ? 0.18 : 0.42), 1.12)); grad.addColorStop(0.55, tone(t.main, 1.08)); grad.addColorStop(1, tone(mix(t.main, t.deep, 0.6), 1.05));
      upright(p, q.a, q.b, 0.48, 1.24, grad as unknown as string);
      if (on && hash01(q.i, 5, p.seed) < 0.5) for (const z of [0.5, 0.75, 1.0]) if (hash01(q.i, z * 100, p.seed) < 0.55) upright(p, q.a, q.b, z + 0.02, z + 0.21, clear('#fff0c0', 0.75));
      const ink = p.rgba('#ffffff', p.night ? 0.35 : 0.62), lw = pen(p, 0.008), up = q.i % 2 === 0;
      for (const [za, zb] of [[0.48, 0.86], [0.86, 1.24]]) p.line(...q.a, up ? za : zb, ...q.b, up ? zb : za, ink, lw);
    }
    for (const q of facets(p, slabs)) upright(p, q.a, q.b, 1.24, 1.3, on ? p.lit(t.bright, 0.7 + 0.3 * q.f) : p.col('#ffffff', q.f + 0.06));
    level(p, slabs, 1.3, p.col('#f4f1ea')); level(p, shape(-0.05), 1.301, p.col(mix(t.main, '#d8c6b4', 0.22)));
  });
  m.mark(across(t, 0.035, 1.4)[0], 0.14, 1.365, 1.0, roof); m.mark(across(t, 0.035, 1.12)[0], 1.14, 1.085, 0.36, roof);
  const [sx, sw] = across(t, 0.1, 0.98), sideX = off(t, 1.4), away: Side = t.s < 0 ? 'w' : 'e';
  m.add(sx, 1.5, 0.52, sx + sw, 1.56, 1.2, (p) => { p.box(sx, 1.5, 0.54, sw, 0.05, 0.64, '#23272e'); if (staffLit(p) && !shut && p.visible('s')) glowAt(p, sx + sw / 2, 1.56, 0.86, 0.85, t.bright, 0.32); broadcast(p, 's', 1.55, sx + 0.025, sx + sw - 0.025, 0.565, 1.155, t, now, show); });
  m.add(Math.min(sideX, sideX + t.s * 0.05), 0.34, 0.52, Math.max(sideX, sideX + t.s * 0.05), 1.1, 1.2, (p) => { const px = sideX + t.s * 0.045; p.box(Math.min(sideX, px), 0.35, 0.54, 0.045, 0.74, 0.64, '#23272e'); broadcast(p, away, px, 0.375, 1.065, 0.565, 1.155, t, now, show); });
  // The bosses' office on the roof, all windows, and the dishes trained on the one across the way.
  const face = -t.s, head = shut ? -0.7 : 0.12, [hx, hw] = across(t, 0.86, 1.26);
  m.add(hx, 0.28, roof, hx + hw, 0.98, roof + 0.29, (p) => stack(p, hx, 0.28, roof, hw, 0.7, [
    { h: 0.03, hex: '#ffffff', out: 0.012 }, { h: 0.2, hex: '#39505f', wall: (q, s, pl, lo, hi) => officeBand(q, s, pl, lo, hi, roof + 0.03, 0.2, shut, 5 + t.s) }, { h: 0.045, hex: t.main, out: 0.035, wall: (q, s, pl, lo, hi) => { if (!shut && staffLit(q)) q.wall(s, pl, lo, hi, roof + 0.23, roof + 0.275, q.lit(t.main, q.shadeOf(s))); } },
  ]));
  bowl(m, off(t, 0.32), 1.1, roof, 0.19, face, t.main, head); bowl(m, off(t, 0.62), 0.36, roof, 0.12, face, t.main, head); bowl(m, off(t, 0.66), 0.8, roof, 0.12, face, t.main, head);
  rivalMast(m, t, st, now, roof, 1.72);
}

function broadcastCenter(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const shut = st.closed, modern = v === 1;
  lot(m, modern ? '#e2ddd2' : C.lawn, (p) => {
    if (!modern) p.flat(0.03, 2.72, 0.003, 2.94, 0.25, p.col('#e4dccb'));
    for (const t of TEAMS) {
      const strip = (u0: number, u1: number, y0: number, y1: number, hex: string, z = 0.004): void => { const [x, w] = across(t, u0, u1); p.flat(x, y0, z, w, y1 - y0, p.col(hex)); };
      if (modern) {
        // Each side has paved right up to the line.
        for (let k = 0; k < 11; k++) for (let j = 0; j < 12; j++) if ((k + j) % 2) strip(0.03 + k * 0.13, 0.03 + (k + 1) * 0.13, 1.6 + j * 0.112, 1.6 + (j + 1) * 0.112, mix(t.main, '#ece7dc', 0.72), 0.003);
        strip(1.12, 1.42, 1.62, 2.97, '#b7b2a8'); strip(0.24, 0.84, 1.98, 2.42, '#fbf8f0', 0.005);
        const [x, w] = across(t, 0.28, 0.8), lit = staffLit(p) && !shut; p.flat(x, 2.02, 0.006, w, 0.36, lit ? p.lit(t.main, 0.95) : p.col('#6fc6dc')); if (lit) p.flat(x + 0.06, 2.08, 0.0065, w - 0.12, 0.24, p.lit(t.bright));
      } else { strip(0.02, 1.44, 0.08, 1.7, '#c9c0b0'); strip(0.9, 1.06, 1.6, 2.72, '#efe6d3'); strip(1.12, 1.42, 1.7, 2.97, '#b7b2a8'); strip(0.2, 0.76, 1.66, 1.86, '#efe6d3'); }
      if (!shut) { spill(p, off(t, 0.7), 2.2, 1.15, t.main, 0.5); spill(p, off(t, 0.48), 1.8, 0.5, '#ffe2a8', 0.4); }
    }
  });
  for (const t of TEAMS) {
    const red = t.s < 0;
    if (modern) glassStation(m, t, st, now); else concreteStation(m, t, st, now);
    liveVan(m, t, 1.27, 2.4, st, now);
    const [fx, fw] = across(t, 0.2, 0.8);
    if (modern) {
      m.add(off(t, 0.54) - 0.22, 2.1, 0.006, off(t, 0.54) + 0.22, 2.3, 0.2, (p) => {
        if (shut) return;
        const g = ctx(p), foam = (a: number): string => (p.night ? clear('#ffffff', a) : p.rgba('#ffffff', a));
        for (let k = 0; k < 4; k++) {
          const x = off(t, 0.36 + k * 0.12), z = 0.1 + 0.05 * Math.sin((now.turn + k / 4) * TAU), X = p.X(x, 2.2), Y = p.Y(x, 2.2, 0.006), T = p.Y(x, 2.2, z), s = 0.028 * p.B;
          g.strokeStyle = foam(0.55); g.lineWidth = pen(p, 0.008); g.beginPath(); for (const d of [-1, 1]) { g.moveTo(X, T); g.quadraticCurveTo(X + d * s * 0.8, T - s * 0.2, X + d * s, Y - (Y - T) * 0.35); } g.stroke();
          g.strokeStyle = foam(0.95); g.lineWidth = pen(p, 0.014, 0.8); g.beginPath(); g.moveTo(X, Y); g.lineTo(X, T); g.stroke();
        }
      });
      // Red has planted maples. Blue has planted the bluest spruce it could find.
      for (const [u, y] of [[0.24, 1.76], [0.92, 2.56], [0.36, 2.6]]) tree(m, off(t, u), y, red ? 2 : 0, 0.5, red ? 1 : 4);
    } else for (const y of [1.98, 2.5]) m.add(fx, y, 0, fx + fw, y + 0.12, 0.07, (p) => {
      p.box(fx, y, 0, fw, 0.12, 0.03, '#4f9a45', { top: '#5fae52' });
      for (let k = 0; k < 22; k++) { const x = fx + 0.03 + (fw - 0.06) * hash01(k, 1, 3), yy = y + 0.02 + 0.08 * hash01(k, 2, 3); p.disc(x, yy, 0.04, 0.02, p.col(k % 4 ? t.main : t.bright, 1.05)); }
    });
    if (shut) continue;
    lookout(m, t, 2.2, now.frame === (red ? 0 : 2));
    if (red && now.scene === 2) moreSteel(m, t, now); else cast(m, off(t, 0.98), 1.76, 9 + t.s, { shirt: t.main, arms: [[0.05, 0.1, -0.3], [-t.s * 0.1, 0.1, 0.05]] });
    cast(m, off(t, 0.5), 1.8, 14 + t.s, { shirt: '#f4f1ea', legs: t.deep, arms: [[-t.s * 0.4, 0, 0.12], [0, 0.05, -0.3]] });
    // Whoever is ahead is pleased about it.
    if (now.scene === (red ? 1 : 2)) for (const [u, y, k] of [[0.66, 2.7, 1], [0.8, 2.74, 2], [0.72, 2.84, 3]]) if (!st.event) cast(m, off(t, u), y, k * 3, { shirt: t.main, arms: [[-0.12, 0, (k + now.frame) & 1 ? 0.44 : 0.3], [0.12, 0, (k + now.frame) & 1 ? 0.3 : 0.44]] });
    if (st.busy && !(red && now.scene === 2)) for (const [u, y, k] of [[0.94, 2.0, 1], [1.02, 2.14, 2], [0.95, 2.3, 3], [1.03, 2.46, 4]]) cast(m, off(t, u), y, k * 5 + t.s, { shirt: k & 1 ? t.main : '#f4f1ea', legs: t.deep, lean: [0, 0.2], arms: [[0, 0.3, -0.05], [0, -0.2, -0.12]] });
  }
  if (modern) m.add(1.455, 1.66, 0, 1.545, 2.66, 0.36, (p) => p.box(1.455, 1.66, 0, 0.09, 1.0, 0.34, '#f4f1ea', { faces: { e: (q: Painter, s: Side) => q.wall(s, 1.545, 1.7, 2.62, 0.03, 0.31, flood(q, TEAMS[1].main, q.shadeOf(s), shut ? 0 : 0.7)), w: (q: Painter, s: Side) => q.wall(s, 1.455, 1.7, 2.62, 0.03, 0.31, flood(q, TEAMS[0].main, q.shadeOf(s), shut ? 0 : 0.7)) } }));
  else m.box(1.455, 1.72, 0, 0.09, 0.94, 0.33, '#3f8a43', { top: '#57a64f' });
  if (st.event) interview(m, now);
}

export const BROADCAST_CENTER = defineDistrict({
  key: 'broadcast_center', name: 'Broadcast Center', family: 'commerce', size: 3, height: 3.9, variants: 2, frames: 4, beat: 0.45, scenes: 3,
  stages: ['Two newsrooms on the air', 'Breaking news, both trucks up', 'Off the air, the dishes hanging their heads', 'Both crews interview the same startled person'],
  front: 'Both front doors, the yards and the hedge between them face +y.',
  lit: 'staff',
  build: broadcastCenter,
});

// ---- Corporate Headquarters -------------------------------------------------------------------------

const SEATS = ['#ff7a2f', '#ffcf3a', '#2fb5a8', '#e5484d', '#7b5cd6', '#2f80ed', '#ff7ab0'] as const;
const SUITS = ['#2b3856', '#5a6472', '#34343b', '#6d5140', '#23443f', '#f7f4ec'] as const;

function beanbag(p: Painter, x: number, y: number, z: number, r: number, hex: string): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S, grad = g.createRadialGradient(X - R * 0.35, Y - R * 0.85, R * 0.1, X, Y - R * 0.3, R * 1.4);
  grad.addColorStop(0, p.col(hex, 1.2)); grad.addColorStop(0.55, p.col(hex, 1)); grad.addColorStop(1, p.col(hex, 0.68)); g.fillStyle = grad;
  g.beginPath(); g.moveTo(X - R * 1.12, Y - R * 0.05); g.quadraticCurveTo(X - R * 1.2, Y - R * 0.55, X - R * 0.62, Y - R * 0.95); g.quadraticCurveTo(X - R * 0.1, Y - R * 1.35, X + R * 0.5, Y - R * 0.98); g.quadraticCurveTo(X + R * 1.2, Y - R * 0.6, X + R * 1.12, Y - R * 0.05); g.quadraticCurveTo(X + R * 0.95, Y + R * 0.42, X, Y + R * 0.44); g.quadraticCurveTo(X - R * 0.95, Y + R * 0.42, X - R * 1.12, Y - R * 0.05); g.closePath(); g.fill();
}
// Someone on the grass or a beanbag with a laptop on their knees, facing (dx, dy). `pace` is how hard they're typing.
function typist(p: Painter, x: number, y: number, z: number, k: number, dx: number, dy: number, bag: string | null, pace: number, frame: number, s = 1): void {
  const g = ctx(p), at = (u: number, v: number, h: number): P3 => [x + (dx * u - dy * v) * s, y + (dy * u + dx * v) * s, z + h * s], lift = bag ? 0.035 : 0.008, facing = near(p, x + dx, y + dy) > near(p, x, y), hop = pace ? (frame & 1) * 0.006 : 0;
  const shirt = p.col(CLOTHES[hashInt(k, 7, 3) % 10]), skin = p.col(SKIN[hashInt(k, 3, 5) % 6]), dot = (q: P3, r: number, ink: string): void => { g.fillStyle = ink; g.beginPath(); g.arc(p.X(q[0], q[1]), p.Y(...q), Math.max(0.8, r * s * p.S), 0, TAU); g.fill(); };
  const seat = (): void => { if (bag) { const [bx, by] = at(-0.035, 0, 0); beanbag(p, bx, by, z, 0.078 * s, bag); } };
  const body = (): void => { p.line(...at(-0.01, 0, lift + 0.01), ...at(0.005, 0, lift + 0.1), shirt, pen(p, 0.062 * s, 1.6)); };
  const legs = (): void => { for (const v of [-0.02, 0.02]) p.line(...at(0.01, v, lift + 0.012), ...at(0.11, v, 0.012), p.col(['#2f3d55', '#3a3a3f', '#7d6b4f'][k % 3]), pen(p, 0.024 * s, 0.9)); };
  const head = (): void => { const q = at(0.015, 0, lift + 0.132 + hop); dot(q, 0.03, skin); const X = p.X(q[0], q[1]), Y = p.Y(...q); g.fillStyle = p.col(HAIR[hashInt(k, 13, 9) % 5]); g.beginPath(); g.arc(X, Y - 0.006 * s * p.S, Math.max(0.9, 0.031 * s * p.S), Math.PI, TAU); g.fill(); if (!facing) { g.beginPath(); g.arc(X, Y - 0.002 * p.S, 0.03 * s * p.S, 0, TAU); g.fill(); } };
  const laptop = (): void => {
    const h0 = lift + 0.036, tip = h0 + 0.062, arms = (): void => { for (const v of [-0.034, 0.034]) p.line(...at(0.008, v, lift + 0.085), ...at(0.062, v * 0.6, h0 + 0.006 + (pace && ((frame + (v > 0 ? 1 : 0)) & 1) ? 0.018 : 0)), shirt, pen(p, 0.018 * s, 0.7)); };
    const base = (): void => p.poly([...at(0.045, -0.042, h0), ...at(0.045, 0.042, h0), ...at(0.095, 0.042, h0), ...at(0.095, -0.042, h0)], p.col('#b9c0c7'));
    const lid = (): void => { p.poly([...at(0.095, -0.042, h0), ...at(0.095, 0.042, h0), ...at(0.118, 0.042, tip), ...at(0.118, -0.042, tip)], facing ? p.col('#e6eaee') : p.night ? p.lit('#cfeaff') : p.col('#7fb2d6')); if (facing) dot(at(0.108, 0, (h0 + tip) / 2), 0.008, p.night ? p.lit('#ffffff') : p.col('#9aa3ab')); };
    if (facing) { base(); arms(); lid(); } else { lid(); base(); arms(); }
  };
  if (facing) { seat(); body(); head(); legs(); laptop(); } else { laptop(); legs(); body(); head(); seat(); }
  if (p.night) { const q = at(0.07, 0, lift + 0.09); glowAt(p, q[0], q[1], q[2], 0.1 * s, '#bfe4ff', 0.4); }
  // Hard at it: keys fairly fly.
  if (pace > 1) { g.strokeStyle = p.night ? clear('#ffffff', 0.8) : p.col('#ffffff'); g.lineWidth = pen(p, 0.009); g.beginPath(); for (const [v, h] of (frame & 1 ? [[-0.06, 0.1], [0.055, 0.13], [0, 0.155]] : [[-0.05, 0.13], [0.065, 0.1], [0.02, 0.15]])) { const [ax, ay, az] = at(0.09, v, lift + h), X = p.X(ax, ay), Y = p.Y(ax, ay, az), d = v < 0 ? -1 : 1; g.moveTo(X, Y); g.lineTo(X + d * 0.018 * p.B, Y - 0.014 * p.B); } g.stroke(); }
}

// A pencil for something seen from the side in every view, as people are: `a` along and `b` up, in units of u pixels.
interface Pencil { P(a: number, b: number): [number, number]; line(pts: readonly (readonly [number, number])[], w: number, ink: string, cap?: CanvasLineCap): void; ball(a: number, b: number, rx: number, ry: number, ink: string, turn?: number): void }
function pencil(p: Painter, x: number, y: number, z: number, u: number): Pencil {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), d = heading(p, 1, 0)[0] > 0 ? 1 : -1, P = (a: number, b: number): [number, number] => [X + d * a * u, Y - b * u];
  return {
    P,
    line(pts, w, ink, cap = 'butt') { g.strokeStyle = ink; g.lineWidth = Math.max(0.7, w * u); g.lineCap = cap; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([a, b], i) => { const [px, py] = P(a, b); if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke(); g.lineCap = 'butt'; g.lineJoin = 'miter'; },
    ball(a, b, rx, ry, ink, turn = 0) { const [px, py] = P(a, b); g.fillStyle = ink; g.beginPath(); g.ellipse(px, py, rx * u, ry * u, turn * d, 0, TAU); g.fill(); },
  };
}
// A goat, entirely at home wherever it is. `top` is what it's standing on. The lawn's lamps keep it in view at night.
function goat(p: Painter, x: number, y: number, z: number, k: number, frame: number, s = 1, top = 0): void {
  const g = ctx(p), u = 0.3 * s * p.B, { P, line, ball } = pencil(p, x, y, z, u), ink = (hex: string, f = 1): string => flood(p, hex, f, 0.6);
  const coat = ['#ffffff', '#fdf6e6', '#b9845a', '#ffffff', '#5a4c42', '#ead3ab'][(k * 5 + 1) % 6], hide = ink(coat, 1.03), dark = ink(mix(coat, '#3b2e25', 0.45)), e = hash01(k, 5, 2) < 0.5 ? 1 : -1, nod = [0, 0.03, 0.045, 0.02][(frame + k * 3) & 3], G = (a: number, b: number): [number, number] => [a * e, top + b];
  for (const a of [-0.13, 0.17]) line([G(a, 0.2), G(a, 0)], 0.05, ink(coat, 0.7)); for (const a of [-0.2, 0.11]) { line([G(a, 0.2), G(a, 0.02)], 0.055, hide); line([G(a, 0.035), G(a, 0)], 0.055, dark); }
  line([G(-0.17, 0.27), G(0.14, 0.27)], 0.2, hide, 'round'); line([G(-0.26, 0.32), G(-0.32, 0.42)], 0.05, hide, 'round');
  if (k % 4 === 3) ball(...G(-0.05, 0.28), 0.08, 0.06, dark);
  line([G(0.17, 0.3), G(0.27, 0.48 - nod)], 0.11, hide, 'round');
  ball(...G(0.33, 0.49 - nod), 0.115, 0.068, hide, 0.45 * e); ball(...G(0.42, 0.45 - nod), 0.035, 0.028, dark); ball(...G(0.335, 0.52 - nod), 0.018, 0.018, ink('#23201d'));
  for (const o of [0, 0.05]) { const [ax, ay] = P(...G(0.27 + o, 0.54 - nod)), [bx, by] = P(...G(0.2 + o, 0.68 - nod)), [cx, cy] = P(...G(0.09 + o, 0.69 - nod)); g.strokeStyle = ink(o ? '#8b7355' : '#6d5942'); g.lineWidth = Math.max(0.8, 0.04 * u); g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(bx, by, cx, cy); g.stroke(); }
  line([G(0.24, 0.52 - nod), G(0.15, 0.49 - nod)], 0.045, dark); line([G(0.37, 0.43 - nod), G(0.36, 0.34 - nod)], 0.035, hide);
}
// Yoga, on hands and knees in office clothes, with a goat standing on top.
function yogi(p: Painter, x: number, y: number, z: number, k: number, frame: number, s = 1): void {
  const g = ctx(p), u = 0.3 * s * p.B, { P, line, ball } = pencil(p, x, y, z, u), d = P(1, 0)[0] > P(0, 0)[0] ? 1 : -1, back = 0.36 + [0, 0.012, 0.02, 0.008][(frame + k) & 3], ink = (hex: string, f = 1): string => flood(p, hex, f, 0.5);
  const suit = SUITS[k % 6], pale = suit === '#f7f4ec', jacket = ink(suit), trousers = ink(pale ? '#2b3856' : suit, 0.84), skin = ink(SKIN[hashInt(k, 3, 5) % 6]);
  // The mat, then the far arm and leg, the back, the near arm and leg, the head.
  g.fillStyle = ink(SEATS[(k * 3) % 7], 1.02); g.beginPath(); g.moveTo(...P(-0.62, -0.1)); g.lineTo(...P(0.56, -0.1)); g.lineTo(...P(0.66, 0.1)); g.lineTo(...P(-0.52, 0.1)); g.closePath(); g.fill();
  line([[-0.25, back - 0.05], [-0.25, 0.05], [-0.48, 0.05]], 0.13, ink(pale ? '#2b3856' : suit, 0.66)); line([[0.27, back - 0.03], [0.29, 0.05]], 0.095, ink(suit, 0.72));
  line([[-0.31, back], [0.32, back + 0.02]], 0.21, jacket, 'round');
  line([[-0.3, back - 0.02], [-0.3, 0.0], [-0.55, 0.0]], 0.14, trousers); line([[-0.52, 0.0], [-0.6, 0.02]], 0.1, ink('#1b1c20'));
  line([[0.26, back], [0.24, 0.02]], 0.1, ink(suit, 0.9)); line([[0.24, 0.05], [0.24, -0.02]], 0.09, skin);
  if (k % 3 !== 2) line([[0.37, back - 0.02], [0.38, back - 0.24]], 0.055, ink(['#e5484d', '#ffcf3a', '#2f80ed'][k % 3]));
  ball(0.5, back + 0.02, 0.105, 0.105, skin); { const [hx, hy] = P(0.49, back + 0.045); g.fillStyle = ink(HAIR[hashInt(k, 13, 9) % 5]); g.beginPath(); g.arc(hx, hy, 0.115 * u, d > 0 ? Math.PI * 0.8 : Math.PI * 1.1, d > 0 ? Math.PI * 1.9 : Math.PI * 2.2); g.fill(); }
  goat(p, x, y, z, k, frame, s, back + 0.1);
}

// A food truck with its hatch up, and what it sells on the roof.
function foodTruck(m: DistrictModel, x: number, y: number, hex: string, trim: string, sells: 'donut' | 'cone', st: Stage): void {
  const L = 0.52, W = 0.22, x0 = x - L / 2, y0 = y - W / 2, open = !st.closed;
  m.add(x0, y0, 0, x0 + L, y0 + W, 0.31, (p) => {
    p.box(x0, y0, 0.03, L, W, 0.26, hex, { top: '#fffaf0', faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x0, y0, L, W), f = q.shadeOf(s), on = staffLit(q) && open;
      q.wall(s, pl, lo, hi, 0.03, 0.055, q.col('#2c2f33', f)); q.wall(s, pl, lo, hi, 0.09, 0.105, q.col(trim, f));
      if (s === 's') {
        q.wall(s, pl, lo + 0.08, hi - 0.14, 0.13, 0.245, on ? q.lit('#ffe7a3') : q.col(open ? '#4a3a30' : '#c9ced3', f)); q.wall(s, pl, lo + 0.07, hi - 0.13, 0.118, 0.13, q.col('#fffaf0', f));
        if (open) { q.wall(s, pl, lo + 0.17, lo + 0.215, 0.13, 0.18, q.col('#fffaf0', f)); wallDisc(q, s, pl, lo + 0.192, 0.2, 0.02, q.col('#e0ac82', f), 12); q.wall(s, pl, lo + 0.17, lo + 0.215, 0.212, 0.232, q.col('#ffffff', f)); }
      }
      if (s === 'e') q.wall(s, pl, lo + 0.02, hi - 0.02, 0.15, 0.26, q.col('#3d5263', f));
      if (s === 's' || s === 'n') for (const u of [lo + 0.1, hi - 0.09]) wheel(q, s, pl, u, 0.045);
    }) });
  });
  m.shade(x0, y0, L, W, 0.3);
  if (open) m.add(x0 + 0.05, y0 + W, 0.2, x0 + L - 0.1, y0 + W + 0.11, 0.32, (p) => p.awning('s', y0 + W, x0 + 0.05, x0 + L - 0.1, 0.3, 0.1, trim, 6));
  m.add(x - 0.1, y - 0.06, 0.31, x + 0.1, y + 0.06, 0.54, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0.42), R = 0.085 * p.B, lit = (h: string): string => flood(p, h, 1, open ? 0.75 : 0);
    if (sells === 'donut') {
      g.lineWidth = R * 0.72; g.strokeStyle = lit('#c98a4a'); g.beginPath(); g.ellipse(X, Y, R * 0.72, R * 0.78, 0, 0, TAU); g.stroke();
      g.lineWidth = R * 0.5; g.strokeStyle = lit('#ff7ab8'); g.beginPath(); g.ellipse(X, Y - R * 0.04, R * 0.72, R * 0.76, 0, 0, TAU); g.stroke();
      for (let k = 0; k < 11; k++) { const a = k / 11 * TAU, r = R * (0.62 + 0.2 * (k % 2)), c = [X + Math.cos(a) * r, Y + Math.sin(a) * r * 1.06 - R * 0.04]; g.strokeStyle = lit(['#ffffff', '#ffe14d', '#58c4f5'][k % 3]); g.lineWidth = R * 0.1; g.beginPath(); g.moveTo(c[0] - R * 0.07, c[1]); g.lineTo(c[0] + R * 0.07, c[1] + R * 0.06 * (k % 2 ? 1 : -1)); g.stroke(); }
    } else {
      g.fillStyle = lit('#d99a4e'); g.beginPath(); g.moveTo(X - R * 0.62, Y + R * 0.05); g.lineTo(X + R * 0.62, Y + R * 0.05); g.lineTo(X, Y + R * 1.25); g.closePath(); g.fill();
      for (const [a, b, r, h] of [[-0.34, -0.2, 0.46, '#ffd9e6'], [0.34, -0.2, 0.46, '#8fdcc6'], [0, -0.72, 0.48, '#fff6df']] as const) { g.fillStyle = lit(h); g.beginPath(); g.arc(X + a * R, Y + b * R, r * R, 0, TAU); g.fill(); }
      g.fillStyle = lit('#e5484d'); g.beginPath(); g.arc(X, Y - R * 1.24, R * 0.16, 0, TAU); g.fill();
    }
  });
}

function bike(p: Painter, x: number, y: number, dx: number, dy: number, hex: string): void {
  const g = ctx(p), at = (u: number, z: number): [number, number] => [p.X(x + dx * u, y + dy * u), p.Y(x + dx * u, y + dy * u, z)], lw = pen(p, 0.009, 0.7), R = 0.034 * p.zk;
  g.strokeStyle = p.col('#2b2f36'); g.lineWidth = lw; for (const u of [-0.05, 0.05]) { const [X, Y] = at(u, 0.034); g.beginPath(); g.ellipse(X, Y, R * 0.8, R, 0, 0, TAU); g.stroke(); }
  g.strokeStyle = p.col(hex); g.lineWidth = lw * 1.4; g.beginPath(); for (const [i, [u, z]] of ([[-0.05, 0.034], [-0.02, 0.075], [0.035, 0.08], [0, 0.034], [-0.02, 0.075]] as const).entries()) { const q = at(u, z); if (i) g.lineTo(...q); else g.moveTo(...q); } g.moveTo(...at(0.05, 0.034)); g.lineTo(...at(0.03, 0.105)); g.lineTo(...at(0.048, 0.108)); g.moveTo(...at(-0.02, 0.075)); g.lineTo(...at(-0.026, 0.095)); g.stroke();
}
function bikeRack(m: DistrictModel, x: number, y: number, n: number): void {
  for (let k = 0; k < n; k++) m.add(x + k * 0.055 - 0.02, y - 0.08, 0, x + k * 0.055 + 0.02, y + 0.08, 0.12, (p) => bike(p, x + k * 0.055, y, 0, 1, SEATS[k % 7]));
}
// A push scooter pointing along (dx, dy), left where someone got off it, or with them still on it.
function scooter(m: DistrictModel, x: number, y: number, dx: number, dy: number, hex: string, rider = 0): void {
  m.add(x - 0.04, y - 0.04, 0, x + 0.04, y + 0.04, rider ? 0.25 : 0.14, (p) => {
    const at = (u: number, v: number, z: number): P3 => [x + dx * u - dy * v, y + dy * u + dx * v, z], lw = pen(p, 0.012, 0.8), draw = (): void => {
      p.line(...at(-0.06, 0, 0.02), ...at(0.05, 0, 0.02), p.col(hex), lw * 1.6); p.line(...at(0.05, 0, 0.02), ...at(0.062, 0, 0.13), p.col(hex), lw); p.line(...at(0.062, -0.026, 0.13), ...at(0.062, 0.026, 0.13), p.col('#23262c'), lw);
      for (const u of [-0.06, 0.056]) p.disc(...at(u, 0, 0.012), 0.013, p.col('#23262c'));
    }, who = (): void => { if (rider) actor(p, ...at(-0.012, 0, 0.024), rider, { arms: [[dx * 0.3, dy * 0.3, -0.08], [dx * 0.3, dy * 0.3, -0.06]] }); };
    if (near(p, x + dx, y + dy) > near(p, x, y)) { who(); draw(); } else { draw(); who(); }
  });
}

// A lawn sprinkler: two jets that sweep half a turn in a loop.
function sprinkler(m: DistrictModel, x: number, y: number, r: number, turn: number, k: number): void {
  m.add(x - 0.04, y - 0.04, 0, x + 0.04, y + 0.04, 0.3, (p) => {
    const g = ctx(p); p.line(x, y, 0, x, y, 0.05, p.col('#5d6168'), pen(p, 0.012, 0.8));
    for (const arm of [0, 1]) for (let j = 0; j < 5; j++) {
      const a = (turn / 2 + arm / 2 + k * 0.13) * TAU - j * 0.13, fade = 0.85 - j * 0.16; g.strokeStyle = p.night ? clear('#dff4ff', fade * 0.6) : p.rgba('#ffffff', fade); g.lineWidth = pen(p, 0.014 - j * 0.002, 0.7); g.beginPath();
      for (let i = 0; i <= 8; i++) { const t = i / 8, q = [x + Math.cos(a) * r * t, y + Math.sin(a) * r * t, 0.05 + 0.85 * r * t * (1 - t)] as const, X = p.X(q[0], q[1]), Y = p.Y(...q); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
      g.stroke();
    }
  });
}

// The chairman's helicopter, nose toward -x, its blades a blur.
function arrival(p: Painter, x: number, y: number, z: number, turn: number): void {
  const g = ctx(p), at = (u: number, v: number, h: number): [number, number] => [p.X(x + u, y + v), p.Y(x + u, y + v, z + h)], back = near(p, x + 1, y) > near(p, x, y), side = near(p, x, y + 1) > near(p, x, y) ? 1 : -1;
  const trace = (pts: readonly (readonly number[])[]): void => { g.beginPath(); pts.forEach(([X, Y], k) => (k ? g.lineTo(X, Y) : g.moveTo(X, Y))); g.closePath(); };
  // A rounded solid from its outline in side view: [ahead, up, half its width there].
  const shell = (pts: readonly (readonly [number, number, number])[], top: string, foot: string): void => {
    const hull = convexHull(pts.flatMap(([u, h, w]) => [at(u, w, h), at(u, -w, h), at(u, 0, h + (h > 0.15 ? 0.008 : -0.008))])) as number[][], ys = hull.map((q) => q[1]), grad = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    grad.addColorStop(0, top); grad.addColorStop(1, foot); g.fillStyle = grad; trace(hull); g.fill();
  };
  const boom = (): void => {
    shell([[0.08, 0.215, 0.03], [0.08, 0.14, 0.03], [0.38, 0.2, 0.01], [0.38, 0.175, 0.01]], p.col('#ff8f45'), p.col('#c9501a')); p.poly([x + 0.32, y, z + 0.18, x + 0.4, y, z + 0.18, x + 0.44, y, z + 0.3, x + 0.385, y, z + 0.29], p.col('#fffaf0'));
    const [X, Y] = at(0.41, 0, 0.2), R = 0.05 * p.B; g.strokeStyle = p.rgba('#2b2f36', 0.75); g.lineWidth = pen(p, 0.01); g.beginPath(); for (const a of [turn * Math.PI, turn * Math.PI + Math.PI / 2]) { g.moveTo(X - Math.cos(a) * R, Y - Math.sin(a) * R); g.lineTo(X + Math.cos(a) * R, Y + Math.sin(a) * R); } g.stroke();
  };
  g.strokeStyle = p.col('#3a4048'); g.lineWidth = pen(p, 0.014, 0.9);
  for (const v of [-0.07, 0.07]) { g.beginPath(); g.moveTo(...at(-0.17, v, 0.024)); g.lineTo(...at(-0.14, v, 0.01)); g.lineTo(...at(0.12, v, 0.01)); for (const u of [-0.08, 0.06]) { g.moveTo(...at(u, v, 0.01)); g.lineTo(...at(u, v * 0.6, 0.09)); } g.stroke(); }
  if (!back) boom();
  shell([[-0.175, 0.12, 0.03], [-0.15, 0.165, 0.05], [-0.09, 0.21, 0.06], [-0.02, 0.23, 0.06], [0.07, 0.225, 0.055], [0.14, 0.19, 0.035], [0.12, 0.13, 0.05], [0.05, 0.08, 0.06], [-0.09, 0.07, 0.06], [-0.155, 0.09, 0.045]], p.col('#ff9a4d'), p.col('#d9571c'));
  const pane = (f: number): string => (p.night ? p.lit(f ? '#ffe9b0' : '#d99a4a') : p.col(f ? '#e4f6fc' : '#4a7f99'));
  shell([[-0.17, 0.125, 0.03], [-0.147, 0.163, 0.05], [-0.09, 0.206, 0.057], [-0.05, 0.216, 0.057], [-0.055, 0.125, 0.06], [-0.11, 0.115, 0.055]], pane(1), pane(0));
  g.fillStyle = pane(0); trace([at(-0.03, 0.064 * side, 0.135), at(0.045, 0.062 * side, 0.135), at(0.045, 0.06 * side, 0.195), at(-0.03, 0.061 * side, 0.2)]); g.fill();
  if (back) boom();
  p.line(x, y, z + 0.225, x, y, z + 0.285, p.col('#3a4048'), pen(p, 0.022, 1)); p.disc(x, y, z + 0.286, 0.36, p.rgba('#e9eef2', p.night ? 0.16 : 0.32));
  g.strokeStyle = p.rgba('#2b2f36', 0.78); g.lineWidth = pen(p, 0.018, 0.9); g.beginPath();
  for (const o of [0, 0.5]) { const a = (turn / 2 + o) * Math.PI; g.moveTo(...at(-Math.cos(a) * 0.36, -Math.sin(a) * 0.36, 0.287)); g.lineTo(...at(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.287)); }
  g.stroke();
}
// The chairman, and a coffee you can see from the lawn.
function chairman(p: Painter, x: number, y: number, z: number): void {
  const g = ctx(p), [hx, hy] = actor(p, x, y, z, 4, { shirt: '#17181d', legs: '#4d6a94', hair: '#e9ebed', h: 0.26, arms: [[-0.2, 0.2, 0.02], [0, 0.05, -0.3]] }), w = 0.02 * p.B, h = 0.05 * p.B, d = hx < p.X(x, y) ? -1 : 1, cx = hx + d * w * 0.7;
  g.fillStyle = flood(p, '#ffffff', 1, 0.7); g.beginPath(); g.moveTo(cx - w, hy - h * 0.8); g.lineTo(cx + w, hy - h * 0.8); g.lineTo(cx + w * 0.72, hy + h * 0.3); g.lineTo(cx - w * 0.72, hy + h * 0.3); g.closePath(); g.fill();
  g.fillStyle = flood(p, '#8a5a34', 1, 0.7); g.fillRect(cx - w * 0.86, hy - h * 0.46, w * 1.72, h * 0.4);
  g.strokeStyle = p.rgba('#ffffff', 0.8); g.lineWidth = pen(p, 0.007); g.beginPath(); for (const o of [-0.4, 0.4]) { g.moveTo(cx + o * w, hy - h); g.quadraticCurveTo(cx + o * w + w * 0.6, hy - h * 1.4, cx + o * w, hy - h * 1.8); } g.stroke();
}

// The hill: five rings of glass, each set back from the last and shorter round, with a garden on every step.
const HILL = { x: 2, y: 2.1, out: 1.9, in: [0.84, 1.05, 1.26, 1.46, 1.63], half: [101, 86, 68, 50, 33], h: 0.37 } as const;
function ringOf(k: number, grow = 0): P2[] {
  const r = HILL.in[k] - grow, R = HILL.out - 0.02 * k + grow, a = HILL.half[k] * Math.PI / 180, q = (R - r) / 2, c = (R + r) / 2, n = Math.round(a * 2 * R / 0.14), pts: P2[] = [];
  const at = (f: number, d: number, s = 0): P2 => [HILL.x + Math.sin(f) * d + Math.cos(f) * s, HILL.y - Math.cos(f) * d + Math.sin(f) * s];
  for (let i = 0; i <= n; i++) pts.push(at(-a + 2 * a * i / n, R));
  for (let i = 1; i < 7; i++) { const t = Math.PI * i / 7; pts.push(at(a, c + Math.cos(t) * q, Math.sin(t) * q)); }
  for (let i = n; i >= 0; i--) pts.push(at(-a + 2 * a * i / n, r));
  for (let i = 1; i < 7; i++) { const t = Math.PI * i / 7; pts.push(at(-a, c - Math.cos(t) * q, -Math.sin(t) * q)); }
  return pts;
}
interface Planted { x: number; y: number; draw: (p: Painter) => void }
const onHill = (deg: number, d: number): [number, number] => { const a = deg * Math.PI / 180; return [HILL.x + Math.sin(a) * d, HILL.y - Math.cos(a) * d]; };
function hillside(m: DistrictModel, st: Stage, court: readonly Planted[], outside: readonly Planted[], onRoofs: readonly (Planted & { k: number })[]): void {
  const { h, in: r, half } = HILL, shut = st.closed, spot = onHill;
  // What grows on each step: a hedge along its edge, and trees and beds where the step is wide.
  const planted: Planted[][] = r.map(() => []);
  r.forEach((q, k) => {
    const n = Math.round(half[k] * 2 * q * Math.PI / 180 / 0.115), z = (k + 1) * h;
    for (let i = 0; i < n; i++) {
      const deg = -half[k] + 2 * half[k] * (i + 0.5) / n, [x, y] = spot(deg, q + 0.055), s = 0.04 + 0.018 * hash01(i, k, 4), hue = ['#3f8f45', '#57a64f', '#6db85a', '#4c9a47'][hashInt(i, k, 6) & 3];
      planted[k].push({ x, y, draw: (p) => { p.blob(x, y, z + s * 0.6, s, hue); if (hash01(i, k, 9) < 0.3) p.disc(x, y, z + s * 1.5, 0.016, p.col(['#ffcf3a', '#ff7ab0', '#ffffff'][i % 3])); } });
    }
    // Trees at the back of each step, leaving its rounded end clear.
    if (k < 4) for (const s of [-1, 1]) [[half[k + 1] + 11, HILL.out - 0.17], [half[k] - 1, HILL.out - 0.2], [half[k] + 6, q + 0.34]].forEach(([deg, d], j) => {
      const [x, y] = spot(s * deg, d), size = 0.4 + 0.14 * hash01(j + s, k, 8);
      if (j < 2 || k % 2 === (s > 0 ? 0 : 1)) planted[k].push({ x, y, draw: (p) => p.tree(x, y, (j + k) % 3 ? 1 : 3, size, j * 7 + k, z) });
    });
  });
  for (const o of onRoofs) planted[o.k].push(o);
  m.add(0.06, 0.16, 0, 3.94, 3.0, 5 * h + 0.01, (p) => {
    const on = staffLit(p) && !shut, rings = r.map((_, k) => ringOf(k));
    const split = (items: readonly Planted[], k: number): [Planted[], Planted[]] => {
      const wall = rings[k], ahead: Planted[] = [], behind: Planted[] = [];
      for (const o of items) { let best = 9, q: P2 = [0, 0]; if (wall) for (const w of wall) { const d = Math.hypot(w[0] - o.x, w[1] - o.y); if (d < best) { best = d; q = w; } } (!wall || near(p, o.x, o.y) > near(p, q[0], q[1]) ? ahead : behind).push(o); }
      const deep = (a: Planted, b: Planted): number => near(p, a.x, a.y) - near(p, b.x, b.y); return [behind.sort(deep), ahead.sort(deep)];
    };
    const nearer = (o: Planted): boolean => near(p, o.x, o.y) > near(p, HILL.x, HILL.y);
    outside.filter((o) => !nearer(o)).forEach((o) => o.draw(p));
    let [behind, ahead] = split(court, 0);
    behind.forEach((o) => o.draw(p));
    r.forEach((_, k) => {
      const z = k * h, ring = rings[k], lip = ringOf(k, 0.028);
      for (const q of facets(p, ring)) {
        const roll = hash01(q.i >> 1, k, p.seed), up = z + h - 0.06, [ax, ay] = q.a;
        if (on) {
          // Bright under the ceilings, dimmer at the floor, with people about.
          upright(p, q.a, q.b, z, up, p.lit(LAMPLIGHT[hashInt(q.i >> 1, k, p.seed) % 5], roll < 0.12 ? 0.7 : 0.94)); upright(p, q.a, q.b, up - 0.05, up - 0.02, p.lit('#fffdf0')); upright(p, q.a, q.b, z, z + 0.05, clear('#b86a2a', 0.35));
        } else { upright(p, q.a, q.b, z, up, p.col(shut ? '#8b9ba1' : mix('#3f8199', '#7fc0d2', 0.25 * k + 0.2 * roll), q.f * 1.05)); if (!p.night && !shut) upright(p, q.a, q.b, z + h * 0.52, up, p.rgba('#d9f3f8', 0.32)); }
        if (!shut && roll > 0.74 && p.B >= 48) {
          const len = Math.hypot(q.b[0] - ax, q.b[1] - ay) || 1, at = (t: number): P2 => [ax + (q.b[0] - ax) * (0.5 + t / len), ay + (q.b[1] - ay) * (0.5 + t / len)], ink = on ? '#9c5b30' : p.col('#24495a', q.f), [hx, hy] = at(0);
          upright(p, at(-0.018), at(0.018), z, z + 0.115, ink); const g = ctx(p); g.fillStyle = ink; g.beginPath(); g.arc(p.X(hx, hy), p.Y(hx, hy, z + 0.138), Math.max(0.7, 0.017 * p.S), 0, TAU); g.fill();
        }
        p.line(ax, ay, z, ax, ay, up, on ? clear('#fffaf0', 0.55) : p.col('#f4f8f8', q.f), pen(p, 0.009));
      }
      ahead.forEach((o) => o.draw(p));
      for (const q of facets(p, lip)) upright(p, q.a, q.b, z + h - 0.065, z + h, on ? p.lit('#fff6e0', 0.45 + 0.5 * q.f) : p.col('#ffffff', Math.min(1.02, q.f + 0.1)));
      level(p, lip, z + h, p.col('#f1ede2', 1.03)); level(p, ringOf(k, -0.022), z + h + 0.001, p.col(k % 2 ? '#79c25f' : '#86cc6a', 1.02));
      [behind, ahead] = split(planted[k], k + 1);
      behind.forEach((o) => o.draw(p));
    });
    ahead.forEach((o) => o.draw(p)); outside.filter(nearer).forEach((o) => o.draw(p));
  });
  // Its mass, in wedges of each ring.
  r.forEach((q, k) => {
    for (let s = -half[k]; s < half[k] - 1; s += 34) {
      const e = Math.min(half[k], s + 34), pts = [s, (s + e) / 2, e].flatMap((deg) => [spot(deg, q), spot(deg, HILL.out - 0.02 * k)]), xs = pts.map((o) => o[0]), ys = pts.map((o) => o[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
      m.mark(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0, (k + 1) * h);
    }
  });
}

// A round pad on a stalk above the top step, with a target on it, and now and then a helicopter.
function helipad(m: DistrictModel, x: number, y: number, z: number, r: number, st: Stage, now: Showing): void {
  m.add(x - r - 0.05, y - r, z, x + r + 0.12, y + r, Math.min(2.7, z + 0.62), (p) => {
    const on = staffLit(p) && !st.closed, zt = z + 0.1;
    p.cylinder(x, y, z, zt - 0.03, r * 0.42, '#cfd6da', false); p.cylinder(x, y, zt - 0.035, zt, r, on ? '#ffffff' : '#f7f5ee', false);
    p.disc(x, y, zt, r, p.col('#f7f5ee')); p.disc(x, y, zt + 0.001, r * 0.88, p.col('#5b6b75')); p.disc(x, y, zt + 0.002, r * 0.66, p.col('#ffcf3a')); p.disc(x, y, zt + 0.003, r * 0.56, p.col('#5b6b75')); p.disc(x, y, zt + 0.004, r * 0.2, p.col('#ffcf3a'));
    const g = ctx(p); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, X = p.X(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94), Y = p.Y(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94, zt), lit = on && (k + now.frame) % 2 === 0; if (lit) { g.fillStyle = clear('#7dffb0', 0.35); g.beginPath(); g.arc(X, Y, 0.03 * p.B, 0, TAU); g.fill(); } g.fillStyle = lit ? p.lit('#d8ffe6') : p.col('#54b37b'); g.beginPath(); g.arc(X, Y, Math.max(0.8, 0.011 * p.B), 0, TAU); g.fill(); }
    if (!st.event) return;
    const px = x - 0.1, py = y + r * 0.78, front = near(p, px, py) > near(p, x, y), who = (): void => chairman(p, px, py, zt);
    if (!front) who(); arrival(p, x + 0.02, y - 0.08, zt + 0.004, now.turn); if (front) who();
  });
}

function headquarters(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  if (v === 0) hillCampus(m, st, now); else crossCampus(m, st, now);
}

// The lawn's people: at ease, in ranks when the chairman lands, or at their yoga. After hours in
// goat country, only the goats.
function onTheLawn(m: DistrictModel, st: Stage, now: Showing, spots: readonly (readonly [number, number, number])[], ranks: readonly P2[], mats: readonly P2[]): void {
  const herd = now.scene === 1, put = (x: number, y: number, h: number, draw: (p: Painter) => void): void => m.add(x - 0.045, y - 0.045, 0, x + 0.045, y + 0.045, h, draw);
  if (st.closed) { if (herd) mats.filter((_, k) => k % 2 === 1).forEach(([x, y], k) => put(x, y, 0.3, (p) => { if (k % 2) beanbag(p, x, y, 0, 0.09, SEATS[k % 7]); goat(p, x, y, 0, k * 3 + 1, now.frame, 0.9, k % 2 ? 0.26 : 0); })); return; }
  if (herd) mats.forEach(([x, y], k) => put(x, y, 0.36, (p) => yogi(p, x, y, 0, k, now.frame, 0.9)));
  else if (st.event) ranks.forEach(([x, y], k) => put(x, y, 0.22, (p) => typist(p, x, y, 0, k * 3 + 1, 0, 1, null, 2, now.frame + k, 1.12)));
  else spots.slice(0, st.busy ? 99 : Math.ceil(spots.length * 0.42)).forEach(([x, y, q], k) => {
    const [dx, dy] = ([[0, 1], [0.7, 0.7], [-0.7, 0.7], [1, 0], [0, -1], [-1, 0]] as const)[q % 6];
    if (k % 7 === 6) put(x, y, 0.24, (p) => actor(p, x, y, 0, q, { hold: '#ffffff', arms: [[0.2, 0.05, -0.05], [0, 0.05, -0.3]] }));
    else put(x, y, 0.22, (p) => typist(p, x, y, 0, q, dx, dy, k % 4 ? SEATS[(k * 5) % 7] : null, 0, now.frame, 1.12));
  });
}
// A flying disc between two people, there and back.
function catchers(m: DistrictModel, x0: number, x1: number, y: number, now: Showing): void {
  const t = [0, 0.5, 1, 0.5][now.frame], x = x0 + 0.08 + (x1 - x0 - 0.16) * t;
  cast(m, x0, y, 31, { shirt: '#ffcf3a', arms: [[0.3, 0, now.frame === 0 ? 0.25 : 0.05], [0.2, 0, -0.1]] }); cast(m, x1, y, 44, { shirt: '#2fb5a8', arms: [[-0.3, 0, now.frame === 2 ? 0.25 : 0.05], [-0.2, 0, -0.1]] });
  m.add(x0 + 0.04, y - 0.02, 0.12, x1 - 0.04, y + 0.02, 0.4, (p) => { const z = 0.17 + 0.12 * Math.sin(Math.PI * t); p.disc(x, y, z, 0.032, p.col('#e5484d', 0.8)); p.disc(x, y, z + 0.008, 0.03, p.col('#ff6b6f')); });
}
function customers(m: DistrictModel, x: number, y: number, n: number, seed: number, turn: number): void { queue(m, [x, y, x + 0.6, y + 0.02], n, seed, turn, { gap: 0.09 }); }

function hillCampus(m: DistrictModel, st: Stage, now: Showing): void {
  const shut = st.closed, herd = now.scene === 1, { x: cx, y: cy, h } = HILL, tan = '#efe5ce';
  const pond = Array.from({ length: 36 }, (_, k) => { const a = k / 36 * TAU, q = 1 + 0.06 * Math.sin(2 * a + 0.5) + 0.05 * Math.sin(3 * a); return [cx + Math.cos(a) * 0.5 * q, cy + 0.02 + Math.sin(a) * 0.46 * q] as P2; });
  lot(m, C.lawn, (p) => {
    p.disc(cx, cy, 0.003, 0.83, p.col(tan)); p.flat(1.84, 2.75, 0.003, 0.32, 1.22, p.col(tan));
    for (const [x, y] of [[0.52, 3.3], [3.48, 3.3]]) p.disc(x, y, 0.0035, 0.4, p.col(tan));
    if (!shut) { spill(p, cx, cy, 1.0, '#ffd9a0', 0.4); spill(p, cx, cy, 0.95, '#3fd6ea', 0.35); spill(p, 2, 3.4, 1.7, '#ffd9a0', 0.3); }
    basin(p, pond, now.turn, 13, { edge: '#d8cba6', dark: shut });
    for (const [x, y, r] of [[1.72, 1.98, 0.05], [1.8, 2.07, 0.04], [2.26, 2.3, 0.05], [2.18, 2.38, 0.035]]) { p.disc(x, y, 0.008, r, p.col('#4f9f4a')); p.disc(x + 0.01, y, 0.009, r * 0.3, p.col('#ff9ccb')); }
  });
  // The court round the pond: the way in, ducks, a jet, and whoever is out for a stroll.
  const court: Planted[] = [], roofs: (Planted & { k: number })[] = [], who = (x: number, y: number, k: number, o: Act = {}): Planted => ({ x, y, draw: (p) => actor(p, x, y, 0, k, { arms: [[0.04, 0.06, -0.3], [-0.04, 0.06, -0.3]], ...o }) });
  court.push({ x: 2, y: 1.34, draw: (p) => {
    const on = staffLit(p) && !shut; if (p.visible('s')) { p.wall('s', 1.27, 1.84, 2.16, 0, 0.27, p.col('#ffffff')); p.wall('s', 1.275, 1.87, 2.13, 0, 0.25, on ? p.lit('#fff3cf') : p.col(shut ? '#6b7a80' : '#9fd3e0')); for (const x of [1.935, 2, 2.065]) p.wall('s', 1.28, x - 0.004, x + 0.004, 0, 0.25, p.col('#ffffff')); }
    p.box(1.8, 1.25, 0.27, 0.4, 0.17, 0.028, on ? '#fff6e0' : '#ff7a2f', { glow: on });
  } });
  court.push({ x: 2, y: 2.12, draw: (p) => { if (shut) return; const g = ctx(p), X = p.X(2, 2.12), Y = p.Y(2, 2.12, 0.01), H = (0.22 + 0.02 * Math.sin(now.turn * TAU)) * p.zk; g.strokeStyle = p.night ? clear('#e8fbff', 0.8) : p.rgba('#ffffff', 0.9); g.lineWidth = pen(p, 0.012, 0.8); g.beginPath(); for (const d of [-0.075, -0.035, 0, 0.035, 0.075]) { g.moveTo(X, Y); g.quadraticCurveTo(X + d * 0.55 * p.B, Y - H * 1.5, X + d * p.B, Y - H * 0.06); } g.stroke(); } });
  for (const [x, y, k] of [[1.72, 2.26, 0], [1.79, 2.31, 1], [1.86, 2.35, 2], [2.27, 2.0, 3]]) court.push({ x, y, draw: (p) => {
    const g = ctx(p), X = p.X(x, y) + 0.014 * p.B * sway(now.turn, 5), Y = p.Y(x, y, 0.012), R = (k === 0 || k === 3 ? 0.026 : 0.018) * p.B; g.fillStyle = p.col(k === 3 ? '#8a6a4a' : k ? '#ffe27a' : '#ffffff'); g.beginPath(); g.ellipse(X, Y - R * 0.4, R, R * 0.55, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(X - R * 0.75, Y - R * 1.15, R * 0.45, 0, TAU); g.fill(); g.fillStyle = p.col('#ff9a2f'); g.fillRect(X - R * 1.5, Y - R * 1.15, R * 0.4, R * 0.24);
  } });
  for (const [deg, d, s] of [[-64, 0.72, 0.34], [58, 0.73, 0.36], [-30, 0.73, 0.3], [32, 0.73, 0.32]]) { const [x, y] = onHill(deg, d); court.push({ x, y, draw: (p) => p.tree(x, y, 1, s, Math.round(deg + 90), 0) }); }
  if (!shut) {
    court.push(who(1.56, 1.72, 3), who(1.5, 1.8, 8, { hold: '#ffffff', arms: [[-0.18, 0.05, 0], [0, 0, -0.3]] }), who(2.12, 1.48, 12), who(2.62, 2.2, 21), who(1.9, 2.74, 30));
    if (st.busy) court.push(who(1.85, 1.5, 41), who(1.36, 2.2, 42), who(1.42, 2.36, 43), who(2.56, 1.8, 44), who(2.5, 2.52, 45), who(2.14, 2.8, 46), who(1.7, 2.68, 47));
    // One at either end of each step, out past where the next one up stops.
    const step: [number, number, number][] = [[-112, 1.42, 0], [112, 1.42, 0], [-89, 1.48, 1], [89, 1.48, 1], [-65, 1.55, 2], [65, 1.55, 2], [-46, 1.65, 3], [46, 1.65, 3]];
    step.slice(0, herd || st.busy ? 8 : 4).forEach(([deg, d, k], i) => { const [x, y] = onHill(deg, d), z = (k + 1) * h; roofs.push({ x, y, k, draw: (p) => (herd ? yogi(p, x, y, z, i + 30, now.frame, 0.82) : typist(p, x, y, z, i * 7 + 2, 0, 1, SEATS[i % 7], st.event ? 2 : 0, now.frame + i, 1.05)) }); });
  } else if (herd) for (const [deg, d, k] of [[-112, 1.42, 0], [89, 1.48, 1], [-65, 1.55, 2], [46, 1.65, 3]] as const) { const [x, y] = onHill(deg, d); roofs.push({ x, y, k, draw: (p) => goat(p, x, y, (k + 1) * h, k * 5 + 2, now.frame, 0.9) }); }
  const corners = ([[0.3, 0.42, 0.8], [3.7, 0.42, 0.75], [0.2, 0.9, 0.55], [3.82, 0.85, 0.6]] as const).map(([x, y, s], k): Planted => ({ x, y, draw: (p) => p.tree(x, y, k % 2 ? 0 : 1, s, k * 3 + 1, 0) }));
  hillside(m, st, court, corners, roofs);
  for (const q of corners) m.softShadow(q.x, q.y, 0.12, 0.5);
  helipad(m, 2, 0.6, 5 * h + 0.01, 0.33, st, now);
  foodTruck(m, 0.5, 3.24, '#ffcf3a', '#e5484d', 'donut', st); foodTruck(m, 3.5, 3.24, '#7fdccb', '#ff7ab0', 'cone', st);
  bikeRack(m, 1.16, 3.08, 7);
  for (const [x, y, dx, dy, k] of [[2.36, 3.13, 0.8, 0.6, 2], [2.46, 3.2, -0.6, 0.8, 0], [2.5, 3.08, 1, 0, 4]]) scooter(m, x, y, dx, dy, SEATS[k]);
  if (!shut && !herd && !st.event) scooter(m, 2.04, 3.7 + 0.05 * sway(now.turn), 0, -1, '#2fb5a8', 9);
  for (const [x, y] of [[1.76, 3.06], [2.24, 3.06], [0.1, 3.52], [3.9, 3.52]]) globes(m, x, y, 0.3);
  for (const [x, y, s] of [[0.12, 3.06, 0.6], [3.88, 3.06, 0.6], [2.62, 3.1, 0.5]]) tree(m, x, y, 1, s, Math.round(x * 9));
  if (shut) for (const [x, y, k] of [[0.7, 3.74, 1], [1.36, 3.6, 2], [2.66, 3.62, 3], [3.3, 3.74, 4]]) sprinkler(m, x, y, 0.42, now.turn, k);
  const mats: P2[] = [[1.15, 3.29], [0.28, 3.76], [1.82, 3.29], [0.95, 3.76], [2.5, 3.29], [1.62, 3.76], [2.29, 3.76], [2.96, 3.76], [3.62, 3.76]];
  const ranks = Array.from({ length: 24 }, (_, k): P2 => [0.42 + (k % 8) * 0.45, 3.52 + Math.floor(k / 8) * 0.185]);
  onTheLawn(m, st, now, clearOf(m, scatter(0.2, 3.56, 3.6, 0.34, 20, 14, 0.19), 0.05), ranks, mats);
  if (shut || herd) return;
  if (!st.event) { customers(m, 0.36, 3.46, st.busy ? 5 : 2, 6, now.turn); customers(m, 3.3, 3.46, st.busy ? 5 : 2, 9, now.turn); catchers(m, 1.34, 2.72, 3.34, now); }
}

// A long bar of offices: floors of glass between white slabs, with fins that run through a range of color.
function glassBar(p: Painter, x: number, y: number, z: number, w: number, d: number, floors: number, fh: number, shut: boolean, salt: number, fins?: readonly [string, string]): void {
  const layers: Layer[] = [];
  for (let f = 0; f < floors; f++) {
    const zs = z + f * fh, zf = zs + 0.045;
    layers.push({ h: 0.045, hex: '#ffffff', out: 0.03, top: '#e6e2d8', wall: (q, s, pl, lo, hi) => { if (staffLit(q) && !shut) q.wall(s, pl, lo, hi, zs, zf, q.lit('#fff6e0', 0.42 + 0.5 * q.shadeOf(s))); } }, { h: fh - 0.045, hex: '#4b8198', wall: (q, s, pl, lo, hi) => {
      const n = Math.round((hi - lo) / 0.115), cw = (hi - lo) / n, k = q.shadeOf(s), on = staffLit(q) && !shut, h = fh - 0.045, dir = s === 's' || s === 'e' ? 0.026 : -0.026;
      for (let c = 0; c < n; c++) {
        const roll = hash01((c >> 1) + salt, f * 7 + s.charCodeAt(0), q.seed), a = lo + c * cw, b = a + cw;
        if (on) { q.wall(s, pl, a, b, zf, zf + h, q.lit(LAMPLIGHT[hashInt((c >> 1) + salt, f, q.seed) % 5], roll < 0.1 ? 0.7 : 0.97)); q.wall(s, pl, a, b, zf + h - 0.03, zf + h - 0.014, q.lit('#fffdf0')); }
        else { q.wall(s, pl, a, b, zf, zf + h, q.col(shut ? '#8b9ba1' : mix('#397d97', '#8ac8d8', 0.2 + 0.18 * f + 0.25 * roll), k * 1.06)); if (!q.night && !shut) q.wall(s, pl, a, b, zf + h * 0.55, zf + h, q.rgba('#e2f6fa', 0.34)); }
        if (!shut && roll > 0.7 && q.B >= 48) { const u = a + cw * 0.5, ink = on ? '#a8683a' : q.col('#24495a', k); q.wall(s, pl, u - 0.02, u + 0.02, zf, zf + 0.1, ink); wallDisc(q, s, pl, u, zf + 0.12, 0.017, ink, 10); q.wall(s, pl, u + 0.02, u + 0.055, zf, zf + 0.055, ink); }
        q.wall(s, pl, a - 0.004, a + 0.004, zf, zf + h, on ? clear('#fffaf0', 0.6) : q.col('#eef5f6', k));
      }
      if (fins && hi - lo > 1) for (let c = 0; c <= n; c++) { const u = lo + c * cw, t = s === 's' || s === 'n' ? (u - x) / w : (u - y) / d; q.wall(s, pl + dir, u - 0.011, u + 0.011, zf, zf + h, flood(q, mix(fins[0], fins[1], t), k + 0.12, shut ? 0 : 0.85)); }
    } });
  }
  const crown = z + floors * fh;
  layers.push({ h: 0.06, hex: '#ffffff', out: 0.03, top: '#efebe0', wall: (q, s, pl, lo, hi) => { if (staffLit(q) && !shut) q.wall(s, pl, lo, hi, crown, crown + 0.06, q.lit('#fff6e0', 0.42 + 0.5 * q.shadeOf(s))); } });
  stack(p, x, y, z, w, d, layers);
}

// A slide in a spiral round a mast, from `z` down to the grass, `turns` times round, then out along +y.
function spiralSlide(m: DistrictModel, x: number, y: number, z: number, r: number, turns: number, st: Stage, now: Showing): void {
  const inner = r * 0.5, N = Math.round(turns * 26), a0 = Math.PI, end = a0 + turns * TAU, low = 0.05;
  m.add(x - r - 0.02, y - r - 0.02, 0, x + r + 0.02, y + r + 0.28, z + 0.34, (p) => {
    const g = ctx(p), on = staffLit(p) && !st.closed, pos = (t: number, q: number): P3 => { const a = a0 + (end - a0) * t; return [x + Math.cos(a) * q, y + Math.sin(a) * q, z + (low - z) * t]; }, bits: { d: number; draw: () => void }[] = [];
    const tone = (hex: string, f: number): string => (on ? p.lit(hex, Math.min(1.05, f + 0.1)) : p.col(hex, f)), deep = (q: P3): number => near(p, q[0], q[1]) + 0.8165 * q[2];
    const piece = (A: P3, B: P3, D: P3, E: P3, wall: P2): void => {
      // A to B along the inside, D to E along the outside; the outer wall curls up from D and E.
      const near0 = near(p, x + wall[0], y + wall[1]) > near(p, x, y), up = 0.062, f = faceShade(p, wall[0], wall[1]) ?? 0.95;
      const floor = (): void => p.poly([...A, ...B, ...E, ...D], tone('#ffb347', 1.02)), outer = (): void => p.poly([...D, ...E, E[0], E[1], E[2] + up, D[0], D[1], D[2] + up], tone(near0 ? '#ff6f1f' : '#ffc064', near0 ? f + 0.06 : 0.98)), inside = (): void => p.poly([...A, ...B, B[0], B[1], B[2] + 0.03, A[0], A[1], A[2] + 0.03], tone(near0 ? '#ffc064' : '#ff6f1f', 0.95));
      if (near0) { inside(); floor(); outer(); } else { outer(); floor(); inside(); }
      p.line(D[0], D[1], D[2] + up, E[0], E[1], E[2] + up, on ? p.lit('#fff2b0') : p.col('#fff0c8'), pen(p, 0.012, 0.8));
    };
    for (let i = 0; i < N; i++) {
      const A = pos(i / N, inner), B = pos((i + 1) / N, inner), D = pos(i / N, r), E = pos((i + 1) / N, r), a = a0 + (end - a0) * (i + 0.5) / N;
      bits.push({ d: deep(pos((i + 0.5) / N, (r + inner) / 2)), draw: () => piece(A, B, D, E, [Math.cos(a), Math.sin(a)]) });
    }
    // The way out along the grass.
    const c = Math.cos(end), wx = c > 0 ? 1 : -1; for (let i = 0; i < 4; i++) { const y0 = y + i * 0.06, y1 = y0 + 0.06, zz = low - 0.008 * i; bits.push({ d: deep([x + wx * (r + inner) / 2, y0 + 0.03, zz]), draw: () => piece([x + wx * inner, y0, zz], [x + wx * inner, y1, zz - 0.008], [x + wx * r, y0, zz], [x + wx * r, y1, zz - 0.008], [wx, 0]) }); }
    // Three on their way down.
    if (!st.closed) for (let k = 0; k < 3; k++) { const t = Math.min(0.985, (k + now.turn) / 3), q = pos(t, (r + inner) / 2); bits.push({ d: deep(q) + 0.05, draw: () => actor(p, q[0], q[1], q[2], k * 4 + 2, { h: 0.17, arms: [[-0.1, 0, 0.34], [0.1, 0, 0.34]] }) }); }
    const pole = (za: number, zb: number): void => p.cylinder(x, y, za, zb, 0.032, '#ffffff', true);
    for (let i = 0; i < 12; i++) { const za = (z + 0.12) * i / 12, zb = (z + 0.12) * (i + 1) / 12; bits.push({ d: deep([x, y, (za + zb) / 2]), draw: () => pole(za, zb) }); }
    bits.sort((s, t) => s.d - t.d).forEach((o) => o.draw());
    // Its hat.
    const X = p.X(x, y), Y = p.Y(x, y, z + 0.13), T = p.Y(x, y, z + 0.32), R = r * 0.72 * p.S; p.cylinder(x, y, z + 0.1, z + 0.13, r * 0.72, '#ff6f1f', false);
    for (const [d, f] of [[-1, 1.05], [1, 0.8]]) { g.beginPath(); g.moveTo(X, T); g.lineTo(X + d * R, Y); g.quadraticCurveTo(X + d * R * 0.6, Y + R * 0.5, X, Y + R * 0.5); g.closePath(); g.fillStyle = tone('#ff8a3a', f); g.fill(); }
    if (on) glowAt(p, x, y, z * 0.55, 0.85, '#ff9a3a', 0.28);
  });
  m.mark(x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4, z + 0.2);
}

function crossCampus(m: DistrictModel, st: Stage, now: Showing): void {
  const shut = st.closed, herd = now.scene === 1, zb = 0.93, top = zb + 0.06 + 3 * 0.27, path = '#efe5ce';
  lot(m, C.lawn, (p) => {
    p.flat(0.06, 2.12, 0.003, 3.88, 0.24, p.col(path)); p.flat(1.6, 2.3, 0.003, 0.3, 1.67, p.col(path)); p.disc(1.75, 2.95, 0.0032, 0.34, p.col(path));
    p.flat(0.06, 0.97, 0.003, 3.88, 0.22, p.col(path)); p.flat(1.6, 0.05, 0.003, 0.3, 1.0, p.col(path));
    for (const [x, y] of [[0.5, 2.5], [3.45, 2.5]]) p.disc(x, y, 0.0035, 0.38, p.col(path));
    // A court round the back.
    p.flat(2.4, 0.12, 0.004, 1.4, 0.74, p.col('#3a86c8')); p.flat(2.52, 0.2, 0.0045, 1.16, 0.58, p.col('#5aa7e6'));
    lines(p, [2.52, 0.2, 3.68, 0.2, 2.52, 0.78, 3.68, 0.78, 2.52, 0.2, 2.52, 0.78, 3.68, 0.2, 3.68, 0.78, 2.8, 0.28, 2.8, 0.7, 3.4, 0.28, 3.4, 0.7, 2.8, 0.49, 3.4, 0.49, 2.52, 0.28, 3.68, 0.28, 2.52, 0.7, 3.68, 0.7], 0.005, '#ffffff', 0.012);
    if (!shut) { spill(p, 2.0, 2.4, 1.9, '#ffd9a0', 0.3); spill(p, 2.72, 2.9, 0.9, '#ff9a3a', 0.4); spill(p, 2.4, 1.0, 1.4, '#ffd9a0', 0.25); }
  });
  // The long bar on the ground, with gardens on what the other one leaves of its roof.
  m.add(0.2, 1.25, 0, 3.8, 2.07, 0.87, (p) => glassBar(p, 0.2, 1.25, 0, 3.6, 0.82, 3, 0.27, shut, 3));
  m.mark(0.2, 1.25, 3.6, 0.82, 0.87);
  m.add(1.42, 1.32, 0.87, 2.08, 2.0, zb, (p) => p.box(1.42, 1.32, 0.87, 0.66, 0.68, 0.06, '#8d9aa1'));
  for (const [gx, gw] of [[0.26, 1.02], [2.24, 1.5]]) m.add(gx, 1.31, 0.87, gx + gw, 2.01, 0.88, (p) => { p.flat(gx, 1.31, 0.871, gw, 0.7, p.col('#79c25f')); p.flat(gx + 0.1, 1.56, 0.872, gw - 0.2, 0.2, p.col(path)); });
  for (const [x, y, k] of [[0.4, 1.44, 1], [0.76, 1.42, 2], [1.12, 1.46, 3], [0.5, 1.9, 4], [1.0, 1.9, 5], [2.5, 1.44, 6], [2.95, 1.42, 7], [3.5, 1.46, 8], [2.7, 1.9, 9], [3.2, 1.9, 10]]) tree(m, x, y, k % 3 ? 1 : 3, 0.42 + 0.03 * (k % 4), k, 0.88);
  // The bar across it, out over the lawn at both ends, with a running track on its roof. In two
  // lengths, so that what stands in front of the lower bar can stand under this one.
  const violet = '#7b5cd6', teal = '#22b8c6', midway = mix(violet, teal, 0.59);
  m.add(1.35, 0.2, zb, 2.15, 2.07, top, (p) => glassBar(p, 1.35, 0.2, zb, 0.8, 1.87, 3, 0.27, shut, 11, [violet, midway]));
  m.add(1.35, 2.07, zb, 2.15, 3.36, top, (p) => glassBar(p, 1.35, 2.07, zb, 0.8, 1.29, 3, 0.27, shut, 23, [midway, teal]));
  m.mark(1.35, 0.2, 0.8, 3.16, top);
  for (const [x, y] of [[1.45, 3.22], [2.05, 3.22], [1.45, 0.34], [2.05, 0.34]]) m.add(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, zb, (p) => p.cylinder(x, y, 0, zb, 0.02, '#ffffff', false));
  m.add(1.41, 1.12, top, 2.09, 3.3, top + 0.01, (p) => {
    const oval = (r: number): P2[] => { const o: P2[] = []; for (let k = 0; k <= 10; k++) { const a = Math.PI + k / 10 * Math.PI; o.push([1.75 + Math.cos(a) * r, 1.46 + Math.sin(a) * r]); } for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI; o.push([1.75 + Math.cos(a) * r, 2.96 + Math.sin(a) * r]); } return o; };
    level(p, oval(0.32), top + 0.002, p.col('#d9674a')); level(p, oval(0.19), top + 0.004, p.col('#79c25f'));
    for (const r of [0.315, 0.255, 0.195]) p.strokePoly(oval(r).flatMap(([x, y]) => [x, y, top + 0.005]), p.rgba('#ffffff', 0.85), pen(p, 0.009), true);
  });
  for (const y of [1.62, 2.02, 2.42, 2.82]) shrub(m, 1.75, y, 0.06, '#4c9a47', y > 2.2 ? '#ffcf3a' : undefined, top + 0.01);
  if (!shut) for (const [x, y, d, k] of [[2.03, 2.5, -1, 1], [1.47, 1.9, 1, 2], [2.03, 1.6, -1, 3]] as const) cast(m, x, y, k * 7, { h: 0.18, shirt: SEATS[k], legs: '#e0ac82', lean: [0, d * 0.16], arms: [[0, (now.frame + k) & 1 ? 0.2 : -0.16, 0], [0, (now.frame + k) & 1 ? -0.16 : 0.2, 0]] }, top + 0.01);
  helipad(m, 1.75, 0.66, top, 0.36, st, now);
  // The slide, and the way out to it.
  m.add(2.15, 2.68, 1.16, 2.35, 2.84, 1.42, (p) => { p.box(2.15, 2.68, 1.17, 0.2, 0.16, 0.03, '#ffffff'); if (!shut) figure(p, 2.24, 2.76, 1.2, 5, { h: 0.19 }); for (const y of [2.69, 2.83]) p.poly([2.15, y, 1.2, 2.35, y, 1.2, 2.35, y, 1.29, 2.15, y, 1.29], p.rgba('#d9f3f8', 0.6)); });
  spiralSlide(m, 2.72, 2.76, 1.2, 0.34, 2.5, st, now);
  foodTruck(m, 0.5, 2.5, '#ffcf3a', '#e5484d', 'donut', st); foodTruck(m, 3.52, 2.5, '#7fdccb', '#ff7ab0', 'cone', st);
  bikeRack(m, 0.98, 2.5, 6);
  for (const [x, y, dx, dy, k] of [[1.35, 2.47, 0.8, 0.6, 2], [1.42, 2.57, -0.6, 0.8, 0], [2.3, 2.4, 0.9, -0.4, 4]]) scooter(m, x, y, dx, dy, SEATS[k]);
  if (!shut && !herd && !st.event) scooter(m, 1.78, 3.6 + 0.05 * sway(now.turn), 0, -1, '#2fb5a8', 9);
  for (const [x, y] of [[1.52, 2.42], [1.98, 2.42], [0.1, 3.3], [2.2, 3.44], [0.1, 2.4], [3.9, 2.4]]) globes(m, x, y, 0.3);
  for (const [x, y, s, k] of [[0.14, 0.2, 0.7, 1], [0.55, 0.5, 0.75, 0], [1.05, 0.24, 0.6, 1], [0.95, 0.76, 0.55, 3], [0.24, 0.84, 0.55, 1], [3.9, 0.14, 0.5, 1], [3.9, 3.86, 0.55, 1], [0.12, 2.86, 0.6, 1], [3.9, 3.3, 0.6, 3]]) tree(m, x, y, k, s, Math.round(x * 9 + y * 5));
  m.add(3.09, 0.16, 0, 3.11, 0.82, 0.12, (p) => { p.poly([3.1, 0.16, 0.02, 3.1, 0.82, 0.02, 3.1, 0.82, 0.1, 3.1, 0.16, 0.1], p.rgba('#ffffff', 0.45)); p.line(3.1, 0.16, 0.1, 3.1, 0.82, 0.1, p.col('#ffffff'), pen(p, 0.012)); });
  if (!shut) {
    const t = [0, 0.5, 1, 0.5][now.frame], bx = 2.72 + 0.76 * t;
    cast(m, 2.62, 0.4, 51, { shirt: '#ffffff', legs: '#e0ac82', arms: [[0.24, 0, now.frame === 0 ? 0.3 : -0.05], [0.1, 0, -0.2]] }); cast(m, 3.58, 0.58, 52, { shirt: '#ffcf3a', legs: '#8d5a3b', arms: [[-0.24, 0, now.frame === 2 ? 0.3 : -0.05], [-0.1, 0, -0.2]] });
    m.add(2.7, 0.47, 0.13, 3.5, 0.51, 0.36, (p) => p.disc(bx, 0.49, 0.16 + 0.14 * Math.sin(Math.PI * t), 0.017, p.col('#e6ff4d', 1.05)));
  } else for (const [x, y, k] of [[0.7, 3.4, 1], [1.16, 3.0, 2], [2.4, 3.6, 3], [3.3, 3.5, 4]]) sprinkler(m, x, y, 0.42, now.turn, k);
  const ranks: P2[] = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) { const x = 0.3 + i * 0.48, y = 2.98 + j * 0.21; if (x < 1.4 || y > 3.45) ranks.push([x, y]); }
  const mats: P2[] = [[0.3, 2.86], [1.08, 2.88], [0.5, 3.31], [1.19, 3.33], [0.3, 3.76], [3.3, 3.33], [0.99, 3.76], [1.68, 3.76], [2.37, 3.76], [3.06, 3.76]];
  onTheLawn(m, st, now, clearOf(m, [...scatter(0.25, 2.9, 1.2, 0.95, 13, 21, 0.2), ...scatter(2.1, 3.5, 1.7, 0.36, 11, 22, 0.2)].sort((a, b) => a[2] - b[2]), 0.05), clearOf(m, ranks.map(([x, y]) => [x, y, 0]), 0.03).map(([x, y]) => [x, y]), mats);
  if (shut || herd || st.event) return;
  customers(m, 0.36, 2.73, st.busy ? 5 : 2, 6, now.turn); customers(m, 3.34, 2.73, st.busy ? 5 : 2, 9, now.turn);
}

export const HEADQUARTERS = defineDistrict({
  key: 'headquarters', name: 'Corporate Headquarters', family: 'commerce', size: 4, height: 2.7, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['Laptops on the lawn', 'The whole office outdoors', 'Dark, the sprinklers on', 'The chairman lands, and everyone types very hard'],
  front: 'The pond, the lawn and the food trucks face +y.',
  lit: 'staff',
  build: headquarters,
});
