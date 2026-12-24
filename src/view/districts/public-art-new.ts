/* Public Art that moves: a wind sculpture and a field of lights.

   Wind Sculpture (2x2). Variants: a tall white mast with three tiers of balanced arms carrying big
   red, yellow and blue discs, each tier turning at its own speed and the middle one the other way,
   their shadows sweeping the lawn; a double ring of tall polished steel blades that bend and turn as
   a wave passes round them. After dark both are lit from the ground, so the moving parts flash.
   Open: people look up, a child spins with arms out, two lie back on a blanket. Busy: a crowd and
   more spinning children. Quiet: as on an ordinary day. Event: an evening on blankets among lanterns
   and pinwheels. Scene 1, a livestock, sheep or petting farm nearby: a flock of sheep has gathered
   underneath, and every head follows the same arm (or crest) round until the next one comes by.

   Field of Light (3x3): a meadow of hundreds of clear glass globes on thin stems, with mown paths
   and a timber deck. After dark the globes glow and bands of color roll across the whole field, with
   the same color soft on the grass beneath. Variants: rows of globes in long drifts, crossed by
   diagonal waves of violet, blue and green, with a winding path and a raised deck in the corner;
   globes set like the seeds of a sunflower, crossed by rings of rose, amber and gold that spread
   from a round deck in the middle, which a spiral path winds in to. Busy: couples and families on
   every path. Quiet: as on an ordinary day. Event: every light turns white gold at once and everyone
   stands still. Scene 1, an Observatory nearby: astronomers in white coats are putting an upturned
   bucket over every light, with a third of the field done, more buckets on a hand cart and a
   telescope already set up in the dark they've made.

   It lights up at any night (lit: 'always'). Everything in the field is drawn back to front inside a
   few large parts, so that globes stand in front of the people behind them. */
import { hash01 } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  C, allSides, bench, clearOf, ctx, figure, glowAt, groundPoly, lot, onWall, people, shrub, span, trail, type DistrictModel, type FigureOpts, type Painter,
} from './kit.ts';

const TAU = Math.PI * 2;

type Rgb = readonly [number, number, number];
const css = (c: Rgb, a = 1): string => {
  const k = c.map((v) => Math.round(Math.min(255, Math.max(0, v))));
  return a >= 1 ? `rgb(${k[0]},${k[1]},${k[2]})` : `rgba(${k[0]},${k[1]},${k[2]},${a.toFixed(3)})`;
};
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scaled = (a: Rgb, f: number): Rgb => [a[0] * f, a[1] * f, a[2] * f];
const depth = (p: Painter, x: number, y: number): number => p.A(x, y) + p.Bv(x, y);

// ---- Things drawn back to front inside one part --------------------------------------------------

interface Item { readonly x: number; readonly y: number; draw(p: Painter): void }

// The lot cut into cells by the lines xs and ys: each cell is a part that draws what stands in it.
function cells(m: DistrictModel, xs: readonly number[], ys: readonly number[], h: number, items: readonly Item[]): void {
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const own = items.filter((q) => q.x >= xs[i] && q.x < xs[i + 1] && q.y >= ys[j] && q.y < ys[j + 1]);
    if (own.length) m.add(xs[i], ys[j], 0, xs[i + 1], ys[j + 1], h, (p) => {
      for (const q of own.slice().sort((a, b) => depth(p, a.x, a.y) - depth(p, b.x, b.y))) q.draw(p);
    });
  }
}

