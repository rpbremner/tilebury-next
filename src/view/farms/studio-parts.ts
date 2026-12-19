/* Pieces of the Music Production Studio (studio.ts): the sheep farm's red barn, converted (a booth
   window in its front gable end with a singer at the microphone, a padded door under a red lamp,
   a vinyl record in the gable, acoustic foam on one long wall, a louvered cupola on the ridge and
   skylights), a glass control room beside it, a tour van and a tour bus, road cases, a satellite
   dish, an air conditioner, a little outdoor stage, strings of lights and cables on the ground.
   Each adds parts to a FarmModel in the building's local coordinates, as farm-parts.ts does. */
import { hash01 } from '../../core/util.js';
import { FACE_LEFT, FACE_RIGHT } from '../sprites.js';
import type { ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';
import { allSides, ctx, onWall, span, type Side } from './outcome-parts.ts';
import { drawSheep } from './sheep.ts';

const RED = '#b8432f', TRIM = '#f1ece2', ROOF = '#4c535c', LAMP = '#ff3b2f';
const FOAM = ['#3a3e48', '#474c59', '#7a2f45'];
const CLAD = '#3d424b', GLASS = '#5a7686';
// Booth light at night, top to bottom of the window.
const BOOTH = ['#ff6fb5', '#a46bff'];
// Control room light at night, and the meters on the console.
const ROOM = ['#ffd48a', '#ff9f5a'];
const METERS = ['#7ef06a', '#7ef06a', '#ffe14d', '#ff5a4a'];

const on = (p: Painter): boolean => p.night && p.lights;

// A vertical gradient across a wall from z1 (top) to z0, in screen space.
function wallGradient(p: Painter, side: Side, plane: number, u: number, z0: number, z1: number, top: string, bottom: string): CanvasGradient {
  const [x, y] = onWall(side, plane, u), g = ctx(p);
  const gr = g.createLinearGradient(0, p.Y(x, y, z1), 0, p.Y(x, y, z0));
  gr.addColorStop(0, top);
  gr.addColorStop(1, bottom);
  return gr;
}

// A point just out from a wall, for things that stand proud of it.
function proud(side: Side, plane: number, u: number, out: number): [number, number] {
  const s = side === 's' || side === 'e' ? 1 : -1;
  return side === 'n' || side === 's' ? [u, plane + s * out] : [plane + s * out, u];
}

// ---- The barn ------------------------------------------------------------------------------

export interface StudioBarnOpts {
  x: number; y: number; w: number; d: number; wallH: number; roofH: number;
  cupolas: readonly number[];   // y of each cupola along the ridge
  skylights: number;            // per side of the roof
}

// Where a cupola's top is, for the notes that pour out of it.
export function cupolaTop(o: StudioBarnOpts, cy: number): [number, number, number] {
  return [o.x + o.w / 2, cy, o.wallH + o.roofH + CUPOLA_H + 0.02];
}
const CUPOLA = 0.17, CUPOLA_H = 0.15;

// The booth window: the barn's big door opening, glazed, with a singer at the microphone (a sheep
// in headphones) and a pop screen. Magenta light at night when the studio is staffed.
function boothWindow(p: Painter, side: Side, plane: number, u0: number, u1: number, z0: number, z1: number): void {
  const shade = p.shadeOf(side), lit = on(p), w = u1 - u0;
  p.wall(side, plane, u0 - 0.022, u1 + 0.022, z0 - 0.022, z1 + 0.022, p.col(TRIM, shade));
  p.wall(side, plane, u0, u1, z0, z1, lit ? wallGradient(p, side, plane, u0, z0, z1, p.lit(BOOTH[0]), p.lit(BOOTH[1]))
    : wallGradient(p, side, plane, u0, z0, z1, p.col('#7f9cb0', shade), p.col('#3d5566', shade)));
  // Silhouettes inside: the microphone on its stand and the singer, a sheep in headphones.
  const ink = lit ? 'rgba(42,20,60,0.85)' : p.rgba('#1c2731', 0.68), lw = Math.max(1, p.B * 0.01);
  const um = u0 + w * 0.3, us = u0 + w * 0.56, zb = z0 + 0.005;
  const [mx, my] = onWall(side, plane, um);
  p.line(mx, my, zb, mx, my, zb + (z1 - z0) * 0.62, ink, lw);
  const [bx, by] = onWall(side, plane, um + w * 0.08);
  p.line(mx, my, zb + (z1 - z0) * 0.62, bx, by, zb + (z1 - z0) * 0.7, ink, lw);
  const g = ctx(p);
  const wool = (u: number, z: number, r: number) => {
    const [x, y] = onWall(side, plane, u);
    g.beginPath();
    g.arc(p.X(x, y), p.Y(x, y, z), r * p.S, 0, Math.PI * 2);
    g.fill();
  };
  g.fillStyle = ink;
  const zs = z0 + (z1 - z0) * 0.42, r = Math.min(0.05, w * 0.11);
  for (const [du, dz, k] of [[-0.9, -0.2, 0.9], [0, 0, 1.05], [0.9, -0.15, 0.9], [-0.4, 0.75, 0.8], [0.45, 0.7, 0.8]]) wool(us + du * r, zs + dz * r, r * k);
  wool(us - r * 1.4, zs + r * 1.15, r * 0.62);
  wool(um + w * 0.08, zb + (z1 - z0) * 0.7, r * 0.42);
  // Headphones: a band over the head and a cup.
  if (p.B >= 40) {
    const [hx, hy] = onWall(side, plane, us - r * 1.4);
    g.strokeStyle = ink;
    g.lineWidth = Math.max(1, p.B * 0.012);
    g.beginPath();
    g.arc(p.X(hx, hy), p.Y(hx, hy, zs + r * 1.15), r * 0.95 * p.S, Math.PI * 1.05, Math.PI * 1.95);
    g.stroke();
  }
  // Mullions and a streak of reflection by day.
  const mw = Math.max(1, p.B * 0.012), mc = p.col(TRIM, shade);
  for (const f of [1 / 3, 2 / 3]) {
    const [x, y] = onWall(side, plane, u0 + w * f);
    p.line(x, y, z0, x, y, z1, mc, mw);
  }
  if (!p.night) {
    const [ax, ay] = onWall(side, plane, u0 + w * 0.05), [cx, cy] = onWall(side, plane, u0 + w * 0.3);
    p.poly([ax, ay, z0 + (z1 - z0) * 0.55, cx, cy, z1 - 0.01, cx, cy, z1 - 0.06 * (z1 - z0) - 0.03, ax, ay, z0 + (z1 - z0) * 0.3], 'rgba(255,255,255,0.18)');
  }
}

// The padded studio door with a round window, and the red lamp over it: lit whenever the studio is
// recording, and glowing at night.
function studioDoor(p: Painter, side: Side, plane: number, u0: number, u1: number, top: number): void {
  const shade = p.shadeOf(side), lit = on(p), c = (u0 + u1) / 2;
  p.wall(side, plane, u0 - 0.018, u1 + 0.018, 0, top + 0.018, p.col(TRIM, shade));
  p.wall(side, plane, u0, u1, 0, top, p.col('#3b2b3d', shade));
  if (p.B >= 56) {
    const lw = Math.max(0.5, p.B * 0.004), col = p.rgba('#1f1520', 0.6);
    for (let k = 1; k < 4; k++) {
      const [x0, y0] = onWall(side, plane, u0), [x1, y1] = onWall(side, plane, u1), z = top * k / 4;
      p.line(x0, y0, z, x1, y1, z, col, lw);
    }
  }
  const [wx, wy] = onWall(side, plane, c);
  const g = ctx(p);
  g.beginPath();
  g.arc(p.X(wx, wy), p.Y(wx, wy, top * 0.72), Math.max(1, (u1 - u0) * 0.26 * p.S), 0, Math.PI * 2);
  g.fillStyle = lit ? p.lit('#ffcf8a') : p.col(GLASS, shade);
  g.fill();
  // The lamp: a red box on a bracket, with a glow round it at night.
  const lz = top + 0.045, hw = 0.042;
  const [lx, ly] = proud(side, plane, c, 0.022);
  if (lit) {
    const X = p.X(lx, ly), Y = p.Y(lx, ly, lz + 0.03), R = 0.2 * p.S;
    const gr = g.createRadialGradient(X, Y, 0, X, Y, R);
    gr.addColorStop(0, 'rgba(255,70,50,0.75)');
    gr.addColorStop(0.35, 'rgba(255,50,40,0.28)');
    gr.addColorStop(1, 'rgba(255,40,30,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(X, Y, R, 0, Math.PI * 2); g.fill();
  }
  const [bx, by] = side === 'n' || side === 's' ? [c - hw, Math.min(plane, ly)] : [Math.min(plane, lx), c - hw];
  const [bw, bd] = side === 'n' || side === 's' ? [2 * hw, 0.03] : [0.03, 2 * hw];
  p.box(bx, by, lz, bw, bd, 0.06, lit ? '#ff5a46' : LAMP, { glow: lit, top: lit ? '#ff8a76' : '#ff6a5c' });
  if (!lit) {
    const [hx, hy] = proud(side, plane, c - hw * 0.4, 0.032);
    p.disc(hx, hy, lz + 0.04, 0.012, 'rgba(255,235,225,0.85)');
  }
}

// Acoustic foam over a long wall: squares of charcoal and plum, their wedges crossing at close zoom.
function foamWall(p: Painter, side: Side, plane: number, lo: number, hi: number, z0: number, z1: number): void {
  const shade = p.shadeOf(side);
  p.wall(side, plane, lo - 0.02, hi + 0.02, z0 - 0.02, z1 + 0.02, p.col(TRIM, shade));
  p.wall(side, plane, lo, hi, z0, z1, p.col('#24262c', shade));
  const n = Math.max(2, Math.round((hi - lo) / 0.1)), m = Math.max(2, Math.round((z1 - z0) / 0.09));
  const cw = (hi - lo) / n, rh = (z1 - z0) / m, gap = 0.006, lw = Math.max(0.5, p.B * 0.004);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const a0 = lo + i * cw + gap, a1 = a0 + cw - 2 * gap, b0 = z0 + j * rh + gap, b1 = b0 + rh - 2 * gap;
      const h = hash01(i, j, Math.round(plane * 100) + 7);
      const hex = h < 0.14 ? FOAM[2] : FOAM[(i + j) & 1];
      p.wall(side, plane, a0, a1, b0, b1, p.col(hex, shade * (0.95 + h * 0.12)));
      if (p.B < 56) continue;
      const across = (i + j) & 1, col = p.rgba('#101115', 0.45);
      for (const f of [0.33, 0.66]) {
        if (across) {
          const [x0, y0] = onWall(side, plane, a0), [x1, y1] = onWall(side, plane, a1), z = b0 + (b1 - b0) * f;
          p.line(x0, y0, z, x1, y1, z, col, lw);
        } else {
          const [x, y] = onWall(side, plane, a0 + (a1 - a0) * f);
          p.line(x, y, b0, x, y, b1, col, lw);
        }
      }
    }
  }
}

