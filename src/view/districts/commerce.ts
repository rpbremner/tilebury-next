/* Four businesses, three of them at their best after dark.

   Gas Station (1x1): pumps under a canopy, a shop with a restroom door on its side, a round sign on
   a pole. Looks: a 1950s station in white porcelain, all rounded corners and green bands; a glass
   shop beside a big thin canopy. At night the canopy floods the lot with white light. Open: one car
   filling up. Busy: a car at every pump and one being washed. Closed: shutters down, pumps hooded.
   Event: a car drives off with the hose still in its tank. Scene 1, its street is jammed: the key to
   the restroom is chained to a car tire, and two more are waiting for it.

   Supermarket (2x2): a glass front, a parking lot, and produce by the doors. Looks: a 1950s market
   under one sweeping red arch, with a giant apple by the street; three timber gables with the sun on
   their solar roofs, and a giant carrot. At night the whole front glows. Open: shoppers and a
   half-full lot. Busy: the lot full, shopping going into open trunks. Closed: dark, the produce under
   sheets, one cart left out. Event: a long train of carts rolls away by itself, a clerk after it.
   Scene 1, a farm with sheep or cattle is near: a sheepdog has penned the carts in the middle of the
   lot, and the clerk leans on a shepherd's crook.

   Movie Theater (2x2): looks: an Art Deco palace, its stepped front edged in neon, with a blade of
   stars and a curved marquee of chasing bulbs; a multiplex whose front is one great moving picture,
   beside a glass lobby. Open: an usher, and people looking at the pictures outside. Busy: a line down
   the front. Closed: dark, the gates across. Event: a premiere, with a red carpet, a limousine,
   flashes and searchlights. Scene 1, a farm with animals is near: tonight's star is a sheep.

   Nightclub (2x2): looks: a brick warehouse with blacked-out arched windows, a roof terrace and a neon
   martini glass; a black box wrapped in moving bands of light, a mirror ball on its roof. Open by day:
   bottles going in, one person hosing the sidewalk. Open by night: color pulses through the windows
   and over the wet street. Busy: a line behind a rope, a bouncer, taxis. Closed: shutters down, trash
   out. Event: closing time, the house lights up, somebody sweeping, and everyone on the curb with
   their shoes in their hands. Scene 1, a Retirement Village is near: retirees with walkers have the
   front of the line, and their golf carts have the curb. */
import { clamp, hash01, hexRgb, mixRgb, rgbCss } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  CAR_PAINT, allSides, ctx, faceShade, glowAt, hcyl, lampPost, lot, onWall, prism, span, staffLit, stringLights, umbrella, wallDisc, wallShape,
  type DistrictModel, type Painter, type Side,
} from './kit.ts';
import { golfCart, hvac, planter, queue, van } from './props.ts';

const TAU = Math.PI * 2, NIGHT = [12, 20, 48], DARK = 0.62;
type Spot = readonly [number, number, number];
type Pen = CanvasRenderingContext2D;

// Nothing moves once a place is shut.
function still(st: Stage, now: Showing): Showing { return st.closed ? { ...now, frame: 0, turn: 0 } : now; }

// ---- Light ---------------------------------------------------------------------------------------

function tint(hex: string, a: number): string { return rgbCss(hexRgb(hex), a); }

// The painter in the light of a lamp: at night its colors keep `k` of their daylight, washed with `hex`.
function under(p: Painter, k: number, hex = '#ffffff'): Painter {
  if (!p.night || k <= 0) return p;
  const wash = hexRgb(hex).map((v: number) => 1 + (v / 255 - 1) * k), q = Object.create(p) as Painter;
  const c = (h: string, f = 1) => mixRgb(hexRgb(h).map((v: number, i: number) => Math.min(255, v * f) * wash[i]), NIGHT, DARK * (1 - k));
  q.col = (h: string, f?: number) => rgbCss(c(h, f));
  q.rgba = (h: string, a: number, f?: number) => rgbCss(c(h, f), a);
  return q;
}

// The parts `add` makes stand in light that reaches (x, y) at strength k(x, y), white or of the color `hex`.
function lightUp(m: DistrictModel, k: (x: number, y: number) => number, add: () => void, hex?: string | ((x: number, y: number) => string)): void {
  const from = m.parts.length;
  add();
  for (const q of m.parts.slice(from)) {
    const draw = q.draw, x = (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2, s = k(x, y), wash = typeof hex === 'function' ? hex(x, y) : hex;
    q.draw = (p) => draw(staffLit(p) ? under(p, s, wash) : p);
  }
}

// Draws clipped to a level rectangle: a roof, or the lot's own ground.
function onLevel(p: Painter, x: number, y: number, w: number, d: number, z: number, draw: (g: Pen) => void): void {
  const g = ctx(p);
  g.save(); g.beginPath();
  for (const [a, b] of [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]) g.lineTo(p.X(a, b), p.Y(a, b, z));
  g.closePath(); g.clip(); draw(g); g.restore();
}
function onLot(p: Painter, draw: (g: Pen) => void): void { onLevel(p, 0.03, 0.03, p.size - 0.06, p.size - 0.06, 0, draw); }

// Ground painted in its daylight colors, with the night laid back over it away from a light at (x, y).
function floodlit(p: Painter, x: number, y: number, r: number, paint: (q: Painter) => void): void {
  if (!staffLit(p)) { paint(p); return; }
  paint(under(p, 1));
  onLot(p, (g) => {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, r * p.S), n = NIGHT.join(',');
    grad.addColorStop(0, `rgba(${n},0)`); grad.addColorStop(0.45, `rgba(${n},${DARK * 0.22})`); grad.addColorStop(1, `rgba(${n},${DARK})`);
    g.translate(p.X(x, y), p.Y(x, y, 0)); g.scale(1, 0.5);
    g.fillStyle = grad; g.fillRect(-9 * p.B, -9 * p.B, 18 * p.B, 18 * p.B);
  });
}

// Light poured on the lot's ground around (x, y). It adds to what it falls on, so colors mix.
function pour(p: Painter, x: number, y: number, r: number, hex: string, a: number): void {
  onLot(p, (g) => {
    const R = r * p.S, grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
    grad.addColorStop(0, tint(hex, a)); grad.addColorStop(0.5, tint(hex, a * 0.38)); grad.addColorStop(1, tint(hex, 0));
    g.globalCompositeOperation = 'lighter';
    g.translate(p.X(x, y), p.Y(x, y, 0)); g.scale(1, 0.5);
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  });
}

// A fill that changes across a slanted face: the first stop on the line through P and Q, the last on
// the parallel line through R.
function grade(p: Painter, P: Spot, Q: Spot, R: Spot, stops: readonly (readonly [number, string])[]): string {
  const x0 = p.X(P[0], P[1]), y0 = p.Y(...P), dx = p.X(Q[0], Q[1]) - x0, dy = p.Y(...Q) - y0, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, d = (p.X(R[0], R[1]) - x0) * nx + (p.Y(...R) - y0) * ny;
  const grad = ctx(p).createLinearGradient(x0, y0, x0 + nx * d, y0 + ny * d);
  for (const [t, c] of stops) grad.addColorStop(t, c);
  return grad as unknown as string;
}

// Light washing over part of a wall, brightest along one edge of it.
function washed(p: Painter, side: Side, plane: number, u0: number, u1: number, z0: number, z1: number, hex: string, a: number, from: 'u0' | 'u1' | 'z0' | 'z1'): void {
  if (!p.visible(side)) return;
  const g = ctx(p), at = (u: number, z: number): Spot => { const [x, y] = onWall(side, plane, u); return [x, y, z]; };
  const across = from[0] === 'u', near = from === 'u1' ? u1 : u0, far = from === 'u1' ? u0 : u1, low = from === 'z1' ? z1 : z0, high = from === 'z1' ? z0 : z1;
  const fill = across ? grade(p, at(near, z0), at(near, z1), at(far, z0), [[0, tint(hex, a)], [0.5, tint(hex, a * 0.4)], [1, tint(hex, 0)]])
    : grade(p, at(u0, low), at(u1, low), at(u0, high), [[0, tint(hex, a)], [0.5, tint(hex, a * 0.4)], [1, tint(hex, 0)]]);
  g.globalCompositeOperation = 'lighter'; p.wall(side, plane, u0, u1, z0, z1, fill); g.globalCompositeOperation = 'source-over';
}

// A glass tube through lot points [x, y, z, ...]: a halo and a pale core at night, plain glass by day,
// and dull when it's switched off.
function tube(p: Painter, pts: readonly number[], hex: string, on: boolean, w = 0.012, close = false): void {
  const g = ctx(p), lw = Math.max(0.8, p.B * w);
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (on && staffLit(p)) {
    for (const [k, a] of [[11, 0.045], [8, 0.055], [5.6, 0.085], [3.8, 0.14], [2.4, 0.3]] as const) p.strokePoly(pts, tint(hex, a), lw * k, close);
    p.strokePoly(pts, tint(hex, 0.85), lw * 1.5, close);
    p.strokePoly(pts, rgbCss(mixRgb(hexRgb(hex), [255, 255, 255], 0.62)), lw * 0.85, close);
  } else p.strokePoly(pts, on ? p.col(hex) : rgbCss(mixRgb(hexRgb(hex), p.night ? NIGHT : [176, 172, 170], p.night ? 0.82 : 0.62)), lw, close);
  g.lineCap = 'butt'; g.lineJoin = 'miter';
}

// ---- Walls -----------------------------------------------------------------------------------------

// How near the camera a spot on the ground is.
function depth(p: Painter, x: number, y: number): number { return p.A(x, y) + p.Bv(x, y); }
// Whether something heading (dx, dy) is coming toward the camera.
function nearing(p: Painter, dx: number, dy: number): boolean { return depth(p, dx, dy) > depth(p, 0, 0); }

// The outline of a rectangle, its corners (nw, ne, se, sw) rounded by `r`, as prism() wants it.
function rounded(x: number, y: number, w: number, d: number, r: readonly [number, number, number, number], n = 7): number[] {
  const out: number[] = [], X = x + w, Y = y + d;
  ([[x, y, 1, 1, 2], [X, y, -1, 1, 3], [X, Y, -1, -1, 0], [x, Y, 1, -1, 1]] as const).forEach(([cx, cy, sx, sy, q], k) => {
    const R = r[k];
    if (R <= 0) { out.push(cx, cy); return; }
    for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; out.push(cx + sx * R + Math.cos(a) * R, cy + sy * R + Math.sin(a) * R); }
  });
  return out;
}

// Each facet of an outline that faces the camera: its ends and its shade.
function facets(p: Painter, outline: readonly number[], f: (x0: number, y0: number, x1: number, y1: number, shade: number) => void): void {
  const n = outline.length;
  for (let k = 0; k < n; k += 2) {
    const x0 = outline[k], y0 = outline[k + 1], x1 = outline[(k + 2) % n], y1 = outline[(k + 3) % n], shade = faceShade(p, y1 - y0, x0 - x1);
    if (shade !== null) f(x0, y0, x1, y1, shade);
  }
}
// The part of an outline that faces the camera, as one line of points at height z.
function rim(p: Painter, outline: readonly number[], z: number): number[] {
  const n = outline.length / 2, seen: boolean[] = [];
  for (let k = 0; k < n; k++) seen.push(faceShade(p, outline[(2 * k + 3) % (2 * n)] - outline[2 * k + 1], outline[2 * k] - outline[(2 * k + 2) % (2 * n)]) !== null);
  const from = seen.findIndex((v, k) => v && !seen[(k + n - 1) % n]), out: number[] = [];
  for (let k = 0; k < n && seen[(from + k) % n]; k++) {
    const a = (from + k) % n, b = (a + 1) % n;
    if (!k) out.push(outline[2 * a], outline[2 * a + 1], z);
    out.push(outline[2 * b], outline[2 * b + 1], z);
  }
  return out;
}
function up(outline: readonly number[], z: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < outline.length; k += 2) out.push(outline[k], outline[k + 1], z);
  return out;
}
// Bands of color up a curved wall: [z0, z1, color] each.
function wrap(p: Painter, outline: readonly number[], bands: readonly (readonly [number, number, string])[]): void {
  facets(p, outline, (x0, y0, x1, y1, shade) => {
    for (const [z0, z1, hex] of bands) p.poly([x0, y0, z0, x1, y1, z0, x1, y1, z1, x0, y0, z1], p.col(hex, shade));
  });
}

function wallLine(p: Painter, side: Side, plane: number, pts: readonly number[], color: string, w: number, close = false): void {
  const v: number[] = [], out = side === 's' || side === 'e' ? 0.003 : -0.003;
  for (let k = 0; k < pts.length; k += 2) { const [x, y] = onWall(side, plane + out, pts[k]); v.push(x, y, pts[k + 1]); }
  p.strokePoly(v, color, w, close);
}
// Level lines up a wall, `gap` apart: a shutter's slats, courses of brick.
function slats(p: Painter, side: Side, plane: number, u0: number, u1: number, z0: number, z1: number, gap: number, color: string, w: number): void {
  for (let z = z0; z < z1; z += gap) wallLine(p, side, plane, [u0, z, u1, z], color, w);
}
// Points [x, z, ...] of something flat that faces the street, as lot points at y.
function standing(pts: readonly number[], y: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < pts.length; k += 2) out.push(pts[k], y, pts[k + 1]);
  return out;
}

// ---- People who are up to something -----------------------------------------------------------------

interface Act {
  h?: number; shirt?: string; legs?: string; skin?: string; hair?: string; hat?: string; apron?: string;
  toward?: readonly [number, number];      // the way they face, in the lot
  arms?: readonly [number, number];        // near and far arm in degrees: 0 down, 90 straight ahead, 180 up
  step?: number;                           // a stride, -1 to 1
  pose?: 'cross' | 'sit' | 'gown';
  lean?: number;                           // how far the body tips the way they face, in heights
  wide?: number;
}
interface Acted { near: [number, number]; far: [number, number]; head: [number, number]; H: number; f: number }
const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5e', '#8d5a3b', '#f6d7bd', '#a86f4c'] as const;
const HAIR = ['#6b4423', '#2b2018', '#d9b96b', '#4a3428', '#a0522d'] as const;
const SHIRTS = ['#d64545', '#3f7fd6', '#f4c542', '#4aa36c', '#f0f0ec', '#8c5bb8', '#e8833a', '#2f8f8f', '#e98ad0'] as const;

// One of the town's people (kit.ts figure) with arms and legs that can act. Returns where the hands
// and the head came out on the picture, for whatever they hold.
function actor(p: Painter, x: number, y: number, z: number, k: number, o: Act = {}): Acted {
  const g = ctx(p), H = (o.h ?? 0.2) * p.zk, X = p.X(x, y), Y = p.Y(x, y, z), [dx, dy] = o.toward ?? [0, 1];
  const a = p.A(dx, dy) - p.A(0, 0), b = p.Bv(dx, dy) - p.Bv(0, 0), f = a - b < -1e-6 ? -1 : 1, away = a + b < -1e-6;
  const skin = p.col(o.skin ?? SKIN[(k * 7 + 3) % SKIN.length]), shirt = o.shirt ?? SHIRTS[(k * 5 + 1) % SHIRTS.length], hair = p.col(o.hat ?? o.hair ?? HAIR[(k * 3) % HAIR.length]);
  const w = H * 0.15 * (o.wide ?? 1), sit = o.pose === 'sit', legH = sit ? H * 0.16 : H * 0.42, bodyH = H * 0.36, tip = (o.lean ?? 0) * H * f;
  if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.22)'; g.beginPath(); g.ellipse(X + H * 0.12, Y, H * 0.2, H * 0.08, 0, 0, TAU); g.fill(); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const limb = (pts: readonly number[], color: string, lw: number) => {
    g.strokeStyle = color; g.lineWidth = lw; g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(X + pts[i], Y + pts[i + 1]);
    g.stroke();
  };
  const legs = p.col(o.legs ?? ['#2f3d55', '#3a3a3f', '#7d6b4f', '#4a5568'][k % 4]), lw = H * 0.115;
  if (o.pose === 'gown') {
    g.fillStyle = p.col(shirt, 0.94);
    g.beginPath(); g.moveTo(X - w * 0.8, Y - legH); g.lineTo(X - w * 1.7, Y); g.lineTo(X + w * 1.7, Y); g.lineTo(X + w * 0.8, Y - legH); g.closePath(); g.fill();
  } else if (sit) {
    for (const s of [-0.45, 0.45]) limb([s * w, -legH, s * w + f * H * 0.17, -legH, s * w + f * H * 0.19, 0], legs, lw);
  } else if (o.pose === 'cross') {
    // Knees together, feet crossed.
    limb([-w * 0.45, -legH, w * 0.12, -legH * 0.5, w * 0.8, -lw * 0.4], p.col(o.legs ?? '#2f3d55', 0.78), lw * 1.05);
    limb([w * 0.45, -legH, -w * 0.12, -legH * 0.5, -w * 0.8, -lw * 0.4], legs, lw * 1.05);
  } else if (o.step !== undefined) {
    const s = o.step * H * 0.2;
    limb([0, -legH, -s * 0.4 + f * H * 0.05, -legH * 0.5, -s, -Math.max(0, -o.step) * H * 0.07], p.col(o.legs ?? '#2f3d55', 0.8), lw);
    limb([0, -legH, s * 0.4 + f * H * 0.05, -legH * 0.5, s, -Math.max(0, o.step) * H * 0.07], legs, lw);
  } else { g.fillStyle = legs; g.fillRect(X - w * 0.75, Y - legH, w * 1.5, legH); }
  const sy = -legH - bodyH + H * 0.06, [near, far] = o.arms ?? [8, -8], folded = o.pose === 'cross';
  const hand = (deg: number, off: number): [number, number] => {
    const r = deg * Math.PI / 180, long = Math.abs(deg) > 110 ? 0.35 : 0.3;
    return [tip * 0.9 + off + Math.sin(r) * f * H * long, sy + Math.cos(r) * H * long];
  };
  const arm = (deg: number, side: number, shade: number): [number, number] => {
    // A raised arm starts from the shoulder it leans over, so that the head doesn't hide it.
    const off = Math.abs(deg) > 110 ? Math.sign(deg) * f * w * 0.85 : side;
    // Waiting for the restroom, both hands are spoken for.
    const [hx, hy] = folded ? [off * 0.15, -legH + H * 0.015] : hand(deg, off);
    limb(folded ? [tip * 0.9 + off * 1.15, sy, tip * 0.5 + off * 1.75, sy + H * 0.17, hx, hy] : [tip * 0.9 + off, sy, hx, hy], p.col(shirt, shade), H * 0.095);
    g.fillStyle = skin; g.beginPath(); g.arc(X + hx, Y + hy, H * 0.05, 0, TAU); g.fill();
    return [X + hx, Y + hy];
  };
  const farAt = arm(far, f * w * 0.75, 0.72);
  g.fillStyle = p.col(shirt);
  g.beginPath(); g.moveTo(X - w, Y - legH + 0.3); g.lineTo(X + w, Y - legH + 0.3); g.lineTo(X + w + tip, Y - legH - bodyH); g.lineTo(X - w + tip, Y - legH - bodyH); g.closePath(); g.fill();
  if (o.apron) { g.fillStyle = p.col(o.apron); g.fillRect(X - w * 0.72 + tip * 0.4, Y - legH - bodyH * 0.72, w * 1.44, bodyH * 0.72 + legH * 0.45); }
  const nearAt = arm(near, -f * w * 0.75, 0.86);
  if (folded) arm(far, f * w * 0.75, 0.8);
  const hx = X + tip * 1.25, hy = Y - legH - bodyH - H * 0.11;
  g.fillStyle = skin; g.beginPath(); g.arc(hx, hy, H * 0.12, 0, TAU); g.fill();
  g.fillStyle = hair;
  g.beginPath(); if (away) g.arc(hx, hy - H * 0.015, H * 0.125, 0, TAU); else g.arc(hx, hy - H * 0.03, H * 0.125, Math.PI * 0.98, TAU * 1.01); g.fill();
  g.lineCap = 'butt'; g.lineJoin = 'miter';
  return { near: nearAt, far: farAt, head: [hx, hy], H, f };
}

// An actor as a part, with `after` drawing what they carry.
function act(m: DistrictModel, x: number, y: number, k: number, o: Act = {}, after?: (p: Painter, at: Acted) => void, z = 0, r = 0.03): void {
  m.add(x - r, y - r, z, x + r, y + r, z + (o.h ?? 0.2) * 1.12, (p) => { const at = actor(p, x, y, z, k, o); after?.(p, at); });
}
function stroke(p: Painter, pts: readonly number[], color: string, w: number): void {
  const g = ctx(p);
  g.strokeStyle = color; g.lineWidth = Math.max(0.7, w); g.lineCap = 'round'; g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke(); g.lineCap = 'butt';
}
function dot(p: Painter, X: number, Y: number, r: number, color: string): void {
  const g = ctx(p); g.fillStyle = color; g.beginPath(); g.arc(X, Y, Math.max(0.5, r), 0, TAU); g.fill();
}
// A bag in the near hand, `r` of a person's height to each side, with `top` heaped above its edge.
function bag(hex: string, top: string, r: number, heap: number, up: number): (p: Painter, at: Acted) => void {
  return (p, at) => {
    const g = ctx(p), q = at.H * r, [X, Y] = at.near;
    g.fillStyle = p.col(hex); g.fillRect(X - q, Y - q * 1.6, q * 2, q * 2.4); dot(p, X, Y - q * up, q * heap, p.col(top));
  };
}

// ---- Cars --------------------------------------------------------------------------------------------

const HEAD: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const SIDE_OF: readonly Side[] = ['n', 'e', 's', 'w'];
// Points `u` ahead and `v` to the right of (x, y) for something heading `dir` (0 north, 1 east, 2 south, 3 west).
function heading(x: number, y: number, dir: number): (u: number, v: number) => [number, number] {
  const [fx, fy] = HEAD[dir & 3];
  return (u, v) => [x + fx * u - fy * v, y + fy * u + fx * v];
}

