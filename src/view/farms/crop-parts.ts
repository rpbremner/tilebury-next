/* Crop farm pieces: a silo, a parked tractor, a scarecrow, a prize pumpkin, seed sacks, a
   wheelbarrow and a heap of soil. Each adds parts to a FarmModel in the farm's local
   coordinates, as the pieces in farm-parts.ts do. */
import type { ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';

interface Item { key: number; draw(): void }

function depth(p: Painter, x: number, y: number): number { return p.A(x, y) + p.Bv(x, y); }

// A stave silo with steel hoops, a domed cap and a chute down one side.
export function silo(m: FarmModel, cx: number, cy: number, r: number, h: number, shadows: ShadowBox[], dome = '#a9b1b7'): void {
  m.add(cx - r, cy - r, 0, cx + r, cy + r, h + r * 1.2, (p) => {
    const chute = (): void => p.box(cx - r - 0.03, cy - 0.025, 0, 0.045, 0.05, h * 0.96, '#b3b6ae', { top: '#8f9389' });
    const behind = depth(p, cx - r, cy) < depth(p, cx, cy);
    if (behind) chute();
    p.cylinder(cx, cy, 0, h, r, '#d6d3c6');
    for (let z = 0.09; z < h - 0.03; z += 0.1) p.cylinder(cx, cy, z, z + 0.01, r * 1.01, '#8f938d', false);
    if (!behind) chute();
    p.dome(cx, cy, h, r * 1.04, dome);
  });
  shadows.push([cx - r * 0.8, cy - r * 0.8, r * 1.6, r * 1.6, h + r * 0.6]);
}

// A wheel standing in a vertical plane: across x when alongX (the plane y = cy), else across y.
function wheel(p: Painter, cx: number, cy: number, cz: number, r: number, alongX: boolean, tire: string, hub: string): void {
  const ring = (rr: number): number[] => {
    const pts: number[] = [];
    for (let k = 0; k < 12; k++) {
      const t = k / 12 * Math.PI * 2, u = Math.cos(t) * rr, z = cz + Math.sin(t) * rr;
      pts.push(alongX ? cx + u : cx, alongX ? cy : cy + u, z);
    }
    return pts;
  };
  p.poly(ring(r), p.col(tire));
  p.poly(ring(r * 0.52), p.col(hub));
}

// A small farm tractor parked at (x, y): lengthwise along x when alongX, its hood toward +x or +y
// when forward is true. A big pair of back wheels, a small front pair, a cab and an exhaust.
export function tractor(m: FarmModel, x: number, y: number, alongX: boolean, forward: boolean, shadows: ShadowBox[], body = '#4f9a3f'): void {
  const L = 0.32, W = 0.17, w = alongX ? L : W, d = alongX ? W : L;
  // Local u along the tractor from its back (0) to its hood (L), v across it (0 to W).
  const at = (u: number, v: number): [number, number] => {
    const uu = forward ? u : L - u;
    return alongX ? [x + uu, y + v] : [x + v, y + uu];
  };
  const boxUV = (u0: number, u1: number, v0: number, v1: number): [number, number, number, number] => {
    const [ax, ay] = at(u0, v0), [bx, by] = at(u1, v1);
    return [Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)];
  };
  m.add(x, y, 0, x + w, y + d, 0.22, (p) => {
    const items: Item[] = [];
    const add = (u: number, v: number, draw: () => void, bias = 0) => {
      const [px, py] = at(u, v);
      items.push({ key: depth(p, px, py) + bias, draw });
    };
    for (const v of [0.012, W - 0.012]) {
      const [rx, ry] = at(0.085, v), [fx, fy] = at(L - 0.055, v);
      add(0.085, v, () => wheel(p, rx, ry, 0.075, 0.075, alongX, '#2d2b29', '#e6be3c'));
      add(L - 0.055, v, () => wheel(p, fx, fy, 0.045, 0.045, alongX, '#2d2b29', '#e6be3c'));
    }
    add(L * 0.62, W / 2, () => {
      const [hx, hy, hw, hd] = boxUV(0.15, L - 0.01, 0.045, W - 0.045);
      p.box(hx, hy, 0.045, hw, hd, 0.075, body);
      const [gx, gy, gw, gd] = boxUV(L - 0.025, L - 0.01, 0.05, W - 0.05);
      p.box(gx, gy, 0.05, gw, gd, 0.06, '#3a3d40');
      const [ex, ey] = at(L - 0.07, W * 0.35);
      p.line(ex, ey, 0.12, ex, ey, 0.2, p.col('#3a3d40'), Math.max(1, p.B * 0.012));
    });
    add(0.09, W / 2, () => {
      const [cx, cy, cw, cd] = boxUV(0.03, 0.155, 0.035, W - 0.035);
      p.box(cx, cy, 0.05, cw, cd, 0.045, body);
      p.box(cx + 0.008, cy + 0.008, 0.095, cw - 0.016, cd - 0.016, 0.08, '#8fb4c6', { top: '#f1ede4' });
      p.box(cx - 0.006, cy - 0.006, 0.175, cw + 0.012, cd + 0.012, 0.014, '#f1ede4');
    }, 0.001);
    items.sort((a, b) => a.key - b.key);
    for (const it of items) it.draw();
  });
  shadows.push([x + 0.02, y + 0.02, w - 0.04, d - 0.04, 0.14]);
}

