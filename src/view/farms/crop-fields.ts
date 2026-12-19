/* Crop fields for the crop farm: the ground (verge, yard and track) and fields painted in strips
   of one crop each, with rows along the strip. Flat crops (plowed and sown soil, young wheat) are
   painted with the ground; standing crops are parts of their own, so that buildings and the
   tractor sort against them, and they take the shadows of what stands near them. */
import { convexHull, hash01 } from '../../core/util.js';
import type { ShadowBox } from './farm-parts.ts';
import type { FarmModel, Painter } from './model.ts';

// The view-space shadow offset per unit of height in sprites.js (not exported there).
const SHADOW_DX = 0.3, SHADOW_DY = -0.45;

export type Crop = 'plowed' | 'sown' | 'wheat-young' | 'corn-young' | 'cabbage' | 'wheat' | 'corn' | 'pumpkin';
// A strip of one crop: x, y, w, d on the plot, its rows running along `axis`.
export interface Strip { x: number; y: number; w: number; d: number; axis: 'x' | 'y'; crop: Crop }

const SPACING: Record<Crop, number> = {
  plowed: 0.1, sown: 0.1, 'wheat-young': 0.075, 'corn-young': 0.12, cabbage: 0.12, wheat: 0.09, corn: 0.12, pumpkin: 0.16,
};
const HEIGHT: Record<Crop, number> = {
  plowed: 0, sown: 0, 'wheat-young': 0, 'corn-young': 0.045, cabbage: 0.05, wheat: 0.06, corn: 0.21, pumpkin: 0.06,
};

// How tall a crop stands: 0 for crops painted with the ground.
export function cropHeight(crop: Crop): number { return HEIGHT[crop]; }

function ctx(p: Painter): CanvasRenderingContext2D { return p.g as CanvasRenderingContext2D; }

// Rows across a strip: how many, their spacing, and the length of each.
function rows(s: Strip): { n: number; sp: number; len: number } {
  const across = s.axis === 'y' ? s.w : s.d, n = Math.max(1, Math.round(across / SPACING[s.crop]));
  return { n, sp: across / n, len: s.axis === 'y' ? s.d : s.w };
}

// The rectangle [x, y, w, d] from u0 to u1 across a strip, along its whole length.
function bandRect(s: Strip, u0: number, u1: number, t0 = 0, t1 = -1): [number, number, number, number] {
  const len = s.axis === 'y' ? s.d : s.w, e = t1 < 0 ? len : t1;
  return s.axis === 'y' ? [s.x + u0, s.y + t0, u1 - u0, e - t0] : [s.x + t0, s.y + u0, e - t0, u1 - u0];
}

function pointOn(s: Strip, u: number, t: number): [number, number] {
  return s.axis === 'y' ? [s.x + u, s.y + t] : [s.x + t, s.y + u];
}

function band(p: Painter, s: Strip, u0: number, u1: number, z: number, fill: string): void {
  const [x, y, w, d] = bandRect(s, u0, u1);
  p.flat(x, y, z, w, d, fill);
}

// Shadows of the boxes on a level plane at height z, clipped to the rectangle x, y, w, d on it.
function shadowsOn(p: Painter, boxes: readonly ShadowBox[], x: number, y: number, w: number, d: number, z: number): void {
  if (p.night) return;
  const g = ctx(p);
  g.save();
  g.beginPath();
  g.moveTo(p.X(x, y), p.Y(x, y, z));
  g.lineTo(p.X(x + w, y), p.Y(x + w, y, z));
  g.lineTo(p.X(x + w, y + d), p.Y(x + w, y + d, z));
  g.lineTo(p.X(x, y + d), p.Y(x, y + d, z));
  g.closePath();
  g.clip();
  for (const [bx, by, bw, bd, h] of boxes) {
    if (h <= z) continue;
    const r = p.vrect(bx, by, bw, bd), sx = SHADOW_DX * (h - z), sy = SHADOW_DY * (h - z);
    const hull = convexHull([
      [r.a0, r.b0], [r.a1, r.b0], [r.a1, r.b1], [r.a0, r.b1],
      [r.a0 + sx, r.b0 + sy], [r.a1 + sx, r.b0 + sy], [r.a1 + sx, r.b1 + sy], [r.a0 + sx, r.b1 + sy],
    ]) as number[][];
    const pts: number[] = [];
    for (const [a, b] of hull) pts.push(a, b, z + 0.004);
    p.vpoly(pts, 'rgba(22,34,48,0.2)');
  }
  g.restore();
}

// ---- Flat crops -------------------------------------------------------------------------

const SOIL = '#9b6b43', RIDGE = '#b5825a', FURROW = '#78502f';

