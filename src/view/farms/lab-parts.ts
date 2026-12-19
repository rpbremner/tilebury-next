/* Pieces of the Evil Research Lab: a chain-link fence topped with wire and its signs, a gatehouse
   and a boom barrier, a van, louvered wall vents, doors and a wordless plaque, roof gear (an air
   handler, stacks, a fan, a lattice antenna, a dish), upright gas tanks, and the soft puffs its fog
   and glow are painted with, with a clip that hides a puff wherever a box stands in front of it.
   Each adds parts to a FarmModel in the lab's local coordinates, as farm-parts.ts does. */
import { convexHull } from '../../core/util.js';
import type { ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';
import { allSides, ctx, onWall, span, type Side } from './outcome-parts.ts';

export const CONCRETE = '#b3b5ae', CONCRETE_DARK = '#8e918a', ROOF_GRAY = '#7d817b', STEEL = '#6b7279', HAZARD = '#e3c13f';
const POST = '#59606a', WIRE = '#5b636d';

// ---- Soft light and fog ---------------------------------------------------------------------

// A soft round patch at local (x, y, z), flattened like a disc on the ground (flat = 0.5) or
// standing like a glow in the air (flat = 1), fading out from rgb at alpha a in its middle.
export function softPuff(p: Painter, x: number, y: number, z: number, r: number, rgb: string, a: number, flat = 0.5): void {
  const g = ctx(p), R = r * p.S;
  if (R < 0.5 || a <= 0) return;
  g.save();
  g.translate(p.X(x, y), p.Y(x, y, z));
  g.scale(1, flat);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
  grad.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`);
  grad.addColorStop(0.5, `rgba(${rgb},${(a * 0.55).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// Clips away the screen shapes of boxes [x, y, w, d, h] (shifted by -ox, -oy into the painter's
// coordinates) that stand in front of local point (cx, cy) in this view, or all of them. Call
// between g.save() and g.restore().
export function clipBehind(p: Painter, boxes: readonly number[][], ox: number, oy: number, cx: number, cy: number, all = false): void {
  const g = ctx(p), A = p.A(cx, cy), Bv = p.Bv(cx, cy);
  for (const [bx, by, w, d, h] of boxes) {
    const x = bx - ox, y = by - oy, r = p.vrect(x, y, w, d);
    if (!all && !(A < r.a1 - 0.01 && Bv < r.b1 - 0.01)) continue;
    const pts: number[][] = [];
    for (const [px, py] of [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]) {
      pts.push([p.X(px, py), p.Y(px, py, 0)], [p.X(px, py), p.Y(px, py, h)]);
    }
    const hull = convexHull(pts) as number[][];
    g.beginPath();
    g.rect(-1e4, -1e4, 2e4, 2e4);
    g.moveTo(hull[0][0], hull[0][1]);
    for (let k = 1; k < hull.length; k++) g.lineTo(hull[k][0], hull[k][1]);
    g.closePath();
    g.clip('evenodd');
  }
}

// ---- Fence, signs and gate -------------------------------------------------------------------

export interface ChainOpts { x0: number; y0: number; x1: number; y1: number; h: number; gate: { at: number; width: number } }

// A chain-link fence round a rectangle with wire coiled along its top, in short parts so that
// cars and buildings sort against it, with a gap for the gate on the south side.
export function chainFence(m: FarmModel, o: ChainOpts): void {
  const H = o.h;
  const sides: [Side, number, number, number, number][] = [
    ['n', o.x0, o.y0, o.x1, o.y0], ['e', o.x1, o.y0, o.x1, o.y1],
    ['s', o.x1, o.y1, o.x0, o.y1], ['w', o.x0, o.y1, o.x0, o.y0],
  ];
  for (const [side, ax, ay, bx, by] of sides) {
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 0.3));
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n;
      const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
      const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      const g = o.gate, inGap = side === 's' && hi > g.at - g.width / 2 + 1e-6 && lo < g.at + g.width / 2 - 1e-6;
      if (inGap) continue;
      // Boxes padded across the run only, and the east and west runs kept clear of the corners, so
      // that neighboring segments never overlap and always sort by position.
      const alongX = side === 'n' || side === 's';
      const bx0 = alongX ? lo : x0 - 0.02, bx1 = alongX ? hi : x0 + 0.02;
      const by0 = alongX ? y0 - 0.02 : Math.max(Math.min(y0, y1), o.y0 + 0.021), by1 = alongX ? y0 + 0.02 : Math.min(Math.max(y0, y1), o.y1 - 0.021);
      m.add(bx0, by0, 0, bx1, by1, H + 0.06, (p) => {
        const lw = Math.max(1, p.B * 0.011);
        p.poly([x0, y0, 0.012, x1, y1, 0.012, x1, y1, H, x0, y0, H], p.rgba('#aab1b7', p.night ? 0.2 : 0.3));
        if (p.B >= 56) mesh(p, x0, y0, x1, y1, H);
        p.line(x0, y0, H, x1, y1, H, p.col('#8a9197'), lw);
        p.line(x0, y0, 0.02, x1, y1, 0.02, p.rgba('#8a9197', 0.7), Math.max(0.6, lw * 0.6));
        // Coiled wire along the top: a tight zigzag, a fuzzy dark line from afar.
        const pts: number[] = [], steps = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.035));
        for (let q = 0; q <= steps; q++) {
          const t = q / steps;
          pts.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, H + (q % 2 ? 0.055 : 0.02));
        }
        p.strokePoly(pts, p.col(WIRE), Math.max(0.7, p.B * 0.006), false);
        p.line(x0, y0, 0, x0, y0, H + 0.04, p.col(POST), lw * 1.4);
      });
    }
  }
  // Gate posts either side of the gap.
  const gy = o.y1;
  for (const gx of [o.gate.at - o.gate.width / 2, o.gate.at + o.gate.width / 2]) m.box(gx - 0.016, gy - 0.016, 0, 0.032, 0.032, H + 0.05, '#7d858d');
}

