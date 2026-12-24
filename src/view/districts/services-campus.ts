/* University (4x4): a campus round a green.

   Variants: a red-brick and limestone quadrangle, with a copper-domed library behind a portico, a
   bell tower, slate roofs and ivy round a green crossed by diagonal paths; a modern campus of glass,
   timber and white concrete, with planted terraces stepping down to a sunken lawn and a wide, shallow
   glass dome over the library. Either dome is flat enough on top to hold a car.
   Open: a few students crossing, readers on the grass, a frisbee going back and forth. Busy: the
   change of classes, a stream on every path. Closed: gates shut, windows dark, one gardener.
   Event: graduation, with rows of white chairs, dark gowns and a cloud of square caps that rises and
   falls. Scene 1, a Police Station nearby: overnight, students have parked a patrol car on top of
   the dome, neatly, with its lights flashing. Two officers look up at it from below, hands on hips,
   and a third is up a ladder that's much too short.
   The loop: the frisbee, the bell, the caps, the patrol car's lights. */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  C, allSides, bench, clearOf, ctx, faceShade, figure, glowAt, groundPoly, lampPost, lot, onWall, pane, people, shrub, span, staffLit,
  stringLights, trail, tree, wallDisc, wallShape, type DistrictModel, type Painter, type Side,
} from './kit.ts';
import { solar, sway } from './props.ts';
import { Mesh } from './shapes.ts';

const TAU = Math.PI * 2;
const BRICK = '#b8593f', LIME = '#f0e7d3', LIME_DARK = '#d6c9ad', SLATE = '#5f6c7b', COPPER = '#6fc3a8', COPPER_DARK = '#4a9883', WARM = '#ffdc92';
type Spot = readonly [number, number, number];

const depth = (p: Painter, x: number, y: number): number => p.A(x, y) + p.Bv(x, y);
// Whether a face turned to (nx, ny, nz) faces the camera (the view's direction, as in shapes.ts).
const facing = (p: Painter, nx: number, ny: number, nz: number): boolean => p.A(nx, ny) - p.A(0, 0) + p.Bv(nx, ny) - p.Bv(0, 0) + 0.8165 * nz > 0.02;
// Glass that glows when the rooms behind it are lit, and is dark or shuttered when the campus is shut.
const room = (p: Painter, side: Side, i: number, share = 0.8, shut = false): string => (shut && !p.night ? p.col(i % 3 ? '#4f6072' : '#bdb5a2', p.shadeOf(side)) : pane(p, side, i, share, '#86a9c0'));

// ---- Walls and roofs of the quadrangle -------------------------------------------------------------

function arch(u: number, half: number, z0: number, z1: number, n = 7): number[] {
  const out = [u - half, z0, u + half, z0], spring = z1 - half;
  for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; out.push(u + Math.cos(a) * half, spring + Math.sin(a) * half); }
  return out;
}

// Ivy climbing from the foot of a wall in tongues, tallest at u0.
function ivy(p: Painter, side: Side, plane: number, u0: number, u1: number, h: number, seed: number): void {
  const f = p.shadeOf(side), n = 6;
  for (const [pass, hex] of [[0, '#3c7a3a'], [1, '#529a48'], [2, '#6fb458']] as const) for (let k = 0; k < n; k++) {
    const u = u0 + (u1 - u0) * (k + 0.5) / n, top = h * (1 - 0.72 * k / n) * (0.7 + 0.3 * hash01(k, 1, seed));
    for (let z = 0.01, i = 0; z < top; z += 0.034, i++) {
      if (pass && hash01(k * 31 + i, pass, seed) < 0.35 + 0.2 * pass) continue;
      wallDisc(p, side, plane, u + 0.03 * (hash01(k * 17 + i, 2 + pass, seed) - 0.5), z + 0.012 * pass, (pass ? 0.017 : 0.034) * (1 - 0.4 * z / top), p.col(hex, f * 1.05), 8);
    }
  }
}

// A brick front of two floors: a stone base, string course and cornice, arched windows below and
// square ones above, all framed in limestone.
interface Front { readonly door?: Side; readonly ivy?: Side; readonly shut: boolean }
function brickFront(p: Painter, side: Side, x: number, y: number, w: number, d: number, h: number, salt: number, o: Front): void {
  const [plane, lo, hi] = span(side, x, y, w, d), f = p.shadeOf(side), n = Math.max(1, Math.round((hi - lo - 0.08) / 0.2)), step = (hi - lo - 0.08) / n;
  p.wall(side, plane, lo, hi, 0, 0.045, p.col(LIME_DARK, f));
  p.wall(side, plane, lo, hi, 0.285, 0.305, p.col(LIME, f));
  p.wall(side, plane, lo, hi, h - 0.035, h, p.col(LIME, f));
  for (const u of [lo, hi - 0.028]) p.wall(side, plane, u, u + 0.028, 0.045, h - 0.035, p.col(LIME, f * 0.97));
  for (let k = 0; k < n; k++) {
    const u = lo + 0.04 + (k + 0.5) * step, door = o.door === side && k === n >> 1;
    wallShape(p, side, plane, arch(u, door ? 0.075 : 0.057, 0.045, 0.262), p.col(LIME, f));
    if (door) wallShape(p, side, plane, arch(u, 0.052, 0.045, 0.24), staffLit(p) ? p.lit(WARM) : p.col('#6b3f2a', f));
    else wallShape(p, side, plane, arch(u, 0.04, 0.075, 0.245), room(p, side, k + salt, 0.8, o.shut));
    p.wall(side, plane, u - 0.05, u + 0.05, 0.33, 0.5, p.col(LIME, f));
    p.wall(side, plane, u - 0.036, u + 0.036, 0.345, 0.488, room(p, side, k + salt + 40, 0.8, o.shut));
    if (p.B >= 72) {
      const [a, b] = onWall(side, plane, u), bar = p.col(LIME, f), lw = Math.max(0.5, p.B * 0.005);
      p.line(a, b, 0.345, a, b, 0.488, bar, lw);
      if (!door) p.line(a, b, 0.075, a, b, 0.24, bar, lw);
    }
  }
  if (o.ivy === side) ivy(p, side, plane, lo + 0.02, lo + (hi - lo) * 0.42, h * 0.92, salt);
}

// A brick wing under a slate roof along y, with dormers, chimneys and stone-edged gables.
function wing(m: DistrictModel, x: number, y: number, w: number, d: number, h: number, rh: number, salt: number, o: Front): void {
  m.solid(x, y, 0, w, d, h, BRICK, { faces: allSides((p, s) => brickFront(p, s, x, y, w, d, h, salt, o)) });
  const over = 0.03, mid = x + w / 2;
  // The eaves hang over whatever adjoins the wing, so the box stops at its walls.
  m.add(x, y - over, h, x + w, y + d + over, h + rh + 0.1, (p) => {
    p.gable(x, y, h, w, d, rh, SLATE, BRICK, over, 'y');
    for (const s of ['n', 's'] as const) if (p.visible(s)) {
      const plane = s === 's' ? y + d : y, f = p.shadeOf(s);
      wallDisc(p, s, plane, mid, h + rh * 0.36, 0.052, p.col(LIME, f), 14); wallDisc(p, s, plane, mid, h + rh * 0.36, 0.036, room(p, s, salt + 77, 0.8, o.shut), 12);
      const edge = plane + (s === 's' ? over : -over);
      p.strokePoly([x - over, edge, h, mid, edge, h + rh, x + w + over, edge, h], p.col(LIME, f), Math.max(1, p.B * 0.022), false);
    }
    // Dormers on the slope that faces us: a small gabled window standing out of the slates.
    const n = Math.max(2, Math.round(d / 0.42));
    for (const s of ['e', 'w'] as const) {
      if (!p.visible(s)) continue;
      const out = s === 'e' ? 1 : -1, slope = (u: number) => h + rh * (1 - Math.abs(u - mid) / (w / 2 + over)), front = mid + out * w * 0.36, f = p.shadeOf(s), z0 = slope(front), z1 = z0 + 0.105, back = mid + out * (w / 2 + over) * (1 - (z1 - h) / rh);
      for (let k = 0; k < n; k++) {
        const v = y + (k + 0.5) * d / n, a = v - 0.055, b = v + 0.055, near = p.visible('s') ? b : a;
        p.poly([front, near, z0, front, near, z1, back, near, z1], p.col(LIME, p.shadeOf(p.visible('s') ? 's' : 'n')));
        p.poly([front, a, z0, front, b, z0, front, b, z1, front, v, z1 + 0.045, front, a, z1], p.col(LIME, f));
        p.wall(s, front + out * 0.002, v - 0.032, v + 0.032, z0 + 0.018, z1 - 0.004, room(p, s, salt + k + 90, 0.8, o.shut));
        const top = mid + out * (w / 2 + over) * Math.max(0, 1 - (z1 + 0.045 - h) / rh);
        for (const [e, g] of p.visible('s') ? [[a, 1.05], [b, 0.8]] : [[b, 0.8], [a, 1.05]]) p.poly([front + out * 0.012, e, z1 - 0.004, front + out * 0.012, v, z1 + 0.05, top, v, z1 + 0.05, back, e, z1 - 0.004], p.col('#6d7a8a', g));
      }
    }
    for (const v of [y + d * 0.2, y + d * 0.8]) { p.box(mid - 0.035, v - 0.05, h + rh - 0.05, 0.07, 0.1, 0.12, '#a24c35', { top: '#3a3230' }); p.box(mid - 0.042, v - 0.057, h + rh + 0.07, 0.084, 0.114, 0.018, LIME); }
  });
  m.mark(x, y, w, d, h + rh * 0.6);
}

// ---- The domed library and the bell tower ---------------------------------------------------------

const DOME = { x: 2, y: 0.96, r: 0.6, z: 0.56, top: 1.29 };

