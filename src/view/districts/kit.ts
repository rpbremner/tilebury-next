/* Shared pieces for the district art (industry, parks, services and Public Art): the model the
   art is built in, the lot's ground with its own shadows and night light pools, people, lamps
   and floodlights, benches, umbrellas, trees, fences, vehicles, water, steam and sparks, and
   helpers for walls (blocks with windows and doors, roll-up doors, shapes painted flat on a wall).

   Everything is painted through SpritePainter (sprites.js) in the lot's own coordinates: x and y
   from 0 to the lot's size, z in world height units, the front (+y) facing south at facing 0, as
   the Houses and farms are. Parts sort by their boxes (farms/model.ts orderParts), so the pieces
   here keep their boxes apart: a part that stands on another starts at that part's top.

   Night: `p.night` is true in both night sprites and `p.lights` only in the lit one, which the
   scene uses for staffed buildings. Interior and work lights use `p.lights` (staff); park lamps
   and art lights use `p.night` alone, so they glow over unstaffed lots too.

   Nothing here reads a name from sprites.js at the top level: sprites.js may import this art. */
import { convexHull, hash01, hashInt } from '../../core/util.js';
import { SHADOW_DX, SHADOW_DY } from '../building-geometry.ts';
import { runPiece } from '../farms/farm-parts.ts';
import { FarmModel, type Painter } from '../farms/model.ts';
import { FACE_LEFT, FACE_RIGHT } from '../sprites.js';

export type { Painter };
export type Side = 'n' | 'e' | 's' | 'w';
export type Face = (p: Painter, side: Side) => void;
// [x, y, w, d, h]: a box standing on the ground, in the lot's coordinates.
export type MassBox = [number, number, number, number, number];

export const SIDES: readonly Side[] = ['n', 'e', 's', 'w'];
export function allSides(f: Face): Record<Side, Face> { return { n: f, e: f, s: f, w: f }; }
export function ctx(p: Painter): CanvasRenderingContext2D { return p.g as CanvasRenderingContext2D; }

// Plane and extent of one side of a box: [plane, lo, hi] (sideSpan in sprites.js).
export function span(side: Side, x: number, y: number, w: number, d: number): [number, number, number] {
  if (side === 'n') return [y, x, x + w];
  if (side === 's') return [y + d, x, x + w];
  if (side === 'e') return [x + w, y, y + d];
  return [x, y, y + d];
}

// A point on a wall: `u` along it, in the plane of side `side`.
export function onWall(side: Side, plane: number, u: number): [number, number] {
  return side === 'n' || side === 's' ? [u, plane] : [plane, u];
}

// ---- Palette ------------------------------------------------------------------------------

export const C = {
  concrete: '#cfcac0', pad: '#c9c3b7', asphalt: '#6b7179', gravel: '#b9b1a1', dirt: '#b3a184',
  lawn: '#86d070', lawnEdge: '#7cc768', path: '#e6d8b4', paving: '#ddd4c3', stone: '#e9e2d0',
  water: '#5bb4cf', pool: '#5fd0e3', steel: '#8d959e', steelDark: '#4a5058', roof: '#7d8591',
  white: '#f4f1ea', glass: '#7d9fb8', red: '#d64545', yellow: '#e8c547', orange: '#e8833a',
  brick: '#a8553e', wood: '#8a5d3b', post: '#3b3f45', line: '#f2f1ec',
} as const;

// Shirts for people, picked by a seed.
export const CLOTHES = ['#d64545', '#3f7fd6', '#f4c542', '#4aa36c', '#f0f0ec', '#8c5bb8', '#e8833a', '#2f8f8f', '#e98ad0', '#5d6168'] as const;
const SKINS = ['#f1c9a5', '#e0ac82', '#c68a5e', '#8d5a3b', '#f6d7bd', '#a86f4c'] as const;
const LEGS = ['#2f3d55', '#3a3a3f', '#7d6b4f', '#4a5568', '#5f86bf'] as const;
const HAIR = ['#6b4423', '#2b2018', '#d9b96b', '#9a9a9a', '#a0522d'] as const;
const WINDOW_LIGHTS = ['#ffd77a', '#ffe7a3', '#ffc65c', '#fff0c2'] as const;
const SALT: Readonly<Record<Side, number>> = { n: 5, e: 23, s: 11, w: 17 };

// ---- The model ----------------------------------------------------------------------------

// A district building's parts, plus what the art knows about its shape: `mass` (picking, the
// selection outline and the town's shadows), `shadows` and `soft` (shadows painted on the lot's
// own ground by day, which covers the town's under it) and `pools` (light on the ground at night).
export class DistrictModel extends FarmModel {
  readonly size: number;
  readonly mass: MassBox[] = [];
  readonly shadows: MassBox[] = [];
  readonly soft: [number, number, number, number][] = [];
  readonly pools: [number, number, number, number, boolean][] = [];
  // The trees the art planted (tree()): x, y, and the indices of the tree's part and soft shadow.
  readonly trees: number[] = [];

  constructor(size: number) {
    super();
    this.size = size;
  }

  // A box that is part of the building's mass: it casts a shadow and can be clicked.
  solid(x: number, y: number, z: number, w: number, d: number, h: number, hex: string, opt?: object): void {
    this.box(x, y, z, w, d, h, hex, opt);
    this.mark(x, y, w, d, z + h);
  }

  mark(x: number, y: number, w: number, d: number, h: number): void {
    this.mass.push([x, y, w, d, h]);
    this.shadows.push([x, y, w, d, h]);
  }

  shade(x: number, y: number, w: number, d: number, h: number): void { this.shadows.push([x, y, w, d, h]); }
  softShadow(x: number, y: number, r: number, h: number): void { this.soft.push([x, y, r, h]); }
  // A warm pool of light on the ground at night: always, or only when the building is staffed.
  pool(x: number, y: number, r: number, alpha = 0.18, staff = false): void { this.pools.push([x, y, r, alpha, staff]); }
}

// Whether lights that need staff are on: at night in the lit sprite.
export function staffLit(p: Painter): boolean { return !!p.night && !!p.lights; }

// ---- Ground -------------------------------------------------------------------------------

