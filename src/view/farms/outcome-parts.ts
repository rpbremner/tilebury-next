/* Pieces shared by what a sheep farm's trading turns it into (the Wool Mill and the Petting Farm):
   a ground with paving or paths and the shadows of what stands on it, wool bales at any height,
   a flatbed truck and a car, a low white fence with string lights, a gate arch with a painted
   board, a gift shack and a picnic table. Each adds parts to a FarmModel in the building's local
   coordinates, as farm-parts.ts does. */
import { convexHull, hash01, hashInt } from '../../core/util.js';
import { gateKeepOut, runPiece, type ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';

// The view-space shadow offset per unit of height in sprites.js (not exported there).
const SHADOW_DX = 0.3, SHADOW_DY = -0.45;
export type Side = 'n' | 'e' | 's' | 'w';
type Face = (p: Painter, side: Side) => void;

const WHITE = '#f4f1ea', WOOD = '#a0784f';
const WINDOW_LIGHTS = ['#ffd77a', '#ffe7a3', '#ffc65c', '#fff0c2'];
const SALT: Readonly<Record<Side, number>> = { n: 5, e: 23, s: 11, w: 17 };
// String-light bulb colors, in order along a string.
const BULBS = ['#ff6b5e', '#ffd84a', '#62d0ff', '#8be06b', '#ff9ad5'];

export function ctx(p: Painter): CanvasRenderingContext2D { return p.g as CanvasRenderingContext2D; }
export function allSides(f: Face): Record<Side, Face> { return { n: f, e: f, s: f, w: f }; }

// Plane and extent of one side of a box: [plane, lo, hi] (see sideSpan in sprites.js).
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

// The fill of one window pane, by day or at night, lit for a seeded share of windows when the
// building is staffed (as SpritePainter.windows lights them). `i` numbers the window on its side.
export function pane(p: Painter, side: Side, i: number, share: number, glass = '#7d9fb8'): string {
  const h = hash01(i * 13 + SALT[side], 3, p.seed);
  if (p.night) return p.lights && h < share ? WINDOW_LIGHTS[hashInt(i + SALT[side], 1, p.seed) & 3] : p.col(glass, 0.5);
  return p.col(glass, p.shadeOf(side) * (0.92 + h * 0.2));
}

// ---- Ground ------------------------------------------------------------------------

// The plot's ground: a base color, whatever `detail` paints on it (paving, paths, beds), then the
// shadows of what stands on it by day, clipped to the plot so they don't double the town's own
// shadows outside it. It goes under every other part.
export function ground(m: FarmModel, size: number, inset: number, base: string, detail: (p: Painter) => void, shadows: ShadowBox[]): void {
  const i = inset, w = size - 2 * i;
  m.add(i, i, -0.01, size - i, size - i, 0, (p) => {
    p.flat(i, i, 0.003, w, w, p.col(base));
    detail(p);
    if (p.night) return;
    const g = ctx(p);
    g.save();
    g.beginPath();
    g.moveTo(p.X(i, i), p.Y(i, i, 0));
    g.lineTo(p.X(size - i, i), p.Y(size - i, i, 0));
    g.lineTo(p.X(size - i, size - i), p.Y(size - i, size - i, 0));
    g.lineTo(p.X(i, size - i), p.Y(i, size - i, 0));
    g.closePath();
    g.clip();
    for (const [x, y, bw, bd, h] of shadows) boxShadow(p, x, y, bw, bd, h);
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
  const pts: number[] = [];
  for (const [a, b] of hull) pts.push(a, b, 0.006);
  p.vpoly(pts, 'rgba(22,34,48,0.2)');
}

// A warm pool of light on the ground at night, where a lamp or an open door shines.
export function lightPool(p: Painter, x: number, y: number, r: number, a = 0.18): void {
  if (p.night && p.lights) p.disc(x, y, 0.0045, r, `rgba(255,214,140,${a})`);
}

// ---- Wool ---------------------------------------------------------------------------

// Wool bales in sacking, as woolStack in farm-parts.ts draws them but from any height (on a dock,
// a pallet or a truck bed): `cols` along x by `rows` along y, `layers` high, the top layer one
// bale shorter so the stack steps down.
export function bales(m: FarmModel, x: number, y: number, z: number, cols: number, rows: number, layers: number): void {
  const S = 0.1, H = 0.09, gap = 0.008;
  for (let l = 0; l < layers; l++) {
    const n = l > 0 && l === layers - 1 && cols > 1 ? cols - 1 : cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < n; c++) {
        const bx = x + c * (S + gap), by = y + r * (S + gap), bz = z + l * H;
        const tone = 0.95 + hash01(c + l * 7, r + 3, Math.round(x * 100 + y * 31)) * 0.08;
        const mark = (p: Painter, side: Side) => {
          const [plane, lo] = span(side, bx, by, S, S);
          p.wall(side, plane, lo + 0.03, lo + 0.07, bz + 0.035, bz + 0.055, p.col('#7d6a52', p.shadeOf(side)));
        };
        m.box(bx, by, bz, S, S, H, tone > 1 ? '#ece5d2' : '#e5dcc6', { faces: allSides(mark), top: '#efe8d6' });
      }
    }
  }
}

// A wooden pallet under a stack of bales.
export function pallet(m: FarmModel, x: number, y: number, w: number, d: number): void {
  m.box(x - 0.01, y - 0.01, 0, w + 0.02, d + 0.02, 0.025, '#b38b5d', { top: '#c29a69' });
}

// ---- Vehicles -------------------------------------------------------------------------

// A flatbed truck parked lengthwise along x or y, its cab at the high end (+x or +y) when `cabHi`,
// with `layers` of wool bales on its bed.
export function truck(m: FarmModel, x: number, y: number, alongX: boolean, cabHi: boolean, cab: string, layers: number, shadows: ShadowBox[]): void {
  const L = 0.56, W = 0.22, CL = 0.15, bedL = L - CL - 0.012;
  const at = (u0: number, u1: number): [number, number, number, number] => {
    const lo = cabHi ? u0 : L - u1, hi = cabHi ? u1 : L - u0;
    return alongX ? [x + lo, y, hi - lo, W] : [x, y + lo, W, hi - lo];
  };
  const [bx, by, bw, bd] = at(0, bedL), [cx, cy, cw, cd] = at(L - CL, L);
  const wheels = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, bx, by, bw, bd);
    if (hi - lo < 0.2) return;
    for (const u of [lo + 0.08, hi - 0.08]) p.wall(side, plane, u - 0.035, u + 0.035, 0, 0.04, p.col('#26292d'));
  };
  m.box(bx, by, 0.035, bw, bd, 0.04, '#5a5e64', { faces: allSides(wheels), top: '#9c7a55' });
  const front: Side = alongX ? (cabHi ? 'e' : 'w') : (cabHi ? 's' : 'n');
  const cabFace = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, cx, cy, cw, cd), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0.03, 0.05, p.col('#2f3237', shade));
    const glass = p.night ? p.col('#3a4654') : p.col('#7fa6c0', shade * 1.05);
    if (side === front) p.wall(side, plane, lo + 0.025, hi - 0.025, 0.12, 0.185, glass);
    else if (hi - lo < 0.2) p.wall(side, plane, lo + 0.02, hi - 0.05, 0.12, 0.18, glass);
    if (side === front && p.night && p.lights) {
      for (const u of [lo + 0.03, hi - 0.03]) p.wall(side, plane, u - 0.015, u + 0.015, 0.06, 0.08, p.lit('#fff3c4'));
    }
  };
  m.box(cx, cy, 0.03, cw, cd, 0.175, cab, { faces: allSides(cabFace) });
  if (layers > 0) {
    const cols = 3, rows = 2, S = 0.108;
    const ox = alongX ? bx + (bw - cols * S) / 2 : bx + (bw - rows * S) / 2;
    const oy = alongX ? by + (bd - rows * S) / 2 : by + (bd - cols * S) / 2;
    bales(m, ox, oy, 0.075, alongX ? cols : rows, alongX ? rows : cols, layers);
  }
  shadows.push([Math.min(bx, cx), Math.min(by, cy), alongX ? L : W, alongX ? W : L, 0.2]);
}

