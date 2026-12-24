/* The Penthouse Tower (2x2): the most expensive address in the city, and almost nobody is home.

   Looks: a white pencil tower of stacked square frames, brass showing at its open floors, with a
   pool under an open frame on top; or a bronze and glass tower with round corners, stepping in as
   it climbs to a gold coronet with the pool inside it. Each stands on a small glass lobby.
   Open: the doorman at his post and the limousine waiting. Busy: luggage at the door and somebody
   by the pool. Closed: dark, no doorman, no car. Event, at night: a party on the top terrace.
   At night only the top two floors and one window halfway up are lit. The owners are away.
   Scenes: 1, a Park next door. A red carpet runs to the edge of the lot, roped off, for three
   small dogs in coats that match the doorman's. The loop: rippling water, dogs' legs, the doorman's
   salute, whoever is pacing behind the one lit window, and at the party the dancers and lights. */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  allSides, ctx, faceShade, figure, glowAt, lot, onWall, prism, span, staffLit,
  type DistrictModel, type Painter, type Side,
} from './kit.ts';
import { blink, sway } from './props.ts';

const TAU = Math.PI * 2;
// The tower's middle, and the lobby's walls: x0, y0, width, depth.
const CX = 0.86, CY = 0.52;
const WHITE = '#fffdf7', BRASS = '#d9a441', GOLD = '#f0bf4f', BRONZE = '#9a6238';

// ---- Shared bits -----------------------------------------------------------------------------------

type XY = readonly [number, number];
type Thing = readonly [number, number, () => void];
const depth = (p: Painter, x: number, y: number): number => p.A(x, y) + p.Bv(x, y);
const pen = (p: Painter, w: number, least = 0.7): number => Math.max(least, p.B * w);
function inDepth(p: Painter, things: readonly Thing[]): void {
  [...things].sort((a, b) => depth(p, a[0], a[1]) - depth(p, b[0], b[1])).forEach((q) => q[2]());
}
function mix(a: string, b: string, t: number): string {
  const u = parseInt(a.slice(1), 16), v = parseInt(b.slice(1), 16), k = (s: number) => Math.round(((u >> s) & 255) * (1 - t) + ((v >> s) & 255) * t);
  return '#' + ((1 << 24) | (k(16) << 16) | (k(8) << 8) | k(0)).toString(16).slice(1);
}
// A color the door lamps fall on: at night it keeps `keep` of itself.
function flood(p: Painter, hex: string, f = 1, keep = 0.5): string {
  return p.night && p.lights ? p.lit(mix(mix(hex, '#0c1430', 0.6), hex, keep), f) : p.col(hex, f);
}
// Many rectangles on one wall in a single path: [a0, a1, z0, z1, ...].
function panes(p: Painter, side: Side, plane: number, r: readonly number[], fill: string): void {
  if (!r.length) return;
  const g = ctx(p); g.fillStyle = fill; g.beginPath();
  for (let k = 0; k < r.length; k += 4) {
    const [x0, y0] = onWall(side, plane, r[k]), [x1, y1] = onWall(side, plane, r[k + 1]), X0 = p.X(x0, y0), X1 = p.X(x1, y1);
    g.moveTo(X0, p.Y(x0, y0, r[k + 2])); g.lineTo(X1, p.Y(x1, y1, r[k + 2])); g.lineTo(X1, p.Y(x1, y1, r[k + 3])); g.lineTo(X0, p.Y(x0, y0, r[k + 3]));
  }
  g.fill();
}
const live = (p: Painter, st: Stage): boolean => staffLit(p) && !st.closed;

// ---- White tower ----------------------------------------------------------------------------------

const BASE = 0.46, W0 = 0.54, CELL = W0 / 3, STACKS = [5, 5, 5, 5, 4], GAP = 0.16, LX = 0.4, LY = 0.1, LW = 0.92, LD = 0.84;

// One stack of square frames: `lit` counts the rows from the top with someone home.
function frames(p: Painter, z: number, rows: number, st: Stage, lit: number, lonely: number, k: number, frame: number): void {
  const x = CX - W0 / 2, y = CY - W0 / 2, h = rows * CELL + 0.02, on = live(p, st), rim = CELL * 0.15;
  p.box(x, y, z, W0, W0, h, WHITE, { top: '#efe9dc', faces: allSides((q, s) => {
    const [pl, lo] = span(s, x, y, W0, W0), f = q.shadeOf(s), sets: number[][] = [[], [], [], []], jamb: number[] = [], blind: number[] = [], left = s === q.left;
    for (let r = 0; r < rows; r++) for (let c = 0; c < 3; c++) {
      const a = lo + c * CELL + rim, b = a + CELL - 2 * rim, z0 = z + 0.01 + r * CELL + rim, z1 = z0 + CELL - 2 * rim, id = k * 97 + r * 13 + c + (left ? 0 : 41), home = on && (r >= rows - lit || (left && r === lonely && c === 1));
      jamb.push(a, b, z0, z1);
      // The frame is deep: its sill and one side show, and the glass sits back.
      const u0 = left ? a : a + 0.022, u1 = left ? b - 0.022 : b;
      sets[home ? 3 : hashInt(id, 3, 5) % 3].push(u0, u1, z0 + 0.018, z1);
      if (!home && hash01(id, 9, 4) < 0.32) blind.push(u0, u1, z1 - (z1 - z0) * (0.25 + 0.5 * hash01(id, 7, 4)), z1);
    }
    panes(q, s, pl, jamb, q.col('#cfc6b4', f));
    sets.forEach((set, i) => panes(q, s, pl, set, i === 3 ? q.lit('#ffd98a') : q.night ? q.col('#33506a', 0.62) : q.col(['#7fadc4', '#6b9ab4', '#8dbbcf'][i], f * 1.04)));
    if (q.B >= 32) panes(q, s, pl, blind, q.night ? q.col('#7d8894', 0.62) : q.col('#dfe7e6', f));
    // Whoever is in, halfway up, pacing.
    if (on && left && lonely >= 0 && q.B >= 64) { const u = lo + CELL * 1.5 + [-0.025, 0, 0.025, 0][frame], z0 = z + 0.01 + lonely * CELL + rim + 0.018; panes(q, s, pl, [u - 0.017, u + 0.017, z0, z0 + 0.05, u - 0.009, u + 0.009, z0 + 0.05, z0 + 0.075], q.lit('#7a4a2c')); }
  }) });
}

function whiteTower(m: DistrictModel, st: Stage, now: Showing): void {
  const x = CX - W0 / 2, y = CY - W0 / 2, top = BASE + STACKS.reduce((a, n) => a + n * CELL + 0.02 + GAP, 0);
  m.mark(x, y, W0, W0, top);
  m.add(x, y, BASE, x + W0, y + W0, top, (p) => {
    let z = BASE;
    STACKS.forEach((n, k) => {
      // An open floor: a brass core set back behind the corner posts.
      const q = 0.1, c = 0.05;
      p.flat(x, y, z, W0, W0, p.col('#cdc3b0'));
      const wall = (a: number, b: number, w: number, hex: string): void => { for (const s of [p.left, p.right] as Side[]) { const [pl, lo, hi] = span(s, a, b, w, w); p.wall(s, pl, lo, hi, z, z + GAP, p.col(hex, p.shadeOf(s))); } };
      // The post behind the core is out of sight, and so are all their tops.
      const posts = [[x, y], [x + W0 - c, y], [x + W0 - c, y + W0 - c], [x, y + W0 - c]].sort((a, b) => depth(p, a[0], a[1]) - depth(p, b[0], b[1]));
      wall(x + q, y + q, W0 - 2 * q, BRASS); for (const [a, b] of posts.slice(1)) wall(a, b, c, WHITE);
      z += GAP;
      frames(p, z, n, st, k === STACKS.length - 1 ? 2 : 0, k === 2 ? 2 : -1, k, now.frame);
      z += n * CELL + 0.02;
    });
    if (live(p, st)) {
      // The lobby's lamps wash up the foot of the shaft.
      const g = ctx(p), zf = BASE + 1.5;
      for (const s of [p.left, p.right] as Side[]) {
        const [pl, lo, hi] = span(s, x, y, W0, W0), [ax, ay] = onWall(s, pl, lo), grad = g.createLinearGradient(0, p.Y(ax, ay, BASE), 0, p.Y(ax, ay, zf));
        grad.addColorStop(0, 'rgba(255,206,128,0.5)'); grad.addColorStop(0.3, 'rgba(255,206,128,0.2)'); grad.addColorStop(1, 'rgba(255,206,128,0)');
        p.wall(s, pl, lo, hi, BASE, zf, grad as unknown as string);
      }
      glowAt(p, CX, CY, top - 0.25, 0.62, '#ffd68a', 0.34);
    }
  });
  openCrown(m, top, st, now);
}