// The diamond weave of chain-link, close up.
function mesh(p: Painter, x0: number, y0: number, x1: number, y1: number, H: number): void {
  const g = ctx(p), len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  g.save();
  g.beginPath();
  g.moveTo(p.X(x0, y0), p.Y(x0, y0, 0.012));
  g.lineTo(p.X(x1, y1), p.Y(x1, y1, 0.012));
  g.lineTo(p.X(x1, y1), p.Y(x1, y1, H));
  g.lineTo(p.X(x0, y0), p.Y(x0, y0, H));
  g.closePath();
  g.clip();
  g.beginPath();
  const dz = H, du = H * 0.6;
  for (let u = -du; u < len + du; u += 0.045) {
    for (const s of [1, -1]) {
      const a = u, b = u + s * du;
      g.moveTo(p.X(x0 + ux * a, y0 + uy * a), p.Y(x0 + ux * a, y0 + uy * a, 0));
      g.lineTo(p.X(x0 + ux * b, y0 + uy * b), p.Y(x0 + ux * b, y0 + uy * b, dz));
    }
  }
  g.strokeStyle = p.rgba('#c9cfd4', p.night ? 0.18 : 0.38);
  g.lineWidth = Math.max(0.5, p.B * 0.0028);
  g.stroke();
  g.restore();
}

