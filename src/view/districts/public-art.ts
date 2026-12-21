/* Public Art: what the town's artists make with the Culture they build up, in the plan's order: a
   street sculpture, then a sculpture garden, then the larger monument and the fountain that spans
   a plaza. No statues of people, mayors included: the pieces are the abstract civic sculpture towns
   commission, in painted and weathering steel, bronze, marble and polished steel.

   Street Sculpture (1x1): one piece on a granite base at a sidewalk corner, with a bench and a lamp.
     Variants: a red steel stabile of two crossing arches, a black cube balanced on its corner, a
     polished steel sphere, three painted steel rings. Busy: a crowd and someone sketching. Closed:
     taped off for cleaning. Event: the unveiling, under a red drape behind a ribbon.
   Sculpture Garden (2x2): lawns, gravel walks, a pool, benches and four pieces on plinths.
     Variants: a formal cross of walks round a round pool inside hedges; an open lawn below a long
     pool. Busy: a guided tour. Closed: the gates shut. Event: a truck crane lowers a new piece
     onto its plinth.
   Monument (3x3). Variants: a stainless steel arch on a granite plaza over a reflecting pool; a
     granite obelisk with a gilded tip on stepped granite, in a ring of flowers and flags. Busy: a
     tour group. Closed: a boom lift washing it behind barriers. Event: a ceremony with rows of
     chairs, a podium and wreaths, and candles along the front after dark.
   Fountain (4x4): a round basin across the plaza. Variants: classic stone tiers with a ring of
     arching jets; a modern geyser in a ring of upright jets. Busy: the rim full and children
     paddling. Closed: drained for cleaning. Event: the water show, at full height, colored at night.

   All four light up at any night (lit: 'always'): the pieces are uplit, the lamps and water glow. */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Stage } from './art.ts';
import {
  C, bench, clearOf, ctx, faceShade, figure, flagpole, glowAt, groundPoly, hedge, lampPost, lines, lot, people, scatter, shrub, trail,
  tree, vehicle, type DistrictModel, type Face, type Painter,
} from './kit.ts';
import { BOX_FACES, Mesh, boxCorners, ringPath } from './shapes.ts';

const GRANITE = '#d6d0c4', GRANITE_TOP = '#e2ddd2', GOLD = '#e2b13c', GOLD_DARK = '#a8781e';
const TOWN_FLAG = ['#2f7fc1', '#f4f1ea', '#2f7fc1'] as const;

function circle(cx: number, cy: number, r: number, n = 36): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(cx + Math.cos((k / n) * Math.PI * 2) * r, cy + Math.sin((k / n) * Math.PI * 2) * r);
  return out;
}

const glowOf = (p: Painter, z0: number, h: number): readonly [number, number] | undefined => (p.night ? [z0, z0 + h] : undefined);

// ---- The pieces --------------------------------------------------------------------------------
// Each is drawn at (cx, cy) standing on height z0, at scale s (1 for the street corner).

type PieceId = 'stabile' | 'cube' | 'sphere' | 'rings' | 'blade' | 'loop' | 'egg' | 'mobile' | 'cairn';

interface Piece { readonly r: number; readonly h: number; draw(p: Painter, cx: number, cy: number, z0: number, s: number): void }

// An arch's centerline [u, z, ...]: steep feet, a rounded crown.
function archPath(span: number, rise: number, z0: number, n = 16, pow = 0.7): number[] {
  const out: number[] = [];
  for (let k = 0; k <= n; k++) { const t = k / n; out.push(-span / 2 + span * t, z0 + rise * Math.pow(Math.sin(Math.PI * t), pow)); }
  return out;
}

// A red steel stabile: two arches of plate crossing, one high with a fin at its crown.
function stabile(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const red = '#d23b2f';
  new Mesh()
    .plate(cx, cy, 1, 0, archPath(0.58 * s, 0.62 * s, z0), 0.065 * s, 0.02 * s, red)
    .plate(cx + 0.04 * s, cy, 0, 1, archPath(0.4 * s, 0.42 * s, z0), 0.06 * s, 0.02 * s, red)
    .plate(cx, cy, 1, 0, [0, z0 + 0.6 * s, 0.09 * s, z0 + 0.71 * s, 0.18 * s, z0 + 0.79 * s], [0.06 * s, 0.045 * s, 0.014 * s], 0.02 * s, red)
    .draw(p, { contrast: 1.1, glow: glowOf(p, z0, 0.8 * s) });
}

// A blackened steel cube balanced on one corner, on a short pin.
function cubeOnCorner(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const a = 0.34 * s, lift = z0 + 0.03 * s + (a * Math.sqrt(3)) / 2, cf = Math.cos(0.4), sf = Math.sin(0.4);
  const corners = boxCorners(a, a, a).map(([x, y, z]): [number, number, number] => {
    const u = (x - y) / Math.SQRT2, v = (x + y - 2 * z) / Math.sqrt(6), w = (x + y + z) / Math.sqrt(3);
    return [cx + u * cf - v * sf, cy + u * sf + v * cf, lift + w];
  });
  p.cylinder(cx, cy, z0, z0 + 0.035 * s, 0.022 * s, '#3a3d42');
  new Mesh().solid(corners, BOX_FACES, '#34373d').draw(p, { contrast: 1.7, glow: glowOf(p, z0, 0.62 * s) });
}

