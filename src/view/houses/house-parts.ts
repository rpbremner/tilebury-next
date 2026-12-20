/* Reusable procedural parts for Tilebury's three House levels.
   All parts draw through SpritePainter (sprites.js) in the 1x1 building's local world
   coordinates (x, y in 0..1, z in world height units, front street on +y at facing 0) so
   that colors, shading, dusk blending, night darkening and camera rotations match the rest
   of Tilebury. Non-chimney part boxes are kept strictly non-overlapping (verified in
   tests/fast/house-art.test.ts) so orderHouseParts settles every view cleanly. */

import { convexHull, hash01, hashInt, rotX, rotY } from '../../core/util.js';
import { FACE_LEFT, FACE_RIGHT, FACE_TOP, type renderSprite } from '../sprites.js';

export type Painter = Parameters<Parameters<typeof renderSprite>[3]>[0];
export type Side = 'n' | 'e' | 's' | 'w';
export type MassBox = [number, number, number, number, number]; // [x, y, w, d, h]

const SHADOW_DX = 0.3, SHADOW_DY = -0.45;
const WINDOW_LIGHTS = ['#ffd77a', '#ffe7a3', '#ffc65c', '#fff0c2'] as const;
const SIDE_SALT: Readonly<Record<Side, number>> = { n: 5, e: 23, s: 11, w: 17 };

export interface HousePart {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  draw(p: Painter): void;
}

export class HouseModel {
  readonly parts: HousePart[] = [];

  add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, draw: (p: Painter) => void): void {
    this.parts.push({ x0, y0, z0, x1, y1, z1, draw });
  }

  box(x: number, y: number, z: number, w: number, d: number, h: number, hex: string, opt?: object): void {
    this.add(x, y, z, x + w, y + d, z + h, (p) => p.box(x, y, z, w, d, h, hex, opt));
  }
}

// Back-to-front part ordering matching sprites.js and farms/model.ts, with optional cycle counter
// so fast tests can assert zero sorting loops across all variants, levels and views.
export function orderHouseParts(parts: readonly HousePart[], rot: number, size = 1, stats?: { loops: number }): HousePart[] {
  const n = parts.length, E = 1e-6;
  const v = parts.map((p) => {
    const a0 = rotX(rot, size, p.x0, p.y0), a1 = rotX(rot, size, p.x1, p.y1);
    const b0 = rotY(rot, size, p.x0, p.y0), b1 = rotY(rot, size, p.x1, p.y1);
    return { a0: Math.min(a0, a1), a1: Math.max(a0, a1), b0: Math.min(b0, b1), b1: Math.max(b0, b1), z0: p.z0, z1: p.z1 };
  });
  type Box = (typeof v)[number];
  const before = (A: Box, B: Box) => B.a0 >= A.a1 - E || B.b0 >= A.b1 - E || B.z0 >= A.z1 - E;
  const indeg = new Array<number>(n).fill(0), adj = Array.from({ length: n }, () => [] as number[]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const ij = before(v[i], v[j]), ji = before(v[j], v[i]);
      if (ij && ji) continue;
      if (ji && !ij) { adj[j].push(i); indeg[i]++; } else { adj[i].push(j); indeg[j]++; }
    }
  }
  const out: HousePart[] = [], done = new Uint8Array(n);
  while (out.length < n) {
    let pick = -1;
    for (let k = 0; k < n; k++) if (!done[k] && indeg[k] <= 0) { pick = k; break; }
    if (pick < 0) {
      if (stats) stats.loops++;
      for (let k = 0; k < n; k++) if (!done[k]) { pick = k; break; }
    }
    done[pick] = 1;
    out.push(parts[pick]);
    for (const j of adj[pick]) indeg[j]--;
  }
  return out;
}

export function paintHouseParts(p: Painter, m: HouseModel, size = 1): void {
  for (const part of orderHouseParts(m.parts, p.rot, size)) part.draw(p);
}

function ctx(p: Painter): CanvasRenderingContext2D {
  return p.g as CanvasRenderingContext2D;
}

export function sideSpan(side: Side, x: number, y: number, w: number, d: number): [number, number, number] {
  if (side === 'n') return [y, x, x + w];
  if (side === 's') return [y + d, x, x + w];
  if (side === 'e') return [x + w, y, y + d];
  return [x, y, y + d];
}

// ---- Ground & Yard Layer (always z in [-0.01, 0], drawn under every structure) ----

export interface FlatRect {
  x: number; y: number; w: number; d: number; hex: string; z?: number;
}

export interface LotGroundOpts {
  lawnHex?: string;
  lawnInset?: number;
  flats?: readonly FlatRect[];
  // Soft local shadows of small yard props (trees/hedges) clipped inside the 1x1 lot.
  treeShadows?: readonly (readonly [number, number, number, number])[]; // [cx, cy, r, h]
  lampPools?: readonly (readonly [number, number, number])[];           // [cx, cy, r] warm night pools
}

