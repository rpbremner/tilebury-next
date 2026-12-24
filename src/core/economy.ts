/* The town's economy as the simulation reads it: homes and labor, jobs and workers, demand, and
   the month's bill, for the whole town and for each road network. Workers can only take jobs on
   their own road network, so each network is a job market of its own, and a town split into
   unconnected parts has several.

   Sim.step samples the market at the start of every tick, before anyone moves in or out
   (sampleMarket), staffs the workplaces from that sample, then quotes the month's bill from the
   same population and the workers after staffing (quoteBill). What it read becomes the town's
   figures (Sim.figures). The simulation also refreshes them, without advancing time, whenever it
   rebuilds the road networks (figuresNow), so that a building's network number always indexes
   them. Reading the figures never advances time, draws a random number or changes the town. */
import { clamp } from './util.js';
import { BT, HOUSE_LEVELS, type BuildingDef, type HouseLevel } from './catalog.ts';
import { BRIDGE_UPKEEP, BUILDINGS, ROAD_UPKEEP, TAX_PER_RESIDENT, TAX_PER_WORKER } from './config.js';
import type { FarmState } from './farms.ts';
import { baseIndustryIncome, quoteIndustry } from './industry.ts';
import { quoteMatches } from './matches.ts';
import { quoteServices } from './services.ts';
import { pollinated, quoteVisits } from './visits.ts';
import type { Operations } from './operations.ts';
import type { Town } from './town.ts';

// Share of residents who look for work.
export const LABOR_SHARE = 0.55;

// What the economy reads from a building. comp is its road network (Building.comp).
export interface MarketBuilding {
  readonly id?: number;
  readonly type: number;
  readonly house?: { readonly level: HouseLevel };
  readonly farm?: Pick<FarmState, 'stage'>;
  readonly occ: number;
  readonly road: boolean;
  readonly fire: number;
  readonly comp: number;
}

type Home = Pick<MarketBuilding, 'type' | 'house'>;

export function residentCapacity(b: Home): number {
  return b.type === BT.HOUSE && b.house ? HOUSE_LEVELS[b.house.level].capacity : BUILDINGS[b.type].residents ?? 0;
}

export function residentTaxRate(b: Home): number {
  if (b.type === BT.HOUSE && b.house) return HOUSE_LEVELS[b.house.level].taxPerResident;
  const def: BuildingDef = BUILDINGS[b.type];
  return def.kind === 'res' ? def.tax ?? TAX_PER_RESIDENT : TAX_PER_RESIDENT;
}

// Residents of this home who look for work. Retired people don't.
export function seekersShare(type: number): number {
  const def: BuildingDef = BUILDINGS[type];
  return def.kind === 'res' ? def.seekers ?? LABOR_SHARE : 0;
}

// Happiness points on the target, not an instant change to measured happiness.
export const TAX_RATES = {
  low: { label: 'Low', percent: 80, happiness: 10 },
  normal: { label: 'Normal', percent: 100, happiness: 0 },
  high: { label: 'High', percent: 120, happiness: -10 },
} as const;
export type TaxRate = keyof typeof TAX_RATES;

export function scaleTax(amount: number, rate: TaxRate): number {
  return amount * TAX_RATES[rate].percent / 100;
}

// People fed per month at today's pace, not an inventory or part of the town's bill.
export interface FoodBalance {
  readonly local: number;
  readonly imports: number;
  readonly surplus: number;
}

export function farmCapacity(def: BuildingDef): number {
  return def.kind === 'farm' ? def.size * def.size * def.food : 0;
}

// Same working test as growth and trading. Use the fill of the farm's own roads.
// Bees from a working Bee Yard add a quarter to a field's harvest.
export const BEE_HARVEST = 1.25;
export function farmFood(b: MarketBuilding, fill: number, bees = false): number {
  if (!b.farm || !hasStaff(b, fill)) return 0;
  return Math.round(farmCapacity(BUILDINGS[b.type]) * b.farm.stage / 2 * (bees ? BEE_HARVEST : 1));
}

export function foodBalance(pop: number, local: number): FoodBalance {
  return Object.freeze({ local, imports: Math.max(0, pop - local), surplus: Math.max(0, local - pop) });
}

// Demand for homes (r), agriculture (a), commerce (c) and industry (i), each from -1 to 1.
//   r = (jobs + jobs out of town - labor + 24) / (20 + 0.3 labor)
//   a = (pop - local food) / max(pop, one small harvest), neutral in an empty town
//   c = (0.25 pop - commerce jobs + 8) / (12 + 0.1 pop), raised by unmet shopping access
//   i = (0.3 pop - industry jobs + 8) / (12 + 0.1 pop)
export interface Demand {
  readonly r: number;
  readonly a: number;
  readonly c: number;
  readonly i: number;
}