// A polished steel sphere: sky above, the plaza below, the sun's highlight (the lamps' at night).
function mirrorSphere(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const r = 0.2 * s, g = ctx(p), X = p.X(cx, cy), Y = p.Y(cx, cy, z0 + r), R = r * p.S;
  const grad = g.createLinearGradient(X, Y - R, X, Y + R);
  const stops: readonly (readonly [number, string])[] = p.night
    ? [[0, '#56628a'], [0.42, '#2c3452'], [0.52, '#6a5640'], [0.6, '#3a3a44'], [1, '#1c2030']]
    : [[0, '#f4f8fb'], [0.38, '#b7c8d8'], [0.5, '#8d9aa3'], [0.56, '#a9b79a'], [0.8, '#7d8b74'], [1, '#596357']];
  for (const [t, c] of stops) grad.addColorStop(t, c);
  g.fillStyle = grad;
  g.beginPath(); g.arc(X, Y, R, 0, Math.PI * 2); g.fill();
  const hx = X - R * 0.38, hy = Y - R * 0.42, hl = g.createRadialGradient(hx, hy, 0, hx, hy, R * 0.5);
  hl.addColorStop(0, p.night ? 'rgba(255,226,160,0.85)' : 'rgba(255,255,255,0.95)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl;
  g.beginPath(); g.arc(X, Y, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = p.night ? 'rgba(10,14,24,0.55)' : 'rgba(40,50,60,0.35)';
  g.lineWidth = Math.max(0.5, p.B * 0.005);
  g.beginPath(); g.arc(X, Y, R, 0, Math.PI * 2); g.stroke();
}

// Three painted steel rings round one upright axis, like an armillary.
function rings(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const R = 0.25 * s, w = 0.045 * s, zc = z0 + 0.035 * s + R + w / 2, m = new Mesh();
  ['#e8453c', '#f4c542', '#2f7fc1'].forEach((hex, k) => {
    const a = (k * Math.PI) / 3 + 0.2;
    m.plate(cx, cy, Math.cos(a), Math.sin(a), ringPath(R, R, zc, 26), w, 0.035 * s, hex, true);
  });
  p.cylinder(cx, cy, z0, z0 + 0.04 * s, 0.035 * s, '#55595f');
  m.draw(p, { glow: glowOf(p, z0, 0.6 * s) });
}

// A tall, tapering slab of weathering steel, leaning a little.
function blade(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const H = 0.8 * s, c = Math.cos(0.5), sn = Math.sin(0.5), lean = 0.06 * s;
  const at = (u: number, v: number, z: number): [number, number, number] => [cx + u * c - v * sn, cy + u * sn + v * c, z];
  const corners = [
    at(-0.13 * s, -0.025 * s, z0), at(0.13 * s, -0.025 * s, z0), at(-0.13 * s, 0.025 * s, z0), at(0.13 * s, 0.025 * s, z0),
    at(-0.04 * s + lean, -0.015 * s, z0 + H), at(0.07 * s + lean, -0.015 * s, z0 + H), at(-0.04 * s + lean, 0.015 * s, z0 + H), at(0.07 * s + lean, 0.015 * s, z0 + H),
  ];
  new Mesh().solid(corners, BOX_FACES, '#9a4b25').draw(p, { contrast: 1.3, glow: glowOf(p, z0, H) });
}

// A pierced oval of bronze.
function loop(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  new Mesh()
    .plate(cx, cy, Math.cos(0.6), Math.sin(0.6), ringPath(0.19 * s, 0.24 * s, z0 + 0.29 * s, 24), 0.085 * s, 0.07 * s, '#8f6a35', true)
    .draw(p, { contrast: 1.35, glow: glowOf(p, z0, 0.58 * s) });
}

// A white marble ovoid.
function egg(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const H = 0.42 * s, prof = [0.05 * s, z0];
  for (let k = 1; k <= 10; k++) prof.push(0.165 * s * Math.sin(Math.PI * Math.pow(k / 10, 0.8)), z0 + H * (k / 10));
  new Mesh().revolve(cx, cy, prof, 14, '#ece7dc').draw(p, { glow: glowOf(p, z0, H) });
}

// A disc of sheet steel standing in the vertical plane along angle `ang`.
function plateDisc(p: Painter, x: number, y: number, z: number, r: number, ang: number, hex: string): void {
  const c = Math.cos(ang), sn = Math.sin(ang), pts: number[] = [];
  for (let k = 0; k < 14; k++) { const t = (k / 14) * Math.PI * 2; pts.push(x + c * Math.cos(t) * r, y + sn * Math.cos(t) * r, z + Math.sin(t) * r); }
  const sh = faceShade(p, -sn, c) ?? faceShade(p, sn, -c) ?? 0.8;
  p.poly(pts, p.night ? p.lit(hex, sh * 0.62) : p.col(hex, sh));
}

// A standing mobile: a black tripod and two balanced arms of colored discs.
function mobile(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const lw = Math.max(0.8, p.B * 0.011 * s), wire = p.night ? p.lit('#2b2d31', 1.6) : p.col('#2b2d31'), top = z0 + 0.44 * s;
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 + 0.4;
    p.line(cx + Math.cos(a) * 0.17 * s, cy + Math.sin(a) * 0.17 * s, z0, cx, cy, top, wire, lw * 1.4);
  }
  const ax = cx - 0.25 * s, ay = cy + 0.08 * s, az = top + 0.14 * s, bx = cx + 0.2 * s, by = cy - 0.05 * s, bz = top + 0.07 * s;
  p.line(cx, cy, top, cx, cy, top + 0.1 * s, wire, lw);
  p.line(ax, ay, az, bx, by, bz, wire, lw * 0.8);
  // The second arm hangs from the short end.
  const hx = bx + 0.02 * s, hy = by, hz = bz - 0.1 * s;
  p.line(bx, by, bz, hx, hy, hz, wire, lw * 0.6);
  p.line(hx - 0.1 * s, hy + 0.03 * s, hz + 0.02 * s, hx + 0.07 * s, hy - 0.03 * s, hz - 0.02 * s, wire, lw * 0.7);
  const discs: [number, number, number, number, number, string][] = [
    [ax, ay, az + 0.06 * s, 0.065 * s, 0.4, '#d23b2f'],
    [(ax + bx) / 2 - 0.04 * s, (ay + by) / 2, (az + bz) / 2 + 0.07 * s, 0.04 * s, 1.3, '#2b2d31'],
    [hx - 0.1 * s, hy + 0.03 * s, hz - 0.02 * s, 0.045 * s, 0.9, '#f4c542'],
    [hx + 0.07 * s, hy - 0.03 * s, hz - 0.06 * s, 0.035 * s, 2.1, '#2f7fc1'],
  ];
  discs.sort((u, v) => p.A(u[0], u[1]) + p.Bv(u[0], u[1]) - p.A(v[0], v[1]) - p.Bv(v[0], v[1]));
  for (const [x, y, z, r, ang, hex] of discs) plateDisc(p, x, y, z, r, ang, hex);
}

// Balanced river stones.
const STONES = [[0.15, 0.1, 0, 0, '#8e959b'], [0.125, 0.09, 0.02, -0.015, '#a9aca5'], [0.105, 0.08, -0.015, 0.01, '#7f868c'],
  [0.085, 0.07, 0.012, 0.004, '#b3b0a6'], [0.06, 0.06, -0.006, 0.006, '#959b9f']] as const;
function cairn(p: Painter, cx: number, cy: number, z0: number, s: number): void {
  const m = new Mesh();
  let z = z0;
  for (const [r, h, dx, dy, hex] of STONES) {
    const x = cx + dx * s, y = cy + dy * s, R = r * s, H = h * s;
    m.revolve(x, y, [R * 0.55, z, R, z + H * 0.35, R * 0.92, z + H * 0.72, R * 0.5, z + H], 12, hex, { cap: true });
    z += H;
  }
  m.draw(p, { contrast: 1.1, glow: glowOf(p, z0, 0.4 * s) });
}

const PIECES: Readonly<Record<PieceId, Piece>> = {
  stabile: { r: 0.33, h: 0.81, draw: stabile },
  cube: { r: 0.29, h: 0.63, draw: cubeOnCorner },
  sphere: { r: 0.21, h: 0.41, draw: mirrorSphere },
  rings: { r: 0.29, h: 0.6, draw: rings },
  blade: { r: 0.15, h: 0.8, draw: blade },
  loop: { r: 0.25, h: 0.58, draw: loop },
  egg: { r: 0.17, h: 0.42, draw: egg },
  mobile: { r: 0.3, h: 0.74, draw: mobile },
  cairn: { r: 0.17, h: 0.41, draw: cairn },
};

// A piece as a part standing on height z0: uplit at night, with a soft shadow and mass to pick.
function piece(m: DistrictModel, id: PieceId, cx: number, cy: number, z0: number, s = 1): void {
  const q = PIECES[id], r = q.r * s, h = q.h * s;
  m.add(cx - r, cy - r, z0, cx + r, cy + r, z0 + h, (p) => {
    if (p.night) glowAt(p, cx, cy, z0 + h * 0.3, Math.max(r, h * 0.5) * 1.15, '#ffe9bf', 0.22);
    q.draw(p, cx, cy, z0, s);
  });
  m.mass.push([cx - r * 0.8, cy - r * 0.8, r * 1.6, r * 1.6, z0 + h]);
  m.softShadow(cx, cy, r * 0.75, z0 + h);
  m.pool(cx, cy, r + 0.1, 0.2);
}

function plinth(m: DistrictModel, cx: number, cy: number, w: number, h: number, hex = GRANITE): void {
  m.solid(cx - w / 2, cy - w / 2, 0, w, w, h, hex, { top: GRANITE_TOP });
}

// ---- Small things: tape, ribbons, easels, guides, chairs, wreaths, lifts ---------------------------

// A line of posts with red and white tape from (x0, y0) to (x1, y1), along x or y.
function tape(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, z = 0): void {
  m.add(Math.min(x0, x1) - 0.012, Math.min(y0, y1) - 0.012, z, Math.max(x0, x1) + 0.012, Math.max(y0, y1) + 0.012, z + 0.13, (p) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / 0.18)), lw = Math.max(0.8, p.B * 0.008);
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
      p.line(x, y, z, x, y, z + 0.12, p.col('#e8833a'), lw * 1.3);
    }
    for (let k = 0; k < n * 3; k++) {
      const t0 = k / (n * 3), t1 = (k + 1) / (n * 3);
      p.line(x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, z + 0.1, x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1, z + 0.1, p.col(k % 2 ? '#f4f1ea' : '#d63a2f'), lw * 1.2);
    }
  });
}

// Tape round a square of half-width hw about (cx, cy), the sides kept apart at the corners.
function tapeSquare(m: DistrictModel, cx: number, cy: number, hw: number, z = 0, gap?: 'e' | 's'): void {
  const a = cx - hw, b = cx + hw, c = cy - hw, d = cy + hw, e = 0.03;
  tape(m, a, c, b, c, z);
  if (gap === 's') { tape(m, a, d, cx - 0.14, d, z); tape(m, cx + 0.14, d, b, d, z); } else tape(m, a, d, b, d, z);
  tape(m, a, c + e, a, d - e, z);
  if (gap === 'e') { tape(m, b, c + e, b, cy - 0.15, z); tape(m, b, cy + 0.15, b, d - e, z); } else tape(m, b, c + e, b, d - e, z);
}

// Two brass stanchions with a red ribbon and a bow between them, across y = y.
function ribbon(m: DistrictModel, x0: number, x1: number, y: number): void {
  m.add(x0 - 0.02, y - 0.02, 0, x1 + 0.02, y + 0.02, 0.15, (p) => {
    const lw = Math.max(1, p.B * 0.01), red = p.night ? p.lit('#c41e2a', 0.8) : p.col('#d61f2c'), mid = (x0 + x1) / 2;
    p.strokePoly([x0, y, 0.11, mid - 0.04, y, 0.088, mid, y, 0.095, mid + 0.04, y, 0.088, x1, y, 0.11], red, lw * 1.6, false);
    for (const x of [x0, x1]) {
      p.line(x, y, 0, x, y, 0.12, p.col(GOLD_DARK), lw * 1.4);
      p.disc(x, y, 0.125, 0.014, p.col(GOLD));
    }
    p.poly([mid, y, 0.095, mid - 0.035, y, 0.12, mid - 0.035, y, 0.07], red);
    p.poly([mid, y, 0.095, mid + 0.035, y, 0.12, mid + 0.035, y, 0.07], red);
  });
}