export function lotGround(m: HouseModel, o: LotGroundOpts): void {
  m.add(0.02, 0.02, -0.01, 0.98, 0.98, 0, (p) => {
    if (o.lawnHex) {
      const ins = o.lawnInset ?? 0.04;
      p.flat(ins, ins, 0.0025, 1 - 2 * ins, 1 - 2 * ins, p.col(o.lawnHex));
    }
    if (o.flats) {
      for (const f of o.flats) p.flat(f.x, f.y, f.z ?? 0.004, f.w, f.d, p.col(f.hex));
    }
    if (!p.night && o.treeShadows && o.treeShadows.length) {
      const g = ctx(p);
      g.save();
      g.beginPath();
      g.moveTo(p.X(0.02, 0.02), p.Y(0.02, 0.02, 0));
      g.lineTo(p.X(0.98, 0.02), p.Y(0.98, 0.02, 0));
      g.lineTo(p.X(0.98, 0.98), p.Y(0.98, 0.98, 0));
      g.lineTo(p.X(0.02, 0.98), p.Y(0.02, 0.98, 0));
      g.closePath();
      g.clip();
      for (const [cx, cy, r, h] of o.treeShadows) {
        p.vdisc(p.A(cx, cy) + SHADOW_DX * h * 0.55, p.Bv(cx, cy) + SHADOW_DY * h * 0.55, 0.0045, r, 'rgba(20,35,25,0.2)');
      }
      g.restore();
    }
    if (p.night && p.lights && o.lampPools) {
      for (const [cx, cy, r] of o.lampPools) {
        p.disc(cx, cy, 0.005, r, 'rgba(255,222,145,0.2)');
      }
    }
  });
}

// ---- Windows, Doors & Wall Trim ---------------------------------------------------

export interface WindowRowOpts {
  fx?: number;
  fz?: number;
  glass?: string;
  lit?: number;
  salt?: number;       // distinguishes multiple window groups on the same wall
  forceOne?: boolean;  // ensures at least one pane lights when occupied at night
  sill?: string;       // subtle sill trim color on Level 2 and Level 3
}

export function houseWindows(
  p: Painter, side: Side, plane: number, a0: number, a1: number,
  z0: number, z1: number, cols: number, rows: number, opt?: WindowRowOpts,
): void {
  const fx = opt?.fx ?? 0.56, fz = opt?.fz ?? 0.62;
  const glass = opt?.glass ?? '#7d9fb8';
  const prob = opt?.lit ?? 0.65;
  const salt = SIDE_SALT[side] + (opt?.salt ?? 0) * 37;
  const tone = side === p.left ? 1.0 : 0.8;
  const cw = (a1 - a0) / cols, rh = (z1 - z0) / rows;
  const forcedCol = opt?.forceOne ? (hashInt(salt, rows, p.seed) % cols) : -1;
  const forcedRow = opt?.forceOne ? (hashInt(salt + 7, cols, p.seed) % rows) : -1;
  const drawSill = !!opt?.sill && p.B >= 44;
  const sillFill = drawSill ? p.col(opt!.sill!, p.shadeOf(side) * 1.03) : '';

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const m0 = a0 + c * cw + cw * (1 - fx) / 2, m1 = m0 + cw * fx;
      const n0 = z0 + r * rh + rh * (1 - fz) * 0.45, n1 = n0 + rh * fz;
      let fill: string;
      if (p.night) {
        const on = p.lights && ((c === forcedCol && r === forcedRow) || hash01(c * 13 + salt, r * 7 + 3, p.seed) < prob);
        fill = on ? WINDOW_LIGHTS[hashInt(c + salt, r, p.seed) & 3] : p.col(glass, 0.5);
      } else {
        fill = p.col(glass, tone * (0.9 + hash01(c + salt, r, p.seed) * 0.2));
      }
      if (drawSill) {
        p.wall(side, plane, m0 - 0.012, m1 + 0.012, n0 - 0.018, n0, sillFill);
      }
      p.wall(side, plane, m0, m1, n0, n1, fill);
    }
  }
}

export interface DoorOpts {
  trim?: string;
  transom?: boolean;
  lamp?: 'left' | 'right' | 'top';
}