// A sign wired to the south fence at x = u, facing the road: a white notice with a red band, or a
// yellow hazard triangle. Shapes only; the backs are plain.
export function fenceSign(m: FarmModel, line: number, u: number, kind: 'notice' | 'hazard'): void {
  const y = line + 0.012, z0 = 0.08, z1 = 0.2;
  m.add(u - 0.08, line - 0.01, 0, u + 0.08, y + 0.01, z1 + 0.01, (p) => {
    const front = p.visible('s'), shade = p.shadeOf('s');
    if (!front) { p.wall('s', y, u - 0.065, u + 0.065, z0, z1, p.col('#9aa0a5', p.shadeOf('n'))); return; }
    if (kind === 'notice') {
      p.wall('s', y, u - 0.065, u + 0.065, z0, z1, p.col('#f2f0e8', shade));
      p.wall('s', y, u - 0.065, u + 0.065, z1 - 0.035, z1, p.col('#c8322b', shade));
      if (p.B >= 56) for (const z of [z0 + 0.025, z0 + 0.05]) p.wall('s', y + 0.001, u - 0.045, u + 0.045, z, z + 0.008, p.col('#8a8f93', shade));
    } else {
      p.poly([u - 0.065, y, z0, u + 0.065, y, z0, u, y, z1 + 0.005], p.col(HAZARD, shade));
      p.wall('s', y + 0.001, u - 0.008, u + 0.008, z0 + 0.035, z0 + 0.075, p.col('#26292c', shade));
      p.wall('s', y + 0.001, u - 0.008, u + 0.008, z0 + 0.015, z0 + 0.027, p.col('#26292c', shade));
    }
  });
}

// A gatehouse: a small box with glass all round (lit at night when staffed), a door on its west
// side toward the gate, and a flat roof slab.
export function gatehouse(m: FarmModel, x: number, y: number, w: number, d: number, shadows: ShadowBox[]): void {
  const H = 0.23;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side), on = p.night && p.lights;
    const glass = on ? p.lit('#ffe7a6') : p.night ? p.col('#3a4654') : p.col('#8fb2c6', shade * 1.05);
    p.wall(side, plane, lo, hi, 0, 0.035, p.col('#8d918c', shade));
    if (side === 'w') {
      p.wall(side, plane, lo + 0.025, lo + 0.085, 0.02, 0.19, p.col(STEEL, shade));
      p.wall(side, plane, lo + 0.105, hi - 0.02, 0.1, 0.19, glass);
    } else {
      p.wall(side, plane, lo + 0.02, hi - 0.02, 0.1, 0.19, glass);
    }
  };
  m.box(x, y, 0, w, d, H, '#dcddd6', { faces: allSides(face), top: '#a9aca6' });
  m.add(x - 0.03, y - 0.03, H, x + w + 0.03, y + d + 0.03, H + 0.06, (p) => {
    p.box(x - 0.03, y - 0.03, H, w + 0.06, d + 0.06, 0.025, '#68707a');
    p.line(x + w - 0.04, y + 0.04, H + 0.025, x + w - 0.04, y + 0.04, H + 0.06, p.col('#3e444b'), Math.max(1, p.B * 0.008));
    if (p.night && p.lights) p.disc(x + w / 2, y + d + 0.06, 0.004, 0.16, 'rgba(255,214,140,0.2)');
  });
  shadows.push([x, y, w, d, H + 0.025]);
}

// A boom barrier across the drive: a post at (px, py) and a striped arm along x to toX.
export function boomBarrier(m: FarmModel, px: number, py: number, toX: number): void {
  const z = 0.1;
  m.add(Math.min(px, toX) - 0.03, py - 0.03, 0, Math.max(px, toX) + 0.03, py + 0.03, z + 0.04, (p) => {
    p.box(px - 0.025, py - 0.025, 0, 0.05, 0.05, z + 0.02, '#e9e7df');
    const n = 7, w = Math.max(1, p.B * 0.016);
    for (let k = 0; k < n; k++) {
      const a = px + (toX - px) * k / n, b = px + (toX - px) * (k + 1) / n;
      p.line(a, py, z, b, py, z, p.col(k % 2 ? '#f3f1ea' : '#d0362c'), w);
    }
    if (p.night && p.lights) p.disc(toX, py, z, 0.018, p.lit('#ff5a46'));
  });
}