// The last frame has no walls or roof, only sky over a pool.
function openCrown(m: DistrictModel, z: number, st: Stage, { turn }: Showing): void {
  const x = CX - W0 / 2, y = CY - W0 / 2, h = 0.36, c = 0.036, w = W0;
  m.mark(x, y, w, w, z + h);
  m.add(x, y, z, x + w, y + w, z + 0.72, (p) => {
    const on = live(p, st);
    p.flat(x + 0.02, y + 0.02, z + 0.002, w - 0.04, w - 0.04, on ? flood(p, '#d9a873', 1, 0.75) : p.col('#d9a873'));
    if (p.B >= 64) for (let k = 1; k < 8; k++) { const u = x + 0.02 + (w - 0.04) * k / 8; p.line(u, y + 0.02, z + 0.003, u, y + w - 0.02, z + 0.003, p.rgba('#8d6238', 0.4), pen(p, 0.005, 0.5)); }
    pool(p, CX - 0.17, CY - 0.17, 0.34, 0.22, z, st, turn);
    const post = (a: number, b: number): Thing => [a + c / 2, b + c / 2, () => p.box(a, b, z, c, c, h, on ? LAMPLIT : WHITE, { glow: on })];
    const ends = [[x, y], [x + w - c, y], [x + w - c, y + w - c], [x, y + w - c]] as const;
    inDepth(p, [...ends.map(([a, b]) => post(a, b)), ...terrace(p, 0, z, st, turn)]);
    // The top of the frame: far beams, then near ones.
    const beams =  ([[x, y, w, c], [x, y + w - c, w, c], [x, y + c, c, w - 2 * c], [x + w - c, y + c, c, w - 2 * c]] as const).map(([a, b, bw, bd]) => [a + bw / 2, b + bd / 2, () => p.box(a, b, z + h, bw, bd, 0.05, on ? LAMPLIT : WHITE, { glow: on })] as const);
    if (on && st.event) lights(p, z, 0.27, turn);
    inDepth(p, beams);
    if (on) glowAt(p, CX, CY, z + 0.12, 0.6, '#8fe9f5', 0.3);
  });
}
// White stone with the terrace lamps on it.
const LAMPLIT = '#efe3c8';

// Water with a stone lip: bright by day, lit from below at night, covered when nobody lives here.
function pool(p: Painter, x: number, y: number, w: number, d: number, z: number, st: Stage, turn: number): void {
  const on = live(p, st), dead = st.closed;
  p.flat(x - 0.022, y - 0.022, z + 0.004, w + 0.044, d + 0.044, on ? p.lit('#f4efe2', 0.9) : p.col('#fbf8f0'));
  p.flat(x, y, z + 0.005, w, d, on ? p.lit('#2fc3dd') : p.col(dead ? '#8fa3a8' : '#3ec6dc'));
  if (dead) return;
  p.flat(x + 0.03, y + 0.03, z + 0.006, w - 0.06, d - 0.06, on ? p.lit('#7fecf6') : p.col('#74dcea'));
  if (p.B >= 40) for (let k = 0; k < 7; k++) {
    const a = x + 0.03 + hash01(k, 1, 6) * (w - 0.12), b = y + 0.03 + hash01(k, 2, 6) * (d - 0.05) + 0.008 * sway(turn, k);
    p.line(a, b, z + 0.007, a + 0.06, b - 0.01, z + 0.007, 'rgba(255,255,255,0.75)', pen(p, 0.007));
  }
}

// Somebody out by the pool, or dancing: lit by the terrace, not by the night.
const PARTY = ['#ff5fa2', '#ffd23f', '#37d0e6', '#ff8a3c', '#a77bff', '#ffffff', '#5ee08a'];
function guest(p: Painter, x: number, y: number, z: number, k: number, arms: number): void {
  const g = ctx(p), H = 0.17 * p.zk, X = p.X(x, y), Y = p.Y(x, y, z), w = H * 0.16, ink = (h: string): string => flood(p, h, 1, 0.92);
  g.fillStyle = ink(['#2f3d55', '#f4f1ea', '#5d3a6b'][k % 3]); g.fillRect(X - w * 0.7, Y - H * 0.42, w * 1.4, H * 0.42);
  g.fillStyle = g.strokeStyle = ink(PARTY[k % 7]); g.fillRect(X - w, Y - H * 0.8, w * 2, H * 0.42);
  if (arms) { g.lineWidth = Math.max(0.8, H * 0.1); g.beginPath(); g.moveTo(X - w, Y - H * 0.74); g.lineTo(X - w * 2, Y - H * (arms > 1 ? 1.15 : 0.7)); g.moveTo(X + w, Y - H * 0.74); g.lineTo(X + w * 2, Y - H * 1.12); g.stroke(); }
  g.fillStyle = ink(['#f1c9a5', '#c68a5e', '#8d5a3b'][(k * 5) % 3]); g.beginPath(); g.arc(X, Y - H * 0.93, H * 0.14, 0, TAU); g.fill();
  g.fillStyle = ink(['#4b2e1c', '#e6c16a', '#2b2018', '#b5562c'][k & 3]); g.beginPath(); g.arc(X, Y - H * 0.96, H * 0.14, Math.PI, TAU); g.fill();
}

// Who is up on the terrace, as things to paint among the posts or ribs.
function terrace(p: Painter, v: number, z: number, st: Stage, turn: number): Thing[] {
  if (st.closed) return [];
  const out: Thing[] = [], at = (dx: number, dy: number, draw: (x: number, y: number) => void) => out.push([CX + dx, CY + dy, () => draw(CX + dx, CY + dy)]), step = Math.round(turn * 4);
  const swim = (dx: number, dy: number, k: number) => at(dx, dy, (x, y) => { const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), r = Math.max(1, 0.017 * p.B); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = pen(p, 0.008); g.beginPath(); g.ellipse(X, Y, r * 1.9, r * 0.8, 0, 0, TAU); g.stroke(); g.fillStyle = flood(p, '#e0a67c', 1, 0.9); g.beginPath(); g.arc(X, Y - r * 0.6, r, 0, TAU); g.fill(); g.fillStyle = flood(p, PARTY[k % 7], 1, 0.9); g.beginPath(); g.arc(X, Y - r * 0.8, r, Math.PI, TAU); g.fill(); });
  if (v === 0 && !st.event) for (const dx of [-0.1, 0.09]) at(dx, 0.15, (x, y) => {
    p.box(x - 0.032, y - 0.055, z + 0.01, 0.064, 0.13, 0.018, '#fbf8f0', { glow: live(p, st), top: '#ffffff' }); p.flat(x - 0.024, y - 0.03, z + 0.029, 0.048, 0.1, flood(p, LIVERY[0], 1.1, 0.8));
    if (st.busy && dx < 0) { p.line(x, y - 0.04, z + 0.045, x, y + 0.05, z + 0.04, flood(p, '#d99a6c', 1, 0.9), pen(p, 0.03, 1.4)); p.disc(x, y - 0.045, z + 0.05, 0.022, flood(p, '#e6c16a', 1, 0.9)); }
  });
  if (!st.busy) return out;
  const drift = 0.05 * Math.sin(turn * TAU);
  if (v === 0) swim(drift, -0.08, 0); else swim(drift * 0.8, 0.02, 0);
  if (!st.event) { if (v === 0) at(0.21, 0.0, (x, y) => guest(p, x, y, z, 5, 0)); else { at(0.12, 0.12, (x, y) => guest(p, x, y, z, 5, 1)); at(-0.12, 0.12, (x, y) => guest(p, x, y, z, 1, 0)); } return out; }
  const spots = v === 0 ? [[-0.2, 0.2], [-0.07, 0.17], [0.06, 0.2], [0.19, 0.17], [0.21, 0.02], [0.2, -0.13], [-0.21, 0.02], [-0.2, -0.14]] : [[0.17, 0], [0.12, 0.12], [0, 0.17], [-0.12, 0.12], [-0.17, 0], [-0.12, -0.12], [0.12, -0.12]];
  spots.forEach(([dx, dy], k) => at(dx, dy, (x, y) => guest(p, x, y, z + ((k + step) & 1 ? 0.014 : 0), k, (k + step) & 1 ? 2 : 1)));
  return out;
}

