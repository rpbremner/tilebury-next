import { BUILDINGS } from './catalog.ts';
import { TICKS_PER_MONTH } from './config.js';
import type { ClosingMonth } from './scheduler.ts';
import type { Building, Town } from './town.ts';
import { hashInt } from './util.js';
import { DIRS, type World } from './world.js';

export interface SquirrelVisit {
  readonly parkId: number;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly tiles: readonly number[]; // Actual slow road tiles, y * world.n + x.
  readonly started: number;          // Simulation ticks, never the session clock.
  readonly ends: number;
}

export function endTick(started: number): number {
  return started - started % TICKS_PER_MONTH + 2 * TICKS_PER_MONTH;
}

// First the road by the lawn, then up to two connected neighbors. Never
// change the map, network, traffic counters or emergency routes.
function approach(w: World, park: Building): number[] {
  const { x, y, size } = park;
  const tiles: number[] = [];
  function add(tx: number, ty: number) {
    if (w.hasRoad(tx, ty)) {
      const i = w.idx(tx, ty);
      if (!tiles.includes(i)) tiles.push(i);
    }
    return tiles.length > 0;
  }
  for (let i = 0; i < size; i++) {
    if (add(x + i, y - 1) || add(x + i, y + size) || add(x - 1, y + i) || add(x + size, y + i)) break;
  }
  for (let i = 0; i < tiles.length; i++) {
    for (const [dx, dy] of DIRS) {
      add(tiles[i] % w.n + dx, Math.floor(tiles[i] / w.n) + dy);
      if (tiles.length === 3) return tiles;
    }
  }
  return tiles;
}

export function visitIntact(w: World, visit: SquirrelVisit): boolean {
  const park = w.buildings.get(visit.parkId);
  return park?.x === visit.x && park.y === visit.y && park.size === visit.size &&
    BUILDINGS[park.type].kind === 'park' && visit.tiles.every(i => w.road[i] === 1);
}

// Keep this reversible. The dip belongs to the current reading, not the
// baseline used for hiring, moves, crime, House levels, riots or the save.
export function squirrelDip(visit: SquirrelVisit, home: Building): number {
  const dx = home.x + home.size / 2 - visit.x - visit.size / 2;
  const dy = home.y + home.size / 2 - visit.y - visit.size / 2;
  return dx * dx + dy * dy <= 36 ? Math.min(4, home.happy) : 0;
}

export function endVisit(town: Town, reason: 'ended' | 'removed' | 'disabled'): void {
  const visit = town.squirrels;
  if (!visit) return;
  town.squirrels = null;
  town.sim.refreshMood();
  const park = town.world.buildings.get(visit.parkId);
  town.recordNews({ kind: 'squirrelsGone', reason }, park ?? { x: visit.x, y: visit.y });
}

// Shared with the preview fixture. Only the monthly calendar initiates a
// visit in the game. Rank real parks by lot, independently of every stream.
export function planVisit(town: Town, sites: Iterable<Building>) {
  if (town.settings.oddEvents === false || town.squirrels) return;
  const { world, sim } = town;
  let park: Building | undefined, best = -1;
  for (const b of sites) {
    if (BUILDINGS[b.type].kind !== 'park' || !b.road) continue;
    const rank = hashInt(world.idx(b.x, b.y), sim.tick, world.seed ^ 0x5041524b);
    if (rank > best) { park = b; best = rank; }
  }
  if (!park) return;
  const tiles = approach(world, park);
  if (!tiles.length) return;
  const { id: parkId, x, y, size } = park, started = sim.tick;
  const visit = { parkId, x, y, size, tiles, started, ends: endTick(started) };
  return (target: Town) => {
    if (target.squirrels || target.settings.oddEvents === false || target.sim.tick !== started ||
        !visitIntact(target.world, visit)) return;
    target.squirrels = visit;
    target.sim.refreshMood();
    target.recordNews({ kind: 'squirrels' }, { id: parkId, x, y });
  };
}

export function planOddEvents(town: Town, close: ClosingMonth) {
  if (town.squirrels) {
    if (town.sim.tick >= town.squirrels.ends) return (target: Town) => endVisit(target, 'ended');
    return;
  }
  if (town.settings.oddEvents === false || !close.figures.pop) return;
  // One opportunity late in each three-year stretch. No catch-up on load,
  // switching back on or building another park.
  const month = close.number - 1;
  if (month % 36 !== 28 + hashInt(Math.floor(month / 36), 0x4e555453, town.world.seed) % 8) return;
  return planVisit(town, close.sites);
}