function rotunda(m: DistrictModel, shut: boolean): void {
  const { x, y, r, z } = DOME;
  m.add(x - r - 0.03, y - r - 0.03, z, x + r + 0.03, y + r + 0.03, DOME.top, (p) => {
    // Floodlit after dark, so that the dome is the first thing you see.
    const lit = staffLit(p), n = 32, flood = lit ? { contrast: 1.2, glow: [z + 0.28, z + 1.0] as const } : { contrast: 1.25 };
    new Mesh().revolve(x, y, [r, z, r, z + 0.3], n, LIME).draw(p);
    // Tall windows round the drum, with stone between them.
    for (let k = 0; k < 20; k++) {
      const a = (k + 0.5) / 20 * TAU, c = Math.cos(a), s = Math.sin(a);
      if (!facing(p, c, s, 0)) continue;
      const at = (t: number, zz: number, q = r + 0.004): number[] => [x + Math.cos(a + t) * q, y + Math.sin(a + t) * q, zz], f = faceShade(p, c, s) ?? 0.8;
      p.poly([...at(-0.085, z + 0.05), ...at(0.085, z + 0.05), ...at(0.085, z + 0.2), ...at(0.05, z + 0.232), ...at(-0.05, z + 0.232), ...at(-0.085, z + 0.2)], lit ? p.lit(k % 3 ? WARM : '#ffe9b6') : p.col(shut ? '#4f6072' : '#7f9fb6', p.night ? 0.5 : f));
    }
    // Stone steps, then ribbed copper up to a flat ring round the skylight.
    const copper = [r - 0.03, z + 0.385], cap = z + 0.70;
    for (let k = 1; k <= 8; k++) { const a = k / 8 * 1.29; copper.push((r - 0.03) * Math.cos(a), z + 0.385 + 0.325 * Math.sin(a)); }
    new Mesh().revolve(x, y, [r + 0.045, z + 0.29, r + 0.045, z + 0.32, r + 0.01, z + 0.32, r + 0.01, z + 0.352, r - 0.025, z + 0.352, r - 0.025, z + 0.385], n, LIME)
      .revolve(x, y, copper, n, lit ? '#8fe6cb' : COPPER, { folds: 0.93 }).draw(p, flood);
    p.cylinder(x, y, cap - 0.01, cap + 0.02, 0.185, LIME);
    p.disc(x, y, cap + 0.021, 0.135, lit ? p.lit('#fff0c4') : p.col('#a9cbd8'));
    if (lit) glowAt(p, x, y, cap + 0.05, 0.42, '#ffdf9a', 0.42);
  });
  m.mark(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5, DOME.top - 0.1);
}

function library(m: DistrictModel, st: Stage): void {
  const x = 1.22, y = 0.3, w = 1.56, d = 1.32, h = 0.56;
  m.solid(x, y, 0, w, d, h, BRICK, { top: '#cfc6b2', faces: allSides((p, s) => {
    // The reading room: tall arched windows between stone pilasters.
    const [plane, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), n = s === 'n' || s === 's' ? 7 : 6, step = (hi - lo) / n;
    p.wall(s, plane, lo, hi, 0, 0.06, p.col(LIME_DARK, f));
    p.wall(s, plane, lo, hi, h - 0.075, h, p.col(LIME, f)); p.wall(s, plane, lo, hi, h - 0.05, h - 0.036, p.col(LIME_DARK, f));
    for (let k = 0; k < n; k++) {
      const u = lo + (k + 0.5) * step;
      wallShape(p, s, plane, arch(u, 0.077, 0.06, 0.462, 9), p.col(LIME, f)); wallShape(p, s, plane, arch(u, 0.055, 0.09, 0.44, 9), room(p, s, k + 3, 1, st.closed));
      if (p.B >= 56) { const [a, b] = onWall(s, plane, u), bar = p.col(LIME, f * 0.95), lw = Math.max(0.5, p.B * 0.005); p.line(a, b, 0.09, a, b, 0.44, bar, lw); for (const z of [0.2, 0.31]) { const [a0, b0] = onWall(s, plane, u - 0.055), [a1, b1] = onWall(s, plane, u + 0.055); p.line(a0, b0, z, a1, b1, z, bar, lw); } }
    }
    for (let k = 0; k <= n; k++) { const u = Math.min(hi - 0.034, Math.max(lo, lo + k * step - 0.017)); p.wall(s, plane, u, u + 0.034, 0.06, h - 0.075, p.col(LIME, f * 0.98)); }
  }) });
  // A stone balustrade round the roof.
  for (const [a, b, bw, bd] of [[x, y, w, 0.03], [x, y + d - 0.03, w, 0.03], [x, y + 0.03, 0.03, d - 0.06], [x + w - 0.03, y + 0.03, 0.03, d - 0.06]]) m.box(a, b, h, bw, bd, 0.05, LIME);
  rotunda(m, st.closed);
  // The portico: steps, six columns, an entablature and a pediment.
  const px = 1.46, pw = 1.08, py = y + d;
  m.solid(px, py, 0, pw, 0.29, 0.075, LIME, { top: '#e4dac3' });
  m.box(px + 0.03, py + 0.29, 0, pw - 0.06, 0.06, 0.05, LIME, { top: '#e4dac3' });
  m.box(px + 0.06, py + 0.35, 0, pw - 0.12, 0.06, 0.025, LIME, { top: '#e4dac3' });
  m.add(px + 0.36, py + 0.002, 0.075, px + pw - 0.36, py + 0.03, 0.44, (p) => { if (p.visible('s')) { wallShape(p, 's', py + 0.02, arch(px + pw / 2, 0.11, 0.075, 0.43), p.col(LIME)); wallShape(p, 's', py + 0.022, arch(px + pw / 2, 0.08, 0.075, 0.4), staffLit(p) ? p.lit('#ffd27a') : p.col(st.closed ? '#4a3021' : '#6b3f2a', 0.95)); } });
  for (let k = 0; k < 6; k++) {
    const cx = px + 0.09 + k * (pw - 0.18) / 5, cy = py + 0.22;
    m.add(cx - 0.036, cy - 0.036, 0.075, cx + 0.036, cy + 0.036, 0.52, (p) => {
      p.box(cx - 0.034, cy - 0.034, 0.075, 0.068, 0.068, 0.018, LIME); p.cylinder(cx, cy, 0.093, 0.5, 0.027, '#f8f2e4', false); p.box(cx - 0.036, cy - 0.036, 0.498, 0.072, 0.072, 0.022, LIME);
    });
  }
  m.add(px - 0.02, py, 0.52, px + pw + 0.02, py + 0.29, 0.79, (p) => {
    p.box(px, py, 0.52, pw, 0.27, 0.075, LIME, { faces: allSides((q, s) => { const [pl, lo, hi] = span(s, px, py, pw, 0.27); q.wall(s, pl, lo, hi, 0.545, 0.557, q.col(LIME_DARK, q.shadeOf(s))); }) });
    p.gable(px, py, 0.595, pw, 0.27, 0.185, COPPER, LIME, 0.018, 'y');
    if (p.visible('s')) { wallDisc(p, 's', py + 0.27, px + pw / 2, 0.66, 0.042, p.col(COPPER_DARK), 14); for (const u of [-0.19, 0.19]) wallShape(p, 's', py + 0.27, [px + pw / 2 + u * 1.6, 0.615, px + pw / 2 + u * 0.45, 0.615, px + pw / 2 + u * 0.45, 0.67], p.col(LIME_DARK)); }
  });
  m.mark(px, py, pw, 0.27, 0.72);
  m.pool(2, py + 0.45, 0.6, 0.26, true);
}

function bellTower(m: DistrictModel, turn: number, shut: boolean): void {
  const x = 0.28, y = 3.12, w = 0.46, mid = x + w / 2, my = y + w / 2, h = 1.42;
  m.solid(x, y, 0, w, w, h, BRICK, { faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, x, y, w, w), f = p.shadeOf(s), u = (lo + hi) / 2;
    p.wall(s, plane, lo, hi, 0, 0.1, p.col(LIME, f));
    for (const z of [0.5, 0.95]) p.wall(s, plane, lo, hi, z, z + 0.028, p.col(LIME, f));
    for (const a of [lo, hi - 0.05]) for (let k = 0; k < 17; k++) p.wall(s, plane, k % 2 ? a : a === lo ? a : a + 0.016, k % 2 ? a + 0.05 : a === lo ? a + 0.034 : a + 0.05, 0.1 + k * 0.078, 0.17 + k * 0.078, p.col(LIME, f * 0.98));
    if (s === 'e') { wallShape(p, s, plane, arch(u, 0.085, 0.1, 0.36), p.col(LIME, f)); wallShape(p, s, plane, arch(u, 0.06, 0.1, 0.33), staffLit(p) ? p.lit(WARM) : p.col('#6b3f2a', f)); }
    for (const z of [0.6, 1.05]) { wallShape(p, s, plane, arch(u, 0.05, z, z + 0.27), p.col(LIME, f)); wallShape(p, s, plane, arch(u, 0.032, z + 0.02, z + 0.25), room(p, s, z * 10, 0.9, shut)); }
    if (s === 'w' || s === 'n') ivy(p, s, plane, lo + 0.03, hi - 0.05, 0.62, 9);
  }) });
  // The clock, then the belfry with its bell swinging.
  const g0 = h, g1 = h + 0.29, b1 = g1 + 0.34;
  m.solid(x - 0.02, y - 0.02, g0, w + 0.04, w + 0.04, 0.29, LIME, { faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, x - 0.02, y - 0.02, w + 0.04, w + 0.04), f = p.shadeOf(s), u = (lo + hi) / 2, z = g0 + 0.145, on = !!p.night;
    p.wall(s, plane, lo, hi, g0, g0 + 0.022, p.col(LIME_DARK, f)); p.wall(s, plane, lo, hi, g1 - 0.022, g1, p.col(LIME_DARK, f));
    wallDisc(p, s, plane, u, z, 0.112, p.col(COPPER_DARK, f), 22); wallDisc(p, s, plane, u, z, 0.095, on ? p.lit('#fff3cf') : p.col('#fbf8f0', f), 22);
    const hand = (a: number, r: number, wide: number) => { const [ax, ay] = onWall(s, plane, u), [bx, by] = onWall(s, plane, u + Math.sin(a) * r); p.line(ax, ay, z, bx, by, z + Math.cos(a) * r, on ? '#3a2b1a' : p.col('#2b2d31'), Math.max(0.7, p.B * wide)); };
    hand(-1.05, 0.05, 0.014); hand(1.05, 0.074, 0.01);
    if (on) { const [cx, cy] = onWall(s, plane, u); glowAt(p, cx, cy, z, 0.2, '#ffe9b0', 0.4); }
  }) });
  m.solid(x + 0.02, y + 0.02, g1, w - 0.04, w - 0.04, 0.34, LIME, { faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, x + 0.02, y + 0.02, w - 0.04, w - 0.04), f = p.shadeOf(s), u = (lo + hi) / 2, swing = 0.026 * Math.sin(turn * TAU), z = g1 + 0.225;
    wallShape(p, s, plane, arch(u, 0.125, g1 + 0.03, g1 + 0.31, 10), staffLit(p) ? p.lit('#f2b45a') : p.col('#4b423c', f));
    wallShape(p, s, plane, [u - 0.022 + swing * 0.2, z, u + 0.022 + swing * 0.2, z, u + 0.046 + swing, z - 0.09, u + 0.066 + swing * 1.2, z - 0.115, u - 0.066 + swing * 1.2, z - 0.115, u - 0.046 + swing, z - 0.09], staffLit(p) ? p.lit('#7a5320') : p.col('#d9a441', f * 1.1));
    p.wall(s, plane, lo, hi, g1 + 0.0, g1 + 0.03, p.col(LIME_DARK, f));
  }) });
  m.box(x - 0.03, y - 0.03, b1, w + 0.06, w + 0.06, 0.035, LIME);
  m.add(x - 0.01, y - 0.01, b1 + 0.035, x + w + 0.01, y + w + 0.01, 2.59, (p) => {
    p.hipRoof(x, y, b1 + 0.035, w, w, 0.42, COPPER, 0.01);
    p.line(mid, my, b1 + 0.44, mid, my, 2.55, p.col('#d9a441'), Math.max(1, p.B * 0.012)); p.disc(mid, my, 2.555, 0.022, p.col('#f0c050'));
  });
  m.mark(x, y, w, w, 2.4);
}

