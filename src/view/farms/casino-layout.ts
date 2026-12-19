/* The Casino's layout at each size, and the lights the building and its animation share: the
   neon roofline and pilaster tubes, the sign board's neon pictures and bulb frame, the marquee
   canopy's bulbs and the pylon sign's (4x4). The building paints them in its own light; the
   animation paints the same tubes and bulbs again over it (bloom, hot bulbs, tubes switched off),
   only where they face the viewer, since its overlays are drawn over the whole building. */
import type { Painter } from './model.ts';
import { span, type Side } from './outcome-parts.ts';
import {
  AMBER, BOARD, CYAN, GLYPHS, GOLD, PINK, WHITE, bulb, glyphOnWall, sheepGlyph, tube, tubeWidth,
  type Glyph, type Light, type Pylon,
} from './casino-parts.ts';

export interface Box { x: number; y: number; w: number; d: number; h: number }
export type GlyphName = keyof typeof GLYPHS | 'sheep';
export interface Layout {
  hall: Box;
  core?: Box;                                  // a raised middle block under the dome
  dome?: readonly [number, number, number, number];   // cx, cy, r, base height
  door: number; doorW: number;
  canopy: { x0: number; x1: number; d: number; z: number; t: number };   // the marquee
  sign: { x0: number; x1: number; y: number; z0: number; z1: number; glyphs: readonly (readonly [GlyphName, number])[] };
  lights: readonly (readonly [number, number])[];      // searchlights on the hall's roof
  carpet: readonly [number, number, number];            // x0, x1 and where it ends
  topiaries: readonly (readonly [number, number, number])[];   // x, y, facing angle
  palms: readonly (readonly [number, number, number, number])[];   // x, y, height, lean
  fountain?: readonly [number, number, number];
  lot?: readonly [number, number, number, number];    // parking: x0, y0, x1, y1
  cars: readonly (readonly [number, number, string])[];   // parked along y
  limo?: readonly [number, number];
  drive?: readonly (readonly number[])[];             // asphalt polygons [x, y, ...]
  pylon?: Pylon;
  lamps: readonly (readonly [number, number])[];
}

const LAYOUTS: Readonly<Record<number, Layout>> = {
  2: {
    hall: { x: 0.16, y: 0.16, w: 1.68, d: 1.06, h: 0.48 },
    door: 1.0, doorW: 0.2,
    canopy: { x0: 0.6, x1: 1.4, d: 0.36, z: 0.27, t: 0.1 },
    sign: { x0: 0.38, x1: 1.62, y: 1.13, z0: 0.56, z1: 1.04, glyphs: [['horseshoe', 0.68], ['sheep', 1.0], ['star', 1.33]] },
    lights: [[0.34, 0.36], [1.66, 0.36]],
    carpet: [0.91, 1.09, 1.97],
    topiaries: [[0.66, 1.74, 0], [1.34, 1.74, Math.PI]],
    palms: [[0.22, 1.76, 0.68, 0.05], [1.88, 1.46, 0.62, -0.05]],
    cars: [], lamps: [],
  },
  3: {
    hall: { x: 0.16, y: 0.18, w: 2.68, d: 1.36, h: 0.54 },
    core: { x: 0.95, y: 0.34, w: 1.1, d: 1.08, h: 0.8 },
    dome: [1.5, 0.88, 0.34, 0.87],
    door: 1.5, doorW: 0.24,
    canopy: { x0: 1.0, x1: 2.0, d: 0.46, z: 0.3, t: 0.11 },
    sign: { x0: 0.84, x1: 2.16, y: 1.47, z0: 0.62, z1: 1.14, glyphs: [['horseshoe', 1.13], ['sheep', 1.5], ['star', 1.87]] },
    lights: [[0.36, 0.38], [2.64, 0.38], [0.36, 1.34], [2.64, 1.34]],
    carpet: [1.39, 1.61, 2.97],
    topiaries: [[1.18, 2.2, 0], [1.82, 2.2, Math.PI]],
    palms: [[0.24, 1.8, 0.86, 0.05], [0.26, 2.78, 0.72, 0.04], [2.86, 1.76, 0.82, -0.05]],
    fountain: [0.62, 2.38, 0.32],
    lot: [2.04, 2.0, 2.94, 2.94],
    cars: [[2.24, 2.5, '#d64545'], [2.52, 2.5, '#f0f0ec'], [2.8, 2.52, '#2e3238']],
    lamps: [[2.04, 2.92]],
  },
  4: {
    hall: { x: 0.18, y: 0.18, w: 3.64, d: 1.76, h: 0.6 },
    core: { x: 1.3, y: 0.36, w: 1.4, d: 1.42, h: 0.9 },
    dome: [2.0, 1.07, 0.44, 0.98],
    door: 2.0, doorW: 0.28,
    canopy: { x0: 1.36, x1: 2.64, d: 0.56, z: 0.33, t: 0.12 },
    sign: {
      x0: 1.08, x1: 2.92, y: 1.86, z0: 0.7, z1: 1.3,
      glyphs: [['heart', 1.32], ['horseshoe', 1.64], ['sheep', 2.0], ['star', 2.37], ['diamond', 2.68]],
    },
    lights: [[0.4, 0.4], [3.6, 0.4], [0.4, 1.72], [3.6, 1.72]],
    carpet: [1.86, 2.14, 2.52],
    topiaries: [[1.2, 2.24, 0], [2.8, 2.24, Math.PI]],
    palms: [[0.46, 2.22, 0.9, 0.05], [3.56, 2.2, 0.9, -0.05], [0.8, 3.18, 0.8, 0.04], [1.36, 3.82, 0.74, -0.03]],
    fountain: [2.0, 3.44, 0.42],
    lot: [2.56, 3.0, 3.46, 3.94],
    cars: [[2.74, 3.48, '#3f7fd6'], [3.02, 3.48, '#e8b23a'], [3.3, 3.48, '#f0f0ec']],
    limo: [2.0, 2.72],
    drive: [[0.08, 2.52, 3.92, 2.52, 3.92, 3.96, 3.5, 3.96, 3.5, 2.92, 0.5, 2.92, 0.5, 3.96, 0.08, 3.96]],
    pylon: { x: 1.0, y: 3.6, w: 0.5, z0: 1.05, z1: 1.86, mast: 0.46 },
    lamps: [[0.52, 2.94], [3.48, 2.94]],
  },
};