export function framedDoor(
  p: Painter, side: Side, plane: number, center: number, halfW: number,
  z0: number, z1: number, doorHex: string, opt?: DoorOpts,
): void {
  const shade = p.shadeOf(side);
  if (opt?.trim) {
    p.wall(side, plane, center - halfW - 0.016, center + halfW + 0.016, z0, z1 + (opt.transom ? 0.048 : 0.022), p.col(opt.trim, shade * 1.02));
  }
  p.wall(side, plane, center - halfW, center + halfW, z0, z1, p.col(doorHex, shade * 0.92));
  if (opt?.transom) {
    const lit = p.night && p.lights;
    const fill = lit ? p.lit('#ffe7a3') : p.col('#89abc2', shade);
    p.wall(side, plane, center - halfW + 0.006, center + halfW - 0.006, z1 + 0.008, z1 + 0.036, fill);
  }
  if (opt?.lamp) {
    const u = opt.lamp === 'left' ? center - halfW - 0.036 : opt.lamp === 'right' ? center + halfW + 0.036 : center;
    const z = opt.lamp === 'top' ? z1 + (opt.transom ? 0.068 : 0.044) : z1 - 0.035;
    const [lx, ly] = side === 'n' || side === 's' ? [u, plane] : [plane, u];
    p.disc(lx, ly, z, 0.018, p.night && p.lights ? p.lit('#ffe8a0') : p.col('#dfd8c8'));
  }
}

export function beltCourse(p: Painter, side: Side, plane: number, a0: number, a1: number, z: number, h: number, hex: string): void {
  p.wall(side, plane, a0, a1, z, z + h, p.col(hex, p.shadeOf(side) * 0.98));
}

// ---- Roofs ------------------------------------------------------------------------

export interface DormerSpec {
  x: number; y: number; z: number; w: number; d: number; h: number;
  faceSide: Side; wallHex: string; roofHex: string; salt?: number;
}

function paintDormers(p: Painter, dormers?: readonly DormerSpec[]): void {
  if (!dormers) return;
  for (const dm of dormers) {
    // Only draw a slope dormer when its face side is visible to the camera; from the back it
    // sits behind the main roof ridge and would otherwise bleed over the opposite slope.
    if (!p.visible(dm.faceSide)) continue;
    const axis: 'x' | 'y' = dm.faceSide === 's' || dm.faceSide === 'n' ? 'y' : 'x';
    const face = (p2: Painter, s: Side) => {
      if (s !== dm.faceSide) return;
      const [plane, a0, a1] = sideSpan(s, dm.x, dm.y, dm.w, dm.d);
      houseWindows(p2, s, plane, a0 + 0.02, a1 - 0.02, dm.z + 0.02, dm.z + dm.h - 0.015, 1, 1, {
        fx: 0.78, fz: 0.8, lit: 0.72, salt: dm.salt ?? 9,
      });
    };
    p.box(dm.x, dm.y, dm.z, dm.w, dm.d, dm.h, dm.wallHex, { faces: { n: face, e: face, s: face, w: face } });
    p.gable(dm.x, dm.y, dm.z + dm.h, dm.w, dm.d, 0.065, dm.roofHex, dm.wallHex, 0.015, axis);
  }
}

// Crisp gable roof with optional eave/bargeboard trim stroke and optional flush side.
export function gableRoof(
  m: HouseModel, x: number, y: number, z: number, w: number, d: number,
  rh: number, roofHex: string, wallHex: string, overhang: number, axis: 'x' | 'y', trimHex?: string,
  flushSide?: Side, dormers?: readonly DormerSpec[],
): void {
  const bx0 = flushSide === 'w' ? x : x - overhang;
  const bx1 = flushSide === 'e' ? x + w : x + w + overhang;
  const by0 = flushSide === 'n' ? y : y - overhang;
  const by1 = flushSide === 's' ? y + d : y + d + overhang;
  const topZ = dormers && dormers.length
    ? Math.max(z + rh, ...dormers.map((dm) => dm.z + dm.h + 0.065))
    : z + rh;
  m.add(bx0, by0, z, bx1, by1, topZ, (p) => {
    const rw = p.vrect(x, y, w, d);
    const re = p.vrect(bx0, by0, bx1 - bx0, by1 - by0);
    const g = ctx(p), lw = Math.max(1, p.B * 0.011);

    if ((axis === 'x') !== (p.rot % 2 === 1)) {
      const bm = (rw.b0 + rw.b1) / 2;
      p.vpoly([re.a0, re.b0, z, re.a1, re.b0, z, re.a1, bm, z + rh, re.a0, bm, z + rh], p.col(roofHex, 0.72));
      p.vpoly([rw.a1, rw.b0, z, rw.a1, rw.b1, z, rw.a1, bm, z + rh], p.col(wallHex, FACE_RIGHT));
      p.vpoly([re.a0, bm, z + rh, re.a1, bm, z + rh, re.a1, re.b1, z, re.a0, re.b1, z], p.col(roofHex, 1.0));
      p.vquadL(re.b1, re.a0, re.a1, z - 0.024, z, p.col(roofHex, 0.6));
      if (trimHex && p.B >= 36) {
        g.beginPath();
        g.moveTo(p.sx(re.a1, re.b0), p.sy(re.a1, re.b0, z));
        g.lineTo(p.sx(re.a1, bm), p.sy(re.a1, bm, z + rh));
        g.lineTo(p.sx(re.a1, re.b1), p.sy(re.a1, re.b1, z));
        g.strokeStyle = p.col(trimHex, 0.96); g.lineWidth = lw; g.stroke();
      }
    } else {
      const am = (rw.a0 + rw.a1) / 2;
      p.vpoly([re.a0, re.b0, z, am, re.b0, z + rh, am, re.b1, z + rh, re.a0, re.b1, z], p.col(roofHex, 0.95));
      p.vpoly([rw.a0, rw.b1, z, rw.a1, rw.b1, z, am, rw.b1, z + rh], p.col(wallHex, FACE_LEFT));
      p.vpoly([am, re.b0, z + rh, re.a1, re.b0, z, re.a1, re.b1, z, am, re.b1, z + rh], p.col(roofHex, 0.74));
      p.vquadR(re.a1, re.b0, re.b1, z - 0.024, z, p.col(roofHex, 0.5));
      if (trimHex && p.B >= 36) {
        g.beginPath();
        g.moveTo(p.sx(re.a0, re.b1), p.sy(re.a0, re.b1, z));
        g.lineTo(p.sx(am, re.b1), p.sy(am, re.b1, z + rh));
        g.lineTo(p.sx(re.a1, re.b1), p.sy(re.a1, re.b1, z));
        g.strokeStyle = p.col(trimHex, 0.96); g.lineWidth = lw; g.stroke();
      }
    }
    paintDormers(p, dormers);
  });
}