// A scarecrow on a post, arms out along x or y, in a straw hat, with a crow on one arm.
export function scarecrow(m: FarmModel, x: number, y: number, alongX: boolean): void {
  m.add(x - 0.08, y - 0.08, 0, x + 0.08, y + 0.08, 0.3, (p) => {
    const lw = Math.max(1, p.B * 0.012);
    const arm = (t: number): [number, number] => (alongX ? [x + t, y] : [x, y + t]);
    p.line(x, y, 0, x, y, 0.2, p.col('#6f5236'), lw);
    const [a0x, a0y] = arm(-0.075), [a1x, a1y] = arm(0.075);
    p.line(a0x, a0y, 0.165, a1x, a1y, 0.165, p.col('#c4473a'), lw * 2.4);
    p.box(x - 0.026, y - 0.016, 0.05, 0.052, 0.032, 0.05, '#41659a');
    p.box(x - 0.03, y - 0.019, 0.1, 0.06, 0.038, 0.075, '#c4473a', { top: '#a93b30' });
    for (const t of [-0.082, 0.082]) {
      const [hx, hy] = arm(t);
      p.blob(hx, hy, 0.16, 0.013, '#e5c96c');
    }
    p.blob(x, y, 0.205, 0.026, '#e4cb92');
    p.disc(x, y, 0.226, 0.046, p.col('#b8913f'));
    p.cylinder(x, y, 0.226, 0.252, 0.024, '#c9a24c');
    const [bx, by] = arm(0.062);
    p.blob(bx, by, 0.188, 0.014, '#26272b');
    p.blob(bx + (alongX ? 0.012 : 0), by + (alongX ? 0 : 0.012), 0.2, 0.009, '#26272b');
  });
}

// A prize pumpkin, far bigger than the rest of its patch.
export function giantPumpkin(m: FarmModel, x: number, y: number, r: number): void {
  m.add(x - r, y - r, 0, x + r, y + r, r * 1.6, (p) => {
    p.shadowDisc(x, y, r, r * 1.2);
    const g = p.g as CanvasRenderingContext2D, R = r * p.S, sx = p.X(x, y), base = p.Y(x, y, 0), cy = base - R * 0.68;
    const lobes: readonly (readonly [number, number, number])[] = [
      [-0.62, 0.55, 0.8], [0.62, 0.55, 0.66], [-0.3, 0.72, 0.95], [0.3, 0.72, 0.84], [0, 0.78, 1.0],
    ];
    for (const [dx, k, f] of lobes) {
      g.beginPath();
      g.ellipse(sx + dx * R * 0.62, cy, R * k, R * 0.7, 0, 0, Math.PI * 2);
      g.fillStyle = p.col('#e27c1f', f);
      g.fill();
    }
    g.beginPath();
    g.ellipse(sx - R * 0.28, cy - R * 0.3, R * 0.22, R * 0.16, -0.4, 0, Math.PI * 2);
    g.fillStyle = p.rgba('#ffd08a', p.night ? 0.12 : 0.45);
    g.fill();
    g.beginPath();
    g.moveTo(sx, cy - R * 0.62);
    g.quadraticCurveTo(sx + R * 0.05, cy - R * 0.95, sx + R * 0.22, cy - R * 1.0);
    g.strokeStyle = p.col('#5a6b2a');
    g.lineWidth = Math.max(1.5, R * 0.14);
    g.lineCap = 'round';
    g.stroke();
    g.lineCap = 'butt';
  });
}