// A smooth line through [x, y, ...], `n` steps between each pair.
function curve(pts: readonly number[], n = 7): number[] {
  const m = pts.length / 2, out: number[] = [], at = (k: number, c: number) => pts[2 * Math.min(m - 1, Math.max(0, k)) + c];
  for (let k = 0; k + 1 < m; k++) for (let i = 0; i < n; i++) {
    const t = i / n;
    for (const c of [0, 1]) {
      const a = at(k - 1, c), b = at(k, c), d = at(k + 1, c), e = at(k + 2, c);
      out.push(0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t));
    }
  }
  out.push(at(m - 1, 0), at(m - 1, 1));
  return out;
}
function distanceTo(path: readonly number[], x: number, y: number): number {
  let best = Infinity;
  for (let k = 0; k + 3 < path.length; k += 2) {
    const dx = path[k + 2] - path[k], dy = path[k + 3] - path[k + 1], t = Math.min(1, Math.max(0, ((x - path[k]) * dx + (y - path[k + 1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - path[k] - dx * t, y - path[k + 1] - dy * t));
  }
  return best;
}
// The point a share `t` of the way along a path, and the way it runs there.
function along(path: readonly number[], t: number): [number, number, number, number] {
  let total = 0;
  for (let k = 0; k + 3 < path.length; k += 2) total += Math.hypot(path[k + 2] - path[k], path[k + 3] - path[k + 1]);
  let left = total * t;
  for (let k = 0; k + 3 < path.length; k += 2) {
    const dx = path[k + 2] - path[k], dy = path[k + 3] - path[k + 1], len = Math.hypot(dx, dy) || 1;
    if (left <= len || k + 5 >= path.length) return [path[k] + dx * left / len, path[k + 1] + dy * left / len, dx / len, dy / len];
    left -= len;
  }
  return [path[0], path[1], 1, 0];
}

// ---- Field of Light: the light -----------------------------------------------------------------

const BANDS: readonly (readonly Rgb[])[] = [
  [[168, 62, 255], [38, 92, 255], [46, 232, 142]],
  [[255, 44, 122], [255, 112, 30], [255, 206, 76]],
];
const WHITE_GOLD: Rgb = [255, 194, 104];
const MID = 1.5;

// Where (x, y) lies across the bands, in wavelengths: along a bending diagonal, or out from the middle.
function across(v: number, x: number, y: number): number {
  return v === 0 ? (0.94 * x + 0.34 * y + 0.15 * Math.sin(1.9 * y - 0.7 * x)) / 1.9 : Math.hypot(x - MID, y - MID) / 1.05;
}
// The light at (x, y): its color and its strength from 0 to 1.
interface Light { readonly rgb: Rgb; readonly i: number }
function lightAt(v: number, x: number, y: number, turn: number, all: boolean): Light {
  if (all) return { rgb: WHITE_GOLD, i: 0.94 + 0.06 * Math.sin((turn + hash01(Math.round(x * 90), Math.round(y * 90), 3)) * TAU) };
  const f = across(v, x, y) - turn, t = f - Math.floor(f), k = t * 3, n = Math.min(2, Math.floor(k)), s = k - n;
  const rgb = blend(BANDS[v][n], BANDS[v][(n + 1) % 3], s * s * (3 - 2 * s));
  return { rgb, i: 0.56 + 0.44 * (0.5 + 0.5 * Math.cos((t - 0.6) * TAU)) };
}

// ---- Field of Light: the meadow ------------------------------------------------------------------

interface Globe { readonly x: number; readonly y: number; readonly h: number; readonly r: number; readonly done: boolean }
interface Meadow {
  readonly globes: readonly Globe[];
  readonly path: readonly number[];
  readonly spur: readonly number[];
  readonly xs: readonly number[];
  readonly ys: readonly number[];
}
const PATH_W = 0.2;
const TALL: readonly (readonly (readonly [number, number, number])[])[] = [
  [[2.72, 0.22, 0.42], [2.84, 0.36, 0.34], [2.56, 0.16, 0.36], [2.8, 2.68, 0.36], [2.66, 2.82, 0.44], [2.5, 2.72, 0.32], [0.18, 2.62, 0.4], [0.3, 2.78, 0.32], [0.16, 2.42, 0.33], [1.62, 1.5, 0.4], [1.74, 1.6, 0.32]],
  [[0.2, 0.2, 0.44], [0.36, 0.17, 0.34], [0.17, 0.38, 0.36], [2.8, 0.2, 0.44], [2.62, 0.17, 0.34], [2.83, 0.38, 0.36], [2.8, 2.8, 0.42], [2.62, 2.83, 0.33], [2.83, 2.62, 0.35], [0.2, 2.8, 0.44], [0.38, 2.83, 0.34], [0.17, 2.62, 0.36]],
];
const meadows: (Meadow | undefined)[] = [];

function meadow(v: number): Meadow {
  const known = meadows[v];
  if (known) return known;
  const globes: Globe[] = [];
  let path: number[], spur: number[] = [], xs: number[], ys: number[], clear: (x: number, y: number) => boolean;
  if (v === 0) {
    path = curve([0.56, 3.1, 0.84, 2.45, 1.42, 2.14, 2.1, 2.06, 2.42, 1.58, 2.02, 1.1, 1.46, 0.92, 1.12, 0.43]);
    spur = curve([2.3, 1.86, 2.6, 1.98, 3.1, 1.97]);
    xs = [0.03, 1.02, 2.0, 2.97]; ys = [0.03, 0.72, 1.85, 2.97];
    clear = (x, y) => !(x < 1.04 && y < 0.74);
  } else {
    path = [MID, 3.1];
    for (let k = 0; k <= 40; k++) { const a = Math.PI / 2 + k / 40 * 1.86 * Math.PI, r = 1.3 - k / 40 * 0.98; path.push(MID + Math.cos(a) * r, MID + Math.sin(a) * r); }
    xs = ys = [0.03, 1.16, 1.84, 2.97];
    clear = (x, y) => Math.abs(x - MID) > 0.345 || Math.abs(y - MID) > 0.345;
  }
  const free = (x: number, y: number) => x > 0.09 && y > 0.09 && x < 2.91 && y < 2.91 && clear(x, y) && distanceTo(path, x, y) > PATH_W / 2 + 0.035 && !(spur.length && distanceTo(spur, x, y) < PATH_W / 2 + 0.035);
  const add = (x: number, y: number, h: number, done: boolean) => {
    if (free(x, y) && !TALL[v].some(([a, b]) => Math.hypot(a - x, b - y) < 0.07)) globes.push({ x, y, h, r: 0.021, done });
  };
  if (v === 0) {
    // Long drifts across the way the waves run, bending with them and rising and falling like a swell.
    for (let i = 0; i < 40; i++) for (let j = -12; j < 34; j++) {
      const u = i * 0.128, w = (j + (i % 2) / 2) * 0.138, x0 = 0.94 * u - 0.34 * w, y0 = 0.34 * u + 0.94 * w;
      const x = x0 - 0.15 * Math.sin(1.9 * y0 - 0.7 * x0) + (hash01(i, j, 5) - 0.5) * 0.02, y = y0 + (hash01(i, j, 6) - 0.5) * 0.02;
      add(x, y, 0.135 + 0.05 * Math.sin(u * 3.1 + 0.6) + 0.02 * hash01(i, j, 7), i <= 11);
    }
  } else {
    // Set like the seeds of a sunflower, a little taller toward the edges.
    for (let k = 8; k < 900; k++) {
      const r = 0.0735 * Math.sqrt(k + 0.5), a = k * 2.399963, x = MID + Math.cos(a) * r, y = MID + Math.sin(a) * r;
      add(x, y, 0.085 + 0.055 * r + 0.02 * hash01(k, 1, 7), x < 1.02);
    }
  }
  for (const [x, y, h] of TALL[v]) globes.push({ x, y, h, r: 0.031, done: v === 0 ? 0.94 * x + 0.34 * y < 1.42 : x < 1.02 });
  return meadows[v] = { globes, path, spur, xs, ys };
}

// One globe on its stem: clear glass by day, a point of light with a halo by night.
function globe(p: Painter, q: Globe, v: number, turn: number, all: boolean): void {
  const g = ctx(p), X = p.X(q.x, q.y), Y0 = p.Y(q.x, q.y, 0), Y = p.Y(q.x, q.y, q.h), R = Math.max(0.85, q.r * p.S);
  if (!p.night) {
    g.fillStyle = 'rgba(24,48,26,0.16)';
    g.beginPath(); g.ellipse(X + R * 0.9, Y0 - R * 0.3, R * 0.95, R * 0.45, 0, 0, TAU); g.fill();
    g.strokeStyle = p.rgba('#4a7544', 0.85); g.lineWidth = Math.max(0.5, p.B * 0.006);
    g.beginPath(); g.moveTo(X, Y0); g.lineTo(X, Y); g.stroke();
    g.fillStyle = all ? 'rgba(255,230,160,0.96)' : 'rgba(214,238,246,0.82)';
    g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
    if (p.B >= 56) {
      g.strokeStyle = all ? 'rgba(196,150,60,0.6)' : 'rgba(58,104,124,0.55)'; g.lineWidth = Math.max(0.5, p.B * 0.0045);
      g.beginPath(); g.arc(X, Y, R * 0.9, -0.2, Math.PI * 0.85); g.stroke();
    }
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(X - R * 0.28, Y - R * 0.32, R * 0.42, 0, TAU); g.fill();
    return;
  }
  const { rgb, i } = lightAt(v, q.x, q.y, turn, all), H = R * 1.4 + 0.055 * p.S;
  g.strokeStyle = css(scaled(rgb, 0.36), 0.85); g.lineWidth = Math.max(0.5, p.B * 0.005);
  g.beginPath(); g.moveTo(X, Y0); g.lineTo(X, Y); g.stroke();
  g.globalCompositeOperation = 'lighter';
  const halo = g.createRadialGradient(X, Y, 0, X, Y, H);
  halo.addColorStop(0, css(rgb, 0.7 * i)); halo.addColorStop(0.45, css(rgb, 0.2 * i)); halo.addColorStop(1, css(rgb, 0));
  g.fillStyle = halo;
  g.beginPath(); g.arc(X, Y, H, 0, TAU); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = css(blend(scaled(rgb, 0.8 + 0.2 * i), [255, 255, 255], 0.12 + 0.56 * i * i));
  g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
}

// ---- Field of Light: people ----------------------------------------------------------------------

const DARK = '#0b1024';
const rimAt = (p: Painter, v: number, x: number, y: number, turn: number, all: boolean): Rgb | null => (p.night ? lightAt(v, x, y, turn, all).rgb : null);

// Someone in the field: in their own clothes by day, a dark shape against the light by night.
function visitor(p: Painter, x: number, y: number, z: number, k: number, step: number, rim: Rgb | null, o: FigureOpts = {}): void {
  if (!p.night) { figure(p, x, y, z, k, o); return; }
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = (o.h ?? 0.2) * p.zk, w = H * 0.15, leg = o.seat ? H * 0.12 : H * 0.42, body = H * 0.36, head = Y - leg - body - H * 0.12;
  g.fillStyle = DARK;
  g.fillRect(X - w * 0.8 - step * w * 0.35, Y - leg, w * 0.7, leg); g.fillRect(X + w * 0.1 + step * w * 0.35, Y - leg, w * 0.7, leg);
  g.beginPath(); g.moveTo(X - w * 1.05, Y - leg * 0.9); g.lineTo(X - w * 0.8, Y - leg - body); g.lineTo(X + w * 0.8, Y - leg - body); g.lineTo(X + w * 1.05, Y - leg * 0.9); g.closePath(); g.fill();
  g.beginPath(); g.arc(X, head, H * 0.125, 0, TAU); g.fill();
  if (!rim) return;
  g.strokeStyle = css(rim, 0.85); g.lineWidth = Math.max(0.5, p.B * 0.007);
  g.beginPath(); g.moveTo(X - w * 1.05, Y - leg * 0.9); g.lineTo(X - w * 0.85, Y - leg - body); g.stroke();
  g.beginPath(); g.arc(X, head, H * 0.125, Math.PI * 0.8, Math.PI * 1.5); g.stroke();
}

// Two people hand in hand on a path (or one of them a child), walking the way it runs.
function couple(items: Item[], v: number, path: readonly number[], t: number, k: number, turn: number, all: boolean, child = false): void {
  const [x0, y0, dx, dy] = along(path, t), go = all ? 0 : 0.016 * Math.sin((turn + hash01(k, 5, 2)) * TAU), x = x0 + dx * go, y = y0 + dy * go;
  const ax = x - dy * 0.036, ay = y + dx * 0.036, bx = x + dy * 0.036, by = y - dx * 0.036, h2 = child ? 0.13 : 0.19;
  items.push({ x, y, draw: (p) => {
    const step = all ? 0 : Math.floor(turn * 4 + k) % 2, rim = rimAt(p, v, x, y, turn, all);
    const back = depth(p, ax, ay) < depth(p, bx, by), one = () => visitor(p, ax, ay, 0, k, step, rim), two = () => visitor(p, bx, by, 0, k + 31, 1 - step, rim, { h: h2 });
    if (back) one(); else two();
    p.line(ax, ay, 0.085, bx, by, child ? 0.07 : 0.085, p.night ? DARK : p.col('#c68a5e'), Math.max(0.8, p.B * 0.013));
    if (back) two(); else one();
  } });
}

// ---- Field of Light: the astronomers ---------------------------------------------------------------

// A metal bucket, upside down, its rim on height z. Light from the rest of the field `catches` one
// side of it, or all of one held up (`held`) over the lights.
function bucket(p: Painter, x: number, y: number, z: number, catches: Rgb | null = null, s = 1, held: Rgb | null = null): void {
  const g = ctx(p), X = p.X(x, y), Yb = p.Y(x, y, z), Yt = p.Y(x, y, z + 0.1 * s), Rb = 0.05 * s * p.S, Rt = 0.036 * s * p.S;
  const tin = (hex: string, f = 1) => (held ? css(blend([Number.parseInt(hex.slice(1, 3), 16) * f * 0.82, Number.parseInt(hex.slice(3, 5), 16) * f * 0.82, Number.parseInt(hex.slice(5, 7), 16) * f * 0.82], held, 0.22)) : p.col(hex, f));
  const grad = g.createLinearGradient(X - Rb, 0, X + Rb, 0);
  grad.addColorStop(0, tin('#aab4bc', 0.96)); grad.addColorStop(0.3, tin('#dfe5e9', 1.06)); grad.addColorStop(0.55, tin('#a5afb7')); grad.addColorStop(1, tin('#6d7780'));
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(X - Rb, Yb); g.lineTo(X - Rt, Yt); g.lineTo(X + Rt, Yt); g.lineTo(X + Rb, Yb); g.ellipse(X, Yb, Rb, Rb / 2, 0, 0, Math.PI, false); g.closePath(); g.fill();
  g.fillStyle = tin('#c9d1d7'); g.beginPath(); g.ellipse(X, Yt, Rt, Rt / 2, 0, 0, TAU); g.fill();
  g.strokeStyle = tin('#e8edf0'); g.lineWidth = Math.max(0.6, p.B * 0.009 * s);
  g.beginPath(); g.ellipse(X, Yb - g.lineWidth * 0.4, Rb, Rb / 2, 0, 0.1, Math.PI - 0.1); g.stroke();
  if (!catches) return;
  const right = p.A(1, 0) - p.A(0, 0) - (p.Bv(1, 0) - p.Bv(0, 0)) > 0 ? 1 : -1;
  g.strokeStyle = css(catches, 0.8); g.lineWidth = Math.max(0.6, p.B * 0.008);
  g.beginPath(); g.moveTo(X + right * Rb * 0.94, Yb); g.lineTo(X + right * Rt * 0.94, Yt); g.stroke();
}

type Job = 'carry' | 'cover' | 'look' | 'pull';
// An astronomer in a white lab coat facing (dx, dy): carrying a bucket, lowering one over a light,
// bent to an eyepiece or pulling the cart.
function astronomer(p: Painter, x: number, y: number, z: number, k: number, dx: number, dy: number, job: Job, lift: number, glow: Rgb | null): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = 0.24 * p.zk, w = H * 0.17, ux = p.A(dx, dy) - p.A(0, 0) - (p.Bv(dx, dy) - p.Bv(0, 0)), side = ux >= 0 ? 1 : -1;
  const lean = job === 'look' ? 0.34 : job === 'cover' ? 0.14 : job === 'pull' ? -0.12 : 0, coat = glow ? css(blend(scaled([255, 255, 255], 0.88), glow, 0.14)) : p.col('#fbfbf8'), shade = glow ? css(blend(scaled([255, 255, 255], 0.6), glow, 0.2)) : p.col('#d5dbe0');
  if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.22)'; g.beginPath(); g.ellipse(X + H * 0.12, Y, H * 0.22, H * 0.08, 0, 0, TAU); g.fill(); }
  g.fillStyle = p.col('#2f3d55'); g.fillRect(X - w * 0.75, Y - H * 0.24, w * 0.6, H * 0.24); g.fillRect(X + w * 0.15, Y - H * 0.24, w * 0.6, H * 0.24);
  const sx = X + side * lean * H, sy = Y - H * (job === 'look' ? 0.66 : 0.77), hx = sx + side * (job === 'look' ? 0.13 : 0.03) * H, hy = sy - H * (job === 'look' ? 0.06 : 0.12);
  const body = (a: number, b: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.moveTo(X + w * 1.2 * a, Y - H * 0.18); g.lineTo(sx + w * 0.95 * a, sy); g.lineTo(sx + w * 0.95 * b, sy); g.lineTo(X + w * 1.2 * b, Y - H * 0.18); g.closePath(); g.fill(); };
  body(-1, 1, coat); body(0.25, 1, shade);
  g.fillStyle = p.col(['#f1c9a5', '#8d5a3b', '#e0ac82', '#c68a5e'][k % 4], p.night ? 1.5 : 1); g.beginPath(); g.arc(hx, hy, H * 0.125, 0, TAU); g.fill();
  g.fillStyle = p.col(['#e9e9e6', '#2b2018', '#9a9a9a', '#6b4423'][k % 4], p.night ? 1.3 : 1); g.beginPath(); g.arc(hx, hy - H * 0.03, H * 0.128, Math.PI * (side > 0 ? 0.85 : 1), Math.PI * (side > 0 ? 2 : 2.15)); g.fill();
  const arm = (ax: number, ay: number) => { g.strokeStyle = coat; g.lineWidth = Math.max(0.9, H * 0.085); g.lineCap = 'round'; g.beginPath(); g.moveTo(sx, sy + H * 0.07); g.lineTo(ax, ay); g.stroke(); g.lineCap = 'butt'; };
  if (job === 'carry' || job === 'cover') {
    const reach = job === 'cover' ? 0.11 : 0.055, bz = job === 'cover' ? z + 0.12 + 0.1 * lift : z + 0.07, bx = x + dx * reach, by = y + dy * reach;
    bucket(p, bx, by, bz, null, 0.95, glow);
    arm(p.X(bx, by) - side * 0.02 * p.S, p.Y(bx, by, bz + 0.05)); arm(p.X(bx, by) + side * 0.012 * p.S, p.Y(bx, by, bz + 0.03));
  } else if (job === 'pull') arm(X - side * H * 0.36, Y - H * 0.42);
  else arm(X + side * H * 0.62, Y - H * 0.6);
}

// A flat hand cart stacked with nested buckets, its handle toward (dx, dy).
function bucketCart(p: Painter, x: number, y: number, dx: number, dy: number): void {
  const at = (u: number, w: number): [number, number] => [x + dx * u - dy * w, y + dy * u + dx * w], lw = Math.max(0.9, p.B * 0.012);
  const box = (u0: number, u1: number, w: number, z: number, h: number, hex: string) => { const [ax, ay] = at(u0, -w), [bx, by] = at(u1, w); p.box(Math.min(ax, bx), Math.min(ay, by), z, Math.abs(bx - ax), Math.abs(by - ay), h, hex); };
  box(-0.15, 0.15, 0.085, 0.045, 0.022, '#b98a55');
  for (const w of [-0.09, 0.09]) { const [wx, wy] = at(-0.03, w); p.disc(wx, wy, 0.034, 0.03, p.col('#24282e')); p.disc(wx, wy, 0.036, 0.013, p.col('#8d959e')); }
  p.line(...at(0.15, -0.05), 0.06, ...at(0.26, -0.03), 0.12, p.col('#7d5835'), lw); p.line(...at(0.15, 0.05), 0.06, ...at(0.26, 0.03), 0.12, p.col('#7d5835'), lw); p.line(...at(0.26, -0.03), 0.12, ...at(0.26, 0.03), 0.12, p.col('#7d5835'), lw);
  const stacks = [[-0.1, -0.04, 7], [-0.1, 0.04, 5], [0, -0.04, 6], [0, 0.04, 8], [0.1, -0.04, 4], [0.1, 0.04, 6]].map(([u, w, n]) => [...at(u, w), n] as const);
  for (const [sx, sy, n] of stacks.sort((a, b) => depth(p, a[0], a[1]) - depth(p, b[0], b[1]))) for (let k = 0; k < n; k++) bucket(p, sx, sy, 0.067 + k * 0.021, null, 0.84);
}

// A telescope on a tripod, aimed up over (dx, dy).
function telescope(p: Painter, x: number, y: number, z: number, dx: number, dy: number): void {
  const leg = p.col('#3b3f45'), lw = Math.max(0.8, p.B * 0.011);
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.5; p.line(x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06, z, x, y, z + 0.15, leg, lw); }
  const g = ctx(p); g.lineCap = 'round';
  p.line(x - dx * 0.07, y - dy * 0.07, z + 0.12, x + dx * 0.13, y + dy * 0.13, z + 0.29, p.col('#d9dee3', p.night ? 1.35 : 1), Math.max(2, p.B * 0.045));
  p.line(x + dx * 0.09, y + dy * 0.09, z + 0.257, x + dx * 0.135, y + dy * 0.135, z + 0.295, p.col('#2f63d6', p.night ? 1.4 : 1), Math.max(2.2, p.B * 0.052));
  p.line(x - dx * 0.07, y - dy * 0.07, z + 0.12, x - dx * 0.1, y - dy * 0.1, z + 0.105, p.col('#2b2d31'), Math.max(1, p.B * 0.02));
  g.lineCap = 'butt';
}

