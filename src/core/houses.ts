import { BT, HOUSE_LEVELS, type HouseLevel } from './catalog.ts';
import { LABOR_SHARE, networkOf, scaleTax, type NetworkFigures } from './economy.ts';
import type { ClosingMonth } from './scheduler.ts';
import type { Sim } from './sim.js';
import type { Building, Town } from './town.ts';

// Only this part belongs on the building. The checklist follows the neighborhood, even on pause.
export interface HouseState {
  readonly level: HouseLevel;
  readonly goodMonths: number;
  readonly badMonths: number;
}

export const NEW_HOUSE: HouseState = Object.freeze({ level: 1, goodMonths: 0, badMonths: 0 });
const MAX_JOBLESS = 0.15;
const DECLINE_MONTHS = 12;

export interface Nearby {
  readonly shop: boolean; // operating Shop or Shopping Mall, not an Office Tower
  readonly park: boolean;
  readonly police: boolean;
  readonly fire: boolean;
}

export type HouseCheck =
  | { key: 'road' | 'occupied' | 'notBurning' | keyof Nearby; met: boolean }
  | { key: 'happiness'; value: number; minimum: number; met: boolean }
  | { key: 'jobs'; jobless: number | null; maximum: number; met: boolean };

interface Requirements {
  readonly months: number;
  readonly checks: readonly HouseCheck[];
}

export interface HouseProgress extends HouseState {
  readonly capacity: number;
  readonly taxPerResident: number;
  readonly next: (Requirements & {
    readonly level: 2 | 3;
    readonly capacity: number;
    readonly taxPerResident: number;
    readonly jobsForGrowth: boolean;
  }) | null;
  readonly keep: Requirements | null;
}

type Jobs = Pick<NetworkFigures, 'labor' | 'jobs' | 'jobless'> & Partial<Pick<NetworkFigures, 'outside'>>;

// Reserve work for the extra residents before admitting another House on these roads.
function roomForGrowth(net: Jobs, extraPlaces: number): boolean {
  return net.jobs + (net.outside ?? 0) >= (net.labor + extraPlaces * LABOR_SHARE) * (1 - MAX_JOBLESS);
}

export function assessHouse(b: Pick<Building, 'occ' | 'happy' | 'fire'> & { house: HouseState },
                            near: Nearby, net: Jobs | null, reserved = 0): HouseProgress {
  const { level } = b.house, current = HOUSE_LEVELS[level];
  const happiness = (minimum: number): HouseCheck => ({
    key: 'happiness', value: b.happy, minimum, met: b.happy >= minimum,
  });
  const access: HouseCheck[] = [{ key: 'road', met: net !== null }, { key: 'notBurning', met: b.fire <= 0 }];
  const shop: HouseCheck = { key: 'shop', met: near.shop };
  const target = level === 1 ? 2 : 3;
  const checks: HouseCheck[] = [
    ...access, { key: 'occupied', met: b.occ > 0 }, happiness(target === 2 ? 60 : 72), shop,
    { key: 'jobs', jobless: net?.jobless ?? null, maximum: MAX_JOBLESS,
      met: !!net && net.jobs > 0 && net.jobless <= MAX_JOBLESS },
  ];
  if (target === 3) checks.push({ key: 'park', met: near.park }, { key: 'police', met: near.police }, { key: 'fire', met: near.fire });
  return {
    ...b.house, ...current,
    next: level === 3 ? null : {
      level: target, ...HOUSE_LEVELS[target], months: target === 2 ? 6 : 12, checks,
      jobsForGrowth: !!net && roomForGrowth(net, reserved + HOUSE_LEVELS[target].capacity - current.capacity),
    },
    keep: level === 1 ? null : {
      months: DECLINE_MONTHS,
      checks: level === 2 ? [...access, happiness(45)] : [...access, happiness(57), shop],
    },
  };
}

// The town can defer an otherwise ready House. It keeps its place in line while it qualifies.
export function afterHouseMonth(p: HouseProgress, slotAvailable = true): HouseState {
  const goodMonths = p.next?.checks.every(c => c.met) ? p.goodMonths + 1 : 0;
  const badMonths = p.keep?.checks.some(c => !c.met) ? p.badMonths + 1 : 0;
  if (p.keep && badMonths >= p.keep.months) return { ...NEW_HOUSE, level: p.level === 3 ? 2 : 1 };
  if (p.next && goodMonths >= p.next.months && p.next.jobsForGrowth && slotAvailable) {
    return { ...NEW_HOUSE, level: p.next.level };
  }
  return { level: p.level, goodMonths, badMonths };
}

function isHouse(b: Readonly<Building>): b is Readonly<Building> & { house: HouseState } {
  return b.type === BT.HOUSE && !!b.house;
}

// Read the live checklist without counting another month, moving people or settling a bill.
export function houseProgress(town: Town, b: Readonly<Building>): HouseProgress | null {
  if (!isHouse(b)) return null;
  const { sim, world } = town;
  const nearby = sim.houseCoverage(world.buildings.values(), sim.figures, b);
  const p = assessHouse(b, nearby(b), networkOf(sim.figures, b));
  const rate = town.taxRate;
  if (rate === 'normal') return p;
  return { ...p, taxPerResident: scaleTax(p.taxPerResident, rate),
    next: p.next && { ...p.next, taxPerResident: scaleTax(p.next.taxPerResident, rate) } };
}

export function planHouses(close: ClosingMonth, sim: Sim) {
  const houses = close.sites.filter(isHouse);
  const nearby = sim.houseCoverage(close.sites, close.figures);
  const reserved = new Uint32Array(close.figures.networks.length);
  const changes: { id: number; house: HouseState }[] = [];
  let slots = Math.max(3, Math.floor(houses.length * 0.05));
  // Stable sort preserves the scheduler's tile order on ties. Passing over a street
  // with too few jobs shouldn't cost a different street its chance to grow.
  houses.sort((a, b) => b.house.goodMonths - a.house.goodMonths);
  for (const b of houses) {
    const p = assessHouse(b, nearby(b), networkOf(close.figures, b), reserved[b.comp]);
    const house = afterHouseMonth(p, slots > 0);
    if (house.level > p.level) {
      slots--;
      reserved[b.comp] += HOUSE_LEVELS[house.level].capacity - p.capacity;
    }
    if (p.level !== house.level || p.goodMonths !== house.goodMonths || p.badMonths !== house.badMonths) {
      changes.push({ id: b.id, house });
    }
  }
  if (!changes.length) return;

  return (town: Town) => {
    let changed = false, moved = false;
    for (const { id, house } of changes) {
      const b: Building = town.world.buildings.get(id);
      if (b.house!.level !== house.level) {
        town.sealBuilding(id);
        changed = true;
        const capacity = HOUSE_LEVELS[house.level].capacity;
        if (b.occ > capacity) { b.occ = capacity; moved = true; }
      }
      b.house = house;
    }
    if (changed) {
      town.world.version++;
      if (moved) town.sim.rebuildTrips();
      town.sim.refresh(); // the closing bill is already paid; show the new forecast
    }
    return changed;
  };
}