// The lot's ground: a base color, `detail` (paving, lines, paths), then by day the shadows of what
// stands on it and at night its light pools, both clipped to the lot. It goes under every part.
export function lot(m: DistrictModel, base: string, detail?: (p: Painter) => void, inset = 0.03): void {
  const s = m.size, i = inset, w = s - 2 * i;
  m.add(i, i, -0.01, s - i, s - i, 0, (p) => {
    p.flat(i, i, 0.003, w, w, p.col(base));
    if (detail) detail(p);
    const pools = p.night ? m.pools.filter((q) => !q[4] || p.lights) : [];
    if (p.night && !pools.length) return;
    const g = ctx(p);
    g.save();
    g.beginPath();
    g.moveTo(p.X(i, i), p.Y(i, i, 0));
    g.lineTo(p.X(s - i, i), p.Y(s - i, i, 0));
    g.lineTo(p.X(s - i, s - i), p.Y(s - i, s - i, 0));
    g.lineTo(p.X(i, s - i), p.Y(i, s - i, 0));
    g.closePath();
    g.clip();
    if (p.night) {
      // Warm light on the ground, round in the world and so flattened on screen.
      for (const [x, y, r, a] of pools) {
        const X = p.X(x, y), Y = p.Y(x, y, 0.008), R = r * p.S;
        g.save();
        g.translate(X, Y);
        g.scale(1, 0.5);
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
        grad.addColorStop(0, `rgba(255,212,140,${a})`);
        grad.addColorStop(1, 'rgba(255,212,140,0)');
        g.fillStyle = grad;
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    } else {
      for (const [x, y, r, h] of m.soft) {
        p.vdisc(p.A(x, y) + SHADOW_DX * h * 0.55, p.Bv(x, y) + SHADOW_DY * h * 0.55, 0.0075, r, 'rgba(20,35,25,0.2)');
      }
      for (const [x, y, bw, bd, h] of m.shadows) boxShadow(p, x, y, bw, bd, h);
    }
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
  const v: number[] = [];
  for (const [a, b] of hull) v.push(a, b, 0.0085);
  p.vpoly(v, 'rgba(22,34,48,0.2)');
}

// A flat polygon on the ground at height z: [x, y, ...] in lot coordinates.
export function groundPoly(p: Painter, pts: readonly number[], z: number, fill: string): void {
  const v: number[] = [];
  for (let k = 0; k < pts.length; k += 2) v.push(pts[k], pts[k + 1], z);
  p.poly(v, fill);
}

// A path of width `w` along a polyline [x, y, ...], flat on the ground.
export function trail(p: Painter, pts: readonly number[], w: number, z: number, fill: string): void {
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const x0 = pts[k], y0 = pts[k + 1], x1 = pts[k + 2], y1 = pts[k + 3];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len * w / 2, ny = (x1 - x0) / len * w / 2;
    groundPoly(p, [x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny], z, fill);
    p.disc(x1, y1, z, w / 2, fill);
  }
  if (pts.length >= 2) p.disc(pts[0], pts[1], z, w / 2, fill);
}

// Painted lines on the ground: [x0, y0, x1, y1, ...] segment pairs.
export function lines(p: Painter, segs: readonly number[], z: number, hex: string, width = 0.012): void {
  const lw = Math.max(0.6, width * p.S);
  for (let k = 0; k + 3 < segs.length; k += 4) p.line(segs[k], segs[k + 1], z, segs[k + 2], segs[k + 3], z, p.col(hex), lw);
}

// ---- Walls ---------------------------------------------------------------------------------

// The fill of one window pane: lit for a seeded share of windows at night when staffed.
export function pane(p: Painter, side: Side, i: number, share: number, glass: string = C.glass, light?: string): string {
  const h = hash01(i * 13 + SALT[side], 3, p.seed);
  if (p.night) {
    if (!(p.lights && h < share)) return p.col(glass, 0.5);
    return light ? p.lit(light) : WINDOW_LIGHTS[hashInt(i + SALT[side], 1, p.seed) & 3];
  }
  return p.col(glass, p.shadeOf(side) * (0.92 + h * 0.2));
}

// A polygon flat on a wall, [u, z, ...] along the wall and up, just proud of it.
export function wallShape(p: Painter, side: Side, plane: number, pts: readonly number[], fill: string): void {
  const v: number[] = [];
  const out = 0.002 * (side === 's' || side === 'e' ? 1 : -1);
  for (let k = 0; k < pts.length; k += 2) {
    const [x, y] = onWall(side, plane + out, pts[k]);
    v.push(x, y, pts[k + 1]);
  }
  p.poly(v, fill);
}

export function wallDisc(p: Painter, side: Side, plane: number, u: number, z: number, r: number, fill: string, n = 14): void {
  const pts: number[] = [];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; pts.push(u + Math.cos(a) * r, z + Math.sin(a) * r); }
  wallShape(p, side, plane, pts, fill);
}

// A heart on a wall, centered at (u, z), about `r` across each lobe.
export function wallHeart(p: Painter, side: Side, plane: number, u: number, z: number, r: number, fill: string): void {
  const pts: number[] = [];
  for (let k = 0; k < 24; k++) {
    const t = k / 24 * Math.PI * 2, sx = Math.pow(Math.sin(t), 3);
    const sz = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
    pts.push(u + sx * r, z + sz * r);
  }
  wallShape(p, side, plane, pts, fill);
}

export interface Door { side: Side; u: number; half: number; h: number; hex: string; glass?: boolean }
export interface Windows {
  z0: number; z1: number; rows?: number; every?: number; fx?: number; fz?: number; glass?: string; lit?: number;
  light?: string; sides?: readonly Side[]; inset?: number;
}
export interface BlockOpts {
  top?: string;
  windows?: Windows | readonly Windows[];
  bands?: readonly (readonly [number, number, string])[];   // z0, z1, color on every side
  doors?: readonly Door[];
  faces?: Partial<Record<Side, Face>>;                       // after the standard decoration
}

// One group of window rows on one side of a box.
function windowRow(p: Painter, side: Side, plane: number, lo: number, hi: number, w: Windows, k: number): void {
  const inset = w.inset ?? 0.05, len = hi - lo - 2 * inset;
  if (len <= 0.04) return;
  const cols = Math.max(1, Math.round(len / (w.every ?? 0.14))), rows = w.rows ?? 1;
  const cw = len / cols, rh = (w.z1 - w.z0) / rows, fx = w.fx ?? 0.58, fz = w.fz ?? 0.62;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const m0 = lo + inset + c * cw + cw * (1 - fx) / 2, n0 = w.z0 + r * rh + rh * (1 - fz) * 0.45;
      p.wall(side, plane, m0, m0 + cw * fx, n0, n0 + rh * fz, pane(p, side, k * 97 + r * 31 + c, w.lit ?? 0.7, w.glass, w.light));
    }
  }
}

