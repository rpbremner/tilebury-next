/* The Commuter High-Rise (3x3): homes over a glazed hall and a planted plaza, with bikes and no parking.

   Looks: 0, a pale tower whose deep white balconies swell in and out up its height, each one planted.
   1, two slabs in terracotta and glass, one taller, joined halfway up by a garden bridge.
   Open: a few people with bags on the plaza. Busy: a stream of commuters toward the street, people out
   on their balconies. Closed: dark, blinds half down, most of the planting and all the people gone.
   Event (at night): the roof gardens strung with lights, and a party under them.
   Scene 1, with a bus depot, metro or coach station nearby: a fire station's brass pole runs from the
   second-floor door to the plaza, and the commuters slide down it to work, one after another.
   The loop: walkers advance, someone waves, and the pole keeps moving. */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  CLOTHES, allSides, bench, ctx, faceShade, figure, glowAt, lampPost, lines, lot, span, staffLit, stringLights, tree, water,
  type DistrictModel, type FigureOpts, type Painter, type Side,
} from './kit.ts';
import { blink, sway } from './props.ts';

const TAU = Math.PI * 2, GREENS = ['#4f9a45', '#6bb04f', '#3f8a4c', '#8bc25c'], LAMPS = ['#ffd77a', '#ffe7a3', '#ffc65c', '#fff0c2'];

// ---- Shared bits -----------------------------------------------------------------------------------

type XY = readonly [number, number];
// Draws [x, y, draw] things back to front, for a part that holds several.
function inDepth(p: Painter, things: readonly (readonly [number, number, () => void])[]): void {
  const far = (q: readonly [number, number, () => void]) => p.A(q[0], q[1]) + p.Bv(q[0], q[1]);
  [...things].sort((a, b) => far(a) - far(b)).forEach((q) => q[2]());
}

// A person, what they wear to work and what they carry.
const SUITS = ['#26304c', '#3b404b', '#4b3b34', '#29443f'], TIES = ['#e5383b', '#f4c542', '#39a0c9', '#e5383b'];
interface Folk extends FigureOpts { arms?: 'up' | 'wave'; bag?: string; suit?: boolean }
function folk(p: Painter, x: number, y: number, z: number, k: number, o: Folk = {}): void {
  const suit = o.suit ? SUITS[k & 3] : undefined;
  figure(p, x, y, z, k, suit ? { ...o, shirt: suit, legs: suit } : o);
  if (p.B < 36) return;
  const g = ctx(p), H = (o.h ?? 0.2) * p.zk, X = p.X(x, y), w = H * 0.15, hip = p.Y(x, y, z) - H * (o.seat ? 0.12 : 0.42), sh = hip - H * 0.31, neck = hip - H * 0.36;
  if (suit) {
    g.fillStyle = p.col('#ffffff'); g.beginPath(); g.moveTo(X - w * 0.55, neck); g.lineTo(X + w * 0.55, neck); g.lineTo(X, neck + H * 0.21); g.closePath(); g.fill();
    g.fillStyle = p.col(TIES[(k >> 1) & 3]); g.fillRect(X - H * 0.022, neck + H * 0.01, H * 0.045, H * 0.21);
  }
  if (o.arms) {
    const reach = { up: [[1.7, -0.3], [1.7, -0.3]], wave: [[1.25, 0.26], [1.9, -0.32]] }[o.arms];
    g.strokeStyle = p.col(suit ?? o.shirt ?? CLOTHES[hashInt(k, 7, 3) % CLOTHES.length], 0.88); g.lineWidth = Math.max(0.8, H * 0.085); g.lineCap = 'round'; g.beginPath();
    reach.forEach(([a, b], i) => { const d = i ? 1 : -1; g.moveTo(X + d * w, sh); g.lineTo(X + d * w * a, sh + H * b); });
    g.stroke(); g.lineCap = 'butt';
  }
  if (suit && !o.arms) briefcase(p, X + w * 1.45, hip + H * 0.05, H);
  else if (o.bag) { g.fillStyle = p.col(o.bag); g.fillRect(X + w * 0.95, hip - H * 0.06, H * 0.18, H * 0.21); }
}
function briefcase(p: Painter, X: number, Y: number, H: number): void {
  const g = ctx(p); g.strokeStyle = p.col('#5b3a22'); g.lineWidth = Math.max(0.7, H * 0.04); g.strokeRect(X - H * 0.05, Y - H * 0.05, H * 0.1, H * 0.07);
  g.fillStyle = p.col('#a8672f'); g.fillRect(X - H * 0.14, Y, H * 0.28, H * 0.19); g.fillStyle = p.col('#e2b04a'); g.fillRect(X - H * 0.02, Y + H * 0.05, H * 0.045, H * 0.045);
}
function person(m: DistrictModel, x: number, y: number, z: number, k: number, o: Folk = {}): void {
  m.add(x - 0.022, y - 0.022, z, x + 0.022, y + 0.022, z + (o.h ?? 0.2) * (o.arms === 'up' || o.arms === 'wave' ? 1.1 : 1), (p) => folk(p, x, y, z, k, o));
}

// A room's light seen through a pane: on for a seeded share of rooms when people live here.
function room(p: Painter, k: number, share: number, f: number, glass: string): string {
  const h = hash01(k * 13 + 11, 3, p.seed);
  if (p.night) return p.lights && h < share ? LAMPS[hashInt(k, 1, p.seed) & 3] : p.col(glass, 0.5);
  return p.col(glass, f * (0.94 + h * 0.18));
}