export function hippedRoof(
  m: HouseModel, x: number, y: number, z: number, w: number, d: number,
  rh: number, roofHex: string, overhang: number, flushSide?: Side, dormers?: readonly DormerSpec[],
): void {
  const bx0 = flushSide === 'w' ? x : x - overhang;
  const bx1 = flushSide === 'e' ? x + w : x + w + overhang;
  const by0 = flushSide === 'n' ? y : y - overhang;
  const by1 = flushSide === 's' ? y + d : y + d + overhang;
  const topZ = dormers && dormers.length
    ? Math.max(z + rh, ...dormers.map((dm) => dm.z + dm.h + 0.065))
    : z + rh;
  m.add(bx0, by0, z, bx1, by1, topZ, (p) => {
    if (!flushSide) {
      p.hipRoof(x, y, z, w, d, rh, roofHex, overhang, false);
    } else {
      const r = p.vrect(bx0, by0, bx1 - bx0, by1 - by0);
      const ca = (r.a0 + r.a1) / 2, cb = (r.b0 + r.b1) / 2, t = z + rh;
      p.vpoly([r.a0, r.b0, z, r.a1, r.b0, z, ca, cb, t], p.col(roofHex, 0.8));
      p.vpoly([r.a0, r.b0, z, ca, cb, t, r.a0, r.b1, z], p.col(roofHex, 0.88));
      p.vpoly([r.a1, r.b0, z, r.a1, r.b1, z, ca, cb, t], p.col(roofHex, 0.72));
      p.vpoly([r.a0, r.b1, z, r.a1, r.b1, z, ca, cb, t], p.col(roofHex, 1.0));
    }
    paintDormers(p, dormers);
  });
}