// A plain white van parked along y, nose to the north.
export function van(m: FarmModel, cx: number, cy: number, body: string, shadows: ShadowBox[]): void {
  const W = 0.16, L = 0.34, H = 0.16, x = cx - W / 2, y = cy - L / 2;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, W, L), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0.03, 0.05, p.col('#3a3e43', shade));
    const glass = p.night ? p.col('#2f3946') : p.col('#5d7487', shade);
    if (side === 'n') p.wall(side, plane, lo + 0.02, hi - 0.02, 0.11, 0.165, glass);
    else if (side === 'e' || side === 'w') {
      p.wall(side, plane, lo + 0.02, lo + 0.08, 0.11, 0.165, glass);
      for (const u of [lo + 0.06, hi - 0.06]) p.wall(side, plane, u - 0.03, u + 0.03, 0, 0.045, p.col('#202326', shade));
    }
  };
  m.box(x, y, 0.025, W, L, H, body, { faces: allSides(face), top: '#f4f4f0' });
  shadows.push([x, y, W, L, H]);
}

// ---- The block's walls --------------------------------------------------------------------------

// A louvered vent low on a wall, centered at u: dark slats by day; at night, when the lab is
// staffed, green light through them.
export function louver(p: Painter, side: Side, plane: number, u: number): void {
  const shade = p.shadeOf(side), on = p.night && p.lights;
  p.wall(side, plane, u - 0.09, u + 0.09, 0.04, 0.21, p.col('#9fa39d', shade));
  p.wall(side, plane, u - 0.072, u + 0.072, 0.055, 0.195, on ? p.lit('#1d7a45') : p.col('#2c3134', shade));
  const [ax, ay] = onWall(side, plane, u - 0.072), [bx, by] = onWall(side, plane, u + 0.072);
  const c = on ? p.lit('#9dffc0') : p.col('#8d928c', shade), lw = Math.max(1, p.B * 0.008);
  for (const z of [0.075, 0.1, 0.125, 0.15, 0.175]) p.line(ax, ay, z, bx, by, z, c, lw);
  if (!p.night) p.wall(side, plane, u - 0.06, u + 0.06, 0, 0.04, p.rgba('#4f5a53', 0.22));
}

// A roll-up loading door at u on the south face, in a frame of hazard stripes, with a line of green
// light under it at night.
export function loadingDoor(p: Painter, side: Side, plane: number, u: number, half: number, h: number): void {
  const shade = p.shadeOf(side), on = p.night && p.lights;
  p.wall(side, plane, u - half - 0.03, u + half + 0.03, 0, h + 0.03, p.col(HAZARD, shade));
  if (p.B >= 40) {
    for (let z = 0.01; z < h; z += 0.05) {
      for (const s of [-1, 1]) {
        const a = u + s * (half + 0.015);
        p.wall(side, plane, a - 0.015, a + 0.015, z, z + 0.025, p.col('#2a2c2e', shade));
      }
    }
  }
  p.wall(side, plane, u - half, u + half, 0, h, p.col('#737a81', shade));
  if (p.B >= 44) {
    const [ax, ay] = onWall(side, plane, u - half), [bx, by] = onWall(side, plane, u + half);
    for (let z = 0.035; z < h; z += 0.032) p.line(ax, ay, z, bx, by, z, p.rgba('#4d5359', 0.55), Math.max(0.5, p.B * 0.004));
  }
  p.wall(side, plane, u - half, u + half, 0, 0.022, on ? p.lit('#a8ffc8') : p.col('#26292c', shade));
}

// A steel side door with a keypad, and a caged lamp over it.
export function sideDoor(p: Painter, side: Side, plane: number, u: number): void {
  const shade = p.shadeOf(side), on = p.night && p.lights;
  p.wall(side, plane, u - 0.055, u + 0.055, 0, 0.225, p.col('#8c908a', shade));
  p.wall(side, plane, u - 0.045, u + 0.045, 0, 0.215, p.col('#566069', shade));
  p.wall(side, plane, u + 0.07, u + 0.095, 0.1, 0.135, on ? p.lit('#ff5a4a') : p.col('#3b4045', shade));
  p.wall(side, plane, u - 0.025, u + 0.025, 0.25, 0.285, on ? p.lit('#e9fff0') : p.col('#c9ccc4', shade));
}