// ---- Round the campus: people and what they've left about ----------------------------------------

// A student with a bag over one shoulder.
function student(p: Painter, x: number, y: number, z: number, k: number, up = false): void {
  figure(p, x, y, z, k);
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = 0.2 * p.zk, side = k % 2 ? 1 : -1;
  g.fillStyle = p.col(['#2f3d55', '#8a3b2f', '#3f6b4f', '#c98a2a'][hashInt(k, 21, 3) % 4]); g.fillRect(X + side * H * 0.1 - H * 0.07, Y - H * 0.74, H * 0.15, H * 0.24);
  if (up) { g.strokeStyle = p.col('#e0ac82'); g.lineWidth = Math.max(0.9, H * 0.09); g.lineCap = 'round'; g.beginPath(); g.moveTo(X - side * H * 0.12, Y - H * 0.7); g.lineTo(X - side * H * 0.36, Y - H * 1.02); g.stroke(); g.lineCap = 'butt'; }
}
function students(m: DistrictModel, spots: readonly Spot[], z = 0): void { for (const [x, y, k] of spots) m.add(x - 0.028, y - 0.025, z, x + 0.028, y + 0.025, z + 0.21, (p) => student(p, x, y, z, k)); }

// People along a path [x, y, ...], `gap` apart and to either side of its middle.
function stream(path: readonly number[], gap: number, seed: number, turn: number, wide = 0.05): Spot[] {
  const out: Spot[] = [];
  let left = gap * 0.5, k = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const dx = path[i + 2] - path[i], dy = path[i + 3] - path[i + 1], len = Math.hypot(dx, dy) || 1;
    for (; left < len; left += gap * (0.55 + 0.9 * hash01(k, 1, seed)), k++) {
      const off = (hash01(k, 2, seed) - 0.5) * 2 * wide, t = left + 0.02 * sway(turn, k + seed);
      out.push([path[i] + dx * t / len - dy / len * off, path[i + 1] + dy * t / len + dx / len * off, hashInt(k, 3, seed) & 255]);
    }
    left -= len;
  }
  return out;
}

// Someone sitting on the grass with an open book.
function reader(m: DistrictModel, x: number, y: number, k: number, z = 0): void {
  m.add(x - 0.045, y - 0.045, z, x + 0.045, y + 0.045, z + 0.13, (p) => {
    figure(p, x, y, z, k, { seat: true, h: 0.19 });
    const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = 0.19 * p.zk;
    g.fillStyle = p.col('#7d6b4f'); g.beginPath(); g.ellipse(X, Y - H * 0.03, H * 0.3, H * 0.13, 0, 0, TAU); g.fill();
    g.fillStyle = p.col(['#d64545', '#3f7fd6', '#e8b23a'][k % 3]); g.beginPath(); g.moveTo(X - H * 0.25, Y - H * 0.2); g.lineTo(X, Y - H * 0.11); g.lineTo(X + H * 0.25, Y - H * 0.2); g.lineTo(X, Y - H * 0.3); g.closePath(); g.fill();
    g.fillStyle = p.col('#fbf8f0'); g.beginPath(); g.moveTo(X - H * 0.2, Y - H * 0.22); g.lineTo(X, Y - H * 0.15); g.lineTo(X + H * 0.2, Y - H * 0.22); g.lineTo(X, Y - H * 0.3); g.closePath(); g.fill();
  });
}

// Two students and a frisbee that goes there and back in the loop.
function frisbee(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, turn: number): void {
  const t = turn < 0.5 ? turn * 2 : 2 - turn * 2, x = x0 + (x1 - x0) * (0.2 + 0.6 * t), y = y0 + (y1 - y0) * (0.2 + 0.6 * t), z = 0.17 + 0.16 * Math.sin(Math.PI * t);
  for (const [px, py, k, on] of [[x0, y0, 23, turn < 0.2], [x1, y1, 40, Math.abs(turn - 0.5) < 0.2]] as const) m.add(px - 0.03, py - 0.03, 0, px + 0.03, py + 0.03, 0.24, (p) => student(p, px, py, 0, k, on));
  m.add(x - 0.04, y - 0.04, z - 0.02, x + 0.04, y + 0.04, z + 0.02, (p) => { p.disc(x, y, 0.006, 0.03, 'rgba(18,40,24,0.2)'); p.disc(x, y, z - 0.008, 0.038, p.col('#b5281e')); p.disc(x, y, z, 0.038, p.col('#ff5a3c')); p.disc(x, y, z + 0.002, 0.02, p.col('#ffb09a')); });
}

// A rack of bikes along x.
function bikes(m: DistrictModel, x: number, y: number, n: number, z = 0): void {
  for (let k = 0; k < n; k++) {
    const bx = x + k * 0.085;
    m.add(bx - 0.035, y - 0.1, z, bx + 0.035, y + 0.1, z + 0.12, (p) => {
      const hex = p.col(['#d64545', '#3f7fd6', '#e8b23a', '#4aa36c', '#f0f0ec', '#8c5bb8'][(k * 5 + 1) % 6]), lw = Math.max(0.7, p.B * 0.009), tire = p.col('#2b2d31');
      p.line(bx + 0.03, y - 0.03, z, bx + 0.03, y - 0.03, z + 0.08, p.col('#9aa1a8'), lw); p.line(bx + 0.03, y + 0.04, z, bx + 0.03, y + 0.04, z + 0.08, p.col('#9aa1a8'), lw); p.line(bx + 0.03, y - 0.03, z + 0.08, bx + 0.03, y + 0.04, z + 0.08, p.col('#9aa1a8'), lw);
      for (const v of [-0.06, 0.06]) { const ring: number[] = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ring.push(bx, y + v + Math.cos(a) * 0.034, z + 0.037 + Math.sin(a) * 0.034); } p.strokePoly(ring, tire, lw, true); }
      p.strokePoly([bx, y - 0.06, z + 0.037, bx, y - 0.025, z + 0.085, bx, y + 0.045, z + 0.085, bx, y + 0.005, z + 0.037, bx, y - 0.025, z + 0.085], hex, lw * 1.3, false); p.line(bx, y - 0.06, z + 0.037, bx, y + 0.005, z + 0.037, hex, lw * 1.3); p.line(bx, y + 0.06, z + 0.037, bx, y + 0.042, z + 0.105, hex, lw * 1.3);
      p.line(bx - 0.018, y + 0.042, z + 0.105, bx + 0.018, y + 0.042, z + 0.105, tire, lw); p.line(bx, y - 0.036, z + 0.098, bx, y - 0.016, z + 0.098, tire, lw * 1.6);
    });
  }
}

// A noticeboard under a little roof, thick with colored papers.
function noticeboard(m: DistrictModel, x: number, y: number, z = 0): void {
  m.add(x - 0.13, y - 0.025, z, x + 0.13, y + 0.025, z + 0.27, (p) => {
    const post = p.col('#6b4a2f'), lw = Math.max(1, p.B * 0.016);
    for (const u of [-0.11, 0.11]) p.line(x + u, y, z, x + u, y, z + 0.24, post, lw);
    p.box(x - 0.11, y - 0.012, z + 0.09, 0.22, 0.024, 0.14, '#8a5d3b', { faces: allSides((q, s) => {
      if (s !== 's' && s !== 'n') return;
      const plane = s === 's' ? y + 0.013 : y - 0.013;
      q.wall(s, plane, x - 0.1, x + 0.1, z + 0.1, z + 0.22, q.col('#caa574', q.shadeOf(s)));
      for (let k = 0; k < 10; k++) { const u = x - 0.09 + (k % 5) * 0.037, zz = z + 0.106 + (k > 4 ? 0.056 : 0) + 0.008 * hash01(k, 1, 5); q.wall(s, plane, u, u + 0.028, zz, zz + 0.044, q.col(['#f6f3ea', '#f4c542', '#e98ad0', '#7fc4e8', '#f6f3ea', '#e8604c', '#9ed67a'][(k * 3 + 1) % 7], q.shadeOf(s) * 1.08)); }
    }) });
    p.gable(x - 0.12, y - 0.022, z + 0.235, 0.24, 0.044, 0.03, '#5d6878', '#8a5d3b', 0.006, 'x');
  });
}

// The gardener who has the place to himself, with his barrow and a rake.
function gardener(m: DistrictModel, x: number, y: number): void {
  m.add(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 0.25, (p) => {
    figure(p, x, y, 0, 6, { shirt: '#5d8a4a', legs: '#4a5568', hat: '#e2c572' });
    const g = ctx(p), H = 0.2 * p.zk, X = p.X(x, y), Y = p.Y(x, y, 0);
    g.fillStyle = p.col('#e2c572'); g.beginPath(); g.ellipse(X, Y - H * 0.93, H * 0.22, H * 0.07, 0, 0, TAU); g.fill();
    g.strokeStyle = p.col('#a07a50'); g.lineWidth = Math.max(0.8, H * 0.05); g.beginPath(); g.moveTo(X + H * 0.42, Y + H * 0.05); g.lineTo(X + H * 0.1, Y - H * 0.95); g.stroke();
    g.strokeStyle = p.col('#5d6168'); g.beginPath(); g.moveTo(X + H * 0.28, Y + H * 0.08); g.lineTo(X + H * 0.56, Y + H * 0.02); g.stroke();
  });
  m.add(x + 0.13, y - 0.06, 0, x + 0.36, y + 0.06, 0.13, (p) => {
    p.disc(x + 0.33, y, 0.02, 0.022, p.col('#2b2d31')); p.box(x + 0.18, y - 0.045, 0.045, 0.14, 0.09, 0.05, '#3f7d4f', { top: '#8a5d3b' });
    p.blob(x + 0.25, y, 0.105, 0.042, '#d98b3a'); for (const v of [-0.04, 0.04]) p.line(x + 0.18, y + v, 0.08, x + 0.1, y + v, 0.095, p.col('#8a6a44'), Math.max(0.8, p.B * 0.01));
  });
}