// Small barn windows along a wall, lit in the studio's colors at night.
function barnWindows(p: Painter, side: Side, plane: number, lo: number, hi: number, z: number, skip: readonly (readonly [number, number])[]): void {
  const shade = p.shadeOf(side), n = Math.max(2, Math.round((hi - lo) / 0.28)), lights = ['#ffd27a', '#c39bff', '#ffd27a', '#ff9ad0'];
  for (let k = 0; k < n; k++) {
    const c = lo + (hi - lo) * (k + 0.5) / n;
    if (skip.some(([a, b]) => c > a && c < b)) continue;
    p.wall(side, plane, c - 0.055, c + 0.055, z - 0.01, z + 0.1, p.col(TRIM, shade));
    p.wall(side, plane, c - 0.042, c + 0.042, z, z + 0.09, on(p) ? p.lit(lights[k & 3]) : p.col('#3d4a52', shade));
  }
}

// An old barn door, kept, closed and braced, on a sliding rail.
function oldDoor(p: Painter, side: Side, plane: number, mid: number, half: number, top: number): void {
  const shade = p.shadeOf(side);
  p.wall(side, plane, mid - half - 0.015, mid + half + 0.015, 0, top + 0.02, p.col(TRIM, shade));
  p.wall(side, plane, mid - half, mid + half, 0, top, p.col('#8d3a2a', shade * 0.85));
  const lw = Math.max(1, p.B * 0.01), c = p.col(TRIM, shade);
  const pt = (u: number, z: number): [number, number, number] => [...onWall(side, plane, u), z];
  for (const [u0, z0, u1, z1] of [[mid - half, 0, mid, top], [mid, 0, mid - half, top], [mid, 0, mid + half, top], [mid + half, 0, mid, top]]) {
    p.line(...pt(u0, z0), ...pt(u1, z1), c, lw);
  }
  p.line(...pt(mid, 0), ...pt(mid, top), c, lw);
  p.line(...pt(mid - half - 0.05, top + 0.035), ...pt(mid + half + 0.05, top + 0.035), p.col('#3a3d42'), lw * 1.3);
}

