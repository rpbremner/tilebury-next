/* The Casino's animation: what is drawn over the building each frame (model.ts FxItem), a pure
   function of the time.
   - Searchlight beams sweep the night sky from the roof, criss-crossing (the spectacle at normal
     zoom); each beam is a prop painted at one of BEAM_STEPS angles, cross-faded between two.
   - The marquee bulbs chase out from the middle of the canopy and round the sign and the pylon,
     brighter at night and faint by day, and every so often flash all together.
   - The neon comes on piece by piece at dusk, stuttering as it catches; at night it blooms, now and
     then one piece goes out and flickers back on, and the neon sheep on the sign kicks its heels.
   - The fountain's water sparkles as it arcs.
   The overlays (bulbs, neon) are painted in the building's own coordinates on a canvas as big as
   its plot, anchored at its middle, and only on the sides that face the viewer: the renderer draws
   them over the whole building. */
import { hash01, hashInt } from '../../core/util.js';
import { PROP_RANGE, fxSlot, propLook, type FxFrame, type FxItem, type Painter, type PropArt } from './model.ts';
import { ctx } from './outcome-parts.ts';
import { FOUNTAIN_BASIN, fountainTop, tube } from './casino-parts.ts';
import { NEON, layout, paintBulbs, paintNeon, sheepRest, type Bulb } from './casino-layout.ts';

const BEAM = PROP_RANGE.CASINO, CHASE = BEAM + 1, GLOW = BEAM + 2, SPRAY = BEAM + 3;
const BEAM_STEPS = 29, BEAM_STEP = 3 * Math.PI / 180, BEAM_LEN = 2.8;
const OVERLAY_H = 2.5;
const MODE = { BLOOM: 0, OFF: 1, KICK: 2 } as const;
// A tube catching: off and on in 0.08 s slots, then on.
const STUTTER = [0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1];

// A searchlight beam from the anchor, at an angle from straight up on screen: a pale wedge fading
// with height, a brighter core and a glare at the lamp. Only at night.
function paintBeam(p: Painter, variant: number): void {
  if (!(p.night && p.lights)) return;
  const g = ctx(p), c = p.size / 2, bx = p.X(c, c), by = p.Y(c, c, 0);
  const a = (variant - (BEAM_STEPS - 1) / 2) * BEAM_STEP, dx = Math.sin(a), dy = -Math.cos(a), nx = -dy, ny = dx;
  const L = BEAM_LEN * p.B;
  const wedge = (len: number, w0: number, w1: number, stops: readonly (readonly [number, string])[]) => {
    const tx = bx + dx * len, ty = by + dy * len, grad = g.createLinearGradient(bx, by, tx, ty);
    for (const [at, col] of stops) grad.addColorStop(at, col);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(bx + nx * w0, by + ny * w0);
    g.lineTo(tx + nx * w1, ty + ny * w1);
    g.lineTo(tx - nx * w1, ty - ny * w1);
    g.lineTo(bx - nx * w0, by - ny * w0);
    g.closePath();
    g.fill();
  };
  wedge(L, 0.045 * p.B, 0.38 * p.B, [[0, 'rgba(228,238,255,0.5)'], [0.4, 'rgba(216,230,255,0.24)'], [1, 'rgba(205,222,255,0)']]);
  wedge(L * 0.78, 0.02 * p.B, 0.11 * p.B, [[0, 'rgba(248,251,255,0.68)'], [0.5, 'rgba(236,244,255,0.26)'], [1, 'rgba(230,240,255,0)']]);
  const glare = g.createRadialGradient(bx, by, 0, bx, by, 0.13 * p.B);
  glare.addColorStop(0, 'rgba(255,255,255,0.95)');
  glare.addColorStop(0.4, 'rgba(235,244,255,0.5)');
  glare.addColorStop(1, 'rgba(220,235,255,0)');
  g.fillStyle = glare;
  g.beginPath();
  g.arc(bx, by, 0.13 * p.B, 0, Math.PI * 2);
  g.fill();
}

