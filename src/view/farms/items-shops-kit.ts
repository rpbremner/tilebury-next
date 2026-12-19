/* Shared pieces for the items from shops and offices (items-shops.ts). On the sheep's back: a
   frame that turns with the sheep, with flat shapes, boxes, cans and cones that show their near
   sides in every direction of travel. For the icons: gradients, outlines and a few small marks. */
import { ZK } from '../../core/config.js';
import { INK, onBack } from './item-model.ts';
import type { Painter } from './model.ts';

// The direction toward the viewer in the painter's view space is (1, 1, VIEW_Z): a point moved
// along it stays on the same pixel (screen y is (a + b) B / 4 - z ZK B).
const VIEW_Z = 0.5 / ZK;

// The lead sheep's back as a frame: u forward along the direction of travel, v across it, dz up
// from the top of the back, all at full scale (scaled by k here).
export class Back {
  p: Painter;
  g: CanvasRenderingContext2D;
  at: (u: number, v: number) => [number, number];
  z: number;
  k: number;
  // The sprite's pixels per tile at this sheep's scale: leave out detail finer than a pixel.
  px: number;

  constructor(p: Painter, x: number, y: number, z: number, angle: number, k: number) {
    this.p = p;
    this.g = p.g as CanvasRenderingContext2D;
    this.at = onBack(x, y, angle, k);
    this.z = z;
    this.k = k;
    this.px = p.B * k;
  }