// ---- Graduation --------------------------------------------------------------------------------------

const GOWN = '#2a2d44', HOODS = ['#e8b23a', '#d64545', '#f4f1ea', '#3f7fd6'] as const;
// Colors under the strings of bulbs after dark.
const festive = (p: Painter, hex: string, f = 1): string => (staffLit(p) ? p.lit(hex, 0.74 * f) : p.col(hex, f));
// A graduate in a dark gown with a colored hood, arms up after the cap.
function graduate(p: Painter, x: number, y: number, z: number, k: number, arms: boolean, gown: string = GOWN): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = 0.2 * p.zk;
  g.fillStyle = festive(p, gown); g.beginPath(); g.moveTo(X - H * 0.25, Y - H * 0.05); g.lineTo(X - H * 0.13, Y - H * 0.76); g.lineTo(X + H * 0.13, Y - H * 0.76); g.lineTo(X + H * 0.25, Y - H * 0.05); g.closePath(); g.fill();
  g.fillStyle = festive(p, HOODS[k % 4]); g.beginPath(); g.moveTo(X - H * 0.1, Y - H * 0.76); g.lineTo(X + H * 0.1, Y - H * 0.76); g.lineTo(X, Y - H * 0.5); g.closePath(); g.fill();
  const skin = festive(p, ['#f1c9a5', '#8d5a3b', '#c68a5e', '#e0ac82', '#a86f4c'][hashInt(k, 3, 5) % 5]);
  g.fillStyle = skin; g.beginPath(); g.arc(X, Y - H * 0.88, H * 0.12, 0, TAU); g.fill();
  g.fillStyle = festive(p, ['#6b4423', '#2b2018', '#d9b96b', '#2b2018'][hashInt(k, 13, 9) % 4]); g.beginPath(); g.arc(X, Y - H * 0.91, H * 0.125, Math.PI, TAU); g.fill();
  if (!arms) return;
  g.strokeStyle = festive(p, gown, 1.25); g.lineWidth = Math.max(0.9, H * 0.11); g.lineCap = 'round';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X + s * H * 0.12, Y - H * 0.7); g.lineTo(X + s * H * 0.24, Y - H * 1.05); g.stroke(); }
  g.fillStyle = skin; for (const s of [-1, 1]) { g.beginPath(); g.arc(X + s * H * 0.25, Y - H * 1.09, H * 0.05, 0, TAU); g.fill(); }
  g.lineCap = 'butt';
}

// Rows of graduates in front of their white chairs, all facing -y, in blocks either side of an aisle,
// and the caps they've thrown.
function graduation(m: DistrictModel, blocks: readonly (readonly number[])[], rows: readonly number[], turn: number): void {
  rows.forEach((y, r) => blocks.forEach((cols) => {
    m.add(cols[0] - 0.05, y - 0.05, 0, cols[cols.length - 1] + 0.05, y + 0.08, 0.26, (p) => {
      const order = cols.slice().sort((a, b) => depth(p, a, y) - depth(p, b, y)), behind = depth(p, 0, 1) > depth(p, 0, 0), lit = staffLit(p), white = lit ? '#b9b3a3' : '#ffffff', glow = { glow: lit };
      for (const x of order) {
        const chair = () => { for (const u of [-0.036, 0.036]) p.line(x + u, y + 0.05, 0, x + u, y + 0.05, 0.06, festive(p, '#dfe2e4'), Math.max(0.7, p.B * 0.009)); p.box(x - 0.042, y + 0.02, 0.06, 0.084, 0.05, 0.014, white, glow); p.box(x - 0.042, y + 0.064, 0.06, 0.084, 0.01, 0.1, white, glow); };
        if (!behind) chair();
        graduate(p, x, y - 0.012, 0, Math.round(x * 100) + r * 7, true);
        if (behind) chair();
      }
    });
  }));
  // The caps: a square board and a gold tassel, tumbling as they go up and come down, past strings of
  // bulbs hung over the rows for a ceremony that runs into the evening.
  const all = blocks.flat(), bx0 = all[0] - 0.05, bx1 = all[all.length - 1] + 0.05, by0 = rows[0] - 0.05, by1 = rows[rows.length - 1] + 0.05, hung = [0, 2, 4].map((r) => rows[r] + 0.1);
  for (const y of hung) for (const x of [bx0 - 0.04, bx1 + 0.04]) m.add(x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, 0.69, (p) => p.line(x, y, 0, x, y, 0.68, p.col('#4a5058'), Math.max(0.8, p.B * 0.011)));
  for (const y of rows) for (const cols of blocks) m.pool((cols[0] + cols[cols.length - 1]) / 2, y, 0.5, 0.13, true);
  m.add(bx0, by0, 0.27, bx1, by1, 1.4, (p) => {
    for (const y of hung.slice().sort((a, b) => depth(p, 0, a) - depth(p, 0, b))) stringLights(p, [bx0 - 0.04, y, 0.68, (bx0 + bx1) / 2, y, 0.66, bx1 + 0.04, y, 0.68], true);
    const caps: { x: number; y: number; z: number; k: number }[] = [];
    rows.forEach((y, r) => all.forEach((x, c) => {
      const k = r * 31 + c, t = turn + 0.12 * (hash01(k, 1, 3) - 0.5), up = 0.5 - 0.5 * Math.cos((t + 0.12) * TAU);
      caps.push({ x: x + 0.1 * (hash01(k, 2, 3) - 0.5), y: y + 0.1 * (hash01(k, 4, 3) - 0.5), z: 0.44 + 0.2 * hash01(k, 7, 3) + (0.26 + 0.42 * hash01(k, 3, 3)) * up, k });
    }));
    const lw = Math.max(0.6, p.B * 0.008);
    for (const { x, y, z, k } of caps.sort((a, b) => depth(p, a.x, a.y) - depth(p, b.x, b.y))) {
      const a = hash01(k, 5, 3) * TAU + 0.7 * Math.sin((turn + hash01(k, 8, 3)) * TAU), tip = 0.5 * Math.sin((turn + hash01(k, 6, 3)) * TAU), s = 0.05, at = (u: number, v: number): number[] => [x + Math.cos(a) * u - Math.sin(a) * v, y + Math.sin(a) * u + Math.cos(a) * v, z + tip * u];
      p.poly([...at(-s * 0.5, -s * 0.5), ...at(s * 0.5, -s * 0.5), ...at(s * 0.5, s * 0.5), ...at(-s * 0.5, s * 0.5)].map((q, i) => (i % 3 === 2 ? q - 0.024 : q)), festive(p, '#1a1c2a'));
      p.poly([...at(-s, -s), ...at(s, -s), ...at(s, s), ...at(-s, s)], festive(p, '#3b4060', 1 + tip * 0.5));
      const [tx, ty, tz] = at(s, s); p.line(x, y, z + 0.003, tx, ty, tz, festive(p, '#ffcf4a'), lw); p.line(tx, ty, tz, tx, ty, tz - 0.04, festive(p, '#ffcf4a'), lw * 1.2);
    }
  });
}

// A low stage with a lectern, the president in red and gold, and professors in their colors.
function dais(m: DistrictModel, x: number, y: number, w: number, d: number): void {
  m.box(x, y, 0, w, d, 0.06, '#8c2f39', { top: '#b23a48' });
  const cx = x + w / 2;
  m.add(cx - 0.05, y + d - 0.07, 0.06, cx + 0.05, y + d - 0.01, 0.2, (p) => { p.box(cx - 0.04, y + d - 0.06, 0.06, 0.08, 0.04, 0.12, '#6b4a2f'); p.box(cx - 0.05, y + d - 0.07, 0.18, 0.1, 0.06, 0.014, '#8a5d3b'); });
  ([[0, '#b3202a'], [-0.34, '#3f6b4f'], [-0.2, '#5b3f8c'], [0.2, '#2f5f8f'], [0.34, '#8c5b2f']] as const).forEach(([u, hex], k) => m.add(cx + u - 0.04, y + 0.03, 0.06, cx + u + 0.04, y + 0.09, 0.28, (p) => graduate(p, cx + u, y + 0.06, 0.06, k * 5 + 1, false, hex)));
}

// ---- The patrol car on the dome ----------------------------------------------------------------------

const UNIFORM = '#27406b', TROUSERS = '#18233c';
// An officer: hands on hips, looking up, or on a ladder reaching for the next rung.
function officer(p: Painter, x: number, y: number, z: number, k: number, pose: 'hips' | 'reach'): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = 0.235 * p.zk, line = (pts: readonly number[], hex: string, w: number) => { g.strokeStyle = hex; g.lineWidth = w; g.beginPath(); for (let i = 0; i < pts.length; i += 2) { const a = X + pts[i] * H, b = Y - pts[i + 1] * H; if (i) g.lineTo(a, b); else g.moveTo(a, b); } g.stroke(); };
  if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.22)'; g.beginPath(); g.ellipse(X + H * 0.12, Y, H * 0.22, H * 0.08, 0, 0, TAU); g.fill(); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const wide = pose === 'hips' ? 0.09 : 0.06, shirt = p.col('#4a6ea8'), sleeve = Math.max(1, H * 0.085);
  line([-wide, 0, -0.05, 0.42], p.col(TROUSERS), H * 0.13); line([wide, 0, 0.05, 0.42], p.col(TROUSERS), H * 0.13);
  g.fillStyle = shirt; g.fillRect(X - H * 0.14, Y - H * 0.79, H * 0.28, H * 0.37); g.fillStyle = p.col('#1b1d22'); g.fillRect(X - H * 0.145, Y - H * 0.45, H * 0.29, H * 0.05);
  if (pose === 'hips') for (const s of [-1, 1]) line([s * 0.14, 0.74, s * 0.33, 0.58, s * 0.15, 0.46], shirt, sleeve);
  else { line([-0.12, 0.72, -0.2, 1.08], shirt, sleeve); line([0.12, 0.72, 0.2, 0.98], shirt, sleeve); }
  g.fillStyle = p.col(['#e0ac82', '#8d5a3b', '#f1c9a5'][k % 3]); g.beginPath(); g.arc(X, Y - H * 0.91, H * 0.12, 0, TAU); g.fill();
  // The cap, tipped back to look up.
  g.fillStyle = p.col(UNIFORM); g.beginPath(); g.ellipse(X, Y - H * 0.985, H * 0.155, H * 0.075, -0.12, 0, TAU); g.fill();
  g.fillStyle = p.col('#f0c050'); g.beginPath(); g.arc(X, Y - H * 0.98, Math.max(0.6, H * 0.03), 0, TAU); g.arc(X + H * 0.07, Y - H * 0.68, Math.max(0.6, H * 0.03), 0, TAU); g.fill();
  g.lineCap = 'butt'; g.lineJoin = 'round';
}
function officers(m: DistrictModel, spots: readonly Spot[], z = 0): void { for (const [x, y, k] of spots) m.add(x - 0.045, y - 0.03, z, x + 0.045, y + 0.03, z + 0.25, (p) => officer(p, x, y, z, k, 'hips')); }