// An easel with a canvas facing -y, for someone sketching from the south.
function easel(m: DistrictModel, x: number, y: number): void {
  m.add(x - 0.04, y - 0.03, 0, x + 0.04, y + 0.03, 0.2, (p) => {
    const lw = Math.max(0.7, p.B * 0.007), wood = p.col('#8a6a44');
    p.line(x - 0.03, y, 0, x, y, 0.19, wood, lw);
    p.line(x + 0.03, y, 0, x, y, 0.19, wood, lw);
    p.line(x, y + 0.03, 0, x, y, 0.17, wood, lw);
    p.poly([x - 0.035, y - 0.004, 0.09, x + 0.035, y - 0.004, 0.09, x + 0.035, y - 0.004, 0.17, x - 0.035, y - 0.004, 0.17], p.col('#f6f3ea'));
    p.poly([x - 0.02, y - 0.005, 0.11, x + 0.02, y - 0.005, 0.11, x, y - 0.005, 0.15], p.col('#d23b2f'));
  });
}

// A tour guide holding up a little yellow flag.
function guide(m: DistrictModel, x: number, y: number, z: number, k: number): void {
  m.add(x - 0.03, y - 0.03, z, x + 0.06, y + 0.03, z + 0.33, (p) => {
    figure(p, x, y, z, k, { shirt: '#2f7fc1' });
    p.line(x + 0.02, y, z + 0.12, x + 0.02, y, z + 0.31, p.col('#3b3f45'), Math.max(0.7, p.B * 0.006));
    p.poly([x + 0.02, y, z + 0.31, x + 0.06, y, z + 0.29, x + 0.02, y, z + 0.26], p.night ? p.lit('#f4c542', 0.7) : p.col('#f4c542'));
  });
}

// A row of folding chairs facing -y along y = y from x0 to x1, most of them taken.
function chairRow(m: DistrictModel, x0: number, x1: number, y: number, z: number, n: number, seed: number): void {
  m.add(x0 - 0.03, y - 0.03, z, x1 + 0.03, y + 0.03, z + 0.22, (p) => {
    const seats: number[] = [];
    for (let k = 0; k < n; k++) seats.push(x0 + ((x1 - x0) * k) / Math.max(1, n - 1));
    seats.sort((a, b) => p.A(a, y) + p.Bv(a, y) - p.A(b, y) - p.Bv(b, y));
    const backNear = p.A(0, 1) + p.Bv(0, 1) > p.A(0, 0) + p.Bv(0, 0), white = '#ecebe6';
    for (const x of seats) {
      const k = Math.round((x - x0) * 100);
      const back = () => p.box(x - 0.022, y + 0.016, z + 0.05, 0.044, 0.006, 0.065, white);
      p.box(x - 0.022, y - 0.02, z + 0.045, 0.044, 0.04, 0.01, white);
      if (!backNear) back();
      if (hash01(k, 3, seed) < 0.9) figure(p, x, y, z + 0.05, seed * 31 + k, { seat: true, h: 0.17 });
      if (backNear) back();
    }
  });
}

// A wreath of laurel on a tripod stand, with a red ribbon.
function wreath(m: DistrictModel, x: number, y: number, z: number): void {
  m.add(x - 0.06, y - 0.03, z, x + 0.06, y + 0.03, z + 0.3, (p) => {
    const lw = Math.max(0.7, p.B * 0.007), wood = p.col('#5d4a3a');
    p.line(x - 0.04, y, z, x, y, z + 0.2, wood, lw);
    p.line(x + 0.04, y, z, x, y, z + 0.2, wood, lw);
    const ring: number[] = [];
    for (let k = 0; k < 16; k++) { const t = (k / 16) * Math.PI * 2; ring.push(x + Math.cos(t) * 0.05, y - 0.006, z + 0.2 + Math.sin(t) * 0.05); }
    p.strokePoly(ring, p.col('#2f6b3a'), Math.max(1.5, p.B * 0.03), true);
    p.strokePoly(ring, p.col('#4c8f44'), Math.max(0.7, p.B * 0.012), true);
    p.poly([x - 0.01, y - 0.008, z + 0.16, x + 0.01, y - 0.008, z + 0.16, x + 0.025, y - 0.008, z + 0.08, x - 0.025, y - 0.008, z + 0.08], p.col('#c41e2a'));
  });
}

// A lectern on height z, its front toward +y.
function podium(m: DistrictModel, x: number, y: number, z: number): void {
  m.add(x - 0.06, y - 0.04, z, x + 0.06, y + 0.04, z + 0.2, (p) => {
    p.box(x - 0.05, y - 0.03, z, 0.1, 0.06, 0.15, '#6b4a2f', { top: '#7d5a3a' });
    p.box(x - 0.06, y - 0.04, z + 0.15, 0.12, 0.08, 0.02, '#5a3e27');
    p.line(x, y - 0.03, z + 0.17, x, y - 0.01, z + 0.2, p.col('#2b2d31'), Math.max(0.6, p.B * 0.005));
  });
}

// A boom lift: a wheeled base on height z (its own part) and a boom out to a basket at (kx, ky, kz)
// with a worker washing toward (wx, wy), drawn in a part above the base that starts at `armZ`.
function boomLift(m: DistrictModel, bx: number, by: number, z: number, kx: number, ky: number, kz: number, wx: number, wy: number, armZ = z + 0.13): void {
  m.add(bx - 0.12, by - 0.08, z, bx + 0.12, by + 0.08, z + 0.13, (p) => {
    p.box(bx - 0.11, by - 0.07, z + 0.03, 0.22, 0.14, 0.06, '#e8833a', { top: '#f09a4f' });
    for (const [dx, dy] of [[-0.08, -0.07], [0.08, -0.07], [-0.08, 0.07], [0.08, 0.07]]) p.disc(bx + dx, by + dy, z + 0.03, 0.025, p.col('#26282c'));
    p.box(bx - 0.04, by - 0.04, z + 0.09, 0.08, 0.08, 0.04, '#d8742f');
  });
  const x0 = Math.min(bx - 0.04, kx - 0.08), x1 = Math.max(bx + 0.04, kx + 0.08), y0 = Math.min(by - 0.04, ky - 0.06), y1 = Math.max(by + 0.04, ky + 0.06);
  m.add(x0, y0, armZ, x1, y1, kz + 0.26, (p) => {
    const lw = Math.max(1.2, p.B * 0.02), kx0 = (bx + kx) / 2, ky0 = (by + ky) / 2;
    p.line(bx, by, z + 0.13, kx0, ky0, z + 0.13 + (kz - z) * 0.55, p.col('#e8833a', 0.9), lw);
    p.line(kx0, ky0, z + 0.13 + (kz - z) * 0.55, kx, ky, kz, p.col('#f09a4f'), lw * 0.8);
    p.box(kx - 0.06, ky - 0.045, kz, 0.12, 0.09, 0.03, '#5d6168');
    figure(p, kx, ky, kz, 17, { shirt: '#e8c547', hat: '#f4c542' });
    p.strokePoly([kx - 0.06, ky - 0.045, kz + 0.09, kx + 0.06, ky - 0.045, kz + 0.09, kx + 0.06, ky + 0.045, kz + 0.09, kx - 0.06, ky + 0.045, kz + 0.09], p.col('#c9ccd0'), Math.max(0.6, p.B * 0.006), true);
    // The wash: a fan of spray from the wand toward the stone.
    const spray = p.night ? 'rgba(220,236,255,0.35)' : 'rgba(255,255,255,0.75)';
    for (let k = -2; k <= 2; k++) p.line(kx, ky, kz + 0.12, wx + k * 0.02, wy, kz + 0.05 + k * 0.02, spray, Math.max(0.6, p.B * 0.006));
  });
}

// ---- Street Sculpture ------------------------------------------------------------------------------

const STREET: readonly PieceId[] = ['stabile', 'cube', 'sphere', 'rings'];

