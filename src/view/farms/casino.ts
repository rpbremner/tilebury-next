/* The Casino (3.3), a rare result of a sheep farm's trading that replaces the farm on its plot. One
   look ("Built"), in each farm size:
     2x2  a squat crimson hall with gold pilasters and cornice, a gold marquee canopy with rows of
          bulbs over gold doors and a red carpet, a sign board on the roof framed in bulbs with
          neon pictures (a horseshoe, a sheep, a star), two searchlights on the roof, topiary
          sheep either side of the carpet and two palms
     3x3  a wider hall with a raised middle and a golden dome behind the sign, four searchlights,
          a fountain with a golden sheep, a small car park and three palms
     4x4  the hall and dome on a grand scale, a drive round a big fountain with a white stretch
          limousine at the carpet, a car park, palms, and a tall pylon sign by the road
   The entrance faces the road on the south side (+y) at facing 0. At night, when it is staffed,
   pink neon runs along every roofline, cyan neon up the pilasters, the bulbs and the doors glow,
   and the sign lights up. The animation (casino-fx.ts) chases the bulbs, blooms and flickers the
   neon, and sweeps searchlight beams across the sky. */
import { yardLight, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt, type Painter } from './model.ts';
import { allSides, car, ctx, ground, lightPool, span, type Side } from './outcome-parts.ts';
import {
  BOARD, CREAM, CRIMSON, GOLD, GOLD_DARK, fountain, lightOf, limo, palm, searchlight, stanchions, topiarySheep,
} from './casino-parts.ts';
import {
  HEIGHT, layout, paintBulbs, pilasterNeon, pilasters, pylonNeon, pylonStar, roofNeon, signNeon, type Layout,
} from './casino-layout.ts';
import { CASINO_PROPS, casinoFx } from './casino-fx.ts';

const PAVING = '#d9cfbe', ASPHALT = '#5d636b', CARPET = '#c41f33', LAWN = '#7dbd58', ROOF = '#5b4c5a';
const WALL_DARK = '#7f1a2d', GLASS = '#7d9fb8', SIGN_T = 0.05;

// The entrance under the canopy: a cream portal, gold doors with glass that glows at night, and
// lit display panes either side.
function entrance(p: Painter, L: Layout, plane: number, shade: number): void {
  const C = L.canopy, d = L.door, hw = L.doorW / 2, on = p.night && p.lights;
  p.wall('s', plane, C.x0 + 0.04, C.x1 - 0.04, 0.045, C.z, p.col(CREAM, shade));
  p.wall('s', plane, d - hw - 0.025, d + hw + 0.025, 0, C.z - 0.02, p.col(GOLD, shade));
  p.wall('s', plane, d - hw, d + hw, 0, C.z - 0.04, on ? p.lit('#ffd27a') : p.col('#5a4a3a', shade));
  if (!on) p.wall('s', plane, d - hw + 0.012, d + hw - 0.012, 0.02, C.z - 0.06, p.col(GLASS, shade * 0.85));
  p.wall('s', plane, d - 0.006, d + 0.006, 0, C.z - 0.04, p.col(GOLD, shade));
  for (const s of [-1, 1]) {
    const a = d + s * (hw + 0.07), b = s < 0 ? Math.max(C.x0 + 0.07, a - 0.14) : Math.min(C.x1 - 0.07, a + 0.14);
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi - lo < 0.04) continue;
    p.wall('s', plane, lo - 0.012, hi + 0.012, 0.06, C.z - 0.03, p.col(GOLD, shade));
    p.wall('s', plane, lo, hi, 0.072, C.z - 0.042, on ? p.lit('#ffbf6a') : p.col(GLASS, shade));
  }
}

