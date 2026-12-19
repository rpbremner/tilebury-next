/* Pieces of the Casino: neon tubes and marquee bulbs in every light (by day, lit at night, dark
   when unstaffed, and the bloom, hot bulbs and switched-off tubes its animation lays over them),
   the neon pictures (card suits, a horseshoe, a star and a sheep), a palm, a topiary sheep, a
   fountain with a golden sheep, a searchlight, a stretch limousine and a roadside pylon sign.
   Each adds parts to a FarmModel, or paints, in the building's local coordinates. */
import { hexRgb, rgbCss } from '../../core/util.js';
import type { ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';
import { ctx, type Side } from './outcome-parts.ts';

export const GOLD = '#e2b13c', GOLD_DARK = '#a97a22', CREAM = '#f1e6cf', CRIMSON = '#a3243a', BOARD = '#271d3d';
export const PINK = '#ff4fbf', CYAN = '#3fe6ff', AMBER = '#ffcf3a', WHITE = '#fff3fb';
// Unlit neon glass by day: the tube's color, paler.
const GLASS: Readonly<Record<string, string>> = {
  [PINK]: '#eaa6cf', [CYAN]: '#a9dfe8', [AMBER]: '#ecd58f', [WHITE]: '#e9e4ea',
};

// How a tube or bulb is drawn: unlit by day, lit at night, dark at night when the casino is
// unstaffed; and, for the animation's overlays, the soft bloom round a lit tube, a tube switched
// off at night (painted over the lit one), or a bulb at the head of the chase.
export type Light = 'day' | 'lit' | 'dark' | 'bloom' | 'off';

export function lightOf(p: Painter): Light { return p.night ? (p.lights ? 'lit' : 'dark') : 'day'; }

function rgba(hex: string, a: number): string { return rgbCss(hexRgb(hex), a); }

// The width of a neon tube on screen: at least a pixel.
export function tubeWidth(p: Painter, k = 1): number { return Math.max(1, p.B * 0.017 * k); }

// A neon tube through world points [x, y, z, ...]. `bg` is what is behind it (for 'off', which
// covers the lit tube's glow with it), `shade` that surface's shade.
export function tube(p: Painter, pts: readonly number[], hex: string, light: Light, w: number, closed = false, bg = CRIMSON, shade = 1): void {
  const g = ctx(p);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = (color: string, width: number) => p.strokePoly(pts, color, width, closed);
  if (light === 'day') line(p.col(GLASS[hex] || hex), w);
  else if (light === 'dark') line(p.col(GLASS[hex] || hex, 0.7), w);
  else if (light === 'lit') {
    line(rgba(hex, 0.42), w * 2.3);
    line(p.lit(hex), w);
    line(rgba('#ffffff', 0.55), w * 0.4);
  } else if (light === 'bloom') {
    line(rgba(hex, 0.12), w * 9);
    line(rgba(hex, 0.22), w * 5);
  } else {
    line(p.col(bg, shade), w * 2.45);
    line(p.col(GLASS[hex] || hex, 0.55), w);
  }
  g.lineCap = 'butt';
}

// A marquee bulb at world (x, y, z). 'bloom' is the bulb at the head of the chase.
export function bulb(p: Painter, x: number, y: number, z: number, light: Light): void {
  const g = ctx(p), sx = p.X(x, y), sy = p.Y(x, y, z), r = Math.max(0.0105 * p.S, 0.8);
  const dot = (rad: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.arc(sx, sy, rad, 0, Math.PI * 2); g.fill(); };
  if (light === 'day') dot(r, p.col('#f6ecc9'));
  else if (light === 'dark') dot(r, p.col('#8a8273'));
  else if (light === 'lit') { dot(r * 2.2, 'rgba(255,212,130,0.28)'); dot(r, '#ffd98c'); }
  else if (light === 'bloom') {
    if (p.night) {
      dot(r * 5, 'rgba(255,200,120,0.16)');
      dot(r * 3, 'rgba(255,232,170,0.42)');
      dot(r * 1.35, '#fffbe9');
    } else {
      dot(r * 2.3, 'rgba(255,186,48,0.42)');
      dot(r * 1.15, '#ffcf2e');
    }
  }
}

// ---- Neon pictures ------------------------------------------------------------------------

// Polylines [u, v, ...] in a unit box (u right, v up, about -1 to 1), one or more per picture.
export type Glyph = readonly (readonly number[])[];

function ring(n: number, f: (t: number) => [number, number]): number[] {
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(...f(i / n * Math.PI * 2));
  return out;
}

const HEART: Glyph = [ring(28, (t) => {
  const s = Math.sin(t);
  return [s * s * s * 0.9, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.08];
})];
const SPADE: Glyph = [
  ring(28, (t) => {
    const s = Math.sin(t);
    return [s * s * s * 0.85, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 18 + 0.2];
  }),
  [0, -0.35, -0.22, -0.95, 0.22, -0.95, 0, -0.35],
];
const DIAMOND: Glyph = [[0, 1, 0.68, 0, 0, -1, -0.68, 0, 0, 1]];
const CLUB: Glyph = [
  ring(14, (t) => [Math.cos(t) * 0.34, 0.42 + Math.sin(t) * 0.34]),
  ring(14, (t) => [-0.4 + Math.cos(t) * 0.34, -0.12 + Math.sin(t) * 0.34]),
  ring(14, (t) => [0.4 + Math.cos(t) * 0.34, -0.12 + Math.sin(t) * 0.34]),
  [0, -0.1, -0.2, -0.95, 0.2, -0.95, 0, -0.1],
];
const STAR: Glyph = [ring(10, (t) => {
  const k = Math.round(t / (Math.PI / 5)), r = k % 2 === 0 ? 1 : 0.42, a = Math.PI / 2 + k * Math.PI / 5;
  return [Math.cos(a) * r, Math.sin(a) * r];
})];
// A lucky horseshoe, open at the top, with its nails.
const HORSESHOE: Glyph = [(() => {
  const out: number[] = [];
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * (0.9 - i / 20 * 1.8) - Math.PI / 2;
    out.push(Math.cos(a) * 0.72, 0.12 + Math.sin(a) * 0.9);
  }
  return out;
})(), [-0.78, 0.75, -0.56, 0.75], [0.56, 0.75, 0.78, 0.75]];

