/* Farm pieces shared by the farm models: the pasture and its tracks, fences and gates, barns,
   a field shelter, a camper trailer, a farmhouse, bales, a trough, a wind pump, a pond and a yard
   light. Each adds parts to a FarmModel in the farm's local coordinates (0 to size on x and y,
   height in world units), as the models in sprites.js do. */
import { convexHull, hash01, mulberry32 } from '../../core/util.js';
import { FACE_LEFT, FACE_RIGHT } from '../sprites.js';
import type { FarmModel, Painter } from './model.ts';

// The view-space shadow offset per unit of height in sprites.js (not exported there).
const SHADOW_DX = 0.3, SHADOW_DY = -0.45;
type Side = 'n' | 'e' | 's' | 'w';
// A box that casts a shadow on the pasture: x, y, w, d, h.
export type ShadowBox = readonly [number, number, number, number, number];

const TIMBER = '#a07a50', POST = '#6c4f35', TRIM = '#f1ece2';

function ctx(p: Painter): CanvasRenderingContext2D { return p.g as CanvasRenderingContext2D; }

// ---- Ground ------------------------------------------------------------------

export interface PastureOpts {
  inset: number;
  grass: string;          // base color
  stripe?: string;        // mown stripes, along x
  patches: readonly (readonly [number, number, number, string])[];  // x, y, radius, color
  tracks: readonly (readonly number[])[];  // polygons of [x, y, ...] at ground level
  shadows: ShadowBox[];   // filled in as the model is built
}

// The plot's ground: grass, patches, tracks and the shadows of what stands on it, clipped to the
// plot so they don't double the town's own shadows outside it. It goes under every other part.
export function pasture(m: FarmModel, size: number, o: PastureOpts): void {
  const i = o.inset, w = size - 2 * i;
  m.add(i, i, -0.01, size - i, size - i, 0, (p) => {
    p.flat(i, i, 0.003, w, w, p.col(o.grass));
    if (o.stripe) {
      const n = Math.round(w / 0.25);
      for (let k = 0; k < n; k += 2) p.flat(i, i + k * w / n, 0.0035, w, w / n, p.col(o.stripe));
    }
    for (const [x, y, r, hex] of o.patches) p.disc(x, y, 0.004, r, p.col(hex));
    for (const poly of o.tracks) {
      const pts: number[] = [];
      for (let k = 0; k < poly.length; k += 2) pts.push(poly[k], poly[k + 1], 0.005);
      p.poly(pts, p.col('#c9ad7c'));
    }
    if (p.night) return;
    const g = ctx(p);
    g.save();
    g.beginPath();
    g.moveTo(p.X(i, i), p.Y(i, i, 0));
    g.lineTo(p.X(size - i, i), p.Y(size - i, i, 0));
    g.lineTo(p.X(size - i, size - i), p.Y(size - i, size - i, 0));
    g.lineTo(p.X(i, size - i), p.Y(i, size - i, 0));
    g.closePath();
    g.clip();
    for (const [x, y, bw, bd, h] of o.shadows) boxShadow(p, x, y, bw, bd, h);
    g.restore();
  });
}

// The shadow of a box on the ground, as the town casts building shadows (sun from the left).
function boxShadow(p: Painter, x: number, y: number, w: number, d: number, h: number): void {
  const r = p.vrect(x, y, w, d), sx = SHADOW_DX * h, sy = SHADOW_DY * h;
  const hull = convexHull([
    [r.a0, r.b0], [r.a1, r.b0], [r.a1, r.b1], [r.a0, r.b1],
    [r.a0 + sx, r.b0 + sy], [r.a1 + sx, r.b0 + sy], [r.a1 + sx, r.b1 + sy], [r.a0 + sx, r.b1 + sy],
  ]) as number[][];
  const pts: number[] = [];
  for (const [a, b] of hull) pts.push(a, b, 0.006);
  p.vpoly(pts, 'rgba(22,34,48,0.2)');
}

// ---- Fences and gates ------------------------------------------------------------

export interface FenceOpts {
  x0: number; y0: number; x1: number; y1: number;
  gate?: { side: Side; at: number; width: number };   // gap centered at `at` along the side
  bare?: (side: Side, t: number) => boolean;           // posts without rails (a fence in progress)
  rails?: string;
}

