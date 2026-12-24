import { BT, BUILDINGS, isShop } from './catalog.ts';
import { isTreeDeco } from './config.js';
import { hasStaff, networkOf, seekersShare, staffTarget } from './economy.ts';
import type { QuoteSites, SiteOperation } from './operations.ts';
import { previewAccess, programs, serviceLayout, type Access } from './service-access.ts';
import { TRAFFIC_HEAVY } from './sim.js';
import type { Building, Plan, Town } from './town.ts';
import { isVisited } from './visits.ts';
import { decodeTreeDeco } from './world.js';

export interface ServiceUse extends SiteOperation {
  readonly reachable: number; // occupied neighborhood, before attendance and limits
  readonly capacity: number;  // places with today's crew
  readonly served: number;    // monthly attendance, or car trips currently aboard a bus
  readonly trees?: number;
}

function receipts(type: number, visitors: number): number {
  switch (type) {
    case BT.PUBLIC_POOL: return visitors;
    case BT.CITY_MUSEUM: case BT.AMPHITHEATER: return 2 * visitors;
    case BT.FARMERS_MARKET: return 8 * Math.ceil(visitors / 10); // rent per occupied stall
    default: return 0;
  }
}

function preservedTrees(town: Town, site: Access): number {
  const { world } = town, size = BUILDINGS[site.type].size;
  let count = 0;
  for (let y = site.y; y < site.y + size; y++) for (let x = site.x; x < site.x + size; x++) {
    const deco = world.deco[world.idx(x, y)];
    if (isTreeDeco(deco)) count += decodeTreeDeco(deco).count;
  }
  return count;
}

// Which side of the playing field a team comes from.
function side(site: Access, home: Building): number {
  const dx = 2 * (home.x - site.x) + home.size - BUILDINGS[site.type].size;
  const dy = 2 * (home.y - site.y) + home.size - BUILDINGS[site.type].size;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 4 : 8);
}

function reading(town: Town, site: Access, fill?: Float64Array, placed?: Building): ServiceUse {
  const { sim } = town, { type, comp, stops } = site, def = BUILDINGS[type];
  const labor = (b: Building) => fill ? fill[b.comp] : networkOf(sim.figures, b)?.fill ?? 0;
  const { places, group } = programs[type];
  let capacity = places;
  if (placed?.fire || def.needsRoad && comp < 0) capacity = 0;
  else if (placed && def.jobs) {
    const workers = hasStaff(placed, labor(placed)) ? Math.min(placed.occ, staffTarget(placed, labor(placed))) : 0;
    capacity = workers ? Math.max(1, Math.round(places * workers / def.jobs)) : 0;
  }

  let reachable = 0, seekers = 0, sides = 0, jobs = 0, need = 0, priority = 0;
  let partnerId: number | undefined, bonus: boolean | undefined, trees: number | undefined;
  for (const [b, steps] of stops) {
    if (!b.occ || b.fire) continue;
    if (BUILDINGS[b.type].kind === 'res') {
      reachable += b.occ;
      seekers += b.occ * seekersShare(b.type);
      if (type === BT.SPORTS_FIELD) sides |= side(site, b);
      if (type === BT.CLINIC) {
        // More calls from busy or smoky blocks. Count the actual approach,
        // including any bridge detour, both for reach and for dispatch.
        const smoke = Math.min(1, sim.maps!.poll[sim.centre(b)]);
        const calls = b.occ * (1 + smoke) / (1 + steps / 6);
        need += calls;
        if (calls > priority) { partnerId = b.id; priority = calls; }
      }
    } else if (type === BT.BUS_DEPOT && b.type !== BT.BUS_DEPOT && hasStaff(b, labor(b))) {
      jobs += b.occ;
    } else if ((type === BT.TOWN_PLAZA || type === BT.AMPHITHEATER) && steps <= 2 && isShop(b.type) && hasStaff(b, labor(b))) {
      partnerId ??= b.id;
    }
  }

  let visitors = reachable / group;
  switch (type) {
    case BT.TOWN_PLAZA: case BT.AMPHITHEATER:
      bonus = partnerId !== undefined;
      if (!bonus) visitors /= 2;
      break;
    case BT.SPORTS_FIELD:
      bonus = (sides & (sides - 1)) !== 0;
      if (!bonus) visitors /= 2; // practice instead of a game between blocks
      break;
    case BT.WOODLAND_PARK:
      trees = preservedTrees(town, site);
      bonus = trees > 0;
      visitors *= 0.5 + Math.min(16, trees) / 32;
      break;
    case BT.CLINIC:
      visitors = Math.min(reachable, need / group);
      break;
    case BT.BUS_DEPOT:
      capacity = Math.min(capacity, jobs, Math.round(seekers));
      visitors = placed ? town.cars.buses.get(placed.id)?.task.riders ?? 0 : capacity;
      break;
    case BT.FARMERS_MARKET: {
      // A farm anywhere on these roads can send a truck. Neither imports
      // nor food surplus open stalls, and no part of the harvest is spent.
      const farms = serviceLayout(town).farms.get(comp);
      partnerId = farms?.find(b => b.farm && hasStaff(b, labor(b)))?.id;
      if (!partnerId) visitors = 0;
      break;
    }
    case BT.LIBRARY: case BT.SCHOOL:
      if (site.roads?.some(r => sim.comp?.[r] === comp && sim.maps!.traffic[r] >= TRAFFIC_HEAVY)) visitors /= 2;
      break;
  }

  const demand = Math.ceil(visitors), served = Math.min(capacity, demand);
  const evening = town.settings.dayNight && town.timeOfDay >= 0.72 && town.timeOfDay < 0.92;
  let state: ServiceUse['state'] = served ? 'open' : 'closed';
  if (type === BT.BUS_DEPOT) state = !capacity ? 'closed' : served ? 'busy' : 'open';
  else if (type === BT.CLINIC && served) state = placed && town.cars.outFrom(placed.id) ? 'busy' : 'open';
  else if (served && (type === BT.AMPHITHEATER || type === BT.SPORTS_FIELD && bonus)) state = evening ? 'event' : 'busy';
  else if (served && served * 2 >= capacity) state = 'busy';
  return {
    state, reachable, served, capacity, income: receipts(type, served), potential: receipts(type, Math.min(places, demand)),
    partnerId, bonus, trees,
  };
}

// The combined quote owns the map and the bill. Don't clear other sites, move
// any vehicles, take a draw, spend money or pay for a second time on arrival.
export const quoteServices: QuoteSites = (town, fill, sites) => {
  if (!town.sim?.comp) return 0; // before roads are rebuilt on load
  let income = 0;
  for (const site of serviceLayout(town).sites.values()) {
    if (isVisited(site.type)) continue; // quoteVisits
    const use = reading(town, site, fill, site.building);
    sites.set(site.building.id, use);
    income += use.income;
  }
  return income;
};

// Same access, neighbors and rates as the quote. Only the proposed site's
// own crew is assumed full; no simulated edit, staffing pass or dispatch.
export function previewService(town: Town, plan: Pick<Plan, 'type' | 'x' | 'y' | 'bad'>): ServiceUse | null {
  const { type, x, y } = plan;
  if (plan.bad || !type || x === undefined || y === undefined || isVisited(type)) return null;
  const site = previewAccess(town, type, x, y);
  return site && reading(town, site);
}

export function serviceUse(town: Town, id: number): ServiceUse | undefined {
  const b = town.world.buildings.get(id);
  return b && programs[b.type] && !isVisited(b.type) ? town.sim.operations.get(id) as ServiceUse | undefined : undefined;
}