// A sheep side on, facing right: a cloud of a fleece, a head and four legs. Frame 1 kicks up its
// heels, as the neon sign's animation does.
export function sheepGlyph(frame: number): { fleece: Glyph; rest: Glyph } {
  const fleece = [ring(36, (t) => {
    const bump = 1 + 0.12 * Math.abs(Math.sin(t * 4));
    return [Math.cos(t) * 0.62 * bump - 0.08, 0.12 + Math.sin(t) * 0.38 * bump];
  })];
  const kick = frame & 1;
  const legs = kick
    ? [[-0.42, -0.2, -0.72, -0.52], [-0.24, -0.22, -0.46, -0.6], [0.16, -0.24, 0.3, -0.66], [0.34, -0.22, 0.56, -0.58]]
    : [[-0.4, -0.22, -0.42, -0.72], [-0.2, -0.24, -0.2, -0.74], [0.14, -0.24, 0.14, -0.74], [0.34, -0.22, 0.34, -0.72]];
  const head = ring(14, (t) => [0.72 + Math.cos(t) * 0.17, 0.3 + Math.sin(t) * 0.22]);
  const ear = [0.62, 0.48, 0.5, 0.6];
  return { fleece, rest: [head, ear, ...legs] };
}

export const GLYPHS = { heart: HEART, spade: SPADE, diamond: DIAMOND, club: CLUB, star: STAR, horseshoe: HORSESHOE } as const;

// A glyph on a wall facing `side` (the plane), centered at u along the wall and height z, scaled
// so its unit box is `su` wide and `sz` tall.
export function glyphOnWall(p: Painter, gl: Glyph, side: Side, plane: number, u: number, z: number, su: number, sz: number,
  hex: string, light: Light, w: number, bg: string, shade: number): void {
  const out = side === 's' || side === 'e' ? 0.004 : -0.004, flip = side === 's' || side === 'w' ? 1 : -1;
  for (const line of gl) {
    const pts: number[] = [];
    for (let i = 0; i < line.length; i += 2) {
      const uu = u + line[i] * su * flip, zz = z + line[i + 1] * sz;
      if (side === 'n' || side === 's') pts.push(uu, plane + out, zz); else pts.push(plane + out, uu, zz);
    }
    tube(p, pts, hex, light, w, false, bg, shade);
  }
}

