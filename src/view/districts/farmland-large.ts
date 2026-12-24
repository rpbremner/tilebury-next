/* The two big farms.

   Vineyard (3x3): 0, an old stone winery with a square tower, its vines on walled terraces up the
   hill behind; 1, a low modern winery of rammed earth and glass, its rows running straight up a
   smooth slope. Stage 0 is summer, with a few guests tasting. Stage 1 is the harvest: purple
   fruit, pickers, a tractor with a bin and two people in the treading vat. Stage 2 is bare young
   vines. Stage 3 is a long candlelit dinner between the rows. Scene 1: smoke has drifted over, and
   four vintners in aprons point big yellow fans at the sky. Scene 2: a white party bus across the
   drive, and a bachelorette party in matching pink on the terrace, less one, asleep in the vines.

   Corn Maze (4x4): 0, rings of corn round a red-roofed lookout; 1, square corners and one winding
   path. Both can be solved. Stage 0 is tall and green. Stage 1 is autumn gold, the paths full of
   bright hats, with pumpkins and a hay wagon. Stage 2 is stubble, where the maze still shows.
   Stage 3 is lantern night. Scene 1: everyone is bunched up at the dead ends, someone is on
   someone's shoulders to see over, and a rescue party on stilts wades in through the corn. */
import { hash01, hexRgb, mixRgb, rgbCss, scaleRgb } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  allSides, ctx, figure, glowAt, hcyl, lot, onWall, span, staffLit, stringLights, trail, wallHeart,
  type DistrictModel, type FigureOpts, type Painter, type Side,
} from './kit.ts';
import { sway } from './props.ts';

const TAU = Math.PI * 2, NIGHT = [12, 20, 48];
type Hues = readonly [string, string, string];   // where the light falls, the middle and the shaded side

// ---- Small tools ---------------------------------------------------------------------------------

// A color after dark with `k` of lamplight on it: 0 leaves it to the night, 1 shows it in full.
function shine(p: Painter, hex: string, f = 1, k = 0, a = 1): string {
  const c = scaleRgb(hexRgb(hex), f);
  return rgbCss(p.night ? mixRgb(c, NIGHT, 0.62 * (1 - k)) : c, a);
}
const near = (p: Painter, x: number, y: number): number => p.A(x, y) + p.Bv(x, y);
type Bit = readonly [number, number, () => void];
// Draws the pieces of one part back to front, each by where it stands.
function inOrder(p: Painter, bits: readonly Bit[]): void {
  for (const b of bits.map((q) => [near(p, q[0], q[1]), q[2]] as const).sort((a, b) => a[0] - b[0])) b[1]();
}
function ball(p: Painter, X: number, Y: number, R: number, [hi, mid, lo]: Hues, k = 0): void {
  const g = ctx(p), grad = g.createRadialGradient(X - R * 0.36, Y - R * 0.42, R * 0.1, X, Y, R * 1.05);
  grad.addColorStop(0, shine(p, hi, 1, k)); grad.addColorStop(0.55, shine(p, mid, 1, k)); grad.addColorStop(1, shine(p, lo, 1, k));
  g.fillStyle = grad;
  g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
}
// Small round marks of one color in one go, at [X, Y, ...] on the screen.
function specks(p: Painter, at: readonly number[], r: number, fill: string, squash = 1): void {
  const g = ctx(p), R = Math.max(0.55, r * p.S);
  g.fillStyle = fill;
  g.beginPath();
  for (let k = 0; k < at.length; k += 2) { g.moveTo(at[k] + R, at[k + 1]); g.ellipse(at[k], at[k + 1], R, R * squash, 0, 0, TAU); }
  g.fill();
}

interface Dress extends FigureOpts { brim?: string; apron?: string; reach?: readonly number[]; sash?: string; crown?: string; veil?: boolean }
// Someone with something on: a brimmed hat, an apron, a sash, and hands that reach to [x, y, z, ...].
function worker(p: Painter, x: number, y: number, z: number, seed: number, o: Dress = {}): void {
  const g = ctx(p), H = (o.h ?? 0.2) * p.zk, X = p.X(x, y), Y = p.Y(x, y, z), top = Y - H * ((o.seat ? 0.12 : 0.42) + 0.36);
  if (o.veil) { g.fillStyle = shine(p, '#ffffff', 1, 0, 0.8); g.beginPath(); g.moveTo(X, top - H * 0.24); g.quadraticCurveTo(X + H * 0.4, top + H * 0.1, X + H * 0.36, Y); g.lineTo(X - H * 0.1, Y); g.closePath(); g.fill(); }
  figure(p, x, y, z, seed, o);
  if (o.sash) {
    if (!o.seat) { g.fillStyle = p.col(o.shirt ?? '#ffffff'); g.beginPath(); g.moveTo(X - H * 0.12, top + H * 0.28); g.lineTo(X + H * 0.12, top + H * 0.28); g.lineTo(X + H * 0.2, Y - H * 0.2); g.lineTo(X - H * 0.2, Y - H * 0.2); g.closePath(); g.fill(); }
    g.strokeStyle = shine(p, o.sash, 1, 0.25); g.lineWidth = Math.max(1.1, H * 0.1); g.beginPath(); g.moveTo(X - H * 0.14, top + H * 0.03); g.lineTo(X + H * 0.14, top + H * 0.36); g.stroke();
  }
  if (o.apron) { g.fillStyle = p.col(o.apron); g.fillRect(X - H * 0.1, top + H * 0.1, H * 0.2, H * 0.44); }
  for (let k = 0; o.reach && k + 2 < o.reach.length; k += 3) {
    g.strokeStyle = p.col(o.sash ? '#e9b48e' : o.shirt ?? '#f1c9a5'); g.lineWidth = Math.max(0.8, H * 0.09); g.lineCap = 'round';
    g.beginPath(); g.moveTo(X + (k % 2 ? 0.12 : -0.12) * H, top + H * 0.08); g.lineTo(p.X(o.reach[k], o.reach[k + 1]), p.Y(o.reach[k], o.reach[k + 1], o.reach[k + 2])); g.stroke();
    g.lineCap = 'butt';
  }
  if (o.brim) {
    g.fillStyle = shine(p, o.brim, 0.92, o.sash ? 0.25 : 0); g.beginPath(); g.ellipse(X, top - H * 0.16, H * 0.25, H * 0.09, 0, 0, TAU); g.fill();
    g.fillStyle = shine(p, o.brim, 1.06, o.sash ? 0.25 : 0); g.beginPath(); g.ellipse(X, top - H * 0.19, H * 0.13, H * 0.13, 0, Math.PI, TAU); g.fill();
  }
}
function put(m: DistrictModel, x: number, y: number, seed: number, o: Dress = {}, z = 0): void {
  m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + (o.h ?? 0.2) * (o.seat ? 0.75 : 1) + 0.02, (p) => worker(p, x, y, z, seed, o));
}

// ---- Vineyard ------------------------------------------------------------------------------------

type Vine = 'leaf' | 'ripe' | 'bare' | 'feast';
const LEAVES: Readonly<Record<Vine, readonly Hues[]>> = {
  leaf: [['#a8d968', '#63a844', '#3b7a38'], ['#9bd062', '#58a040', '#357335']],
  ripe: [['#d8d265', '#98a23e', '#5f7432'], ['#e2b04f', '#b07f33', '#74582a'], ['#c5cf60', '#8a9c3c', '#566d30']],
  bare: [['#c4dd86', '#93b75a', '#6b8f45'], ['#c4dd86', '#93b75a', '#6b8f45']],
  feast: [['#b4dc6c', '#6fae47', '#437f3b'], ['#cfd96a', '#93a743', '#5c7a36']],
};

// A length of vines on their wires from (x0, y0) to (x1, y1), the ground under it at height z(t).
function vineRow(p: Painter, x0: number, y0: number, x1: number, y1: number, z: (t: number) => number, look: Vine, seed: number, ends: number, lamp = 0): void {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / 0.041)), at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], wood = p.col('#7a5a3c'), w = Math.max(0.8, p.B * 0.009);
  const flip = near(p, x1, y1) < near(p, x0, y0), ids = Array.from({ length: n }, (_, k) => (flip ? n - 1 - k : k)), h = look === 'bare' ? 0.1 : 0.115;
  for (const t of [0.17, 0.5, 0.83]) { const [x, y] = at(t); p.line(x, y, z(t), x, y, z(t) + h, wood, w); }
  for (const zz of [0.07, 0.125]) p.line(...at(0), z(0) + zz, ...at(1), z(1) + zz, p.rgba('#c9c2b0', 0.8), w * 0.5);
  for (const t of [0, 1]) if (ends & (t ? 2 : 1)) { const [x, y] = at(t); p.line(x, y, z(t), x, y, z(t) + 0.15, p.col('#a87d52'), w * 1.7); }
  const fruit: number[] = [], shade: number[] = [];
  if (look !== 'bare') { p.line(...at(0), z(0) + h - 0.012, ...at(1), z(1) + h - 0.012, shine(p, LEAVES[look][0][2], 1, lamp), 0.074 * p.S); p.line(...at(0), z(0) + h + 0.006, ...at(1), z(1) + h + 0.006, shine(p, LEAVES[look][0][1], 1, lamp), 0.05 * p.S); }
  for (const k of ids) {
    const t = (k + 0.5) / n, [x, y] = at(t), roll = hash01(k, 1, seed), hues = LEAVES[look], X = p.X(x, y), Y = p.Y(x, y, z(t) + h + 0.012 * roll);
    if (look === 'bare') { if (k % 3 === 1) ball(p, X, Y, 0.018 * p.S, hues[0]); continue; }
    ball(p, X, Y, (0.043 + 0.009 * roll) * p.S, hues[Math.floor(hash01(k, 2, seed) * hues.length)], lamp);
    if (look === 'ripe') { fruit.push(X - 0.011 * p.B, Y + 0.034 * p.S, X + 0.008 * p.B, Y + 0.036 * p.S); shade.push(X - 0.002 * p.B, Y + 0.049 * p.S); }
  }
  if (look === 'ripe') { specks(p, fruit, 0.0165, p.col('#6a2f82')); specks(p, shade, 0.0135, p.col('#4a1f63')); if (p.B >= 90) specks(p, fruit.map((v, k) => v - (k & 1 ? 0.007 : 0.005) * p.S), 0.0055, p.rgba('#c79be0', 0.9)); }
}

// A tall Italian cypress, and a gray-green olive.
function cypress(m: DistrictModel, x: number, y: number, h: number, seed: number): void {
  m.add(x - 0.045, y - 0.045, 0, x + 0.045, y + 0.045, h, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0.03), T = p.Y(x, y, h), W = 0.062 * p.S * (0.9 + 0.2 * hash01(seed, 1, 3)), grad = g.createLinearGradient(X - W, 0, X + W, 0);
    grad.addColorStop(0, p.col('#5b9a56')); grad.addColorStop(0.4, p.col('#3f7d47')); grad.addColorStop(1, p.col('#22502f'));
    p.line(x, y, 0, x, y, 0.05, p.col('#6b4a2f'), Math.max(1, p.B * 0.014)); g.fillStyle = grad; g.beginPath(); g.moveTo(X, T); g.bezierCurveTo(X - W * 0.7, T + (Y - T) * 0.25, X - W * 1.2, T + (Y - T) * 0.62, X - W * 0.62, Y); g.quadraticCurveTo(X, Y + W * 0.4, X + W * 0.62, Y); g.bezierCurveTo(X + W * 1.2, T + (Y - T) * 0.62, X + W * 0.7, T + (Y - T) * 0.25, X, T); g.fill();
    g.strokeStyle = p.rgba('#8cc27a', 0.5); g.lineWidth = Math.max(0.6, p.B * 0.006); g.beginPath(); for (const [u, a, b] of [[-0.42, 0.42, 0.7], [-0.1, 0.24, 0.5], [0.16, 0.5, 0.78], [-0.3, 0.72, 0.9]]) { g.moveTo(X + u * W, T + (Y - T) * b); g.quadraticCurveTo(X + u * W * 1.2, T + (Y - T) * (a + b) / 2, X + u * W * 0.6, T + (Y - T) * a); } g.stroke();
  });
  m.softShadow(x, y, 0.06, h * 0.7);
}
function olive(m: DistrictModel, x: number, y: number, s: number, seed: number, z = 0): void {
  m.add(x - 0.045, y - 0.045, z, x + 0.045, y + 0.045, z + 0.42 * s, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = 0.13 * s * p.S, cy = Y - 0.13 * s * p.zk - R * 0.8, hue: Hues = ['#cfdcae', '#98ae7c', '#647f5a'];
    if (z && !p.night) { g.fillStyle = 'rgba(20,35,25,0.2)'; g.beginPath(); g.ellipse(X + R * 0.7, Y - R * 0.12, R * 0.95, R * 0.42, 0.1, 0, TAU); g.fill(); }
    g.strokeStyle = p.col('#8a7660'); g.lineWidth = Math.max(1.2, R * 0.24); g.lineCap = 'round'; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X - R * 0.3, Y - R * 0.5, X - R * 0.05, cy + R * 0.4); g.moveTo(X - R * 0.05, cy + R * 0.7); g.lineTo(X + R * 0.45, cy + R * 0.2); g.stroke(); g.lineCap = 'butt';
    for (const [u, w, r] of [[-0.5, 0.18, 0.52], [0.5, 0.14, 0.5], [0, 0.34, 0.5], [-0.24, -0.26, 0.54], [0.28, -0.24, 0.5], [0, 0.02, 0.6]]) ball(p, X + (u + 0.14 * (hash01(seed, u * 40, 5) - 0.5)) * R, cy + w * R, R * r, hue);
  });
  if (!z) m.softShadow(x, y, 0.12 * s, 0.32 * s);
}

