/* The Space Center (3.3), a rare result of a sheep farm's trading that replaces the farm on its
   plot: "Launch pad with a gantry and small control blockhouse; pad floodlights at night, and a
   rocket climbing out on a column of smoke on launch." In each size, a concrete pad with a flame
   trench running east from the launch mount, a red-and-white lattice gantry with swing arms and a
   hammerhead crane west of it, a domed concrete blockhouse by the gate, spherical fuel tanks
   piped to the mount, floodlight masts and a chain-link fence with a boom barrier and a guard
   booth at the gate:
     2x2  a small rocket and gantry, one fuel tank, two floodlights
     3x3  a taller rocket and gantry, two tanks, three floodlights and a tracking dish
     4x4  a big rocket with two strap-on boosters, the tallest gantry, three tanks, four
          floodlights and a bigger dish
   Two looks: 0 "Rocket ready", a white rocket with a blue band on the mount, the swing arms out
   to it (close up, it carries a mission patch with a sheep on it); 1 "Pad empty", the arms swung
   back and the trench's mouth scorched. The gate faces the road on the south side (+y) at
   facing 0, with the crawler way from it to the mount.

   The launch (the event) runs LENGTH seconds: ignition, with fire out of the trench and smoke
   rolling over the pad; liftoff at LIFT, the rocket climbing slowly, then faster, on a column of
   smoke that drifts and thins; the pad empty while the smoke clears; and from ROLLOUT a crawler
   bringing the next rocket in through the gate, which settles on the mount as the look goes
   back to "Rocket ready". Between launches the rocket vents vapor in small puffs. At night,
   when staffed, the floodlights light the rocket and the pad with beams, the blockhouse and the
   gantry show lights, a red beacon blinks on the crane, and the launch lights up the area. */
import { hash01, smoothstep } from '../../core/util.js';
import type { ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, PROP_RANGE, fxSlot, paintParts, propLook, type FarmArt, type FxFrame, type FxItem, type Painter } from './model.ts';
import { ctx, ground } from './outcome-parts.ts';
import {
  BEACON_Z, YELLOW, blockhouse, chainFence, drawBeams, drawCrawler, drawPlume, drawRocket, floodMast, gantry, launchMount,
  sphereTank, trackingDish, type Gantry, type Rocket,
} from './space-parts.ts';

const ROCKET = PROP_RANGE.SPACE_CENTER, CRAWLER = ROCKET + 1, BEAMS = ROCKET + 2, BEACON = ROCKET + 3;
// The launch, in seconds from ignition.
const LIFT = 1.2, ROLLOUT = 14.5, LENGTH = 21;
const FENCE = 0.08;
const GRASS = '#a9bf72', APRON = '#d3cec4', PAD = '#bfbab0', ASPHALT = '#6b7179', TRENCH = '#383633';
// Which way the wind takes the smoke, in tiles per second at the ground (east and north).
const WX = 0.35, WY = -0.6;

interface Layout {
  rocket: Rocket & { cx: number; cy: number };
  mountW: number; mountH: number;
  pad: readonly [number, number, number, number];         // x0, y0, x1, y1
  trenchTo: number; trenchW: number;                        // the trench runs east from the mount
  gantry: Gantry;
  blockhouse: readonly [number, number, number];          // cx, cy, r
  tanks: readonly (readonly [number, number, number, number])[];   // cx, cy, r, leg height
  lamps: readonly (readonly [number, number, number])[];  // x, y, height
  dish?: readonly [number, number, number];               // cx, cy, r
  gateW: number;
}

