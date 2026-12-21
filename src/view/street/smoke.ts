/* The drifting smoke over the homes a factory actually reaches: the playtest's parcels with the
   smaller billows of bdefad7 (scripts/factory-row/smoke.js). Each exposed roof gets a thin stream
   of parcels from the stack that rises, swings with the wind and settles over that roof, denser
   where the town's pollution map says the home gets more. Just after the truck tips a load of
   forms, the parcels leaving the stack for a moment (MUSTARD_SECONDS) are mustard: a brief puff,
   no bigger or thicker than the smoke, that thins as it spreads over the roofs. Then the furnace
   dies back to a wisp before the ordinary plume returns.

   Positions come only from the arguments: town time, seconds since the tip and since the smoke
   began. Nothing is random and nothing goes back to the town. */
import { lerp, smoothstep } from '../../core/util.js';

export const WIND = 0.86;   // tiles a second
// Seconds after the tip during which the parcels leaving the stack are mustard.
export const MUSTARD_SECONDS = 1.5;

// An exposed home's roof: where the smoke settles and how much of the town's pollution reaches it
// (scripts/factory-row/exposure.ts reads it from sim.maps.poll; poll is 0-1).
export interface PlumeRoof { readonly x: number; readonly y: number; readonly z: number; readonly poll: number; readonly distance: number }
// A working factory's plume: the stack's mouth in world coordinates (x, y, absolute z) and the
// roofs it reaches, nearest first. The playtest's Plume satisfies this.
export interface Plume { readonly x: number; readonly y: number; readonly z: number; readonly roofs: readonly PlumeRoof[] }

// A parcel of smoke: world position (absolute z), radius in tile widths, opacity before the time
// of day, and whether it is the mustard cloud.
export interface Puff { x: number; y: number; z: number; radius: number; alpha: number; mustard: boolean }

// Writes the plume's parcels at `time` into out from index `start` (reusing its objects) and
// returns the new end. sinceTip: seconds since the truck tipped its load (negative for none);
// age: seconds since smoke began reaching these homes (parcels still on their way are left out).
export function samplePlume(plume: Plume, time: number, sinceTip: number, age: number, out: Puff[], start = 0): number {
  const count = plume.roofs.length, thin = 1 / Math.sqrt(count || 1);
  let k = start;
  for (let i = 0; i < count; i++) {
    const roof = plume.roofs[i], dx = roof.x - plume.x, dy = roof.y - plume.y;
    const distance = roof.distance;
    if (!(distance > 1e-6)) continue;
    const duration = distance / WIND;
    const n = Math.max(7, Math.ceil((distance + 1) * 6 * thin));
    for (let j = 0; j < n; j++) {
      const u = (time / duration + (j + 0.618 * i) / n) % 1;
      const travel = u * duration;
      if (travel > age) continue;
      const born = time - travel, wave = 1.7 * born + 13.7 * i;
      const side = (0.13 * Math.sin(wave) + 0.1 * Math.sin(time * 0.88 + 5 * u)) * Math.sin(Math.PI * u);
      const emission = sinceTip - travel;
      const mustard = sinceTip >= 0 && emission >= 0 && emission < MUSTARD_SECONDS;
      const density = (0.54 + 0.46 * roof.poll) * (1 - smoothstep(0.84, 1, u)) * thin;
      const lull = sinceTip >= 0 ? smoothstep(MUSTARD_SECONDS, MUSTARD_SECONDS + 2.5, emission) * (1 - smoothstep(22, 27, emission)) : 0;
      const puff = out[k] ??= { x: 0, y: 0, z: 0, radius: 0, alpha: 0, mustard: false };
      puff.x = plume.x + u * dx - dy / distance * side;
      puff.y = plume.y + u * dy + dx / distance * side;
      puff.z = lerp(plume.z, roof.z + 0.23, smoothstep(0.08, 0.99, u)) + Math.sin(u * Math.PI) * (0.52 + 0.18 * Math.sin(wave + 1.8 * u));
      puff.radius = (0.115 + 0.35 * Math.sqrt(u)) * (1 + 0.19 * Math.cos(wave));
      puff.alpha = Math.min(1, (mustard ? 0.85 * (1 - 0.6 * smoothstep(0.25, 0.9, u)) : 0.91 - 0.63 * lull) * density);
      puff.mustard = mustard;
      k++;
    }
  }
  return k;
}

// The renderers draw a sprite's day picture at its alpha and then, from dusk, its night picture at
// alpha x night over it (CanvasBackend.begin and darkAlpha in frame.ts; webgl-sprites.ts composes
// the same way). A billow shows one picture in both passes, so this is the alpha that keeps its
// total opacity at `alpha` through dusk, with the same 0.001 and 0.999 cutoffs.
export function duskAlpha(alpha: number, night: number): number {
  if (night <= 0.001) return alpha;
  if (night >= 0.999) return Math.min(1, alpha / Math.min(1, night));
  const b = 1 + night;
  return (b - Math.sqrt(b * b - 4 * night * alpha)) / (2 * night);
}
