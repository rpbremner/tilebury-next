/* Four farms that follow the calendar. Their stages are seasons, not hours.

   Orchard (2x2): 0, apple rows round a red barn with a striped roadside stand; 1, peach trees in a
   ring round a white kiosk with a giant peach on its roof. Stage 0 is summer leaf, with a swing in
   the apple trees. Stage 1 is the harvest: fruit, pickers on ladders and stacked crates. Stage 2
   is newly planted whips on stakes with the stand shut. Stage 3 is the blossom, hung with paper
   lanterns, petals coming down. Scene 1: nets on long poles and a wooden periscope come over the
   back fence and help themselves while the farmer watches the street through a spyglass.

   Apiary (1x1): 0, painted box hives and a six-sided shed with honey running down its roof from a
   giant dipper; 1, straw skeps in the niches of an old brick wall and a honey house built like a
   giant skep. Stage 1 is high summer, bees everywhere. Stage 2 is winter, the hives wrapped or
   hooded. Stage 3: a swarm hangs in the tree and the keeper holds an empty box up to it. Scene 1:
   two neat clouds of bees wait at the curb while a crossing guard in a veil holds up a paddle.

   Fish Farm (2x2, the front on the water): 0, round green tanks, a walkway and a cedar shed; 1,
   long raceways under a gantry, with three painted net lofts. Stage 1: a net full of silver fish on
   the crane. Stage 2: tanks covered, water still. Stage 3: feeding time, the fish jumping. Scene 1:
   a line of pelicans waits behind a velvet rope while the clerk serves the first.

   Greenhouse (2x2): 0, three pitched glasshouses off a brick potting shed; 1, a white Victorian
   conservatory with a dome, and a new wing of lit shelves. The grow lights turn it magenta at
   night. Stage 1 is the full crop. Stage 2 is dark glass over bare benches. Stage 3 is winter: snow
   outside, pink light inside. Scene 1: by the door, folded loungers; in winter, the neighbors on
   them inside, round a paddling pool, their coats left out on a rail and the snowman in shades. */
import { hash01, hexRgb, mixRgb, rgbCss, scaleRgb } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  C, allSides, ctx, figure, glowAt, lot, onWall, prism, span, staffLit, stringLights, trail,
  type DistrictModel, type FigureOpts, type Painter, type Side,
} from './kit.ts';
import { boat, sway } from './props.ts';
import { Mesh } from './shapes.ts';

const TAU = Math.PI * 2, NIGHT = [12, 20, 48];
type Hues = readonly [string, string, string];   // where the light falls, the middle and the shaded side

// ---- Pieces the farms share ----------------------------------------------------------------------

// A color after dark with `k` of lamplight on it: 0 leaves it to the night, 1 shows it in full.
function shine(p: Painter, hex: string, f = 1, k = 0, a = 1): string {
  const c = scaleRgb(hexRgb(hex), f);
  return rgbCss(p.night ? mixRgb(c, NIGHT, 0.62 * (1 - k)) : c, a);
}
const near = (p: Painter, x: number, y: number): number => p.A(x, y) + p.Bv(x, y);

// Draws the pieces of one part back to front, each by where it stands.
function inOrder(p: Painter, bits: readonly (readonly [number, number, () => void])[]): void {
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

interface Dress extends FigureOpts { brim?: string; apron?: string; reach?: readonly number[]; k?: number }
// Someone at work: a figure with a brimmed hat, an apron, and hands that reach to [x, y, z, ...].
function worker(p: Painter, x: number, y: number, z: number, seed: number, o: Dress = {}): void {
  figure(p, x, y, z, seed, o);
  const g = ctx(p), H = (o.h ?? 0.2) * p.zk, X = p.X(x, y), top = p.Y(x, y, z) - H * ((o.seat ? 0.12 : 0.42) + 0.36);
  if (o.apron) { g.fillStyle = p.col(o.apron); g.fillRect(X - H * 0.1, top + H * 0.1, H * 0.2, H * 0.44); }
  for (let k = 0; o.reach && k + 2 < o.reach.length; k += 3) {
    g.strokeStyle = p.col(o.shirt ?? '#f1c9a5'); g.lineWidth = Math.max(0.8, H * 0.09); g.lineCap = 'round';
    g.beginPath(); g.moveTo(X + (k % 2 ? 0.12 : -0.12) * H, top + H * 0.08); g.lineTo(p.X(o.reach[k], o.reach[k + 1]), p.Y(o.reach[k], o.reach[k + 1], o.reach[k + 2])); g.stroke();
    g.lineCap = 'butt';
  }
  if (o.brim) {
    g.fillStyle = p.col(o.brim, 0.92); g.beginPath(); g.ellipse(X, top - H * 0.16, H * 0.25, H * 0.09, 0, 0, TAU); g.fill();
    g.fillStyle = p.col(o.brim, 1.06); g.beginPath(); g.ellipse(X, top - H * 0.19, H * 0.13, H * 0.12, 0, Math.PI, TAU); g.fill();
  }
}
function put(m: DistrictModel, x: number, y: number, seed: number, o: Dress = {}, z = 0): void {
  m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + (o.h ?? 0.2) * (o.seat ? 0.75 : 1) + 0.02, (p) => worker(p, x, y, z, seed, o));
}

// A fence in short pieces along x or y at `at`: `draw` gets a piece's ends and a way to place a
// point along it. Runs along y stop short of the corners so that the pieces never overlap.
type Along = (u: number, z: number) => [number, number, number];
function fenceRun(m: DistrictModel, alongX: boolean, at: number, lo: number, hi: number, h: number, draw: (p: Painter, a: number, b: number, on: Along) => void): void {
  const n = Math.max(1, Math.round((hi - lo) / 0.24));
  for (let k = 0; k < n; k++) {
    const a = lo + (hi - lo) * k / n, b = lo + (hi - lo) * (k + 1) / n, on: Along = alongX ? (u, z) => [u, at, z] : (u, z) => [at, u, z];
    if (alongX) m.add(a, at - 0.012, 0, b, at + 0.012, h, (p) => draw(p, a, b, on));
    else m.add(at - 0.012, a, 0, at + 0.012, b, h, (p) => draw(p, a, b, on));
  }
}
const railed = (hex: string, h = 0.1) => (p: Painter, a: number, b: number, on: Along): void => {
  const w = Math.max(0.8, p.B * 0.011);
  for (const z of [h * 0.45, h * 0.85]) p.line(...on(a, z), ...on(b, z), p.col(hex), w);
  for (const u of [a + (b - a) * 0.04, (a + b) / 2]) p.line(...on(u, 0), ...on(u, h), p.col(hex, 0.8), w * 1.5);
};
const picketed = (hex: string, h = 0.1) => (p: Painter, a: number, b: number, on: Along): void => {
  const n = p.B < 56 ? 3 : 6, w = (b - a) / n;
  for (const z of [h * 0.3, h * 0.7]) p.line(...on(a, z), ...on(b, z), p.col(hex, 0.86), Math.max(0.6, p.B * 0.008));
  for (let k = 0; k < n; k++) { const u = a + k * w; p.poly([...on(u + w * 0.14, 0), ...on(u + w * 0.74, 0), ...on(u + w * 0.74, h * 0.86), ...on(u + w * 0.44, h), ...on(u + w * 0.14, h * 0.86)], p.col(hex, k % 2 ? 0.98 : 1.03)); }
};
const boarded = (hex: string, h: number) => (p: Painter, a: number, b: number, on: Along): void => {
  const n = 4, w = (b - a) / n;
  for (let k = 0; k < n; k++) { const u = a + k * w, z = h - 0.012 * ((k * 7 + Math.round(a * 20)) % 3) / 2; p.poly([...on(u, 0), ...on(u + w * 0.94, 0), ...on(u + w * 0.94, z), ...on(u, z)], p.col(hex, [0.94, 1.02, 0.88, 0.98][(k + Math.round(a * 9)) % 4])); }
};

// Crates of fruit in a stack: `n` along the bottom, one fewer in each layer above.
function stack(m: DistrictModel, x: number, y: number, n: number, layers: number, fill: string, alongX = true): void {
  const w = 0.1, d = 0.08, h = 0.05, W = alongX ? n * w : d, D = alongX ? d : n * w;
  m.add(x, y, 0, x + W, y + D, layers * h + 0.02, (p) => {
    for (let r = 0; r < layers; r++) for (let q = 0; q < n - r; q++) {
      const k = near(p, 1, 0) - near(p, 0, 0) > 0 === alongX || (!alongX && near(p, 0, 1) - near(p, 0, 0) > 0) ? q : n - r - 1 - q;
      const u = (k + r / 2) * w, a = x + (alongX ? u : 0), b = y + (alongX ? 0 : u), cw = alongX ? w - 0.008 : d, cd = alongX ? d : w - 0.008;
      p.box(a, b, r * h, cw, cd, h - 0.006, '#c79c62', { top: '#7d5a38', faces: allSides((q2, s) => { const [pl, lo, hi] = span(s, a, b, cw, cd); q2.wall(s, pl, lo, hi, r * h + 0.02, r * h + 0.026, q2.col('#8f6a40', q2.shadeOf(s))); }) });
      const at: number[] = [];
      for (let j = 0; j < 6; j++) at.push(p.X(a + cw * (0.2 + 0.3 * (j % 3)), b + cd * (j > 2 ? 0.7 : 0.3)), p.Y(a + cw * (0.2 + 0.3 * (j % 3)), b + cd * (j > 2 ? 0.7 : 0.3), r * h + h + 0.002));
      specks(p, at, 0.016, p.col(fill));
    }
  });
  m.shade(x, y, W, D, layers * h);
}

// ---- Orchard -------------------------------------------------------------------------------------

// `bloom` runs from the sunny side of a tree in flower to its shaded side.
interface Crop { fruit: string; trunk: string; leaf: Hues; ripe: Hues; bloom: readonly [Hues, Hues, Hues] }
const APPLES: Crop = {
  fruit: '#dc2a2a', trunk: '#6b4a2f', leaf: ['#a3dc70', '#5fae4d', '#37803f'], ripe: ['#b9d861', '#7bac45', '#4a8038'],
  bloom: [['#ffffff', '#fff1f5', '#f7d0dc'], ['#fffafc', '#fde0e9', '#f1b3c8'], ['#fdeef3', '#f6c5d5', '#e394b0']],
};
const PEACHES: Crop = {
  fruit: '#f98a34', trunk: '#efe9dc', leaf: ['#b4e074', '#76b54f', '#46873d'], ripe: ['#acd76a', '#6eaa49', '#40803a'],
  bloom: [['#ffffff', '#fdd5e2', '#f4a6c1'], ['#fff0f5', '#fab8ce', '#e98aab'], ['#fbd9e4', '#f29bb9', '#d96c96']],
};

type Growth = 'leaf' | 'ripe' | 'bloom';
// A round fruit tree: a forked trunk under a crown of leaves, hung with fruit, or a cloud of blossom
// that the lanterns light from below.
function fruited(m: DistrictModel, x: number, y: number, s: number, seed: number, crop: Crop, growth: Growth, fruit: number): void {
  m.add(x - 0.045, y - 0.045, 0, x + 0.045, y + 0.045, 0.45 * s, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0), R = 0.142 * s * p.S, cy = Y - 0.12 * s * p.zk - R * 0.86, roll = (k: number, q: number) => hash01(k, q, seed);
    g.strokeStyle = p.col(crop.trunk); g.lineWidth = Math.max(1, R * 0.2); g.lineCap = 'round';
    g.beginPath(); g.moveTo(X, Y); g.lineTo(X, cy + R * 0.4); g.moveTo(X, cy + R * 0.75); g.lineTo(X - R * 0.5, cy + R * 0.2); g.moveTo(X, cy + R * 0.7); g.lineTo(X + R * 0.48, cy + R * 0.2); g.stroke();
    g.lineCap = 'butt';
    if (growth === 'bloom') {
      const lamp = staffLit(p), n = p.B < 56 ? 11 : 30, loose: number[][] = [[], []];
      for (let k = n - 1; k >= 0; k--) {
        const t = Math.sqrt((k + 0.5) / n), a = k * 2.39996 + seed, u = Math.cos(a) * t * 0.88, w = Math.sin(a) * t * 0.76, side = u * 0.8 + w + 0.5 * (roll(k, 2) - 0.5);
        ball(p, X + u * R, cy + w * R, R * (p.B < 56 ? 0.42 : 0.33 - 0.08 * t + 0.1 * roll(k, 1)), crop.bloom[side > 0.3 ? 2 : side > -0.25 ? 1 : 0], lamp ? 0.6 + 0.42 * w : 0);
      }
      // Single flowers over the cloud, and a few loose round its edge.
      if (p.B >= 56) for (let k = 0; k < 40; k++) { const a = roll(k, 3) * TAU, t = k < 14 ? 0.98 + 0.18 * roll(k, 4) : 0.9 * Math.sqrt(roll(k, 4)); loose[k % 3 ? 0 : 1].push(X + Math.cos(a) * t * R, cy + Math.sin(a) * t * R * 0.9); }
      specks(p, loose[0], 0.008, shine(p, '#ffffff', 1, lamp ? 0.75 : 0)); specks(p, loose[1], 0.0075, shine(p, crop.bloom[2][2], 1.06, lamp ? 0.65 : 0));
      return;
    }
    const hue = growth === 'ripe' ? crop.ripe : crop.leaf;
    for (const [u, w, r] of [[-0.44, 0.2, 0.6], [0.46, 0.16, 0.58], [0.02, 0.4, 0.58], [-0.22, -0.32, 0.62], [0.3, -0.28, 0.56], [0, 0, 0.7]]) {
      ball(p, X + (u + 0.12 * (hash01(seed, u * 50, 3) - 0.5)) * R, cy + w * R, R * r, hue);
    }
    // Fruit in twos and threes, partly behind the leaves.
    const at: number[] = [], glint: number[] = [];
    for (let k = 0; k < fruit; k++) {
      const c = k >> 1, a = c * 2.39996 + seed, t = 0.82 * Math.sqrt((c + 0.7) / (fruit / 2 + 0.5)), u = X + (Math.cos(a) * t + (k & 1 ? 0.2 : 0) + 0.16 * (roll(k, 5) - 0.5)) * R, w = cy + (Math.sin(a) * t * 0.84 + 0.08 + (k & 1 ? 0.1 : 0)) * R;
      at.push(u, w); glint.push(u - R * 0.05, w - R * 0.06);
    }
    if (!fruit) return;
    specks(p, at, 0.022, p.col(crop.fruit));
    if (p.B < 80) return;
    specks(p, glint, 0.0065, p.rgba('#ffffff', 0.6));
    for (let k = 0; k < 5; k++) { const a = roll(k, 6) * TAU, t = 0.2 + 0.6 * roll(k, 7); g.fillStyle = p.col(hue[1], 1.08); g.beginPath(); g.ellipse(X + Math.cos(a) * t * R, cy + Math.sin(a) * t * R, R * 0.17, R * 0.1, a, 0, TAU); g.fill(); }
  });
  m.softShadow(x, y, 0.13 * s, 0.34 * s);
}

// A line of lights along x or y from `lo` to `hi`. It hangs from posts, unless one end (0 or 1) is tied
// to something tall already there; `foot` is how high the posts start, for one standing on an arch.
interface Hung { tied?: 0 | 1; foot?: number }
function strung(m: DistrictModel, alongX: boolean, at: number, lo: number, hi: number, z: number, drop: number, { tied, foot = 0 }: Hung, draw: (p: Painter, spot: (u: number) => [number, number]) => void): void {
  const spot = (u: number): [number, number] => (alongX ? [u, at] : [at, u]), zb = z - drop, posts = [lo, hi].filter((_, k) => k !== tied);
  const post = (p: Painter, u: number, a: number, b: number): void => { const [x, y] = spot(u); p.line(x, y, a, x, y, b, p.col('#8a6a48'), Math.max(1, p.B * 0.012)); };
  if (foot < zb) for (const u of posts) { const [x, y] = spot(u); m.add(x - 0.01, y - 0.01, foot, x + 0.01, y + 0.01, zb, (p) => post(p, u, foot, zb)); }
  const [x0, y0] = spot(tied === 0 ? lo + 0.13 : lo), [x1, y1] = spot(tied === 1 ? hi - 0.13 : hi);
  m.add(x0 - 0.01, y0 - 0.01, zb, x1 + 0.01, y1 + 0.01, z + 0.01, (p) => { for (const u of posts) post(p, u, Math.max(foot, zb), z); draw(p, spot); });
}

// Paper lanterns on a line.
function lanterns(m: DistrictModel, alongX: boolean, at: number, lo: number, hi: number, z: number, seed: number, hung: Hung = {}): void {
  const n = Math.max(2, Math.round((hi - lo) / 0.15));
  strung(m, alongX, at, lo, hi, z, 0.13, hung, (p, spot) => {
    const on = staffLit(p), dip = (t: number) => z - 0.05 * 4 * t * (1 - t), v: number[] = [], g = ctx(p);
    for (let k = 0; k <= n; k++) v.push(...spot(lo + (hi - lo) * k / n), dip(k / n));
    p.strokePoly(v, p.rgba('#5b4a3a', 0.8), Math.max(0.5, p.B * 0.004), false);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, [x, y] = spot(lo + (hi - lo) * t), zz = dip(t) - 0.035, X = p.X(x, y), Y = p.Y(x, y, zz), R = 0.029 * p.S, hue = ['#fff1cf', '#ffb39c', '#ffe08a', '#ffc4d8'][(k + seed) & 3];
      if (on) { glowAt(p, x, y, zz, 0.13, '#ffd9a0', 0.5); g.fillStyle = p.lit(hue); } else g.fillStyle = p.col(hue);
      g.beginPath(); g.ellipse(X, Y, R, R * 1.06, 0, 0, TAU); g.fill();
      g.fillStyle = on ? 'rgba(255,255,255,0.65)' : p.rgba('#c7774f', 0.35); g.beginPath(); g.ellipse(X + (on ? 0 : R * 0.3), Y + (on ? 0 : R * 0.15), R * 0.55, R * 0.7, 0, 0, TAU); g.fill();
    }
  });
  for (let k = 1; k < 4; k++) { const [x, y] = alongX ? [lo + (hi - lo) * k / 4, at] : [at, lo + (hi - lo) * k / 4]; m.pool(x, y, 0.34, 0.2, true); }
}

// Bulbs on a line, lit when the farm is staffed.
function bulbRun(m: DistrictModel, alongX: boolean, at: number, lo: number, hi: number, z: number, hung: Hung = {}): void {
  const n = hung.tied === undefined ? Math.max(1, Math.round((hi - lo) / 0.5)) : 1;
  strung(m, alongX, at, lo, hi, z, 0.09, hung, (p, spot) => { const v: number[] = []; for (let k = 0; k <= n; k++) v.push(...spot(lo + (hi - lo) * k / n), z); stringLights(p, v, true); });
  for (let k = 0; k <= n; k++) { const u = lo + (hi - lo) * k / n; m.pool(alongX ? u : at, alongX ? at : u, 0.36, 0.2, true); }
}

// A white arch over the way in, set with bulbs.
function gateArch(m: DistrictModel, x0: number, x1: number, y: number, st: Stage): void {
  const c = (x0 + x1) / 2, r = (x1 - x0) / 2 - 0.012;
  m.add(x0, y - 0.012, 0, x1, y + 0.012, 0.37, (p) => {
    const v: number[] = [c - r, y, 0], on = staffLit(p) && !st.closed, g = ctx(p);
    for (let k = 0; k <= 12; k++) { const a = Math.PI * (1 - k / 12); v.push(c + Math.cos(a) * r, y, 0.24 + Math.sin(a) * 0.11); }
    v.push(c + r, y, 0);
    p.strokePoly(v, p.col('#fbf8f0'), Math.max(1.4, p.B * 0.022), false); p.strokePoly(v, p.col('#8fc36a'), Math.max(0.8, p.B * 0.009), false);
    for (let k = 1; k < v.length / 3 - 1; k++) {
      const X = p.X(v[k * 3], y), Y = p.Y(v[k * 3], y, v[k * 3 + 2]);
      if (on) glowAt(p, v[k * 3], y, v[k * 3 + 2], 0.06, '#ffdf9a', 0.5);
      g.fillStyle = on ? p.lit('#fff0c4') : p.col('#f7a6bd'); g.beginPath(); g.arc(X, Y, Math.max(0.8, 0.012 * p.S), 0, TAU); g.fill();
    }
  });
  if (!st.closed) m.pool(c, y - 0.05, 0.34, 0.26, true);
}

// A whip in its first year: a stake, a white guard and a tuft of leaves.
function whip(m: DistrictModel, x: number, y: number): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.2, (p) => {
    const w = Math.max(0.8, p.B * 0.01);
    p.line(x + 0.018, y - 0.01, 0, x + 0.018, y - 0.01, 0.17, p.col('#b58a55'), w * 1.3);
    p.line(x, y, 0, x, y, 0.15, p.col('#7a5a3c'), w);
    p.line(x, y, 0.004, x, y, 0.065, p.col('#f4f1ea'), w * 2.2);
    p.blob(x - 0.008, y, 0.145, 0.026, '#8cc85a'); p.blob(x + 0.008, y, 0.17, 0.02, '#a5d66c');
  });
}

// A red barn with a gambrel roof, its doors in the gable ends, an apple in a white round over the
// front ones and a little cupola on the ridge.
function redBarn(m: DistrictModel, x: number, y: number, w: number, d: number, h: number, rh: number, st: Stage): void {
  const wall = '#b9382c', trim = '#f4efe4', cx = x + w / 2, cy = y + d / 2, ov = 0.03, roof = '#5f6b75';
  m.box(x, y, 0, w, d, h, wall, { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), c = (lo + hi) / 2, lw = Math.max(0.8, p.B * 0.01);
    for (const u of [lo, hi - 0.016]) p.wall(s, pl, u, u + 0.016, 0, h, p.col(trim, f));
    if (s === 'n' || s === 's') {
      const half = 0.13, top = 0.2, open = s === 's' && !st.closed;
      p.wall(s, pl, c - half - 0.014, c + half + 0.014, 0, top + 0.014, p.col(trim, f));
      p.wall(s, pl, c - half, c + half, 0, top, open ? (staffLit(p) ? p.lit('#ffcf7a') : p.col('#3b2a22', f)) : p.col('#9c2f25', f));
      const on = (u: number, z: number): [number, number, number] => { const [a, b] = onWall(s, pl, u); return [a, b, z]; };
      // The doors stand open against the wall by day, and shut with their crosses showing in winter.
      for (const [a, b] of open ? [[c - half * 1.95, c - half - 0.014], [c + half + 0.014, c + half * 1.95]] : [[c - half, c], [c, c + half]]) {
        p.wall(s, pl, a, b, 0, top, p.col('#a83327', f));
        p.line(...on(a, 0.004), ...on(b, top), p.col(trim, f), lw); p.line(...on(b, 0.004), ...on(a, top), p.col(trim, f), lw);
        p.strokePoly([...on(a, 0.004), ...on(b, 0.004), ...on(b, top), ...on(a, top)], p.col(trim, f), lw, true);
      }
    } else for (const u of [lo + (hi - lo) * 0.28, lo + (hi - lo) * 0.72]) {
      p.wall(s, pl, u - 0.05, u + 0.05, 0.085, 0.185, p.col(trim, f));
      p.wall(s, pl, u - 0.037, u + 0.037, 0.097, 0.173, staffLit(p) && !st.closed ? p.lit('#ffd98a') : p.col('#3d4a52', f));
      p.line(...onWall(s, pl, u), 0.097, ...onWall(s, pl, u), 0.173, p.col(trim, f), lw * 0.7);
    }
  }) });
  const half = w / 2 + ov, prof: [number, number][] = [[-half, h - 0.015], [-half * 0.62, h + rh * 0.62], [0, h + rh], [half * 0.62, h + rh * 0.62], [half, h - 0.015]];
  const mesh = new Mesh(), y0 = y - ov, y1 = y + d + ov;
  for (let k = 0; k < 4; k++) {
    const [u0, z0] = prof[k], [u1, z1] = prof[k + 1];
    mesh.face([cx + u0, y0, z0, cx + u1, y0, z1, cx + u1, y1, z1, cx + u0, y1, z0], roof, cx, cy, h);
  }
  for (const gy of [y, y + d]) mesh.face([cx - w / 2, gy, h, ...prof.slice(1, 4).flatMap(([u, z]) => [cx + u * 0.94, gy, z - 0.008]), cx + w / 2, gy, h], wall, cx, cy, h + rh / 2);
  m.add(x - ov, y0, h - 0.015, x + w + ov, y1, h + rh + 0.13, (p) => {
    mesh.draw(p);
    const s: Side = p.visible('s') ? 's' : 'n', pl = s === 's' ? y + d : y, edge = s === 's' ? y1 : y0, f = p.shadeOf(s), lw = Math.max(1, p.B * 0.015);
    p.strokePoly(prof.flatMap(([u, z]) => [cx + u, edge, z]), p.col(trim, f * 1.06), lw, false);
    const ring: number[] = [], out = s === 's' ? 0.002 : -0.002, z = h + rh * 0.42;
    for (let k = 0; k < 16; k++) ring.push(cx + Math.cos(k / 16 * TAU) * 0.075, pl + out, z + Math.sin(k / 16 * TAU) * 0.085);
    p.poly(ring, p.col(trim, f));
    const X = p.X(cx, pl), Y = p.Y(cx, pl, z - 0.006), r = 0.052 * p.S, g = ctx(p);
    g.fillStyle = p.col('#d92b2b'); g.beginPath(); g.ellipse(X - r * 0.32, Y, r * 0.62, r * 0.82, 0.12, 0, TAU); g.ellipse(X + r * 0.32, Y, r * 0.62, r * 0.82, -0.12, 0, TAU); g.fill();
    g.fillStyle = p.col('#4f9c45'); g.beginPath(); g.ellipse(X + r * 0.4, Y - r * 1.02, r * 0.42, r * 0.2, -0.6, 0, TAU); g.fill();
    // The cupola and its vane.
    p.box(cx - 0.04, cy - 0.04, h + rh - 0.02, 0.08, 0.08, 0.07, trim, { faces: allSides((q, side) => { const [a, lo, hi] = span(side, cx - 0.04, cy - 0.04, 0.08, 0.08); q.wall(side, a, lo + 0.018, hi - 0.018, h + rh, h + rh + 0.036, q.col('#4a5058', q.shadeOf(side))); }) });
    p.hipRoof(cx - 0.04, cy - 0.04, h + rh + 0.05, 0.08, 0.08, 0.05, roof, 0.014);
  });
  m.mark(x, y, w, d, h + rh * 0.8);
}