// The party seen from across the city: colored light sweeping up, and a mirror ball.
function lights(p: Painter, z: number, ball: number, turn: number): void {
  const g = ctx(p), step = Math.round(turn * 4) & 3, X = p.X(CX, CY);
  ['#ff4fa0', '#38d6ff', '#ffc93a', '#a56bff'].forEach((hex, k) => {
    const lean = (k - 1.5) * 0.2 + 0.09 * Math.sin((turn + k * 0.25) * TAU), Y = p.Y(CX, CY, z + 0.02), X1 = X + lean * p.B, Y1 = p.Y(CX, CY, z + 0.71), x0 = X + (k - 1.5) * 0.07 * p.B, w = 0.055 * p.B, rgb = parseInt(hex.slice(1), 16), at = (a: number): string => `rgba(${rgb >> 16},${(rgb >> 8) & 255},${rgb & 255},${a})`, grad = g.createLinearGradient(x0, Y, X1, Y1);
    grad.addColorStop(0, at(0.75)); grad.addColorStop(1, at(0)); g.fillStyle = grad; g.beginPath(); g.moveTo(x0 - 1, Y); g.lineTo(X1 - w, Y1); g.lineTo(X1 + w, Y1); g.lineTo(x0 + 1, Y); g.fill();
  });
  glowAt(p, CX, CY, z + 0.05, 0.5, ['#ff5fb0', '#4fdcff', '#ffcf4a', '#b57bff'][step], 0.6);
  const Y = p.Y(CX, CY, z + ball), R = 0.042 * p.B; p.line(CX, CY, z + ball, CX, CY, z + ball + 0.07, p.lit('#cfd6dc'), pen(p, 0.008));
  g.fillStyle = p.lit('#dfe9f2'); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
  if (p.B >= 40) for (let k = 0; k < 9; k++) { g.fillStyle = p.lit(PARTY[(k * 2 + step) % 7]); g.fillRect(X + ((k % 3) - 1) * R * 0.52 - R * 0.18, Y + (Math.floor(k / 3) - 1) * R * 0.52 - R * 0.18, R * 0.36, R * 0.36); }
}

// The white tower's lobby: a jewel box of clear glass in brass, under a thin marble roof.
function jewelBox(m: DistrictModel, st: Stage): void {
  const x = LX, y = LY, w = LW, d = LD, h = BASE - 0.05;
  m.mark(x, y, w, d, BASE);
  m.add(x - 0.05, y - 0.05, 0, x + w + 0.05, y + d + 0.05, BASE, (p) => {
    const on = live(p, st);
    p.box(x - 0.03, y - 0.03, 0, w + 0.06, d + 0.06, 0.03, '#f3ede0');
    p.box(x, y, 0.03, w, d, h - 0.03, '#b98a3c', { faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = q.shadeOf(s), n = 6, cw = (hi - lo) / n, glass: number[] = [], upper: number[] = [], bars: number[] = [], drape: number[] = [];
      for (let k = 0; k < n; k++) { const a = lo + k * cw + 0.008, b = lo + (k + 1) * cw - 0.008; glass.push(a, b, 0.045, 0.285); upper.push(a, b, 0.3, h - 0.012); if (s === 'n' && k !== 2) drape.push(a, b, 0.045, 0.285); }
      panes(q, s, pl, glass, on ? q.lit('#ffdc93') : q.col(st.closed ? '#5e6d75' : '#a9d3dc', f));
      panes(q, s, pl, upper, on ? q.lit('#ffeec0') : q.col(st.closed ? '#6c7a80' : '#c6e4e8', f));
      panes(q, s, pl, drape, on ? q.lit('#f3b562') : q.col(st.closed ? '#6b6a66' : '#efe3c8', f));
      if (q.B >= 40 && !st.closed) {
        // What's inside: a stair of marble, a tall vase and a chandelier.
        const dark = (hex: string): string => on ? q.lit(mix(hex, '#ffc46a', 0.35)) : q.col(hex, f), c = (lo + hi) / 2;
        if (s !== 's') { panes(q, s, pl, [c - 0.05, c + 0.05, 0.045, 0.1], dark('#8a5a3a')); panes(q, s, pl, [c - 0.012, c + 0.012, 0.1, 0.14], dark('#3b6fc4')); for (const [u, t] of [[-0.03, 0.17], [0.03, 0.17], [0, 0.195]]) { const [a, b] = onWall(s, pl, c + u); q.blob(a, b, t, 0.03, on ? '#7fb04f' : '#4f9a45'); } }
        bars.push(c - cw * 1.6, c - cw * 1.35, 0.235, 0.285, c + cw * 1.35, c + cw * 1.6, 0.235, 0.285);
        panes(q, s, pl, bars, on ? q.lit('#fff8dc') : q.col('#f7e6b4', f * 1.1));
      }
      if (s === 's') {
        // The door: tall, dark blue, with brass pulls.
        q.wall(s, pl, CX - 0.1, CX + 0.1, 0.03, 0.29, q.col(GOLD, f)); q.wall(s, pl, CX - 0.085, CX + 0.085, 0.03, 0.275, on ? q.lit('#fff0c4') : q.col(st.closed ? '#39464e' : '#24407f', f));
        if (on || !st.closed) panes(q, s, pl, [CX - 0.012, CX - 0.004, 0.03, 0.275, CX + 0.004, CX + 0.012, 0.03, 0.275], q.col(GOLD, f));
      }
      q.wall(s, pl, lo, hi, h - 0.012, h, q.col('#7d5a24', f));
    }) });
    if (on) for (const s of [p.left, p.right] as Side[]) { const [pl, lo, hi] = span(s, x, y, w, d), [a, b] = onWall(s, pl, (lo + hi) / 2); glowAt(p, a, b, 0.2, 0.62, '#ffcf80', 0.26); }
    p.box(x - 0.05, y - 0.05, h, w + 0.1, d + 0.1, 0.05, WHITE, { top: '#fbf8f0', faces: allSides((q, s) => { const [pl, lo, hi] = span(s, x - 0.05, y - 0.05, w + 0.1, d + 0.1); q.wall(s, pl, lo, hi, h, h + 0.014, on ? q.lit('#ffd98a') : q.col(BRASS, q.shadeOf(s))); }) });
    // A clipped hedge round the roof's edge, behind the marble.
    p.flat(x - 0.02, y - 0.02, BASE + 0.001, w + 0.04, d + 0.04, p.col('#8cc06a'));
    p.flat(x + 0.05, y + 0.05, BASE + 0.0015, w - 0.1, d - 0.1, p.col('#e9e0cd'));
  });
}

// ---- Bronze tower ---------------------------------------------------------------------------------

// A square with round corners, as a ring of points that begins mid-side.
const RING = 32;
function rounded(half: number, n = RING, power = 5): XY[] {
  return Array.from({ length: n }, (_, k) => { const a = (k + 0.5) / n * TAU, c = Math.cos(a), s = Math.sin(a), r = half / Math.pow(Math.abs(c) ** power + Math.abs(s) ** power, 1 / power); return [CX + c * r, CY + s * r] as const; });
}
const sheet = (p: Painter, a: XY, b: XY, z0: number, z1: number, fill: string) => p.poly([a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z1], fill);
// The part of a ring that faces the camera, as runs in order: [index, shade].
function facing(p: Painter, ring: readonly XY[]): [number, number][] {
  const all = ring.map((a, k) => { const b = ring[(k + 1) % ring.length]; return faceShade(p, b[1] - a[1], a[0] - b[0]); }), n = ring.length;
  let from = 0; while (from < n && !(all[from] !== null && all[(from + n - 1) % n] === null)) from++;
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) { const i = (from + k) % n, f = all[i]; if (f === null) break; out.push([i, f]); }
  return out;
}
// Adds a line round the front of a ring to the current path.
function girdle(p: Painter, ring: readonly XY[], front: readonly [number, number][], z: number): void {
  const g = ctx(p);
  [...front.map((q) => q[0]), (front[front.length - 1][0] + 1) % ring.length].forEach((i, k) => { const X = p.X(...ring[i]), Y = p.Y(...ring[i], z); if (k) g.lineTo(X, Y); else g.moveTo(X, Y); });
}

