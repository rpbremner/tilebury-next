/* Pieces of the livestock farm that the other farms don't have: a white silo, a hen house with a
   wire run, a pig ark, round hay bales, milk churns and the discs of a mud wallow. Each adds parts
   to a FarmModel in the farm's local coordinates, as farm-parts.ts does. */
import { mulberry32 } from '../../core/util.js';
import type { ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';

type Side = 'n' | 'e' | 's' | 'w';
const POST = '#6c4f35', TRIM = '#f1ece2';

function ctx(p: Painter): CanvasRenderingContext2D { return p.g as CanvasRenderingContext2D; }

// A tall white stave silo with hoops, a ladder cage on its south side and a silver dome.
export function silo(m: FarmModel, cx: number, cy: number, r: number, h: number, shadows: ShadowBox[]): void {
  m.add(cx - r, cy - r, 0, cx + r, cy + r, h + r * 0.8, (p) => {
    p.cylinder(cx, cy, 0, h, r, '#eceeec', false);
    for (let k = 1; k <= 5; k++) {
      const z = h * k / 6;
      p.cylinder(cx, cy, z, z + 0.012, r * 1.01, '#b4b9bd', false);
    }
    p.cylinder(cx, cy, h - 0.02, h, r * 1.03, '#9aa1a7', false);
    p.dome(cx, cy, h, r * 1.02, '#b9c0c6');
    p.cylinder(cx, cy, h + r * 0.88, h + r * 0.98, r * 0.18, '#8d949a');
    // A ladder up the south side, in the views that see it.
    if (p.visible('s')) {
      const lw = Math.max(1, p.B * 0.012), c = p.col('#a8402f');
      const lx = cx, ly = cy + r * 1.02;
      p.line(lx - 0.025, ly, 0.06, lx - 0.025, ly, h, c, lw);
      p.line(lx + 0.025, ly, 0.06, lx + 0.025, ly, h, c, lw);
      for (let z = 0.12; z < h; z += 0.1) p.line(lx - 0.025, ly, z, lx + 0.025, ly, z, p.col('#a8402f', 0.85), lw * 0.7);
    }
  });
  shadows.push([cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7, h + r * 0.6]);
}

// A hen house on short legs: walls, a gable roof, a pop hole with a ramp down to the run (on
// side `door`), and a nest box on one end.
export function henHouse(m: FarmModel, x: number, y: number, w: number, d: number, door: Side, shadows: ShadowBox[]): void {
  const lift = 0.05, wallH = 0.15, rh = 0.1, wall = '#e8c766', roof = '#b5452f';
  for (const [px, py] of [[x + 0.02, y + 0.02], [x + w - 0.04, y + 0.02], [x + 0.02, y + d - 0.04], [x + w - 0.04, y + d - 0.04]]) {
    m.box(px, py, 0, 0.02, 0.02, lift, POST);
  }
  const face = (p: Painter, side: Side) => {
    const plane = side === 'n' ? y : side === 's' ? y + d : side === 'e' ? x + w : x;
    const lo = side === 'n' || side === 's' ? x : y, hi = lo + (side === 'n' || side === 's' ? w : d);
    const shade = p.shadeOf(side), mid = (lo + hi) / 2;
    p.wall(side, plane, lo, hi, lift, lift + 0.018, p.col(TRIM, shade));
    if (side === door) {
      p.wall(side, plane, mid - 0.035, mid + 0.035, lift + 0.01, lift + 0.08, p.col('#3a2c22', shade));
    } else {
      p.windows(side, plane, lo + 0.04, hi - 0.04, lift + 0.07, lift + 0.12, 1, 1, { fx: 0.5, fz: 1, lit: 0.7 });
    }
  };
  m.box(x, y, lift, w, d, wallH, wall, { faces: { n: face, e: face, s: face, w: face } });
  const axis = w >= d ? 'x' : 'y';
  m.add(x - 0.03, y - 0.03, lift + wallH, x + w + 0.03, y + d + 0.03, lift + wallH + rh, (p) => p.gable(x, y, lift + wallH, w, d, rh, roof, wall, 0.03, axis));
  // The ramp, with cleats, from the pop hole down to the ground.
  const alongX = door === 'n' || door === 's', out = door === 's' || door === 'e' ? 1 : -1;
  const mid = alongX ? x + w / 2 : y + d / 2, plane = door === 'n' ? y : door === 's' ? y + d : door === 'e' ? x + w : x;
  const P = (u: number, v: number): [number, number] => (alongX ? [u, plane + out * v] : [plane + out * v, u]);
  const [ax, ay] = P(mid - 0.025, 0), [bx, by] = P(mid + 0.025, 0.14);
  m.add(Math.min(ax, bx), Math.min(ay, by), 0, Math.max(ax, bx), Math.max(ay, by), lift + 0.01, (p) => {
    const q = (u: number, v: number, z: number): number[] => [...P(u, v), z];
    p.poly([...q(mid - 0.025, 0, lift + 0.01), ...q(mid + 0.025, 0, lift + 0.01), ...q(mid + 0.025, 0.14, 0.004), ...q(mid - 0.025, 0.14, 0.004)], p.col('#a07a50'));
    const lw = Math.max(1, p.B * 0.006), c = p.col('#6c4f35');
    for (const t of [0.3, 0.55, 0.8]) {
      const v = 0.14 * t, z = lift + 0.01 - (lift + 0.006) * t;
      p.line(...P(mid - 0.022, v), z + 0.003, ...P(mid + 0.022, v), z + 0.003, c, lw);
    }
  });
  shadows.push([x, y, w, d, lift + wallH + rh * 0.6]);
}

// A low run of chicken wire on posts round a rectangle, in short parts so that birds sort
// against it.
export function wireRun(m: FarmModel, x0: number, y0: number, x1: number, y1: number, skip?: { side: Side; from: number; to: number }): void {
  const h = 0.085;
  const sides: [Side, number, number, number, number][] = [
    ['n', x0, y0, x1, y0], ['e', x1, y0, x1, y1], ['s', x1, y1, x0, y1], ['w', x0, y1, x0, y0],
  ];
  for (const [side, ax, ay, bx, by] of sides) {
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 0.16));
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n;
      const sx = ax + (bx - ax) * t0, sy = ay + (by - ay) * t0, ex = ax + (bx - ax) * t1, ey = ay + (by - ay) * t1;
      const along = side === 'n' || side === 's' ? (sx + ex) / 2 : (sy + ey) / 2;
      if (skip && skip.side === side && along > skip.from && along < skip.to) continue;
      m.add(Math.min(sx, ex) - 0.01, Math.min(sy, ey) - 0.01, 0, Math.max(sx, ex) + 0.01, Math.max(sy, ey) + 0.01, h, (p) => {
        p.poly([sx, sy, 0, ex, ey, 0, ex, ey, h, sx, sy, h], p.rgba('#dfe5ea', p.night ? 0.16 : 0.32));
        const g = ctx(p), lw = Math.max(0.5, p.B * 0.004);
        g.strokeStyle = p.rgba('#f4f6f8', p.night ? 0.3 : 0.6);
        g.lineWidth = lw;
        g.beginPath();
        for (let j = 1; j < 4; j++) {
          const z = h * j / 4;
          g.moveTo(p.X(sx, sy), p.Y(sx, sy, z));
          g.lineTo(p.X(ex, ey), p.Y(ex, ey, z));
        }
        g.stroke();
        p.line(sx, sy, h, ex, ey, h, p.col('#9aa1a7'), Math.max(1, p.B * 0.006));
        p.line(sx, sy, 0, sx, sy, h + 0.01, p.col(POST), Math.max(1, p.B * 0.011));
      });
    }
  }
}