export function studioBarn(m: FarmModel, o: StudioBarnOpts, shadows: ShadowBox[]): void {
  const { x, y, w, d, wallH } = o;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.03, p.col('#8f8a80', shade));
    if (side === 's') {
      const top = Math.min(0.27, wallH - 0.13);
      boothWindow(p, side, plane, lo + w * 0.1, lo + w * 0.6, 0.08, wallH - 0.08);
      studioDoor(p, side, plane, lo + w * 0.71, lo + w * 0.86, top);
    } else if (side === 'e') {
      foamWall(p, side, plane, lo + 0.08, hi - 0.08, 0.07, wallH - 0.07);
    } else if (side === 'w') {
      const mid = lo + (hi - lo) * 0.62, half = Math.min(0.17, (hi - lo) * 0.14);
      oldDoor(p, side, plane, mid, half, Math.min(0.3, wallH - 0.1));
      barnWindows(p, side, plane, lo + 0.04, hi - 0.04, wallH * 0.48, [[mid - half - 0.08, mid + half + 0.08]]);
    } else {
      oldDoor(p, side, plane, (lo + hi) / 2, Math.min(0.17, w * 0.24), Math.min(0.3, wallH - 0.1));
    }
  };
  m.box(x, y, 0, w, d, wallH, RED, { faces: allSides(face) });
  const ov = 0.04;
  m.add(x - ov, y - ov, wallH, x + w + ov, y + d + ov, wallH + o.roofH, (p) => {
    const end = gambrel(p, x, y, wallH, w, d, o.roofH, ROOF, RED, ov);
    if (end === 's') record(p, end, y + d, x + w / 2, wallH + o.roofH * 0.4, Math.min(w * 0.17, o.roofH * 0.3));
    else if (end === 'n') loftDoor(p, end, y, x + w / 2, wallH, o.roofH);
    skylights(p, o);
  });
  for (const cy of o.cupolas) cupola(m, x + w / 2, cy, wallH + o.roofH);
  shadows.push([x, y, w, d, wallH + o.roofH * 0.7]);
}

// A gambrel roof over (x, y, w, d) from height z, its ridge along y, as farm-parts.ts draws the
// barns' (copied here, as it isn't exported). Returns the side whose gable end it draws.
function gambrel(p: Painter, x: number, y: number, z: number, w: number, d: number, rh: number, roofHex: string, wallHex: string, o: number): Side {
  const r = p.vrect(x, y, w, d), A = r.a0, B = r.b0, W = r.a1 - r.a0, D = r.b1 - r.b0;
  const kn = 0.22, kz = 0.62, zt = z + rh, zk = z + rh * kz, g = ctx(p);
  const tw = Math.max(1, p.B * 0.011), tc = p.col(TRIM, 0.95);
  if (p.rot % 2 === 1) {
    const b1 = B + D * kn, bm = B + D / 2, b2 = B + D * (1 - kn);
    p.vpoly([A - o, B - o, z, A + W + o, B - o, z, A + W + o, b1, zk, A - o, b1, zk], p.col(roofHex, 0.66));
    p.vpoly([A - o, b1, zk, A + W + o, b1, zk, A + W + o, bm, zt, A - o, bm, zt], p.col(roofHex, 0.8));
    p.vpoly([A + W, B, z, A + W, b1, zk, A + W, bm, zt, A + W, b2, zk, A + W, B + D, z], p.col(wallHex, FACE_RIGHT));
    p.vpoly([A - o, bm, zt, A + W + o, bm, zt, A + W + o, b2, zk, A - o, b2, zk], p.col(roofHex, 1.0));
    p.vpoly([A - o, b2, zk, A + W + o, b2, zk, A + W + o, B + D + o, z, A - o, B + D + o, z], p.col(roofHex, 0.88));
    p.vquadL(B + D + o, A - o, A + W + o, z - 0.025, z, p.col(roofHex, 0.6));
    g.beginPath();
    g.moveTo(p.sx(A + W + o, B - o), p.sy(A + W + o, B - o, z));
    g.lineTo(p.sx(A + W + o, b1), p.sy(A + W + o, b1, zk));
    g.lineTo(p.sx(A + W + o, bm), p.sy(A + W + o, bm, zt));
    g.lineTo(p.sx(A + W + o, b2), p.sy(A + W + o, b2, zk));
    g.lineTo(p.sx(A + W + o, B + D + o), p.sy(A + W + o, B + D + o, z));
    g.strokeStyle = tc; g.lineWidth = tw; g.stroke();
    return p.right as Side;
  }
  const a1 = A + W * kn, am = A + W / 2, a2 = A + W * (1 - kn);
  p.vpoly([A - o, B - o, z, a1, B - o, zk, a1, B + D + o, zk, A - o, B + D + o, z], p.col(roofHex, 0.74));
  p.vpoly([a1, B - o, zk, am, B - o, zt, am, B + D + o, zt, a1, B + D + o, zk], p.col(roofHex, 0.98));
  p.vpoly([A, B + D, z, a1, B + D, zk, am, B + D, zt, a2, B + D, zk, A + W, B + D, z], p.col(wallHex, FACE_LEFT));
  p.vpoly([am, B - o, zt, a2, B - o, zk, a2, B + D + o, zk, am, B + D + o, zt], p.col(roofHex, 0.8));
  p.vpoly([a2, B - o, zk, A + W + o, B - o, z, A + W + o, B + D + o, z, a2, B + D + o, zk], p.col(roofHex, 0.66));
  p.vquadR(A + W + o, B - o, B + D + o, z - 0.025, z, p.col(roofHex, 0.5));
  g.beginPath();
  g.moveTo(p.sx(A - o, B + D + o), p.sy(A - o, B + D + o, z));
  g.lineTo(p.sx(a1, B + D + o), p.sy(a1, B + D + o, zk));
  g.lineTo(p.sx(am, B + D + o), p.sy(am, B + D + o, zt));
  g.lineTo(p.sx(a2, B + D + o), p.sy(a2, B + D + o, zk));
  g.lineTo(p.sx(A + W + o, B + D + o), p.sy(A + W + o, B + D + o, z));
  g.strokeStyle = tc; g.lineWidth = tw; g.stroke();
  return p.left as Side;
}