const STEPS = [[0.285, 10], [0.25, 10], [0.212, 8]] as const, RISE = 0.182;

function bronzeTower(m: DistrictModel, st: Stage, now: Showing): void {
  const top = BASE + 28 * RISE + 0.09;
  m.mark(CX - 0.28, CY - 0.28, 0.56, 0.56, BASE + 10 * RISE); m.mark(CX - 0.24, CY - 0.24, 0.48, 0.48, top);
  m.add(CX - 0.3, CY - 0.3, BASE, CX + 0.3, CY + 0.3, top, (p) => {
    const on = live(p, st), g = ctx(p);
    let z = BASE;
    STEPS.forEach(([half, floors], step) => {
      const ring = rounded(half), front = facing(p, ring), h = floors * RISE, z1 = z + h, X = p.X(CX, CY), Y0 = p.Y(CX, CY, z), Y1 = p.Y(CX, CY, z1);
      // Glass that takes the sky toward the top of each step.
      front.forEach(([i, f]) => {
        if (p.night) { sheet(p, ring[i], ring[(i + 1) % RING], z, z1, p.col('#24485a', 0.62)); return; }
        const grad = g.createLinearGradient(X, Y1, X, Y0);
        grad.addColorStop(0, p.col('#a5dbd8', f * 1.04)); grad.addColorStop(0.5, p.col('#5fa5ac', f)); grad.addColorStop(1, p.col('#3d7c8a', f));
        sheet(p, ring[i], ring[(i + 1) % RING], z, z1, grad as unknown as string);
      });
      if (p.B >= 32) {
        g.fillStyle = p.night ? p.col('#7d8894', 0.55) : p.col('#dcd3bb', 0.86); g.beginPath();
        for (let r = 0; r < floors; r++) for (let j = 0; j + 1 < front.length; j += 2) {
          const id = step * 311 + r * 29 + front[j][0], a = ring[front[j][0]], b = ring[(front[j][0] + 2) % RING], t0 = z + (r + 0.45) * RISE, t1 = z + (r + 1) * RISE;
          if (hash01(id, 4, 8) > 0.15) continue;
          g.moveTo(p.X(...a), p.Y(...a, t0)); g.lineTo(p.X(...b), p.Y(...b, t0)); g.lineTo(p.X(...b), p.Y(...b, t1)); g.lineTo(p.X(...a), p.Y(...a, t1));
        }
        g.fill();
      }
      if (on) {
        const home = (r: number, j0: number, j1: number) => { for (let j = j0; j < j1; j++) sheet(p, ring[front[j][0]], ring[(front[j][0] + 1) % RING], z + r * RISE, z + (r + 1) * RISE, p.lit(j % 4 < 2 ? '#ffdc92' : '#ffcf74')); };
        if (step === 2) { home(floors - 1, 0, front.length); home(floors - 2, 0, front.length); }
        if (step === 1) {
          home(3, 4, 6);
          const a = ring[front[4][0]], b = ring[(front[5][0] + 1) % RING], t = [0.25, 0.4, 0.62, 0.4][now.frame], at = (q: number): XY => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], z0 = z + 3 * RISE + 0.02;
          if (p.B >= 64) { sheet(p, at(t - 0.13), at(t + 0.13), z0, z0 + 0.065, p.lit('#7a4a2c')); sheet(p, at(t - 0.07), at(t + 0.07), z0 + 0.065, z0 + 0.092, p.lit('#7a4a2c')); }
        }
      }
      // Bronze floors, and fins from foot to head.
      g.strokeStyle = p.col('#8a5530', 0.88); g.lineWidth = pen(p, 0.021, 0.8); g.beginPath();
      for (let r = 0; r < floors; r++) girdle(p, ring, front, z + r * RISE + 0.012);
      g.stroke();
      for (const big of [false, true]) {
        g.strokeStyle = p.col(big ? '#e0a062' : '#a96d3a'); g.lineWidth = pen(p, big ? 0.02 : 0.014); g.beginPath();
        for (const i of [...front.map((q) => q[0]), (front[front.length - 1][0] + 1) % RING]) if (i % 4 === 0 === big && i % 2 === 0) { const [a, b] = ring[i]; g.moveTo(p.X(a, b), p.Y(a, b, z)); g.lineTo(p.X(a, b), p.Y(a, b, z1)); }
        g.stroke();
      }
      if (on && step === 0) {
        const grad = g.createLinearGradient(0, Y0, 0, p.Y(CX, CY, z + 1.4)); grad.addColorStop(0, 'rgba(255,190,104,0.6)'); grad.addColorStop(0.3, 'rgba(255,190,104,0.22)'); grad.addColorStop(1, 'rgba(255,190,104,0)');
        front.forEach(([i]) => sheet(p, ring[i], ring[(i + 1) % RING], z, z + 1.4, grad as unknown as string));
      }
      // A gold band and a narrow terrace where it steps in.
      prism(p, rounded(half + 0.014).flat(), z1, z1 + 0.03, on && step === 2 ? '#f6c55e' : GOLD, step < 2 ? '#e8cf9a' : '#c98f4a');
      z = z1 + 0.03;
    });
    if (on) glowAt(p, CX, CY, top - 0.2, 0.6, '#ffcf7a', 0.36);
  });
  coronet(m, top, st, now);
}

// The crown: gold ribs flaring out from a band, a ball on each, and the pool inside.
function coronet(m: DistrictModel, z: number, st: Stage, { turn }: Showing): void {
  const r0 = 0.2, r1 = 0.29, n = 12;
  m.mark(CX - 0.24, CY - 0.24, 0.48, 0.48, z + 0.4);
  m.add(CX - 0.3, CY - 0.3, z, CX + 0.3, CY + 0.3, z + 0.7, (p) => {
    const on = live(p, st), ink = (hex: string, f = 1): string => on ? p.lit(hex, f) : p.col(hex, f);
    p.disc(CX, CY, z + 0.003, 0.205, on ? flood(p, '#e2b183', 1, 0.8) : p.col('#e2b183'));
    if (!st.closed) { p.disc(CX, CY, z + 0.005, 0.15, on ? p.lit('#f7f1e2') : p.col('#fbf8f0')); p.disc(CX, CY, z + 0.006, 0.135, on ? p.lit('#2fc3dd') : p.col('#3ec6dc')); p.disc(CX + 0.008 * sway(turn, 2), CY, z + 0.007, 0.095, on ? p.lit('#8af0f8') : p.col('#7fe0ec')); }
    else { p.disc(CX, CY, z + 0.005, 0.15, p.col('#e4ddcc')); p.disc(CX, CY, z + 0.006, 0.135, p.col('#8fa3a8')); }
    const rib = (k: number): Thing => {
      const a = (k + 0.5) / n * TAU, c = Math.cos(a), s = Math.sin(a), tall = k % 2 === 0, h = tall ? 0.42 : 0.28, r = tall ? r1 : r0 + (r1 - r0) * 0.66;
      return [CX + c * r0, CY + s * r0, () => {
        const f = 0.82 + 0.3 * (0.5 + 0.5 * Math.cos(a + 2.4 - (p.rot & 3) * Math.PI / 2)), t = 0.036, v: number[] = [];
        for (const [q, w, zz] of [[r0, -t, 0], [r0, t, 0], [r, 0, h]] as const) v.push(CX + c * q - s * w, CY + s * q + c * w, z + zz);
        p.poly(v, ink(on ? '#ffc65a' : '#e9b548', f));
        const X = CX + c * r, Y = CY + s * r, R = tall ? 0.026 : 0.019;
        if (on) { glowAt(p, X, Y, z + h, 0.07, '#ffc860', 0.55); p.disc(X, Y, z + h + 0.008, R, p.lit('#fff6cf')); } else p.blob(X, Y, z + h + 0.008, R, '#f7d27a');
      }];
    };
    const ribs = Array.from({ length: n }, (_, k) => rib(k));
    inDepth(p, [...ribs, ...terrace(p, 1, z, st, turn)]);
    if (on && st.event) lights(p, z, 0.36, turn);
    const band = rounded(0.212, RING, 2.6), front = facing(p, band);
    front.forEach(([i, f]) => sheet(p, band[i], band[(i + 1) % RING], z, z + 0.055, ink(i % 5 === 2 ? '#fff0b4' : GOLD, on ? 0.75 + f * 0.3 : f * 1.1)));
    if (on) glowAt(p, CX, CY, z + 0.18, 0.62, '#ffd070', 0.4);
  });
}