// Two-pitch Dutch gambrel roof adapted for residential houses.
export function gambrelRoof(
  m: HouseModel, x: number, y: number, z: number, w: number, d: number,
  rh: number, roofHex: string, wallHex: string, overhang: number, axis: 'x' | 'y', trimHex: string,
): void {
  m.add(x - overhang, y - overhang, z, x + w + overhang, y + d + overhang, z + rh, (p) => {
    const r = p.vrect(x, y, w, d), A = r.a0, B = r.b0, W = r.a1 - r.a0, D = r.b1 - r.b0;
    const kn = 0.23, kz = 0.64, zt = z + rh, zk = z + rh * kz, o = overhang;
    const g = ctx(p), tw = Math.max(1, p.B * 0.011), tc = p.col(trimHex, 0.96);
    if ((axis === 'x') !== (p.rot % 2 === 1)) {
      const b1 = B + D * kn, bm = B + D / 2, b2 = B + D * (1 - kn);
      p.vpoly([A - o, B - o, z, A + W + o, B - o, z, A + W + o, b1, zk, A - o, b1, zk], p.col(roofHex, 0.66));
      p.vpoly([A - o, b1, zk, A + W + o, b1, zk, A + W + o, bm, zt, A - o, bm, zt], p.col(roofHex, 0.82));
      p.vpoly([A + W, B, z, A + W, b1, zk, A + W, bm, zt, A + W, b2, zk, A + W, B + D, z], p.col(wallHex, FACE_RIGHT));
      p.vpoly([A - o, bm, zt, A + W + o, bm, zt, A + W + o, b2, zk, A - o, b2, zk], p.col(roofHex, 1.0));
      p.vpoly([A - o, b2, zk, A + W + o, b2, zk, A + W + o, B + D + o, z, A - o, B + D + o, z], p.col(roofHex, 0.88));
      p.vquadL(B + D + o, A - o, A + W + o, z - 0.022, z, p.col(roofHex, 0.6));
      g.beginPath();
      g.moveTo(p.sx(A + W + o, B - o), p.sy(A + W + o, B - o, z));
      g.lineTo(p.sx(A + W + o, b1), p.sy(A + W + o, b1, zk));
      g.lineTo(p.sx(A + W + o, bm), p.sy(A + W + o, bm, zt));
      g.lineTo(p.sx(A + W + o, b2), p.sy(A + W + o, b2, zk));
      g.lineTo(p.sx(A + W + o, B + D + o), p.sy(A + W + o, B + D + o, z));
      g.strokeStyle = tc; g.lineWidth = tw; g.stroke();
    } else {
      const a1 = A + W * kn, am = A + W / 2, a2 = A + W * (1 - kn);
      p.vpoly([A - o, B - o, z, a1, B - o, zk, a1, B + D + o, zk, A - o, B + D + o, z], p.col(roofHex, 0.74));
      p.vpoly([a1, B - o, zk, am, B - o, zt, am, B + D + o, zt, a1, B + D + o, zk], p.col(roofHex, 0.98));
      p.vpoly([A, B + D, z, a1, B + D, zk, am, B + D, zt, a2, B + D, zk, A + W, B + D, z], p.col(wallHex, FACE_LEFT));
      p.vpoly([am, B - o, zt, a2, B - o, zk, a2, B + D + o, zt, am, B + D + o, zt], p.col(roofHex, 0.82));
      p.vpoly([a2, B - o, zk, A + W + o, B - o, z, A + W + o, B + D + o, z, a2, B + D + o, zk], p.col(roofHex, 0.66));
      p.vquadR(A + W + o, B - o, B + D + o, z - 0.022, z, p.col(roofHex, 0.5));
      g.beginPath();
      g.moveTo(p.sx(A - o, B + D + o), p.sy(A - o, B + D + o, z));
      g.lineTo(p.sx(a1, B + D + o), p.sy(a1, B + D + o, zk));
      g.lineTo(p.sx(am, B + D + o), p.sy(am, B + D + o, zt));
      g.lineTo(p.sx(a2, B + D + o), p.sy(a2, B + D + o, zk));
      g.lineTo(p.sx(A + W + o, B + D + o), p.sy(A + W + o, B + D + o, z));
      g.strokeStyle = tc; g.lineWidth = tw; g.stroke();
    }
  });
}

// Steep-sided mansard roof with cornice trim and flat capped deck, unmistakable on Level 3 townhomes.
export function mansardRoof(
  m: HouseModel, x: number, y: number, z: number, w: number, d: number,
  rh: number, roofHex: string, capHex: string, trimHex: string, overhang = 0.03, inset = 0.09,
  flushSide?: 'w' | 'e', dormers?: readonly DormerSpec[],
): void {
  const rx = flushSide === 'w' ? x + overhang : x;
  const rw = flushSide ? w - overhang : w;
  const bx0 = flushSide === 'w' ? x : x - overhang;
  const bx1 = flushSide === 'e' ? x + w : x + w + overhang;
  const topZ = dormers && dormers.length
    ? Math.max(z + rh + 0.02, ...dormers.map((dm) => dm.z + dm.h + 0.065))
    : z + rh + 0.02;
  m.add(bx0, y - overhang, z, bx1, y + d + overhang, topZ, (p) => {
    const r = p.vrect(rx, y, rw, d);
    const a0 = r.a0 - overhang, a1 = r.a1 + overhang, b0 = r.b0 - overhang, b1 = r.b1 + overhang;
    const ia0 = r.a0 + inset, ia1 = r.a1 - inset, ib0 = r.b0 + inset, ib1 = r.b1 - inset;
    const zc = z + 0.026, zt = z + rh;
    // Cornice ledge
    p.vquadL(b1, a0, a1, z, zc, p.col(trimHex, FACE_LEFT));
    p.vquadR(a1, b0, b1, z, zc, p.col(trimHex, FACE_RIGHT));
    // Four mansard slopes (back two first, then front two)
    p.vpoly([a0, b0, zc, a1, b0, zc, ia1, ib0, zt, ia0, ib0, zt], p.col(roofHex, 0.72));
    p.vpoly([a0, b0, zc, ia0, ib0, zt, ia0, ib1, zt, a0, b1, zc], p.col(roofHex, 0.82));
    p.vpoly([a1, b0, zc, a1, b1, zc, ia1, ib1, zt, ia1, ib0, zt], p.col(roofHex, 0.72));
    p.vpoly([a0, b1, zc, ia0, ib1, zt, ia1, ib1, zt, a1, b1, zc], p.col(roofHex, 0.96));
    // Upper flat roof cap and curb
    p.vflat(ia0, ib0, zt, ia1 - ia0, ib1 - ib0, p.col(capHex, FACE_TOP * 0.92));
    p.vquadL(ib1, ia0, ia1, zt, zt + 0.016, p.col(trimHex, FACE_LEFT * 0.95));
    p.vquadR(ia1, ib0, ib1, zt, zt + 0.016, p.col(trimHex, FACE_RIGHT * 0.95));
    paintDormers(p, dormers);
  });
}