// Plowed furrows, freshly sown rows, or young wheat in rows of green.
function paintFlat(p: Painter, s: Strip): void {
  const { n, sp, len } = rows(s);
  if (s.crop === 'wheat-young') {
    p.flat(s.x, s.y, 0.004, s.w, s.d, p.col('#86663f'));
    for (let k = 0; k < n; k++) {
      band(p, s, k * sp + sp * 0.12, k * sp + sp * 0.88, 0.0045, p.col('#7dbb4a'));
      band(p, s, k * sp + sp * 0.24, k * sp + sp * 0.44, 0.005, p.col('#9ccf62'));
    }
    return;
  }
  const sown = s.crop === 'sown';
  p.flat(s.x, s.y, 0.004, s.w, s.d, p.col(sown ? '#7f5636' : SOIL));
  for (let k = 0; k < n; k++) {
    band(p, s, k * sp + sp * 0.08, k * sp + sp * 0.42, 0.0045, p.col(sown ? '#93653f' : RIDGE));
    band(p, s, k * sp + sp * 0.6, k * sp + sp * 0.92, 0.0045, p.col(FURROW));
    if (!sown) continue;
    // A seed line along each ridge, with sprouts where there are pixels for them.
    const u = k * sp + sp * 0.25;
    if (p.B < 56) {
      const [x0, y0] = pointOn(s, u, 0.02), [x1, y1] = pointOn(s, u, len - 0.02);
      p.line(x0, y0, 0.005, x1, y1, 0.005, p.rgba('#a7d468', 0.55), Math.max(0.6, p.B * 0.012));
      continue;
    }
    for (let t = 0.03; t < len - 0.02; t += 0.045) {
      const [x, y] = pointOn(s, u + (hash01(k, t * 100, 3) - 0.5) * sp * 0.1, t);
      p.disc(x, y, 0.006, 0.008 + hash01(k, t * 100, 5) * 0.004, p.col('#a5d466'));
    }
  }
}

// ---- Standing crops ---------------------------------------------------------------------

interface Item { key: number; draw(): void }

function depth(p: Painter, x: number, y: number): number { return p.A(x, y) + p.Bv(x, y); }