// The bronze tower's lobby: a round-cornered drum of tall glass between bronze blades.
function drum(m: DistrictModel, st: Stage): void {
  const h = BASE - 0.06;
  m.mark(CX - 0.46, CY - 0.42, 0.92, 0.84, BASE);
  m.add(CX - 0.5, CY - 0.48, 0, CX + 0.5, CY + 0.48, BASE, (p) => {
    const on = live(p, st), n = 32, plan = (half: number): XY[] => rounded(half, n, 3.4), ring = plan(0.42), front = facing(p, ring);
    prism(p, plan(0.46).flat(), 0, 0.03, '#d8c3a0', '#ead9b8');
    front.forEach(([i, f]) => {
      const a = ring[i], b = ring[(i + 1) % n], door = i >= 6 && i < 9;
      sheet(p, a, b, 0.03, h, on ? p.lit(door ? '#fff2cc' : i % 6 < 3 ? '#ffd88c' : '#ffcb74') : p.col(st.closed ? '#59666c' : door ? '#d8eef0' : '#8fc4cb', f));
      if (!st.closed && !door && p.B >= 40) { sheet(p, a, b, 0.03, 0.12, on ? p.lit('#d98f45') : p.col('#7a4b34', f)); if (i % 6 === 1) sheet(p, a, b, 0.24, 0.3, on ? p.lit('#fff9e0') : p.col('#ffe9ae', f)); }
      sheet(p, a, b, h - 0.05, h, p.col('#8a5530', f));
    });
    front.forEach(([i, f]) => { if (i % 2 === 0) { const [x, y] = ring[i]; p.line(x, y, 0.03, x, y, h, p.col('#b5763f', f * 1.05), pen(p, 0.018)); } });
    if (on) glowAt(p, CX, CY + 0.1, 0.2, 0.8, '#ffc877', 0.3);
    const roof = plan(0.48);
    front.forEach(([i, f]) => sheet(p, roof[i], roof[(i + 1) % n], h, h + 0.018, on ? p.lit('#ffd88c') : p.col(GOLD, f)));
    prism(p, roof.flat(), h + 0.018, BASE, BRONZE, '#c98f5e');
    p.poly(plan(0.44).flatMap(([a, b]) => [a, b, BASE + 0.001]), p.col('#7fb562'));
    p.poly(plan(0.36).flatMap(([a, b]) => [a, b, BASE + 0.0015]), p.col('#e6cfa6'));
  });
}

// ---- Out front ------------------------------------------------------------------------------------

// What each address dresses its doorman, its canopy and its dogs in.
const LIVERY = ['#2f5fe0', '#0f8f68'] as const, RED = '#d8202f', FRONT = [0.99, 1] as const;

// The doorman, drawn a head taller than anyone he opens the door for: long coat, gold braid, top hat.
function doorman(p: Painter, x: number, y: number, z: number, coat: string, pose: 'stand' | 'greet' | 'lead', side = 1): [number, number] {
  const g = ctx(p), H = 0.3 * p.zk, X = p.X(x, y), Y = p.Y(x, y, z), ink = (hex: string, f = 1): string => flood(p, hex, f, 0.62), gold = ink('#ffd257');
  const quad = (pts: readonly number[], fill: string): void => { g.fillStyle = fill; g.beginPath(); for (let k = 0; k < pts.length; k += 2) g.lineTo(X + pts[k] * H, Y - pts[k + 1] * H); g.fill(); };
  if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.25)'; g.beginPath(); g.ellipse(X + H * 0.14, Y, H * 0.22, H * 0.08, 0, 0, TAU); g.fill(); }
  quad([-0.09, 0.2, 0.09, 0.2, 0.09, 0, -0.09, 0], ink('#1d2230'));
  quad([-0.13, 0.66, 0.13, 0.66, 0.18, 0.13, -0.18, 0.13], ink(coat)); quad([0.02, 0.66, 0.13, 0.66, 0.18, 0.13, 0.04, 0.13], ink(coat, 0.82));
  quad([-0.18, 0.165, 0.18, 0.165, 0.18, 0.13, -0.18, 0.13], gold); quad([-0.145, 0.42, 0.145, 0.42, 0.15, 0.375, -0.15, 0.375], gold);
  if (p.B >= 56) for (const b of [0.6, 0.53, 0.46]) quad([-0.045, b, -0.015, b, -0.015, b - 0.03, -0.045, b - 0.03, -0.045, b], gold);
  quad([-0.18, 0.675, -0.07, 0.675, -0.07, 0.635, -0.18, 0.635], gold); quad([0.07, 0.675, 0.18, 0.675, 0.18, 0.635, 0.07, 0.635], gold);
  // Arms, ending in white gloves.
  const arms: readonly (readonly number[])[] = pose === 'lead' ? [[0.13 * side, 0.61, 0.34 * side, 0.45], [-0.14 * side, 0.61, -0.17 * side, 0.36]] : pose === 'greet' ? [[0.13 * side, 0.61, 0.32 * side, 0.68, 0.17 * side, 0.88], [-0.14 * side, 0.61, -0.18 * side, 0.36]] : [[0.14, 0.61, 0.18, 0.36], [-0.14, 0.61, -0.18, 0.36]];
  g.lineCap = 'round'; let hand: [number, number] = [X, Y];
  arms.forEach((a, i) => {
    g.strokeStyle = ink(coat, 0.9); g.lineWidth = H * 0.085; g.beginPath(); for (let k = 0; k < a.length; k += 2) g.lineTo(X + a[k] * H, Y - a[k + 1] * H); g.stroke();
    const e: [number, number] = [X + a[a.length - 2] * H, Y - a[a.length - 1] * H]; if (!i) hand = e;
    g.fillStyle = ink('#ffffff'); g.beginPath(); g.arc(e[0], e[1], H * 0.05, 0, TAU); g.fill();
  });
  g.lineCap = 'butt';
  g.fillStyle = ink('#e9b78e'); g.beginPath(); g.arc(X, Y - H * 0.76, H * 0.1, 0, TAU); g.fill();
  if (p.B >= 80) { g.fillStyle = ink('#f4f1ea'); g.fillRect(X - H * 0.05, Y - H * 0.75, H * 0.1, H * 0.025); }
  quad([-0.15, 0.835, 0.15, 0.835, 0.15, 0.805, -0.15, 0.805], ink(mix(coat, '#101526', 0.35))); quad([-0.095, 1.02, 0.095, 1.02, 0.085, 0.83, -0.085, 0.83], ink(mix(coat, '#101526', 0.2))); quad([-0.088, 0.875, 0.088, 0.875, 0.085, 0.835, -0.085, 0.835], gold);
  return hand;
}