interface CarLook { taxi?: boolean; trunk?: boolean; foam?: number; long?: number }
// A car with wheels, sloping glass and lamps, 0.3 by 0.15 unless it's `long`, heading `dir`. `trunk`
// stands open on the shopping; `foam` is the turn of a loop of suds.
function auto(m: DistrictModel, cx: number, cy: number, dir: number, hex: string, o: CarLook = {}): void {
  const L = o.long ?? 0.3, W = 0.15, at = heading(cx, cy, dir), [ax, ay] = at(-L / 2, -W / 2), [bx, by] = at(L / 2, W / 2);
  const x = Math.min(ax, bx), y = Math.min(ay, by), w = Math.abs(bx - ax), d = Math.abs(by - ay), front = SIDE_OF[dir & 3], back = SIDE_OF[(dir + 2) & 3];
  m.add(x, y, 0, x + w, y + d, o.trunk ? 0.2 : 0.16, (p) => {
    const glass = p.night ? p.col('#3b4c5e') : undefined;
    p.flat(x + 0.01, y + 0.01, 0.004, w - 0.02, d - 0.02, p.night ? 'rgba(6,10,24,0.5)' : 'rgba(18,28,39,0.35)');
    p.box(x, y, 0.026, w, d, 0.06, hex, { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = q.shadeOf(s);
      q.wall(s, pl, lo, hi, 0.026, 0.036, q.col('#2c2f33', f));
      if (s === front || s === back) {
        const lamp = s === front ? '#fff3c4' : '#ff4a3a';
        q.wall(s, pl, lo + 0.03, hi - 0.03, 0.04, 0.054, q.col('#c9ced2', f));
        for (const u of [lo + 0.016, hi - 0.016]) q.wall(s, pl, u - 0.012, u + 0.012, 0.058, 0.074, q.night ? q.lit(lamp) : q.col(s === front ? '#fdf6dc' : '#b3261e', f));
      } else for (const u of [lo + 0.058, hi - 0.058]) { wallDisc(q, s, pl, u, 0.03, 0.03, q.col('#1d1f22'), 12); wallDisc(q, s, pl, u, 0.03, 0.013, q.col('#c3c9ce', f), 8); }
    }) });
    // The cabin, narrower at the roof.
    const z0 = 0.086, z1 = 0.134, ring = (u0: number, u1: number, v: number, z: number) => [[u0, -v], [u1, -v], [u1, v], [u0, v]].map(([u, q]) => [...at(u, q), z]);
    const lo = ring(0.055 - L / 2, L / 2 - 0.08, W / 2 - 0.008, z0), hi = ring(0.084 - L / 2, L / 2 - 0.12, W / 2 - 0.022, z1), panes = Math.round(L / 0.13);
    // The cabin's sides in turn: its left, front, right and back.
    ([[0, 1, (dir + 3) & 3], [1, 2, dir & 3], [2, 3, (dir + 1) & 3], [3, 0, (dir + 2) & 3]] as const).forEach(([i, j, q]) => {
      const s = SIDE_OF[q];
      if (!p.visible(s)) return;
      const f = p.shadeOf(s), mid = (A: number[], B: number[], t: number) => A.map((v, n) => v + (B[n] - v) * t);
      p.poly([...lo[i], ...lo[j], ...hi[j], ...hi[i]], p.col(hex, f));
      const g0 = 0.1, g1 = 0.9, quad = (t0: number, t1: number) => p.poly([...mid(lo[i], lo[j], t0), ...mid(lo[i], lo[j], t1), ...mid(hi[i], hi[j], t1), ...mid(hi[i], hi[j], t0)], glass ?? p.col('#5f8099', f * 1.05));
      if (s === front || s === back) quad(g0, g1); else for (let k = 0; k < panes; k++) quad(0.06 + k * 0.9 / panes, 0.02 + (k + 1) * 0.94 / panes);
    });
    p.poly(hi.flat(), p.col(hex, 1.04));
    if (o.taxi) { const [tx, ty] = at(-0.018, 0); p.box(tx - 0.02, ty - 0.02, z1, 0.04, 0.04, 0.018, p.night ? '#fff0b8' : '#f7f3ea', { glow: !!p.night }); }
    if (o.trunk) {
      const [a0, b0] = at(-0.1, -W / 2 + 0.012), [a1, b1] = at(-0.1, W / 2 - 0.012), [c0, d0] = at(-0.118, -W / 2 + 0.012), [c1, d1] = at(-0.118, W / 2 - 0.012);
      const [ix, iy] = at(-0.145, -W / 2 + 0.014), [jx, jy] = at(-0.1, W / 2 - 0.014);
      p.flat(Math.min(ix, jx), Math.min(iy, jy), 0.087, Math.abs(jx - ix), Math.abs(jy - iy), p.col('#2a2d33'));
      const lid = () => p.poly([a0, b0, 0.09, a1, b1, 0.09, c1, d1, 0.185, c0, d0, 0.185], p.col(hex, p.visible(back) ? 0.62 : 0.95));
      if (p.visible(back)) lid();
      for (let k = 0; k < 3; k++) {
        const [gx, gy] = at(-0.124, (k - 1) * 0.038);
        p.box(gx - 0.015, gy - 0.015, 0.08, 0.03, 0.03, 0.036, '#c9a06a'); p.disc(gx, gy, 0.121, 0.013, p.col(['#5aa64a', '#e8833a', '#d64545'][(k + cx * 10 | 0) % 3]));
      }
      if (!p.visible(back)) lid();
    }
    if (o.foam !== undefined) {
      // Suds: heaped where they were put, and creeping down the doors.
      const g = ctx(p), heaps = [
        [0.115, 0.03, 0.09], [0.1, -0.045, 0.09], [0.06, 0.055, 0.09], [-0.03, 0.012, 0.137], [-0.052, -0.02, 0.137],
        [-0.12, -0.03, 0.09], [-0.115, 0.045, 0.09], [0.02, 0.075, 0.062], [-0.07, -0.075, 0.062],
      ];
      for (const [fill, dy, s] of [['#c3dcea', 0.005, 1], ['#ffffff', 0, 0.93]] as const) heaps.forEach(([u, v, z], k) => {
        const [fx, fy] = at(u, v);
        g.fillStyle = p.col(fill);
        for (let i = 0; i < 4; i++) {
          const a = i * 1.7 + k, r = 0.0095 + 0.005 * hash01(k * 5 + i, 3 + Math.floor(o.foam! * 4) % 2, 9);
          g.beginPath(); g.arc(p.X(fx, fy) + Math.cos(a) * 0.012 * p.B, p.Y(fx, fy, z) + (Math.sin(a) * 0.006 + dy) * p.B, r * s * p.B, 0, TAU); g.fill();
        }
      });
    }
  });
  m.shade(x, y, w, d, 0.12);
}

// ---- Gas Station --------------------------------------------------------------------------------------

const PORCELAIN = '#f8f6ef', BOTTLE = '#148a5b', PUMP_RED = '#da3b30', SKY = '#1f6fe5', SUN = '#ffb92e';

// A drop of fuel on a wall: the station's emblem.
function drop(p: Painter, side: Side, plane: number, u: number, z: number, r: number, fill: string): void {
  const pts = [u, z + r * 1.25];
  for (let k = 0; k <= 14; k++) { const a = Math.PI * (0.18 - 1.36 * k / 14); pts.push(u + Math.cos(a) * r * 0.78, z - r * 0.22 + Math.sin(a) * r * 0.78); }
  wallShape(p, side, plane, pts, fill);
}

// The round sign on its pole, in the corner of the lot by the street.
function roundSign(m: DistrictModel, v: number, st: Stage): void {
  const x = 0.075, y = 0.945, z = 0.625, r = 0.105, rimHex = v ? SKY : BOTTLE;
  m.add(x - 0.03, y - 0.022, 0, x + 0.03, y + 0.022, z - r - 0.01, (p) => {
    p.cylinder(x, y, 0, 0.03, 0.03, v ? '#8d959e' : BOTTLE, true);
    p.cylinder(x, y, 0.03, z - r - 0.005, 0.012, '#e9e6df', false);
  });
  m.mark(x - 0.03, y - 0.03, 0.06, 0.06, z + r);
  m.add(x - 0.1, y - 0.022, z - r - 0.01, x + r, y + 0.022, z + r + 0.01, (p) => {
    const on = staffLit(p) && !st.closed;
    if (on) glowAt(p, x, y, z, 0.27, v ? '#8fc4ff' : '#dffbe9', 0.5);
    hcyl(p, x, y - 0.018, z, x, y + 0.018, z, r, rimHex, rimHex);
    for (const s of ['s', 'n'] as const) if (p.visible(s)) {
      const plane = y + (s === 's' ? 0.018 : -0.018), c = (hex: string) => (on ? p.lit(hex) : p.col(hex, p.shadeOf(s) * 1.08));
      wallDisc(p, s, plane, x, z, r, c(rimHex), 28); wallDisc(p, s, plane, x, z, r * 0.84, c(v ? SKY : '#fffdf6'), 28);
      drop(p, s, plane, x, z, r * 0.52, c(v ? '#ffffff' : PUMP_RED));
      const ring: number[] = [];
      for (let k = 0; k < 28; k++) { const [a, b] = onWall(s, plane, x + Math.cos(k / 28 * TAU) * r * 0.92); ring.push(a, b, z + Math.sin(k / 28 * TAU) * r * 0.92); }
      if (on) tube(p, ring, v ? '#7fc0ff' : '#7dffb8', true, 0.008, true);
    }
  });
}

function pump(m: DistrictModel, x: number, y: number, v: number, st: Stage): void {
  const h = v ? 0.17 : 0.15;
  m.add(x - 0.024, y - 0.028, 0.02, x + 0.024, y + 0.028, 0.235, (p) => {
    const on = staffLit(p) && !st.closed;
    if (st.closed) { p.box(x - 0.024, y - 0.028, 0.02, 0.048, 0.056, h - 0.02, '#8f8a7c', { top: '#a39d8e' }); return; }
    p.box(x - 0.022, y - 0.026, 0.02, 0.044, 0.052, h - 0.02, v ? '#f4f5f2' : PUMP_RED, { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x - 0.022, y - 0.026, 0.044, 0.052), f = q.shadeOf(s);
      q.wall(s, pl, lo + 0.007, hi - 0.007, h - 0.056, h - 0.014, on ? q.lit(v ? '#bfe4ff' : '#fff6da') : q.col(v ? '#2b3a4c' : '#fbf6e6', f));
      if (v) q.wall(s, pl, lo, hi, 0.02, 0.06, q.col(SKY, f));
    }) });
    if (!v) { if (on) glowAt(p, x, y, h + 0.03, 0.1, '#fff4d0', 0.7); p.blob(x, y, h + 0.026, 0.028, '#fffaf0'); if (on) p.disc(x, y, h + 0.024, 0.024, p.lit('#fffdf2')); }
  });
}

// The canopy's own light, falling from its edge to the ground.
function shafts(p: Painter, outline: readonly number[], z: number, hex: string, a: number): void {
  facets(p, outline, (x0, y0, x1, y1) => p.poly([x0, y0, 0, x1, y1, 0, x1, y1, z, x0, y0, z],
    grade(p, [x0, y0, z], [x1, y1, z], [x0, y0, 0], [[0, tint(hex, a)], [0.3, tint(hex, a * 0.36)], [0.75, tint(hex, 0)]])));
}

// The restroom door on the east wall, with its picture.
function restroom(p: Painter, plane: number, u: number, on: boolean): void {
  const f = p.shadeOf('e'), white = on ? p.lit('#fdfdf8') : p.col('#fdfdf8', f * 1.1);
  p.wall('e', plane, u - 0.05, u + 0.05, 0, 0.205, p.col('#dfe4e6', f));
  p.wall('e', plane, u - 0.042, u + 0.042, 0, 0.196, p.col('#2f6fd0', f * 1.12));
  wallDisc(p, 'e', plane, u, 0.153, 0.014, white, 10);
  wallShape(p, 'e', plane, [u - 0.017, 0.134, u + 0.017, 0.134, u + 0.013, 0.092, u + 0.009, 0.052, u - 0.009, 0.052, u - 0.013, 0.092], white);
}

function porcelainStation(m: DistrictModel, st: Stage): void {
  const x = 0.05, y = 0.06, w = 0.7, d = 0.32, h = 0.37, wall = rounded(x, y, w, d, [0.03, 0.03, 0.1, 0.03]);
  m.add(x, y, 0, x + w, y + d, h, (sky) => {
    // The walls stand in the canopy's light; the roof is left to the night.
    const on = staffLit(sky) && !st.closed, face = y + d, p = under(sky, on ? 0.36 : 0);
    prism(p, wall, 0, h, PORCELAIN); sky.poly(up(wall, h), sky.col('#eae6db', 1.02));
    wrap(p, wall, [[0, 0.028, BOTTLE], [0.236, 0.245, BOTTLE], [0.262, 0.271, BOTTLE], [0.3, 0.345, BOTTLE]]);
    // The office's curved glass corner.
    const glass = (x0: number, y0: number, x1: number, y1: number, shade: number) => {
      const row = (z0: number, z1: number, hex: string) => p.poly([x0, y0, z0, x1, y1, z0, x1, y1, z1, x0, y0, z1], hex);
      row(0.05, 0.215, st.closed ? p.col('#b7bcbd', shade) : on ? p.lit('#ffe7ae') : p.col('#96c6d8', 0.35 + 0.75 * shade));
      if (st.closed) { for (let z = 0.07; z < 0.21; z += 0.024) row(z, z + 0.005, p.col('#8f9698', shade)); return; }
      row(0.05, 0.092, on ? p.lit('#d9995a') : p.col('#5f8fa3', 0.35 + 0.75 * shade)); row(0.158, 0.164, p.col('#f4f1e8', shade));
    };
    facets(p, wall, (x0, y0, x1, y1, shade) => { if (Math.min(x0, x1) > x + w - 0.101 && Math.min(y0, y1) > face - 0.101 && Math.abs(x1 - x0) < 0.05 && Math.abs(y1 - y0) < 0.05) glass(x0, y0, x1, y1, shade); });
    if (p.visible('s')) {
      const f = p.shadeOf('s');
      glass(0.6, face, x + w - 0.1, face, f);
      if (!st.closed) { const c = on ? p.lit('#6b4527') : p.col('#3f5a6a'); p.wall('s', face, 0.634, 0.658, 0.092, 0.138, c); wallDisc(p, 's', face, 0.646, 0.15, 0.0125, c, 10); }
      // The service bay, a car up on its lift.
      p.wall('s', face, 0.4, 0.585, 0, 0.222, p.col('#dcd8cc', f));
      if (st.closed) {
        p.wall('s', face, 0.412, 0.573, 0, 0.21, p.col('#c5c8c6', f)); slats(p, 's', face, 0.412, 0.573, 0.03, 0.2, 0.03, p.col('#8f9698', f), Math.max(0.6, p.B * 0.005));
      } else {
        p.wall('s', face, 0.412, 0.573, 0, 0.21, on ? p.lit('#f3c777') : p.col('#3a3f42', f));
        const s = on ? (hex: string) => p.lit(hex, 0.72) : (hex: string) => p.col(hex, f);
        p.wall('s', face, 0.484, 0.5, 0, 0.1, s('#8d959e'));
        wallShape(p, 's', face, [0.432, 0.1, 0.554, 0.1, 0.554, 0.135, 0.528, 0.14, 0.512, 0.166, 0.462, 0.166, 0.448, 0.14, 0.432, 0.135], s('#3f7fd6'));
        wallShape(p, 's', face, [0.468, 0.142, 0.508, 0.142, 0.504, 0.158, 0.47, 0.158], s('#dff0f6'));
        for (const u of [0.452, 0.533]) wallDisc(p, 's', face, u, 0.1, 0.014, on ? p.lit('#3a2b1c') : p.col('#15171a'), 10);
      }
      // Under the canopy: the shop's window and door.
      p.wall('s', face, 0.1, 0.24, 0.06, 0.2, st.closed ? p.col('#b7bcbd', f) : on ? p.lit('#ffe9b4') : p.col('#8fc0d2', f));
      p.wall('s', face, 0.27, 0.35, 0, 0.2, st.closed ? p.col('#b7bcbd', f) : on ? p.lit('#fff1cc') : p.col('#7fb2c6', f));
    }
    if (p.visible('e')) restroom(p, x + w, 0.17, on);
    if (p.visible('n')) { p.wall('n', y, 0.16, 0.25, 0, 0.19, p.col('#8f9a94', p.shadeOf('n'))); p.wall('n', y, 0.4, 0.62, 0.12, 0.2, st.closed || !on ? p.col('#a9c3c9', p.shadeOf('n')) : p.lit('#ffe3a4')); }
    if (on) washed(p, 's', face, x, 0.62, 0, 0.3, '#f4f8ff', 0.5, 'u0');
    tube(p, rim(p, wall, 0.3225), '#48ffa6', !st.closed, 0.009);
  });
  m.mark(x, y, w, d, h);
  hvac(m, 0.14, 0.12, h, 0.14, 0.11);
  m.add(0.5, 0.13, h, 0.6, 0.23, h + 0.05, (p) => p.cylinder(0.55, 0.18, h, h + 0.05, 0.036, '#cfd4d3', true));
  // The canopy runs out from the band over the door and ends in a half round.
  const cx = 0.05, cw = 0.38, cy = y + d, cd = 0.54, roof = rounded(cx, cy, cw, cd, [0, 0, 0.18, 0.18], 10);
  for (const py of [0.46, 0.85]) m.add(0.226, py - 0.014, 0.02, 0.254, py + 0.014, 0.3, (p) => p.cylinder(0.24, py, 0.02, 0.3, 0.0125, '#fbfaf5', false));
  m.add(cx, cy, 0.3, cx + cw, cy + cd, 0.352, (p) => {
    const on = staffLit(p) && !st.closed;
    if (on) shafts(p, roof, 0.3, '#f3f8ff', 0.42);
    prism(p, roof, 0.3, 0.345, PORCELAIN, '#f4f1e8');
    wrap(p, roof, [[0.309, 0.336, BOTTLE]]);
    prism(p, rounded(cx + 0.025, cy + 0.004, cw - 0.05, cd - 0.03, [0, 0, 0.155, 0.155], 10), 0.345, 0.352, '#fbf9f2', '#e9e5da');
    if (on) { tube(p, rim(p, roof, 0.302), '#ffffff', true, 0.009); tube(p, rim(p, roof, 0.3225), '#48ffa6', true, 0.009); }
  });
  m.mark(cx, cy, cw, cd, 0.352);
}

function glassStation(m: DistrictModel, st: Stage): void {
  // The shop: a glass room under a flat white roof, with a timber end by the restroom.
  const x = 0.36, y = 0.08, w = 0.4, d = 0.27, h = 0.25;
  m.add(x, y, 0, x + w, y + d, h, (sky) => {
    const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.4 : 0);
    p.box(x, y, 0, w, d, h, '#d9dcda', { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = q.shadeOf(s);
      q.wall(s, pl, lo, hi, 0, 0.03, q.col('#4a5058', f));
      if (s === 'e') {
        for (let k = 0; k < 9; k++) q.wall(s, pl, lo + k * d / 9, lo + (k + 1) * d / 9 - 0.003, 0.03, h, q.col(['#c08a55', '#b47e4a', '#c9955f'][(k * 2) % 3], f));
        restroom(q, pl, 0.17, on);
        return;
      }
      if (s === 'n') { q.wall(s, pl, lo + 0.05, lo + 0.13, 0, 0.19, q.col('#6b7179', f)); return; }
      if (st.closed) {
        q.wall(s, pl, lo + 0.012, hi - 0.012, 0, h - 0.02, q.col('#aeb4b8', f));
        slats(q, s, pl, lo + 0.012, hi - 0.012, 0.025, h - 0.03, 0.026, q.col('#838b91', f), Math.max(0.6, q.B * 0.005));
        return;
      }
      // Lit shelves in bright rows, the counter and whoever is at it.
      q.wall(s, pl, lo + 0.012, hi - 0.012, 0.012, h - 0.02, on ? q.lit('#fff0c6') : q.col('#a5cfdd', f));
      for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) {
        const u = lo + 0.03 + k * 0.034, hue = ['#e2574c', '#f2b632', '#4aa36c', '#3f7fd6', '#e98ad0'][(k * 3 + r * 2) % 5];
        q.wall(s, pl, u, u + 0.026, 0.05 + r * 0.05, 0.078 + r * 0.05, on ? q.lit(hue, 0.95) : q.col(hue, f * 0.86));
      }
      const clerk = on ? '#5a3a26' : '#33506a', cu = hi - 0.055;
      q.wall(s, pl, cu - 0.045, cu + 0.035, 0.012, 0.075, on ? q.lit('#c98d4e') : q.col('#8a6a48', f));
      q.wall(s, pl, cu - 0.015, cu + 0.015, 0.075, 0.125, on ? q.lit(clerk) : q.col(clerk, f)); wallDisc(q, s, pl, cu, 0.141, 0.014, on ? q.lit(clerk) : q.col(clerk, f), 10);
      for (const u of [lo + 0.012, lo + 0.27, hi - 0.012]) q.wall(s, pl, u - 0.004, u + 0.004, 0, h - 0.02, q.col('#4a5058', f));
      q.wall(s, pl, lo + 0.285, hi - 0.1, 0.0, 0.012, q.col('#4a5058', f));
    }) });
  });
  m.add(x - 0.03, y - 0.03, h, x + w + 0.035, y + d + 0.05, h + 0.035, (p) => p.box(x - 0.03, y - 0.03, h, w + 0.065, d + 0.08, 0.035, '#fbfaf6', { top: '#e7e8e4', faces: allSides((q, s) => {
    const [pl, lo, hi] = span(s, x - 0.03, y - 0.03, w + 0.065, d + 0.08);
    q.wall(s, pl, lo, hi, h, h + 0.009, staffLit(q) && !st.closed && s !== 'n' ? q.lit('#fff0c6') : q.col(SKY, q.shadeOf(s)));
  }) }));
  m.mark(x - 0.03, y - 0.03, w + 0.065, d + 0.08, h + 0.035);
  hvac(m, 0.6, 0.12, h + 0.035, 0.13, 0.1);
  // The canopy: one thin slab on two steel columns, its whole underside a lamp.
  const cx = 0.035, cy = 0.44, cw = 0.565, cd = 0.48, z = 0.395, slab = rounded(cx, cy, cw, cd, [0.03, 0.03, 0.03, 0.03], 3), lamp = rounded(cx + 0.012, cy + 0.012, cw - 0.024, cd - 0.024, [0.02, 0.02, 0.02, 0.02], 3);
  for (const py of [0.5, 0.86]) m.add(0.301, py - 0.014, 0.02, 0.329, py + 0.014, z, (p) => under(p, staffLit(p) && !st.closed ? 0.9 : 0).cylinder(0.315, py, 0.02, z, 0.0125, '#e4e8ea', false));
  m.add(cx, cy, z, cx + cw, cy + cd, z + 0.045, (p) => {
    const on = staffLit(p) && !st.closed;
    if (on) shafts(p, lamp, z, '#eaf4ff', 0.46);
    if (on) facets(p, lamp, (x0, y0, x1, y1) => p.poly([x0, y0, z, x1, y1, z, x1, y1, z + 0.012, x0, y0, z + 0.012], '#ffffff')); else prism(p, lamp, z, z + 0.012, '#eef3f4');
    prism(p, slab, z + 0.012, z + 0.045, SKY, '#f6f7f4');
    p.poly(rounded(cx + 0.02, cy + 0.02, cw - 0.04, cd - 0.04, [0.02, 0.02, 0.02, 0.02], 3).flatMap((n, k, a) => (k % 2 ? [] : [n, a[k + 1], z + 0.0455])), p.col('#e6e9e8'));
    for (const t of [0.36, 0.68]) p.line(cx + 0.02, cy + cd * t, z + 0.046, cx + cw - 0.02, cy + cd * t, z + 0.046, p.col('#cdd3d3'), Math.max(0.6, p.B * 0.006));
    if (on) { tube(p, rim(p, lamp, z + 0.004), '#ffffff', true, 0.01); tube(p, rim(p, slab, z + 0.031), '#53b1ff', true, 0.009); }
  });
  m.mark(cx, cy, cw, cd, z + 0.045);
}

const RUBBER = '#26282c', GOLD = '#ffc62e';
// A car tire lying flat on the ground.
function tire(p: Painter, x: number, y: number, r: number): void {
  p.disc(x, y, 0.003, r * 1.12, p.night ? 'rgba(6,10,24,0.45)' : 'rgba(18,28,39,0.3)');
  p.cylinder(x, y, 0.004, 0.044, r, RUBBER, true);
  p.disc(x, y, 0.045, r * 0.97, p.col('#3a3d42')); p.disc(x, y, 0.0455, r * 0.74, p.col('#e9e6dc')); p.disc(x, y, 0.046, r * 0.65, p.col('#2f3236'));
  p.disc(x, y, 0.0465, r * 0.46, p.col('#8f8a80')); p.disc(x, y, 0.047, r * 0.4, p.col('#6b675f'));
}
// A chain between two points of the picture, hanging a little.
function chain(p: Painter, a: readonly [number, number], b: readonly [number, number], sag: number): void {
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(2.4, p.B * 0.02))), at = (t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * p.B * 4 * t * (1 - t)];
  stroke(p, Array.from({ length: 13 }, (_, k) => at(k / 12)).flat(), p.col('#5b646c'), p.B * 0.011);
  for (let k = 0; k < n; k++) { const [X, Y] = at((k + 0.5) / n); dot(p, X, Y, p.B * 0.0062, p.col('#eef1f3')); }
}
// The restroom key: gold, and as big as the attendant could find.
function key(p: Painter, X: number, Y: number, f: number, s: number): void {
  const g = ctx(p), u = s * p.B, gold = p.col(GOLD);
  g.strokeStyle = gold; g.lineWidth = u * 0.36;
  g.beginPath(); g.arc(X, Y, u * 0.42, 0, TAU); g.stroke();
  stroke(p, [X + f * u * 0.5, Y - u * 0.1, X + f * u * 1.9, Y - u * 0.55], gold, u * 0.32);
  stroke(p, [X + f * u * 1.4, Y - u * 0.35, X + f * u * 1.55, Y + u * 0.1], gold, u * 0.26);
  stroke(p, [X + f * u * 1.75, Y - u * 0.5, X + f * u * 1.9, Y - u * 0.05], gold, u * 0.26);
}