// The roadside stand: a counter of fruit under a striped canvas roof on posts.
function fruitStand(m: DistrictModel, x: number, y: number, st: Stage, fruit: string, stripe: string): void {
  const w = 0.5, d = 0.24, z0 = 0.235, z1 = 0.335, cy = y + d / 2;
  m.add(x - 0.02, y - 0.03, 0, x + w + 0.02, y + d + 0.05, z1 + 0.01, (p) => {
    const lamp = staffLit(p) && !st.closed ? 0.85 : 0, lw = Math.max(1, p.B * 0.013), post = (a: number, b: number) => [a, b, () => p.line(a, b, 0, a, b, z0 + 0.01, shine(p, '#efe8da', 1, lamp * 0.6), lw)] as const;
    if (lamp) glowAt(p, x + w / 2, y + d, 0.12, 0.42, '#ffd98a', 0.3);
    inOrder(p, [
      [x + w / 2, y + 0.01, () => p.box(x + 0.02, y, 0, w - 0.04, 0.016, 0.17, '#b98d5b')],
      post(x + 0.015, y + 0.01), post(x + w - 0.015, y + 0.01), post(x + 0.015, y + d), post(x + w - 0.015, y + d),
      ...(st.closed ? [] : [[x + w * 0.4, y + 0.08, () => worker(p, x + w * 0.4, y + 0.08, 0, 41, { shirt: '#f4f1ea', apron: '#4f9c45' })] as const]),
      [x + w / 2, y + d - 0.05, () => {
        const n = 5, cw = (w - 0.06) / n;
        p.box(x + 0.03, y + d - 0.09, 0, w - 0.06, 0.08, 0.05, '#a87d4e');
        for (let k = 0; k < n; k++) {
          const a = x + 0.03 + k * cw;
          p.box(a + 0.004, y + d - 0.088, 0.05, cw - 0.008, 0.074, 0.035, '#c79c62', { top: '#7d5a38' });
          if (st.closed) continue;
          const at: number[] = [], hue = k % 3 === 1 ? '#9bc53d' : k % 3 === 2 ? '#f2b63c' : fruit;
          for (let j = 0; j < 6; j++) { const u = a + cw * (0.22 + 0.28 * (j % 3)), b = y + d - 0.07 + (j > 2 ? 0.036 : 0); at.push(p.X(u, b), p.Y(u, b, 0.09)); }
          specks(p, at, 0.0175, shine(p, hue, 1, lamp));
        }
      }],
    ]);
    if (st.closed) {
      // Bare poles, with the canvas rolled up along the ridge.
      const bar = p.col('#c9a46a');
      for (const u of [x + 0.015, x + w - 0.015]) p.strokePoly([u, y + 0.01, z0, u, cy, z1 - 0.02, u, y + d, z0], bar, lw, false);
      for (const b of [y + 0.01, y + d]) p.line(x + 0.015, b, z0, x + w - 0.015, b, z0, bar, lw);
      p.line(x, cy, z1 - 0.012, x + w, cy, z1 - 0.012, p.col('#efe6d6'), lw * 2.4); p.line(x, cy, z1 - 0.018, x + w, cy, z1 - 0.018, p.col(stripe, 0.8), lw * 0.7);
      return;
    }
    // Canvas: striped slopes to the street and the back, with a scalloped edge.
    const n = 10, slope = (side: 1 | -1) => {
      for (let k = 0; k < n; k++) {
        const a = x - 0.015 + (w + 0.03) * k / n, b = x - 0.015 + (w + 0.03) * (k + 1) / n, e = side > 0 ? y + d + 0.045 : y - 0.025, hue = k % 2 ? '#f7f3ea' : stripe;
        p.poly([a, cy, z1, b, cy, z1, b, e, z0, a, e, z0], shine(p, hue, side > 0 ? 1.02 : 0.86, lamp * 0.55));
        if (side > 0 === p.visible('s')) p.poly([a, e, z0, b, e, z0, b, e, z0 - 0.022, (a + b) / 2, e, z0 - 0.034, a, e, z0 - 0.022], shine(p, hue, 0.9, lamp * 0.7));
      }
    };
    if (p.visible('s')) { slope(-1); slope(1); } else { slope(1); slope(-1); }
    const gx = p.visible('e') ? x + w + 0.015 : x - 0.015;
    p.poly([gx, y - 0.025, z0, gx, y + d + 0.045, z0, gx, cy, z1], shine(p, stripe, 0.8, lamp * 0.4));
  });
  m.mark(x, y, w, d, z1);
}

// A white kiosk with a hatch on every side, a scalloped awning all round, and a giant peach on top
// that glows after dark. Out of season the peach sits under a tarpaulin.
function peachKiosk(m: DistrictModel, x: number, y: number, st: Stage): void {
  const r = 0.17, h = 0.24, outline: number[] = [], rim = new Mesh();
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; outline.push(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  for (let k = 0; k < 16; k++) rim.revolve(x, y, [r + 0.1, h - 0.035, r - 0.02, h + 0.045], 1, k % 2 ? '#fbf7ee' : '#f28a5b', { from: k / 16 * TAU, to: (k + 1) / 16 * TAU });
  m.add(x - r, y - r, 0, x + r, y + r, h, (p) => {
    const on = staffLit(p) && !st.closed;
    prism(p, outline, 0, h, '#faf6ec');
    for (let k = 0; k < 8; k++) {
      const x0 = outline[2 * k], y0 = outline[2 * k + 1], x1 = outline[(2 * k + 2) % 16], y1 = outline[(2 * k + 3) % 16], nx = y1 - y0, ny = -(x1 - x0);
      if (near(p, nx, ny) - near(p, 0, 0) <= 1e-6) continue;
      const at = (t: number, z: number, out = 0.001): number[] => [x0 + (x1 - x0) * t + nx * out * 7, y0 + (y1 - y0) * t + ny * out * 7, z];
      p.poly([...at(0.04, 0), ...at(0.96, 0), ...at(0.96, 0.035), ...at(0.04, 0.035)], p.col('#f28a5b', 0.9));
      p.poly([...at(0.12, 0.1), ...at(0.88, 0.1), ...at(0.88, 0.2), ...at(0.12, 0.2)], st.closed ? p.col('#d8d1c2', 0.92) : on ? p.lit('#ffd98a') : p.col('#5b4a42'));
      if (st.closed) continue;
      p.poly([...at(-0.02, 0.085, 0.04), ...at(1.02, 0.085, 0.04), ...at(1.02, 0.1, 0.04), ...at(-0.02, 0.1, 0.04)], p.col('#c79c62'));
      const dots: number[] = [];
      for (let j = 0; j < 3; j++) { const [a, b, z] = at(0.24 + 0.26 * j, 0.112, 0.03); dots.push(p.X(a, b), p.Y(a, b, z)); }
      specks(p, dots, 0.02, on ? p.lit('#f58a3c') : p.col('#f58a3c'));
    }
  });
  m.add(x - r - 0.1, y - r - 0.1, h, x + r + 0.1, y + r + 0.1, 0.78, (p) => {
    rim.draw(p, staffLit(p) && !st.closed ? { glow: [0, 0.9] } : {});
    const g = ctx(p), X = p.X(x, y), R = 0.19 * p.S, Y = p.Y(x, y, h + 0.04) - R * 0.9, on = staffLit(p) && !st.closed ? 0.9 : 0;
    if (st.closed) {
      ball(p, X, Y, R, ['#9db0a0', '#6f8878', '#465c50']);
      g.strokeStyle = p.col('#d9c9a0'); g.lineWidth = Math.max(0.8, R * 0.05);
      g.beginPath(); g.ellipse(X, Y, R * 0.42, R, 0, 0, TAU); g.moveTo(X + R, Y); g.ellipse(X, Y, R, R * 0.34, 0, 0, Math.PI); g.stroke();
      return;
    }
    if (on) glowAt(p, x, y, h + 0.24, 0.46, '#ffb070', 0.42);
    ball(p, X, Y, R, ['#ffe2a8', '#f9a35c', '#dc5540'], on);
    const blush = g.createRadialGradient(X + R * 0.5, Y + R * 0.1, 0, X + R * 0.5, Y + R * 0.1, R * 0.95);
    blush.addColorStop(0, shine(p, '#e23f3f', 1, on, 0.55)); blush.addColorStop(1, shine(p, '#e23f3f', 1, on, 0));
    g.fillStyle = blush; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
    g.strokeStyle = shine(p, '#b93a33', 1, on, 0.6); g.lineWidth = Math.max(0.8, R * 0.055); g.lineCap = 'round';
    g.beginPath(); g.moveTo(X + R * 0.02, Y - R * 0.86); g.quadraticCurveTo(X + R * 0.42, Y - R * 0.1, X + R * 0.08, Y + R * 0.9); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.42)'; g.beginPath(); g.ellipse(X - R * 0.45, Y - R * 0.46, R * 0.2, R * 0.13, -0.7, 0, TAU); if (!p.night) g.fill();
    g.strokeStyle = shine(p, '#6b4a2f', 1, on * 0.5); g.lineWidth = Math.max(1, R * 0.09); g.beginPath(); g.moveTo(X, Y - R * 0.84); g.lineTo(X + R * 0.04, Y - R * 1.14); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = shine(p, '#5fae47', 1, on * 0.5); g.beginPath(); g.ellipse(X + R * 0.36, Y - R * 1.06, R * 0.36, R * 0.15, -0.22, 0, TAU); g.fill();
    g.fillStyle = shine(p, '#3f8a3c', 1, on * 0.5); g.beginPath(); g.ellipse(X - R * 0.3, Y - R * 1.0, R * 0.3, R * 0.13, 0.35, 0, TAU); g.fill();
  });
  m.mark(x - r, y - r, 2 * r, 2 * r, 0.62);
}

// A picker up a ladder against a tree, a hand in the leaves. The ladder stands on side (dx, dy).
function picker(m: DistrictModel, x: number, y: number, dx: number, dy: number, seed: number, turn: number): void {
  const bx = x + dx * 0.17, by = y + dy * 0.17, tx = x + dx * 0.075, ty = y + dy * 0.075, ax = -dy * 0.035, ay = dx * 0.035;
  m.add(Math.min(bx, tx) - 0.03, Math.min(by, ty) - 0.03, 0, Math.max(bx, tx) + 0.03, Math.max(by, ty) + 0.03, 0.4, (p) => {
    const lw = Math.max(0.8, p.B * 0.01), wood = p.col('#d9b27a');
    for (const q of [-1, 1]) p.line(bx + ax * q, by + ay * q, 0, tx + ax * q * 0.5, ty + ay * q * 0.5, 0.34, wood, lw);
    for (let k = 1; k < 6; k++) { const t = k / 6, s = 1 - t * 0.5; p.line(bx + (tx - bx) * t + ax * s, by + (ty - by) * t + ay * s, 0.34 * t, bx + (tx - bx) * t - ax * s, by + (ty - by) * t - ay * s, 0.34 * t, wood, lw * 0.8); }
    const fx = bx + (tx - bx) * 0.45 + dx * 0.012, fy = by + (ty - by) * 0.45 + dy * 0.012, up = 0.03 * sway(turn, seed);
    worker(p, fx, fy, 0.15, seed, { h: 0.18, brim: '#e8cf8a', reach: [x + ax * 1.6, y + ay * 1.6, 0.33 + up] });
  });
}

// A net on a telescoping pole from behind the back fence, dipping into a tree.
function poacher(m: DistrictModel, x: number, lean: number, y1: number, z1: number, hue: string, fruit: string | null, turn: number, lag: number): void {
  const x1 = x + lean, dip = 0.045 * (0.5 + 0.5 * Math.cos((turn + lag) * TAU)), z = z1 - dip, z0 = 0.17;
  // It sorts by its net, which hangs in front of the tree it is robbing.
  m.add(x1 - 0.04, y1 - 0.02, 0.3, x1 + 0.04, y1 + 0.02, z1 + 0.02, (p) => {
    const at = (t: number): [number, number, number] => [x + lean * t, 0.02 + (y1 - 0.02) * t, z0 + (z - z0) * (1 - (1 - t) * (1 - t))];
    const leg = (a: number, b: number, hex: string, w: number) => { const v: number[] = []; for (let k = 0; k <= 4; k++) v.push(...at(a + (b - a) * k / 4)); p.strokePoly(v, p.col(hex), Math.max(1, p.B * w), false); };
    leg(0, 0.45, hue, 0.02); leg(0.42, 0.75, '#e6e9ec', 0.015); leg(0.72, 1, hue, 0.011);
    const g = ctx(p), X = p.X(x1, y1), Y = p.Y(x1, y1, z), R = 0.078 * p.S;
    g.fillStyle = p.rgba('#ffffff', 0.5); g.beginPath(); g.moveTo(X - R, Y); g.quadraticCurveTo(X - R * 0.7, Y + R * 1.5, X, Y + R * 1.55); g.quadraticCurveTo(X + R * 0.7, Y + R * 1.5, X + R, Y); g.closePath(); g.fill();
    if (fruit) specks(p, [X - R * 0.32, Y + R * 1.02, X + R * 0.34, Y + R * 0.98, X, Y + R * 0.6], 0.027, p.col(fruit));
    g.strokeStyle = p.rgba('#ffffff', 0.95); g.lineWidth = Math.max(0.5, p.B * 0.005);
    g.beginPath(); for (const q of [-0.5, 0, 0.5]) { g.moveTo(X + R * q * 1.7, Y); g.quadraticCurveTo(X + R * q * 1.2, Y + R, X, Y + R * 1.55); } g.stroke();
    g.strokeStyle = p.col('#fdfdfb'); g.lineWidth = Math.max(1, p.B * 0.013); g.beginPath(); g.ellipse(X, Y, R, R * 0.42, 0, 0, TAU); g.stroke();
  });
}

// The periscope they steer by: a wooden tube with one round glass eye, looking about the farm.
function periscope(m: DistrictModel, x: number, h: number, turn: number): void {
  const a = 0.6 * Math.sin(turn * TAU), fx = Math.sin(a), fy = Math.cos(a), y = 0.012, zc = h - 0.05;
  const at = (u: number, v: number): [number, number] => [x + fx * u + fy * v, y + fy * u - fx * v];
  m.add(x - 0.03, -0.02, 0, x + 0.03, 0.04, h, (p) => {
    const looks = near(p, fx, fy) > near(p, 0, 0), ring = (r: number, out: number): number[] => { const v: number[] = []; for (let k = 0; k < 16; k++) { const t = k / 16 * TAU, [px, py] = at(0.066 + out, Math.cos(t) * r); v.push(px, py, zc + Math.sin(t) * r * 1.12); } return v; };
    p.box(x - 0.019, y - 0.019, 0, 0.038, 0.038, h - 0.09, '#a86f3c');
    for (const z of [0.3, 0.5]) p.box(x - 0.023, y - 0.023, h * z, 0.046, 0.046, 0.016, '#e0b24c');
    p.box(x - 0.02, y - 0.05, 0.12, 0.04, 0.05, 0.04, '#8a5a2f');
    prism(p, [...at(-0.035, 0.036), ...at(-0.035, -0.036), ...at(0.066, -0.036), ...at(0.066, 0.036)], h - 0.095, h - 0.004, '#c08447', '#d69a58');
    if (!looks) return;
    p.poly(ring(0.036, 0.001), p.col('#f7f1e2')); p.poly(ring(0.028, 0.002), p.col('#2b4a5e')); p.poly(ring(0.021, 0.003), p.col('#6fd3f0'));
    const [gx, gy] = at(0.07, 0.007); specks(p, [p.X(gx, gy), p.Y(gx, gy, zc + 0.01)], 0.008, p.col('#ffffff'));
  });
}

// The farm's pickup, its nose toward +x or -x, with crates in the bed at the harvest.
function pickup(m: DistrictModel, cx: number, cy: number, ahead: 1 | -1, hex: string, load: string | null): void {
  const W = 0.16, rect = (u0: number, u1: number): [number, number] => [ahead > 0 ? cx + u0 : cx - u1, u1 - u0], y = cy - W / 2;
  m.add(cx - 0.24, y - 0.004, 0, cx + 0.24, y + W + 0.004, 0.2, (p) => {
    const piece = (u0: number, u1: number, z0: number, h: number, inset: number, body: string, glass = false): readonly [number, number, () => void] => {
      const [x, w] = rect(u0, u1);
      return [x + w / 2, cy, () => p.box(x, y + inset, z0, w, W - 2 * inset, h, body, glass ? { top: body, faces: allSides((q, s) => { const [pl, lo, hi] = span(s, x, y + inset, w, W - 2 * inset); q.wall(s, pl, lo + 0.012, hi - 0.012, z0 + 0.012, z0 + h - 0.014, q.night ? q.col('#33414f') : q.col('#a9cfe0', q.shadeOf(s))); }) } : undefined)];
    };
    const wheels = (): void => { for (const s of ['n', 's'] as const) if (p.visible(s)) for (const u of [-0.14, 0.14]) { const pl = s === 's' ? y + W + 0.003 : y - 0.003, ring: number[] = [], hub: number[] = []; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; ring.push(cx + ahead * u + Math.cos(a) * 0.036, pl, 0.034 + Math.sin(a) * 0.042); hub.push(cx + ahead * u + Math.cos(a) * 0.016, pl, 0.034 + Math.sin(a) * 0.019); } p.poly(ring, p.col('#25282c')); p.poly(hub, p.col('#e9e6df')); } };
    inOrder(p, [piece(-0.23, 0.02, 0.035, 0.055, 0, hex), piece(0.02, 0.13, 0.035, 0.065, 0, hex), piece(0.13, 0.23, 0.035, 0.05, 0.008, hex)]);
    wheels();
    const [bx, bw] = rect(-0.215, 0.005), [nx] = rect(0.23, 0.23);
    p.flat(bx, y + 0.015, 0.0905, bw, W - 0.03, p.col('#5b4a3a'));
    const cab = piece(0.02, 0.13, 0.1, 0.075, 0.012, hex, true)[2], crates = (): void => {
      for (const [u, r] of [[-0.2, 0], [-0.1, 0], [-0.15, 1]] as const) {
        const [x, w] = rect(u, u + 0.092);
        p.box(x, y + 0.022, 0.09 + r * 0.045, w, W - 0.044, 0.042, '#c79c62', { top: '#7d5a38' });
        const at: number[] = []; for (let j = 0; j < 8; j++) { const a = x + w * (0.16 + 0.23 * (j % 4)), b = y + W * (j > 3 ? 0.66 : 0.34); at.push(p.X(a, b), p.Y(a, b, 0.134 + r * 0.045)); }
        specks(p, at, 0.017, p.col(load!));
      }
    };
    inOrder(p, [[rect(0.02, 0.13)[0] + 0.05, cy, cab], ...(load ? [[bx + bw / 2, cy, crates] as const] : [])]);
    const side = ahead > 0 ? 'e' : 'w';
    if (p.visible(side)) for (const v of [0.03, W - 0.03]) p.disc(nx, y + v, 0.065, 0.013, p.night ? p.lit('#fff3c4') : p.col('#fdf6df'));
  });
  m.shade(cx - 0.22, y, 0.44, W, 0.12);
}

// A child on a swing from a branch, back and forth through the loop.
function swing(m: DistrictModel, x: number, y: number, turn: number): void {
  const a = 0.62 * Math.sin(turn * TAU), L = 0.24, z = 0.33;
  m.add(x - 0.17, y - 0.02, 0, x + 0.17, y + 0.02, z, (p) => {
    const sx = x + Math.sin(a) * L, sz = z - Math.cos(a) * L, lw = Math.max(0.7, p.B * 0.007);
    for (const d of [-0.026, 0.026]) p.line(x + d, y, z, sx + d, y, sz, p.col('#f1e2bd'), lw);
    p.line(sx - 0.035, y, sz, sx + 0.035, y, sz, p.col('#9a6a3e'), lw * 2);
    figure(p, sx, y, sz, 23, { h: 0.15, seat: true, shirt: '#f4c542' });
  });
}

// A checked blanket with a picnic on it and two or three people round it.
function picnic(m: DistrictModel, x: number, y: number, hex: string, seed: number, n = 2): void {
  m.add(x - 0.11, y - 0.09, 0, x + 0.11, y + 0.09, 0.14, (p) => {
    p.flat(x - 0.1, y - 0.08, 0.007, 0.2, 0.16, p.col('#fbf7ee'));
    for (let k = 0; k < 3; k++) { p.flat(x - 0.1 + k * 0.08, y - 0.08, 0.0075, 0.04, 0.16, p.rgba(hex, 0.6)); p.flat(x - 0.1, y - 0.08 + k * 0.064, 0.008, 0.2, 0.032, p.rgba(hex, 0.6)); }
    inOrder(p, [[x, y, () => { p.box(x - 0.022, y - 0.018, 0.008, 0.044, 0.034, 0.03, '#b98d5b'); }],
      ...[[-0.07, 0.02], [0.065, -0.035], [0.05, 0.06]].slice(0, n).map(([a, b], k) => [x + a, y + b, () => worker(p, x + a, y + b, 0.008, seed + k * 7, { seat: true, h: 0.17, brim: k === 1 ? '#f4e3b0' : undefined })] as const)]);
  });
}

// A painter at an easel, a pink cloud half done on the canvas.
function painter(m: DistrictModel, x: number, y: number, sky: string, bloom: string, turn: number): void {
  m.add(x - 0.05, y - 0.02, 0, x + 0.05, y + 0.1, 0.24, (p) => inOrder(p, [
    [x, y + 0.075, () => worker(p, x + 0.012, y + 0.075, 0, 61, { shirt: '#3f6fb5', brim: '#e2c47e', reach: [x + 0.02 * sway(turn, 5), y + 0.02, 0.15] })],
    [x, y, () => {
      const lw = Math.max(0.8, p.B * 0.008);
      for (const [a, b] of [[-0.035, 0.012], [0.035, 0.012], [0, -0.02]]) p.line(x + a, y + b, 0, x, y, 0.21, p.col('#9a7650'), lw);
      p.poly([x - 0.045, y + 0.012, 0.09, x + 0.045, y + 0.012, 0.09, x + 0.045, y + 0.004, 0.19, x - 0.045, y + 0.004, 0.19], p.col(p.visible('s') ? sky : '#e9dfc9'));
      if (p.visible('s')) { p.poly([x - 0.045, y + 0.013, 0.09, x + 0.045, y + 0.013, 0.09, x + 0.045, y + 0.011, 0.115, x - 0.045, y + 0.011, 0.115], p.col('#8bcd66')); specks(p, [p.X(x, y + 0.01), p.Y(x, y + 0.01, 0.145)], 0.03, p.col(bloom)); }
    }],
  ]));
}

// Two people getting married under the blossom, and the photographer.
function wedding(m: DistrictModel, x: number, y: number): void {
  m.add(x - 0.06, y - 0.03, 0, x + 0.06, y + 0.03, 0.23, (p) => inOrder(p, [
    [x - 0.028, y, () => worker(p, x - 0.028, y, 0, 8, { h: 0.21, shirt: '#2f3542', legs: '#2f3542', apron: '#ffffff' })],
    [x + 0.028, y, () => {
      const g = ctx(p), X = p.X(x + 0.028, y), Y = p.Y(x + 0.028, y, 0), H = 0.2 * p.zk;
      g.fillStyle = p.rgba('#ffffff', 0.85); g.beginPath(); g.moveTo(X, Y - H * 1.02); g.quadraticCurveTo(X + H * 0.34, Y - H * 0.6, X + H * 0.4, Y); g.lineTo(X - H * 0.12, Y); g.closePath(); g.fill();
      figure(p, x + 0.028, y, 0, 3, { shirt: '#ffffff', legs: '#ffffff' });
      g.fillStyle = p.col('#ffffff'); g.beginPath(); g.moveTo(X - H * 0.1, Y - H * 0.55); g.lineTo(X + H * 0.1, Y - H * 0.55); g.lineTo(X + H * 0.3, Y + H * 0.02); g.lineTo(X - H * 0.3, Y + H * 0.02); g.closePath(); g.fill();
      specks(p, [X - H * 0.12, Y - H * 0.52], 0.013, p.col('#f06a8f'));
    }],
  ]));
}

// The farmer, up on a crate with a spyglass, keeping a close watch on the wrong direction.
function lookout(m: DistrictModel, x: number, y: number, turn: number): void {
  m.add(x - 0.045, y - 0.04, 0, x + 0.045, y + 0.1, 0.34, (p) => {
    const z = 0.06, h = 0.22, eye = z + h * 0.86, sweep = 0.05 * Math.sin(turn * TAU), far: [number, number, number] = [x + sweep, y + 0.15, eye + 0.02];
    const glass = (): void => {
      const at = (t: number): [number, number, number] => [x + sweep * t, y + 0.012 + 0.138 * t, eye + 0.02 * t], w = Math.max(1.6, p.B * 0.017);
      p.line(...at(0), ...at(0.5), p.col('#5b3a22'), w); p.line(...at(0.4), ...far, p.col('#3a2718'), w * 1.45);
      p.line(...at(0.4), ...at(0.48), p.col('#ffd35c'), w * 1.6); p.line(...at(0.93), ...far, p.col('#ffd35c'), w * 1.75);
    };
    if (!p.visible('s')) glass();
    p.box(x - 0.04, y - 0.035, 0, 0.08, 0.07, z, '#c79c62');
    worker(p, x, y, z, 77, { h, shirt: '#d8443a', legs: '#3f6fb5', apron: '#3f6fb5', brim: '#f0d27a', reach: [x + sweep * 0.5, y + 0.075, eye - 0.004, x + sweep * 0.3, y + 0.05, eye - 0.008] });
    if (p.visible('s')) glass();
  });
}

const APPLE_ROWS: readonly (readonly [number, number])[] = ([[0.3, 2], [0.72, 2], [1.14, 0], [1.56, 3]] as const).flatMap(([y, from]) => [0.18, 0.52, 0.86, 1.2, 1.54, 1.86].slice(from).map((x) => [x, y] as const));
// Pairs beside the four paths, and three in each corner.
const PEACH_RINGS: readonly (readonly [number, number])[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([a, b]) => [[0.58, 0.17], [0.17, 0.58], [0.8, 0.8], [0.84, 0.43], [0.43, 0.84]].map(([x, y]) => [1 + a * x, 1 + b * y] as const));
// Lights over the four paths, from the giant peach out to a post at each end: [along x, lo, hi, how].
// The front one stands on the gate arch. No post is on a diagonal, where it would cross the peach.
const SPOKES: readonly (readonly [boolean, number, number, Hung])[] = [[false, 1.16, 1.945, { tied: 0, foot: 0.345 }], [true, 1.16, 1.92, { tied: 0 }], [false, 0.085, 0.84, { tied: 1 }], [true, 0.085, 0.84, { tied: 1 }]];