// One side of the hall: a cream plinth, gold pilasters with dark panels between them, a cream frieze
// and a gold cornice, the entrance on the south, and the neon.
function hallFace(L: Layout) {
  const H = L.hall;
  return (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, H.x, H.y, H.w, H.d), shade = p.shadeOf(side), light = lightOf(p);
    p.wall(side, plane, lo, hi, 0, 0.045, p.col(CREAM, shade));
    const us = pilasters(L, side);
    for (let i = 0; i + 1 < us.length; i++) {
      const a = us[i] + 0.04, b = us[i + 1] - 0.04;
      if (b - a > 0.5 || b - a < 0.06) continue;
      p.wall(side, plane, a, b, 0.1, H.h - 0.13, p.col(WALL_DARK, shade));
      if (p.B >= 56) {
        const m = (a + b) / 2, zc = (H.h - 0.03) / 2 + 0.02, k = Math.min(0.05, (b - a) * 0.3);
        const pt = (u: number, z: number) => (side === 'n' || side === 's' ? [u, plane, z] : [plane, u, z]);
        p.poly([...pt(m, zc + k * 1.3), ...pt(m + k, zc), ...pt(m, zc - k * 1.3), ...pt(m - k, zc)], p.col(GOLD, shade));
      }
    }
    for (const u of us) p.wall(side, plane, u - 0.02, u + 0.02, 0.045, H.h - 0.075, p.col(GOLD, shade * 0.95));
    p.wall(side, plane, lo, hi, H.h - 0.075, H.h - 0.052, p.col(CREAM, shade));
    p.wall(side, plane, lo, hi, H.h - 0.052, H.h, p.col(GOLD, shade));
    if (side === 's') entrance(p, L, plane, shade);
    if (side === 'n') {
      const m = (lo + hi) / 2;
      p.wall(side, plane, m - 0.08, m + 0.08, 0, 0.24, p.col('#6d717a', shade));
    }
    roofNeon(p, L, side, light);
    pilasterNeon(p, L, side, light);
  };
}

// The raised middle block: arched windows that glow at night, a gold cornice and its neon.
function coreFace(L: Layout) {
  const K = L.core!;
  return (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, K.x, K.y, K.w, K.d), shade = p.shadeOf(side), z0 = L.hall.h;
    const n = Math.max(2, Math.round((hi - lo) / 0.2)), on = p.night && p.lights;
    for (let i = 0; i < n; i++) {
      const c = lo + (hi - lo) * (i + 0.5) / n, hw = Math.min(0.04, (hi - lo) / n * 0.28);
      p.wall(side, plane, c - hw - 0.01, c + hw + 0.01, z0 + 0.05, K.h - 0.08, p.col(GOLD, shade));
      p.wall(side, plane, c - hw, c + hw, z0 + 0.06, K.h - 0.09, on ? p.lit(i % 3 === 1 ? '#ffd98a' : '#ffc66a') : p.col(GLASS, shade));
    }
    p.wall(side, plane, lo, hi, K.h - 0.045, K.h, p.col(GOLD, shade));
    roofNeon(p, L, side, lightOf(p), true);
  };
}

// The sign board on the roof: a gold frame round a dark board, neon pictures and a frame of bulbs.
function signFace(L: Layout, size: number) {
  const S = L.sign;
  return (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, S.x0, S.y - SIGN_T, S.x1 - S.x0, SIGN_T), shade = p.shadeOf(side);
    if (side === 's') {
      p.wall(side, plane, lo + 0.052, hi - 0.052, S.z0 + 0.052, S.z1 - 0.052, p.col(BOARD, shade));
      signNeon(p, L, lightOf(p));
      paintBulbs(p, size, lightOf(p), (b) => b.part === 'sign');
    } else if (side === 'n') {
      p.wall(side, plane, lo + 0.03, hi - 0.03, S.z0 + 0.03, S.z1 - 0.03, p.col('#5c5560', shade));
      for (const u of [lo + 0.2, (lo + hi) / 2, hi - 0.2]) p.wall(side, plane, u - 0.012, u + 0.012, S.z0 + 0.03, S.z1 - 0.03, p.col('#45404a', shade));
    }
  };
}

// The marquee canopy over the entrance: a gold fascia with two rows of bulbs round a band that is
// crimson by day and a glowing light box at night.
function canopyFace(L: Layout, size: number) {
  const C = L.canopy, fy = L.hall.y + L.hall.d;
  return (p: Painter, side: Side) => {
    if (side === 'n') return;
    const [plane, lo, hi] = span(side, C.x0, fy, C.x1 - C.x0, C.d), shade = p.shadeOf(side), on = p.night && p.lights;
    p.wall(side, plane, lo + 0.01, hi - 0.01, C.z + 0.033, C.z + C.t - 0.033, on ? p.lit('#ffb54a', shade * 1.1) : p.col(WALL_DARK, shade));
    paintBulbs(p, size, lightOf(p), (b) => b.part === 'canopy' && b.side === side);
  };
}

// The pylon sign's faces: a gold frame round a dark board with neon and bulbs, toward the road and
// away from it.
function pylonFace(L: Layout, size: number) {
  const P = L.pylon!;
  return (p: Painter, side: Side) => {
    if (side !== 's' && side !== 'n') return;
    const [plane, lo, hi] = span(side, P.x - P.w / 2, P.y - 0.03, P.w, 0.06), shade = p.shadeOf(side);
    p.wall(side, plane, lo + 0.045, hi - 0.045, P.z0 + 0.045, P.z1 - 0.045, p.col(BOARD, shade));
    pylonNeon(p, L, side, lightOf(p));
    paintBulbs(p, size, lightOf(p), (b) => b.part === 'pylon' && b.side === side);
  };
}