// An oak barrel on its side, its head toward the +y end or along x.
function barrel(p: Painter, x: number, y: number, z: number, alongX: boolean, L = 0.13, r = 0.047): void {
  const [ax, ay] = alongX ? [L / 2, 0] : [0, L / 2];
  hcyl(p, x - ax, y - ay, z + r, x + ax, y + ay, z + r, r, '#a8713f', '#c99a62');
  for (const t of [-0.66, -0.3, 0.3, 0.66]) hcyl(p, x + ax * (t - 0.05), y + ay * (t - 0.05), z + r, x + ax * (t + 0.05), y + ay * (t + 0.05), z + r, r * 1.03, '#5b4a3f');
}
function barrelStack(m: DistrictModel, x: number, y: number, n: number, layers: number, alongX: boolean): void {
  const r = 0.047, L = 0.13, W = n * 2 * r, w = alongX ? L : W, d = alongX ? W : L;
  m.add(x, y, 0, x + w, y + d, layers * r * 1.8 + 0.02, (p) => {
    for (let q = 0; q < layers; q++) { const ids = Array.from({ length: n - q }, (_, k) => k), up = near(p, alongX ? 0 : 1, alongX ? 1 : 0) > near(p, 0, 0); for (const k of up ? ids : ids.reverse()) { const u = (k * 2 + 1 + q) * r; barrel(p, x + (alongX ? L / 2 : u), y + (alongX ? u : L / 2), q * r * 1.74, alongX, L); } }
  });
  m.shade(x, y, w, d, layers * r * 1.7);
}

// Irregular stones laid over a wall face, a little lighter and darker than it.
function stones(p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number, hues: readonly string[], share: number, seed: number, bw = 0.075, bh = 0.036): void {
  const f = p.shadeOf(s), rows = Math.floor((z1 - z0) / bh);
  for (let r = 0; r < rows; r++) for (let c = -1; c < (hi - lo) / bw; c++) {
    const roll = hash01(r * 53 + c, s === 'n' || s === 's' ? 5 : 9, seed); if (roll > share) continue;
    const a = Math.max(lo + 0.003, lo + c * bw + (r % 2) * bw * 0.5), b = Math.min(hi - 0.003, lo + (c + 0.92) * bw + (r % 2) * bw * 0.5 - 0.02 * hash01(c, r, seed)); if (b - a < 0.012) continue;
    p.wall(s, pl, a, b, z0 + r * bh + 0.004, z0 + (r + 1) * bh - 0.002, p.col(hues[Math.floor(roll / share * hues.length)], f));
  }
}
const onFace = (s: Side, pl: number, e = 0.002) => (u: number, z: number): [number, number, number] => { const [a, b] = onWall(s, pl + (s === 's' || s === 'e' ? e : -e), u); return [a, b, z]; };
function archShape(p: Painter, s: Side, pl: number, c: number, half: number, z0: number, spring: number, fill: string, e = 0.002): void {
  const on = onFace(s, pl, e), v = [...on(c - half, z0), ...on(c + half, z0)];
  for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI; v.push(...on(c + Math.cos(t) * half, spring + Math.sin(t) * half)); }
  p.poly(v, fill);
}

const HONEYSTONE = '#dccba6', STONEHUES = ['#e8dbbd', '#cdb98f', '#d2c29c', '#c2ac82'] as const, TILE = '#bb6843';

// The old winery: a stone hall with a great arched barrel door in its gable, and a square tower
// behind it under a tiled cap.
function stoneWinery(m: DistrictModel, x: number, y: number, st: Stage): void {
  const w = 0.8, d = 0.95, h = 0.4, rh = 0.25, cx = x + w / 2, tx = x + 0.2, ty = y - 0.4, tw = 0.4, th = 0.86;
  m.box(tx, ty, 0, tw, tw, th, HONEYSTONE, { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, tx, ty, tw, tw), f = p.shadeOf(s), c = (lo + hi) / 2, on = staffLit(p) && !st.closed;
    stones(p, s, pl, lo, hi, 0, th - 0.05, STONEHUES, 0.42, 3);
    p.wall(s, pl, lo, hi, 0.54, 0.562, p.col('#efe5cc', f)); p.wall(s, pl, lo, hi, th - 0.045, th, p.col('#efe5cc', f));
    for (const u of [c - 0.075, c + 0.075]) { archShape(p, s, pl, u, 0.055, 0.6, 0.705, p.col('#efe5cc', f)); archShape(p, s, pl, u, 0.042, 0.6, 0.705, on ? p.lit('#ffcf7a') : p.col('#4a3d34', f), 0.003); }
    archShape(p, s, pl, c, 0.03, 0.33, 0.42, p.col('#5b4a3c', f));
  }) });
  m.add(tx - 0.035, ty - 0.035, th, tx + tw + 0.035, ty + tw + 0.035, 1.15, (p) => {
    p.hipRoof(tx, ty, th, tw, tw, 0.2, TILE, 0.035); const X = tx + tw / 2, Y = ty + tw / 2, z = th + 0.2;
    p.line(X, Y, z - 0.01, X, Y, z + 0.075, p.col('#3b3f45'), Math.max(1, p.B * 0.009)); p.disc(X, Y, z + 0.004, 0.016, p.col('#d9a441'));
    p.poly([X, Y, z + 0.074, X + 0.075, Y, z + 0.055, X, Y, z + 0.036], p.col('#8c2f45'));
  });
  m.mark(tx, ty, tw, tw, th + 0.14);
  m.box(x, y, 0, w, d, h, HONEYSTONE, { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), on = staffLit(p) && !st.closed, lw = Math.max(0.8, p.B * 0.01);
    stones(p, s, pl, lo, hi, 0, h, STONEHUES, 0.42, 7);
    if (s === 's') {
      archShape(p, s, pl, cx, 0.178, 0, 0.155, p.col('#efe5cc', f)); archShape(p, s, pl, cx, 0.15, 0, 0.155, st.closed ? p.col('#7a4e30', f) : on ? p.lit('#ffcb74') : p.col('#3a2c24', f), 0.003);
      const at = onFace(s, pl, 0.004);
      if (st.closed) { p.line(...at(cx, 0), ...at(cx, 0.3), p.col('#4f301d', f), lw); for (const z of [0.07, 0.16, 0.23]) p.line(...at(cx - 0.13, z), ...at(cx + 0.13, z), p.col('#3b2a1f', f), lw * 1.6); }
      else {
        // The doors folded back, and casks in the cellar behind.
        for (const [a, b] of [[cx - 0.3, cx - 0.178], [cx + 0.178, cx + 0.3]]) { p.wall(s, pl + 0.004, a, b, 0, 0.24, p.col('#8a5a36', f)); for (const z of [0.06, 0.18]) p.line(...at(a, z), ...at(b, z), p.col('#3b2a1f', f), lw * 1.5); }
        for (const [u, z] of [[-0.078, 0.045], [0.0, 0.045], [0.078, 0.045], [-0.039, 0.112], [0.039, 0.112]]) { const v: number[] = [], q: number[] = []; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; v.push(...at(cx + u + Math.cos(a) * 0.036, z + Math.sin(a) * 0.036)); q.push(...at(cx + u + Math.cos(a) * 0.026, z + Math.sin(a) * 0.026)); } p.poly(v, on ? p.lit('#8f5427') : p.col('#6b4a30', f)); p.poly(q, on ? p.lit('#d99a4e') : p.col('#a37547', f)); }
      }
      for (const u of [lo + 0.09, hi - 0.09]) { archShape(p, s, pl, u, 0.036, 0.27, 0.31, p.col('#efe5cc', f)); archShape(p, s, pl, u, 0.025, 0.278, 0.31, on ? p.lit('#ffd98a') : p.col('#5b6f78', f), 0.003); }
      return;
    }
    const n = s === 'n' ? 2 : 4;
    for (let k = 0; k < n; k++) { const u = lo + (hi - lo) * (k + 0.5) / n; archShape(p, s, pl, u, 0.05, 0.15, 0.245, p.col('#efe5cc', f)); archShape(p, s, pl, u, 0.036, 0.165, 0.245, on ? p.lit('#ffd98a') : p.col('#5b6f78', f), 0.003); }
    // A vine of its own has got hold of the long wall.
    if (s === 'e' && !st.closed) for (const [u, z, r] of [[0.06, 0.06, 0.05], [0.09, 0.15, 0.055], [0.15, 0.24, 0.055], [0.24, 0.31, 0.05], [0.34, 0.34, 0.044], [0.44, 0.35, 0.036]]) { const [a, b, c] = onFace(s, pl, 0.004)(hi - u, z); ball(p, p.X(a, b), p.Y(a, b, c), r * p.S, st.n === 1 ? ['#e8a04f', '#c5533a', '#7f3330'] : ['#9bd062', '#58a040', '#357335']); }
  }) });
  m.add(x - 0.04, y, h, x + w + 0.04, y + d + 0.04, h + rh + 0.01, (p) => {
    p.gable(x, y, h, w, d - 0.002, rh, TILE, HONEYSTONE, 0.04, 'y');
    // Rows of tile down both slopes, and the round window over the door.
    const lw = Math.max(0.6, p.B * 0.006); for (let k = 1; k < 12; k++) { const v = y - 0.03 + (d + 0.06) * k / 12; for (const q of [-1, 1]) p.line(cx, v, h + rh, cx + q * (w / 2 + 0.04), v, h, p.rgba('#8a4429', 0.4), lw); }
    if (p.visible('s')) { const at = onFace('s', y + d, 0.003), on = staffLit(p) && !st.closed, f = p.shadeOf('s'), ring = (r: number): number[] => { const v: number[] = []; for (let k = 0; k < 16; k++) v.push(...at(cx + Math.cos(k / 16 * TAU) * r, h + 0.085 + Math.sin(k / 16 * TAU) * r)); return v; }; p.poly(ring(0.055), p.col('#efe5cc', f)); p.poly(ring(0.041), on ? p.lit('#ffcf7a') : p.col('#5b6f78', f)); p.line(...at(cx - 0.04, h + 0.085), ...at(cx + 0.04, h + 0.085), p.col('#efe5cc', f), lw); p.line(...at(cx, h + 0.045), ...at(cx, h + 0.125), p.col('#efe5cc', f), lw); p.strokePoly([x - 0.04, y + d + 0.038, h, cx, y + d + 0.038, h + rh, x + w + 0.04, y + d + 0.038, h], p.col('#e9dcc0', f), Math.max(1, p.B * 0.014), false); }
  });
  m.mark(x, y, w, d, h + rh * 0.75);
}

// The hill as walled terraces: [y0, y1, height] from the front step to the top of the lot.
const TERRACES: readonly (readonly [number, number, number])[] = [[1.3, 1.66, 0.085], [0.98, 1.3, 0.17], [0.66, 0.98, 0.255], [0.34, 0.66, 0.34], [0.04, 0.34, 0.425]];
const TX0 = 1.1, TX1 = 2.97;

function terraces(m: DistrictModel, look: Vine, st: Stage): void {
  const grass = st.closed ? '#b7b47c' : st.n === 1 ? '#a9bf62' : '#93c763';
  TERRACES.forEach(([y0, y1, z], k) => {
    const soil = look === 'bare' ? '#9a7650' : '#a98a5c';
    m.box(TX0, y0, 0, TX1 - TX0, y1 - y0, z, '#c9b993', { top: grass, faces: allSides((p, s) => {
      const [pl, lo, hi] = span(s, TX0, y0, TX1 - TX0, y1 - y0), from = s === 's' ? Math.max(0, z - 0.085) : 0;
      stones(p, s, pl, lo, hi, from, z - 0.008, ['#dccfae', '#b5a37c', '#cbbb95', '#a8966f'], 0.62, 11 + k, 0.066, 0.026);
      p.wall(s, pl, lo, hi, z - 0.014, z, p.col('#e6dabb', p.shadeOf(s)));
    }) });
    m.mass.push([TX0, y0, TX1 - TX0, y1 - y0, z]);
    const feast = st.event && k === 0;
    m.add(TX0 + 0.03, y0 + 0.02, z, TX1 - 0.03, y1 - 0.02, z, (p) => { for (const v of feast ? [y0 + 0.07] : [y0 + 0.09, y0 + 0.23]) p.flat(TX0 + 0.04, v - 0.032, z + 0.002, TX1 - TX0 - 0.08, 0.064, p.col(soil)); if (feast) p.flat(TX0 + 0.03, y0 + 0.13, z + 0.002, TX1 - TX0 - 0.06, 0.2, p.col('#a9cf78')); });
    for (const v of feast ? [y0 + 0.07] : [y0 + 0.09, y0 + 0.23]) { const n = 6, L = (TX1 - TX0 - 0.12) / n; for (let j = 0; j < n; j++) { const a = TX0 + 0.06 + j * L; m.add(a, v - 0.03, z, a + L, v + 0.03, z + 0.17, (p) => vineRow(p, a, v, a + L, v, () => z, look, k * 40 + j * 7 + Math.round(v * 100), (j === 0 ? 1 : 0) | 2, feast && staffLit(p) ? 0.35 : 0)); } }
  });
}

// The feast: one long white table between the rows, candles all down it and everyone on both sides.
function feastTable(m: DistrictModel, x0: number, x1: number, y: number, z: number, alongX: boolean, turn: number): void {
  const n = Math.round((x1 - x0) / 0.24), L = (x1 - x0) / n, at = (u: number, v: number): [number, number] => (alongX ? [u, y + v] : [y + v, u]);
  for (let k = 0; k < n; k++) {
    const a = x0 + k * L, [ax, ay] = at(a, -0.095), [bx, by] = at(a + L, 0.095);
    m.add(Math.min(ax, bx), Math.min(ay, by), z, Math.max(ax, bx), Math.max(ay, by), z + 0.19, (p) => {
      const on = staffLit(p), lamp = on ? 0.55 : 0, bits: Bit[] = [];
      for (const v of [-0.078, 0.078]) for (const t of [0.25, 0.75]) { const [px, py] = at(a + L * t, v), seed = k * 13 + Math.round(t * 8) + (v > 0 ? 50 : 0); bits.push([px, py, () => { worker(p, px, py, z, seed, { seat: true, h: 0.17 }); if (on) { const g = ctx(p); g.fillStyle = 'rgba(255,190,100,0.3)'; g.beginPath(); g.arc(p.X(px, py), p.Y(px, py, z + 0.07), 0.03 * p.S, 0, TAU); g.fill(); } }]); }
      const [cx, cy] = at(a + L / 2, 0), [tx, ty] = at(a, -0.036), tw = alongX ? L : 0.072, td = alongX ? 0.072 : L;
      bits.push([cx, cy, () => {
        p.box(tx, ty, z, tw, td, 0.066, '#ffffff', { top: '#ffffff' }); if (on) p.flat(tx, ty, z + 0.067, tw, td, p.lit('#ffe6b0'));
        const plates: number[] = [], wine: number[] = [], green: number[] = [];
        for (const t of [0.25, 0.75]) for (const v of [-0.022, 0.022]) { const [px, py] = at(a + L * t, v); plates.push(p.X(px, py), p.Y(px, py, z + 0.069)); const [qx, qy] = at(a + L * t + 0.028, v); wine.push(p.X(qx, qy), p.Y(qx, qy, z + 0.082)); }
        for (let j = 0; j < 5; j++) { const [px, py] = at(a + L * (j + 0.5) / 5, 0); green.push(p.X(px, py), p.Y(px, py, z + 0.072)); }
        specks(p, plates, 0.013, shine(p, '#eef0f2', 1, lamp), 0.55); specks(p, green, 0.0125, shine(p, '#5f9a4a', 1, lamp), 0.7); specks(p, wine, 0.0085, shine(p, '#8c1f3f', 1, lamp + 0.2));
        for (const t of [0.12, 0.5, 0.88]) {
          const [px, py] = at(a + L * t, 0), X = p.X(px, py), Y = p.Y(px, py, z + 0.115), g = ctx(p);
          p.line(px, py, z + 0.068, px, py, z + 0.105, shine(p, '#fffdf4', 1, lamp), Math.max(0.9, p.B * 0.009));
          if (on) { glowAt(p, px, py, z + 0.115, 0.14, '#ffc062', 0.55); g.fillStyle = '#fff3c9'; } else g.fillStyle = p.col('#ffb347');
          g.beginPath(); g.ellipse(X, Y, 0.0065 * p.S, (0.011 + 0.002 * sway(turn, k * 3 + t * 10)) * p.S, 0, 0, TAU); g.fill();
        }
      }]);
      inOrder(p, bits);
    });
  }
}