function gasStation(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const sun: [number, number] = v ? [0.32, 0.68] : [0.24, 0.66], ix = v ? 0.315 : 0.24, [west, east] = v ? [0.18, 0.45] : [0.125, 0.355], wall = v ? 0.76 : 0.75;
  const sway = Math.sin(now.turn * TAU), hop = now.frame % 2, waiting = now.scene === 1 && !st.closed;
  const light = (x: number, y: number) => clamp(1.02 - Math.hypot(x - sun[0], y - sun[1]) * 0.8, 0.3, 0.95);
  lot(m, '#d6d1c6', (p) => {
    const floor = (q: Painter) => {
      q.flat(0.03, 0.03, 0.0035, 0.94, 0.94, q.col('#d9d4c9'));
      q.flat(0.03, 0.4, 0.004, wall - 0.01, 0.57, q.col('#c4c0b7'));
      for (const y of [0.59, 0.78]) q.line(0.03, y, 0.005, wall + 0.02, y, 0.005, q.col('#b5b0a5'), Math.max(0.6, q.B * 0.006));
      for (const x of v ? [0.6] : [0.45, 0.6]) q.line(x, 0.4, 0.005, x, 0.97, 0.005, q.col('#b5b0a5'), Math.max(0.6, q.B * 0.006));
      if (st.n === 1) { const x = v ? 0.71 : 0.64; q.disc(x, 0.78, 0.0052, 0.17, q.rgba('#8fc4d8', 0.55)); q.disc(x + 0.03, 0.75, 0.0054, 0.12, q.rgba('#d8f0f6', 0.5)); }
      // Where the tire has been dragged before.
      if (waiting) for (const [dx, a] of [[0, 0.2], [0.03, 0.14]]) q.flat(wall + 0.08 + dx, 0.5, 0.0055, 0.022, 0.42, q.rgba('#4c4a48', a));
    };
    if (st.closed || !staffLit(p)) { floor(p); return; }
    floodlit(p, sun[0], sun[1], 1.05, floor);
    pour(p, sun[0], sun[1], 0.55, '#ffffff', 0.42);
  });
  if (v) glassStation(m, st); else porcelainStation(m, st);
  const lit = (add: () => void) => (st.closed ? add() : lightUp(m, light, add));
  lit(() => {
    m.box(ix - 0.03, v ? 0.47 : 0.43, 0, 0.06, v ? 0.42 : 0.45, 0.02, '#eceae2', { top: '#f8f6f0' });
    for (const y of v ? [0.6, 0.76] : [0.565, 0.735]) pump(m, ix, y, v, st);
  });
  roundSign(m, v, st);
  if (st.closed) {
    for (const x of [0.2, 0.53, 0.86]) m.add(x - 0.02, 0.935, 0, x + 0.02, 0.965, 0.1, (p) => {
      p.cylinder(x, 0.95, 0, 0.016, 0.02, '#4a5058', true); p.line(x, 0.95, 0.01, x, 0.95, 0.095, p.col('#e8833a'), Math.max(1, p.B * 0.016));
      // A red and white chain across to the next one.
      const at = (t: number): Spot => [x + 0.33 * t, 0.95, 0.085 - 0.045 * 4 * t * (1 - t)];
      if (x < 0.8) for (let k = 0; k < 9; k++) p.line(...at(k / 9), ...at((k + 1) / 9), p.col(k % 2 ? '#f7f3ea' : PUMP_RED), Math.max(0.9, p.B * 0.011));
    });
    return;
  }
  const crew = v ? { shirt: SKY, hat: SUN, legs: '#2f3d55' } : { shirt: BOTTLE, hat: '#fbf8ee', legs: '#f1eee4' };
  lit(() => {
    if (st.event) {
      // Away it goes: the hose is still in the tank.
      const cx = (v ? 0.815 : 0.8) + sway * 0.007, cy = 0.815, from: Spot = [ix + 0.024, v ? 0.76 : 0.735, 0.135], to: Spot = [cx - 0.145, cy + 0.05, 0.07];
      auto(m, west, 0.66, 0, '#f0f0ec');
      m.add(ix + 0.031, 0.72, 0, cx - 0.151, 0.88, 0.16, (p) => {
        for (let k = 0; k < 3; k++) { const t = (k + now.turn) / 3; p.disc(cx - 0.165 - t * 0.11, cy - 0.03, 0.03 + t * 0.05, 0.016 + t * 0.022, p.rgba('#f2f1ee', 0.8 - t * 0.55)); }
        const w = Math.max(1.3, p.B * 0.017);
        p.line(...from, to[0], to[1], to[2] + sway * 0.004, p.col('#1b1c1f'), w); p.line(...to, to[0] - 0.05, to[1] - 0.012, to[2] + 0.008, p.col(PUMP_RED), w * 1.7);
      });
      auto(m, cx, cy, 1, '#e8b23a');
      act(m, v ? 0.42 : 0.47, 0.945, 3, { ...crew, h: 0.215, toward: [1, 0], arms: hop ? [146, -138] : [132, -154], step: hop ? 0.8 : -0.5, lean: 0.06 }, undefined, 0, 0.022);
    } else {
      auto(m, east, 0.65, 2, CAR_PAINT[v ? 4 : 0]);
      if (st.busy) auto(m, west, 0.66, 0, CAR_PAINT[v ? 6 : 1]);
      act(m, east + 0.02, v ? 0.845 : 0.85, 3 + v, { ...crew, toward: [0, -1], arms: [88 + sway * 24, 70 - sway * 20], lean: 0.1 }, (p, at) => dot(p, at.near[0], at.near[1] - 1, p.B * 0.012, p.col('#fdf3b0')));
      if (st.busy) {
        const wx = v ? (waiting ? 0.66 : 0.69) : 0.62;
        auto(m, wx, 0.72, 2, v ? '#2f8f8f' : CAR_PAINT[6], { foam: now.turn });
        act(m, wx + 0.115, 0.755, 8, { shirt: '#f4c542', legs: '#5f86bf', hat: '#3f7fd6', toward: [-1, 0], arms: [98 + sway * 26, 74], lean: 0.12 },
          (p, at) => dot(p, at.near[0], at.near[1], p.B * 0.017, p.col('#ff9a3d')), 0, 0.028);
        m.add(wx + 0.095, 0.835, 0, wx + 0.145, 0.885, 0.06, (p) => { p.cylinder(wx + 0.12, 0.86, 0, 0.045, 0.022, '#3f7fd6', true); p.blob(wx + 0.12, 0.86, 0.05, 0.022, '#f4fbff'); });
        // Bubbles, getting away.
        m.add(wx - 0.09, 0.56, 0.17, wx + 0.085, 0.87, 0.39, (p) => {
          for (let k = 0; k < 5; k++) {
            const t = (hash01(k, 1, 4) + now.turn) % 1, x = wx + (hash01(k, 2, 4) - 0.5) * 0.18, y = 0.62 + hash01(k, 3, 4) * 0.24;
            dot(p, p.X(x, y), p.Y(x, y, 0.17 + t * 0.2), p.B * (0.008 + 0.006 * hash01(k, 5, 4)), p.rgba('#e6f8ff', 0.85 - t * 0.6));
          }
        });
      } else if (!waiting) act(m, wall - 0.05, 0.6, 5, { shirt: '#e98ad0', toward: [0, 1], arms: [70, 10], step: 0.7 }, (p, at) => dot(p, at.near[0], at.near[1] - p.B * 0.006, p.B * 0.011, p.col('#fffdf5')));
    }
    if (waiting) {
      // The key to the restroom is chained to a tire, and there is a line.
      const x = wall + 0.11, pull = 0.014 * Math.max(0, sway);
      m.add(x - 0.08, 0.5 - pull, 0, x + 0.08, 0.66 - pull, 0.055, (p) => tire(p, x, 0.58 - pull, 0.077));
      act(m, x - 0.015, 0.35 - pull, 2, { h: 0.23, shirt: '#e23a30', legs: '#27354f', toward: [0, -1], arms: [104, -58], lean: 0.2 + pull * 3, step: hop ? 0.9 : 0.7 }, (p, at) => {
        chain(p, at.near, at.far, 0.035); chain(p, at.far, [p.X(x, 0.52 - pull), p.Y(x, 0.52 - pull, 0.045)], 0.002);
        key(p, at.near[0], at.near[1], at.f, 0.026);
      });
      // Next in line: out in the open, or up against the shop when there are cars about.
      const next = st.open ? [[x + 0.005, 0.785], [x - 0.12, 0.925]] : [[x - 0.12, 0.45], [x - 0.21, 0.478]];
      next.forEach(([wx, wy], k) => {
        const bob = (hop + k) % 2, [shirt, legs] = k ? ['#1fa89f', '#5a3f2e'] : ['#8c5bb8', '#3d3a55'];
        act(m, wx, wy, 11 + k * 5, { h: 0.225, shirt, legs, toward: k || !st.open ? [1, 0.2] : [0.3, 1], pose: 'cross', lean: 0.03 + bob * 0.05 }, undefined, bob * 0.01);
      });
    } else m.add(wall + 0.025, 0.24, 0, wall + 0.135, 0.35, 0.2, (p) => {
      tire(p, wall + 0.08, 0.295, 0.052);
      if (!p.visible('e')) return;
      // The key on its hook by the door, and what it's chained to.
      const X = p.X(wall + 0.004, 0.265), Y = (z: number) => p.Y(wall + 0.004, 0.265, z);
      chain(p, [X, Y(0.13)], [p.X(wall + 0.06, 0.295), p.Y(wall + 0.06, 0.295, 0.045)], 0.004); key(p, X, Y(0.145), 0.01, 0.018);
    });
  });
  planter(m, wall + 0.04, 0.045, 0.16, 0.05, v ? '#ffd23e' : '#e5484d');
}

export const GAS_STATION = defineDistrict({
  key: 'gas_station', name: 'Gas Station', family: 'commerce', size: 1, height: 0.75, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['A car filling up', 'A car at every pump and one in the suds', 'Shutters down, pumps hooded', 'A car drives off with the hose still in its tank'],
  front: 'The pumps, the canopy and the shop face +y; the restroom door is on the east side.',
  lit: 'staff',
  build: gasStation,
});

// ---- Supermarket ----------------------------------------------------------------------------------------

const TOMATO = '#e5502e', CREAM = '#fbf5e6', LEAF = '#3f9f52', FRUIT = ['#d8362b', '#f0963a', '#efc93c', '#6bb046', '#8a4a97', '#e8604a'] as const;

// The shade of a slope whose upward normal is (nx, ny, nz), or null if it faces away.
function slope(p: Painter, nx: number, ny: number, nz: number): number | null {
  const l = Math.hypot(nx, ny, nz) || 1, a = (p.A(nx, ny) - p.A(0, 0)) / l, b = (p.Bv(nx, ny) - p.Bv(0, 0)) / l, z = nz / l;
  if (a + b + 0.8165 * z <= 0.002) return null;
  const wa = Math.max(0, a), wb = Math.max(0, b), wz = Math.max(0, z);
  return (wa * 0.7 + wb * 0.9 + wz * 1.04) / (wa + wb + wz);
}

// Draws inside a shape on a wall, [u, z, ...], cutting off what leaves it.
function inside(p: Painter, side: Side, plane: number, pts: readonly number[], draw: () => void): void {
  const g = ctx(p);
  g.save(); g.beginPath();
  for (let k = 0; k < pts.length; k += 2) { const [x, y] = onWall(side, plane, pts[k]); g.lineTo(p.X(x, y), p.Y(x, y, pts[k + 1])); }
  g.closePath(); g.clip(); draw(); g.restore();
}

// A shopping cart at (x, y) heading at angle `a`: a wire basket, a red handle, and groceries by `load`.
function cart(p: Painter, x: number, y: number, a: number, load = 0, s = 1): void {
  const c = Math.cos(a) * s, n = Math.sin(a) * s, at = (u: number, v: number): [number, number] => [x + c * u - n * v, y + n * u + c * v];
  const quad = (u0: number, u1: number, v: number): number[] => [...at(u0, -v), ...at(u1, -v), ...at(u1, v), ...at(u0, v)], lw = Math.max(0.7, p.B * 0.007 * s);
  const lo = quad(-0.032, 0.042, 0.024), hi = quad(-0.044, 0.058, 0.034), z0 = 0.044 * s, z1 = 0.098 * s, wire = p.col('#8e989f');
  for (const [u, v] of [[-0.034, -0.026], [0.042, -0.026], [0.042, 0.026], [-0.034, 0.026]]) { const [wx, wy] = at(u, v); p.disc(wx, wy, 0.008, 0.01 * s, p.col('#2e3238')); p.line(wx, wy, 0.012, wx, wy, z0, wire, lw); }
  p.poly(up(hi, z1), p.col('#5b646d'));
  for (let k = 0; k < 4; k++) {
    const i = 2 * k, j = (i + 2) % 8, shade = faceShade(p, lo[j + 1] - lo[i + 1], lo[i] - lo[j]);
    if (shade !== null) p.poly([lo[i], lo[i + 1], z0, lo[j], lo[j + 1], z0, hi[j], hi[j + 1], z1, hi[i], hi[i + 1], z1], p.col('#d3dade', shade));
    p.line(hi[i], hi[i + 1], z1, hi[j], hi[j + 1], z1, p.col('#eef2f4'), lw);
  }
  if (load) for (let k = 0; k < 6; k++) {
    const [gx, gy] = at(-0.03 + (k % 3) * 0.032, k > 2 ? 0.013 : -0.014);
    p.blob(gx, gy, z1 + 0.01 + 0.016 * hash01(k, 2, load), 0.017 * s, [...FRUIT, '#c9a06a', '#f4f1ea'][(k * 3 + load) % 8]);
  }
  const [ax, ay] = at(-0.062, -0.034), [bx, by] = at(-0.062, 0.034);
  for (const [qx, qy, hx, hy] of [[ax, ay, hi[0], hi[1]], [bx, by, hi[6], hi[7]]]) p.line(qx, qy, 0.12 * s, hx, hy, z1, wire, lw);
  p.line(ax, ay, 0.12 * s, bx, by, 0.12 * s, p.col('#e0352b'), Math.max(1, p.B * 0.017 * s));
}
// Carts pushed into one another, the first at (x, y) and the rest behind it.
function cartTrain(p: Painter, x: number, y: number, a: number, n: number, gap = 0.047, wag = 0): void {
  const order = Array.from({ length: n }, (_, k) => k), c = Math.cos(a), s = Math.sin(a);
  if (nearing(p, c, s)) order.reverse();
  for (const k of order) { const w = wag * Math.sin(k * 0.9); cart(p, x - c * k * gap - s * w, y - s * k * gap + c * w, a); }
}
const ANGLE = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
// Someone pushing a full cart, heading `dir`.
function shopper(m: DistrictModel, x: number, y: number, dir: number, k: number, step: number, o: Act = {}, load = k + 1): void {
  const [fx, fy] = HEAD[dir & 3], cx = x + fx * 0.095, cy = y + fy * 0.095, r = 0.035;
  m.add(Math.min(x, cx + fx * 0.055) - r, Math.min(y, cy + fy * 0.055) - r, 0, Math.max(x, cx + fx * 0.055) + r, Math.max(y, cy + fy * 0.055) + r, 0.23, (p) => {
    const push = () => cart(p, cx, cy, ANGLE[dir & 3], load), walk = () => actor(p, x, y, 0, k, { toward: [fx, fy], arms: [66, 60], step, lean: 0.05, ...o });
    if (nearing(p, fx, fy)) { walk(); push(); } else { push(); walk(); }
  });
}

// The glass of a market's front from u0 to u1: warmest at the top by night, full of sky by day.
function shopGlass(p: Painter, plane: number, u0: number, u1: number, top: number, on: boolean, closed: boolean, warm: string): string {
  const f = p.shadeOf('s'), rise = (stops: readonly (readonly [number, string])[]) => grade(p, [u0, plane, 0], [u1, plane, 0], [u0, plane, top], stops);
  if (on) return rise([[0, '#fff2cc'], [0.45, '#ffdf9a'], [1, warm]]);
  return closed ? p.col('#6f8c98', f) : rise([[0, p.col('#86b7c9', f)], [1, p.col('#c3e3ee', f)]]);
}

// What shows through a market's front window: lamps, aisles of goods, checkouts and shoppers, over
// [u0, u1] with `full` of the checkouts busy.
function aisles(p: Painter, plane: number, u0: number, u1: number, top: number, on: boolean, full: number, door: readonly [number, number]): void {
  const f = p.shadeOf('s'), c = (hex: string, k = 1) => (on ? p.lit(hex, k) : p.col(hex, f * 0.82 * k)), rect = (a: number, b: number, z0: number, z1: number, fill: string) => p.wall('s', plane, a, b, z0, z1, fill);
  const n = Math.round((u1 - u0) / 0.19), w = (u1 - u0) / n;
  for (let k = 0; k < n; k++) {
    const a = u0 + k * w + 0.02, b = a + w - 0.045, mid = (a + b) / 2;
    if (b > door[0] - 0.02 && a < door[1] + 0.02) continue;
    rect(a, b, 0.02, 0.215, c('#b98c58', 0.9));
    const pack = (b - a - 0.012) / 3;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++)
      rect(a + 0.008 + i * pack, a + 0.002 + (i + 1) * pack, 0.09 + r * 0.041, 0.121 + r * 0.041, c([...FRUIT, '#3f7fd6', '#f4f1ea'][(k * 3 + r * 5 + (i >> 1)) % 8]));
    // A checkout in front, its lamp up when it's open.
    rect(a - 0.004, b + 0.006, 0, 0.055, c('#d8432f')); rect(a - 0.004, b + 0.006, 0.055, 0.064, c('#f7f0df'));
    if (hash01(k, 3, 5) < full) {
      const who = on ? p.lit('#5b3420') : p.col('#2f4452');
      rect(mid - 0.018, mid + 0.018, 0.064, 0.12, who); wallDisc(p, 's', plane, mid, 0.137, 0.016, who, 10);
      wallLine(p, 's', plane, [b - 0.01, 0.064, b - 0.01, 0.16], c('#8a8f94'), Math.max(0.6, p.B * 0.005)); wallDisc(p, 's', plane, b - 0.01, 0.168, 0.012, on ? '#fffbe6' : p.col('#f4e3a0', f), 8);
    }
  }
  if (on && top > 0.3) for (let z = 0.29; z < top - 0.03; z += 0.13) for (let u = u0 + 0.06; u < u1; u += 0.13) wallDisc(p, 's', plane, u + (z > 0.4 ? 0.065 : 0), z, 0.0135, '#fffdf0', 8);
}

// Glass doors that slide apart and together with the loop, someone always coming or going.
function sliders(p: Painter, plane: number, u0: number, u1: number, z1: number, on: boolean, shut: boolean, frame: number, trim: string): void {
  const f = p.shadeOf('s'), gap = shut ? 0 : [0, 0.6, 1, 0.6][frame] * (u1 - u0) * 0.24, mid = (u0 + u1) / 2, half = (u1 - u0) / 4, lw = Math.max(0.8, p.B * 0.008);
  p.wall('s', plane, u0, u1, 0, z1, on ? p.lit('#ffeec4') : p.col(shut ? '#5c7682' : '#6f97a8', f));
  if (gap > 0) { const who = on ? p.lit('#8a5530') : p.col('#3b5262', f); p.wall('s', plane, mid - 0.018, mid + 0.018, 0, 0.115, who); wallDisc(p, 's', plane, mid, 0.133, 0.0165, who, 10); }
  for (const s of [-1, 1]) {
    const a = mid + s * gap, b = a + s * half;
    p.wall('s', plane, Math.min(a, b), Math.max(a, b), 0, z1, on ? 'rgba(255,253,244,0.88)' : p.col(shut ? '#6a8591' : '#d3ebf2', f));
    for (const u of [a, b, s > 0 ? u1 : u0]) wallLine(p, 's', plane, [u, 0, u, z1], trim, lw);
  }
}

// The market's great apple, a landmark by the street: lit from inside at night.
function apple(p: Painter, x: number, y: number, z: number, r: number, on: boolean): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.B;
  if (on) glowAt(p, x, y, z, r * 3.1, '#ff6a4d', 0.6);
  const grad = g.createRadialGradient(X - R * 0.4, Y - R * 0.45, R * 0.1, X, Y, R * 1.35), hue = (hex: string, f: number) => (on ? p.lit(hex, f) : p.col(hex, f));
  grad.addColorStop(0, hue('#ff8a6a', on ? 1.1 : 1)); grad.addColorStop(0.4, hue('#e8362c', 1)); grad.addColorStop(1, hue('#a81f22', on ? 1.15 : 0.95));
  g.beginPath(); g.moveTo(X, Y - R * 0.72);
  g.bezierCurveTo(X + R * 0.5, Y - R * 1.2, X + R * 1.25, Y - R * 0.75, X + R * 1.05, Y + R * 0.1); g.bezierCurveTo(X + R * 0.9, Y + R * 0.75, X + R * 0.4, Y + R * 1.1, X, Y + R * 0.9);
  g.bezierCurveTo(X - R * 0.4, Y + R * 1.1, X - R * 0.9, Y + R * 0.75, X - R * 1.05, Y + R * 0.1); g.bezierCurveTo(X - R * 1.25, Y - R * 0.75, X - R * 0.5, Y - R * 1.2, X, Y - R * 0.72);
  g.closePath(); g.fillStyle = grad; g.fill();
  stroke(p, [X, Y - R * 0.7, X + R * 0.12, Y - R * 1.25], hue('#6b4423', 1), R * 0.16);
  g.fillStyle = hue('#58b548', 1); g.beginPath(); g.moveTo(X + R * 0.1, Y - R);
  g.quadraticCurveTo(X + R * 0.45, Y - R * 1.6, X + R, Y - R * 1.35); g.quadraticCurveTo(X + R * 0.75, Y - R * 0.85, X + R * 0.1, Y - R); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(X - R * 0.5, Y - R * 0.4, R * 0.14, R * 0.26, 0.5, 0, TAU); g.fill();
}

const FEET = 0.1, CROWN = 0.76;
// The arch at share t of its way across: x and z.
function arch(t: number, lift = 0): [number, number] { const s = 2 * t - 1; return [1 + 0.9 * s, FEET + lift + (CROWN - FEET) * (1 - s * s)]; }
function archLine(lift: number, t0 = 0, t1 = 1, n = 30): number[] { const out: number[] = []; for (let k = 0; k <= n; k++) out.push(...arch(t0 + (t1 - t0) * k / n, lift)); return out; }

function archMarket(m: DistrictModel, st: Stage, frame: number): void {
  const yb = 0.07, yf = 1.05, glass = 0.93, N = 30;
  m.add(0.06, 0.06, 0, 1.94, 1.06, 0.83, (sky) => {
    const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.3 : 0);
    p.box(0.1, 0.12, 0, 1.8, 0.82, FEET, '#a8553e');
    if (p.visible('n')) {
      // The back: an arch of cream stucco, the loading door and a row of vents.
      const f = p.shadeOf('n'), curve = archLine(-0.03);
      wallShape(p, 'n', 0.12, [0.1, 0, ...curve, 1.9, 0], p.col('#f0e6cf', f));
      wallShape(p, 'n', 0.12, [0.1, 0, 0.1, 0.1, 1.9, 0.1, 1.9, 0], p.col('#a8553e', f));
      p.wall('n', 0.119, 0.7, 1.05, 0, 0.27, p.col('#cfc6b2', f)); p.wall('n', 0.118, 0.725, 1.025, 0, 0.25, p.col('#9aa1a8', f));
      slats(p, 'n', 0.118, 0.725, 1.025, 0.03, 0.25, 0.03, p.col('#7b838a', f), Math.max(0.5, p.B * 0.004));
      p.wall('n', 0.119, 1.2, 1.3, 0, 0.2, p.col(TOMATO, f));
      for (let k = 0; k < 6; k++) p.wall('n', 0.119, 0.52 + k * 0.17, 0.62 + k * 0.17, 0.4, 0.46, on ? p.lit('#ffdf98') : p.col('#9cc3d2', f));
    }
    if (p.visible('s')) {
      const f = p.shadeOf('s'), pane = [0.17, 0, ...archLine(-0.05, 0.05, 0.95), 1.83, 0];
      wallShape(p, 's', glass, pane, shopGlass(p, glass, 0.2, 1.8, 0.7, on, st.closed, '#ffbf62'));
      inside(p, 's', glass, pane, () => {
        if (!st.closed) aisles(p, glass, 0.2, 1.8, 0.66, on, st.busy ? 1 : 0.5, [0.87, 1.13]);
        sliders(p, glass, 0.87, 1.13, 0.215, on, st.closed, frame, p.col('#f7f3ea', f));
        const bar = on ? 'rgba(122,74,28,0.55)' : p.col('#f7f3ea', f), lw = Math.max(0.7, p.B * 0.0085);
        for (let k = 1; k < 13; k++) { const u = 0.2 + k * 1.6 / 13; if (u < 0.86 || u > 1.14) wallLine(p, 's', glass, [u, 0.225, u, 0.75], bar, lw); }
        for (const z of [0.225, 0.4, 0.56]) wallLine(p, 's', glass, [0.1, z, 1.9, z], bar, lw);
        if (st.closed) slats(p, 's', glass, 0.15, 1.85, 0.02, 0.22, 0.028, p.col('#a9b2b6', f), Math.max(0.6, p.B * 0.006));
      });
    }
    // The roof, one sweep from the ground to the ground, with a rib of cream every so often.
    const order = Array.from({ length: N }, (_, k) => k);
    if (!nearing(p, 1, 0)) order.reverse();
    for (const k of order) {
      const [x0, z0] = arch(k / N), [x1, z1] = arch((k + 1) / N), f = slope(p, z0 - z1, 0, x1 - x0);
      if (f === null) continue;
      p.poly([x0 - 0.002, yb, z0, x1 + 0.002, yb, z1, x1 + 0.002, yf, z1, x0 - 0.002, yf, z0], sky.col(TOMATO, f));
      if (k % 6 === 2) p.poly([x0, yb, z0 + 0.001, x0 + 0.02, yb, z0 + 0.001 + (z1 - z0) * 0.3, x0 + 0.02, yf, z0 + 0.001 + (z1 - z0) * 0.3, x0, yf, z0 + 0.001], sky.col('#f4b49c', f));
    }
    // Skylights down both slopes, bright from below after dark.
    for (const t0 of [0.265, 0.665]) for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) {
      const [x0, z0] = arch(t0 + i * 0.035), [x1, z1] = arch(t0 + (i + 1) * 0.035), f = slope(p, z0 - z1, 0, x1 - x0), y = 0.2 + j * 0.265;
      if (f !== null) p.poly([x0, y, z0 + 0.002, x1, y, z1 + 0.002, x1, y + 0.17, z1 + 0.002, x0, y + 0.17, z0 + 0.002], on ? p.lit(i ? '#ffd58a' : '#ffe6b0') : sky.col(i ? '#a9d3e0' : '#bfe2ec', f));
    }
    for (const [s, y] of [['s', yf], ['n', yb]] as const) if (p.visible(s)) {
      const outer = archLine(0.004), inner: number[] = [];
      for (let k = 30; k >= 0; k--) { const [u, z] = arch(k / 30, -0.066); inner.push(u, Math.max(0, z)); }
      wallShape(p, s, y, [...outer, ...inner], p.col(CREAM, p.shadeOf(s) * 1.06));
      if (s === 's') tube(p, standing(archLine(-0.031), yf + 0.004), '#ff5a3c', !st.closed, 0.011);
    }
    // Concrete footings where the arch comes down.
    for (const x of nearing(p, 1, 0) ? [1.875, 0.065] : [0.065, 1.875]) if (p.visible(x > 1 ? 'e' : 'w') || p.visible('s')) {
      const s = x > 1 ? 'e' : 'w', plane = x > 1 ? x + 0.06 : x;
      if (p.visible(s)) { p.wall(s, plane, yb, yf + 0.006, 0, FEET, p.col('#d6cfbf', p.shadeOf(s))); p.flat(x, yb, FEET, 0.06, yf + 0.006 - yb, sky.col('#e2dccd')); }
      if (p.visible('s')) p.wall('s', yf + 0.006, x, x + 0.06, 0, FEET, p.col('#d6cfbf', p.shadeOf('s')));
    }
  });
  for (const [x, w, h] of [[0.1, 1.8, 0.26], [0.36, 1.28, 0.55], [0.62, 0.76, 0.74]] as const) m.mark(x, 0.1, w, 0.93, h);
}