// A bike lengthwise along y; from far off, only its wheels and frame.
function bike(p: Painter, x: number, y: number, hex: string): void {
  const at = (u: number, h: number): [number, number, number] => [x, y + u, h], lw = Math.max(0.8, p.B * 0.0085), frame = p.col(hex), black = p.col('#30343a');
  if (p.B < 64) { for (const w of [-0.052, 0.052]) p.line(...at(w, 0), ...at(w, 0.07), black, lw * 2); p.line(...at(-0.05, 0.05), ...at(0.05, 0.08), frame, lw * 2); return; }
  // One path for what's black (wheels, saddle, handlebars) and one for the frame, to keep a full rack quick to paint.
  const g = ctx(p), path = (...q: number[]) => { for (let k = 0; k < q.length; k += 2) { const [a, b, c] = at(q[k], q[k + 1]); if (k) g.lineTo(p.X(a, b), p.Y(a, b, c)); else g.moveTo(p.X(a, b), p.Y(a, b, c)); } }, n = p.B < 150 ? 8 : 14;
  g.strokeStyle = black; g.lineWidth = lw * 1.15; g.beginPath();
  for (const w of [-0.052, 0.052]) path(...Array.from({ length: n + 1 }, (_, k) => [w + Math.cos(k / n * TAU) * 0.034, 0.036 + Math.sin(k / n * TAU) * 0.034]).flat());
  path(-0.04, 0.102, -0.012, 0.102); path(0.014, 0.112, 0.036, 0.106); g.stroke();
  g.strokeStyle = frame; g.lineWidth = lw * 1.3; g.beginPath();
  path(-0.052, 0.036, -0.022, 0.082, 0.03, 0.084, -0.006, 0.036, -0.052, 0.036); path(-0.006, 0.036, -0.026, 0.1); path(0.052, 0.036, 0.028, 0.108); g.stroke();
}
const PAINTS = ['#e5484d', '#2f80b9', '#f4c542', '#3f9b52', '#8c5bb8', '#f28c28', '#36b3b0', '#ff7fa8'];
function bikeRack(m: DistrictModel, x: number, y: number, n: number, seed: number): void {
  if (n) m.add(x - 0.03, y - 0.1, 0, x + n * 0.07, y + 0.1, 0.16, (p) => inDepth(p, Array.from({ length: n }, (_, k) => [x + k * 0.07, y, () => { p.line(x + k * 0.07 + 0.012, y - 0.03, 0, x + k * 0.07 + 0.012, y - 0.03, 0.1, p.col('#aab2b8'), Math.max(0.8, p.B * 0.009)); bike(p, x + k * 0.07, y, PAINTS[(k * 3 + seed) % 8]); }] as const)));
}

// A raised bed with a low wall, planted; trees stand on it as parts of their own.
function bed(m: DistrictModel, x: number, y: number, w: number, d: number, wall: string, trees: readonly (readonly [number, number, number, number])[], flowers: readonly string[], seed: number): void {
  m.add(x, y, 0, x + w, y + d, 0.075, (p) => {
    p.box(x, y, 0, w, d, 0.06, wall, { top: wall }); p.flat(x + 0.02, y + 0.02, 0.061, w - 0.04, d - 0.04, p.col('#69a94f'));
    const n = Math.round(w * d * (p.B < 80 ? 50 : 85));
    for (let k = 0; k < n; k++) { const a = x + 0.045 + hash01(k, 1, seed) * (w - 0.09), b = y + 0.045 + hash01(k, 2, seed) * (d - 0.09); p.disc(a, b, 0.064, 0.022, p.col(GREENS[k & 3])); if (k % 2) p.disc(a, b, 0.068, 0.011, p.col(flowers[k % flowers.length])); }
  });
  for (const [a, b, kind, s] of trees) tree(m, a, b, kind, s, Math.round(a * 37 + b * 11), 0.075);
}

// ---- Commuter High-Rise ---------------------------------------------------------------------------

// The edge of a floor: a rounded square, swelling and shrinking round its circumference.
function petal(cx: number, cy: number, half: number, wave: number, phase: number, n: number): XY[] {
  return Array.from({ length: n }, (_, k) => { const a = k / n * TAU, c = Math.cos(a), s = Math.sin(a), r = half / Math.pow(c ** 4 + s ** 4, 0.25) + wave * (0.5 + 0.5 * Math.sin(3 * a + phase)); return [cx + c * r, cy + s * r] as const; });
}
// The parts of a ring that face the camera, cut every `step` edges (0: not cut), each with its shade.
function arcs(p: Painter, ring: readonly XY[], step: number, draw: (pts: readonly XY[], f: number, k: number) => void): void {
  const n = ring.length, f = ring.map((a, k) => { const b = ring[(k + 1) % n]; return faceShade(p, b[1] - a[1], a[0] - b[0]); }), from = Math.max(0, f.indexOf(null));
  let run: XY[] = [], sum = 0, first = 0;
  const end = () => { if (run.length > 1) draw(run, sum / (run.length - 1), first); run = []; sum = 0; };
  for (let i = 0; i < n; i++) {
    const k = (from + i) % n, s = f[k];
    if (s === null) { end(); continue; }
    if (!run.length || (step && k % step === 0)) { end(); run = [ring[k]]; first = k; }
    run.push(ring[(k + 1) % n]); sum += s;
  }
  end();
}
const ribbon = (p: Painter, pts: readonly XY[], z0: number, z1: number, fill: string) => p.poly([...pts.flatMap(([x, y]) => [x, y, z0]), ...[...pts].reverse().flatMap(([x, y]) => [x, y, z1])], fill);
// A floor plate: its edge, then its top.
function plate(p: Painter, ring: readonly XY[], z0: number, z1: number, edge: string, top: string): void {
  arcs(p, ring, 2, (pts, f) => ribbon(p, pts, z0, z1, p.col(edge, f))); p.poly(ring.flatMap(([x, y]) => [x, y, z1]), p.col(top, 1.04));
}
// What lamps and string lights fall on keeps its daytime color at night.
function lamplit(p: Painter, on: boolean, draw: () => void): void {
  const q = p as { night: boolean }, was = q.night;
  if (on) q.night = false;
  draw(); q.night = was;
}

const BASE = 0.9, RISE = 0.245;

// The second-floor door in its fire-engine red frame.
function poleDoor(p: Painter, x: number, y: number, z: number, live: boolean): void {
  const f = p.shadeOf('s');
  p.wall('s', y, x - 0.1, x + 0.1, z, z + 0.215, p.col('#d8342c', f)); p.wall('s', y + 0.001, x - 0.07, x + 0.07, z, z + 0.185, staffLit(p) && live ? p.lit('#ffe9b0') : p.col('#3a3f48', f));
}