// A small parked car, lengthwise along x or y.
export function car(m: FarmModel, cx: number, cy: number, alongX: boolean, body: string): void {
  const L = 0.3, W = 0.15, w = alongX ? L : W, d = alongX ? W : L, x = cx - w / 2, y = cy - d / 2;
  m.add(x, y, 0, x + w, y + d, 0.15, (p) => {
    p.box(x, y, 0.025, w, d, 0.06, body);
    const kw = alongX ? 0.15 : w - 0.03, kd = alongX ? d - 0.03 : 0.15;
    p.box(cx - kw / 2, cy - kd / 2, 0.085, kw, kd, 0.045, '#33414f', { top: body });
  });
}

// ---- Fences and gates ------------------------------------------------------------------

// A bulb of a string light at local (x, y, z): colored glass by day, glowing at night when the
// building is staffed. At least a pixel or so across at any zoom, so a string reads from afar.
function bulb(p: Painter, x: number, y: number, z: number, k: number): void {
  const g = ctx(p), sx = p.X(x, y), sy = p.Y(x, y, z), r = Math.max(0.011 * p.S, 0.85);
  const hex = BULBS[k % BULBS.length];
  if (p.night && p.lights) {
    g.fillStyle = 'rgba(255,222,160,0.3)';
    g.beginPath(); g.arc(sx, sy, r * 2.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = p.lit(hex, 1.1);
  } else {
    g.fillStyle = p.night ? p.col('#6d6a63') : p.col(hex, 0.92);
  }
  g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill();
}

export interface WhiteFenceOpts {
  x0: number; y0: number; x1: number; y1: number;
  gate?: { side: Side; at: number; width: number };   // gap centered at `at` along the side
  lights?: boolean;                                    // string lights between taller poles
}

// A low white picket fence round a rectangle, in short parts so that animals and buildings sort
// against it, with a gap for a gate. With lights, a string of colored bulbs sags between taller
// poles along it.
export function whiteFence(m: FarmModel, o: WhiteFenceOpts): void {
  const sides: [Side, number, number, number, number][] = [
    ['n', o.x0, o.y0, o.x1, o.y0], ['e', o.x1, o.y0, o.x1, o.y1],
    ['s', o.x1, o.y1, o.x0, o.y1], ['w', o.x0, o.y1, o.x0, o.y0],
  ];
  // Straight runs of fence: one per side, or two either side of a gate, whose pieces' boxes stay
  // clear of the gate.
  const runs: [number, number, number, number, readonly [number, number] | undefined][] = [];
  for (const [side, ax, ay, bx, by] of sides) {
    const g = o.gate && o.gate.side === side ? o.gate : null;
    if (!g) { runs.push([ax, ay, bx, by, undefined]); continue; }
    const alongX = side === 'n' || side === 's', a = alongX ? ax : ay, b = alongX ? bx : by;
    const near = b > a ? g.at - g.width / 2 : g.at + g.width / 2, far = b > a ? g.at + g.width / 2 : g.at - g.width / 2;
    const P = (u: number): [number, number] => (alongX ? [u, ay] : [ax, u]), keep = gateKeepOut(g.at, g.width);
    runs.push([ax, ay, ...P(near), keep], [...P(far), bx, by, keep]);
  }
  const POLE = 0.3, SAG = 0.065;
  let nb = 0;
  for (const [ax, ay, bx, by, keep] of runs) {
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 0.2));
    const spans = Math.max(1, Math.round(len / 0.62)), poleAt = (j: number) => Math.round(j * n / spans);
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n;
      const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
      let j = 0;
      while (j + 1 < spans && poleAt(j + 1) <= k) j++;
      const ks = poleAt(j), ke = poleAt(j + 1), u0 = (k - ks) / (ke - ks), u1 = (k + 1 - ks) / (ke - ks);
      const lights = !!o.lights, pole = lights && k === ks, b0 = nb;
      if (lights) nb += 2;
      const zs = (u: number) => POLE - SAG * 4 * u * (1 - u);
      runPiece(m, x0, y0, x1, y1, lights ? POLE + 0.02 : 0.12, k === 0, k === n - 1, 0.02, (p) => {
        const lw = Math.max(1, p.B * 0.011), white = p.col(WHITE, 0.97);
        for (const z of [0.035, 0.08]) p.line(x0, y0, z, x1, y1, z, white, lw);
        if (p.B >= 80) {
          const np = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.04));
          for (let q = 1; q < np; q++) {
            const px = x0 + (x1 - x0) * q / np, py = y0 + (y1 - y0) * q / np;
            p.line(px, py, 0, px, py, 0.095, white, lw * 0.8);
          }
        }
        p.box(x0 - 0.013, y0 - 0.013, 0, 0.026, 0.026, 0.11, WHITE);
        if (!lights) return;
        if (pole) p.line(x0, y0, 0.11, x0, y0, POLE + 0.01, p.col('#e7e2d6'), Math.max(1, p.B * 0.009));
        const um = (u0 + u1) / 2, xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
        p.strokePoly([x0, y0, zs(u0), xm, ym, zs(um), x1, y1, zs(u1)], p.night ? p.col('#3d3a35') : p.rgba('#3d3a35', 0.7), Math.max(0.6, p.B * 0.005), false);
        if (p.night && p.lights) p.disc(xm, ym, 0.0045, 0.13, 'rgba(255,214,150,0.09)');
        for (const [q, t] of [[0, 0.25], [1, 0.75]]) {
          const u = u0 + (u1 - u0) * t;
          bulb(p, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, zs(u) - 0.012, b0 + q);
        }
      }, keep);
    }
  }
}