// The market's great carrot, planted by the street.
function carrot(p: Painter, x: number, y: number, z: number, r: number, on: boolean): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.B, hue = (hex: string, f = 1) => (on ? p.lit(hex, f) : p.col(hex, f));
  if (on) glowAt(p, x, y, z, r * 3, '#ff9a3d', 0.55);
  g.lineCap = 'round';
  for (const [dx, dy, hex, w] of [[-0.95, -2.0, '#3f8f3c', 0.3], [0.95, -2.05, '#3f8f3c', 0.3], [-0.4, -2.35, '#58b548', 0.32], [0.45, -2.4, '#58b548', 0.32], [0, -2.1, '#79c95a', 0.3]] as const) {
    g.strokeStyle = hue(hex); g.lineWidth = R * w;
    g.beginPath(); g.moveTo(X, Y - R * 0.8); g.quadraticCurveTo(X + dx * R * 0.35, Y + dy * R * 0.75, X + dx * R, Y + dy * R); g.stroke();
  }
  g.lineCap = 'butt';
  const grad = g.createLinearGradient(X - R * 0.75, 0, X + R * 0.75, 0);
  grad.addColorStop(0, hue('#ffa24d', on ? 1.05 : 1)); grad.addColorStop(0.4, hue('#f57f1f')); grad.addColorStop(1, hue('#c4560f', on ? 1.15 : 1));
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(X, Y - R * 0.86);
  g.bezierCurveTo(X + R * 0.7, Y - R * 1.02, X + R * 0.86, Y - R * 0.55, X + R * 0.62, Y + R * 0.1); g.quadraticCurveTo(X + R * 0.36, Y + R * 1.1, X, Y + R * 1.95);
  g.quadraticCurveTo(X - R * 0.36, Y + R * 1.1, X - R * 0.62, Y + R * 0.1); g.bezierCurveTo(X - R * 0.86, Y - R * 0.55, X - R * 0.7, Y - R * 1.02, X, Y - R * 0.86);
  g.closePath(); g.fill();
  for (const [a, b, dy] of [[-0.66, -0.2, -0.32], [0.1, 0.62, -0.08], [-0.52, -0.12, 0.3], [0.05, 0.38, 0.62], [-0.3, 0.02, 0.98]])
    stroke(p, [X + a * R, Y + dy * R, X + b * R, Y + (dy + 0.08) * R], hue('#c4560f', on ? 1.1 : 1), R * 0.1);
}

function timberMarket(m: DistrictModel, st: Stage, frame: number): void {
  const x0 = 0.08, x1 = 1.92, yb = 0.1, yf = 0.93, eave = 0.33, ridge = 0.6, w = (x1 - x0) / 3, front = 0.995, back = 0.06;
  // Three timber gables side by side, all glass to the street, the sun on their eastern slopes.
  m.add(0.04, 0.05, 0, 1.96, 1, 0.64, (sky) => {
    const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.34 : 0), boards = ['#c98f55', '#bb8148', '#d29a61'];
    p.box(x0, yb, 0, x1 - x0, yf - yb, eave, '#c8c3b6', { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x0, yb, x1 - x0, yf - yb), f = q.shadeOf(s);
      if (s === 's') return;
      if (s !== 'n') for (let k = 0; k < 24; k++) q.wall(s, pl, lo + k * (hi - lo) / 24, lo + (k + 1) * (hi - lo) / 24, 0, eave, q.col(boards[(k * 5) % 3], f));
      q.wall(s, pl, lo, hi, 0, 0.045, q.col('#8f8a80', f));
      if (s !== 'n') q.wall(s, pl, lo + 0.12, hi - 0.16, 0.17, 0.25, on ? q.lit('#ffdf98') : q.col('#86aebc', f));
      else {
        q.wall(s, pl, 0.62, 0.98, 0, 0.27, q.col('#a9a598', f)); q.wall(s, pl, 0.645, 0.955, 0, 0.25, q.col('#8e979e', f));
        slats(q, s, pl, 0.645, 0.955, 0.03, 0.25, 0.03, q.col('#747d85', f), Math.max(0.5, q.B * 0.004));
        q.wall(s, pl, 1.2, 1.3, 0, 0.2, q.col('#4c7a55', f));
      }
    }) });
    for (let k = 0; k < 3; k++) {
      const a = x0 + k * w, b = a + w, mid = a + w / 2;
      if (p.visible('n')) wallShape(p, 'n', yb, [a, eave, b, eave, mid, ridge], p.col('#b9b4a7', p.shadeOf('n')));
      if (!p.visible('s')) continue;
      const f = p.shadeOf('s'), pane = [a + 0.03, 0, a + 0.03, eave - 0.005, mid, ridge - 0.045, b - 0.03, eave - 0.005, b - 0.03, 0];
      wallShape(p, 's', yf, [a, 0, a, eave, mid, ridge, b, eave, b, 0], p.col('#c98f55', f));
      wallShape(p, 's', yf, pane, shopGlass(p, yf, a, b, 0.55, on, st.closed, '#ffb95a'));
      inside(p, 's', yf, pane, () => {
        if (!st.closed) aisles(p, yf, a + 0.03, b - 0.03, 0.5, on, st.busy ? 1 : 0.5, k === 1 ? [0.88, 1.12] : [9, 9]);
        const wood = on ? '#8a5a2c' : p.col('#c98f55', f * 0.96), lw = Math.max(0.9, p.B * 0.012);
        if (k === 1) sliders(p, yf, 0.88, 1.12, 0.21, on, st.closed, frame, wood);
        // Tie beam, king post and struts, and slats over the outer bays.
        wallLine(p, 's', yf, [a, eave - 0.01, b, eave - 0.01], wood, lw * 1.5); wallLine(p, 's', yf, [mid, eave, mid, ridge], wood, lw * 1.2);
        wallLine(p, 's', yf, [mid - 0.15, eave + 0.115, mid, eave, mid + 0.15, eave + 0.115], wood, lw);
        for (const u of [a + w * 0.27, a + w * 0.73]) wallLine(p, 's', yf, [u, 0.21, u, eave], wood, lw * 0.8);
        if (k !== 1) for (let j = 0; j < 9; j++) { const u = k ? b - 0.04 - j * 0.022 : a + 0.04 + j * 0.022; wallLine(p, 's', yf, [u, 0, u, eave], wood, lw * 0.75); }
        if (st.closed) slats(p, 's', yf, a, b, 0.02, 0.3, 0.028, p.col('#a9b2b6', f), Math.max(0.6, p.B * 0.006));
      });
    }
    const order = [0, 1, 2];
    if (!nearing(p, 1, 0)) order.reverse();
    for (const k of order) {
      const a = x0 + k * w, b = a + w, mid = a + w / 2, h = ridge - eave;
      const west = () => {
        const f = slope(p, -h, 0, w / 2); if (f === null) return;
        p.poly([a, back, eave, mid, back, ridge, mid, front, ridge, a, front, eave], sky.col('#e4e7e2', f));
        for (let j = 1; j < 8; j++) { const y = back + (front - back) * j / 8; p.line(a, y, eave, mid, y, ridge, sky.col('#c9cec8', f), Math.max(0.5, p.B * 0.005)); }
      };
      const east = () => {
        const f = slope(p, h, 0, w / 2); if (f === null) return;
        p.poly([mid, back, ridge, b, back, eave, b, front, eave, mid, front, ridge], sky.col('#e4e7e2', f));
        for (let j = 0; j < 5; j++) for (let i = 0; i < 2; i++) {
          const y = back + 0.07 + j * 0.165, at = (t: number): [number, number] => [mid + (b - mid) * t, ridge - h * t + 0.004], [ua, za] = at(0.09 + i * 0.44), [ub, zb] = at(0.5 + i * 0.44);
          p.poly([ua, y, za, ub, y, zb, ub, y + 0.15, zb, ua, y + 0.15, za], sky.col('#24447e', f * 1.12));
          p.line((ua + ub) / 2, y, (za + zb) / 2 + 0.001, (ua + ub) / 2, y + 0.15, (za + zb) / 2 + 0.001, sky.rgba('#7f9fd4', 0.7), Math.max(0.5, p.B * 0.005));
        }
      };
      if (order[0] === 0) { west(); east(); } else { east(); west(); }
    }
    for (const [s, y] of [['s', front], ['n', back]] as const) if (p.visible(s)) {
      const top: number[] = [], low: number[] = [];
      for (let k = 0; k <= 6; k++) { const u = x0 + k * w / 2, z = k % 2 ? ridge : eave; top.push(u, z + 0.004); low.unshift(u, z - 0.036); }
      wallShape(p, s, y, [...top, ...low.flatMap((_, i) => (i % 2 ? [] : [low[i], low[i + 1]]))], p.col('#fbf8f0', p.shadeOf(s) * 1.06));
      if (s === 's' && on) { const line: number[] = []; for (let k = 0; k <= 6; k++) line.push(x0 + k * w / 2, y + 0.003, (k % 2 ? ridge : eave) - 0.017); tube(p, line, '#ffd98a', true, 0.0085); }
    }
  });
  m.mark(x0, yb, x1 - x0, front - yb, eave); for (let k = 0; k < 3; k++) m.mark(x0 + k * w + w * 0.22, yb, w * 0.56, front - yb, 0.5);
  // One long canopy over the walk.
  for (const x of [0.2, 0.72, 1.28, 1.8]) m.add(x - 0.012, 1.036, 0, x + 0.012, 1.06, 0.285, (p) => under(p, staffLit(p) && !st.closed ? 0.6 : 0).box(x - 0.01, 1.04, 0, 0.02, 0.018, 0.285, '#a8703a'));
  m.add(0.1, 1.0, 0.285, 1.9, 1.064, 0.31, (p) => {
    p.box(0.1, yf, 0.285, 1.8, 0.134, 0.024, '#4a4f55', { top: '#6a7076' });
    if (p.visible('s') && staffLit(p) && !st.closed) p.wall('s', 1.0645, 0.1, 1.9, 0.285, 0.292, p.lit('#fff0c4'));
  });
}

// Fruit and vegetables on two steps by the doors, from x to x + w; a green sheet over them after hours.
function produce(m: DistrictModel, x: number, y: number, w: number, seed: number, closed: boolean): void {
  const n = Math.round(w / 0.095), b = w / n;
  m.add(x, y, 0, x + w, y + 0.12, 0.17, (p) => {
    p.box(x, y, 0, w, 0.06, 0.085, '#a9743f'); p.box(x, y + 0.06, 0, w, 0.055, 0.045, '#b98248');
    if (closed) { p.box(x - 0.004, y - 0.004, 0.085, w + 0.008, 0.064, 0.03, '#3c7a52'); p.box(x - 0.004, y + 0.06, 0.045, w + 0.008, 0.06, 0.03, '#44875c'); return; }
    for (const [yy, z, s] of [[y + 0.03, 0.09, 0], [y + 0.088, 0.05, 2]] as const) for (let k = 0; k < n; k++) for (let i = 0; i < 4; i++)
      p.blob(x + (k + 0.2 + 0.2 * i) * b, yy + (i % 2 ? 0.012 : -0.01), z + 0.008, 0.0185, FRUIT[(k * 2 + s + seed) % FRUIT.length]);
  });
}

function supermarket(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const face = 1.06, sway = Math.sin(now.turn * TAU), hop = now.frame % 2 ? 0.8 : -0.8, open = !st.closed, flock = now.scene === 1 && open;
  const light = (x: number, y: number) => clamp(0.95 - Math.max(0, y - face) * 0.85 - Math.max(0, Math.abs(x - 1) - 0.7) * 0.5, 0.14, 0.92);
  lot(m, '#747b83', (p) => {
    p.flat(0.03, 0.03, 0.0035, 1.94, 1.14, p.col('#d8d1c2'));
    p.flat(0.03, 1.17, 0.004, 1.94, 0.015, p.col('#efeae0'));
    const lw = Math.max(0.7, p.B * 0.011), white = p.col('#eceae3');
    for (const x of BAYS) for (const y of [1.66, 1.24]) for (const s of [-0.097, 0.097]) p.line(x + s, y, 0.005, x + s, y + 0.29, 0.005, white, lw);
    for (let k = 0; k < 6; k++) p.flat(0.885, 1.22 + k * 0.125, 0.005, 0.23, 0.055, white);
    if (flock) {
      // The dog has worn a ring in the asphalt.
      const ring: number[] = [];
      for (let k = 0; k <= 40; k++) ring.push(FOLD[0] + Math.cos(k / 40 * TAU) * FOLD[2], FOLD[1] + Math.sin(k / 40 * TAU) * FOLD[2], 0.006);
      p.strokePoly(ring, p.rgba('#cfc9bb', 0.4), p.B * 0.03, true);
    }
    if (staffLit(p) && open) for (const x of [0.4, 1, 1.6]) pour(p, x, 1.02, 0.85, '#ffc56b', 0.42);
  });
  if (v) timberMarket(m, st, now.frame); else archMarket(m, st, now.frame);
  const lit = (add: () => void) => (open ? lightUp(m, light, add) : add());
  // A landmark by the street: a great apple, or a great carrot.
  if (v) {
    m.add(0.05, 1.82, 0, 0.15, 1.92, 0.8, (p) => { p.cylinder(0.1, 1.87, 0, 0.045, 0.05, '#a8703a', true); p.disc(0.1, 1.87, 0.046, 0.043, p.col('#5d4a38')); carrot(p, 0.1, 1.87, 0.375, 0.108, staffLit(p) && open); });
    m.mark(0.04, 1.81, 0.12, 0.12, 0.7);
  } else {
    m.add(0.07, 1.84, 0, 0.13, 1.9, 0.44, (p) => { p.cylinder(0.1, 1.87, 0, 0.05, 0.034, '#8d857a', true); p.cylinder(0.1, 1.87, 0.05, 0.44, 0.017, CREAM, false); });
    m.add(0.05, 1.82, 0.44, 0.15, 1.92, 0.88, (p) => apple(p, 0.1, 1.87, 0.6, 0.1, staffLit(p) && open));
    m.mark(0.04, 1.81, 0.12, 0.12, 0.8);
  }
  lampPost(m, 1.93, 1.2, 0.42, true); lampPost(m, 0.07, 1.2, 0.42, true);
  lit(() => {
    produce(m, 0.3, 1.065, 0.5, 0, !open); produce(m, 1.2, 1.065, 0.4, 3, !open);
    m.add(1.64, 1.09, 0, 1.92, 1.17, 0.14, (p) => cartTrain(p, 1.85, 1.13, 0, 4));
    if (!open) { m.add(0.64, 1.44, 0, 0.8, 1.56, 0.14, (p) => cart(p, 0.72, 1.5, 0.5)); return; }
    const cars = st.event ? [0, 6, 7, 11] : flock ? [0, 6, 7, 11] : st.busy ? BAYS.flatMap((_, k) => [k, k + 6]) : [0, 2, 4, 7, 10], loading = st.n === 1 && !flock ? [1, 5, 10] : [];
    for (const c of cars) {
      const k = c % 6, back = c > 5;
      auto(m, BAYS[k], back ? 1.385 : 1.805, back ? 0 : 2, CAR_PAINT[(c * 5 + v * 3 + 1) % CAR_PAINT.length], { trunk: loading.includes(c) });
    }
    // The shopping goes from the carts into the trunks.
    for (const c of loading) act(m, BAYS[c % 6] + 0.012, c > 5 ? 1.572 : 1.612, c * 3 + 1, { toward: [0, c > 5 ? -1 : 1], arms: [84 + sway * 12, 78], lean: 0.1 }, bag('#c99f66', '#5fae4a', 0.1, 0.8, 1.8), 0, 0.024);
    if (st.event) {
      // The carts have gone. So has the clerk.
      const x = 1.5 + sway * 0.012;
      m.add(x - 0.92, 1.67, 0, x + 0.07, 1.77, 0.15, (p) => { cartTrain(p, x, 1.72, 0, 18, 0.05, 0.006 * (now.frame - 1.5)); });
      act(m, x - 1.03, 1.735, 4, { shirt: '#f7f3ea', apron: LEAF, legs: '#2f3d55', toward: [1, 0], arms: [96, 82], step: hop, lean: 0.17, h: 0.22 });
      act(m, 1.74, 1.7, 9, { shirt: '#8c5bb8', toward: [-1, 0], arms: [128, -124], step: -hop * 0.7, h: 0.21 });
      shopper(m, 0.94, 1.22, 2, 6, 0.5);
      if (flock) { const dx = 1.36 + sway * 0.03; m.add(dx - 0.055, 1.83, 0, dx + 0.055, 1.94, 0.12, (p) => collie(p, dx, 1.885, 0, now.frame)); }
    } else if (flock) {
      const [fx, fy, r] = FOLD, a = 1.02 + sway * 0.26;
      m.add(fx - 0.2, fy - 0.2, 0, fx + 0.2, fy + 0.2, 0.16, (p) => {
        const carts: [number, number, number][] = [];
        for (let k = 0; k < 20; k++) { const t = k * 2.4, q = 0.051 * Math.sqrt(k); carts.push([fx + Math.cos(t) * q, fy + Math.sin(t) * q, -0.7 + (hash01(k, 1, 6) - 0.5) * 2]); }
        carts.sort((s, t) => depth(p, s[0], s[1]) - depth(p, t[0], t[1]));
        for (const [cx, cy, t] of carts) cart(p, cx, cy, t);
      });
      const dx = fx + Math.cos(a) * r, dy = fy + Math.sin(a) * r;
      m.add(dx - 0.055, dy - 0.055, 0, dx + 0.055, dy + 0.055, 0.12, (p) => collie(p, dx, dy, a + Math.PI / 2, now.frame));
      act(m, 1.5, 1.66, 4, { shirt: '#f7f3ea', apron: LEAF, legs: '#2f3d55', toward: [-1, 0.3], arms: [72, 20], lean: 0.08, h: 0.225 }, (p, at) => crook(p, at));
      // Shoppers wait for it to finish.
      act(m, 0.93, 1.235, 6, { toward: [0, 1], arms: [16, -10] }); act(m, 1.09, 1.225, 3, { toward: [0, 1], arms: [150, -8] });
    } else {
      shopper(m, 0.94, st.busy ? 1.22 : 1.3, 2, 6, sway * 0.5);
      shopper(m, 1.075, 1.72, 0, 11, -sway * 0.5, {}, 0);
      if (st.busy) { shopper(m, 0.94, 1.58, 2, 2, -sway * 0.5); shopper(m, 1.075, 1.42, 0, 9, sway * 0.5, {}, 0); }
    }
  });
}
const BAYS = [0.33, 0.525, 0.72, 1.28, 1.475, 1.67] as const;
// Where the sheepdog keeps the carts: the middle and the size of its ring.
const FOLD: Spot = [1, 1.56, 0.36];

// A shepherd's crook in someone's near hand, its foot on the ground.
function crook(p: Painter, at: Acted): void {
  const [X, Y] = at.near, H = at.H, f = at.f, top = Y - H * 0.62, r = H * 0.13, pts: number[] = [X + f * H * 0.03, Y + H * 0.56, X, top];
  for (let k = 1; k <= 8; k++) { const t = Math.PI * (1 - k / 7); pts.push(X + f * (r + Math.cos(t) * r), top - Math.sin(t) * r); }
  stroke(p, pts, p.col('#7a4a22'), H * 0.075);
  dot(p, X, Y, H * 0.055, p.col('#e0ac82'));
}

// Draws a side view of something at (x, y) heading at angle `a`: the pen works in lot units, u ahead
// and z up, and never quite end on, so that it still reads from every side.
function profile(p: Painter, x: number, y: number, z: number, a: number, s: number, draw: (g: Pen) => void): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), dx = p.X(x + Math.cos(a), y + Math.sin(a)) - X, dy = p.Y(x + Math.cos(a), y + Math.sin(a), z) - Y, least = 0.5 * p.B;
  g.save();
  g.transform((dx < 0 ? -1 : 1) * Math.max(least, Math.abs(dx)) * s, clamp(dy, -0.3 * p.B, 0.3 * p.B) * s, 0, -p.zk * s, X, Y);
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g);
  g.restore();
}
function oval(g: Pen, u: number, z: number, ru: number, rz: number, fill: string, turn = 0): void { g.fillStyle = fill; g.beginPath(); g.ellipse(u, z, ru, rz, turn, 0, TAU); g.fill(); }
function patch(g: Pen, pts: readonly number[], fill: string): void { g.fillStyle = fill; g.beginPath(); for (let k = 0; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]); g.closePath(); g.fill(); }
function bone(g: Pen, pts: readonly number[], color: string, w: number): void { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); for (let k = 0; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]); g.stroke(); }

// A sheepdog at work, low to the ground and heading at angle `a`.
function collie(p: Painter, x: number, y: number, a: number, frame: number, s = 1.35): void {
  const black = p.col('#1f2127'), coal = p.col('#33363f'), white = p.col('#fbf9f2'), d = [0.02, 0.006, -0.018, 0.004][frame];
  p.disc(x, y, 0.004, 0.075 * s, p.night ? 'rgba(6,10,24,0.4)' : 'rgba(18,28,39,0.28)');
  profile(p, x, y, 0, a, s, (g) => {
    bone(g, [-0.045, 0.03, -0.062 + d, 0.016, -0.054 + d, 0.003], coal, 0.012); bone(g, [0.04, 0.026, 0.062 - d, 0.014, 0.07 - d, 0.003], p.col('#d9d6cc'), 0.011);
    bone(g, [-0.062, 0.044, -0.088, 0.038, -0.112, 0.024], black, 0.018); bone(g, [-0.112, 0.024, -0.124, 0.019], white, 0.015);
    g.fillStyle = black; g.beginPath(); g.moveTo(-0.072, 0.03); g.bezierCurveTo(-0.078, 0.07, -0.045, 0.074, -0.02, 0.062); g.quadraticCurveTo(0.012, 0.055, 0.04, 0.06);
    g.quadraticCurveTo(0.064, 0.06, 0.066, 0.046); g.lineTo(0.048, 0.018); g.quadraticCurveTo(0, 0.012, -0.05, 0.018); g.closePath(); g.fill();
    oval(g, 0.052, 0.04, 0.018, 0.022, white, 0.3);
    bone(g, [-0.05, 0.03, -0.058 - d, 0.018, -0.046 - d, 0.004], black, 0.014); bone(g, [0.05, 0.028, 0.066 + d, 0.016, 0.076 + d, 0.004], white, 0.012);
    patch(g, [0.068, 0.056, 0.068, 0.08, 0.081, 0.062], black); patch(g, [0.082, 0.06, 0.089, 0.079, 0.095, 0.058], black);
    oval(g, 0.083, 0.049, 0.021, 0.0165, black); oval(g, 0.106, 0.042, 0.014, 0.009, white, -0.2); oval(g, 0.119, 0.043, 0.005, 0.0045, black); oval(g, 0.09, 0.054, 0.004, 0.0035, p.col('#ffe9a8'));
  });
}

export const SUPERMARKET = defineDistrict({
  key: 'supermarket', name: 'Supermarket', family: 'commerce', size: 2, height: 0.9, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['Shoppers and a half-full lot', 'The lot full, trunks open, carts loaded', 'Dark, shutters down, carts put away', 'A train of carts rolls off down the lot, a clerk after it'],
  front: 'The glass front, the doors and the parking lot face +y.',
  lit: 'staff',
  build: supermarket,
});

// ---- Movie Theater --------------------------------------------------------------------------------------

const IVORY = '#f5e6c8', CRIMSON = '#b3202f', TEAL = '#17898f', BRASS = '#e6b23c', PINK = '#ff4fa8', CYAN = '#35d6ff', INK = '#1a1c24';

