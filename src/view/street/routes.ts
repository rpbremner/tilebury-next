import { BT } from '../../core/catalog.ts';
import { working } from '../../core/street.ts';
import type { Building, Town } from '../../core/town.ts';
import { clamp } from '../../core/util.js';
import { DIRS } from '../../core/world.js';
import { findRoute, tilesBeside } from '../farms/flock.ts';
import { COUNTER_DOOR, FURNACE_DOOR, SIDES, doorPoint, sideHeading, type Side } from './facades.ts';
import { WIND, type PlumeRoof } from './smoke.ts';

type Point = [number, number];
type Street = (x: number, y: number) => boolean;
interface Pose { x: number; y: number; heading: number }
export interface Roof extends PlumeRoof { home: Building; poll: number }
export const SERVICE = 2.25, GAP = 0.46;
const WALK = 1.34;

// One route, sampled in either direction with no allocation per walker.
export class Path {
  readonly points: Point[];
  private readonly lengths = [0];
  readonly length: number;

  constructor(points: Point[]) {
    this.points = points;
    for (let i = 1; i < points.length; i++) {
      this.lengths.push(this.lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    this.length = this.lengths.at(-1)!;
  }

  pose(distance: number, out: Pose, returning = false, offset = 0): void {
    const d = clamp(distance, 0, this.length);
    let lo = 1, hi = this.lengths.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.lengths[mid] < d) lo = mid + 1; else hi = mid;
    }
    const start = this.points[lo - 1], end = this.points[lo];
    const dx = end[0] - start[0], dy = end[1] - start[1];
    const len = this.lengths[lo] - this.lengths[lo - 1] || 1, k = (d - this.lengths[lo - 1]) / len;
    out.x = start[0] + k * dx - offset * dy / len;
    out.y = start[1] + k * dy + offset * dx / len;
    out.heading = Math.atan2(dy, dx) + (returning ? Math.PI : 0);
  }
}

interface Door {
  x: number; y: number; dx: number; dy: number; side: Side; heading: number;
  tile: Point;
  at(offset: number): Point;
}

function onNetwork(town: Town, comp: number): Street {
  const { world, sim } = town;
  return (x, y) => world.hasRoad(x, y) && sim.comp![world.idx(x, y)] === comp;
}

// Match the actual artwork, including the east furnace's off-center opening.
// Prefer a road directly at the door. With only half a frontage, keep the wheels
// on the available pavement and send the papers the last few inches to the door.
function door(b: Building, street: Street): Door | null {
  const art = b.type === BT.OFFICE ? COUNTER_DOOR : b.type === BT.FACTORY ? FURNACE_DOOR : null;
  let fallback: Door | null = null;
  for (const d of b.type === BT.OFFICE ? [1, 2, 3, 0] : [2, 1, 0, 3]) {
    const tiles = tilesBeside(b, d).filter(([x, y]) => street(x, y));
    if (!tiles.length) continue;
    const side = SIDES[d], [dx, dy] = DIRS[d];
    const tile = tiles[tiles.length >> 1];
    const [x, y] = art ? doorPoint(b, art, side, 0) : [tile[0] + 0.5 - dx / 2, tile[1] + 0.5 - dy / 2];
    const px = dx ? x : clamp(x, tile[0] + 0.01, tile[0] + 0.99);
    const py = dy ? y : clamp(y, tile[1] + 0.01, tile[1] + 0.99);
    const result: Door = { x, y, dx, dy, side, heading: sideHeading(side), tile,
      at: offset => [px + dx * offset, py + dy * offset] };
    if (Math.abs(px - x) + Math.abs(py - y) < 0.02) return result;
    fallback ??= result;
  }
  return fallback;
}

function sidewalk(tiles: Point[]): Point[] {
  return tiles.map(([x, y], i) => {
    const prev = tiles[i - 1] ?? tiles[i], next = tiles[i + 1] ?? tiles[i];
    return [x + 0.5 + 0.36 * Math.sign(next[1] - prev[1]), y + 0.5 - 0.36 * Math.sign(next[0] - prev[0])];
  });
}

// One reverse walk from the destinations for the whole map, not a search of
// every building and a full road flood per artist. Rebuild only after changes.
export class Errands {
  private readonly town: Town;
  private readonly next: Int32Array;

