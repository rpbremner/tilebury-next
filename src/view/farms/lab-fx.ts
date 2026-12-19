/* The Evil Research Lab's effects (3.3): "fog, flickering street lights, an odd hum and a glow at
   night". Everything here is a pure function of the game clock.
   - Ground fog rolls out of the vents low on the walls and seeps from under the loading door, out
     under the fence and over the road in front, in slow waves. The fog lies in banks that stay
     put while the waves pass through them, so that each bank knows exactly where the building
     stands in front of it in every view and hides there.
   - At night, when the lab is staffed, green light shows through the roof slits and the vents and
     pools in the fog close to the walls, and the red light on the antenna blinks.
   - Every SURGE_EVERY seconds the lab hums harder: the green swells, the street lights nearby
     sag and stutter, nearest first, and a thicker roll of fog follows. Between surges a street
     light now and then stutters on its own. No light ever strobes for long. */
import { clamp, hash01, hashInt, smoothstep } from '../../core/util.js';
import { clipBehind, softPuff } from './lab-parts.ts';
import { fogBanks, labLayout, occluders, ventAt, ventSpots } from './lab-layout.ts';
import { PROP_RANGE, fxSlot, propLook, type FxFrame, type FxItem, type Painter, type PropArt } from './model.ts';
import { ctx } from './outcome-parts.ts';

const T0 = PROP_RANGE.LAB;
// Prop types: fog banks for each size (variant: the bank; frame 1: never lit green), the glow of a
// vent (variant: size and vent), the green pool round the block and the glow over the roof slits
// (variant: the size), and the antenna's warning light.
export const LAB_PROP = { FOG: T0, VENT: T0 + 3, POOL: T0 + 4, ROOF: T0 + 5, BEACON: T0 + 6 } as const;
const FOG_CANVAS = 2;

export const SURGE_EVERY = 16, SURGE_AT = 4;   // seconds: the hum swells at 4, 20, 36 ...
const SPEED = 0.2;    // tiles a second the fog rolls out
const WAVE = 1.5;     // tiles between waves of fog
const BLINK = 1.5;    // seconds between flashes of the antenna's light

function frac(x: number): number { return x - Math.floor(x); }

// Seconds since the last surge began.
function surgeAge(t: number): number { return ((t - SURGE_AT) % SURGE_EVERY + SURGE_EVERY) % SURGE_EVERY; }
// How hard the lab is humming: swells in a quarter second, holds, then fades.
export function surge(t: number): number {
  const a = surgeAge(t);
  return smoothstep(0, 0.25, a) * (1 - smoothstep(0.9, 2.4, a));
}

// A wave of fog at s tiles along a lane: 0 between waves, 1 at a crest, moving outward.
function wave(t: number, s: number, phase: number): number {
  const c = 0.5 + 0.5 * Math.cos(2 * Math.PI * frac((t * SPEED - s + phase) / WAVE));
  return c * c;
}

// How thick a bank of fog is now: thick at the vents, thinning along its lane, in waves, with a
// heavier roll after each surge.
function bankAlpha(s: number, len: number, phase: number, seed: number, t: number): number {
  const fade = 1 - smoothstep(len - 0.7, len + 0.1, s);
  const base = 0.95 - 0.3 * s / Math.max(1, len);
  const u = surgeAge(t) * 0.42 - s, roll = u > 0 && u < 0.9 ? Math.sin(Math.PI * u / 0.9) : 0;
  const breathe = 0.92 + 0.08 * Math.sin(t * 0.41 + seed * 1.7);
  return clamp(base * fade * breathe * (0.36 + 0.64 * wave(t, s, phase) + 0.5 * roll), 0, 1);
}

// ---- Props ------------------------------------------------------------------------------------