// ---- Green and water ---------------------------------------------------------------------

// A palm: a ringed trunk curving up from (x, y), and a crown of drooping fronds.
export function palm(m: FarmModel, x: number, y: number, h: number, lean: number, shadows: ShadowBox[]): void {
  const tx = x + lean, ty = y - lean * 0.4;
  // Sorted by its trunk, as trees are: a box round the fronds would reach into the hall's.
  m.add(Math.min(x, tx) - 0.06, Math.min(y, ty) - 0.06, 0, Math.max(x, tx) + 0.06, Math.max(y, ty) + 0.06, h + 0.1, (p) => {
    const lw = Math.max(1.2, p.B * 0.026), n = 6;
    let px = x, py = y, pz = 0;
    for (let k = 1; k <= n; k++) {
      const t = k / n, cx = x + (tx - x) * t * t, cy = y + (ty - y) * t * t, cz = h * t;
      p.line(px, py, pz, cx, cy, cz, p.col(k % 2 ? '#8c6b47' : '#7a5b3b'), lw * (1.15 - t * 0.35));
      px = cx; py = cy; pz = cz;
    }
    if (p.night && p.lights) p.disc(x, y, 0.004, 0.12, 'rgba(255,214,150,0.22)');
    const fronds: { key: number; draw: () => void }[] = [];
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + 0.35, L = 0.22 + (i % 3) * 0.02;
      const ca = Math.cos(a), sa = Math.sin(a);
      const mx = tx + ca * L * 0.5, my = ty + sa * L * 0.5, mz = h + 0.05;
      const ex = tx + ca * L, ey = ty + sa * L, ez = h - 0.1;
      const wx = -sa * 0.045, wy = ca * 0.045;
      fronds.push({
        key: p.A(ex, ey) + p.Bv(ex, ey),
        draw: () => p.poly([tx, ty, h, mx + wx, my + wy, mz, ex, ey, ez, mx - wx, my - wy, mz], p.col(i % 2 ? '#3f8f3c' : '#4fa244', 0.85 + 0.15 * Math.max(0, sa))),
      });
    }
    fronds.sort((a, b) => a.key - b.key);
    for (const f of fronds) f.draw();
    for (const [dx, dy] of [[0.02, 0.01], [-0.015, 0.02]]) p.blob(tx + dx, ty + dy, h - 0.03, 0.018, '#7b5530');
  });
  shadows.push([tx - 0.1, ty - 0.1, 0.2, 0.2, h * 0.5]);
}

// A sheep clipped from box hedge, on a stone plinth with a gold rim, facing angle.
export function topiarySheep(m: FarmModel, x: number, y: number, angle: number, k: number, shadows: ShadowBox[]): void {
  const s = 0.09 * k, top = 0.06;
  m.box(x - s, y - s, 0, 2 * s, 2 * s, top - 0.012, CREAM);
  m.box(x - s - 0.006, y - s - 0.006, top - 0.012, 2 * s + 0.012, 2 * s + 0.012, 0.012, GOLD);
  m.add(x - s, y - s, top, x + s, y + s, top + 0.2 * k, (p) => {
    const fx = Math.cos(angle), fy = Math.sin(angle), sx = -fy, sy = fx;
    const at = (u: number, v: number): [number, number] => [x + (fx * u + sx * v) * k, y + (fy * u + sy * v) * k];
    const depth = (u: number, v: number) => { const [X, Y] = at(u, v); return p.A(X, Y) + p.Bv(X, Y); };
    const leaf = '#4a8f3f', pieces: { key: number; draw: () => void }[] = [];
    const lw = Math.max(1, p.B * 0.024 * k);
    for (const [u, v] of [[0.045, -0.025], [0.045, 0.025], [-0.045, -0.025], [-0.045, 0.025]]) {
      const [X, Y] = at(u, v);
      pieces.push({ key: depth(u, v) - 0.3, draw: () => p.line(X, Y, top, X, Y, top + 0.06 * k, p.col('#356f30'), lw) });
    }
    for (const [u, v, z, r] of [[-0.05, 0, 0.1, 0.046], [-0.01, 0, 0.105, 0.052], [0.035, 0, 0.1, 0.046], [-0.025, -0.028, 0.094, 0.038],
      [-0.025, 0.028, 0.094, 0.038], [0.015, 0, 0.14, 0.036], [-0.035, 0, 0.138, 0.034], [-0.09, 0, 0.115, 0.018]]) {
      const [X, Y] = at(u, v);
      pieces.push({ key: depth(u, v) + z * 0.5, draw: () => p.blob(X, Y, top + z * k, r * k, leaf) });
    }
    const [hx, hy] = at(0.082, 0), [mx, my] = at(0.108, 0), [ex0, ey0] = at(0.07, -0.032), [ex1, ey1] = at(0.07, 0.032);
    pieces.push({
      key: depth(0.09, 0) + 0.07,
      draw: () => {
        p.blob(ex0, ey0, top + 0.152 * k, 0.013 * k, '#336b2e');
        p.blob(ex1, ey1, top + 0.152 * k, 0.013 * k, '#336b2e');
        p.blob(hx, hy, top + 0.142 * k, 0.03 * k, '#3f7f37');
        p.blob(mx, my, top + 0.125 * k, 0.019 * k, '#3a7633');
      },
    });
    pieces.sort((a, b) => a.key - b.key);
    for (const piece of pieces) piece.draw();
  });
  shadows.push([x - s, y - s, 2 * s, 2 * s, top + 0.12 * k]);
}