const LAYOUTS: Readonly<Record<number, Layout>> = {
  2: {
    rocket: { cx: 1.0, cy: 0.86, r: 0.085, h: 1.1, boosters: false },
    mountW: 0.28, mountH: 0.09, pad: [0.42, 0.36, 1.6, 1.38], trenchTo: 1.86, trenchW: 0.15,
    gantry: { x: 0.58, y: 0.74, w: 0.24, h: 1.4, segs: 7, arms: [0.55, 0.95], armTo: 0.91, boomTo: 1.06, cy: 0.86 },
    blockhouse: [0.44, 1.6, 0.22], tanks: [[1.66, 0.34, 0.13, 0.1]],
    lamps: [[0.26, 0.3, 0.9], [1.78, 1.5, 0.9]], gateW: 0.4,
  },
  3: {
    rocket: { cx: 1.5, cy: 1.25, r: 0.12, h: 1.55, boosters: false },
    mountW: 0.38, mountH: 0.12, pad: [0.7, 0.55, 2.3, 1.95], trenchTo: 2.78, trenchW: 0.2,
    gantry: { x: 0.86, y: 1.08, w: 0.34, h: 1.95, segs: 9, arms: [0.75, 1.2, 1.5], armTo: 1.375, boomTo: 1.58, cy: 1.25 },
    blockhouse: [0.62, 2.36, 0.3], tanks: [[2.5, 0.42, 0.18, 0.13], [2.06, 0.32, 0.13, 0.11]],
    lamps: [[0.4, 0.42, 1.2], [2.62, 2.05, 1.2], [0.42, 1.85, 1.2]], dish: [2.42, 2.55, 0.2], gateW: 0.5,
  },
  4: {
    rocket: { cx: 2.0, cy: 1.62, r: 0.16, h: 2.05, boosters: true },
    mountW: 0.62, mountH: 0.16, pad: [0.95, 0.72, 3.1, 2.6], trenchTo: 3.72, trenchW: 0.28,
    gantry: { x: 1.2, y: 1.4, w: 0.44, h: 2.6, segs: 11, arms: [0.95, 1.55, 2.0], armTo: 1.835, boomTo: 2.1, cy: 1.62 },
    blockhouse: [0.78, 3.12, 0.38], tanks: [[3.42, 0.48, 0.22, 0.15], [2.88, 0.4, 0.17, 0.13], [3.5, 1.02, 0.14, 0.11]],
    lamps: [[0.55, 0.55, 1.55], [3.55, 2.72, 1.55], [0.55, 2.4, 1.55], [2.45, 0.42, 1.55]], dish: [3.3, 3.38, 0.3], gateW: 0.75,
  },
};

function layout(size: number): Layout { return LAYOUTS[size] || LAYOUTS[3]; }

// The size's index for prop variants (the layout props paint is layout(2 + index)).
function sizeIndex(size: number): number { return LAYOUTS[size] ? size - 2 : 1; }

// How far the exhaust reaches below the rocket in flight.
function plumeLength(R: Rocket): number { return R.h * 0.7; }

// Height climbed u seconds after liftoff: slowly at first, then faster and faster.
function climb(u: number): number { return u <= 0 ? 0 : 0.2 * u + 0.85 * u * u; }
function climbTime(h: number): number { return (-0.2 + Math.sqrt(0.04 + 3.4 * h)) / 1.7; }

function frac(v: number): number { return v - Math.floor(v); }

// ---- The building -----------------------------------------------------------------------------