// Bulbs strung over a run between tall posts.
function bulbs(m: DistrictModel, pts: readonly (readonly [number, number])[], z0: number, z: number): void {
  for (const [x, y] of pts) m.add(x - 0.012, y - 0.012, z0, x + 0.012, y + 0.012, z - 0.08, (p) => p.line(x, y, z0, x, y, z, p.col('#7a5a3c'), Math.max(1, p.B * 0.012)));
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
    m.add(Math.min(ax, bx) - 0.006, Math.min(ay, by) - 0.006, z - 0.08, Math.max(ax, bx) + 0.006, Math.max(ay, by) + 0.006, z + 0.01, (p) => stringLights(p, [ax, ay, z, bx, by, z], true));
  }
}

// A vineyard tractor with a bin of grapes behind, heading along x.
function tractor(m: DistrictModel, x: number, y: number, z: number, hex: string, turn: number): void {
  m.add(x, y - 0.085, z, x + 0.56, y + 0.085, z + 0.25, (p) => {
    const wheel = (u: number, v: number, r: number): void => { const a: number[] = [], b: number[] = []; for (let k = 0; k < 14; k++) { const t = k / 14 * TAU; a.push(x + u + Math.cos(t) * r, y + v, z + r + Math.sin(t) * r); b.push(x + u + Math.cos(t) * r * 0.5, y + v, z + r + Math.sin(t) * r * 0.5); } p.poly(a, p.col('#2b2a2a')); p.poly(b, p.col('#f2c230')); };
    const side = p.visible('s') ? 1 : -1, wheels = (v: number): void => { wheel(0.09, v, 0.045); wheel(0.35, v, 0.066); wheel(0.5, v, 0.04); };
    wheels(-0.078 * side);
    const bits: Bit[] = [[x + 0.1, y, () => {
      p.box(x + 0.0, y - 0.07, z + 0.05, 0.2, 0.14, 0.075, '#8f9aa1', { top: '#3a1f4a' }); const at: number[] = [], hi: number[] = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { const a = x + 0.018 + i * 0.027, b = y - 0.054 + j * 0.027, zz = z + 0.132 + 0.012 * hash01(i, j, 5); at.push(p.X(a, b), p.Y(a, b, zz)); if ((i + j) % 3 === 0) hi.push(p.X(a, b) - 0.004 * p.B, p.Y(a, b, zz) - 0.004 * p.B); } specks(p, at, 0.0185, p.col('#6a2f82')); specks(p, hi, 0.007, p.rgba('#c79be0', 0.9));
    }], [x + 0.35, y, () => { p.box(x + 0.27, y - 0.05, z + 0.06, 0.15, 0.1, 0.05, hex); worker(p, x + 0.335, y, z + 0.1, 17, { seat: true, h: 0.16, brim: '#e8cf8a', shirt: '#3f6fb5' }); }],
      [x + 0.48, y, () => { p.box(x + 0.41, y - 0.04, z + 0.055, 0.14, 0.08, 0.075, hex); p.line(x + 0.47, y - 0.02, z + 0.13, x + 0.47, y - 0.02, z + 0.2, p.col('#3a3d40'), Math.max(1, p.B * 0.011)); const g = ctx(p); for (let k = 0; k < 3; k++) { const t = (turn + k / 3) % 1; g.fillStyle = p.rgba('#8d959e', 0.5 * (1 - t)); g.beginPath(); g.arc(p.X(x + 0.47 - 0.05 * t, y - 0.02), p.Y(x + 0.47 - 0.05 * t, y - 0.02, z + 0.21 + 0.09 * t), (0.01 + 0.018 * t) * p.S, 0, TAU); g.fill(); } }]];
    inOrder(p, bits); wheels(0.078 * side);
  });
}

// Two people treading grapes in a vat, one up while the other is down.
function treading(m: DistrictModel, x: number, y: number, turn: number): void {
  const r = 0.12;
  m.add(x - r, y - r, 0, x + r, y + r, 0.36, (p) => {
    const g = ctx(p), hop = [Math.max(0, Math.sin(turn * TAU)), Math.max(0, -Math.sin(turn * TAU))], on = staffLit(p) ? 0.3 : 0;
    p.cylinder(x, y, 0, 0.115, r, '#b07a45', false); for (const z of [0.02, 0.08]) p.cylinder(x, y, z, z + 0.012, r * 1.01, '#5b4a3f', false); p.disc(x, y, 0.115, r, p.col('#d9a868'));
    g.save(); g.beginPath(); g.ellipse(p.X(x, y), p.Y(x, y, 0.115), r * 0.88 * p.S, r * 0.44 * p.S, 0, 0, TAU); g.clip(); p.disc(x, y, 0.1, r * 0.9, p.col('#4a1f63')); const at: number[] = []; for (let k = 0; k < 40; k++) { const a = k * 2.4, q = r * 0.85 * Math.sqrt((k + 0.5) / 40); at.push(p.X(x + Math.cos(a) * q, y + Math.sin(a) * q), p.Y(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.102)); } specks(p, at, 0.014, p.col('#7d3a96')); g.restore();
    inOrder(p, [[-0.045, 0.02, '#ffffff', '#e2483f'], [0.045, -0.02, '#f2c230', '#3f7fd6']].map(([dx, dy, shirt, legs], k) => { const a = x + (dx as number), b = y + (dy as number); return [a, b, () => worker(p, a, b, 0.095 + 0.045 * hop[k], 61 + k * 5, { h: 0.19, shirt: shirt as string, legs: legs as string, brim: k ? '#e8cf8a' : undefined, reach: [a - 0.05, b, 0.3 + 0.04 * hop[k], a + 0.05, b, 0.3 + 0.04 * hop[k]] })] as const; }));
    const splash: number[] = []; for (let k = 0; k < 6; k++) { const t = (turn * 2 + k / 6) % 1, a = k / 6 * TAU; splash.push(p.X(x + Math.cos(a) * r * (0.5 + 0.6 * t), y + Math.sin(a) * r * (0.5 + 0.6 * t)), p.Y(x + Math.cos(a) * r * (0.5 + 0.6 * t), y + Math.sin(a) * r * (0.5 + 0.6 * t), 0.12 + 0.12 * t * (1 - t) * 4)); } specks(p, splash, 0.0085, shine(p, '#8f4fb0', 1, on));
  });
  m.shade(x - r, y - r, 2 * r, 2 * r, 0.12);
}

// A tasting table under its umbrella, with guests round it. In winter the umbrella stands furled.
function tasting(m: DistrictModel, x: number, y: number, hex: string, seed: number, guests: number, open: boolean): void {
  const seats: [number, number][] = [[0.085, 0.03], [-0.085, -0.01], [0.0, 0.095], [0.01, -0.09]], r = 0.15, rim = 0.255, top = 0.33;
  m.add(x - r, y - r, 0, x + r, y + r, 0.35, (p) => {
    const lamp = staffLit(p) ? 0.3 : 0;
    inOrder(p, [
      [x, y, () => {
        p.line(x, y, 0, x, y, 0.08, p.col('#3b3f45'), Math.max(1, p.B * 0.009)); p.disc(x, y, 0.085, 0.058, shine(p, '#f7f3ea', 1, lamp));
        const at: number[] = []; for (const [a, b] of seats.slice(0, guests)) at.push(p.X(x + a * 0.4, y + b * 0.4), p.Y(x + a * 0.4, y + b * 0.4, 0.102));
        specks(p, at, 0.0095, shine(p, '#8c1f3f', 1, lamp * 1.6), 1.3); p.line(x, y, 0.085, x, y, top, p.col('#8a6a48'), Math.max(1, p.B * 0.009));
      }],
      ...seats.slice(0, guests).map(([a, b], k) => [x + a, y + b, () => worker(p, x + a, y + b, 0.035, seed + k * 7, { seat: true, h: 0.18, brim: (seed + k) % 3 === 0 ? '#f4e3b0' : undefined })] as const),
    ]);
    if (!open) { p.poly([x - 0.018, y, 0.15, x + 0.018, y, 0.15, x, y, top], p.col(hex, 0.8)); return; }
    const n = 8, wedge = Array.from({ length: n }, (_, k) => { const a = (k + 0.5) / n * TAU; return [k, near(p, Math.cos(a), Math.sin(a)) - near(p, 0, 0), Math.cos(a), Math.sin(a)] as const; }).sort((a, b) => a[1] - b[1]);
    for (const [k, , ca, sa] of wedge) {
      const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, lean = (p.Bv(ca, sa) - p.Bv(0, 0)) - (p.A(ca, sa) - p.A(0, 0));
      p.poly([x, y, top, x + Math.cos(a0) * r, y + Math.sin(a0) * r, rim, x + Math.cos(a1) * r, y + Math.sin(a1) * r, rim], shine(p, k % 2 ? '#fbf6ea' : hex, 0.92 + 0.1 * lean, lamp));
    }
  });
  m.softShadow(x, y, r * 0.85, 0.3);
}

// Bocce on a strip of sand: four throws and a small white ball.
function bocce(m: DistrictModel, x: number, y: number, turn: number): void {
  const w = 0.92, d = 0.2;
  m.add(x, y, 0, x + w, y + d, 0.03, (p) => {
    p.box(x, y, 0, w, d, 0.022, '#a87d52', { top: '#eadcb6' }); p.flat(x + 0.012, y + 0.012, 0.0225, w - 0.024, d - 0.024, p.col('#eadcb6'));
    const roll = turn < 0.5 ? turn * 2 : 1, at = (u: number, v: number): [number, number] => [p.X(x + u, y + v), p.Y(x + u, y + v, 0.034)];
    for (const [u, v, hex] of [[0.66, 0.08, '#c8322f'], [0.72, 0.14, '#2f7f4f'], [0.79, 0.07, '#c8322f'], [0.7, 0.045, '#2f7f4f'], [0.2 + 0.4 * roll, 0.11, '#c8322f']] as const) { const [X, Y] = at(u, v); ball(p, X, Y, 0.016 * p.S, ['#ffffff', hex, hex]); }
    specks(p, at(0.75, 0.1), 0.009, p.col('#ffffff'));
  });
}

// ---- The modern winery ---------------------------------------------------------------------------

const EARTH = ['#c98f5e', '#b8794c', '#d4a274', '#c08256', '#dcb088', '#ad6f45'] as const;
// Rammed earth: the wall laid up in uneven bands of clay.
function strata(p: Painter, s: Side, pl: number, lo: number, hi: number, z0: number, z1: number, seed: number): void {
  const f = p.shadeOf(s), on = onFace(s, pl, 0.001), n = Math.max(3, Math.round((z1 - z0) / 0.04));
  for (let k = 0; k < n; k++) {
    const za = z0 + (z1 - z0) * k / n, v: number[] = [], wave = (u: number, q: number): number => (q === 0 || q === n ? 0 : 0.008 * Math.sin(u * 7 + q * 2.1 + seed)); 
    for (let j = 0; j <= 6; j++) { const u = lo + (hi - lo) * j / 6; v.push(...on(u, za + wave(u, k))); }
    for (let j = 6; j >= 0; j--) { const u = lo + (hi - lo) * j / 6; v.push(...on(u, z0 + (z1 - z0) * (k + 1) / n + wave(u, k + 1))); }
    p.poly(v, p.col(EARTH[(k * 5 + seed) % 6], f));
  }
}