// ---- Field of Light: the lot -----------------------------------------------------------------------

const MEADOW = '#69b357', MOWN = '#a9de88', TIMBER = '#cfa06a', TIMBER_DARK = '#8a6038';
// Where the astronomers have got to: x, y, facing, and what each is doing.
const CREW: readonly (readonly (readonly [number, number, number, number, Job])[])[] = [
  [[1.02, 0.98, 1, 0, 'cover'], [0.86, 1.42, 1, 0, 'carry'], [0.8, 1.86, 1, 0, 'cover'], [0.98, 2.3, 0, -1, 'carry']],
  [[1.0, 0.44, 1, 0, 'cover'], [0.98, 1.06, 1, 0, 'carry'], [0.98, 1.72, 1, 0, 'cover'], [1.0, 2.2, 0, -1, 'carry']],
];

function lightField(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { globes, path, spur, xs, ys } = meadow(v), all = st.event, turn = now.turn, dimmed = now.scene === 1;
  const out = (q: Globe) => dimmed && q.done;
  lot(m, MEADOW, (p) => {
    const g = ctx(p);
    // Longer grass in soft patches, wildflowers, then the mown paths.
    for (let k = 0; k < 54; k++) p.disc(0.2 + hash01(k, 1, 31) * 2.6, 0.2 + hash01(k, 2, 31) * 2.6, 0.004, 0.08 + 0.1 * hash01(k, 3, 31), p.rgba(k % 2 ? '#5da64d' : '#79c164', 0.55));
    if (!p.night) for (let k = 0; k < 130; k++) p.disc(0.08 + hash01(k, 4, 31) * 2.84, 0.08 + hash01(k, 5, 31) * 2.84, 0.0045, 0.012 + 0.006 * hash01(k, 6, 31), p.col(['#f7e27a', '#f3f0e6', '#e9a3cf', '#f7e27a'][k % 4]));
    g.save();
    g.beginPath();
    for (const [x, y] of [[0.03, 0.03], [2.97, 0.03], [2.97, 2.97], [0.03, 2.97]]) g.lineTo(p.X(x, y), p.Y(x, y, 0));
    g.closePath(); g.clip();
    for (const [w, hex] of [[PATH_W + 0.035, '#8acb6c'], [PATH_W, MOWN]] as const) { trail(p, path, w, 0.005, p.col(hex)); if (spur.length) trail(p, spur, w, 0.005, p.col(hex)); }
    if (!p.night) { g.restore(); return; }
    p.flat(0.03, 0.03, 0.006, 2.94, 2.94, 'rgba(6,10,28,0.38)');
    g.globalCompositeOperation = 'lighter';
    for (const q of globes) {
      if (out(q)) continue;
      const { rgb, i } = lightAt(v, q.x, q.y, turn, all), R = 0.2 * p.S;
      g.save(); g.translate(p.X(q.x, q.y), p.Y(q.x, q.y, 0.004)); g.scale(1, 0.5);
      const pool = g.createRadialGradient(0, 0, 0, 0, 0, R);
      pool.addColorStop(0, css(rgb, 0.2 * i)); pool.addColorStop(0.5, css(rgb, 0.09 * i)); pool.addColorStop(1, css(rgb, 0));
      g.fillStyle = pool; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      g.restore();
    }
    g.restore();
  });
  const items: Item[] = [];
  for (const q of globes) {
    // The crew each have a little room to work in.
    if (dimmed && CREW[v].some(([x, y]) => Math.hypot(q.x - x - 0.03, q.y - y - 0.03) < 0.1)) continue;
    items.push({ x: q.x, y: q.y, draw: (p: Painter) => {
      if (!out(q)) { globe(p, q, v, turn, all); return; }
      const gap = v === 0 ? 1.42 - 0.94 * q.x - 0.34 * q.y : 1.02 - q.x;
      bucket(p, q.x, q.y, 0, p.night && gap < 0.17 ? scaled(lightAt(v, q.x + 0.15, q.y, turn, all).rgb, 0.9) : null);
    } });
  }
  const walks = st.event ? [0.1, 0.24, 0.38, 0.52, 0.66, 0.8] : st.busy ? [0.08, 0.2, 0.33, 0.47, 0.6, 0.73, 0.86] : [0.16, 0.44, 0.72];
  walks.forEach((t, k) => {
    const [x] = along(path, t);
    if (!dimmed || x > 1.3) couple(items, v, path, t, k * 7 + 3 + (st.closed ? 1 : 0), turn, all, k % 3 === 2);
  });
  if (dimmed) {
    CREW[v].forEach(([x, y, dx, dy, job], k) => {
      items.push({ x, y, draw: (p) => astronomer(p, x, y, 0, k, dx, dy, job, 0.5 + 0.5 * Math.cos((turn + k * 0.25) * TAU), rimAt(p, v, x + 0.12, y, turn, all)) });
    });
    const [cx, cy, dx, dy] = v === 0 ? [0.72, 2.66, 0, -1] : [0.66, 2.28, 0, -1];
    items.push({ x: cx, y: cy, draw: (p) => bucketCart(p, cx, cy, dx, dy) });
    items.push({ x: cx + dx * 0.32, y: cy + dy * 0.32, draw: (p) => astronomer(p, cx + dx * 0.32, cy + dy * 0.32, 0, 6, dx, dy, 'pull', 0, rimAt(p, v, 1.2, cy, turn, all)) });
    if (v === 1) items.push({ x: 0.47, y: 1.42, draw: (p) => telescope(p, 0.47, 1.42, 0, 0.7, -0.7) }, { x: 0.36, y: 1.53, draw: (p) => astronomer(p, 0.36, 1.53, 0, 9, 0.7, -0.7, 'look', 0, rimAt(p, v, 1.2, 1.5, turn, all)) });
  }
  cells(m, xs, ys, 0.52, items);
  if (v === 0) cornerDeck(m, st, now); else roundDeck(m, st, now);
}