// One road network's job market.
export interface NetworkFigures {
  readonly residents: number;  // people living in its homes
  readonly labor: number;      // of them, those who look for work
  readonly jobs: number;       // job slots at its workplaces that aren't burning
  readonly outside: number;    // jobs in other towns that its Coach Stations can reach
  readonly workers: number;    // people working at its workplaces
  readonly fill: number;       // how full its labor can make its jobs: labor / jobs, at most 1; 0 without jobs
  readonly jobless: number;    // share of its labor that neither its jobs nor other towns' can take, at least 0; 0 without labor
}

// The town's figures. The totals cover the whole town, and networks[b.comp] is the job market of
// building b's own road network (none when b.comp is -1: no road).
//
// After a tick they are what that tick read: the market before anyone moved, the workers after
// staffing, and the bill from both, so a month close pays income - upkeep. After a change with no
// tick since (an edit, a building burning down, a load or a new city), they are the same figures
// for the town as it stands: the market the next tick will start from, and the workers at work now.
export interface TownFigures extends Bill {
  readonly pop: number;        // residents, in homes with or without a road
  readonly cap: number;        // room in all homes
  readonly labor: number;      // residents who look for work, on every road network
  readonly jobs: number;       // job slots at workplaces with a road that aren't burning, of every kind
  readonly outside: number;    // jobs in other towns within reach by coach, taken only when none are left here
  readonly comJobs: number;    // of those, in commerce: shops, office towers and malls
  readonly retailGap: Readonly<{ homes: number; residents: number }> | null; // null for location-free samples
  readonly indJobs: number;    // of those, in industry
  readonly workers: number;    // people at work, with any still leaving a workplace that lost its road or caught fire
  readonly unemp: number;      // share of the labor that no job on its own road network can take
  readonly food: FoodBalance;
  readonly demand: Demand;
  readonly networks: readonly NetworkFigures[];
}

// The market at one moment, by network as well as in total: what Sim.step staffs the town from.
export interface Market {
  readonly pop: number;
  readonly residentTax: number;     // before anyone moves; round only the combined bill
  readonly cap: number;
  readonly jobs: number;
  readonly outside: number;
  readonly comJobs: number;
  readonly indJobs: number;
  readonly labor: number;
  readonly unemp: number;
  readonly demand: Pick<Demand, 'r' | 'c' | 'i'>; // A depends on workers after staffing
  readonly upkeep: number;          // of buildings only; quoteBill adds roads and bridges
  readonly residents: Float64Array; // by road network, as the other arrays
  readonly netLabor: Float64Array;
  readonly netJobs: Float64Array;
  readonly netOutside: Float64Array;
  readonly fill: Float64Array;
  readonly jobless: Float64Array;
}

export interface Bill {
  // Only while Budget has a working Town Hall. Keep the sampled, unscaled
  // base so all three options use exactly this bill, even after move-ins.
  readonly tax?: { readonly rate: TaxRate; readonly base: number };
  readonly residentTaxes: number;
  readonly workerTaxes: number;
  readonly operatingIncome: number;
  readonly income: number;
  readonly upkeep: number;
}

// The numerator of C or I. With zero jobs supplied this is the target shown
// beside the actual job count, even when the bar itself has hit its limit.
export function jobGap(bar: 'c' | 'i', pop: number, jobs: number): number {
  return (bar === 'c' ? 0.25 : 0.3) * pop - jobs + 8;
}

// Jobs in other towns that one fully staffed Coach Station can reach.
export const COACH_SEATS = 120;