// Whether the viewer sees a bulb: the canopy and the sign face the road, and the overlay is drawn
// over the whole building, so bulbs on its far side must not show through.
function seen(p: Painter, b: Bulb): boolean {
  if (b.part === 'pylon') return p.visible(b.side);
  return p.visible('s') && (b.side === 's' || p.visible(b.side));
}

// The fountain's water: drops running along its arcs, and a plume over the golden sheep.
function paintSpray(p: Painter, variant: number, frame: number): void {
  const F = layout(variant).fountain;
  if (!F || !p.visible('s')) return;
  const r = F[2], c = p.size / 2, zp = fountainTop(r), zb = FOUNTAIN_BASIN, g = ctx(p);
  const on = p.night && p.lights, drop = on ? 'rgba(200,250,255,0.95)' : p.rgba('#ffffff', 0.95), rad = Math.max(0.7, 0.008 * p.S);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.4, ca = Math.cos(a), sa = Math.sin(a), r0 = r * 0.42, r1 = r * 0.78;
    for (let j = 0; j < 3; j++) {
      const t = ((frame / 4 + j / 3 + i * 0.07) % 1), rr = r0 + (r1 - r0) * t;
      const x = c + ca * rr, y = c + sa * rr, z = zp - 0.03 + 0.07 * Math.sin(Math.PI * t * 0.9) - (zp - zb) * t * t;
      g.fillStyle = drop;
      g.beginPath();
      g.arc(p.X(x, y), p.Y(x, y, z), rad, 0, Math.PI * 2);
      g.fill();
    }
  }
  const top = zp + 0.14 + [0.06, 0.1, 0.08, 0.12][frame & 3];
  tube(p, [c, c, zp + 0.1, c, c, top], '#e8fbff', on ? 'lit' : 'day', Math.max(1, p.B * 0.012));
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + frame * 0.7, d = 0.03 + 0.02 * ((k + frame) % 3);
    const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, z = top - 0.03 - 0.025 * ((k + frame) & 3);
    g.fillStyle = drop;
    g.beginPath();
    g.arc(p.X(x, y), p.Y(x, y, z), rad, 0, Math.PI * 2);
    g.fill();
  }
}

export const CASINO_PROPS: readonly PropArt[] = [
  { type: BEAM, size: 4, height: 3.0, paint: (p, v) => paintBeam(p, v) },
  {
    // Hot bulbs over the building: variant 0 every fourth bulb from `frame` (the chase), 1 all.
    type: CHASE, size: 4, height: OVERLAY_H,
    paint(p, v, frame) { paintBulbs(p, p.size, 'bloom', (b) => seen(p, b), v === 0 ? frame : -1); },
  },
  {
    // Neon over the building at night: variant is piece * 4 + mode; frame the neon sheep's.
    type: GLOW, size: 4, height: OVERLAY_H,
    paint(p, v, frame) {
      if (!(p.night && p.lights)) return;
      const L = layout(p.size), id = v >> 2, mode = v & 3;
      if (mode === MODE.BLOOM) paintNeon(p, L, id, 'bloom', frame);
      else if (mode === MODE.OFF) paintNeon(p, L, id, 'off', frame);
      else {
        sheepRest(p, L, id, 'off', 0);
        sheepRest(p, L, id, 'lit', 1);
        sheepRest(p, L, id, 'bloom', 1);
      }
    },
  },
  { type: SPRAY, size: 1, height: 0.75, paint: (p, v, frame) => paintSpray(p, v, frame) },
];

