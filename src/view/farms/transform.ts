/* The transformation (3.3): "The farm changes in place, across its whole plot, with a puff of dust
   and scattering sheep." A cloud of dust rises over the plot; the sheep bolt out of it in every
   direction and are gone in a couple of seconds; behind the dust, the farm's look changes to
   what it became, and the new building pops up the way any new building does in the game.

   Like the trip, the change is only a picture of something the town has already decided: plan it
   when the farm's record changes, never save it, and let it be skipped. Times are real seconds at
   normal speed. */
import { mulberry32, smoothstep } from '../../core/util.js';
import type { Footprint, SheepState } from './flock.ts';
import { FLOCK_SCALE } from './sheep.ts';

export const CHANGE = {
  SCATTER: 0.12,   // the sheep start to run
  SWAP: 0.35,      // the new building replaces the farm, inside the thickest dust
  END: 2.6,        // the last sheep is gone
} as const;

// Dust puffs for the change: as many as the game's particles.burst() should make over the plot.
export function changeDust(size: number): number { return 6 * size * size; }

interface Runner { x: number; y: number; dx: number; dy: number; speed: number; dist: number; start: number; phase: number }
export interface Change { readonly runners: readonly Runner[] }

// Tiles per gallop cycle (four frames) and the height of each bound, for the flock's sheep size.
const STRIDE = 0.4 * FLOCK_SCALE, BOUND = 0.035 * FLOCK_SCALE;

// The sheep that bolt from a farm of this footprint. seed fixes who runs where.
export function planChange(fp: Footprint, seed: number): Change {
  const rnd = mulberry32(seed), n = 3 * fp.size + 2, runners: Runner[] = [];
  const cx = fp.x + fp.size / 2, cy = fp.y + fp.size / 2;
  for (let i = 0; i < n; i++) {
    const x = fp.x + 0.35 + rnd() * (fp.size - 0.7), y = fp.y + 0.35 + rnd() * (fp.size - 0.7);
    // Away from the middle of the plot, keeping near one of the four ways a sprite can face.
    const out = Math.atan2(y - cy, x - cx) + (rnd() - 0.5) * 0.5;
    const axis = Math.round(out / (Math.PI / 2)) * (Math.PI / 2), a = axis + Math.max(-0.4, Math.min(0.4, out - axis));
    runners.push({
      x, y, dx: Math.cos(a), dy: Math.sin(a), speed: 2.2 + rnd() * 0.8,
      dist: 1.5 + rnd() * 1.1 + fp.size * 0.2, start: CHANGE.SCATTER + rnd() * 0.25, phase: rnd() * 4,
    });
  }
  return { runners };
}

// The bolting sheep at time t, written into out; returns how many are visible.
export function sampleChange(c: Change, t: number, out: SheepState[]): number {
  let k = 0;
  for (const r of c.runners) {
    if (t < r.start) continue;
    const s = Math.min((t - r.start) * r.speed, r.dist);
    if (s >= r.dist) continue;
    const st = out[k] || (out[k] = { x: 0, y: 0, z: 0, dir: 0, frame: 0, alpha: 1, carry: 0 });
    const frame = Math.floor((s / STRIDE + r.phase) * 4) & 3;
    st.x = r.x + r.dx * s;
    st.y = r.y + r.dy * s;
    st.dir = Math.abs(r.dx) > Math.abs(r.dy) ? (r.dx > 0 ? 1 : 3) : (r.dy > 0 ? 2 : 0);
    st.frame = frame;
    st.z = BOUND * Math.abs(Math.sin((s / STRIDE + r.phase) * Math.PI));
    st.alpha = smoothstep(0, 0.15, s) * (1 - smoothstep(r.dist - 0.6, r.dist, s));
    st.carry = 0;
    k++;
  }
  return k;
}