// A pale tower of white plates, each floor's balconies swelling out where the last one's drew in,
// with a small wood growing on them.
function leafyTower(m: DistrictModel, st: Stage, { turn, scene }: Showing): void {
  const cx = 1.3, cy = 1.2, n = 16, top = BASE + n * RISE, live = !st.closed, share = live ? (st.busy ? 0.95 : 0.62) : 0;
  m.mark(cx - 0.6, cy - 0.6, 1.2, 1.2, top);
  m.add(cx - 0.76, cy - 0.76, 0, cx + 0.76, cy + 0.76, top + 0.03, (p) => {
    const on = live && staffLit(p), near = p.B >= 48, N = p.B >= 150 ? 36 : 24, core = petal(cx, cy, 0.46, 0, 0, 24), shown = (a: number) => faceShade(p, Math.cos(a), Math.sin(a)) !== null;
    // The lobby: a glass drum behind white columns.
    const drum = petal(cx, cy, 0.43, 0, 0, 24), columns = Array.from({ length: 12 }, (_, k) => (k + 0.5) / 12 * TAU), post = (a: number) => { const r = 0.6 / Math.pow(Math.cos(a) ** 4 + Math.sin(a) ** 4, 0.25); p.cylinder(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0, BASE - 0.04, 0.022, '#fbf8f0', false); };
    columns.filter((a) => !shown(a)).forEach(post);
    arcs(p, drum, 2, (pts, f, k) => {
      const [a] = pts, mid = pts[pts.length >> 1];
      ribbon(p, pts, 0, BASE - 0.03, on ? p.lit(k % 6 ? '#ffe3a6' : '#ffd07a') : p.col(live ? '#a4d2e0' : '#8b98a0', f)); if (!on && live && !p.night) ribbon(p, pts, 0, 0.22, p.rgba('#33566a', 0.22));
      p.line(a[0], a[1], 0, a[0], a[1], BASE - 0.03, p.col('#f4f1ea', f), Math.max(0.7, p.B * 0.007));
      if (k % 4 === 0 && live && near) lamplit(p, on, () => { p.line(mid[0], mid[1], 0.02, mid[0], mid[1], 0.13, p.col('#7a5a3c', f), Math.max(0.8, p.B * 0.01)); p.blob(mid[0], mid[1], 0.18, 0.055, '#4f9a45'); });
    });
    arcs(p, drum, 0, (pts, f) => { ribbon(p, pts, 0.42, 0.436, p.col('#f4f1ea', f)); });
    // The front door, in a deep bronze frame.
    if (p.visible('s')) { const y = cy + 0.44, f = p.shadeOf('s'); p.wall('s', y, cx - 0.13, cx + 0.13, 0, 0.36, p.col('#8a5d3b', f)); p.wall('s', y + 0.001, cx - 0.1, cx + 0.1, 0, 0.32, on ? p.lit('#fff3cf') : p.col(live ? '#dff0f4' : '#59646c', f)); p.wall('s', y + 0.002, cx - 0.008, cx + 0.008, 0, 0.32, p.col('#8a5d3b', f)); }
    if (on) glowAt(p, cx, cy + 0.2, 0.3, 0.9, '#ffdf9a', 0.24);
    columns.filter(shown).forEach(post);
    const EDGE = on ? '#fff0d6' : '#fffdf6', DECK = on ? '#ffd9a0' : '#efe9dc', WAVE = 0.18;
    plate(p, petal(cx, cy, 0.7, 0, 0, N), BASE - 0.045, BASE, EDGE, DECK);
    for (let r = 0; r < n; r++) {
      const z = BASE + r * RISE, phase = r * 1.15, edge = r ? petal(cx, cy, 0.52, WAVE, phase, N) : petal(cx, cy, 0.66, 0, 0, N);
      // Glass, in rooms two panes wide.
      arcs(p, core, 2, (pts, f, k) => {
        const [a] = pts;
        ribbon(p, pts, z, z + RISE, live || k % 5 > 2 ? room(p, r * 31 + (k >> 1), share, f, live ? '#8fbccb' : '#7f8a90') : p.col('#b7b0a4', f * 0.92));
        if (near) p.line(a[0], a[1], z, a[0], a[1], z + RISE, p.col('#ffffff', f * 0.96), Math.max(0.6, p.B * 0.007));
      });
      if (!r && scene === 1 && p.visible('s')) poleDoor(p, cx, cy + 0.462, z, live);
      // What grows on the balcony, and who is out on it, then its glass rail.
      const deep = (a: number) => 0.52 / Math.pow(Math.cos(a) ** 4 + Math.sin(a) ** 4, 0.25)       + (r ? WAVE * (0.5 + 0.5 * Math.sin(3 * a + phase)) : 0.14), things: [number, number, () => void][] = [], some = near ? 15 : 10;
            for (let j = 0; j < some; j++) {
              const a = (j + 0.6 * hash01(r * 17 + j, 1, 3)) / some * TAU, q = deep(a) - 0.055, id = r * 17 + j, big = Math.sin(3 * a + phase) > 0.1;
        if (!shown(a) || hash01(id, 2, 3) > (live ? 0.84 : 0.3)) continue;
        const x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q, hue = GREENS[hashInt(id, 3, 5) & 3];
              if (!r && scene === 1 && Math.abs(x - cx) < 0.2 && y > cy) continue;
        things.push([x, y, () => {
          if (big && hash01(id, 5, 3) < 0.6) { p.line(x, y, z, x, y, z + 0.09, p.col('#7a5a3c'), Math.max(0.8, p.B * 0.01)); p.blob(x - 0.018, y + 0.012, z + 0.105, 0.05, hue); p.blob(x + 0.014, y - 0.008, z + 0.135, 0.052, hue); }
          else { p.blob(x, y, z + 0.042, 0.047, hue); if (near && id % 3 === 0) for (const [u, w] of [[-0.02, 0.05], [0.018, 0.07]]) p.disc(x + u, y - u * 0.4, z + w, 0.012, p.col(['#ff7fa8', '#ffcb3d', '#ffffff', '#ff8a4a'][id & 3])); }
        }]);
      }
      if (live && st.busy && r % 2 === 0) { const a = (r * 0.37 % 1) * Math.PI - 0.35 + (p.rot & 3) * -Math.PI / 2, q = deep(a) - 0.07, x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q; if (shown(a)) things.push([x, y, () => folk(p, x, y, z, r * 7 + 3, { h: 0.17, arms: r % 4 === 0 && blink(turn, 0.5) ? 'wave' : undefined })]); }
      inDepth(p, things);
      arcs(p, edge, 0, (pts, f) => { ribbon(p, pts, z, z + 0.062, on ? 'rgba(255,214,150,0.3)' : p.rgba('#eaf6f8', near ? 0.34 : 0.5, f)); p.strokePoly(pts.flatMap(([x, y]) => [x, y, z + 0.063]), on ? '#c9b18c' : p.col('#ffffff', f), Math.max(0.6, p.B * 0.007), false); });
      // Creepers over the edge.
      if (p.B >= 64) for (let j = 0; j < N; j++) { if (hash01(r * 41 + j, 7, 3) > 0.24) continue; const a = edge[j], b = edge[(j + 1) % N]; if (faceShade(p, b[1] - a[1], a[0] - b[0]) === null) continue; const len = 0.05 + 0.07 * hash01(r * 41 + j, 8, 3); p.line(a[0], a[1], z + 0.01, a[0], a[1], z - len, p.col(GREENS[j & 3]), Math.max(0.9, p.B * 0.013)); }
      // The plate above.
      const next = r + 1 < n ? petal(cx, cy, 0.52, WAVE, (r + 1) * 1.15, N) : petal(cx, cy, 0.56, 0, 0, N);
      if (near) arcs(p, core, 0, (pts) => ribbon(p, pts, z + RISE - 0.07, z + RISE - 0.03, 'rgba(22,30,46,0.14)'));
      plate(p, next, z + RISE - 0.032, z + RISE, EDGE, DECK);
    }
  });
  roofGarden(m, cx - 0.46, cy - 0.46, 0.92, 0.92, top + 0.03, st, turn, [[0.5, 0.3], [0.36, 0.52], [0.6, 0.5], [0.5, 0.72], [0.22, 0.5], [0.76, 0.42], [0.42, 0.9], [0.5, 0.1]], [[0.16, 0.16, 0.5], [0.84, 0.18, 0.44], [0.16, 0.84, 0.42]], [0.66, 0.66, 0.27]);
}