// Whether neon piece `id` is lit this frame: at dusk each piece comes on in turn as night falls,
// stuttering as it catches; at night, every few seconds one piece goes out and stutters back on.
function neonOn(f: FxFrame, id: number, count: number): boolean {
  const n0 = 0.28 + id * 0.08;
  if (f.night < n0 - 0.04) return false;
  if (f.night < n0 + 0.04) return hash01(Math.floor(f.t * 11), id, 7) > 0.45;
  const cycle = Math.floor(f.t / 5.5), at = f.t - cycle * 5.5 - 2.5;
  if (hashInt(cycle, 3, 19) % count !== id || at < 0 || at >= STUTTER.length * 0.08) return true;
  return STUTTER[Math.floor(at / 0.08)] === 1;
}

function prop(out: FxItem[], k: number, x: number, y: number, z: number, alpha: number, look: number): void {
  const it = fxSlot(out, k);
  it.kind = 'prop'; it.x = x; it.y = y; it.z = z; it.alpha = alpha; it.scaleY = 1; it.look = look;
}

// How each searchlight swings: [lean, swing, period, phase], screen angles in radians.
const SWINGS: readonly (readonly [number, number, number, number])[] = [
  [-0.16, 0.5, 7.0, 0], [0.16, 0.5, 7.0, Math.PI], [-0.08, 0.48, 5.3, Math.PI / 2], [0.08, 0.48, 5.3, 3 * Math.PI / 2],
];

export function casinoFx(f: FxFrame, out: FxItem[]): number {
  if (!f.lights) return 0;
  const size = f.size, L = layout(size), c = size / 2;
  let k = 0;
  // The marquee: a chase out from the middle, and every 9 s a burst of flashing all together.
  const cyc = f.t % 9;
  if (cyc < 7.5) prop(out, k++, c, c, 0, 0.8 + 0.2 * f.night, propLook(CHASE, 0, size, Math.floor(f.t * 7) & 3, 0));
  else if (Math.floor(cyc * 7) % 2 === 0) prop(out, k++, c, c, 0, 0.8 + 0.2 * f.night, propLook(CHASE, 1, size, 0, 0));
  if (L.fountain) prop(out, k++, L.fountain[0], L.fountain[1], 0, 1, propLook(SPRAY, size, 1, Math.floor(f.t * 6) & 3, 0));
  if (f.night < 0.05) return k;

  // The neon: each piece blooms or is out; the sheep kicks its heels now and then.
  const count = L.pylon ? 4 : 3, kick = Math.floor(f.t * 2.5) % 4 === 1 ? 1 : 0;
  for (let id = 0; id < count; id++) {
    const on = neonOn(f, id, count);
    if (!on) { prop(out, k++, c, c, 0, 1, propLook(GLOW, id * 4 + MODE.OFF, size, 0, 0)); continue; }
    const pulse = 0.82 + 0.18 * Math.sin(f.t * 2.1 + id * 1.7);
    prop(out, k++, c, c, 0, pulse, propLook(GLOW, id * 4 + MODE.BLOOM, size, 0, 0));
    if (kick && (id === NEON.SIGN || id === NEON.PYLON)) prop(out, k++, c, c, 0, 1, propLook(GLOW, id * 4 + MODE.KICK, size, 0, 0));
  }

  // The searchlights, faded in as the night deepens.
  const beam = Math.min(1, Math.max(0, (f.night - 0.2) / 0.5)), z = L.hall.h + 0.13;
  for (let i = 0; beam > 0 && i < L.lights.length; i++) {
    const [x, y] = L.lights[i], [lean, swing, period, phase] = SWINGS[i % SWINGS.length];
    const a = lean + swing * Math.sin(f.t * 2 * Math.PI / period + phase);
    const v = Math.max(0, Math.min(BEAM_STEPS - 1.001, a / BEAM_STEP + (BEAM_STEPS - 1) / 2)), v0 = Math.floor(v), fr = v - v0;
    prop(out, k++, x, y, z, beam * (1 - fr), propLook(BEAM, v0, 4, 0, 0));
    if (fr > 0.02) prop(out, k++, x, y, z, beam * fr, propLook(BEAM, v0 + 1, 4, 0, 0));
  }
  return k;
}