  zAt(dz: number): number { return this.z + dz * this.k; }
  // A color, darkened at night unless lit.
  col(hex: string, f?: number, lit = false): string { return lit ? this.p.lit(hex, f) : this.p.col(hex, f); }
  rgba(hex: string, a: number, lit = false): string {
    if (!lit) return this.p.rgba(hex, a);
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  // Screen position of a point on the back.
  sx(u: number, v: number): number { const [x, y] = this.at(u, v); return this.p.X(x, y); }
  sy(u: number, v: number, dz: number): number { const [x, y] = this.at(u, v); return this.p.Y(x, y, this.zAt(dz)); }
  // Screen length of a world length at this scale.
  len(r: number): number { return r * this.k * this.p.S; }
  // How near the viewer a point on the back is (bigger is nearer).
  depth(u: number, v: number): number { const [x, y] = this.at(u, v); return this.p.A(x, y) + this.p.Bv(x, y); }
  // Whether a face whose outward normal is (nu, nv, nz) in the back's frame faces the viewer.
  sees(nu: number, nv: number, nz = 0): boolean {
    const p = this.p, [x0, y0] = this.at(0, 0), [x1, y1] = this.at(nu, nv);
    return p.A(x1, y1) - p.A(x0, y0) + p.Bv(x1, y1) - p.Bv(x0, y0) + VIEW_Z * nz * this.k > 1e-9;
  }
  // The light on an upright face turned toward (nu, nv), as on the painter's boxes.
  shade(nu: number, nv: number): number {
    const p = this.p, [x0, y0] = this.at(0, 0), [x1, y1] = this.at(nu, nv);
    const da = Math.max(0, p.A(x1, y1) - p.A(x0, y0)), db = Math.max(0, p.Bv(x1, y1) - p.Bv(x0, y0));
    return da + db > 0 ? (0.7 * da + 0.9 * db) / (da + db) : 0.6;
  }

  // A polygon through points (u, v, dz).
  poly(pts: readonly number[], fill: string): void {
    const out: number[] = [];
    for (let i = 0; i < pts.length; i += 3) {
      const [x, y] = this.at(pts[i], pts[i + 1]);
      out.push(x, y, this.zAt(pts[i + 2]));
    }
    this.p.poly(out, fill);
  }
  // A flat rectangle from (u0, v0) to (u1, v1) at height dz.
  rect(u0: number, v0: number, u1: number, v1: number, dz: number, fill: string): void {
    this.poly([u0, v0, dz, u1, v0, dz, u1, v1, dz, u0, v1, dz], fill);
  }
  // A flat rectangle centered on (u, v), hu by hv from its middle, turned t radians.
  card(u: number, v: number, hu: number, hv: number, t: number, dz: number, fill: string): void {
    const c = Math.cos(t), s = Math.sin(t), pts: number[] = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(u + c * a * hu - s * b * hv, v + s * a * hu + c * b * hv, dz);
    this.poly(pts, fill);
  }
  // A line between two points; w in tiles, at least min pixels wide.
  line(u0: number, v0: number, dz0: number, u1: number, v1: number, dz1: number, color: string, w: number, min = 1): void {
    const [x0, y0] = this.at(u0, v0), [x1, y1] = this.at(u1, v1);
    this.g.lineCap = 'round';
    this.p.line(x0, y0, this.zAt(dz0), x1, y1, this.zAt(dz1), color, Math.max(min, w * this.px));
    this.g.lineCap = 'butt';
  }
  // A path through points (u, v, dz), stroked.
  path(pts: readonly number[], color: string, w: number, min = 1, close = false): void {
    const g = this.g;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      const X = this.sx(pts[i], pts[i + 1]), Y = this.sy(pts[i], pts[i + 1], pts[i + 2]);
      if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
    }
    if (close) g.closePath();
    g.strokeStyle = color;
    g.lineWidth = Math.max(min, w * this.px);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke();
    g.lineCap = 'butt';
  }
  // A flat disc, and a flat ring, of radius r lying at height dz.
  disc(u: number, v: number, dz: number, r: number, fill: string): void {
    const [x, y] = this.at(u, v);
    this.p.disc(x, y, this.zAt(dz), r * this.k, fill);
  }
  ring(u: number, v: number, dz: number, r: number, color: string, w: number, min = 1): void {
    const g = this.g, R = this.len(r);
    g.beginPath();
    g.ellipse(this.sx(u, v), this.sy(u, v, dz), R, R / 2, 0, 0, Math.PI * 2);
    g.strokeStyle = color;
    g.lineWidth = Math.max(min, w * this.px);
    g.stroke();
  }
  // A round dot facing the viewer, r in tiles and at least min pixels.
  dot(u: number, v: number, dz: number, r: number, fill: string, min = 0.6): void {
    const g = this.g;
    g.beginPath();
    g.arc(this.sx(u, v), this.sy(u, v, dz), Math.max(min, this.len(r)), 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  }
  // A ball, lit from the upper left.
  blob(u: number, v: number, dz: number, r: number, hex: string): void {
    const [x, y] = this.at(u, v);
    this.p.blob(x, y, this.zAt(dz), r * this.k, hex);
  }

  // A box from (u0, v0) to (u1, v1), standing from dz up h, its near sides shaded like the
  // painter's boxes. inset narrows the top along u (a tapered bag or base).
  box(u0: number, v0: number, u1: number, v1: number, dz: number, h: number, hex: string, top?: string, lit = false, inset = 0): void {
    const z1 = dz + h, t0 = u0 + inset, t1 = u1 - inset, lean = inset / Math.max(h, 1e-6);
    const sides: readonly (readonly number[])[] = [
      [1, 0, lean, u1, v0, u1, v1, t1, v1, t1, v0],
      [-1, 0, lean, u0, v1, u0, v0, t0, v0, t0, v1],
      [0, 1, 0, u1, v1, u0, v1, t0, v1, t1, v1],
      [0, -1, 0, u0, v0, u1, v0, t1, v0, t0, v0],
    ];
    for (const [nu, nv, nz, ua, va, ub, vb, uc, vc, ud, vd] of sides) {
      if (this.sees(nu, nv, nz)) this.poly([ua, va, dz, ub, vb, dz, uc, vc, z1, ud, vd, z1], this.col(hex, this.shade(nu, nv), lit));
    }
    this.rect(t0, v0, t1, v1, z1, this.col(top || hex, 1.04, lit));
  }

  // An upright can or drum: a cylinder at (u, v) from dz0 to dz1, radius r.
  cyl(u: number, v: number, dz0: number, dz1: number, r: number, hex: string, lit = false, cap = true): void {
    const g = this.g, X = this.sx(u, v), yb = this.sy(u, v, dz0), yt = this.sy(u, v, dz1);
    const rx = this.len(r), ry = rx / 2;
    const grad = g.createLinearGradient(X - rx, 0, X + rx, 0);
    grad.addColorStop(0, this.col(hex, 0.92, lit));
    grad.addColorStop(0.35, this.col(hex, 1.06, lit));
    grad.addColorStop(1, this.col(hex, 0.62, lit));
    g.beginPath();
    g.moveTo(X - rx, yt);
    g.lineTo(X - rx, yb);
    g.ellipse(X, yb, rx, ry, 0, Math.PI, 0, true);
    g.lineTo(X + rx, yt);
    g.ellipse(X, yt, rx, ry, 0, 0, Math.PI, true);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    if (cap) {
      g.beginPath();
      g.ellipse(X, yt, rx, ry, 0, 0, Math.PI * 2);
      g.fillStyle = this.col(hex, 1.0, lit);
      g.fill();
    }
  }
  // An upright cone at (u, v) from its base at dz0 to its point at dz1.
  cone(u: number, v: number, dz0: number, dz1: number, r: number, hex: string, lit = false): void {
    const g = this.g, X = this.sx(u, v), yb = this.sy(u, v, dz0), yt = this.sy(u, v, dz1);
    const rx = this.len(r), ry = rx / 2;
    const grad = g.createLinearGradient(X - rx, 0, X + rx, 0);
    grad.addColorStop(0, this.col(hex, 0.95, lit));
    grad.addColorStop(0.35, this.col(hex, 1.1, lit));
    grad.addColorStop(1, this.col(hex, 0.6, lit));
    g.beginPath();
    g.moveTo(X, yt);
    g.lineTo(X - rx, yb);
    g.ellipse(X, yb, rx, ry, 0, Math.PI, 0, true);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
  }
}

// ---- Icons ----------------------------------------------------------------------------------

// A gradient with evenly spaced stops.
export function lin(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: readonly string[]): CanvasGradient {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => gr.addColorStop(i / Math.max(1, stops.length - 1), c));
  return gr;
}
export function rad(g: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, stops: readonly string[], fx = x, fy = y): CanvasGradient {
  const gr = g.createRadialGradient(fx, fy, r0, x, y, r1);
  stops.forEach((c, i) => gr.addColorStop(i / Math.max(1, stops.length - 1), c));
  return gr;
}

// The icons' warm dark outline.
export function outline(g: CanvasRenderingContext2D, path: Path2D, w = 1.5, color = INK): void {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke(path);
}

// Fill a path and outline it.
export function shape(g: CanvasRenderingContext2D, path: Path2D, fill: string | CanvasGradient, w = 1.5): void {
  g.fillStyle = fill;
  g.fill(path);
  outline(g, path, w);
}

// A path through points [x, y, ...], closed.
export function polyPath(pts: readonly number[]): Path2D {
  const path = new Path2D();
  path.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1]);
  path.closePath();
  return path;
}

// A tag on a string, like the fiddle's pawn tag: notched end at (0, 0) pointing left, w long.
export function tagPath(w: number, h: number): Path2D {
  return polyPath([0, 0, h * 0.45, -h / 2, w, -h / 2, w, h / 2, h * 0.45, h / 2]);
}

// A strip of clear tape across (x, y), turned a radians.
export function tape(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, a: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = 'rgba(250,244,214,0.72)';
  g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = 'rgba(150,140,110,0.5)';
  g.lineWidth = 0.5;
  g.strokeRect(-w / 2, -h / 2, w, h);
  g.restore();
}