// The studio's sign, with no words: a vinyl record in the front gable, its label lit at night.
function record(p: Painter, side: Side, plane: number, u: number, zc: number, r: number): void {
  const ring = (rr: number, dz = 0): number[] => {
    const pts: number[] = [];
    for (let k = 0; k < 20; k++) {
      const t = k / 20 * Math.PI * 2, [x, y] = proud(side, plane, u + Math.cos(t) * rr, 0.004);
      pts.push(x, y, zc + dz + Math.sin(t) * rr);
    }
    return pts;
  };
  const shade = p.shadeOf(side), lit = on(p);
  p.poly(ring(r * 1.08), p.col(TRIM, shade));
  p.poly(ring(r), p.col('#1d1b22', 1));
  if (p.B >= 48) for (const k of [0.82, 0.64]) p.strokePoly(ring(r * k), p.rgba('#4a4752', 0.9), Math.max(0.5, p.B * 0.004), true);
  p.poly(ring(r * 0.4), lit ? p.lit('#ffcf4a') : p.col('#e8b23a', shade));
  p.poly(ring(r * 0.08), p.col('#1d1b22'));
  if (!p.night) {
    const g = ctx(p), [x, y] = proud(side, plane, u, 0.005);
    g.beginPath();
    g.ellipse(p.X(x, y) - r * p.S * 0.32, p.Y(x, y, zc + r * 0.45), r * p.S * 0.24, r * p.S * 0.1, -0.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fill();
  }
}

// The hay loft door in the back gable, kept from the farm.
function loftDoor(p: Painter, side: Side, plane: number, mid: number, z: number, rh: number): void {
  const shade = p.shadeOf(side), half = 0.07, z0 = z + rh * 0.12, z1 = z0 + rh * 0.42;
  p.wall(side, plane, mid - half - 0.012, mid + half + 0.012, z0 - 0.012, z1 + 0.012, p.col(TRIM, shade));
  p.wall(side, plane, mid - half, mid + half, z0, z1, p.col('#7d2a20', shade * 0.78));
}

// Skylights on the upper slopes of the roof, on the slope that faces the camera (the far one is
// hidden by the ridge), lit at night.
function skylights(p: Painter, o: StudioBarnOpts): void {
  if (!o.skylights) return;
  const east = p.A(1, 0) - p.A(0, 0) + p.Bv(1, 0) - p.Bv(0, 0) > 0;
  const zk = o.wallH + o.roofH * 0.62, zt = o.wallH + o.roofH, kn = 0.22;
  const xk = east ? o.x + o.w * (1 - kn) : o.x + o.w * kn, xr = o.x + o.w / 2;
  const at = (t: number): [number, number] => [xk + (xr - xk) * t, zk + (zt - zk) * t];
  const [x0, z0] = at(0.2), [x1, z1] = at(0.72), len = o.d / o.skylights, lit = on(p);
  for (let k = 0; k < o.skylights; k++) {
    const ya = o.y + len * k + len * 0.28, yb = o.y + len * (k + 1) - len * 0.28;
    p.poly([x0, ya, z0 + 0.006, x1, ya, z1 + 0.006, x1, yb, z1 + 0.006, x0, yb, z0 + 0.006], p.col('#2f3338'));
    const i = 0.018;
    p.poly([x0, ya + i, z0 + 0.01, x1, ya + i, z1 + 0.01, x1, yb - i, z1 + 0.01, x0, yb - i, z0 + 0.01],
      lit ? p.lit(k & 1 ? '#c9a2ff' : '#ffd98a') : p.col('#9fc4d8', 1.05));
  }
}

// A louvered cupola on the ridge, where the music comes out, with a note for a weather vane.
function cupola(m: FarmModel, cx: number, cy: number, zr: number): void {
  const c = CUPOLA, h = CUPOLA_H, z = zr - 0.05, x = cx - c / 2, y = cy - c / 2;
  const louvers = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, c, c), shade = p.shadeOf(side), lit = on(p);
    p.wall(side, plane, lo + 0.022, hi - 0.022, z + 0.06, z + h - 0.02, lit ? p.lit('#ffcf7a') : p.col('#2c2f35', shade));
    const lw = Math.max(1, p.B * 0.009), col = p.col(TRIM, shade * 0.92);
    for (let k = 0; k < 4; k++) {
      const zz = z + 0.07 + k * (h - 0.1) / 3.4;
      const [x0, y0] = onWall(side, plane, lo + 0.022), [x1, y1] = onWall(side, plane, hi - 0.022);
      p.line(x0, y0, zz, x1, y1, zz, col, lw);
    }
  };
  m.box(x, y, z, c, c, h, TRIM, { faces: allSides(louvers) });
  m.add(x - 0.03, y - 0.03, z + h, x + c + 0.03, y + c + 0.03, z + h + 0.2, (p) => {
    p.hipRoof(x, y, z + h, c, c, 0.09, ROOF, 0.025);
    const top = z + h + 0.09, lw = Math.max(1, p.B * 0.008), gold = p.col('#d9a93a');
    p.line(cx, cy, top, cx, cy, top + 0.08, p.col('#3a3d42'), lw);
    if (p.B < 40) return;
    // The vane: an eighth note in gold, in screen space so it reads from every side.
    const g = ctx(p), X = p.X(cx, cy), Y = p.Y(cx, cy, top + 0.085), u = p.B * 0.01;
    g.fillStyle = gold;
    g.beginPath(); g.ellipse(X - 2.2 * u, Y + 3.2 * u, 2.4 * u, 1.7 * u, -0.4, 0, Math.PI * 2); g.fill();
    g.fillRect(X - 0.2 * u, Y - 4.5 * u, Math.max(1, 0.9 * u), 7.8 * u);
    g.beginPath(); g.moveTo(X + 0.6 * u, Y - 4.5 * u); g.quadraticCurveTo(X + 4.5 * u, Y - 2.5 * u, X + 3 * u, Y + 0.5 * u);
    g.lineTo(X + 0.6 * u, Y - 2.2 * u); g.closePath(); g.fill();
  });
}