// Samples the market among buildings on a town with this many road networks. A Coach Station
// needs one of the networks in `edges`, whose roads reach the edge of the map.
export function sampleMarket(buildings: Iterable<MarketBuilding>, networks: number, edges?: ReadonlySet<number>): Market {
  const residents = new Float64Array(networks), labor = new Float64Array(networks), jobs = new Float64Array(networks);
  const outside = new Float64Array(networks), coaches: MarketBuilding[] = [];
  let pop = 0, cap = 0, residentTax = 0, jobsTotal = 0, comJobs = 0, indJobs = 0, upkeep = 0;
  for (const b of buildings) {
    const def: BuildingDef = BUILDINGS[b.type];
    upkeep += def.upkeep || 0;
    if (def.kind === 'res') {
      pop += b.occ;
      cap += residentCapacity(b);
      residentTax += b.occ * residentTaxRate(b);
      if (b.comp >= 0) {
        residents[b.comp] += b.occ;
        labor[b.comp] += b.occ * seekersShare(b.type);
      }
    } else if (def.jobs && b.road && b.fire <= 0) {
      jobsTotal += def.jobs;
      jobs[b.comp] += def.jobs;
      if (def.kind === 'com') comJobs += def.jobs;
      else if (def.kind === 'ind') indJobs += def.jobs;
      if (b.type === BT.COACH_STATION && edges?.has(b.comp)) coaches.push(b);
    }
  }
  const fill = new Float64Array(networks), jobless = new Float64Array(networks);
  for (let c = 0; c < networks; c++) fill[c] = jobs[c] > 0 ? Math.min(1, labor[c] / jobs[c]) : 0;
  // Drivers on their way home after a road was cut take nobody to work.
  for (const b of coaches) outside[b.comp] += Math.round(COACH_SEATS * Math.min(b.occ, staffTarget(b, fill[b.comp])) / BUILDINGS[b.type].jobs!);
  let laborTotal = 0, out = 0, outsideTotal = 0;
  for (let c = 0; c < networks; c++) {
    const idle = Math.max(0, labor[c] - jobs[c] - outside[c]);
    jobless[c] = labor[c] > 0 ? idle / labor[c] : 0;
    laborTotal += labor[c];
    outsideTotal += outside[c];
    out += idle;
  }
  const demand = {
    r: clamp((jobsTotal + outsideTotal - laborTotal + 24) / (20 + 0.3 * laborTotal), -1, 1),
    c: clamp(jobGap('c', pop, comJobs) / (12 + 0.1 * pop), -1, 1),
    i: clamp(jobGap('i', pop, indJobs) / (12 + 0.1 * pop), -1, 1),
  };
  return {
    pop, cap, residentTax, jobs: jobsTotal, outside: outsideTotal, comJobs, indJobs, labor: laborTotal, unemp: laborTotal > 0 ? out / laborTotal : 0,
    demand, upkeep, residents, netLabor: labor, netJobs: jobs, netOutside: outside, fill, jobless,
  };
}

function bill(base: number, workers: number, operatingIncome: number, upkeep: number, rate?: TaxRate): Bill {
  const residentTaxes = scaleTax(base, rate ?? 'normal'), workerTaxes = scaleTax(workers * TAX_PER_WORKER, rate ?? 'normal');
  const income = Math.round(residentTaxes + workerTaxes + operatingIncome);
  const totals = { residentTaxes, workerTaxes, operatingIncome, income, upkeep };
  return rate ? { ...totals, tax: Object.freeze({ rate, base }) } : totals;
}

// Operating income, like taxes on workers, comes from staff after hiring.
export function quoteBill(market: Market, workers: number, roads: number, bridges: number, operatingIncome = 0, rate?: TaxRate): Bill {
  const upkeep = Math.round(market.upkeep + roads * ROAD_UPKEEP + bridges * (BRIDGE_UPKEEP - ROAD_UPKEEP));
  return bill(market.residentTax, workers, operatingIncome, upkeep, rate);
}

export function taxChoices(f: TownFigures) {
  if (!f.tax) return [];
  const { base } = f.tax;
  return (Object.keys(TAX_RATES) as TaxRate[]).map(rate => {
    const quote = bill(base, f.workers, f.operatingIncome, f.upkeep, rate);
    return { rate, ...TAX_RATES[rate], ...quote, net: quote.income - quote.upkeep };
  });
}

export function withTaxRate(f: TownFigures, rate: TaxRate): TownFigures {
  if (!f.tax || f.tax.rate === rate || typeof rate !== 'string' || !Object.hasOwn(TAX_RATES, rate)) return f;
  return Object.freeze({ ...f, ...bill(f.tax.base, f.workers, f.operatingIncome, f.upkeep, rate) });
}