// Trees, a trellis and long tables on top. For its moment, the whole roof is strung with lights.
function roofGarden(m: DistrictModel, x: number, y: number, w: number, d: number, z: number, st: Stage, turn: number, spots: readonly (readonly [number, number])[], trees: readonly (readonly [number, number, number])[], pergola: readonly [number, number, number]): void {
  const party = (p: Painter) => st.event && staffLit(p), t = z + 0.012, up = t + 0.34;
  m.add(x, y, z, x + w, y + d, t, (p) => lamplit(p, party(p), () => {
    p.flat(x, y, z + 0.002, w, d, p.col('#7dbb5c'));
    if (w > 0.8) p.flat(x + w * 0.42, y, z + 0.004, w * 0.16, d, p.col('#ead9b8'));
    p.flat(x, y + d * 0.42, z + 0.004, w, d * 0.16, p.col('#ead9b8'));
  }));
  for (const [u, v, s] of trees) { const a = x + w * u, b = y + d * v; m.add(a - 0.05, b - 0.05, t, a + 0.05, b + 0.05, t + 0.78 * s, (p) => lamplit(p, party(p), () => p.tree(a, b, 1, s, Math.round(u * 60 + v * 9), t))); }
  const [pu, pv, s] = pergola, x0 = x + w * pu, y0 = y + d * pv;
  m.add(x0 - 0.02, y0 - 0.02, t, x0 + s + 0.02, y0 + s + 0.02, t + 0.22, (p) => lamplit(p, party(p), () => {
    const wood = p.col('#a86c3f'), lw = Math.max(0.9, p.B * 0.012);
    inDepth(p, [...([[x0, y0], [x0 + s, y0], [x0 + s, y0 + s], [x0, y0 + s]] as const).map(([a, b]) => [a, b, () => p.line(a, b, t, a, b, t + 0.19, wood, lw)] as const), [x0 + s / 2, y0 + s / 2, () => p.box(x0 + s * 0.2, y0 + s * 0.3, t + 0.04, s * 0.6, s * 0.4, 0.02, '#f4e9d2')]]);
    for (let k = 0; k < 6; k++) p.box(x0 + k * s / 5 - 0.005, y0 - 0.01, t + 0.19, 0.01, s + 0.02, 0.012, '#c08250');
  }));
  if (st.closed) return;
  if (st.busy) spots.forEach(([u, v], i) => {
    if (!st.event && i > 1) return;
    const k = 5 + i * 7, a = x + w * u, b = y + d * v + (st.event ? 0.004 * sway(turn, k) : 0), arms = st.event && i % 2 ? (blink(turn, 0.5, i * 0.21) ? 'up' : 'wave') : undefined;
    m.add(a - 0.022, b - 0.022, t, a + 0.022, b + 0.022, t + 0.21, (p) => lamplit(p, party(p), () => folk(p, a, b, t, k, { h: 0.19, arms })));
  });
  if (!st.event) return;
  for (const [u, v] of [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]] as const) m.add(x + w * u - 0.006, y + d * v - 0.006, t, x + w * u + 0.006, y + d * v + 0.006, up, (p) => p.line(x + w * u, y + d * v, t, x + w * u, y + d * v, up, p.col('#6b5a48'), Math.max(0.9, p.B * 0.01)));
  m.add(x, y, up, x + w, y + d, up + 0.04, (p) => {
    if (staffLit(p)) glowAt(p, x + w / 2, y + d / 2, t + 0.12, 0.85, '#ffcf7a', 0.42);
    const at = (u: number, v: number, h = 0) => [x + w * u, y + d * v, up + h], a = at(0.02, 0.02), b = at(0.98, 0.02), c = at(0.98, 0.98), e = at(0.02, 0.98);
    stringLights(p, [...a, ...b, ...c, ...e, ...a], true);
    if (w > 0.8) { const q = at(0.5, 0.5, 0.04); stringLights(p, [...a, ...q, ...c], true); stringLights(p, [...b, ...q, ...e], true); }
    else for (const v of [0.33, 0.66]) stringLights(p, [...at(0.02, v), ...at(0.98, v)], true);
  });
}

// ---- The brass pole --------------------------------------------------------------------------------