// A ladder leaning toward -y, from (x, y1) on height z up to (x, y0) at the top, with an officer most of
// the way up it and nowhere near the dome. Its box starts at y = `from`, clear of any steps it leans over.
function shortLadder(m: DistrictModel, x: number, y0: number, y1: number, z: number, h: number, turn: number, from = y0): void {
  m.add(x - 0.06, from, z, x + 0.06, y1, z + h + 0.14, (p) => {
    const front = depth(p, x, y1) > depth(p, x, y0), at = (u: number, t: number): [number, number, number] => [x + u, y1 + (y0 - y1) * t, z + h * t], lw = Math.max(1, p.B * 0.014), who = () => { const t = 0.5 + (turn >= 0.5 ? 0.06 : 0), [ox, oy, oz] = at(0, t); officer(p, ox, oy + 0.015, oz, 2, 'reach'); };
    if (!front) who();
    for (const u of [-0.05, 0.05]) p.line(...at(u, 0), ...at(u, 1), p.col('#f2951f'), lw);
    for (let k = 1; k < 10; k++) p.line(...at(-0.05, k / 10), ...at(0.05, k / 10), p.col('#ffc05c'), lw * 0.75);
    if (front) who();
  });
}

// One of the town's own patrol cars, lengthwise along x with its nose toward +x, on height z. `lamp` is
// the side of its light bar that's flashing: 0 red, 1 blue.
function squadCar(p: Painter, x: number, y: number, z: number, lamp: 0 | 1): void {
  const L = 0.34, W = 0.155, x0 = x - L / 2, y0 = y - W / 2, night = !!p.night, tone = (hex: string, f: number) => (night ? p.lit(hex, f * 0.7) : p.col(hex, f)), side = p.visible('s') ? 's' : 'n', plane = side === 's' ? y0 + W : y0, f = p.shadeOf(side), out = side === 's' ? 0.003 : -0.003;
  // Its lights throw their color round it first, so that they don't wash out the car.
  const ly = lamp ? y + 0.025 : y - 0.025, hue = lamp ? '#4f86ff' : '#ff3b30';
  glowAt(p, x - 0.024, ly, z + 0.12, night ? 0.55 : 0.24, hue, night ? 0.75 : 0.42);
  p.disc(x + 0.01, y - 0.01, z + 0.001, 0.15, 'rgba(18,28,39,0.3)');
  p.box(x0, y0, z + 0.026, L, W, 0.062, night ? '#ffffff' : '#f6f6f2', { top: '#f6f6f2', faces: allSides((q, s) => {
    const [pl, lo, hi] = span(s, x0, y0, L, W), g = q.shadeOf(s);
    q.wall(s, pl, lo, hi, z + 0.026, z + 0.088, tone('#f6f6f2', g)); q.wall(s, pl, lo, hi, z + 0.026, z + 0.038, tone('#33383f', g));
    if (s === 's' || s === 'n') { q.wall(s, pl, lo, hi, z + 0.054, z + 0.072, tone('#2f63d6', g)); return; }
    q.wall(s, pl, lo + 0.03, hi - 0.03, z + 0.044, z + 0.062, tone('#33383f', g));
    for (const u of [lo + 0.006, hi - 0.03]) q.wall(s, pl, u, u + 0.024, z + 0.062, z + 0.078, q.lit(s === 'e' ? '#fff3c4' : '#ff4a3a', night ? 1 : 0.95));
  }) });
  p.flat(x0, y0, z + 0.0885, L, W, tone('#f6f6f2', 1.04));
  // The cabin: raked glass, a white roof and its light bar.
  const zb = z + 0.088, zt = z + 0.146, a0 = x - 0.118, a1 = x + 0.078, b0 = x - 0.082, b1 = x + 0.034, i = 0.012, glass = (g: number) => (night ? p.lit('#26384c', g * 1.2) : p.col('#33475a', g * 1.15));
  if (facing(p, 0.8, 0, 0.6)) p.poly([a1, y0 + i, zb, a1, y0 + W - i, zb, b1, y0 + W - i * 1.6, zt, b1, y0 + i * 1.6, zt], glass(0.95));
  if (facing(p, -0.85, 0, 0.52)) p.poly([a0, y0 + i, zb, a0, y0 + W - i, zb, b0, y0 + W - i * 1.6, zt, b0, y0 + i * 1.6, zt], glass(0.95));
  const v = side === 's' ? y0 + W - i : y0 + i, vt = side === 's' ? y0 + W - i * 1.6 : y0 + i * 1.6;
  p.poly([a0, v, zb, a1, v, zb, b1, vt, zt, b0, vt, zt], glass(f));
  p.line(x - 0.022, v + out, zb, x - 0.024, vt + out, zt, tone('#f6f6f2', f), Math.max(0.8, p.B * 0.012));
  p.poly([b0, y0 + i * 1.6, zt, b1, y0 + i * 1.6, zt, b1, y0 + W - i * 1.6, zt, b0, y0 + W - i * 1.6, zt], tone('#f6f6f2', 1.04));
  for (const u of [x - 0.108, x + 0.108]) { const ring = (r: number): number[] => { const o: number[] = []; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; o.push(u + Math.cos(a) * r, plane + out, z + 0.032 + Math.sin(a) * r); } return o; }; p.poly(ring(0.031), night ? '#14161b' : p.col('#1f2124')); p.poly(ring(0.014), tone('#b9c0c6', f)); }
  const bar = (k: 0 | 1) => { const on = lamp === k, hex = k ? '#4f86ff' : '#ff3b30', yb = k ? y : y - 0.05; p.box(x - 0.042, yb, zt, 0.036, 0.05, 0.02, on ? hex : k ? '#2450a8' : '#9c2a24', { glow: on }); };
  if (depth(p, x, y + 0.03) > depth(p, x, y - 0.03)) { bar(0); bar(1); } else { bar(1); bar(0); }
  glowAt(p, x - 0.024, ly, zt + 0.018, night ? 0.13 : 0.075, hue, 0.85); glowAt(p, x - 0.024, ly, zt + 0.018, 0.04, '#ffffff', 0.9);
}

// The patrol car, set down square on the flat top of a dome at height z between two traffic cones.
function carOnDome(m: DistrictModel, x: number, y: number, z: number, turn: number): void {
  m.add(x - 0.175, y - 0.085, z, x + 0.175, y + 0.085, z + 0.19, (p) => squadCar(p, x, y, z, Math.floor(turn * 4) % 2 ? 1 : 0));
  for (const u of [-0.205, 0.205]) m.add(x + u - 0.025, y - 0.02, z, x + u + 0.025, y + 0.02, z + 0.08, (p) => {
    const g = ctx(p), X = p.X(x + u, y), Y = p.Y(x + u, y, z - 0.014), R = 0.03 * p.S, H = 0.085 * p.zk, c = (hex: string) => (p.night ? p.lit(hex, 0.8) : p.col(hex));
    g.fillStyle = c('#e2551a'); g.beginPath(); g.ellipse(X, Y, R, R * 0.5, 0, 0, TAU); g.fill();
    g.fillStyle = c('#ff6f2c'); g.beginPath(); g.moveTo(X - R * 0.7, Y); g.lineTo(X, Y - H); g.lineTo(X + R * 0.7, Y); g.closePath(); g.fill();
    g.fillStyle = c('#ffffff'); g.fillRect(X - R * 0.4, Y - H * 0.55, R * 0.8, Math.max(1, H * 0.18));
  });
}

// ---- The quadrangle --------------------------------------------------------------------------------

const WALKS: readonly (readonly number[])[] = [
  [2, 4.1, 2, 2.05], [0.98, 3.7, 3.02, 2.12], [0.98, 2.12, 3.02, 3.7], [0.82, 2.08, 4.1, 2.08], [0.94, 0.95, 0.94, 3.72], [0.94, 3.72, 3.74, 3.72], [3.06, 1.0, 3.06, 3.72],
];
// Clips what follows to the lot, until the context is restored.
function clipToLot(p: Painter, size: number): CanvasRenderingContext2D {
  const g = ctx(p), a = 0.03, b = size - 0.03;
  g.save(); g.beginPath();
  for (const [x, y] of [[a, a], [b, a], [b, b], [a, b]]) g.lineTo(p.X(x, y), p.Y(x, y, 0));
  g.closePath(); g.clip();
  return g;
}
// People who keep out of each other's way and of everything else.
function apart(m: DistrictModel, flow: readonly Spot[], z = 0): Spot[] {
  const kept: Spot[] = [];
  for (const q of clearOf(m, flow.filter(([x, y]) => x > 0.06 && y > 0.06 && x < m.size - 0.06 && y < m.size - 0.06), 0.03, z)) if (kept.every(([a, b]) => Math.abs(a - q[0]) > 0.062 || Math.abs(b - q[1]) > 0.055)) kept.push(q);
  return kept;
}