// The figures from a market, its workers (staffed: those at each network's workplaces) and its
// bill. Frozen, so that a reader can keep them.
export function townFigures(market: Market, workers: number, staffed: Float64Array, bill: Bill, local: number,
                            retailGap: TownFigures['retailGap'] = null): TownFigures {
  const networks: NetworkFigures[] = [];
  for (let c = 0; c < market.fill.length; c++) {
    networks.push(Object.freeze({
      residents: market.residents[c], labor: market.netLabor[c], jobs: market.netJobs[c], outside: market.netOutside[c],
      workers: staffed[c], fill: market.fill[c], jobless: market.jobless[c],
    }));
  }
  const { pop, demand: { r, i } } = market;
  // An Office can fill the job target, not a neighborhood's need for shops.
  // Keep a surplus visible when every resident already has a working store.
  const c = retailGap?.residents && pop ? Math.max(market.demand.c, retailGap.residents / pop) : market.demand.c;
  const a = pop ? clamp((pop - local) / Math.max(pop, farmCapacity(BUILDINGS[BT.CROP_FARM_2])), -1, 1) : 0;
  return Object.freeze({
    pop: market.pop, cap: market.cap, labor: market.labor, jobs: market.jobs, outside: market.outside, comJobs: market.comJobs,
    indJobs: market.indJobs, workers, unemp: market.unemp, food: foodBalance(pop, local), retailGap,
    demand: Object.freeze({ r, a, c, i }),
    ...bill, networks: Object.freeze(networks),
  });
}

// Use the tick's original market after hiring, or sample now for a paused forecast.
// Supply the town for real lots. Location-free market examples can earn the base
// return, but cannot establish a farm link, hillside, edge exit or waterfront.
export function figuresNow(
  buildings: ReadonlyMap<number, MarketBuilding>, networks: number | Market, roads: number, bridges: number,
  town?: Town, sites: Operations = new Map(),
): TownFigures {
  const market = typeof networks === 'number' ? sampleMarket(buildings.values(), networks, town?.sim.edgeNetworks) : networks;
  const staffed = new Float64Array(market.fill.length);
  const bees = town?.sim.comp ? pollinated(town, market.fill) : undefined;
  let workers = 0, operatingIncome = 0, local = 0, homes = 0, residents = 0;
  let rate: TaxRate | undefined;
  sites.clear();
  for (const b of buildings.values()) {
    const def = BUILDINGS[b.type];
    if (def.kind === 'res') {
      if (town?.sim.maps && b.occ && b.id !== undefined && !town.sim.hasShopping(town.world.buildings.get(b.id))) {
        homes++;
        residents += b.occ;
      }
      continue;
    }
    if (!def.jobs) continue;
    workers += b.occ;
    if (b.comp >= 0) staffed[b.comp] += b.occ;
    if (town && b.type === BT.TOWNHALL && b.id !== undefined) {
      const open = hasStaff(b, market.fill[b.comp]);
      sites.set(b.id, { state: open ? 'open' : 'closed', income: 0, potential: 0 });
      if (open && town.mode === 'budget') rate = town.taxPreference;
    }
    if (b.farm) local += farmFood(b, market.fill[b.comp], bees?.has(b.id!));
    if (def.kind === 'outcome' && def.income && hasStaff(b, market.fill[b.comp])) operatingIncome += def.income;
    if (!town && def.kind === 'ind') operatingIncome += baseIndustryIncome(b, market.fill[b.comp]);
  }
  if (town) {
    operatingIncome += quoteIndustry(town, market.fill, sites);
    operatingIncome += quoteServices(town, market.fill, sites);
    operatingIncome += quoteVisits(town, market.fill, sites, market, local);
    operatingIncome += quoteMatches(town, market.fill, sites);
  }
  return townFigures(market, workers, staffed, quoteBill(market, workers, roads, bridges, operatingIncome, rate),
    local, town?.sim.maps ? Object.freeze({ homes, residents }) : null);
}

// The job market of a building's own road network, or null when it has no road.
export function networkOf(figures: TownFigures, b: { readonly comp: number }): NetworkFigures | null {
  return b.comp >= 0 ? figures.networks[b.comp] ?? null : null;
}

// The workers a workplace is staffing toward, given how full its road network's labor can make its
// jobs (NetworkFigures.fill): none without a road or while it burns. Each tick moves its staff a
// tenth of its jobs toward this, so a workplace below it is still filling, and one that has reached
// it below its jobs is short of workers. For the inspector: staffTarget(b, networkOf(figures, b)?.fill ?? 0).
export function staffTarget(b: MarketBuilding, fill: number): number {
  return b.road && b.fire <= 0 ? Math.round((BUILDINGS[b.type].jobs ?? 0) * fill) : 0;
}

// A few workers may still be leaving after their street was cut.
export function hasStaff(b: MarketBuilding, fill: number): boolean {
  return b.occ > 0 && b.comp >= 0 && staffTarget(b, fill) > 0;
}
