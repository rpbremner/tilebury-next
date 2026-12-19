/* Livestock: painters for a cow, a pig and a chicken anywhere in a model. As drawSheep in sheep.ts
   does, each animal is a few pieces sorted back to front by their depth in the view, over a soft
   shadow, in a few poses. Cows are flat-shaded boxes with patches, like the game's buildings;
   pigs and chickens are round blobs. */
import { FACE_LEFT, FACE_RIGHT, FACE_TOP } from '../sprites.js';
import type { Painter } from './model.ts';

// The view-space shadow offset per unit of height in sprites.js (not exported there).
const SHADOW_DX = 0.3, SHADOW_DY = -0.45;
const HOOF = '#2b2420';

interface Piece { key: number; draw(): void }

// An animal's own axes: u along its body (forward), v across it, from local (x, y) at angle.
interface Frame {
  wx(u: number, v: number): number;
  wy(u: number, v: number): number;
  depth(u: number, v: number): number;
}

function frame(p: Painter, x: number, y: number, angle: number, k: number): Frame {
  const fx = Math.cos(angle), fy = Math.sin(angle), sx = -fy, sy = fx;
  const wx = (u: number, v: number) => x + (fx * u + sx * v) * k;
  const wy = (u: number, v: number) => y + (fy * u + sy * v) * k;
  return { wx, wy, depth: (u, v) => { const X = wx(u, v), Y = wy(u, v); return p.A(X, Y) + p.Bv(X, Y); } };
}

// A soft shadow under the body, cast up and to the right of the screen like the buildings'.
function shadow(p: Painter, F: Frame, z0: number, ru: number, rv: number, h: number, k: number, u0 = 0): void {
  const ox = SHADOW_DX * h * 0.6 * k, oy = SHADOW_DY * h * 0.6 * k, ring: number[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 12 * Math.PI * 2, X = F.wx(u0 + Math.cos(t) * ru, Math.sin(t) * rv), Y = F.wy(u0 + Math.cos(t) * ru, Math.sin(t) * rv);
    ring.push(p.A(X, Y) + ox, p.Bv(X, Y) + oy, z0 + 0.002);
  }
  p.vpoly(ring, 'rgba(20,35,25,0.24)');
}

function limb(p: Painter, F: Frame, u: number, v: number, z1: number, z0: number, hex: string, width: number, hoof: number, sock?: string): void {
  const g = p.g as CanvasRenderingContext2D;
  g.lineCap = 'round';
  p.line(F.wx(u, v), F.wy(u, v), z1, F.wx(u, v), F.wy(u, v), z0 + hoof, p.col(hex), width);
  if (sock) p.line(F.wx(u, v), F.wy(u, v), z0 + hoof + (z1 - z0) * 0.4, F.wx(u, v), F.wy(u, v), z0 + hoof, p.col(sock), width);
  if (hoof > 0) p.line(F.wx(u, v), F.wy(u, v), z0 + hoof, F.wx(u, v), F.wy(u, v), z0, p.col(HOOF), width);
  g.lineCap = 'butt';
}

type Face = 'top' | '+u' | '-u' | '+v' | '-v';
// A patch on one face of a body box: face, the two coordinates on it (u, v on the top; u, z on
// the sides; v, z on the ends) and its radius.
type Patch = readonly [Face, number, number, number];