function quadrangle(m: DistrictModel, st: Stage, now: Showing): void {
  const { turn } = now, stone = '#e9dfc8', shut = st.closed;
  lot(m, C.lawn, (p) => {
    for (let k = 0; k < 8; k++) p.flat(1.0 + k * 0.256, 2.1, 0.0035, 0.128, 1.6, p.col('#92da7d'));
    const g = clipToLot(p, 4);
    WALKS.forEach((w, k) => { trail(p, w, k === 0 ? 0.24 : k > 2 ? 0.14 : 0.13, 0.005, p.col('#d3c6a8')); });
    WALKS.forEach((w, k) => { trail(p, w, k === 0 ? 0.21 : k > 2 ? 0.115 : 0.105, 0.0055, p.col(stone)); });
    p.disc(2, 2.91, 0.006, 0.235, p.col('#d3c6a8')); p.disc(2, 2.91, 0.0065, 0.215, p.col(stone));
    g.restore();
  });
  wing(m, 0.2, 0.36, 0.62, 2.5, 0.56, 0.25, 11, { door: 'e', ivy: 's', shut });
  wing(m, 3.18, 0.36, 0.62, 1.56, 0.56, 0.25, 23, { door: 'w', ivy: 'e', shut });
  // Arcades join the library to the wings.
  for (const x of [0.82, 2.78]) m.solid(x, 0.5, 0, 0.4, 0.36, 0.34, BRICK, { top: '#8b95a1', faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, x, 0.5, 0.4, 0.36), f = p.shadeOf(s);
    if (s === 'e' || s === 'w') return;
    p.wall(s, plane, lo, hi, 0.29, 0.34, p.col(LIME, f));
    for (let k = 0; k < 3; k++) { const u = lo + (k + 0.5) * 0.4 / 3; wallShape(p, s, plane, arch(u, 0.058, 0, 0.27), p.col(LIME, f)); wallShape(p, s, plane, arch(u, 0.042, 0, 0.25), staffLit(p) ? p.lit('#e8a95a') : p.col('#5a4238', f)); }
  }) });
  library(m, st);
  bellTower(m, turn, shut);
  // The front: a low wall, stone piers and iron gates, open by day and shut when the campus is.
  for (const [x, w] of [[0.9, 0.86], [2.24, 1.7]]) m.box(x, 3.86, 0, w, 0.06, 0.1, BRICK, { top: LIME });
  m.box(3.88, 2.24, 0, 0.06, 1.62, 0.1, BRICK, { top: LIME });
  for (const x of [1.76, 2.12]) m.add(x, 3.83, 0, x + 0.12, 3.95, 0.4, (p) => {
    p.box(x + 0.01, 3.84, 0, 0.1, 0.1, 0.28, BRICK, { faces: allSides((q, s) => { const [pl, lo, hi] = span(s, x + 0.01, 3.84, 0.1, 0.1); q.wall(s, pl, lo, hi, 0, 0.05, q.col(LIME, q.shadeOf(s))); }) });
    p.box(x, 3.83, 0.28, 0.12, 0.12, 0.03, LIME);
    if (p.night) glowAt(p, x + 0.06, 3.89, 0.35, 0.15, '#ffe2a0', 0.5);
    p.blob(x + 0.06, 3.89, 0.345, 0.03, p.night ? '#ffffff' : '#f4efe2');
  });
  const gate = (x0: number, y0: number, x1: number, y1: number) => m.add(Math.min(x0, x1) - 0.006, Math.min(y0, y1) - 0.006, 0, Math.max(x0, x1) + 0.006, Math.max(y0, y1) + 0.006, 0.26, (p) => {
    const iron = p.col('#2b3038'), lw = Math.max(0.8, p.B * 0.009), n = 5;
    for (let k = 0; k <= n; k++) { const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; p.line(x, y, 0.01, x, y, 0.19 + 0.05 * Math.sin(t * Math.PI * 0.5), iron, lw); }
    for (const z of [0.03, 0.17]) p.line(x0, y0, z, x1, y1, z, iron, lw);
  });
  if (shut) { gate(1.89, 3.89, 1.992, 3.89); gate(2.11, 3.89, 2.008, 3.89); } else { gate(1.89, 3.81, 1.89, 3.69); gate(2.11, 3.81, 2.11, 3.69); }
  for (const [x, y, kind, s, k] of [[1.14, 1.86, 1, 0.95, 3], [2.86, 1.86, 1, 0.95, 8], [3.42, 2.36, 2, 1.3, 1], [3.64, 2.92, 1, 1.45, 5], [3.36, 3.38, 1, 1.25, 9], [0.52, 0.18, 0, 0.9, 2], [3.5, 0.19, 0, 0.85, 4], [1.16, 3.8, 2, 0.8, 6]] as const) tree(m, x, y, kind, s, k);
  for (const [x, y] of [[1.47, 2.22], [2.53, 2.22], [1.84, 3.62], [2.16, 3.62], [2.76, 2.02], [1.03, 2.9], [2.98, 2.9], [2.86, 3.79], [3.2, 2.02], [1.03, 3.62]] as const) lampPost(m, x, y, 0.34);
  bikes(m, 3.3, 3.6, 6);
  const grad = st.event;
  if (grad) {
    dais(m, 1.55, 2.12, 0.9, 0.2);
    graduation(m, [[1.15, 1.31, 1.47, 1.63, 1.79], [2.21, 2.37, 2.53, 2.69, 2.85]], [2.52, 2.74, 2.96, 3.18, 3.4], turn);
    students(m, apart(m, [[3.2, 2.5, 3], [3.22, 2.62, 11], [3.19, 2.76, 24], [3.24, 2.9, 31], [3.2, 3.06, 45], [3.22, 3.2, 52], [1.36, 3.72, 66], [1.54, 3.71, 71], [2.4, 3.7, 83], [2.56, 3.71, 90], [2.72, 3.69, 97], [2.03, 3.7, 104]]));
  } else {
    // The sundial in the middle of the green.
    m.add(1.93, 2.84, 0, 2.07, 2.98, 0.2, (p) => { p.cylinder(2, 2.91, 0, 0.03, 0.068, LIME); p.cylinder(2, 2.91, 0.03, 0.13, 0.028, LIME, false); p.cylinder(2, 2.91, 0.13, 0.15, 0.052, LIME); p.poly([2, 2.875, 0.151, 2, 2.94, 0.151, 2, 2.94, 0.195], p.col('#d9a441')); });
    noticeboard(m, 1.23, 2.2);
    bench(m, 1.36, 2.01, true); bench(m, 2.63, 2.01, true); bench(m, 0.865, 2.5, false);
  }
  if (now.scene === 1) {
    carOnDome(m, DOME.x, DOME.y, DOME.top, turn);
    if (grad) shortLadder(m, 1.36, 1.625, 1.8, 0, 0.44, turn);
    else { shortLadder(m, 1.68, 1.915, 2.17, 0, 0.5, turn, 2.035); officers(m, [[1.62, 2.4, 0], [1.44, 2.46, 1]]); }
  }
  if (shut) { gardener(m, 1.42, 2.72); return; }
  if (grad) return;
  for (const [x, y, k] of [[1.34, 2.78, 3], [1.46, 2.86, 7], [2.62, 2.92, 11], [2.42, 3.52, 17]] as const) reader(m, x, y, k);
  frisbee(m, 2.36, 2.44, 2.8, 2.72, turn);
  const flow = st.busy ? WALKS.flatMap((w, k) => stream(w, k === 0 ? 0.13 : 0.19, 31 + k * 7, turn, k === 0 ? 0.075 : 0.035)) : [...stream(WALKS[0], 0.62, 3, turn, 0.06), ...stream(WALKS[1], 0.8, 5, turn, 0.02), ...stream(WALKS[4], 1.1, 9, turn, 0.02), [2.6, 3.72, 40], [3.06, 2.5, 51]] as Spot[];
  students(m, apart(m, flow).slice(0, 90));
}

// ---- The modern campus -------------------------------------------------------------------------------

const WHITE = '#f3f0e9', TEAK = '#cb9056', TEAK_DARK = '#a26b39', PANE = '#8fc6d9', PLAZA = 0.12;

// A floor of glass between a planted slab above and one below: timber fins, a few solid timber bays.
function terrace(m: DistrictModel, x: number, y: number, z: number, w: number, d: number, h: number, salt: number, shut: boolean): void {
  const top = z + h - 0.036;
  m.solid(x, y, z, w, d, h - 0.036, PANE, { faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, x, y, w, d), f = p.shadeOf(s), n = Math.max(2, Math.round((hi - lo) / 0.115)), step = (hi - lo) / n, slim = Math.max(0.5, p.B * 0.005);
    p.wall(s, plane, lo, hi, z, top, p.col('#5d7381', f));
    for (let k = 0; k < n; k++) {
      const a = lo + k * step, timber = (k * 5 + salt) % 7 === 0;
      p.wall(s, plane, a, a + step, z, top, timber ? p.col(TEAK, f) : shut && !p.night ? p.col(k % 4 ? '#50687a' : '#c3bcab', f) : pane(p, s, k + salt, 0.82, PANE));
      if (timber && p.B >= 48) for (let i = 1; i < 4; i++) { const [u, v] = onWall(s, plane, a + step * i / 4); p.line(u, v, z, u, v, top, p.col(TEAK_DARK, f), slim); }
    }
    p.wall(s, plane, lo, hi, z, z + 0.022, p.col(WHITE, f * 0.95));
    for (let k = 0; k <= n; k++) { const a = Math.min(hi - 0.014, Math.max(lo, lo + k * step - 0.007)); p.wall(s, plane, a, a + 0.014, z + 0.022, top, p.col(TEAK, f * 1.06)); }
    if (p.B >= 64) { const [a0, b0] = onWall(s, plane, lo), [a1, b1] = onWall(s, plane, hi); p.line(a0, b0, z + (h - 0.036) * 0.62, a1, b1, z + (h - 0.036) * 0.62, p.rgba('#f3f0e9', 0.55), slim); }
  }) });
  m.box(x - 0.035, y - 0.035, top, w + 0.07, d + 0.07, 0.036, WHITE, { top: '#e2ddd2' });
}
// A bed of planting on a roof or along a wall, with shrubs in it.
function bed(m: DistrictModel, x: number, y: number, z: number, w: number, d: number, seed: number, flower = '#f4c542'): void {
  m.box(x, y, z, w, d, 0.034, '#cdc7ba', { top: '#69ac52' });
  const n = Math.max(1, Math.round(Math.max(w, d) / 0.15));
  for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, r = Math.min(0.044, Math.min(w, d) * 0.42) * (0.8 + 0.2 * hash01(k, 1, seed)); shrub(m, w > d ? x + w * t : x + w / 2, w > d ? y + d / 2 : y + d * t, r, ['#4c9645', '#6fb050', '#3f8a48'][(k + seed) % 3], k % 2 ? flower : undefined, z + 0.034); }
}
// A parasol in two shades over a round table on height z, or furled.
function parasol(m: DistrictModel, x: number, y: number, z: number, hex: string, open: boolean): void {
  const r = 0.135, top = z + 0.3, rim = top - 0.06;
  m.add(x - r, y - r, z, x + r, y + r, top + 0.02, (p) => {
    const lw = Math.max(1, p.B * 0.011), post = p.col('#7d8288');
    p.disc(x + 0.02, y - 0.02, z + 0.002, open ? r * 0.85 : 0.05, 'rgba(22,34,48,0.14)');
    p.line(x, y, z, x, y, z + 0.07, post, lw); p.disc(x, y, z + 0.075, 0.056, p.col('#fbfaf5')); p.line(x, y, z + 0.075, x, y, top, post, lw);
    if (!open) { p.poly([x - 0.018, y, z + 0.13, x + 0.018, y, z + 0.13, x, y, top], p.col(hex, 0.85)); return; }
    const wedges = Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) / 8 * TAU; return { k, c: Math.cos(a), s: Math.sin(a) }; }).sort((q, u) => depth(p, q.c, q.s) - depth(p, u.c, u.s));
    for (const { k, c, s } of wedges) { const a0 = k / 8 * TAU, a1 = (k + 1) / 8 * TAU, right = p.A(c, s) - p.A(0, 0) - (p.Bv(c, s) - p.Bv(0, 0)); p.poly([x, y, top, x + Math.cos(a0) * r, y + Math.sin(a0) * r, rim, x + Math.cos(a1) * r, y + Math.sin(a1) * r, rim], p.col(hex, (k % 2 ? 1.08 : 0.94) - 0.09 * right)); }
  });
}
// A glass rail along [x0, y0, x1, y1] on height z.
function glassRail(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, z: number): void {
  m.add(Math.min(x0, x1) - 0.004, Math.min(y0, y1) - 0.004, z, Math.max(x0, x1) + 0.004, Math.max(y0, y1) + 0.004, z + 0.085, (p) => {
    p.poly([x0, y0, z, x1, y1, z, x1, y1, z + 0.078, x0, y0, z + 0.078], p.rgba('#bfe3ee', p.night ? 0.22 : 0.4));
    p.line(x0, y0, z + 0.08, x1, y1, z + 0.08, p.col(TEAK), Math.max(0.8, p.B * 0.012));
  });
}