function orchard(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const crop = v ? PEACHES : APPLES, trees = v ? PEACH_RINGS : APPLE_ROWS, bloom = st.event, ripe = st.n === 1, young = st.closed, stealing = now.scene === 1, { turn } = now;
  lot(m, young ? '#a3c46d' : bloom ? '#9ada78' : ripe ? '#a6cc5e' : '#8bcd66', (p) => {
    if (v) for (let k = 5; k > 0; k--) p.disc(1, 1, 0.0032, k * 0.19 + 0.02, p.col(young ? '#98ba64' : bloom ? '#8fd06f' : ripe ? '#9ac256' : '#80c25d', k % 2 ? 1 : 1.07));
    else for (let k = 0; k < 7; k++) p.flat(0.03, 0.09 + k * 0.28, 0.0032, 1.94, 0.14, p.col(young ? '#98ba64' : bloom ? '#8fd06f' : ripe ? '#9ac256' : '#80c25d'));
    const earth = p.col('#e6d5ae');
    if (v) { p.disc(1, 1, 0.0045, 0.33, earth); for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) trail(p, [1 + dx * 0.92, 1 + dy * 0.92, 1 + dx * 0.3, 1 + dy * 0.3], 0.11, 0.0045, earth); }
    else { p.flat(0.1, 0.54, 0.0045, 0.56, 0.3, earth); trail(p, [0.38, 0.7, 0.69, 0.92, 0.69, 1.93], 0.12, 0.0045, earth); }
    for (const [x, y] of trees) p.disc(x, y, 0.005, young ? 0.075 : 0.1, p.col(young ? '#8d6843' : bloom ? '#7fbf62' : '#6fae52', young ? 1 : 0.96));
    if (young) return;
    // What has come down on the grass: petals in spring, fruit and leaves at the harvest.
    const fall: number[][] = [[], []], n = bloom ? 760 : ripe ? 80 : 0;
    for (let k = 0; k < n; k++) {
      const [tx, ty] = trees[k % trees.length], a = hash01(k, 1, 77) * TAU, r = (bloom ? 0.32 : 0.17) * Math.sqrt(hash01(k, 2, 77)), x = tx + Math.cos(a) * r, y = ty + Math.sin(a) * r;
      if (x > 0.05 && x < 1.95 && y > 0.05 && y < 1.95) fall[k & 1].push(p.X(x, y), p.Y(x, y, 0.006));
    }
    const lamp = bloom && staffLit(p) ? 0.5 : 0;
    specks(p, fall[0], bloom ? 0.0095 : 0.013, bloom ? shine(p, '#ffffff', 1, lamp, 0.95) : p.col(crop.fruit), 0.6);
    specks(p, fall[1], bloom ? 0.0095 : 0.01, bloom ? shine(p, crop.bloom[1][1], 1, lamp, 0.95) : p.col('#d9b04a'), 0.6);
  });
  // The fences: boards along the back, where the neighbors are, and something lower at the sides.
  const wood = v ? '#f4f0e6' : '#b98d5b', low = v ? picketed('#fbf8f0') : railed('#a87d4e');
  fenceRun(m, true, 0.057, 0.045, 1.955, 0.17, boarded(wood, 0.165));
  for (const x of [0.057, 1.943]) fenceRun(m, false, x, 0.08, 1.93, 0.11, low);
  if (v) { fenceRun(m, true, 1.945, 0.08, 0.9, 0.11, low); fenceRun(m, true, 1.945, 1.1, 1.92, 0.11, low); }
  if (v) { peachKiosk(m, 1, 1, st); gateArch(m, 0.9, 1.1, 1.945, st); }
  else { redBarn(m, 0.12, 0.13, 0.5, 0.44, 0.25, 0.26, st); fruitStand(m, 0.12, 1.5, st, crop.fruit, '#d8443a'); }
  trees.forEach(([x, y], k) => {
    if (young) whip(m, x, y);
    else fruited(m, x, y, (v ? 1.02 : 1) * (0.95 + 0.1 * hash01(k, 5, 9)) * (bloom ? 1.12 : 1), k * 7 + 3 + v, crop, bloom ? 'bloom' : ripe ? 'ripe' : 'leaf', ripe ? (stealing && y < 0.45 ? 0 : 16) : stealing && y > 0.45 ? 6 : 0);
  });
  if (stealing) {
    // Whoever it is stands behind the boards, so the front of the farm sees only the equipment.
    const poles = v ? [[0.74, -0.14, 0.24], [0.9, -0.05, 0.4], [1.3, 0.1, 0.22], [1.66, 0.1, 0.26]] : [[0.98, -0.1, 0.32], [1.28, -0.06, 0.32], [1.46, 0.1, 0.32], [1.72, 0.12, 0.32]];
    [...poles.map((q) => q[0]), v ? 1.12 : 1.14].forEach((x, k) => put(m, x, -0.002, 19 + k * 11, { h: 0.16, hat: ['#d64545', '#3f7fd6', '#f4c542', '#4aa36c', '#e98ad0'][k] }));
    if (!young) poles.forEach(([x, lean, y1], k) => poacher(m, x, lean, y1, 0.56 - 0.03 * (k & 1), ['#f2c230', '#e2483f', '#3f8fd6', '#f2c230'][k], bloom ? null : crop.fruit, turn, k * 0.25));
    periscope(m, v ? 1.12 : 1.14, 0.74, turn);
  }
  if (young) return;
  if (!v) {
    if (!bloom) { pickup(m, 1.36, 1.84, -1, '#3fa7a0', ripe ? crop.fruit : null); bulbRun(m, true, 1.35, 0.1, 1.92, 0.45); bulbRun(m, true, 0.93, 0.76, 1.92, 0.45); }
    m.pool(0.38, 0.74, 0.4, 0.4, true); m.pool(0.37, 1.84, 0.44, 0.42, true);
    if (stealing) lookout(m, 0.92, 1.85, turn);
    put(m, 0.3, 1.86, 12); if (ripe) put(m, 0.42, 1.88, 5, { h: 0.15 });
    if (st.open) { swing(m, 1.54, 1.71, turn); put(m, 1.76, 1.75, 31, { h: 0.16 }); }
    if (ripe) {
      for (const [x, y, dx, dy, k] of [[1.2, 1.56, 0, 1, 3], [1.86, 1.56, 0, 1, 8], [0.52, 1.14, 0, 1, 14], [0.86, 0.72, -1, 0, 21], [1.54, 0.3, 0, -1, 27], [1.54, 1.14, 1, 0, 35]]) if (!stealing || y > 0.5) picker(m, x, y, dx, dy, k, turn);
      stack(m, 0.12, 0.98, 2, 2, crop.fruit); stack(m, 1.66, 1.82, 2, 2, crop.fruit);
      if (!stealing) { stack(m, 0.8, 1.76, 3, 3, crop.fruit); put(m, 1.0, 1.92, 44, { brim: '#e8cf8a' }); }
    }
    if (bloom) {
      for (const [y, x0, k] of [[0.93, 0.76, 0], [1.35, 0.1, 1], [1.74, 0.98, 2]]) lanterns(m, true, y, x0, 1.92, 0.45, k);
      picnic(m, 1.12, 1.86, '#e2483f', 21, 3); picnic(m, 1.62, 1.87, '#3f8fd6', 50); painter(m, 0.84, 1.8, '#bfe3f2', '#f9c3d4', turn); put(m, 0.66, 1.3, 9); put(m, 0.72, 1.33, 17);
    }
  } else {
    if (stealing) lookout(m, 0.98, 1.84, turn);
    if (!bloom) for (const [alongX, lo, hi, hung] of SPOKES) bulbRun(m, alongX, 1, lo, hi, 0.46, hung);
    m.pool(1, 1, 0.75, 0.42, true);
    put(m, 1.0, 1.34, 12); put(m, 1.34, 1.03, 26, { brim: '#f4e3b0' });
    if (st.open) { put(m, 1.08, 1.37, 5, { h: 0.15 }); if (!stealing) put(m, 0.96, 1.86, 31); }
    if (ripe) {
      for (const [x, y, dx, dy, k] of [[1.43, 1.84, -1, 0, 3], [1.84, 1.43, 0, -1, 8], [0.57, 1.84, 1, 0, 14], [0.42, 1.17, 0, 1, 21], [1.43, 0.16, -1, 0, 27], [1.58, 1.17, 0, 1, 35]]) if (!stealing || y > 0.5) picker(m, x, y, dx, dy, k, turn);
      stack(m, 1.1, 1.8, 2, 3, crop.fruit); stack(m, 0.66, 1.8, 2, 2, crop.fruit); stack(m, 1.78, 1.02, 2, 2, crop.fruit, false);
    }
    if (bloom) {
      SPOKES.forEach(([alongX, lo, hi, hung], k) => lanterns(m, alongX, 1, lo, hi, 0.49, k, hung));
      wedding(m, 1.0, 1.68); picnic(m, 1.38, 1.4, '#7f9fe0', 21); picnic(m, 0.62, 1.4, '#e2483f', 40, 3); if (!stealing) put(m, 0.86, 1.86, 66, { shirt: '#3b3f45' });
    }
  }
  if (bloom) m.add(0.1, 0.1, 0.785, 1.9, 1.9, 0.79, (p) => {
    // Petals drift down across the whole orchard.
    const at: number[][] = [[], []];
    for (let k = 0; k < 46; k++) {
      const t = (turn + hash01(k, 1, 5)) % 1, x = 0.14 + 1.6 * hash01(k, 2, 5) + 0.12 * t, y = 0.14 + 1.6 * hash01(k, 3, 5) + 0.1 * t;
      at[k & 1].push(p.X(x, y) + Math.sin((t * 2 + hash01(k, 4, 5)) * TAU) * 0.02 * p.B, p.Y(x, y, 0.72 * (1 - t)));
    }
    specks(p, at[0], 0.0105, shine(p, '#ffffff', 1, staffLit(p) ? 0.7 : 0), 0.7); specks(p, at[1], 0.0105, shine(p, crop.bloom[1][1], 1, staffLit(p) ? 0.7 : 0), 0.7);
  });
}

export const ORCHARD = defineDistrict({
  key: 'orchard', name: 'Orchard', family: 'farms', size: 2, height: 0.8, variants: 2, frames: 4, beat: 0.5, scenes: 2,
  stages: ['Summer leaf, a swing in the trees', 'Harvest: pickers on ladders, crates stacked', 'Newly planted whips, the stand shut', 'Blossom and lanterns, petals coming down'],
  front: 'The stand and the way in face +y; the neighbors are behind the board fence on -y.',
  lit: 'staff',
  build: orchard,
});

// ---- Apiary --------------------------------------------------------------------------------------

const HONEY = '#f4a91f', STRAW: Hues = ['#f4d788', '#dcae55', '#a87a33'];

// Bees at [X, Y, ...] on the screen: a gold body with a dark band, and wings where there is room.
// Drawn small, only some of them get a band, or a crowd of bees would turn to mud.
function bees(p: Painter, at: readonly number[], r = 0.0115): void {
  const lit = p.night ? 0.35 : 0, dark: number[] = [], wings: number[] = [], R = Math.max(0.75, r * p.S), few = p.B < 90;
  for (let k = 0; k < at.length; k += 2) { if (!few || k % 6 === 0) dark.push(at[k] + R * 0.5, at[k + 1] + R * 0.12); wings.push(at[k] - R * 0.1, at[k + 1] - R * 0.95); }
  if (p.B >= 120) specks(p, wings, r * 0.8, shine(p, '#ffffff', 1, lit, 0.8), 0.6);
  specks(p, at, r, shine(p, '#ffc933', 1, lit)); specks(p, dark, r * 0.5, shine(p, '#4a3114', 1, lit));
}
// Bees on their rounds over [x, y, w, d], each on a small loop of its own between two heights. They
// sort above everything on the lot.
function buzz(m: DistrictModel, x: number, y: number, w: number, d: number, z0: number, z1: number, n: number, seed: number, turn: number): void {
  m.add(x, y, 0.69, x + w, y + d, 0.7, (p) => {
    if (p.night) return;
    const at: number[] = [];
    for (let k = 0; k < n; k++) {
      const a = (turn * (k & 1 ? 1 : -1) + hash01(k, 1, seed)) * TAU, r = 0.02 + 0.04 * hash01(k, 2, seed), bx = x + 0.04 + (w - 0.08) * hash01(k, 3, seed) + Math.cos(a) * r, by = y + 0.04 + (d - 0.08) * hash01(k, 4, seed) + Math.sin(a) * r;
      at.push(p.X(bx, by), p.Y(bx, by, z0 + (z1 - z0) * hash01(k, 5, seed) + 0.02 * Math.sin(a * 2)));
    }
    bees(p, at);
  });
}

// A beekeeper in white with a wide hat and a veil, or the same in an orange vest for traffic duty.
function keeper(p: Painter, x: number, y: number, z: number, o: Dress & { vest?: boolean } = {}): void {
  worker(p, x, y, z, 5, { shirt: '#fbf9f2', legs: '#e9e5d8', ...o, brim: undefined });
  const g = ctx(p), H = (o.h ?? 0.2) * p.zk, X = p.X(x, y), top = p.Y(x, y, z) - H * 0.78;
  if (o.vest) { g.fillStyle = shine(p, '#ff7a1a', 1, p.night ? 0.35 : 0); g.fillRect(X - H * 0.165, top + H * 0.02, H * 0.33, H * 0.34); g.fillStyle = shine(p, '#e9ff5a', 1, p.night ? 0.6 : 0); g.fillRect(X - H * 0.165, top + H * 0.16, H * 0.33, H * 0.07); }
  // The veil hangs from the brim to the shoulders, and the face shows through it.
  g.fillStyle = p.col('#eebf98'); g.beginPath(); g.ellipse(X, top - H * 0.075, H * 0.1, H * 0.105, 0, 0, TAU); g.fill();
  g.fillStyle = shine(p, '#ffffff', 1, 0, 0.34); g.strokeStyle = shine(p, '#8f9c99', 1, 0, 0.85); g.lineWidth = Math.max(0.5, H * 0.02);
  g.beginPath(); g.moveTo(X - H * 0.21, top - H * 0.17); g.quadraticCurveTo(X - H * 0.17, top + H * 0.03, X - H * 0.15, top + H * 0.06); g.quadraticCurveTo(X, top + H * 0.12, X + H * 0.15, top + H * 0.06); g.quadraticCurveTo(X + H * 0.17, top + H * 0.03, X + H * 0.21, top - H * 0.17); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = p.col('#e6dcc4'); g.beginPath(); g.ellipse(X, top - H * 0.19, H * 0.28, H * 0.08, 0, 0, TAU); g.fill();
  g.fillStyle = p.col('#fffdf6'); g.beginPath(); g.ellipse(X, top - H * 0.205, H * 0.14, H * 0.11, 0, Math.PI, TAU); g.fill();
}
// At the hives with a smoker, a puff going up.
function smoking(m: DistrictModel, x: number, y: number, dx: number, dy: number, turn: number): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.24, (p) => {
    const hx = x + dx * 0.06, hy = y + dy * 0.06, g = ctx(p), can = (): void => { p.cylinder(hx, hy, 0.085, 0.125, 0.014, '#9aa1a8'); };
    const front = near(p, hx, hy) > near(p, x, y);
    if (!front) can();
    keeper(p, x, y, 0, { reach: [hx, hy, 0.1] });
    if (front) can();
    for (let k = 0; k < 4; k++) { const t = (turn + k / 4) % 1; g.fillStyle = shine(p, '#ffffff', 1, 0, 0.75 * (1 - t)); g.beginPath(); g.arc(p.X(hx + dx * 0.03 * t, hy) + Math.sin(t * 5 + k) * 0.01 * p.B, p.Y(hx, hy, 0.135 + 0.13 * t), (0.012 + 0.022 * t) * p.S, 0, TAU); g.fill(); }
  });
}

const PASTELS = ['#f7b3c4', '#a6d9ee', '#fbe08a', '#b4e2b0', '#cdbcf0', '#fbc598'] as const;
// Painted boxes stacked on a stand, with a landing board; in winter a dark wrap strapped round them.
function boxHive(m: DistrictModel, x: number, y: number, boxes: number, hue: number, wrapped: boolean): void {
  const w = 0.115, d = 0.105, bh = 0.052, x0 = x - w / 2, y0 = y - d / 2, top = 0.025 + boxes * bh;
  m.add(x0 - 0.008, y0 - 0.008, 0, x0 + w + 0.008, y0 + d + 0.03, top + 0.03, (p) => {
    p.box(x0 + 0.006, y0 + 0.006, 0, w - 0.012, d - 0.012, 0.025, '#8f7352');
    if (p.visible('s')) p.flat(x0 + 0.012, y0 + d, 0.024, w - 0.024, 0.024, p.col('#c9a874'));
    for (let k = 0; k < boxes; k++) {
      const z = 0.025 + k * bh, hex = wrapped ? '#46525c' : PASTELS[(hue + k * 2) % 6];
      p.box(x0, y0, z, w, d, bh - (wrapped ? 0 : 0.004), hex, { faces: allSides((q, s) => {
        const [pl, lo, hi] = span(s, x0, y0, w, d), f = q.shadeOf(s), c = (lo + hi) / 2;
        if (k === 0 && s === 's') q.wall(s, pl, lo + 0.022, hi - 0.022, z + 0.002, z + 0.015, q.col('#3a2c22'));
        else if (!wrapped) q.wall(s, pl, c - 0.02, c + 0.02, z + 0.026, z + 0.034, q.col('#5b4a3a', f));
      }) });
    }
    if (wrapped) for (const z of [0.025 + bh * 0.62, 0.025 + bh * (boxes - 0.55)]) p.box(x0 - 0.002, y0 - 0.002, z, w + 0.004, d + 0.004, 0.012, '#f2a93b');
    p.box(x0 - 0.007, y0 - 0.007, top, w + 0.014, d + 0.014, 0.016, wrapped ? '#59656f' : '#f1efe8', { top: wrapped ? '#eef2f3' : '#fbfaf5' });
    if (wrapped) p.box(x - 0.03, y - 0.026, top + 0.016, 0.06, 0.05, 0.022, '#a8553e');
  });
  m.shade(x0, y0, w, d, top);
}

// A straw skep: coils of straw in a dome, under a straw hood in winter.
function skep(p: Painter, x: number, y: number, z: number, r: number, hooded: boolean): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S, h = r * 2.1 * p.zk;
  if (hooded) {
    ball(p, X, Y - h * 0.3, R * 0.8, STRAW);
    g.fillStyle = shine(p, '#c79a4a'); g.beginPath(); g.moveTo(X - R * 1.12, Y - h * 0.18); g.quadraticCurveTo(X - R * 0.35, Y - h * 0.7, X, Y - h * 1.45); g.quadraticCurveTo(X + R * 0.35, Y - h * 0.7, X + R * 1.12, Y - h * 0.18); g.quadraticCurveTo(X, Y + h * 0.04, X - R * 1.12, Y - h * 0.18); g.fill();
    g.strokeStyle = shine(p, '#8f6a2c', 1, 0, 0.6); g.lineWidth = Math.max(0.5, R * 0.06); g.beginPath(); for (const u of [-0.7, -0.35, 0, 0.35, 0.7]) { g.moveTo(X, Y - h * 1.3); g.lineTo(X + R * u, Y - h * 0.12); } g.stroke();
    return;
  }
  const grad = g.createRadialGradient(X - R * 0.4, Y - h * 0.72, R * 0.1, X, Y - h * 0.4, R * 1.5);
  grad.addColorStop(0, shine(p, STRAW[0])); grad.addColorStop(0.5, shine(p, STRAW[1])); grad.addColorStop(1, shine(p, STRAW[2]));
  g.fillStyle = grad; g.beginPath(); g.moveTo(X - R, Y); g.bezierCurveTo(X - R * 1.05, Y - h * 0.75, X - R * 0.55, Y - h, X, Y - h); g.bezierCurveTo(X + R * 0.55, Y - h, X + R * 1.05, Y - h * 0.75, X + R, Y); g.ellipse(X, Y, R, R * 0.42, 0, 0, Math.PI); g.fill();
  g.strokeStyle = shine(p, '#8f6a2c', 1, 0, 0.55); g.lineWidth = Math.max(0.5, R * 0.07); g.beginPath();
  for (let k = 1; k < 5; k++) { const t = k / 5, w = R * Math.sqrt(1 - Math.pow(t, 2.6)); g.moveTo(X + w, Y - h * t * 0.92); g.ellipse(X, Y - h * t * 0.92, w, w * 0.4, 0, 0, Math.PI); }
  g.stroke();
  g.fillStyle = shine(p, '#3a2816'); g.beginPath(); g.ellipse(X, Y + R * 0.14, R * 0.24, R * 0.3, 0, Math.PI, TAU); g.fill();
}

// Jars of honey, [x, y, z] each, that glow like lamps after dark.
function jars(p: Painter, at: readonly (readonly [number, number, number])[], on: boolean): void {
  const g = ctx(p), w = 0.017 * p.S, h = 0.04 * p.zk;
  if (on) for (const [x, y, z] of at.filter((_, k) => k % 3 === 0)) glowAt(p, x, y, z + 0.02, 0.09, '#ffb52e', 0.4);
  for (const [x, y, z] of at) {
    const X = p.X(x, y), Y = p.Y(x, y, z), grad = g.createLinearGradient(X - w, 0, X + w, 0);
    grad.addColorStop(0, on ? p.lit('#ffd76a') : p.col('#ffcf5a')); grad.addColorStop(1, on ? p.lit('#f39a12') : p.col('#d98512'));
    g.fillStyle = grad; g.fillRect(X - w, Y - h * 0.78, w * 2, h * 0.84); g.fillStyle = p.col('#fdf6e4'); g.fillRect(X - w * 0.92, Y - h, w * 1.84, h * 0.26);
  }
}

// The honey stand: a table of jars under a little striped awning.
function honeyStand(m: DistrictModel, x: number, y: number, st: Stage, stripe: string): void {
  const w = 0.25, d = 0.1;
  m.add(x, y, 0, x + w, y + d + 0.03, 0.29, (p) => {
    const on = staffLit(p) && !st.closed, lw = Math.max(1, p.B * 0.011), post = (a: number, b: number) => [a, b, () => p.line(a, b, 0, a, b, 0.25, p.col('#fbf8f0'), lw)] as const;
    inOrder(p, [post(x + 0.01, y + 0.01), post(x + w - 0.01, y + 0.01), post(x + 0.01, y + d - 0.005), post(x + w - 0.01, y + d - 0.005), [x + w / 2, y + d / 2, () => {
      p.box(x + 0.012, y + 0.02, 0, w - 0.024, d - 0.034, 0.085, '#fbf1da', { faces: allSides((q, s) => { const [pl, lo, hi] = span(s, x + 0.012, y + 0.02, w - 0.024, d - 0.034); q.wall(s, pl, lo, hi, 0.05, 0.07, q.col(HONEY, q.shadeOf(s))); }) });
      if (st.closed) return;
      const n = 7, row = Array.from({ length: n }, (_, k) => [x + 0.034 + k * (w - 0.068) / (n - 1), y + 0.05, 0.085] as [number, number, number]);
      if (st.busy) for (let k = 0; k < n - 1; k++) row.push([x + 0.034 + (k + 0.5) * (w - 0.068) / (n - 1), y + 0.05, 0.124]);
      if (st.n === 1) for (let k = 0; k < n - 2; k++) row.push([x + 0.034 + (k + 1) * (w - 0.068) / (n - 1), y + 0.05, 0.163]);
      jars(p, row, on);
    }]]);
    for (let k = 0; k < 8; k++) {
      const a = x - 0.004 + (w + 0.008) * k / 8, b = x - 0.004 + (w + 0.008) * (k + 1) / 8, hue = st.closed ? (k % 2 ? '#cfcabd' : '#b8b3a6') : k % 2 ? '#fffaf0' : stripe;
      p.poly([a, y - 0.004, 0.285, b, y - 0.004, 0.285, b, y + d + 0.03, 0.225, a, y + d + 0.03, 0.225], shine(p, hue, 1, on ? 0.4 : 0));
      if (p.visible('s')) p.poly([a, y + d + 0.03, 0.225, b, y + d + 0.03, 0.225, b, y + d + 0.03, 0.207, (a + b) / 2, y + d + 0.03, 0.198, a, y + d + 0.03, 0.207], shine(p, hue, 0.9, on ? 0.55 : 0));
    }
  });
  m.mark(x, y, w, d, 0.27);
  m.pool(x + w / 2, y + d + 0.08, 0.3, 0.45, true);
}