// A box along the body, flat-shaded as the game's buildings are, with patches clipped to its
// faces. Coordinates are in the animal's own axes; z is height above its feet.
function bodyBox(p: Painter, F: Frame, k: number, z0: number, u0: number, u1: number, v0: number, v1: number,
  zb: number, zt: number, hex: string, patches: readonly Patch[] = [], patchHex = '#26221f'): void {
  const g = p.g as CanvasRenderingContext2D;
  const pt = (face: Face, s: number, t: number): [number, number] => {
    let u: number, v: number, z: number;
    if (face === 'top') { u = s; v = t; z = zt; } else if (face === '+v' || face === '-v') { u = s; v = face === '+v' ? v1 : v0; z = t; } else { u = face === '+u' ? u1 : u0; v = s; z = t; }
    const X = F.wx(u, v), Y = F.wy(u, v);
    return [p.X(X, Y), p.Y(X, Y, z0 + z * k)];
  };
  const quad = (face: Face): [number, number][] => {
    if (face === 'top') return [pt(face, u0, v0), pt(face, u1, v0), pt(face, u1, v1), pt(face, u0, v1)];
    if (face === '+v' || face === '-v') return [pt(face, u0, zb), pt(face, u1, zb), pt(face, u1, zt), pt(face, u0, zt)];
    return [pt(face, v0, zb), pt(face, v1, zb), pt(face, v1, zt), pt(face, v0, zt)];
  };
  // Outward normal of each side in local x, y, turned into the view to find what faces the camera.
  const fx = (F.wx(1, 0) - F.wx(0, 0)) / k, fy = (F.wy(1, 0) - F.wy(0, 0)) / k;
  const normals: [Face, number, number][] = [['+u', fx, fy], ['-u', -fx, -fy], ['+v', -fy, fx], ['-v', fy, -fx]];
  const shades = new Map<Face, number>([['top', FACE_TOP]]);
  for (const [face, nx, ny] of normals) {
    const na = p.A(nx, ny) - p.A(0, 0), nb = p.Bv(nx, ny) - p.Bv(0, 0);
    if (na + nb <= 0.02) continue;
    const wa = Math.max(0, na), wb = Math.max(0, nb);
    shades.set(face, (wa * FACE_RIGHT + wb * FACE_LEFT) / (wa + wb));
  }
  for (const [face, shade] of shades) {
    const q = quad(face);
    const path = new Path2D();
    path.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < 4; i++) path.lineTo(q[i][0], q[i][1]);
    path.closePath();
    g.fillStyle = p.col(hex, shade);
    g.fill(path);
    const mine = patches.filter((pa) => pa[0] === face);
    if (!mine.length) continue;
    g.save();
    g.clip(path);
    g.fillStyle = p.col(patchHex, shade);
    for (const [, s, t, r] of mine) {
      g.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2, rr = r * (1 + 0.18 * Math.sin(a * 3 + s * 40));
        const [X, Y] = pt(face, s + Math.cos(a) * rr, t + Math.sin(a) * rr * (face === 'top' ? 0.9 : 0.75));
        if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
      }
      g.closePath();
      g.fill();
    }
    g.restore();
  }
}

// ---- Cows ------------------------------------------------------------------------------

export type CowBreed = 'holstein' | 'hereford';
export type CowPose = 'stand' | 'graze' | 'lie';
export interface CowStyle { breed: CowBreed; pose: CowPose; spots?: number; scale?: number }

const HOLSTEIN = { body: '#f3f1ea', patch: '#26221f', head: '#2b2623', muzzle: '#e8aaa2', leg: '#e9e6de' };
const HEREFORD = { body: '#a4512b', patch: '#f4efe4', head: '#f4efe4', muzzle: '#e9c3b3', leg: '#93462a' };

// Black patches of a Holstein, in two layouts mirrored by `spots`.
const SPOTS: readonly (readonly Patch[])[] = [
  [['top', -0.07, -0.025, 0.045], ['top', 0.05, 0.03, 0.032], ['+v', -0.06, 0.125, 0.04], ['-v', 0.04, 0.13, 0.038],
    ['-v', -0.095, 0.11, 0.03], ['+v', 0.07, 0.1, 0.028], ['-u', 0.02, 0.14, 0.03]],
  [['top', -0.02, 0.03, 0.05], ['top', 0.08, -0.03, 0.03], ['+v', 0.02, 0.12, 0.045], ['-v', -0.07, 0.125, 0.042],
    ['+v', -0.1, 0.14, 0.025], ['+u', -0.02, 0.13, 0.025]],
];
// A Hereford's white face goes with white patches over its red-brown hide, here in the same
// layouts as a Holstein's.
const HEREFORD_MARKS: readonly Patch[] = [['+u', 0, 0.12, 0.04]];