function groundDetail(p: Painter, L: Layout, size: number, stage: number): void {
  const R = L.rocket, [x0, y0, x1, y1] = L.pad, sz = size / 3;
  for (let k = 0; k < size * 4; k++) {
    const x = 0.2 + hash01(k, 1, 77) * (size - 0.4), y = 0.2 + hash01(k, 2, 77) * (size - 0.4);
    p.disc(x, y, 0.0032, 0.06 + hash01(k, 3, 77) * 0.08, p.col(k % 3 ? '#9db367' : '#cdbf93'));
  }
  p.flat(x0 - 0.07, y0 - 0.07, 0.0035, x1 - x0 + 0.14, y1 - y0 + 0.14, p.col(APRON));
  p.flat(x0, y0, 0.004, x1 - x0, y1 - y0, p.col(PAD));
  if (p.B >= 36) {
    const lw = Math.max(0.5, p.B * 0.004), c = p.rgba('#8f8a80', 0.55);
    for (let x = x0 + 0.3; x < x1 - 0.05; x += 0.3) p.line(x, y0, 0.0042, x, y1, 0.0042, c, lw);
    for (let y = y0 + 0.3; y < y1 - 0.05; y += 0.3) p.line(x0, y, 0.0042, x1, y, 0.0042, c, lw);
  }
  const e = 0.045;
  p.strokePoly([x0 + e, y0 + e, 0.0045, x1 - e, y0 + e, 0.0045, x1 - e, y1 - e, 0.0045, x0 + e, y1 - e, 0.0045], p.col(YELLOW), Math.max(1, p.B * 0.012), true);
  // The crawler way from the gate, and a path to the blockhouse.
  const rw = L.mountW + 0.1, [bx, by, br] = L.blockhouse;
  p.flat(R.cx - rw / 2, y1, 0.0042, rw, size - 0.04 - y1, p.col(ASPHALT));
  for (const s of [-1, 1]) p.flat(R.cx + s * rw * 0.3 - 0.02, y1, 0.0045, 0.04, size - 0.04 - y1, p.col('#80868e'));
  p.flat(bx, by + br * 0.6 + br * 0.55, 0.0041, R.cx - rw / 2 - bx, 0.08, p.col('#c9c3b5'));
  // The flame trench: a concrete lip, the dark slot, its far wall, and the scorch at its mouth.
  const tw = L.trenchW, tx = L.trenchTo, cy = R.cy;
  p.flat(R.cx, cy - tw / 2 - 0.035, 0.0045, tx - R.cx, tw + 0.07, p.col('#a29d93'));
  p.flat(R.cx, cy - tw / 2, 0.005, tx - R.cx, tw, p.col(TRENCH));
  p.flat(R.cx, cy - tw / 2, 0.0055, tx - R.cx, tw * 0.3, p.col('#5e5a54'));
  for (let k = 0; k < 5; k++) {
    const r = (0.17 - k * 0.022) * sz * (stage ? 1.25 : 1);
    p.disc(tx + 0.05 + k * 0.06 * sz, cy + (hash01(k, 5, 7) - 0.5) * 0.12, 0.0058, r, `rgba(52,44,36,${stage ? 0.34 : 0.18})`);
  }
  // Fuel lines from the tanks to the mount.
  const lw = Math.max(1, p.B * 0.014), pipe = p.col('#9aa1a8'), yl = y0 + 0.1, xm = R.cx + L.mountW * 0.2;
  for (const [tx2, ty] of L.tanks) {
    p.strokePoly([tx2, ty, 0.012, tx2, yl, 0.012, xm, yl, 0.012, xm, cy - L.mountW / 2, 0.012], pipe, lw, false);
  }
  if (p.night && p.lights) {
    p.disc(R.cx, cy, 0.006, 0.9 * sz, 'rgba(255,244,214,0.12)');
    p.disc(R.cx, cy, 0.0062, 0.5 * sz, 'rgba(255,244,214,0.14)');
    for (const [lx, ly] of L.lamps) p.disc(lx + (R.cx - lx) * 0.3, ly + (cy - ly) * 0.3, 0.0061, 0.32 * sz, 'rgba(255,244,214,0.08)');
  }
}