// The faces of a box with windows, bands and doors, drawn on whichever sides face the camera.
export function decorate(x: number, y: number, w: number, d: number, o: BlockOpts): Record<Side, Face> {
  const wins = (o.windows ? (Array.isArray(o.windows) ? o.windows : [o.windows]) : []) as readonly Windows[];
  return allSides((p, side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    for (const [z0, z1, hex] of o.bands ?? []) p.wall(side, plane, lo, hi, z0, z1, p.col(hex, shade));
    wins.forEach((win, k) => { if (!win.sides || win.sides.includes(side)) windowRow(p, side, plane, lo, hi, win, k); });
    for (const dr of o.doors ?? []) {
      if (dr.side !== side) continue;
      p.wall(side, plane, dr.u - dr.half, dr.u + dr.half, 0, dr.h, dr.glass
        ? (staffLit(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', shade * 1.05))
        : p.col(dr.hex, shade * 0.92));
      if (dr.glass && p.B >= 40) {
        const [x0, y0] = onWall(side, plane, dr.u);
        p.line(x0, y0, 0, x0, y0, dr.h, p.col(dr.hex, shade), Math.max(0.6, p.B * 0.006));
      }
    }
    o.faces?.[side]?.(p, side);
  });
}

// A box with decorated faces; part of the building's mass unless `mass` is false.
export function block(m: DistrictModel, x: number, y: number, z: number, w: number, d: number, h: number, wall: string, o: BlockOpts = {}, mass = true): void {
  const opt = { faces: decorate(x, y, w, d, o), top: o.top };
  if (mass) m.solid(x, y, z, w, d, h, wall, opt);
  else m.box(x, y, z, w, d, h, wall, opt);
}

// A roll-up door, open `open` of the way (0 shut, 1 up): dark inside by day, lit at night when
// staffed. `inside` paints what shows through the opening.
export function rollDoor(p: Painter, side: Side, plane: number, u: number, half: number, z0: number, z1: number, open: number,
  glow = '#ffcf7a', inside?: (zTop: number) => void): void {
  const shade = p.shadeOf(side), zo = z0 + (z1 - z0) * open;
  p.wall(side, plane, u - half - 0.016, u + half + 0.016, z0, z1 + 0.02, p.col('#d9d5cc', shade));
  p.wall(side, plane, u - half, u + half, z0, z1, p.col('#9aa1a8', shade));
  if (open > 0) {
    p.wall(side, plane, u - half, u + half, z0, zo, staffLit(p) ? p.lit(glow) : p.col('#38332e', shade));
    if (inside) inside(zo);
  }
  if (p.B >= 48) {
    const [x0, y0] = onWall(side, plane, u - half), [x1, y1] = onWall(side, plane, u + half);
    for (let z = zo + 0.03; z < z1 - 0.005; z += 0.03) p.line(x0, y0, z, x1, y1, z, p.rgba('#5f666d', 0.55), Math.max(0.5, p.B * 0.004));
  }
}

// ---- Roofs ---------------------------------------------------------------------------------

// A sawtooth roof over a box, its teeth rising toward +y and glazed on their vertical +y faces
// (sprites.js drawSawTooth), the glazing lit at night when staffed.
export function sawtooth(m: DistrictModel, x: number, y: number, w: number, d: number, h: number, teeth: number, th: number,
  roof: string, wall: string, glaze = '#9fc4d8'): void {
  const td = d / teeth;
  for (let k = 0; k < teeth; k++) {
    const ya = y + k * td, yb = ya + td;
    m.add(x, ya, h, x + w, yb, h + th, (p) => {
      p.poly([x, ya, h, x + w, ya, h, x + w, yb, h + th, x, yb, h + th], p.col(roof, 0.95));
      if (p.visible('e')) p.poly([x + w, ya, h, x + w, yb, h, x + w, yb, h + th], p.col(wall, p.shadeOf('e')));
      if (p.visible('w')) p.poly([x, ya, h, x, yb, h, x, yb, h + th], p.col(wall, p.shadeOf('w')));
      if (p.visible('s')) p.wall('s', yb, x, x + w, h, h + th, staffLit(p) ? p.lit('#ffd98a') : p.col(glaze, p.shadeOf('s')));
    });
  }
  m.mark(x, y, w, d, h + th);
}

// A flat roof's deck, inset on a box's top.
export function roofDeck(m: DistrictModel, x: number, y: number, w: number, d: number, z: number, hex: string, inset = 0.04): void {
  m.add(x + inset, y + inset, z, x + w - inset, y + d - inset, z, (p) => p.flat(x + inset, y + inset, z + 0.001, w - 2 * inset, d - 2 * inset, p.col(hex, 0.9)));
}

// ---- People ----------------------------------------------------------------------------------

export interface FigureOpts { h?: number; shirt?: string; legs?: string; seat?: boolean; hat?: string; swim?: boolean }

// A person standing (or sitting) at (x, y, z), upright from every side, with a seeded shirt, skin
// and hair. About 0.2 world units tall, a few pixels at normal zoom: a crowd reads as colored dots.
export function figure(p: Painter, x: number, y: number, z: number, k: number, o: FigureOpts = {}): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = (o.h ?? 0.2) * p.zk;
  const shirt = o.shirt ?? CLOTHES[hashInt(k, 7, 3) % CLOTHES.length], skin = SKINS[hashInt(k, 3, 5) % SKINS.length];
  if (o.swim) {
    // A swimmer: a head above the water in a colored cap, and a little white water.
    g.fillStyle = p.rgba('#ffffff', p.night ? 0.25 : 0.6);
    g.beginPath(); g.ellipse(X, Y, H * 0.28, H * 0.1, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = p.col(skin);
    g.beginPath(); g.arc(X, Y - H * 0.08, H * 0.13, 0, Math.PI * 2); g.fill();
    g.fillStyle = p.col(shirt);
    g.beginPath(); g.arc(X, Y - H * 0.11, H * 0.13, Math.PI, Math.PI * 2); g.fill();
    return;
  }
  if (!p.night) {
    g.fillStyle = 'rgba(18,28,39,0.22)';
    g.beginPath(); g.ellipse(X + H * 0.12, Y, H * 0.2, H * 0.08, 0, 0, Math.PI * 2); g.fill();
  }
  const legH = o.seat ? H * 0.12 : H * 0.42, bodyH = H * 0.36, w = H * 0.15;
  g.fillStyle = p.col(o.legs ?? LEGS[hashInt(k, 11, 7) % LEGS.length]);
  g.fillRect(X - w * 0.75, Y - legH, w * 1.5, legH);
  g.fillStyle = p.col(shirt);
  g.fillRect(X - w, Y - legH - bodyH, w * 2, bodyH);
  g.fillStyle = p.col(skin);
  g.beginPath(); g.arc(X, Y - legH - bodyH - H * 0.11, H * 0.12, 0, Math.PI * 2); g.fill();
  g.fillStyle = p.col(o.hat ?? HAIR[hashInt(k, 13, 9) % HAIR.length]);
  g.beginPath(); g.arc(X, Y - legH - bodyH - H * 0.14, H * 0.12, Math.PI, Math.PI * 2); g.fill();
}

// People as parts: [x, y, seed] each, standing on height z.
export function people(m: DistrictModel, spots: readonly (readonly [number, number, number])[], z = 0, o: FigureOpts = {}): void {
  const h = o.h ?? 0.2;
  for (const [x, y, k] of spots) m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + h, (p) => figure(p, x, y, z, k, o));
}

// Seeded spots in a rectangle, kept `gap` apart: [x, y, seed].
export function scatter(x: number, y: number, w: number, d: number, n: number, seed: number, gap = 0.07): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let k = 0; out.length < n && k < n * 30; k++) {
    const px = x + hash01(k, 1, seed) * w, py = y + hash01(k, 2, seed) * d;
    if (out.some(([qx, qy]) => Math.abs(qx - px) < gap && Math.abs(qy - py) < gap)) continue;
    out.push([px, py, hashInt(k, 3, seed) & 255]);
  }
  return out;
}