// The sorting box of one short piece of a straight fence run from (x0, y0) to (x1, y1), along x or
// y. It is padded by `pad` across the run only, so that neighboring pieces touch without
// overlapping and always sort by position: pieces whose boxes overlap keep the order they were
// added in, and round a fence that forms a loop the sort can't settle, drawing parts out of order.
// Pieces of runs along y stop just short of the run's ends (first, last: this piece starts or
// ends the run), clear of the runs along x at the corners. keepOut, a stretch along the run, keeps
// the box clear of a gate's posts and leaf; a piece wholly inside it gets an empty box at its edge.
export function runPiece(m: FarmModel, x0: number, y0: number, x1: number, y1: number, h: number,
  first: boolean, last: boolean, pad: number, draw: (p: Painter) => void, keepOut?: readonly [number, number]): void {
  const alongX = Math.abs(y1 - y0) < 1e-9, s0 = alongX ? x0 : y0, s1 = alongX ? x1 : y1;
  let lo = Math.min(s0, s1), hi = Math.max(s0, s1);
  if (!alongX) {
    const up = s1 > s0, gap = pad + 0.001;
    if (up ? first : last) lo += gap;
    if (up ? last : first) hi -= gap;
    if (hi < lo) lo = hi = (lo + hi) / 2;
  }
  if (keepOut && hi > keepOut[0] && lo < keepOut[1]) {
    const below = keepOut[0] - lo, above = hi - keepOut[1];
    if (below <= 0 && above <= 0) lo = hi = Math.abs(s0 - keepOut[0]) < Math.abs(s0 - keepOut[1]) ? keepOut[0] : keepOut[1];
    else if (below >= above) hi = keepOut[0];
    else lo = keepOut[1];
  }
  if (alongX) m.add(lo, y0 - pad, 0, hi, y0 + pad, h, draw);
  else m.add(x0 - pad, lo, 0, x0 + pad, hi, h, draw);
}

// The stretch along a fence's side to keep its pieces' boxes out of: the gate's gap and its posts
// (gate() posts are 0.04 wide, an arch's 0.044).
export function gateKeepOut(at: number, width: number): [number, number] {
  return [at - width / 2 - 0.025, at + width / 2 + 0.025];
}

// A post-and-rail fence round a rectangle, in short parts so that sheep and buildings sort
// against it, with a gap for a gate.
export function fence(m: FarmModel, o: FenceOpts): void {
  const rails = o.rails || TIMBER;
  const sides: [Side, number, number, number, number][] = [
    ['n', o.x0, o.y0, o.x1, o.y0], ['e', o.x1, o.y0, o.x1, o.y1],
    ['s', o.x1, o.y1, o.x0, o.y1], ['w', o.x0, o.y1, o.x0, o.y0],
  ];
  for (const [side, ax, ay, bx, by] of sides) {
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 0.24));
    const gate = o.gate && o.gate.side === side ? o.gate : null;
    const keep = gate ? gateKeepOut(gate.at, gate.width) : undefined;
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n;
      const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
      const along = side === 'n' || side === 's' ? x0 : y0, along1 = side === 'n' || side === 's' ? x1 : y1;
      const lo = Math.min(along, along1), hi = Math.max(along, along1);
      const inGap = !!gate && hi > gate.at - gate.width / 2 + 1e-6 && lo < gate.at + gate.width / 2 - 1e-6;
      const bare = !!o.bare && o.bare(side, (t0 + t1) / 2);
      const post = !(gate && Math.abs(along - gate.at) < gate.width / 2 - 1e-6);
      runPiece(m, x0, y0, x1, y1, 0.13, k === 0, k === n - 1, 0.02, (p) => {
        if (!inGap && !bare) {
          const width = Math.max(1, p.B * 0.013);
          for (const z of [0.05, 0.095]) p.line(x0, y0, z, x1, y1, z, p.col(rails, 0.95), width);
        }
        if (post) p.box(x0 - 0.014, y0 - 0.014, 0, 0.028, 0.028, 0.12, POST);
      }, keep);
    }
  }
}