// A small white dog in a buttoned coat, side on, trotting toward the street. Returns its collar.
function lapdog(p: Painter, x: number, y: number, fur: string, coat: string, way: number, step: number, k: number): () => [number, number] {
  const g = ctx(p), u = 0.165 * p.B, X = p.X(x, y), hop = (k + step) & 1 ? 0.03 : 0, Y = p.Y(x, y, 0.004), ink = (hex: string, f = 1): string => flood(p, hex, f, 0.68);
  const at = (a: number, b: number): [number, number] => [X + way * a * u, Y - (b + hop) * u];
  const ball = (a: number, b: number, rx: number, ry: number, fill: string, tilt = 0): void => { g.fillStyle = fill; g.beginPath(); g.ellipse(...at(a, b), rx * u, ry * u, tilt * way, 0, TAU); g.fill(); };
  if (!p.night) { g.fillStyle = 'rgba(60,8,14,0.35)'; g.beginPath(); g.ellipse(X, Y, u * 0.42, u * 0.12, 0, 0, TAU); g.fill(); }
  g.strokeStyle = ink(fur, 0.86); g.lineCap = 'round'; g.lineWidth = u * 0.1; g.beginPath();
  for (const [i, a] of [-0.24, -0.14, 0.14, 0.24].entries()) { const s = ((i + step + k) & 1 ? 0.07 : -0.05); g.moveTo(...at(a, 0.24)); g.lineTo(X + way * (a + s) * u, Y - u * 0.03); }
  g.stroke();
  g.strokeStyle = ink(fur); g.lineWidth = u * 0.13; g.beginPath(); g.moveTo(...at(-0.3, 0.4)); g.quadraticCurveTo(...at(-0.5, 0.5), ...at(-0.4, 0.68 + ((step + k) & 1 ? 0.05 : 0))); g.stroke(); g.lineCap = 'butt';
  ball(0, 0.33, 0.36, 0.17, ink(fur)); ball(-0.04, 0.37, 0.29, 0.18, ink(coat));
  ball(0.19, 0.42, 0.05, 0.17, ink('#ffd257'), -0.35);
  ball(0.36, 0.6, 0.185, 0.17, ink(fur, 1.02)); ball(0.5, 0.54, 0.1, 0.075, ink(fur, 0.97)); ball(0.58, 0.56, 0.035, 0.032, ink('#23201d')); ball(0.41, 0.63, 0.028, 0.03, ink('#23201d')); ball(0.24, 0.6, 0.07, 0.13, ink(mix(fur, '#b98a5a', 0.45)), 0.25);
  return () => at(0.22, 0.5);
}

// The gag: three dogs out for a walk on their own red carpet.
function dogWalk(m: DistrictModel, coat: string, frame: number): void {
  m.add(0.46, 1.32, 0, 1.26, 1.72, 0.34, (p) => {
    const way = p.X(CX, 2) > p.X(CX, 0) ? 1 : -1, dogs = [[0.6, 1.62, '#ffffff'], [0.88, 1.66, '#fff3dc'], [1.15, 1.62, '#ffffff']] as const, mx = 0.89, my = 1.43;
    let hand: [number, number] = [0, 0]; const collars: (() => [number, number])[] = [];
    inDepth(p, [[mx, my, () => { hand = doorman(p, mx, my, 0.004, coat, 'lead', way); }], ...dogs.map(([x, y, fur], k): Thing => [x, y, () => { collars.push(lapdog(p, x, y, fur, coat, way, frame, k)); }])]);
    const g = ctx(p); g.strokeStyle = flood(p, '#ffe9a8', 1, 0.8); g.lineWidth = pen(p, 0.008, 0.8); g.beginPath();
    for (const c of collars) { const [x, y] = c(); g.moveTo(...hand); g.quadraticCurveTo((hand[0] + x) / 2, (hand[1] + y) / 2 + 0.03 * p.B, x, y); }
    g.stroke();
  });
}

// Brass posts and a velvet rope across the end of the carpet.
function ropes(m: DistrictModel, y: number, xs: readonly number[], rope: string): void {
  const h = 0.17;
  m.add(xs[0] - 0.025, y - 0.025, 0, xs[xs.length - 1] + 0.025, y + 0.025, h + 0.03, (p) => {
    const hang = (x0: number, x1: number): void => { const v: number[] = []; for (let j = 0; j <= 8; j++) { const t = j / 8; v.push(x0 + (x1 - x0) * t, y, h - 0.025 - 0.075 * 4 * t * (1 - t)); } p.strokePoly(v, flood(p, rope, 0.7, 0.6), pen(p, 0.032, 1.6), false); p.strokePoly(v.map((c, j) => (j % 3 === 2 ? c + 0.006 : c)), flood(p, rope, 1.12, 0.7), pen(p, 0.018, 1), false); };
    for (let k = 0; k + 1 < xs.length; k++) hang(xs[k], xs[k + 1]);
    for (const x of xs) { p.disc(x, y, 0.006, 0.034, flood(p, '#b98a2c')); p.line(x, y, 0, x, y, h, flood(p, '#e9b548', 1, 0.7), pen(p, 0.02, 1.2)); p.disc(x, y, h + 0.012, 0.024, flood(p, '#ffe08a', 1, 0.85)); }
  });
}

// The white tower's canopy: a barrel of blue canvas on brass poles, from the door to the curb.
function barrel(m: DistrictModel, st: Stage): void {
  const y0 = FRONT[0], y1 = y0 + 0.3, r = 0.135, zb = 0.235, rise = 0.115, blue = LIVERY[0];
  m.add(CX - r, y0, 0, CX + r, y1, zb + rise + 0.01, (p) => {
    const on = live(p, st), n = 8, at = (k: number): [number, number] => { const a = Math.PI * (1 - k / n); return [CX + Math.cos(a) * r, zb + Math.sin(a) * rise]; }, ink = (h: string, f = 1): string => on ? flood(p, h, f, 0.55) : p.col(h, f);
    const poles: Thing[] = [-1, 1].map((s) => [CX + s * (r - 0.012), y1 - 0.012, () => p.line(CX + s * (r - 0.012), y1 - 0.012, 0, CX + s * (r - 0.012), y1 - 0.012, zb, ink(GOLD), pen(p, 0.018, 1))]);
    inDepth(p, poles);
    if (on) glowAt(p, CX, y1 - 0.1, 0.1, 0.34, '#ffdc9a', 0.5);
    inDepth(p, Array.from({ length: n }, (_, k): Thing => { const [xa, za] = at(k), [xb, zb1] = at(k + 1), mid = (k + 0.5) / n, f = 0.7 + 0.42 * Math.sin(mid * Math.PI) * (p.X(0, 1) < p.X(1, 1) ? 1.05 - mid * 0.25 : 0.8 + mid * 0.25);
      return [(xa + xb) / 2, y0, () => { p.poly([xa, y0, za, xa, y1, za, xb, y1, zb1, xb, y0, zb1], ink(blue, f)); p.poly([xa, y1 - 0.035, za + 0.001, xa, y1 - 0.018, za + 0.001, xb, y1 - 0.018, zb1 + 0.001, xb, y1 - 0.035, zb1 + 0.001], ink('#ffd257', f)); }]; }));
    for (const s of ['e', 'w'] as const) if (p.visible(s)) { const X = s === 'e' ? CX + r : CX - r; p.wall(s, X, y0, y1, zb - 0.045, zb, ink(blue, p.shadeOf(s))); p.wall(s, X, y0, y1, zb - 0.045, zb - 0.032, ink('#ffd257', p.shadeOf(s))); }
    if (p.visible('s')) {
      const v: number[] = []; for (let k = 0; k <= n; k++) { const [x, z] = at(k); v.push(x, y1, z); }
      p.poly([...v, CX + r, y1, zb - 0.045, CX - r, y1, zb - 0.045], ink(blue, p.shadeOf('s') * 1.08)); p.strokePoly(v, ink('#ffd257'), pen(p, 0.014), false);
      p.wall('s', y1, CX - r, CX + r, zb - 0.045, zb - 0.03, ink('#ffd257'));
      // A crest: a gold diamond.
      p.poly([CX, y1, zb + 0.085, CX + 0.034, y1, zb + 0.04, CX, y1, zb - 0.005, CX - 0.034, y1, zb + 0.04], ink('#ffe08a'));
    }
  });
  m.shade(CX - r, y0, 2 * r, y1 - y0, 0.3);
}

// The bronze tower's: one thin petal of bronze, lit along its edge.
function petalRoof(m: DistrictModel, st: Stage): void {
  const y0 = FRONT[1], z = 0.3, a = 0.25, d = 0.3, out: number[] = [CX - a, y0, CX + a, y0];
  for (let k = 1; k < 12; k++) { const t = k / 12 * Math.PI; out.push(CX + Math.cos(t) * a, y0 + Math.sin(t) * d); }
  m.add(CX - a, y0, 0, CX + a, y0 + d, z + 0.045, (p) => {
    const on = live(p, st);
    inDepth(p, [-1, 1].map((s): Thing => [CX + s * 0.13, y0 + 0.2, () => p.line(CX + s * 0.13, y0 + 0.2, 0, CX + s * 0.13, y0 + 0.2, z, on ? flood(p, GOLD, 1, 0.7) : p.col(GOLD), pen(p, 0.018, 1))]));
    if (on) glowAt(p, CX, y0 + 0.16, 0.14, 0.4, '#ffd48a', 0.5);
    if (!on) prism(p, out, z, z + 0.02, '#ffe2a4');
    if (on) for (let k = 1; k < out.length / 2; k++) { const i = 2 * k, j = (2 * k + 2) % out.length; if (faceShade(p, out[j + 1] - out[i + 1], out[i] - out[j]) !== null) p.poly([out[i], out[i + 1], z, out[j], out[j + 1], z, out[j], out[j + 1], z + 0.02, out[i], out[i + 1], z + 0.02], p.lit('#ffe6ac')); }
    prism(p, out, z + 0.02, z + 0.045, '#b5763f', '#d29a62');
    p.poly(out.flatMap((c, k) => (k % 2 ? [y0 + 0.02 + (c - y0) * 0.8, z + 0.046] : [CX + (c - CX) * 0.8])), p.col('#e4b57e'));
  });
  m.shade(CX - a * 0.8, y0, a * 1.6, d * 0.85, 0.3);
}

