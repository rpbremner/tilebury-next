/* How a riot moves, for the street art: a crowd gathered and chanting in front of whatever it is
   angry at, or a column marching down a road. Rioters are ordinary residents with fists, torches,
   pitchforks, placards and the odd tomato; arms go up on the chant's beat, in rough unison, and
   feet stamp in time, so a crowd reads as a riot at the default zoom.

   Everything comes from the arguments: the site's stable seed (a tile index, never the town's
   random streams), town time and the layout. The crowd never touches the town. */
import { hash01, hashInt } from '../../core/util.js';
import type { ItemPool, StreetItem } from './items.ts';
import { ROLE, type Role } from './looks.ts';

export const CHANT = 1.5;          // beats a second
const SHOULDER = 0.27;             // tiles between neighbors in a packed crowd
const THROW_EVERY = 2.6, THROW_FLIGHT = 0.9;

export interface CrowdSpec {
  x: number; y: number;            // the crowd's middle, in world tiles
  facing: number;                  // world angle (atan2 of y south, x east) toward what it is angry at
  count: number;                   // people
  spread?: number;                 // radius in tiles (default: packed shoulder to shoulder)
  seed: number;                    // stable for the site, such as the tile index of its middle
  mood?: number;                   // 0-1, the share of the crowd chanting with arms up (default 1)
  target?: { x: number; y: number };   // where tomatoes land (default: 2.5 tiles ahead)
  fire?: boolean;                  // a burning trash can at the crowd's front corner
}

// Anything with the playtest's Path interface (scripts/factory-row/routes.ts): a length and a pose
// at a distance along it, optionally offset to the side.
export interface PathLike {
  readonly length: number;
  pose(distance: number, out: { x: number; y: number; heading: number }, returning?: boolean, offset?: number): void;
}

// Fists most, then placards, torches, pitchforks and a few throwers.
function roleOf(seed: number, i: number): Role {
  const r = hash01(seed, i, 0x52494f54);
  return r < 0.34 ? ROLE.FIST : r < 0.56 ? ROLE.SIGN : r < 0.74 ? ROLE.TORCH : r < 0.9 ? ROLE.FORK : ROLE.THROW;
}

function chantPose(time: number, seed: number, i: number, active: boolean): number {
  if (!active) return 1;
  const phase = 0.18 * hash01(seed, i, 0x50484153);
  return Math.floor((time * CHANT + phase) * 2) & 3;
}

function rioter(pool: ItemPool, x: number, y: number, heading: number, seed: number, i: number, time: number, mood: number): StreetItem {
  const item = pool.add('rioter', x, y);
  item.heading = heading;
  item.seed = hashInt(seed, i, 0x434f5354) & 7;
  item.role = roleOf(seed, i);
  const active = hash01(seed, i, 0x4d4f4f44) < mood;
  item.pose = chantPose(time, seed, i, active);
  item.alpha = 1;
  if (item.role === ROLE.THROW) {
    const t = (time + THROW_EVERY * hash01(seed, i, 0x54485257)) % THROW_EVERY;
    item.raise = !active ? 0 : t < 1.6 ? (t / 1.6) * (2 / 3) : t < 1.9 ? 1 : 0;
  }
  return item;
}

// A tomato in flight from a thrower toward the target, if one is in the air now.
function tomato(pool: ItemPool, from: StreetItem, tx: number, ty: number, seed: number, i: number, time: number): void {
  const clock = time + THROW_EVERY * hash01(seed, i, 0x54485257), t = clock % THROW_EVERY - 1.6;
  if (t < 0 || t > THROW_FLIGHT) return;
  const u = t / THROW_FLIGHT, jitter = 0.5 * (hash01(seed, i, Math.floor(clock / THROW_EVERY)) - 0.5);
  const x = from.x + (tx - from.x + jitter) * u, y = from.y + (ty - from.y - jitter) * u;
  // From the hand (0.62 up) over the heads, landing low on a wall or the pavement.
  const item = pool.add('tomato', x, y, 0.62 + (0.2 - 0.62) * u + 1.3 * u * (1 - u));
  item.angle = time * 9 + i;
  item.alpha = 1;
}

// A crowd gathered round (x, y), facing its target, shuffling and chanting. Adds its people (and
// its fire and tomatoes) to the pool; returns how many people it added.
export function millingCrowd(spec: CrowdSpec, time: number, pool: ItemPool): number {
  const { x, y, facing, count, seed } = spec, mood = spec.mood ?? 1;
  const spread = spec.spread ?? SHOULDER * Math.sqrt(count) * 0.62;
  const tx = spec.target?.x ?? x + Math.cos(facing) * 2.5, ty = spec.target?.y ?? y + Math.sin(facing) * 2.5;
  for (let i = 0; i < count; i++) {
    // An even, round crowd (a sunflower's spiral), squashed along the way it faces.
    const r = spread * Math.sqrt((i + 0.5) / count), a = i * 2.39996 + hash01(seed, 0, 7) * 6.283;
    const along = r * Math.cos(a) * 0.8, across = r * Math.sin(a);
    const shuffle = 0.05 * Math.sin(time * (0.7 + 0.3 * hash01(seed, i, 3)) + 6.283 * hash01(seed, i, 4));
    const px = x + Math.cos(facing) * along - Math.sin(facing) * across + shuffle;
    const py = y + Math.sin(facing) * along + Math.cos(facing) * across + 0.6 * shuffle;
    const look = hash01(seed, i, 5);
    // Most face the target; a few turn to the people beside them.
    const heading = look < 0.85 ? facing + 0.5 * (look - 0.5) : facing + (look < 0.93 ? 1.6 : -1.6);
    const person = rioter(pool, px, py, heading, seed, i, time, mood);
    if (person.role === ROLE.THROW) tomato(pool, person, tx, ty, seed, i, time);
  }
  if (spec.fire) {
    const fx = x + Math.cos(facing + 0.95) * (spread + 0.35), fy = y + Math.sin(facing + 0.95) * (spread + 0.35);
    const fire = pool.add('fire', fx, fy);
    fire.intensity = 0.65 + 0.35 * mood;
    fire.alpha = 1;
  }
  return count;
}

const SCRATCH = { x: 0, y: 0, heading: 0 };

// A column marching along a path, its front `head` tiles along it, `width` abreast. Adds the
// people still on the path; returns how many.
export function marchingCrowd(path: PathLike, head: number, spec: { count: number; seed: number; mood?: number; width?: number },
  time: number, pool: ItemPool, scratch = SCRATCH): number {
  const width = spec.width ?? 3, mood = spec.mood ?? 1;
  let added = 0;
  for (let i = 0; i < spec.count; i++) {
    const rank = Math.floor(i / width), file = i % width;
    const d = head - rank * 0.34 - 0.06 * hash01(spec.seed, i, 9);
    if (d < 0 || d > path.length) continue;
    path.pose(d, scratch, false, (file - (width - 1) / 2) * 0.22);
    rioter(pool, scratch.x, scratch.y, scratch.heading, spec.seed, i, time, mood);
    added++;
  }
  return added;
}
