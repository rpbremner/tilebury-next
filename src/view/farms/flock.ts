/* The flock's trip to trade (3.3): a few sheep leave the farm's gate in single file, trot along the
   right-hand side of the roads to the building they trade with, wait at its door while the lead
   sheep takes the item, and trot home with it on the lead sheep's back.

   The trip is only a picture. The plan keeps the trade itself in the town's saved receipt; a trip
   is planned from the receipt and the roads when it starts, never saved, and awards nothing. If
   the road is cut or the partner goes, the renderer can simply drop the trip. Times are real
   seconds at normal speed. */
import { clamp, rotX, rotY, smoothstep } from '../../core/util.js';
import { DIRS } from '../../core/world.js';
import { sheepFarmGate } from './sheep-farm.ts';
import { trotBob } from './sheep.ts';

// For the flock's sheep at 1.5 times life size (sheep.ts FLOCK_SCALE): the file keeps to the
// road's outer side, clear of the cars, and the sheep keep a body length apart.
export const LANE = 0.4;        // from a road's center line to the file of sheep, on their right
export const SPACING = 0.33;    // nose to nose in single file, in tiles
export const SPEED = 1.0;       // tiles a second
export const VISIT = 2.2;       // seconds at the partner's door
const BUNCH = 0.2;              // spacing while they wait at the door
const STRIDE = 0.54;            // tiles per trot cycle (four frames)
const EASE = 0.6;               // tiles over which the file moves from the gate or door to its lane

export interface Footprint { x: number; y: number; size: number }
export interface TripRequest {
  farm: Footprint & { facing: number };
  partner: Footprint;
  route: readonly (readonly [number, number])[];   // road tiles from the farm's gate to the partner
  count: number;
  item: number;
}

export interface Trip {
  readonly pts: Float64Array;   // x, y pairs along the whole trip, out and back
  readonly at: Float64Array;    // distance along the path at each point
  readonly arrive: number;      // distance to the partner's door
  readonly total: number;
  readonly count: number;
  readonly item: number;
  readonly door: readonly [number, number];
}

export interface SheepState { x: number; y: number; z: number; dir: number; frame: number; alpha: number; carry: number }

// World position of a point given in a building's local coordinates at facing 0.
export function turned(fp: Footprint & { facing: number }, lx: number, ly: number): [number, number] {
  return [fp.x + rotX(fp.facing, fp.size, lx, ly), fp.y + rotY(fp.facing, fp.size, lx, ly)];
}

// The facing that puts a sheep farm's gate (south at facing 0) toward a road on side d (0 north,
// 1 east, 2 south, 3 west).
export function facingToward(d: number): number { return (d + 2) & 3; }

// The facing for a farm building from the roads round it: its gate (or front) toward a road,
// preferring the sides the default view shows (south, east), then west and north. When no gate
// meets a road, the gate goes on the first of those sides with any road beside it (the flock walks
// along the fence to it), and with no road at all, facing 0. It changes only when the roads do.
export function roadFacing(fp: Footprint, isRoad: (x: number, y: number) => boolean): number {
  const road = ([x, y]: readonly [number, number]) => isRoad(x, y);
  for (const d of [2, 1, 3, 0]) if (gateTiles({ ...fp, facing: facingToward(d) }).some(road)) return facingToward(d);
  for (const d of [2, 1, 3, 0]) if (tilesBeside(fp, d).some(road)) return facingToward(d);
  return 0;
}

// The road tiles a farm's flock sets off from: those in front of its gate, or failing that, any
// beside the gate's side.
export function exitTiles(farm: Footprint & { facing: number }, isRoad: (x: number, y: number) => boolean): [number, number][] {
  const road = ([x, y]: readonly [number, number]) => isRoad(x, y), gate = gateTiles(farm).filter(road);
  return gate.length ? gate : tilesBeside(farm, (farm.facing + 2) & 3).filter(road);
}

// The road tiles in front of a sheep farm's gate: one, or both neighbors when the gate sits on
// the line between two tiles (farms of even size). Route from all of them and keep the shortest.
export function gateTiles(farm: Footprint & { facing: number }): [number, number][] {
  const g = sheepFarmGate(farm.size), [gx, gy] = turned(farm, g.gateX, g.gateY);
  const [dx, dy] = DIRS[(2 + farm.facing) & 3], px = gx + dx * 0.5, py = gy + dy * 0.5;
  const out: [number, number][] = [];
  for (const e of [-0.01, 0.01]) {
    const t: [number, number] = dx === 0 ? [Math.floor(px + e), Math.floor(py)] : [Math.floor(px), Math.floor(py + e)];
    if (!out.some(([x, y]) => x === t[0] && y === t[1])) out.push(t);
  }
  return out;
}