// A raised timber deck in the back corner with a rail round it and steps down to the path.
function cornerDeck(m: DistrictModel, st: Stage, { turn, scene }: Showing): void {
  const x0 = 0.14, y0 = 0.14, x1 = 0.8, y1 = 0.62, z = 0.2, all = st.event;
  // Boarded sides that pick up the color of the lights beside them after dark.
  m.solid(x0, y0, 0, x1 - x0, y1 - y0, z, TIMBER_DARK, { top: TIMBER, faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, x0, y0, x1 - x0, y1 - y0), f = p.shadeOf(s);
    p.wall(s, plane, lo, hi, z - 0.035, z, p.col(TIMBER, f));
    for (let u = lo + 0.05; u < hi - 0.02; u += 0.055) p.wall(s, plane, u, u + 0.006, 0, z - 0.035, p.col('#5e3f24', f));
    if (p.night) for (let k = 0; k < 6; k++) {
      const a = lo + (hi - lo) * k / 6, b = lo + (hi - lo) * (k + 1) / 6, [x, y] = onWall(s, plane, (a + b) / 2), light = lightAt(0, x + 0.1, y + 0.1, turn, all);
      p.wall(s, plane, a, b, 0, z * 0.7, css(light.rgb, 0.2 * light.i)); p.wall(s, plane, a, b, 0, z * 0.35, css(light.rgb, 0.24 * light.i));
    }
  }) });
  m.add(x0, y0, z, x1, y1, z, (p) => {
    for (let k = 1; k < 8; k++) { const y = y0 + (y1 - y0) * k / 8; p.line(x0, y, z + 0.001, x1, y, z + 0.001, p.rgba('#8a6038', 0.6), Math.max(0.5, p.B * 0.004)); }
  });
  for (let k = 0; k < 3; k++) m.box(x1 + k * 0.06, 0.3, 0, 0.06, 0.24, 0.15 - k * 0.05, TIMBER_DARK, { top: TIMBER });
  // Rails: posts, a handrail and, after dark, a warm strip under it.
  const rail = (ax: number, ay: number, bx: number, by: number) => m.add(Math.min(ax, bx), Math.min(ay, by), z, Math.max(ax, bx) + (ax === bx ? 0.016 : 0), Math.max(ay, by) + (ay === by ? 0.016 : 0), z + 0.12, (p) => {
    const lw = Math.max(0.8, p.B * 0.011), n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 0.11));
    for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n; p.line(x, y, z, x, y, z + 0.11, p.col('#6b4a2c'), lw); }
    p.line(ax, ay, z + 0.055, bx, by, z + 0.055, p.rgba('#6b4a2c', 0.8), lw * 0.6);
    p.line(ax, ay, z + 0.115, bx, by, z + 0.115, p.night ? p.lit('#ffcf8a', 0.95) : p.col('#dcb27c'), lw * 1.5);
  });
  rail(x0, y0, x1, y0); rail(x0, y0 + 0.016, x0, y1); rail(x0 + 0.016, y1 - 0.016, x1, y1 - 0.016); rail(x1 - 0.016, y0 + 0.016, x1 - 0.016, 0.29);
  m.pool(0.95, 0.42, 0.24, 0.3);
  const stand = (x: number, y: number, k: number, h = 0.2) => m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + 0.21, (p) => visitor(p, x, y, z, k, 0, rimAt(p, 0, x + 0.4, y + 0.4, turn, all), { h }));
  if (scene === 1) {
    m.add(0.3, 0.22, z, 0.6, 0.5, z + 0.32, (p) => {
      const scope = () => telescope(p, 0.48, 0.34, z, 0.7, -0.7), who = () => astronomer(p, 0.375, 0.445, z, 5, 0.7, -0.7, 'look', 0, p.night ? [150, 160, 190] : null);
      if (depth(p, 0.48, 0.34) < depth(p, 0.375, 0.445)) { scope(); who(); } else { who(); scope(); }
    });
    return;
  }
  stand(0.34, 0.54, 5); stand(0.42, 0.54, 12);
  if (st.busy) { stand(0.56, 0.53, 23); stand(0.63, 0.54, 31, 0.14); stand(0.26, 0.3, 44); stand(0.72, 0.36, 52); }
}

// A low round deck in the middle, where the spiral ends.
function roundDeck(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const z = 0.07, r = 0.31, all = st.event;
  m.add(MID - r, MID - r, 0, MID + r, MID + r, z, (p) => {
    p.cylinder(MID, MID, 0, z, r, TIMBER_DARK);
    p.disc(MID, MID, z, r, p.col(TIMBER));
    for (let k = -4; k <= 4; k++) { const d = k * 0.065, w = Math.sqrt(r * r - d * d) - 0.012; p.line(MID - w, MID + d, z + 0.001, MID + w, MID + d, z + 0.001, p.rgba('#8a6038', 0.6), Math.max(0.5, p.B * 0.004)); }
    if (p.night) for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; p.disc(MID + Math.cos(a) * r * 0.93, MID + Math.sin(a) * r * 0.93, z + 0.002, 0.012, p.lit('#ffdca0')); }
  });
  m.mark(MID - r, MID - r, 2 * r, 2 * r, z + 0.02);
  const stand = (x: number, y: number, k: number, h = 0.2) => m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + 0.21, (p) => visitor(p, x, y, z, k, 0, rimAt(p, 1, x + 0.35, y + 0.35, turn, all), { h }));
  stand(1.44, 1.5, 5); stand(1.52, 1.47, 12);
  if (st.busy) { stand(1.64, 1.62, 23); stand(1.7, 1.55, 31, 0.14); stand(1.36, 1.66, 44); stand(1.6, 1.32, 52); stand(1.34, 1.36, 60); }
}

// ---- Wind Sculpture --------------------------------------------------------------------------------

const HUB = 1;   // the middle of the lot
const SHADOW_DX = 0.3, SHADOW_DY = -0.45;   // building-geometry.ts
type Vec = readonly [number, number, number];

// Toward the viewer in view-local (a, b, z), and how squarely a face turned to n meets that view.
const EYE: Vec = [0.612, 0.612, 0.5];
function turned(p: Painter, n: Vec): Vec { return [p.A(n[0], n[1]) - p.A(0, 0), p.Bv(n[0], n[1]) - p.Bv(0, 0), n[2]]; }
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// The town's box shading for the side of a thin plate that faces the camera, and how square-on it is.
function shine(p: Painter, n: Vec): { s: number; face: number; front: boolean } {
  const v = turned(p, n), d = dot(v, EYE), k = d < 0 ? -1 : 1, a = Math.max(0, v[0] * k), b = Math.max(0, v[1] * k), c = Math.max(0, v[2] * k), sum = a + b + c || 1;
  return { s: (a * 0.72 + b * 0.92 + c * 1.06) / sum, face: Math.abs(d), front: d >= 0 };
}