// Draws on a wall from the point (u, z), in units of `s`: across to the right as you face it, and up.
function mural(p: Painter, side: Side, plane: number, u: number, z: number, s: number, draw: (g: Pen) => void): void {
  if (!p.visible(side)) return;
  const g = ctx(p), out = side === 's' || side === 'e' ? 0.003 : -0.003, [x0, y0] = onWall(side, plane + out, u), [x1, y1] = onWall(side, plane + out, u + 1), f = side === 's' || side === 'w' ? s : -s;
  g.save();
  g.transform((p.X(x1, y1) - p.X(x0, y0)) * f, (p.Y(x1, y1, z) - p.Y(x0, y0, z)) * f, 0, -p.zk * s, p.X(x0, y0), p.Y(x0, y0, z));
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g);
  g.restore();
}
type Ink = (hex: string) => string;
function sparkle(g: Pen, u: number, z: number, r: number, fill: string): void { const q = r * 0.16; patch(g, [u, z + r, u + q, z + q, u + r, z, u + q, z - q, u, z - r, u - q, z - q, u - r, z, u - q, z + q], fill); }

// Tonight's pictures, each 1.4 across and 2 high: a moon, a wave, a masked face.
const PICTURES: readonly ((g: Pen, c: Ink) => void)[] = [
  (g, c) => {
    patch(g, [-0.7, -1, 0.7, -1, 0.7, 1, -0.7, 1], c('#26327a')); oval(g, -0.02, 0.22, 0.46, 0.46, c('#ffe38c')); oval(g, 0.2, 0.36, 0.38, 0.38, c('#26327a'));
    for (const [u, z, r] of [[-0.48, 0.78, 0.09], [0.42, -0.12, 0.11], [0.5, 0.82, 0.07]]) sparkle(g, u, z, r, c('#ffffff'));
    patch(g, [-0.7, -1, -0.7, -0.58, -0.3, -0.38, 0.05, -0.62, 0.35, -0.46, 0.7, -0.66, 0.7, -1], c('#11173f'));
  },
  (g, c) => {
    patch(g, [-0.7, -1, 0.7, -1, 0.7, 1, -0.7, 1], c('#ffc765')); oval(g, 0.28, 0.42, 0.3, 0.3, c('#f2553d'));
    g.fillStyle = c('#1478a8'); g.beginPath(); g.moveTo(-0.7, -1); g.lineTo(-0.7, 0.05); g.bezierCurveTo(-0.5, 0.75, 0.15, 0.7, 0.3, 0.12); g.bezierCurveTo(0.12, 0.34, -0.12, 0.2, -0.1, -0.08);
    g.bezierCurveTo(-0.05, -0.42, 0.4, -0.42, 0.7, -0.2); g.lineTo(0.7, -1); g.closePath(); g.fill();
    g.strokeStyle = c('#ffffff'); g.lineWidth = 0.11; g.beginPath(); g.moveTo(-0.66, 0.1); g.bezierCurveTo(-0.45, 0.72, 0.12, 0.66, 0.29, 0.14); g.stroke();
    for (const [u, z] of [[0.3, 0.02], [0.2, -0.1], [0.38, -0.12]]) oval(g, u, z, 0.06, 0.05, c('#ffffff')); bone(g, [-0.6, -0.66, -0.2, -0.56, 0.2, -0.68, 0.6, -0.56], c('#7fd0e6'), 0.08);
  },
  (g, c) => {
    patch(g, [-0.7, -1, 0.7, -1, 0.7, 1, -0.7, 1], c('#c5263a')); patch(g, [-0.66, -1, -0.3, -0.5, 0.3, -0.5, 0.66, -1], c('#1b1c26')); oval(g, 0, 0.02, 0.4, 0.58, c('#f7d6b6'));
    patch(g, [-0.62, 0.42, 0.62, 0.42, 0.62, 0.52, 0.36, 0.55, 0.3, 0.92, -0.3, 0.92, -0.36, 0.55, -0.62, 0.52], c('#1b1c26'));
    g.fillStyle = c('#1b1c26'); g.beginPath(); g.moveTo(-0.46, 0.26); g.quadraticCurveTo(0, 0.2, 0.46, 0.26); g.quadraticCurveTo(0.42, -0.12, 0.14, -0.06);
    g.quadraticCurveTo(0, 0.04, -0.14, -0.06); g.quadraticCurveTo(-0.42, -0.12, -0.46, 0.26); g.fill();
    oval(g, -0.2, 0.1, 0.09, 0.055, c('#ffffff')); oval(g, 0.2, 0.1, 0.09, 0.055, c('#ffffff')); oval(g, 0, -0.3, 0.14, 0.06, c('#d11e35'));
  },
];

// A sheep, as a studio photographer would take her: 2.8 across and 2 high.
function starPortrait(g: Pen, c: Ink, turn = 0): void {
  const back = g.createRadialGradient(-0.05, 0.1, 0.1, -0.05, 0.1, 1.7);
  back.addColorStop(0, c('#ffb3da')); back.addColorStop(0.4, c('#e2489a')); back.addColorStop(1, c('#5a1c6e'));
  g.save(); g.beginPath(); g.rect(-1.42, -1, 2.84, 2); g.clip();
  g.fillStyle = back; g.fillRect(-1.42, -1, 2.84, 2);
  for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.2, b = a + 0.32; patch(g, [0, 0.1, Math.cos(a) * 2.4, 0.1 + Math.sin(a) * 2.4, Math.cos(b) * 2.4, 0.1 + Math.sin(b) * 2.4], 'rgba(255,225,240,0.2)'); }
  // Her coat, her curls, then her face in front of them.
  const wool = (list: readonly Spot[]) => {
    for (const [dx, dz, k, hex] of [[0.04, -0.05, 1.04, '#cfa9d3'], [0, 0, 1, '#fffafd']] as const) for (const [u, z, r] of list) oval(g, u + dx, z + dz, r * k, r * k, c(hex));
  };
  wool([[-0.95, -1, 0.36], [0.95, -1, 0.36], [-0.6, -0.84, 0.34], [0.6, -0.84, 0.34], [-0.2, -0.82, 0.34], [0.22, -0.82, 0.34]]);
  wool([[-0.6, -0.12, 0.23], [0.62, -0.06, 0.2], [-0.74, 0.2, 0.27], [0.68, 0.24, 0.24], [-0.62, 0.56, 0.3], [0.56, 0.54, 0.27], [-0.3, 0.76, 0.27], [0.28, 0.76, 0.27], [0, 0.82, 0.24], [0, 0.55, 0.4]]);
  const skin = c('#f9dfc8');
  for (const s of [-1, 1]) {
    oval(g, s * 0.62, 0.12, 0.27, 0.1, skin, s * 0.32); oval(g, s * 0.63, 0.12, 0.17, 0.05, c('#eba49b'), s * 0.32);
    patch(g, [s * 0.84, 0.12, s * 0.9, -0.06, s * 0.84, -0.22, s * 0.78, -0.06], c('#fff27a')); sparkle(g, s * 0.84, -0.06, 0.2, c('#ffffff'));
  }
  oval(g, 0, 0.02, 0.37, 0.5, skin); oval(g, 0, -0.3, 0.29, 0.26, c('#fdeadb')); wool([[-0.24, 0.53, 0.17], [0, 0.6, 0.2], [0.24, 0.53, 0.16]]);
  for (const s of [-1, 1]) {
    oval(g, s * 0.28, -0.14, 0.09, 0.06, 'rgba(240,110,130,0.45)');
    oval(g, s * 0.19, 0.13, 0.15, 0.115, c('#7d4fd0')); oval(g, s * 0.19, 0.075, 0.14, 0.08, c('#ffffff')); oval(g, s * 0.17, 0.07, 0.062, 0.07, c('#2b6fb5')); oval(g, s * 0.17, 0.07, 0.03, 0.036, c(INK));
    bone(g, [s * 0.05, 0.09, s * 0.14, 0.145, s * 0.27, 0.14, s * 0.36, 0.09], c(INK), 0.05);
    bone(g, [s * 0.33, 0.1, s * 0.45, 0.18], c(INK), 0.036); bone(g, [s * 0.27, 0.13, s * 0.36, 0.25], c(INK), 0.036); bone(g, [s * 0.07, 0.31, s * 0.2, 0.36, s * 0.34, 0.3], c('#8a5a3c'), 0.035);
  }
  patch(g, [-0.075, -0.2, 0.075, -0.2, 0, -0.285], c('#d97f7c'));
  g.fillStyle = c('#e3122f'); g.beginPath(); g.moveTo(-0.17, -0.41); g.quadraticCurveTo(-0.07, -0.33, 0, -0.375); g.quadraticCurveTo(0.07, -0.33, 0.17, -0.41); g.quadraticCurveTo(0, -0.56, -0.17, -0.41); g.fill();
  bone(g, [-0.14, -0.415, 0, -0.43, 0.14, -0.415], c('#8e0c22'), 0.022); oval(g, 0.22, -0.34, 0.022, 0.022, c(INK));
  for (let k = 0; k <= 12; k++) { const t = k / 12 * 2 - 1; oval(g, t * 0.52, -0.62 - 0.2 * (1 - t * t), 0.062, 0.062, c('#e9c6de')); oval(g, t * 0.52 - 0.008, -0.61 - 0.2 * (1 - t * t), 0.05, 0.05, c('#ffffff')); }
  for (const [u, z, r, k] of [[-0.98, 0.78, 0.22, 0], [1, 0.8, 0.19, 1], [1.03, -0.4, 0.15, 2], [-1.04, -0.44, 0.17, 3]]) sparkle(g, u, z, r * (0.75 + 0.35 * Math.sin((turn + k / 4) * TAU)), c('#ffffff'));
  g.restore();
}

// Bulbs along lot points [x, y, z, ...], a dark gap running along them with the loop.
function chaser(p: Painter, pts: readonly number[], gap: number, turn: number, on: boolean, hex = '#ffe39a'): void {
  const g = ctx(p), r = Math.max(0.65, 0.0088 * p.B);
  let k = 0;
  for (let i = 0; i + 5 < pts.length; i += 3) {
    const len = Math.hypot(pts[i + 3] - pts[i], pts[i + 4] - pts[i + 1], pts[i + 5] - pts[i + 2]), n = Math.max(1, Math.round(len / gap));
    for (let j = 0; j < n; j++, k++) {
      const t = j / n, x = pts[i] + (pts[i + 3] - pts[i]) * t, y = pts[i + 1] + (pts[i + 4] - pts[i + 1]) * t, z = pts[i + 2] + (pts[i + 5] - pts[i + 2]) * t;
      const X = p.X(x, y), Y = p.Y(x, y, z), lit = on && staffLit(p) && (k + Math.round(turn * 4)) % 4 !== 0;
      if (lit) { g.fillStyle = tint(hex, 0.28); g.beginPath(); g.arc(X, Y, r * 2.5, 0, TAU); g.fill(); }
      g.fillStyle = lit ? '#fffbe8' : p.col(on ? '#f6e8bf' : '#a9a294', p.night ? 0.8 : 1); g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill();
    }
  }
}

function palace(m: DistrictModel, st: Stage, now: Showing): void {
  const y0 = 0.09, yb = 0.92, yf = 1.17, hall = 0.72, star = now.scene === 1, { turn } = now;
  // The auditorium: a big plain box with a picture painted on each side.
  m.add(0.16, y0, 0, 1.84, yb, hall, (sky) => {
    const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.2 : 0);
    p.box(0.16, y0, 0, 1.68, yb - y0, hall, '#d39a72', { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, 0.16, y0, 1.68, yb - y0), f = q.shadeOf(s);
      q.wall(s, pl, lo, hi, 0, 0.07, q.col('#8c5a45', f)); q.wall(s, pl, lo, hi, hall - 0.05, hall - 0.02, q.col(TEAL, f)); q.wall(s, pl, lo, hi, hall - 0.095, hall - 0.08, q.col(IVORY, f));
      if (s === 'n') {
        for (const u of [0.4, 1.5]) { q.wall(s, pl, u, u + 0.13, 0, 0.2, q.col(CRIMSON, f)); q.wall(s, pl, u + 0.05, u + 0.08, 0.23, 0.25, on ? q.lit('#ffdf98') : q.col('#e8e2d2', f)); }
        for (let k = 1; k < 6; k++) q.wall(s, pl, 0.145 + k * 0.28, 0.175 + k * 0.28, 0.07, hall - 0.095, q.col('#c0855f', f));
        return;
      }
      if (s === 's') return;
      const c: Ink = (hex) => (on ? rgbCss(mixRgb(hexRgb(hex), NIGHT, 0.22)) : q.col(hex, f * 1.12));
      mural(q, s, pl, (lo + hi) / 2, 0.345, 0.25, s === 'e' ? popcorn(c) : reel(c));
      if (on) washed(q, s, pl, lo, hi, 0.05, 0.62, '#ffb46a', 0.3, 'z0');
    }), top: '#b3a693' });
    sky.flat(0.2, y0 + 0.04, hall + 0.001, 1.6, yb - y0 - 0.08, sky.col('#a39784'));
  });
  m.mark(0.16, y0, 1.68, yb - y0, hall);
  hvac(m, 0.42, 0.3, hall, 0.2, 0.16); hvac(m, 1.36, 0.42, hall, 0.2, 0.16);
  // The front steps up to the middle, its edges drawn in neon.
  const steps = [[0.12, 0.36, 0.78], [0.36, 0.62, 0.95], [0.62, 1.38, 1.12], [1.38, 1.64, 0.95], [1.64, 1.88, 0.78]] as const;
  m.add(0.12, yb, 0, 1.88, yf, 1.17, (sky) => {
    const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.4 : 0, '#ffd3a6'), low = under(sky, on ? 0.14 : 0, '#ffb0b8');
    const order = [0, 1, 2, 3, 4];
    if (!nearing(p, 1, 0)) order.reverse();
    for (const k of order) {
      const [a, b, h] = steps[k], mid = (a + b) / 2;
      // Only the front stands in the marquee's light.
      low.box(a, yb, 0, b - a, yf - yb, h, IVORY, { top: '#e7d9bd', faces: allSides((l, s) => {
        const [pl, lo, hi] = span(s, a, yb, b - a, yf - yb), f = l.shadeOf(s), q = s === 's' ? p : l;
        if (s === 's') q.wall(s, pl, lo, hi, 0, h, q.col(IVORY, f));
        q.wall(s, pl, lo, hi, h - 0.035, h, q.col(TEAL, f)); q.wall(s, pl, lo, hi, h - 0.055, h - 0.045, q.col(BRASS, f));
        if (s !== 's') return;
        q.wall(s, pl, lo, hi, 0, 0.05, q.col('#6d2430', f));
        if (k !== 2) for (let i = 0; i < 4; i++) { const u = lo + (i + 0.5) * (hi - lo) / 4; q.wall(s, pl, u - 0.012, u + 0.012, 0.42, h - 0.07, q.col('#e3cfa6', f)); }
      }) });
      if (!p.visible('s')) continue;
      const f = p.shadeOf('s');
      if (k === 0 || k === 4) {
        // A picture in a lit case.
        p.wall('s', yf, mid - 0.088, mid + 0.088, 0.085, 0.325, p.col(BRASS, f));
        if (st.closed) p.wall('s', yf, mid - 0.075, mid + 0.075, 0.098, 0.312, p.col('#5b5a5e', f));
        else mural(p, 's', yf, mid, 0.205, 0.107, (g) => PICTURES[k ? 2 : 1](g, (hex) => (on ? p.lit(hex) : p.col(hex, f * 1.1))));
      }
      if (k !== 2) continue;
      // The doors, all brass and glass.
      p.wall('s', yf, 0.66, 1.34, 0, 0.3, p.col('#7c2a34', f));
      for (let i = 0; i < 6; i++) {
        const u = 0.685 + i * 0.106;
        p.wall('s', yf, u, u + 0.1, 0, 0.235, p.col(BRASS, f));
        p.wall('s', yf, u + 0.01, u + 0.09, 0.012, 0.225, on ? p.lit(i % 2 ? '#fff3c9' : '#ffe6a4') : p.col(st.closed ? '#4d4348' : '#8a6a58', f));
      }
      if (st.closed) for (let u = 0.67; u < 1.34; u += 0.026) wallLine(p, 's', yf, [u, 0, u + 0.02, 0.14, u, 0.28], p.col('#a9adb1', f), Math.max(0.6, p.B * 0.006));
      if (star) {
        // Tonight's star, as wide as the front of the house.
        p.wall('s', yf, 0.63, 1.37, 0.525, 1.065, p.col(BRASS, f));
        mural(p, 's', yf, 1, 0.795, 0.252, (g) => starPortrait(g, (hex) => (on ? p.lit(hex) : p.col(hex, 0.98)), turn));
      } else {
        // Three tall windows between fins of terracotta.
        for (let i = 0; i < 3; i++) {
          const u = 0.76 + i * 0.24, glass = on ? grade(p, [u, yf, 0.55], [u + 0.1, yf, 0.55], [u, yf, 1], [[0, '#fff1bd'], [1, '#ff9d4a']]) : p.col(st.closed ? '#6a7f8c' : '#93c0cf', f);
          p.wall('s', yf, u - 0.06, u + 0.06, 0.54, 1.02, p.col(CRIMSON, f)); p.wall('s', yf, u - 0.046, u + 0.046, 0.55, 1.005, glass);
          for (let z = 0.62; z < 1; z += 0.075) wallLine(p, 's', yf, [u - 0.046, z, u, z + 0.03, u + 0.046, z], on ? 'rgba(150,60,30,0.75)' : p.col(BRASS, f), Math.max(0.7, p.B * 0.007));
        }
      }
    }
    if (p.visible('s')) {
      if (!star) for (const u of [0.66, 0.88, 1.12, 1.34]) { p.wall('s', yf, u - 0.018, u + 0.018, 0.5, 1.155, p.col('#fff6e2', p.shadeOf('s'))); tube(p, [u, yf + 0.006, 0.53, u, yf + 0.006, 1.14], CYAN, !st.closed, 0.009); }
      const line: number[] = [];
      for (const [a, b, h] of steps) line.push(a, yf + 0.004, h - 0.008, b, yf + 0.004, h - 0.008);
      tube(p, line, PINK, !st.closed, 0.0105);
      if (on) for (const [a, b] of star ? [[0.36, 0.62], [1.38, 1.64]] : [[0.36, 1.64]]) washed(p, 's', yf, a, b, 0.5, 0.95, '#ffb96b', 0.4, 'z0');
    }
  });
  for (const [a, b, h] of steps) m.mark(a, yb, b - a, yf - yb, h);
  // The marquee wraps around the entrance: lit pictures, bulbs chasing along both edges.
  const mx = 0.5, mw = 1, md = 0.24, z0 = 0.35, z1 = 0.5, edge = rounded(mx, yf, mw, md, [0, 0, 0.12, 0.12], 8);
  m.add(mx, yf, z0, mx + mw, yf + md, z1 + 0.012, (p) => {
    const on = staffLit(p) && !st.closed;
    if (on) shafts(p, edge, z0, '#ffd48a', 0.5);
    prism(p, edge, z0, z1, CRIMSON, '#8d2b38');
    wrap(on ? under(p, 0.75) : p, edge, [[z0 + 0.004, z0 + 0.014, BRASS], [z1 - 0.014, z1 - 0.004, BRASS]]);
    facets(p, edge, (ax, ay, bx, by, shade) => p.poly([ax, ay, z0 + 0.03, bx, by, z0 + 0.03, bx, by, z1 - 0.03, ax, ay, z1 - 0.03], on ? p.lit('#fff4d2') : p.col(st.closed ? '#b9b3a6' : '#fffaf0', shade)));
    if (!st.closed) PICTURES.forEach((picture, k) => mural(p, 's', yf + md, 0.76 + k * 0.24, (z0 + z1) / 2, 0.041, (g) => picture(g, (hex) => (on ? p.lit(hex) : p.col(hex, p.shadeOf('s') * 1.1)))));
    chaser(p, rim(p, edge, z0 + 0.018), 0.034, turn, !st.closed); chaser(p, rim(p, edge, z1 - 0.016), 0.034, turn + 0.5, !st.closed);
    if (on) tube(p, rim(p, edge, z1 + 0.004), PINK, true, 0.0095);
  });
  m.mark(mx, yf, mw, md, z1);
  // The blade: five stars, going dark in turn, seen from up and down the street.
  const bx = 0.215, bt = 0.07, by = yf + 0.03, bd = 0.24, b0 = 0.52, b1 = 1.24;
  m.add(bx - 0.005, yf, b0 - 0.03, bx + bt + 0.005, by + bd + 0.005, 1.39, (p) => {
    const on = staffLit(p) && !st.closed, hue = (hex: string, f: number) => (on ? p.lit(hex, 0.55 + f * 0.45) : p.col(hex, f));
    for (const z of [0.6, 0.72]) p.box(bx + 0.02, yf, z, 0.03, 0.03, 0.03, '#4a4f55');
    if (on) glowAt(p, bx + bt, by + bd / 2, (b0 + b1) / 2, 0.42, '#ff5a6e', 0.3);
    const slab = (y: number, d: number, za: number, zb: number) => p.box(bx, y, za, bt, d, zb - za, CRIMSON, { glow: on, top: '#d8505a' });
    slab(by + 0.05, bd - 0.1, b0 - 0.03, b0); slab(by, bd, b0, b1); slab(by + 0.035, bd - 0.07, b1, b1 + 0.03); slab(by + 0.07, bd - 0.14, b1 + 0.03, b1 + 0.06);
    for (const s of ['e', 'w'] as const) if (p.visible(s)) {
      const plane = s === 'e' ? bx + bt : bx, f = p.shadeOf(s), x = plane + (s === 'e' ? 0.004 : -0.004), mid = by + bd / 2;
      p.wall(s, plane, by + 0.024, by + bd - 0.024, b0 + 0.024, b1 - 0.024, hue('#3a1238', f));
      for (let k = 0; k < 5; k++) {
        const lit = Math.round(turn * 4) !== (k + 3) % 5;
        mural(p, s, plane, mid, b1 - 0.095 - k * 0.133, 0.062, (g) => {
          const pts: number[] = [];
          for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.44 : 1; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
          if (on && lit) { g.save(); g.scale(1.45, 1.45); patch(g, pts, tint('#ffc83d', 0.35)); g.restore(); }
          patch(g, pts, on ? (lit ? '#fff0b0' : p.lit('#a8791f')) : p.col(st.closed ? '#8d8577' : '#ffd257', f * 1.15));
        });
      }
      chaser(p, [x, by + 0.012, b0 + 0.012, x, by + bd - 0.012, b0 + 0.012, x, by + bd - 0.012, b1 - 0.012, x, by + 0.012, b1 - 0.012, x, by + 0.012, b0 + 0.012], 0.036, turn, !st.closed);
    }
    if (p.visible('s')) tube(p, [bx + bt / 2, by + bd + 0.004, b0 + 0.02, bx + bt / 2, by + bd + 0.004, b1 - 0.02], CYAN, !st.closed, 0.012);
    const cx = bx + bt / 2, cy = by + bd / 2;
    if (on) glowAt(p, cx, cy, b1 + 0.1, 0.13, '#ffe9a8', 0.8);
    if (on) dot(p, p.X(cx, cy), p.Y(cx, cy, b1 + 0.093), 0.032 * p.S, '#fff6d6'); else p.blob(cx, cy, b1 + 0.093, 0.032, BRASS);
  });
  m.mark(bx, by, bt, bd, b1 + 0.06);
}

// Painted on the sides of the auditorium: a tub of popcorn, and a reel of film.
function popcorn(c: Ink): (g: Pen) => void {
  return (g) => {
    const corn = [
      [-0.42, 0.34, 0.2], [-0.16, 0.5, 0.23], [0.14, 0.52, 0.22], [0.42, 0.34, 0.2], [0, 0.34, 0.22],
      [-0.3, 0.62, 0.15], [0.3, 0.68, 0.14], [0.02, 0.78, 0.15], [0.62, 0.72, 0.09], [-0.62, 0.84, 0.09],
    ];
    for (const [k, hex] of [[1.09, '#d9a53c'], [1, '#fff2c4']] as const) for (const [u, z, r] of corn) oval(g, u, z, r * k, r * k * 0.95, c(hex));
    for (let k = 0; k < 6; k++) { const a = -0.62 + k * 1.24 / 6, b = a + 1.24 / 6; patch(g, [a, 0.3, b, 0.3, b * 0.76, -0.92, a * 0.76, -0.92], c(k % 2 ? '#fff8ea' : '#d8282f')); }
  };
}
function reel(c: Ink): (g: Pen) => void {
  return (g) => {
    // The film runs off to one side, its sprocket holes with it.
    g.strokeStyle = c('#2a2b33'); g.lineWidth = 0.3; g.beginPath(); g.moveTo(-0.1, -0.78); g.quadraticCurveTo(0.8, -0.95, 1.15, -0.55); g.stroke();
    for (let k = 0; k < 11; k++) for (const d of [-0.1, 0.1]) {
      const t = (k + 0.5) / 11, q = 1 - t;
      oval(g, -0.1 * q * q + 1.6 * q * t + 1.15 * t * t, -0.78 * q * q - 1.9 * q * t - 0.55 * t * t + d, 0.034, 0.028, c('#f5e6c8'));
    }
    oval(g, 0, 0.05, 0.82, 0.82, c('#2a2b33')); oval(g, 0, 0.05, 0.72, 0.72, c('#c9ced4'));
    for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + k * TAU / 5; oval(g, Math.cos(a) * 0.42, 0.05 + Math.sin(a) * 0.42, 0.19, 0.19, c('#7b4a3c')); }
    oval(g, 0, 0.05, 0.1, 0.1, c('#2a2b33'));
  };
}