// The spots clear of every part already in the model above the ground, by `pad`: people never
// stand inside a bench, a planter or a lamp post, so their boxes never overlap.
export function clearOf(m: DistrictModel, spots: readonly (readonly [number, number, number])[], pad = 0.03, z = 0): [number, number, number][] {
  return spots.filter(([x, y]) => m.parts.every((q) => q.z1 <= z + 1e-6 || q.z0 >= z + 0.2 || x < q.x0 - pad || x > q.x1 + pad || y < q.y0 - pad || y > q.y1 + pad))
    .map(([x, y, k]) => [x, y, k]);
}

// ---- Lights ----------------------------------------------------------------------------------

function rgba(hex: string, a: number): string {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

// A soft round glow in screen space for lamps, signs and kilns at night: `hex` at `alpha` in the
// middle, fading to nothing at radius r (world units).
export function glowAt(p: Painter, x: number, y: number, z: number, r: number, hex = '#ffe2a0', alpha = 0.35): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S;
  const grad = g.createRadialGradient(X, Y, 0, X, Y, R);
  grad.addColorStop(0, rgba(hex, alpha));
  grad.addColorStop(0.45, rgba(hex, alpha * 0.45));
  grad.addColorStop(1, rgba(hex, 0));
  g.fillStyle = grad;
  g.beginPath(); g.arc(X, Y, R, 0, Math.PI * 2); g.fill();
}

// A lamp post with a globe: lit at night (with `staff`, only when staffed).
export function lampPost(m: DistrictModel, x: number, y: number, h = 0.36, staff = false, color = '#fff1b8'): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, h + 0.04, (p) => {
    const on = p.night && (!staff || p.lights);
    p.line(x, y, 0, x, y, h, p.col(C.post), Math.max(1, p.B / 90));
    if (on) glowAt(p, x, y, h, 0.09, '#ffe2a0', 0.4);
    p.disc(x, y, h, 0.026, on ? p.lit(color) : p.col('#ece8dc'));
  });
  m.pool(x, y, 0.22, 0.3, staff);
}

// A floodlight mast: a pole with a bank of lamps, lit at night when `on` (and staffed, with `staff`).
export function floodMast(m: DistrictModel, x: number, y: number, h: number, on: boolean, staff = false, alongX = true): void {
  const bw = alongX ? 0.16 : 0.05, bd = alongX ? 0.05 : 0.16;
  m.add(x - 0.08, y - 0.08, 0, x + 0.08, y + 0.08, h + 0.07, (p) => {
    const lit = on && p.night && (!staff || p.lights);
    p.line(x, y, 0, x, y, h, p.col('#7a8088'), Math.max(1, p.B / 80));
    p.box(x - 0.025, y - 0.025, 0, 0.05, 0.05, 0.04, '#9a9a92');
    if (lit) glowAt(p, x, y, h + 0.03, 0.2, '#fff6d2', 0.45);
    p.box(x - bw / 2, y - bd / 2, h, bw, bd, 0.06, lit ? '#fff6d0' : '#5a5f66', { glow: lit });
  });
  if (on) m.pool(x, y, 0.4, 0.26, staff);
  m.shade(x - 0.02, y - 0.02, 0.04, 0.04, h);
}

// String lights in sagging spans between points [x, y, z, ...]: warm bulbs, lit at night.
export function stringLights(p: Painter, pts: readonly number[], staff: boolean, colors: readonly string[] = ['#ffd36b', '#fff3c9', '#ffb84d']): void {
  const on = p.night && (!staff || p.lights), g = ctx(p);
  const r = Math.max(0.011 * p.S, 0.8);
  for (let k = 0; k + 5 < pts.length; k += 3) {
    const x0 = pts[k], y0 = pts[k + 1], z0 = pts[k + 2], x1 = pts[k + 3], y1 = pts[k + 4], z1 = pts[k + 5];
    const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.07));
    const z = (t: number) => z0 + (z1 - z0) * t - 0.05 * 4 * t * (1 - t);
    const wire: number[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n; wire.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z(t)); }
    p.strokePoly(wire, p.rgba('#3d3a35', p.night ? 0.9 : 0.6), Math.max(0.5, p.B * 0.004), false);
    for (let i = 1; i < n; i++) {
      const t = i / n, X = p.X(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t), Y = p.Y(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z(t) - 0.01);
      if (on) { g.fillStyle = 'rgba(255,222,160,0.28)'; g.beginPath(); g.arc(X, Y, r * 2.6, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = on ? p.lit(colors[(i + k) % colors.length]) : p.col('#eee6cf', 0.9);
      g.beginPath(); g.arc(X, Y, r, 0, Math.PI * 2); g.fill();
    }
  }
}