function modelSpaceCenter(m: FarmModel, size: number, stage: number): void {
  const L = layout(size), R = L.rocket, shadows: ShadowBox[] = [], ready = stage === 0;
  ground(m, size, 0.04, GRASS, (p) => groundDetail(p, L, size, stage), shadows);
  chainFence(m, size, FENCE, L.gateW, shadows);
  launchMount(m, R.cx, R.cy, L.mountW, L.mountH, L.trenchW);
  gantry(m, L.gantry, ready, shadows);
  if (ready) {
    const yr = R.boosters ? R.r * 1.98 : R.r, z0 = L.mountH;
    m.add(R.cx - R.r, R.cy - yr, z0, R.cx + R.r, R.cy + yr, z0 + R.h, (p) => drawRocket(p, R.cx, R.cy, z0, R, p.night && p.lights));
    shadows.push([R.cx - R.r, R.cy - R.r, 2 * R.r, 2 * R.r, z0 + R.h]);
  }
  blockhouse(m, L.blockhouse[0], L.blockhouse[1], L.blockhouse[2], shadows);
  for (const [tx, ty, tr, legH] of L.tanks) sphereTank(m, tx, ty, tr, legH, shadows);
  for (const [lx, ly, lh] of L.lamps) floodMast(m, lx, ly, lh, R.cx, R.cy);
  if (L.dish) trackingDish(m, L.dish[0], L.dish[1], L.dish[2], shadows);
}

// Massing boxes [x, y, w, d, h] of a look: the fenced plot as a low box, and what stands on it.
function spaceCenterMassing(size: number, stage: number): number[][] {
  const L = layout(size), R = L.rocket, G = L.gantry, [bx, by, br] = L.blockhouse;
  const out: number[][] = [
    [FENCE, FENCE, size - 2 * FENCE, size - 2 * FENCE, 0.13],
    [G.x, G.y, G.w, G.w, G.h + 0.14],
    [R.cx - L.mountW / 2, R.cy - L.mountW / 2, L.mountW, L.mountW, L.mountH],
    [bx - br, by - br, 2 * br, 2 * br, 0.07 + br * 1.155],
  ];
  if (stage === 0) out.push([R.cx - R.r, R.cy - R.r, 2 * R.r, 2 * R.r, L.mountH + R.h]);
  for (const [tx, ty, tr, legH] of L.tanks) out.push([tx - tr, ty - tr, 2 * tr, 2 * tr, legH + tr * 2.31]);
  if (L.dish) out.push([L.dish[0] - L.dish[2] * 0.6, L.dish[1] - L.dish[2] * 0.6, L.dish[2] * 1.2, L.dish[2] * 1.2, 0.13 + L.dish[2] * 1.4]);
  return out;
}

// ---- Animation ---------------------------------------------------------------------------------

function put(out: FxItem[], k: number, kind: FxItem['kind'], x: number, y: number, z: number, alpha: number, radius: number): number {
  if (alpha <= 0.004) return k;
  const it = fxSlot(out, k);
  it.kind = kind; it.x = x; it.y = y; it.z = z; it.alpha = Math.min(1, alpha); it.radius = radius; it.scaleY = 1;
  return k + 1;
}

function prop(out: FxItem[], k: number, look: number, x: number, y: number, z: number, alpha: number): number {
  if (alpha <= 0.004) return k;
  const it = fxSlot(out, k);
  it.kind = 'prop'; it.x = x; it.y = y; it.z = z; it.alpha = Math.min(1, alpha); it.radius = 0; it.look = look; it.scaleY = 1;
  return k + 1;
}

// Floodlight beams and lamp halos at night, and the beacon blinking on the crane. Called every
// frame, so it allocates nothing.
function padLights(f: FxFrame, L: Layout, out: FxItem[], k: number): number {
  const R = L.rocket, G = L.gantry, sz = f.size / 3, night = f.lights ? f.night : 0;
  if (night > 0.05) {
    k = prop(out, k, propLook(BEAMS, sizeIndex(f.size), 4, 0, 0), f.size / 2, f.size / 2, 0, night);
    for (let i = 0; i < L.lamps.length; i++) {
      const lamp = L.lamps[i];
      k = put(out, k, 'glow', lamp[0], lamp[1], lamp[2] + 0.03, 0.75 * night, 0.22 * sz + 0.06);
    }
    k = put(out, k, 'glow', R.cx, R.cy, 0.01, 0.32 * night, 0.95 * sz);
  }
  if (frac(f.t / 1.4) < 0.32) {
    k = prop(out, k, propLook(BEACON, 0, 1, 0, 0), G.x + G.w / 2, G.y + G.w / 2, G.h + BEACON_Z, 0.55 + 0.45 * f.night);
  }
  return k;
}