// A six-sided honey shed. A giant dipper stands on its roof, and what it carries has run down over
// the eaves.
function honeyShed(m: DistrictModel, x: number, y: number, st: Stage): void {
  const r = 0.185, h = 0.24, R = 0.235, top = 0.4, hex = (q: number): [number, number][] => Array.from({ length: 6 }, (_, k) => [x + Math.cos(k / 6 * TAU) * q, y + Math.sin(k / 6 * TAU) * q]);
  const wall = hex(r), eave = hex(R), roof = new Mesh();
  for (let k = 0; k < 6; k++) { const a = eave[k], b = eave[(k + 1) % 6]; roof.face([a[0], a[1], h, b[0], b[1], h, x, y, top], HONEY, x, y, h - 0.2, 1.06); }
  m.add(x - r, y - r, 0, x + r, y + r, h, (p) => {
    prism(p, wall.flat(), 0, h, '#fff6e0');
    for (let k = 0; k < 6; k++) {
      const [x0, y0] = wall[k], [x1, y1] = wall[(k + 1) % 6], nx = y1 - y0, ny = -(x1 - x0), f = near(p, nx, ny) - near(p, 0, 0);
      if (f <= 1e-6) continue;
      const at = (t: number, z: number): number[] => [x0 + (x1 - x0) * t + nx * 0.008, y0 + (y1 - y0) * t + ny * 0.008, z], cell = (c: number, q: number): number[] => { const v: number[] = []; for (let j = 0; j < 6; j++) v.push(...at(0.5 + Math.sin(j / 6 * TAU) * q / r, c + Math.cos(j / 6 * TAU) * q)); return v; };
      p.poly([...at(0, 0), ...at(1, 0), ...at(1, 0.03), ...at(0, 0.03)], p.col('#8fb7a0', 0.9));
      const warm = staffLit(p) && !st.closed;
      if (k === 1) {
        p.poly([...at(0.24, 0), ...at(0.76, 0), ...at(0.76, 0.17), ...at(0.5, 0.2), ...at(0.24, 0.17)], p.col('#ffffff'));
        p.poly([...at(0.29, 0), ...at(0.71, 0), ...at(0.71, 0.162), ...at(0.5, 0.187), ...at(0.29, 0.162)], p.col('#5fa3a8', 0.95));
        p.poly(cell(0.135, 0.022), warm ? p.lit('#ffd76a') : p.col('#3f6f75'));
      } else { p.poly(cell(0.125, 0.062), p.col('#ffffff')); p.poly(cell(0.125, 0.048), st.closed ? p.col('#b9ae96') : warm ? p.lit('#ffc23d') : p.col('#e9a93a', 0.95)); if (!st.closed) p.poly(cell(0.125, 0.024), warm ? p.lit('#ffe9a8') : p.col('#ffd98a')); }
    }
  });
  m.add(x - R, y - R, h, x + R, y + R, 0.69, (p) => {
    const g = ctx(p), warm = staffLit(p) && !st.closed ? 0.42 : 0;
    roof.draw(p, warm ? { glow: [0.1, 0.7] } : {});
    // What runs over the eaves, longer here and shorter there.
    for (let k = 0; k < 6; k++) {
      const [x0, y0] = eave[k], [x1, y1] = eave[(k + 1) % 6], nx = y1 - y0, ny = -(x1 - x0), f = near(p, nx, ny) - near(p, 0, 0);
      if (f <= 1e-6) continue;
      const v = [x0, y0, h + 0.004, x1, y1, h + 0.004], left = near(p, nx, 0) - near(p, 0, 0) < near(p, 0, ny) - near(p, 0, 0);
      for (let j = 24; j >= 0; j--) { const t = j / 24, q = t * 4, c = Math.min(3, Math.floor(q)), len = 0.02 + 0.075 * hash01(k * 5 + c, 2, 31), z = h - 0.012 - len * Math.pow(Math.max(0, Math.sin((q - c) * Math.PI)), 0.7); v.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z); }
      p.poly(v, shine(p, HONEY, left ? 1 : 0.84, warm));
      const gl: number[] = []; for (let c = 0; c < 4; c++) { const t = (c + 0.36) / 4, a = x0 + (x1 - x0) * t, b = y0 + (y1 - y0) * t; gl.push(p.X(a, b), p.Y(a, b, h - 0.018 - 0.03 * hash01(k * 5 + c, 2, 31))); }
      specks(p, gl, 0.0065, shine(p, '#ffe7a6', 1, warm, 0.9), 1.6);
    }
    g.strokeStyle = shine(p, '#ffdf8a', 1, warm, 0.75); g.lineWidth = Math.max(0.7, p.B * 0.009); g.lineCap = 'round'; g.beginPath();
    for (const [a, q0, q1] of [[2.55, 0.3, 0.72], [3.3, 0.45, 0.8], [1.75, 0.5, 0.78]]) { const [sx, sy] = [p.X(x, y), p.Y(x, y, top)], ex = sx + Math.cos(a) * R * p.S, ey = p.Y(x, y, h) + Math.sin(a) * R * p.S * 0.5; g.moveTo(sx + (ex - sx) * q0, sy + (ey - sy) * q0); g.lineTo(sx + (ex - sx) * q1, sy + (ey - sy) * q1); }
    g.stroke(); g.lineCap = 'butt';
    // The dipper: a grooved head standing in its own honey, and the handle above.
    p.cylinder(x, y, 0.56, 0.68, 0.014, '#d99a52');
    const rr = [0.034, 0.05, 0.058, 0.058, 0.05, 0.034];
    for (let k = 0; k < 6; k++) { const z = 0.385 + k * 0.031; p.cylinder(x, y, z, z + 0.02, rr[k], '#d99a52'); if (k < 5) p.cylinder(x, y, z + 0.02, z + 0.031, rr[k] * 0.72, k < 3 ? HONEY : '#a86c30', false); }
    p.dome(x, y, 0.378, 0.05, HONEY);
  });
  m.mark(x - r, y - r, 2 * r, 2 * r, 0.44);
}

// A honey house built like a giant skep: rounds of straw thatch, a plank door in a timber porch.
function skepHouse(m: DistrictModel, x: number, y: number, st: Stage): void {
  const r = 0.19, n = 11, H = 0.45, dome = new Mesh(), q = (t: number) => r * Math.pow(1 - Math.pow(t, 2.5), 0.55) * (1 + 0.1 * Math.sin(t * 2.6));
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n, tm = (t0 + t1) / 2, bulge = 1.05;
    dome.revolve(x, y, [q(t0), t0 * H, q(tm) * bulge, tm * H], 22, k % 2 ? '#e3b65c' : '#edc673'); dome.revolve(x, y, [q(tm) * bulge, tm * H, q(t1), t1 * H], 22, k % 2 ? '#d3a44b' : '#dcb260');
  }
  const R = r * 1.12, px = x - 0.062, py = y + r * 0.72, pd = r * 0.5;
  m.add(x - R, y - R, 0, x + R, y + R, H + 0.07, (p) => {
    dome.draw(p);
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, H), warm = staffLit(p) && !st.closed;
    g.strokeStyle = p.col('#b98a3a'); g.lineWidth = Math.max(1.2, p.B * 0.016); g.beginPath(); g.arc(X, Y - 0.018 * p.S, 0.022 * p.S, 0, TAU); g.stroke();
    // Round windows either side of the door, and one behind.
    for (const [a, z] of [[0.12, 0.2], [3.02, 0.2], [4.7, 0.2]]) {
      const dx = Math.cos(a), dy = Math.sin(a);
      if (near(p, dx, dy) - near(p, 0, 0) < 0.2) continue;
      const w = q(z / H) * 1.06, ring = (s: number): number[] => { const v: number[] = []; for (let k = 0; k < 14; k++) { const t = k / 14 * TAU, u = Math.cos(t) * s; v.push(x + dx * w - dy * u, y + dy * w + dx * u, z + Math.sin(t) * s * 1.05); } return v; };
      p.poly(ring(0.043), p.col('#7a5430')); p.poly(ring(0.032), st.closed ? p.col('#a88558') : warm ? p.lit('#ffc64a') : p.col('#5b7f8c'));
    }
  });
  m.add(px - 0.02, y + R, 0, px + 0.144, y + R + 0.03, 0.27, (p) => {
    const y1 = y + R + 0.022, warm = staffLit(p) && !st.closed;
    p.box(px, py, 0, 0.124, y1 - py, 0.16, '#f7edd6', { faces: { s: (qq: Painter, s: Side) => {
      qq.wall(s, y1, px + 0.022, px + 0.102, 0, 0.14, qq.col('#6b4a2f', qq.shadeOf(s))); qq.wall(s, y1, px + 0.03, px + 0.094, 0, 0.133, qq.col('#4f8f6f', qq.shadeOf(s)));
      qq.wall(s, y1, px + 0.047, px + 0.077, 0.075, 0.11, warm ? qq.lit('#ffd76a') : qq.col(st.closed ? '#3f7359' : '#2f5748', qq.shadeOf(s)));
    } } });
    p.gable(px, py, 0.16, 0.124, y1 - py, 0.085, '#cf9f49', '#f7edd6', 0.016, 'y');
  });
  m.mark(x - r, y - r, 2 * r, 2 * r + pd * 0.2, H);
}

// A garden wall of old brick with a row of arched niches, a skep in each.
function beeWall(m: DistrictModel, x0: number, x1: number, y: number, st: Stage): void {
  const d = 0.075, h = 0.29, at = [0.28, 0.42, 0.56, 0.7, 0.84];
  m.add(x0, y, 0, x1, y + d + 0.035, h + 0.035, (p) => {
    p.box(x0, y, 0, x1 - x0, d, h, '#b5674a', { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x0, y, x1 - x0, d), f = q.shadeOf(s);
      for (let r = 0; r < 9; r++) for (let c = 0; c < (hi - lo) / 0.056; c++) if (hash01(r * 41 + c, s === 'n' ? 2 : 1, 63) < 0.34) { const a = lo + c * 0.056 + (r % 2) * 0.028; q.wall(s, pl, a, Math.min(hi, a + 0.05), 0.006 + r * 0.031, 0.031 + r * 0.031, q.col(['#c47a5a', '#a35a40', '#cf8c69'][(r + c) % 3], f)); }
      if (s !== 's') return;
      for (const c of at) {
        const arch = (w: number, top: number): number[] => { const v = [c - w, 0.085, c + w, 0.085]; for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI; v.push(c + Math.cos(t) * w, top - w + Math.sin(t) * w * 1.1); } return v; };
        const poly = (pts: number[], hex: string, e: number): void => { const v: number[] = []; for (let k = 0; k < pts.length; k += 2) v.push(pts[k], pl + e, pts[k + 1]); q.poly(v, q.col(hex, f)); };
        poly(arch(0.055, 0.25), '#d9a07c', 0.001); poly(arch(0.045, 0.24), '#5b3a2c', 0.002);
      }
    }) });
    if (p.visible('s')) { p.box(x0 + 0.17, y + d, 0.07, x1 - x0 - 0.2, 0.034, 0.014, '#e9dcc2'); for (const c of at) skep(p, c, y + d + 0.006, 0.086, 0.043, st.closed); }
    p.box(x0 - 0.008, y - 0.01, h, x1 - x0 + 0.016, d + 0.02, 0.014, '#8c4a34'); p.box(x0 - 0.002, y + 0.008, h + 0.014, x1 - x0 + 0.004, d - 0.016, 0.014, '#a5583f');
    // A climbing rose over the back of the wall, bare in winter.
    if (p.visible('n')) for (const [c, z, r] of [[0.2, 0.08, 0.05], [0.16, 0.16, 0.055], [0.23, 0.22, 0.05], [0.3, 0.26, 0.042], [0.38, 0.28, 0.032], [0.76, 0.06, 0.045], [0.8, 0.15, 0.05], [0.73, 0.22, 0.045], [0.66, 0.27, 0.034]]) {
      const X = p.X(c, y - 0.004), Y = p.Y(c, y - 0.004, z), R = r * p.S;
      if (st.closed) { specks(p, [X, Y, X + R * 0.6, Y - R * 0.3], 0.012, p.col('#8a7350')); continue; }
      ball(p, X, Y, R, ['#8fcf62', '#4f9c45', '#2f7339']); specks(p, [X - R * 0.4, Y - R * 0.2, X + R * 0.3, Y - R * 0.45, X + R * 0.1, Y + R * 0.4], 0.0125, p.col('#f7a6c4'));
    }
  });
  m.mark(x0, y, x1 - x0, d, h);
}

// A swarm hanging from a branch: a living drop of bees that never quite keeps still.
function swarm(p: Painter, x: number, y: number, z: number, turn: number): void {
  const g = ctx(p), X = p.X(x, y), top = p.Y(x, y, z), R = 0.07 * p.S, L = 0.17 * p.zk, w = 1 + 0.05 * Math.sin(turn * TAU);
  g.fillStyle = shine(p, '#8f5d16'); g.beginPath(); g.moveTo(X - R * 0.35, top); g.bezierCurveTo(X - R * 1.35 * w, top + L * 0.35, X - R * 0.95 * w, top + L * 0.95, X, top + L); g.bezierCurveTo(X + R * 0.95 * w, top + L * 0.95, X + R * 1.35 * w, top + L * 0.35, X + R * 0.35, top); g.closePath(); g.fill();
  const lay: number[][] = [[], [], []];
  for (let k = 0; k < 130; k++) { const t = 0.03 + 0.95 * hash01(k, 1, 13), half = R * 1.0 * Math.pow(Math.sin(Math.min(1, t * 0.9 + 0.12) * Math.PI), 0.6), u = (hash01(k, 2, 13) * 2 - 1) * half * w; lay[u < -half * 0.2 ? 0 : (k + Math.floor(turn * 4)) % 3 ? 1 : 2].push(X + u, top + L * t); }
  specks(p, lay[1], 0.0095, shine(p, '#d99420')); specks(p, lay[2], 0.0085, shine(p, '#4a2f10')); specks(p, lay[0], 0.0095, shine(p, '#ffc93d'));
}

// The apiary's tree, with one long branch reaching out toward the front.
function beeTree(m: DistrictModel, x: number, y: number, st: Stage, turn: number): void {
  const L = 0.23, bx = x, by = y + L;
  m.add(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 0.69, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0), R = 0.15 * p.S, cy = p.Y(x, y, 0.5), bark = p.col('#7a5638'), limb = (): void => {
      g.strokeStyle = bark; g.lineCap = 'round'; g.lineWidth = Math.max(1, p.B * 0.016); g.beginPath(); g.moveTo(X, p.Y(x, y, 0.33)); g.quadraticCurveTo(p.X(x, y + L * 0.5), p.Y(x, y + L * 0.5, 0.42), p.X(bx, by + 0.03), p.Y(bx, by + 0.03, 0.47)); g.stroke(); g.lineCap = 'butt';
      if (!st.closed) ball(p, p.X(bx, by + 0.03), p.Y(bx, by + 0.03, 0.485), R * 0.22, ['#a3dc70', '#5fae4d', '#37803f']);
    }, front = near(p, bx, by) > near(p, x, y);
    g.strokeStyle = bark; g.lineWidth = Math.max(1.4, p.B * 0.028); g.beginPath(); g.moveTo(X, Y); g.lineTo(X, cy); g.stroke();
    if (!front) limb();
    if (st.closed) {
      g.lineCap = 'round';
      for (const [a, l] of [[-2.7, 0.8], [-2.2, 1.05], [-1.75, 1.1], [-1.3, 1.1], [-0.9, 1.05], [-0.45, 0.8]]) { g.lineWidth = Math.max(0.9, p.B * 0.011); g.beginPath(); g.moveTo(X, cy + R * 0.7); g.lineTo(X + Math.cos(a) * R * l, cy + R * 0.3 + Math.sin(a) * R * l); g.stroke(); }
      g.lineCap = 'butt';
    } else {
      const hue: Hues = ['#a3dc70', '#5fae4d', '#37803f'];
      for (const [u, w, r] of [[-0.46, 0.22, 0.6], [0.48, 0.18, 0.58], [0.02, 0.42, 0.56], [-0.24, -0.34, 0.62], [0.3, -0.3, 0.58], [0, 0, 0.72]]) ball(p, X + u * R, cy + w * R, R * r, hue);
    }
    if (front) limb();
  });
  m.softShadow(x, y, 0.13, 0.45);
  if (st.event) {
    m.add(bx - 0.06, by - 0.03, 0.3, bx + 0.06, by + 0.03, 0.48, (p) => swarm(p, bx, by, 0.47, turn));
    // Whoever has to bring them home, holding up a nice empty box.
    m.add(bx - 0.05, by - 0.03, 0, bx + 0.05, by + 0.03, 0.3, (p) => {
      const z = 0.225, w = 0.11, d = 0.09;
      keeper(p, bx, by, 0, { reach: [bx - 0.045, by, z + 0.01, bx + 0.045, by, z + 0.01] });
      p.box(bx - w / 2, by - d / 2, z, w, d, 0.05, '#fbe08a', { top: '#7a5b3a' }); p.flat(bx - w / 2 + 0.012, by - d / 2 + 0.012, z + 0.051, w - 0.024, d - 0.024, p.col('#4a3524'));
    });
  }
}

// Flowers in a bed or a meadow: stems of one height with heads of one color, scattered over [x, y, w, d].
function flowers(m: DistrictModel, x: number, y: number, w: number, d: number, h: number, n: number, seed: number, hues: readonly string[], r = 0.012, stem = '#4f9a45'): void {
  m.add(x, y, 0, x + w, y + d, h + 0.01, (p) => {
    const at = Array.from({ length: n }, (_, k) => [x + w * hash01(k, 1, seed), y + d * hash01(k, 2, seed), k] as const).sort((a, b) => near(p, a[0], a[1]) - near(p, b[0], b[1])), g = ctx(p);
        g.strokeStyle = p.col(stem); g.lineWidth = Math.max(0.7, p.B * 0.008); g.beginPath();
    for (const [a, b, k] of at) { g.moveTo(p.X(a, b), p.Y(a, b, 0)); g.lineTo(p.X(a, b), p.Y(a, b, h * (0.6 + 0.4 * hash01(k, 3, seed)))); }
    g.stroke();
    hues.forEach((hex, c) => { const v: number[] = []; for (const [a, b, k] of at) if (k % hues.length === c) v.push(p.X(a, b), p.Y(a, b, h * (0.6 + 0.4 * hash01(k, 3, seed)))); specks(p, v, r, p.col(hex)); });
  });
}
function sunflower(m: DistrictModel, x: number, y: number, h: number): void {
  m.add(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, h + 0.04, (p) => {
    const X = p.X(x, y), Y = p.Y(x, y, h), R = 0.034 * p.S, g = ctx(p), v: number[] = [];
    p.line(x, y, 0, x, y, h, p.col('#4f9a45'), Math.max(1, p.B * 0.012));
    for (const [q, z] of [[-1, 0.4], [1, 0.55]]) { g.fillStyle = p.col('#5fae4d'); g.beginPath(); g.ellipse(X + q * R * 0.7, p.Y(x, y, h * z), R * 0.6, R * 0.28, q * -0.5, 0, TAU); g.fill(); }
    for (let k = 0; k < 11; k++) v.push(X + Math.cos(k / 11 * TAU) * R * 0.72, Y + Math.sin(k / 11 * TAU) * R * 0.72);
    specks(p, v, 0.0145, p.col('#ffcf2e')); specks(p, [X, Y], 0.019, p.col('#6b4322'));
  });
}

// Bees waiting to cross: a neat round cloud, in ranks, holding at the curb.
function waiting(m: DistrictModel, x: number, y: number, turn: number, lag: number): void {
  const z = 0.155;
  m.add(x - 0.085, y - 0.03, 0.02, x + 0.085, y + 0.03, 0.29, (p) => {
    const X = p.X(x, y), Y = p.Y(x, y, z), W = 0.088 * p.B, H = 0.076 * p.B, g = ctx(p), at: number[] = [];
    const far = p.B < 90, rows = far ? 2 : 3, cols = far ? 2.6 : 4;
    g.fillStyle = shine(p, '#ffd84a', 1, 0.3, far ? 0.3 : 0.42); g.beginPath(); g.ellipse(X, Y, W * 1.12, H * 1.12, 0, 0, TAU); g.fill();
    if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.16)'; g.beginPath(); g.ellipse(X, p.Y(x, y, 0), W * 0.8, W * 0.26, 0, 0, TAU); g.fill(); }
    for (let r = -rows; r <= rows; r++) for (let c = -4; c <= 4; c++) { const u = (c + (r & 1 ? 0.5 : 0)) / cols, w = r / (rows + 0.4); if (u * u + w * w < 1.02) at.push(X + u * W * 0.95, Y + w * H + Math.sin((turn + lag + (r & 1) * 0.5) * TAU) * 0.004 * p.B); }
    bees(p, at, far ? 0.021 : 0.0125);
  });
}

// The crossing guard: a beekeeper with a striped paddle held up to the traffic.
function crossingGuard(m: DistrictModel, x: number, y: number, turn: number): void {
  m.add(x - 0.03, y - 0.03, 0, x + 0.05, y + 0.03, 0.42, (p) => {
    const tilt = 0.006 * Math.sin(turn * TAU), hx = x + 0.035, z1 = 0.335, g = ctx(p), X = p.X(hx, y) + tilt * p.B, Y = p.Y(hx, y, z1), R = 0.066 * p.S, glow = p.night ? 0.55 : 0;
    p.line(hx, y, 0.12, hx, y, z1, p.col('#f4f1ea'), Math.max(1.2, p.B * 0.014));
    keeper(p, x, y, 0, { h: 0.21, vest: true, reach: [hx, y, 0.2, x - 0.07, y + 0.015, 0.15] });
    g.save(); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fillStyle = shine(p, '#ffffff', 1, glow); g.fill(); g.clip();
    g.strokeStyle = shine(p, '#e0322b', 1, glow); g.lineWidth = R * 0.42; g.beginPath(); for (const q of [-1.25, -0.42, 0.42, 1.25]) { g.moveTo(X + q * R - R * 1.2, Y + R * 1.2); g.lineTo(X + q * R + R * 1.2, Y - R * 1.2); } g.stroke(); g.restore();
    g.strokeStyle = shine(p, '#e0322b', 1, glow); g.lineWidth = Math.max(0.8, R * 0.14); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.stroke();
  });
}

function apiary(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn } = now, high = st.n === 1, crossing = now.scene === 1;
  const wild = ['#f58fb0', '#ffd84a', '#ffffff', '#8f8fe8', '#f2703f'];
  lot(m, st.closed ? '#c2c9a0' : v ? '#8fcf68' : '#93d06a', (p) => {
    const dots: number[][] = wild.map(() => []), n = st.closed ? 0 : high ? 230 : 130;
    if (!v) {
      for (const [x, y, r] of [[0.3, 0.66, 0.24], [0.71, 0.36, 0.25], [0.46, 0.25, 0.2]]) p.disc(x, y, 0.0035, r, p.col(st.closed ? '#b8bf95' : '#84c65f'));
      trail(p, [0.29, 0.44, 0.56, 0.5, 0.585, 0.96], 0.085, 0.0045, p.col('#ead9ae'));
    } else {
      p.flat(0.42, 0.24, 0.0035, 0.54, 0.16, p.col('#e2d3b0')); trail(p, [0.24, 0.7, 0.44, 0.72, 0.5, 0.32], 0.075, 0.004, p.col('#e2d3b0')); trail(p, [0.46, 0.72, 0.5, 0.96], 0.085, 0.004, p.col('#e2d3b0'));
      for (const [x, y, w, d] of [[0.22, 0.13, 0.7, 0.085], [0.58, 0.44, 0.38, 0.13], [0.6, 0.8, 0.36, 0.09]]) p.flat(x, y, 0.0045, w, d, p.col('#7a5a3c'));
    }
    for (let k = 0; k < n; k++) {
      const x = 0.05 + 0.9 * hash01(k, 1, 19 + v), y = 0.05 + 0.9 * hash01(k, 2, 19 + v);
      if (v ? y < 0.42 || (x > 0.38 && x < 0.58) : Math.abs(x - 0.58) < 0.07 && y > 0.45) continue;
      dots[k % 5].push(p.X(x, y), p.Y(x, y, 0.006));
    }
    dots.forEach((at, k) => specks(p, at, 0.0105, p.col(wild[k]), 0.75));
    if (st.closed) { const snow: number[] = []; for (let k = 0; k < 26; k++) snow.push(p.X(0.08 + 0.84 * hash01(k, 3, 7), 0.08 + 0.84 * hash01(k, 4, 7)), p.Y(0.08 + 0.84 * hash01(k, 3, 7), 0.08 + 0.84 * hash01(k, 4, 7), 0.006)); specks(p, snow, 0.028, p.rgba('#ffffff', 0.55), 0.5); }
    if (crossing) {
      p.flat(0.03, 0.9, 0.006, 0.94, 0.07, p.col(C.asphalt)); p.flat(0.03, 0.872, 0.007, 0.94, 0.028, p.col('#e4dfd3'));
      for (let k = 0; k < 5; k++) p.flat(0.352 + k * 0.066, 0.902, 0.008, 0.036, 0.066, p.col('#fbfaf5'));
    }
  });
  if (v === 0) {
    honeyShed(m, 0.28, 0.27, st);
    [[0.12, 0.58, 3, 0], [0.28, 0.58, 2, 1], [0.44, 0.58, 3, 2], [0.18, 0.76, 2, 3], [0.36, 0.76, 3, 4]].forEach(([x, y, n, hue]) => boxHive(m, x, y, n, hue, st.closed));
    honeyStand(m, 0.68, 0.7, st, '#58a9d6');
  } else {
    beeWall(m, 0.05, 0.95, 0.05, st); skepHouse(m, 0.24, 0.42, st); honeyStand(m, 0.67, 0.645, st, '#4b9a6a');
    if (!st.closed) {
      flowers(m, 0.46, 0.165, 0.38, 0.05, 0.07, high ? 26 : 18, 3, ['#ffffff', '#f9a8c4', '#b9a2ee']);
      flowers(m, 0.6, 0.45, 0.35, 0.05, 0.16, high ? 20 : 14, 5, ['#e86a9a', '#8b6fd8', '#f7a6c4'], 0.0145); flowers(m, 0.6, 0.51, 0.35, 0.05, 0.09, high ? 26 : 18, 9, ['#fff3c2', '#7f9ff0', '#ffd84a']);
      flowers(m, 0.62, 0.81, 0.32, 0.055, 0.06, high ? 28 : 20, 7, ['#b69af0', '#a07fe6', '#d9b8f7']);
    } else for (const [x, y, w] of [[0.46, 0.165, 0.38], [0.6, 0.45, 0.35]]) flowers(m, x, y, w, 0.05, 0.08, 14, 3, ['#9a8358', '#7f6a45'], 0.008, '#a08a5c');
  }
  beeTree(m, v ? 0.92 : 0.79, v ? 0.22 : 0.25, st, turn);
  if (v === 0 && !st.closed) for (const [x, y, h] of high ? [[0.94, 0.42, 0.22], [0.94, 0.52, 0.18], [0.9, 0.6, 0.2], [0.55, 0.08, 0.2], [0.64, 0.07, 0.23]] : [[0.94, 0.44, 0.17], [0.92, 0.55, 0.15]]) sunflower(m, x, y, h);
  if (st.closed) return;
  if (!st.event) smoking(m, v ? 0.56 : 0.545, v ? 0.31 : 0.69, v ? -0.4 : -1, v ? -1 : -0.3, turn);
  if (crossing) { waiting(m, 0.2, 0.86, turn, 0); waiting(m, 0.8, 0.86, turn, 0.5); crossingGuard(m, 0.5, 0.93, turn); }
  else { put(m, 0.74, 0.92, 14 + v, { brim: v ? '#f4e3b0' : undefined }); if (high) { put(m, 0.86, 0.91, 31); put(m, 0.42, 0.92, 45, { h: 0.15 }); } }
  buzz(m, v ? 0.4 : 0.05, v ? 0.12 : 0.5, v ? 0.52 : 0.48, 0.34, 0.16, 0.4, high ? 40 : st.event ? 18 : 12, 3, turn);
  if (high) buzz(m, 0.5, 0.45, 0.45, 0.42, 0.12, 0.42, 26, 8, turn);
  if (st.event) buzz(m, v ? 0.72 : 0.62, 0.34, 0.27, 0.3, 0.32, 0.6, 34, 6, turn);
  // Fireflies over the meadow after dark.
  m.add(0.04, 0.04, 0.69, 0.96, 0.96, 0.7, (p) => {
    if (!p.night) return;
    for (let k = 0; k < 14; k++) {
      const x = 0.08 + 0.84 * hash01(k, 1, 83), y = 0.08 + 0.84 * hash01(k, 2, 83), z = 0.08 + 0.3 * hash01(k, 3, 83) + 0.02 * sway(turn, k), t = 0.5 + 0.5 * sway(turn, k + 40);
      if (t < 0.2) continue;
      glowAt(p, x, y, z, 0.05, '#e6ff7a', 0.75 * t); specks(p, [p.X(x, y), p.Y(x, y, z)], 0.0075, p.lit('#f7ffc2'));
    }
  });
}