function earthWinery(m: DistrictModel, x: number, y: number, st: Stage): void {
  const w = 1.02, d = 0.62, h = 0.34;
  // The cellar end in rammed earth, and a glass hall of casks beside it.
  m.box(x, y, 0, 0.36, d, h, EARTH[0], { faces: allSides((p, s) => { const [pl, lo, hi] = span(s, x, y, 0.36, d); strata(p, s, pl, lo, hi, 0, h, 2); if (s === 's') { const on = staffLit(p) && !st.closed; p.wall(s, pl, lo + 0.11, lo + 0.25, 0, 0.2, st.closed ? p.col('#5b3f2c', p.shadeOf(s)) : on ? p.lit('#ffcb74') : p.col('#3a2c24', p.shadeOf(s))); } }) });
  const gx = x + 0.36, gw = w - 0.36;
  m.box(gx, y, 0, gw, d, h, '#3b4248', { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, gx, y, gw, d), f = p.shadeOf(s), on = staffLit(p) && !st.closed, n = Math.round((hi - lo) / 0.11), at = onFace(s, pl, 0.002);
    p.wall(s, pl, lo + 0.008, hi - 0.008, 0.012, h - 0.012, on ? p.lit('#ffd78c', f + 0.08) : st.closed ? p.col('#4f6672', f) : p.col('#93b7c2', f));
    if (!st.closed) for (let r = 0; r < 4; r++) for (let c = 0; c < Math.floor((hi - lo - 0.05) / 0.074); c++) { const u = lo + 0.055 + c * 0.074, z = 0.046 + r * 0.066, v: number[] = [], q: number[] = []; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; v.push(...at(u + Math.cos(a) * 0.031, z + Math.sin(a) * 0.031)); q.push(...at(u + Math.cos(a) * 0.022, z + Math.sin(a) * 0.022)); } p.poly(v, on ? p.lit('#8a4f24') : p.col('#7a553a', f)); p.poly(q, on ? p.lit('#c98540') : p.col('#a87a50', f)); }
    if (!on && !st.closed) { const v = [...at(lo + 0.02, h - 0.02), ...at(lo + (hi - lo) * 0.34, h - 0.02), ...at(lo + (hi - lo) * 0.12, 0.02), ...at(lo + 0.02, 0.02)]; p.poly(v, 'rgba(255,255,255,0.22)'); }
    for (let k = 0; k <= n; k++) { const u = lo + 0.006 + (hi - lo - 0.012) * k / n; p.line(...at(u, 0), ...at(u, h), p.col('#2b3136', f + 0.15), Math.max(0.9, p.B * 0.009)); }
  }) });
  m.mark(x, y, w, d, h);
  // One long roof floats over both, planted with grasses, out over the terrace.
  m.add(x - 0.1, y, h, x + w + 0.12, y + d + 0.1, h + 0.09, (p) => {
    const rx = x - 0.1, ry = y - 0.02, rw = w + 0.22, rd = d + 0.12; p.box(rx, ry, h, rw, rd, 0.036, '#efe9dc', { top: '#d9d2c2' });
    p.flat(rx + 0.04, ry + 0.04, h + 0.037, rw - 0.08, rd - 0.08, p.col(st.closed ? '#a9a06a' : st.n === 1 ? '#b9b25c' : '#8fbf5f'));
    const g = ctx(p), tufts = Array.from({ length: 90 }, (_, k) => [rx + 0.06 + (rw - 0.12) * hash01(k, 1, 33), ry + 0.06 + (rd - 0.12) * hash01(k, 2, 33), k] as const).sort((a, b) => near(p, a[0], a[1]) - near(p, b[0], b[1])); g.lineWidth = Math.max(0.6, p.B * 0.006);
    for (const [a, b, k] of tufts) { const X = p.X(a, b), Y = p.Y(a, b, h + 0.037), q = 0.02 * p.S; g.strokeStyle = p.col(k % 5 === 0 ? '#e9d98a' : st.closed ? '#8f8a55' : k % 2 ? '#6fa34a' : '#a5cf70'); g.beginPath(); for (const e of [-0.6, 0, 0.6]) { g.moveTo(X, Y); g.lineTo(X + e * q, Y - q * (1.1 - 0.3 * Math.abs(e))); } g.stroke(); }
  });
  for (const a of [x - 0.07, x + 0.36, x + w + 0.085]) { const b = y + d + 0.075; m.add(a - 0.01, b - 0.01, 0, a + 0.01, b + 0.01, h, (p) => p.line(a, b, 0, a, b, h, p.col('#3b4248'), Math.max(1, p.B * 0.012))); }
  // A blade of earth stands up through the roof line, taller than everything.
  const bx = x + w + 0.13, bw = 0.085, by = y, bd = d + 0.3, bh = 0.66;
  m.box(bx, by, 0, bw, bd, bh, EARTH[1], { top: '#dcb088', faces: allSides((p, s) => { const [pl, lo, hi] = span(s, bx, by, bw, bd); strata(p, s, pl, lo, hi, 0, bh, 4); if (staffLit(p) && !st.closed) { const g = ctx(p), at = onFace(s, pl, 0.003), [ax, ay] = at((lo + hi) / 2, 0), gr = g.createLinearGradient(0, p.Y(ax, ay, 0), 0, p.Y(ax, ay, bh)); gr.addColorStop(0, 'rgba(255,186,98,0.7)'); gr.addColorStop(1, 'rgba(255,186,98,0)'); p.poly([...at(lo, 0), ...at(hi, 0), ...at(hi, bh), ...at(lo, bh)], gr as unknown as string); } }) });
  m.mark(bx, by, bw, bd, bh);
}

// The smooth hill: how high the ground is at y, and the ground itself in bands across the lot.
const FOOT = 1.24, BANDS = 6, TOP = 0.04, slope = (y: number): number => Math.max(0, FOOT - y) * 0.35;
function hillside(m: DistrictModel, st: Stage, look: Vine): void {
  const n = BANDS, x0 = 0.03, x1 = 2.97, top = TOP, grass = st.closed ? ['#b7b47c', '#aeab74'] : st.n === 1 ? ['#b3c468', '#a9bb60'] : ['#9bcd69', '#8fc45f'];
  for (let k = 0; k < n; k++) {
    const a = top + (FOOT - top) * k / n, b = top + (FOOT - top) * (k + 1) / n, za = slope(a), zb = slope(b);
    m.add(x0, a, 0, x1, b, za, (p) => {
      if (!k && p.visible('n')) { p.poly([x0, a, 0, x1, a, 0, x1, a, za, x0, a, za], p.col('#8fae5c', p.shadeOf('n'))); for (let j = 0; j < 16; j++) { const X = p.X(x0 + 0.1 + j * 0.18, a), Y = p.Y(x0 + 0.1 + j * 0.18, a, 0.05 + 0.24 * hash01(j, 1, 9)); ball(p, X, Y, 0.045 * p.S, ['#a5cf70', '#7fae52', '#5b8a41']); } }
      for (const [s, x] of [['e', x1], ['w', x0]] as const) if (p.visible(s)) {
        // The cut side of the hill: turf, and the clay under it in layers.
        const f = p.shadeOf(s), layer = (d0: number, d1: number, hex: string): void => p.poly([x, a, Math.max(0, za - d0), x, b, Math.max(0, zb - d0), x, b, Math.max(0, zb - d1), x, a, Math.max(0, za - d1)], p.col(hex, f));
        layer(0, 1, '#b5905f'); layer(0.03, 0.075, '#9c7850'); layer(0.14, 0.17, '#c7a473'); layer(0.24, 0.3, '#a68157'); layer(0, 0.032, grass[1]);
        const at: number[] = []; for (let j = 0; j < 5; j++) { const y = a + (b - a) * hash01(j, k, 5), z = slope(y) * (0.1 + 0.65 * hash01(j, k, 6)); at.push(p.X(x, y), p.Y(x, y, z)); } specks(p, at, 0.013, p.col('#d8c29a', f), 0.7);
      }
      p.poly([x0, a, za, x1, a, za, x1, b, zb, x0, b, zb], p.col(grass[0]));
      for (let j = 0; j < ROWS.length; j++) { const u = ROWS[j]; p.poly([u - 0.035, a, za + 0.001, u + 0.035, a, za + 0.001, u + 0.035, b, zb + 0.001, u - 0.035, b, zb + 0.001], p.col(look === 'bare' ? '#9a7650' : '#a98a5c')); }
    });
    m.mass.push([x0, a, x1 - x0, b - a, (za + zb) / 2]);
  }
}
const ROWS = Array.from({ length: 9 }, (_, k) => 1.52 + k * 0.17);

// ---- What happens on the lot ----------------------------------------------------------------------

// A vintner behind a yellow drum fan as tall as they are, tipped back to face the sky.
function skyFan(m: DistrictModel, x: number, y: number, seed: number, turn: number): void {
  m.add(x - 0.1, y - 0.12, 0, x + 0.1, y + 0.1, 0.56, (p) => {
    const g = ctx(p), zc = 0.34, r = 0.125, tilt = 0.72, front = p.visible('s'), yellow = '#ffcf1f', lamp = staffLit(p) ? 0.35 : 0;
    // The drum's open face looks up and out over the street.
    const at = (a: number, q: number, out = 0): [number, number, number] => { const u = Math.cos(a) * q, v = Math.sin(a) * q; return [x + u, y - v * Math.sin(tilt) + out * Math.cos(tilt), zc + v * Math.cos(tilt) + out * Math.sin(tilt)]; };
    const ring = (q: number, out: number): number[] => { const v: number[] = []; for (let k = 0; k < 22; k++) v.push(...at(k / 22 * TAU, q, out)); return v; };
    const stand = (): void => { const lw = Math.max(1.2, p.B * 0.015), c = shine(p, '#4a5058', 1, lamp); p.line(x - 0.1, y + 0.02, 0, x - 0.1, y + 0.01, zc, c, lw); p.line(x + 0.1, y + 0.02, 0, x + 0.1, y + 0.01, zc, c, lw); p.line(x - 0.1, y - 0.05, 0.01, x - 0.1, y + 0.08, 0.01, c, lw); p.line(x + 0.1, y - 0.05, 0.01, x + 0.1, y + 0.08, 0.01, c, lw); p.line(x - 0.1, y + 0.015, 0.05, x + 0.1, y + 0.015, 0.05, c, lw); };
    const drum = (): void => {
      const back = ring(r, -0.05), fr = ring(r, 0.05), hull = [...Array(22).keys()];
      for (const k of hull.sort((a, b) => near(p, fr[a * 3], fr[a * 3 + 1]) - near(p, fr[b * 3], fr[b * 3 + 1]))) { const j = (k + 1) % 22; p.poly([back[k * 3], back[k * 3 + 1], back[k * 3 + 2], back[j * 3], back[j * 3 + 1], back[j * 3 + 2], fr[j * 3], fr[j * 3 + 1], fr[j * 3 + 2], fr[k * 3], fr[k * 3 + 1], fr[k * 3 + 2]], shine(p, yellow, 0.78 + 0.26 * Math.max(0, Math.sin(k / 22 * TAU)), lamp)); }
      p.poly(front ? fr : back, shine(p, front ? '#3b4148' : '#e0b012', 1, lamp));
      if (front) for (let k = 0; k < 4; k++) { const a0 = (k / 4 + turn / 4) * TAU, v = [...at(a0, 0.012, 0.03)]; for (let j = 0; j <= 4; j++) v.push(...at(a0 + 0.15 + j * 0.17, r * 0.88, 0.03)); p.poly(v, shine(p, '#e6ebee', 1, lamp)); }
      g.lineJoin = 'round'; const lw = Math.max(0.6, p.B * 0.0055); for (const q of [0.35, 0.68]) p.strokePoly(ring(r * q, front ? 0.052 : -0.052), shine(p, yellow, 1, lamp, 0.9), lw, true);
      for (let k = 0; k < 8; k++) p.line(...at(k / 8 * TAU, 0.01, front ? 0.052 : -0.052), ...at(k / 8 * TAU, r, front ? 0.052 : -0.052), shine(p, yellow, 1, lamp, 0.85), lw);
      p.strokePoly(front ? fr : back, shine(p, yellow, 1.08, lamp), Math.max(1.4, p.B * 0.019), true); const [hx, hy, hz] = at(0, 0, front ? 0.055 : -0.055); p.disc(hx, hy, hz, 0.018, shine(p, '#d8443a', 1, lamp));
    };
    const person = (): void => worker(p, x + 0.02, y - 0.09, 0, seed, { shirt: '#f7f3ea', apron: '#7a2340', reach: [x - 0.09, y - 0.04, 0.27, x + 0.09, y - 0.04, 0.27], h: 0.21 });
    if (front) { person(); stand(); drum(); } else { stand(); drum(); person(); }
    // The breeze going up.
    g.strokeStyle = shine(p, '#ffffff', 1, 0.3, 0.75); g.lineWidth = Math.max(0.8, p.B * 0.008); g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const t = (turn + k / 3) % 1, a: [number, number, number] = at(k * 2.1, r * 0.55, 0.09 + 0.12 * t), X = p.X(a[0], a[1]), Y = p.Y(...a), q = 0.022 * p.B; g.globalAlpha = 0.9 * (1 - t); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X - q, Y - q * 0.9, X, Y - q * 1.7); g.quadraticCurveTo(X + q, Y - q * 2.5, X, Y - q * 3.3); g.stroke(); }
    g.globalAlpha = 1; g.lineCap = 'butt';
  });
}

// The smoke that has blown over, broken up and sent on its way above each fan.
function driftingSmoke(m: DistrictModel, xs: readonly number[], y: number, turn: number): void {
  m.add(0.2, 0.2, 1.17, 2.9, 2.98, 1.2, (p) => {
    const g = ctx(p);
    xs.forEach((x, c) => { for (let k = 0; k < 5; k++) {
      const t = (turn + k / 5 + c * 0.13) % 1, a = Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)), X = p.X(x, y) + Math.sin(k * 2.4 + c) * 0.05 * p.B * (0.6 + t), Y = p.Y(x, y, 0.6 + 0.52 * t), R = (0.035 + 0.055 * t) * p.S;
      g.fillStyle = shine(p, '#7d858d', 1, 0, 0.55 * a); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill(); g.fillStyle = shine(p, '#b9c0c6', 1, 0, 0.5 * a); g.beginPath(); g.arc(X - R * 0.28, Y - R * 0.3, R * 0.6, 0, TAU); g.fill();
    } });
  });
}