function streetSculpture(m: DistrictModel, v: number, st: Stage): void {
  // The stabile stands straight on the paving, as stabiles do; the others on a granite base.
  const id = STREET[v], cx = 0.5, cy = 0.46, base = id === 'stabile' ? 0 : id === 'sphere' ? 0.14 : 0.07;
  lot(m, C.paving, (p) => {
    lines(p, [0.03, 0.34, 0.97, 0.34, 0.03, 0.67, 0.97, 0.67, 0.34, 0.03, 0.34, 0.97, 0.67, 0.03, 0.67, 0.97], 0.005, '#c4bba8', 0.006);
    p.flat(0.06, 0.05, 0.006, 0.88, 0.15, p.col('#7cc768'));
    if (!base) p.flat(cx - 0.26, cy - 0.26, 0.007, 0.52, 0.52, p.col('#d3ccbe'));
  });
  if (base) {
    // The base, with a bronze plaque on its front.
    const plaque: Face = (p, side) => p.wall(side, cy + 0.17, cx - 0.06, cx + 0.06, base * 0.25, base * 0.8, p.col('#9c7a3c', p.shadeOf(side)));
    m.solid(cx - 0.17, cy - 0.17, 0, 0.34, 0.34, base, GRANITE, { top: GRANITE_TOP, faces: { s: plaque } });
  }
  if (st.event) {
    // The unveiling: a red velvet drape over the piece, a gold fringe and a gold pull cord.
    const R = 0.22, H = Math.min(0.62, PIECES[id].h * 0.85), W = R * 1.06;
    m.add(cx - W, cy - W, base, cx + W, cy + W, base + H + 0.01, (p) => {
      if (p.night) glowAt(p, cx, cy, base + H * 0.4, 0.4, '#ffe9bf', 0.25);
      new Mesh()
        .revolve(cx, cy, [W, base, R, base + H * 0.12, R * 0.97, base + H * 0.4, R * 0.85, base + H * 0.66, R * 0.6, base + H * 0.86, R * 0.25, base + H * 0.98, 0, base + H],
          16, '#b3202a', { folds: 0.84 })
        .revolve(cx, cy, [W * 1.005, base, W * 1.002, base + 0.025], 16, GOLD)
        .draw(p, { glow: glowOf(p, base, H) });
      const gold = p.night ? p.lit(GOLD, 0.8) : p.col(GOLD), a = Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
      p.strokePoly([cx, cy, base + H, cx + c * R * 0.7, cy + s * R * 0.7, base + H * 0.8, cx + c * R * 0.99, cy + s * R * 0.99, base + H * 0.35,
        cx + c * W * 1.04, cy + s * W * 1.04, base + 0.02], gold, Math.max(0.8, p.B * 0.009), false);
      p.disc(cx + c * W * 1.04, cy + s * W * 1.04, base + 0.02, 0.02, gold);
    });
    m.mass.push([cx - R, cy - R, 2 * R, 2 * R, base + H]);
    m.softShadow(cx, cy, R * 0.8, base + H);
    m.pool(cx, cy, 0.35, 0.25);
    ribbon(m, 0.24, 0.76, 0.76);
  } else {
    piece(m, id, cx, cy, base);
  }
  if (st.closed) tapeSquare(m, cx, cy, 0.36);
  bench(m, 0.5, 0.9, true);
  lampPost(m, 0.92, 0.1, 0.42);
  shrub(m, 0.08, 0.1, 0.045, '#4c9645', '#e5484d');
  shrub(m, 0.08, 0.2, 0.04, '#4c9645', '#f4c542');
  if (st.busy && !st.event) easel(m, 0.88, 0.84);
  if (!st.closed) {
    const n = st.event ? 9 : st.busy ? 7 : 3;
    const spots = st.event ? scatter(0.08, 0.8, 0.84, 0.16, 24, 5 + v, 0.075) : scatter(0.06, 0.06, 0.88, 0.88, 40, 9 + v, 0.09);
    people(m, clearOf(m, spots, 0.025).slice(0, n));
    if (st.busy && !st.event) people(m, [[0.88, 0.92, 41]], 0, { shirt: '#8c5bb8' });
  }
}

export const STREET_SCULPTURE = defineDistrict({
  key: 'street_sculpture', name: 'Street Sculpture', family: 'public_art', size: 1, height: 1.0, variants: 4,
  stages: ['Passers-by stop to look', 'A crowd, and someone sketching', 'Taped off for cleaning', 'The unveiling, under a red drape'],
  front: 'The piece and its bronze plaque face +y over the bench; the lamp and the planting are at the back.',
  lit: 'always',
  build: streetSculpture,
});

// ---- Sculpture Garden ---------------------------------------------------------------------------

interface Spot { readonly id: PieceId; readonly x: number; readonly y: number; readonly s: number; readonly base: number }

// The new piece's spot (the last) is where the crane sets it down in the event.
const GARDENS: readonly (readonly Spot[])[] = [
  [
    { id: 'blade', x: 0.48, y: 0.48, s: 1, base: 0.1 },
    { id: 'loop', x: 1.52, y: 0.48, s: 0.95, base: 0.1 },
    { id: 'egg', x: 0.48, y: 1.52, s: 1, base: 0.16 },
    { id: 'cube', x: 1.52, y: 1.52, s: 0.8, base: 0.1 },
  ],
  [
    { id: 'stabile', x: 0.45, y: 0.86, s: 0.95, base: 0 },
    { id: 'mobile', x: 1.5, y: 0.7, s: 0.8, base: 0 },
    { id: 'cairn', x: 0.46, y: 1.5, s: 1, base: 0 },
    { id: 'sphere', x: 1.52, y: 1.52, s: 1, base: 0.12 },
  ],
];

// Where the crane truck stands on the service walk from the east gate.
const TRUCK_Y = [1.02, 1.04] as const;