// A bank of fog, centered on its canvas: four soft puffs on the ground, pale by day; at night,
// green where the lab's light reaches it (when staffed) and a dim blue-gray beyond. Whatever part
// of it the block, the annex, the tanks or the gatehouse stand in front of in this view is left out.
function paintFog(p: Painter, size: number, variant: number, frame: number): void {
  const b = fogBanks(size)[variant];
  if (!b) return;
  const c = FOG_CANVAS / 2, g = ctx(p);
  g.save();
  clipBehind(p, occluders(size), b.x - c, b.y - c, c, c);
  let rgb = '244,246,245', a = 0.78;
  if (p.night) {
    const k = frame === 0 && p.lights ? b.green : 0;
    rgb = `${Math.round(150 + (110 - 150) * k)},${Math.round(164 + (255 - 164) * k)},${Math.round(188 + (165 - 188) * k)}`;
    a = 0.42 + 0.26 * k;
  }
  const r = b.r;
  for (let q = 0; q < 4; q++) {
    const ang = hash01(variant, q, size * 7 + 3) * Math.PI * 2, off = q === 0 ? 0 : r * 0.5;
    const rr = q === 0 ? r : r * (0.55 + hash01(variant, q, 19) * 0.2);
    fogPuff(p, c + Math.cos(ang) * off, c + Math.sin(ang) * off, 0.012 + q * 0.014, rr, rgb, q === 0 ? a : a * 0.85);
  }
  g.restore();
}

