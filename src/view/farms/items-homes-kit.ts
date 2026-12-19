/* Shared pieces for the homes items (items-homes-*.ts): shapes in the sheep's back frame for the
   carried forms, and small props for the icons (sticky notes, tape, drumsticks, hoof smears). */
import { INK } from './item-model.ts';
import type { Painter } from './model.ts';

export type At = (u: number, v: number) => [number, number];

// ---- Carrying -------------------------------------------------------------------------------

// How a side facing local direction (dx, dy) from (x, y) is lit, as the painter lights walls:
// 0.9 facing the view's left, 0.7 its right, and null when it faces away from the viewer.
function sideShade(p: Painter, x: number, y: number, dx: number, dy: number): number | null {
  const da = p.A(x + dx, y + dy) - p.A(x, y), db = p.Bv(x + dx, y + dy) - p.Bv(x, y);
  if (da + db <= 1e-9) return null;
  return 0.7 + 0.2 * Math.max(0, db / (Math.abs(da) + Math.abs(db)));
}

// How an upright face through (u, v) with normal (du, dv) in the back's frame is lit, on
// whichever side faces the viewer.
export function uprightShade(p: Painter, at: At, u: number, v: number, du: number, dv: number): number {
  const [x0, y0] = at(u, v), [x1, y1] = at(u + du * 0.01, v + dv * 0.01);
  return sideShade(p, x0, y0, x1 - x0, y1 - y0) ?? sideShade(p, x0, y0, x0 - x1, y0 - y1) ?? 0.8;
}

// Whether back-frame point (u1, v1) is nearer the viewer than (u0, v0).
export function nearer(p: Painter, at: At, u1: number, v1: number, u0: number, v0: number): boolean {
  const [x1, y1] = at(u1, v1), [x0, y0] = at(u0, v0);
  return p.A(x1, y1) + p.Bv(x1, y1) > p.A(x0, y0) + p.Bv(x0, y0);
}

// A box in the back's frame, u0..u1 along and v0..v1 across, from height z0 to z1 (world units,
// already scaled by k): the sides facing the viewer, then the top. sides: colors of the v0, u1,
// v1 and u0 sides, where they differ from hex.
export function backBox(p: Painter, at: At, u0: number, v0: number, u1: number, v1: number, z0: number, z1: number,
  hex: string, top?: string, sides?: readonly (string | undefined)[]): void {
  const c = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
  const mx = (c[0][0] + c[2][0]) / 2, my = (c[0][1] + c[2][1]) / 2;
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    const ex = (a[0] + b[0]) / 2, ey = (a[1] + b[1]) / 2;
    const shade = sideShade(p, ex, ey, ex - mx, ey - my);
    if (shade === null) continue;
    p.poly([a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z1], p.col((sides && sides[i]) || hex, shade));
  }
  p.poly([c[0][0], c[0][1], z1, c[1][0], c[1][1], z1, c[2][0], c[2][1], z1, c[3][0], c[3][1], z1], p.col(top || hex, 1.04));
}

// A flat shape at height z through (u, v) pairs.
export function backPoly(p: Painter, at: At, z: number, uv: readonly number[], fill: string): void {
  const pts: number[] = [];
  for (let i = 0; i < uv.length; i += 2) {
    const [x, y] = at(uv[i], uv[i + 1]);
    pts.push(x, y, z);
  }
  p.poly(pts, fill);
}

// A shape through (u, v, z) triples (z in world units, already placed).
export function backPoly3(p: Painter, at: At, uvz: readonly number[], fill: string): void {
  const pts: number[] = [];
  for (let i = 0; i < uvz.length; i += 3) {
    const [x, y] = at(uvz[i], uvz[i + 1]);
    pts.push(x, y, uvz[i + 2]);
  }
  p.poly(pts, fill);
}

export function backLine(p: Painter, at: At, u0: number, v0: number, z0: number, u1: number, v1: number, z1: number,
  color: string, width: number): void {
  const [x0, y0] = at(u0, v0), [x1, y1] = at(u1, v1);
  p.line(x0, y0, z0, x1, y1, z1, color, width);
}

// A round rod from (u0, v0) to (u1, v1) with its axis at height z and radius r (world units,
// already scaled): a dark edge, the body, and a highlight along the top where it is wide enough.
export function backRod(p: Painter, at: At, u0: number, v0: number, u1: number, v1: number, z: number, r: number,
  hex: string, edge = 0.55): void {
  const g = p.g as CanvasRenderingContext2D;
  const w = Math.max(1, 2 * r * p.S);
  g.lineCap = 'round';
  backLine(p, at, u0, v0, z, u1, v1, z, p.col(hex, edge), w + Math.max(0.8, w * 0.2));
  backLine(p, at, u0, v0, z, u1, v1, z, p.col(hex, 0.9), w);
  if (w >= 3) backLine(p, at, u0, v0, z + r * 0.4, u1, v1, z + r * 0.4, p.col(hex, 1.15), w * 0.38);
  g.lineCap = 'butt';
}

// ---- Icons ----------------------------------------------------------------------------------

export function linear(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number,
  stops: readonly (readonly [number, string])[]): CanvasGradient {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  return gr;
}

