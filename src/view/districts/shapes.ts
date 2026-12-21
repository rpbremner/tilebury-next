/* Solid shapes for sculpture and fountains: a small mesh of flat facets (plates swept along a path,
   solids of revolution, any convex solid from its corners) painted with the town's face shading.
   Facets turned away from the camera are skipped and the rest are painted back to front, which
   suits the single, compact objects these are (an arch, a cube on its corner, a ring of steel,
   a fountain's bowls), each drawn inside one part. */
import type { Painter } from '../farms/model.ts';
import { FACE_LEFT, FACE_RIGHT, FACE_TOP } from '../sprites.js';
import { ctx } from './kit.ts';

// The view direction toward the viewer in view-local (a, b, z): (1, 1, 1 / (2 ZK)).
const VZ = 0.8165;

interface Facet {
  readonly pts: readonly number[];
  readonly n: readonly [number, number, number];
  readonly c: readonly [number, number, number];
  readonly hex: string;
  readonly f: number;
  readonly a: number;
  readonly lit: boolean;
}

export interface MeshPaint {
  readonly contrast?: number;                          // above 1 widens the shading, for polished metal
  readonly glow?: readonly [number, number];           // at night, lit by uplights from height z0 (bright) to z1 (dim)
}

// A lit color at opacity a: not darkened at night.
function litRgba(hex: string, a: number, f: number): string {
  const v = parseInt(hex.slice(1), 16), k = (s: number) => Math.min(255, Math.round(((v >> s) & 255) * f));
  return `rgba(${k(16)},${k(8)},${k(0)},${a})`;
}

export class Mesh {
  readonly facets: Facet[] = [];