// Between launches: cold vapor venting in small puffs from the rocket's side, away from the
// gantry, in gusts; and a thin wisp creeping off the mount.
function venting(f: FxFrame, L: Layout, out: FxItem[], k: number): number {
  const R = L.rocket, sz = f.size / 3, gust = 0.55 + 0.45 * Math.max(0, Math.sin(f.t * 0.8));
  const vx = R.cx + R.r * 1.05, vz = L.mountH + R.h * 0.62;
  for (let i = 0; i < 6; i++) {
    const ph = frac(f.t * 0.42 + i / 6), age = ph * 2.6;
    k = put(out, k, 'smoke', vx + age * 0.18 * sz, R.cy - age * 0.12 * sz, vz - age * 0.1,
      0.85 * gust * (1 - ph) * smoothstep(0, 0.06, ph), (0.06 + age * 0.075) * sz);
  }
  for (let i = 0; i < 3; i++) {
    const ph = frac(f.t * 0.3 + i / 3 + 0.17), age = ph * 3;
    k = put(out, k, 'smoke', R.cx + L.mountW * 0.5 + age * 0.2 * sz, R.cy + 0.05 - age * 0.05, L.mountH * 0.6 + age * 0.03,
      0.4 * (1 - ph) * smoothstep(0, 0.1, ph), (0.06 + age * 0.05) * sz);
  }
  return k;
}