// A cow standing at local (x, y), its feet at height z0, facing angle (radians, local axes).
export function drawCow(p: Painter, x: number, y: number, z0: number, angle: number, style: CowStyle): void {
  const k = style.scale || 1, F = frame(p, x, y, angle, k), pose = style.pose;
  const C = style.breed === 'hereford' ? HEREFORD : HOLSTEIN, lie = pose === 'lie';
  const zb = lie ? 0.005 : 0.07, zt = lie ? 0.095 : 0.17, hw = lie ? 0.06 : 0.055;
  const close = p.B * k >= 70, ears = p.B * k >= 50;
  const flip = (style.spots || 0) & 2;
  const layoutSpots = SPOTS[(style.spots || 0) & 1].map(([f, s, t, r]): Patch => (flip ? [f === '+v' ? '-v' : f === '-v' ? '+v' : f, s, f === 'top' ? -t : t, r] : [f, s, t, r]));
  const spots: Patch[] = style.breed === 'hereford'
    ? [...HEREFORD_MARKS, ...layoutSpots.filter(([f]) => f !== 'top').map(([f, s, t, r]): Patch => [f, s, t, r * 0.8])] : layoutSpots;
  shadow(p, F, z0, 0.15, 0.075, lie ? 0.08 : 0.14, k);

  const pieces: Piece[] = [];
  if (!lie) {
    const width = Math.max(1, p.B * 0.027 * k);
    for (const [u, v] of [[0.085, -0.034], [0.085, 0.034], [-0.09, -0.034], [-0.09, 0.034]]) {
      pieces.push({ key: F.depth(u, v) - 0.4, draw: () => limb(p, F, u, v, z0 + (zb + 0.01) * k, z0, C.leg, width, 0.016 * k, style.breed === 'hereford' ? C.patch : undefined) });
    }
    if (style.breed === 'holstein') {
      pieces.push({ key: F.depth(-0.055, 0) - 0.39, draw: () => p.blob(F.wx(-0.055, 0), F.wy(-0.055, 0), z0 + 0.07 * k, 0.022 * k, '#efb2aa') });
    }
  } else if (close) {
    for (const v of [-hw, hw]) {
      pieces.push({ key: F.depth(0.1, v) - 0.4, draw: () => p.blob(F.wx(0.1, v * 1.05), F.wy(0.1, v * 1.05), z0 + 0.014 * k, 0.016 * k, C.leg) });
    }
  }
  // The body, with a narrower box along the top to round the back; the patches on top go on it.
  const sides = spots.filter((s) => s[0] !== 'top'), tops = spots.filter((s) => s[0] === 'top');
  pieces.push({
    key: F.depth(0, 0),
    draw: () => {
      bodyBox(p, F, k, z0, -0.125, 0.11, -hw + 0.012, hw - 0.012, zb - 0.012, zb, C.body, [], C.patch);
      bodyBox(p, F, k, z0, -0.135, 0.12, -hw, hw, zb, zt, C.body, sides, C.patch);
      bodyBox(p, F, k, z0, -0.125, 0.105, -hw + 0.016, hw - 0.016, zt, zt + 0.014, C.body, tops, C.patch);
    },
  });
  // Tail: down the rump to a tuft.
  pieces.push({
    key: F.depth(-0.14, 0) + 0.01,
    draw: () => {
      const tx = F.wx(-0.138, 0), ty = F.wy(-0.138, 0), bx = F.wx(-0.148, 0.01), by = F.wy(-0.148, 0.01);
      p.line(tx, ty, z0 + (zt - 0.008) * k, bx, by, z0 + (lie ? 0.02 : 0.07) * k, p.col(C.leg, 0.8), Math.max(1, p.B * 0.009 * k));
      if (close) p.blob(bx, by, z0 + (lie ? 0.02 : 0.07) * k, 0.01 * k, style.breed === 'hereford' ? C.patch : HOOF);
    },
  });
  // Head: up, down to the grass, or resting low while lying.
  const [h0, h1, hb, ht, mb, mt] = pose === 'graze' ? [0.13, 0.205, 0.012, 0.08, 0.01, 0.048]
    : lie ? [0.105, 0.18, 0.07, 0.14, 0.068, 0.106] : [0.11, 0.19, 0.126, 0.198, 0.122, 0.162];
  const m1 = h1 + 0.03, hv = 0.04;
  const ear = (v: number, earZ: number) => p.line(F.wx(h0 + 0.014, v * hv), F.wy(h0 + 0.014, v * hv), z0 + earZ * k,
    F.wx(h0 + 0.006, v * (hv + 0.036)), F.wy(h0 + 0.006, v * (hv + 0.036)), z0 + (earZ - 0.006) * k, p.col(C.head, 0.8), Math.max(1, p.B * 0.02 * k));
  pieces.push({
    key: F.depth((h0 + h1) / 2, 0) + 0.02,
    draw: () => {
      if (pose === 'graze') bodyBox(p, F, k, z0, 0.09, 0.15, -0.03, 0.03, 0.06, 0.15, C.body, [], C.patch);
      const earZ = ht - 0.014, hornZ = ht;
      if (ears) {
        for (const v of [-1, 1]) if (F.depth(h0, v * hv) < F.depth(h0, -v * hv)) ear(v, earZ);
      }
      bodyBox(p, F, k, z0, h0, h1, -hv, hv, hb, ht, C.head, style.breed === 'holstein' ? [['+u', 0, (hb + ht) / 2 + 0.01, 0.016]] : [], '#f3f1ea');
      bodyBox(p, F, k, z0, h1, m1, -0.028, 0.028, mb, mt, C.muzzle);
      if (ears) {
        for (const v of [-1, 1]) if (F.depth(h0, v * hv) >= F.depth(h0, -v * hv)) ear(v, earZ);
      }
      if (close && style.breed === 'hereford') {
        for (const v of [-1, 1]) {
          p.line(F.wx(h0 + 0.022, v * 0.026), F.wy(h0 + 0.022, v * 0.026), z0 + hornZ * k, F.wx(h0 + 0.034, v * 0.05), F.wy(h0 + 0.034, v * 0.05), z0 + (hornZ + 0.022) * k, p.col('#efe4c6'), Math.max(1, p.B * 0.011 * k));
        }
      }
    },
  });
  pieces.sort((a, b) => a.key - b.key);
  for (const piece of pieces) piece.draw();
}