const HOT = '#ff4f9e';
// The party bus: white, hearts down the side, colored lights behind dark glass, balloons at the back.
function partyBus(m: DistrictModel, x: number, y: number, turn: number): void {
  const L = 0.96, W = 0.23, z0 = 0.045, H = 0.27;
  m.add(x, y, 0, x + L, y + W, 0.36, (p) => {
    const g = ctx(p);
    if (p.night) { const X = p.X(x + L / 2, y + W / 2), Y = p.Y(x + L / 2, y + W / 2, 0) * 2, R = 0.62 * p.S; g.save(); g.scale(1, 0.5); const gr = g.createRadialGradient(X, Y, 0, X, Y, R); gr.addColorStop(0, 'rgba(255,60,160,0.75)'); gr.addColorStop(1, 'rgba(255,60,160,0)'); g.fillStyle = gr; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill(); g.restore(); }
    p.box(x + 0.012, y + 0.012, 0.012, L - 0.024, W - 0.024, z0, '#3b3f45');
    p.box(x, y, z0, L, W, H, '#fdfcfa', { top: '#ffffff', faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, L, W), f = q.shadeOf(s), long = s === 'n' || s === 's', at = onFace(s, pl, 0.003);
      q.wall(s, pl, lo, hi, z0 + 0.105, z0 + 0.118, shine(q, HOT, f, 0.6));
      q.wall(s, pl, lo + 0.02, hi - 0.02, z0 + 0.13, z0 + 0.235, q.night ? '#3a1240' : q.col('#2c2333', f + 0.1));
      if (long) {
        // The dancing inside.
        for (let k = 0; k < 9; k++) { const u = lo + 0.07 + k * 0.102, hue = ['#ff5fb0', '#5fd0ff', '#ffe066', '#b98bff'][(k + Math.floor(turn * 4)) & 3]; q.wall(s, pl, u - 0.042, u + 0.042, z0 + 0.138, z0 + 0.227, q.night ? hue : q.rgba(hue, 0.42)); const dip = 0.012 * sway(turn, k); q.wall(s, pl, u - 0.014, u + 0.014, z0 + 0.138, z0 + 0.175 + dip, q.night ? '#2a0f30' : q.col('#1d1622')); const [hx, hy, hz] = at(u, z0 + 0.187 + dip); specks(q, [q.X(hx, hy), q.Y(hx, hy, hz)], 0.0135, q.night ? '#2a0f30' : q.col('#1d1622')); }
        for (let k = 0; k < 4; k++) wallHeart(q, s, pl, lo + 0.16 + k * 0.215, z0 + 0.052, 0.036, shine(q, HOT, f + 0.08, 0.6));
        for (const u of [lo + 0.16, hi - 0.16]) { const v: number[] = [], c: number[] = []; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; v.push(...at(u + Math.cos(a) * 0.044, 0.046 + Math.sin(a) * 0.046)); c.push(...at(u + Math.cos(a) * 0.022, 0.046 + Math.sin(a) * 0.023)); } q.poly(v, q.col('#23262b')); q.poly(c, shine(q, '#ffd0e6', 1, 0.3)); }
      } else if (s === 'w') { q.wall(s, pl, lo + 0.02, hi - 0.02, z0 + 0.12, z0 + 0.24, q.night ? '#3a2a4a' : q.col('#7fa6c0', f)); for (const u of [lo + 0.035, hi - 0.035]) q.wall(s, pl, u - 0.018, u + 0.018, z0 + 0.03, z0 + 0.055, q.night ? '#fff3c4' : q.col('#fdf6df')); }
    }) });
    // Lights chasing round the roof.
    for (let k = 0; k < 14; k++) { const u = x + 0.03 + k * (L - 0.06) / 13, v = p.visible('s') ? y + W - 0.008 : y + 0.008, on = (k + Math.floor(turn * 4)) % 2 === 0; if (p.night && on) glowAt(p, u, v, z0 + H, 0.05, HOT, 0.6); specks(p, [p.X(u, v), p.Y(u, v, z0 + H + 0.004)], 0.0095, p.night ? (on ? '#ffd9ec' : '#b03a78') : p.col(on ? HOT : '#ffd0e6')); }
  });
  m.mark(x, y, L, W, 0.32);
  m.add(x + L, y + 0.03, 0.2, x + L + 0.13, y + W - 0.03, 0.62, (p) => {
    const X0 = p.X(x + L, y + W / 2), Y0 = p.Y(x + L, y + W / 2, 0.25), g = ctx(p); g.strokeStyle = p.rgba('#ffffff', 0.8); g.lineWidth = Math.max(0.5, p.B * 0.004);
    [['#ff8fc4', 0.03, 0.5], ['#ffffff', 0.09, 0.46], [HOT, 0.065, 0.57], ['#ffc2de', 0.11, 0.55]].forEach(([hex, dx, z], k) => { const X = p.X(x + L + (dx as number), y + W * (0.3 + 0.13 * k)) + 0.005 * p.B * sway(turn, k), Y = p.Y(x + L + (dx as number), y + W * (0.3 + 0.13 * k), z as number), R = 0.036 * p.S; g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X, Y + R); g.stroke(); ball(p, X, Y, R, ['#ffffff', hex as string, hex as string], 0.3); });
  });
}

// The party itself: white dresses, pink sashes, pink hats, one veil, and glasses in the air.
function bachelorettes(m: DistrictModel, spots: readonly (readonly [number, number])[], turn: number, z = 0): void {
  spots.forEach(([x, y], k) => {
    const hop = 0.028 * Math.max(0, sway(turn, k + 3)), up = 0.24 + 0.02 * sway(turn, k);
    m.add(x - 0.03, y - 0.03, z, x + 0.03, y + 0.03, z + 0.3, (p) => {
      worker(p, x, y, z + hop, k * 17 + 4, { shirt: '#fffdfd', legs: '#e9b48e', sash: HOT, brim: k ? HOT : undefined, veil: !k, h: 0.2, reach: [x + 0.045, y - 0.02, z + hop + up, ...(k % 3 ? [] : [x - 0.05, y + 0.02, z + hop + up])] });
      const X = p.X(x + 0.045, y - 0.02), Y = p.Y(x + 0.045, y - 0.02, z + hop + up + 0.012); specks(p, [X, Y], 0.0115, shine(p, '#ffe08a', 1, 0.4), 1.4);
      if (!k) { const g = ctx(p), H = 0.2 * p.zk, cx = p.X(x, y), top = p.Y(x, y, z + hop) - H * 1.0; g.fillStyle = shine(p, '#ffd84a', 1, 0.4); g.beginPath(); g.moveTo(cx - H * 0.12, top); g.lineTo(cx - H * 0.13, top - H * 0.15); g.lineTo(cx - H * 0.05, top - H * 0.06); g.lineTo(cx, top - H * 0.18); g.lineTo(cx + H * 0.05, top - H * 0.06); g.lineTo(cx + H * 0.13, top - H * 0.15); g.lineTo(cx + H * 0.12, top); g.closePath(); g.fill(); }
    });
  });
}
// The one who lay down for a minute, along x, hat over her face, one shoe off.
function asleep(m: DistrictModel, x: number, y: number, z: number, turn: number): void {
  m.add(x, y - 0.035, z, x + 0.25, y + 0.035, z + 0.07, (p) => {
    const w = Math.max(1.5, p.B * 0.032), br = 0.004 * Math.sin(turn * TAU), g = ctx(p); g.lineCap = 'round';
    for (const v of [-0.012, 0.014]) p.line(x + 0.15, y + v, z + 0.018, x + 0.24, y + v * 1.6, z + 0.014, p.col('#e9b48e'), w * 0.42);
    p.line(x + 0.075, y, z + 0.026 + br, x + 0.155, y, z + 0.024, p.col('#fffdfd'), w * 1.25); p.line(x + 0.08, y - 0.014, z + 0.034 + br, x + 0.13, y + 0.016, z + 0.034 + br, shine(p, HOT, 1, 0.3), w * 0.5);
    p.line(x + 0.085, y + 0.02, z + 0.02, x + 0.05, y + 0.05, z + 0.01, p.col('#e9b48e'), w * 0.36); g.lineCap = 'butt';
    p.disc(x + 0.045, y, z + 0.024, 0.026, p.col('#6b4423')); p.disc(x + 0.045, y, z + 0.036, 0.046, shine(p, HOT, 0.95, 0.3)); const X = p.X(x + 0.045, y), Y = p.Y(x + 0.045, y, z + 0.04), R = 0.026 * p.S; g.fillStyle = shine(p, HOT, 1.08, 0.3); g.beginPath(); g.ellipse(X, Y, R, R * 0.95, 0, Math.PI, TAU); g.fill();
    specks(p, [p.X(x + 0.25, y + 0.03), p.Y(x + 0.25, y + 0.03, z + 0.008)], 0.011, shine(p, HOT, 0.9, 0.3), 0.6);
    p.line(x + 0.115, y - 0.034, z + 0.012, x + 0.165, y - 0.034, z + 0.012, p.col('#2f6b4a'), w * 0.45);
  });
}

function vineyard(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn, scene } = now, look: Vine = st.closed ? 'bare' : st.event ? 'feast' : st.n === 1 ? 'ripe' : 'leaf', ripe = st.n === 1, wine = '#8c2f45';
  const drive = v ? 1.34 : 0.52, patio: readonly [number, number, number, number] = v ? [0.14, 1.9, 1.06, 0.72] : [1.1, 1.84, 1.12, 0.62];
  lot(m, st.closed ? '#b7b882' : ripe ? '#a9c465' : '#95cc68', (p) => {
    const gravel = p.col('#e3d8bd');
    if (v) trail(p, [drive, 2.94, drive, 2.1], 0.2, 0.0045, gravel); else { trail(p, [drive, 2.94, drive, 1.86], 0.27, 0.0045, gravel); trail(p, [drive, 1.98, 2.86, 1.76], 0.15, 0.0042, gravel); }
    const [x, y, w, d] = patio; p.flat(x, y, 0.005, w, d, p.col('#d9cdb4')); for (let i = 0; i < Math.round(w / 0.14); i++) for (let j = 0; j < Math.round(d / 0.14); j++) if ((i * 3 + j * 5) % 4 < 2) p.flat(x + i * 0.14 + 0.004, y + j * 0.14 + 0.004, 0.0055, 0.132, 0.132, p.col((i + j) % 3 ? '#e6dcc6' : '#cbbd9f'));
  });
  if (v) hillside(m, st, look); else terraces(m, look, st);
  if (v) {
    earthWinery(m, 0.14, 1.24, st);
    // Rows straight up the hill and out onto the flat, with room left for the table. Each length
    // sits within one band of the slope, so that they sort.
    const cuts = [TOP + 0.03, ...Array.from({ length: BANDS }, (_, k) => TOP + (FOOT - TOP) * (k + 1) / BANDS), ...[1, 2, 3, 4].map((k) => FOOT + (2.5 - FOOT) * k / 4)], lit = (j: number, k: number): number => (st.event && k > 5 && j > 1 && j < 6 ? 0.35 : 0);
    ROWS.forEach((x, j) => { for (let k = 0; k + 1 < cuts.length; k++) { const a = cuts[k], b = cuts[k + 1]; if (st.event && (j === 3 || j === 4) && k > 5) continue; m.add(x - 0.03, a, slope(b), x + 0.03, b, slope(a) + 0.17, (p) => vineRow(p, x, a, x, b, (t) => slope(a + (b - a) * t), look, j * 31 + k * 7, (k === 0 ? 1 : 0) | 2, staffLit(p) ? lit(j, k) : 0)); } });
    for (const [x, y, s, k] of [[0.3, 0.33, 1.1, 3], [0.72, 0.17, 1.2, 8], [1.12, 0.36, 1.0, 5], [0.5, 0.76, 1.0, 12]]) olive(m, x, y, s, k, slope(y + 0.045));
    if (scene === 0) for (const [x, y, k] of [[0.18, 2.84, 2], [2.86, 2.72, 7]]) olive(m, x, y, 0.95, k);
  } else {
    stoneWinery(m, 0.12, 0.88, st);
    for (const [x, y, h, k] of [[0.24, 2.02, 0.56, 1], [0.8, 2.08, 0.54, 2], [0.24, 2.34, 0.58, 3], [0.8, 2.4, 0.56, 4], ...(scene === 2 ? [] : [[0.24, 2.7, 0.55, 5], [0.8, 2.74, 0.57, 6]])]) cypress(m, x, y, h, k);
    cypress(m, 0.9, 0.2, 0.62, 7); cypress(m, 0.14, 0.2, 0.6, 8);
    if (scene !== 1) for (const [x, y, k] of [[2.64, 2.22, 3], [2.88, 2.5, 8], [2.66, 2.82, 5]]) olive(m, x, y, 0.95, k);
    barrelStack(m, 1.02, 1.5, 2, 2, true);
  }
  // Umbrellas on the terrace, closed up in winter. The party takes the middle one's place.
  const [px, py] = patio, tops = [wine, '#e9b04f', wine], tables: [number, number][] = v ? [[0.2, 0.5], [0.55, 0.5], [0.9, 0.5]] : [[0.2, 0.2], [0.58, 0.2], [0.96, 0.2]];
  const party = scene === 2 && !st.closed;
  tables.forEach(([dx, dy], k) => { if (!party || k !== 1) tasting(m, px + dx, py + dy - (party && !v ? 0.03 : 0), party ? HOT : tops[k], k * 11 + 5, st.closed || party ? 0 : ripe || st.event ? 4 : k === 1 ? 2 : 3, !st.closed); });
  m.pool(px + 0.5, py + 0.25, 0.75, 0.42, true); m.pool(drive, v ? 2.1 : 2.0, 0.45, 0.4, true);
  if (!st.closed) bulbs(m, v ? [[0.16, 2.64], [0.68, 2.64], [1.18, 2.64]] : [[1.12, 2.44], [1.66, 2.44], [2.2, 2.44]], 0, 0.42);
  if (st.event) {
    if (v) { feastTable(m, 1.36, 2.56, 2.115, 0, false, turn); bulbs(m, [[1.95, 1.38], [1.95, 1.96], [1.95, 2.54]], 0, 0.42); }
    else { feastTable(m, 1.24, 2.84, 1.53, 0.085, true, turn); bulbs(m, [[1.2, 1.405], [2.04, 1.405], [2.88, 1.405]], 0.085, 0.44); }
  }
  if (ripe) {
    if (scene === 0) treading(m, v ? 0.66 : 2.4, v ? 2.83 : 2.16, turn);
    if (!v) tractor(m, 2.26, 1.8, 0, '#d8443a', turn); else if (scene === 0) tractor(m, 2.14, 2.72, 0, '#d8443a', turn);
    const rows: [number, number, number, number][] = v ? [[1.6, 1.34, 0, 3], [1.95, 1.75, 0, 8], [2.29, 0.94, 0, 14], [2.46, 1.9, 0, 21], [2.63, 0.73, 0, 27]] : [[1.4, 1.46, 0.085, 3], [2.1, 1.46, 0.085, 8], [1.75, 1.14, 0.17, 14], [2.5, 1.14, 0.17, 21], [2.0, 0.82, 0.255, 27], [2.7, 0.5, 0.34, 33]];
    for (const [x, y, z, k] of rows) put(m, x + (v ? 0.085 : 0), y, k, { brim: '#f0dc9a', reach: v ? [x + 0.03, y, slope(y) + 0.12] : [x, y - 0.05, z + 0.13] }, v ? slope(y) : z);
  }
  if (st.closed) return;
  if (scene === 1) { const xs = [1.06, 1.56, 2.06, 2.56]; xs.forEach((x, k) => skyFan(m, x, 2.82, 9 + k * 5, turn)); driftingSmoke(m, xs, 2.82, turn); }
  if (party) {
    partyBus(m, v ? 1.24 : 0.08, v ? 2.7 : 2.62, turn);
    bachelorettes(m, (v ? [[0.38, 0.24], [0.2, 0.26], [0.56, 0.4], [0.72, 0.22], [0.4, 0.64], [0.68, 0.62], [0.92, 0.24]] : [[0.46, 0.4], [0.2, 0.46], [0.62, 0.5], [0.44, 0.16], [0.78, 0.4], [0.96, 0.48], [0.68, 0.14], [0.32, 0.54]]).map(([dx, dy]) => [px + dx, py + dy] as const), turn);
    if (v) asleep(m, 2.44, 2.6, 0, turn); else asleep(m, 2.36, 1.605, 0.085, turn);
  } else if (scene === 0) {
    put(m, drive + (v ? 0.0 : 0.02), 2.5, 12); if (!st.event) put(m, drive + 0.08, 2.56, 27, { brim: '#f4e3b0' });
    // A slow game on the sand, whenever nobody is picking.
    if (!ripe) { const bx = v ? 1.86 : 1.3, by = v ? 2.7 : 2.62; bocce(m, bx, by, turn); put(m, bx - 0.05, by + 0.1, 33, { reach: [bx + 0.02, by + 0.1, 0.06 + 0.1 * Math.max(0, sway(turn, 1))] }); put(m, bx + 0.62, by + 0.25, 41, { brim: '#f4e3b0' }); put(m, bx + 0.74, by + 0.25, 58); }
  }
}