// The launch at s seconds from ignition.
function launch(f: FxFrame, L: Layout, s: number, out: FxItem[], k: number): number {
  const R = L.rocket, sz = f.size / 3, cx = R.cx, cy = R.cy, base = L.mountH, pl = plumeLength(R);
  const u = s - LIFT, z = base + climb(u), fade = 1 - smoothstep(15, 19.5, s);
  // Smoke rolling out over the pad: most of it from the trench's mouth, the rest from the mount.
  for (let i = 0; i < 16; i++) {
    const st = 0.12 + 2.6 * hash01(i, 1, 21), age = s - st;
    if (age <= 0) continue;
    const life = 9 + 4 * hash01(i, 2, 21), trench = i % 3 !== 2;
    const a = trench ? (hash01(i, 3, 21) - 0.5) * 2.2 : hash01(i, 3, 21) * Math.PI * 2;
    const reach = (trench ? 1.25 : 0.85) * sz * (0.55 + 0.6 * hash01(i, 4, 21)), d = reach * (1 - Math.exp(-age / 1.1));
    const ox = trench ? L.trenchTo - 0.05 : cx, drift = age * 0.05;
    k = put(out, k, 'smoke', ox + Math.cos(a) * d + WX * drift, cy + Math.sin(a) * d + WY * drift, 0.06 + 0.035 * age * (1 + hash01(i, 5, 21)),
      0.9 * smoothstep(0, 0.35, age) * (1 - smoothstep(life * 0.45, life, age)) * fade,
      (0.2 + 0.36 * (1 - Math.exp(-age / 1.6))) * sz + 0.015 * age);
  }
  // The column the rocket leaves behind: each puff where the rocket was when it passed that
  // height, widening, drifting downwind (faster higher up) and thinning.
  for (let j = 0; j < 27 && u > 0; j++) {
    const H = 30 * Math.pow(j / 26, 1.5), age = s - LIFT - climbTime(H);
    if (age < 0) break;
    const life = 10 + 4 * hash01(j, 6, 21), w = 0.5 + H * 0.05, dH = 30 * 1.5 * Math.sqrt(j / 26) / 26;
    // A slow S-bend that grows as the column ages, so that it doesn't stand like a stack of balls.
    const bend = Math.sin(H * 0.32 + 1.3) * Math.min(age, 6) * 0.05 * (0.4 + H * 0.04);
    k = put(out, k, 'smoke', cx + WX * 0.12 * age * w + bend + (hash01(j, 7, 21) - 0.5) * 0.08 * age, cy + WY * 0.12 * age * w - bend * 0.6,
      base + H + 0.04 * age,
      0.85 * smoothstep(0, 0.2, age) * (1 - smoothstep(life * 0.5, life, age)) * fade,
      Math.max((0.1 + 0.022 * H) * sz, 0.5 * dH) + 0.07 * age * sz);
  }
  // Fire under the rocket on the pad, and out of the trench's mouth.
  if (s < LIFT + 1.6) {
    const env = smoothstep(0, 0.25, s) * (1 - smoothstep(LIFT + 0.5, LIFT + 1.6, s));
    for (let i = 0; i < 3; i++) {
      k = put(out, k, 'flame', cx + (i - 1) * R.r * 0.8, cy + (i - 1) * 0.02, base - 0.02, env * (0.75 + 0.25 * Math.sin(f.t * 37 + i * 2.1)),
        (0.11 + 0.08 * Math.min(1, s / LIFT)) * sz * 1.2);
    }
    const te = smoothstep(0.15, 0.4, s) * (1 - smoothstep(LIFT + 0.3, LIFT + 1.6, s));
    for (let i = 0; i < 2; i++) {
      k = put(out, k, 'flame', L.trenchTo - 0.08 + i * 0.12 * sz, cy + (i ? 0.05 : -0.05), 0.02, te * (0.8 + 0.2 * Math.sin(f.t * 29 + i)), (0.17 + 0.06 * i) * sz);
    }
  }
  // The rocket, on its own exhaust, until it dwindles into the sky far above the top of the
  // screen at the game's zooms.
  if (z < 60) {
    const look = propLook(ROCKET, sizeIndex(f.size) * 4 + (u > 0 ? 2 : 1), 1, Math.floor(f.t * 14) & 1, 0), a = 1 - smoothstep(38, 60, z);
    k = prop(out, k, look, cx, cy, z - pl, a);
    if (u > 0) {
      k = put(out, k, 'flame', cx, cy, z - pl * 0.45, 0.85 * a, 0.16 * sz * 1.2);
      k = put(out, k, 'flame', cx, cy, z - pl * 1.05, 0.55 * a, 0.2 * sz);
    }
  }
  // Light: the flash at ignition over the pad, the rocket's own glow as it climbs, and at night
  // the fire lighting the smoke.
  const lightK = 0.3 + 0.7 * f.night, flash = smoothstep(0, 0.2, s) * (1 - smoothstep(LIFT + 0.8, LIFT + 4.5, s));
  k = put(out, k, 'glow', cx + 0.2 * sz, cy, 0.05, 1.1 * flash * lightK, 1.8 * sz);
  if (u > 0 && z < 60) k = put(out, k, 'glow', cx, cy, z - pl * 0.3, 0.85 * lightK * (1 - smoothstep(38, 60, z)), 0.7 * sz);
  const lit = smoothstep(0.2, 0.8, s) * (1 - smoothstep(LIFT + 1.5, LIFT + 6, s)) * f.night;
  k = put(out, k, 'glow', L.trenchTo - 0.2, cy, 0.25, 0.7 * lit, 1.3 * sz);
  if (u > 0) k = put(out, k, 'glow', cx, cy, base + Math.min(z - base, 5) * 0.45, 0.55 * lit, 1.0 * sz);
  // The next rocket rolls in through the gate on its crawler and settles on the mount.
  if (s >= ROLLOUT) {
    const e = smoothstep(ROLLOUT, LENGTH - 0.4, s), y0 = f.size + 0.4, y = y0 + (cy - y0) * e;
    const a = smoothstep(ROLLOUT, ROLLOUT + 0.6, s), moving = e > 0.002 && e < 0.995 ? 1 : 0;
    k = prop(out, k, propLook(CRAWLER, sizeIndex(f.size), 1, 0, 0), cx, y, 0, a);
    for (let i = 0; i < 3; i++) {
      const ph = frac(f.t * 1.3 + i / 3);
      k = put(out, k, 'dust', cx + (i - 1) * L.mountW * 0.4, y + L.mountW * 0.5 + ph * 0.2, 0.02 + ph * 0.05, 0.4 * (1 - ph) * moving * a, (0.05 + ph * 0.08) * sz);
    }
  }
  return k;
}