export const APIARY = defineDistrict({
  key: 'apiary', name: 'Bee Yard', family: 'farms', size: 1, height: 0.7, variants: 2, frames: 4, beat: 0.35, scenes: 2,
  stages: ['A few bees, the keeper on the rounds', 'High summer: bees everywhere, jars of gold on the stand', 'Hives strapped under winter wraps', 'A swarm in the tree and an empty box held up to it'],
  front: 'The honey stand and the path face +y; the hives stand inside it.',
  lit: 'staff',
  build: apiary,
});

// ---- Fish Farm -----------------------------------------------------------------------------------

const SHORE = 1.45, POND = '#45b59c', FLOW = '#4fb0cc';

// Fish side on, [X, Y, length, angle] each on the screen.
function fishes(p: Painter, at: readonly (readonly [number, number, number, number])[], fill: string): void {
  const g = ctx(p);
  g.fillStyle = fill; g.beginPath();
  for (const [X, Y, L, a] of at) {
    const c = Math.cos(a), s = Math.sin(a), q = (u: number, w: number): [number, number] => [X + (u * c - w * s) * L, Y + (u * s + w * c) * L];
    g.moveTo(...q(0.42, 0)); g.ellipse(X, Y, L * 0.42, L * 0.17, a, 0, TAU); g.moveTo(...q(-0.34, 0)); g.lineTo(...q(-0.66, -0.2)); g.lineTo(...q(-0.58, 0)); g.lineTo(...q(-0.66, 0.2)); g.closePath();
  }
  g.fill();
}

// White water thrown up by an aerator at (x, y), its drops flying outward through the loop.
function spray(p: Painter, x: number, y: number, z: number, r: number, h: number, turn: number, seed: number): void {
  const g = ctx(p), at: number[] = [], n = p.B < 56 ? 6 : 10, lit = staffLit(p) ? 0.75 : 0.1;
  g.fillStyle = shine(p, '#ffffff', 1, lit, 0.55); g.beginPath(); g.ellipse(p.X(x, y), p.Y(x, y, z), r * 0.62 * p.S, r * 0.31 * p.S, 0, 0, TAU); g.fill();
  g.strokeStyle = shine(p, '#ffffff', 1, lit, 0.8); g.lineWidth = Math.max(0.7, p.B * 0.0065); g.beginPath();
  for (let k = 0; k < n; k++) {
    const a = (k + hash01(k, 1, seed) * 0.5) / n * TAU, hop = (t: number): [number, number] => { const q = r * t; return [p.X(x + Math.cos(a) * q, y + Math.sin(a) * q), p.Y(x + Math.cos(a) * q, y + Math.sin(a) * q, z + h * 4 * t * (1 - t) * 0.9 + 0.004)]; };
    g.moveTo(...hop(0.04)); for (let j = 1; j <= 5; j++) g.lineTo(...hop(j / 7));
    for (let j = 0; j < 2; j++) at.push(...hop(0.35 + 0.65 * ((turn + j / 2 + hash01(k, 2, seed)) % 1)));
  }
  g.stroke(); specks(p, at, 0.0085, shine(p, '#ffffff', 1, lit, 0.95));
}

// Fish jumping at feeding time: silver arcs, and a ring spreading where each one lands.
function leaps(p: Painter, x: number, y: number, z: number, r: number, n: number, seed: number, turn: number): void {
  const up: [number, number, number, number][] = [], g = ctx(p), lit = staffLit(p) ? 0.6 : 0.1, drops: number[] = [];
  g.lineWidth = Math.max(0.7, p.B * 0.0065);
  for (let k = 0; k < n; k++) {
    const t = (turn + (k + 0.4 * hash01(k, 1, seed)) / n) % 1, a = (k / n + 0.12 * hash01(k, 2, seed)) * TAU, q = r * (0.3 + 0.28 * hash01(k, 3, seed)), dir = k % 2 ? 1 : -1, bx = x + Math.cos(a) * q, by = y + Math.sin(a) * q, span2 = 0.066 * p.B;
    const X = p.X(bx, by), Y = p.Y(bx, by, z), v = (t - 0.5) * 2 * dir * span2, lift = 0.17 * p.zk * 4 * t * (1 - t), ring = t < 0.5 ? t : 1 - t, side = t < 0.5 ? -1 : 1;
    up.push([X + v, Y - lift, 0.1 * p.S, Math.atan2(-(1 - 2 * t) * 0.68 * p.zk, dir * 2 * span2)]);
    if (ring < 0.32) { g.strokeStyle = shine(p, '#ffffff', 1, lit, 0.9 - ring * 2); g.beginPath(); g.ellipse(X + side * dir * span2, Y, (0.02 + 0.09 * ring) * p.S, (0.01 + 0.045 * ring) * p.S, 0, 0, TAU); g.stroke(); for (const s of [-1, 0, 1]) drops.push(X + side * dir * span2 + s * 0.02 * p.S, Y - (0.03 + 0.03 * (s ? 0 : 1)) * p.S); }
  }
  specks(p, drops, 0.0075, shine(p, '#ffffff', 1, lit, 0.95));
  fishes(p, up, shine(p, '#7f95a3', 1, lit)); fishes(p, up.map(([X, Y, L, a]) => [X - L * 0.03, Y - L * 0.055, L * 0.8, a] as const), shine(p, '#f1f6f8', 1, lit));
}

// Nets hung out to dry on a rail, with their floats along the top.
function netRack(m: DistrictModel, x: number, y: number, len: number): void {
  m.add(x, y - 0.02, 0, x + len, y + 0.02, 0.27, (p) => {
    const w = Math.max(1.1, p.B * 0.014), n = Math.max(2, Math.round(len / 0.24)), hem = (t: number): number => 0.05 + 0.035 * Math.sin(t * n * Math.PI) ** 2;
    for (let k = 0; k <= n; k++) p.line(x + 0.01 + (len - 0.02) * k / n, y, 0, x + 0.01 + (len - 0.02) * k / n, y, 0.26, p.col('#8a6642'), w);
    p.line(x, y, 0.245, x + len, y, 0.245, p.col('#a87d52'), w);
    const v = [x + 0.02, y, 0.24, x + len - 0.02, y, 0.24]; for (let k = 20; k >= 0; k--) v.push(x + 0.02 + (len - 0.04) * k / 20, y, hem(k / 20)); p.poly(v, p.rgba('#2f8f8a', 0.42));
    for (let k = 1; k < len / 0.035; k++) { const u = x + 0.02 + k * 0.035; if (u < x + len - 0.03) p.line(u, y, 0.24, u, y, hem((u - x) / len), p.rgba('#d8f0ea', 0.55), Math.max(0.5, p.B * 0.0035)); }
    for (let z = 0.1; z < 0.24; z += 0.035) p.line(x + 0.02, y, z, x + len - 0.02, y, z, p.rgba('#d8f0ea', 0.45), Math.max(0.5, p.B * 0.0035));
    const at: number[] = []; for (let k = 0; k < len / 0.07; k++) at.push(p.X(x + 0.04 + k * 0.07, y), p.Y(x + 0.04 + k * 0.07, y, 0.243)); specks(p, at, 0.0165, p.col('#f2702f'));
  });
}

// A round green tank with fish going round in it, lit from under the water at night.
function fishTank(m: DistrictModel, x: number, y: number, r: number, st: Stage, turn: number, k: number): void {
  const h = 0.13, zw = 0.108, ri = r * 0.9;
  m.add(x - r, y - r, 0, x + r, y + r, 0.3, (p) => {
    const g = ctx(p), on = staffLit(p) && !st.closed, X = p.X(x, y), Yt = p.Y(x, y, h);
    p.cylinder(x, y, 0, h, r, '#3f9a68', false); for (const z of [0.03, 0.085]) p.cylinder(x, y, z, z + 0.009, r * 1.006, '#2b7a50', false);
    p.disc(x, y, h, r, p.col('#8ed3a8'));
    if (st.closed) {
      p.disc(x, y, h + 0.002, r * 1.01, p.col('#5f7f92')); p.disc(x, y, h + 0.012, r * 0.8, p.col('#7295a8'));
      const w = Math.max(0.7, p.B * 0.007); for (let j = 0; j < 4; j++) { const a = j / 8 * TAU + 0.3; p.line(x + Math.cos(a) * r, y + Math.sin(a) * r, h + 0.003, x - Math.cos(a) * r, y - Math.sin(a) * r, h + 0.003, p.col('#dfe6e6'), w); }
      return;
    }
    g.save(); g.beginPath(); g.ellipse(X, Yt, ri * p.S, ri * p.S / 2, 0, 0, TAU); g.clip();
    p.disc(x, y, h, ri, p.col('#24664a')); p.disc(x, y, zw, ri, on ? p.lit('#2fc9a8') : p.col(POND)); p.disc(x - r * 0.12, y - r * 0.02, zw, ri * 0.62, on ? p.lit('#7df0d2') : p.col('#62c9b0'));
    const n = 9, ring: [number, number, number, number][] = [];
    for (let j = 0; j < n * 2; j++) {
      const out = j < n, dir = k % 2 ? 1 : -1, a = dir * (j % n + turn) / n * TAU + (out ? 0 : 0.35), q = r * (out ? 0.72 : 0.5), at = (b: number): [number, number] => [p.X(x + Math.cos(b) * q, y + Math.sin(b) * q), p.Y(x + Math.cos(b) * q, y + Math.sin(b) * q, zw)], [ax, ay] = at(a), [bx, by] = at(a + dir * 0.1);
      ring.push([ax, ay, 0.055 * p.S, Math.atan2(by - ay, bx - ax)]);
    }
    fishes(p, ring, on ? '#0f6f66' : p.col('#1f7a6c'));
    g.restore();
    if (st.event) leaps(p, x, y, zw, r, 5, k * 11 + 3, turn); else spray(p, x, y, zw, r * 0.5, 0.085, turn, k);
    if (on) glowAt(p, x, y, zw + 0.03, r * 1.5, '#4ff0c8', 0.22);
  });
  m.mark(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, h);
}

// One long raceway of running water, with fish holding their place in the current.
function raceway(p: Painter, x0: number, x1: number, y0: number, y1: number, z: number, st: Stage, turn: number, k: number): void {
  const on = staffLit(p) && !st.closed, len = x1 - x0;
  if (st.closed) {
    p.flat(x0, y0, z + 0.022, len, y1 - y0, p.col(k % 2 ? '#7295a8' : '#66879a'));
    for (let u = x0 + 0.12; u < x1; u += 0.2) p.line(u, y0, z + 0.023, u, y1, z + 0.023, p.col('#dfe6e6'), Math.max(0.7, p.B * 0.007));
    return;
  }
  p.flat(x0, y0, z, len, y1 - y0, on ? p.lit('#2ab4e0') : p.col(FLOW)); p.flat(x0, y0 + (y1 - y0) * 0.3, z + 0.0005, len, (y1 - y0) * 0.34, on ? p.lit('#7fe3fb') : p.col('#6cc4db'));
  const g = ctx(p), at: [number, number, number, number][] = [], a = Math.atan2(p.Y(x0, y0, 0) - p.Y(x1, y0, 0), p.X(x0, y0) - p.X(x1, y0));
  g.strokeStyle = on ? 'rgba(240,253,255,0.8)' : p.rgba('#ffffff', 0.75); g.lineWidth = Math.max(0.7, p.B * 0.0065); g.beginPath();
  for (let j = 0; j < 11; j++) { const u = x0 + 0.02 + ((hash01(j, 1, k + 5) + turn) % 1) * (len - 0.12), w = y0 + (y1 - y0) * (0.18 + 0.64 * hash01(j, 2, k + 5)); g.moveTo(p.X(u, w), p.Y(u, w, z + 0.001)); g.lineTo(p.X(u + 0.075, w), p.Y(u + 0.075, w, z + 0.001)); }
  g.stroke();
  for (let j = 0; j < 12; j++) { const u = x0 + 0.08 + (len - 0.16) * (j + 0.3 * hash01(j, 3, k)) / 12 + 0.008 * sway(turn, j + k), w = y0 + (y1 - y0) * (0.25 + 0.5 * hash01(j, 4, k + 9)); at.push([p.X(u, w), p.Y(u, w, z + 0.001), 0.052 * p.S, a]); }
  fishes(p, at, on ? '#0c5f86' : p.col('#26718a'));
}

// A net full of silver fish on a hook at (x, y), its top at height z, streaming water.
function netful(p: Painter, x: number, y: number, z: number, turn: number, hook: number): void {
  const g = ctx(p), X = p.X(x, y) + 0.006 * p.B * Math.sin(turn * TAU), Y = p.Y(x, y, z), R = 0.1 * p.S, lit = staffLit(p) ? 0.45 : 0.1, lay: [number, number, number, number][][] = [[], [], []];
  g.strokeStyle = p.col('#4a5058'); g.lineWidth = Math.max(0.8, p.B * 0.008); g.beginPath(); g.moveTo(p.X(x, y), p.Y(x, y, hook)); g.lineTo(X, Y); g.stroke();
  const sack = (): void => { g.beginPath(); g.moveTo(X, Y); g.bezierCurveTo(X - R * 0.4, Y + R * 0.5, X - R * 1.15, Y + R * 0.7, X - R * 1.05, Y + R * 1.5); g.bezierCurveTo(X - R * 0.9, Y + R * 2.3, X + R * 0.9, Y + R * 2.3, X + R * 1.05, Y + R * 1.5); g.bezierCurveTo(X + R * 1.15, Y + R * 0.7, X + R * 0.4, Y + R * 0.5, X, Y); g.closePath(); };
  sack(); g.fillStyle = shine(p, '#56707f', 1, lit); g.fill();
  g.save(); sack(); g.clip();
  for (let k = 0; k < 46; k++) { const a = hash01(k, 1, 91) * TAU, q = Math.sqrt(hash01(k, 2, 91)); lay[k % 3].push([X + Math.cos(a) * q * R * 0.95, Y + R * 1.42 + Math.sin(a) * q * R * 0.72, R * 0.62, (hash01(k, 3, 91) - 0.5) * 2.4 + (k & 1 ? Math.PI : 0) + 0.12 * sway(turn, k)]); }
  lay.forEach((at, k) => fishes(p, at, shine(p, ['#a9bcc8', '#d3dfe6', '#f8fbfc'][k], 1, lit))); g.restore();
  g.strokeStyle = shine(p, '#2f6f8f', 1, lit, 0.55); g.lineWidth = Math.max(0.5, p.B * 0.0045); g.beginPath();
  for (const q of [-0.7, -0.25, 0.25, 0.7]) { g.moveTo(X, Y); g.quadraticCurveTo(X + R * q * 1.5, Y + R, X + R * q * 0.9, Y + R * 2.05); } g.stroke(); sack(); g.stroke();
  const drops: number[] = []; for (let k = 0; k < 7; k++) { const t = (turn + k / 7) % 1; drops.push(X + (hash01(k, 5, 91) - 0.5) * R * 1.2, Y + R * 2.1 + t * 0.09 * p.B); }
  specks(p, drops, 0.0085, shine(p, '#bfeaf6', 1, lit, 0.9), 1.5);
}

// A pelican facing (dx, dy): waiting with its bill tucked on its chest, or with a fish going down.
function pelicanTo(p: Painter, x: number, y: number, z: number, dx: number, dy: number, o: { gulp?: boolean; nod?: number } = {}): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), u = 0.108 * p.S, q = p.X(x + dx, y + dy) >= X ? 1 : -1, n = (o.nod ?? 0) * u * 0.05, white = p.col('#fbfaf5'), at = (a: number, b: number): [number, number] => [X + q * a * u, Y - b * u];
  if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.2)'; g.beginPath(); g.ellipse(X, Y, u * 0.5, u * 0.18, 0, 0, TAU); g.fill(); }
  g.strokeStyle = p.col('#f08a2e'); g.lineWidth = Math.max(0.7, u * 0.11); g.beginPath(); for (const a of [-0.12, 0.12]) { g.moveTo(...at(a, 0.34)); g.lineTo(...at(a, 0.02)); g.lineTo(...at(a + 0.16, 0)); } g.stroke();
  g.fillStyle = p.col('#3f474e'); g.beginPath(); g.moveTo(...at(-0.3, 0.75)); g.lineTo(...at(-0.78, 0.36)); g.lineTo(...at(-0.2, 0.42)); g.closePath(); g.fill();
  g.fillStyle = white; g.beginPath(); g.ellipse(...at(-0.04, 0.68), u * 0.5, u * 0.36, -q * 0.55, 0, TAU); g.fill();
  g.fillStyle = p.col('#d3d9da'); g.beginPath(); g.ellipse(...at(-0.17, 0.64), u * 0.36, u * 0.2, -q * 0.7, 0, TAU); g.fill();
  g.strokeStyle = white; g.lineCap = 'round'; g.lineWidth = u * 0.25; g.beginPath(); g.moveTo(...at(0.22, 0.86)); g.quadraticCurveTo(...at(0.5, 1.12), ...at(0.2, 1.42)); g.stroke(); g.lineCap = 'butt';
  const [hx, hy] = at(0.22, 1.5); g.fillStyle = white; g.beginPath(); g.arc(hx, hy + n, u * 0.2, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(...at(0.1, 1.62)); g.lineTo(...at(-0.12, 1.66)); g.lineTo(...at(0.06, 1.48)); g.closePath(); g.fill();
  if (o.gulp) {
    fishes(p, [[X + q * u * 0.78, hy - u * 0.42, u * 0.62, q > 0 ? 2.1 : 1.05]], p.col('#9fb4c0'));
    g.fillStyle = p.col('#ffc561'); g.beginPath(); g.moveTo(hx + q * u * 0.1, hy + u * 0.12); g.quadraticCurveTo(hx + q * u * 0.55, hy + u * 0.42, hx + q * u * 1.02, hy - u * 0.34); g.lineTo(hx + q * u * 0.18, hy - u * 0.04); g.closePath(); g.fill();
    g.fillStyle = p.col('#f29a2c'); g.beginPath(); g.moveTo(hx + q * u * 0.12, hy - u * 0.12); g.lineTo(hx + q * u * 0.8, hy - u * 0.84); g.lineTo(hx + q * u * 0.22, hy + u * 0.02); g.closePath(); g.fill();
  } else {
    g.fillStyle = p.col('#ffc561'); g.beginPath(); g.moveTo(hx + q * u * 0.12, hy + n + u * 0.1); g.quadraticCurveTo(hx + q * u * 0.16, hy + n + u * 0.72, hx + q * u * 0.5, hy + n + u * 0.96); g.lineTo(hx + q * u * 0.34, hy + n); g.closePath(); g.fill();
    g.fillStyle = p.col('#f29a2c'); g.beginPath(); g.moveTo(hx + q * u * 0.14, hy + n - u * 0.08); g.lineTo(hx + q * u * 0.58, hy + n + u * 0.98); g.lineTo(hx + q * u * 0.24, hy + n + u * 0.16); g.closePath(); g.fill();
  }
  specks(p, [hx + q * u * 0.06, hy + n - u * 0.05], 0.0052, p.col('#23282c'));
}

// The sorting table: fish on ice, and the clerk behind it. With a customer, one goes across.
function sortingTable(m: DistrictModel, x: number, y: number, st: Stage, turn: number, serving: boolean): void {
  const w = 0.3, d = 0.11;
  m.add(x, y - 0.055, 0, x + w, y + d, 0.24, (p) => inOrder(p, [
    ...(st.closed ? [] : [[x + w * 0.55, y - 0.03, () => worker(p, x + w * 0.55, y - 0.03, 0, 9, { shirt: '#f4f1ea', apron: '#f2802f', hat: '#f2802f', reach: serving ? [x + w + 0.02, y + 0.05, 0.15 + 0.012 * Math.sin(turn * TAU)] : [x + w * 0.5 + 0.05 * sway(turn, 3), y + 0.04, 0.11] })] as const]),
    [x + w / 2, y + d / 2, () => {
      for (const [a, b] of [[0.015, 0.012], [w - 0.015, 0.012], [0.015, d - 0.012], [w - 0.015, d - 0.012]]) p.line(x + a, y + b, 0, x + a, y + b, 0.08, p.col('#7d868e'), Math.max(1, p.B * 0.012));
      p.box(x, y, 0.075, w, d, 0.022, '#dfe5e8', { top: st.closed ? '#c3ccd1' : '#f4fbfd' });
      if (st.closed) return;
      const at: [number, number, number, number][] = [], a = Math.atan2(p.Y(x, y + 1, 0) - p.Y(x, y, 0), p.X(x, y + 1) - p.X(x, y));
      for (let k = 0; k < 7; k++) at.push([p.X(x + 0.03 + k * 0.04, y + d / 2), p.Y(x + 0.03 + k * 0.04, y + d / 2, 0.1), 0.085 * p.S, a]);
      fishes(p, at, p.col('#8fa6b3')); fishes(p, at.map(([X, Y, L, r]) => [X, Y - L * 0.06, L * 0.78, r] as const), p.col('#d9e6ec'));
    }],
  ]));
  m.shade(x, y, w, d, 0.09);
}

// Brass posts with a red velvet rope between them, along [x, y, ...].
function velvetRope(m: DistrictModel, pts: readonly number[]): void {
  const at = (k: number): [number, number] => [pts[2 * k], pts[2 * k + 1]], n = pts.length / 2;
  for (let k = 0; k < n; k++) { const [x, y] = at(k); m.add(x - 0.014, y - 0.014, 0, x + 0.014, y + 0.014, 0.15, (p) => { p.disc(x, y, 0.004, 0.02, p.col('#b98a2c')); p.line(x, y, 0, x, y, 0.13, p.col('#e0b24a'), Math.max(1.2, p.B * 0.014)); p.disc(x, y, 0.138, 0.015, p.col('#ffdf8a')); }); }
  for (let k = 0; k + 1 < n; k++) {
    const [ax, ay] = at(k), [bx, by] = at(k + 1), q = 0.0141, along = Math.abs(bx - ax) > Math.abs(by - ay), x0 = Math.min(ax, bx) + (along ? q : -0.008), x1 = Math.max(ax, bx) - (along ? q : -0.008), y0 = Math.min(ay, by) + (along ? -0.008 : q), y1 = Math.max(ay, by) - (along ? -0.008 : q);
    m.add(x0, y0, 0.05, x1, y1, 0.13, (p) => { const v: number[] = []; for (let j = 0; j <= 8; j++) { const t = j / 8; v.push(ax + (bx - ax) * t, ay + (by - ay) * t, 0.122 - 0.05 * 4 * t * (1 - t)); } p.strokePoly(v, p.col('#8f1226'), Math.max(1.4, p.B * 0.02), false); p.strokePoly(v.map((c, j) => (j % 3 === 2 ? c + 0.004 : c)), p.col('#d92b45'), Math.max(1, p.B * 0.012), false); });
  }
}

// The cedar shed where the catch is sorted: boards, a tin roof and a wide door on the water side.
function cedarShed(m: DistrictModel, x: number, y: number, w: number, d: number, st: Stage): void {
  const h = 0.27;
  m.box(x, y, 0, w, d, h, '#b57a4a', { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), n = Math.round((hi - lo) / 0.036), on = staffLit(p) && !st.closed;
    for (let k = 0; k < n; k++) p.wall(s, pl, lo + (hi - lo) * k / n + 0.002, lo + (hi - lo) * (k + 1) / n - 0.002, 0, h, p.col(['#c08553', '#a96f41', '#cb9360', '#b57a4a'][(k * 7) % 4], f));
    if (s === 's') {
      const c = (lo + hi) / 2;
      p.wall(s, pl, c - 0.13, c + 0.13, 0, 0.2, p.col('#f1ebdd', f)); p.wall(s, pl, c - 0.115, c + 0.115, 0, 0.187, st.closed ? p.col('#8a5a34', f) : on ? p.lit('#ffd98a') : p.col('#3f3329', f));
      if (st.closed) for (const z of [0.05, 0.1, 0.15]) p.wall(s, pl, c - 0.115, c + 0.115, z, z + 0.006, p.col('#6d4526', f));
      else { p.wall(s, pl, c - 0.09, c - 0.02, 0, 0.07, on ? p.lit('#e09a3f') : p.col('#5f86a8', f * 0.7)); p.wall(s, pl, c + 0.02, c + 0.08, 0, 0.05, on ? p.lit('#d98a35') : p.col('#5f86a8', f * 0.8)); }
    } else for (const u of [0.3, 0.7]) { const c = lo + (hi - lo) * u; p.wall(s, pl, c - 0.046, c + 0.046, 0.1, 0.2, p.col('#f1ebdd', f)); p.wall(s, pl, c - 0.034, c + 0.034, 0.112, 0.188, on ? p.lit('#ffdf9a') : p.col('#5b7584', f)); }
  }) });
  m.add(x - 0.035, y - 0.035, h, x + w + 0.035, y + d + 0.035, 0.52, (p) => {
    p.gable(x, y, h, w, d, 0.17, '#8b9aa3', '#b57a4a', 0.035, 'x');
    const along = p.visible('s') ? 1 : -1, cy = y + d / 2, e = cy + along * (d / 2 + 0.035);
    for (let k = 1; k < 9; k++) { const u = x - 0.035 + (w + 0.07) * k / 9; p.line(u, cy, h + 0.17, u, e, h + 0.001, p.rgba('#5f6d76', 0.45), Math.max(0.5, p.B * 0.005)); }
    p.cylinder(x + w * 0.76, cy, h + 0.13, h + 0.24, 0.02, '#6f7a82');
  });
  m.mark(x, y, w, d, h + 0.13);
}

