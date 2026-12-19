/* The Evil Research Lab (3.3), a rare result of a sheep farm's trading that replaces the farm on its
   plot: "Windowless concrete block behind a chain-link fence; low fog, flickering street lights
   nearby, an odd hum, and a green glow at night." One look ("Built"), in each farm size:
     2x2  a windowless concrete block with louvered vents low on its walls, a loading door in hazard
          stripes and a steel side door with a potted plant, an air handler, a fan and a stack on
          the roof between two slits, and a lattice antenna; a chain-link fence topped with coiled
          wire, a gatehouse and a boom barrier at the gate, a small lot with a dark sedan and a
          white van
     3x3  a bigger block with three roof slits and a dish, a cooling annex with a big fan, a gas
          tank piped to the wall, and a longer lot
     4x4  the biggest block with four slits, two tanks, a two-fan annex and a full lot
   The gate faces the road on the south side (+y) at facing 0. By day it is a plain gray box in
   its own fog; at night, when staffed, green light shows through the roof slits, the vents and
   under the loading door, and the gatehouse is lit. lab-fx.ts has the fog, the glow, the blinking
   light and the street lights. */
import { hash01 } from '../../core/util.js';
import { yardLight, type ShadowBox } from './farm-parts.ts';
import { LAB_PROPS, labFx, labStreetLights } from './lab-fx.ts';
import { FENCE, FENCE_H, GATE_W, LAB_HEIGHT, PARAPET, labLayout, type LabLayout } from './lab-layout.ts';
import {
  CONCRETE, CONCRETE_DARK, HAZARD, ROOF_GRAY, airHandler, antenna, boomBarrier, chainFence, dish, fanHousing, fenceSign,
  gatehouse, loadingDoor, louver, plaque, sideDoor, softPuff, stack, tank, van,
} from './lab-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt, type Painter } from './model.ts';
import { allSides, car, ctx, ground, onWall, span, type Side } from './outcome-parts.ts';

const ASPHALT = '#5f656c', GRAVEL = '#a19e95', VERGE = '#a3a98a', PAINT = '#e4e1d6';

function doorHalf(size: number): number { return 0.13 + 0.025 * (size - 2); }
function doorH(size: number): number { return 0.3 + 0.04 * (size - 2); }

// The block's walls: a darker plinth, panel joints and a coping, damp streaks close up, its vents,
// and on the south face the loading door and the side door.
function blockFace(L: LabLayout, size: number) {
  const B = L.block;
  return (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, B.x, B.y, B.w, B.d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.045, p.col(CONCRETE_DARK, shade));
    if (p.B >= 36) {
      const lw = Math.max(0.5, p.B * 0.004), c = p.rgba('#5f635c', p.night ? 0.3 : 0.32);
      const n = Math.max(2, Math.round((hi - lo) / 0.24));
      for (let k = 1; k < n; k++) {
        const [x, y] = onWall(side, plane, lo + (hi - lo) * k / n);
        p.line(x, y, 0.045, x, y, B.h - 0.03, c, lw);
      }
      const [ax, ay] = onWall(side, plane, lo), [bx, by] = onWall(side, plane, hi);
      p.line(ax, ay, B.h * 0.5, bx, by, B.h * 0.5, c, lw);
    }
    if (p.B >= 56 && !p.night) {
      for (let k = 0; k < 6; k++) {
        const u = lo + 0.08 + hash01(k, size, side.charCodeAt(0)) * (hi - lo - 0.16), len = 0.08 + hash01(k, 3, size) * 0.14;
        p.wall(side, plane, u - 0.01, u + 0.01, B.h - 0.03 - len, B.h - 0.03, p.rgba('#4f544f', 0.14));
      }
    }
    p.wall(side, plane, lo, hi, B.h - 0.03, B.h, p.col('#c6c8c1', shade));
    for (const v of L.vents) if (v.side === side) louver(p, side, plane, v.u);
    if (side === 's') {
      loadingDoor(p, side, plane, L.door, doorHalf(size), doorH(size));
      sideDoor(p, side, plane, L.pdoor);
      plaque(p, side, plane, L.pdoor + 0.16, B.h - 0.25);
    }
  };
}