export const VINEYARD = defineDistrict({
  key: 'vineyard', name: 'Vineyard', family: 'farms', size: 3, height: 1.2, variants: 2, frames: 4, beat: 0.45, scenes: 3,
  stages: ['Green summer rows, a few guests tasting', 'Harvest: purple fruit, pickers and a tractor', 'Bare young vines', 'A long candlelit dinner between the rows'],
  front: 'The winery door, the tasting terrace and the drive face +y; the vines climb toward -y.',
  lit: 'staff',
  build: vineyard,
});

// ---- Corn Maze -----------------------------------------------------------------------------------

// A maze is its walls (each a block of corn over four corners, in turn), where people walk in it,
// and its dead ends. Both mazes can be solved: in at the front, and round to the tower.
interface Maze {
  readonly walls: readonly (readonly number[])[];
  readonly walk: readonly (readonly [number, number, number, number])[];   // a spot and the way along the path
  readonly ends: readonly (readonly [number, number])[];
}
const CORN_H = 0.165, YARD = { x0: 1.24, x1: 2.76, y: 3.5 } as const;

// Rings of corn round the tower, each with one way through, and a block across each path.
function ringMaze(): Maze {
  const C2 = 2, walls: number[][] = [], walk: [number, number, number, number][] = [], ends: [number, number][] = [], deg = Math.PI / 180;
  const pt = (r: number, a: number): [number, number] => [C2 + Math.cos(a) * r, C2 + Math.sin(a) * r];
  const block = (r0: number, r1: number, a0: number, a1: number): void => { walls.push([...pt(r0, a0), ...pt(r1, a0), ...pt(r1, a1), ...pt(r0, a1)]); };
  for (const [r0, r1, gap] of [[0.42, 0.58, 100], [0.88, 1.04, 300], [1.34, 1.5, 205]]) {
    const n = Math.round(TAU * r1 / 0.19), half = 0.15 / r0;
    for (let k = 0; k < n; k++) { const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, off = Math.abs(((a0 + a1) / 2 - gap * deg + Math.PI * 3) % TAU - Math.PI); if (off > half) block(r0, r1, a0, a1); }
  }
  for (const [r0, r1, at] of [[0.58, 0.88, 200], [1.04, 1.34, 120], [1.5, 1.8, 270]]) { const r = (r0 + r1) / 2, h = 0.08 / r; block(r0, r1, at * deg - h, at * deg + h); for (const s of [-1, 1]) ends.push(pt(r, at * deg + s * (h + 0.13 / r))); }
  // Beyond the last path the field is solid out to its edges, but for the yard at the front.
  const n = 64;
  for (let k = 0; k < n; k++) {
    const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, edge = (a: number): number => 1.95 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), [mx, my] = pt(edge((a0 + a1) / 2), (a0 + a1) / 2);
    if (my > 3.9 && mx > YARD.x0 && mx < YARD.x1) continue;
    const e0 = edge(a0), e1 = edge(a1), q = Math.max(1, Math.round((Math.max(e0, e1) - 1.8) / 0.24));
    for (let j = 0; j < q; j++) { const r = (e: number, i: number): number => 1.8 + (e - 1.8) * i / q; walls.push([...pt(r(e0, j), a0), ...pt(r(e0, j + 1), a0), ...pt(r(e1, j + 1), a1), ...pt(r(e1, j), a1)]); }
  }
  for (const [r, m] of [[0.73, 8], [1.19, 14], [1.65, 20]]) for (let k = 0; k < m; k++) { const a = (k + 0.4) / m * TAU, [x, y] = pt(r, a); if (![200, 120, 270].some((b, i) => [0.73, 1.19, 1.65][i] === r && Math.abs(((a - b * deg + Math.PI * 3) % TAU) - Math.PI) < 0.16 / r)) walk.push([x, y, -Math.sin(a), Math.cos(a)]); }
  return { walls, walk, ends };
}

// Square cells joined into one winding path. The same choices every time, so it never changes.
function squareMaze(): Maze {
  const N = 7, P = 0.52, T = 0.18, O = 0.09, walls: number[][] = [], walk: [number, number, number, number][] = [], ends: [number, number][] = [], open = new Set<string>(), seen = new Set<string>();
  const key = (i: number, j: number): string => i + ',' + j, yard = (i: number, j: number): boolean => j === 6 && i >= 2 && i <= 4, inside = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < N && j < N && !yard(i, j);
  const join = (a: string, b: string): void => { open.add(a + '|' + b); open.add(b + '|' + a); }, degree = new Map<string, number>(), more = (a: string): void => { degree.set(a, (degree.get(a) ?? 0) + 1); };
  const trail2: [number, number][] = [[3, 5]]; seen.add(key(3, 5)); seen.add(key(3, 3));
  while (trail2.length) {
    const [i, j] = trail2[trail2.length - 1], ways = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([a, b]) => inside(i + a, j + b) && !seen.has(key(i + a, j + b)));
    if (!ways.length) { trail2.pop(); continue; }
    const [a, b] = ways.sort((u, w) => hash01(i * 7 + j, u[0] * 3 + u[1], 41) - hash01(i * 7 + j, w[0] * 3 + w[1], 41))[0], next: [number, number] = [i + a, j + b];
    join(key(i, j), key(...next)); more(key(i, j)); more(key(...next)); seen.add(key(...next)); trail2.push(next);
  }
  join(key(3, 3), key(2, 3)); more(key(2, 3)); join(key(3, 5), key(3, 6));
  const box = (x: number, y: number, w: number, d: number): void => { walls.push([x, y, x + w, y, x + w, y + d, x, y + d]); }, has = new Set<string>();
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const across of [true, false]) {
    const [a, b, c, d] = across ? [i - 1, j, i, j] : [j, i - 1, j, i], outA = !inside(a, b) && !yard(a, b), outB = !inside(c, d) && !yard(c, d);
    if (open.has(key(a, b) + '|' + key(c, d)) || (yard(a, b) && (outB || yard(c, d))) || (yard(c, d) && outA)) continue;
    if (across) { box(O + i * P, O + j * P + T, T, P - T); has.add(i + ':' + j); has.add(i + ':' + (j + 1)); } else { box(O + j * P + T, O + i * P, P - T, T); has.add(j + ':' + i); has.add((j + 1) + ':' + i); }
  }
  for (const q of has) { const [i, j] = q.split(':').map(Number); box(O + i * P, O + j * P, T, T); }
  const mid = (i: number): number => O + T + (P - T) / 2 + i * P;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (!inside(i, j) || (i === 3 && j === 3)) continue;
    if (degree.get(key(i, j)) === 1 && !(i === 3 && j === 5)) ends.push([mid(i), mid(j)]);
    for (const [a, b] of [[1, 0], [0, 1]]) if (open.has(key(i, j) + '|' + key(i + a, j + b)) && !(i + a === 3 && j + b === 3)) walk.push([mid(i) + a * P / 2, mid(j) + b * P / 2, a, b]);
  }
  return { walls, walk, ends };
}
const MAZES: readonly Maze[] = [ringMaze(), squareMaze()];

interface Corn { side: readonly [string, string, string]; top: string; tassel: string; leaf: string }
const GREEN_CORN: Corn = { side: ['#33692f', '#4b8a38', '#74ab45'], top: '#93bf4e', tassel: '#ecd67e', leaf: '#a9d062' };
const GOLD_CORN: Corn = { side: ['#8a6527', '#b18436', '#d0a449'], top: '#dcb552', tassel: '#fae6a4', leaf: '#ecc968' };

// One block of standing corn: stalks up its near sides, leaves catching the light, tassels on top.
function cornBlock(p: Painter, q: readonly number[], corn: Corn, seed: number, lamp: number): void {
  const g = ctx(p), h = CORN_H, o0 = near(p, 0, 0), n = q.length / 2, tint = (hex: string, f: number, k = lamp): string => shine(p, hex, f, k), lw = Math.max(0.6, p.B * 0.006), spikes: number[] = [];
  for (let e = 0; e < n; e++) {
    const x0 = q[2 * e], y0 = q[2 * e + 1], x1 = q[(2 * e + 2) % (2 * n)], y1 = q[(2 * e + 3) % (2 * n)], nx = y1 - y0, ny = -(x1 - x0), len = Math.hypot(nx, ny);
    if (len < 1e-6 || near(p, nx, ny) - o0 <= 1e-6) continue;
    const a = Math.max(0, p.A(nx, ny) - p.A(0, 0)), b = Math.max(0, p.Bv(nx, ny) - p.Bv(0, 0)), f = (a * 0.74 + b * 0.98) / (a + b), at = (t: number, z: number): [number, number] => [p.X(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t), p.Y(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z)];
    [[0, 0.42], [0.4, 0.78], [0.76, 1]].forEach(([za, zb], k) => p.poly([x0, y0, za * h, x1, y1, za * h, x1, y1, zb * h, x0, y0, zb * h], tint(corn.side[k], f)));
    if (p.B < 48) continue;
    const m = Math.max(1, Math.round(len / 0.034)), dark: [number, number][] = [], light: [number, number][] = [];
    for (let k = 0; k < m; k++) { const t = (k + 0.25 + 0.5 * hash01(k, e, seed)) / m; dark.push(at(t, 0.004), at(t + 0.1 / m, h)); const z = h * (0.35 + 0.5 * hash01(k, e + 5, seed)), s = hash01(k, e + 9, seed) < 0.5 ? -1 : 1; light.push(at(t, z), at(Math.min(1, Math.max(0, t + s * 0.6 / m)), z - 0.022)); }
    g.lineWidth = lw; g.strokeStyle = tint(corn.side[0], f * 0.86); g.beginPath(); for (let k = 0; k < dark.length; k += 2) { g.moveTo(...dark[k]); g.lineTo(...dark[k + 1]); } g.stroke();
    g.strokeStyle = tint(corn.leaf, f); g.beginPath(); for (let k = 0; k < light.length; k += 2) { g.moveTo(...light[k]); g.lineTo(...light[k + 1]); } g.stroke();
  }
  const v: number[] = []; let cx = 0, cy = 0; for (let e = 0; e < n; e++) { v.push(q[2 * e], q[2 * e + 1], h); cx += q[2 * e] / n; cy += q[2 * e + 1] / n; }
  p.poly(v, tint(corn.top, 1.02, lamp * 0.6)); g.strokeStyle = tint(corn.top, 1.02, lamp * 0.6); g.lineWidth = Math.max(0.5, p.B * 0.004); g.stroke();
  // Tassels stand over the whole top, thickest at the middle of the row.
  const area = Math.abs((q[0] - q[4]) * (q[3] - q[7]) - (q[1] - q[5]) * (q[2] - q[6])) / 2, count = Math.max(2, Math.round(area * (p.B < 56 ? 160 : 420)));
  for (let k = 0; k < count; k++) { const u = hash01(k, 21, seed), w = hash01(k, 22, seed), s = 0.94, ax = q[0] + (q[2] - q[0]) * u, ay = q[1] + (q[3] - q[1]) * u, bx = q[6] + (q[4] - q[6]) * u, by = q[7] + (q[5] - q[7]) * u; spikes.push(cx + (ax + (bx - ax) * w - cx) * s, cy + (ay + (by - ay) * w - cy) * s); }
  g.strokeStyle = tint(corn.tassel, 1, lamp * 0.6); g.lineWidth = Math.max(0.7, p.B * 0.0085); g.beginPath();
  for (let k = 0; k < spikes.length; k += 2) { const X = p.X(spikes[k], spikes[k + 1]), Y = p.Y(spikes[k], spikes[k + 1], h); g.moveTo(X, Y + 0.004 * p.B); g.lineTo(X + (hash01(k, 23, seed) - 0.5) * 0.012 * p.B, Y - 0.017 * p.B); } g.stroke();
  g.strokeStyle = tint(corn.side[1], 0.95, lamp * 0.4); g.lineWidth = lw; g.beginPath(); for (let k = 0; k < spikes.length; k += 4) { const X = p.X(spikes[k], spikes[k + 1]), Y = p.Y(spikes[k], spikes[k + 1], h); g.moveTo(X + 0.008 * p.B, Y); g.lineTo(X + 0.015 * p.B, Y + 0.008 * p.B); } g.stroke();
}

// A pumpkin; after dark, on the night of the lanterns, it has a face and a candle in it.
function pumpkin(p: Painter, x: number, y: number, r: number, lit: boolean, z = 0): void {
  const g = ctx(p), X = p.X(x, y), R = r * p.S, Y = p.Y(x, y, z) - R * 0.62, k = lit ? 0.6 : 0;
  if (lit) glowAt(p, x, y, z + r * 0.6, r * 3.4, '#ffab3d', 0.5);
  if (!p.night) { g.fillStyle = 'rgba(40,30,10,0.22)'; g.beginPath(); g.ellipse(X + R * 0.3, Y + R * 0.6, R * 1.05, R * 0.4, 0, 0, TAU); g.fill(); }
  for (const [u, w, f] of [[-0.52, 0.52, 0.86], [0.52, 0.52, 0.72], [-0.26, 0.6, 1], [0.26, 0.6, 0.88], [0, 0.56, 1.08]]) { g.fillStyle = shine(p, '#ee8423', f, k); g.beginPath(); g.ellipse(X + u * R, Y, R * w, R * 0.7, 0, 0, TAU); g.fill(); }
  g.strokeStyle = shine(p, '#5f7a34', 1, k); g.lineWidth = Math.max(1, R * 0.2); g.beginPath(); g.moveTo(X, Y - R * 0.55); g.lineTo(X + R * 0.12, Y - R * 0.95); g.stroke();
  if (lit) { g.fillStyle = '#ffe88a'; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(X + s * R * 0.36 - R * 0.16, Y - R * 0.04); g.lineTo(X + s * R * 0.36 + R * 0.16, Y - R * 0.04); g.lineTo(X + s * R * 0.36, Y - R * 0.34); } g.moveTo(X - R * 0.5, Y + R * 0.16); g.quadraticCurveTo(X, Y + R * 0.56, X + R * 0.5, Y + R * 0.16); g.quadraticCurveTo(X, Y + R * 0.3, X - R * 0.5, Y + R * 0.16); g.fill(); }
}