export function layout(size: number): Layout { return LAYOUTS[size] || LAYOUTS[2]; }

export const HEIGHT: Readonly<Record<number, number>> = { 2: 1.12, 3: 1.4, 4: 2.5 };

// ---- Bulbs ------------------------------------------------------------------------------

// A marquee bulb: where it is, the side it shows on, what it is on, and its place in the chase.
export interface Bulb { x: number; y: number; z: number; side: Side; part: 'canopy' | 'sign' | 'pylon'; k: number }

const bulbCache = new Map<number, Bulb[]>();

// Every bulb of a casino of this size: on the canopy's front and ends (the chase runs out from the
// middle and round the corners), round the sign board, and round the pylon's two faces.
export function bulbs(size: number): Bulb[] {
  let out = bulbCache.get(size);
  if (out) return out;
  out = [];
  const L = layout(size), C = L.canopy, fy = L.hall.y + L.hall.d, front = fy + C.d, xc = (C.x0 + C.x1) / 2;
  const step = 0.062, half = Math.floor((C.x1 - C.x0 - 0.06) / 2 / step);
  const rows = [C.z + 0.022, C.z + C.t - 0.022];
  for (const z of rows) {
    for (let i = -half; i <= half; i++) out.push({ x: xc + i * step, y: front, z, side: 's', part: 'canopy', k: Math.abs(i) });
    const n = Math.floor((C.d - 0.05) / step);
    for (let j = 0; j < n; j++) {
      const y = front - 0.035 - j * step;
      out.push({ x: C.x0, y, z, side: 'w', part: 'canopy', k: half + 1 + j });
      out.push({ x: C.x1, y, z, side: 'e', part: 'canopy', k: half + 1 + j });
    }
  }
  // Round the sign board, clockwise as seen from the front.
  const S = L.sign, inset = 0.028, x0 = S.x0 + inset, x1 = S.x1 - inset, z0 = S.z0 + inset, z1 = S.z1 - inset;
  const per = 2 * (x1 - x0) + 2 * (z1 - z0), n = Math.round(per / 0.058);
  for (let i = 0; i < n; i++) {
    let d = i / n * per, x: number, z: number;
    if (d < x1 - x0) { x = x0 + d; z = z1; } else if ((d -= x1 - x0) < z1 - z0) { x = x1; z = z1 - d; }
    else if ((d -= z1 - z0) < x1 - x0) { x = x1 - d; z = z0; } else { d -= x1 - x0; x = x0; z = z0 + d; }
    out.push({ x, y: S.y + 0.004, z, side: 's', part: 'sign', k: i });
  }
  if (L.pylon) {
    const P = L.pylon, px0 = P.x - P.w / 2 + 0.03, px1 = P.x + P.w / 2 - 0.03, pz0 = P.z0 + 0.03, pz1 = P.z1 - 0.03;
    const pper = 2 * (px1 - px0) + 2 * (pz1 - pz0), pn = Math.round(pper / 0.06);
    for (const side of ['s', 'n'] as const) {
      for (let i = 0; i < pn; i++) {
        let d = i / pn * pper, x: number, z: number;
        if (d < pz1 - pz0) { x = px0; z = pz0 + d; } else if ((d -= pz1 - pz0) < px1 - px0) { x = px0 + d; z = pz1; }
        else if ((d -= px1 - px0) < pz1 - pz0) { x = px1; z = pz1 - d; } else { d -= pz1 - pz0; x = px1 - d; z = pz0; }
        out.push({ x, y: P.y + (side === 's' ? 0.034 : -0.034), z, side, part: 'pylon', k: i });
      }
    }
  }
  bulbCache.set(size, out);
  return out;
}