// Sacks of seed stacked by a shed: a row standing and one lying across them.
export function seedSacks(m: FarmModel, x: number, y: number, count: number): void {
  const W = 0.07, D = 0.055, H = 0.085;
  const tie = (p: Painter, side: 'n' | 'e' | 's' | 'w', bx: number, by: number) => {
    const plane = side === 'n' ? by : side === 's' ? by + D : side === 'e' ? bx + W : bx;
    const lo = side === 'n' || side === 's' ? bx : by, hi = lo + (side === 'n' || side === 's' ? W : D);
    p.wall(side, plane, lo + 0.01, hi - 0.01, H * 0.45, H * 0.62, p.col('#b4483a', p.shadeOf(side)));
  };
  for (let k = 0; k < count; k++) {
    const bx = x + k * (W + 0.008), by = y + (k % 2) * 0.012;
    const face = (p: Painter, side: 'n' | 'e' | 's' | 'w') => tie(p, side, bx, by);
    m.box(bx, by, 0, W, D, H, '#ddcba3', { top: '#e9dbb8', faces: { n: face, e: face, s: face, w: face } });
    m.box(bx + W / 2 - 0.012, by + D / 2 - 0.01, H, 0.024, 0.02, 0.014, '#cdb98e');
  }
  if (count >= 3) m.box(x + 0.03, y + 0.004, H, W * 2, D, 0.05, '#d4c096', { top: '#e3d3ad' });
}

// A wheelbarrow of soil: a tray on one wheel, with handles back to two legs. Lengthwise along x
// when alongX, the wheel toward +x or +y.
export function wheelbarrow(m: FarmModel, x: number, y: number, alongX: boolean): void {
  const L = 0.2, W = 0.09, w = alongX ? L : W, d = alongX ? W : L;
  const at = (u: number, v: number): [number, number] => (alongX ? [x + u, y + v] : [x + v, y + u]);
  m.add(x, y, 0, x + w, y + d, 0.09, (p) => {
    const lw = Math.max(1, p.B * 0.01), c = p.col('#5b4a3a');
    const [wx, wy] = at(0.172, W / 2);
    wheel(p, wx, wy, 0.026, 0.026, alongX, '#2d2b29', '#9aa3aa');
    for (const v of [0.014, W - 0.014]) {
      const [hx, hy] = at(0, v), [ax, ay] = at(0.165, v), [lx, ly] = at(0.06, v);
      p.line(lx, ly, 0, lx, ly, 0.045, c, lw);
      p.line(hx, hy, 0.052, ax, ay, 0.036, c, lw);
    }
    const [tx, ty] = at(0.05, 0.006), tw = alongX ? 0.12 : W - 0.012, td = alongX ? W - 0.012 : 0.12;
    p.box(tx, ty, 0.04, tw, td, 0.035, '#4f86b5', { top: '#3e6d93' });
    p.flat(tx + 0.01, ty + 0.01, 0.077, tw - 0.02, td - 0.02, p.col('#6e4b2e'));
  });
}

// A heap of turned soil or manure.
export function soilHeap(m: FarmModel, cx: number, cy: number, r: number): void {
  m.add(cx - r, cy - r, 0, cx + r, cy + r, r * 0.9, (p) => p.dome(cx, cy, 0, r, '#7a5434'));
}
