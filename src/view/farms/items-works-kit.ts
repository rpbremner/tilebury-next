/* Shared pieces for the work and civic items (items-works-*.ts): shapes in the sheep's back
   frame for the carried forms, and gradients and outlines for the icons. */
import { INK } from './item-model.ts';
import type { Painter } from './model.ts';

export type At = (u: number, v: number) => [number, number];
type Stops = readonly (readonly [number, string])[];

// ---- Carrying -----------------------------------------------------------------------------

// Which sides of the back face the viewer: fu is 1 when the sheep's front (+u) does, fv is 1
// when its +v side does, and -1 otherwise. Directions of travel are quarter turns.
export function facing(angle: number): { fu: number; fv: number } {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { fu: c + s >= 0 ? 1 : -1, fv: c - s >= 0 ? 1 : -1 };
}

// A line width of w world units at the sheep's scale, never under a pixel.
export function pw(p: Painter, k: number, w: number): number {
  return Math.max(1, p.B * k * w);
}

// The radius of a dot of r world units at the sheep's scale, never under about a pixel across.
export function dot(p: Painter, k: number, r: number): number {
  return Math.max(r * k, 0.6 / p.S);
}

// A box in the back's frame, corners (u0, v0) and (u1, v1), from z up by h. Directions of travel
// are quarter turns, so the box stays square to the world's axes.
export function uBox(p: Painter, at: At, u0: number, v0: number, u1: number, v1: number, z: number, h: number,
  hex: string, top?: string): void {
  const [ax, ay] = at(u0, v0), [bx, by] = at(u1, v1);
  p.box(Math.min(ax, bx), Math.min(ay, by), z, Math.abs(bx - ax), Math.abs(by - ay), h, hex, top ? { top } : undefined);
}

// A polygon through the points (u, v, z) of the back's frame.
export function uPoly(p: Painter, at: At, pts: readonly number[], fill: string): void {
  const out: number[] = [];
  for (let i = 0; i < pts.length; i += 3) {
    const [x, y] = at(pts[i], pts[i + 1]);
    out.push(x, y, pts[i + 2]);
  }
  p.poly(out, fill);
}

// A flat rectangle at height z, turned by rot about its center (cu, cv).
export function uCard(p: Painter, at: At, cu: number, cv: number, z: number, hu: number, hv: number, rot: number, fill: string): void {
  const c = Math.cos(rot), s = Math.sin(rot), pts: number[] = [];
  for (const [a, b] of [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]]) pts.push(cu + a * c - b * s, cv + a * s + b * c, z);
  uPoly(p, at, pts, fill);
}

// A line in the back's frame.
export function uLine(p: Painter, at: At, u0: number, v0: number, z0: number, u1: number, v1: number, z1: number,
  color: string, width: number): void {
  const [ax, ay] = at(u0, v0), [bx, by] = at(u1, v1);
  p.line(ax, ay, z0, bx, by, z1, color, width);
}

// The front half of a ring round an upright cylinder at height z (the side the viewer sees).
export function frontArc(p: Painter, cx: number, cy: number, z: number, r: number, color: string, width: number,
  t0 = 0, t1 = Math.PI): void {
  const g = p.g as CanvasRenderingContext2D, rx = r * p.S;
  g.beginPath();
  g.ellipse(p.X(cx, cy), p.Y(cx, cy, z), rx, rx / 2, 0, t0, t1);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

// A patch on the front of an upright cylinder, between heights z0 and z1 and angles t0 to t1
// (canvas angles round the screen ellipse: PI / 2 is the middle of the front).
export function frontPatch(p: Painter, cx: number, cy: number, z0: number, z1: number, r: number, t0: number, t1: number,
  fill: string, tilt = 0): void {
  const g = p.g as CanvasRenderingContext2D, rx = r * p.S, ry = rx / 2, sx = p.X(cx, cy);
  const y0 = p.Y(cx, cy, z0), y1 = p.Y(cx, cy, z1), n = 8;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * i / n, lift = tilt * (i / n - 0.5) * (y0 - y1);
    g[i ? 'lineTo' : 'moveTo'](sx + rx * Math.cos(t), y1 + ry * Math.sin(t) + lift);
  }
  for (let i = n; i >= 0; i--) {
    const t = t0 + (t1 - t0) * i / n, lift = tilt * (i / n - 0.5) * (y0 - y1);
    g.lineTo(sx + rx * Math.cos(t), y0 + ry * Math.sin(t) + lift);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

// ---- Icons ----------------------------------------------------------------------------------

export function linear(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: Stops): CanvasGradient {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) grad.addColorStop(t, c);
  return grad;
}

export function radial(g: CanvasRenderingContext2D, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number,
  stops: Stops): CanvasGradient {
  const grad = g.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [t, c] of stops) grad.addColorStop(t, c);
  return grad;
}

// Fill a shape and outline it in the icons' warm ink.
export function inked(g: CanvasRenderingContext2D, path: Path2D, fill: string | CanvasGradient, width = 1.6, ink = INK): void {
  g.fillStyle = fill;
  g.fill(path);
  if (width > 0) {
    g.strokeStyle = ink;
    g.lineWidth = width;
    g.stroke(path);
  }
}

export function rrect(x: number, y: number, w: number, h: number, r: number): Path2D {
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  return path;
}

export function circle(x: number, y: number, r: number): Path2D {
  const path = new Path2D();
  path.arc(x, y, r, 0, Math.PI * 2);
  return path;
}

export function polygon(pts: readonly number[]): Path2D {
  const path = new Path2D();
  path.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1]);
  path.closePath();
  return path;
}

// A stroke at least about half a real pixel wide, so thin lines survive the barn's small picture.
export function thin(px: number, w: number): number {
  return Math.max(w, 55 / px);
}
