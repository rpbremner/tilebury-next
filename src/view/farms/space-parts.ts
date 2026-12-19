/* Space Center pieces: a rocket (on the pad, or in flight with its exhaust), a red-and-white
   lattice gantry with swing arms and a hammerhead crane, the launch mount, a domed concrete
   blockhouse, spherical fuel tanks on legs, floodlight masts and their beams, a tracking dish, a
   chain-link fence with a boom barrier and a guard booth at its gate, and the crawler that rolls a
   new rocket out. Most add parts to a FarmModel in the building's local coordinates, as
   farm-parts.ts does; the rocket, its exhaust, the crawler and the beams also paint straight onto
   a painter, for the props. */
import { FACE_LEFT, FACE_RIGHT, FACE_TOP } from '../sprites.js';
import type { ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';
import { allSides, ctx, span, type Side } from './outcome-parts.ts';

export const WHITE = '#f3f2ee', BAND = '#2f66c8', RING = '#2a2e34', RED = '#d23c2e', YELLOW = '#e8c547';
export const STEEL = '#8b929a', CONCRETE = '#d4cfc4';
const GANTRY_RED = '#cc3a2e', GANTRY_WHITE = '#f1ede6', SHAFT = '#737a82', DARK = '#4a5058';

interface Piece { key: number; draw(): void }

function depth(p: Painter, x: number, y: number): number { return p.A(x, y) + p.Bv(x, y); }

// A surface color: bright under floodlights (or its own flame) at night when lit, else as the
// town colors it.
export function tone(p: Painter, hex: string, f: number, lit: boolean): string {
  return lit && p.night ? p.lit(hex, f * 0.9) : p.col(hex, f);
}

function shade(p: Painter, hex: string, lit: boolean, rx: number, sx: number): CanvasGradient {
  const grad = ctx(p).createLinearGradient(sx - rx, 0, sx + rx, 0);
  grad.addColorStop(0, tone(p, hex, 0.9, lit));
  grad.addColorStop(0.35, tone(p, hex, 1.05, lit));
  grad.addColorStop(1, tone(p, hex, 0.62, lit));
  return grad;
}

// A vertical cylinder, as SpritePainter.cylinder draws one, that can be lit.
export function cyl(p: Painter, cx: number, cy: number, z0: number, z1: number, r: number, hex: string, lit: boolean, cap = false): void {
  const g = ctx(p), sx = p.X(cx, cy), yb = p.Y(cx, cy, z0), yt = p.Y(cx, cy, z1), rx = r * p.S, ry = rx / 2;
  g.beginPath();
  g.moveTo(sx - rx, yt);
  g.lineTo(sx - rx, yb);
  g.ellipse(sx, yb, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(sx + rx, yt);
  g.ellipse(sx, yt, rx, ry, 0, 0, Math.PI, true);
  g.closePath();
  g.fillStyle = shade(p, hex, lit, rx, sx);
  g.fill();
  if (cap) {
    g.beginPath();
    g.ellipse(sx, yt, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = tone(p, hex, FACE_TOP, lit);
    g.fill();
  }
}

// A painted band round a cylinder: only its front, between the two front arcs.
function band(p: Painter, cx: number, cy: number, z0: number, z1: number, r: number, hex: string, lit: boolean): void {
  const g = ctx(p), sx = p.X(cx, cy), yb = p.Y(cx, cy, z0), yt = p.Y(cx, cy, z1), rx = r * p.S, ry = rx / 2;
  g.beginPath();
  g.moveTo(sx - rx, yt);
  g.lineTo(sx - rx, yb);
  g.ellipse(sx, yb, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(sx + rx, yt);
  g.ellipse(sx, yt, rx, ry, 0, 0, Math.PI, false);
  g.closePath();
  g.fillStyle = shade(p, hex, lit, rx, sx);
  g.fill();
}

// A cone standing on its base at z0, its point at z1.
export function cone(p: Painter, cx: number, cy: number, z0: number, z1: number, r: number, hex: string, lit: boolean): void {
  const g = ctx(p), sx = p.X(cx, cy), yb = p.Y(cx, cy, z0), ya = p.Y(cx, cy, z1), rx = r * p.S, ry = rx / 2;
  g.beginPath();
  g.moveTo(sx, ya);
  g.lineTo(sx - rx, yb);
  g.ellipse(sx, yb, rx, ry, 0, Math.PI, 0, true);
  g.closePath();
  g.fillStyle = shade(p, hex, lit, rx, sx);
  g.fill();
}

// ---- The rocket ------------------------------------------------------------------------------

export interface Rocket { r: number; h: number; boosters: boolean }

// A rocket standing at (cx, cy) on z0: a white body with a blue band and dark rings, a second
// stage, a fairing with a red tip, red fins at its diagonals and, on the biggest, two strap-on
// boosters along y. It looks the same from every side.
export function drawRocket(p: Painter, cx: number, cy: number, z0: number, R: Rocket, lit: boolean): void {
  const { r, h } = R, c = depth(p, cx, cy), pieces: Piece[] = [];
  const fw = r * 0.95;
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a);
    const x0 = cx + ux * r * 0.8, y0 = cy + uy * r * 0.8, x1 = cx + ux * (r + fw), y1 = cy + uy * (r + fw);
    const key = depth(p, cx + ux * r, cy + uy * r), front = key > c;
    pieces.push({
      key,
      draw: () => p.poly([x0, y0, z0 + h * 0.2, x1, y1, z0 + h * 0.065, x1, y1, z0, x0, y0, z0], tone(p, RED, front ? 0.95 : 0.7, lit)),
    });
  }
  if (R.boosters) {
    const rb = r * 0.5, hb = h * 0.5;
    for (const s of [-1, 1]) {
      const bx = cx, by = cy + s * (r + rb * 0.95);
      pieces.push({
        key: depth(p, bx, by),
        draw: () => {
          cyl(p, bx, by, z0, z0 + hb, rb, WHITE, lit);
          band(p, bx, by, z0 + hb * 0.62, z0 + hb * 0.72, rb * 1.02, BAND, lit);
          cone(p, bx, by, z0 + hb, z0 + hb + rb * 2.6, rb, WHITE, lit);
        },
      });
    }
  }
  pieces.push({
    key: c,
    draw: () => {
      cyl(p, cx, cy, z0, z0 + h * 0.6, r, WHITE, lit, true);
      band(p, cx, cy, z0 + h * 0.03, z0 + h * 0.07, r * 1.01, RING, lit);
      band(p, cx, cy, z0 + h * 0.42, z0 + h * 0.51, r * 1.01, BAND, lit);
      cyl(p, cx, cy, z0 + h * 0.6, z0 + h * 0.635, r * 0.99, RING, lit);
      cyl(p, cx, cy, z0 + h * 0.635, z0 + h * 0.79, r * 0.93, WHITE, lit);
      cyl(p, cx, cy, z0 + h * 0.79, z0 + h * 0.86, r * 1.03, WHITE, lit);
      cone(p, cx, cy, z0 + h * 0.86, z0 + h, r * 1.03, WHITE, lit);
      cone(p, cx, cy, z0 + h * 0.955, z0 + h, r * 1.03 * 0.32, RED, lit);
      if (p.B * r >= 9) patch(p, cx, cy, z0 + h * 0.28, r, lit);
    },
  });
  pieces.sort((a, b) => a.key - b.key);
  for (const pc of pieces) pc.draw();
}

// The mission patch on the rocket's front, seen close up: a blue roundel with a white sheep.
function patch(p: Painter, cx: number, cy: number, z: number, r: number, lit: boolean): void {
  const g = ctx(p), sx = p.X(cx, cy) - r * p.S * 0.18, sy = p.Y(cx, cy, z) + r * p.S * 0.3, R = r * p.S * 0.42;
  g.beginPath(); g.arc(sx, sy, R, 0, Math.PI * 2); g.fillStyle = tone(p, BAND, 0.95, lit); g.fill();
  g.beginPath(); g.arc(sx, sy, R * 0.82, 0, Math.PI * 2); g.fillStyle = tone(p, '#1d3f80', 1, lit); g.fill();
  g.fillStyle = tone(p, WHITE, 1, lit);
  for (const [dx, dy, k] of [[-0.22, 0.02, 0.3], [0.05, -0.06, 0.34], [0.26, 0.03, 0.28], [-0.02, 0.12, 0.3]]) {
    g.beginPath(); g.arc(sx + dx * R, sy + dy * R, k * R, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = tone(p, RING, 1, lit);
  g.beginPath(); g.arc(sx + 0.5 * R, sy - 0.08 * R, 0.17 * R, 0, Math.PI * 2); g.fill();
}

// The exhaust under a rocket's base at (cx, cy, z): a white-hot core in a yellow and orange
// flame that fades to nothing `len` below. Light, so never darkened at night; frame flickers it.
export function drawPlume(p: Painter, cx: number, cy: number, z: number, len: number, w: number, frame: number): void {
  const g = ctx(p), sx = p.X(cx, cy), y0 = p.Y(cx, cy, z), W = w * p.S;
  const L = (p.Y(cx, cy, z - len) - y0) * (frame & 1 ? 0.9 : 1.04), y1 = y0 + L, k = frame & 1 ? 1.08 : 0.96;
  const grad = g.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, 'rgba(255,255,238,1)');
  grad.addColorStop(0.18, 'rgba(255,230,130,0.97)');
  grad.addColorStop(0.55, 'rgba(255,150,52,0.75)');
  grad.addColorStop(1, 'rgba(230,80,30,0)');
  g.beginPath();
  g.moveTo(sx - W * 0.42, y0);
  g.bezierCurveTo(sx - W * 1.05 * k, y0 + L * 0.28, sx - W * 0.6 * k, y0 + L * 0.74, sx, y1);
  g.bezierCurveTo(sx + W * 0.6 * k, y0 + L * 0.74, sx + W * 1.05 * k, y0 + L * 0.28, sx + W * 0.42, y0);
  g.closePath();
  g.fillStyle = grad;
  g.fill();
  const core = g.createLinearGradient(0, y0, 0, y0 + L * 0.45);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(1, 'rgba(255,246,205,0)');
  g.beginPath();
  g.moveTo(sx - W * 0.3, y0);
  g.quadraticCurveTo(sx - W * 0.38, y0 + L * 0.22, sx, y0 + L * 0.45);
  g.quadraticCurveTo(sx + W * 0.38, y0 + L * 0.22, sx + W * 0.3, y0);
  g.closePath();
  g.fillStyle = core;
  g.fill();
}

// ---- The gantry ------------------------------------------------------------------------------

export interface Gantry {
  x: number; y: number; w: number; h: number; segs: number;   // a square tower, in bands
  arms: readonly number[];   // heights of the swing arms
  armTo: number;             // x where the arms meet the rocket (the tower stands west of it)
  boomTo: number;            // x of the crane boom's tip, over the rocket
  cy: number;                // y of the rocket's axis: the arms and the boom run along x at it
}

// The top of the beacon on the gantry: x, y, z.
export function beaconAt(G: Gantry): [number, number, number] { return [G.x + G.w / 2, G.y + G.w / 2, G.h + 0.13]; }

function vline(p: Painter, a0: number, b0: number, z0: number, a1: number, b1: number, z1: number, color: string, width: number): void {
  const g = ctx(p);
  g.beginPath();
  g.moveTo(p.sx(a0, b0), p.sy(a0, b0, z0));
  g.lineTo(p.sx(a1, b1), p.sy(a1, b1, z1));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

// The lattice tower: a gray lift shaft inside an open frame painted in red and white bands, with
// cross bracing on every face, and work lights up it at night.
function drawTower(p: Painter, G: Gantry): void {
  const { x, y, w, h, segs } = G, r = p.vrect(x, y, w, w), z0 = 0.03, sh = (h - z0) / segs;
  const post = Math.max(1, p.B * 0.017), thin = Math.max(0.6, p.B * 0.008);
  p.box(x - 0.03, y - 0.03, 0, w + 0.06, w + 0.06, z0, CONCRETE);
  for (let i = 0; i < segs; i++) {
    const za = z0 + i * sh, zb = za + sh, back = p.col(i % 2 ? GANTRY_WHITE : GANTRY_RED, 0.55);
    vline(p, r.a0, r.b0, za, r.a0, r.b0, zb, back, thin);
    vline(p, r.a0, r.b0, zb, r.a1, r.b0, zb, back, thin);
    vline(p, r.a0, r.b0, zb, r.a0, r.b1, zb, back, thin);
  }
  const k = w * 0.3;
  p.box(x + k, y + k, z0, w - 2 * k, w - 2 * k, h - z0, SHAFT);
  for (let i = 0; i < segs; i++) {
    const za = z0 + i * sh, zb = za + sh, hex = i % 2 ? GANTRY_WHITE : GANTRY_RED;
    const cl = p.col(hex, FACE_LEFT), cr = p.col(hex, FACE_RIGHT);
    p.vquadL(r.b1, r.a0, r.a1, za, zb, p.rgba(hex, 0.38, FACE_LEFT));
    p.vquadR(r.a1, r.b0, r.b1, za, zb, p.rgba(hex, 0.38, FACE_RIGHT));
    vline(p, r.a0, r.b1, za, r.a1, r.b1, zb, cl, thin);
    vline(p, r.a1, r.b1, za, r.a0, r.b1, zb, cl, thin);
    vline(p, r.a1, r.b0, za, r.a1, r.b1, zb, cr, thin);
    vline(p, r.a1, r.b1, za, r.a1, r.b0, zb, cr, thin);
    vline(p, r.a0, r.b1, zb, r.a1, r.b1, zb, cl, thin);
    vline(p, r.a1, r.b0, zb, r.a1, r.b1, zb, cr, thin);
    vline(p, r.a0, r.b1, za, r.a0, r.b1, zb, cl, post);
    vline(p, r.a1, r.b1, za, r.a1, r.b1, zb, p.col(hex), post);
    vline(p, r.a1, r.b0, za, r.a1, r.b0, zb, cr, post);
  }
  p.box(x - 0.02, y - 0.02, h - 0.025, w + 0.04, w + 0.04, 0.025, '#6b7178');
  if (p.night && p.lights) {
    const g = ctx(p), rad = Math.max(0.8, p.B * 0.012);
    for (let i = 1; i < segs; i += 2) {
      const z = z0 + i * sh;
      for (const [a, b] of [[r.a1, r.b1], [r.a0, r.b1]] as const) {
        g.beginPath();
        g.arc(p.sx(a, b), p.sy(a, b, z), rad, 0, Math.PI * 2);
        g.fillStyle = p.lit('#fff1c4');
        g.fill();
      }
    }
  }
}

// The gantry: the tower, its swing arms (out to the rocket when it is ready, swung back against
// the tower once it has gone) and a hammerhead crane on top with a red beacon.
export function gantry(m: FarmModel, G: Gantry, ready: boolean, shadows: ShadowBox[]): void {
  const { x, y, w, h } = G;
  m.add(x - 0.03, y - 0.03, 0, x + w + 0.03, y + w + 0.03, h, (p) => drawTower(p, G));
  for (const za of G.arms) {
    const x1 = ready ? G.armTo : x + w + 0.06;
    m.add(x + w, G.cy - 0.035, za, x1, G.cy + 0.035, za + 0.05, (p) => {
      p.box(x + w, G.cy - 0.03, za, x1 - x - w, 0.06, 0.035, '#9aa1a8', { top: '#b9bfc5' });
      if (ready) p.box(x1 - 0.05, G.cy - 0.035, za - 0.005, 0.05, 0.07, 0.05, GANTRY_WHITE);
    });
  }
  const b0 = x - w * 0.55, b1 = G.boomTo, [bx, by, bz] = beaconAt(G);
  m.add(b0, y, h, Math.max(b1, x + w), y + w, h + 0.14, (p) => {
    p.box(x + w * 0.22, y + w * 0.22, h, w * 0.56, w * 0.56, 0.06, '#5d646c', { top: '#7d848c' });
    p.box(b0, G.cy - 0.025, h + 0.06, b1 - b0, 0.05, 0.035, GANTRY_RED);
    p.box(b0, G.cy - 0.04, h + 0.03, 0.09, 0.08, 0.06, DARK);
    p.line(b1 - 0.03, G.cy, h + 0.06, b1 - 0.03, G.cy, h - 0.12, p.col('#3b3f45'), Math.max(0.6, p.B * 0.006));
    p.line(bx, by, h + 0.06, bx, by, bz, p.col('#3b3f45'), Math.max(1, p.B * 0.01));
    p.disc(bx, by, bz, 0.02, p.night && p.lights ? p.lit('#b3261e') : p.col('#8a2a22'));
  });
  shadows.push([x, y, w, w, h * 0.85]);
}

// ---- On the pad ------------------------------------------------------------------------------

// The launch mount: a steel table over the flame trench, its edge striped yellow, with the
// trench's mouth on its east face and a dark flame hole on top.
export function launchMount(m: FarmModel, cx: number, cy: number, w: number, h: number, trenchW: number): void {
  const x = cx - w / 2, y = cy - w / 2;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, w), s = p.shadeOf(side);
    p.wall(side, plane, lo, hi, h - 0.022, h, p.col(YELLOW, s));
    if (side === 'e') p.wall(side, plane, cy - trenchW / 2, cy + trenchW / 2, 0, h * 0.72, p.col('#2b2927', s));
  };
  m.box(x, y, 0, w, w, h, STEEL, { faces: allSides(face), top: '#7b828a' });
  m.add(x, y, h, x + w, y + w, h, (p) => {
    p.disc(cx, cy, h + 0.001, w * 0.3, p.col('#33302d'));
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.disc(cx + dx * w * 0.36, cy + dy * w * 0.36, h + 0.002, w * 0.05, p.col(YELLOW));
  });
}

// The crawler that brings a new rocket out: tracks under a deck the size of the launch mount, so
// that it settles onto the mount where the rocket stands.
export function drawCrawler(p: Painter, cx: number, cy: number, w: number, h: number, R: Rocket): void {
  const x = cx - w / 2, y = cy - w / 2, tw = w * 0.3, th = h * 0.5;
  const treads: [number, number][] = [[x, y], [x + w - tw, y]];
  treads.sort((a, b) => depth(p, a[0] + tw / 2, cy) - depth(p, b[0] + tw / 2, cy));
  for (const [tx, ty] of treads) p.box(tx, ty, 0, tw, w, th, '#34383e', { top: '#2a2d31' });
  const face = (q: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, w);
    q.wall(side, plane, lo, hi, h - 0.022, h, q.col(YELLOW, q.shadeOf(side)));
  };
  p.box(x, y, th, w, w, h - th, STEEL, { faces: allSides(face), top: '#7b828a' });
  drawRocket(p, cx, cy, h, R, p.night && p.lights);
}

// A domed concrete blockhouse, the control room: a low ring wall with slit windows, a dome with
// a periscope and an aerial, and an entrance on its south side with a steel door and a lamp.
export function blockhouse(m: FarmModel, cx: number, cy: number, r: number, shadows: ShadowBox[]): void {
  const zw = 0.07, dz = r * 1.155;
  m.add(cx - r, cy - r, 0, cx + r, cy + r * 0.6, zw + dz, (p) => {
    p.cylinder(cx, cy, 0, zw, r, '#c4bfb4', false);
    const c = depth(p, cx, cy), on = p.night && p.lights;
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + 0.2, wx = cx + Math.cos(a) * r * 1.01, wy = cy + Math.sin(a) * r * 1.01;
      if (depth(p, wx, wy) < c + r * 0.3) continue;
      p.line(wx, wy, zw * 0.55, cx + Math.cos(a + 0.22) * r * 1.01, cy + Math.sin(a + 0.22) * r * 1.01, zw * 0.55,
        on ? p.lit('#ffd98a') : p.col('#3d4248'), Math.max(1, p.B * 0.018));
    }
    p.dome(cx, cy, zw, r, '#dad5ca');
    const top = zw + dz, lw = Math.max(1, p.B * 0.01);
    p.line(cx - r * 0.25, cy + r * 0.1, top - 0.03, cx - r * 0.25, cy + r * 0.1, top + 0.07, p.col('#5d636b'), lw * 1.6);
    p.line(cx + r * 0.3, cy - r * 0.2, top - 0.06, cx + r * 0.3, cy - r * 0.2, top + 0.3, p.col('#5d636b'), lw);
    p.disc(cx + r * 0.3, cy - r * 0.2, top + 0.3, 0.012, on ? p.lit('#ff5a4a') : p.col('#9a3a32'));
  });
  const vw = Math.max(0.16, r * 0.7), vx = cx - vw / 2, vy = cy + r * 0.6, vd = r * 0.55, vh = 0.17;
  const face = (p: Painter, side: Side) => {
    if (side !== 's') return;
    const s = p.shadeOf(side), mid = cx, on = p.night && p.lights;
    p.wall(side, vy + vd, mid - 0.035, mid + 0.035, 0, 0.12, p.col('#59616a', s));
    p.wall(side, vy + vd, mid + 0.05, mid + vw / 2 - 0.015, 0.07, 0.12, on ? p.lit('#ffd98a') : p.col('#7d9fb8', s * 0.8));
    p.disc(mid, vy + vd + 0.012, 0.145, 0.012, on ? p.lit('#fff1c2') : p.col('#d9d6cc'));
    if (on) p.disc(mid, vy + vd + 0.12, 0.004, 0.13, 'rgba(255,214,140,0.2)');
  };
  m.box(vx, vy, 0, vw, vd, vh, '#cdc8bd', { faces: allSides(face), top: '#bab5aa' });
  shadows.push([cx - r * 0.75, cy - r * 0.75, r * 1.5, r * 1.5, zw + dz * 0.75], [vx, vy, vw, vd, vh]);
}