// An arch over a gate in a fence along x (the north or south side) at y = `line`, centered at
// `at`: two tall white posts and a painted board with a white sheep on it, and a string of lights
// along its top.
export function gateArch(m: FarmModel, line: number, at: number, width: number, board: string, shadows: ShadowBox[]): void {
  const x0 = at - width / 2, x1 = at + width / 2, H = 0.52, z0 = 0.33, z1 = 0.47, t = 0.016;
  for (const x of [x0, x1]) m.box(x - 0.022, line - 0.022, 0, 0.044, 0.044, H, WHITE);
  const bx0 = x0 - 0.05, bx1 = x1 + 0.05;
  const face = (p: Painter, side: Side) => {
    if (side !== 's' && side !== 'n') return;
    const plane = side === 's' ? line + t : line - t, shade = p.shadeOf(side);
    p.wall(side, plane, bx0 + 0.015, bx1 - 0.015, z0 + 0.015, z1 - 0.015, p.col('#f6efd9', shade));
    p.wall(side, plane, bx0 + 0.03, bx1 - 0.03, z0 + 0.028, z1 - 0.028, p.col(board, shade));
    // The sign's picture: a sheep, its fleece three puffs, standing on two legs and grass.
    const zc = (z0 + z1) / 2, dir = side === 's' ? 1 : -1, w = Math.max(1, p.B * 0.008);
    for (const du of [-0.03, 0.03]) p.line(at + du, plane, zc - 0.035, at + du, plane, zc - 0.01, p.col('#2f2723'), w);
    for (const [du, dz, r] of [[-0.03, 0, 0.026], [0.005, 0.008, 0.03], [0.035, -0.002, 0.024]]) {
      p.blob(at + du, plane + 0.004 * (side === 's' ? 1 : -1), zc + dz, r, '#fbf8f0');
    }
    p.blob(at + 0.068 * dir, plane, zc + 0.005, 0.016, '#2f2723');
  };
  m.add(bx0, line - t, z0, bx1, line + t, H + 0.04, (p) => {
    p.box(bx0, line - t, z0, bx1 - bx0, 2 * t, z1 - z0, '#f6efd9', { faces: allSides(face) });
    for (let k = 0; k < 7; k++) bulb(p, bx0 + 0.02 + (bx1 - bx0 - 0.04) * k / 6, line, z1 + 0.018, k);
    if (p.night && p.lights) p.disc(at, line + 0.12, 0.0045, 0.22, 'rgba(255,214,150,0.14)');
  });
  shadows.push([x0 - 0.02, line - 0.02, 0.04, 0.04, H], [x1 - 0.02, line - 0.02, 0.04, 0.04, H]);
}