// A wordless plaque high on a wall: a dark panel with a ring and a dot on it, lit green at night.
export function plaque(p: Painter, side: Side, plane: number, u: number, z: number): void {
  const shade = p.shadeOf(side), on = p.night && p.lights;
  p.wall(side, plane, u - 0.1, u + 0.1, z, z + 0.13, p.col('#3d4247', shade));
  const ring = (r: number, fill: string) => {
    const pts: number[] = [];
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, [x, y] = onWall(side, plane, u + Math.cos(a) * r);
      pts.push(x, y, z + 0.065 + Math.sin(a) * r * 1.15);
    }
    p.poly(pts, fill);
  };
  ring(0.045, on ? p.lit('#8dffb6') : p.col('#9fd8b4', shade));
  ring(0.026, p.col('#3d4247', shade));
  ring(0.011, on ? p.lit('#8dffb6') : p.col('#9fd8b4', shade));
}

// ---- Roof gear -------------------------------------------------------------------------------

// An air handler on the roof: a gray box with a grille and a fan on top.
export function airHandler(m: FarmModel, x: number, y: number, w: number, d: number, z: number, h: number): void {
  const face = (p: Painter, side: Side) => {
    if (p.B < 44) return;
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    const [ax, ay] = onWall(side, plane, lo + 0.02), [bx, by] = onWall(side, plane, hi - 0.02);
    for (let zz = z + 0.025; zz < z + h - 0.015; zz += 0.02) p.line(ax, ay, zz, bx, by, zz, p.col('#6f746f', shade), Math.max(0.5, p.B * 0.004));
  };
  m.box(x, y, z, w, d, h, '#a5a9a3', { faces: allSides(face), top: '#b8bcb5' });
  const r = Math.min(w, d) * 0.32;
  m.add(x + w / 2 - r, y + d / 2 - r, z + h, x + w / 2 + r, y + d / 2 + r, z + h + 0.01, (p) => {
    p.disc(x + w / 2, y + d / 2, z + h + 0.002, r, p.col('#4a4f52'));
    p.disc(x + w / 2, y + d / 2, z + h + 0.003, r * 0.35, p.col('#7d827d'));
  });
}

// A short exhaust stack with a dark mouth.
export function stack(m: FarmModel, cx: number, cy: number, r: number, z: number, h: number): void {
  m.add(cx - r, cy - r, z, cx + r, cy + r, z + h, (p) => {
    p.cylinder(cx, cy, z, z + h, r, '#8f948f');
    p.cylinder(cx, cy, z + h - 0.03, z + h, r * 1.15, '#6c716d');
    p.disc(cx, cy, z + h + 0.001, r * 0.8, p.col('#25292b'));
  });
}

// A round fan housing, low on the roof, its blades showing close up.
export function fanHousing(m: FarmModel, cx: number, cy: number, r: number, z: number): void {
  m.add(cx - r, cy - r, z, cx + r, cy + r, z + 0.06, (p) => {
    p.cylinder(cx, cy, z, z + 0.055, r, '#9ba19c');
    p.disc(cx, cy, z + 0.056, r * 0.86, p.col('#33383b'));
    if (p.B >= 44) {
      const lw = Math.max(0.8, p.B * 0.008), c = p.col('#80867f');
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.4;
        p.line(cx, cy, z + 0.057, cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, z + 0.057, c, lw);
      }
    }
    p.disc(cx, cy, z + 0.058, r * 0.18, p.col('#8f948f'));
  });
}