function sculptureGarden(m: DistrictModel, v: number, st: Stage): void {
  const spots = GARDENS[v], gravel = '#ddd3bd', ty = TRUCK_Y[v];
  lot(m, C.lawn, (p) => {
    if (v === 0) {
      p.flat(0.88, 0.12, 0.005, 0.24, 1.84, p.col(gravel));
      p.flat(0.12, 0.88, 0.005, 1.84, 0.24, p.col(gravel));
      groundPoly(p, circle(1, 1, 0.4), 0.006, p.col(gravel));
    } else {
      trail(p, [1.0, 1.97, 1.0, 1.62, 0.86, 1.3, 1.02, 0.98, 1.0, 0.5], 0.16, 0.005, p.col(gravel));
      trail(p, [1.97, ty, 1.3, ty], 0.2, 0.005, p.col(gravel));
    }
    for (const q of spots) if (!q.base) groundPoly(p, circle(q.x, q.y, PIECES[q.id].r * q.s + 0.04, 20), 0.006, p.col('#cfc6b2'));
  });
  if (v === 0) {
    hedge(m, 0.05, 0.05, 1.9, 0.08);
    hedge(m, 0.05, 0.13, 0.08, 1.82);
    hedge(m, 0.13, 1.87, 0.72, 0.08);
    hedge(m, 1.15, 1.87, 0.72, 0.08);
    hedge(m, 1.87, 0.13, 0.08, 0.72);
    hedge(m, 1.87, 1.15, 0.08, 0.8);
    // The round pool in the middle.
    m.add(0.76, 0.76, 0, 1.24, 1.24, 0.06, (p) => {
      p.cylinder(1, 1, 0, 0.05, 0.24, '#d9d3c7', false);
      p.disc(1, 1, 0.05, 0.24, p.col('#e6e1d6'));
      p.disc(1, 1, 0.051, 0.2, p.night ? p.lit('#3fb7cf') : p.col(C.water));
      if (p.night) glowAt(p, 1, 1, 0.06, 0.2, '#9fe8ff', 0.25);
    });
    for (const [bx, by] of [[0.8, 0.62], [1.2, 0.62], [0.8, 1.38], [1.2, 1.38]] as const) bench(m, bx, by, false);
    tree(m, 0.2, 0.2, 1, 0.8, 11);
    tree(m, 1.82, 0.18, 3, 0.8, 13);
    for (const [lx, ly] of [[0.8, 0.26], [1.2, 1.74], [0.26, 1.2], [1.74, 0.8]] as const) lampPost(m, lx, ly, 0.28);
    if (st.closed) {
      // The gates shut across both entrances.
      for (const [x0, y0, x1, y1] of [[0.85, 1.9, 1.15, 1.92], [1.9, 0.85, 1.92, 1.15]] as const) {
        m.add(x0, y0, 0, x1, y1, 0.16, (p) => {
          const lw = Math.max(0.8, p.B * 0.008), iron = p.col('#2e3238');
          const n = 8, along = x1 - x0 > y1 - y0;
          for (let k = 0; k <= n; k++) {
            const x = along ? x0 + ((x1 - x0) * k) / n : x0, y = along ? y0 : y0 + ((y1 - y0) * k) / n;
            p.line(x, y, 0, x, y, 0.15, iron, lw);
          }
          p.line(x0, y0, 0.14, along ? x1 : x0, along ? y0 : y1, 0.14, iron, lw);
          p.line(x0, y0, 0.03, along ? x1 : x0, along ? y0 : y1, 0.03, iron, lw);
        });
      }
    }
  } else {
    hedge(m, 0.05, 0.05, 1.9, 0.07);
    m.add(0.25, 0.14, 0, 1.75, 0.44, 0.05, (p) => {
      p.box(0.25, 0.14, 0, 1.5, 0.3, 0.04, '#d9d3c7', { top: '#e6e1d6' });
      p.flat(0.29, 0.18, 0.041, 1.42, 0.22, p.night ? p.lit('#3fb7cf') : p.col(C.water));
      if (p.night) for (const x of [0.6, 1.0, 1.4]) glowAt(p, x, 0.29, 0.05, 0.16, '#9fe8ff', 0.22);
    });
    m.solid(0.05, 1.9, 0, 0.84, 0.06, 0.07, '#cfc8bb', { top: '#dcd6ca' });
    m.solid(1.16, 1.9, 0, 0.79, 0.06, 0.07, '#cfc8bb', { top: '#dcd6ca' });
    bench(m, 0.62, 0.5, true);
    bench(m, 1.0, 0.5, true);
    tree(m, 0.16, 1.26, 1, 0.85, 17);
    tree(m, 1.86, 0.6, 2, 0.75, 19);
    tree(m, 1.5, 1.84, 1, 0.6, 23);
    for (const [lx, ly] of [[0.72, 1.62], [1.2, 1.28], [1.2, 0.74]] as const) lampPost(m, lx, ly, 0.28);
    if (st.closed) tape(m, 0.91, 1.93, 1.14, 1.93);
  }
  // The pieces, on plinths or (stabile, mobile, stones) on gravel; in the event the last one hangs
  // from the crane over its empty plinth.
  spots.forEach((q, i) => {
    const last = i === spots.length - 1;
    if (q.base) plinth(m, q.x, q.y, Math.min(0.24, PIECES[q.id].r * q.s * 1.25), q.base);
    if (!(st.event && last)) piece(m, q.id, q.x, q.y, q.base, q.s);
  });
  if (st.event) {
    // A flatbed with a knuckle crane backed in from the east gate, the new piece on its hook and two
    // riggers steadying it with tag lines.
    const q = spots[spots.length - 1], pr = PIECES[q.id].r * q.s, hang = q.base + 0.06, tip = hang + PIECES[q.id].h * q.s + 0.12;
    vehicle(m, 1.6, ty, 1, { L: 0.6, W: 0.18, H: 0.09, body: '#e8b23a', cab: { L: 0.16, H: 0.17, body: '#d64545' } }, true);
    // The crane's box starts above the cab, so the two never share a box.
    m.add(q.x - pr, ty - 0.05, 0.2, q.x + pr, q.y + pr, tip + 0.03, (p) => {
      const lw = Math.max(1.2, p.B * 0.016), steel = p.col('#e8b23a', 0.95);
      p.box(1.62, ty - 0.04, 0.12, 0.08, 0.08, 0.06, '#5d6168');
      p.line(1.66, ty, 0.18, 1.6, ty + 0.18, tip - 0.02, steel, lw);
      p.line(1.6, ty + 0.18, tip - 0.02, q.x, q.y, tip, steel, lw * 0.8);
      p.line(q.x, q.y, tip, q.x, q.y, hang + PIECES[q.id].h * q.s, p.col('#2b2d31'), Math.max(0.6, p.B * 0.005));
      PIECES[q.id].draw(p, q.x, q.y, hang, q.s);
    });
    m.mass.push([q.x - pr * 0.8, q.y - pr * 0.8, pr * 1.6, pr * 1.6, tip]);
    people(m, [[q.x - pr - 0.08, q.y + 0.1, 3], [q.x + pr + 0.06, q.y - 0.02, 4]], 0, { shirt: '#e8833a', hat: '#f4c542' });
  }
  if (!st.closed) {
    const n = st.event ? 9 : st.busy ? 12 : 6;
    const crowd = clearOf(m, scatter(0.14, 0.14, 1.72, 1.72, 70, 31 + v, 0.085), 0.03);
    if (st.busy && !st.event) {
      const [gx, gy] = v === 0 ? [1.0, 1.42] : [1.0, 1.25];
      if (clearOf(m, [[gx, gy, 0]], 0.04).length) guide(m, gx, gy, 0, 9);
      const tour = clearOf(m, scatter(gx - 0.3, gy - 0.05, 0.6, 0.35, 30, 77 + v, 0.075), 0.03).slice(0, 8);
      people(m, tour);
    }
    people(m, clearOf(m, crowd, 0.03).slice(0, n));
  }
}

export const SCULPTURE_GARDEN = defineDistrict({
  key: 'sculpture_garden', name: 'Sculpture Garden', family: 'public_art', size: 2, height: 1.1, variants: 2,
  stages: ['Visitors on the walks', 'A guided tour', 'Gates shut', 'A truck crane lowers a new piece onto its plinth'],
  front: 'Entered from +y (and from +x, where trucks back in); the pool and the tallest pieces are at the back.',
  lit: 'always',
  build: sculptureGarden,
});

// ---- Monument ----------------------------------------------------------------------------------

const ARCH = { y: 1.38, x0: 0.48, x1: 2.52, z0: 0.08, rise: 2.3 };

// The arch's centerline: a flattened catenary, sampled closer together at its feet.
function archLine(): number[] {
  const { x0, x1, z0, rise } = ARCH, L = x1 - x0, c = 1.6, ch = Math.cosh(c), out: number[] = [];
  for (let k = 0; k <= 36; k++) {
    const u = -(L / 2) * Math.cos((Math.PI * k) / 36);
    out.push(u, z0 + (rise * (ch - Math.cosh((c * 2 * u) / L))) / (ch - 1));
  }
  return out;
}

function stainlessArch(m: DistrictModel): void {
  const { y, x0, x1, z0, rise } = ARCH, path = archLine(), n = path.length / 2;
  const taper = (k: number) => 1 - 0.45 * Math.sin((Math.PI * k) / (n - 1));
  const w = Array.from({ length: n }, (_, k) => 0.17 * taper(k)), t = Array.from({ length: n }, (_, k) => 0.15 * taper(k));
  m.add(x0 - 0.1, y - 0.08, z0, x1 + 0.1, y + 0.08, z0 + rise + 0.06, (p) => {
    if (p.night) for (const x of [x0, x1]) glowAt(p, x, y + 0.1, z0 + 0.3, 0.5, '#fff1cf', 0.3);
    new Mesh().plate((x0 + x1) / 2, y, 1, 0, path, w, t, '#cfd6dd').draw(p, { contrast: 1.9, glow: glowOf(p, z0, rise) });
  });
  for (const x of [x0, x1]) {
    m.mass.push([x - 0.09, y - 0.08, 0.18, 0.16, z0 + rise * 0.6]);
    m.pool(x, y + 0.15, 0.4, 0.26);
  }
  m.mass.push([(x0 + x1) / 2 - 0.5, y - 0.06, 1.0, 0.12, z0 + rise]);
  m.shade(x0 - 0.08, y - 0.07, 0.16, 0.14, z0 + rise * 0.7);
  m.shade(x1 - 0.08, y - 0.07, 0.16, 0.14, z0 + rise * 0.7);
  m.shade((x0 + x1) / 2 - 0.45, y - 0.06, 0.9, 0.12, z0 + rise);
}

// The obelisk: a tapering granite shaft with a bronze plaque, and a gilded pyramid on top.
function obelisk(m: DistrictModel, cx: number, cy: number, z0: number): void {
  const b = 0.15, t = 0.095, top = 2.42, tip = 2.66;
  m.add(cx - b, cy - b, z0, cx + b, cy + b, tip, (p) => {
    if (p.night) glowAt(p, cx, cy + 0.2, z0 + 0.4, 0.45, '#fff1cf', 0.3);
    const corners: [number, number, number][] = [
      [cx - b, cy - b, z0], [cx + b, cy - b, z0], [cx - b, cy + b, z0], [cx + b, cy + b, z0],
      [cx - t, cy - t, top], [cx + t, cy - t, top], [cx - t, cy + t, top], [cx + t, cy + t, top], [cx, cy, tip],
    ];
    const mesh = new Mesh().solid(corners, [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [4, 5, 8], [5, 7, 8], [7, 6, 8], [6, 4, 8]],
      ['#cdc6b9', '#cdc6b9', '#cdc6b9', '#cdc6b9', GOLD, GOLD, GOLD, GOLD]);
    // The bronze plaque on the south face, just proud of it.
    const pz0 = z0 + 0.12, pz1 = z0 + 0.3, off = (z: number) => b - (b - t) * ((z - z0) / (top - z0)) + 0.004;
    mesh.face([cx - 0.07, cy + off(pz0), pz0, cx + 0.07, cy + off(pz0), pz0, cx + 0.07, cy + off(pz1), pz1, cx - 0.07, cy + off(pz1), pz1], '#9c7a3c', cx, cy, (pz0 + pz1) / 2);
    mesh.draw(p, { contrast: 1.2, glow: glowOf(p, z0, tip - z0) });
  });
  m.mark(cx - b, cy - b, 2 * b, 2 * b, tip);
  m.pool(cx, cy + 0.3, 0.45, 0.26);
}