// ---- Street furniture ----------------------------------------------------------------------

export function bench(m: DistrictModel, x: number, y: number, alongX: boolean, hex: string = C.wood): void {
  const w = alongX ? 0.16 : 0.05, d = alongX ? 0.05 : 0.16;
  m.add(x - w / 2, y - d / 2, 0, x + w / 2, y + d / 2, 0.1, (p) => {
    const bx = x - w / 2, by = y - d / 2;
    if (alongX) {
      p.box(bx, by, 0.05, w, 0.012, 0.05, hex);
      p.box(bx, by + 0.005, 0.03, w, 0.045, 0.02, hex);
    } else {
      p.box(bx, by, 0.05, 0.012, d, 0.05, hex);
      p.box(bx + 0.005, by, 0.03, 0.045, d, 0.02, hex);
    }
  });
}

// A patio umbrella with an eight-sided striped canopy, open or furled, over a small round table.
export function umbrella(m: DistrictModel, x: number, y: number, r: number, hex: string, open = true, table = true, z0 = 0): void {
  const top = z0 + 0.3;
  m.add(x - r, y - r, z0, x + r, y + r, top + 0.02, (p) => {
    if (table) {
      p.line(x, y, z0, x, y, z0 + 0.07, p.col(C.post), Math.max(1, p.B * 0.008));
      p.disc(x, y, z0 + 0.075, 0.05, p.col('#f1efe8'));
    }
    p.line(x, y, z0 + 0.07, x, y, top, p.col('#6b6258'), Math.max(1, p.B * 0.008));
    if (!open) {
      p.poly([x - 0.015, y, z0 + 0.14, x + 0.015, y, z0 + 0.14, x, y, top], p.col(hex, 0.85));
      return;
    }
    const rim = top - 0.07, n = 8, order: [number, number, number][] = [];
    for (let k = 0; k < n; k++) {
      const am = ((k + 0.5) / n) * Math.PI * 2, ex = x + Math.cos(am) * r, ey = y + Math.sin(am) * r;
      const da = p.A(ex, ey) - p.A(x, y), db = p.Bv(ex, ey) - p.Bv(x, y);
      order.push([k, da + db, (db - da) / (Math.abs(da) + Math.abs(db) || 1)]);
    }
    order.sort((a, b) => a[1] - b[1]);
    for (const [k, , lean] of order) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
      p.poly([x, y, top, x + Math.cos(a0) * r, y + Math.sin(a0) * r, rim, x + Math.cos(a1) * r, y + Math.sin(a1) * r, rim],
        p.col(k % 2 ? '#f7f3ea' : hex, 0.88 + 0.12 * lean));
    }
  });
  m.softShadow(x, y, r * 0.8, 0.3);
}

// A tree from the town's own painter, sorted by a box round its trunk as tall as a pine's top.
export function tree(m: DistrictModel, x: number, y: number, kind: number, s: number, salt: number, z0 = 0): void {
  const r = 0.05;
  m.trees.push(x, y, m.parts.length, m.soft.length);
  m.add(x - r, y - r, z0, x + r, y + r, z0 + 0.78 * s, (p) => p.tree(x, y, kind, s, salt, z0));
  m.softShadow(x, y, (kind === 0 ? 0.13 : 0.16) * s, 0.75 * s);
}

// A rounded shrub, optionally flowering.
export function shrub(m: DistrictModel, x: number, y: number, r: number, hex = '#4c9645', flower?: string, z0 = 0): void {
  m.add(x - r, y - r, z0, x + r, y + r, z0 + r * 1.5, (p) => {
    p.blob(x, y, z0 + r * 0.65, r, hex);
    if (flower && p.B >= 40) {
      p.disc(x - r * 0.3, y + r * 0.2, z0 + r * 1.05, r * 0.24, p.col(flower, 1.05));
      p.disc(x + r * 0.28, y - r * 0.15, z0 + r * 1.1, r * 0.22, p.col(flower));
    }
  });
}

// A trimmed hedge with a lighter top.
export function hedge(m: DistrictModel, x: number, y: number, w: number, d: number, h = 0.09, hex = '#4c8f44'): void {
  m.box(x, y, 0, w, d, h, hex, { top: '#5da652' });
}

// A flagpole with a flag of horizontal stripes flying toward +x.
export function flagpole(m: DistrictModel, x: number, y: number, h: number, colors: readonly string[]): void {
  m.add(x - 0.02, y - 0.02, 0, x + 0.2, y + 0.02, h + 0.02, (p) => {
    p.line(x, y, 0, x, y, h, p.col('#c9ccd0'), Math.max(1, p.B / 100));
    const fh = 0.1, fw = 0.17, n = colors.length;
    for (let k = 0; k < n; k++) {
      const z1 = h - k * fh / n, z0 = z1 - fh / n;
      p.poly([x, y, z1, x + fw, y, z1 - 0.012, x + fw, y, z0 - 0.012, x, y, z0], p.col(colors[k]));
    }
  });
}

// ---- Fences ----------------------------------------------------------------------------------

export interface FenceOpts {
  x0: number; y0: number; x1: number; y1: number;
  h?: number;
  gate?: { side: Side; at: number; width: number };
  open?: readonly Side[];                       // sides with no fence
  kind?: 'chain' | 'panel';                     // chain link, or solid sheet panels
  colors?: readonly string[];                   // panel colors, in turn
}

