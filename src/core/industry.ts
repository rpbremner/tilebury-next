import { BT, BUILDINGS } from './catalog.ts';
import { hasStaff, sampleMarket, staffTarget, type MarketBuilding } from './economy.ts';
import type { QuoteSites, SiteOperation } from './operations.ts';
import type { Building, Town } from './town.ts';

// Monthly returns at full staff. A Shipyard has no inland business.
export const INDUSTRY_INCOME: Readonly<Record<number, { readonly base: number; readonly linked?: number }>> = {
  [BT.FACTORY]: { base: 48 },
  [BT.MACHINE_SHOP]: { base: 8 },
  [BT.WRECKING_YARD]: { base: 30 },
  [BT.CANNERY]: { base: 16, linked: 52 },
  [BT.FIREWORKS_PLANT]: { base: 45 },
  [BT.CEMENT_WORKS]: { base: 40, linked: 95 },
  [BT.FREIGHT_YARD]: { base: 25, linked: 120 },
  [BT.SHIPYARD]: { base: 0, linked: 220 },
  [BT.OPTICS_PLANT]: { base: 150 },
};

// A Cannery takes produce, meat or fish. Bees, grapes and a maze's corn have other plans.
const CANNED = new Set<string>(['crop', 'livestock', 'orchard', 'fish_farm', 'greenhouse']);
type Lot = MarketBuilding & Pick<Building, 'id' | 'x' | 'y' | 'size'>;
const FARM_RANGE = 10;

// Award the closest available pair first. Neither construction order nor the
// order in which a save restores sites breaks ties. No harvest is consumed.
function partners(town: Town, fill: Float64Array, candidate?: Lot): Map<number, number> {
  const farms: Lot[] = [], plants: Lot[] = [];
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    if ((!b.farm && b.type !== BT.CANNERY) || !hasStaff(b, fill[b.comp])) continue;
    const def = BUILDINGS[b.type];
    if (b.type === BT.CANNERY) plants.push(b);
    else if (def.kind === 'farm' && CANNED.has(def.focus)) farms.push(b);
  }
  if (candidate && hasStaff(candidate, fill[candidate.comp])) plants.push(candidate);
  const pairs: { plant: Lot; farm: Lot; distance: number }[] = [];
  for (const plant of plants) {
    for (const farm of farms) {
      if (farm.comp !== plant.comp) continue;
      const dx = farm.x + farm.size / 2 - (plant.x + plant.size / 2);
      const dy = farm.y + farm.size / 2 - (plant.y + plant.size / 2);
      const distance = dx * dx + dy * dy;
      if (distance <= FARM_RANGE ** 2) pairs.push({ plant, farm, distance });
    }
  }
  pairs.sort((a, b) => a.distance - b.distance || a.plant.y - b.plant.y || a.plant.x - b.plant.x ||
    a.farm.y - b.farm.y || a.farm.x - b.farm.x);
  const links = new Map<number, number>(), taken = new Set<number>();
  for (const { plant, farm } of pairs) {
    if (links.has(plant.id) || taken.has(farm.id)) continue;
    links.set(plant.id, farm.id);
    taken.add(farm.id);
  }
  return links;
}

// Workers still leaving a site are counted for payroll as before, but cannot
// keep a line running beyond the labor available on these roads.
function crew(b: MarketBuilding, fill = 0): number {
  return b.comp < 0 ? 0 : Math.min(b.occ, staffTarget(b, fill));
}

function shift(b: MarketBuilding, fill: number, bonus = false, partnerId?: number): SiteOperation {
  const { base, linked } = INDUSTRY_INCOME[b.type], jobs = BUILDINGS[b.type].jobs!;
  const potential = bonus && linked ? linked : base, staff = crew(b, fill);
  const income = Math.round(potential * staff / jobs);
  const state = !staff || !potential ? 'closed' : staff === jobs && (!linked || bonus) ? 'busy' : 'open';
  if (partnerId !== undefined) return { state, income, potential, bonus, partnerId };
  return linked ? { state, income, potential, bonus } : { state, income, potential };
}

export function baseIndustryIncome(b: MarketBuilding, fill: number): number {
  return shift(b, fill).income;
}

function reading(town: Town, b: Lot, fill: number, partnerId?: number): SiteOperation {
  switch (b.type) {
    case BT.CANNERY: return shift(b, fill, partnerId !== undefined, partnerId);
    case BT.CEMENT_WORKS: return shift(b, fill, town.world.cementRiseSide(b.x, b.y) >= 0);
    case BT.FREIGHT_YARD: return shift(b, fill, b.road && town.sim.edgeNetworks.has(b.comp));
    case BT.SHIPYARD: return shift(b, fill, town.world.shipyardSide(b.x, b.y) >= 0);
    default: return shift(b, fill);
  }
}

export const quoteIndustry: QuoteSites = (town, fill, sites) => {
  let income = 0, links: Map<number, number> | undefined;
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    if (BUILDINGS[b.type].kind !== 'ind') continue;
    if (b.type === BT.CANNERY) links ??= partners(town, fill);
    const operation = reading(town, b, fill[b.comp], links?.get(b.id));
    sites.set(b.id, operation);
    income += operation.income;
  }
  return income;
};

export interface IndustryPreview extends SiteOperation {
  readonly comp: number;
  readonly crew: number;
  readonly displacedId?: number; // Cannery currently paired with this farm
}

// Estimate a single lot after hiring at today's population, including its own
// slots in the market. Never insert the ghost or overwrite the live readings.
export function previewIndustry(town: Town, type: number, x: number, y: number): IndustryPreview | null {
  const def = BUILDINGS[type], { sim, world } = town;
  if (def?.kind !== 'ind' || world.canPlace(type, x, y)) return null;
  const comp = sim.networkAt(x, y, def.size);
  const { fill, netLabor, netJobs } = sampleMarket(world.buildings.values(), sim.compCount);
  if (comp >= 0) fill[comp] = Math.min(1, netLabor[comp] / (netJobs[comp] + def.jobs));
  const lot: Lot = { id: world.nextId, type, x, y, size: def.size, comp, road: comp >= 0, fire: 0, occ: def.jobs };
  const partnerId = type === BT.CANNERY ? partners(town, fill, lot).get(lot.id) : undefined;
  const result = { ...reading(town, lot, fill[comp], partnerId), comp, crew: crew(lot, fill[comp]) };
  if (partnerId !== undefined) {
    for (const [id, op] of sim.operations) {
      if (op.partnerId === partnerId && world.buildings.get(id)?.type === BT.CANNERY) return { ...result, displacedId: id };
    }
  }
  return result;
}