function monument(m: DistrictModel, v: number, st: Stage): void {
  const crowdZ = v === 0 ? 0.08 : 0;
  if (v === 0) {
    lot(m, C.lawn, (p) => {
      p.flat(1.3, 2.5, 0.005, 0.4, 0.47, p.col(C.paving));
      for (const [x0, x1] of [[0.3, 1.2], [1.8, 2.7]] as const) {
        p.flat(x0, 2.58, 0.006, x1 - x0, 0.26, p.col('#7a5a3c'));
        for (let k = 0; k < 18; k++) {
          const fx = x0 + 0.04 + hash01(k, 1, x0 * 10) * (x1 - x0 - 0.08), fy = 2.62 + hash01(k, 2, x0 * 10) * 0.18;
          p.disc(fx, fy, 0.012, 0.03, p.col(['#e5484d', '#f4c542', '#f4f1ea', '#e98ad0'][k % 4]));
        }
      }
    });
    m.solid(0.2, 0.45, 0, 2.6, 2.05, 0.04, '#cbc4b7', { top: '#d8d2c6' });
    m.add(0.3, 0.55, 0.04, 2.7, 2.4, 0.08, (p) => {
      p.box(0.3, 0.55, 0.04, 2.4, 1.85, 0.04, '#d8d2c6', { top: '#e4dfd5' });
      lines(p, [0.3, 1.0, 2.7, 1.0, 0.3, 1.6, 2.7, 1.6, 0.3, 2.0, 2.7, 2.0, 0.9, 0.55, 0.9, 2.4, 1.5, 1.6, 1.5, 2.4, 2.1, 0.55, 2.1, 2.4], 0.081, '#c9c2b4', 0.006);
      // The reflecting pool behind the arch.
      p.flat(0.85, 0.68, 0.081, 1.3, 0.5, p.col('#bdb6a8'));
      p.flat(0.89, 0.72, 0.082, 1.22, 0.42, p.night ? p.lit('#2f8fb0') : p.col('#6cb8d4'));
      if (p.night) glowAt(p, 1.5, 0.93, 0.09, 0.5, '#9fe8ff', 0.18);
      else for (let k = 0; k < 4; k++) p.line(1.0 + k * 0.28, 0.8 + (k % 2) * 0.15, 0.083, 1.08 + k * 0.28, 0.78 + (k % 2) * 0.15, 0.083, p.rgba('#ffffff', 0.5), Math.max(0.6, p.B * 0.006));
      if (st.event && p.night) for (let k = 0; k < 24; k++) glowAt(p, 0.4 + k * 0.1, 2.33, 0.09, 0.05, '#ffc65c', 0.7);
    });
    m.mark(0.3, 0.55, 2.4, 1.85, 0.08);
    stainlessArch(m);
    for (const [fx, fy] of [[0.45, 0.26], [1.05, 0.26], [1.75, 0.26], [2.35, 0.26]] as const) flagpole(m, fx, fy, 1.15, TOWN_FLAG);
    for (const [lx, ly] of [[0.1, 1.0], [2.9, 1.0], [0.1, 2.2], [2.9, 2.2], [1.2, 2.75], [1.8, 2.75]] as const) lampPost(m, lx, ly, 0.4);
    if (st.closed) {
      boomLift(m, 2.12, 1.85, 0.08, 2.18, 1.58, 1.3, 2.18, 1.42);
      tape(m, 0.4, 2.25, 2.6, 2.25, 0.08);
    }
    if (st.event) {
      podium(m, 1.5, 1.6, 0.08);
      people(m, [[1.5, 1.505, 21]], 0.08, { shirt: '#2e3238' });
      wreath(m, 0.75, 1.56, 0.08);
      wreath(m, 2.25, 1.56, 0.08);
      for (const [k, y] of [1.85, 2.0, 2.15].entries()) {
        chairRow(m, 0.55, 1.35, y, 0.08, 8, 3 + k);
        chairRow(m, 1.65, 2.45, y, 0.08, 8, 7 + k);
      }
    }
  } else {
    lot(m, C.lawn, (p) => {
      groundPoly(p, circle(1.5, 1.5, 1.32, 48), 0.005, p.col(C.paving));
      for (const [x, y, w, d] of [[1.35, 2.8, 0.3, 0.17], [1.35, 0.03, 0.3, 0.17], [0.03, 1.35, 0.17, 0.3], [2.8, 1.35, 0.17, 0.3]] as const) p.flat(x, y, 0.005, w, d, p.col(C.paving));
      for (const r of [0.62, 0.98, 1.26]) p.strokePoly(circle(1.5, 1.5, r, 40).flatMap((q, i) => (i % 2 ? [q, 0.006] : [q])), p.col('#c9c0ad'), Math.max(0.5, p.B * 0.005), true);
      // A ring of flowers round the steps.
      const ring: number[] = [], inner = circle(1.5, 1.5, 0.66, 32), outer = circle(1.5, 1.5, 0.8, 32);
      for (let k = 0; k <= 32; k++) ring.push(outer[(2 * k) % 64], outer[(2 * k + 1) % 64]);
      for (let k = 32; k >= 0; k--) ring.push(inner[(2 * k) % 64], inner[(2 * k + 1) % 64]);
      groundPoly(p, ring, 0.006, p.col('#6b4f36'));
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2, r = 0.69 + (k % 3) * 0.04;
        p.disc(1.5 + Math.cos(a) * r, 1.5 + Math.sin(a) * r, 0.012, 0.028, p.col(['#e5484d', '#f4c542', '#e5484d', '#f4f1ea'][k % 4]));
      }
      // Candles round the plaza's edge on the night of the ceremony.
      if (st.event && p.night) for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; glowAt(p, 1.5 + Math.cos(a) * 1.28, 1.5 + Math.sin(a) * 1.28, 0.01, 0.05, '#ffc65c', 0.7); }
    });
    m.solid(1.08, 1.08, 0, 0.84, 0.84, 0.06, '#cbc4b7', { top: '#d8d2c6' });
    m.solid(1.16, 1.16, 0.06, 0.68, 0.68, 0.06, '#d1cabd', { top: '#ddd7cb' });
    m.solid(1.24, 1.24, 0.12, 0.52, 0.52, 0.06, '#d6d0c4', { top: GRANITE_TOP });
    obelisk(m, 1.5, 1.5, 0.18);
    for (const [fx, fy] of [[0.72, 0.72], [2.1, 0.72], [0.72, 2.24], [2.1, 2.24]] as const) flagpole(m, fx, fy, 1.1, TOWN_FLAG);
    for (const [lx, ly] of [[1.5, 0.22], [2.78, 1.5], [0.22, 1.5], [1.2, 2.78], [1.8, 2.78]] as const) lampPost(m, lx, ly, 0.4);
    for (const [bx, by, along] of [[1.5, 0.52, true], [2.48, 1.5, false], [0.52, 1.5, false]] as const) bench(m, bx, by, along);
    if (st.closed) {
      boomLift(m, 2.22, 1.5, 0, 1.84, 1.5, 1.45, 1.66, 1.5, 0.19);
      tape(m, 0.98, 0.98, 2.02, 0.98);
      tape(m, 0.98, 2.02, 2.02, 2.02);
      tape(m, 0.98, 1.01, 0.98, 1.99);
      tape(m, 2.02, 1.01, 2.02, 1.34);
      tape(m, 2.02, 1.66, 2.02, 1.99);
    }
    if (st.event) {
      podium(m, 1.5, 2.12, 0);
      people(m, [[1.5, 2.04, 21]], 0, { shirt: '#2e3238' });
      wreath(m, 1.3, 2.0, 0);
      wreath(m, 1.7, 2.0, 0);
      for (const [k, y] of [2.36, 2.5, 2.64].entries()) {
        chairRow(m, 0.92, 1.38, y, 0, 5, 3 + k);
        chairRow(m, 1.62, 2.08, y, 0, 5, 7 + k);
      }
    }
  }
  if (!st.closed) {
    const n = st.event ? 10 : st.busy ? 22 : 9;
    const area = v === 0 ? scatter(0.35, 1.55, 2.3, 0.82, 90, 51, 0.075) : scatter(0.25, 0.25, 2.5, 2.5, 120, 53, 0.08);
    if (st.busy && !st.event) {
      const [gx, gy] = v === 0 ? [1.5, 1.72] : [1.5, 2.25];
      if (clearOf(m, [[gx, gy, 0]], 0.04, crowdZ).length) guide(m, gx, gy, crowdZ, 9);
    }
    people(m, clearOf(m, area, 0.03, crowdZ).slice(0, n), crowdZ);
  }
}