// Square bales, tied with twine.
function baleBox(p: Painter, x: number, y: number, z: number, alongX: boolean, lamp = 0): void {
  const L = 0.15, W = 0.085, H = 0.07, w = alongX ? L : W, d = alongX ? W : L, r = p.vrect(x, y, w, d), c = (f: number, hex = '#dcb65e'): string => shine(p, hex, f, lamp);
  p.vquadL(r.b1, r.a0, r.a1, z, z + H, c(0.92)); p.vquadR(r.a1, r.b0, r.b1, z, z + H, c(0.74)); p.vflat(r.a0, r.b0, z + H, r.a1 - r.a0, r.b1 - r.b0, c(1.04, '#ecca74'));
  const lw = Math.max(0.6, p.B * 0.006), twine = c(0.8, '#a9803a');
  for (const t of [0.28, 0.72]) { const [ax, ay, bx, by] = alongX ? [x + L * t, y, x + L * t, y + W] : [x, y + L * t, x + W, y + L * t], front = near(p, ax, ay) > near(p, bx, by) ? [ax, ay] : [bx, by]; p.line(ax, ay, z + H + 0.001, bx, by, z + H + 0.001, twine, lw); p.line(front[0], front[1], z, front[0], front[1], z + H, twine, lw); }
}

// A flag that streams from the top of a pole.
function pennant(p: Painter, x: number, y: number, z0: number, z1: number, hex: string, turn: number): void {
  p.line(x, y, z0, x, y, z1, p.col('#6b4a2f'), Math.max(1, p.B * 0.011));
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z1), L = 0.15 * p.B, H = 0.062 * p.B, w = Math.sin(turn * TAU) * 0.012 * p.B;
  g.fillStyle = shine(p, hex, 1, staffLit(p) ? 0.4 : 0); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + L * 0.4, Y + H * 0.1 - w, X + L, Y + H * 0.5 + w); g.quadraticCurveTo(X + L * 0.4, Y + H * 0.92 - w, X, Y + H); g.closePath(); g.fill();
}

// The lookout in the middle: a round timber tower under a cone, or a square one with a cabin on top.
function lookoutTower(p: Painter, x: number, y: number, v: number, st: Stage, turn: number, lost: boolean): void {
  const lit = staffLit(p) && !st.closed, wood = (f: number): string => p.col('#a87d4e', f), lw = Math.max(1.3, p.B * 0.018), deck = 0.44, g = ctx(p), bits: Bit[] = [], r = v ? 0.13 : 0.15, legs = v ? 4 : 6;
  const leg = (k: number, z: number): [number, number, number] => { const a = (k + 0.5) / legs * TAU, q = r * (1.25 - 0.35 * z / deck) * (v ? 1.3 : 1); return [x + Math.cos(a) * q, y + Math.sin(a) * q, z]; };
  for (let k = 0; k < legs; k++) { const [a, b] = leg(k, 0), [c, d] = leg((k + 1) % legs, 0); bits.push([(a + c) / 2, (b + d) / 2, () => { p.line(...leg(k, 0), ...leg(k, deck), wood(0.95), lw); for (const [z0, z1] of [[0.03, deck / 2], [deck / 2, deck - 0.02]]) { p.line(...leg(k, z0), ...leg((k + 1) % legs, z1), wood(0.8), lw * 0.55); p.line(...leg((k + 1) % legs, z0), ...leg(k, z1), wood(0.8), lw * 0.55); } p.line(...leg(k, deck / 2), ...leg((k + 1) % legs, deck / 2), wood(0.86), lw * 0.6); }]); }
  // A ladder up through the middle.
  bits.push([x, y, () => { for (const s of [-0.018, 0.018]) p.line(x + s, y, 0, x + s, y, deck, wood(1.05), lw * 0.6); for (let z = 0.04; z < deck; z += 0.045) p.line(x - 0.018, y, z, x + 0.018, y, z, wood(1.05), lw * 0.5); }]);
  inOrder(p, bits);
  const R = r * 1.28, rail: Bit[] = [], n = v ? 4 : 12, corner = (k: number, q: number): [number, number] => { const a = (k + 0.5) / n * TAU, s = v ? q * 1.3 : q; return [x + Math.cos(a) * s, y + Math.sin(a) * s]; };
  const floor: number[] = [], under: number[] = []; for (let k = 0; k < n; k++) { const [a, b] = corner(k, R); floor.push(a, b, deck + 0.02); under.push(a, b, deck); } p.poly(under, p.col('#6b4a2f')); 
  for (let k = 0; k < n; k++) { const [a, b] = corner(k, R), [c, d] = corner(k + 1, R); if (near(p, d - b, -(c - a)) > near(p, 0, 0)) p.poly([a, b, deck, c, d, deck, c, d, deck + 0.02, a, b, deck + 0.02], wood(0.85)); } p.poly(floor, p.col('#c99a62'));
  for (let k = 0; k < n; k++) { const [a, b] = corner(k, R), [c, d] = corner(k + 1, R); rail.push([(a + c) / 2 * 1.0, (b + d) / 2, () => { for (const z of [0.055, 0.1]) p.line(a, b, deck + z, c, d, deck + z, p.col('#e9d3a4'), lw * 0.55); for (const t of v ? [0, 0.25, 0.5, 0.75] : [0]) p.line(a + (c - a) * t, b + (d - b) * t, deck + 0.02, a + (c - a) * t, b + (d - b) * t, deck + 0.1, p.col('#e9d3a4'), lw * 0.55); }]); }
  const top = v ? 0.67 : 0.65, rr = v ? 0.12 : 0.14;
  if (!st.closed) for (const [dx, dy, k] of lost ? [[0.1, 0.1, 71]] : [[0.09, 0.08, 71], [-0.09, 0.07, 44]]) rail.push([x + dx, y + dy, () => worker(p, x + dx, y + dy, deck + 0.02, k, { h: 0.18, hat: '#e2483f', shirt: '#f4f1ea', reach: lost ? [x + dx + 0.09 + 0.02 * sway(turn, 1), y + dy + 0.09, deck + 0.22, x + dx - 0.06, y + dy + 0.07, deck + 0.2] : [x + dx + 0.03, y + dy + 0.03, deck + 0.155] })]);
  if (v) {
    // The cabin: glass all round between corner posts.
    rail.push([x, y, () => p.box(x - 0.085, y - 0.085, deck + 0.02, 0.17, 0.17, top - deck - 0.02, '#c2512f', { faces: allSides((q, s) => { const [pl, lo, hi] = span(s, x - 0.085, y - 0.085, 0.17, 0.17); q.wall(s, pl, lo + 0.018, hi - 0.018, deck + 0.09, top - 0.02, lit ? q.lit('#ffdf96') : q.col('#8fb9cc', q.shadeOf(s))); q.line(...onWall(s, pl, (lo + hi) / 2), deck + 0.09, ...onWall(s, pl, (lo + hi) / 2), top - 0.02, q.col('#f4efe2', q.shadeOf(s)), Math.max(0.7, q.B * 0.007)); }) })]);
  } else for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * TAU, px = x + Math.cos(a) * rr * 0.92, py = y + Math.sin(a) * rr * 0.92; rail.push([px, py, () => p.line(px, py, deck + 0.02, px, py, top, wood(1), lw * 0.8)]); }
  inOrder(p, rail);
  if (lost && !st.closed) {
    // Someone up there with a megaphone, being very helpful.
    const mx = x + 0.12, my = y + 0.12, z = deck + 0.165, X = p.X(mx, my), Y = p.Y(mx, my, z), a = p.X(mx + 0.09, my + 0.04 * Math.sin(turn * TAU)) - X, b = p.Y(mx + 0.09, my + 0.09, z + 0.03) - Y, L = Math.hypot(a, b) || 1, w = 0.034 * p.B, near3 = p.visible('s') || p.visible('e'); if (near3) { g.fillStyle = shine(p, '#ffffff', 1, lit ? 0.5 : 0); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + a - b / L * w, Y + b + a / L * w); g.lineTo(X + a + b / L * w, Y + b - a / L * w); g.closePath(); g.fill(); g.strokeStyle = shine(p, '#e2483f', 1, lit ? 0.5 : 0); g.lineWidth = Math.max(0.9, p.B * 0.012); g.beginPath(); g.moveTo(X + a - b / L * w, Y + b + a / L * w); g.lineTo(X + a + b / L * w, Y + b - a / L * w); g.stroke(); }
  }
  if (lit) { glowAt(p, x, y, top - 0.05, 0.42, '#ffd27a', 0.85); p.disc(x, y, top - 0.03, 0.03, p.lit('#fff0c4')); }
  if (v) p.hipRoof(x - 0.085, y - 0.085, top, 0.17, 0.17, 0.12, '#5f6b75', 0.05);
  else { const X = p.X(x, y), Yb = p.Y(x, y, top), Yt = p.Y(x, y, top + 0.15), W = (rr + 0.055) * p.S, gr = g.createLinearGradient(X - W, 0, X + W, 0); gr.addColorStop(0, p.col('#d8554a')); gr.addColorStop(0.4, p.col('#c8443a')); gr.addColorStop(1, p.col('#8f2f28')); g.fillStyle = gr; g.beginPath(); g.moveTo(X - W, Yb); g.lineTo(X, Yt); g.lineTo(X + W, Yb); g.ellipse(X, Yb, W, W / 2, 0, 0, Math.PI); g.closePath(); g.fill(); }
  if (!st.closed) pennant(p, x, y, top + 0.1, 0.885, v ? '#f2c230' : '#ffd23f', turn); else p.line(x, y, top + 0.1, x, y, 0.86, p.col('#6b4a2f'), Math.max(1, p.B * 0.011));
}

// Rescue, on stilts: orange vests and white helmets, wading through the corn in single file.
function stiltWalker(p: Painter, x: number, y: number, dx: number, dy: number, k: number, turn: number): void {
  const lift = 0.5, s = 0.085 * Math.sin((turn + k * 0.25) * TAU), lw = Math.max(1.3, p.B * 0.018), lamp = staffLit(p) ? 0.5 : 0, hips: [number, number] = [x, y];
  for (const q of near(p, -dy, dx) > near(p, 0, 0) ? [-1, 1] : [1, -1]) {
    const fx = x + dx * s * q - dy * 0.03 * q, fy = y + dy * s * q + dx * 0.03 * q, hx = hips[0] - dy * 0.018 * q, hy = hips[1] + dx * 0.018 * q, rise = Math.max(0, q * Math.cos((turn + k * 0.25) * TAU)) * 0.05, at = (t: number): [number, number, number] => [fx + (hx - fx) * t, fy + (hy - fy) * t, rise + (lift - rise) * t];
    for (let j = 0; j < 7; j++) p.line(...at(j / 7), ...at((j + 1) / 7), shine(p, j % 2 ? '#e2483f' : '#ffffff', q > 0 ? 1 : 0.86, lamp), lw);
    p.line(...at(0.9), ...at(1), p.col('#2f3d55'), lw * 1.7);
  }
  const z = lift - 0.055; worker(p, x, y, z, k * 9 + 5, { h: 0.21, shirt: '#ff7a1a', legs: '#2f3d55', hat: '#ffffff', reach: k === 0 ? [x + dx * 0.12, y + dy * 0.12, z + 0.17] : [x + dx * 0.09, y + dy * 0.09, z + 0.14, x - dx * 0.07, y - dy * 0.07, z + 0.12] });
  const g = ctx(p), H = 0.21 * p.zk, X = p.X(x, y), top = p.Y(x, y, z) - H * 0.78; g.fillStyle = shine(p, '#e9ff5a', 1, lamp); g.fillRect(X - H * 0.15, top + H * 0.15, H * 0.3, H * 0.07); g.fillStyle = shine(p, '#ffffff', 1, lamp); g.beginPath(); g.arc(X, top - H * 0.15, H * 0.15, Math.PI, TAU); g.fill();
  if (k === 0) { const lx = x + dx * 0.12, ly = y + dy * 0.12; p.line(lx, ly, z - 0.05, lx, ly, z + 0.3, p.col('#8a6a48'), Math.max(1, p.B * 0.011)); const a = p.X(lx, ly), b = p.Y(lx, ly, z + 0.3), L = 0.1 * p.B; g.fillStyle = shine(p, '#ff5a1f', 1, lamp); g.beginPath(); g.moveTo(a, b); g.lineTo(a + L, b + L * 0.22 + 0.01 * p.B * Math.sin(turn * TAU)); g.lineTo(a, b + L * 0.46); g.closePath(); g.fill(); }
}