// The fountain's basin rim, and the top of its pedestal bowl for a basin of radius r.
export const FOUNTAIN_BASIN = 0.075;
export function fountainTop(r: number): number { return 0.2 + r * 0.15; }

// A round fountain: a stone basin, a pedestal and bowl, and a golden sheep on top with water
// arching from the bowl. The water is lit from below at night.
export function fountain(m: FarmModel, cx: number, cy: number, r: number, shadows: ShadowBox[]): void {
  const zb = FOUNTAIN_BASIN, zp = fountainTop(r);
  m.add(cx - r, cy - r, 0, cx + r, cy + r, zp + 0.17, (p) => {
    const on = p.night && p.lights;
    p.cylinder(cx, cy, 0, zb, r, '#e9dfcc');
    p.cylinder(cx, cy, zb - 0.012, zb, r * 1.02, GOLD, false);
    p.disc(cx, cy, zb + 0.001, r * 0.88, on ? p.lit('#2fb7d9') : p.col('#5ab4d2'));
    if (on) p.disc(cx, cy, zb + 0.002, r * 0.6, 'rgba(160,240,255,0.35)');
    else p.disc(cx - r * 0.25, cy - r * 0.2, zb + 0.002, r * 0.35, p.rgba('#ffffff', 0.25));
    p.cylinder(cx, cy, zb, zp - 0.04, r * 0.16, '#efe6d4');
    p.cylinder(cx, cy, zp - 0.05, zp - 0.02, r * 0.42, '#e9dfcc');
    p.disc(cx, cy, zp - 0.019, r * 0.36, on ? p.lit('#5fd3ee') : p.col('#7cc6dc'));
    // The golden sheep: a fleece of gold puffs, a head and legs.
    const z0 = zp - 0.02, g = GOLD;
    const lw = Math.max(1, p.B * 0.016);
    for (const du of [-0.035, 0.035]) p.line(cx + du, cy, z0, cx + du, cy, z0 + 0.04, p.col(GOLD_DARK), lw);
    for (const [du, dz, rr] of [[-0.03, 0.065, 0.036], [0.01, 0.07, 0.04], [0.04, 0.062, 0.032], [-0.005, 0.095, 0.03]]) p.blob(cx + du, cy, z0 + dz, rr, g);
    p.blob(cx + 0.075, cy, z0 + 0.088, 0.022, '#d9a434');
    if (on) p.disc(cx, cy, z0 + 0.07, 0.07, 'rgba(255,215,120,0.22)');
    // Water arching out of the bowl's rim into the basin.
    const c = on ? 'rgba(190,245,255,0.75)' : p.rgba('#eaf8ff', 0.8), w = Math.max(0.8, p.B * 0.008);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.4, ca = Math.cos(a), sa = Math.sin(a), r0 = r * 0.42, r1 = r * 0.78;
      const pts: number[] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6, rr = r0 + (r1 - r0) * t;
        pts.push(cx + ca * rr, cy + sa * rr, zp - 0.03 + 0.07 * Math.sin(Math.PI * t * 0.9) - (zp - zb) * t * t);
      }
      p.strokePoly(pts, c, w, false);
    }
  });
  shadows.push([cx - r * 0.7, cy - r * 0.7, r * 1.4, r * 1.4, zb]);
}