// A long, long car, its nose to the street.
function limousine(m: DistrictModel, x: number, y: number, hex: string, st: Stage): void {
  const L = 0.92, W = 0.19, x0 = x - W / 2, y0 = y - L / 2;
  m.shade(x0, y0, W, L, 0.14);
  m.add(x0, y0, 0, x0 + W, y0 + L, 0.19, (p) => {
    const on = live(p, st), dark = hex < '#80', chrome = '#dfe5e9', ink = (h: string, f = 1): string => on ? flood(p, h, f, 0.35) : p.col(h, f), gloss = dark ? '#3a4152' : '#ffffff';
    p.box(x0, y0, 0.032, W, L, 0.06, on ? mix(hex, '#141b38', dark ? 0 : 0.35) : hex, { glow: on, top: on ? mix(gloss, '#141b38', 0.4) : gloss, faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x0, y0, W, L), f = q.shadeOf(s);
      if (s === 'e' || s === 'w') {
        q.wall(s, pl, lo + 0.01, hi - 0.01, 0.058, 0.064, ink(chrome, f)); q.wall(s, pl, lo, hi, 0.032, 0.042, ink('#0d0f13', f));
        for (const u of [lo + 0.15, hi - 0.14]) { const g = ctx(q), [a, b] = onWall(s, pl, u), X = q.X(a, b), Y = q.Y(a, b, 0.036), R = 0.036 * q.zk; g.fillStyle = q.col('#15171b'); g.beginPath(); g.ellipse(X, Y, R * 0.86, R, 0, 0, TAU); g.fill(); g.fillStyle = ink(chrome, f); g.beginPath(); g.ellipse(X, Y, R * 0.46, R * 0.54, 0, 0, TAU); g.fill(); }
      } else {
        q.wall(s, pl, lo + 0.05, hi - 0.05, 0.05, 0.08, ink(chrome, f)); q.wall(s, pl, lo, hi, 0.032, 0.042, ink(chrome, f));
        for (const u of [lo + 0.026, hi - 0.026]) q.wall(s, pl, u - 0.017, u + 0.017, 0.054, 0.08, s === 's' ? (on ? q.lit('#fff6cf') : q.col('#fdf6dc', f)) : on ? q.lit('#ff4a3a') : q.col('#c22f2a', f));
      }
    }) });
    // The cabin runs nearly the whole way.
    const cy0 = y0 + 0.13, cl = L - 0.36, cx0 = x0 + 0.014, cw = W - 0.028;
    p.box(cx0, cy0, 0.092, cw, cl, 0.066, '#26323e', { top: on ? mix(gloss, '#141b38', 0.4) : gloss, faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, cx0, cy0, cw, cl), f = q.shadeOf(s), n = 5, w = (hi - lo) / n;
      if (s === 'e' || s === 'w') for (let k = 0; k < n; k++) q.wall(s, pl, lo + k * w + 0.008, lo + (k + 1) * w - 0.004, 0.1, 0.148, on && k < 4 ? q.lit(k % 2 ? '#e8a55a' : '#ffc67a') : q.col('#6f97ad', f));
      else q.wall(s, pl, lo + 0.012, hi - 0.012, 0.098, 0.15, on ? q.col('#5d7688') : q.col('#86b2c6', f));
      q.wall(s, pl, lo, hi, 0.15, 0.158, ink(hex, f));
    }) });
    if (on) { glowAt(p, x, y0 + L, 0.06, 0.2, '#fff3c0', 0.55); glowAt(p, x, y0, 0.06, 0.12, '#ff5a44', 0.4); }
  });
}

// ---- Garden and guests ----------------------------------------------------------------------------

const part = (m: DistrictModel, x: number, y: number, r: number, z: number, h: number, draw: (p: Painter) => void): void => m.add(x - r, y - r, z, x + r, y + r, z + h, draw);

function topiary(m: DistrictModel, x: number, y: number, s: number, pot: string): void {
  part(m, x, y, 0.045 * s, 0, 0.36 * s, (p) => {
    p.box(x - 0.035 * s, y - 0.035 * s, 0, 0.07 * s, 0.07 * s, 0.065 * s, pot);
    p.line(x, y, 0.06 * s, x, y, 0.3 * s, p.col('#6b4a2f'), pen(p, 0.012));
    for (const [z, r] of [[0.115, 0.058], [0.21, 0.046], [0.285, 0.033]]) p.blob(x, y, z * s, r * s, '#4a9a48');
  });
  m.softShadow(x, y, 0.05 * s, 0.3 * s);
}
function cypress(m: DistrictModel, x: number, y: number, h: number): void {
  part(m, x, y, 0.045, 0, h, (p) => {
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, 0), T = h * p.zk, R = 0.052 * p.B, grad = g.createLinearGradient(X - R, 0, X + R, 0);
    grad.addColorStop(0, p.col('#5fa457')); grad.addColorStop(0.45, p.col('#3f8547')); grad.addColorStop(1, p.col('#285c35')); g.fillStyle = grad;
    g.beginPath(); g.moveTo(X, Y - T); g.quadraticCurveTo(X + R * 1.35, Y - T * 0.4, X + R * 0.7, Y - T * 0.03); g.quadraticCurveTo(X, Y + T * 0.03, X - R * 0.7, Y - T * 0.03); g.quadraticCurveTo(X - R * 1.35, Y - T * 0.4, X, Y - T); g.fill();
  });
  m.softShadow(x, y, 0.05, h * 0.8);
}
function boxHedge(m: DistrictModel, x: number, y: number, w: number, d: number, h = 0.07): void { m.box(x, y, 0, w, d, h, '#4c9146', { top: '#68b058' }); }

function garden(m: DistrictModel, v: number, st: Stage, turn: number): void {
  if (v === 0) {
    boxHedge(m, 0.06, 0.08, 0.05, 0.98); for (const y of [0.18, 0.45, 0.72, 0.99]) topiary(m, 0.21, y, 1, '#fbf8f0');
    // A knot garden round one tall topiary.
    const x = 0.06, y = 1.15, w = 0.38, d = 0.58, t = 0.045;
    boxHedge(m, x, y, w, t); boxHedge(m, x, y + t, t, d - 2 * t); boxHedge(m, x + w - t, y + t, t, d - 2 * t); boxHedge(m, x, y + d - t, w, t);
    m.add(x + t, y + t, 0, x + w - t, y + d - t, 0.03, (p) => {
      p.flat(x + t, y + t, 0.004, w - 2 * t, d - 2 * t, p.col('#8a6a4c'));
      if (p.B >= 32) for (let k = 0; k < 24; k++) { const a = x + t + 0.03 + (k % 4) * 0.077, b = y + t + 0.035 + Math.floor(k / 4) * 0.084; if (Math.abs(b - y - d / 2) > 0.06) p.disc(a, b, 0.02, 0.032, p.col(Math.floor(k / 4) % 2 ? '#ffffff' : '#7f9cf5')); }
    });
    topiary(m, x + w / 2, y + d / 2, 1.5, '#fbf8f0');
    return;
  }
  for (const y of [0.12, 0.34, 0.56, 0.78, 1.0]) cypress(m, 0.2, y, 0.5);
  // A gold ring standing in still water.
  const x = 0.07, y = 1.17, w = 0.36, d = 0.54, cx = x + w / 2, cy = y + d / 2;
  m.add(x, y, 0, x + w, y + d, 0.045, (p) => {
    p.box(x, y, 0, w, d, 0.04, '#f3e6cb'); const on = live(p, st);
    p.flat(x + 0.03, y + 0.03, 0.041, w - 0.06, d - 0.06, on ? p.lit('#2794ad') : p.col(st.closed ? '#8fa3a8' : '#58b9cb')); if (!st.closed) p.flat(x + 0.07, y + 0.08, 0.042, w - 0.14, d - 0.16, on ? p.lit('#5fd3df') : p.col('#7fd2dd'));
    if (p.B >= 48) for (let k = 0; k < 5; k++) { const a = x + 0.06 + hash01(k, 1, 3) * (w - 0.2), b = y + 0.06 + hash01(k, 2, 3) * (d - 0.12); p.line(a, b, 0.043, a + 0.07 + 0.012 * sway(turn, k), b, 0.043, 'rgba(255,255,255,0.6)', pen(p, 0.007)); }
  });
  m.add(cx - 0.02, cy - 0.17, 0.045, cx + 0.02, cy + 0.17, 0.42, (p) => {
    const hoop = (r: number, dx: number): number[] => Array.from({ length: 22 }, (_, k) => { const a = k / 22 * TAU; return [cx + dx, cy + Math.cos(a) * r, 0.215 + Math.sin(a) * r]; }).flat(), on = live(p, st);
    p.strokePoly(hoop(0.15, -0.008), on ? p.lit('#b97a2a') : p.col('#a87428'), pen(p, 0.05, 1.6), true); p.strokePoly(hoop(0.15, 0.008), on ? p.lit('#f0b850') : p.col('#f2bf55'), pen(p, 0.036, 1.4), true); p.strokePoly(hoop(0.156, 0.012), on ? p.lit('#fff0b8') : p.col('#fff0c0'), pen(p, 0.01), true);
  });
}

