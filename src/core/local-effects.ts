import { BT, BUILDINGS } from './catalog.ts';
import { TERRAIN } from './config.js';
import { POINTS } from './effects.ts';
import { stampCover, stampInfluence, type Sim } from './sim.js';
import type { Building, Plan, Town } from './town.ts';
import type { World } from './world.js';

// All tiles of a large home show the same exposure as its inspector. Leave water
// clear, and reserve the first of the six overlay colors for no smoke at all.
export function smokeOverlayValue(sim: Sim, tile: number): number {
  const world: World = sim.town.world;
  if (!sim.maps || world.terrain[tile] === TERRAIN.WATER) return -1;
  const site: Building | undefined = world.buildings.get(world.bld[tile]);
  const source = site && BUILDINGS[site.type].kind === 'res' ? sim.centre(site) : tile;
  const smoke = sim.maps.poll[source];
  return smoke > 0 ? Math.max(1 / 6, Math.min(0.999, smoke)) : 0;
}

type Effect = 'poll' | 'park' | 'civic' | 'shop' | 'police' | 'fire';

export interface PlacementImpact {
  effect: Effect | null;
  jobs: number;
  connected: boolean;
  residents: number;
  homeIds: number[];
  firstIds: number[];
  buildings: number; // stronger station cover, including eligible nonresidential sites
}

const kiln = { map: 'poll', radius: 6, strength: 1 } as const;
export function influenceFor(type: number) {
  return BUILDINGS[type].effects ?? (type === BT.CEMENT_WORKS ? kiln : null);
}

// Stamp one fully working source with Sim's actual falloff. A synthetic town
// with just a road and a kiln would have no labor and show no smoke at all.
interface Stamp { side: number; margin: number; values: Float32Array }
const stamps = new Map<number, Stamp>();
function sourceStamp(type: number): Stamp {
  const cached = stamps.get(type);
  if (cached) return cached;
  const def = BUILDINGS[type], effect = influenceFor(type), margin = def.radius ?? effect!.radius;
  const side = margin * 2 + def.size, center = side / 2, values = new Float32Array(side * side);
  if (def.kind === 'service') stampCover(values, side, center, center, margin, 1);
  else stampInfluence(values, side, center, center, margin, effect!.strength);
  const stamp = { side, margin, values };
  stamps.set(type, stamp);
  return stamp;
}

// Only the local effect named on the card, not a forecast of staffing, crime,
// occupancy or total happiness. Stations preview their fully staffed reach.
export function placementImpact(town: Town, plan: Plan): PlacementImpact | null {
  if (!plan.type || plan.bad || plan.count !== 1) return null;
  const def = BUILDINGS[plan.type], { x, y } = plan.ghosts?.[0] ?? plan;
  if (x === undefined || y === undefined) return null;
  const station = def.kind === 'service', effect = station ? def.cover : influenceFor(plan.type)?.map ?? null;
  if (!effect && !def.jobs) return null;
  const { sim, world } = town;
  const impact: PlacementImpact = {
    effect, jobs: def.jobs ?? 0, connected: world.hasRoadAccess({ x, y, size: def.size }),
    residents: 0, homeIds: [], firstIds: [], buildings: 0,
  };
  if (!effect || !sim.maps) return impact;
  const { side, margin, values } = sourceStamp(plan.type);
  const x0 = x - margin, y0 = y - margin, points = Math.abs(POINTS[effect]);
  const current = sim.maps[effect];
  for (let ty = Math.max(0, y0); ty < Math.min(world.n, y0 + side); ty++) {
    for (let tx = Math.max(0, x0); tx < Math.min(world.n, x0 + side); tx++) {
      const tile = ty * world.n + tx;
      if (!world.bld[tile]) continue;
      const b: Building = world.buildings.get(world.bld[tile]);
      if (sim.centre(b) !== tile) continue;
      const target = BUILDINGS[b.type];
      if (!station && target.kind !== 'res' || effect === 'fire' && !target.fireRisk) continue;
      const add = values[(ty - y0) * side + tx - x0], before = Math.min(1, current[tile]);
      const after = station ? Math.max(before, add) : Math.min(1, before + add);
      if (after <= before) continue;
      if (station) impact.buildings++;
      if (target.kind !== 'res' || Math.round(points * (after - before)) < 1) continue;
      impact.homeIds.push(b.id);
      impact.residents += b.occ;
      if (effect === 'poll' ? !before : !Math.round(points * before)) impact.firstIds.push(b.id);
    }
  }
  return impact;
}