// ---- The control room ------------------------------------------------------------------------

export interface RoomOpts { x: number; y: number; w: number; d: number; h: number }

// A modern box of dark boards beside the barn, its front all glass: the control room, with the
// mixing desk and its meters, and the monitors on stands. Amber light at night.
export function controlRoom(m: FarmModel, o: RoomOpts, shadows: ShadowBox[]): void {
  const { x, y, w, d, h } = o;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side), lit = on(p);
    if (p.B >= 48) {
      const lw = Math.max(0.5, p.B * 0.004), col = p.rgba('#22252b', 0.5);
      for (let u = lo + 0.05; u < hi - 0.02; u += 0.05) {
        const [bx, by] = onWall(side, plane, u);
        p.line(bx, by, 0.02, bx, by, h - 0.02, col, lw);
      }
    }
    if (side === 's' || (side === 'w' && hi - lo > 0.5)) {
      const u0 = lo + 0.05, u1 = hi - 0.05, z0 = 0.05, z1 = h - 0.07;
      p.wall(side, plane, u0 - 0.015, u1 + 0.015, z0 - 0.015, z1 + 0.015, p.col('#2a2d33', shade));
      p.wall(side, plane, u0, u1, z0, z1, lit ? wallGradient(p, side, plane, u0, z0, z1, p.lit(ROOM[0]), p.lit(ROOM[1]))
        : wallGradient(p, side, plane, u0, z0, z1, p.col('#a9c6d6', shade), p.col(GLASS, shade)));
      if (side === 's') desk(p, side, plane, u0, u1, z0, z1);
      const n = Math.max(2, Math.round((u1 - u0) / 0.22)), mc = p.col('#2a2d33', shade), lw = Math.max(1, p.B * 0.01);
      for (let k = 1; k < n; k++) {
        const [mx, my] = onWall(side, plane, u0 + (u1 - u0) * k / n);
        p.line(mx, my, z0, mx, my, z1, mc, lw);
      }
    } else if (side === 'e' || side === 'w') {
      const u0 = lo + (hi - lo) * 0.3, u1 = lo + (hi - lo) * 0.7;
      p.wall(side, plane, u0, u1, h * 0.35, h - 0.08, lit ? p.lit(ROOM[0]) : p.col(GLASS, shade));
    }
  };
  m.box(x, y, 0, w, d, h, CLAD, { faces: allSides(face), top: '#5d636c' });
  m.add(x, y, h, x + w, y + d, h + 0.04, (p) => {
    p.flat(x + 0.03, y + 0.03, h + 0.001, w - 0.06, d - 0.06, p.col('#6f757e'));
    for (const [px, py, pw, pd] of [[x, y, w, 0.03], [x, y + d - 0.03, w, 0.03], [x, y, 0.03, d], [x + w - 0.03, y, 0.03, d]]) p.box(px, py, h, pw, pd, 0.035, '#33373e');
  });
  shadows.push([x, y, w, d, h]);
}

// The mixing desk seen through the glass: a sloped console with rows of meters, and a monitor
// speaker on a stand either side.
function desk(p: Painter, side: Side, plane: number, u0: number, u1: number, z0: number, z1: number): void {
  const lit = on(p), ink = lit ? 'rgba(40,24,30,0.88)' : p.rgba('#1c2731', 0.6), w = u1 - u0;
  const c0 = u0 + w * 0.18, c1 = u1 - w * 0.18, zt = z0 + (z1 - z0) * 0.42;
  const P = (u: number, z: number): number[] => [...onWall(side, plane, u), z];
  p.poly([...P(c0, z0), ...P(c1, z0), ...P(c1, zt), ...P(c0, zt - 0.02)], ink);
  for (const u of [u0 + w * 0.08, u1 - w * 0.08]) {
    const [sx, sy] = onWall(side, plane, u);
    p.line(sx, sy, z0, sx, sy, zt + 0.04, ink, Math.max(1, p.B * 0.008));
    p.poly([...P(u - 0.025, zt + 0.04), ...P(u + 0.025, zt + 0.04), ...P(u + 0.025, zt + 0.13), ...P(u - 0.025, zt + 0.13)], ink);
  }
  if (!lit || p.B < 40) return;
  const n = Math.max(4, Math.round((c1 - c0) / 0.03));
  for (let k = 0; k < n; k++) {
    const u = c0 + (c1 - c0) * (k + 0.5) / n, lvl = 1 + Math.floor(hash01(k, 3, 17) * 3);
    for (let j = 0; j < lvl; j++) {
      const z = zt - 0.035 + j * 0.016;
      p.wall(side, plane, u - 0.006, u + 0.006, z, z + 0.01, METERS[j]);
    }
  }
}

// ---- Yard things -------------------------------------------------------------------------------