// Single-pitch shed roof sloping down toward `lowSide`, shaded by its view orientation and
// optionally flush against an adjoining higher wall so its box never intersects that wall.
export function shedRoof(
  m: HouseModel, x: number, y: number, zLo: number, zHi: number, w: number, d: number,
  lowSide: Side, roofHex: string, overhang = 0.025, flushSide?: Side,
): void {
  const bx0 = flushSide === 'w' ? x : x - overhang;
  const bx1 = flushSide === 'e' ? x + w : x + w + overhang;
  const by0 = flushSide === 'n' ? y : y - overhang;
  const by1 = flushSide === 's' ? y + d : y + d + overhang;
  m.add(bx0, by0, zLo, bx1, by1, zHi, (p) => {
    const zAt = (px: number, py: number) => {
      if (lowSide === 's') return zHi - (zHi - zLo) * ((py - by0) / (by1 - by0));
      if (lowSide === 'n') return zLo + (zHi - zLo) * ((py - by0) / (by1 - by0));
      if (lowSide === 'e') return zHi - (zHi - zLo) * ((px - bx0) / (bx1 - bx0));
      return zLo + (zHi - zLo) * ((px - bx0) / (bx1 - bx0));
    };
    const corners: [number, number][] = [
      [bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1],
    ];
    const pts: number[] = [];
    for (const [cx, cy] of corners) pts.push(cx, cy, zAt(cx, cy));
    const shade = lowSide === p.left ? 1.0 : lowSide === p.right ? 0.8 : 0.9;
    p.poly(pts, p.col(roofHex, shade));
  });
}

// Urban rowhouse flat roof with recessed deck, projecting cornice and stone coping parapet.
export function parapetRoof(
  m: HouseModel, x: number, y: number, z: number, w: number, d: number,
  wallHex: string, trimHex: string, deckHex = '#6c6862', parapetH = 0.075, flushSide?: 'w' | 'e',
): void {
  const co = 0.022;
  const cx = flushSide === 'w' ? x : x - co;
  const cw = flushSide ? w + co : w + 2 * co;
  m.add(cx, y - co, z, cx + cw, y + d + co, z + parapetH, (p) => {
    // Projecting cornice band
    p.box(cx, y - co, z, cw, d + 2 * co, 0.028, trimHex, { top: trimHex });
    // Parapet outer shell + recessed tar/gravel roof deck
    p.box(x, y, z + 0.028, w, d, parapetH - 0.028, wallHex, { top: trimHex });
    p.flat(x + 0.04, y + 0.04, z + parapetH + 0.001, w - 0.08, d - 0.08, p.col(deckHex, 0.92));
  });
}

// ---- Architectural Projections (Porch, Dormer, Bay Window, Balcony, Chimney) ------

// Covered porch standing strictly outside the main wall box so its bounding box never overlaps.
export function coveredPorch(
  m: HouseModel, x: number, y: number, w: number, d: number, roofZ: number,
  openSide: Side, deckHex: string, postHex: string, roofHex: string, rail = false,
): void {
  m.add(x, y, 0, x + w, y + d, roofZ + 0.06, (p) => {
    // Raised porch slab
    p.box(x, y, 0, w, d, 0.035, deckHex, { top: deckHex });
    const lw = Math.max(1, p.B * 0.013), pc = p.col(postHex, 0.98);
    const outerPosts: [number, number][] = openSide === 's'
      ? [[x + 0.025, y + d - 0.025], [x + w - 0.025, y + d - 0.025]]
      : openSide === 'n'
      ? [[x + 0.025, y + 0.025], [x + w - 0.025, y + 0.025]]
      : openSide === 'e'
      ? [[x + w - 0.025, y + 0.025], [x + w - 0.025, y + d - 0.025]]
      : [[x + 0.025, y + 0.025], [x + 0.025, y + d - 0.025]];
    if ((openSide === 's' || openSide === 'n') && w > 0.42) {
      outerPosts.splice(1, 0, [x + w / 2, outerPosts[0][1]]);
    }
    for (const [px, py] of outerPosts) {
      p.line(px, py, 0.035, px, py, roofZ, pc, lw);
    }
    if (rail && outerPosts.length >= 2) {
      const [p0, pLast] = [outerPosts[0], outerPosts[outerPosts.length - 1]];
      if (openSide === 's' || openSide === 'n') {
        // Leave a central entry gap in the front rail
        const gapL = x + w * 0.36, gapR = x + w * 0.64;
        if (gapL > p0[0] + 0.02) p.line(p0[0], p0[1], 0.11, gapL, p0[1], 0.11, pc, lw * 0.85);
        if (pLast[0] > gapR + 0.02) p.line(gapR, pLast[1], 0.11, pLast[0], pLast[1], 0.11, pc, lw * 0.85);
      } else {
        p.line(p0[0], p0[1], 0.11, pLast[0], pLast[1], 0.11, pc, lw * 0.85);
      }
    }
    // Sloping porch canopy
    const zHi = roofZ + 0.055, zLo = roofZ;
    const pts: number[] = openSide === 's'
      ? [x - 0.015, y, zHi, x + w + 0.015, y, zHi, x + w + 0.015, y + d + 0.02, zLo, x - 0.015, y + d + 0.02, zLo]
      : openSide === 'n'
      ? [x - 0.015, y - 0.02, zLo, x + w + 0.015, y - 0.02, zLo, x + w + 0.015, y + d, zHi, x - 0.015, y + d, zHi]
      : openSide === 'e'
      ? [x, y - 0.015, zHi, x + w + 0.02, y - 0.015, zLo, x + w + 0.02, y + d + 0.015, zLo, x, y + d + 0.015, zHi]
      : [x - 0.02, y - 0.015, zLo, x + w, y - 0.015, zHi, x + w, y + d + 0.015, zHi, x - 0.02, y + d + 0.015, zLo];
    p.poly(pts, p.col(roofHex, 0.94));
  });
}