const POLE_H = 0.31;
// A commuter on the way down, feet at height z: one hand on the pole, one leg round it, the briefcase
// held clear and the tie streaming upward. `d` is the side of the pole they hang on, on screen.
function slider(p: Painter, x: number, y: number, z: number, d: number, suit: string): void {
  const g = ctx(p), H = POLE_H * p.zk, X = p.X(x, y), Y = p.Y(x, y, z), at = (u: number, v: number): [number, number] => [X + d * u * H, Y - v * H];
  const limb = (w: number, hex: string, ...q: number[]) => { g.strokeStyle = p.col(hex); g.lineWidth = Math.max(1, H * w); g.beginPath(); g.moveTo(...at(q[0], q[1])); for (let k = 2; k < q.length; k += 2) g.lineTo(...at(q[k], q[k + 1])); g.stroke(); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  limb(0.13, suit, 0.27, 0.42, 0.3, 0.2, 0.1, 0.04);
  limb(0.13, suit, 0.22, 0.42, -0.1, 0.33, -0.08, 0.12);
  limb(0.3, suit, 0.25, 0.48, 0.23, 0.66);
  limb(0.09, suit, 0.34, 0.72, 0.52, 0.5); limb(0.11, suit, 0.18, 0.74, 0.0, 0.98);
  limb(0.07, '#ffffff', 0.21, 0.76, 0.21, 0.62); limb(0.06, '#e5383b', 0.21, 0.76, 0.4, 0.84, 0.46, 1.02);
  g.lineCap = 'butt'; g.lineJoin = 'miter';
  const [hx, hy] = at(0.0, 1.0); g.fillStyle = p.col('#e0ac82'); g.beginPath(); g.arc(hx, hy, H * 0.065, 0, TAU); g.fill();
  const [bx, by] = at(0.56, 0.48); briefcase(p, bx, by, H * 1.1);
  const [fx, fy] = at(0.2, 0.9); g.fillStyle = p.col('#e8b98f'); g.beginPath(); g.arc(fx, fy, H * 0.125, 0, TAU); g.fill();
  bowler(p, fx, fy, H);
}
function bowler(p: Painter, X: number, Y: number, H: number): void {
  const g = ctx(p); g.fillStyle = p.col('#1d2129'); g.beginPath(); g.arc(X, Y - H * 0.05, H * 0.125, Math.PI, TAU); g.fill(); g.fillRect(X - H * 0.19, Y - H * 0.06, H * 0.38, H * 0.045);
}

// The landing outside the second-floor door, from the wall at y0 to y1, the line waiting on it, and the pole beyond.
function brassPole(m: DistrictModel, x: number, wall: number, y0: number, y1: number, turn: number): void {
  const w = 0.1, z = BASE, py = y1 + 0.12, on = staffLit;
  m.add(x - w, y0, z - 0.05, x + w, y1, z, (p) => lamplit(p, on(p), () => p.box(x - w, wall, z - 0.05, 2 * w, y1 - wall, 0.05, '#d8342c', { top: '#e9dfcb' })));
  m.add(x - w, y0, z, x + w, y1, z + 0.3, (p) => lamplit(p, on(p), () => {
    const rail = (u: number) => { for (const h of [0.05, 0.1]) p.line(x + u, wall, z + h, x + u, y1, z + h, p.col('#f7f3ea'), Math.max(0.7, p.B * 0.008)); for (let k = 0; k <= 3; k++) { const y = wall + (y1 - wall) * k / 3; p.line(x + u, y, z, x + u, y, z + 0.1, p.col('#f7f3ea'), Math.max(0.7, p.B * 0.008)); } };
    const far = p.A(x + w, y0) + p.Bv(x + w, y0) < p.A(x - w, y0) + p.Bv(x - w, y0) ? w : -w;
    rail(far * 0.95);
    inDepth(p, [0, 1, 2, 3].map((k) => { const y = y1 - 0.05 - k * 0.118; return [x, y, () => { folk(p, x, y, z, 4 + k * 5, { h: 0.255, suit: true }); bowler(p, p.X(x, y), p.Y(x, y, z) - 0.255 * p.zk * 0.89, 0.255 * p.zk); }] as const; }));
    rail(-far * 0.95);
  }));
  m.add(x - w, y1, 0, x + w, py + 0.13, z + 0.42, (p) => {
    const g = ctx(p), X = p.X(x, py), R = Math.max(1.3, p.B * 0.027), top = p.Y(x, py, z + 0.38), foot = p.Y(x, py, 0.03), d = X < p.X(x, wall) ? -1 : 1;
    lamplit(p, on(p), () => {
      p.disc(x, py, 0.004, 0.125, p.col('#8f2420')); p.disc(x, py, 0.03, 0.125, p.col('#d8342c')); p.disc(x, py, 0.031, 0.075, p.col('#f4e9d2'));
      // Its red hoop, standing on the end of the landing.
      const iron = p.col('#d8342c'), lw = Math.max(1.1, p.B * 0.018);
      for (const u of [-w, w]) p.line(x + u * 0.95, y1, z, x + u * 0.95, y1, z + 0.36, iron, lw);
      p.line(x - w, y1, z + 0.36, x + w, y1, z + 0.36, iron, lw); p.line(x, y1, z + 0.36, x, py, z + 0.36, iron, lw);
      const brass = g.createLinearGradient(X - R, 0, X + R, 0); for (const [q, hex] of [[0, '#b8801c'], [0.3, '#fff3b0'], [0.55, '#ffcb3d'], [1, '#a86a12']] as const) brass.addColorStop(q, hex);
      g.fillStyle = brass; g.fillRect(X - R, top, R * 2, foot - top); g.beginPath(); g.arc(X, top, R * 1.6, 0, TAU); g.fill();
      [0.06, 0.56].map((k) => k + turn * 0.5).sort((a, b) => b - a).forEach((k) => slider(p, x, py, 0.035 + (z - 0.02) * (1 - k), d, SUITS[0]));
    });
    if (on(p)) glowAt(p, x, py, z + 0.3, 0.42, '#ffe2a0', 0.3);
  });
  m.pool(x, py + 0.1, 0.55, 0.5, true);
}

function linkedSlabs(m: DistrictModel, st: Stage, { turn, scene }: Showing): void {
  const gag = scene === 1 && !st.closed;
  lot(m, '#e0cdb9', (p) => {
    p.flat(1.18, 0.03, 0.0035, 0.64, 2.94, p.col('#f3e8d6')); lines(p, Array.from({ length: 14 }, (_, k) => [1.18, 0.2 + k * 0.2, 1.82, 0.2 + k * 0.2]).flat(), 0.0038, '#d9c3a8', 0.01);
    p.flat(0.03, 1.98, 0.0034, 1.15, 0.99, p.col('#f3e8d6'));
    p.disc(2.42, 2.45, 0.004, 0.5, p.col('#f3e8d6'));
  });
  const a = slab(m, 0.25, 0.6, 0.55, 1.2, 16, 1, st, turn, scene === 1), b = slab(m, 2.2, 0.6, 0.55, 1.2, 11, 4, st, turn, false);
  const crowd = [[0.3, 0.5], [0.68, 0.56], [0.4, 0.3], [0.66, 0.22], [0.36, 0.64], [0.74, 0.38]] as const, trees = [[0.2, 0.08, 0.46], [0.82, 0.28, 0.4]] as const;
  roofGarden(m, 0.27, 0.62, 0.51, 1.16, a + 0.05, st, turn, crowd, trees, [0.2, 0.7, 0.24]); roofGarden(m, 2.22, 0.62, 0.51, 1.16, b + 0.05, st, turn, crowd, [[0.2, 0.08, 0.6], [0.82, 0.28, 0.5]], [0.2, 0.7, 0.24]);
  gardenBridge(m, 0.8, 2.2, 1.08, 0.58, BASE + 6 * RISE, st, turn);
  // Beds along the walk between the slabs, a big autumn tree with seats round it, and bikes, not cars.
  const wall = '#c9764f';
  bed(m, 0.9, 0.7, 0.2, 1.0, wall, [[1.0, 0.84, 3, 0.62], [1.0, 1.24, 3, 0.56], [1.0, 1.58, 3, 0.62]], ['#ffffff', '#ffcb3d'], 3);
  bed(m, 1.9, 0.7, 0.2, 1.0, wall, [[2.0, 0.84, 3, 0.56], [2.0, 1.24, 3, 0.62], [2.0, 1.58, 3, 0.56]], ['#ffffff', '#ff8a4a'], 6);
  bed(m, 2.22, 2.26, 0.4, 0.4, wall, [[2.42, 2.46, 2, 1.05]], ['#ffcb3d', '#ffffff'], 11);
  bed(m, 0.05, 0.62, 0.13, 1.16, wall, [], ['#ff7fa8', '#ffffff'], 21); bed(m, 2.81, 0.62, 0.13, 1.16, wall, [], ['#ffcb3d', '#ffffff'], 23);
  bed(m, 0.08, 0.08, 0.5, 0.26, wall, [[0.24, 0.21, 1, 0.7]], ['#8c5bb8', '#ffffff'], 25); bed(m, 2.42, 0.08, 0.5, 0.26, wall, [[2.72, 0.21, 1, 0.74]], ['#ff7fa8', '#ffffff'], 27);
  bikeRack(m, 0.72, 0.21, st.closed ? 0 : 5, 2); bikeRack(m, 1.94, 0.21, st.closed ? 1 : 6, 5); if (!st.closed) bikeRack(m, 1.98, 2.86, st.busy ? 6 : 12, 1);
  bench(m, 2.42, 2.14, true); bench(m, 2.1, 2.46, false); bench(m, 2.74, 2.46, false);
  for (const [x, y] of [[1.12, 0.52], [1.88, 0.52], [1.9, 2.02], [1.08, 2.5], [2.9, 2.06]] as const) lampPost(m, x, y, 0.42, true);
  if (gag) brassPole(m, 0.525, 1.8, 1.93, 2.32, turn);
  if (st.closed) return;
  person(m, 2.12, 2.42, 0.03, 21, { h: 0.18, seat: true }); person(m, 2.46, 2.16, 0.03, 34, { h: 0.18, seat: true });
  if (gag) stream(m, 0.525, 2.66, 2.95, 0.16, 3, 0, turn, { suit: true });
  if (st.busy && !st.event) (gag ? [[1.4, 0.1, 1], [1.6, 0.6, 7]] : [[1.29, 0, 1], [1.43, 0.55, 3], [1.57, 0.2, 7], [1.71, 0.7, 12]]).forEach(([x, lag, k]) => stream(m, x, 0.3, 2.95, 0.24, k, lag, turn));
  else if (!st.event) for (const [x, y, k] of [[1.36, 2.1, 3], [1.62, 2.5, 8], [1.42, 2.78, 15], [1.6, 0.9, 19], [0.96, 2.4, 26]] as const) walker(m, x, y, k, turn);
  else for (const [x, y, k] of [[1.4, 2.3, 3], [1.62, 2.62, 11]] as const) walker(m, x, y, k, turn);
}

// ---- The plaza --------------------------------------------------------------------------------------

const BAGS = ['#2f3d55', '#c4553a', '#e8b23a', '#3f7f6a'];
function walker(m: DistrictModel, x: number, y: number, k: number, turn: number): void { person(m, x, y + 0.008 * sway(turn, k), 0, k, { suit: k % 3 === 0, bag: BAGS[k & 3] }); }
// Commuters walking to the street in a lane of two alternating people, so that the loop joins up.
function stream(m: DistrictModel, x: number, y0: number, y1: number, gap: number, seed: number, lag: number, turn: number, o: Folk = {}): void {
  for (let i = 0; ; i++) {
    const y = y0 + (i + lag + turn * 2) * gap, k = seed + (i % 2) * 5;
    if (y > y1) return;
    person(m, x + 0.018 * (i % 2 ? 1 : -1), y, 0, k, { h: 0.2, suit: k % 3 === 0, bag: BAGS[k & 3], ...o });
  }
}

function leafyPlaza(m: DistrictModel, st: Stage, { turn, scene }: Showing): void {
  const gag = scene === 1 && !st.closed;
  bed(m, 0.1, 2.3, 0.62, 0.5, '#f4efe4', [[0.27, 2.62, 3, 0.7], [0.5, 2.46, 3, 0.62]], ['#ff7fa8', '#ffffff'], 5);
  bed(m, 2.14, 2.24, 0.7, 0.56, '#f4efe4', [[2.34, 2.42, 1, 0.62], [2.64, 2.6, 1, 0.72]], ['#ffcb3d', '#ffffff'], 9);
  bed(m, 0.1, 0.1, 0.36, 0.7, '#f4efe4', [[0.28, 0.28, 1, 0.74], [0.28, 0.6, 3, 0.66]], ['#8c5bb8', '#ffffff'], 13);
  bed(m, 1.5, 0.08, 1.35, 0.26, '#f4efe4', [[1.72, 0.21, 3, 0.7], [2.14, 0.21, 1, 0.6], [2.6, 0.21, 1, 0.74]], ['#ff8a4a', '#ffcb3d'], 17);
  bikeRack(m, 0.62, 0.2, st.closed ? 1 : 10, 2); bikeRack(m, 1.78, 2.86, st.closed ? 0 : st.busy ? 3 : 5, 4);
  if (!st.closed) bikeRack(m, 2.2, 2.14, 8, 1);
  for (const y of [1.3, 1.62]) bench(m, 0.2, y, false); for (const y of [0.7, 1.3]) bench(m, 2.78, y, false);
  for (const [x, y] of [[0.06, 2.9], [2.0, 2.52], [0.2, 2.1], [2.86, 1.98], [0.52, 0.86], [2.5, 0.42]] as const) lampPost(m, x, y, 0.42, true);
  if (gag) brassPole(m, 1.3, 1.84, 1.98, 2.36, turn);
  if (st.closed) return;
  person(m, 0.26, 1.34, 0.03, 21, { h: 0.18, seat: true }); person(m, 2.76, 1.26, 0.03, 34, { h: 0.18, seat: true });
  if (st.event) { if (!gag) { walker(m, 1.0, 2.5, 3, turn); walker(m, 1.62, 2.62, 11, turn); } return; }
  if (gag) { stream(m, 1.3, 2.7, 2.95, 0.16, 3, 0, turn, { suit: true }); if (st.busy) stream(m, 1.62, 2.06, 2.78, 0.17, 7, 0.3, turn); return; }
  if (st.busy) [[1.06, 0, 1], [1.22, 0.55, 3], [1.38, 0.2, 7], [1.54, 0.7, 12]].forEach(([x, lag, k]) => stream(m, x, 1.99, 2.95, 0.15, k, lag, turn));
  else for (const [x, y, k] of [[1.12, 2.2, 3], [1.46, 2.52, 8], [1.2, 2.78, 15], [2.2, 1.5, 19], [0.36, 1.86, 26]]   as const) walker(m, x, y, k, turn);
}

// ---- Two linked slabs -------------------------------------------------------------------------------

const CLAY = ['#cf6d43', '#c05f39', '#dd8455'], PALE = '#fbf1e2';
// The terracotta slab with its glass: piers that shift from floor to floor on the long sides, planted
// balconies that step from side to side up both ends, and a glazed hall between legs at the bottom.
function slab(m: DistrictModel, x: number, y: number, w: number, d: number, n: number, seed: number, st: Stage, turn: number, door: boolean): number {
  const top = BASE + n * RISE, live = !st.closed, share = live ? (st.busy ? 0.95 : 0.62) : 0, OUT = 0.11;
  m.mark(x, y, w, d, top);
  m.add(x, y - OUT, 0, x + w, y + d + OUT, top + 0.05, (p) => {
    const on = live && staffLit(p), near = p.B >= 48, glass = live ? '#8cc3d1' : '#7f8a90', near2 = (a: number, b: number) => p.A(a, b) + p.Bv(a, b);
    // The hall: legs behind, glass, legs in front.
    const i = 0.06, legs = ([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0.36], [1, 0.36], [0, 0.66], [1, 0.66]] as const).map(([u, v]) => [x + u * (w - 0.08), y + v * (d - 0.08)] as const);
    const mid = near2(x + w / 2 - 0.04, y + d / 2 - 0.04), leg = ([a, b]: XY) => p.box(a, b, 0, 0.08, 0.08, BASE - 0.04, CLAY[1]);
    const behind = (q: XY) => near2(q[0], q[1]) < mid - 0.2 || (Math.abs(q[1] - y) > 0.01 && Math.abs(q[1] - y - d + 0.08) > 0.01 && !p.visible(q[0] < x + w / 2 ? 'w' : 'e'));
    legs.filter(behind).forEach(leg);
    p.box(x + i, y + i, 0, w - 2 * i, d - 2 * i, BASE - 0.04, glass, { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x + i, y + i, w - 2 * i, d - 2 * i), f = q.shadeOf(s), bays = hi - lo > 0.7 ? 6 : 2;
      for (let k = 0; k < bays; k++) { const a = lo + (hi - lo) * k / bays, b = lo + (hi - lo) * (k + 1) / bays; q.wall(s, pl, a + 0.006, b - 0.006, 0.02, BASE - 0.06, on ? q.lit(k % 3 ? '#ffe3a6' : '#ffd07a') : q.col(live ? '#a9d6e2' : '#8b98a0', f * (1 + 0.05 * (k % 2)))); }
      q.wall(s, pl, lo, hi, 0.42, 0.445, q.col(CLAY[1], f));
      const c = (lo + hi) / 2; q.wall(s, pl, c - 0.1, c + 0.1, 0, 0.34, q.col('#7c3b25', f)); q.wall(s, pl, c - 0.075, c + 0.075, 0, 0.31, on ? q.lit('#fff3cf') : q.col(live ? '#dff0f4' : '#59646c', f));
    }) });
    legs.filter((q) => !behind(q)).sort((a, b) => near2(...a) - near2(...b)).forEach(leg);
    const ledge = (end: Side, r: number): void => {
      const z = BASE + r * RISE, half = w * 0.62, u = x + 0.02 + ((r + seed) % 2 ? w - half - 0.04 : 0), v = end === 's' ? y + d : y - OUT, id = seed * 31 + r * 7 + (end === 's' ? 0 : 3), seen = p.visible(end);
      p.box(u, v, z - 0.03, half, OUT, 0.03, on ? '#fff0d6' : PALE, { top: on ? '#ffd9a0' : '#efe2cf' });
      if (seen && (live || r % 4 === 1)) {
        const b = end === 's' ? v + OUT - 0.045 : v + 0.045, hue = GREENS[hashInt(id, 3, 5) & 3];
        const things: [number, number, () => void][] = [[u + half * 0.24, b, () => { p.blob(u + half * 0.24, b, z + 0.05, 0.05, hue); if (near && r % 2) p.disc(u + half * 0.2, b, z + 0.09, 0.014, p.col('#ffcb3d')); }]];
        if (r % 3 === 1) things.push([u + half * 0.7, b, () => { p.line(u + half * 0.7, b, z, u + half * 0.7, b, z + 0.09, p.col('#7a5a3c'), Math.max(0.8, p.B * 0.01)); p.blob(u + half * 0.7, b, z + 0.125, 0.055, GREENS[r & 3]); }]);
        else if (r % 3 === 2 && live && st.busy) things.push([u + half * 0.68, b, () => folk(p, u + half * 0.68, b, z, id, { h: 0.17, arms: r % 2 && blink(turn, 0.5) ? 'wave' : undefined })]);
        else things.push([u + half * 0.74, b, () => p.blob(u + half * 0.74, b, z + 0.045, 0.044, GREENS[(r + 1) & 3])]);
        inDepth(p, things);
      }
      const rail = on ? 'rgba(255,214,150,0.3)' : p.rgba('#eaf6f8', near ? 0.36 : 0.5), pl = end === 's' ? v + OUT : v;
      if (seen) p.wall(end, pl, u, u + half, z, z + 0.066, rail);
      const side: Side = p.visible('e') ? 'e' : 'w'; p.wall(side, side === 'e' ? u + half : u, v, v + OUT, z, z + 0.066, rail);
      if (seen && p.B >= 64) for (let k = 0; k < 3; k++) { const a = u + half * (0.12 + 0.3 * k + 0.1 * hash01(id, k, 3)); p.line(a, pl, z + 0.01, a, pl, z - 0.05 - 0.07 * hash01(id, k, 9), p.col(GREENS[k]), Math.max(0.9, p.B * 0.013)); }
    };
    const back: Side = p.visible('s') ? 'n' : 's', front: Side = back === 'n' ? 's' : 'n';
    for (let r = 1; r < n; r++) ledge(back, r);
    p.box(x, y, BASE - 0.04, w, d, top + 0.04 - BASE, CLAY[0], { top: '#f1dcc4', faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = q.shadeOf(s), end = s === 'n' || s === 's', bays = end ? 2 : 6, bw = (hi - lo) / bays;
      for (let r = 0; r < n; r++) {
        const z = BASE + r * RISE;
        for (let k = 0; k < bays; k++) {
          const id = seed * 101 + r * 31 + k + (end ? 7 : 0), lean = end ? 0 : (r + k) % 2 ? 0.035 : -0.035, pier = end ? 0.024 : 0.034, a = lo + k * bw + pier + (k && lean ? lean : 0), b = lo + (k + 1) * bw - pier + (k < bays - 1 && lean ? -lean : 0);
          q.wall(s, pl, a, b, z + 0.012, z + RISE - 0.046, live || (r * 3 + k) % 7 < 5 ? room(q, id, share, f, glass) : q.col('#b7a08c', f * 0.9));
        }
        if (near && !end) q.wall(s, pl, lo, hi, z + RISE - 0.062, z + RISE - 0.044, 'rgba(40,18,12,0.28)');
        if (near) q.wall(s, pl, lo, hi, z - 0.012, z + 0.004, q.col(CLAY[2], f * 1.06));
      }
      q.wall(s, pl, lo, hi, top - 0.012, top, q.col(PALE, f));
    }) });
    if (door && p.visible('s')) poleDoor(p, x + w / 2, y + d + 0.002, BASE, live);
    for (let r = 1; r < n; r++) ledge(front, r);
  });
  return top;
}