// A tour van, lengthwise along x or y, its cab at the high end when `noseHi`: a two-tone body with
// a stripe, a roof rack with a case on it, and its back doors.
export function van(m: FarmModel, x: number, y: number, alongX: boolean, noseHi: boolean, body: string, stripe: string, shadows: ShadowBox[]): void {
  const L = 0.5, W = 0.22, H = 0.2, w = alongX ? L : W, d = alongX ? W : L;
  const front: Side = alongX ? (noseHi ? 'e' : 'w') : (noseHi ? 's' : 'n');
  const back: Side = alongX ? (noseHi ? 'w' : 'e') : (noseHi ? 'n' : 's');
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side), long = hi - lo > 0.3;
    p.wall(side, plane, lo, hi, 0.035, 0.06, p.col('#2f3237', shade));
    if (long) {
      p.wall(side, plane, lo, hi, 0.1, 0.135, p.col(stripe, shade));
      p.wall(side, plane, lo, hi, 0.135, 0.15, p.col('#ffd24a', shade));
      const cab = noseHi ? hi - 0.13 : lo + 0.13, [c0, c1] = noseHi ? [cab + 0.015, hi - 0.03] : [lo + 0.03, cab - 0.015];
      p.wall(side, plane, c0, c1, 0.16, 0.215, p.night ? p.col('#33404c') : p.col('#7fa6c0', shade * 1.05));
      for (const u of [lo + 0.09, hi - 0.09]) p.wall(side, plane, u - 0.04, u + 0.04, 0, 0.05, p.col('#202226'));
    } else if (side === front) {
      p.wall(side, plane, lo + 0.025, hi - 0.025, 0.15, 0.215, p.night ? p.col('#33404c') : p.col('#7fa6c0', shade * 1.05));
      p.wall(side, plane, lo + 0.03, hi - 0.03, 0.07, 0.095, p.col('#9aa0a8', shade));
    } else if (side === back) {
      const mid = (lo + hi) / 2, [ax, ay] = onWall(side, plane, mid);
      p.line(ax, ay, 0.06, ax, ay, 0.22, p.col('#2f3237', shade), Math.max(1, p.B * 0.006));
      p.wall(side, plane, lo + 0.03, mid - 0.02, 0.15, 0.2, p.night ? p.col('#33404c') : p.col('#7fa6c0', shade));
      p.wall(side, plane, mid + 0.02, hi - 0.03, 0.15, 0.2, p.night ? p.col('#33404c') : p.col('#7fa6c0', shade));
    }
  };
  m.box(x, y, 0.03, w, d, H, body, { faces: allSides(face), top: '#f2f0ea' });
  const rx = alongX ? x + 0.12 : x + 0.03, ry = alongX ? y + 0.03 : y + 0.12;
  const rw = alongX ? L - 0.24 : W - 0.06, rd = alongX ? W - 0.06 : L - 0.24;
  m.add(rx, ry, 0.03 + H, rx + rw, ry + rd, 0.03 + H + 0.08, (p) => {
    p.box(rx, ry, 0.03 + H, rw, rd, 0.012, '#3a3d42');
    const k = 0.03, [bx, by, bw, bd] = alongX ? [rx + k, ry + k * 0.6, rw * 0.55, rd - k * 1.2] : [rx + k * 0.6, ry + k, rw - k * 1.2, rd * 0.55];
    p.box(bx, by, 0.03 + H + 0.012, bw, bd, 0.06, '#2a2c32', { top: '#3c4049' });
  });
  shadows.push([x, y, w, d, H + 0.03]);
}

// A tour bus, lengthwise along y with its nose to the north: a long body with a wave of color
// down its side, tinted windows and a door near the front on the west side.
export function tourBus(m: FarmModel, x: number, y: number, len: number, shadows: ShadowBox[]): void {
  const W = 0.3, H = 0.3;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, W, len), shade = p.shadeOf(side), lit = on(p);
    p.wall(side, plane, lo, hi, 0.035, 0.065, p.col('#2a2c31', shade));
    if (side === 'e' || side === 'w') {
      // The wave down its side.
      const pts: number[] = [], n = 16;
      for (let k = 0; k <= n; k++) {
        const u = lo + (hi - lo) * k / n, [wx, wy] = proud(side, plane, u, 0.002);
        pts.push(wx, wy, 0.13 + 0.035 * Math.sin(k / n * Math.PI * 3));
      }
      for (let k = n; k >= 0; k--) { const [wx, wy] = proud(side, plane, lo + (hi - lo) * k / n, 0.002); pts.push(wx, wy, 0.07); }
      p.poly(pts, p.col('#ff4f8b', shade));
      const pts2: number[] = [];
      for (let k = 0; k <= n; k++) {
        const u = lo + (hi - lo) * k / n, [wx, wy] = proud(side, plane, u, 0.003);
        pts2.push(wx, wy, 0.13 + 0.035 * Math.sin(k / n * Math.PI * 3));
      }
      for (let k = n; k >= 0; k--) {
        const u = lo + (hi - lo) * k / n, [wx, wy] = proud(side, plane, u, 0.003);
        pts2.push(wx, wy, 0.105 + 0.035 * Math.sin(k / n * Math.PI * 3 + 0.6));
      }
      p.poly(pts2, p.col('#ffd24a', shade));
      const wn = Math.max(3, Math.round((hi - lo) / 0.16));
      for (let k = 0; k < wn; k++) {
        const u = lo + 0.06 + (hi - lo - 0.12) * (k + 0.5) / wn;
        p.wall(side, plane, u - 0.05, u + 0.05, 0.19, 0.26, lit && k % 3 === 1 ? p.lit('#ffcf8a') : p.col(p.night ? '#2b333c' : '#3c4a56', shade));
      }
      for (const u of [lo + 0.12, hi - 0.16]) p.wall(side, plane, u - 0.05, u + 0.05, 0, 0.06, p.col('#1e2024'));
      if (side === 'w') p.wall(side, plane, lo + 0.04, lo + 0.1, 0.04, 0.26, p.col('#2f3a44', shade));
    } else if (side === 'n') {
      p.wall(side, plane, lo + 0.03, hi - 0.03, 0.17, 0.27, p.night ? p.col('#2b333c') : p.col('#7fa6c0', shade));
    }
  };
  m.box(x, y, 0.03, W, len, H, '#f4f1ea', { faces: allSides(face), top: '#e4e1da' });
  m.box(x + 0.06, y + len * 0.55, 0.03 + H, W - 0.12, len * 0.25, 0.04, '#b9bec4');
  shadows.push([x, y, W, len, H + 0.03]);
}