// Projecting box bay window (1-story or 2-story) standing flush outside a main wall.
export function bayWindow(
  m: HouseModel, x: number, y: number, z0: number, w: number, d: number, h: number,
  faceSide: Side, rows: number, wallHex: string, capHex: string, trimHex: string, salt = 5,
): void {
  m.add(x, y, z0, x + w, y + d, z0 + h + 0.05, (p) => {
    const face = (p2: Painter, s: Side) => {
      const [plane, a0, a1] = sideSpan(s, x, y, w, d);
      const span = a1 - a0;
      if (span < 0.07) return;
      houseWindows(p2, s, plane, a0 + 0.015, a1 - 0.015, z0 + 0.05, z0 + h - 0.04, s === faceSide ? 2 : 1, rows, {
        fx: 0.78, fz: 0.68, lit: 0.75, salt: salt + (s === faceSide ? 0 : 2), sill: trimHex,
      });
    };
    p.box(x, y, z0, w, d, h, wallHex, { faces: { n: face, e: face, s: face, w: face }, top: trimHex });
    p.hipRoof(x, y, z0 + h, w, d, 0.048, capHex, 0.015, false);
  });
}

// Cantilevered upper-story balcony or roof terrace with railing and optional deck planters,
// placed strictly outside the main wall box.
export function upperBalcony(
  m: HouseModel, x: number, y: number, w: number, d: number, z: number,
  openSide: Side, slabHex: string, railHex: string,
  planters?: readonly (readonly [number, number, string])[],
): void {
  const rH = 0.085;
  m.add(x, y, z, x + w, y + d, z + rH + (planters?.length ? 0.055 : 0.03), (p) => {
    p.box(x, y, z, w, d, 0.028, slabHex, { top: slabHex });
    if (planters) {
      for (const [px, py, flowerHex] of planters) {
        p.blob(px, py, z + 0.028 + 0.03, 0.044, '#4a9644');
        if (p.B >= 44) p.disc(px, py, z + 0.028 + 0.06, 0.014, p.col(flowerHex, 1.05));
      }
    }
    const lw = Math.max(1, p.B * 0.011), rc = p.col(railHex, 0.92);
    const z0 = z + 0.028, z1 = z0 + rH;
    const edges: [Side, number, number, number, number][] = [
      ['n', x + 0.01, y + 0.01, x + w - 0.01, y + 0.01],
      ['e', x + w - 0.01, y + 0.01, x + w - 0.01, y + d - 0.01],
      ['s', x + 0.01, y + d - 0.01, x + w - 0.01, y + d - 0.01],
      ['w', x + 0.01, y + 0.01, x + 0.01, y + d - 0.01],
    ];
    const wallSide: Side = openSide === 's' ? 'n' : openSide === 'n' ? 's' : openSide === 'e' ? 'w' : 'e';
    for (const [s, ax, ay, bx, by] of edges) {
      if (s === wallSide) continue;
      p.line(ax, ay, z1, bx, by, z1, rc, lw);
      const posts = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 0.07) + 1);
      for (let k = 0; k < posts; k++) {
        const t = k / (posts - 1);
        p.line(ax + (bx - ax) * t, ay + (by - ay) * t, z0, ax + (bx - ax) * t, ay + (by - ay) * t, z1, rc, lw * 0.8);
      }
    }
  });
}