// A pig ark: a low A-frame of galvanized sheet, open at its ends.
export function pigArk(m: FarmModel, x: number, y: number, w: number, d: number, axis: 'x' | 'y', shadows: ShadowBox[]): void {
  m.box(x, y, 0, w, d, 0.025, '#8f979e');
  m.add(x - 0.02, y - 0.02, 0.025, x + w + 0.02, y + d + 0.02, 0.17, (p) => p.gable(x, y, 0.025, w, d, 0.14, '#a3abb2', '#3a2e26', 0.02, axis));
  shadows.push([x, y, w, d, 0.12]);
}

// A round bale standing on end, its wrapped spiral showing at close zoom.
export function roundBale(m: FarmModel, cx: number, cy: number, r = 0.07, h = 0.1): void {
  m.add(cx - r, cy - r, 0, cx + r, cy + r, h, (p) => {
    p.cylinder(cx, cy, 0, h, r, '#d2ae58');
    if (p.B < 70) return;
    const g = ctx(p), sx = p.X(cx, cy), sy = p.Y(cx, cy, h), R = r * p.S;
    g.strokeStyle = p.col('#a98a3e');
    g.lineWidth = Math.max(0.6, p.B * 0.004);
    g.beginPath();
    for (let t = 0; t < 14; t += 0.25) {
      const rr = R * (0.15 + t / 16), a = t * 1.2;
      const X = sx + Math.cos(a) * rr, Y = sy + Math.sin(a) * rr / 2;
      if (t === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
    }
    g.stroke();
  });
}

// Milk churns waiting by a door.
export function churns(m: FarmModel, x: number, y: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const cx = x + k * 0.05, cy = y + (k & 1) * 0.03;
    m.add(cx - 0.02, cy - 0.02, 0, cx + 0.02, cy + 0.02, 0.075, (p) => {
      p.cylinder(cx, cy, 0, 0.055, 0.02, '#c9ced2');
      p.cylinder(cx, cy, 0.055, 0.07, 0.011, '#b3b9be');
    });
  }
}

// Ground patches for the pasture (x, y, radius, color): a mud wallow of overlapping discs with
// wetter mud and a puddle in it.
export function mudWallow(cx: number, cy: number, r: number, seed: number): [number, number, number, string][] {
  const rnd = mulberry32(seed), out: [number, number, number, string][] = [];
  for (let k = 0; k < 6; k++) {
    const a = rnd() * Math.PI * 2, d = r * (0.25 + rnd() * 0.4);
    out.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, r * (0.45 + rnd() * 0.2), '#8a6744']);
  }
  out.push([cx, cy, r * 0.62, '#76553a']);
  for (let k = 0; k < 3; k++) {
    const a = rnd() * Math.PI * 2, d = r * 0.3 * rnd();
    out.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.22 + rnd() * 0.12), '#5f4430']);
  }
  out.push([cx + r * 0.12, cy - r * 0.1, r * 0.2, '#8d8f84']);
  out.push([cx + r * 0.06, cy - r * 0.14, r * 0.09, '#b3b8ae']);
  return out;
}