// Three narrow net lofts in a row, painted as fishing towns paint them, their gables to the water.
function netLofts(m: DistrictModel, y: number, st: Stage): void {
  const w = 0.34, d = 0.3, h = 0.26, rh = 0.2;
  [['#bf4a35', 0.1], ['#e3a93f', 0.49], ['#4d86a6', 0.88]].forEach(([hex, x], k) => {
    const wall = hex as string, x0 = x as number, c = x0 + w / 2;
    m.box(x0, y, 0, w, d, h, wall, { faces: allSides((p, s) => {
      const [pl, lo, hi] = span(s, x0, y, w, d), f = p.shadeOf(s), on = staffLit(p) && !st.closed, m0 = (lo + hi) / 2;
      for (const u of [lo, hi - 0.014]) p.wall(s, pl, u, u + 0.014, 0, h, p.col('#fbf7ee', f));
      for (let z = 0.035; z < h; z += 0.035) p.wall(s, pl, lo + 0.014, hi - 0.014, z, z + 0.004, p.col(wall, f * 0.86));
      if (s === 's') {
        p.wall(s, pl, m0 - 0.085, m0 + 0.085, 0, 0.185, p.col('#fbf7ee', f)); p.wall(s, pl, m0 - 0.072, m0 + 0.072, 0, 0.172, st.closed ? p.col('#6f5a48', f) : on ? p.lit('#ffd07a') : p.col('#3a302a', f));
        if (st.closed) { p.line(...onWall(s, pl, m0 - 0.072), 0, ...onWall(s, pl, m0 + 0.072), 0.172, p.col('#fbf7ee', f), Math.max(0.8, p.B * 0.009)); p.line(...onWall(s, pl, m0), 0, ...onWall(s, pl, m0), 0.172, p.col('#fbf7ee', f), Math.max(0.8, p.B * 0.009)); }
      } else { p.wall(s, pl, m0 - 0.048, m0 + 0.048, 0.09, 0.19, p.col('#fbf7ee', f)); p.wall(s, pl, m0 - 0.035, m0 + 0.035, 0.103, 0.177, on ? p.lit('#ffdf9a') : p.col('#5b7584', f)); }
    }) });
    m.add(x0 - 0.024, y - 0.03, h, x0 + w + 0.024, y + d + 0.03, h + rh + 0.01, (p) => {
      p.gable(x0, y, h, w, d, rh, '#5c6670', wall, 0.024, 'y');
      const s: Side = p.visible('s') ? 's' : 'n', pl = s === 's' ? y + d : y, e = s === 's' ? y + d + 0.024 : y - 0.024, f = p.shadeOf(s), out = s === 's' ? 0.002 : -0.002;
      p.strokePoly([x0 - 0.024, e, h, c, e, h + rh, x0 + w + 0.024, e, h], p.col('#fbf7ee', f * 1.05), Math.max(1, p.B * 0.014), false);
      p.wall(s, pl + out, c - 0.042, c + 0.042, h + 0.02, h + 0.1, p.col('#fbf7ee', f)); p.wall(s, pl + out * 1.5, c - 0.03, c + 0.03, h + 0.032, h + 0.088, staffLit(p) && !st.closed && k !== 1 ? p.lit('#ffdf9a') : p.col('#5b7584', f));
    });
    m.mark(x0, y, w, d, h + rh * 0.75);
  });
}

// The dock, a workboat and the pile where a pelican sits when there's nothing better to do.
function waterfront(m: DistrictModel, x: number, st: Stage, turn: number, perched: boolean): void {
  m.add(x, SHORE, 0, x + 0.15, 1.93, 0.075, (p) => {
    const w = Math.max(1.4, p.B * 0.02);
    for (const [a, b] of [[0.012, 1.6], [0.138, 1.6], [0.012, 1.91], [0.138, 1.91]]) p.line(x + a, b, 0, x + a, b, 0.05, p.col('#6b4a2f'), w);
    p.box(x, SHORE, 0.03, 0.15, 0.48, 0.022, '#a87d52', { top: '#c79a68' });
    for (let k = 1; k < 9; k++) p.line(x, SHORE + k * 0.053, 0.0525, x + 0.15, SHORE + k * 0.053, 0.0525, p.rgba('#6b4a2f', 0.5), Math.max(0.5, p.B * 0.005));
  });
  for (const [a, b] of [[0.0, 1.945], [0.15, 1.945]]) m.add(x + a - 0.014, b - 0.012, 0, x + a + 0.014, b + 0.014, 0.12, (p) => { p.line(x + a, b, 0, x + a, b, 0.11, p.col('#7a5638'), Math.max(1.6, p.B * 0.024)); p.disc(x + a, b, 0.112, 0.014, p.col('#e9e2d2')); });
  if (!st.closed) boat(m, x - 0.2, 1.76, 3, 'skiff', '#d8443a', turn, 4);
  m.add(0.25, 1.67, 0, 0.35, 1.73, 0.5, (p) => {
    p.line(0.3, 1.7, 0, 0.3, 1.7, 0.2, p.col('#7a5638'), Math.max(2, p.B * 0.034)); p.disc(0.3, 1.7, 0.2, 0.021, p.col('#d9c19a'));
    if (perched) pelicanTo(p, 0.3, 1.7, 0.2, 1, 0, { nod: sway(turn, 2) });
  });
}

function fishFarm(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn } = now, line = now.scene === 1 && !st.closed, haul = st.n === 1, ty = 1.3;
  lot(m, v ? '#d5cfc2' : '#cfd0bf', (p) => {
    // The lake across the front, the quay's edge and the light on the water.
    const lit = staffLit(p) && !st.closed;
    p.flat(0, SHORE, 0.004, 2, 2 - SHORE, p.col(C.water)); p.flat(0, SHORE, 0.0045, 2, 0.05, p.col('#3f93b0'));
    const g = ctx(p); g.strokeStyle = p.rgba('#ffffff', p.night ? 0.22 : 0.6); g.lineWidth = Math.max(0.6, p.B * 0.006); g.beginPath();
    for (let k = 0; k < 24; k++) { const x = 0.06 + 1.8 * hash01(k, 1, 29), y = 1.54 + 0.42 * hash01(k, 2, 29), q = 0.012 * sway(turn, k); g.moveTo(p.X(x + q, y), p.Y(x + q, y, 0.005)); g.lineTo(p.X(x + q + 0.07, y - 0.012), p.Y(x + q + 0.07, y - 0.012, 0.005)); }
    g.stroke();
    if (!v) { p.flat(0.05, 0.05, 0.0035, 1.9, 1.13, p.col('#a9c47e')); p.flat(0.05, 0.68, 0.004, 1.9, 0.16, p.col('#cfd0bf')); p.flat(0.1, 0.55, 0.004, 0.5, 0.2, p.col('#cfd0bf')); }
    else { p.flat(0.05, 0.05, 0.0035, 1.9, 0.33, p.col('#c9c2b2')); }
    p.flat(0, SHORE - 0.045, 0.005, 2, 0.045, p.col('#b9906a')); for (let k = 0; k < 14; k++) p.flat(k / 7, SHORE - 0.045, 0.0055, 0.006, 0.045, p.col('#7a5a3c'));
    if (lit) for (const x of v ? [0.5, 1.2] : [0.4, 1.0, 1.6]) { const X = p.X(x, SHORE + 0.2), Y = p.Y(x, SHORE + 0.2, 0.006), R = 0.4 * p.S, gr = g.createRadialGradient(X, Y * 2, 0, X, Y * 2, R); gr.addColorStop(0, v ? 'rgba(90,215,250,0.4)' : 'rgba(80,240,205,0.36)'); gr.addColorStop(1, 'rgba(80,240,205,0)'); g.save(); g.scale(1, 0.5); g.fillStyle = gr; g.beginPath(); g.arc(X, Y * 2, R * 0.98, 0, TAU); g.fill(); g.restore(); }
  }, 0);
  waterfront(m, 1.5, st, turn, !line);
  if (!v) {
    cedarShed(m, 0.1, 0.1, 0.52, 0.42, st);
    const r = 0.19;
    [[0.9, 0.45], [1.33, 0.45], [1.75, 0.45], [0.27, 1.03], [0.7, 1.03], [1.13, 1.03], [1.56, 1.03]].forEach(([x, y], k) => fishTank(m, x, y, r, st, turn, k));
    // The walkway between the tanks, with its rail and the long nets.
    for (let k = 0; k < 8; k++) {
      const a = 0.1 + k * 0.225, b = a + 0.225, y0 = 0.7, y1 = 0.81;
      m.add(a, y0, 0, b, y1, 0.21, (p) => {
        const w = Math.max(0.8, p.B * 0.009), rail = (y: number): void => { for (const z of [0.155, 0.2]) p.line(a, y, z, b, y, z, p.col('#f4f1ea'), w); p.line(a + 0.01, y, 0.11, a + 0.01, y, 0.2, p.col('#f4f1ea'), w); };
        for (const y of [y0 + 0.01, y1 - 0.01]) p.line(a + 0.02, y, 0, a + 0.02, y, 0.09, p.col('#7d868e'), w * 1.4);
        const back = p.visible('s') ? y0 + 0.004 : y1 - 0.004; rail(back);
        p.box(a, y0, 0.09, 0.225, y1 - y0, 0.02, '#b98d5b', { top: '#d3a873' }); for (let j = 1; j < 5; j++) p.line(a + j * 0.045, y0, 0.1105, a + j * 0.045, y1, 0.1105, p.rgba('#7a5a3c', 0.45), w * 0.5);
        if (k === 5 && !st.closed) {
          // One of the crew leans over with a long net.
          const u = a + 0.1, tip: [number, number, number] = [u + 0.05 + 0.03 * sway(turn, 1), 0.99, 0.13], g = ctx(p), pole = (): void => { p.line(u - 0.02, 0.74, 0.3, ...tip, p.col('#e9d9b0'), w * 1.3); g.fillStyle = p.rgba('#ffffff', 0.55); g.strokeStyle = p.col('#3f86c4'); g.lineWidth = w; g.beginPath(); g.ellipse(p.X(tip[0], tip[1]), p.Y(...tip), 0.05 * p.S, 0.026 * p.S, 0, 0, TAU); g.fill(); g.stroke(); };
          if (!p.visible('s')) pole();
          worker(p, u, 0.755, 0.11, 33, { shirt: '#f2c230', brim: '#f2c230', reach: [u + 0.015, 0.8, 0.25, u, 0.77, 0.27], h: 0.19 });
          if (p.visible('s')) pole();
        }
        if (k === 1 && !st.closed) worker(p, a + 0.12, 0.755, 0.11, 47, { shirt: '#3f7fd6', h: 0.19 });
        rail(back === y0 + 0.004 ? y1 - 0.004 : y0 + 0.004);
      });
    }
    // A jib crane at the end of the walkway.
    m.solid(1.865, 0.93, 0, 0.055, 0.055, 0.56, '#f2b52e');
    m.add(1.5, 0.92, 0.56, 1.93, 1.06, 0.62, (p) => { p.line(1.89, 0.957, 0.57, 1.56, 1.03, 0.6, p.col('#f2b52e'), Math.max(2, p.B * 0.03)); p.line(1.89, 0.957, 0.57, 1.56, 1.03, 0.585, p.col('#b9841c'), Math.max(0.8, p.B * 0.009)); p.box(1.86, 0.925, 0.56, 0.065, 0.065, 0.045, '#4a5058'); });
    m.add(1.47, 1.0, 0.31, 1.65, 1.06, 0.56, (p) => { if (haul) netful(p, 1.56, 1.03, 0.53, turn, 0.6); else { p.line(1.56, 1.03, 0.6, 1.56, 1.03, 0.45, p.col('#4a5058'), Math.max(0.8, p.B * 0.008)); p.disc(1.56, 1.03, 0.44, 0.014, p.col('#d8443a')); } });
  } else {
    netLofts(m, 0.06, st);
    // Four raceways side by side in one concrete bed, spilling back into the lake at the far end.
    const x0 = 0.12, x1 = 1.7, y0 = 0.46, y1 = 1.18, z = 0.1, lane = (y1 - y0 - 0.03) / 4;
    m.add(x0, y0, 0, x1, y1, z, (p) => {
      p.box(x0, y0, 0, x1 - x0, y1 - y0, z, '#c2c4bf', { top: '#e3e2da' });
      for (let k = 0; k < 4; k++) { const a = y0 + 0.03 + k * lane; p.flat(x0 + 0.03, a, z + 0.0005, x1 - x0 - 0.05, lane - 0.03, p.col('#6f7f83')); raceway(p, x0 + 0.03, x1 - 0.02, a + (p.visible('s') ? 0 : 0.012), a + lane - (p.visible('s') ? 0.042 : 0.03), z - 0.012, st, turn, k); }
    });
    m.mark(x0, y0, x1 - x0, y1 - y0, z);
    m.add(x0, y0, z, x1, y1, 0.3, (p) => { if (st.closed) return; for (let k = 0; k < 4; k++) { const a = y0 + 0.03 + (k + 0.4) * lane; if (st.event) for (const u of [0.45, 0.95, 1.4]) leaps(p, u, a, z, 0.12, 2, k * 7 + u * 10, turn); else spray(p, k % 2 ? 0.55 : 1.2, a, z - 0.01, 0.07, 0.075, turn, k); } });
    m.add(x1, y0 + 0.02, 0, 1.88, SHORE, 0.085, (p) => {
      p.box(x1, y0 + 0.02, 0, 0.18, SHORE - y0 - 0.02, 0.05, '#b7bab5', { top: '#d9d8d0' });
      if (st.closed) { p.flat(x1 + 0.03, y0 + 0.05, 0.051, 0.12, SHORE - y0 - 0.05, p.col('#7f9196')); return; }
      p.flat(x1 + 0.03, y0 + 0.05, 0.051, 0.12, SHORE - y0 - 0.05, staffLit(p) ? p.lit('#2ab4e0') : p.col(FLOW));
      const at: number[] = []; for (let k = 0; k < 40; k++) { const t = (hash01(k, 1, 7) + turn) % 1, b = y0 + 0.06 + t * (SHORE - y0 - 0.08); at.push(p.X(x1 + 0.04 + 0.1 * hash01(k, 2, 7), b), p.Y(x1 + 0.04 + 0.1 * hash01(k, 2, 7), b, 0.052)); }
      specks(p, at, 0.0095, shine(p, '#ffffff', 1, staffLit(p) ? 0.8 : 0, 0.85), 0.6);
    });
    if (!st.closed) m.add(x1 + 0.02, SHORE, 0, x1 + 0.17, SHORE + 0.14, 0.05, (p) => { const at: number[] = []; for (let k = 0; k < 26; k++) { const t = (hash01(k, 1, 17) + turn) % 1, a = x1 + 0.095 + (hash01(k, 2, 17) - 0.5) * (0.12 + 0.05 * t); at.push(p.X(a, SHORE + 0.01 + 0.12 * t), p.Y(a, SHORE + 0.01 + 0.12 * t, 0.05 * (1 - t) * (1 - t) + 0.006)); } specks(p, at, 0.015, shine(p, '#ffffff', 1, staffLit(p) ? 0.7 : 0, 0.85), 0.7); });
    // The gantry on its rails, straddling all four.
    const gx = 0.86;
    for (const y of [0.425, 1.215]) m.add(gx - 0.09, y - 0.02, 0, gx + 0.09, y + 0.02, 0.5, (p) => { const w = Math.max(1.6, p.B * 0.024), c = p.col('#f2b52e'); p.line(gx - 0.075, y, 0.02, gx, y, 0.5, c, w); p.line(gx + 0.075, y, 0.02, gx, y, 0.5, c, w); p.line(gx - 0.045, y, 0.2, gx + 0.045, y, 0.2, c, w * 0.7); for (const u of [-0.075, 0.075]) p.disc(gx + u, y, 0.016, 0.02, p.col('#3b3f45')); });
    m.add(gx - 0.04, 0.4, 0.5, gx + 0.04, 1.24, 0.6, (p) => { p.box(gx - 0.026, 0.4, 0.5, 0.052, 0.84, 0.05, '#f2b52e'); p.box(gx - 0.04, 0.88, 0.545, 0.08, 0.1, 0.05, '#d8443a'); });
    m.mark(gx - 0.03, 0.4, 0.06, 0.84, 0.55);
    m.add(gx - 0.1, 0.9, 0.3, gx + 0.1, 0.96, 0.5, (p) => { if (haul) netful(p, gx, 0.93, 0.46, turn, 0.52); else { p.line(gx, 0.93, 0.5, gx, 0.93, 0.36, p.col('#4a5058'), Math.max(0.8, p.B * 0.008)); p.disc(gx, 0.93, 0.35, 0.014, p.col('#d8443a')); } });
    if (!st.closed) { put(m, 1.3, 0.4, 33, { shirt: '#f2c230', brim: '#f2c230', reach: [1.33, 0.5, 0.2 + 0.02 * sway(turn, 1)] }); put(m, 1.52, 0.41, 47, { shirt: '#3f7fd6' }); }
  }
  sortingTable(m, 0.3, ty, st, turn, line);
  if (v) { netRack(m, 1.34, 0.14, 0.52); netRack(m, 1.34, 0.26, 0.52); } else netRack(m, 0.76, 0.12, 1.1);
  if (st.closed) return;
  if (!line) {
    for (let k = 0; k < (haul ? 4 : 2); k++) fishCrate(m, 0.7 + k * 0.13, 1.31, haul || k === 0);
    put(m, haul ? 1.32 : 1.0, 1.36, 21, { shirt: '#f2802f', legs: '#f2802f', hat: '#f2c230' }); if (haul) put(m, 1.42, 1.32, 52, { brim: '#e8cf8a' });
    if (st.event) for (const [x, k, h] of [[1.12, 8, 0.15], [1.2, 12, 0.14], [1.29, 3, 0.2], [1.39, 17, 0.19]]) put(m, x, 1.31, k, { h });
    return;
  }
  // The queue. Nobody pushes.
  const end = v ? 1.66 : 1.92, n = v ? 6 : 8;
  velvetRope(m, [0.77, 1.27, 0.77, 1.42, (0.77 + end) / 2, 1.42, end, 1.42]);
  for (let k = 0; k < n; k++) { const x = k ? 0.76 + k * 0.145 : 0.675, y = 1.345; m.add(x - 0.05, y - 0.03, 0, x + 0.05, y + 0.03, 0.27, (p) => pelicanTo(p, x, y, 0, -1, 0, { gulp: k === 0 && turn < 0.5, nod: sway(turn, k) })); }
}

// A blue crate of fish on ice.
function fishCrate(m: DistrictModel, x: number, y: number, full: boolean): void {
  m.add(x, y, 0, x + 0.11, y + 0.08, 0.06, (p) => {
    p.box(x, y, 0, 0.11, 0.08, 0.045, '#3f86c4', { top: full ? '#eef8fb' : '#2b5f8f' });
    if (full) fishes(p, [0, 1, 2, 3].map((k) => [p.X(x + 0.022 + k * 0.022, y + 0.04), p.Y(x + 0.022 + k * 0.022, y + 0.04, 0.05), 0.06 * p.S, Math.atan2(p.Y(0, 1, 0) - p.Y(0, 0, 0), p.X(0, 1) - p.X(0, 0))] as const), p.col('#9fb4c0'));
  });
}

export const FISH_FARM = defineDistrict({
  key: 'fish_farm', name: 'Fish Farm', family: 'farms', size: 2, height: 0.75, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['Aerators going, one pelican on a post', 'A net of silver fish coming out on the crane', 'Tanks covered, water still', 'Feeding time, the fish jumping'],
  front: 'The lake, the dock and the sorting table face +y, the water side.',
  lit: 'staff',
  build: fishFarm,
});

// ---- Greenhouse ----------------------------------------------------------------------------------

// How far the grow lights color what is under the glass: at night when staffed, and a little on a
// winter's day.
function pinkness(p: Painter, st: Stage): number { return st.closed ? 0 : staffLit(p) ? 0.86 : !p.night && st.event ? 0.2 : 0; }
function under(p: Painter, hex: string, pink: number, f = 1, a = 1): string {
  const c = scaleRgb(hexRgb(hex), f), l = Math.min(1, (c[0] * 0.36 + c[1] * 0.4 + c[2] * 0.24) / 255);
  return rgbCss(p.night && !pink ? mixRgb(c, NIGHT, 0.62) : mixRgb(c, [84 + 190 * l, 6 + 120 * l * l, 84 + 172 * l], pink), a);
}
const underHues = (p: Painter, [hi, mid, lo]: Hues, pink: number): Hues => [under(p, hi, pink), under(p, mid, pink), under(p, lo, pink)];
// ball() for colors that are already worked out.
function bush(p: Painter, X: number, Y: number, R: number, [hi, mid, lo]: Hues): void {
  const g = ctx(p), grad = g.createRadialGradient(X - R * 0.36, Y - R * 0.42, R * 0.1, X, Y, R * 1.05);
  grad.addColorStop(0, hi); grad.addColorStop(0.55, mid); grad.addColorStop(1, lo);
  g.fillStyle = grad; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
}

// Glass is a list of panes, each with the way it faces.
interface Pane { readonly pts: readonly number[]; readonly n: readonly [number, number, number]; readonly k: number }
type Spot = readonly [number, number, number];
function panes(out: Pane[], a: Spot, b: Spot, c: Spot, d: Spot, nu: number, nv: number, away: Spot): void {
  const mix = (u: number, w: number): Spot => [0, 1, 2].map((i) => (a[i] * (1 - u) + b[i] * u) * (1 - w) + (d[i] * (1 - u) + c[i] * u) * w) as unknown as Spot;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const len = Math.hypot(n[0], n[1], n[2]) || 1, dot = n[0] * (a[0] + c[0] - 2 * away[0]) + n[1] * (a[1] + c[1] - 2 * away[1]) + n[2] * (a[2] + c[2] - 2 * away[2]);
  n = n.map((q) => q / len * (dot < 0 ? -1 : 1));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) out.push({ pts: [...mix(i / nu, j / nv), ...mix((i + 1) / nu, j / nv), ...mix((i + 1) / nu, (j + 1) / nv), ...mix(i / nu, (j + 1) / nv)], n: n as unknown as [number, number, number], k: out.length });
}
// Draws the panes that face the camera, or the ones on the far side, with their white bars.
function glaze(p: Painter, list: readonly Pane[], near2: boolean, st: Stage, pink: number, thin = 1): void {
  const g = ctx(p), dim = p.night && !pink, o0 = near(p, 0, 0);
  g.lineWidth = Math.max(0.5, p.B * (near2 ? 0.0062 : 0.004)); g.lineJoin = 'round';
  const bar = near2 ? (pink > 0.6 ? 'rgba(255,214,246,0.95)' : dim ? shine(p, '#dfe8e6', 1, 0, 0.8) : 'rgba(252,255,253,0.96)') : pink > 0.6 ? 'rgba(255,170,235,0.4)' : dim ? 'rgba(150,170,180,0.25)' : 'rgba(250,255,252,0.42)';
  for (const q of list) {
    const f = near(p, q.n[0], q.n[1]) - o0 + 0.8165 * q.n[2];
    if (near2 ? f <= 1e-6 : f > 1e-6) continue;
    const roll = hash01(q.k, 7, 53), up = q.n[2] > 0.3;
    g.beginPath(); for (let i = 0; i < q.pts.length; i += 3) { const X = p.X(q.pts[i], q.pts[i + 1]), Y = p.Y(q.pts[i], q.pts[i + 1], q.pts[i + 2]); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); } g.closePath();
    if (near2) {
      const a = (up ? 0.2 : 0.13) + (roll < 0.09 ? 0.34 : 0.1 * roll);
      g.fillStyle = st.closed ? (dim ? 'rgba(16,28,52,0.62)' : `rgba(58,84,98,${0.5 + 0.18 * roll})`) : pink > 0.6 ? `rgba(255,${roll < 0.09 ? 190 : 96},${roll < 0.09 ? 244 : 218},${(a + 0.05) * thin})` : dim ? 'rgba(90,120,140,0.28)' : pink ? `rgba(255,${roll < 0.09 ? 244 : 214},246,${a * thin})` : `rgba(226,247,250,${a * thin})`;
      g.fill();
    } else if (pink > 0.6) { g.fillStyle = 'rgba(255,70,205,0.2)'; g.fill(); }
    g.strokeStyle = bar; g.stroke();
  }
}