// Shadows of things in the air on the ground, all in one path so that they don't darken each other.
function castShadows(p: Painter, shapes: readonly (readonly number[])[], alpha = 0.2): void {
  const g = ctx(p);
  g.save();
  g.beginPath();
  for (const [x, y] of [[0.03, 0.03], [1.97, 0.03], [1.97, 1.97], [0.03, 1.97]]) g.lineTo(p.X(x, y), p.Y(x, y, 0));
  g.closePath(); g.clip();
  g.beginPath();
  for (const v of shapes) {
    const pts: [number, number][] = [];
    for (let k = 0; k < v.length; k += 3) { const a = p.A(v[k], v[k + 1]) + SHADOW_DX * v[k + 2], b = p.Bv(v[k], v[k + 1]) + SHADOW_DY * v[k + 2]; pts.push([p.sx(a, b), p.sy(a, b, 0.006)]); }
    let area = 0;
    pts.forEach(([X, Y], k) => { const [X1, Y1] = pts[(k + 1) % pts.length]; area += X * Y1 - X1 * Y; });
    if (area < 0) pts.reverse();
    pts.forEach(([X, Y], k) => (k ? g.lineTo(X, Y) : g.moveTo(X, Y)));
    g.closePath();
  }
  g.fillStyle = `rgba(22,34,48,${alpha})`; g.fill();
  g.restore();
}

// ---- Wind Sculpture: the mast of discs

interface Tier { readonly z: number; readonly n: number; readonly len: number; readonly r: number; readonly hex: string; readonly way: 1 | -1; readonly from: number }
const START = -0.26;   // where the arm, or the crest, that the sheep follow begins the loop
const TIERS: readonly Tier[] = [
  { z: 1.05, n: 3, len: 0.72, r: 0.215, hex: '#e5392b', way: 1, from: START },
  { z: 1.5, n: 3, len: 0.49, r: 0.17, hex: '#f8c427', way: -1, from: 1.25 },
  { z: 1.9, n: 2, len: 0.29, r: 0.135, hex: '#2c78dc', way: 1, from: 0.5 },
];
const PITCH = 0.36, MAST_TOP = 2.09;

interface Plate { readonly c: Vec; readonly u: Vec; readonly v: Vec; readonly n: Vec; readonly a: number; readonly tier: Tier }
// Every disc in the air at this point of the loop. A tier turns by one arm's spacing in the loop, so
// each arm ends where the next one began.
function platesAt(turn: number): Plate[] {
  const out: Plate[] = [];
  for (const t of TIERS) for (let k = 0; k < t.n; k++) {
    const a = t.from + (k + t.way * turn) * TAU / t.n, c = Math.cos(a), s = Math.sin(a), cp = Math.cos(PITCH), sp = Math.sin(PITCH) * t.way;
    out.push({ c: [HUB + c * t.len, HUB + s * t.len, t.z], u: [c, s, 0], v: [s * sp, -c * sp, cp], n: [-s * cp, c * cp, sp], a, tier: t });
  }
  return out;
}
function rim(q: Plate, n = 28, off = 0): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const t = k / n * TAU, c = Math.cos(t) * q.tier.r, s = Math.sin(t) * q.tier.r;
    for (const i of [0, 1, 2]) out.push(q.c[i] + q.u[i] * c + q.v[i] * s + q.n[i] * off);
  }
  return out;
}

// A painted disc. Lit from the ground after dark, it flashes as it comes round to face you.
function disc3d(p: Painter, q: Plate): void {
  const { s, face, front } = shine(p, q.n), g = ctx(p), { hex, r } = q.tier, X = p.X(q.c[0], q.c[1]), Y = p.Y(q.c[0], q.c[1], q.c[2]), R = r * p.S;
  const tone = (f: number) => (p.night ? p.lit(hex, (0.66 + 0.5 * face * face) * f) : p.col(hex, (0.5 + 0.55 * s) * f));
  if (p.night) glowAt(p, q.c[0], q.c[1], q.c[2], r * (1.2 + 0.7 * face), hex, 0.16 + 0.3 * face * face);
  p.poly(rim(q, 28, front ? -0.022 : 0.022), tone(0.62));
  const grad = g.createLinearGradient(X - R, Y - R * 0.9, X + R * 0.7, Y + R);
  grad.addColorStop(0, tone(1.26)); grad.addColorStop(0.45, tone(1.05)); grad.addColorStop(1, tone(0.86));
  p.poly(rim(q), grad as unknown as string);
}

// Two lines through the air where a disc has just been, fading behind it.
function wake(p: Painter, q: Plate): void {
  const { len, r, way, hex } = q.tier, night = !!p.night;
  for (const [at, sweep, w] of [[0.62, 0.85, 0.017], [-0.45, 0.6, 0.013]] as const) for (let k = 0, n = 7; k < n; k++) {
    const t = 1 - (k + 0.5) / n, L = len + r * at, a0 = q.a - way * (0.16 + sweep * k / n), a1 = q.a - way * (0.16 + sweep * (k + 1) / n);
    p.line(HUB + Math.cos(a0) * L, HUB + Math.sin(a0) * L, q.c[2], HUB + Math.cos(a1) * L, HUB + Math.sin(a1) * L, q.c[2], night ? css(blend(rgbOf(hex), [255, 255, 255], 0.2), 0.85 * t) : `rgba(255,255,255,${(0.8 * t).toFixed(3)})`, Math.max(0.7, p.B * w * (0.4 + 0.6 * t)));
  }
}
function rgbOf(hex: string): Rgb { const v = Number.parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }

function mastOfDiscs(m: DistrictModel, turn: number): void {
  m.add(HUB - 0.15, HUB - 0.15, 0, HUB + 0.15, HUB + 0.15, 0.42, (p) => { p.cylinder(HUB, HUB, 0, 0.03, 0.15, '#c9c3b6'); p.cylinder(HUB, HUB, 0.03, 0.075, 0.11, '#b4aea1'); mast(p, 0.075, 0.42); });
  m.mass.push([HUB - 0.15, HUB - 0.15, 0.3, 0.3, 0.1], [HUB - 0.05, HUB - 0.05, 0.1, 0.1, 2.05], [HUB - 0.3, HUB - 0.3, 0.6, 0.6, 1.2]);
  m.add(0.03, 0.03, 0.42, 1.97, 1.97, 2.16, (p) => {
    const mid = depth(p, HUB, HUB), g = ctx(p), items: { d: number; draw(): void }[] = [{ d: mid, draw: () => {
      mast(p, 0.42, MAST_TOP);
      if (p.night) glowAt(p, HUB, HUB, MAST_TOP + 0.02, 0.1, '#ffd36b', 0.5);
      g.fillStyle = p.night ? p.lit('#ffe6a8') : p.col('#e5392b'); g.beginPath(); g.arc(p.X(HUB, HUB), p.Y(HUB, HUB, MAST_TOP + 0.02), 0.032 * p.S, 0, TAU); g.fill();
    } }];
    for (const q of platesAt(turn)) {
      const c = Math.cos(q.a), s = Math.sin(q.a), { len, r, way } = q.tier, d = depth(p, q.c[0], q.c[1]);
      // The arm leaves its collar level and lifts toward the disc it carries.
      items.push({ d: mid + (d - mid) * 0.45, draw: () => {
        const pts: number[] = [], reach = len - r * 0.9;
        for (let k = 0; k <= 9; k++) { const f = k / 9; pts.push(HUB + c * reach * f, HUB + s * reach * f, q.c[2] - 0.13 * (1 - f * f)); }
        p.strokePoly(pts, p.night ? p.lit('#8f8a7d', 0.8) : p.col('#a7a397'), Math.max(1.2, p.B * 0.026), false);
        p.strokePoly(pts.map((v, k) => (k % 3 === 2 ? v + 0.006 : v)), p.night ? p.lit('#efe9d8', 0.86) : p.col('#f7f4ea'), Math.max(0.8, p.B * 0.016), false);
      } });
      const tail = q.a - 0.5 * way;
      items.push({ d: depth(p, HUB + Math.cos(tail) * len, HUB + Math.sin(tail) * len) - 0.05, draw: () => wake(p, q) }, { d, draw: () => disc3d(p, q) });
    }
    for (const it of items.sort((a, b) => a.d - b.d)) it.draw();
  });
}
// A length of the tapering white mast with its collars, lit from its foot after dark.
function mast(p: Painter, z0: number, z1: number): void {
  const g = ctx(p), X = p.X(HUB, HUB), w = (z: number) => (0.044 - 0.013 * z) * p.S, hex = '#f5f2ea', n = Math.max(1, Math.round((z1 - z0) / 0.12));
  for (let k = 0; k < n; k++) {
    const a = z0 + (z1 - z0) * k / n, b = z0 + (z1 - z0) * (k + 1) / n, Ya = p.Y(HUB, HUB, a) + 0.4, Yb = p.Y(HUB, HUB, b), W = w(a), dim = 1.02 - 0.26 * a, c = (f: number) => (p.night ? p.lit(hex, f * dim) : p.col(hex, f));
    const grad = g.createLinearGradient(X - W, 0, X + W, 0);
    grad.addColorStop(0, c(0.95)); grad.addColorStop(0.35, c(1.05)); grad.addColorStop(1, c(0.64));
    g.fillStyle = grad; g.beginPath(); g.moveTo(X - W, Ya); g.lineTo(X - w(b), Yb); g.lineTo(X + w(b), Yb); g.lineTo(X + W, Ya); g.closePath(); g.fill();
  }
  for (const t of TIERS) if (t.z - 0.13 > z0 && t.z < z1) p.cylinder(HUB, HUB, t.z - 0.16, t.z - 0.1, 0.05 - 0.011 * t.z, p.night ? '#ffffff' : '#c4c0b5');
}

