import { HOUSE_LEVELS, type HouseLevel } from './catalog.ts';
import { LABOR_SHARE, type NetworkFigures } from './economy.ts';
import type { Building } from './town.ts';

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

type Jobs = Pick<NetworkFigures, 'labor' | 'jobs' | 'jobless'>;

// Reserve work for the extra residents before admitting another House on these roads.
function roomForGrowth(net: Jobs, extraPlaces: number): boolean {
  return net.jobs >= (net.labor + extraPlaces * LABOR_SHARE) * (1 - MAX_JOBLESS);
}

export function assessHouse(b: Pick<Building, 'occ' | 'happy' | 'fire'> & { house: HouseState },
                            near: Nearby, net: Jobs | null): HouseProgress {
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
      jobsForGrowth: !!net && roomForGrowth(net, HOUSE_LEVELS[target].capacity - current.capacity),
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