// Magenta light lying on the ground round the glass, over [x, y, radius, strength, ...].
function spill(p: Painter, st: Stage, size: number, at: readonly number[]): void {
  const pink = pinkness(p, st), g = ctx(p);
  if (!pink) return;
  g.save(); g.beginPath(); [[0.03, 0.03], [size - 0.03, 0.03], [size - 0.03, size - 0.03], [0.03, size - 0.03]].forEach(([x, y], k) => (k ? g.lineTo(p.X(x, y), p.Y(x, y, 0)) : g.moveTo(p.X(x, y), p.Y(x, y, 0)))); g.closePath(); g.clip(); g.scale(1, 0.5);
  for (let k = 0; k < at.length; k += 4) {
    const X = p.X(at[k], at[k + 1]), Y = p.Y(at[k], at[k + 1], 0.006) * 2, R = at[k + 2] * p.S, a = at[k + 3] * (pink > 0.6 ? 1 : 0.4), gr = g.createRadialGradient(X, Y, 0, X, Y, R);
    gr.addColorStop(0, `rgba(255,58,200,${a})`); gr.addColorStop(0.5, `rgba(255,58,200,${a * 0.5})`); gr.addColorStop(1, 'rgba(255,58,200,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
  }
  g.restore();
}

// A clump of vine on its string, z0 to z1, with fruit all the way up.
function clump(p: Painter, x: number, y: number, z0: number, z1: number, pink: number, red: number, seed: number): void {
  const hue = underHues(p, ['#a6e070', '#57a94a', '#2f7a3e'], pink), n = Math.max(2, Math.round((z1 - z0) / 0.05)), X = p.X(x, y), R = 0.034 * p.S, at: number[] = [], green: number[] = [];
  for (let k = 0; k < n; k++) { const z = z0 + (z1 - z0) * (k + 0.5) / n, Y = p.Y(x, y, z), dx = (hash01(k, 1, seed) - 0.5) * R * 0.5; bush(p, X + dx, Y, R * (1.02 - 0.12 * k / n), hue); (hash01(k, 2, seed) < red ? at : green).push(X + dx + (hash01(k, 3, seed) - 0.5) * R * 1.1, Y + R * 0.25); }
  if (red) { specks(p, at, 0.0165, under(p, '#ec3226', pink * 0.6)); specks(p, green.slice(0, 2), 0.012, under(p, '#f0a23c', pink * 0.6)); }
}
// A bench of salad in rows of rosettes, or bare.
function salad(p: Painter, x: number, y: number, w: number, d: number, st: Stage, pink: number, seed: number): void {
  const z = 0.085, g = ctx(p), col = (hex: string, f: number): string => under(p, hex, pink, f), r = p.vrect(x, y, w, d);
  for (const [a, b] of [[x + 0.02, y + 0.02], [x + w - 0.02, y + 0.02], [x + 0.02, y + d - 0.02], [x + w - 0.02, y + d - 0.02]]) p.line(a, b, 0.004, a, b, z - 0.02, col('#aab4b6', 1), Math.max(0.8, p.B * 0.008));
  p.vquadL(r.b1, r.a0, r.a1, z - 0.024, z, col('#e9eeec', 0.9)); p.vquadR(r.a1, r.b0, r.b1, z - 0.024, z, col('#e9eeec', 0.7)); p.vflat(r.a0, r.b0, z, r.a1 - r.a0, r.b1 - r.b0, col(st.closed ? '#cfd6d4' : '#f4f7f5', 1));
  if (st.closed) return;
  const nx = Math.max(1, Math.round(w / 0.055)), ny = Math.max(1, Math.round(d / 0.055)), all: [number, number, number][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) all.push([x + (i + 0.5) * w / nx, y + (j + 0.5) * d / ny, i]);
  for (const [a, b, i] of all.sort((q, s) => near(p, q[0], q[1]) - near(p, s[0], s[1]))) {
    const X = p.X(a, b), Y = p.Y(a, b, z + 0.012), R = 0.026 * p.S, plum = hash01(i >> 2, 5, seed) < 0.3;
    g.fillStyle = under(p, plum ? '#7f3f63' : '#4fa848', pink); g.beginPath(); g.ellipse(X, Y, R, R * 0.72, 0, 0, TAU); g.fill();
    g.fillStyle = under(p, plum ? '#b0668c' : '#a4e06a', pink); g.beginPath(); g.ellipse(X - R * 0.12, Y - R * 0.18, R * 0.62, R * 0.42, 0, 0, TAU); g.fill();
  }
}

const SAND = '#ffee94';
// A neighbor on a lounger in swimwear and sunglasses, on a striped towel, feet toward (dx, dy).
function sunbather(p: Painter, x: number, y: number, dx: number, dy: number, seed: number, pink: number, wave = 0): void {
  const L = 0.225, W = 0.092, px = -dy, py = dx, col = (hex: string, f = 1): string => under(p, hex, pink * 0.45, f), at = (u: number, w: number, z: number): [number, number, number] => [x + dx * u + px * w, y + dy * u + py * w, z];
  const strip = (u0: number, u1: number, w0: number, w1: number, z0: number, z1: number, fill: string): void => p.poly([...at(u0, w0, z0), ...at(u1, w0, z1), ...at(u1, w1, z1), ...at(u0, w1, z0)], fill);
  const hue = [['#2f7fd6', '#ffffff'], ['#f2b52e', '#ffffff'], ['#1fa38a', '#ffffff'], ['#e2483f', '#ffffff'], ['#7a4fc0', '#ffe08a']][seed % 5], skin = ['#e8b48c', '#b97a4e', '#8d5a3b', '#f0c4a0', '#d39a6c'][seed % 5], suit = ['#e2483f', '#1c6fb0', '#ffd23f', '#12876a', '#e83f8f'][(seed * 3) % 5], w = Math.max(1.5, p.B * 0.03), g = ctx(p);
  for (const [u, q] of [[-0.05, -1], [-0.05, 1], [0.09, -1], [0.09, 1]]) p.line(...at(u, q * W * 0.42, 0.004), ...at(u, q * W * 0.42, 0.034), col('#ffffff', 0.86), Math.max(0.7, p.B * 0.007));
  // The frame, and the towel over it in bright bars, up the raised back and along the seat.
  strip(-0.03, L / 2, -W / 2, W / 2, 0.036, 0.036, col('#ffffff')); strip(-L / 2, -0.03, -W / 2, W / 2, 0.1, 0.036, col('#ffffff', 0.94));
  const lie = (u: number): number => (u < -0.03 ? 0.036 + 0.064 * (-0.03 - u) / (L / 2 - 0.03) : 0.036) + 0.0015;
  for (let k = 0; k < 8; k++) { const a = -L / 2 + 0.008 + k * 0.026, b = a + 0.026; strip(a, b, -W * 0.43, W * 0.43, lie(a), lie(b), col(hue[p.B < 90 ? 0 : k & 1])); }
  // Someone flat out on it: legs, a bare back and not much swimsuit, arms behind the head.
  g.lineCap = 'round';
  for (const q of [-0.012, 0.012]) p.line(...at(0.012, q, 0.05), ...at(L / 2 - 0.006, q * 1.5, 0.047), col(skin), w * 0.42);
  p.line(...at(-0.066, 0, lie(-0.066) + 0.012), ...at(0.004, 0, 0.052), col(skin), w * 0.95);
  p.line(...at(0.0, 0, 0.053), ...at(0.014, 0, 0.052), col(suit), w * 1.02);
  if (seed % 3) { const [ax, ay, az] = at(-0.05, -0.013, lie(-0.05) + 0.016), [bx, by, bz] = at(-0.05, 0.013, lie(-0.05) + 0.016); g.lineCap = 'butt'; p.line(ax, ay, az, bx, by, bz, col(suit), w * 0.42); g.lineCap = 'round'; }
  const [hx, hy, hz] = at(-0.093, 0, 0.118), X = p.X(hx, hy), Y = p.Y(hx, hy, hz), R = 0.024 * p.S;
  for (const q of [-1, 1]) if (q < 0 || !wave) { const [ex, ey, ez] = at(-0.1, q * 0.034, 0.108); p.line(...at(-0.068, q * 0.014, lie(-0.068) + 0.012), ex, ey, ez, col(skin), w * 0.34); p.line(ex, ey, ez, ...at(-0.108, q * 0.008, 0.118), col(skin), w * 0.34); }
  if (wave > 0) p.line(...at(-0.066, 0.016, lie(-0.066) + 0.012), ...at(-0.05, 0.05, 0.15 + 0.02 * wave), col(skin), w * 0.36);
  g.lineCap = 'butt';
  g.fillStyle = col(['#5b3a22', '#2b2018', '#e0b75a', '#8f8f8f'][seed % 4]); g.beginPath(); g.arc(X + (p.X(hx - dx, hy - dy) - X) * 0.0095, Y + (p.Y(hx - dx, hy - dy, hz) - Y) * 0.0095, R * 1.08, 0, TAU); g.fill();
  g.fillStyle = col(skin); g.beginPath(); g.arc(X, Y, R * 0.94, 0, TAU); g.fill();
  g.fillStyle = '#1b1420'; g.beginPath(); g.ellipse(X - R * 0.42, Y - R * 0.05, R * 0.4, R * 0.3, 0, 0, TAU); g.ellipse(X + R * 0.42, Y - R * 0.05, R * 0.4, R * 0.3, 0, 0, TAU); g.fill();
}

// An inflatable pool with three fat rings, a duck in it and a beach ball beside it.
function kiddiePool(p: Painter, x: number, y: number, r: number, pink: number, turn: number): void {
  const g = ctx(p), col = (hex: string, f = 1): string => under(p, hex, pink * 0.5, f), X = p.X(x, y), RX = r * p.S;
  (['#2f8fe0', '#ffd23f', '#ff5a5a'] as const).forEach((hex, k) => {
    const Y = p.Y(x, y, 0.012 + k * 0.021); g.lineWidth = 0.034 * p.S;
    g.strokeStyle = col(hex); g.beginPath(); g.ellipse(X, Y, RX, RX / 2, 0, 0, TAU); g.stroke();
    g.strokeStyle = col('#ffffff'); g.globalAlpha = 0.45; g.lineWidth = 0.008 * p.S; g.beginPath(); g.ellipse(X, Y - 0.006 * p.S, RX * 1.02, RX * 0.51, 0, Math.PI * 0.55, Math.PI * 0.95); g.stroke(); g.globalAlpha = 1;
  });
  const Y = p.Y(x, y, 0.046); g.fillStyle = col('#7fe3f7'); g.beginPath(); g.ellipse(X, Y, RX - 0.014 * p.S, RX / 2 - 0.009 * p.S, 0, 0, TAU); g.fill();
  g.strokeStyle = col('#ffffff'); g.lineWidth = Math.max(0.6, p.B * 0.005); g.beginPath(); for (const [u, w] of [[-0.4, 0.1], [0.15, -0.35], [0.3, 0.35]]) { g.moveTo(X + u * RX, Y + w * RX * 0.5); g.lineTo(X + (u + 0.24) * RX, Y + w * RX * 0.5); } g.stroke();
  const dx = X + Math.cos(turn * TAU) * RX * 0.35, dy = Y + Math.sin(turn * TAU) * RX * 0.15;
  specks(p, [dx, dy - 0.012 * p.S], 0.018, col('#ffd41f'), 0.75); specks(p, [dx + 0.013 * p.S, dy - 0.03 * p.S], 0.0105, col('#ffd41f')); specks(p, [dx + 0.024 * p.S, dy - 0.028 * p.S], 0.0055, col('#ff8a1f'));
}

// Snow lying on the ground in winter, over the lot's own color.
function snowed(p: Painter, size: number, rects: readonly (readonly [number, number, number, number])[]): void {
  for (const [x, y, w, d] of rects) p.flat(x, y, 0.0048, w, d, p.col('#f3f7fb'));
  const at: number[] = []; for (let k = 0; k < 60; k++) at.push(p.X(0.1 + (size - 0.2) * hash01(k, 1, 71), 0.1 + (size - 0.2) * hash01(k, 2, 71)), p.Y(0.1 + (size - 0.2) * hash01(k, 1, 71), 0.1 + (size - 0.2) * hash01(k, 2, 71), 0.005));
  specks(p, at, 0.03, p.rgba('#dfe8f2', 0.7), 0.5);
}

// The brick potting shed the glasshouses open off, with its chimney and a stack of pots.
function pottingShed(m: DistrictModel, x: number, y: number, w: number, d: number, st: Stage): void {
  const h = 0.3, snow = st.event;
  m.box(x, y, 0, w, d, h, '#b0593f', { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), on = staffLit(p) && !st.closed, long = hi - lo > 0.6;
    for (let r = 0; r < 9; r++) for (let c = 0; c < (hi - lo) / 0.06; c++) if (hash01(r * 37 + c, 3, 21) < 0.3) { const a = lo + c * 0.06 + (r % 2) * 0.03; p.wall(s, pl, a, Math.min(hi, a + 0.054), 0.006 + r * 0.033, 0.033 + r * 0.033, p.col(['#c06b4e', '#9c4c35', '#c97c5d'][(r + c) % 3], f)); }
    p.wall(s, pl, lo, hi, 0, 0.018, p.col('#8b8177', f)); p.wall(s, pl, lo, hi, h - 0.022, h, p.col('#ece4d2', f));
    for (const c of long ? [lo + (hi - lo) * 0.2, lo + (hi - lo) * 0.5, lo + (hi - lo) * 0.8] : [(lo + hi) / 2]) {
      if (s === 's') { p.wall(s, pl, c - 0.062, c + 0.062, 0, 0.215, p.col('#ece4d2', f)); p.wall(s, pl, c - 0.05, c + 0.05, 0, 0.203, p.col('#3f7f63', f)); p.wall(s, pl, c - 0.036, c + 0.036, 0.11, 0.185, on ? p.lit('#ffdf9a') : p.col('#7fa7b5', f)); continue; }
      p.wall(s, pl, c - 0.062, c + 0.062, 0.1, 0.222, p.col('#ece4d2', f)); p.wall(s, pl, c - 0.05, c + 0.05, 0.112, 0.21, on ? p.lit('#ffdf9a') : p.col('#7fa7b5', f));
      p.line(...onWall(s, pl, c), 0.112, ...onWall(s, pl, c), 0.21, p.col('#ece4d2', f), Math.max(0.7, p.B * 0.007));
    }
  }) });
  m.add(x - 0.03, y - 0.03, h, x + w + 0.02, y + d + 0.03, 0.66, (p) => {
    const cx = x + w * 0.5 - 0.035, cy = y + d * 0.24, stack2 = (): void => { p.box(cx, cy, h + 0.06, 0.07, 0.07, 0.24, '#a35038'); p.box(cx - 0.008, cy - 0.008, h + 0.29, 0.086, 0.086, 0.02, '#ece4d2'); if (snow) p.box(cx - 0.006, cy - 0.006, h + 0.31, 0.082, 0.082, 0.012, '#fbfdff'); };
    p.gable(x, y, h, w, d, 0.18, '#6d7a80', '#b0593f', 0.02, 'y');
    if (snow) {
      // Snow down the slope we see, short of the eave.
      const s: Side = p.visible('e') ? 'e' : 'w', q = s === 'e' ? 1 : -1, at = (t: number, v: number): [number, number, number] => [x + w / 2 + q * (w / 2 + 0.02) * t, y - 0.02 + (d + 0.04) * v, h + 0.18 * (1 - t) + 0.004], v = [...at(0, 0), ...at(0, 1)];
      for (let k = 0; k <= 16; k++) v.push(...at(k & 1 ? 0.9 : 0.82, 1 - k / 16));
      p.poly(v, p.col(p.shadeOf(s) > 0.84 ? '#fafcff' : '#e4ecf6')); p.line(...at(0, 0), ...at(0, 1), p.col('#ffffff'), Math.max(1.2, p.B * 0.018));
    }
    stack2();
  });
  m.mark(x, y, w, d, h + 0.13);
}

// A tall trolley of the sort growers use, its shelves full of crates or young plants.
function trolley(m: DistrictModel, x: number, y: number, fruit: string | null, st: Stage): void {
  const w = 0.17, d = 0.1, H = 0.25;
  m.add(x, y, 0, x + w, y + d, H + 0.01, (p) => {
    const lw = Math.max(0.8, p.B * 0.009), pink = pinkness(p, st) > 0.6 ? 0.3 : 0, post = p.col('#c3cacd'), legs = [[0.006, 0.006], [w - 0.006, 0.006], [0.006, d - 0.006], [w - 0.006, d - 0.006]].map(([a, b]) => [x + a, y + b] as const).sort((a, b) => near(p, a[0], a[1]) - near(p, b[0], b[1]));
    for (const [a, b] of legs.slice(0, 3)) p.line(a, b, 0.014, a, b, H, post, lw);
    for (let k = 0; k < 3; k++) {
      const z = 0.03 + k * 0.075; p.box(x, y, z, w, d, 0.01, '#dde2e3');
      if (fruit) p.box(x + 0.012, y + 0.01, z + 0.01, w - 0.024, d - 0.02, 0.026, '#3f86c4', { top: '#2b5f8f' });
      const at: number[] = [], hi: number[] = [];
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const a = x + w * (0.13 + 0.148 * i), b = y + d * (0.22 + 0.28 * j), zz = z + (fruit ? 0.042 : 0.026); at.push(p.X(a, b), p.Y(a, b, zz)); hi.push(p.X(a, b) - 0.004 * p.B, p.Y(a, b, zz) - 0.005 * p.B); }
      specks(p, at, fruit ? 0.0165 : 0.02, shine(p, fruit ?? '#4fa848', 1, pink)); specks(p, hi, fruit ? 0.0055 : 0.011, shine(p, fruit ? '#ffb3a0' : '#a4e06a', 1, pink));
    }
    p.line(legs[3][0], legs[3][1], 0.014, legs[3][0], legs[3][1], H, post, lw);
    specks(p, legs.flatMap(([a, b]) => [p.X(a, b), p.Y(a, b, 0.012)]), 0.011, p.col('#2e3238'));
  });
  m.shade(x, y, w, d, H);
}

// A timber bed of herbs, bare in autumn and under snow in winter.
function herbBed(m: DistrictModel, x: number, y: number, w: number, d: number, st: Stage, seed: number): void {
  m.add(x, y, 0, x + w, y + d, 0.1, (p) => {
    p.box(x, y, 0, w, d, 0.05, '#a87d52', { top: st.event ? '#fbfdff' : '#5d4632' });
    if (st.closed) return;
    const n = Math.round(w / 0.06), hue: Hues = st.event ? ['#ffffff', '#eef4fa', '#c9d6e4'] : seed % 2 ? ['#c9b6f2', '#8f7fc9', '#5f6f8f'] : ['#b4e07c', '#6cb556', '#3f8443'];
    for (let k = 0; k < n; k++) { const a = x + (p.visible('e') ? k + 0.5 : n - k - 0.5) * w / n; ball(p, p.X(a, y + d / 2), p.Y(a, y + d / 2, 0.06), 0.034 * p.S, hue); }
  });
}

// A snowman by the glass. When there's a beach inside, he has dressed for it.
function snowman(m: DistrictModel, x: number, y: number, beach: boolean): void {
  m.add(x - 0.055, y - 0.055, 0, x + 0.055, y + 0.055, 0.31, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0), R = 0.062 * p.S, k = staffLit(p) ? 0.4 : 0, snow: Hues = staffLit(p) ? ['#ffd0f2', '#f3b6e4', '#a35f9f'] : ['#ffffff', '#f4f8fc', '#c3d0de'], dark = shine(p, '#23282c');
    ball(p, X, Y - R * 0.72, R, snow, k); ball(p, X, Y - R * 2.05, R * 0.72, snow, k);
    g.strokeStyle = p.col('#7a5638'); g.lineWidth = Math.max(0.8, R * 0.1); g.beginPath(); g.moveTo(X - R * 0.7, Y - R * 1.3); g.lineTo(X - R * 1.4, Y - R * 1.95); g.moveTo(X + R * 0.7, Y - R * 1.3); g.lineTo(X + R * 1.4, Y - R * 1.8); g.stroke();
    g.fillStyle = shine(p, beach ? '#f2c230' : '#d8443a', 1, k); g.fillRect(X - R * 0.62, Y - R * 1.6, R * 1.24, R * 0.26); g.fillRect(X + R * 0.2, Y - R * 1.5, R * 0.26, R * 0.66);
    g.fillStyle = shine(p, '#ff8a2f', 1, k); g.beginPath(); g.moveTo(X, Y - R * 2.12); g.lineTo(X - R * 0.62, Y - R * 1.94); g.lineTo(X, Y - R * 1.92); g.closePath(); g.fill();
    if (beach) { g.fillStyle = dark; g.beginPath(); g.ellipse(X - R * 0.3, Y - R * 2.24, R * 0.26, R * 0.19, 0, 0, TAU); g.ellipse(X + R * 0.26, Y - R * 2.24, R * 0.26, R * 0.19, 0, 0, TAU); g.fill(); g.fillRect(X - R * 0.5, Y - R * 2.3, R, R * 0.09); g.fillStyle = shine(p, '#f0d27a', 1, k); g.beginPath(); g.ellipse(X, Y - R * 2.6, R * 1.05, R * 0.26, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(X, Y - R * 2.66, R * 0.52, R * 0.5, 0, Math.PI, TAU); g.fill(); }
    else { specks(p, [X - R * 0.28, Y - R * 2.24, X + R * 0.2, Y - R * 2.24], 0.0075, dark); g.fillStyle = dark; g.fillRect(X - R * 0.72, Y - R * 2.62, R * 1.44, R * 0.13); g.fillRect(X - R * 0.45, Y - R * 3.3, R * 0.9, R * 0.72); }
  });
}

// The coats and boots they came in, left outside on a rail.
function coatRail(m: DistrictModel, x: number, y: number, n: number): void {
  const w = n * 0.062 + 0.03;
  m.add(x, y - 0.02, 0, x + w, y + 0.03, 0.25, (p) => {
    const lw = Math.max(0.9, p.B * 0.01), k = staffLit(p) ? 0.35 : 0, steel = p.col('#aab2b6');
    for (const u of [x + 0.008, x + w - 0.008]) p.line(u, y, 0, u, y, 0.24, steel, lw); p.line(x + 0.008, y, 0.24, x + w - 0.008, y, 0.24, steel, lw);
    for (let j = 0; j < n; j++) {
      const u = x + 0.046 + j * 0.062, hex = ['#e2483f', '#2f6fc0', '#f2b52e', '#2f8f6a', '#7a4fc0', '#ef7f2f'][j % 6], g = ctx(p), X = p.X(u, y), Y = p.Y(u, y, 0.232), H = 0.12 * p.zk, W = 0.026 * p.B;
      g.fillStyle = shine(p, hex, 1, k); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + W, Y + H * 0.2); g.lineTo(X + W * 1.1, Y + H); g.lineTo(X - W * 1.1, Y + H); g.lineTo(X - W, Y + H * 0.2); g.closePath(); g.fill();
      g.fillStyle = shine(p, '#f3ead6', 1, k); g.fillRect(X - W * 0.6, Y + H * 0.02, W * 1.2, H * 0.17); g.fillStyle = shine(p, hex, 0.7, k); g.fillRect(X - W * 0.08, Y + H * 0.2, W * 0.16, H * 0.8);
      for (const q of [-0.008, 0.012]) { const bx = p.X(u + q, y + 0.018), by = p.Y(u + q, y + 0.018, 0); g.fillStyle = shine(p, ['#3b3f45', '#7a4a2f', '#2f4f6f'][j % 3], 1, k); g.fillRect(bx - 0.006 * p.B, by - 0.032 * p.B, 0.0105 * p.B, 0.03 * p.B); g.fillRect(bx - 0.011 * p.B, by - 0.009 * p.B, 0.0155 * p.B, 0.009 * p.B); }
    }
  });
}

// Three pitched glasshouses side by side, their gables in a row, opening off the potting shed.
const HOUSES = { x0: 0.47, x1: 1.92, y: [0.1, 0.53, 0.96], w: 0.43, h: 0.26, rh: 0.17 } as const;
function glasshouse(m: DistrictModel, k: number, st: Stage, now: Showing): void {
  const { x0, x1, w, h, rh } = HOUSES, y0 = HOUSES.y[k], y1 = y0 + w, cy = (y0 + y1) / 2, base = 0.035, list: Pane[] = [], mid: Spot = [(x0 + x1) / 2, cy, 0.15];
  const beach = k === 2 && st.event && now.scene === 1;
  if (k === 2) { panes(list, [x0, y1, base], [x1, y1, base], [x1, y1, 0.2], [x0, y1, 0.2], 7, 1, mid); panes(list, [x0, y1, 0.2], [x1, y1, 0.2], [x1, y1, h], [x0, y1, h], 7, 1, mid); }
  if (k === 0) { panes(list, [x0, y0, base], [x1, y0, base], [x1, y0, 0.2], [x0, y0, 0.2], 7, 1, mid); panes(list, [x0, y0, 0.2], [x1, y0, 0.2], [x1, y0, h], [x0, y0, h], 7, 1, mid); }
  panes(list, [x0, y0, h], [x1, y0, h], [x1, cy, h + rh], [x0, cy, h + rh], 7, 2, mid); panes(list, [x0, y1, h], [x1, y1, h], [x1, cy, h + rh], [x0, cy, h + rh], 7, 2, mid);
  for (const x of [x0, x1]) { panes(list, [x, y0, base], [x, y1, base], [x, y1, 0.2], [x, y0, 0.2], 4, 1, mid); panes(list, [x, y0, 0.2], [x, y1, 0.2], [x, y1, h], [x, y0, h], 4, 1, mid); panes(list, [x, y0, h], [x, cy, h], [x, cy, h + rh], [x, y0 + 0.0001, h], 2, 1, mid); panes(list, [x, cy, h], [x, y1, h], [x, y1 - 0.0001, h], [x, cy, h + rh], 2, 1, mid); }
  m.add(x0, y0, 0, x1, y1, h + rh, (p) => {
    const pink = pinkness(p, st), full = st.busy, top = full ? 0.3 : 0.2, g = ctx(p);
    p.flat(x0, y0, 0.006, x1 - x0, w, under(p, st.closed ? '#a89f8d' : '#c9bfa6', pink)); p.flat(x0 + 0.02, cy - 0.035, 0.007, x1 - x0 - 0.04, 0.07, under(p, beach ? '#f4e2b4' : '#e4dcc8', pink));
    if (beach) p.flat(x0 + 0.015, y0 + 0.015, 0.0075, x1 - x0 - 0.03, w - 0.03, under(p, SAND, pink * 0.6));
    glaze(p, list, false, st, pink);
    const bits: (readonly [number, number, () => void])[] = [], row = (y: number, a: number, b: number, z1: number, red: number): void => { const c = Math.round((b - a) / 0.062); for (let j = 0; j <= c; j++) { const x = a + (b - a) * j / c; bits.push([x, y, () => clump(p, x, y, 0.03, z1, pink, red, j * 13 + k * 97 + Math.round(y * 50))]); } };
    if (st.closed) for (const y of [y0 + 0.05, y0 + 0.25]) bits.push([mid[0], y + 0.06, () => salad(p, x0 + 0.06, y, x1 - x0 - 0.12, 0.13, st, pink, 3)]);
    else if (beach) {
      [[0.63, 1.3], [0.9, 1.3], [1.49, 1.3], [1.76, 1.3], [0.72, 1.1], [0.99, 1.1], [1.44, 1.1], [1.7, 1.1]].forEach(([x, y], j) => bits.push([x, y, () => sunbather(p, x, y, j % 4 > 1 ? -1 : 1, 0, j * 2 + 1, pink, j === 1 ? Math.max(0, Math.sin(now.turn * TAU)) : 0)]));
      bits.push([1.2, 1.24, () => kiddiePool(p, 1.2, 1.24, 0.12, pink, now.turn)], [1.36, 1.35, () => { const X = p.X(1.36, 1.35), Y = p.Y(1.36, 1.35, 0.03), R = 0.034 * p.S; ['#ffffff', '#ff5a5a', '#ffffff', '#3f8fe0', '#ffffff', '#ffd23f'].forEach((hex, j) => { g.fillStyle = under(p, hex, pink * 0.45); g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, R, j / 6 * TAU, (j + 1) / 6 * TAU); g.fill(); }); }]);
      for (const [x, y] of [[0.53, y0 + 0.07], [1.86, y0 + 0.07], [1.22, y0 + 0.06]]) bits.push([x, y, () => potPalm(p, x, y, 0.004, 0.26, pink, 5)]);
    } else {
      row(y0 + 0.09, x0 + 0.08, x1 - 0.08, top, full ? 0.6 : 0.12);
      if (k === 2) bits.push([mid[0], y1 - 0.09, () => salad(p, x0 + 0.06, y1 - 0.155, x1 - x0 - 0.12, 0.125, st, pink, 3)]); else row(y1 - 0.09, x0 + 0.08, x1 - 0.08, top, full ? 0.6 : 0.12);
      const wx = 0.9 + k * 0.3 + 0.03 * sway(now.turn, k); if (!p.night) bits.push([wx, cy, () => worker(p, wx, cy, 0, 11 + k * 6, { shirt: '#f4f1ea', apron: '#4f9c45', brim: k === 1 ? '#e8cf8a' : undefined })]);
    }
    inOrder(p, bits);
    // The grow lights, long tubes under the ridge.
    if (pink) for (const y of [cy - 0.1, cy + 0.1]) { p.line(x0 + 0.05, y, h + 0.02, x1 - 0.05, y, h + 0.02, `rgba(255,110,225,${pink > 0.6 ? 0.5 : 0.25})`, Math.max(2, p.B * 0.034)); p.line(x0 + 0.05, y, h + 0.02, x1 - 0.05, y, h + 0.02, pink > 0.6 ? '#ffe3fb' : 'rgba(255,214,248,0.85)', Math.max(0.9, p.B * 0.011)); }
    p.flat(x0, k === 2 ? y1 - 0.012 : y0, 0.034, x1 - x0, 0.012, p.col('#d8d2c4'));
    glaze(p, list, true, st, pink, beach ? 0.45 : 1);
    if (st.event) for (const y of [y0, y1]) p.line(x0, y, h + 0.006, x1, y, h + 0.006, pink > 0.6 ? 'rgba(255,190,240,0.95)' : p.col('#ffffff'), Math.max(1, p.B * 0.011));
    p.line(x0, cy, h + rh, x1, cy, h + rh, pink > 0.6 ? '#ffd9f7' : p.col('#fbfdfb'), Math.max(1.2, p.B * 0.013));
  });
}