// A five-bar gate in a fence gap, closed across it or swung open into the plot. Its hinge is at
// the low end of the gap; `inward` is the direction into the plot, +1 or -1 along the other axis.
export function gate(m: FarmModel, side: Side, line: number, at: number, width: number, inward: number, open: boolean, paint = TRIM): void {
  const alongX = side === 'n' || side === 's';
  const h0 = at - width / 2, h1 = at + width / 2;
  const P = (u: number, v: number): [number, number] => (alongX ? [u, line + v] : [line + v, u]);
  for (const u of [h0, h1]) {
    const [x, y] = P(u, 0);
    m.box(x - 0.02, y - 0.02, 0, 0.04, 0.04, 0.16, POST);
  }
  const len = width - 0.03;
  const end: [number, number] = open ? [h0 + 0.02, inward * len] : [h0 + 0.02 + len, 0];
  const [ax, ay] = P(h0 + 0.02, 0), [bx, by] = P(end[0], end[1]);
  m.add(Math.min(ax, bx) - 0.02, Math.min(ay, by) - 0.02, 0, Math.max(ax, bx) + 0.02, Math.max(ay, by) + 0.02, 0.13, (p) => {
    const w = Math.max(1, p.B * 0.011), c = p.col(paint);
    for (const z of [0.03, 0.055, 0.08, 0.105]) p.line(ax, ay, z, bx, by, z, c, w);
    p.line(ax, ay, 0.03, bx, by, 0.105, c, w);
    p.line(bx, by, 0.025, bx, by, 0.11, c, w * 1.4);
  });
}

// A pile of new posts and rails on the ground, for a fence in progress.
export function postPile(m: FarmModel, x: number, y: number): void {
  m.add(x - 0.12, y - 0.06, 0, x + 0.12, y + 0.06, 0.05, (p) => {
    const w = Math.max(1, p.B * 0.016);
    for (const [dy, z] of [[-0.03, 0.01], [0, 0.01], [0.03, 0.01], [-0.015, 0.03], [0.015, 0.03]]) {
      p.line(x - 0.11, y + dy, z, x + 0.11, y + dy + 0.01, z, p.col(dy > 0 ? TIMBER : '#b38b5d'), w);
    }
  });
}

// ---- Buildings ---------------------------------------------------------------------

export interface BarnOpts {
  x: number; y: number; w: number; d: number;
  wallH: number; roofH: number;
  axis: 'x' | 'y';          // ridge direction
  wall: string; roof: string; trim?: string;
  gambrel: boolean;
  door?: string;            // big door color
  loft?: boolean;           // hay loft door in the gable
  lamp?: boolean;           // a lamp over the big door, lit at night
}

// A barn: big doors on the gable ends, small windows along the sides, a gambrel or gable roof.
export function barn(m: FarmModel, o: BarnOpts, shadows: ShadowBox[]): void {
  const { x, y, w, d, wallH } = o, trim = o.trim || TRIM, door = o.door || o.wall;
  const ends: Side[] = o.axis === 'x' ? ['e', 'w'] : ['n', 's'];
  const face = (p: Painter, side: Side) => {
    const plane = side === 'n' ? y : side === 's' ? y + d : side === 'e' ? x + w : x;
    const lo = side === 'n' || side === 's' ? x : y, hi = lo + (side === 'n' || side === 's' ? w : d);
    const shade = p.shadeOf(side), mid = (lo + hi) / 2;
    if (ends.includes(side)) {
      const half = Math.min(0.17, (hi - lo) * 0.3), top = Math.min(wallH - 0.04, 0.3);
      p.wall(side, plane, mid - half - 0.015, mid + half + 0.015, 0, top + 0.02, p.col(trim, shade));
      p.wall(side, plane, mid - half, mid + half, 0, top, p.col(door, shade * 0.82));
      const lw = Math.max(1, p.B * 0.01), c = p.col(trim, shade);
      const pt = (u: number, z: number): [number, number, number] => (side === 'n' || side === 's' ? [u, plane, z] : [plane, u, z]);
      for (const [u0, z0, u1, z1] of [[mid - half, 0, mid, top], [mid, 0, mid - half, top], [mid, 0, mid + half, top], [mid + half, 0, mid, top]]) {
        const a = pt(u0, z0), b = pt(u1, z1);
        p.line(a[0], a[1], a[2], b[0], b[1], b[2], c, lw);
      }
      p.line(...pt(mid, 0), ...pt(mid, top), c, lw);
      if (o.lamp) {
        const [lx, ly, lz] = pt(mid, top + 0.07);
        p.disc(lx, ly, lz, 0.022, p.night && p.lights ? p.lit('#ffe7a0') : p.col('#e9e2cf'));
        if (p.night && p.lights) p.disc(lx, ly, 0.004, 0.16, 'rgba(255,220,140,0.22)');
      }
    } else {
      const n = Math.max(2, Math.round((hi - lo) / 0.3));
      for (let k = 0; k < n; k++) {
        const c = lo + (hi - lo) * (k + 0.5) / n;
        p.wall(side, plane, c - 0.05, c + 0.05, wallH * 0.45, wallH * 0.45 + 0.09, p.col(trim, shade));
        p.windows(side, plane, c - 0.04, c + 0.04, wallH * 0.45 + 0.01, wallH * 0.45 + 0.08, 1, 1, { fx: 1, fz: 1, glass: '#3d4a52', lit: 0.35 });
      }
    }
  };
  m.box(x, y, 0, w, d, wallH, o.wall, { faces: { n: face, e: face, s: face, w: face } });
  const ov = 0.04;
  m.add(x - ov, y - ov, wallH, x + w + ov, y + d + ov, wallH + o.roofH, (p) => {
    const endSide = roof(p, x, y, wallH, w, d, o.roofH, o.roof, o.wall, ov, o.axis, o.gambrel, trim);
    if (o.loft) loftDoor(p, endSide, x, y, w, d, wallH, o.roofH, trim, o.door || '#7d2a20');
  });
  shadows.push([x, y, w, d, wallH + o.roofH * 0.7]);
}