// ---- Lights and vehicles ----------------------------------------------------------------------

// Brass posts with velvet ropes either side of a carpet that runs along y, from y0 to y1.
export function stanchions(m: FarmModel, x0: number, x1: number, y0: number, y1: number): void {
  const n = Math.max(1, Math.round((y1 - y0) / 0.13));
  for (const x of [x0, x1]) {
    m.add(x - 0.015, y0 - 0.015, 0, x + 0.015, y1 + 0.015, 0.075, (p) => {
      const lw = Math.max(1, p.B * 0.008), h = 0.065;
      for (let i = 0; i < n; i++) {
        const a = y0 + (y1 - y0) * i / n, b = y0 + (y1 - y0) * (i + 1) / n, m2 = (a + b) / 2;
        if (p.B >= 48) p.strokePoly([x, a, h - 0.008, x, m2, h - 0.026, x, b, h - 0.008], p.col('#a3172b'), lw * 1.2, false);
      }
      for (let i = 0; i <= n; i++) {
        const y = y0 + (y1 - y0) * i / n;
        p.line(x, y, 0, x, y, h, p.col(GOLD_DARK), lw * 1.3);
        p.disc(x, y, h, 0.012, p.col(GOLD));
      }
    });
  }
}

// A searchlight on the roof at height z: a drum on a turntable, its lens lit at night.
export function searchlight(m: FarmModel, x: number, y: number, z: number): void {
  m.add(x - 0.07, y - 0.07, z, x + 0.07, y + 0.07, z + 0.15, (p) => {
    const on = p.night && p.lights;
    p.box(x - 0.06, y - 0.06, z, 0.12, 0.12, 0.035, '#4a4e57');
    p.cylinder(x, y, z + 0.035, z + 0.12, 0.052, '#767d88');
    p.cylinder(x, y, z + 0.11, z + 0.125, 0.056, GOLD, false);
    p.disc(x, y, z + 0.126, 0.045, on ? p.lit('#f6f9ff') : p.col('#cfd8e0'));
    if (on) p.disc(x, y, z + 0.127, 0.085, 'rgba(225,238,255,0.4)');
  });
}

// A white stretch limousine, lengthwise along x.
export function limo(m: FarmModel, cx: number, cy: number, shadows: ShadowBox[]): void {
  const L = 0.62, W = 0.15, x = cx - L / 2, y = cy - W / 2;
  m.add(x, y, 0, x + L, y + W, 0.15, (p) => {
    const glass = (p2: Painter, side: Side) => {
      if (side !== 'n' && side !== 's') return;
      const plane = side === 's' ? y + W - 0.012 : y + 0.012;
      for (let k = 0; k < 4; k++) {
        const u = x + 0.12 + k * 0.1;
        p2.wall(side, plane, u, u + 0.075, 0.095, 0.125, p2.night ? p2.col('#3a4654') : p2.col('#33414f', p2.shadeOf(side)));
      }
    };
    p.box(x, y, 0.025, L, W, 0.065, '#f4f2ee', { top: '#fbfaf7' });
    p.box(x + 0.1, y + 0.012, 0.09, L - 0.2, W - 0.024, 0.042, '#f4f2ee', { faces: { n: glass, s: glass, e: glass, w: glass }, top: '#ffffff' });
    for (const u of [x + 0.07, x + L - 0.07]) for (const v of [y, y + W]) p.disc(u, v, 0.03, 0.028, p.col('#26292d'));
    if (p.night && p.lights) for (const v of [y + 0.03, y + W - 0.03]) p.disc(x + L + 0.005, v, 0.05, 0.014, p.lit('#fff3c4'));
  });
  shadows.push([x, y, L, W, 0.13]);
}

// Where a pylon sign stands (4x4): a tall double-sided panel on two gold legs, facing the road
// (south) and away from it, with a star on a mast above it.
export interface Pylon { x: number; y: number; w: number; z0: number; z1: number; mast: number }