// A lattice antenna mast with guy wires and crossbars, and the housing of its warning light.
export function antenna(m: FarmModel, x: number, y: number, z: number, h: number, shadows: ShadowBox[]): void {
  m.add(x - 0.06, y - 0.06, z, x + 0.06, y + 0.06, z + h + 0.04, (p) => {
    const lw = Math.max(1, p.B * 0.009), c = p.col('#5d646c');
    const at = (k: number, zz: number): [number, number] => {
      const s = 0.045 * (1 - (zz - z) / h * 0.7), a = k * Math.PI * 2 / 3 + 0.3;
      return [x + Math.cos(a) * s, y + Math.sin(a) * s];
    };
    if (p.B >= 40) {
      const gw = Math.max(0.5, p.B * 0.003), gc = p.rgba('#3d4349', p.night ? 0.35 : 0.5);
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI * 2 / 3 + 1.2;
        p.line(x, y, z + h * 0.72, x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, z, gc, gw);
      }
    }
    for (let k = 0; k < 3; k++) {
      const [x0, y0] = at(k, z), [x1, y1] = at(k, z + h);
      p.line(x0, y0, z, x1, y1, z + h, c, lw);
    }
    for (let zz = z + 0.08; zz < z + h - 0.02; zz += 0.09) {
      for (let k = 0; k < 3; k++) {
        const [x0, y0] = at(k, zz), [x1, y1] = at((k + 1) % 3, zz + 0.09);
        p.line(x0, y0, zz, x1, y1, Math.min(z + h, zz + 0.09), c, lw * 0.6);
      }
    }
    for (const f of [0.62, 0.8]) p.line(x - 0.07, y, z + h * f, x + 0.07, y, z + h * f, c, lw);
    p.line(x, y, z + h, x, y, z + h + 0.03, c, lw);
    p.disc(x, y, z + h + 0.03, 0.02, p.col('#7a2b26'));
  });
  shadows.push([x - 0.03, y - 0.03, 0.06, 0.06, z + h]);
}

// A dish on a stand, aimed up toward the south-east.
export function dish(m: FarmModel, cx: number, cy: number, z: number, r: number): void {
  m.add(cx - r, cy - r, z, cx + r, cy + r, z + r * 2.2, (p) => {
    const zc = z + r * 1.15, lw = Math.max(1, p.B * 0.012);
    p.line(cx, cy, z, cx, cy, zc, p.col('#6a7077'), lw);
    // A circle in the plane facing (nx, ny, nz).
    const el = 0.6, az = Math.PI / 4, nx = Math.cos(az) * Math.cos(el), ny = Math.sin(az) * Math.cos(el), nz = Math.sin(el);
    const ux = -Math.sin(az), uy = Math.cos(az), vx = -nz * Math.cos(az), vy = -nz * Math.sin(az), vz = Math.cos(el);
    const pts: number[] = [];
    for (let k = 0; k < 16; k++) {
      const t = k / 16 * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r;
      pts.push(cx + ux * c + vx * s, cy + uy * c + vy * s, zc + vz * s);
    }
    const toward = (p.A(cx + nx, cy + ny) - p.A(cx, cy)) + (p.Bv(cx + nx, cy + ny) - p.Bv(cx, cy));
    p.poly(pts, p.col(toward > 0 ? '#eceee9' : '#b3b8b2'));
    p.line(cx, cy, zc, cx + nx * r * 0.7, cy + ny * r * 0.7, zc + nz * r * 0.7, p.col('#7d838a'), lw * 0.7);
  });
}

// An upright gas tank with bands and a domed top, and a pipe west from it to x = toX (a wall, or
// the next tank).
export function tank(m: FarmModel, cx: number, cy: number, r: number, h: number, toX: number, shadows: ShadowBox[]): void {
  const z = h * 0.45, x0 = Math.min(toX, cx - r), x1 = Math.max(toX, cx - r);
  if (x1 - x0 > 0.01) m.add(x0, cy - 0.02, z - 0.02, x1, cy + 0.02, z + 0.02, (p) => p.line(x0, cy, z, x1, cy, z, p.col('#8d9292'), Math.max(1.5, p.B * 0.022)));
  m.add(cx - r, cy - r, 0, cx + r, cy + r, h + r * 0.8, (p) => {
    p.cylinder(cx, cy, 0, h, r, '#e4e7e4');
    for (const f of [0.22, 0.7]) p.cylinder(cx, cy, h * f, h * f + 0.018, r * 1.01, '#b4bab7', false);
    p.dome(cx, cy, h, r, '#d7dbd8');
  });
  shadows.push([cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7, h + r * 0.6]);
}