// Road cases: black boxes with metal edges, in a stack [dx, dy, w, d, h, z] from (x, y).
export function roadCases(m: FarmModel, x: number, y: number, stack: readonly (readonly [number, number, number, number, number, number])[], shadows: ShadowBox[]): void {
  for (const [dx, dy, w, d, h, z] of stack) {
    const bx = x + dx, by = y + dy;
    const rim = (p: Painter, side: Side) => {
      const [plane, lo, hi] = span(side, bx, by, w, d), shade = p.shadeOf(side);
      p.wall(side, plane, lo, hi, z + h - 0.018, z + h - 0.01, p.col('#aab0b8', shade));
      if (p.B < 48) return;
      for (const u of [lo + 0.008, hi - 0.008]) {
        const [cx, cy] = onWall(side, plane, u);
        p.line(cx, cy, z, cx, cy, z + h, p.col('#9aa0a8', shade), Math.max(0.6, p.B * 0.006));
      }
      const [hx, hy] = onWall(side, plane, (lo + hi) / 2);
      p.line(hx, hy, z + h * 0.45, hx, hy, z + h * 0.6, p.col('#c9ced4', shade), Math.max(0.8, p.B * 0.012));
    };
    m.box(bx, by, z, w, d, h, '#2a2c32', { faces: allSides(rim), top: '#3a3d45' });
    shadows.push([bx, by, w, d, z + h]);
  }
}

// A satellite dish on a short post at height z, turned to the southern sky.
export function satelliteDish(m: FarmModel, x: number, y: number, z: number, r: number, shadows: ShadowBox[]): void {
  m.add(x - r, y - r, z, x + r, y + r, z + r * 2.4, (p) => {
    const g = ctx(p), lw = Math.max(1, p.B * 0.01);
    p.line(x, y, z, x, y, z + r * 0.9, p.col('#5b6068'), lw * 1.4);
    const X = p.X(x, y), Y = p.Y(x, y, z + r * 1.35), R = r * p.S * 1.25;
    // The bowl, tipped back: an ellipse lit from the left, and its rim.
    const gr = g.createLinearGradient(X - R, Y - R, X + R, Y + R);
    gr.addColorStop(0, p.col('#f4f5f2', 1.05));
    gr.addColorStop(1, p.col('#b5bac0', 0.85));
    g.save();
    g.translate(X, Y);
    g.rotate(-0.55);
    g.beginPath(); g.ellipse(0, 0, R, R * 0.62, 0, 0, Math.PI * 2);
    g.fillStyle = gr; g.fill();
    g.strokeStyle = p.col('#8d939a'); g.lineWidth = Math.max(0.8, p.B * 0.007); g.stroke();
    g.beginPath(); g.ellipse(R * 0.08, R * 0.06, R * 0.7, R * 0.4, 0, 0, Math.PI * 2);
    g.fillStyle = p.rgba('#ffffff', p.night ? 0.05 : 0.25); g.fill();
    // The arm and the receiver at its end.
    g.strokeStyle = p.col('#6d737b'); g.lineWidth = lw;
    g.beginPath(); g.moveTo(0, R * 0.55); g.lineTo(R * 0.25, -R * 0.75); g.stroke();
    g.fillStyle = p.col('#4a4f57');
    g.fillRect(R * 0.18, -R * 0.92, R * 0.2, R * 0.22);
    if (on(p)) {
      g.fillStyle = '#ff4a3a';
      g.beginPath(); g.arc(R * 0.28, -R * 0.98, Math.max(1, p.B * 0.012), 0, Math.PI * 2); g.fill();
    }
    g.restore();
  });
  shadows.push([x - r * 0.6, y - r * 0.6, r * 1.2, r * 1.2, r * 2]);
}

// An air conditioner on a pad, its fan grille on top.
export function airCon(m: FarmModel, x: number, y: number): void {
  m.box(x - 0.01, y - 0.01, 0, 0.2, 0.16, 0.02, '#b8b3a8');
  m.add(x, y, 0.02, x + 0.18, y + 0.14, 0.16, (p) => {
    p.box(x, y, 0.02, 0.18, 0.14, 0.12, '#d9dcdf', { top: '#e6e8ea' });
    p.disc(x + 0.09, y + 0.07, 0.141, 0.055, p.col('#5c6168'));
    p.disc(x + 0.09, y + 0.07, 0.142, 0.018, p.col('#9aa0a8'));
  });
}

// A cable lying on the ground through world points [x, y, ...], drawn with the ground.
export function cable(p: Painter, pts: readonly number[], hex: string): void {
  const g = ctx(p);
  g.beginPath();
  g.moveTo(p.X(pts[0], pts[1]), p.Y(pts[0], pts[1], 0.006));
  for (let k = 2; k + 3 < pts.length; k += 4) {
    g.quadraticCurveTo(p.X(pts[k], pts[k + 1]), p.Y(pts[k], pts[k + 1], 0.006), p.X(pts[k + 2], pts[k + 3]), p.Y(pts[k + 2], pts[k + 3], 0.006));
  }
  g.strokeStyle = p.col(hex);
  g.lineWidth = Math.max(1, p.B * 0.012);
  g.lineCap = 'round';
  g.stroke();
  g.lineCap = 'butt';
}