// Somebody has come home: a chauffeur at the car, a lady in furs and a brass cart of trunks.
function arrivals(m: DistrictModel, v: number, { turn }: Showing): void {
  m.add(1.46, 1.42, 0, 1.52, 1.48, 0.22, (p) => figure(p, 1.49, 1.45, 0, 5, { h: 0.21, shirt: '#2b3040', legs: '#1b1e28', hat: '#14161d' }));
  const x = 1.31, y = 1.42, coat = v ? '#fdf3e0' : '#ffffff';
  m.add(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 0.27, (p) => {
    const g = ctx(p), H = 0.23 * p.zk, X = p.X(x, y), Y = p.Y(x, y, 0), ink = (h: string, f = 1): string => flood(p, h, f, 0.6);
    figure(p, x, y, 0, 6, { h: 0.23, shirt: coat, legs: '#c6304a' });
    g.fillStyle = ink(coat); g.beginPath(); g.moveTo(X - H * 0.13, Y - H * 0.74); g.lineTo(X + H * 0.13, Y - H * 0.74); g.lineTo(X + H * 0.23, Y - H * 0.2); g.lineTo(X - H * 0.23, Y - H * 0.2); g.fill();
    g.fillStyle = ink('#c6304a'); g.beginPath(); g.ellipse(X, Y - H * 0.95, H * 0.25, H * 0.075, -0.18, 0, TAU); g.fill(); g.beginPath(); g.arc(X, Y - H * 0.98, H * 0.12, Math.PI, TAU); g.fill();
  });
  const cx = 1.3, cy = 1.17 + 0.012 * sway(turn, 2);
  m.add(cx - 0.065, 1.07, 0, cx + 0.065, 1.27, 0.31, (p) => {
    const ink = (h: string, f = 1): string => flood(p, h, f, 0.6), a = 0.055, b = 0.08, lw = pen(p, 0.014, 0.9), arch = (s: number): void => { const pts: number[] = []; for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI; pts.push(cx + s * a, cy + Math.cos(t) * b, 0.17 + Math.sin(t) * 0.12); } p.strokePoly([cx + s * a, cy + b, 0.04, ...pts, cx + s * a, cy - b, 0.04], ink('#f0bf4f'), lw, false); };
    const back = depth(p, 1, 0) > depth(p, 0, 0) ? -1 : 1; arch(back);
    p.box(cx - a, cy - b, 0.03, 2 * a, 2 * b, 0.014, '#b03040');
    p.box(cx - a + 0.01, cy - b + 0.01, 0.044, 2 * a - 0.02, 2 * b - 0.02, 0.06, '#8a4f2c', { top: '#b8743f' }); p.box(cx - a + 0.018, cy - b + 0.02, 0.104, 2 * a - 0.036, 0.085, 0.045, '#d9b06a'); p.box(cx - 0.025, cy - 0.04, 0.149, 0.05, 0.05, 0.035, '#e98ab0');
    arch(-back);
  });
}

// ---- The building ---------------------------------------------------------------------------------

function ground(p: Painter, v: number, st: Stage, scene: number): void {
  const gag = scene === 1 && !st.closed, y0 = FRONT[v] - 0.05, ink = (hex: string, f = 1): string => st.closed ? p.col(hex, f) : flood(p, hex, f, 0.42);
  // Slabs, the drive with its pale curbs, and the carpet from the door.
  const joint = p.rgba(v ? '#b99a6a' : '#b7ad9b', 0.55), lw = pen(p, 0.007, 0.5);
  if (p.B >= 48) for (let k = 1; k < 8; k++) { const t = k / 4; if (t < 1.44) p.line(t, 0.03, 0.004, t, 1.97, 0.004, joint, lw); p.line(0.03, t, 0.004, 1.44, t, 0.004, joint, lw); }
  p.flat(1.43, 0.03, 0.004, 0.54, 1.94, p.col('#f8f4ea')); p.flat(1.47, 0.03, 0.005, 0.46, 1.94, p.col(v ? '#b7a184' : '#aeb0b2'));
  if (p.B >= 64) for (let k = 1; k < 16; k++) p.line(1.47, k * 0.12, 0.006, 1.93, k * 0.12, 0.006, p.rgba(v ? '#8f7a5e' : '#8a8d91', 0.5), lw);
  const half = gag ? 0.35 : 0.1, y1 = gag ? 1.97 : FRONT[v] + 0.34, cloth = gag ? RED : LIVERY[v];
  if (st.closed) return;
  p.flat(CX - half, y0, 0.006, half * 2, y1 - y0, ink(GOLD)); p.flat(CX - half + 0.018, y0, 0.007, half * 2 - 0.036, y1 - y0 - (gag ? 0 : 0.018), ink(cloth));
  if (gag) p.flat(CX - half + 0.05, y0, 0.008, half * 2 - 0.1, y1 - y0, ink('#ee3340'));
}

function penthouse(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  lot(m, v ? '#e9dcc4' : '#ebe5d8', (p) => ground(p, v, st, now.scene));
  if (now.scene === 1 && !st.closed) { dogWalk(m, LIVERY[v], now.frame); ropes(m, 1.935, [0.53, 0.86, 1.19], '#7a1238'); }
  garden(m, v, st, now.turn);
  if (v === 0) barrel(m, st); else petalRoof(m, st);
  if (!st.closed) {
    limousine(m, 1.7, 1.3, v ? '#fbf4e2' : '#191c24', st);
    if (now.scene !== 1) m.add(1.02, 1.33, 0, 1.1, 1.41, 0.34, (p) => { doorman(p, 1.06, 1.37, 0, LIVERY[v], st.busy && blink(now.turn, 0.5) ? 'greet' : 'stand', p.X(2, 1) > p.X(0, 1) ? 1 : -1); });
    if (st.busy) arrivals(m, v, now);
  }
  if (!st.closed) { m.pool(CX, FRONT[v] + 0.3, 0.72, 0.5, true); m.pool(1.7, 1.75, 0.36, 0.3, true); m.pool(0.27, 1.5, 0.4, 0.3, true); }
  if (v === 0) { jewelBox(m, st); whiteTower(m, st, now); } else { drum(m, st); bronzeTower(m, st, now); }
}

export const PENTHOUSE = defineDistrict({
  key: 'penthouse', name: 'Penthouse Tower', family: 'homes', size: 2, height: 6.4, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['The doorman at his post, the limousine waiting', 'Luggage at the door and somebody by the pool', 'Dark, no doorman, no car', 'A party on the top terrace'],
  front: 'The door, its canopy and the carpet face +y.',
  lit: 'staff',
  build: penthouse,
});