// A flattened round shape (a pumpkin or a cabbage head) in screen space.
function lump(p: Painter, x: number, y: number, z: number, r: number, squash: number, fill: string): void {
  const g = ctx(p), R = r * p.S;
  g.beginPath();
  g.ellipse(p.X(x, y), p.Y(x, y, z), R, R * squash, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}

// Ripe wheat: a standing slab of gold with darker rows and, close up, ears and stalks.
function paintWheat(p: Painter, s: Strip, h: number): void {
  const { n, sp, len } = rows(s);
  p.box(s.x, s.y, 0, s.w, s.d, h, '#c99f3f', { top: '#e2bb50' });
  for (let k = 0; k < n; k++) {
    band(p, s, k * sp + sp * 0.68, k * sp + sp * 0.94, h + 0.001, p.col('#c99c3e'));
    band(p, s, k * sp + sp * 0.14, k * sp + sp * 0.36, h + 0.001, p.col('#f0d27a'));
  }
  if (p.B < 64) return;
  for (let k = 0; k < n; k++) {
    for (let t = 0.02; t < len - 0.01; t += 0.04) {
      const [x, y] = pointOn(s, k * sp + sp * (0.3 + hash01(k, t * 100, 7) * 0.4), t);
      p.disc(x, y, h + 0.002, 0.007, p.col('#b8892f'));
    }
  }
  const w = Math.max(0.6, p.B * 0.004), c = p.rgba('#7d5c1f', 0.45);
  for (const side of ['n', 'e', 's', 'w'] as const) {
    if (!p.visible(side)) continue;
    const alongX = side === 'n' || side === 's', plane = side === 'n' ? s.y : side === 's' ? s.y + s.d : side === 'e' ? s.x + s.w : s.x;
    const lo = alongX ? s.x : s.y, hi = lo + (alongX ? s.w : s.d);
    for (let a = lo + 0.015; a < hi; a += 0.03) {
      const [x, y] = alongX ? [a, plane] : [plane, a];
      p.line(x, y, 0.004, x, y, h - 0.006, c, w);
    }
  }
}

// Rows of plants, painted back to front: corn stalks, young corn, cabbages or pumpkins.
function paintRows(p: Painter, s: Strip, h: number): void {
  const { n, sp, len } = rows(s), items: Item[] = [], crop = s.crop;
  p.flat(s.x, s.y, 0.004, s.w, s.d, p.col(crop === 'corn' ? '#7a6140' : '#8a6842'));
  const leaf = crop === 'corn' ? '#6f7a37' : crop === 'pumpkin' ? '#4f7d34' : crop === 'cabbage' ? '#4f8240' : '#5f9e3c';
  const cover = crop === 'corn' ? [0.15, 0.85] : crop === 'pumpkin' ? [0.08, 0.92] : [0.18, 0.82];
  for (let k = 0; k < n; k++) band(p, s, k * sp + sp * cover[0], k * sp + sp * cover[1], 0.0045, p.col(leaf));
  for (let k = 0; k < n; k++) {
    if (crop === 'corn') {
      const [x, y, w, d] = bandRect(s, k * sp + sp * 0.26, k * sp + sp * 0.74, 0.015, len - 0.015);
      items.push({
        key: depth(p, x + w / 2, y + d / 2),
        draw: () => {
          p.box(x, y, 0, w, d, h, '#a49a44', { top: '#c7b85c' });
          if (p.B >= 64) {
            const lw = Math.max(0.6, p.B * 0.005), c = p.rgba('#55611f', 0.55);
            for (let t = 0.03; t < len - 0.03; t += 0.05) {
              const [cx, cy] = pointOn(s, k * sp + sp * 0.5, t), [ex, ey] = pointOn(s, k * sp + sp * 0.5 + sp * 0.42 * (hash01(k, t * 100, 9) < 0.5 ? -1 : 1), t + 0.02);
              p.line(cx, cy, h * 0.55, ex, ey, h * 0.72, c, lw);
            }
          }
          for (let t = 0.035; t < len - 0.02; t += 0.06) {
            const [cx, cy] = pointOn(s, k * sp + sp * 0.5, t);
            p.disc(cx, cy, h + 0.012, 0.012, p.col('#f2e19a'));
          }
        },
      });
      continue;
    }
    const step = crop === 'pumpkin' ? 0.12 : crop === 'cabbage' ? 0.095 : 0.075;
    for (let j = 0; j * step + step / 2 < len; j++) {
      const jit = (q: number) => hash01(k * 31 + j, q, crop.length) - 0.5;
      const [x, y] = pointOn(s, k * sp + sp * (0.5 + jit(1) * 0.3), j * step + step * (0.5 + jit(2) * 0.4));
      if (crop === 'pumpkin') {
        const [lx, ly] = pointOn(s, k * sp + sp * (0.5 - jit(3) * 0.5), j * step + step * 0.1);
        items.push({ key: depth(p, lx, ly), draw: () => p.blob(lx, ly, 0.018, 0.026, '#5d9440') });
        if (jit(4) < 0.25) {
          const r = 0.034 + jit(5) * 0.012;
          items.push({
            key: depth(p, x, y) + 0.01,
            draw: () => {
              lump(p, x, y, r * 0.75, r, 0.72, p.col('#df7f26'));
              lump(p, x - r * 0.25, y - r * 0.25, r * 0.95, r * 0.5, 0.6, p.col('#f4a04a'));
              p.disc(x, y, r * 1.45, 0.006, p.col('#5b4a2a'));
            },
          });
        }
      } else if (crop === 'cabbage') {
        items.push({
          key: depth(p, x, y),
          draw: () => {
            p.blob(x, y, 0.026, 0.034, '#86bb93');
            if (p.B >= 64) p.blob(x - 0.006, y - 0.006, 0.036, 0.016, '#b7dcbc');
          },
        });
      } else {
        items.push({ key: depth(p, x, y), draw: () => p.blob(x, y, 0.024, 0.028, '#6fb648') });
      }
    }
  }
  items.sort((a, b) => a.key - b.key);
  for (const it of items) it.draw();
}

// A strip of a standing crop, as a part of its own.
export function standingCrop(m: FarmModel, s: Strip, shadows: readonly ShadowBox[]): void {
  const h = HEIGHT[s.crop];
  m.add(s.x, s.y, 0, s.x + s.w, s.y + s.d, h, (p) => {
    if (s.crop === 'wheat') paintWheat(p, s, h); else paintRows(p, s, h);
    shadowsOn(p, shadows, s.x, s.y, s.w, s.d, s.crop === 'corn' ? h : h * 0.6);
  });
}

// ---- The ground ---------------------------------------------------------------------------

export interface GroundOpts {
  inset: number;
  verge: string;                                        // grass between and around the fields
  yard: readonly [number, number, number, number];       // packed earth round the buildings
  tracks: readonly (readonly [number, number, number, number, number])[];   // x0, y0, x1, y1, width
  flat: readonly Strip[];                                 // crops painted with the ground
  shadows: ShadowBox[];                                   // filled in as the model is built
}

// The plot's ground: the verge, the yard, the flat crops and the track, and the shadows of what
// stands on them, clipped to the plot. It goes under every other part.
export function cropGround(m: FarmModel, size: number, o: GroundOpts): void {
  const i = o.inset, w = size - 2 * i;
  m.add(i, i, -0.01, size - i, size - i, 0, (p) => {
    p.flat(i, i, 0.003, w, w, p.col(o.verge));
    const [yx, yy, yw, yd] = o.yard;
    p.flat(yx, yy, 0.0035, yw, yd, p.col('#cbb98f'));
    for (const s of o.flat) paintFlat(p, s);
    for (const [x0, y0, x1, y1, tw] of o.tracks) {
      const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
      const q = (t: number, z: number) => [x0 + nx * t, y0 + ny * t, z, x1 + nx * t, y1 + ny * t, z];
      const a = q(tw / 2, 0.005), b = q(-tw / 2, 0.005);
      p.poly([a[0], a[1], a[2], a[3], a[4], a[5], b[3], b[4], b[5], b[0], b[1], b[2]], p.col('#c4a878'));
      for (const t of [-tw * 0.25, tw * 0.25]) {
        const r = q(t, 0.0055);
        p.line(r[0], r[1], r[2], r[3], r[4], r[5], p.col('#a98c5e'), Math.max(0.6, p.B * 0.01));
      }
    }
    shadowsOn(p, o.shadows, i, i, w, w, 0);
  });
}