export const MONUMENT = defineDistrict({
  key: 'monument', name: 'Monument', family: 'public_art', size: 3, height: 2.7, variants: 2,
  stages: ['Visitors and photographs', 'A tour group on the plaza', 'A boom lift washing it behind barriers', 'A ceremony: chairs, a podium and wreaths'],
  front: 'Seen broadside from +y, where the walk comes in between the flowerbeds; flags line the back.',
  lit: 'always',
  build: monument,
});

// ---- Fountain ----------------------------------------------------------------------------------

const F = { cx: 2, cy: 2, ri: 1.38, ro: 1.52, rim: 0.12, water: 0.075, reach: 0.98 };
const SHOW = ['#ff5ad1', '#5ad1ff', '#ffd84a'] as const;
const SHOW_RGB = ['255,120,220', '120,225,255', '255,225,120'] as const;

// One stretch of the basin's stone rim, between angles a0 and a1: its outer face, its inner face
// down to the water (or the floor, drained) and its coping. Its box spans the middle half of the
// stretch, so neighboring stretches never share a box (round things can't have disjoint boxes).
function rimPart(m: DistrictModel, a0: number, a1: number, inner: number): void {
  const { cx, cy, ri, ro, rim } = F, xs: number[] = [], ys: number[] = [], q = (a1 - a0) / 4;
  for (let k = 0; k <= 6; k++) {
    const a = a0 + q + ((a1 - a0 - 2 * q) * k) / 6;
    for (const r of [ri, ro]) { xs.push(cx + Math.cos(a) * r); ys.push(cy + Math.sin(a) * r); }
  }
  m.add(Math.min(...xs), Math.min(...ys), 0, Math.max(...xs), Math.max(...ys), rim, (p) => {
    const mesh = new Mesh(), n = 3;
    for (let k = 0; k < n; k++) {
      const t0 = a0 + ((a1 - a0) * k) / n, t1 = a0 + ((a1 - a0) * (k + 1)) / n, tm = (t0 + t1) / 2;
      const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
      const rx = cx + Math.cos(tm) * (ri + ro) / 2, ry = cy + Math.sin(tm) * (ri + ro) / 2, rz = rim / 2;
      mesh.face([cx + c0 * ro, cy + s0 * ro, 0, cx + c1 * ro, cy + s1 * ro, 0, cx + c1 * ro, cy + s1 * ro, rim, cx + c0 * ro, cy + s0 * ro, rim], '#d3cbbb', rx, ry, rz);
      mesh.face([cx + c0 * ri, cy + s0 * ri, inner, cx + c1 * ri, cy + s1 * ri, inner, cx + c1 * ri, cy + s1 * ri, rim, cx + c0 * ri, cy + s0 * ri, rim], '#bfb7a7', rx, ry, rz);
      mesh.face([cx + c0 * ri, cy + s0 * ri, rim, cx + c1 * ri, cy + s1 * ri, rim, cx + c1 * ro, cy + s1 * ro, rim, cx + c0 * ro, cy + s0 * ro, rim], '#e4ddcf', rx, ry, rz - 1);
    }
    mesh.draw(p);
  });
  m.mass.push([Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), rim]);
}

// A jet arching from (x0, y0) to (x1, y1) at water level, peaking at `peak`.
function jetArc(p: Painter, x0: number, y0: number, x1: number, y1: number, z: number, peak: number, color: string, core: string): void {
  const pts: number[] = [];
  for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + (peak - z) * 4 * t * (1 - t)); }
  p.strokePoly(pts, color, Math.max(1, p.B * 0.016), false);
  p.strokePoly(pts, core, Math.max(0.5, p.B * 0.006), false);
  p.disc(x1, y1, z + 0.003, 0.035, color);
}

// An upright jet from z0 to top with a crown of water falling back round it.
function spout(p: Painter, x: number, y: number, z0: number, top: number, r: number, color: string, core: string, width: number): void {
  p.line(x, y, z0, x, y, top, color, Math.max(1, p.B * width));
  p.line(x, y, z0, x, y, top, core, Math.max(0.5, p.B * width * 0.4));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, pts: number[] = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(x + Math.cos(a) * r * t, y + Math.sin(a) * r * t, top + 0.03 * 4 * t * (1 - t) - (top - z0) * 0.3 * t * t); }
    p.strokePoly(pts, color, Math.max(0.6, p.B * width * 0.45), false);
  }
}