// A gambrel (two-pitch) or gable roof over (x, y, w, d) from height z, ridge along `axis`.
// Returns the world side whose gable end is drawn (the one facing the camera).
function roof(p: Painter, x: number, y: number, z: number, w: number, d: number, rh: number, roofHex: string,
  wallHex: string, o: number, axis: 'x' | 'y', gambrel: boolean, trim: string): Side {
  const r = p.vrect(x, y, w, d), A = r.a0, B = r.b0, W = r.a1 - r.a0, D = r.b1 - r.b0;
  const kn = gambrel ? 0.22 : 0.5, kz = gambrel ? 0.62 : 1;
  const zt = z + rh, zk = z + rh * kz, g = ctx(p);
  const tw = Math.max(1, p.B * 0.011), tc = p.col(trim, 0.95);
  if ((axis === 'x') !== (p.rot % 2 === 1)) {
    // Ridge along view a; the gable end shows on the +a (right) side.
    const b1 = B + D * kn, bm = B + D / 2, b2 = B + D * (1 - kn);
    p.vpoly([A - o, B - o, z, A + W + o, B - o, z, A + W + o, b1, zk, A - o, b1, zk], p.col(roofHex, 0.66));
    p.vpoly([A - o, b1, zk, A + W + o, b1, zk, A + W + o, bm, zt, A - o, bm, zt], p.col(roofHex, 0.8));
    p.vpoly([A + W, B, z, A + W, b1, zk, A + W, bm, zt, A + W, b2, zk, A + W, B + D, z], p.col(wallHex, FACE_RIGHT));
    p.vpoly([A - o, bm, zt, A + W + o, bm, zt, A + W + o, b2, zk, A - o, b2, zk], p.col(roofHex, 1.0));
    p.vpoly([A - o, b2, zk, A + W + o, b2, zk, A + W + o, B + D + o, z, A - o, B + D + o, z], p.col(roofHex, 0.88));
    p.vquadL(B + D + o, A - o, A + W + o, z - 0.025, z, p.col(roofHex, 0.6));
    g.beginPath();
    g.moveTo(p.sx(A + W + o, B - o), p.sy(A + W + o, B - o, z));
    if (gambrel) g.lineTo(p.sx(A + W + o, b1), p.sy(A + W + o, b1, zk));
    g.lineTo(p.sx(A + W + o, bm), p.sy(A + W + o, bm, zt));
    if (gambrel) g.lineTo(p.sx(A + W + o, b2), p.sy(A + W + o, b2, zk));
    g.lineTo(p.sx(A + W + o, B + D + o), p.sy(A + W + o, B + D + o, z));
    g.strokeStyle = tc; g.lineWidth = tw; g.stroke();
    return p.right as Side;
  }
  // Ridge along view b; the gable end shows on the +b (left) side.
  const a1 = A + W * kn, am = A + W / 2, a2 = A + W * (1 - kn);
  p.vpoly([A - o, B - o, z, a1, B - o, zk, a1, B + D + o, zk, A - o, B + D + o, z], p.col(roofHex, 0.74));
  p.vpoly([a1, B - o, zk, am, B - o, zt, am, B + D + o, zt, a1, B + D + o, zk], p.col(roofHex, 0.98));
  p.vpoly([A, B + D, z, a1, B + D, zk, am, B + D, zt, a2, B + D, zk, A + W, B + D, z], p.col(wallHex, FACE_LEFT));
  p.vpoly([am, B - o, zt, a2, B - o, zk, a2, B + D + o, zk, am, B + D + o, zt], p.col(roofHex, 0.8));
  p.vpoly([a2, B - o, zk, A + W + o, B - o, z, A + W + o, B + D + o, z, a2, B + D + o, zk], p.col(roofHex, 0.66));
  p.vquadR(A + W + o, B - o, B + D + o, z - 0.025, z, p.col(roofHex, 0.5));
  g.beginPath();
  g.moveTo(p.sx(A - o, B + D + o), p.sy(A - o, B + D + o, z));
  if (gambrel) g.lineTo(p.sx(a1, B + D + o), p.sy(a1, B + D + o, zk));
  g.lineTo(p.sx(am, B + D + o), p.sy(am, B + D + o, zt));
  if (gambrel) g.lineTo(p.sx(a2, B + D + o), p.sy(a2, B + D + o, zk));
  g.lineTo(p.sx(A + W + o, B + D + o), p.sy(A + W + o, B + D + o, z));
  g.strokeStyle = tc; g.lineWidth = tw; g.stroke();
  return p.left as Side;
}