// A spherical fuel tank on four legs, with a seam round its middle.
export function sphereTank(m: FarmModel, cx: number, cy: number, r: number, legH: number, shadows: ShadowBox[]): void {
  const zc = legH + r * 1.155;
  m.add(cx - r, cy - r, 0, cx + r, cy + r, zc + r * 1.155, (p) => {
    const lw = Math.max(1, p.B * 0.013), c = p.col('#6f767e'), k = r * 0.62;
    for (const [dx, dy] of [[-k, -k], [k, -k], [k, k], [-k, k]]) p.line(cx + dx, cy + dy, 0, cx + dx * 0.85, cy + dy * 0.85, zc, c, lw);
    p.blob(cx, cy, zc, r, '#efefeb');
    const g = ctx(p), sx = p.X(cx, cy), sy = p.Y(cx, cy, zc), R = r * p.S;
    g.beginPath();
    g.ellipse(sx, sy, R, R / 2, 0, 0, Math.PI);
    g.strokeStyle = p.rgba('#8d949b', 0.8);
    g.lineWidth = Math.max(0.6, p.B * 0.008);
    g.stroke();
  });
  shadows.push([cx - r * 0.75, cy - r * 0.75, r * 1.5, r * 1.5, zc + r * 0.6]);
}

// A floodlight mast with a bank of lamps turned toward the pad; the lamps glow at night.
export function floodMast(m: FarmModel, x: number, y: number, H: number, aimX: number, aimY: number): void {
  m.add(x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, H + 0.08, (p) => {
    const on = p.night && p.lights, ux = aimX - x, uy = aimY - y, len = Math.hypot(ux, uy) || 1;
    p.line(x, y, 0, x, y, H, p.col('#59606a'), Math.max(1, p.B * 0.014));
    p.box(x - 0.045, y - 0.045, H - 0.01, 0.09, 0.09, 0.06, DARK);
    p.disc(x + ux / len * 0.05, y + uy / len * 0.05, H + 0.025, 0.042, on ? p.lit('#fffbe6') : p.col('#cfd3d6'));
  });
}