// A fence round a rectangle in short pieces (farm-parts.ts runPiece), so whatever stands inside
// and outside sorts against it. Chain link shows the yard through it; panels hide it.
export function fence(m: DistrictModel, o: FenceOpts): void {
  const h = o.h ?? 0.16, kind = o.kind ?? 'chain', colors = o.colors ?? ['#9aa1a6', '#8c5f45', '#a6aeb4', '#7b8a98'];
  const sides: [Side, number, number, number, number][] = [
    ['n', o.x0, o.y0, o.x1, o.y0], ['e', o.x1, o.y0, o.x1, o.y1], ['s', o.x1, o.y1, o.x0, o.y1], ['w', o.x0, o.y1, o.x0, o.y0],
  ];
  let piece = 0;
  for (const [side, ax, ay, bx, by] of sides) {
    if (o.open?.includes(side)) continue;
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 0.25));
    const gate = o.gate && o.gate.side === side ? o.gate : null;
    const keep: [number, number] | undefined = gate ? [gate.at - gate.width / 2 - 0.02, gate.at + gate.width / 2 + 0.02] : undefined;
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, id = piece++;
      const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
      const along0 = side === 'n' || side === 's' ? x0 : y0, along1 = side === 'n' || side === 's' ? x1 : y1;
      const lo = Math.min(along0, along1), hi = Math.max(along0, along1);
      if (gate && hi > gate.at - gate.width / 2 + 1e-6 && lo < gate.at + gate.width / 2 - 1e-6) continue;
      runPiece(m, x0, y0, x1, y1, h, k === 0, k === n - 1, 0.02, (p) => {
        const lw = Math.max(1, p.B * 0.009);
        if (kind === 'panel') {
          const hex = colors[hashInt(id, 5, 17) % colors.length];
          const shade = Math.abs(x1 - x0) > Math.abs(y1 - y0) ? FACE_LEFT : FACE_RIGHT;
          p.poly([x0, y0, 0, x1, y1, 0, x1, y1, h - 0.01 * (id % 3), x0, y0, h - 0.01 * ((id + 1) % 3)], p.col(hex, shade));
          if (p.B >= 56) {
            for (let q = 1; q < 6; q++) {
              const t = q / 6, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
              p.line(px, py, 0.005, px, py, h - 0.015, p.rgba('#2f3237', 0.25), Math.max(0.5, p.B * 0.004));
            }
          }
        } else {
          p.poly([x0, y0, 0, x1, y1, 0, x1, y1, h, x0, y0, h], p.rgba('#8d959e', p.night ? 0.3 : 0.28));
          p.line(x0, y0, h, x1, y1, h, p.col('#9aa1a8'), lw);
        }
        p.line(x0, y0, 0, x0, y0, h + 0.01, p.col(kind === 'panel' ? '#5d6168' : '#9aa1a8'), lw * 1.2);
      }, keep);
    }
  }
}

// ---- Vehicles --------------------------------------------------------------------------------

export interface VehicleLook {
  L: number; W: number; H: number; body: string;
  roof?: string;
  band?: readonly [number, number];        // side windows from z0 to z1 (a bus)
  stripe?: readonly [number, number, string];
  cab?: { L: number; H: number; body?: string };   // a separate cab at the front (a truck)
  bar?: readonly string[];                 // light bar colors on the roof
  flash?: boolean;                         // the light bar flashing
  sign?: string;                           // a lit destination sign over the windshield
}