// ---- Wind Sculpture: the rings of blades

interface Ring { readonly n: number; readonly r: number; readonly h: number; readonly w: number; readonly crests: number; readonly lean: number; readonly lag: number }
const BLADES: readonly Ring[] = [
  { n: 15, r: 0.5, h: 1.22, w: 0.185, crests: 3, lean: 0.27, lag: 0 },
  { n: 9, r: 0.24, h: 1.86, w: 0.17, crests: 3, lean: 0.15, lag: 0.33 },
];
const FLOOR_Z = 0.05;

// A blade's middle line, its width direction and how far the wave's crest has reached it, at share f
// of its height. The crest bends a blade out and turns it.
interface Slice { readonly c: Vec; readonly w: Vec; readonly half: number; readonly crest: number }
function bladeAt(b: Ring, k: number, f: number, turn: number): Slice {
  const a = START + k / b.n * TAU, wave = b.crests * (k / b.n - b.lag) * TAU - turn * TAU, crest = 0.5 + 0.5 * Math.cos(wave), c = Math.cos(a), s = Math.sin(a);
  const out = b.r + f * f * (0.02 + b.lean * crest), side = f * f * 0.1 * Math.sin(wave), twist = f * (0.15 + 0.85 * crest), ct = Math.cos(twist), st = Math.sin(twist);
  return {
    c: [HUB + c * out - s * side, HUB + s * out + c * side, FLOOR_Z + b.h * f * (1 - 0.1 * crest * f)], w: [-s * ct + c * st, c * ct + s * st, 0],
    half: b.w / 2 * (f < 0.5 ? 0.62 + 0.38 * Math.sin(f * Math.PI) : Math.pow(Math.cos((f - 0.5) * Math.PI), 0.72)), crest,
  };
}
// Polished steel: what a facet turned to n sees of the bright sky on the left, the dark on the right and
// the ground. After dark it's blue from the lights in the floor, violet on the far side, white at the crest.
function steel(p: Painter, n: Vec, f: number, crest: number): string {
  let v = turned(p, n), d = dot(v, EYE);
  if (d < 0) { v = [-v[0], -v[1], -v[2]]; d = -d; }
  const rz = 2 * d * v[2] - EYE[2], left = (2 * d * v[1] - 2 * d * v[0]) * 0.72;
  if (p.night) {
    const up = (1.12 - 0.8 * f) * (0.72 + 0.4 * Math.abs(left)) + 0.55 * crest * crest * f, base = left > 0 ? blend([20, 40, 86], [70, 214, 255], Math.min(1, up)) : blend([22, 20, 62], [142, 92, 255], Math.min(1, up));
    return css(blend(base, [255, 255, 255], Math.min(0.9, Math.max(0, left) * 0.3 * up + 0.85 * crest * crest * crest * f)));
  }
  const base = rz > 0 ? blend([232, 242, 250], [112, 168, 220], Math.pow(rz, 0.7)) : blend([200, 216, 230], [122, 146, 170], Math.pow(-rz, 0.8));
  return css(left > 0 ? blend(base, [255, 255, 255], Math.min(0.96, left * 0.85 + 0.3 * crest * f)) : blend(base, [52, 78, 108], Math.min(0.76, -left * 0.8) * (1 - 0.4 * crest * f)));
}

// One blade, creased down its middle: two long facets, each shaded from foot to tip.
function blade(p: Painter, b: Ring, k: number, turn: number): void {
  const g = ctx(p), n = 10, line = Array.from({ length: n + 1 }, (_, i) => bladeAt(b, k, i / n, turn)), foot = line[0].c, tip = line[n].c;
  for (const side of [-1, 1]) {
    const pts: number[] = [];
    for (const q of line) pts.push(...q.c);
    for (let i = n; i >= 0; i--) { const q = line[i]; pts.push(q.c[0] + q.w[0] * q.half * side, q.c[1] + q.w[1] * q.half * side, q.c[2]); }
    const grad = g.createLinearGradient(p.X(foot[0], foot[1]), p.Y(foot[0], foot[1], foot[2]), p.X(tip[0], tip[1]), p.Y(tip[0], tip[1], tip[2]));
    for (const i of [0, 3, 6, 9]) {
      const lo = line[i], hi = line[i + 1], up: Vec = [hi.c[0] - lo.c[0], hi.c[1] - lo.c[1], hi.c[2] - lo.c[2]], w = lo.w, len = Math.hypot(...up) || 1;
      // The face's normal, folded away from the crease on each side.
      const o: Vec = [w[1] * up[2] / len, -w[0] * up[2] / len, (w[0] * up[1] - w[1] * up[0]) / len], c = Math.cos(0.5), s = Math.sin(0.5) * side;
      grad.addColorStop(i / 9, steel(p, [o[0] * c + w[0] * s, o[1] * c + w[1] * s, o[2] * c], i / 9, lo.crest));
    }
    p.poly(pts, grad as unknown as string);
  }
  p.strokePoly(line.flatMap((q) => [...q.c]), p.night ? 'rgba(210,240,255,0.5)' : 'rgba(255,255,255,0.75)', Math.max(0.5, p.B * 0.005), false);
}

function ringsOfBlades(m: DistrictModel, turn: number): void {
  // The box stops short of the round base's edge: its corners are empty, and sheep stand in them.
  m.add(HUB - 0.58, HUB - 0.58, 0, HUB + 0.58, HUB + 0.58, FLOOR_Z, (p) => {
    p.cylinder(HUB, HUB, 0, FLOOR_Z, 0.64, '#aab2ba'); p.disc(HUB, HUB, FLOOR_Z, 0.62, p.col('#7f8993')); p.disc(HUB, HUB, FLOOR_Z, 0.43, p.col('#98a2ab'));
    for (let k = 0; k < 15; k++) { const a = START + (k + 0.5) / 15 * TAU, x = HUB + Math.cos(a) * 0.57, y = HUB + Math.sin(a) * 0.57; if (p.night) glowAt(p, x, y, FLOOR_Z, 0.12, '#6fdcff', 0.6); p.disc(x, y, FLOOR_Z + 0.002, 0.016, p.night ? p.lit('#d8f6ff') : p.col('#dfe6ea')); }
  });
  m.mass.push([HUB - 0.6, HUB - 0.6, 1.2, 1.2, 0.08], [HUB - 0.45, HUB - 0.45, 0.9, 0.9, 1.0], [HUB - 0.22, HUB - 0.22, 0.44, 0.44, 1.8]);
  m.add(HUB - 0.9, HUB - 0.9, 0.42, HUB + 0.9, HUB + 0.9, 2.12, (p) => {
    const list: { d: number; b: Ring; k: number }[] = [];
    for (const b of BLADES) for (let k = 0; k < b.n; k++) { const a = START + k / b.n * TAU; list.push({ d: depth(p, HUB + Math.cos(a) * b.r, HUB + Math.sin(a) * b.r), b, k }); }
    if (p.night) glowAt(p, HUB, HUB, 0.5, 0.95, '#3fb4ff', 0.34);
    for (const q of list.sort((x, y) => x.d - y.d)) blade(p, q.b, q.k, turn);
  });
}
function bladeShadows(turn: number): number[][] {
  const out: number[][] = [];
  for (const b of BLADES) for (let k = 0; k < b.n; k++) {
    const left: number[] = [], right: number[] = [];
    for (let i = 0; i <= 6; i++) { const q = bladeAt(b, k, i / 6, turn), h = q.half * 0.8; left.push(q.c[0] - q.w[0] * h, q.c[1] - q.w[1] * h, q.c[2] - FLOOR_Z); right.unshift(q.c[0] + q.w[0] * h, q.c[1] + q.w[1] * h, q.c[2] - FLOOR_Z); }
    out.push([...left, ...right]);
  }
  return out;
}

// ---- Wind Sculpture: who's there

// Someone looking up at it, some with an arm out to point.
function watcher(m: DistrictModel, x: number, y: number, k: number): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.27, (p) => {
    figure(p, x, y, 0, k);
    if (k % 3) return;
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0.135), H = 0.2 * p.zk, side = p.X(HUB, HUB) >= X ? 1 : -1;
    g.strokeStyle = p.col('#e0ac82'); g.lineWidth = Math.max(0.9, H * 0.09); g.lineCap = 'round';
    g.beginPath(); g.moveTo(X + side * H * 0.1, Y); g.lineTo(X + side * H * 0.42, Y - H * 0.42); g.stroke(); g.lineCap = 'butt';
  });
}

// A child turning on the spot with arms out: half a turn in the loop.
function spinner(m: DistrictModel, x: number, y: number, k: number, turn: number, hex: string): void {
  m.add(x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, 0.19, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0), H = 0.165 * p.zk, a = (turn + k * 0.25) * Math.PI, reach = Math.cos(a), lift = Math.sin(a) * 0.12;
    if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.2)'; g.beginPath(); g.ellipse(X + H * 0.1, Y, H * 0.3, H * 0.12, 0, 0, TAU); g.fill(); }
    g.fillStyle = p.col('#c68a5e'); g.fillRect(X - H * 0.11, Y - H * 0.26, H * 0.08, H * 0.26); g.fillRect(X + H * 0.03, Y - H * 0.26, H * 0.08, H * 0.26);
    g.fillStyle = p.col(hex); g.beginPath(); g.moveTo(X - H * 0.32, Y - H * 0.24); g.lineTo(X - H * 0.09, Y - H * 0.7); g.lineTo(X + H * 0.09, Y - H * 0.7); g.lineTo(X + H * 0.32, Y - H * 0.24); g.closePath(); g.fill();
    g.strokeStyle = p.col('#e0ac82'); g.lineWidth = Math.max(0.9, H * 0.1); g.lineCap = 'round';
    g.beginPath(); g.moveTo(X - H * 0.55 * reach, Y - H * (0.66 + lift)); g.lineTo(X + H * 0.55 * reach, Y - H * (0.66 - lift)); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = p.col('#e0ac82'); g.beginPath(); g.arc(X, Y - H * 0.84, H * 0.15, 0, TAU); g.fill();
    g.fillStyle = p.col(['#6b4423', '#2b2018', '#d9b96b'][k % 3]); g.beginPath(); g.arc(X, Y - H * 0.87, H * 0.155, Math.PI, TAU); g.fill();
    g.beginPath(); g.arc(X - H * 0.2 * reach, Y - H * 0.84, H * 0.07, 0, TAU); g.arc(X + H * 0.2 * reach, Y - H * 0.84, H * 0.07, 0, TAU); g.fill();
  });
}