// The plot's ground: dull grass, gravel round the block, the lot and the drive in asphalt with
// painted stalls, a yellow line at the loading door, oil stains, and a thin standing fog at the
// foot of the walls. At night the door and the vents throw green on it, and the side door's lamp
// a pale pool.
function labGround(m: FarmModel, size: number, L: LabLayout, shadows: ShadowBox[]): void {
  const B = L.block, fy = B.y + B.d, dh = doorHalf(size);
  ground(m, size, 0.04, VERGE, (p) => {
    p.flat(B.x - 0.08, B.y - 0.08, 0.0035, B.w + 0.16, B.d + 0.16, p.col(GRAVEL));
    const [lx0, ly0, lx1, ly1] = L.lot;
    p.flat(lx0, ly0, 0.004, lx1 - lx0, ly1 - ly0, p.col(ASPHALT));
    const ax0 = Math.min(L.door - dh - 0.12, L.gate - GATE_W / 2 - 0.04), ax1 = Math.max(L.door + dh + 0.12, L.gate + GATE_W / 2 + 0.04);
    p.flat(ax0, fy, 0.0041, ax1 - ax0, size - FENCE - fy, p.col(ASPHALT));
    p.flat(L.gate - GATE_W / 2 + 0.02, size - FENCE - 0.01, 0.0041, GATE_W - 0.04, FENCE - 0.03, p.col(ASPHALT));
    for (const x of L.stalls) p.flat(x - 0.006, L.stallY[0], 0.0045, 0.012, L.stallY[1] - L.stallY[0], p.col(PAINT));
    p.flat(L.door - dh, fy + 0.03, 0.0045, 2 * dh, 0.022, p.col(HAZARD));
    p.flat(L.gate - GATE_W / 2 + 0.03, size - FENCE - 0.07, 0.0045, GATE_W - 0.06, 0.016, p.col(PAINT));
    for (let k = 0; k < 3 + size; k++) {
      const x = lx0 + 0.1 + hash01(k, 1, size) * (lx1 - lx0 - 0.2), y = ly0 + 0.1 + hash01(k, 2, size) * (ly1 - ly0 - 0.2);
      p.disc(x, y, 0.0046, 0.025 + hash01(k, 3, size) * 0.03, p.rgba('#2f3338', 0.35));
    }
    // Standing fog at the foot of the walls.
    const lit = p.night && p.lights, rgb = p.night ? (lit ? '90,255,140' : '140,154,178') : '244,246,245', a = p.night ? (lit ? 0.26 : 0.22) : 0.5;
    for (const side of ['n', 'e', 's', 'w'] as const) {
      const [plane, lo, hi] = span(side, B.x, B.y, B.w, B.d), out = side === 's' || side === 'e' ? 0.08 : -0.08;
      const n = Math.max(2, Math.round((hi - lo) / 0.26));
      for (let k = 0; k <= n; k++) {
        const u = lo + (hi - lo) * k / n, [x, y] = onWall(side, plane, u);
        softPuff(p, side === 'n' || side === 's' ? x : x + out, side === 'n' || side === 's' ? y + out : y, 0.006, 0.24, rgb, a);
      }
    }
    if (lit) {
      softPuff(p, L.door, fy + 0.14, 0.006, 0.34, '90,255,140', 0.35);
      softPuff(p, L.pdoor, fy + 0.12, 0.006, 0.2, '220,255,230', 0.22);
    }
  }, shadows);
}