export const SPACE_CENTER_ART: FarmArt = {
  art: ART.SPACE_CENTER, name: 'Space Center', looks: ['Rocket ready', 'Pad empty'],
  height: (size) => layout(size).gantry.h + 0.16,
  paint(p, _vc, size, stage) {
    const m = new FarmModel();
    modelSpaceCenter(m, size, stage);
    paintParts(p, m, size);
  },
  massing: spaceCenterMassing,
  props: [
    {
      // The rocket in flight: variant (size - 2) * 4 + exhaust (0 none, 1 lighting up, 2 full);
      // frame flickers the exhaust. Its base stands plumeLength above the prop's anchor.
      type: ROCKET, size: 1, height: 3.7,
      paint(p, variant, frame) {
        const R = layout(2 + (variant >> 2)).rocket, plume = variant & 3, pl = plumeLength(R);
        if (plume) drawPlume(p, 0.5, 0.5, pl, plume === 1 ? pl * 0.45 : pl, R.r * 1.5, frame);
        drawRocket(p, 0.5, 0.5, pl, R, p.night && p.lights);
      },
    },
    {
      // The crawler with the next rocket on it: variant size - 2.
      type: CRAWLER, size: 1, height: 2.4,
      paint(p, variant) {
        const L = layout(2 + variant);
        drawCrawler(p, 0.5, 0.5, L.mountW, L.mountH, L.rocket);
      },
    },
    {
      // The floodlights' beams at night over the whole plot, centered on it: variant size - 2.
      type: BEAMS, size: 4, height: 1.9,
      paint(p, variant) {
        const size = 2 + variant, L = layout(size), o = 2 - size / 2, R = L.rocket;
        drawBeams(p, L.lamps.map(([x, y, h]) => [x + o, y + o, h] as const), R.cx + o, R.cy + o, L.mountH, L.mountH + R.h);
      },
    },
    {
      // The beacon on the crane, lit.
      type: BEACON, size: 1, height: 0.3,
      paint(p) {
        const g = ctx(p), sx = p.X(0.5, 0.5), sy = p.Y(0.5, 0.5, 0), r = Math.max(2.5, p.B * 0.09);
        const grad = g.createRadialGradient(sx, sy, 0, sx, sy, r);
        grad.addColorStop(0, 'rgba(255,130,110,0.95)');
        grad.addColorStop(0.3, 'rgba(255,60,40,0.55)');
        grad.addColorStop(1, 'rgba(255,40,30,0)');
        g.fillStyle = grad;
        g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffe0d8';
        g.beginPath(); g.arc(sx, sy, Math.max(0.8, p.B * 0.014), 0, Math.PI * 2); g.fill();
      },
    },
  ],
  event: { label: 'Launch', every: 30, length: LENGTH },
  eventStage: (_size, since) => (since >= 0 && since < LENGTH ? 1 : 0),
  fx(f, out) {
    const L = layout(f.size);
    let k = padLights(f, L, out, 0);
    if (f.since >= 0 && f.since < LENGTH) k = launch(f, L, f.since, out, k);
    else k = venting(f, L, out, k);
    return k;
  },
};