// The floodlights' beams at night, from each lamp toward the rocket's middle, fading past it.
// Lamps and target are in the painter's coordinates.
export function drawBeams(p: Painter, lamps: readonly (readonly [number, number, number])[], tx: number, ty: number, z0: number, z1: number): void {
  if (!(p.night && p.lights)) return;
  const g = ctx(p), bx = p.X(tx, ty), by = p.Y(tx, ty, (z0 + z1) / 2), spread = Math.abs(p.Y(tx, ty, z1) - p.Y(tx, ty, z0)) * 0.5 + p.B * 0.05;
  for (const [lx, ly, lh] of lamps) {
    const ax = p.X(lx, ly), ay = p.Y(lx, ly, lh + 0.025), dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, ex = ax + dx * 1.3, ey = ay + dy * 1.3, s0 = p.B * 0.025, s1 = spread * 1.3;
    const grad = g.createLinearGradient(ax, ay, ex, ey);
    grad.addColorStop(0, 'rgba(255,247,222,0.5)');
    grad.addColorStop(0.7, 'rgba(255,247,222,0.14)');
    grad.addColorStop(1, 'rgba(255,247,222,0)');
    g.beginPath();
    g.moveTo(ax + nx * s0, ay + ny * s0);
    g.lineTo(ex + nx * s1, ey + ny * s1);
    g.lineTo(ex - nx * s1, ey - ny * s1);
    g.lineTo(ax - nx * s0, ay - ny * s0);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
  }
}