// A puff of fog: fuller than a glow, with a soft edge.
function fogPuff(p: Painter, x: number, y: number, z: number, r: number, rgb: string, a: number): void {
  const g = ctx(p), R = r * p.S;
  if (R < 0.5) return;
  g.save();
  g.translate(p.X(x, y), p.Y(x, y, z));
  g.scale(1, 0.52);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
  grad.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`);
  grad.addColorStop(0.45, `rgba(${rgb},${(a * 0.78).toFixed(3)})`);
  grad.addColorStop(0.8, `rgba(${rgb},${(a * 0.28).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// The glow of a vent at night: light through the slats and a spill on the ground in front, drawn
// only when its wall faces the camera.
function paintVent(p: Painter, variant: number): void {
  if (!(p.night && p.lights)) return;
  const L = labLayout(2 + (variant >> 4)), v = L.vents[variant & 15];
  if (!v || !p.visible(v.side)) return;
  const [, , nx, ny] = ventAt(L, v);
  softPuff(p, 0.5 + nx * 0.14, 0.5 + ny * 0.14, 0.006, 0.26, '90,255,140', 0.42);
  softPuff(p, 0.5 + nx * 0.01, 0.5 + ny * 0.01, 0.13, 0.13, '150,255,185', 0.6, 0.85);
}

// The green pool on the ground round the block at night, kept off the buildings themselves.
function paintPool(p: Painter, size: number): void {
  if (!(p.night && p.lights)) return;
  const L = labLayout(size), B = L.block, o = (p.size - size) / 2, g = ctx(p);
  g.save();
  clipBehind(p, occluders(size), -o, -o, 0, 0, true);
  const cx = B.x + B.w / 2 + o, cy = B.y + B.d / 2 + o, r = Math.max(B.w, B.d) / 2 + 0.85;
  softPuff(p, cx, cy, 0.004, r, '70,255,130', 0.38);
  g.restore();
}

// Green light from the roof slits, standing over them, at the roof's height.
function paintRoof(p: Painter, size: number): void {
  if (!(p.night && p.lights)) return;
  const L = labLayout(size), o = (p.size - size) / 2;
  for (const [x, y, w, d] of L.slits) {
    const n = Math.max(2, Math.round(w / 0.22));
    for (let k = 0; k < n; k++) softPuff(p, x + o + w * (k + 0.5) / n, y + o + d / 2, 0.03, 0.2, '120,255,170', 0.34, 0.6);
  }
  const B = L.block;
  softPuff(p, B.x + o + B.w / 2, B.y + o + B.d / 2, 0.12, Math.max(B.w, B.d) * 0.55, '90,255,150', 0.12, 0.7);
  softPuff(p, B.x + o + B.w / 2, B.y + o + B.d / 2, 0.3, Math.min(0.42, Math.max(B.w, B.d) * 0.3), '110,255,170', 0.1, 1.4);
}

// The antenna's warning light: a small red lamp by day, with a halo at night.
function paintBeacon(p: Painter): void {
  if (p.night && !p.lights) return;
  softPuff(p, 0.5, 0.5, 0, p.night ? 0.2 : 0.07, '255,70,50', p.night ? 0.55 : 0.45, 1);
  p.disc(0.5, 0.5, 0, p.night ? 0.03 : 0.024, p.lit('#ff4a38'));
}

export const LAB_PROPS: readonly PropArt[] = [
  ...[2, 3, 4].map((size): PropArt => ({ type: LAB_PROP.FOG + size - 2, size: FOG_CANVAS, height: 0.15, paint: (p, v, f) => paintFog(p, size, v, f) })),
  { type: LAB_PROP.VENT, size: 1, height: 0.35, paint: (p, v) => paintVent(p, v) },
  { type: LAB_PROP.POOL, size: 6, height: 0.1, paint: (p, v) => paintPool(p, v) },
  { type: LAB_PROP.ROOF, size: 4, height: 0.9, paint: (p, v) => paintRoof(p, v) },
  { type: LAB_PROP.BEACON, size: 1, height: 0.25, paint: (p) => paintBeacon(p) },
];

// ---- What's drawn each frame ---------------------------------------------------------------------

function put(out: FxItem[], k: number, x: number, y: number, z: number, alpha: number, look: number): void {
  const it = fxSlot(out, k);
  it.kind = 'prop'; it.x = x; it.y = y; it.z = z; it.alpha = alpha; it.scaleY = 1; it.look = look;
}

export function labFx(f: FxFrame, out: FxItem[]): number {
  const size = f.size, L = labLayout(size), B = L.block, lit = f.night > 0.02 && f.lights, hum = surge(f.t);
  let k = 0;
  if (lit) put(out, k++, size / 2, size / 2, 0, clamp(0.55 + 0.08 * Math.sin(f.t * 0.7) + 0.45 * hum, 0, 1), propLook(LAB_PROP.POOL, size, size + 2, 0, 0));
  const banks = fogBanks(size), fog = LAB_PROP.FOG + size - 2, frame = f.lights ? 0 : 1;
  for (let i = 0; i < banks.length; i++) {
    const b = banks[i], a = bankAlpha(b.s, b.len, b.phase, b.seed, f.t);
    if (a < 0.03) continue;
    put(out, k++, b.x, b.y, 0, a, propLook(fog, i, FOG_CANVAS, frame, 0));
  }
  if (lit) {
    const vents = ventSpots(size);
    for (let j = 0; j < vents.length; j++) {
      const v = vents[j];
      put(out, k++, v.x, v.y, 0, clamp(0.38 + 0.3 * wave(f.t, 0, v.phase) + 0.45 * hum, 0, 1), propLook(LAB_PROP.VENT, (size - 2) * 16 + j, 1, 0, 0));
    }
    put(out, k++, size / 2, size / 2, B.h + 0.01, clamp(0.48 + 0.1 * Math.sin(f.t * 1.1) + 0.52 * hum, 0, 1), propLook(LAB_PROP.ROOF, size, size, 0, 0));
  }
  if (frac(f.t / BLINK) < 0.16 && (lit || f.night < 0.5)) {
    const A = L.antenna;
    put(out, k++, A[0], A[1], B.h + A[2] + 0.03, 1, propLook(LAB_PROP.BEACON, 0, 1, 0, 0));
  }
  return k;
}

// ---- The town's street lights ------------------------------------------------------------------

const SLOT = 3;   // seconds: each light may stutter once in a slot

// The street lights near the lab: they sag and stutter when it hums, nearest first, and now and
// then one stutters on its own. dx, dy: tiles from the lab's middle.
export function labStreetLights(t: number, dx: number, dy: number): number {
  const d = Math.hypot(dx, dy);
  if (d > 7.5) return 1;
  const near = 1 - smoothstep(3, 7.5, d), id = hashInt(Math.round(dx * 2) + 97, Math.round(dy * 2) + 89, 5);
  let m = 1;
  const u = surgeAge(t) - d * 0.07;
  if (u >= 0 && u < 1.6) {
    if (u < 0.12) m = 0.25;
    else if (u < 0.7) m = (Math.floor(u * 13) + (id & 1)) % 3 === 0 ? 0.12 : 0.5;
    else m = 0.5 + 0.5 * smoothstep(0.7, 1.6, u);
  }
  const off = (id % 1009) / 1009 * SLOT, slot = Math.floor((t + off) / SLOT), into = t + off - slot * SLOT;
  if (hash01(slot, id & 0xffff, 13) < 0.16 * near + 0.02) {
    const v = into - (0.3 + hash01(slot, id & 0xffff, 17) * 1.8);
    if (v >= 0 && v < 0.45) {
      const step = Math.floor(v * 15);
      if (step % 3 !== 2) m = Math.min(m, step % 2 ? 0.1 : 0.4);
    }
  }
  return 1 - near * (1 - m);
}