// Shortest route along road tiles from any start tile to any goal tile, as [x, y] tiles.
export function findRoute(n: number, isRoad: (x: number, y: number) => boolean,
  starts: readonly (readonly [number, number])[], goals: readonly (readonly [number, number])[]): [number, number][] | null {
  const prev = new Int32Array(n * n).fill(-2), goal = new Uint8Array(n * n), queue: number[] = [];
  for (const [x, y] of goals) if (isRoad(x, y)) goal[y * n + x] = 1;
  for (const [x, y] of starts) if (isRoad(x, y) && prev[y * n + x] === -2) { prev[y * n + x] = -1; queue.push(y * n + x); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    if (goal[i]) {
      const out: [number, number][] = [];
      for (let j = i; j >= 0; j = prev[j]) out.push([j % n, (j / n) | 0]);
      return out.reverse();
    }
    const x = i % n, y = (i / n) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, j = ny * n + nx;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || prev[j] !== -2 || !isRoad(nx, ny)) continue;
      prev[j] = i;
      queue.push(j);
    }
  }
  return null;
}

// Road tiles next to a footprint, on all sides or on side d only.
export function tilesBeside(fp: Footprint, d = -1): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < fp.size; k++) {
    if (d < 0 || d === 0) out.push([fp.x + k, fp.y - 1]);
    if (d < 0 || d === 1) out.push([fp.x + fp.size, fp.y + k]);
    if (d < 0 || d === 2) out.push([fp.x + k, fp.y + fp.size]);
    if (d < 0 || d === 3) out.push([fp.x - 1, fp.y + k]);
  }
  return out;
}

function dirBetween(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
}

// Center line of one leg: from point `from` through the route's tiles to point `to`, with each
// tile crossed on a curve from the middle of its entry edge to the middle of its exit edge.
function centerLine(from: readonly [number, number], tiles: readonly (readonly [number, number])[], to: readonly [number, number], out: number[]): void {
  out.push(from[0], from[1]);
  for (let k = 0; k < tiles.length; k++) {
    const [tx, ty] = tiles[k], cx = tx + 0.5, cy = ty + 0.5;
    const prev = k > 0 ? tiles[k - 1] : null, next = k + 1 < tiles.length ? tiles[k + 1] : null;
    const din = prev ? dirBetween(prev[0], prev[1], tx, ty) : dirBetween(from[0], from[1], cx, cy);
    const dout = next ? dirBetween(tx, ty, next[0], next[1]) : dirBetween(cx, cy, to[0], to[1]);
    let ex = cx - DIRS[din][0] / 2, ey = cy - DIRS[din][1] / 2;
    let xx = cx + DIRS[dout][0] / 2, xy = cy + DIRS[dout][1] / 2;
    // Enter the first tile in line with the gate, and leave the last in line with the door.
    if (!prev) { if (DIRS[din][0] === 0) ex = clamp(from[0], tx + 0.1, tx + 0.9); else ey = clamp(from[1], ty + 0.1, ty + 0.9); }
    if (!next) { if (DIRS[dout][0] === 0) xx = clamp(to[0], tx + 0.1, tx + 0.9); else xy = clamp(to[1], ty + 0.1, ty + 0.9); }
    const steps = din === dout ? 2 : 8;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      out.push(u * u * ex + 2 * u * t * cx + t * t * xx, u * u * ey + 2 * u * t * cy + t * t * xy);
    }
  }
  out.push(to[0], to[1]);
}

// Offsets a center line to the right of the direction of travel, easing in from its start and out
// to its end, and appends it to pts.
function laneLine(c: readonly number[], pts: number[]): void {
  const n = c.length / 2, at = new Float64Array(n);
  for (let i = 1; i < n; i++) at[i] = at[i - 1] + Math.hypot(c[2 * i] - c[2 * i - 2], c[2 * i + 1] - c[2 * i - 1]);
  const L = at[n - 1];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = c[2 * b] - c[2 * a], ty = c[2 * b + 1] - c[2 * a + 1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    const lane = LANE * smoothstep(0, EASE, at[i]) * (1 - smoothstep(L - EASE, L, at[i]));
    const x = c[2 * i] - ty * lane, y = c[2 * i + 1] + tx * lane;
    const last = pts.length;
    if (last >= 2 && Math.hypot(x - pts[last - 2], y - pts[last - 1]) < 1e-4) continue;
    pts.push(x, y);
  }
}