// The hay loft door high in the visible gable end.
function loftDoor(p: Painter, side: Side, x: number, y: number, w: number, d: number, z: number, rh: number, trim: string, door: string): void {
  const plane = side === 'n' ? y : side === 's' ? y + d : side === 'e' ? x + w : x;
  const mid = side === 'n' || side === 's' ? x + w / 2 : y + d / 2, shade = p.shadeOf(side);
  const half = 0.07, z0 = z + rh * 0.12, z1 = z0 + rh * 0.42;
  p.wall(side, plane, mid - half - 0.012, mid + half + 0.012, z0 - 0.012, z1 + 0.012, p.col(trim, shade));
  p.wall(side, plane, mid - half, mid + half, z0, z1, p.col(door, shade * 0.78));
}

// An open-fronted field shelter with a sloping tin roof. `open` is the side left open.
export function shelter(m: FarmModel, x: number, y: number, w: number, d: number, h: number, open: Side, shadows: ShadowBox[]): void {
  const inside = (p: Painter, side: Side) => {
    if (side !== open) return;
    const plane = side === 'n' ? y : side === 's' ? y + d : side === 'e' ? x + w : x;
    const lo = side === 'n' || side === 's' ? x : y, hi = lo + (side === 'n' || side === 's' ? w : d);
    p.wall(side, plane, lo + 0.03, hi - 0.03, 0, h - 0.02, p.col('#3e3227', 0.9));
    p.wall(side, plane, lo + 0.06, lo + 0.2, 0, 0.05, p.col('#d6b65e', 0.8));
  };
  m.box(x, y, 0, w, d, h, '#94704c', { faces: { n: inside, e: inside, s: inside, w: inside } });
  const alongX = open === 'n' || open === 's', hiSide = open === 's' || open === 'e';
  m.add(x - 0.03, y - 0.03, h, x + w + 0.03, y + d + 0.03, h + 0.08, (p) => {
    const o = 0.03, lo = h, hi = h + 0.08;
    const zAt = (px: number, py: number) => {
      const t = alongX ? (py - (y - o)) / (d + 2 * o) : (px - (x - o)) / (w + 2 * o);
      return hiSide ? lo + (hi - lo) * t : hi - (hi - lo) * t;
    };
    const c = [[x - o, y - o], [x + w + o, y - o], [x + w + o, y + d + o], [x - o, y + d + o]];
    const pts: number[] = [];
    for (const [px, py] of c) pts.push(px, py, zAt(px, py));
    p.poly(pts, p.col('#9aa3aa', 1.02));
    const ridges = 6, g = ctx(p);
    g.strokeStyle = p.rgba('#6f777e', 0.5);
    g.lineWidth = Math.max(0.5, p.B * 0.004);
    g.beginPath();
    for (let k = 1; k < ridges; k++) {
      const t = k / ridges;
      const [ax, ay, bx, by] = alongX
        ? [x - o + (w + 2 * o) * t, y - o, x - o + (w + 2 * o) * t, y + d + o]
        : [x - o, y - o + (d + 2 * o) * t, x + w + o, y - o + (d + 2 * o) * t];
      g.moveTo(p.X(ax, ay), p.Y(ax, ay, zAt(ax, ay)));
      g.lineTo(p.X(bx, by), p.Y(bx, by, zAt(bx, by)));
    }
    g.stroke();
  });
  shadows.push([x, y, w, d, h + 0.05]);
}