// The library: a round glass reading room in a ring of timber columns under one big, shallow dome, a
// lattice of timber and glass that glows like a lantern after dark.
const SHELL = { x: 2.76, y: 1.04, r: 0.79, z: 0.57, rise: 0.36, top: 0.955 };
function lantern(m: DistrictModel, shut: boolean): void {
  const { x, y, r, z, rise } = SHELL, R = (r * r + rise * rise) / (2 * rise), up = (q: number) => z + Math.sqrt(R * R - q * q) - (R - rise);
  m.add(x - r, y - r, PLAZA, x + r, y + r, SHELL.top, (p) => {
    const lit = staffLit(p), mid = depth(p, x, y), at = (a: number, q: number, zz: number): number[] => [x + Math.cos(a) * q, y + Math.sin(a) * q, zz];
    p.cylinder(x, y, PLAZA, PLAZA + 0.03, r, TEAK_DARK); p.disc(x, y, PLAZA + 0.031, r * 0.985, p.col(TEAK));
    if (lit) glowAt(p, x, y, PLAZA + 0.1, 1.05, '#ffcf7a', 0.3);
    const column = (k: number) => { const a = k / 22 * TAU, [cx, cy] = at(a, r * 0.95, 0); p.cylinder(cx, cy, PLAZA + 0.03, z - 0.05, 0.015, TEAK, false); };
    for (let k = 0; k < 22; k++) if (depth(p, x + Math.cos(k / 22 * TAU), y + Math.sin(k / 22 * TAU)) < mid) column(k);
    // Curved glass, with readers at the tables and the stacks behind them.
    for (let k = 0; k < 28; k++) {
      const a0 = k / 28 * TAU, a1 = (k + 1) / 28 * TAU, am = (a0 + a1) / 2, q = r * 0.86, f = faceShade(p, Math.cos(am), Math.sin(am));
      if (f === null) continue;
      const quad = (t0: number, t1: number, zb: number, zt: number, fill: string) => p.poly([...at(a0 + (a1 - a0) * t0, q, zb), ...at(a0 + (a1 - a0) * t1, q, zb), ...at(a0 + (a1 - a0) * t1, q, zt), ...at(a0 + (a1 - a0) * t0, q, zt)], fill);
      const z0 = PLAZA + 0.03, z1 = z - 0.05;
      quad(0, 1, z0, z1, p.col(WHITE, f)); quad(0.07, 0.93, z0 + 0.012, z1 - 0.008, lit ? p.lit(k % 5 === 2 ? '#ffedc2' : WARM) : p.col(shut ? '#50687a' : PANE, p.night ? 0.5 : f * (0.94 + 0.14 * hash01(k, 2, 9))));
      if (!shut) { const dark = lit ? '#8a5a2c' : p.col('#4b6674', p.night ? 0.6 : f); quad(0.07, 0.93, z0 + 0.012, z0 + 0.05, dark); if (k % 3) { quad(0.32, 0.62, z0 + 0.05, z0 + 0.11, dark); quad(0.39, 0.55, z0 + 0.11, z0 + 0.145, dark); } else for (let i = 0; i < 3; i++) quad(0.16 + i * 0.25, 0.32 + i * 0.25, z0 + 0.07, z0 + 0.2, lit ? ['#b8483a', '#3f6f9f', '#6b8f4a'][i] : p.col(['#b8483a', '#3f6f9f', '#6b8f4a'][i], (p.night ? 0.5 : f) * 0.9)); }
    }
    for (let k = 0; k < 22; k++) if (depth(p, x + Math.cos(k / 22 * TAU), y + Math.sin(k / 22 * TAU)) >= mid) column(k);
    p.cylinder(x, y, z - 0.05, z, r * 1.0, WHITE);
    // The dome: panes, then its timber lattice, then a flat bronze ring at the crown.
    const prof: number[] = [], n = 9, r0 = r * 0.965;
    for (let k = 0; k <= n; k++) { const q = r0 * Math.cos(k / n * 1.36); prof.push(q, up(q)); }
    new Mesh().revolve(x, y, prof, 36, lit ? '#ffdc94' : shut && !p.night ? '#8fb3c2' : '#a6deee', { lit }).draw(p, { contrast: lit ? 1.1 : 1.7 });
    const bar = lit ? p.lit('#8d5a2b') : p.col(TEAK_DARK), lw = Math.max(0.7, p.B * 0.011);
    for (let k = 0; k < 26; k++) for (const way of [-1, 1]) {
      const run: number[] = [], stroke = () => { if (run.length > 3) p.strokePoly(run, bar, lw, false); run.length = 0; };
      for (let i = 0; i <= 12; i++) {
        const q = r0 - (r0 - 0.17) * i / 12, a = (k + 0.5) / 26 * TAU + way * i / 12 * 1.05, slope = q / R;
        if (facing(p, Math.cos(a) * slope, Math.sin(a) * slope, Math.sqrt(1 - slope * slope))) run.push(...at(a, q, up(q) + 0.002)); else stroke();
      }
      stroke();
    }
    p.cylinder(x, y, SHELL.top - 0.045, SHELL.top, 0.2, '#b98a4e'); p.disc(x, y, SHELL.top + 0.001, 0.165, lit ? p.lit('#fff2cc') : p.col('#d9c39a'));
    if (lit) { glowAt(p, x, y, z + rise * 0.6, 0.95, '#ffcf7a', 0.26); }
  });
  m.mark(x - r * 0.78, y - r * 0.78, r * 1.56, r * 1.56, z + 0.2);
  m.mark(x - 0.4, y - 0.4, 0.8, 0.8, SHELL.top - 0.05);
  m.pool(x - 0.1, y + 1.15, 0.8, 0.22, true);
}

const LAWN = { x0: 1.45, y0: 2.3, x1: 3.82, y1: 3.68 };
const TRACKS: readonly (readonly number[])[] = [[1.45, 2.42, 3.74, 3.6], [1.52, 3.62, 3.3, 2.32], [0.1, 3.84, 3.9, 3.84]];