// ---- Pigs -----------------------------------------------------------------------------

export type PigPose = 'stand' | 'root' | 'lie';
export interface PigStyle { pose: PigPose; muddy?: boolean; scale?: number }

const PINK = '#f2a9a7', SNOUT = '#e2837f', MUD = '#6f4c2f';

// A pig at local (x, y), its feet at height z0, facing angle: a round pink body, a snout, two
// ears and a curly tail; rooting with its snout down, or lying in the mud.
export function drawPig(p: Painter, x: number, y: number, z0: number, angle: number, style: PigStyle): void {
  const k = style.scale || 1, F = frame(p, x, y, angle, k), pose = style.pose, lie = pose === 'lie';
  const drop = lie ? 0.026 : 0, close = p.B * k >= 70, g = p.g as CanvasRenderingContext2D;
  shadow(p, F, z0, 0.1, 0.055, 0.09, k);
  const pieces: Piece[] = [];
  if (!lie) {
    const width = Math.max(1, p.B * 0.02 * k);
    for (const [u, v] of [[0.035, -0.022], [0.035, 0.022], [-0.04, -0.022], [-0.04, 0.022]]) {
      pieces.push({ key: F.depth(u, v) - 0.3, draw: () => limb(p, F, u, v, z0 + 0.04 * k, z0, '#e0918e', width, 0.008 * k) });
    }
  }
  for (const [u, r] of [[-0.042, 0.04], [-0.006, 0.045], [0.03, 0.041]]) {
    pieces.push({ key: F.depth(u, 0) + 0.03, draw: () => p.blob(F.wx(u, 0), F.wy(u, 0), z0 + (0.058 - drop) * k, r * k, PINK) });
  }
  if (style.muddy || lie) {
    for (const [u, v] of [[-0.035, 0.03], [0.01, -0.032], [-0.02, -0.03], [0.02, 0.03]]) {
      pieces.push({ key: F.depth(u, v) + 0.045, draw: () => p.blob(F.wx(u, v), F.wy(u, v), z0 + (0.036 - drop * 0.8) * k, 0.02 * k, MUD) });
    }
  }
  const [hu, hz, su, sz] = pose === 'root' ? [0.068, 0.04, 0.096, 0.024] : lie ? [0.07, 0.04, 0.098, 0.036] : [0.066, 0.064, 0.096, 0.058];
  pieces.push({
    key: F.depth(hu, 0) + 0.05,
    draw: () => {
      p.blob(F.wx(hu, 0), F.wy(hu, 0), z0 + hz * k, 0.032 * k, PINK);
      p.blob(F.wx(su, 0), F.wy(su, 0), z0 + sz * k, 0.015 * k, SNOUT);
      for (const v of [-1, 1]) {
        const e = (u: number, w: number, z: number): number[] => [F.wx(u, v * w), F.wy(u, v * w), z0 + z * k];
        p.poly([...e(hu - 0.012, 0.012, hz + 0.026), ...e(hu + 0.008, 0.032, hz + 0.03), ...e(hu + 0.018, 0.022, hz + 0.012)], p.col('#e48e8c'));
      }
      if (close) {
        for (const v of [-0.013, 0.013]) {
          if (F.depth(hu + 0.02, v) < F.depth(hu, 0)) continue;
          g.beginPath();
          g.arc(p.X(F.wx(hu + 0.022, v), F.wy(hu + 0.022, v)), p.Y(F.wx(hu + 0.022, v), F.wy(hu + 0.022, v), z0 + (hz + 0.01) * k), Math.max(0.6, p.B * 0.004 * k), 0, Math.PI * 2);
          g.fillStyle = p.col('#2a1e1c');
          g.fill();
        }
      }
    },
  });
  if (close) {
    pieces.push({
      key: F.depth(-0.08, 0) + 0.04,
      draw: () => {
        const X = F.wx(-0.084, 0), Y = F.wy(-0.084, 0);
        g.beginPath();
        g.arc(p.X(X, Y), p.Y(X, Y, z0 + (0.075 - drop) * k), Math.max(0.8, p.B * 0.007 * k), 0.3, Math.PI * 1.7);
        g.strokeStyle = p.col(SNOUT);
        g.lineWidth = Math.max(0.6, p.B * 0.004 * k);
        g.stroke();
      },
    });
  }
  pieces.sort((a, b) => a.key - b.key);
  for (const piece of pieces) piece.draw();
}