// Brick or stone chimney with cap and flue pot, added after the roof it pierces.
export function chimney(m: HouseModel, x: number, y: number, z0: number, zTop: number, brickHex = '#8a5a48', capHex = '#cfc7ba'): void {
  m.add(x, y, z0, x + 0.075, y + 0.075, zTop + 0.03, (p) => {
    p.box(x, y, z0, 0.075, 0.075, zTop - z0, brickHex);
    p.box(x - 0.008, y - 0.008, zTop, 0.091, 0.091, 0.02, capHex, { top: capHex });
  });
}

// Raised front entry stoop (steps + landing slab) sitting flush in front of a south (+y) entry.
export function entryStoop(m: HouseModel, cx: number, y0: number, w: number, d: number, stoneHex: string, railHex?: string): void {
  const x = cx - w / 2;
  m.add(x, y0, 0, x + w, y0 + d, 0.12, (p) => {
    // Lower step (closer to street) and upper landing (against door)
    p.box(x + 0.01, y0 + d * 0.5, 0, w - 0.02, d * 0.5, 0.035, stoneHex, { top: stoneHex });
    p.box(x, y0, 0, w, d * 0.58, 0.068, stoneHex, { top: stoneHex });
    if (railHex && p.B >= 40) {
      const lw = Math.max(1, p.B * 0.01), rc = p.col(railHex, 0.9);
      for (const rx of [x + 0.012, x + w - 0.012]) {
        p.line(rx, y0 + 0.01, 0.12, rx, y0 + d - 0.01, 0.065, rc, lw);
        p.line(rx, y0 + d - 0.01, 0.02, rx, y0 + d - 0.01, 0.065, rc, lw);
      }
    }
  });
}

// ---- Yard Props (Hedges, Fences, Trees, Shrubs) -----------------------------------

// Trimmed hedge segment with non-overlapping ends so perimeter segments never form a cycle.
export function hedgeRun(
  m: HouseModel, x: number, y: number, w: number, d: number, h = 0.085, hex = '#4c8f44',
): void {
  m.box(x, y, 0, w, d, h, hex, { top: '#5da652' });
}

// Non-overlapping fence run along X or Y (using the runPiece discipline from farm-parts.ts).
export function yardFence(
  m: HouseModel, x0: number, y0: number, x1: number, y1: number,
  h: number, hex: string, posts = 4,
): void {
  const alongX = Math.abs(y1 - y0) < 1e-6;
  const pad = 0.014;
  const bx0 = alongX ? Math.min(x0, x1) : x0 - pad;
  const bx1 = alongX ? Math.max(x0, x1) : x0 + pad;
  const by0 = alongX ? y0 - pad : Math.min(y0, y1) + pad + 0.002;
  const by1 = alongX ? y0 + pad : Math.max(y0, y1) - pad - 0.002;
  if (bx1 <= bx0 || by1 <= by0) return;
  m.add(bx0, by0, 0, bx1, by1, h, (p) => {
    const lw = Math.max(1, p.B * 0.011), c = p.col(hex, 0.96);
    p.line(x0, y0, h * 0.45, x1, y1, h * 0.45, c, lw);
    p.line(x0, y0, h * 0.88, x1, y1, h * 0.88, c, lw);
    for (let k = 0; k <= posts; k++) {
      const t = k / posts;
      const px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
      p.line(px, py, 0, px, py, h, c, lw * 1.15);
    }
  });
}

// Yard tree using SpritePainter's native tree() primitive, sorted by a compact trunk box.
export function yardTree(m: HouseModel, x: number, y: number, kind: 0 | 1 | 2 | 3, scale: number, salt: number, z0 = 0): void {
  const r = 0.055;
  m.add(x - r, y - r, z0, x + r, y + r, z0 + 0.58 * scale, (p) => p.tree(x, y, kind, scale, salt, z0));
}

// Small rounded garden shrub or flower bush.
export function shrub(m: HouseModel, x: number, y: number, r: number, hex = '#4c9645', flowerHex?: string, z0 = 0): void {
  m.add(x - r, y - r, z0, x + r, y + r, z0 + r * 1.5, (p) => {
    p.blob(x, y, z0 + r * 0.65, r, hex);
    if (flowerHex && p.B >= 44) {
      p.disc(x - r * 0.3, y + r * 0.2, z0 + r * 1.05, r * 0.22, p.col(flowerHex, 1.05));
      p.disc(x + r * 0.28, y - r * 0.15, z0 + r * 1.1, r * 0.2, p.col(flowerHex, 1.0));
    }
  });
}

// Helper for computing shadow hulls directly from massing boxes when needed in tests.
export function shadowHullsFromBoxes(boxes: readonly (readonly [number, number, number, number, number])[]): number[][][] {
  return boxes.map(([a0, b0, a1, b1, h]) => {
    const sx = SHADOW_DX * h, sy = SHADOW_DY * h;
    return convexHull([
      [a0, b0], [a1, b0], [a1, b1], [a0, b1],
      [a0 + sx, b0 + sy], [a1 + sx, b0 + sy], [a1 + sx, b1 + sy], [a0 + sx, b1 + sy],
    ]) as number[][];
  });
}