function cornMaze(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const maze = MAZES[v], { turn } = now, lost = now.scene === 1 && !st.closed, corn = st.busy ? GOLD_CORN : GREEN_CORN;
  // Lanterns every few steps, for the night they open the maze after dark.
  const lamps = st.event ? maze.walk : [];
  const reach = maze.walls.map((q) => { const cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4; let d = 9; for (const [x, y] of lamps) d = Math.min(d, Math.hypot(x - cx, y - cy)); return Math.max(0, 1 - Math.max(0, d - 0.2) / 0.7); });
  lot(m, st.closed ? '#a9ad72' : st.busy ? '#a3bd5f' : '#8fc45f', (p) => {
    const g = ctx(p);
    p.flat(0.06, 0.06, 0.0032, 3.88, 3.88, p.col(st.closed ? '#dcc48e' : '#ead8aa')); p.flat(YARD.x0 + 0.1, 3.8, 0.0033, YARD.x1 - YARD.x0 - 0.2, 0.17, p.col(st.closed ? '#dcc48e' : '#ead8aa'));
    if (st.closed) {
      // Stubble where the walls were, so the maze still shows.
      const stubs: number[][] = [[], []];
      maze.walls.forEach((q, i) => { p.poly([q[0], q[1], 0.0035, q[2], q[3], 0.0035, q[4], q[5], 0.0035, q[6], q[7], 0.0035], p.col(i % 2 ? '#b8954f' : '#b3904b')); const area = Math.abs((q[0] - q[4]) * (q[3] - q[7]) - (q[1] - q[5]) * (q[2] - q[6])) / 2, n = Math.max(3, Math.round(area * 260)); for (let k = 0; k < n; k++) { const u = hash01(k, 1, i), w = hash01(k, 2, i), ax = q[0] + (q[2] - q[0]) * u, ay = q[1] + (q[3] - q[1]) * u, bx = q[6] + (q[4] - q[6]) * u, by = q[7] + (q[5] - q[7]) * u; stubs[k & 1].push(p.X(ax + (bx - ax) * w, ay + (by - ay) * w), p.Y(ax + (bx - ax) * w, ay + (by - ay) * w, 0.01)); } });
      stubs.forEach((at, k) => { g.strokeStyle = p.col(k ? '#8f6f35' : '#ecd58c'); g.lineWidth = Math.max(0.7, p.B * 0.009); g.beginPath(); for (let j = 0; j < at.length; j += 2) { g.moveTo(at[j], at[j + 1] + 0.006 * p.B); g.lineTo(at[j] + 0.003 * p.B, at[j + 1] - 0.012 * p.B); } g.stroke(); });
      return;
    }
    for (let k = 0; k < maze.walk.length; k++) { const [x, y] = maze.walk[k]; p.disc(x + 0.05 * (hash01(k, 1, 3) - 0.5), y + 0.05 * (hash01(k, 2, 3) - 0.5), 0.0035, 0.09, p.rgba('#f7eccb', 0.6)); }
    if (staffLit(p)) for (const [x, y] of lamps) { const X = p.X(x, y), Y = p.Y(x, y, 0.004) * 2, R = 0.44 * p.S, gr = g.createRadialGradient(X, Y, 0, X, Y, R); gr.addColorStop(0, 'rgba(255,198,96,0.8)'); gr.addColorStop(0.5, 'rgba(255,172,70,0.5)'); gr.addColorStop(1, 'rgba(255,160,60,0)'); g.save(); g.scale(1, 0.5); g.fillStyle = gr; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill(); g.restore(); }
    if (p.night) return;
    // The corn's own shadow on the paths, all in one so that it never doubles.
    g.fillStyle = 'rgba(92,70,24,0.3)'; g.beginPath();
    for (const q of maze.walls) { const n = 4, at = (k: number, s: number): [number, number] => { const a = p.A(q[2 * k], q[2 * k + 1]) + 0.3 * CORN_H * s, b = p.Bv(q[2 * k], q[2 * k + 1]) - 0.45 * CORN_H * s; return [p.sx(a, b), p.sy(a, b, 0.005)]; }; for (let k = 0; k < n; k++) { const [ax, ay] = at(k, 0), [bx, by] = at((k + 1) % n, 0), [cx, cy] = at((k + 1) % n, 1), [dx, dy] = at(k, 1), turned2 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0; if (turned2) { g.moveTo(ax, ay); g.lineTo(dx, dy); g.lineTo(cx, cy); g.lineTo(bx, by); } else { g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.lineTo(dx, dy); } g.closePath(); } }
    g.fill();
  });
  m.add(0.03, 0.03, 0, 3.97, 3.97, 0.9, (p) => {
    const bits: Bit[] = [], lit = staffLit(p) && !st.closed, person = (x: number, y: number, k: number, o: Dress = {}, z = 0): void => { bits.push([x, y, () => worker(p, x, y, z, k, { h: 0.185, ...o })]); }, hats = ['#e2483f', '#ffd23f', '#3f8fe0', '#ff8a2f', '#f06aa8', '#ffffff', '#2fb08a'];
    if (!st.closed) maze.walls.forEach((q, i) => bits.push([(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4, () => cornBlock(p, q, corn, i * 3 + 1, lit ? reach[i] * 0.85 : 0)]));
    bits.push([2, 2, () => lookoutTower(p, 2, 2, v, st, turn, lost)]);
    if (!st.closed) {
      if (!lost) maze.walk.forEach(([x, y, dx, dy], k) => { if (hash01(k, 7, 5 + v) > (st.busy ? 0.94 : 0.22)) return; const s = 0.035 * sway(turn, k), n = st.busy && k % 3 !== 1 ? 2 : 1; for (let j = 0; j < n; j++) { const hue = hats[(k * 2 + j * 3) % 7], child = j === 1 && k % 2 === 0; person(x + dx * (s + j * 0.1) - dy * 0.045 * (j ? 1 : -0.6), y + dy * (s + j * 0.1) + dx * 0.045 * (j ? 1 : -0.6), k * 5 + j, { hat: hue, brim: (k + j) % 4 === 3 ? undefined : hue, h: child ? 0.15 : 0.185 }); } });
      else {
        // Everybody ends up in the same places.
        maze.ends.forEach(([x, y], e) => { [[0, 0], [0.075, 0.03], [-0.075, 0.02], [0.025, -0.08], [-0.05, 0.085], [0.085, -0.055], [0.03, 0.1]].slice(0, 6 + (e & 1)).forEach(([a, b], k) => { const X = x + a, Y = y + b, bob = 0.008 * sway(turn, e * 7 + k); if (!k && e % 2 === 0) { person(X, Y, e * 11, { hat: hats[e % 7], h: 0.2 }); bits.push([X + 0.002, Y + 0.002, () => worker(p, X, Y, 0.15, e * 11 + 3, { h: 0.18, seat: true, hat: hats[(e + 3) % 7], shirt: '#ffd23f', reach: [X + 0.035, Y + 0.02, 0.27 + bob] })]); } else person(X, Y, e * 13 + k, { hat: hats[(e + k * 2) % 7], brim: k % 3 === 1 ? hats[(e + k * 2) % 7] : undefined, h: k % 3 ? 0.185 : 0.16 }, bob > 0 ? bob : 0); }); });
        // Help is on its way, wading through the corn itself: each stands behind its block of it.
        const step = [near(p, 1, 0) - near(p, 0, 0), near(p, 0, 1) - near(p, 0, 0)], mids = maze.walls.map((q) => [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4] as const);
        (v ? [[2.3, 3.3], [2.78, 3.02], [3.3, 2.78]] : [[2.98, 3.62], [3.3, 3.42], [3.6, 3.2]]).forEach(([tx, ty], k) => { const [x, y] = mids.reduce((a, b) => (Math.hypot(b[0] - tx, b[1] - ty) < Math.hypot(a[0] - tx, a[1] - ty) ? b : a)); bits.push([x - 0.004 * step[0], y - 0.004 * step[1], () => stiltWalker(p, x, y, -0.86, 0.5, k, turn)]); });
      }
    }
    // Lanterns, by turns on the ground and up on a stick.
    lamps.forEach(([x, y, dx, dy], k) => bits.push([x + dx * 0.11, y + dy * 0.11, () => {
      const a = x + dx * 0.11, b = y + dy * 0.11; if (k % 2) { pumpkin(p, a, b, 0.046, lit); return; }
      const z = 0.225; p.line(a, b, 0, a, b, z, p.col('#8a6240'), Math.max(1, p.B * 0.01)); if (lit) glowAt(p, a, b, z, 0.2, '#ffbd58', 0.62); const g = ctx(p), R = 0.028 * p.S; g.fillStyle = lit ? '#ffe9b0' : p.col('#ff9f45'); g.beginPath(); g.ellipse(p.X(a, b), p.Y(a, b, z), R, R * 1.12, 0, 0, TAU); g.fill(); if (!lit) { g.fillStyle = p.col('#ffd08a'); g.beginPath(); g.ellipse(p.X(a, b) - R * 0.25, p.Y(a, b, z) - R * 0.2, R * 0.45, R * 0.7, 0, 0, TAU); g.fill(); }
    }]));
    entrance(p, bits, st, turn, lit, lost);
    inOrder(p, bits);
  });
  m.mass.push([0.05, 0.05, 3.9, 3.9, st.closed ? 0.05 : CORN_H]); m.mark(1.86, 1.86, 0.28, 0.28, 0.76);
  m.pool(2, 3.7, 0.8, 0.5, true);
}

// The way in: hay bales stacked either side under a beam with flags, pumpkins, and the wagon that
// brings people from the road. Out of season there's a chain across.
function entrance(p: Painter, bits: Bit[], st: Stage, turn: number, lit: boolean, lost: boolean): void {
  const y = 3.78, lamp = lit ? 0.45 : 0;
  for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let k = 0; k < (r < 3 ? 2 : 1); k++) { const x = 2 + s * 0.31 - 0.075 + (r % 2 ? 0 : s * 0.03), b = y - 0.09 + k * 0.09; bits.push([x + 0.075, b + 0.04 + r * 0.0008, () => baleBox(p, x, b, r * 0.07, true, lamp)]); }
  bits.push([2, y + 0.095, () => {
    const lw = Math.max(1.6, p.B * 0.022); for (const s of [-1, 1]) p.line(2 + s * 0.215, y, 0, 2 + s * 0.215, y, 0.44, p.col('#8a6240'), lw); p.line(1.7, y, 0.43, 2.3, y, 0.43, p.col('#a87d4e'), lw * 1.15);
    if (st.closed) { const c: number[] = []; for (let k = 0; k <= 10; k++) c.push(1.785 + 0.043 * k, y + 0.004, 0.19 - 0.05 * 4 * (k / 10) * (1 - k / 10)); p.strokePoly(c, p.col('#59636b'), Math.max(1.4, p.B * 0.016), false); for (let k = 1; k < 10; k += 2) p.disc(1.785 + 0.043 * k, y + 0.004, 0.19 - 0.05 * 4 * (k / 10) * (1 - k / 10), 0.01, p.col('#a3adb4')); const [cx, cz] = [2, 0.055]; for (let k = 0; k < 6; k++) p.poly([cx - 0.12 + k * 0.04, y + 0.006, cz, cx - 0.08 + k * 0.04, y + 0.006, cz, cx - 0.08 + k * 0.04, y + 0.006, cz + 0.055, cx - 0.12 + k * 0.04, y + 0.006, cz + 0.055], p.col(k % 2 ? '#ffffff' : '#d8443a')); return; }
    const g = ctx(p); for (let k = 0; k < 9; k++) { const u = 1.72 + k * 0.07, X = p.X(u, y), Y = p.Y(u, y, 0.42), W = p.X(u + 0.06, y) - X, dY = p.Y(u + 0.06, y, 0.42) - Y, dip = 0.006 * p.B * sway(turn, k); g.fillStyle = shine(p, ['#e2483f', '#ffd23f', '#3f8fe0', '#ffffff', '#2fb08a'][k % 5], 1, lamp); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + W, Y + dY); g.lineTo(X + W / 2 + dip, Y + dY / 2 + 0.05 * p.B); g.closePath(); g.fill(); }
    if (lit) for (const u of [1.76, 2.24]) { glowAt(p, u, y, 0.36, 0.2, '#ffc766', 0.6); p.disc(u, y, 0.36, 0.02, p.lit('#fff0c4')); }
  }]);
  if (st.closed) return;
  const heap = st.busy ? [[1.54, 3.86, 0.058], [1.43, 3.88, 0.044], [1.5, 3.77, 0.05], [1.41, 3.79, 0.056], [1.52, 3.67, 0.042], [1.42, 3.69, 0.048], [1.44, 3.6, 0.04]] : [[2.5, 3.86, 0.045], [2.59, 3.87, 0.036]];
  for (const [x, b, r] of heap) bits.push([x, b, () => pumpkin(p, x, b, r, lit && st.event)]);
  if (st.busy) {
    // The hay wagon, its tail to the yard.
    const wx = 2.44, wy = 3.48, L = 0.42, W = 0.2;
    bits.push([wx + W / 2, wy + L / 2, () => {
      const wheel = (b: number, a: number): void => { const o: number[] = [], i: number[] = []; for (let k = 0; k < 14; k++) { const t = k / 14 * TAU; o.push(a, wy + b + Math.cos(t) * 0.046, 0.046 + Math.sin(t) * 0.048); i.push(a, wy + b + Math.cos(t) * 0.031, 0.046 + Math.sin(t) * 0.032); } p.poly(o, p.col('#7a3b2a')); p.poly(i, p.col('#d9ab6a')); p.disc(a, wy + b, 0.046, 0.01, p.col('#7a3b2a')); }, fx = p.visible('e') ? wx + W + 0.006 : wx - 0.006;
      p.box(wx, wy, 0.065, W, L, 0.03, '#c2543c', { top: '#c99a62' });
      const load: Bit[] = ([[0.008, 0.01, 0], [0.105, 0.01, 0], [0.008, 0.165, 0], [0.105, 0.165, 0], [0.055, 0.09, 1]] as const).map(([a, b, r]) => [wx + a + 0.04, wy + b + 0.07 + r * 0.05, () => baleBox(p, wx + a, wy + b, 0.095 + r * 0.07, false, lamp)] as const);
      inOrder(p, [...load, [wx + 0.055, wy + 0.37, () => pumpkin(p, wx + 0.055, wy + 0.37, 0.04, false, 0.095)], [wx + 0.145, wy + 0.365, () => pumpkin(p, wx + 0.145, wy + 0.365, 0.036, false, 0.095)]]); for (const b of [0.08, 0.34]) wheel(b, fx);
    }]);
  }
  const crowd: [number, number, number, Dress][] = st.busy && !lost ? [[2.0, 3.86, 5, { brim: '#ffd23f' }], [1.93, 3.66, 9, { brim: '#3f8fe0' }], [2.07, 3.6, 14, { hat: '#e2483f', h: 0.15 }], [1.8, 3.62, 22, { brim: '#ff8a2f' }], [2.2, 3.62, 27, { h: 0.15, hat: '#f06aa8' }], [2.1, 3.9, 31, {}]] : [[2.02, 3.66, 5, { brim: '#ffd23f' }], [1.78, 3.6, 22, { hat: '#ff8a2f' }]];
  for (const [x, b, k, o] of crowd) bits.push([x, b, () => worker(p, x + 0.01 * sway(turn, k), b, 0, k, o)]);
}

export const CORN_MAZE = defineDistrict({
  key: 'corn_maze', name: 'Corn Maze', family: 'farms', size: 4, height: 0.9, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['Tall and green, a few people in it', 'Autumn gold, the paths full of bright hats', 'Stubble, a chain across the way in', 'Lantern night'],
  front: 'The hay-bale entrance faces +y.',
  lit: 'staff',
  build: cornMaze,
});