// ---- Chickens -------------------------------------------------------------------------

export type ChickenPose = 'stand' | 'peck' | 'sit';
export interface ChickenStyle { pose: ChickenPose; scale?: number; brown?: boolean }

// A chicken at local (x, y), its feet at height z0, facing angle: a small white bird with a red
// comb, pecking at the ground or settled down.
export function drawChicken(p: Painter, x: number, y: number, z0: number, angle: number, style: ChickenStyle): void {
  const k = style.scale || 1, F = frame(p, x, y, angle, k), pose = style.pose, sit = pose === 'sit';
  const drop = sit ? 0.014 : 0, close = p.B * k >= 60, white = style.brown ? '#b9692f' : '#f7f5ee';
  shadow(p, F, z0, 0.035, 0.022, 0.05, k);
  const pieces: Piece[] = [];
  if (!sit && close) {
    for (const v of [-0.009, 0.009]) {
      pieces.push({ key: F.depth(0, v) - 0.2, draw: () => limb(p, F, 0, v, z0 + 0.02 * k, z0, '#e0a234', Math.max(0.8, p.B * 0.007 * k), 0) });
    }
  }
  pieces.push({ key: F.depth(-0.028, 0), draw: () => p.blob(F.wx(-0.03, 0), F.wy(-0.03, 0), z0 + (0.05 - drop) * k, 0.015 * k, white) });
  pieces.push({ key: F.depth(0, 0) + 0.01, draw: () => p.blob(F.wx(0, 0), F.wy(0, 0), z0 + (0.034 - drop) * k, 0.027 * k, white) });
  const [hu, hz] = pose === 'peck' ? [0.034, 0.02] : [0.025, 0.06 - drop];
  pieces.push({
    key: F.depth(hu, 0) + 0.02,
    draw: () => {
      p.blob(F.wx(hu, 0), F.wy(hu, 0), z0 + hz * k, 0.015 * k, white);
      p.blob(F.wx(hu - 0.002, 0), F.wy(hu - 0.002, 0), z0 + (hz + 0.016) * k, 0.009 * k, '#d9302a');
      p.blob(F.wx(hu + 0.016, 0), F.wy(hu + 0.016, 0), z0 + (hz - 0.003) * k, 0.006 * k, '#e9a13a');
      if (close) p.blob(F.wx(hu + 0.01, 0), F.wy(hu + 0.01, 0), z0 + (hz - 0.014) * k, 0.005 * k, '#d9302a');
    },
  });
  pieces.sort((a, b) => a.key - b.key);
  for (const piece of pieces) piece.draw();
}