export function fillStroke(g: CanvasRenderingContext2D, path: Path2D, fill: string | CanvasGradient, line = 1.4,
  stroke: string = INK): void {
  g.fillStyle = fill;
  g.fill(path);
  if (line > 0) {
    g.strokeStyle = stroke;
    g.lineWidth = line;
    g.stroke(path);
  }
}

export function roundRectPath(x: number, y: number, w: number, h: number, r: number): Path2D {
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  return path;
}

// A yellow sticky note centered at (cx, cy), s units square, with a curled corner and a
// scribble of handwriting where the picture is big enough to show it.
export function stickyNote(g: CanvasRenderingContext2D, cx: number, cy: number, s: number, angle: number, px: number,
  ink = '#3b3f6e'): void {
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.fillStyle = 'rgba(30,20,10,0.2)';
  g.fillRect(-s / 2 + 1, -s / 2 + 1.5, s, s);
  const h = s / 2, c = s * 0.24;
  const note = new Path2D();
  note.moveTo(-h, -h); note.lineTo(h, -h); note.lineTo(h, h - c); note.lineTo(h - c, h); note.lineTo(-h, h); note.closePath();
  fillStroke(g, note, linear(g, -h, -h, h, h, [[0, '#fff3a0'], [1, '#f2cf3c']]), 0.8, '#a8862a');
  g.fillStyle = '#d9b43a';
  g.beginPath();
  g.moveTo(h, h - c); g.lineTo(h - c, h - c * 0.9); g.lineTo(h - c, h); g.closePath();
  g.fill();
  g.fillStyle = 'rgba(160,120,30,0.25)';
  g.fillRect(-h, -h, s, s * 0.18);
  if (px >= 60) {
    g.strokeStyle = ink;
    g.lineWidth = 0.9;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = -h + s * (0.36 + i * 0.2), w = s * (i === 2 ? 0.4 : 0.7);
      g.beginPath();
      g.moveTo(-h + s * 0.14, y);
      for (let j = 1; j <= 5; j++) g.lineTo(-h + s * 0.14 + w * j / 5, y + (j % 2 ? -s * 0.05 : s * 0.03));
      g.stroke();
    }
  } else {
    g.fillStyle = 'rgba(59,63,110,0.6)';
    g.fillRect(-h + s * 0.15, -h + s * 0.4, s * 0.6, s * 0.12);
  }
  g.restore();
}

// A strip of clear tape.
export function tapeStrip(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, angle: number): void {
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.fillStyle = 'rgba(250,246,225,0.62)';
  g.strokeStyle = 'rgba(160,150,120,0.55)';
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(-w / 2, -h / 2);
  g.lineTo(w / 2, -h / 2);
  g.lineTo(w / 2 - 0.8, 0);
  g.lineTo(w / 2, h / 2);
  g.lineTo(-w / 2, h / 2);
  g.lineTo(-w / 2 + 0.8, 0);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

// A wooden drumstick from the butt (x0, y0) to the tip (x1, y1), w units thick at the butt.
export function drumstick(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number): void {
  const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
  g.save();
  g.translate(x0, y0);
  g.rotate(a);
  const stick = new Path2D();
  stick.moveTo(0, -w / 2);
  stick.lineTo(len * 0.72, -w / 2);
  stick.quadraticCurveTo(len * 0.9, -w * 0.18, len - w * 0.45, -w * 0.16);
  stick.lineTo(len - w * 0.45, w * 0.16);
  stick.quadraticCurveTo(len * 0.9, w * 0.18, len * 0.72, w / 2);
  stick.lineTo(0, w / 2);
  stick.arc(0, 0, w / 2, Math.PI / 2, -Math.PI / 2);
  stick.closePath();
  fillStroke(g, stick, linear(g, 0, -w / 2, 0, w / 2, [[0, '#f3d9a6'], [0.45, '#dcb070'], [1, '#a9783e']]), 0.9, '#6b4520');
  g.beginPath();
  g.ellipse(len - w * 0.2, 0, w * 0.42, w * 0.3, 0, 0, Math.PI * 2);
  g.fillStyle = '#e9c88f';
  g.fill();
  g.strokeStyle = '#6b4520';
  g.lineWidth = 0.7;
  g.stroke();
  g.restore();
}

// A muddy hoofprint dragged sideways: the two halves of a cloven hoof and the smear behind them.
export function hoofSmear(g: CanvasRenderingContext2D, cx: number, cy: number, s: number, angle: number,
  mud = 'rgba(104,72,40,0.85)'): void {
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.fillStyle = 'rgba(120,86,50,0.35)';
  g.beginPath();
  g.moveTo(-s * 1.9, -s * 0.25);
  g.quadraticCurveTo(-s * 0.8, -s * 0.75, 0, -s * 0.55);
  g.lineTo(0, s * 0.55);
  g.quadraticCurveTo(-s * 0.9, s * 0.5, -s * 1.7, s * 0.3);
  g.closePath();
  g.fill();
  g.fillStyle = mud;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * 0.12, side * s * 0.3, s * 0.42, s * 0.24, side * 0.18, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