// The bridge: a planted deck slung between the slabs, its underside a shallow arch, with vines hanging from it.
function gardenBridge(m: DistrictModel, x0: number, x1: number, y: number, d: number, z: number, st: Stage, turn: number): void {
  const w = x1 - x0, party = (p: Painter) => st.event && staffLit(p);
  m.add(x0, y, z - 0.24, x1, y + d, z, (p) => {
    const on = !st.closed && staffLit(p), side: Side = p.visible('s') ? 's' : 'n', pl = side === 's' ? y + d : y, f = p.shadeOf(side), arch = Array.from({ length: 13 }, (_, k) => k / 12);
    p.poly([x0, pl, z, x1, pl, z, ...arch.flatMap((t) => [x1 - t * w, pl, z - 0.24 + 0.15 * 4 * t * (1 - t)])], p.col(PALE, f));
    p.strokePoly(arch.flatMap((t) => [x0 + t * w, pl, z - 0.235 + 0.15 * 4 * t * (1 - t)]), on ? p.lit('#ffdf98') : p.col(CLAY[0], f), Math.max(1, p.B * 0.016), false);
    lamplit(p, party(p), () => { p.flat(x0, y, z, w, d, p.col('#74b556')); p.flat(x0, y + d * 0.36, z, w, d * 0.28, p.col('#ead9b8')); });
    if (p.B >= 40) for (let k = 0; k < 9; k++) { const a = x0 + 0.04 + (w - 0.08) * (k + 0.7 * hash01(k, 1, 7)) / 9; p.line(a, pl, z, a, pl, z - 0.06 - 0.16 * hash01(k, 2, 7), p.col(GREENS[k & 3]), Math.max(1, p.B * 0.018)); }
  });
  const rail = (v: number) => m.add(x0, v - 0.005, z, x1, v + 0.005, z + 0.09, (p) => { p.wall('s', v, x0, x1, z, z + 0.085, !st.closed && staffLit(p) ? 'rgba(255,214,150,0.3)' : p.rgba('#eaf6f8', 0.4)); p.line(x0, v, z + 0.086, x1, v, z + 0.086, p.col('#ffffff'), Math.max(0.7, p.B * 0.008)); });
  rail(y + 0.005); rail(y + d - 0.005);
  [[0.12, 0.17, 0.62], [0.42, 0.17, 0.74], [0.74, 0.17, 0.64], [0.26, 0.83, 0.5], [0.88, 0.83, 0.56]].forEach(([u, v, s], k) => { const a = x0 + w * u, b = y + d * v; m.add(a - 0.05, b - 0.05, z, a + 0.05, b + 0.05, z + 0.78 * s, (p) => lamplit(p, party(p), () => p.tree(a, b, k % 3 === 2 ? 3 : 1, s, k * 7 + 2, z))); });
  [0.56, 0.68].forEach((u, k) => m.add(x0 + w * u - 0.05, y + d * 0.83 - 0.05, z, x0 + w * u + 0.05, y + d * 0.83 + 0.05, z + 0.12, (p) => lamplit(p, party(p), () => { p.blob(x0 + w * u, y + d * 0.83, z + 0.05, 0.06, GREENS[k]); p.disc(x0 + w * u, y + d * 0.83, z + 0.1, 0.02, p.col(k ? '#ff7fa8' : '#ffcb3d')); })));
  if (st.closed) return;
  (st.busy ? [0.2, 0.5, 0.8] : [0.34]).forEach((u, k) => { const a = x0 + w * u + 0.012 * sway(turn, k), b = y + d * 0.5; m.add(a - 0.022, b - 0.022, z, a + 0.022, b + 0.022, z + 0.2, (p) => lamplit(p, party(p), () => folk(p, a, b, z, 9 + k * 7, { h: 0.19, bag: '#2f3d55' }))); });
}