function modelCasino(m: FarmModel, size: number): void {
  const L = layout(size), H = L.hall, C = L.canopy, S = L.sign, fy = H.y + H.d, shadows: ShadowBox[] = [];
  ground(m, size, 0.04, PAVING, (p) => {
    const on = p.night && p.lights;
    p.flat(0.06, fy, 0.0035, size - 0.12, 0.08, p.col(LAWN));
    for (const poly of L.drive || []) {
      const pts: number[] = [];
      for (let i = 0; i < poly.length; i += 2) pts.push(poly[i], poly[i + 1], 0.004);
      p.poly(pts, p.col(ASPHALT));
    }
    if (L.lot) {
      const [x0, y0, x1, y1] = L.lot;
      p.flat(x0, y0, 0.004, x1 - x0, y1 - y0, p.col(ASPHALT));
      const n = Math.round((x1 - x0) / 0.28);
      for (let i = 0; i <= n; i++) p.flat(x0 + 0.02 + (x1 - x0 - 0.04) * i / n - 0.007, y0 + 0.2, 0.0045, 0.014, y1 - y0 - 0.26, p.col('#eceae2'));
    }
    const [cx0, cx1, cy1] = L.carpet;
    p.flat(cx0 - 0.02, fy, 0.005, cx1 - cx0 + 0.04, cy1 - fy, p.col(GOLD));
    p.flat(cx0, fy, 0.0055, cx1 - cx0, cy1 - fy, on ? p.lit('#8c1726') : p.col(CARPET));
    if (on) {
      p.flat(C.x0 - 0.04, fy, 0.006, C.x1 - C.x0 + 0.08, C.d + 0.06, 'rgba(255,210,140,0.3)');
      lightPool(p, L.door, fy + C.d + 0.06, 0.36, 0.16);
      if (L.fountain) p.disc(L.fountain[0], L.fountain[1], 0.0045, L.fountain[2] * 1.5, 'rgba(110,220,255,0.16)');
      for (const [x, y] of L.lamps) lightPool(p, x, y, 0.3, 0.18);
    }
  }, shadows);

  // The hall, the raised middle and the dome.
  m.box(H.x, H.y, 0, H.w, H.d, H.h, CRIMSON, { faces: allSides(hallFace(L)), top: ROOF });
  shadows.push([H.x, H.y, H.w, H.d, H.h]);
  for (const [x, y] of [[H.x + H.w * 0.3, H.y + 0.12], [H.x + H.w * 0.62, H.y + 0.12]]) m.box(x, y, H.h, 0.18, 0.14, 0.07, '#b7b3ab');
  if (L.core) {
    const K = L.core;
    m.box(K.x, K.y, H.h, K.w, K.d, K.h - H.h, CRIMSON, { faces: allSides(coreFace(L)), top: ROOF });
    shadows.push([K.x, K.y, K.w, K.d, K.h]);
  }
  if (L.dome) {
    const [cx, cy, r, z] = L.dome, zt = z + r * 0.95;
    m.add(cx - r, cy - r, L.core ? L.core.h : H.h, cx + r, cy + r, zt + 0.14, (p) => {
      p.cylinder(cx, cy, L.core!.h - 0.01, z, r * 1.04, CREAM);
      p.cylinder(cx, cy, z - 0.025, z, r * 1.06, GOLD, false);
      p.dome(cx, cy, z, r, '#e4b33e');
      if (p.night && p.lights) {
        // Floodlit from the roof: warm gold, brightest at its foot.
        const g = ctx(p), sx = p.X(cx, cy), sy = p.Y(cx, cy, z), R = r * p.S;
        const grad = g.createRadialGradient(sx, sy + R * 0.25, R * 0.1, sx, sy + R * 0.25, R * 1.35);
        grad.addColorStop(0, 'rgba(255,218,130,0.92)');
        grad.addColorStop(0.6, 'rgba(226,160,62,0.72)');
        grad.addColorStop(1, 'rgba(130,84,38,0.45)');
        g.beginPath();
        g.arc(sx, sy, R, Math.PI, 0, false);
        g.ellipse(sx, sy, R, R / 2, 0, 0, Math.PI, false);
        g.closePath();
        g.fillStyle = grad;
        g.fill();
      }
      p.line(cx, cy, zt - 0.02, cx, cy, zt + 0.1, p.col(GOLD_DARK), Math.max(1, p.B * 0.014));
      p.blob(cx, cy, zt + 0.11, 0.022, '#f2c94c');
    });
  }

  // The sign board on short gold legs.
  const sy0 = S.y - SIGN_T;
  for (const lx of [S.x0 + 0.14, S.x1 - 0.14]) m.box(lx - 0.02, sy0 + 0.005, H.h, 0.04, 0.04, S.z0 - H.h, GOLD_DARK);
  m.box(S.x0, sy0, S.z0, S.x1 - S.x0, SIGN_T, S.z1 - S.z0, GOLD, { faces: allSides(signFace(L, size)), top: GOLD });
  shadows.push([S.x0, sy0, S.x1 - S.x0, SIGN_T, S.z1]);
  for (const [x, y] of L.lights) searchlight(m, x, y, H.h);

  // The marquee canopy on two gold posts, and the carpet under it.
  m.box(C.x0, fy, C.z, C.x1 - C.x0, C.d, C.t, GOLD, { faces: allSides(canopyFace(L, size)), top: '#c99a35' });
  for (const x of [C.x0 + 0.02, C.x1 - 0.05]) m.box(x, fy + C.d - 0.05, 0, 0.03, 0.03, C.z, GOLD_DARK, { top: GOLD });
  shadows.push([C.x0, fy, C.x1 - C.x0, C.d, C.z + C.t]);

  for (const [x, y, a] of L.topiaries) topiarySheep(m, x, y, a, size === 2 ? 1.1 : 1.3, shadows);
  const [cx0, cx1, cy1] = L.carpet, ry0 = fy + C.d + 0.05;
  if (cy1 - 0.06 - ry0 > 0.15) stanchions(m, cx0 - 0.03, cx1 + 0.03, ry0, cy1 - 0.06);
  if (L.fountain) fountain(m, L.fountain[0], L.fountain[1], L.fountain[2], shadows);
  for (const [cx, cy, col] of L.cars) {
    car(m, cx, cy, false, col);
    shadows.push([cx - 0.075, cy - 0.15, 0.15, 0.3, 0.12]);
  }
  if (L.limo) limo(m, L.limo[0], L.limo[1], shadows);
  for (const [x, y] of L.lamps) yardLight(m, x, y);
  if (L.pylon) {
    const P = L.pylon;
    for (const lx of [P.x - P.w / 2 + 0.08, P.x + P.w / 2 - 0.08]) m.box(lx - 0.025, P.y - 0.025, 0, 0.05, 0.05, P.z0, GOLD_DARK, { top: GOLD });
    m.box(P.x - P.w / 2, P.y - 0.03, P.z0, P.w, 0.06, P.z1 - P.z0, GOLD, { faces: allSides(pylonFace(L, size)), top: GOLD });
    m.add(P.x - 0.15, P.y - 0.02, P.z1, P.x + 0.15, P.y + 0.02, P.z1 + P.mast + 0.08, (p) => {
      p.line(P.x, P.y, P.z1, P.x, P.y, P.z1 + P.mast - 0.16, p.col(GOLD_DARK), Math.max(1, p.B * 0.014));
      pylonStar(p, L, p.visible('s') ? 's' : 'n', lightOf(p));
    });
    shadows.push([P.x - P.w / 2, P.y - 0.03, P.w, 0.06, P.z1]);
  }
  for (const [x, y, h, lean] of L.palms) palm(m, x, y, h, lean, shadows);
}

// Massing boxes [x, y, w, d, h] for the town's shadows, picking and status icons.
function casinoMassing(size: number): number[][] {
  const L = layout(size), H = L.hall, C = L.canopy, S = L.sign, fy = H.y + H.d;
  const out: number[][] = [[H.x, H.y, H.w, H.d, H.h], [S.x0, S.y - SIGN_T, S.x1 - S.x0, SIGN_T, S.z1], [C.x0, fy, C.x1 - C.x0, C.d, C.z + C.t]];
  if (L.core) out.push([L.core.x, L.core.y, L.core.w, L.core.d, L.core.h]);
  if (L.dome) { const [cx, cy, r, z] = L.dome; out.push([cx - r * 0.8, cy - r * 0.8, r * 1.6, r * 1.6, z + r]); }
  if (L.pylon) { const P = L.pylon; out.push([P.x - P.w / 2, P.y - 0.03, P.w, 0.06, P.z1 + P.mast]); }
  return out;
}

export const CASINO_ART: FarmArt = {
  art: ART.CASINO, name: 'Casino', looks: ['Built'],
  height: (size) => HEIGHT[size] || HEIGHT[2],
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelCasino(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => casinoMassing(size),
  props: CASINO_PROPS,
  fx: casinoFx,
};