// A little outdoor stage facing south: a plank deck, a speaker stack at each back corner, an amp,
// a microphone at the front, and a bar of colored spotlights along the back, lit at night.
export function stage(m: FarmModel, x: number, y: number, w: number, d: number, shadows: ShadowBox[]): void {
  const H = 0.07;
  const deck = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, H, p.col('#2b2d33', shade));
    if (p.B < 48) return;
    for (let u = lo + 0.06; u < hi - 0.02; u += 0.06) {
      const [bx, by] = onWall(side, plane, u);
      p.line(bx, by, 0, bx, by, H, p.rgba('#16171b', 0.6), Math.max(0.5, p.B * 0.004));
    }
  };
  m.box(x, y, 0, w, d, H, '#9c7448', { faces: allSides(deck), top: '#b58a58' });
  const spk = (p: Painter, side: Side, bx: number, by: number, bw: number, bd: number, h: number) => {
    if (side !== 's') return;
    const [plane, lo, hi] = span(side, bx, by, bw, bd), c = (lo + hi) / 2;
    for (const z of [H + h * 0.3, H + h * 0.72]) {
        const [cx, cy] = proud(side, plane, c, 0.003), g = ctx(p);
      g.beginPath();
      g.ellipse(p.X(cx, cy), p.Y(cx, cy, z), (hi - lo) * 0.32 * p.S, (hi - lo) * 0.32 * p.S, 0, 0, Math.PI * 2);
      g.fillStyle = p.col('#5b5f68', p.shadeOf(side));
      g.fill();
    }
  };
  for (const bx of [x + 0.02, x + w - 0.13]) {
    const by = y + 0.02, h = 0.2;
    m.box(bx, by, H, 0.11, 0.09, h, '#24262b', { faces: { s: (p: Painter, s: Side) => spk(p, s, bx, by, 0.11, 0.09, h) }, top: '#33363d' });
  }
  m.box(x + w / 2 - 0.08, y + 0.03, H, 0.16, 0.07, 0.09, '#2a2c32', { top: '#c9b48a' });
  const mx = x + w / 2, my = y + d - 0.06;
  // The band: a sheep at the microphone and two backing singers, each sorted by a box round the
  // middle of its body so that it stays clear of its neighbors' and the stage gear's.
  for (const [sx, sy, k] of [[x + w * 0.24, y + d * 0.52, 0.82], [x + w * 0.76, y + d * 0.52, 0.82], [mx, my - 0.11, 1]] as const) {
    m.add(sx - 0.06, sy - 0.06, H, sx + 0.06, sy + 0.06, H + 0.15, (p) => drawSheep(p, sx, sy, H, Math.PI / 2, { pose: 'stand', scale: k }));
  }
  m.add(mx - 0.03, my - 0.03, H, mx + 0.03, my + 0.03, H + 0.2, (p) => {
    p.line(mx, my, H, mx, my, H + 0.17, p.col('#3a3d42'), Math.max(1, p.B * 0.008));
    p.blob(mx, my, H + 0.18, 0.014, '#c9ced4');
  });
  m.add(x, y, H + 0.2, x + w, y + 0.03, H + 0.27, (p) => {
    p.line(x + 0.02, y + 0.015, H + 0.25, x + w - 0.02, y + 0.015, H + 0.25, p.col('#3a3d42'), Math.max(1, p.B * 0.01));
    const cols = ['#ff4f8b', '#3ec7ff', '#ffc93c', '#7ee35a'];
    for (let k = 0; k < 4; k++) {
      const lx = x + w * (k + 0.5) / 4;
      if (on(p)) {
        p.disc(lx, y + d * 0.55, H + 0.002, 0.09, `${cols[k]}55`);
        p.disc(lx, y + 0.03, H + 0.235, 0.02, p.lit(cols[k]));
      } else {
        p.disc(lx, y + 0.03, H + 0.235, 0.018, p.col('#2a2c32'));
      }
    }
  });
  // The poles are boxed up to the bar they hold, not into it, so the two always sort.
  for (const lx of [x + 0.02, x + w - 0.02]) m.add(lx - 0.01, y, H, lx + 0.01, y + 0.02, H + 0.2, (p) => p.line(lx, y + 0.015, H, lx, y + 0.015, H + 0.25, p.col('#3a3d42'), Math.max(1, p.B * 0.01)));
  shadows.push([x, y, w, d, H], [x + 0.02, y + 0.02, w - 0.04, 0.09, H + 0.2]);
}

// A string of colored bulbs sagging from (x0, y0, z0) to (x1, y1, z1), in short parts so that
// what stands under it sorts against it, with a pole at either end that needs one. The bulbs glow
// at night when the studio is staffed.
const BULBS = ['#ff6b5e', '#ffd84a', '#62d0ff', '#8be06b', '#ff9ad5'];
export function festoon(m: FarmModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, poles: readonly boolean[]): void {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / 0.15)), sag = 0.05 + len * 0.025;
  const at = (t: number): [number, number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - sag * 4 * t * (1 - t)];
  for (const [px, py, pz, has] of [[x0, y0, z0, poles[0]], [x1, y1, z1, poles[1]]] as const) {
    if (!has) continue;
    m.add(px - 0.02, py - 0.02, 0, px + 0.02, py + 0.02, pz + 0.03, (p) => p.line(px, py, 0, px, py, pz + 0.02, p.col('#4a4038'), Math.max(1, p.B * 0.01)));
  }
  for (let k = 0; k < n; k++) {
    const a = at(k / n), b = at((k + 1) / n), c = at((k + 0.5) / n);
    // Pieces touch end to end without overlapping, so they always sort by position; only a piece
    // with no width across x or y gets a little.
    const lx = Math.min(a[0], b[0]), hx = Math.max(a[0], b[0]), ly = Math.min(a[1], b[1]), hy = Math.max(a[1], b[1]);
    const px = hx - lx < 0.02 ? 0.01 : 0, py = hy - ly < 0.02 ? 0.01 : 0;
    m.add(lx - px, ly - py, Math.min(a[2], b[2], c[2]) - 0.03, hx + px, hy + py, Math.max(a[2], b[2]) + 0.01, (p) => {
      p.strokePoly([...a, ...c, ...b], p.night ? p.col('#2e2a26') : p.rgba('#3d3a35', 0.75), Math.max(0.6, p.B * 0.005), false);
      const g = ctx(p), X = p.X(c[0], c[1]), Y = p.Y(c[0], c[1], c[2] - 0.014), r = Math.max(0.012 * p.S, 0.9), hex = BULBS[k % BULBS.length];
      if (on(p)) {
        g.fillStyle = 'rgba(255,222,160,0.32)';
        g.beginPath(); g.arc(X, Y, r * 3, 0, Math.PI * 2); g.fill();
        g.fillStyle = p.lit(hex, 1.1);
      } else {
        g.fillStyle = p.night ? p.col('#6d6a63') : p.col(hex, 0.92);
      }
      g.beginPath(); g.arc(X, Y, r, 0, Math.PI * 2); g.fill();
    });
  }
}

// A red pool of light on the ground under the studio lamp at night.
export function redPool(p: Painter, x: number, y: number, r: number): void {
  if (on(p)) p.disc(x, y, 0.0045, r, 'rgba(255,70,50,0.16)');
}