// A tracking dish on a pedestal, tilted up toward the sky.
export function trackingDish(m: FarmModel, cx: number, cy: number, R: number, shadows: ShadowBox[]): void {
  const ph = 0.13;
  m.add(cx - R, cy - R, 0, cx + R, cy + R, ph + R * 1.5, (p) => {
    p.box(cx - 0.07, cy - 0.07, 0, 0.14, 0.14, ph, '#c9ccd0');
    p.line(cx, cy, ph, cx, cy, ph + R * 0.6, p.col('#7d848c'), Math.max(1, p.B * 0.02));
    const g = ctx(p), sx = p.X(cx, cy), sy = p.Y(cx, cy, ph + R * 0.8), rx = R * p.S, ry = rx * 0.72;
    g.save();
    g.translate(sx, sy);
    g.rotate(-0.5);
    const grad = g.createLinearGradient(-rx, 0, rx, 0);
    grad.addColorStop(0, p.col('#f4f4f1', 1.02));
    grad.addColorStop(1, p.col('#f4f4f1', 0.7));
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = grad; g.fill();
    g.beginPath(); g.ellipse(rx * 0.05, -ry * 0.06, rx * 0.8, ry * 0.74, 0, 0, Math.PI * 2); g.fillStyle = p.col('#d6d9dc'); g.fill();
    g.strokeStyle = p.col('#6f767e');
    g.lineWidth = Math.max(0.7, p.B * 0.008);
    g.beginPath();
    for (const a of [0.5, 2.2, 4.1]) { g.moveTo(Math.cos(a) * rx * 0.78, Math.sin(a) * ry * 0.72); g.lineTo(0, -ry * 0.95); }
    g.stroke();
    g.beginPath(); g.arc(0, -ry * 0.95, Math.max(1, rx * 0.1), 0, Math.PI * 2); g.fillStyle = p.col('#5d636b'); g.fill();
    g.restore();
  });
  shadows.push([cx - R * 0.6, cy - R * 0.6, R * 1.2, R * 1.2, ph + R]);
}