// A checked blanket with people lying back to look up, or sitting round it.
function blanket(m: DistrictModel, x: number, y: number, hex: string, k: number, sitting: boolean): void {
  const w = 0.3, d = 0.26, x0 = x - w / 2, y0 = y - d / 2;
  m.add(x0, y0, 0, x0 + w, y0 + d, sitting ? 0.16 : 0.06, (p) => {
    p.flat(x0, y0, 0.006, w, d, p.col('#f6f1e6'));
    for (let i = 0; i < 3; i++) { p.flat(x0 + (i + 0.25) * w / 3, y0, 0.007, w / 6, d, p.rgba(hex, 0.65)); p.flat(x0, y0 + (i + 0.25) * d / 3, 0.0075, w, d / 6, p.rgba(hex, 0.65)); }
    if (sitting) { for (const [a, b, i] of [[-0.07, -0.05, 0], [0.06, 0.02, 1], [-0.05, 0.07, 2]].sort((q, r) => depth(p, x + q[0], y + q[1]) - depth(p, x + r[0], y + r[1]))) figure(p, x + a, y + b, 0.008, k * 9 + i * 5, { seat: true, h: 0.17 }); return; }
    const g = ctx(p); g.lineCap = 'round';
    for (const [i, a] of [-0.05, 0.05].entries()) {
      const at = (v: number): [number, number, number] => [x + a, y + v, 0.022];
      p.line(...at(0.0), ...at(0.095), p.col(i ? '#3a4a66' : '#5f86bf'), Math.max(1.2, p.B * 0.024)); p.line(...at(-0.045), ...at(0.0), p.col(['#e8833a', '#2f8f8f', '#8c5bb8'][(k + i) % 3]), Math.max(1.6, p.B * 0.034));
      p.disc(x + a, y - 0.08, 0.026, 0.023, p.col(i ? '#8d5a3b' : '#f1c9a5')); p.disc(x + a, y - 0.092, 0.027, 0.017, p.col(i ? '#2b2018' : '#d9b96b'));
    }
    g.lineCap = 'butt';
  });
}

// A paper lantern on the grass, and a pinwheel on a stick that turns with everything else.
function lantern(m: DistrictModel, x: number, y: number): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.09, (p) => {
    if (p.night) glowAt(p, x, y, 0.045, 0.14, '#ffc25e', 0.6);
    p.box(x - 0.022, y - 0.022, 0.004, 0.044, 0.044, 0.066, p.night ? '#ffdc8c' : '#f7eccb', { glow: !!p.night, top: p.night ? '#fff3cf' : '#fffaf0' });
  });
  m.pool(x, y, 0.2, 0.26);
}
const PINWHEELS = ['#e5392b', '#f8c427', '#2c78dc', '#f6f1e6'] as const;
function pinwheel(m: DistrictModel, x: number, y: number, k: number, turn: number): void {
  m.add(x - 0.035, y - 0.035, 0, x + 0.035, y + 0.035, 0.27, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0.2), R = 0.075 * p.S, hex = PINWHEELS[k % 4], two = PINWHEELS[(k + 3) % 4], c = (h: string, f = 1) => (p.night ? p.lit(h, 0.86 * f) : p.col(h, f));
    p.line(x, y, 0, x, y, 0.2, p.col('#f4f1ea'), Math.max(0.8, p.B * 0.01));
    for (let i = 0; i < 4; i++) {
      const a = (i + turn + hash01(k, 1, 5)) * TAU / 4, at = (r: number, d: number): [number, number] => [X + Math.cos(a + d) * R * r, Y + Math.sin(a + d) * R * r];
      g.fillStyle = c(hex); g.beginPath(); g.moveTo(X, Y); g.lineTo(...at(1, 0)); g.lineTo(...at(0.86, 0.8)); g.closePath(); g.fill();
      g.fillStyle = c(two, 0.92); g.beginPath(); g.moveTo(X, Y); g.lineTo(...at(0.86, 0.8)); g.lineTo(...at(0.5, 1.1)); g.closePath(); g.fill();
    }
    g.fillStyle = c('#ffffff'); g.beginPath(); g.arc(X, Y, Math.max(0.6, R * 0.16), 0, TAU); g.fill();
  });
}

// A sheep standing square to `body` with its head up and turned to `look`, both angles on the ground.
function sheep(p: Painter, x: number, y: number, body: number, look: number, k: number): void {
  const s = 1.34, g = ctx(p), fx = Math.cos(body), fy = Math.sin(body), lx = Math.cos(look), ly = Math.sin(look);
  const at = (u: number, v: number): [number, number] => [x + (fx * u - fy * v) * s, y + (fy * u + fx * v) * s], wool = k % 6 === 4 ? '#5b514b' : '#f6f2e8', face = p.night ? p.lit('#1b1a20') : p.col('#2f2723');
  if (!p.night) { g.fillStyle = 'rgba(20,35,25,0.2)'; g.beginPath(); g.ellipse(p.X(x, y) + 0.018 * p.S, p.Y(x, y, 0), 0.1 * s * p.S, 0.05 * s * p.S, 0, 0, TAU); g.fill(); }
  g.lineCap = 'round';
  for (const [u, v] of [[0.045, -0.026], [-0.045, 0.026], [0.045, 0.026], [-0.045, -0.026]]) { const [a, b] = at(u, v); p.line(a, b, 0.055 * s, a, b, 0.004, p.night ? p.lit('#26232a') : p.col('#3b312b'), Math.max(1, p.B * 0.027 * s)); }
  g.lineCap = 'butt';
  // Wool, catching the lights in the ground after dark.
  const puff = (a: number, b: number, z: number, r: number) => {
    if (!p.night) { p.blob(a, b, z, r, wool); return; }
    const X = p.X(a, b), Y = p.Y(a, b, z), R = r * p.S, grad = g.createRadialGradient(X - R * 0.2, Y + R * 0.3, R * 0.1, X, Y, R * 1.05);
    grad.addColorStop(0, p.lit(wool, 0.74)); grad.addColorStop(0.6, p.lit(wool, 0.6)); grad.addColorStop(1, p.lit(wool, 0.4));
    g.fillStyle = grad; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
  };
  const [nx, ny] = at(0.078, 0), neck = 0.13 * s, pieces: { d: number; draw(): void }[] = [];
  for (const [u, v, z, r] of [[-0.05, 0, 0.083, 0.047], [0, 0, 0.088, 0.053], [0.04, 0, 0.09, 0.047], [-0.022, -0.026, 0.08, 0.04], [-0.022, 0.026, 0.08, 0.04], [0.024, -0.024, 0.083, 0.038], [0.024, 0.024, 0.083, 0.038], [-0.028, 0, 0.117, 0.036], [0.018, 0, 0.12, 0.037]]) {
    const [a, b] = at(u, v); pieces.push({ d: depth(p, a, b) + z * 0.5, draw: () => puff(a, b, z * s, r * s) });
  }
  const hx = nx + lx * 0.024 * s, hy = ny + ly * 0.024 * s;
  pieces.push({ d: depth(p, hx, hy) + 0.07, draw: () => {
    // Skull to muzzle, tipped up at whatever is going round overhead.
    const mx = nx + lx * 0.084 * s, my = ny + ly * 0.084 * s, ear = (q: number) => { p.line(nx, ny, neck + 0.014 * s, nx - ly * q * 0.05 * s, ny + lx * q * 0.05 * s, neck + 0.006 * s, face, Math.max(1, p.B * 0.017 * s)); };
    const near = depth(p, nx - ly, ny + lx) > depth(p, nx + ly, ny - lx) ? 1 : -1;
    puff(nx - fx * 0.014 * s, ny - fy * 0.014 * s, neck - 0.022 * s, 0.034 * s);
    ear(-near);
    g.lineCap = 'round';
    p.line(nx, ny, neck, mx, my, neck + 0.032 * s, face, Math.max(1.6, p.B * 0.034 * s));
    g.lineCap = 'butt';
    ear(near);
    puff(nx - lx * 0.012 * s, ny - ly * 0.012 * s, neck + 0.026 * s, 0.019 * s);
    if (p.B >= 80) for (const q of [-1, 1]) {
      const ex = nx + lx * 0.034 * s - ly * q * 0.013 * s, ey = ny + ly * 0.034 * s + lx * q * 0.013 * s;
      g.fillStyle = p.night ? 'rgba(255,246,220,0.9)' : '#f6f2e6'; g.beginPath(); g.arc(p.X(ex, ey), p.Y(ex, ey, neck + 0.028 * s), Math.max(0.6, p.B * 0.0058), 0, TAU); g.fill();
    }
  } });
  for (const q of pieces.sort((a, b) => a.d - b.d)) q.draw();
}
// The flock: where each sheep stands and which way its body faces.
type Spot = readonly [number, number, number];
const FLOCKS: readonly (readonly Spot[])[] = [
  [[1.47, 1.2, 0.4], [0.98, 1.5, 1.2], [0.52, 1.16, 0.7], [0.72, 0.6, 1.5], [1.32, 0.62, 0.2], [1.64, 1.62, 0.8], [1.3, 1.82, 1.5], [0.42, 1.7, 0.3], [0.71, 1.84, 1.0], [1.79, 1.24, 1.4], [1.72, 0.7, 0.9], [0.36, 0.74, 0.9], [0.2, 1.36, 1.3]],
  [[1.72, 1.72, 0.8], [1.42, 1.83, 1.4], [1.83, 1.41, 0.2], [0.27, 1.74, 0.5], [0.57, 1.83, 1.2], [0.17, 1.44, 1.5], [1.74, 0.28, 0.9], [1.83, 0.58, 0.3], [1.42, 0.17, 1.3], [0.27, 0.27, 0.7], [0.58, 0.17, 0.3], [0.17, 0.58, 1.1]],
];