  // A flat face through [x, y, z, ...], its normal turned away from (rx, ry, rz) inside the solid;
  // a face level with that point faces up. `f` scales its shade, `a` is its opacity and `lit`
  // keeps its own color at night (lit water, a lamp).
  face(pts: readonly number[], hex: string, rx: number, ry: number, rz: number, f = 1, a = 1, lit = false): this {
    const n = pts.length / 3;
    let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = pts[3 * i], y0 = pts[3 * i + 1], z0 = pts[3 * i + 2], x1 = pts[3 * j], y1 = pts[3 * j + 1], z1 = pts[3 * j + 2];
      nx += (y0 - y1) * (z0 + z1); ny += (z0 - z1) * (x0 + x1); nz += (x0 - x1) * (y0 + y1);
      cx += x0; cy += y0; cz += z0;
    }
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-12) return this;
    nx /= len; ny /= len; nz /= len; cx /= n; cy /= n; cz /= n;
    const out = nx * (cx - rx) + ny * (cy - ry) + nz * (cz - rz);
    if (out < -1e-9 || (Math.abs(out) <= 1e-9 && nz < 0)) { nx = -nx; ny = -ny; nz = -nz; }
    this.facets.push({ pts, n: [nx, ny, nz], c: [cx, cy, cz], hex, f, a, lit });
    return this;
  }

  // A plate swept along `path` [u, z, ...] in the vertical plane through (ox, oy) that runs along
  // the unit direction (dx, dy): `w` wide across the path within the plane and `t` thick out of it,
  // fixed or per point. A closed path makes a ring.
  plate(ox: number, oy: number, dx: number, dy: number, path: readonly number[], w: number | readonly number[], t: number | readonly number[],
    hex: string, closed = false, f = 1): this {
    const n = path.length / 2, W = (i: number) => (typeof w === 'number' ? w : w[i]), T = (i: number) => (typeof t === 'number' ? t : t[i]);
    const at = (u: number, z: number, s: number): [number, number, number] => [ox + dx * u - dy * s, oy + dy * u + dx * s, z];
    const corners: [number, number, number][][] = [];
    for (let i = 0; i < n; i++) {
      const prev = closed ? (i - 1 + n) % n : Math.max(0, i - 1), next = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
      let tu = path[2 * next] - path[2 * prev], tz = path[2 * next + 1] - path[2 * prev + 1];
      const tl = Math.hypot(tu, tz) || 1;
      tu /= tl; tz /= tl;
      const nu = -tz, nz = tu, hw = W(i) / 2, ht = T(i) / 2, u = path[2 * i], z = path[2 * i + 1];
      corners.push([at(u + nu * hw, z + nz * hw, ht), at(u + nu * hw, z + nz * hw, -ht), at(u - nu * hw, z - nz * hw, -ht), at(u - nu * hw, z - nz * hw, ht)]);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n, a = corners[i], b = corners[j];
      const [rx, ry, rz] = at((path[2 * i] + path[2 * j]) / 2, (path[2 * i + 1] + path[2 * j + 1]) / 2, 0);
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) & 3;
        this.face([...a[k], ...b[k], ...b[k2], ...a[k2]], hex, rx, ry, rz, f);
      }
    }
    if (!closed) {
      for (const [i, inward] of [[0, 1], [n - 1, n - 2]] as const) {
        const [rx, ry, rz] = at(path[2 * inward], path[2 * inward + 1], 0);
        this.face(corners[i].flat(), hex, rx, ry, rz, f);
      }
    }
    return this;
  }

  // A solid of revolution about the vertical axis through (cx, cy): `profile` [r, z, ...] from the
  // bottom up, `n` facets around (between angles `from` and `to`), a flat top with `cap` (in its
  // own color if a string). `folds` darkens every other facet (cloth, falling water).
  revolve(cx: number, cy: number, profile: readonly number[], n: number, hex: string,
    o: { cap?: boolean | string; folds?: number; f?: number; a?: number; lit?: boolean; from?: number; to?: number } = {}): this {
    const m = profile.length / 2, f = o.f ?? 1, a = o.a ?? 1, lit = !!o.lit, from = o.from ?? 0, to = o.to ?? Math.PI * 2;
    const ang = (s: number) => from + (to - from) * s / n;
    for (let k = 0; k + 1 < m; k++) {
      const r0 = profile[2 * k], z0 = profile[2 * k + 1], r1 = profile[2 * k + 2], z1 = profile[2 * k + 3];
      for (let s = 0; s < n; s++) {
        const a0 = ang(s), a1 = ang(s + 1), c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        this.face([cx + c0 * r0, cy + s0 * r0, z0, cx + c1 * r0, cy + s1 * r0, z0, cx + c1 * r1, cy + s1 * r1, z1, cx + c0 * r1, cy + s0 * r1, z1],
          hex, cx, cy, (z0 + z1) / 2, f * (o.folds && s % 2 ? o.folds : 1), a, lit);
      }
    }
    if (o.cap) {
      const r = profile[2 * m - 2], z = profile[2 * m - 1], pts: number[] = [];
      for (let s = 0; s < n; s++) pts.push(cx + Math.cos(ang(s)) * r, cy + Math.sin(ang(s)) * r, z);
      this.face(pts, typeof o.cap === 'string' ? o.cap : hex, cx, cy, z - 1, f, a, lit);
    }
    return this;
  }

  // A flat disc of radius r at height z (a water surface), facing up.
  disc(cx: number, cy: number, z: number, r: number, n: number, hex: string, lit = false, a = 1): this {
    const pts: number[] = [];
    for (let s = 0; s < n; s++) pts.push(cx + Math.cos((s / n) * Math.PI * 2) * r, cy + Math.sin((s / n) * Math.PI * 2) * r, z);
    return this.face(pts, hex, cx, cy, z - 1, 1, a, lit);
  }

  // A convex solid from its corners and its faces (each a loop of corner indices).
  solid(corners: readonly (readonly [number, number, number])[], faces: readonly (readonly number[])[], hex: string | readonly string[], f = 1): this {
    let rx = 0, ry = 0, rz = 0;
    for (const [x, y, z] of corners) { rx += x; ry += y; rz += z; }
    rx /= corners.length; ry /= corners.length; rz /= corners.length;
    faces.forEach((loop, i) => this.face(loop.flatMap((k) => corners[k]), typeof hex === 'string' ? hex : hex[i % hex.length], rx, ry, rz, f));
    return this;
  }

  draw(p: Painter, o: MeshPaint = {}): void {
    const o0a = p.A(0, 0), o0b = p.Bv(0, 0);
    const ax = p.A(1, 0) - o0a, ay = p.A(0, 1) - o0a, bx = p.Bv(1, 0) - o0b, by = p.Bv(0, 1) - o0b;
    const shown: { d: number; q: Facet; s: number }[] = [];
    for (const q of this.facets) {
      const [nx, ny, nz] = q.n, na = ax * nx + ay * ny, nb = bx * nx + by * ny;
      if (na + nb + VZ * nz <= 1e-6) continue;
      const wa = Math.max(0, na), wb = Math.max(0, nb), wz = Math.max(0, nz), sum = wa + wb + wz;
      let s = sum > 1e-9 ? (wa * FACE_RIGHT + wb * FACE_LEFT + wz * FACE_TOP) / sum : FACE_LEFT;
      if (nz < 0) s *= 1 + 0.35 * nz;
      if (o.contrast) s = 1 + (s - 0.9) * o.contrast;
      shown.push({ d: p.A(q.c[0], q.c[1]) + p.Bv(q.c[0], q.c[1]) + VZ * q.c[2], q, s: s * q.f });
    }
    shown.sort((u, v) => u.d - v.d);
    const g = ctx(p), lw = Math.max(0.4, p.B * 0.004), glow = p.night && o.glow;
    for (const { q, s } of shown) {
      let fill: string;
      if (glow && !q.lit) {
        const [z0, z1] = o.glow!, t = Math.min(1, Math.max(0, (q.c[2] - z0) / (z1 - z0 || 1)));
        fill = q.a < 1 ? litRgba(q.hex, q.a, s * (0.78 - 0.36 * t)) : p.lit(q.hex, s * (0.78 - 0.36 * t));
      } else if (q.lit && p.night) fill = q.a < 1 ? litRgba(q.hex, q.a, s) : p.lit(q.hex, s);
      else fill = q.a < 1 ? p.rgba(q.hex, q.a, s) : p.col(q.hex, s);
      g.beginPath();
      for (let i = 0; i < q.pts.length; i += 3) {
        const X = p.X(q.pts[i], q.pts[i + 1]), Y = p.Y(q.pts[i], q.pts[i + 1], q.pts[i + 2]);
        if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
      }
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      if (q.a >= 1) {
        g.strokeStyle = fill;
        g.lineWidth = lw;
        g.stroke();
      }
    }
  }
}

// A circle of n points [r cos, r sin] scaled into a path [u, z, ...] round (0, zc): a ring for plate().
export function ringPath(rx: number, rz: number, zc: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) { const t = (k / n) * Math.PI * 2; out.push(Math.cos(t) * rx, zc + Math.sin(t) * rz); }
  return out;
}

// The eight corners and six faces of a box centered on the origin, w by d by h, for solid().
export const BOX_FACES: readonly (readonly number[])[] = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]];
export function boxCorners(w: number, d: number, h: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let k = 0; k < 8; k++) out.push([(k & 1 ? 0.5 : -0.5) * w, (k & 2 ? 0.5 : -0.5) * d, (k & 4 ? 0.5 : -0.5) * h]);
  return out;
}