// A small camper trailer, where the farmer lives until the farmhouse is built.
export function trailer(m: FarmModel, x: number, y: number, alongX: boolean, shadows: ShadowBox[]): void {
  const L = 0.44, W = 0.2, H = 0.17, w = alongX ? L : W, d = alongX ? W : L;
  const deco = (p: Painter, side: Side) => {
    const plane = side === 'n' ? y : side === 's' ? y + d : side === 'e' ? x + w : x;
    const lo = side === 'n' || side === 's' ? x : y, hi = lo + (side === 'n' || side === 's' ? w : d);
    const shade = p.shadeOf(side), long = (hi - lo) > 0.3;
    p.wall(side, plane, lo, hi, 0.075, 0.1, p.col('#3f9aa0', shade));
    if (long) {
      p.windows(side, plane, lo + 0.05, lo + 0.17, 0.105, 0.15, 1, 1, { fx: 1, fz: 1, lit: 0.9 });
      p.wall(side, plane, hi - 0.14, hi - 0.07, 0.03, 0.15, p.col('#c9c1b2', shade));
    } else {
      p.windows(side, plane, lo + 0.04, hi - 0.04, 0.105, 0.15, 1, 1, { fx: 1, fz: 1, lit: 0.6 });
    }
  };
  m.box(x, y, 0.03, w, d, H, '#efe9de', { faces: { n: deco, e: deco, s: deco, w: deco }, top: '#f6f2ea' });
  const hx = alongX ? x - 0.08 : x + w / 2, hy = alongX ? y + d / 2 : y - 0.08;
  m.add(Math.min(hx, x) - 0.02, Math.min(hy, y) - 0.02, 0, Math.max(hx, x + w), Math.max(hy, y + d), 0.06, (p) => {
    p.line(hx, hy, 0.03, alongX ? x : hx, alongX ? hy : y, 0.05, p.col('#4a4f55'), Math.max(1, p.B * 0.012));
  });
  shadows.push([x, y, w, d, H + 0.03]);
}

export interface HouseOpts { x: number; y: number; w: number; d: number; wall: string; roof: string; axis: 'x' | 'y'; porch: Side }