function windSculpture(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const circle = (r: number, n = 44): number[] => { const out: number[] = []; for (let k = 0; k < n; k++) out.push(HUB + Math.cos(k / n * TAU) * r, HUB + Math.sin(k / n * TAU) * r); return out; };
  const lights = Array.from({ length: 6 }, (_, k): [number, number] => [HUB + Math.cos((k + 0.5) * TAU / 6) * 0.42, HUB + Math.sin((k + 0.5) * TAU / 6) * 0.42]);
  lot(m, C.lawn, (p) => {
    if (v === 0) {
      for (let k = 0; k < 6; k++) p.flat(0.03, 0.03 + k * 0.3233, 0.0035, 1.94, 0.1617, p.col('#8fd87a'));
      p.flat(HUB - 0.12, 1.3, 0.005, 0.24, 0.67, p.col(C.path));
      groundPoly(p, circle(0.56), 0.0052, p.col('#7a5a3c'));
      for (let k = 0; k < 66; k++) { const a = k / 66 * TAU, r = 0.505 + (k % 2) * 0.03; if (Math.abs(Math.cos(a)) * r > 0.14 || Math.sin(a) < 0) p.disc(HUB + Math.cos(a) * r, HUB + Math.sin(a) * r, 0.012, 0.025, p.col(['#e5392b', '#f8c427', '#4f9a45', '#4a86e0', '#f8c427'][k % 5])); }
      p.flat(HUB - 0.12, 1.4, 0.0125, 0.24, 0.2, p.col(C.path));
      groundPoly(p, circle(0.47), 0.013, p.col('#d8c69c')); groundPoly(p, circle(0.45), 0.0135, p.col(C.path));
      if (!p.night) castShadows(p, [...platesAt(now.turn).map((q) => rim(q, 18)), [HUB - 0.04, HUB, 0, HUB + 0.04, HUB, 0, HUB + 0.018, HUB, MAST_TOP, HUB - 0.018, HUB, MAST_TOP]]);
    } else {
      groundPoly(p, circle(0.95), 0.004, p.col('#c6bfb0')); groundPoly(p, circle(0.93), 0.005, p.col('#e4ddce'));
      for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; p.line(HUB + Math.cos(a) * 0.64, HUB + Math.sin(a) * 0.64, 0.006, HUB + Math.cos(a) * 0.93, HUB + Math.sin(a) * 0.93, 0.006, p.col('#cbc3b3'), Math.max(0.5, p.B * 0.005)); }
      if (!p.night) castShadows(p, bladeShadows(now.turn), 0.22);
    }
  });
  if (v === 0) {
    mastOfDiscs(m, now.turn);
    for (const [x, y] of lights) {
      m.add(x - 0.025, y - 0.025, 0, x + 0.025, y + 0.025, 0.03, (p) => { p.box(x - 0.02, y - 0.02, 0.013, 0.04, 0.04, 0.012, '#b7a981', { top: p.night ? '#fff2c4' : '#f3ecd6', glow: !!p.night }); if (p.night) glowAt(p, x, y, 0.04, 0.13, '#ffe9b0', 0.6); });
      m.pool(x, y, 0.34, 0.24);
    }
  } else { ringsOfBlades(m, now.turn); for (let k = 0; k < 6; k++) m.pool(HUB + Math.cos(k * TAU / 6) * 0.78, HUB + Math.sin(k * TAU / 6) * 0.78, 0.3, 0.12); }
  if (now.scene === 1) {
    // Every head follows the same arm, or crest, until the next one comes round.
    const look = START + now.turn * TAU / 3;
    FLOCKS[v].forEach(([x, y, body], k) => m.add(x - 0.13, y - 0.13, 0, x + 0.13, y + 0.13, 0.26, (p) => sheep(p, x, y, body, look, k)));
    const near: Spot[] = v === 0 ? [[1.1, 0.24, 16], [0.62, 0.24, 9], [1.88, 1.86, 22], [0.12, 1.86, 33], [1.88, 0.3, 45], [0.9, 1.88, 51], [0.14, 0.2, 57], [1.5, 0.2, 64]] : [[1.0, 1.86, 16], [1.86, 1.0, 9], [0.14, 1.0, 22], [1.0, 0.14, 33], [1.16, 1.86, 45], [1.86, 1.16, 51], [0.84, 1.86, 57], [0.14, 0.84, 64]];
    for (const [x, y, k] of clearOf(m, near.slice(0, st.busy ? 8 : 2), 0.02)) watcher(m, x, y, k + (st.closed ? 1 : 0));
    if (st.event) for (const [n, r] of [[14, 0.9], [10, 1.14]] as const) for (let k = 0; k < n; k++) {
      const a = (k + 0.4) / n * TAU, x = HUB + Math.cos(a) * r, y = HUB + Math.sin(a) * r;
      if (x > 0.08 && y > 0.08 && x < 1.92 && y < 1.92) for (const [px, py] of clearOf(m, [[x, y, 0]], 0.045)) lantern(m, px, py);
    }
    return;
  }
  bench(m, HUB, v === 0 ? 0.13 : 0.1, true); bench(m, 0.1, HUB, false);
  const spots: [number, number, number][] = v === 0 ? [[1.46, 1.42, 3], [0.62, 1.7, 14], [1.72, 1.02, 9]] : [[1.3, 1.78, 3], [0.62, 1.72, 14], [1.8, 1.14, 9]];
  if (st.event) {
    for (const [x, y, k] of [[1.7, 1.42, 1], [0.44, 1.64, 2], [1.42, 0.27, 3], [0.34, 0.42, 4]]) if (clearOf(m, [[x, y, 0]], 0.12).length) blanket(m, x, y, PINWHEELS[k % 3], k, true);
    for (const [x, y, k] of clearOf(m, spots.concat([[1.14, 1.72, 21], [0.86, 1.86, 35]]), 0.03)) watcher(m, x, y, k);
    // Pinwheels planted all round it, with lanterns between them.
    for (const [n, r, from] of [[15, 0.7, 0.1], [20, 0.88, 0.25], [12, 1.12, 0.3]] as const) for (let k = 0; k < n; k++) {
      const a = (k + from) / n * TAU, x = HUB + Math.cos(a) * r, y = HUB + Math.sin(a) * r;
      if (x > 0.08 && y > 0.08 && x < 1.92 && y < 1.92) for (const [px, py] of clearOf(m, [[x, y, 0]], 0.045)) if (k % 3 === 1) lantern(m, px, py); else pinwheel(m, px, py, k + n, now.turn);
    }
    return;
  }
  spinner(m, v === 0 ? 1.62 : 1.5, v === 0 ? 1.74 : 1.86, 0, now.turn, '#e98ad0');
  if (v === 0) blanket(m, 0.38, 1.36, '#e5392b', 1, false);
  if (st.busy) {
    spinner(m, v === 0 ? 1.4 : 0.36, v === 0 ? 1.84 : 1.84, 1, now.turn, '#f8c427'); spinner(m, v === 0 ? 1.82 : 0.18, v === 0 ? 1.56 : 1.62, 2, now.turn, '#2c78dc');
    if (v === 0) blanket(m, 1.6, 0.4, '#2c78dc', 2, false);
    spots.push([1.1, 1.72, 22], [0.84, 1.82, 27], [1.84, 0.72, 33], [0.3, 0.9, 41], [0.26, 0.36, 48], [1.0, 0.32, 52], [1.58, 1.2, 60], [0.16, 1.7, 66], [1.86, 1.3, 71], [1.68, 0.2, 75]);
  }
  for (const [x, y, k] of clearOf(m, spots, 0.02)) watcher(m, x, y, k + (st.closed ? 1 : 0));
}

export const WIND_SCULPTURE = defineDistrict({
  key: 'wind_sculpture', name: 'Wind Sculpture', family: 'public_art', size: 2, height: 2.2, variants: 2, frames: 4, beat: 0.3, scenes: 2,
  stages: ['Visitors stop and look up', 'A crowd, and children spinning', 'A quiet day', 'An evening of lanterns and pinwheels'],
  front: 'It reads the same from every side; the path comes in from +y.',
  lit: 'always',
  build: windSculpture,
});

export const LIGHT_FIELD = defineDistrict({
  key: 'light_field', name: 'Field of Light', family: 'public_art', size: 3, height: 0.8, variants: 2, frames: 4, beat: 0.5, scenes: 2,
  stages: ['Couples on the paths', 'Every path full of visitors', 'A quiet evening', 'Every light white gold at once, and everyone still'],
  front: 'The path comes in from +y; the deck is in the back corner, or in the middle.',
  lit: 'always',
  build: lightField,
});