function modernCampus(m: DistrictModel, st: Stage, now: Showing): void {
  const { turn } = now, shut = st.closed, grad = st.event;
  lot(m, '#ddd8cc', (p) => {
    for (let k = 1; k < 12; k++) p.line(0.03 + k * 0.33, 3.68, 0.004, 0.03 + k * 0.33, 3.97, 0.004, p.col('#c8c2b4'), Math.max(0.5, p.B * 0.005));
    p.flat(LAWN.x0, LAWN.y0, 0.004, LAWN.x1 - LAWN.x0, LAWN.y1 - LAWN.y0, p.col(C.lawn));
    for (let k = 0; k < 6; k++) p.flat(LAWN.x0 + k * 0.395, LAWN.y0, 0.0045, 0.1975, LAWN.y1 - LAWN.y0, p.col('#92da7d'));
    // Stepping slabs across the grass.
    for (const [ax, ay, bx, by] of [TRACKS[0], TRACKS[1]]) { const len = Math.hypot(bx - ax, by - ay), n = Math.round(len / 0.105); for (let k = 0; k <= n; k++) { const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, u = (bx - ax) / len, v = (by - ay) / len; groundPoly(p, [x - u * 0.038 - v * 0.062, y - v * 0.038 + u * 0.062, x + u * 0.038 - v * 0.062, y + v * 0.038 + u * 0.062, x + u * 0.038 + v * 0.062, y + v * 0.038 - u * 0.062, x - u * 0.038 + v * 0.062, y - v * 0.038 - u * 0.062], 0.006, p.col('#ece7db')); } }
  });
  // The plaza, drawn with the ground since everything stands on it or in front of it, and broad steps
  // of concrete and timber down to the lawn on two sides.
  for (const [a, b, pw, pd] of [[0.1, 0.1, 3.8, 1.9], [0.1, 2.0, 1.05, 1.68]] as const) {
    m.add(a, b, 0, a + pw, b + pd, 0, (p) => p.box(a, b, 0, pw, pd, PLAZA, '#d8d3c7', { top: '#e6e1d6' }));
    m.mark(a, b, pw, pd, PLAZA);
  }
  for (let k = 0; k < 3; k++) {
    const h = 0.09 - k * 0.03, a = 1.15 + k * 0.1, b = 2.0 + k * 0.1, top = k === 1 ? '#e2ab6e' : '#efebe2';
    m.box(a, b, 0, 3.9 - a, 0.1, h, '#d2ccbf', { top }); m.box(a, b + 0.1, 0, 0.1, 3.68 - b - 0.1, h, '#d2ccbf', { top });
  }
  // Four floors of teaching rooms, each stepping back behind a garden.
  const x = 0.24, w = 0.8, y = 0.24, fh = 0.3;
  ([[3.2, 11], [2.42, 4], [1.64, 23], [0.86, 17]] as const).forEach(([d, salt], k) => terrace(m, x, y, PLAZA + k * fh, w, d, fh, salt, shut));
  for (let k = 0; k < 3; k++) {
    const z = PLAZA + (k + 1) * fh, y0 = y + 2.42 - k * 0.78 + 0.08, y1 = y + 3.2 - k * 0.78;
    bed(m, x + 0.03, y1 - 0.13, z, w - 0.06, 0.1, 3 + k, ['#f4c542', '#e98ad0', '#ff8a5c'][k]); bed(m, x + 0.03, y0 + 0.02, z, 0.1, y1 - y0 - 0.2, 7 + k);
    glassRail(m, x - 0.02, y1 + 0.022, x + w + 0.02, y1 + 0.022, z); glassRail(m, x + w + 0.022, y0 - 0.02, x + w + 0.022, y1 + 0.014, z);
    parasol(m, x + 0.56, y1 - 0.3, z, ['#ff8a5c', '#f4c542', '#e98ad0'][k], !shut);
    if (!shut) people(m, ([[0.5, y0 + 0.2, 5 + k], [0.94, y0 + 0.2, 12 + k], [0.62, y0 + 0.13, 23 + k]] as Spot[]).slice(0, st.busy ? 3 : 1 + (k % 2)), z);
  }
  solar(m, x + 0.1, y + 0.12, PLAZA + 4 * fh, 4, 5, 0.15, 0.125);
  // The stair tower: timber slats to a glass lantern, the tallest thing on the campus.
  const tx = 1.1, ty = 0.42, tw = 0.3, th = 1.62;
  m.solid(tx, ty, PLAZA, tw, tw, th - PLAZA, TEAK, { faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, tx, ty, tw, tw), f = p.shadeOf(s), n = 9;
    for (let k = 0; k < n; k++) p.wall(s, plane, lo + (k + 0.62) * tw / n, lo + (k + 1) * tw / n, PLAZA, th, p.col(TEAK_DARK, f));
    p.wall(s, plane, lo + 0.11, hi - 0.11, PLAZA + 0.3, th - 0.05, staffLit(p) ? p.lit(WARM, 0.9) : p.col(shut ? '#50687a' : PANE, f));
    for (let z = PLAZA + 0.45; z < th - 0.08; z += 0.15) p.wall(s, plane, lo + 0.11, hi - 0.11, z, z + 0.014, p.col(WHITE, f));
    if (s === 's') p.wall(s, plane, lo + 0.08, hi - 0.08, PLAZA, PLAZA + 0.2, staffLit(p) ? p.lit(WARM) : p.col('#5d7381', f));
  }) });
  m.solid(tx + 0.015, ty + 0.015, th, tw - 0.03, tw - 0.03, 0.3, PANE, { faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, tx + 0.015, ty + 0.015, tw - 0.03, tw - 0.03), f = p.shadeOf(s);
    p.wall(s, plane, lo, hi, th, th + 0.3, staffLit(p) ? p.lit('#ffe3a3') : p.col(PANE, f * 1.05));
    for (let k = 0; k <= 3; k++) { const a = lo + (hi - lo - 0.014) * k / 3; p.wall(s, plane, a, a + 0.014, th, th + 0.3, p.col(WHITE, f)); }
    if (staffLit(p) && s === 's') glowAt(p, tx + tw / 2, ty + tw / 2, th + 0.15, 0.4, '#ffd98a', 0.4);
  }) });
  m.box(tx - 0.03, ty - 0.03, th + 0.3, tw + 0.06, tw + 0.06, 0.035, WHITE);
  lantern(m, shut);
  // A glass bridge at the second floor, from the teaching rooms to the library's dome.
  m.box(1.08, 1.28, PLAZA + fh, 0.885, 0.17, 0.026, WHITE);
  m.box(1.08, 1.29, PLAZA + fh + 0.026, 0.885, 0.15, 0.15, PANE, { top: WHITE, faces: allSides((p, s) => {
    const [plane, lo, hi] = span(s, 1.08, 1.29, 0.885, 0.15), f = p.shadeOf(s);
    p.wall(s, plane, lo, hi, PLAZA + fh + 0.026, PLAZA + fh + 0.176, staffLit(p) ? p.lit('#ffe3a3') : p.col(PANE, f));
    for (let k = 0; k <= 7; k++) { const a = lo + (hi - lo - 0.012) * k / 7; p.wall(s, plane, a, a + 0.012, PLAZA + fh + 0.026, PLAZA + fh + 0.176, p.col(TEAK, f)); }
  }) });
  // A long pool beside the library, lit from below after dark.
  m.add(3.63, 0.3, PLAZA, 3.83, 1.92, PLAZA, (p) => {
    p.flat(3.63, 0.3, PLAZA + 0.001, 0.2, 1.62, p.col('#bfb8aa')); p.flat(3.65, 0.32, PLAZA + 0.002, 0.16, 1.58, p.night ? p.lit('#38b6d0') : p.col('#63c3da'));
    for (let k = 0; k < 9; k++) { const v = 0.4 + k * 0.165; p.line(3.67 + 0.02 * (k % 3), v + 0.012 * sway(turn, k), PLAZA + 0.003, 3.76 + 0.02 * (k % 2), v - 0.03 + 0.012 * sway(turn, k), PLAZA + 0.003, p.night ? 'rgba(220,250,255,0.75)' : p.rgba('#ffffff', 0.75), Math.max(0.6, p.B * 0.007)); }
  });
  for (const [a, b, kind, s, k, z] of [[1.66, 0.42, 1, 1.15, 3, PLAZA], [1.66, 1.78, 3, 0.95, 7, PLAZA], [3.72, 2.42, 3, 0.9, 4, 0], [3.6, 2.76, 2, 1.35, 1, 0], [3.62, 3.34, 1, 1.4, 5, 0], [1.58, 3.56, 1, 1.05, 9, 0]] as const) tree(m, a, b, kind, s, k, z);
  // Low walls along the street with a slatted timber gate between them.
  for (const [a, len] of [[1.22, 1.16], [2.86, 1.06]]) m.box(a, 3.72, 0, len, 0.05, 0.1, '#d2ccbf', { top: WHITE });
  const leaf = (x0: number, y0: number, x1: number, y1: number) => m.add(Math.min(x0, x1) - 0.006, Math.min(y0, y1) - 0.006, 0, Math.max(x0, x1) + 0.006, Math.max(y0, y1) + 0.006, 0.2, (p) => {
    p.poly([x0, y0, 0.02, x1, y1, 0.02, x1, y1, 0.19, x0, y0, 0.19], p.col(TEAK_DARK, 0.9)); for (let k = 0; k <= 6; k++) { const t = k / 6; p.line(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.01, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.2, p.col('#e0a566'), Math.max(0.8, p.B * 0.014)); }
  });
  if (shut) { leaf(2.39, 3.745, 2.612, 3.745); leaf(2.626, 3.745, 2.85, 3.745); }
  for (const [a, b] of [[1.52, 2.36], [2.99, 2.36], [2.32, 3.82], [2.92, 3.82], [1.22, 3.9], [3.86, 3.9], [3.86, 2.36]] as const) lampPost(m, a, b, 0.3);
  for (const [a, b] of [[1.5, 0.96], [1.22, 1.86]]) m.add(a - 0.02, b - 0.02, PLAZA, a + 0.02, b + 0.02, PLAZA + 0.13, (p) => { p.cylinder(a, b, PLAZA, PLAZA + 0.1, 0.015, '#5d6168'); if (p.night) glowAt(p, a, b, PLAZA + 0.115, 0.12, '#ffe2a0', 0.5); p.cylinder(a, b, PLAZA + 0.1, PLAZA + 0.125, 0.016, p.night ? '#ffffff' : '#f4efe2'); });
  bikes(m, 0.24, 3.84, 9);
  noticeboard(m, 1.4, 3.88);
  if (now.scene === 1) {
    carOnDome(m, SHELL.x, SHELL.y, SHELL.top, turn);
    shortLadder(m, 2.5, 1.835, 1.992, PLAZA, 0.3, turn);
    if (!grad) officers(m, [[2.3, 2.45, 0], [2.12, 2.52, 1]]);
  }
  if (shut) { gardener(m, 2.2, 2.9); return; }
  if (grad) {
    dais(m, 2.1, 2.32, 0.84, 0.19);
    graduation(m, [[1.76, 1.92, 2.08, 2.24, 2.4], [2.76, 2.92, 3.08, 3.24, 3.4]], [2.74, 2.94, 3.14, 3.34, 3.54], turn);
    students(m, apart(m, [[1.6, 2.7, 3], [1.62, 2.86, 11], [1.58, 3.02, 24], [1.6, 3.2, 31], [2.5, 3.6, 45], [2.66, 3.62, 52], [2.58, 3.88, 60], [3.1, 3.86, 71]]));
    return;
  }
  // Readers on the grass and along the steps, the frisbee, and whoever is crossing.
  for (const [a, b, k] of [[2.3, 3.46, 3], [2.44, 3.52, 7], [3.2, 2.62, 11], [1.86, 2.96, 17]] as const) reader(m, a, b, k);
  frisbee(m, 2.62, 2.74, 3.14, 3.0, turn);
  people(m, apart(m, [[2.9, 2.15, 5], [3.02, 2.15, 9], [1.8, 2.15, 31], [3.4, 2.15, 44]], 0.06), 0.06, { seat: true, h: 0.17 });
  people(m, apart(m, [[1.3, 2.9, 14], [1.3, 3.02, 19], [1.3, 3.4, 27]], 0.06), 0.06, { seat: true, h: 0.17 });
  const flow = st.busy ? TRACKS.flatMap((t, k) => stream(t, k < 2 ? 0.12 : 0.17, 31 + k * 7, turn, k < 2 ? 0.05 : 0.07)) : [...stream(TRACKS[0], 0.7, 3, turn, 0.02), ...stream(TRACKS[2], 0.9, 5, turn, 0.05)];
  students(m, apart(m, flow).slice(0, 70));
  const up = st.busy ? [...stream([1.2, 1.9, 3.8, 1.94], 0.19, 77, turn, 0.03), ...stream([1.118, 2.0, 1.118, 3.6], 0.2, 81, turn, 0), ...stream([1.5, 1.0, 1.5, 1.9], 0.2, 85, turn, 0.05)] : [[1.34, 1.72, 21], [1.8, 1.92, 35], [3.3, 1.92, 48], [1.118, 2.8, 53]] as Spot[];
  students(m, apart(m, up, PLAZA).slice(0, 30), PLAZA);
}

export const UNIVERSITY = defineDistrict({
  key: 'university', name: 'University', family: 'services', size: 4, height: 2.6, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['Students on the green', 'The change of classes', 'Gates shut, one gardener', 'Graduation, and every cap in the air'],
  front: 'The green, its paths and the gates face +y; the domed library is at the back.',
  lit: 'staff',
  build: (m, v, st, now) => (v === 0 ? quadrangle(m, st, now) : modernCampus(m, st, now)),
});