// A night at sea on the multiplex's great screen: 2.8 across and 2 high, its waves rolling with the loop.
function seascape(g: Pen, c: Ink, turn: number): void {
  const sky = g.createLinearGradient(0, 1, 0, -0.2);
  sky.addColorStop(0, c('#27186a')); sky.addColorStop(0.55, c('#9a3fb8')); sky.addColorStop(1, c('#ff9a7c'));
  g.fillStyle = sky; g.fillRect(-1.42, -1, 2.84, 2);
  for (const [u, z, r] of [[-0.95, 0.72, 0.09], [-0.4, 0.86, 0.06], [-0.62, 0.42, 0.06], [0.98, 0.82, 0.08], [-1.15, 0.3, 0.05]]) sparkle(g, u, z, r * (0.8 + 0.3 * Math.sin((turn + u) * TAU)), c('#ffffff'));
  oval(g, 0.32, 0.34, 0.62, 0.62, 'rgba(255,236,170,0.2)'); oval(g, 0.32, 0.34, 0.5, 0.5, 'rgba(255,236,170,0.3)'); oval(g, 0.32, 0.34, 0.4, 0.4, c('#fff2bd'));
  for (const [u, z, r] of [[0.2, 0.46, 0.08], [0.46, 0.26, 0.1], [0.3, 0.12, 0.05]]) oval(g, u, z, r, r, c('#f4d98f'));
  g.fillStyle = c('#2a55b8'); g.fillRect(-1.42, -1, 2.84, 0.86);
  for (let k = 0; k < 8; k++) { const w = 0.3 - Math.abs(k - 2) * 0.035, s = 0.07 * Math.sin((turn + k * 0.37) * TAU); oval(g, 0.32 + s, -0.19 - k * 0.062, w, 0.018, c(k % 2 ? '#ffd98a' : '#fff0bd')); }
  // A little boat, riding it out.
  g.save(); g.translate(-0.62, -0.2); g.rotate(0.12 * Math.sin(turn * TAU));
  patch(g, [-0.3, 0.06, 0.3, 0.06, 0.2, -0.1, -0.2, -0.1], c('#3a1748')); patch(g, [0.02, 0.1, 0.02, 0.72, -0.3, 0.12], c('#fff4e2')); patch(g, [0.05, 0.1, 0.05, 0.6, 0.27, 0.12], c('#ff6a7a'));
  g.restore();
  for (const [z, amp, hex, foam, k] of [[-0.42, 0.075, '#2f7fd6', '#9fd8f5', 2], [-0.62, 0.085, '#1f5cb4', '#7fc4ee', 3], [-0.82, 0.08, '#133a85', '#5fa6de', 2]] as const) {
    const at = (u: number) => z + amp * Math.sin((u / 2.84 * k + (k & 1 ? -turn : turn)) * TAU), line: number[] = [];
    for (let i = 0; i <= 32; i++) { const u = -1.42 + 2.84 * i / 32; line.push(u, at(u)); }
    patch(g, [-1.42, -1, ...line, 1.42, -1], c(hex)); bone(g, line, c(foam), 0.032);
  }
}

function multiplex(m: DistrictModel, st: Stage, now: Showing): void {
  const y0 = 0.08, yb = 0.94, star = now.scene === 1, { turn } = now, METAL = '#454b57';
  // The screens inside: three dark boxes, each roof tipped its own way.
  ([[0.1, 0.7, 0.66, 0.92], [0.7, 1.3, 0.84, 0.62], [1.3, 1.9, 0.6, 0.86]] as const).forEach(([a, b, zf, zn], k) => {
    m.add(a, y0, 0, b, yb, Math.max(zf, zn), (sky) => {
      const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.12 : 0);
      for (const s of ['n', 's', 'w', 'e'] as const) {
        if (!p.visible(s)) continue;
        const f = p.shadeOf(s), [pl, lo, hi] = span(s, a, y0, b - a, yb - y0), h = (u: number) => (s === 'n' ? zn : s === 's' ? zf : zn + (zf - zn) * (u - y0) / (yb - y0));
        wallShape(p, s, pl, [lo, 0, hi, 0, hi, h(hi), lo, h(lo)], p.col(METAL, f));
        const n = Math.round((hi - lo) / 0.05);
        if (p.B >= 56) for (let i = 1; i < n; i++) { const u = lo + (hi - lo) * i / n; wallLine(p, s, pl, [u, 0, u, h(u)], p.col('#393e49', f), Math.max(0.5, p.B * 0.006)); }
        wallShape(p, s, pl, [lo, h(lo) - 0.03, hi, h(hi) - 0.03, hi, h(hi), lo, h(lo)], p.col('#e8eaee', f));
        if (s === 'n') { p.wall(s, pl, a + 0.22, a + 0.36, 0, 0.21, p.col('#2f8f8f', f)); p.wall(s, pl, a + 0.27, a + 0.31, 0.25, 0.27, on ? p.lit('#ffdf98') : p.col('#cfd3d6', f)); }
      }
      const f = slope(p, 0, zn - zf, yb - y0) ?? 1;
      p.poly([a, y0, zn, b, y0, zn, b, yb, zf, a, yb, zf], sky.col('#8b919b', f));
      p.poly([a + 0.03, y0 + 0.03, zn + (zf - zn) * 0.035, b - 0.03, y0 + 0.03, zn + (zf - zn) * 0.035, b - 0.03, yb - 0.03, zf + (zn - zf) * 0.035, a + 0.03, yb - 0.03, zf + (zn - zf) * 0.035], sky.col('#767c87', f));
      if (k === 2 && p.visible('e')) {
        // A reel of film in neon on the long side wall.
        const ring = (u: number, z: number, r: number, n = 24) => Array.from({ length: n }, (_, i) => [b + 0.008, u + Math.cos(i / n * TAU) * r, z + Math.sin(i / n * TAU) * r]).flat();
        tube(p, ring(0.5, 0.4, 0.21), PINK, !st.closed, 0.016, true);
        for (let i = 0; i < 5; i++) { const t = Math.PI / 2 + (i + (st.closed ? 0 : turn)) * TAU / 5; tube(p, ring(0.5 + Math.cos(t) * 0.115, 0.4 + Math.sin(t) * 0.115, 0.05, 14), CYAN, !st.closed, 0.011, true); }
        tube(p, [b + 0.008, 0.52, 0.19, b + 0.008, 0.3, 0.185, b + 0.008, 0.14, 0.25], PINK, !st.closed, 0.016);
      }
    });
    m.mark(a, y0, b - a, yb - y0, (zf + zn) / 2);
  });
  // The picture wall: one great screen in a white frame, over a strip of lit glass.
  const sx = 0.1, sw = 1.12, sy = 0.94, sd = 0.13, z0 = 0.15, z1 = 1.13;
  m.add(sx, sy, 0, sx + sw, sy + sd, z1, (sky) => {
    const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.25 : 0), face = sy + sd;
    p.box(sx + 0.02, sy, 0, sw - 0.04, sd - 0.03, z0, '#2e333c');
    if (p.visible('s')) {
      p.wall('s', face - 0.03, sx + 0.03, sx + sw - 0.03, 0.012, z0 - 0.01, on ? p.lit('#ffe0a0') : p.col(st.closed ? '#4c5661' : '#8db7c8', p.shadeOf('s')));
      for (let k = 1; k < 9; k++) wallLine(p, 's', face - 0.03, [sx + k * sw / 9, 0, sx + k * sw / 9, z0], p.col('#3a4048'), Math.max(0.8, p.B * 0.01));
    }
    p.box(sx, sy, z0, sw, sd, z1 - z0, '#eceef2', { top: '#ffffff', faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, sx, sy, sw, sd), f = q.shadeOf(s);
      if (s === 'n') { q.wall(s, pl, lo, hi, z0, z1, q.col('#59606c', f)); return; }
      if (s !== 's') return;
      if (st.closed) { q.wall(s, pl, lo + 0.03, hi - 0.03, z0 + 0.03, z1 - 0.03, q.col('#23272f', f)); return; }
      inside(q, s, pl, [lo + 0.03, z0 + 0.03, hi - 0.03, z0 + 0.03, hi - 0.03, z1 - 0.03, lo + 0.03, z1 - 0.03], () => mural(q, s, pl, (lo + hi) / 2, (z0 + z1) / 2, 0.462, (g) => {
        const c: Ink = (hex) => (on ? q.lit(hex) : q.night ? q.col(hex) : q.col(hex, 0.97));
        if (star) starPortrait(g, c, turn); else seascape(g, c, turn);
      }));
    }) });
    if (on && p.visible('s')) {
      const l = sx + 0.015, r = sx + sw - 0.015, b = z0 + 0.015, t = z1 - 0.015;
      tube(p, standing([l, b, r, b, r, t, l, t], face + 0.003), star ? '#ff8ccc' : '#a99cff', true, 0.012, true);
    }
  });
  m.mark(sx, sy, sw, sd, z1);
  // The lobby: a glass room with a rounded corner, its stair and its popcorn on show.
  const lx = 1.22, ly = 0.94, lw = 0.68, ld = 0.27, lh = 0.56, wall = rounded(lx, ly, lw, ld, [0, 0, 0.2, 0], 9);
  m.add(lx, ly, 0, lx + lw, ly + ld, lh, (sky) => {
    const on = staffLit(sky) && !st.closed, p = under(sky, on ? 0.4 : 0), face = ly + ld;
    prism(p, wall, 0, lh, '#dfe3e6');
    facets(p, wall, (ax, ay, bx, by, shade) => {
      if (ay < ly + 0.001 && by < ly + 0.001) return;
      p.poly([ax, ay, 0.02, bx, by, 0.02, bx, by, lh, ax, ay, lh], on ? grade(p, [ax, ay, 0], [bx, by, 0], [ax, ay, lh], [[0, '#fff0c4'], [1, '#ffbb5e']]) : p.col(st.closed ? '#5f6f7a' : '#9cc6d6', 0.3 + 0.78 * shade));
      p.poly([ax, ay, 0.27, bx, by, 0.27, bx, by, 0.295, ax, ay, 0.295], on ? '#b8743a' : p.col('#e8ecee', shade));
      p.line(bx, by, 0, bx, by, lh, on ? 'rgba(120,70,30,0.45)' : p.col('#eef3f5', shade), Math.max(0.6, p.B * 0.006));
    });
    if (p.visible('s') && !st.closed) {
      const f = p.shadeOf('s'), c = (hex: string, k = 1) => (on ? p.lit(hex, k) : p.col(hex, f * 0.9 * k));
      // The popcorn stand, the stair to the upper floor, and people on both.
      p.wall('s', face, lx + 0.27, lx + 0.45, 0, 0.07, c('#d8282f')); p.wall('s', face, lx + 0.27, lx + 0.45, 0.07, 0.08, c('#fff6e0'));
      p.wall('s', face, lx + 0.33, lx + 0.39, 0.08, 0.16, c('#fff2b8')); p.wall('s', face, lx + 0.325, lx + 0.395, 0.16, 0.175, c('#d8282f'));
      for (let k = 0; k < 8; k++) p.wall('s', face, lx + 0.03 + k * 0.028, lx + 0.06 + k * 0.028, 0.02 + k * 0.032, 0.03 + k * 0.032, c('#8a5630'));
      const who = (u: number, z: number, hex: string) => { p.wall('s', face, u - 0.014, u + 0.014, z, z + 0.075, c(hex)); wallDisc(p, 's', face, u, z + 0.09, 0.0145, c('#7a4a30'), 9); };
      who(lx + 0.3, 0.08, '#3a4a6b'); who(lx + 0.12, 0.13, '#7a2f55'); who(lx + 0.09, 0.295, '#2f5a4a'); who(lx + 0.24, 0.295, '#6b3a2a'); who(lx + 0.36, 0.295, '#3a3f6b');
      for (let u = lx + 0.06; u < lx + 0.48; u += 0.085) wallDisc(p, 's', face, u, 0.48, 0.016, on ? '#fffbe6' : p.col('#eef4f6', f), 9);
    }
    if (st.closed && p.visible('s')) slats(p, 's', face, lx, lx + lw - 0.2, 0.02, 0.27, 0.03, p.col('#a9b2b6', p.shadeOf('s')), Math.max(0.6, p.B * 0.006));
  });
  m.mark(lx, ly, lw, ld, lh);
  const brim = rounded(lx, ly, lw + 0.03, ld + 0.06, [0, 0, 0.23, 0], 9);
  m.add(lx, ly, lh, lx + lw + 0.03, ly + ld + 0.06, lh + 0.045, (p) => {
    prism(p, brim, lh, lh + 0.045, '#f7f8f8', '#dfe2e4');
    tube(p, rim(p, brim, lh + 0.02), star ? PINK : CYAN, !st.closed, 0.0105);
  });
}

