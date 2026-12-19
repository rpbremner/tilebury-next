/* Shared pieces for the services' trade items (items-services.ts): solid shapes in the frame of
   the sheep's back, and a few icon helpers in the Secondhand Fiddle's style. */
import { INK } from './item-model.ts';
import type { Painter } from './model.ts';

// The back's frame from onBack(): local (x, y) for (u along the travel, v across it).
export type At = (u: number, v: number) => [number, number];

// Papers, the cassette and the photo lie flat a fifth larger than life, so they read on the
// lead sheep at close zoom: their carry() scales its k by this.
export const FLAT = 1.2;

// The sprite's pixels per tile (p.B * k) from which the smallest details are drawn: they are a
// pixel or two across at the closest zooms and would only smear below it.
export const FINE = 128;

// How near the viewer a local point is: the larger, the nearer.
export function depth(p: Painter, x: number, y: number): number { return p.A(x, y) + p.Bv(x, y); }

// +1 when the item's +v side faces the viewer, -1 when its -v side does.
export function nearV(p: Painter, at: At): number {
  const [ax, ay] = at(0, 1), [bx, by] = at(0, -1);
  return depth(p, ax, ay) > depth(p, bx, by) ? 1 : -1;
}

// +1 when the item's front (+u) faces the viewer, -1 when its back does.
export function nearU(p: Painter, at: At): number {
  const [ax, ay] = at(1, 0), [bx, by] = at(-1, 0);
  return depth(p, ax, ay) > depth(p, bx, by) ? 1 : -1;
}

// A box on the back from (u0, v0) to (u1, v1), z to z + h (the sheep walks along the local axes,
// so the box stays square to them). top: the lid's color if not the sides'.
export function backBox(p: Painter, at: At, z: number, u0: number, v0: number, u1: number, v1: number, h: number,
  hex: string, top?: string): void {
  const [ax, ay] = at(u0, v0), [bx, by] = at(u1, v1);
  p.box(Math.min(ax, bx), Math.min(ay, by), z, Math.abs(bx - ax), Math.abs(by - ay), h, hex, top ? { top } : undefined);
}

// A four-sided shape through four points [u, v, z] of the back's frame.
export function quad3(p: Painter, at: At, a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], fill: string): void {
  const [ax, ay] = at(a[0], a[1]), [bx, by] = at(b[0], b[1]), [cx, cy] = at(c[0], c[1]), [dx, dy] = at(d[0], d[1]);
  p.poly([ax, ay, a[2], bx, by, b[2], cx, cy, c[2], dx, dy, d[2]], fill);
}

// An upright rectangle standing on the line (u0, v0) to (u1, v1), from z0 up to z1.
export function wall(p: Painter, at: At, u0: number, v0: number, u1: number, v1: number, z0: number, z1: number, fill: string): void {
  quad3(p, at, [u0, v0, z0], [u1, v1, z0], [u1, v1, z1], [u0, v0, z1], fill);
}

// An ellipse standing upright in the plane v = const: center (uc, zc), radii ru along the back
// (frame units) and rz up (world units).
export function wallEllipse(p: Painter, at: At, uc: number, v: number, zc: number, ru: number, rz: number, fill: string, n = 16): void {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, [x, y] = at(uc + Math.cos(t) * ru, v);
    pts.push(x, y, zc + Math.sin(t) * rz);
  }
  p.poly(pts, fill);
}

// A line in the back's frame, at least a pixel wide: w is its width in tiles at full scale.
export function backLine(p: Painter, at: At, u0: number, v0: number, z0: number, u1: number, v1: number, z1: number,
  color: string, w: number, k: number): void {
  const [ax, ay] = at(u0, v0), [bx, by] = at(u1, v1);
  p.line(ax, ay, z0, bx, by, z1, color, Math.max(1, p.B * w * k));
}

// A round dot lying flat on the back.
export function backDot(p: Painter, at: At, u: number, v: number, z: number, r: number, k: number, fill: string): void {
  const [x, y] = at(u, v);
  p.disc(x, y, z, r * k, fill);
}

// ---- Icons ----------------------------------------------------------------------------------

export function rounded(x: number, y: number, w: number, h: number, r: number): Path2D {
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  return path;
}

export function polygon(pts: readonly number[]): Path2D {
  const path = new Path2D();
  path.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1]);
  path.closePath();
  return path;
}

// A star of n points (a badge, a crest), outer radius ro and inner ri.
export function star(cx: number, cy: number, ro: number, ri: number, n: number): Path2D {
  const path = new Path2D();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, t = -Math.PI / 2 + (i * Math.PI) / n;
    if (i) path.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
    else path.moveTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
  }
  path.closePath();
  return path;
}

// A gradient from (x0, y0) to (x1, y1) through evenly spaced colors.
export function ramp(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, ...colors: string[]): CanvasGradient {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((c, i) => grad.addColorStop(i / Math.max(1, colors.length - 1), c));
  return grad;
}

// Fill a shape and draw the warm dark outline around it.
export function inked(g: CanvasRenderingContext2D, path: Path2D, fill: string | CanvasGradient, width = 1.5, stroke: string = INK): void {
  g.fillStyle = fill;
  g.fill(path);
  g.strokeStyle = stroke;
  g.lineWidth = width;
  g.stroke(path);
}

// A soft white sheen across a glossy or plastic surface, clipped to its shape.
export function sheen(g: CanvasRenderingContext2D, path: Path2D, x0: number, y0: number, x1: number, y1: number, alpha = 0.35): void {
  g.save();
  g.clip(path);
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.45, `rgba(255,255,255,${alpha})`);
  grad.addColorStop(0.55, `rgba(255,255,255,${alpha * 0.6})`);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(-200, -200, 500, 500);
  g.restore();
}

// A pencil or pen line that wobbles, through points [x, y, ...].
export function sketch(g: CanvasRenderingContext2D, pts: readonly number[], color: string, width: number): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}

// A soft round glow (a light seen at night, or a lit dot in a picture).
export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, core: string, halo: string): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, core);
  grad.addColorStop(0.35, core);
  grad.addColorStop(0.55, halo);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

// Printed lines with no words, like textLines() in item-model.ts but never longer than w: bars
// of 55 to 100 percent of w, the last one shorter.
export function bars(g: CanvasRenderingContext2D, x: number, y: number, w: number, lines: number, gap: number,
  color: string, weight = 1.4, seed = 1): void {
  g.fillStyle = color;
  for (let i = 0; i < lines; i++) {
    const r = Math.abs(Math.sin((i + 1) * 12.9898 * seed) * 43758.5453) % 1;
    const f = (0.55 + 0.45 * r) * (i === lines - 1 && lines > 1 ? 0.6 : 1);
    g.fillRect(x, y + i * gap - weight / 2, w * f, weight);
  }
}