// The bulbs on one side of the canopy, the sign or the pylon, in this light. With phase >= 0,
// only the bulbs at the head of the chase (every fourth).
export function paintBulbs(p: Painter, size: number, light: Light, test: (b: Bulb) => boolean, phase = -1): void {
  for (const b of bulbs(size)) {
    if (!test(b)) continue;
    if (phase >= 0 && ((b.k - phase) & 3) !== 0) continue;
    bulb(p, b.x, b.y, b.z, light);
  }
}

// ---- Neon -------------------------------------------------------------------------------------

// The pieces of neon that the animation switches and blooms one by one.
export const NEON = { ROOF: 0, PILASTERS: 1, SIGN: 2, PYLON: 3 } as const;
export const NEON_COUNT = 4;

// Gold pilasters along a wall of the hall, skipping the canopy and the door: centers along it.
export function pilasters(L: Layout, side: Side): number[] {
  const H = L.hall, [, lo, hi] = span(side, H.x, H.y, H.w, H.d), n = Math.max(2, Math.round((hi - lo) / 0.34));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = lo + 0.04 + (hi - lo - 0.08) * i / n;
    if (side === 's' && u > L.canopy.x0 - 0.05 && u < L.canopy.x1 + 0.05) continue;
    out.push(u);
  }
  return out;
}

// The neon tube along the top of the hall's wall on one side (the roofline), and on the core's
// (not its front, which the sign board hides).
export function roofNeon(p: Painter, L: Layout, side: Side, light: Light, core = false): void {
  if (core && (!L.core || side === 's')) return;
  const B = core && L.core ? L.core : L.hall, [plane, lo, hi] = span(side, B.x, B.y, B.w, B.d);
  const out = side === 's' || side === 'e' ? 0.004 : -0.004, z = B.h - 0.026, w = tubeWidth(p, 1.15);
  const pts = side === 'n' || side === 's' ? [lo + 0.02, plane + out, z, hi - 0.02, plane + out, z] : [plane + out, lo + 0.02, z, plane + out, hi - 0.02, z];
  tube(p, pts, PINK, light, w, false, GOLD, p.shadeOf(side));
}

// Cyan tubes up the hall's pilasters on one side (not the back).
export function pilasterNeon(p: Painter, L: Layout, side: Side, light: Light): void {
  if (side === 'n') return;
  const [plane] = span(side, L.hall.x, L.hall.y, L.hall.w, L.hall.d), out = side === 's' || side === 'e' ? 0.004 : -0.004;
  const w = tubeWidth(p), z0 = 0.09, z1 = L.hall.h - 0.085;
  for (const u of pilasters(L, side)) {
    const pts = side === 's' ? [u, plane + out, z0, u, plane + out, z1] : [plane + out, u, z0, plane + out, u, z1];
    tube(p, pts, CYAN, light, w, false, GOLD, p.shadeOf(side));
  }
}

function glyphOf(name: GlyphName, frame: number): { lines: Glyph; hex: string; extra?: Glyph; extraHex?: string } {
  if (name === 'sheep') { const s = sheepGlyph(frame); return { lines: s.fleece, hex: WHITE, extra: s.rest, extraHex: WHITE }; }
  const hex = name === 'heart' ? PINK : name === 'horseshoe' ? AMBER : name === 'star' ? CYAN : name === 'diamond' ? AMBER : CYAN;
  return { lines: GLYPHS[name], hex };
}