// A shaft of light from a searchlight to the top of the picture, leaning `lean` tiles across it but
// never out of its sides.
function ray(p: Painter, x: number, y: number, z: number, lean: number, a = 0.3): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), edge = p.size / 2 * p.B, X1 = clamp(X + lean * p.B, p.ax - edge, p.ax + edge), Y1 = 0.03 * p.B;
  g.globalCompositeOperation = 'lighter';
  for (const [w, k] of [[1, 0.45], [0.6, 0.6], [0.26, 0.8]] as const) {
    const grad = g.createLinearGradient(X, Y, X1, Y1);
    grad.addColorStop(0, `rgba(255,248,224,${a * k * 1.5})`); grad.addColorStop(0.55, `rgba(240,240,255,${a * k * 0.6})`); grad.addColorStop(1, 'rgba(230,236,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(X - 0.022 * w * p.B, Y); g.lineTo(X1 - 0.12 * w * p.B, Y1); g.lineTo(X1 + 0.12 * w * p.B, Y1); g.lineTo(X + 0.022 * w * p.B, Y); g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}
function searchlight(m: DistrictModel, x: number, y: number, z: number, lean: number): void {
  m.add(x - 0.045, y - 0.045, z, x + 0.045, y + 0.045, z + 0.14, (p) => {
    p.box(x - 0.04, y - 0.04, z, 0.08, 0.08, 0.035, '#3a4048'); p.cylinder(x, y, z + 0.04, z + 0.115, 0.038, '#8d959e', true);
    p.disc(x, y, z + 0.117, 0.031, staffLit(p) ? '#ffffff' : p.col('#dfe8ec'));
  });
  m.add(x - 0.03, y - 0.03, z + 0.14, x + 0.03, y + 0.03, z + 0.3, (p) => { if (staffLit(p)) { ray(p, x, y, z + 0.125, lean); glowAt(p, x, y, z + 0.13, 0.12, '#fff8dc', 0.9); } });
}

// A photographer, on one knee if `low`, and the flash when it goes.
function press(m: DistrictModel, x: number, y: number, k: number, to: readonly [number, number], flash: boolean, low = false): void {
  m.add(x - 0.028, y - 0.028, 0, x + 0.028, y + 0.028, 0.23, (p) => {
    const at = actor(p, x, y, 0, k, {
      toward: to, shirt: ['#3a4152', '#5b4a3a', '#46505c'][k % 3], hat: k % 2 ? '#8a7a5c' : undefined, arms: [104, 96], h: low ? 0.15 : 0.205, pose: low ? 'sit' : undefined,
    });
    const g = ctx(p), r = at.H * (low ? 0.15 : 0.11), X = at.near[0] + at.f * r * 0.4, Y = at.near[1] - r * 0.9;
    g.fillStyle = p.col('#22252b'); g.fillRect(X - r, Y - r * 0.75, r * 2, r * 1.5); dot(p, X + at.f * r, Y, r * 0.55, p.col('#7f8a94'));
    if (!flash) return;
    const R = 0.062 * p.B, fx = X + at.f * r * 1.2, fy = Y - r;
    if (p.night) {
      const grad = g.createRadialGradient(fx, fy, 0, fx, fy, R * 2.2);
      grad.addColorStop(0, 'rgba(255,255,255,0.7)'); grad.addColorStop(0.35, 'rgba(225,235,255,0.24)'); grad.addColorStop(1, 'rgba(225,235,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(fx, fy, R * 2.2, 0, TAU); g.fill();
    }
    sparkle(g, fx, fy, R, '#ffffff'); dot(p, fx, fy, R * 0.26, '#ffffff');
  });
}

// Brass posts and velvet rope along lot points [x, y, ...].
function velvet(m: DistrictModel, pts: readonly number[], hex = '#b01c33'): void {
  for (let k = 0; k < pts.length; k += 2) {
    const x = pts[k], y = pts[k + 1], last = k + 2 >= pts.length, x1 = last ? x : pts[k + 2], y1 = last ? y : pts[k + 3], ix = x === x1 ? -0.008 : 0.01, iy = y === y1 ? -0.008 : 0.01;
    m.add(last ? x - 0.008 : Math.min(x, x1) + ix, last ? y - 0.008 : Math.min(y, y1) + iy, 0, last ? x + 0.008 : Math.max(x, x1) - ix, last ? y + 0.008 : Math.max(y, y1) - iy, 0.115, (p) => {
      const lw = Math.max(0.9, p.B * 0.011), rope: number[] = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; rope.push(x + (x1 - x) * t, y + (y1 - y) * t, 0.09 - 0.034 * 4 * t * (1 - t)); }
      if (!last) p.strokePoly(rope, p.col(hex), lw * 1.35, false);
      p.disc(x, y, 0.004, 0.016, p.col('#a97a22')); p.line(x, y, 0.004, x, y, 0.1, p.col(BRASS), lw * 1.1); p.disc(x, y, 0.103, 0.011, p.col('#ffe08a'));
    });
  }
}

// The star of the picture, in dark glasses and red shoes, on her way in at angle `a`.
function starSheep(p: Painter, x: number, y: number, a: number, frame: number, s: number): void {
  const white = p.col('#fffaf4'), shade = p.col('#d9c6d6'), skin = p.col('#f6d9c0'), black = p.col('#14151b'), red = p.col('#e3122f'), d = [0.014, 0.004, -0.014, -0.004][frame];
  p.disc(x, y, 0.004, 0.08 * s, p.night ? 'rgba(6,10,24,0.4)' : 'rgba(18,28,39,0.28)');
  profile(p, x, y, 0, a, s, (g) => {
    g.scale(1.22, 1);
    const leg = (u: number, q: number, hex: string) => {
      const t = u + q;
      bone(g, [u, 0.06, t, 0.016], hex, 0.013); patch(g, [t - 0.011, 0, t - 0.008, 0.02, t + 0.008, 0.018, t + 0.021, 0.003, t + 0.004, 0.006, t - 0.006, 0], red);
    };
    leg(-0.045, -d, p.col('#dcb99f')); leg(0.044, d, p.col('#dcb99f')); leg(-0.06, d, skin); leg(0.03, -d, skin);
    const wool = [[-0.1, 0.106, 0.017], [-0.068, 0.096, 0.036], [-0.054, 0.124, 0.034], [-0.018, 0.132, 0.037], [0.02, 0.126, 0.034], [-0.034, 0.084, 0.034], [0.006, 0.084, 0.034], [0.04, 0.096, 0.032], [0.05, 0.12, 0.028]];
    for (const [dx, dz, k, hex] of [[0.003, -0.008, 1.05, shade], [0, 0, 1, white]] as const) for (const [u, z, r] of wool) oval(g, u + dx, z + dz, r * k, r * k, hex);
    oval(g, 0.083, 0.157, 0.027, 0.026, skin, 0.35); oval(g, 0.106, 0.146, 0.0165, 0.013, p.col('#fdeadb')); oval(g, 0.118, 0.138, 0.0065, 0.0045, red);
    for (const [u, z, r] of [[0.056, 0.174, 0.019], [0.071, 0.188, 0.02], [0.091, 0.184, 0.015], [0.052, 0.152, 0.015]]) oval(g, u, z, r, r, white);
    oval(g, 0.055, 0.151, 0.022, 0.0085, skin, -0.5); oval(g, 0.043, 0.133, 0.0055, 0.0075, p.col('#ffe45c'));
    g.fillStyle = black; g.beginPath(); g.ellipse(0.095, 0.166, 0.019, 0.0145, -0.1, 0, TAU); g.fill(); bone(g, [0.08, 0.169, 0.062, 0.167], black, 0.006); oval(g, 0.09, 0.171, 0.005, 0.0035, p.col('#8fa8c8'));
    for (let k = 0; k < 6; k++) { const t = k / 5; oval(g, 0.052 + t * 0.042, 0.132 - 0.012 * 4 * t * (1 - t), 0.006, 0.006, p.col('#ffffff')); }
  });
}

// The people outside: a few, a line, or a premiere, around the doors at cx.
function audience(m: DistrictModel, v: number, st: Stage, now: Showing, cx: number, yf: number): void {
  const { turn, frame } = now, sway = Math.sin(turn * TAU);
  if (st.event) {
    searchlight(m, 0.28, 0.2, v ? 0.92 : 0.72, -0.24 + 0.3 * sway); searchlight(m, 1.74, 0.2, v ? 0.86 : 0.72, -0.2 + 0.32 * Math.cos(turn * TAU));
    auto(m, cx - 0.52, 1.885, 1, '#1b1d25', { long: 0.58 });
    // The press on its feet across the carpet and on its knees this side, so that everyone gets a look.
    [1.5, 1.61, 1.72].slice(v ? 0 : 1).forEach((y, k) => press(m, cx - 0.21, y, k * 2, [1, 0.15], (k + frame) % 3 === 0));
    [1.545, 1.87].forEach((y, k) => press(m, cx + 0.2, y, k * 2 + 1, [-1, k ? -0.6 : 0.6], (k * 2 + frame) % 4 === 1, true));
    velvet(m, [1.46, 1.58, 1.7, 1.8].slice(v ? 0 : 1).flatMap((y) => [cx - 0.15, y])); velvet(m, [cx + 0.15, v ? 1.36 : 1.47, cx + 0.15, v ? 1.46 : 1.57]);
    [1.53, 1.64, 1.75].forEach((y, k) => act(m, cx - 0.3 - 0.04 * (k % 2), y, k * 3 + 2, { toward: [1, 0.2], arms: (k + frame) % 2 ? [150, -140] : [128, 40] }, undefined, (k + frame) % 2 * 0.008, 0.024));
    [1.5, 1.61, 1.7, 1.8].forEach((y, k) => act(m, cx + 0.33 + 0.045 * (k % 2), y, k * 5 + 7, { toward: [-1, 0.2], arms: (k + frame) % 2 ? [150, -140] : [128, 40] }, undefined, (k + frame) % 2 * 0.008, 0.024));
    for (const s of [-1, 1]) act(m, cx + s * 0.16, v ? 1.31 : 1.45, 3 + s, { shirt: INK, legs: INK, toward: [0, 1], arms: [14, -14], h: 0.23, wide: 1.2, hair: '#2b2018' });
    if (now.scene === 1) m.add(cx - 0.07, 1.63, 0, cx + 0.07, 1.77, 0.32, (p) => starSheep(p, cx, 1.7, -Math.PI / 2, frame, 1.42));
    else {
      act(m, cx - 0.045, 1.72, 4, { shirt: '#ffcf3e', hair: '#f2d27a', skin: '#f1c9a5', pose: 'gown', toward: [-1, 1], arms: [146 + sway * 16, -14], h: 0.225 });
      act(m, cx + 0.05, 1.67, 9, { shirt: INK, legs: INK, toward: [1, 1], arms: [10, -10], h: 0.23, hair: '#2b2018' });
    }
    return;
  }
  const y = v ? 1.42 : 1.5;
  if (st.busy) {
    const end = v ? 0.5 : 0.42;
    velvet(m, v ? [1.62, 1.5, 1.8, 1.5, 1.8, 1.66, 1.5, 1.66, 1.2, 1.66, 0.9, 1.66] : [1.14, 1.57, 1.42, 1.57, 1.72, 1.57, 1.72, 1.74, 1.42, 1.74, 1.12, 1.74, 0.82, 1.74]);
    queue(m, [cx + 0.06, y, 1.88, y, 1.88, y + 0.33, end, y + 0.33], 21, 5 + v, turn, { gap: 0.094 });
    act(m, cx - 0.12, y - 0.02, 5, { shirt: CRIMSON, legs: INK, hat: CRIMSON, toward: [1, 0.6], arms: [86 + sway * 10, 0], h: 0.215 });
    act(m, 0.3, 1.6, 8, { toward: [0, -1], arms: [118, 0] }); act(m, 0.42, 1.92, 12, { toward: [1, 0], step: sway * 0.8, arms: [40, 10] });
  } else {
    act(m, cx - 0.12, y - 0.02, 5, { shirt: CRIMSON, legs: INK, hat: CRIMSON, toward: [0, 1], arms: [12, -12], h: 0.215 });
    act(m, cx + 0.2, y + 0.16, 2, { toward: [-1, -1], step: sway * 0.7, arms: [40, -20] }); act(m, cx + 0.28, y + 0.2, 7, { shirt: '#e98ad0', toward: [-1, -1], step: -sway * 0.7, arms: [30, -10] });
    act(m, 0.32, 1.46, 8, { toward: [0, -1], arms: [118, 0] }); act(m, 0.62, 1.74, 11, { toward: [1, -0.4], step: sway * 0.8, arms: [70, 12] }, bag('#d8282f', '#fff2c4', 0.08, 1.15, 1.9));
  }
}

function movieTheater(m: DistrictModel, v: number, st: Stage, showing: Showing): void {
  const now = still(st, showing), star = now.scene === 1, cx = v ? 1.5 : 1, yf = v ? 1.21 : 1.17, glow = 0.06 * Math.sin(now.turn * TAU), screen = star ? '#ff5cb4' : '#7f74ff';
  lot(m, '#d8cdbb', (p) => {
    const on = staffLit(p) && !st.closed;
    if (v) {
      p.flat(0.03, 1.07, 0.0035, 1.94, 0.9, p.col('#c6c8ce'));
      for (let k = 0; k < 7; k++) { const a = 0.05 + k * 0.3; p.poly([a, 1.97, 0.004, a + 0.08, 1.97, 0.004, Math.min(1.97, a + 0.28), 1.1, 0.004, Math.min(1.97, a + 0.2), 1.1, 0.004], p.col('#aeb1ba')); }
    } else {
      p.flat(0.03, 1.17, 0.0035, 1.94, 0.8, p.col('#dccfbd'));
      // A sunburst of terrazzo in front of the doors.
      const at = (a: number, r: number): [number, number, number] => [1 + Math.cos(a) * r * 1.14, 1.17 + Math.sin(a) * r, 0.004], sector = (a: number, b: number, r0: number, r1: number, fill: string) => {
        const pts: number[] = [];
        for (let i = 0; i <= 6; i++) pts.push(...at(a + (b - a) * i / 6, r1)); for (let i = 6; i >= 0; i--) pts.push(...at(a + (b - a) * i / 6, r0));
        p.poly(pts, fill);
      };
      for (let k = 0; k < 11; k++) sector(Math.PI * (k + 0.24) / 11, Math.PI * (k + 0.76) / 11, 0.24, 0.66, p.col(k % 2 ? '#c9ab8c' : '#d3a596'));
      for (let k = 0; k < 6; k++) { sector(Math.PI * k / 6, Math.PI * (k + 1) / 6, 0.7, 0.72, p.col('#4f9a9a')); sector(Math.PI * k / 6, Math.PI * (k + 1) / 6, 0.2, 0.215, p.col('#4f9a9a')); }
    }
    if (on && v) { for (const [x, a] of [[0.36, 0.5], [0.92, 0.5]]) pour(p, x, 1.2, 0.95, screen, a + glow); pour(p, 1.55, 1.3, 0.62, '#ffbf66', 0.6); }
    if (on && !v) { pour(p, 1, 1.4, 0.85, '#ffb85c', 0.6); pour(p, 0.3, 1.5, 0.5, '#ff4a7a', 0.3); pour(p, 1, 1.32, 0.4, '#fff0c8', 0.45); }
    if (st.event) {
      const q = under(p, on ? 0.85 : 0);
      q.flat(cx - 0.125, yf, 0.006, 0.25, 1.965 - yf, q.col('#7d1022')); q.flat(cx - 0.112, yf, 0.0065, 0.224, 1.965 - yf, q.col('#d3172f'));
      if (on) pour(p, cx, 1.7, 0.3, '#fff4dc', 0.4);
    }
  });
  if (v) multiplex(m, st, now); else palace(m, st, now);
  if (st.closed) return;
  const near = v ? (x: number, y: number) => clamp(1.05 - Math.hypot((x - 1.5) * 0.9, y - 1.2) * 1.1, 0.34, 0.92) : (x: number, y: number) => clamp(1.08 - Math.hypot((x - 1) * 0.75, y - 1.3) * 1.15, 0.24, 0.95);
  const center = (x: number, y: number) => st.event && Math.abs(x - cx) < 0.1 && y > 1.6;
  lightUp(m, (x, y) => (center(x, y) ? 1 : y < 1 ? 0 : Math.min(0.95, near(x, y) + (st.event ? 0.2 : 0))), () => audience(m, v, st, now, cx, yf),
    (x, y) => (center(x, y) ? '#ffffff' : v && x < 1.24 ? (star ? '#ffb0dc' : '#bdb6ff') : '#ffe2b8'));
}

export const MOVIE_THEATER = defineDistrict({
  key: 'movie_theater', name: 'Movie Theater', family: 'commerce', size: 2, height: 1.4, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['An evening like any other', 'A line down the front', 'Dark, the gates across', 'A premiere: carpet, cameras and searchlights'],
  front: 'The marquee, the doors and the plaza in front of them face +y.',
  lit: 'staff',
  build: movieTheater,
});

// ---- Nightclub -------------------------------------------------------------------------------------------

const PULSE = ['#ff2f9e', '#8a45ff', '#1cc3ff', '#ffb12e'] as const, BRICK = '#96493a';
// The beat: each window's color this picture, one place further along than in the last.
function pulse(k: number, now: Showing): string { return PULSE[(k + now.frame) & 3]; }
function paler(hex: string, t: number): string { return `#${mixRgb(hexRgb(hex), [255, 255, 255], t).map((v: number) => Math.round(v).toString(16).padStart(2, '0')).join('')}`; }

// What a wet street gives back of a bright thing on a wall: the same shape upside down, fading.
function mirrored(p: Painter, side: Side, plane: number, u0: number, u1: number, z0: number, z1: number, hex: string, a: number): void {
  if (!p.visible(side)) return;
  const at = (u: number, z: number): Spot => { const [x, y] = onWall(side, plane, u); return [x, y, z]; };
  onLot(p, (g) => {
    g.globalCompositeOperation = 'lighter';
    p.wall(side, plane, u0, u1, -z1, -z0, grade(p, at(u0, -z0), at(u1, -z0), at(u0, -z1), [[0, tint(hex, a)], [0.4, tint(hex, a * 0.5)], [1, tint(hex, 0)]]));
  });
}

function archway(u: number, half: number, z0: number, z1: number): number[] {
  const pts = [u - half, z0, u + half, z0];
  for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI; pts.push(u + Math.cos(a) * half, z1 - half + Math.sin(a) * half); }
  return pts;
}

// Someone dancing behind a window, seen against its light.
function dancer(g: Pen, u: number, s: number, up: number): void {
  const ink = 'rgba(18,8,32,0.86)', lean = up ? 0.025 : -0.025, at = (pts: readonly number[]) => pts.map((v, k) => (k % 2 ? v * s : u + v * s));
  patch(g, at([-0.095, 0, -0.085, 0.24, lean - 0.05, 0.38, lean - 0.1, 0.585, lean + 0.1, 0.585, lean + 0.05, 0.38, 0.085, 0.24, 0.095, 0]), ink);
  oval(g, u + lean * 1.6 * s, 0.7 * s, 0.075 * s, 0.088 * s, ink);
  const arm = (d: number, raised: boolean) => bone(g, at([lean + d * 0.09, 0.55, ...(raised ? [lean + d * 0.19, 0.66, lean + d * 0.16, 0.87] : [lean + d * 0.22, 0.45, lean + d * 0.13, 0.33])]), ink, 0.058 * s);
  arm(-1, !up); arm(1, true);
}
// Whoever has to sweep up after them.
function sweeper(g: Pen, beat: number): void {
  const ink = 'rgba(18,8,32,0.86)', q = [0, 0.06, 0, -0.06][beat];
  patch(g, [-0.2, 0, -0.17, 0.4, -0.2, 0.6, -0.03, 0.6, -0.04, 0.4, -0.02, 0], ink); oval(g, -0.1, 0.71, 0.075, 0.088, ink);
  bone(g, [-0.02 - q * 0.4, 0.64, 0.13 + q, 0.05], ink, 0.034); bone(g, [-0.07, 0.55, 0.05, 0.42], ink, 0.058);
  patch(g, [0.06 + q, 0, 0.22 + q, 0, 0.17 + q, 0.11, 0.1 + q, 0.11], ink);
}

// A blacked-out arched window: painted glass by day, a blaze of the beat at night, house lights at the end.
function clubWindow(p: Painter, side: Side, plane: number, u: number, half: number, z0: number, z1: number, k: number, st: Stage, now: Showing, crowd: boolean): void {
  if (!p.visible(side)) return;
  const f = p.shadeOf(side), on = staffLit(p) && !st.closed, hex = st.event ? '#ffe9c0' : pulse(k, now), pane = archway(u, half, z0, z1);
  wallShape(p, side, plane, archway(u, half + 0.016, z0 - 0.012, z1 + 0.016), p.col('#6e3329', f)); p.wall(side, plane, u - half - 0.022, u + half + 0.022, z0 - 0.024, z0 - 0.008, p.col('#cdb99c', f));
  const at = (z: number): Spot => { const [x, y] = onWall(side, plane, u - half); return [x, y, z]; }, [ex, ey] = onWall(side, plane, u + half);
  wallShape(p, side, plane, pane, on ? grade(p, at(z0), [ex, ey, z0], at(z1), [[0, paler(hex, 0.72)], [0.4, paler(hex, 0.22)], [1, p.lit(hex, 0.72)]]) : p.col('#201f29', f * 1.1));
  if (on && crowd) inside(p, side, plane, pane, () => mural(p, side, plane, u, z0, z1 - z0, (g) => {
    if (!st.event) dancer(g, (k % 3 - 1) * 0.05, 1 - (k % 2) * 0.1, (k + now.frame) & 1); else if (k % 7 === 4) sweeper(g, now.frame);
  }));
  const bar = on ? 'rgba(20,10,34,0.6)' : p.col('#3b3a48', f), lw = Math.max(0.6, p.B * 0.0065);
  inside(p, side, plane, pane, () => {
    for (const d of [-half / 3, half / 3]) wallLine(p, side, plane, [u + d, z0, u + d, z1], bar, lw);
    slats(p, side, plane, u - half, u + half, z0 + (z1 - z0) / 3, z1, (z1 - z0) / 3, bar, lw);
  });
  if (!on) { if (!p.night) inside(p, side, plane, pane, () => wallShape(p, side, plane, [u - half, z0, u - half * 0.2, z0, u + half, z1, u, z1], p.rgba('#8d93a8', 0.18))); return; }
  // It spills out around the frame: a blaze while the music's on, less from the house lights.
  const g = ctx(p), [cx, cy] = onWall(side, plane, u), X = p.X(cx, cy), Y = p.Y(cx, cy, (z0 + z1) / 2), R = (z1 - z0) * 0.72 * p.B, a = st.event ? 0.5 : 1, grad = g.createRadialGradient(X, Y, R * 0.15, X, Y, R);
  grad.addColorStop(0, tint(hex, 0.42 * a)); grad.addColorStop(0.5, tint(hex, 0.17 * a)); grad.addColorStop(1, tint(hex, 0));
  g.globalCompositeOperation = 'lighter'; g.fillStyle = grad; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
}

// The way in: arches of neon one inside another, lit in turn.
function portal(p: Painter, plane: number, u: number, st: Stage, now: Showing): void {
  if (!p.visible('s')) return;
  const f = p.shadeOf('s'), on = staffLit(p) && !st.closed;
  const glow = () => grade(p, [u - 0.07, plane, 0], [u + 0.07, plane, 0], [u - 0.07, plane, 0.3], st.event ? [[0, '#fff6e0'], [1, '#ffd79a']] : [[0, '#ffd3ee'], [0.5, '#ff4fb4'], [1, '#7a1f8f']]);
  wallShape(p, 's', plane, archway(u, 0.108, 0, 0.36), p.col('#17161d', f)); wallShape(p, 's', plane, archway(u, 0.072, 0, 0.3), on ? glow() : p.col('#2a2833', f));
  if (st.closed) slats(p, 's', plane, u - 0.07, u + 0.07, 0.015, 0.28, 0.026, p.col('#8b8f97', f), Math.max(0.7, p.B * 0.008));
  else if (!on) wallLine(p, 's', plane, [u, 0, u, 0.3], p.col('#0f0e14', f), Math.max(0.8, p.B * 0.009));
  [0.1, 0.085, 0.07].forEach((r, k) => tube(p, standing([...archway(u, r, 0, 0.375 - k * 0.026).slice(2), u - r, 0], plane + 0.004),
    on && (k + now.frame) % 3 === 0 ? '#ffffff' : PULSE[k], on && !st.event, 0.0095));
}

// The martini glass, rocking on its frame above the roof. At closing time it's empty.
function martini(m: DistrictModel, x: number, y: number, z: number, st: Stage, now: Showing): void {
  m.add(x - 0.25, y - 0.014, z, x + 0.25, y + 0.014, z + 0.56, (p) => {
    const on = staffLit(p) && !st.closed, iron = p.col('#2d2f37'), lw = Math.max(0.8, p.B * 0.01);
    for (const d of [-0.13, 0.13]) p.line(x + d, y, z - 0.04, x + d, y, z + 0.36, iron, lw);
    for (const h of [0.06, 0.34]) p.line(x - 0.13, y, z + h, x + 0.13, y, z + h, iron, lw * 0.8);
    for (const d of [-0.13, 0.13]) p.line(x + d, y, z + 0.06, x - d, y, z + 0.34, iron, lw * 0.6);
    if (on) glowAt(p, x, y, z + 0.33, 0.5, '#5fd8ff', 0.45);
    const s: Side = p.visible('s') ? 's' : 'n', a = [0, 0.13, 0, -0.13][now.frame] * (st.closed ? 0 : 1);
    mural(p, s, y, x, z + 0.285, 0.27, (g) => {
      const neon = (pts: readonly number[], hex: string, w = 0.075, lit = on) => {
        if (lit) for (const [k, q] of [[6, 0.06], [4, 0.11], [2.5, 0.26]] as const) bone(g, pts, tint(hex, q), w * k);
        bone(g, pts, lit ? hex : rgbCss(mixRgb(hexRgb(hex), p.night ? NIGHT : [190, 190, 196], p.night ? 0.8 : st.closed ? 0.62 : 0.18)), w * (lit ? 1.5 : 1.15)); if (lit) bone(g, pts, paler(hex, 0.75), w * 0.75);
      };
      g.translate(0, -0.95); g.rotate(a); g.translate(0, 0.95);
      if (!st.event) patch(g, [-0.5, 0.42, 0.5, 0.42, 0, -0.1], on ? tint('#ff4fb4', 0.5) : p.rgba('#f3a6cf', 0.55));
      neon([-0.82, 0.76, 0.82, 0.76, 0, -0.12, -0.82, 0.76], '#46e0ff'); neon([0, -0.12, 0, -0.9], '#46e0ff'); neon([-0.42, -0.95, 0.42, -0.95], '#46e0ff');
      if (!st.event) neon([-0.48, 0.42, 0.48, 0.42], '#ff4fb4', 0.065);
      neon([-0.12, 0.12, 0.62, 1.12], '#ffc14a', 0.05);
      const ring: number[] = []; for (let k = 0; k <= 12; k++) ring.push(0.1 + Math.cos(k / 12 * TAU) * 0.15, 0.4 + Math.sin(k / 12 * TAU) * 0.15);
      if (on) { oval(g, 0.1, 0.4, 0.15, 0.15, tint('#8dff4a', 0.6)); } neon(ring, '#8dff4a', 0.055); oval(g, 0.17, 0.46, 0.045, 0.045, on ? '#ff5a4a' : p.col('#d8493c'));
    });
  });
}

function warehouse(m: DistrictModel, st: Stage, now: Showing): void {
  const x = 0.08, y = 0.1, w = 1.64, d = 1.05, h = 0.6, face = y + d;
  m.add(x, y, 0, x + w, y + d, h, (p) => {
    p.box(x, y, 0, w, d, h, BRICK, { top: '#8b7258', faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = q.shadeOf(s), n = s === 's' || s === 'n' ? 7 : 4, bay = (hi - lo) / n;
      q.wall(s, pl, lo, hi, 0, 0.04, q.col('#5a3029', f));
      if (q.B >= 90) slats(q, s, pl, lo, hi, 0.06, h - 0.05, 0.03, q.rgba('#5f2b22', 0.35, f), Math.max(0.5, q.B * 0.0035));
      for (let k = 0; k <= n; k++) { const u = clamp(lo + k * bay, lo + 0.018, hi - 0.018); q.wall(s, pl, u - 0.018, u + 0.018, 0.04, h, q.col('#a85643', f)); }
      q.wall(s, pl, lo, hi, 0.365, 0.385, q.col('#c9ab88', f)); q.wall(s, pl, lo, hi, h - 0.045, h, q.col('#7d3b30', f)); q.wall(s, pl, lo, hi, h - 0.055, h - 0.045, q.col('#c9ab88', f));
      if (s === 'n') q.wall(s, pl, lo + 3.12 * bay, lo + 3.88 * bay, 0, 0.27, q.col('#4a4f58', f));
      for (let k = 0; k < n; k++) {
        const u = lo + (k + 0.5) * bay, shift = s === 's' ? 0 : 7, half = bay * 0.27;
        clubWindow(q, s, pl, u, half, 0.425, 0.53, k + shift + 2, st, now, false);
        if (!(s === 's' && k === 2) && !(s === 'n' && k === 3)) clubWindow(q, s, pl, u, half, 0.09, 0.325, k + shift, st, now, true);
      }
      if (s === 's') portal(q, pl, lo + 2.5 * bay, st, now);
    }) });
    // Boards on the roof, warm under the strings of lights.
    for (let k = 1; k < 11; k++) p.line(x, y + k * d / 11, h + 0.001, x + w, y + k * d / 11, h + 0.001, p.rgba('#5e4a38', 0.5), Math.max(0.5, p.B * 0.005));
    if (staffLit(p) && !st.closed) onLevel(p, x, y, w, d, h, (g) => {
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 0.85 * p.B);
      grad.addColorStop(0, 'rgba(255,190,110,0.55)'); grad.addColorStop(1, 'rgba(255,120,120,0.08)');
      g.translate(p.X(0.9, 0.62), p.Y(0.9, 0.62, h)); g.scale(1, 0.5);
      g.globalCompositeOperation = 'lighter'; g.fillStyle = grad; g.fillRect(-2 * p.B, -2 * p.B, 4 * p.B, 4 * p.B);
    });
  });
  m.mark(x, y, w, d, h + 0.06);
  const wall = (a: number, b: number, c: number, e: number) => m.box(a, b, h, c, e, 0.06, BRICK, { top: '#cdb491' });
  wall(x, y, w, 0.03); wall(x, face - 0.03, w, 0.03); wall(x, y + 0.03, 0.03, d - 0.06); wall(x + w - 0.03, y + 0.03, 0.03, d - 0.06);
  martini(m, 1.14, y + 0.015, h + 0.06, st, now);
  // The terrace: a bar, tables, lights on strings, and at night everyone who couldn't face the stairs.
  lightUp(m, () => 0.62, () => {
    m.add(0.2, 0.17, h, 0.72, 0.27, h + 0.2, (p) => {
      p.box(0.2, 0.17, h, 0.52, 0.035, 0.2, '#4b3527'); p.box(0.2, 0.225, h, 0.52, 0.045, 0.085, '#7a5236', { top: '#c99a62' });
      // Bottles behind the bar.
      if (p.visible('s')) for (let r = 0; r < 2; r++) for (let k = 0; k < 9; k++) {
        const i = (k + r) % 4, hue = staffLit(p) && !st.closed ? p.lit(['#ffd36b', '#7dffb0', '#ff9a5a', '#7fd6ff'][i]) : p.col(['#c99a3c', '#4f9a6b', '#c8683c', '#5f93b8'][i], 0.8);
        p.wall('s', 0.205, 0.225 + k * 0.054, 0.25 + k * 0.054, h + 0.095 + r * 0.05, h + 0.13 + r * 0.05, hue);
      }
    });
    for (const [a, b, hex] of [[0.36, 0.86, '#d6457f'], [0.86, 0.34, '#2f9fbf'], [1.5, 0.42, '#d6457f']] as const) umbrella(m, a, b, 0.1, hex, false, true, h);
    for (const [a, b] of [[0.17, 1.04], [1.62, 0.2], [0.82, 0.19]]) m.add(a - 0.04, b - 0.04, h, a + 0.04, b + 0.04, h + 0.16, (p) => {
      p.box(a - 0.03, b - 0.03, h, 0.06, 0.06, 0.05, '#3a3d44');
      for (const [dx, dy, dz] of [[0.012, -0.012, 0.075], [-0.014, 0.012, 0.08], [0, 0, 0.11]]) p.blob(a + dx, b + dy, h + dz, 0.034, '#4f9a45');
    });
    if (!st.closed && !st.event) m.add(0.6, 0.45, h, 1.24, 1.02, h + 0.24, (p) => {
      if (!p.night) return;
      const spots = [[0.66, 0.55], [0.82, 0.5], [1.0, 0.54], [1.16, 0.5], [0.72, 0.74], [0.9, 0.7], [1.08, 0.74], [1.2, 0.68], [0.68, 0.94], [0.86, 0.92], [1.04, 0.94], [1.18, 0.9]].slice(0, st.busy ? 12 : 7);
      for (const [a, b, k] of spots.map(([sx, sy], i) => [sx, sy, i]).sort((q, r) => depth(p, q[0], q[1]) - depth(p, r[0], r[1]))) {
        const up = (k + now.frame) & 1;
        actor(p, a, b, h + 0.01 * up, k * 5 + 3, { toward: k % 2 ? [1, 0.4] : [-0.4, 1], arms: up ? [158, 60] : [70, 150] });
      }
    });
  });
  m.add(0.14, 0.14, h + 0.325, 1.66, 1.1, h + 0.44, (p) => {
    const c = [[0.15, 0.15], [1.65, 0.15], [1.65, 1.09], [0.15, 1.09]], post = p.col('#2d2f37'), z = h + 0.41;
    for (const [a, b] of c) p.line(a, b, h, a, b, z + 0.02, post, Math.max(0.8, p.B * 0.009));
    if (!st.closed) for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) stringLights(p, [c[i][0], c[i][1], z, c[j][0], c[j][1], z], true);
  });
}