// ---- The fence -------------------------------------------------------------------------------

// A chain-link fence round the plot with a gap for the gate in the middle of the south side, a
// striped boom barrier raised beside it and a guard booth just inside, its window lit at night.
export function chainFence(m: FarmModel, size: number, inset: number, gateW: number, shadows: ShadowBox[]): void {
  const x0 = inset, y0 = inset, x1 = size - inset, y1 = size - inset, gx = size / 2, h = 0.13;
  const runs: [number, number, number, number][] = [
    [x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, gx + gateW / 2, y1], [gx - gateW / 2, y1, x0, y1], [x0, y1, x0, y0],
  ];
  for (const [ax, ay, bx, by] of runs) {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.32));
    for (let k = 0; k < n; k++) {
      const sx = ax + (bx - ax) * k / n, sy = ay + (by - ay) * k / n, ex = ax + (bx - ax) * (k + 1) / n, ey = ay + (by - ay) * (k + 1) / n;
      const last = k === n - 1;
      m.add(Math.min(sx, ex) - 0.012, Math.min(sy, ey) - 0.012, 0, Math.max(sx, ex) + 0.012, Math.max(sy, ey) + 0.012, h + 0.02, (p) => {
        p.poly([sx, sy, 0, ex, ey, 0, ex, ey, h, sx, sy, h], p.rgba('#cfd6dc', p.night ? 0.12 : 0.3));
        const lw = Math.max(1, p.B * 0.009), post = p.col('#7b838b');
        p.line(sx, sy, h, ex, ey, h, p.col('#9aa2aa'), lw);
        p.line(sx, sy, 0, sx, sy, h + 0.015, post, lw * 1.2);
        if (last) p.line(ex, ey, 0, ex, ey, h + 0.015, post, lw * 1.2);
      });
    }
  }
  // The gate: tall posts either side, and the barrier pivoting up from the west post.
  for (const s of [-1, 1]) m.box(gx + s * gateW / 2 - 0.02, y1 - 0.02, 0, 0.04, 0.04, 0.2, '#d6d2c8');
  const px = gx - gateW / 2, len = gateW * 0.95;
  m.add(px - 0.03, y1 - 0.03, 0, px + 0.06, y1 + 0.03, 0.16 + len, (p) => {
    p.box(px - 0.03, y1 - 0.03, 0, 0.06, 0.06, 0.1, '#e8c547');
    const lw = Math.max(1, p.B * 0.016);
    for (let k = 0; k < 4; k++) {
      const t0 = k / 4, t1 = (k + 1) / 4;
      p.line(px + 0.05 * t0, y1, 0.1 + len * t0, px + 0.05 * t1, y1, 0.1 + len * t1, p.col(k % 2 ? '#f4f1ea' : RED), lw);
    }
  });
  const bw = 0.13, bxx = gx + gateW / 2 + 0.05, byy = y1 - 0.2;
  const booth = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, bxx, byy, bw, bw);
    p.wall(side, plane, lo + 0.02, hi - 0.02, 0.07, 0.12, p.night && p.lights ? p.lit('#ffe3a0') : p.col('#7d9fb8', p.shadeOf(side)));
  };
  m.box(bxx, byy, 0, bw, bw, 0.15, '#eeeae2', { faces: allSides(booth) });
  m.add(bxx - 0.015, byy - 0.015, 0.15, bxx + bw + 0.015, byy + bw + 0.015, 0.17, (p) => p.box(bxx - 0.015, byy - 0.015, 0.15, bw + 0.03, bw + 0.03, 0.02, RED));
  shadows.push([bxx, byy, bw, bw, 0.17]);
}