export function planTrip(r: TripRequest): Trip {
  const g = sheepFarmGate(r.farm.size);
  const yard = turned(r.farm, g.yardX, g.yardY), gateP = turned(r.farm, g.gateX, g.gateY);
  const last = r.route[r.route.length - 1], p = r.partner;
  // The door: the middle of the edge the last road tile shares with the partner, just outside it.
  const lx = last[0] + 0.5, ly = last[1] + 0.5;
  const px = clamp(lx, p.x + 0.12, p.x + p.size - 0.12), py = clamp(ly, p.y + 0.12, p.y + p.size - 0.12);
  const dd = dirBetween(lx, ly, px, py);
  const door: [number, number] = [lx + DIRS[dd][0] * 0.4, ly + DIRS[dd][1] * 0.4];
  const out: number[] = [], back: number[] = [], pts: number[] = [];
  out.push(yard[0], yard[1]);
  centerLine(gateP, r.route, door, out);
  centerLine(door, [...r.route].reverse(), gateP, back);
  back.push(yard[0], yard[1]);
  laneLine(out, pts);
  const arriveIdx = pts.length / 2 - 1;
  laneLine(back, pts);
  const n = pts.length / 2, at = new Float64Array(n);
  for (let i = 1; i < n; i++) at[i] = at[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  return { pts: Float64Array.from(pts), at, arrive: at[arriveIdx], total: at[n - 1], count: r.count, item: r.item, door };
}

// Position and heading at distance s along the path.
function pointAt(trip: Trip, s: number, out: { x: number; y: number; dx: number; dy: number }): void {
  const at = trip.at, pts = trip.pts, n = at.length;
  s = clamp(s, 0, trip.total);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (at[mid] <= s) lo = mid; else hi = mid; }
  const span = at[hi] - at[lo] || 1, t = (s - at[lo]) / span;
  out.x = pts[2 * lo] + (pts[2 * hi] - pts[2 * lo]) * t;
  out.y = pts[2 * lo + 1] + (pts[2 * hi + 1] - pts[2 * lo + 1]) * t;
  out.dx = pts[2 * hi] - pts[2 * lo];
  out.dy = pts[2 * hi + 1] - pts[2 * lo + 1];
}

// Seconds from leaving the gate until the last sheep is home.
export function tripDuration(trip: Trip): number {
  return (trip.total + (trip.count - 1) * SPACING) / SPEED + VISIT;
}

// When the lead sheep takes the item, in seconds from the start.
export function dealTime(trip: Trip): number { return trip.arrive / SPEED + VISIT * 0.4; }

function lead(trip: Trip, t: number): number {
  const out = trip.arrive / SPEED;
  if (t <= out) return t * SPEED;
  if (t <= out + VISIT) return trip.arrive;
  return trip.arrive + (t - out - VISIT) * SPEED;
}

function spacing(trip: Trip, t: number): number {
  const out = trip.arrive / SPEED;
  if (t <= out) return SPACING;
  if (t <= out + VISIT) return SPACING + (BUNCH - SPACING) * smoothstep(0, VISIT * 0.6, t - out);
  return BUNCH + (SPACING - BUNCH) * smoothstep(0, 1.2, t - out - VISIT);
}

const probe = { x: 0, y: 0, dx: 0, dy: 0 };

// The sheep of a trip at time t, written into out; returns how many are visible. Sheep still in
// the yard or already home aren't visible.
export function sampleTrip(trip: Trip, t: number, out: SheepState[]): number {
  const s0 = lead(trip, t), sp = spacing(trip, t), sPrev = lead(trip, t - 0.05), spPrev = spacing(trip, t - 0.05);
  const deal = t >= dealTime(trip);
  let k = 0;
  for (let i = 0; i < trip.count; i++) {
    const wobble = 0.025 * Math.sin(t * 1.7 + i * 2.3);
    const s = s0 - i * sp + (i > 0 ? wobble : 0), moving = Math.abs(s - (sPrev - i * spPrev)) > 0.004;
    if (s <= 0 || s >= trip.total) continue;
    pointAt(trip, s, probe);
    const len = Math.hypot(probe.dx, probe.dy) || 1, sway = i > 0 && moving ? 0.022 * Math.sin(t * 2.1 + i * 1.3) : 0;
    const st = out[k] || (out[k] = { x: 0, y: 0, z: 0, dir: 0, frame: 0, alpha: 1, carry: 0 });
    st.x = probe.x - probe.dy / len * sway;
    st.y = probe.y + probe.dx / len * sway;
    st.dir = Math.abs(probe.dx) > Math.abs(probe.dy) ? (probe.dx > 0 ? 1 : 3) : (probe.dy > 0 ? 2 : 0);
    st.frame = moving ? Math.floor((s + i * 0.09) / STRIDE * 4) & 3 : 1;
    st.z = moving ? trotBob(st.frame) : 0;
    st.alpha = smoothstep(0, 0.3, s) * (1 - smoothstep(trip.total - 0.3, trip.total, s));
    st.carry = i === 0 && deal ? trip.item : 0;
    k++;
  }
  return k;
}