// ---- Small buildings and furniture ---------------------------------------------------------

export interface ShackOpts { x: number; y: number; w: number; d: number; wall: string; roof: string; awning: string }

// A gift shack facing south: a counter under a striped awning with toy sheep for sale on it, a
// gable roof and a pennant on a pole. The counter glows at night when it is staffed.
export function giftShack(m: FarmModel, o: ShackOpts, shadows: ShadowBox[]): void {
  const { x, y, w, d } = o, H = 0.3, rh = 0.12;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.03, p.col(o.wall, shade * 0.85));
    if (side === 's') {
      const a0 = lo + 0.045, a1 = hi - 0.045, on = p.night && p.lights;
      p.wall(side, plane, a0, a1, 0.085, 0.21, on ? p.lit('#ffd98a') : p.col('#4a3b30', shade));
      if (p.B >= 56 && !p.night) {
        for (let k = 0; k < 4; k++) {
          const u = a0 + 0.02 + (a1 - a0 - 0.04) * k / 3;
          p.wall(side, plane, u - 0.012, u + 0.012, 0.14, 0.18, p.col(['#e5484d', '#f4c542', '#62a8e8', '#e98ad0'][k], shade));
        }
      }
      p.wall(side, plane, a0 - 0.012, a1 + 0.012, 0.072, 0.092, p.col('#f4efe4', shade));
      for (let k = 0; k < 3; k++) {
        const u = a0 + (a1 - a0) * (k + 0.5) / 3;
        p.blob(u, plane + 0.012, 0.108, 0.02, '#fbf8f0');
        p.blob(u + 0.018, plane + 0.016, 0.112, 0.009, '#2f2723');
      }
    } else if (side === 'n') {
      p.wall(side, plane, lo + 0.05, lo + 0.13, 0, 0.2, p.col('#6b5038', shade));
    } else {
      p.wall(side, plane, lo + 0.06, hi - 0.06, 0.11, 0.21, pane(p, side, 0, 0.9));
    }
  };
  m.box(x, y, 0, w, d, H, o.wall, { faces: allSides(face) });
  m.add(x - 0.04, y - 0.04, H, x + w + 0.04, y + d + 0.04, H + rh, (p) => p.gable(x, y, H, w, d, rh, o.roof, o.wall, 0.04, 'x'));
  const az = H - 0.02, ad = 0.09;
  m.add(x, y + d, az - 0.12, x + w, y + d + ad, az, (p) => p.awning('s', y + d, x + 0.01, x + w - 0.01, az, ad, o.awning, 5));
  const fx = x + 0.04, fy = y + d / 2;
  m.add(fx - 0.01, fy - 0.01, H + rh * 0.4, fx + 0.12, fy + 0.01, H + rh + 0.2, (p) => {
    p.line(fx, fy, H + rh * 0.4, fx, fy, H + rh + 0.19, p.col('#6b5a48'), Math.max(1, p.B * 0.008));
    p.poly([fx, fy, H + rh + 0.19, fx + 0.1, fy, H + rh + 0.16, fx, fy, H + rh + 0.13], p.col(o.awning));
  });
  shadows.push([x, y, w, d, H + rh * 0.6]);
}