  constructor(town: Town) {
    this.town = town;
    const { world, sim } = town, n = world.n;
    const next = this.next = new Int32Array(n * n).fill(-1), queue: number[] = [];
    for (const b of world.buildings.values()) {
      if (b.type !== BT.PARK && b.type !== BT.SHOP && b.type !== BT.FACTORY) continue;
      if (!b.road || (b.type !== BT.PARK && !working(b, sim.figures))) continue;
      for (const [x, y] of tilesBeside(b)) {
        const i = y * n + x;
        if (world.hasRoad(x, y) && sim.comp![i] === b.comp && next[i] < 0) {
          next[i] = i;
          queue.push(i);
        }
      }
    }
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k], x = i % n, y = Math.floor(i / n);
      for (const [dx, dy] of DIRS) {
        const j = i + dy * n + dx;
        if (world.hasRoad(x + dx, y + dy) && next[j] < 0) {
          next[j] = i;
          queue.push(j);
        }
      }
    }
  }

  walk(home: Building): Path | null {
    const { world } = this.town, front = door(home, onNetwork(this.town, home.comp));
    if (!front) return null;
    let i = world.idx(front.tile[0], front.tile[1]);
    const tiles: Point[] = [front.tile];
    while (this.next[i] >= 0 && this.next[i] !== i) {
      i = this.next[i];
      tiles.push([i % world.n, Math.floor(i / world.n)]);
    }
    return new Path([front.at(0.03), ...sidewalk(tiles)]);
  }
}

export function delivery(town: Town, factory: Building, office: Building, roofs: readonly Roof[]) {
  const street = onNetwork(town, factory.comp), n = town.world.n;
  const furnace = door(factory, street), counter = door(office, street);
  if (!furnace || !counter) return null;
  const roads = findRoute(n, street, [furnace.tile], [counter.tile]);
  if (!roads) return null;
  const drive = new Path([furnace.at(0.64), furnace.at(0.9),
    ...roads.slice(1, -1).map(([x, y]): Point => [x + 0.5, y + 0.5]), counter.at(0.9), counter.at(0.53)]);
  const homes: { roof: Roof; front: Door }[] = [];
  for (const roof of roofs) {
    if (roof.home.comp !== factory.comp) continue;
    const front = door(roof.home, street);
    if (front) homes.push({ roof, front });
  }
  if (!homes.length) return null;
  const yard = homes.findLast(h => h.roof.home.type === BT.HOUSE && h.front.dx + h.front.dy > 0)
    ?? homes.findLast(h => h.roof.home.type === BT.HOUSE) ?? homes.at(-1)!;
  const toward = findRoute(n, street, [counter.tile], [yard.front.tile]);
  if (!toward) return null;
  const approach = toward.slice(0, 5);
  const line = [counter.at(0.1), counter.at(0.32), ...sidewalk(approach)];
  const walks: Path[] = [];
  let longest = 0;
  for (const h of [yard, ...homes.filter(h => h !== yard)]) {
    const rest = findRoute(n, street, [approach.at(-1)!], [h.front.tile]);
    if (!rest) return null;
    const walk = new Path([...line, ...sidewalk(rest), h.front.at(0.03)]);
    walks.push(walk);
    longest = Math.max(longest, walk.length);
  }
  // Keep the playtest's cadence on local roads. As with flock trips, distant
  // routes speed up so the last neighbor gets home within the ten-month slot.
  const spaces = clamp(Math.floor(new Path(line).length / GAP), 1, 7);
  const speed = Math.max(WALK, longest / 7.5);
  const firstPost = longest / speed + 3.6, depart = Math.max(14, firstPost + 0.5);
  const leg = Math.min(6.5, 1.15 + drive.length / 1.48);
  const load = depart + leg, leave = load + 4.2, dock = leave + leg;
  const tip = dock + 1.55, stain = tip + yard.roof.distance / WIND;
  const pickup = stain + 6.5, join = pickup + walks[0].length / speed;
  const sheetSlot = Math.ceil((join + 0.8 - firstPost) / SERVICE) + Math.max(0, spaces - 2);
  const close = firstPost + sheetSlot * SERVICE + longest / speed + 1;
  return { furnace, counter, drive, walks, yard, spaces, longest, speed, firstPost, depart, leg,
    load, leave, dock, tip, stain, pickup, sheetSlot, close };
}

export type Delivery = NonNullable<ReturnType<typeof delivery>>;