// The sign board's neon pictures on its front. `frame` is the neon sheep's: 1 kicks its heels.
export function signNeon(p: Painter, L: Layout, light: Light, frame = 0): void {
  const S = L.sign, shade = p.shadeOf('s'), w = tubeWidth(p, 1.1);
  for (const [name, u] of S.glyphs) {
    const g = glyphOf(name, frame), [zc, su, sz] = signGlyphAt(L, name);
    glyphOnWall(p, g.lines, 's', S.y, u, zc, su, sz, g.hex, light, w, BOARD, shade);
    if (g.extra) glyphOnWall(p, g.extra, 's', S.y, u, zc, su, sz, g.extraHex!, light, w, BOARD, shade);
  }
}

// Where a picture sits on the sign: its middle's height and its scale across and up.
function signGlyphAt(L: Layout, name: GlyphName): [number, number, number] {
  const S = L.sign, hz = (S.z1 - S.z0) * 0.27, big = name === 'sheep' ? 1.3 : 0.82;
  return [(S.z0 + S.z1) / 2 + (name === 'sheep' ? 0.01 : 0), hz * big * 0.92, hz * big];
}

// The neon sheep's head and legs alone, on the sign (piece NEON.SIGN) or the pylon's face toward
// the viewer (NEON.PYLON), for the animation to switch between its two poses.
export function sheepRest(p: Painter, L: Layout, id: number, light: Light, frame: number): void {
  const w = tubeWidth(p, 1.1), rest = sheepGlyph(frame).rest;
  if (id === NEON.SIGN) {
    const at = L.sign.glyphs.find(([name]) => name === 'sheep');
    if (!at || !p.visible('s')) return;
    const [zc, su, sz] = signGlyphAt(L, 'sheep');
    glyphOnWall(p, rest, 's', L.sign.y, at[1], zc, su, sz, WHITE, light, w, BOARD, p.shadeOf('s'));
  } else if (id === NEON.PYLON && L.pylon) {
    const P = L.pylon, side: Side = p.visible('s') ? 's' : 'n', hz = (P.z1 - P.z0) * 0.21;
    glyphOnWall(p, rest, side, P.y + (side === 's' ? 0.03 : -0.03), P.x, (P.z0 + P.z1) / 2 - hz, hz, hz, WHITE, light, w, BOARD, p.shadeOf(side));
  }
}

// The pylon's neon on the face of its panel toward the viewer (south or north): a horseshoe over a
// sheep, and the star on its mast above.
export function pylonNeon(p: Painter, L: Layout, side: Side, light: Light, frame = 0): void {
  const P = L.pylon;
  if (!P || (side !== 's' && side !== 'n')) return;
  const w = tubeWidth(p, 1.1), shade = p.shadeOf(side), plane = P.y + (side === 's' ? 0.03 : -0.03);
  const zc = (P.z0 + P.z1) / 2, hz = (P.z1 - P.z0) * 0.21;
  glyphOnWall(p, GLYPHS.horseshoe, side, plane, P.x, zc + hz * 1.05, hz * 0.85, hz * 0.85, AMBER, light, w, BOARD, shade);
  const s = sheepGlyph(frame);
  glyphOnWall(p, s.fleece, side, plane, P.x, zc - hz * 1.0, hz, hz, WHITE, light, w, BOARD, shade);
  glyphOnWall(p, s.rest, side, plane, P.x, zc - hz * 1.0, hz, hz, WHITE, light, w, BOARD, shade);
  pylonStar(p, L, side, light);
}

// The star on top of the pylon's mast, in the plane of the panel's face toward the viewer.
export function pylonStar(p: Painter, L: Layout, side: Side, light: Light): void {
  const P = L.pylon;
  if (!P) return;
  glyphOnWall(p, GLYPHS.star, side, P.y, P.x, P.z1 + P.mast - 0.1, 0.13, 0.15, AMBER, light, tubeWidth(p, 1.3), '#1b2240', 1);
}

// The whole neon piece `id` in this light, on the sides that face the viewer (for the animation's
// overlays) or on `only` (for the building's own faces).
export function paintNeon(p: Painter, L: Layout, id: number, light: Light, frame = 0): void {
  const sides: Side[] = (['n', 'e', 's', 'w'] as Side[]).filter((s) => p.visible(s));
  if (id === NEON.ROOF) {
    for (const s of sides) roofNeon(p, L, s, light);
    if (L.core) for (const s of sides) roofNeon(p, L, s, light, true);
  } else if (id === NEON.PILASTERS) {
    for (const s of sides) pilasterNeon(p, L, s, light);
  } else if (id === NEON.SIGN) {
    if (p.visible('s')) signNeon(p, L, light, frame);
  } else if (id === NEON.PYLON && L.pylon) {
    pylonNeon(p, L, p.visible('s') ? 's' : 'n', light, frame);
  }
}