const HEADING: readonly [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const SIDE_OF: readonly Side[] = ['n', 'e', 's', 'w'];

// A vehicle centered at (cx, cy), its front toward direction `dir` (0 north, 1 east, 2 south,
// 3 west). Headlights and tail lights show at night; a light bar flashes when asked.
export function vehicle(m: DistrictModel, cx: number, cy: number, dir: number, v: VehicleLook, mass = false): void {
  const [fx, fy] = HEADING[dir & 3], alongX = fx !== 0, cab = v.cab, ahead = fx + fy > 0;
  const z0 = 0.03, gap = cab ? 0.014 : 0, bodyL = cab ? v.L - cab.L - gap : v.L;
  // [u0, u1] along the vehicle from its back end, as a box in the lot.
  const rect = (u0: number, u1: number): [number, number, number, number] => {
    const a = u0 - v.L / 2, b = u1 - v.L / 2, lo = ahead ? a : -b, hi = ahead ? b : -a;
    return alongX ? [cx + lo, cy - v.W / 2, hi - lo, v.W] : [cx - v.W / 2, cy + lo, v.W, hi - lo];
  };
  const front = SIDE_OF[dir & 3], back = SIDE_OF[(dir + 2) & 3];
  const piece = (x: number, y: number, w: number, d: number, h: number, body: string, nose: boolean, rear: boolean) => {
    const bar = !!v.bar && nose;
    m.add(x, y, 0, x + w, y + d, z0 + h + (bar ? 0.03 : 0), (p) => {
      const face = (q: Painter, side: Side) => {
        const [plane, lo, hi] = span(side, x, y, w, d), shade = q.shadeOf(side);
        const long = side !== front && side !== back;
        q.wall(side, plane, lo, hi, z0, z0 + 0.025, q.col('#2c2f33', shade));
        if (v.stripe && rear) q.wall(side, plane, lo, hi, v.stripe[0], v.stripe[1], q.col(v.stripe[2], shade));
        if (long && hi - lo > 0.1) {
          for (const u of hi - lo > 0.4 ? [lo + 0.07, hi - 0.07] : [lo + 0.045, hi - 0.045]) q.wall(side, plane, u - 0.03, u + 0.03, 0, 0.045, q.col('#1f2124'));
        }
        const glass = q.night ? (staffLit(q) && v.band ? q.lit('#ffe7a3', 0.85) : q.col('#33414f')) : q.col('#7fa6c0', shade * 1.05);
        if (side === front && nose) {
          q.wall(side, plane, lo + 0.02, hi - 0.02, z0 + h * 0.55, z0 + h - 0.025, q.night ? q.col('#33414f') : q.col('#7fa6c0', shade * 1.05));
          if (v.sign) q.wall(side, plane, lo + 0.03, hi - 0.03, z0 + h - 0.022, z0 + h - 0.006, q.night ? q.lit(v.sign) : q.col('#2f3237'));
          if (q.night) for (const u of [lo + 0.025, hi - 0.025]) q.wall(side, plane, u - 0.012, u + 0.012, z0 + 0.03, z0 + 0.05, q.lit('#fff3c4'));
        }
        if (side === back && rear && q.night) for (const u of [lo + 0.02, hi - 0.02]) q.wall(side, plane, u - 0.01, u + 0.01, z0 + 0.03, z0 + 0.05, q.lit('#ff4a3a'));
        if (long && v.band && rear) {
          const n = Math.max(1, Math.round((hi - lo) / 0.07));
          for (let k = 0; k < n; k++) {
            const a = lo + 0.02 + (hi - lo - 0.04) * k / n, b = lo + 0.02 + (hi - lo - 0.04) * (k + 1) / n;
            q.wall(side, plane, a + 0.004, b - 0.004, v.band[0], v.band[1], glass);
          }
        } else if (long && nose) {
          q.wall(side, plane, lo + 0.02, hi - 0.03, z0 + h * 0.55, z0 + h - 0.03, glass);
        }
      };
      p.box(x, y, z0, w, d, h, body, { faces: allSides(face), top: rear && v.roof ? v.roof : undefined });
      if (bar) {
        const n = v.bar!.length;
        for (let k = 0; k < n; k++) {
          const on = !!v.flash && k % 2 === 0;
          const ux = alongX ? x + w / 2 - 0.02 : x + 0.03 + (w - 0.06) * k / n, uy = alongX ? y + 0.03 + (d - 0.06) * k / n : y + d / 2 - 0.02;
          const uw = alongX ? 0.04 : (w - 0.06) / n, ud = alongX ? (d - 0.06) / n : 0.04;
          p.box(ux, uy, z0 + h, uw, ud, 0.018, v.bar![k], { glow: on });
          if (on) glowAt(p, ux + uw / 2, uy + ud / 2, z0 + h + 0.02, p.night ? 0.16 : 0.08, '#ff7a5a', p.night ? 0.45 : 0.25);
        }
      }
    });
    if (mass) m.mark(x, y, w, d, z0 + h);
    else m.shade(x, y, w, d, z0 + h);
  };
  const [bx, by, bw, bd] = rect(0, bodyL);
  piece(bx, by, bw, bd, v.H, v.body, !cab, true);
  if (cab) {
    const [kx, ky, kw, kd] = rect(bodyL + gap, v.L);
    piece(kx, ky, kw, kd, cab.H, cab.body ?? v.body, true, false);
  }
}

// A small parked car (sprites.js parkedVehicle), lengthwise along x or y.
export function car(m: DistrictModel, cx: number, cy: number, alongX: boolean, body: string): void {
  const L = 0.3, W = 0.15, w = alongX ? L : W, d = alongX ? W : L, x = cx - w / 2, y = cy - d / 2;
  m.add(x, y, 0, x + w, y + d, 0.15, (p) => {
    p.box(x, y, 0.025, w, d, 0.06, body);
    const kw = alongX ? 0.15 : w - 0.03, kd = alongX ? d - 0.03 : 0.15;
    p.box(cx - kw / 2, cy - kd / 2, 0.085, kw, kd, 0.045, '#33414f', { top: body });
  });
  m.shade(x, y, w, d, 0.12);
}

export const CAR_PAINT = ['#d64545', '#3f7fd6', '#f0f0ec', '#2e3238', '#e8b23a', '#4aa36c', '#8c5bb8', '#9aa3ad'] as const;

// ---- Water, steam, sparks, tanks ---------------------------------------------------------------

// A rectangle of water at height z: calm with glints by day, lit from below at night with `glow`.
export function water(p: Painter, x: number, y: number, w: number, d: number, z: number, o: { hex?: string; glow?: boolean; seed?: number } = {}): void {
  const glow = !!o.glow && !!p.night;
  p.flat(x, y, z, w, d, glow ? p.lit('#3fb7cf') : p.col(o.hex ?? C.water));
  if (glow) p.flat(x + w * 0.1, y + d * 0.1, z + 0.001, w * 0.8, d * 0.8, p.lit('#79e0ee'));
  const n = Math.max(2, Math.round(w * d * 10)), seed = o.seed ?? 7;
  const lw = Math.max(0.6, p.B * 0.006), col = p.rgba('#ffffff', p.night ? 0.12 : 0.45);
  for (let k = 0; k < n; k++) {
    const gx = x + 0.05 + hash01(k, 1, seed) * Math.max(0, w - 0.15), gy = y + 0.05 + hash01(k, 2, seed) * Math.max(0, d - 0.1);
    p.line(gx, gy, z + 0.002, gx + 0.06, gy - 0.02, z + 0.002, col, lw);
  }
}

// A billow of steam or smoke drawn into the sprite: `n` puffs rising and drifting toward -y.
// Steam (`pale`) keeps its own color at night, lit by the works; smoke darkens with the town.
export function puffs(p: Painter, x: number, y: number, z: number, n: number, r: number, seed: number, hex = '#f4f4f0', alpha = 0.75, pale = false): void {
  const g = ctx(p);
  for (let k = 0; k < n; k++) {
    const t = k / Math.max(1, n - 1), rr = r * (0.7 + t * 0.7), a = alpha * (1 - t * 0.45);
    const px = x + (hash01(k, 1, seed) - 0.5) * r * 0.8, py = y - t * r * 1.6, pz = z + t * r * 2.6;
    g.fillStyle = pale && p.night ? rgba(hex, a * 0.55) : p.rgba(hex, a);
    g.beginPath(); g.arc(p.X(px, py), p.Y(px, py, pz), rr * p.S, 0, Math.PI * 2); g.fill();
  }
}

// Welding or grinding sparks: bright streaks from a point, lit by day and night.
export function sparks(p: Painter, x: number, y: number, z: number, r: number, seed: number, n = 9): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S;
  g.fillStyle = p.night ? 'rgba(255,236,170,0.35)' : 'rgba(255,245,200,0.45)';
  g.beginPath(); g.arc(X, Y, R * 0.45, 0, Math.PI * 2); g.fill();
  g.strokeStyle = p.lit('#ffe27a');
  g.lineWidth = Math.max(0.6, p.B * 0.006);
  g.beginPath();
  for (let k = 0; k < n; k++) {
    const a = -Math.PI * (0.1 + 0.8 * hash01(k, 1, seed)), len = R * (0.5 + 0.6 * hash01(k, 2, seed));
    g.moveTo(X + Math.cos(a) * R * 0.15, Y + Math.sin(a) * R * 0.15);
    g.lineTo(X + Math.cos(a) * len, Y + Math.sin(a) * len + len * 0.35);
  }
  g.stroke();
  g.fillStyle = p.lit('#ffffff');
  g.beginPath(); g.arc(X, Y, Math.max(0.8, R * 0.12), 0, Math.PI * 2); g.fill();
}