// A farmhouse with a porch on one side and a chimney.
export function farmhouse(m: FarmModel, o: HouseOpts, shadows: ShadowBox[]): void {
  const { x, y, w, d } = o, wallH = 0.34, rh = 0.24;
  const face = (p: Painter, side: Side) => {
    const plane = side === 'n' ? y : side === 's' ? y + d : side === 'e' ? x + w : x;
    const lo = side === 'n' || side === 's' ? x : y, hi = lo + (side === 'n' || side === 's' ? w : d);
    const shade = p.shadeOf(side);
    if (side === o.porch) {
      // Porch windows are always lit at night when the farm is staffed: one-window calls all
      // share the painter's first lit-or-not draw, which could leave the front dark.
      const mid = (lo + hi) / 2;
      p.wall(side, plane, mid - 0.045, mid + 0.045, 0, 0.21, p.col('#5d4130', shade));
      p.windows(side, plane, lo + 0.05, mid - 0.07, 0.09, 0.27, 1, 1, { fx: 0.75, fz: 0.75, lit: 1 });
      p.windows(side, plane, mid + 0.07, hi - 0.05, 0.09, 0.27, 1, 1, { fx: 0.75, fz: 0.75, lit: 1 });
    } else {
      p.windows(side, plane, lo + 0.05, hi - 0.05, 0.09, 0.27, Math.max(1, Math.round((hi - lo) / 0.22)), 1, { fx: 0.55, fz: 0.75, lit: 0.6 });
    }
  };
  m.box(x, y, 0, w, d, wallH, o.wall, { faces: { n: face, e: face, s: face, w: face } });
  m.add(x - 0.05, y - 0.05, wallH, x + w + 0.05, y + d + 0.05, wallH + rh, (p) => p.gable(x, y, wallH, w, d, rh, o.roof, o.wall, 0.05, o.axis));
  const cx = o.axis === 'x' ? x + w * 0.78 : x + 0.1, cy = o.axis === 'x' ? y + 0.1 : y + d * 0.78;
  m.box(cx, cy, wallH + 0.04, 0.07, 0.07, rh + 0.08, '#8a5a48');
  // Porch: a shallow roof on two posts.
  const pd = 0.12, side = o.porch;
  const [px, py, pw, pdd] = side === 's' ? [x + 0.06, y + d, w - 0.12, pd] : side === 'n' ? [x + 0.06, y - pd, w - 0.12, pd]
    : side === 'e' ? [x + w, y + 0.06, pd, d - 0.12] : [x - pd, y + 0.06, pd, d - 0.12];
  m.add(px, py, 0, px + pw, py + pdd, 0.24, (p) => {
    const lw = Math.max(1, p.B * 0.012), c = p.col('#efe9dc');
    const outer = side === 's' || side === 'e';
    const corners: [number, number][] = side === 's' || side === 'n'
      ? [[px + 0.02, outer ? py + pdd - 0.02 : py + 0.02], [px + pw - 0.02, outer ? py + pdd - 0.02 : py + 0.02]]
      : [[outer ? px + pdd - 0.02 : px + 0.02, py + 0.02], [outer ? px + pdd - 0.02 : px + 0.02, py + pdd - 0.02]];
    p.flat(px, py, 0.012, pw, pdd, p.col('#b89a74'));
    for (const [cx2, cy2] of corners) p.line(cx2, cy2, 0.012, cx2, cy2, 0.22, c, lw);
    p.box(px, py, 0.22, pw, pdd, 0.025, '#7b5a48');
  });
  shadows.push([x, y, w, d, wallH + rh * 0.7]);
}

// ---- Smaller things ----------------------------------------------------------------

// Square hay bales stacked in rows of 3, 2 and 1.
export function hayStack(m: FarmModel, x: number, y: number, alongX: boolean, rows: number): void {
  const L = 0.12, W = 0.075, H = 0.06;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < 3 - r; k++) {
      const off = k * L + r * L / 2;
      const bx = alongX ? x + off : x, by = alongX ? y : y + off;
      m.box(bx, by, r * H, alongX ? L - 0.006 : W, alongX ? W : L - 0.006, H, '#d4b25a', { top: '#e2c46e' });
    }
  }
}

// Bales of wool in sacking, stacked two high.
export function woolStack(m: FarmModel, x: number, y: number, count: number): void {
  const S = 0.1, H = 0.09;
  for (let k = 0; k < count; k++) {
    const col = k % 3, layer = (k / 3) | 0;
    const bx = x + col * (S + 0.008) + layer * 0.05, by = y + layer * 0.01;
    const mark = (p: Painter, side: Side) => {
      const plane = side === 'n' ? by : side === 's' ? by + S : side === 'e' ? bx + S : bx;
      const lo = side === 'n' || side === 's' ? bx : by;
      p.wall(side, plane, lo + 0.03, lo + 0.07, layer * H + 0.035, layer * H + 0.055, p.col('#7d6a52', p.shadeOf(side)));
    };
    m.box(bx, by, layer * H, S, S, H, '#e8e0cb', { faces: { s: mark, e: mark, n: mark, w: mark }, top: '#efe8d6' });
  }
}

// A galvanized water trough.
export function trough(m: FarmModel, x: number, y: number, alongX: boolean): void {
  const w = alongX ? 0.26 : 0.08, d = alongX ? 0.08 : 0.26;
  m.box(x, y, 0, w, d, 0.055, '#8f979e');
  m.add(x + 0.01, y + 0.01, 0.05, x + w - 0.01, y + d - 0.01, 0.052, (p) => p.flat(x + 0.012, y + 0.012, 0.05, w - 0.024, d - 0.024, p.col('#6cb6cc')));
}