function commuterTower(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  if (v === 1) { linkedSlabs(m, st, now); return; }
  lot(m, '#ddd6c8', (p) => {
    p.flat(0.9, 1.7, 0.0035, 0.8, 1.27, p.col('#e9e3d7')); lines(p, Array.from({ length: 6 }, (_, k) => [0.9, 2.1 + k * 0.16, 1.7, 2.1 + k * 0.16]).flat(), 0.0038, '#cfc6b4', 0.01);
    p.disc(1.3, 1.2, 0.004, 1.02, p.col('#e9e3d7')); p.disc(1.3, 1.2, 0.0045, 0.94, p.col('#cfc6b4')); p.disc(1.3, 1.2, 0.005, 0.9, p.col('#e9e3d7'));
    // A still pool along the east side.
    p.flat(2.2, 0.56, 0.0055, 0.44, 1.36, p.col('#f7f3ea')); water(p, 2.24, 0.6, 0.36, 1.28, 0.006, { hex: '#5fc3d8', glow: staffLit(p), seed: 4 });
  });
  leafyTower(m, st, now); leafyPlaza(m, st, now);
}

export const COMMUTER_TOWER = defineDistrict({
  key: 'commuter_tower', name: 'Commuter High-Rise', family: 'homes', size: 3, height: 5.4, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['A few people crossing the plaza', 'A stream of commuters toward the front', 'Dark, the plaza bare', 'The roof garden lit up'],
  front: 'The plaza and its way to the street face +y.',
  lit: 'staff',
  build: commuterTower,
});