export function modelLab(m: FarmModel, size: number): void {
  const L = labLayout(size), B = L.block, shadows: ShadowBox[] = [];
  labGround(m, size, L, shadows);

  m.box(B.x, B.y, 0, B.w, B.d, B.h, CONCRETE, { faces: allSides(blockFace(L, size)), top: ROOF_GRAY });
  shadows.push([B.x, B.y, B.w, B.d, B.h + PARAPET]);
  // Roof slits: dark glass by day, green at night when staffed.
  m.add(B.x, B.y, B.h, B.x + B.w, B.y + B.d, B.h + 0.006, (p) => {
    const on = p.night && p.lights;
    for (const [x, y, w, d] of L.slits) {
      p.flat(x - 0.018, y - 0.018, B.h + 0.002, w + 0.036, d + 0.036, p.col('#686c67'));
      p.flat(x, y, B.h + 0.004, w, d, on ? p.lit('#b4ffd0') : p.col('#3a4246'));
    }
    if (p.B >= 48 && !p.night) {
      const g = ctx(p);
      g.strokeStyle = p.rgba('#5d615c', 0.35);
      g.lineWidth = Math.max(0.5, p.B * 0.003);
      g.beginPath();
      for (let k = 1; k < 4; k++) {
        const x = B.x + B.w * k / 4;
        g.moveTo(p.X(x, B.y + 0.04), p.Y(x, B.y + 0.04, B.h + 0.003));
        g.lineTo(p.X(x, B.y + B.d - 0.04), p.Y(x, B.y + B.d - 0.04, B.h + 0.003));
      }
      g.stroke();
    }
  });
  const t = 0.035;
  m.box(B.x, B.y, B.h, B.w, t, PARAPET, CONCRETE, { top: '#c6c8c1' });
  m.box(B.x, B.y + B.d - t, B.h, B.w, t, PARAPET, CONCRETE, { top: '#c6c8c1' });
  m.box(B.x, B.y + t, B.h, t, B.d - 2 * t, PARAPET, CONCRETE, { top: '#c6c8c1' });
  m.box(B.x + B.w - t, B.y + t, B.h, t, B.d - 2 * t, PARAPET, CONCRETE, { top: '#c6c8c1' });
  for (const [x, y, w, d, h] of L.hvac) airHandler(m, x, y, w, d, B.h, h);
  for (const [cx, cy, r, h] of L.stacks) stack(m, cx, cy, r, B.h, h);
  fanHousing(m, L.fan[0], L.fan[1], L.fan[2], B.h);
  if (L.dish) dish(m, L.dish[0], L.dish[1], B.h, L.dish[2]);
  antenna(m, L.antenna[0], L.antenna[1], B.h, L.antenna[2], shadows);

  if (L.annex) {
    const A = L.annex;
    const face = (p: Painter, side: Side) => {
      const [plane, lo, hi] = span(side, A.x, A.y, A.w, A.d), shade = p.shadeOf(side);
      p.wall(side, plane, lo, hi, 0, 0.04, p.col(CONCRETE_DARK, shade));
      p.wall(side, plane, lo, hi, A.h - 0.025, A.h, p.col('#c6c8c1', shade));
      if (side === 'e' || side === 'w') louver(p, side, plane, (lo + hi) / 2);
      if (side === 's') sideDoor(p, side, plane, lo + 0.14);
    };
    m.box(A.x, A.y, 0, A.w, A.d, A.h, '#a7aaa3', { faces: allSides(face), top: ROOF_GRAY });
    for (const [cx, cy, r] of A.fans) fanHousing(m, cx, cy, r, A.h);
    shadows.push([A.x, A.y, A.w, A.d, A.h]);
  }
  L.tanks.forEach(([cx, cy, r, h], i) => {
    const prev = L.tanks[i - 1];
    tank(m, cx, cy, r, h, prev ? prev[0] + prev[2] : B.x + B.w, shadows);
  });

  chainFence(m, { x0: FENCE, y0: FENCE, x1: size - FENCE, y1: size - FENCE, h: FENCE_H, gate: { at: L.gate, width: GATE_W } });
  for (const [u, kind] of L.signs) fenceSign(m, size - FENCE, u, kind);
  const [bx, by, bw, bd] = L.booth;
  gatehouse(m, bx, by, bw, bd, shadows);
  boomBarrier(m, bx - 0.04, size - FENCE - 0.1, L.gate - GATE_W / 2 + 0.03);
  for (const [cx, cy, color, isVan] of L.cars) {
    if (isVan) van(m, cx, cy, color, shadows);
    else { car(m, cx, cy, false, color); shadows.push([cx - 0.075, cy - 0.15, 0.15, 0.3, 0.12]); }
  }
  for (const [x, y] of L.lights) yardLight(m, x, y);
  // Yellow bollards either side of the loading door.
  for (const s of [-1, 1]) {
    const x = L.door + s * (doorHalf(size) + 0.08), y = B.y + B.d + 0.05;
    m.add(x - 0.02, y - 0.02, 0, x + 0.02, y + 0.02, 0.1, (p) => p.cylinder(x, y, 0, 0.09, 0.018, HAZARD));
  }
  // A potted plant by the side door, kept nicely.
  const px = L.pdoor - 0.1, py = B.y + B.d + 0.045;
  m.add(px - 0.03, py - 0.03, 0, px + 0.03, py + 0.03, 0.12, (p) => {
    p.cylinder(px, py, 0, 0.045, 0.026, '#b4643c');
    p.blob(px, py, 0.075, 0.032, '#4f9a45');
    p.blob(px + 0.012, py + 0.006, 0.098, 0.012, '#e5484d');
  });
}

// Massing boxes [x, y, w, d, h]: the fenced plot as a low box, the block and its antenna, the
// annex, the tanks and the gatehouse.
function labMassing(size: number): number[][] {
  const L = labLayout(size), B = L.block, out: number[][] = [[FENCE, FENCE, size - 2 * FENCE, size - 2 * FENCE, 0.05]];
  out.push([B.x, B.y, B.w, B.d, B.h + PARAPET]);
  out.push([L.antenna[0] - 0.04, L.antenna[1] - 0.04, 0.08, 0.08, B.h + L.antenna[2] + 0.05]);
  if (L.annex) out.push([L.annex.x, L.annex.y, L.annex.w, L.annex.d, L.annex.h + 0.06]);
  for (const [cx, cy, r, h] of L.tanks) out.push([cx - r, cy - r, 2 * r, 2 * r, h + r * 0.8]);
  const [bx, by, bw, bd] = L.booth;
  out.push([bx, by, bw, bd, 0.26]);
  return out;
}

export const LAB_ART: FarmArt = {
  art: ART.LAB, name: 'Evil Research Lab', looks: ['Built'],
  height: (size) => LAB_HEIGHT[size] || LAB_HEIGHT[2],
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelLab(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => labMassing(size),
  props: LAB_PROPS,
  fx: labFx,
  streetLights: (t, dx, dy) => labStreetLights(t, dx, dy),
};