// A picnic table with a bench either side, lengthwise along x or y.
export function picnicTable(m: FarmModel, cx: number, cy: number, alongX: boolean): void {
  const L = 0.22, W = 0.09, B = 0.035, off = W / 2 + 0.03 + B / 2;
  const piece = (px: number, py: number, w: number, d: number, z: number) => {
    m.add(px - w / 2, py - d / 2, 0, px + w / 2, py + d / 2, z + 0.014, (p) => {
      const lw = Math.max(1, p.B * 0.008), c = p.col('#6c4f35');
      for (const s of [-1, 1]) {
        const lx = alongX ? px + s * (w / 2 - 0.025) : px, ly = alongX ? py : py + s * (d / 2 - 0.025);
        p.line(lx, ly, 0, lx, ly, z, c, lw);
      }
      p.box(px - w / 2, py - d / 2, z, w, d, 0.014, WOOD, { top: '#b38b5d' });
    });
  };
  for (const s of [-1, 1]) piece(alongX ? cx : cx + s * off, alongX ? cy + s * off : cy, alongX ? L : B, alongX ? B : L, 0.04);
  piece(cx, cy, alongX ? L : W, alongX ? W : L, 0.07);
}

// A coin-operated feed dispenser on a post: a red box with a glass globe of feed on top.
export function feedMachine(m: FarmModel, x: number, y: number): void {
  m.add(x - 0.035, y - 0.035, 0, x + 0.035, y + 0.035, 0.22, (p) => {
    p.line(x, y, 0, x, y, 0.11, p.col('#5b5f66'), Math.max(1, p.B * 0.01));
    p.box(x - 0.03, y - 0.03, 0.1, 0.06, 0.06, 0.05, '#d64545', { top: '#e05a52' });
    p.blob(x, y, 0.18, 0.032, '#cfe6ee');
    p.blob(x - 0.008, y + 0.004, 0.17, 0.02, '#b98a4e');
    p.blob(x - 0.012, y - 0.004, 0.19, 0.01, '#ffffff');
  });
}