// A pond with a muddy rim and a few reeds.
export function pond(m: FarmModel, cx: number, cy: number, r: number, seed: number): void {
  m.add(cx - r, cy - r, -0.005, cx + r, cy + r, 0.001, (p) => {
    p.disc(cx, cy, 0.0045, r, p.col('#7f9a5a'));
    p.disc(cx, cy, 0.005, r * 0.86, p.col('#5fa9c4'));
    p.disc(cx - r * 0.2, cy - r * 0.15, 0.0055, r * 0.4, p.rgba('#ffffff', p.night ? 0.06 : 0.2));
  });
  const rnd = mulberry32(seed);
  for (let k = 0; k < 5; k++) {
    const a = rnd() * Math.PI * 2, rx = cx + Math.cos(a) * r * 0.9, ry = cy + Math.sin(a) * r * 0.9;
    m.add(rx - 0.02, ry - 0.02, 0, rx + 0.02, ry + 0.02, 0.09, (p) => {
      const w = Math.max(1, p.B * 0.008);
      for (let j = -1; j <= 1; j++) p.line(rx + j * 0.012, ry, 0, rx + j * 0.02, ry - 0.01, 0.06 + 0.02 * (j & 1), p.col('#5c7d3a'), w);
    });
  }
}

// A wind pump: a lattice tower with a bladed wheel and a tail vane.
export function windPump(m: FarmModel, x: number, y: number, h: number, shadows: ShadowBox[]): void {
  const base = 0.08;
  m.add(x - base, y - base, 0, x + base, y + base, h + 0.16, (p) => {
    const lw = Math.max(1, p.B * 0.011), c = p.col('#8a8f94');
    const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const at = (k: number, z: number): [number, number] => {
      const s = base * (1 - z / h * 0.8);
      return [x + corners[k][0] * s, y + corners[k][1] * s];
    };
    for (let k = 0; k < 4; k++) {
      const [x0, y0] = at(k, 0), [x1, y1] = at(k, h);
      p.line(x0, y0, 0, x1, y1, h, c, lw);
    }
    for (const z of [h * 0.3, h * 0.6, h * 0.85]) {
      for (let k = 0; k < 4; k++) {
        const [x0, y0] = at(k, z), [x1, y1] = at((k + 1) & 3, z);
        p.line(x0, y0, z, x1, y1, z, c, lw * 0.7);
      }
    }
    // Wheel: blades in a vertical plane facing world -y, and a tail vane behind it.
    const R = 0.15, zc = h + 0.04, blades = 12;
    for (let k = 0; k < blades; k++) {
      const a0 = (k / blades) * Math.PI * 2, a1 = a0 + Math.PI / blades * 0.8;
      const pts = [x, y - 0.02, zc,
        x + Math.cos(a0) * R, y - 0.02, zc + Math.sin(a0) * R,
        x + Math.cos(a1) * R, y - 0.02, zc + Math.sin(a1) * R];
      p.poly(pts, p.col(k % 2 ? '#d9dcdf' : '#b9bec3'));
    }
    p.line(x, y - 0.02, zc, x, y + 0.2, zc, c, lw);
    p.poly([x, y + 0.12, zc + 0.01, x, y + 0.24, zc + 0.07, x, y + 0.24, zc - 0.05, x, y + 0.12, zc - 0.01], p.col('#c84a3c'));
  });
  shadows.push([x - 0.03, y - 0.03, 0.06, 0.06, h]);
}

// A yard light on a pole, lit when the farm is staffed at night.
export function yardLight(m: FarmModel, x: number, y: number): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.5, (p) => {
    p.line(x, y, 0, x, y, 0.46, p.col('#3b3f45'), Math.max(1, p.B / 90));
    const on = p.night && p.lights;
    if (on) p.disc(x, y, 0.004, 0.22, 'rgba(255,220,150,0.18)');
    p.disc(x, y, 0.46, 0.028, on ? p.lit('#fff1c2') : p.col('#e9e6dc'));
  });
}

// Pasture clutter that is cheap to repeat: dandelion and clover dots, seeded per farm.
export function flowerDots(size: number, inset: number, count: number, seed: number): [number, number, number, string][] {
  const out: [number, number, number, string][] = [];
  for (let k = 0; k < count; k++) {
    const x = inset + 0.08 + hash01(k, 1, seed) * (size - 2 * inset - 0.16);
    const y = inset + 0.08 + hash01(k, 2, seed) * (size - 2 * inset - 0.16);
    out.push([x, y, 0.012 + hash01(k, 3, seed) * 0.008, hash01(k, 4, seed) < 0.6 ? '#f2e9a0' : '#f3f1ea']);
  }
  return out;
}