// A palm in a pot: a leaning trunk and a crown of fronds that arch over.
function potPalm(p: Painter, x: number, y: number, z0: number, h: number, pink: number, seed: number, pot = true): void {
  const g = ctx(p), X = p.X(x, y), Y0 = p.Y(x, y, z0), Yt = p.Y(x, y, z0 + h), R = h * 0.52 * p.S, n = 9;
  if (pot) { g.fillStyle = under(p, '#c8683f', pink); g.beginPath(); g.moveTo(X - 0.024 * p.S, Y0 - 0.034 * p.zk); g.lineTo(X + 0.024 * p.S, Y0 - 0.034 * p.zk); g.lineTo(X + 0.017 * p.S, Y0); g.lineTo(X - 0.017 * p.S, Y0); g.closePath(); g.fill(); }
  g.strokeStyle = under(p, '#9a7446', pink); g.lineWidth = Math.max(1, h * 0.055 * p.B); g.lineCap = 'round'; g.beginPath(); g.moveTo(X, Y0 - (pot ? 0.034 * p.zk : 0)); g.quadraticCurveTo(X + R * 0.1, (Y0 + Yt) / 2, X, Yt); g.stroke(); g.lineCap = 'butt';
  for (let k = 0; k < n; k++) {
    const a = (k * 2 % n) / n * TAU + hash01(k, 1, seed) * 0.4, len = R * (0.85 + 0.3 * hash01(k, 2, seed)), ex = X + Math.cos(a) * len, ey = Yt + Math.sin(a) * len * 0.42 + len * 0.34, mx = X + Math.cos(a) * len * 0.55, my = Yt + Math.sin(a) * len * 0.2 - len * 0.42, w = len * 0.17;
    g.fillStyle = under(p, Math.sin(a) > 0.1 ? '#6cc25a' : Math.cos(a) < 0 ? '#58b04e' : '#3f8f45', pink);
    g.beginPath(); g.moveTo(X, Yt); g.quadraticCurveTo(mx, my - w, ex, ey); g.quadraticCurveTo(mx, my + w, X, Yt); g.fill();
  }
}

// ---- The conservatory: a white Victorian palm house, a dome between two round-ended wings.

const PALACE = { cx: 1.16, cy: 0.72, R: 0.33, wing: 0.24, reach: 0.46 } as const;
const DOME = [0.33, 0.045, 0.33, 0.26, 0.324, 0.35, 0.3, 0.435, 0.255, 0.51, 0.19, 0.57, 0.11, 0.605] as const;
const VAULT = [0.24, 0.045, 0.24, 0.2, 0.231, 0.265, 0.2, 0.325, 0.145, 0.37, 0.075, 0.394, 0, 0.4] as const;

// Glass turned about an upright axis through (x, y), profile [r, z, ...], from one angle to another.
function turned(out: Pane[], x: number, y: number, prof: readonly number[], n: number, from = 0, to = TAU): void {
  const at = (r: number, z: number, s: number): Spot => [x + Math.cos(from + (to - from) * s / n) * r, y + Math.sin(from + (to - from) * s / n) * r, z];
  for (let k = 0; k + 3 < prof.length; k += 2) for (let s = 0; s < n; s++) panes(out, at(prof[k], prof[k + 1], s), at(prof[k], prof[k + 1], s + 1), at(prof[k + 2], prof[k + 3], s + 1), at(prof[k + 2], prof[k + 3], s), 1, 1, [x, y, (prof[k + 1] + prof[k + 3]) / 2 - 0.12]);
}

function conservatory(m: DistrictModel, st: Stage, now: Showing): void {
  const { cx, cy, R, wing, reach } = PALACE, { turn } = now, beach = st.event && now.scene === 1, dome: Pane[] = [], lantern: Pane[] = [], sides: { x: number; list: Pane[]; s: 1 | -1 }[] = [];
  turned(dome, cx, cy, DOME, 16); turned(lantern, cx, cy, [0.1, 0.61, 0.1, 0.67], 8);
  for (const s of [-1, 1] as const) {
    const list: Pane[] = [], ax = cx + s * reach, bx = cx + s * R * 0.72;
    turned(list, ax, cy, VAULT, 6, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5);
    for (const q of [-1, 1]) for (let k = 0; k + 3 < VAULT.length; k += 2) panes(list, [ax, cy + q * VAULT[k], VAULT[k + 1]], [bx, cy + q * VAULT[k], VAULT[k + 1]], [bx, cy + q * VAULT[k + 2], VAULT[k + 3]], [ax, cy + q * VAULT[k + 2], VAULT[k + 3]], 2, 1, [ax, cy, (VAULT[k + 1] + VAULT[k + 3]) / 2 - 0.12]);
    sides.push({ x: cx + s * 0.5, list, s });
  }
  m.add(cx - reach - wing, cy - R, 0, cx + reach + wing, cy + R, 0.88, (p) => {
    const g = ctx(p), pink = pinkness(p, st), full = st.busy, warm = pink > 0.6, white = (f: number): string => (warm ? rgbCss([255 * f, 214 * f, 246 * f]) : p.col('#fdfefb', f)), stone = warm ? '#e7a6d8' : p.col('#e6dfcf');
    // The floor, and the low stone wall the glass stands on.
    const foot = (z: number, grow: number, fill: string): void => {
      g.fillStyle = fill; for (const s of [-1, 1]) { p.disc(cx + s * reach, cy, z, wing + grow, fill); p.flat(Math.min(cx, cx + s * reach), cy - wing - grow, z, reach, 2 * (wing + grow), fill); } p.disc(cx, cy, z, R + grow, fill);
    };
    for (let k = 0; k <= 6; k++) foot(0.007 * k, 0.012, k < 6 ? (warm ? '#b9659f' : p.col('#b9b09d')) : stone);
    foot(0.0425, -0.008, under(p, beach ? SAND : st.closed ? '#a89f8d' : '#cdbf9f', pink * (beach ? 0.6 : 1)));
    if (!beach) { p.disc(cx, cy, 0.043, 0.13, under(p, '#e9e0c9', pink)); p.flat(cx - 0.62, cy - 0.032, 0.043, 1.24, 0.064, under(p, '#e9e0c9', pink)); }
    for (const w of sides) glaze(p, w.list, false, st, pink); glaze(p, dome, false, st, pink);
    const bits: (readonly [number, number, () => void])[] = [], z = 0.043, clumps = (x: number, y: number, top: number, red: number): void => { bits.push([x, y, () => clump(p, x, y, z + 0.02, top, pink, red, Math.round(x * 90 + y * 31))]); };
    if (st.closed) for (const s of [-1, 1]) bits.push([cx + s * 0.42, cy - 0.1, () => salad(p, cx + s * 0.42 - 0.12, cy - 0.17, 0.24, 0.1, st, pink, 3)], [cx + s * 0.42, cy + 0.1, () => salad(p, cx + s * 0.42 - 0.12, cy + 0.08, 0.24, 0.1, st, pink, 3)]);
    else {
      if (!beach) for (const s of [-1, 1]) for (let j = 0; j < 6; j++) for (const q of [-1, 1]) clumps(cx + s * (0.36 + j * 0.052), cy + q * (0.17 - (j > 3 ? (j - 3) * 0.028 : 0)), full ? 0.31 : 0.2, full ? 0.65 : 0.1);
      for (const [dx, dy, h, k] of beach ? [[-0.09, -0.13, 0.27, 3], [0.09, -0.12, 0.33, 8], [-0.58, -0.02, 0.17, 5], [0.58, -0.02, 0.17, 9]] : [[-0.11, -0.05, 0.29, 3], [0.1, -0.08, 0.36, 8], [0.0, -0.16, 0.24, 5], [0.13, 0.09, 0.2, 7]]) bits.push([cx + dx, cy + dy, () => potPalm(p, cx + dx, cy + dy, z, h, pink, k, h < 0.25)]);
      if (!beach) for (let j = 0; j < 11; j++) { const a = 0.45 + j * 0.52, q = 0.24; bits.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q, () => { bush(p, p.X(cx + Math.cos(a) * q, cy + Math.sin(a) * q), p.Y(cx + Math.cos(a) * q, cy + Math.sin(a) * q, z + 0.045), 0.05 * p.S, underHues(p, j % 3 ? ['#a6e070', '#57a94a', '#2f7a3e'] : ['#c9f08a', '#7fc455', '#46873d'], pink)); if (j % 2 === 0) specks(p, [p.X(cx + Math.cos(a) * q, cy + Math.sin(a) * q), p.Y(cx + Math.cos(a) * q, cy + Math.sin(a) * q, z + 0.075)], 0.016, under(p, ['#f06aa8', '#ffd23f', '#ff8a4f'][j % 3], pink * 0.6)); }]); }
      else {
        for (const [dx, dy, d, k] of [[-0.19, 0.14, 1, 1], [0.2, 0.14, -1, 3], [-0.19, 0.0, 1, 5], [0.2, 0.0, -1, 7], [-0.49, 0.13, 1, 9], [0.49, 0.13, -1, 11], [-0.49, -0.02, 1, 13], [0.49, -0.02, -1, 15]]) bits.push([cx + dx, cy + dy, () => sunbather(p, cx + dx, cy + dy, d, 0, k, pink, k === 3 ? Math.max(0, Math.sin(turn * TAU)) : 0)]);
        bits.push([cx, cy + 0.17, () => kiddiePool(p, cx, cy + 0.17, 0.1, pink, turn)]);
      }
      if (!p.night && !beach) bits.push([cx - 0.02, cy + 0.06, () => worker(p, cx - 0.02, cy + 0.06, z, 14, { shirt: '#f4f1ea', apron: '#4f9c45', brim: '#e8cf8a' })]);
    }
    inOrder(p, bits);
    if (pink) for (const w of [0.03, 0.01]) { g.strokeStyle = w > 0.02 ? `rgba(255,110,225,${warm ? 0.55 : 0.25})` : warm ? '#ffe3fb' : 'rgba(255,214,248,0.85)'; g.lineWidth = Math.max(0.9, p.B * w); g.beginPath(); g.ellipse(p.X(cx, cy), p.Y(cx, cy, 0.42), 0.2 * p.S, 0.1 * p.S, 0, 0, TAU); g.stroke(); for (const s of [-1, 1]) p.line(cx + s * 0.3, cy, 0.33, cx + s * 0.6, cy, 0.33, g.strokeStyle as string, g.lineWidth); }
    // The glass nearest the camera, the far wing first, with its cornices.
    const cornice = (x: number, r: number, zc: number, from: number, to: number, w: number): void => { const v: number[] = []; for (let k = 0; k <= 24; k++) { const a = from + (to - from) * k / 24; if (near(p, Math.cos(a), Math.sin(a)) - near(p, 0, 0) > -0.05) v.push(x + Math.cos(a) * r, cy + Math.sin(a) * r, zc); else if (v.length) break; } if (v.length > 3) p.strokePoly(v, white(1), Math.max(1, p.B * w), false); };
    const thin = beach ? 0.5 : 1, order = sides.slice().sort((a, b) => near(p, a.x, cy) - near(p, b.x, cy)), wingFront = (w: (typeof sides)[number]): void => {
      glaze(p, w.list, true, st, pink, thin);
      const ax = cx + w.s * reach, q = p.visible('s') ? 1 : -1; p.line(ax, cy + q * wing, 0.2, cx + w.s * R * 0.72, cy + q * wing, 0.2, white(1), Math.max(1, p.B * 0.014)); cornice(ax, wing, 0.2, w.s > 0 ? -Math.PI / 2 : Math.PI / 2, w.s > 0 ? Math.PI / 2 : Math.PI * 1.5, 0.014);
      p.line(ax, cy, 0.402, cx + w.s * 0.24, cy, 0.402, white(1), Math.max(1.4, p.B * 0.018));
    };
    wingFront(order[0]);
    glaze(p, dome, true, st, pink, thin); for (const [r, zc, w] of [[R, 0.26, 0.02], [R, 0.052, 0.012]]) for (let a0 = 0; a0 < 2; a0++) cornice(cx, r, zc, a0 * Math.PI, (a0 + 1) * Math.PI, w);
    const hoop = (zc: number, r: number): void => { g.strokeStyle = white(1); g.lineWidth = Math.max(1.2, p.B * 0.02); g.beginPath(); g.ellipse(p.X(cx, cy), p.Y(cx, cy, zc), r * p.S, r * p.S / 2, 0, 0, TAU); g.stroke(); };
    hoop(0.605, 0.11); glaze(p, lantern, true, st, pink); hoop(0.674, 0.108);
    const X = p.X(cx, cy), Yb = p.Y(cx, cy, 0.68), Yt = p.Y(cx, cy, 0.76), W = 0.108 * p.S; g.beginPath(); g.moveTo(X - W, Yb); g.quadraticCurveTo(X - W * 0.45, Yb - (Yb - Yt) * 0.55, X, Yt); g.quadraticCurveTo(X + W * 0.45, Yb - (Yb - Yt) * 0.55, X + W, Yb); g.ellipse(X, Yb, W, W / 2, 0, 0, Math.PI); g.closePath(); g.fillStyle = st.event ? p.col('#fbfdff') : p.col('#7fa39a'); g.fill();
    p.line(cx, cy, 0.75, cx, cy, 0.86, white(0.96), Math.max(1.2, p.B * 0.014)); p.disc(cx, cy, 0.79, 0.016, white(1)); p.disc(cx, cy, 0.865, 0.012, p.col('#e6b64a'));
    wingFront(order[1]);
    if (warm) { glowAt(p, cx, cy, 0.3, 0.75, '#ff4fd0', 0.26); glowAt(p, cx, cy, 0.64, 0.3, '#ffa6ea', 0.35); }
  });
  m.mark(cx - R * 0.85, cy - R * 0.85, R * 1.7, R * 1.7, 0.56); m.mark(cx - reach - wing, cy - wing * 0.9, 2 * (reach + wing), wing * 1.8, 0.34);
  // A little glazed porch on the garden side.
  const px = cx - 0.075, py = cy + R;
  m.add(px - 0.012, py, 0, px + 0.162, py + 0.115, 0.33, (p) => {
    const warm = pinkness(p, st) > 0.6;
    p.box(px, py, 0, 0.15, 0.1, 0.2, warm ? '#ff9be0' : '#fbfdf9', { glow: warm, faces: { s: (q: Painter, s: Side) => {
      const pl = py + 0.1, f = q.shadeOf(s), bar = warm ? '#ffe3f8' : q.col('#ffffff', f); for (const u of [px + 0.02, px + 0.078]) { q.wall(s, pl, u, u + 0.052, 0.012, 0.165, st.closed ? q.col('#41606f', f) : warm ? '#ff62cf' : q.col('#a9d6cf', f)); q.line(u + 0.026, pl, 0.012, u + 0.026, pl, 0.165, bar, Math.max(0.6, q.B * 0.006)); q.wall(s, pl, u, u + 0.052, 0.055, 0.062, bar); }
    } } });
    p.hipRoof(px, py - 0.02, 0.2, 0.15, 0.12, 0.09, st.event && !warm ? '#f6f9fc' : warm ? '#ff8edb' : '#b9dcd6', 0.012, warm);
  });
}

// The new wing: a steel box of shelves, three deep in salad, each with its own strip of light.
function growBox(m: DistrictModel, x: number, y: number, w: number, d: number, st: Stage): void {
  const h = 0.32;
  m.box(x, y, 0, w, d, h, '#39434b', { top: st.event ? '#f6f9fc' : '#e6e9e8', faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, x, y, w, d), pink = pinkness(p, st), warm = pink > 0.6, f = p.shadeOf(s), n = Math.max(2, Math.round((hi - lo) / 0.16)), on = (u: number, z: number): [number, number, number] => [...onWall(s, pl, u), z];
    p.wall(s, pl, lo + 0.012, hi - 0.012, 0.03, h - 0.03, st.closed ? p.col('#2b3d49', f * 1.2) : warm ? p.lit('#d92fae', f + 0.1) : p.col('#8fb3b0', f));
    for (let r = 0; r < 3; r++) {
      const z = 0.052 + r * 0.08, dots: number[] = [], hi2: number[] = [];
      p.wall(s, pl, lo + 0.012, hi - 0.012, z - 0.01, z, st.closed ? p.col('#6f7d85', f) : warm ? '#7a2a6a' : p.col('#eef3f1', f));
      if (st.closed) continue;
      for (let u = lo + 0.035; u < hi - 0.02; u += 0.038) { dots.push(p.X(...onWall(s, pl, u)), p.Y(...onWall(s, pl, u), z + 0.014)); hi2.push(p.X(...onWall(s, pl, u)) - 0.004 * p.B, p.Y(...onWall(s, pl, u), z + 0.02)); }
      specks(p, dots, 0.021, under(p, r === 1 ? '#8f4a70' : '#4fa848', pink), 0.85); specks(p, hi2, 0.011, under(p, r === 1 ? '#c47aa0' : '#a4e06a', pink), 0.8);
      const tube = (hex: string, w: number): void => p.line(...on(lo + 0.014, z + 0.058), ...on(hi - 0.014, z + 0.058), hex, Math.max(w > 0.02 ? 1.6 : 0.8, p.B * w));
      if (p.night && !warm) { tube(p.col('#e6dfe6', f), 0.009); continue; }
      tube(warm ? 'rgba(255,120,228,0.55)' : 'rgba(255,120,220,0.4)', 0.024); tube(warm ? '#ffe6fb' : '#ffc4f0', 0.009);
    }
    for (let k = 0; k <= n; k++) { const u = lo + (hi - lo) * k / n; p.line(...on(u, 0), ...on(u, h), p.col('#2b333a', f + 0.2), Math.max(0.9, p.B * 0.011)); }
  }) });
  m.mark(x, y, w, d, h);
  m.add(x + 0.04, y + 0.06, h, x + w - 0.04, y + d - 0.06, h + 0.06, (p) => {
    // Panels on the flat roof, under snow in winter.
    for (let k = 0; k < Math.round((d - 0.12) / 0.17); k++) { const b = y + 0.07 + (p.visible('s') ? k : Math.round((d - 0.12) / 0.17) - 1 - k) * 0.17; p.poly([x + 0.05, b, h + 0.055, x + w - 0.05, b, h + 0.055, x + w - 0.05, b + 0.13, h + 0.008, x + 0.05, b + 0.13, h + 0.008], p.col(st.event ? '#dfe9f3' : '#27457a', 1.06)); if (!st.event) for (const t of [0.33, 0.67]) p.line(x + 0.05 + (w - 0.1) * t, b, h + 0.056, x + 0.05 + (w - 0.1) * t, b + 0.13, h + 0.009, p.rgba('#8fb0dd', 0.6), Math.max(0.5, p.B * 0.004)); }
  });
}

// A clipped hedge, snow along its top in winter.
function boxHedge(m: DistrictModel, x: number, y: number, w: number, d: number, st: Stage): void {
  m.box(x, y, 0, w, d, 0.06, st.closed ? '#6f8f4f' : '#4c8f44', { top: st.event ? '#fbfdff' : st.closed ? '#86a565' : '#66b057' });
}

function greenhouse(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const snow = st.event, scene = now.scene === 1;
  if (v) {
    const { cx } = PALACE, stone = '#e6dcc2';
    lot(m, snow ? '#eef3f8' : st.closed ? '#a9bd78' : '#8fcf6a', (p) => {
      if (snow) snowed(p, 2, [[0.03, 0.03, 1.94, 1.94]]);
      const walk = p.col(snow ? '#d7dce2' : stone); trail(p, [cx, 1.93, cx, 1.14], 0.15, 0.0055, walk); p.disc(cx, 1.5, 0.0055, 0.17, walk); trail(p, [cx, 1.17, 0.24, 1.42], 0.09, 0.0053, walk);
      spill(p, st, 2, [0.62, 1.05, 0.55, 0.6, cx, 1.2, 0.62, 0.72, 1.66, 1.05, 0.55, 0.62, 1.9, 0.7, 0.45, 0.5, 0.24, 1.42, 0.5, 0.62, 0.5, 0.6, 0.45, 0.5, cx, 0.25, 0.7, 0.5]);
    });
    growBox(m, 0.08, 0.12, 0.3, 1.16, st); conservatory(m, st, now);
    // The garden: four beds inside clipped hedges round a stone urn.
    for (const [x, y] of [[0.62, 1.36], [1.36, 1.36], [0.62, 1.68], [1.36, 1.68]]) {
      const w = 0.34, d = 0.2; boxHedge(m, x, y, w, 0.03, st); boxHedge(m, x, y + d - 0.03, w, 0.03, st); boxHedge(m, x, y + 0.03, 0.03, d - 0.06, st); boxHedge(m, x + w - 0.03, y + 0.03, 0.03, d - 0.06, st);
      if (!snow && !st.closed) flowers(m, x + 0.05, y + 0.05, w - 0.1, d - 0.1, 0.075, 22, Math.round(x * 10 + y * 7), y < 1.5 ? ['#f06aa8', '#ffd8e6', '#ffffff'] : ['#ffd23f', '#fff3c2', '#ff9a4f'], 0.0135);
    }
    m.add(cx - 0.06, 1.44, 0, cx + 0.06, 1.56, 0.24, (p) => {
      p.cylinder(cx, 1.5, 0, 0.02, 0.055, '#e9e2d2'); p.cylinder(cx, 1.5, 0.02, 0.09, 0.02, '#e9e2d2'); const g = ctx(p), X = p.X(cx, 1.5), Y = p.Y(cx, 1.5, 0.14), W = 0.05 * p.S; g.fillStyle = p.col('#ded5c2'); g.beginPath(); g.moveTo(X - W, Y); g.quadraticCurveTo(X - W * 0.8, Y + W * 1.1, X, Y + W * 1.15); g.quadraticCurveTo(X + W * 0.8, Y + W * 1.1, X + W, Y); g.closePath(); g.fill();
      if (snow) { p.disc(cx, 1.5, 0.142, 0.05, p.col('#ffffff')); return; } if (st.closed) { p.disc(cx, 1.5, 0.142, 0.05, p.col('#7a6248')); return; }
      ball(p, X, Y - W * 0.35, W * 0.95, ['#a3dc70', '#5fae4d', '#37803f']); specks(p, [X - W * 0.5, Y - W * 0.5, X + W * 0.4, Y - W * 0.75, X + W * 0.1, Y - W * 0.1, X - W * 0.1, Y - W * 1.05], 0.0135, p.col('#f06aa8'));
    });
    if (snow) { snowman(m, 0.44, 1.68, scene); if (scene) coatRail(m, 0.5, 1.22, 6); return; }
    if (scene) deckChairs(m, 0.92, 1.2);
    if (st.closed) return;
    put(m, 1.28, 1.52, 12); put(m, cx, 1.8, 27, { brim: '#f4e3b0' });
    if (st.busy) { trolley(m, 0.44, 1.36, '#ec3226', st); trolley(m, 0.44, 1.52, '#ec3226', st); put(m, 0.42, 1.68, 23, { apron: '#4f9c45' }); trolley(m, 1.74, 1.22, '#ec3226', st); put(m, cx + 0.04, 1.24, 31, { h: 0.15 }); }
    return;
  }
  lot(m, snow ? '#eef3f8' : '#c9c2ae', (p) => {
    if (snow) snowed(p, 2, [[0.03, 0.03, 1.94, 1.94]]);
    else { p.flat(0.05, 1.42, 0.0035, 1.9, 0.52, p.col('#9acb6e')); p.flat(0.05, 1.4, 0.004, 1.9, 0.17, p.col('#ddd3ba')); }
    trail(p, [0.27, 1.96, 0.27, 1.48], 0.15, 0.0055, p.col(snow ? '#d7dce2' : '#ddd3ba'));
    spill(p, st, 2, [0.75, 1.5, 0.62, 0.62, 1.2, 1.5, 0.66, 0.66, 1.65, 1.5, 0.6, 0.62, 1.95, 0.75, 0.55, 0.6, 1.95, 0.3, 0.5, 0.5, 1.2, 0.05, 0.6, 0.5]);
  });
  pottingShed(m, 0.09, 0.14, 0.36, 1.2, st);
  for (let k = 0; k < 3; k++) glasshouse(m, k, st, now);
  m.mark(HOUSES.x0, 0.1, HOUSES.x1 - HOUSES.x0, 1.29, 0.4);
  // The yard.
  herbBed(m, 0.92, 1.76, 0.42, 0.12, st, 2); herbBed(m, 1.44, 1.76, 0.42, 0.12, st, 3);
  if (snow) { snowman(m, 0.7, 1.72, now.scene === 1); if (now.scene === 1) coatRail(m, 0.56, 1.49, 6); return; }
  if (now.scene === 1) deckChairs(m, 0.5, 1.45);
  if (st.closed) return;
  trolley(m, 1.42, 1.47, st.busy ? '#ec3226' : null, st);
  put(m, 0.42, 1.62, 12, { apron: '#4f9c45' });
  if (st.busy) { trolley(m, 1.14, 1.47, '#ec3226', st); trolley(m, 1.68, 1.47, '#ec3226', st); put(m, 1.36, 1.6, 23, { shirt: '#3f7fd6' }); put(m, 1.06, 1.61, 38, { brim: '#e8cf8a', reach: [1.14, 1.55, 0.13] }); stack(m, 0.62, 1.56, 3, 2, '#ec3226'); }
}

// Folded loungers and a rolled towel by the door. Somebody is planning ahead.
function deckChairs(m: DistrictModel, x: number, y: number): void {
  m.add(x, y - 0.03, 0, x + 0.17, y + 0.05, 0.22, (p) => {
    for (let k = 0; k < 3; k++) { const a = x + 0.01 + k * 0.03; p.poly([a, y - 0.02, 0.21, a + 0.075, y - 0.02, 0.21, a + 0.075, y + 0.035, 0, a, y + 0.035, 0], p.col('#ffffff', 0.94)); p.poly([a + 0.008, y - 0.019, 0.2, a + 0.067, y - 0.019, 0.2, a + 0.067, y + 0.033, 0.016, a + 0.008, y + 0.033, 0.016], p.col(['#2f7fd6', '#f2c230', '#e2483f'][k])); }
    const X = p.X(x + 0.14, y + 0.02), Y = p.Y(x + 0.14, y + 0.02, 0.02); specks(p, [X, Y], 0.024, p.col('#1fa38a')); specks(p, [X, Y], 0.012, p.col('#ffffff'));
  });
}

export const GREENHOUSE = defineDistrict({
  key: 'greenhouse', name: 'Greenhouse', family: 'farms', size: 2, height: 0.9, variants: 2, frames: 4, beat: 0.5, scenes: 2,
  stages: ['Green under sparkling glass', 'Full crop: red tomatoes to the roof, trolleys out', 'Dark glass, bare benches', 'Winter: snow outside, pink light inside'],
  front: 'The long glass side and the yard face +y.',
  lit: 'staff',
  build: greenhouse,
});