function fountainPlaza(m: DistrictModel, v: number, st: Stage): void {
  const { cx, cy, ri, water, rim, reach } = F, drained = st.closed;
  lot(m, '#ddd4c3', (p) => {
    const joint = p.col('#c9bfac'), lw = Math.max(0.5, p.B * 0.005);
    if (v === 0) {
      for (const r of [1.62, 1.75, 1.88]) p.strokePoly(circle(cx, cy, r, 48).flatMap((q, i) => (i % 2 ? [q, 0.006] : [q])), joint, lw, true);
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        p.line(cx + Math.cos(a) * 1.55, cy + Math.sin(a) * 1.55, 0.006, cx + Math.cos(a) * 1.94, cy + Math.sin(a) * 1.94, 0.006, joint, lw);
      }
    } else {
      for (let k = 1; k < 8; k++) {
        p.line(k * 0.5, 0.03, 0.006, k * 0.5, 3.97, 0.006, joint, lw);
        p.line(0.03, k * 0.5, 0.006, 3.97, k * 0.5, 0.006, joint, lw);
      }
    }
    // The basin: still water lit from below at night, or its drained floor.
    groundPoly(p, circle(cx, cy, ri, 48), 0.004, p.col('#b9b09f'));
    if (drained) {
      groundPoly(p, circle(cx, cy, ri - 0.02, 48), 0.008, p.col('#c9c1b2'));
      for (let k = 0; k < 6; k++) p.disc(cx + Math.cos(k * 1.7) * 0.8, cy + Math.sin(k * 1.7) * 0.7, 0.009, 0.12 + (k % 3) * 0.05, p.rgba('#8f99a0', 0.45));
    } else {
      groundPoly(p, circle(cx, cy, ri, 48), water, p.night ? p.lit('#2a8fb0') : p.col('#5fb3cf'));
      if (p.night) {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          glowAt(p, cx + Math.cos(a) * 0.95, cy + Math.sin(a) * 0.95, water, 0.28, st.event ? SHOW[k % 3] : '#9fe8ff', 0.3);
        }
      } else {
        for (let k = 0; k < 14; k++) {
          const a = k * 2.4, r = 0.3 + (k % 5) * 0.22, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          p.line(x, y, water + 0.002, x + 0.08, y - 0.03, water + 0.002, p.rgba('#ffffff', 0.45), Math.max(0.6, p.B * 0.006));
        }
      }
    }
  });
  for (let k = 0; k < 16; k++) rimPart(m, (k / 16) * Math.PI * 2, ((k + 1) / 16) * Math.PI * 2, drained ? 0.01 : water);
  // The fountain itself: jets behind it, its stone (or the geyser), then the jets in front.
  const lift = st.event ? 1.45 : st.busy ? 1.2 : 1;
  m.add(cx - reach, cy - reach, rim, cx + reach, cy + reach, 1.6, (p) => {
    const night = !!p.night, show = st.event && night;
    const jetCol = (k: number) => (show ? `rgba(${SHOW_RGB[k % 3]},0.75)` : night ? 'rgba(200,240,255,0.65)' : 'rgba(236,248,255,0.8)');
    const core = night ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.95)';
    const mid = p.A(cx, cy) + p.Bv(cx, cy), depth = (x: number, y: number) => p.A(x, y) + p.Bv(x, y) - mid;
    const n = v === 0 ? 12 : 16, r0 = 0.95, r1 = v === 0 ? 0.56 : 0.62, peak = water + (v === 0 ? 0.42 : 0.34) * lift;
    const arcs = (front: boolean) => {
      if (drained) return;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + 0.13, c = Math.cos(a), s = Math.sin(a);
        if ((depth(cx + c * r0, cy + s * r0) > 0) !== front) continue;
        jetArc(p, cx + c * r0, cy + s * r0, cx + c * r1, cy + s * r1, water, peak, jetCol(k), core);
      }
    };
    arcs(false);
    if (v === 0) classicTiers(p, st, lift, jetCol, core);
    else modernJets(p, st, lift, jetCol, core, depth);
    arcs(true);
  });
  m.mass.push([cx - 0.5, cy - 0.5, 1.0, 1.0, v === 0 ? 1.1 : 0.9]);
  m.softShadow(cx, cy, 0.42, v === 0 ? 1.0 : 0.6);
  m.pool(cx, cy, 1.1, 0.2);
  // The plaza round it.
  if (v === 0) {
    for (const [px, py] of [[0.42, 0.42], [3.58, 0.42], [0.42, 3.58], [3.58, 3.58]] as const) {
      m.add(px - 0.2, py - 0.2, 0, px + 0.2, py + 0.2, 0.1, (p) => {
        p.cylinder(px, py, 0, 0.1, 0.2, '#cfc8bb', false);
        p.disc(px, py, 0.1, 0.2, p.col('#dcd6ca'));
        p.disc(px, py, 0.101, 0.17, p.col('#6c9d4f'));
      });
      m.mark(px - 0.2, py - 0.2, 0.4, 0.4, 0.1);
      tree(m, px, py, 1, 0.95, Math.round(px * 7 + py * 3), 0.1);
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      lampPost(m, cx + Math.cos(a) * 1.75, cy + Math.sin(a) * 1.75, 0.42);
    }
    for (const [bx, by, along] of [[2, 0.2, true], [3.8, 2, false], [2, 3.8, true], [0.2, 2, false]] as const) bench(m, bx, by, along);
  } else {
    for (const [px, py] of [[0.35, 1.0], [0.35, 3.0], [3.65, 1.0], [3.65, 3.0], [1.0, 0.35], [3.0, 0.35], [1.0, 3.65], [3.0, 3.65]] as const) {
      m.solid(px - 0.13, py - 0.13, 0, 0.26, 0.26, 0.09, '#8f959c', { top: '#5f8f4a' });
      tree(m, px, py, 3, 0.75, Math.round(px * 5 + py * 11), 0.09);
    }
    for (const [lx, ly] of [[0.42, 0.42], [3.58, 0.42], [0.42, 3.58], [3.58, 3.58]] as const) lampPost(m, lx, ly, 0.44);
    for (const [bx, by, along] of [[2, 0.22, true], [3.78, 2, false], [2, 3.78, true], [0.22, 2, false]] as const) bench(m, bx, by, along);
  }
  // People: round the plaza, sitting on the rim and, when it's busy, paddling at the edge.
  const ring = (n: number, r: number, seed: number): [number, number, number][] => {
    const out: [number, number, number][] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + hash01(k, 1, seed) * 0.2, c = Math.cos(a), s = Math.sin(a);
      if (Math.max(Math.abs(c), Math.abs(s)) * r < reach + 0.06) continue;
      out.push([cx + c * r, cy + s * r, hashInt(k, 2, seed) & 255]);
    }
    return out;
  };
  if (drained) {
    people(m, [[cx - 1.15, cy + 0.15, 5]], 0.01, { shirt: '#e8833a', hat: '#f4c542' });
    m.add(cx - 1.12, cy + 0.12, 0.01, cx - 0.9, cy + 0.32, 0.05, (p) => p.strokePoly([cx - 1.13, cy + 0.15, 0.02, cx - 1.0, cy + 0.2, 0.012, cx - 0.92, cy + 0.3, 0.012], p.col('#3c9d5d'), Math.max(1, p.B * 0.01), false));
    people(m, clearOf(m, scatter(0.1, 0.1, 3.8, 3.8, 80, 61 + v, 0.1), 0.03).filter(([x, y]) => Math.hypot(x - cx, y - cy) > 1.6).slice(0, 3));
    return;
  }
  const seated = st.event ? 14 : st.busy ? 12 : 6;
  people(m, clearOf(m, ring(28, (F.ri + F.ro) / 2, 7 + v), 0.02, rim).filter((_, k) => k % 2 === 0 || seated > 8).slice(0, seated), rim, { seat: true, h: 0.17 });
  if (st.busy && !st.event) people(m, clearOf(m, ring(20, 1.22, 13 + v), 0.03, water), water, { h: 0.14 });
  const n = st.event ? 34 : st.busy ? 26 : 12;
  const around = scatter(0.1, 0.1, 3.8, 3.8, 260, 71 + v, 0.085).filter(([x, y]) => Math.hypot(x - cx, y - cy) > 1.6);
  people(m, clearOf(m, around, 0.03).slice(0, n));
}

// Classic stone tiers: a pedestal and three bowls, each spilling into the one below.
function classicTiers(p: Painter, st: Stage, lift: number, jetCol: (k: number) => string, core: string): void {
  const { cx, cy, water } = F, stone = '#ddd5c4', dry = st.closed, wet = p.night ? '#3fb7cf' : '#6cc3dd';
  const mesh = new Mesh();
  mesh.revolve(cx, cy, [0.3, water - 0.01, 0.3, 0.12, 0.17, 0.17, 0.1, 0.3, 0.1, 0.33], 16, stone);
  const bowls: [number, number, number][] = [[0.5, 0.33, 0.46], [0.32, 0.64, 0.74], [0.17, 0.88, 0.96]];
  bowls.forEach(([r, z0, z1], i) => {
    mesh.revolve(cx, cy, [r * 0.2, z0, r * 0.96, z1 - 0.04, r, z1, r * 0.92, z1], 18, stone);
    mesh.disc(cx, cy, z1 - 0.006, r * 0.92, 18, dry ? '#bdb5a5' : wet, !dry);
    if (i < 2) mesh.revolve(cx, cy, [0.06 - i * 0.015, z1, 0.05 - i * 0.012, bowls[i + 1][1]], 10, stone);
    if (!dry) {
      const below = i === 0 ? water : bowls[i - 1][2];
      const spill = i === 0 ? r + 0.06 : r + 0.04;
      mesh.revolve(cx, cy, [spill, below + 0.004, r * 1.01, z1 - 0.008], 18, '#e3f5ff', { a: 0.5, folds: 0.85, lit: true });
    }
  });
  mesh.revolve(cx, cy, [0.035, 0.96, 0.03, 1.02, 0.05, 1.05, 0.0, 1.1], 10, stone);
  mesh.draw(p, { glow: p.night ? [water, 1.1] : undefined });
  if (!dry) spout(p, cx, cy, 1.1, 1.1 + 0.18 * lift, 0.09, jetCol(1), core, 0.014);
}

// A modern center: a low granite island, a ring of upright jets and a geyser.
function modernJets(p: Painter, st: Stage, lift: number, jetCol: (k: number) => string, core: string, depth: (x: number, y: number) => number): void {
  const { cx, cy, water } = F, dry = st.closed;
  const ring = (front: boolean) => {
    if (dry) return;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, x = cx + Math.cos(a) * 0.36, y = cy + Math.sin(a) * 0.36;
      if ((depth(x, y) > 0) !== front) continue;
      spout(p, x, y, 0.18, 0.18 + 0.42 * lift, 0.05, jetCol(k), core, 0.01);
    }
  };
  ring(false);
  new Mesh().revolve(cx, cy, [0.5, water - 0.01, 0.5, 0.15, 0.45, 0.18], 24, '#7b8087', { cap: '#9aa0a6' }).draw(p);
  if (!dry) {
    const top = 0.18 + 0.8 * lift, g = ctx(p), X = p.X(cx, cy), Y0 = p.Y(cx, cy, 0.18), Y1 = p.Y(cx, cy, top), R = 0.06 * p.S;
    g.fillStyle = jetCol(2);
    g.beginPath(); g.moveTo(X - R, Y0); g.lineTo(X - R * 0.6, Y1); g.lineTo(X + R * 0.6, Y1); g.lineTo(X + R, Y0); g.closePath(); g.fill();
    g.fillStyle = core;
    g.fillRect(X - R * 0.25, Y1, R * 0.5, Y0 - Y1);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      g.fillStyle = jetCol(k);
      g.beginPath(); g.arc(X + Math.cos(a) * R * 0.9, Y1 + Math.sin(a) * R * 0.4, R * 0.75, 0, Math.PI * 2); g.fill();
    }
    if (p.night) glowAt(p, cx, cy, 0.2, 0.25, st.event ? '#ff5ad1' : '#bff4ff', 0.35);
  } else {
    p.disc(cx, cy, 0.181, 0.04, p.col('#5d6168'));
  }
  ring(true);
}

export const FOUNTAIN = defineDistrict({
  key: 'fountain', name: 'Fountain', family: 'public_art', size: 4, height: 1.6, variants: 2,
  stages: ['Jets playing, people on the rim', 'Full jets, a crowd, children paddling', 'Drained for cleaning', 'The water show, colored after dark'],
  front: 'Round: it reads the same from every side, with a bench facing it on each.',
  lit: 'always',
  build: fountainPlaza,
});
