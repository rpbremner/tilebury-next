import { BT, BUILDINGS, TERRAIN } from './config.js';
import type { Building } from './town.ts';
import type { World } from './world.js';

// Stable areas in map coordinates, not road component numbers. Use a site's
// origin tile, the same address a report in News stores for that building.
export function neighborhoodId(world: World, x: number, y: number): number {
  return Math.floor(3 * y / world.n) * 3 + Math.floor(3 * x / world.n);
}

const directions = ['Northwest', 'North', 'Northeast', 'West', 'Central', 'East', 'Southwest', 'South', 'Southeast'];
const names = new WeakMap<World, { version: number; labels: string[] }>();

function labelsFor(world: World): string[] {
  const cached = names.get(world);
  if (cached?.version === world.version) return cached.labels;
  const rank = new Uint8Array(directions.length);
  for (let tile = 0; tile < world.terrain.length; tile++) {
    if (world.terrain[tile] === TERRAIN.WATER) rank[neighborhoodId(world, tile % world.n, Math.floor(tile / world.n))] = 1;
  }
  for (const b of world.buildings.values() as Iterable<Building>) {
    const area = neighborhoodId(world, b.x, b.y), def = BUILDINGS[b.type];
    const landmark = def.effects?.map === 'poll' ? 4 : def.kind === 'park' ? 3
      : b.type === BT.SHOP || b.type === BT.MALL ? 2 : 0;
    rank[area] = Math.max(rank[area], landmark);
  }
  const water = world.style === 'river' ? 'Riverside' : world.style === 'lakes' ? 'Lakeside' : 'Waterfront';
  const features = ['', water, 'Market Street', 'Parkside', 'Factory Row'];
  const labels = directions.map((direction, i) => rank[i] ? `${direction} ${features[rank[i]]}` : direction);
  names.set(world, { version: world.version, labels });
  return labels;
}

export function neighborhoodName(world: World, area: number): string {
  return labelsFor(world)[area];
}

export function neighborhoodAt(world: World, x: number, y: number): string {
  return neighborhoodName(world, neighborhoodId(world, x, y));
}