// The mirror ball's light on a level surface around (x, y): small bright spots, each with its own moment.
function motes(p: Painter, x: number, y: number, z: number, r0: number, r1: number, n: number, turn: number, a: number): void {
  const g = ctx(p);
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < n; k++) {
    const t = k * 2.39996, r = r0 + (r1 - r0) * Math.sqrt((k + hash01(k, 4, 9)) / n), s = Math.sin((turn + hash01(k, 1, 9)) * TAU), size = 0.009 + 0.008 * hash01(k, 2, 9);
    if (s <= -0.35) continue;
    g.fillStyle = tint(k % 3 ? PULSE[k & 3] : '#ffffff', a * (0.35 + 0.65 * Math.max(0, s)));
    g.beginPath(); g.ellipse(p.X(x + Math.cos(t) * r, y + Math.sin(t) * r), p.Y(x + Math.cos(t) * r, y + Math.sin(t) * r, z), size * p.B, size * 0.55 * p.B, 0, 0, TAU); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

// The black box: six bands of light wrapped around it, their colors always on the move, over a gap
// that lets the floor glow out from under it. A mirror ball turns on the roof.
const BOX = { x: 0.2, y: 0.14, w: 1.24, d: 1.01, z0: 0.075, h: 0.74 };
function blackBox(m: DistrictModel, st: Stage, now: Showing): void {
  const { x, y, w, d, z0, h } = BOX, top = z0 + h, face = y + d;
  m.add(x, y, 0, x + w, y + d, top, (p) => {
    const on = staffLit(p) && !st.closed, glow = st.event ? '#ffe9c0' : pulse(0, now);
    p.box(x + 0.05, y + 0.05, 0, w - 0.1, d - 0.1, z0, '#2b2c36', { faces: allSides((q, s) => {
      if (on) q.wall(s, ...span(s, x + 0.05, y + 0.05, w - 0.1, d - 0.1), 0, z0, q.lit(paler(glow, 0.45)));
    }) });
    p.box(x, y, z0, w, d, h, '#1b1c24', { top: '#262833', faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = q.shadeOf(s), at = (u: number, z: number): Spot => { const [a, b] = onWall(s, pl, u); return [a, b, z]; };
      // Gloss: the sky by day, the street's own color at night.
      const gloss = [[0, on ? 'rgba(120,90,200,0.16)' : q.rgba('#8fa3c4', 0.3, f)], [0.5, 'rgba(120,130,170,0.02)'], [1, on ? tint(glow, 0.2) : 'rgba(0,0,0,0.12)']] as const;
      q.wall(s, pl, lo, hi, z0, top, grade(q, at(lo, top), at(hi, top), at(lo, z0), gloss));
      if (q.B >= 56) { for (let k = 1; k < 6; k++) wallLine(q, s, pl, [lo + k * (hi - lo) / 6, z0, lo + k * (hi - lo) / 6, top], q.rgba('#3c3f4d', 0.7), Math.max(0.5, q.B * 0.004)); }
      // The bands run on around the corners, every other one the opposite way.
      const flip = s === 'e' || s === 'n', g = ctx(q);
      for (let b = 0; b < 6; b++) {
        const z = z0 + 0.075 + b * 0.118, th = 0.02 + 0.004 * (b % 2), way = b & 1 ? -1 : 1;
        const hues = Array.from({ length: 9 }, (_, i) => PULSE[(way * ((flip ? 8 - i : i) - now.frame) + b * 3) & 3]);
        const band = (out: number, hue: (hex: string) => string) => q.wall(s, pl, lo, hi, z - out, z + th + out, grade(q, at(lo, z), at(lo, z + 0.1), at(hi, z), hues.map((hex, i) => [i / 8, hue(hex)] as const)));
        if (!on) { band(0, (hex) => rgbCss(mixRgb(hexRgb(hex), q.night ? NIGHT : [150, 152, 170], st.closed || q.night ? 0.78 : 0.45))); continue; }
        const shine = (out: number, a: number) => band(out, (hex) => tint(st.event ? '#ffe9c0' : hex, a));
        g.globalCompositeOperation = 'lighter'; shine(0.04, 0.12); shine(0.022, 0.2); shine(0.009, 0.4); g.globalCompositeOperation = 'source-over';
        shine(0, 1); q.wall(s, pl, lo, hi, z + th * 0.3, z + th * 0.7, 'rgba(255,255,255,0.62)');
      }
    }) });
    portal(p, face, 0.665, st, now);
    if (p.visible('n')) p.wall('n', y, 0.5, 0.64, z0, 0.29, p.col('#3a3d48', p.shadeOf('n')));
  });
  m.mark(x, y, w, d, top);
  // The mirror ball, half sunk in the roof.
  const bx = x + w * 0.5, by = y + d * 0.5, r = 0.2;
  m.add(bx - 0.17, by - 0.17, top, bx + 0.17, by + 0.17, 1.14, (p) => {
    const g = ctx(p), on = staffLit(p) && !st.closed, X = p.X(bx, by), Y = p.Y(bx, by, top + 0.085), R = r * p.S * 1.1, rows = p.B >= 90 ? 11 : 8, cols = rows * 2;
    p.disc(bx, by, top + 0.002, r * 1.12, on ? tint(st.event ? '#ffe9c0' : pulse(1, now), 0.4) : p.col('#3b3e4b'));
    // Its light scattered over the roof, coming and going as it turns.
    if (on && !st.event) onLevel(p, x, y, w, d, top, () => motes(p, bx, by, top, 0.26, 0.82, 64, now.turn, 0.75));
    if (on) glowAt(p, bx, by, top + 0.13, 0.52, st.event ? '#fff0d0' : '#e6d8ff', 0.5);
    g.save(); g.beginPath(); g.rect(X - 2 * R, Y - 2 * R, 4 * R, 2 * R); g.ellipse(X, Y, R, R * 0.5, 0, 0, TAU); g.clip();
    g.fillStyle = on ? '#4a3f78' : p.col('#6d7486'); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
    // Where a point of the ball comes out on the picture, and how squarely it faces us.
    const spot = (la: number, lo: number): Spot => {
      const c = Math.cos(la), sx = c * Math.sin(lo), sy = Math.sin(la), sz = c * Math.cos(lo);
      return [X + R * sx, Y - R * (sy * 0.866 - sz * 0.5), sy * 0.5 + sz * 0.866];
    };
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const la0 = -Math.PI / 2 + i * Math.PI / rows, la1 = la0 + Math.PI / rows * 0.86, lo0 = (j + now.turn) * TAU / cols, lo1 = lo0 + TAU / cols * 0.86, mid = spot((la0 + la1) / 2, (lo0 + lo1) / 2);
      if (mid[2] < 0.06) continue;
      const q = [spot(la0, lo0), spot(la0, lo1), spot(la1, lo1), spot(la1, lo0)], glint = hash01(i * 7 + j * 3, 1 + now.frame, 8), lean = clamp(0.62 + (X - mid[0]) / R * 0.3 + (Y - mid[1]) / R * 0.3, 0.3, 1.15);
      g.fillStyle = on ? (glint > 0.8 ? '#ffffff' : p.lit(st.event ? '#fbeccb' : paler(PULSE[(i + j) & 3], 0.35 + glint * 0.35), 0.55 + 0.5 * lean)) : glint > 0.86 ? p.col('#ffffff') : p.col('#c4cbd8', lean + glint * 0.16);
      g.beginPath(); for (const [a, b] of q) g.lineTo(a, b); g.closePath(); g.fill();
    }
    g.restore();
    if (!st.closed) for (const [dx, dy, s, k] of [[-0.42, -0.5, 0.42, 0], [0.38, -0.66, 0.3, 1], [0.1, -0.2, 0.26, 2]])
      if (on || k === 0) sparkle(g, X + dx * R, Y + dy * R, R * s * (0.6 + 0.5 * Math.abs(Math.sin((now.turn + k / 3) * TAU))), '#ffffff');
  });
  m.mark(bx - 0.14, by - 0.14, 0.28, 0.28, 1.05);
}

const WOOLLIES = ['#f79fc3', '#8fdab4', '#b7a0f0', '#ffdf78', '#8dc3f4'] as const;
// A retiree out for the evening: white hair, a pastel cardigan and a walker with tennis balls on its feet.
function elder(m: DistrictModel, x: number, y: number, dir: number, k: number, step: number, o: Act = {}): void {
  const [fx, fy] = HEAD[dir & 3], wx = x + fx * 0.062, wy = y + fy * 0.062, at = heading(wx, wy, dir), r = 0.038;
  m.add(Math.min(x, wx + fx * 0.03) - (fx ? 0.024 : r), Math.min(y, wy + fy * 0.03) - (fy ? 0.024 : r), 0, Math.max(x, wx + fx * 0.03) + (fx ? 0.024 : r), Math.max(y, wy + fy * 0.03) + (fy ? 0.024 : r), 0.215, (p) => {
    const walker = () => {
      const lw = Math.max(0.9, p.B * 0.0105), steel = p.col(p.night ? '#eef3f6' : '#7c8993'), dim = p.col(p.night ? '#aab4bc' : '#5f6b75');
      const bar = (u0: number, v0: number, z0: number, u1: number, v1: number, z1: number, color: string) => p.line(...at(u0, v0), z0, ...at(u1, v1), z1, color, lw);
      for (const v of [-0.034, 0.034]) {
        bar(0.034, v, 0.006, 0.022, v * 0.92, 0.105, dim); bar(-0.026, v, 0.006, -0.016, v * 0.92, 0.105, steel);
        bar(-0.02, v * 0.92, 0.105, 0.022, v * 0.92, 0.105, steel); bar(-0.02, v * 0.96, 0.055, 0.028, v * 0.96, 0.055, dim);
        p.disc(...at(-0.026, v), 0.01, 0.012, p.col('#d3f04a'));
      }
      bar(0.022, -0.031, 0.105, 0.022, 0.031, 0.105, steel); bar(0.028, -0.033, 0.06, 0.028, 0.033, 0.06, steel);
    };
    const body = () => {
      const legs = ['#8f8577', '#6f7f95', '#9a7f8f'][k % 3];
      const at = actor(p, x, y, 0, k, { h: 0.195, shirt: WOOLLIES[k % 5], legs, hair: '#ffffff', toward: [fx, fy], arms: [58, 52], lean: 0.12, step: step * 0.5, ...o }), [hx, hy] = at.head, R = at.H;
      // A fresh set, for the occasion.
      for (const [a, b, q] of [[-0.09, -0.04, 0.075], [0.07, -0.07, 0.07], [-0.01, -0.12, 0.08], [-0.11 * at.f, 0.03, 0.06]]) dot(p, hx + a * R, hy + b * R, q * R, p.col('#ffffff'));
    };
    if (nearing(p, fx, fy)) { body(); walker(); } else { walker(); body(); }
  });
}

// The door, all shoulders: black suit, dark glasses, arms folded unless he has the rope to see to.
function bouncer(m: DistrictModel, x: number, y: number, toward: readonly [number, number], hook?: Spot): void {
  m.add(x - 0.04, y - 0.04, 0, x + 0.04, y + 0.04, 0.33, (p) => {
    const at = actor(p, x, y, 0, 2, { h: 0.31, shirt: '#1d1e26', legs: '#15161c', skin: '#a86f4c', hair: '#17181e', wide: 1.5, toward, arms: hook ? [78, 14] : [10, -10] }), g = ctx(p), [hx, hy] = at.head, H = at.H;
    g.fillStyle = p.col('#f4f1ea'); g.beginPath(); g.moveTo(hx - H * 0.05, hy + H * 0.12); g.lineTo(hx + H * 0.05, hy + H * 0.12); g.lineTo(hx, hy + H * 0.27); g.closePath(); g.fill();
    if (!hook) {
      stroke(p, [hx - H * 0.2, hy + H * 0.27, hx + H * 0.14, hy + H * 0.33], p.col('#2b2d38'), H * 0.1); stroke(p, [hx + H * 0.2, hy + H * 0.27, hx - H * 0.14, hy + H * 0.34], p.col('#32343f'), H * 0.1);
      dot(p, hx - H * 0.15, hy + H * 0.34, H * 0.045, p.col('#a86f4c'));
    }
    g.fillStyle = p.col('#0c0d12'); g.fillRect(hx - H * 0.115 + at.f * H * 0.015, hy - H * 0.03, H * 0.23, H * 0.055);
    if (hook) {
      // The rope hangs from his hand to its post.
      const X = p.X(hook[0], hook[1]), Y = p.Y(...hook), [ax, ay] = at.near, rope: number[] = [];
      for (let k = 0; k <= 10; k++) { const t = k / 10; rope.push(ax + (X - ax) * t, ay + (Y - ay) * t + 0.055 * p.B * 4 * t * (1 - t)); }
      stroke(p, rope, p.col('#c01f3a'), p.B * 0.016); dot(p, ax, ay, p.B * 0.011, p.col('#ffe08a'));
    }
  });
}

// A pair of heels, hanging from one finger.
function heels(hex: string): (p: Painter, at: Acted) => void {
  return (p, at) => {
    const g = ctx(p), s = at.H * 0.15, [X, Y] = at.near;
    for (const [d, fills] of [[-0.75, [p.col(hex), p.rgba('#000000', 0.28)]], [0.35, [p.col(hex)]]] as const) for (const fill of fills) {
      g.fillStyle = fill; g.beginPath();
      for (const [a, b] of [[-0.3, 0], [0.1, 0.05], [1.25, 0.85], [1.2, 1.15], [0.75, 1.1], [0, 0.6], [-0.12, 1.2], [-0.34, 1.2]]) g.lineTo(X + (a + d) * s * at.f, Y + b * s);
      g.closePath(); g.fill();
    }
  };
}

// What's going on out front: the line at the door, and black, white and yellow at the curb.
function curbside(m: DistrictModel, st: Stage, now: Showing): void {
  const { frame: beat, turn } = now, sway = Math.sin(turn * TAU), early = now.scene === 1, lane = 1.79;
  // What's there only by night, or only by day. The shadows on the ground are the day's.
  const only = (night: boolean, add: () => void) => {
    const from = m.parts.length, shades = m.shadows.length;
    add();
    if (night) m.shadows.length = shades;
    for (const q of m.parts.slice(from)) { const draw = q.draw; q.draw = (p) => { if (!!p.night === night) draw(p); }; }
  };
  // Somebody dressed for the evening.
  const party = (x: number, y: number, k: number, o: Act = {}, after?: (p: Painter, at: Acted) => void, z = 0) => {
    const shirt = ['#ff4fa8', '#f0f0ec', '#35c4e8', '#8a5be0', '#ffcf3e', '#2b2d38'][k % 6], legs = ['#22242e', '#2f3d66', '#4a2f55'][k % 3];
    act(m, x, y, k, { shirt, legs, ...o }, after, z, 0.026);
  };
  if (st.event) {
    // Closing time. The shoes came off some time ago.
    [0.36, 0.56, 0.74, 1.02, 1.2, 1.46].forEach((x, k) => party(x, 1.567 + 0.012 * (k % 2), k + 1,
      { pose: 'sit', toward: k % 2 ? [0.3, 1] : [-0.3, 1], arms: k % 3 === 1 ? [128, 60] : [62, 40], lean: 0.05 + 0.05 * (k % 3), h: 0.205 },
      heels(['#e3122f', '#ffcf3e', '#ff4fa8', '#35c4e8', '#e3122f', '#f0f0ec'][k]), 0.03));
    party(1.68, 1.5, 9, { toward: [1, 1], arms: [150 + sway * 14, 10] }); auto(m, 1.72, lane, 3, '#f7c325', { taxi: true });
    if (early) {
      // The retirees aren't tired.
      elder(m, 0.88, 1.36, 2, 1, sway, { arms: [160 + sway * 14, 150 - sway * 14], lean: 0 }); elder(m, 1.14, 1.35, 2, 3, -sway, { arms: [150 - sway * 14, 162 + sway * 14], lean: 0 });
      golfCart(m, 0.42, lane, 1, WOOLLIES[1], 1, 4); golfCart(m, 0.78, lane, 1, WOOLLIES[0], 1, 7);
    } else auto(m, 0.62, lane, 3, '#f7c325', { taxi: true });
    bouncer(m, 0.52, 1.26, [0.4, 1]);
    return;
  }
  const line = () => {
    if (early) {
      // The whole front of the line is out with a walker, and the rope is coming off for them.
      for (const a of [1.0, 1.44]) velvet(m, [a, 1.46]); velvet(m, [1.51, 1.24, 1.51, 1.44, 1.71, 1.44, 1.91, 1.44]);
      bouncer(m, 0.83, 1.49, [1, -0.2], [1.0, 1.46, 0.095]);
      elder(m, 0.665, 1.3, 0, 4, sway); [0.88, 1.04, 1.2, 1.36].forEach((x, k) => elder(m, x, 1.3 + 0.012 * (k % 2), 3, k, k % 2 ? sway : -sway));
      [1.59, 1.7, 1.81, 1.91].forEach((x, k) => party(x, 1.32 + 0.02 * (k % 2), k + 3, { toward: [-1, 0.4], arms: k % 2 ? [76, 66] : [14, -60] }));
      [0.3, 0.62, 0.94, 1.26, 1.58].slice(0, st.busy ? 5 : 4).forEach((x, k) => golfCart(m, x, lane, 1, WOOLLIES[(k * 2 + 1) % 5], 0));
      // On a busy night more of them are on their way, as fast as they can manage.
      if (st.busy) { elder(m, 1.3, 1.545, 3, 2, -sway); elder(m, 1.56, 1.55, 3, 1, sway); } else auto(m, 1.68, lane, 3, '#f7c325', { taxi: true });
      return;
    }
    velvet(m, [0.9, 1.44, 1.15, 1.44, 1.4, 1.44, 1.65, 1.44, 1.9, 1.44]); bouncer(m, 0.835, 1.36, [-0.2, 1]);
    for (let k = 0; k < 11; k++) party(0.93 + k * 0.094, 1.315 + 0.018 * (k % 2) + 0.004 * Math.sin((turn + k * 0.3) * TAU), k, { toward: k % 4 === 2 ? [1, 0.5] : [-1, 0.5], arms: k % 3 === 1 ? [84, 70] : [18, -14] });
    party(0.63, 1.27, 7, { toward: [0, -1], step: sway * 0.6 });
    auto(m, 0.36, lane, 3, '#f7c325', { taxi: true }); auto(m, 0.86, lane, 3, '#f7c325', { taxi: true }); auto(m, 1.62, lane, 3, '#2b2d36');
    party(0.62, 1.56, 5, { toward: [0, -1], step: -sway * 0.7 }); party(1.12, 1.58, 2, { toward: [-1, -0.6], step: sway * 0.7 });
  };
  if (st.busy || early) { line(); return; }
  only(true, () => {
    velvet(m, [0.9, 1.44, 1.15, 1.44, 1.4, 1.44]); bouncer(m, 0.835, 1.36, [-0.2, 1]);
    [0.95, 1.05, 1.16, 1.28].forEach((x, k) => party(x, 1.32 + 0.015 * (k % 2), k, { toward: [-1, 0.5] })); party(0.63, 1.27, 7, { toward: [0, -1], step: sway * 0.6 });
    auto(m, 1.15, lane, 3, '#f7c325', { taxi: true });
  });
  only(false, () => {
    // By day: bottles going in, and one person hosing down the night before.
    van(m, 0.62, lane, 3, '#e9e3d2', '#2f8f6b');
    for (const [x, y, n] of [[0.87, 1.62, 3], [0.97, 1.6, 2], [0.82, 1.24, 2]]) crateStack(m, x, y, n);
    act(m, 0.72, 1.45, 4, { shirt: '#4f7f6b', legs: '#3a4a5e', toward: [0, -1], arms: [84, 80], step: sway * 0.7, lean: -0.05 }, (p, at) => {
      const g = ctx(p), s = at.H * 0.15, [X, Y] = at.near;
      g.fillStyle = p.col('#c8443a'); g.fillRect(X - s * 1.1, Y - s, s * 2.2, s * 1.5);
      for (let k = 0; k < 3; k++) dot(p, X + (k - 1) * s * 0.65, Y - s * 1.15, s * 0.26, p.col('#3f7a4a'));
    });
    m.add(1.12, 1.452, 0, 1.68, 1.566, 0.22, (p) => {
      const X = 1.6, Y = 1.505, back: number[] = [];
      for (let k = 0; k <= 24; k++) { const t = k / 24; back.push(X + 0.04 + 0.1 * t + 0.02 * Math.sin(t * 7), Y - 0.34 * t, 0.006); }
      p.strokePoly(back, p.col('#2f9e57'), Math.max(1, p.B * 0.011), false);
      const at = actor(p, X, Y, 0, 9, { shirt: '#9aa3ad', legs: '#4a5a78', hat: '#3f6fb0', toward: [-1, 0.1], arms: [56, 44], lean: 0.09 }), g = ctx(p), end: [number, number] = [p.X(1.22, 1.5), p.Y(1.22, 1.5, 0.005)];
      stroke(p, [...at.near, at.near[0] + at.f * at.H * 0.14, at.near[1] + at.H * 0.01], p.col('#e0b23c'), at.H * 0.07);
      const sx = at.near[0] + at.f * at.H * 0.16, sy = at.near[1];
      g.lineCap = 'round';
      for (const [d, a, w] of [[0, 0.75, 0.015], [1, 0.45, 0.008], [-1, 0.45, 0.008]]) {
        g.strokeStyle = `rgba(222,243,251,${a})`; g.lineWidth = Math.max(0.8, p.B * w); g.beginPath(); g.moveTo(sx, sy);
        g.quadraticCurveTo((sx + end[0]) / 2, Math.min(sy, end[1]) - 0.045 * p.B + d * 0.012 * p.B, end[0] + d * 0.045 * p.B, end[1] + d * 0.014 * p.B); g.stroke();
      }
      g.lineCap = 'butt';
      for (let k = 0; k < 9; k++) dot(p, end[0] + (hash01(k, beat, 3) - 0.5) * 0.16 * p.B, end[1] - hash01(k, beat, 5) * 0.045 * p.B + 0.01 * p.B, p.B * 0.0055, 'rgba(236,249,254,0.95)');
    });
  });
}
// Plastic crates of bottles, `n` high.
function crateStack(m: DistrictModel, x: number, y: number, n: number): void {
  m.add(x, y, 0, x + 0.08, y + 0.065, n * 0.046 + 0.014, (p) => {
    for (let k = 0; k < n; k++) p.box(x, y, k * 0.046, 0.08, 0.065, 0.043, ['#c8443a', '#2f74b8', '#e0a92e'][(k + Math.round(x * 20)) % 3], { top: '#5a4436' });
    for (let k = 0; k < 6; k++) p.disc(x + 0.015 + (k % 3) * 0.025, y + (k > 2 ? 0.046 : 0.018), n * 0.046 + 0.006, 0.009, p.col(k % 2 ? '#3f7a4a' : '#7a4a2a'));
  });
}

function nightclub(m: DistrictModel, v: number, st: Stage, showing: Showing): void {
  const now = still(st, showing), face = 1.15, bay = 1.64 / 7, hot = st.event ? '#ffe2b0' : undefined;
  lot(m, '#6d7079', (p) => {
    const on = staffLit(p) && !st.closed, joint = p.col('#a19c95'), lw = Math.max(0.5, p.B * 0.006);
    p.flat(0.03, 0.03, 0.0035, 1.94, 1.56, p.col('#b5b0a9')); p.flat(0.03, 1.57, 0.004, 1.94, 0.03, p.col('#d8d3c8'));
    for (let k = 1; k < 8; k++) p.line(0.03 + k * 0.2425, 1.15, 0.0042, 0.03 + k * 0.2425, 1.57, 0.0042, joint, lw);
    p.line(0.03, 1.36, 0.0042, 1.97, 1.36, 0.0042, joint, lw);
    for (let k = 0; k < 6; k++) p.flat(0.12 + k * 0.33, 1.925, 0.0045, 0.17, 0.016, p.col('#e6c24a'));
    // By day the sidewalk is wet where it's been hosed.
    if (st.open && now.scene === 0 && !p.night) {
      p.disc(1.22, 1.46, 0.0045, 0.17, p.rgba('#7f93a4', 0.55)); p.disc(1.02, 1.42, 0.0045, 0.12, p.rgba('#7f93a4', 0.4)); p.disc(1.19, 1.45, 0.0047, 0.09, p.rgba('#c9dde8', 0.55));
    }
    if (!on) return;
    // At night the street takes every color in the windows, and gives it back.
    if (v) {
      const { x, y, w, d } = BOX;
      for (let k = 0; k < 4; k++) {
        const hex = hot ?? pulse(k, now), a = x + (k + 0.5) * w / 4, b = y + (k + 0.5) * d / 4;
        pour(p, a, y + d + 0.1, 0.52, hex, 0.6); pour(p, x + w + 0.08, b, 0.42, hex, 0.55); pour(p, a, y, 0.3, hex, 0.5); pour(p, x, b, 0.3, hex, 0.5);
      }
      for (let b = 0; b < 6; b++) for (const s of ['s', 'e'] as const) mirrored(p, s, ...span(s, x, y, w, d), 0.15 + b * 0.118, 0.175 + b * 0.118, hot ?? PULSE[(b * 3 + now.frame) & 3], 0.34);
      if (!st.event) onLot(p, () => motes(p, 0.82, 0.65, 0, 0.78, 1.5, 110, now.turn, 0.55));
    } else {
      for (let k = 0; k < 7; k++) {
        const u = 0.08 + (k + 0.5) * bay, hex = hot ?? (k === 2 ? '#ff4fb4' : pulse(k, now));
        pour(p, u, face + 0.13, 0.36, hex, 0.62); mirrored(p, 's', face, u - 0.075, u + 0.075, 0.05, 0.5, hex, 0.42);
      }
      for (let k = 0; k < 4; k++) {
        const u = 0.1 + (k + 0.5) * 0.2625, hex = hot ?? pulse(k + 7, now);
        pour(p, 1.83, u, 0.34, hex, 0.6); pour(p, 0.05, u, 0.2, hex, 0.5); mirrored(p, 'e', 1.72, u - 0.07, u + 0.07, 0.05, 0.5, hex, 0.4);
      }
    }
  });
  if (v) blackBox(m, st, now); else warehouse(m, st, now);
  if (st.closed) {
    for (const [x, y, s] of [[1.5, 1.5, 0.05], [1.594, 1.53, 0.042], [1.408, 1.53, 0.04]]) m.add(x - s, y - s, 0, x + s, y + s, s * 2, (p) => {
      p.blob(x, y, s * 0.8, s, '#2c2e36'); p.line(x, y, s * 1.3, x + 0.008, y, s * 1.95, p.col('#2c2e36'), Math.max(1, p.B * 0.016));
    });
    m.add(1.66, 1.45, 0, 1.76, 1.55, 0.17, (p) => p.cylinder(1.71, 1.5, 0, 0.16, 0.042, '#6d747d', true));
    return;
  }
  // People out front take the color of the window behind them, but the retirees' cardigans keep their own.
  const elders = now.scene === 1, tintAt = (a: number, b: number) => {
    if (hot) return '#fff0d8';
    const k = v ? clamp(Math.floor((a - BOX.x) / BOX.w * 4), 0, 3) : clamp(Math.floor((a - 0.08) / bay), 0, 6), door = !v && Math.abs(a - 0.665) < 0.1 && b < 1.4;
    return paler(door ? '#ff4fb4' : pulse(k, now), b > 1.6 || (elders && a < 1.5) ? 0.8 : 0.45);
  };
  lightUp(m, (a, b) => clamp(0.98 - (b - face) * 0.85, elders ? 0.74 : 0.4, elders && a < 1.5 ? 1 : 0.92), () => curbside(m, st, now), tintAt);
}

export const NIGHTCLUB = defineDistrict({
  key: 'nightclub', name: 'Nightclub', family: 'commerce', size: 2, height: 1.25, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['By day, crates going in; by night, the lights', 'A line behind the rope, taxis at the curb', 'Shutters down, trash out', 'Closing time, shoes in hand'],
  front: 'The door, the line and the curb face +y.',
  lit: 'staff',
  build: nightclub,
});