// A vertical tank: a cylinder with a flat, domed or conical cap and optional paint bands.
export function tank(m: DistrictModel, cx: number, cy: number, z0: number, h: number, r: number, hex: string,
  o: { cap?: 'flat' | 'dome' | 'cone'; bands?: readonly (readonly [number, number, string])[]; mass?: boolean } = {}): void {
  const cap = o.cap ?? 'flat', top = z0 + h + (cap === 'dome' ? r * 1.16 : cap === 'cone' ? r * 0.6 : 0);
  m.add(cx - r, cy - r, z0, cx + r, cy + r, top, (p) => {
    p.cylinder(cx, cy, z0, z0 + h, r, hex, cap === 'flat');
    for (const [a, b, c] of o.bands ?? []) p.cylinder(cx, cy, z0 + a, z0 + b, r * 1.005, c, false);
    if (cap === 'dome') p.dome(cx, cy, z0 + h, r, hex);
    else if (cap === 'cone') {
      const g = ctx(p), X = p.X(cx, cy), Yb = p.Y(cx, cy, z0 + h), Yt = p.Y(cx, cy, top), R = r * p.S;
      g.beginPath(); g.moveTo(X - R, Yb); g.lineTo(X, Yt); g.lineTo(X + R, Yb); g.ellipse(X, Yb, R, R / 2, 0, 0, Math.PI, false); g.closePath();
      g.fillStyle = p.col(hex, 0.92); g.fill();
    }
  });
  if (o.mass !== false) m.mark(cx - r, cy - r, 2 * r, 2 * r, top);
}

// The shade of a hand-drawn face whose outward normal is (nx, ny) in the lot's coordinates: the
// view's left and right faces get the box shades; a face turned away from the camera gets null.
export function faceShade(p: Painter, nx: number, ny: number): number | null {
  const a = p.A(nx, ny) - p.A(0, 0), b = p.Bv(nx, ny) - p.Bv(0, 0);
  if (a + b <= 1e-6) return null;
  return (Math.max(0, a) * FACE_RIGHT + Math.max(0, b) * FACE_LEFT) / (Math.max(0, a) + Math.max(0, b));
}

// A vertical prism over a convex outline [x, y, ...] from z0 to z1: its visible sides shaded,
// then its top. The outline runs the way a box's corners do: (x0, y0), (x1, y0), (x1, y1), (x0, y1).
export function prism(p: Painter, outline: readonly number[], z0: number, z1: number, hex: string, top?: string): void {
  const n = outline.length / 2;
  for (let k = 0; k < n; k++) {
    const x0 = outline[2 * k], y0 = outline[2 * k + 1], x1 = outline[(2 * k + 2) % (2 * n)], y1 = outline[(2 * k + 3) % (2 * n)];
    const shade = faceShade(p, y1 - y0, -(x1 - x0));
    if (shade === null) continue;
    p.poly([x0, y0, z0, x1, y1, z0, x1, y1, z1, x0, y0, z1], p.col(hex, shade));
  }
  const v: number[] = [];
  for (let k = 0; k < n; k++) v.push(outline[2 * k], outline[2 * k + 1], z1);
  p.poly(v, p.col(top ?? hex, 1.04));
}

// A cylinder lying between two points (a kiln, a pipe, a hull's barrel): the outline of its two
// end rings, shaded across its axis, then the end that faces the camera. Near-horizontal axes.
export function hcyl(p: Painter, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, hex: string, endHex?: string): void {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, flat = Math.hypot(dx, dy) || 1, len = Math.hypot(dx, dy, dz) || 1;
  const hx = -dy / flat, hy = dx / flat, ax = dx / len, ay = dy / len, az = dz / len;
  // h across the axis on the ground, w = h x axis: together they span each end ring.
  const wx = hy * az, wy = -hx * az, wz = hx * ay - hy * ax;
  const N = 18, ring = (cx: number, cy: number, cz: number): number[][] => {
    const out: number[][] = [];
    for (let k = 0; k < N; k++) {
      const t = (k / N) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r;
      const x = cx + hx * c + wx * s, y = cy + hy * c + wy * s, z = cz + wz * s;
      out.push([p.X(x, y), p.Y(x, y, z)]);
    }
    return out;
  };
  const r0 = ring(x0, y0, z0), r1 = ring(x1, y1, z1), hull = convexHull([...r0, ...r1]) as number[][];
  const g = ctx(p), sx0 = p.X(x0, y0), sy0 = p.Y(x0, y0, z0), sx1 = p.X(x1, y1), sy1 = p.Y(x1, y1, z1);
  let nx = -(sy1 - sy0), ny = sx1 - sx0;
  const nl = Math.hypot(nx, ny) || 1;
  nx /= nl; ny /= nl;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const R = r * p.S * 1.1, mx = (sx0 + sx1) / 2, my = (sy0 + sy1) / 2;
  const grad = g.createLinearGradient(mx + nx * R, my + ny * R, mx - nx * R, my - ny * R);
  grad.addColorStop(0, p.col(hex, 1.12));
  grad.addColorStop(0.4, p.col(hex, 0.98));
  grad.addColorStop(1, p.col(hex, 0.6));
  g.beginPath();
  hull.forEach(([X, Y], k) => (k ? g.lineTo(X, Y) : g.moveTo(X, Y)));
  g.closePath();
  g.fillStyle = grad;
  g.fill();
  // The end facing the camera.
  const toward = p.A(x1, y1) + p.Bv(x1, y1) - (p.A(x0, y0) + p.Bv(x0, y0));
  const end = toward >= 0 ? r1 : r0;
  g.beginPath();
  end.forEach(([X, Y], k) => (k ? g.lineTo(X, Y) : g.moveTo(X, Y)));
  g.closePath();
  g.fillStyle = p.col(endHex ?? hex, 0.86);
  g.fill();
}

// A conical heap (gravel, limestone, sand): lit on its left flank, shaded on its right.
export function pile(p: Painter, cx: number, cy: number, r: number, h: number, hex: string): void {
  const g = ctx(p), X = p.X(cx, cy), Y = p.Y(cx, cy, 0), Yt = p.Y(cx, cy, h), R = r * p.S;
  g.beginPath(); g.moveTo(X - R, Y); g.lineTo(X, Yt); g.lineTo(X + R, Y); g.ellipse(X, Y, R, R / 2, 0, 0, Math.PI, false); g.closePath();
  g.fillStyle = p.col(hex, 1.02); g.fill();
  g.beginPath(); g.moveTo(X, Yt); g.lineTo(X + R, Y); g.ellipse(X, Y, R, R / 2, 0, 0, Math.PI / 2, false); g.closePath();
  g.fillStyle = p.col(hex, 0.78); g.fill();
}
