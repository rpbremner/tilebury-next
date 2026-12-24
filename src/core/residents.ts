import { BT, BUILDINGS, buildingLock } from './catalog.ts';
import { networkOf, residentCapacity, seekersShare } from './economy.ts';
import { POINTS } from './effects.ts';
import { neighborhoodId } from './neighborhoods.ts';
import type { Building, Town } from './town.ts';

// The inspector's High and Add workplaces cutoffs. Jam frequency is descriptive
// only: at least half the observations in a completed month, not a growth rule.
export const HIGH_CRIME = 0.35;
export const JOB_ALERT = 0.1;
export const OFTEN_JAMMED = 0.5;

export interface StreetHistory {
  smokeMonths: number;
  jamShare: number | null;
}

export interface HomeReading extends StreetHistory {
  id: number;
  x: number;
  y: number;
  area: number;
  type: number;
  level: number;
  residents: number;
  capacity: number;
  network: number;
  shortOfJobs: boolean | null;
  smoke: number;
  park: boolean;
  view: boolean;
  shop: boolean;
  highCrime: boolean;
  noFireCover: boolean | null;
  burning: boolean | null;
  oftenJammed: boolean | null;
}

// A topic can have several interchangeable providers. A working one in a
// restored city is evidence of the service even if its tool is now locked.
export function serviceLocks(town: Town) {
  const present = new Set<number>();
  for (const b of town.world.buildings.values()) present.add(b.type);
  const allLocked = (types: number[]) => {
    if (types.some(type => present.has(type) || !buildingLock(type, town))) return '';
    return [...new Set(types.map(type => buildingLock(type, town)))].join(' ');
  };
  return {
    smoke: allLocked(Object.values(BT).filter(t => BUILDINGS[t].effects?.map === 'poll')),
    parks: allLocked([BT.PARK]), shops: allLocked([BT.SHOP, BT.MALL, BT.SUPERMARKET, BT.STOREFRONT]), fire: allLocked([BT.FIRE]),
  };
}

// Read once per report or month, never per frame. House growth, Commerce
// and the inspector all take shopping access from the same working stores.
export function readResidents(town: Town, history?: ReadonlyMap<number, StreetHistory>) {
  const { world, sim } = town, fires = town.settings.fires;
  const coverage = sim.houseCoverage(world.buildings.values(), sim.figures);
  const homes: HomeReading[] = [];
  const effects = { jobs: 0, smoke: 0, parks: 0, shops: 0, civic: 0, safety: 0, roads: 0 };
  let weight = 0, residents = 0;
  for (const b of world.buildings.values() as Iterable<Building>) {
    if (BUILDINGS[b.type].kind !== 'res') continue;
    const net = networkOf(sim.figures, b), near = coverage(b), f = sim.factorsFor(b);
    const past = history?.get(b.id), jamShare = b.road ? past?.jamShare ?? null : null, seeks = seekersShare(b.type) > 0;
    residents += b.occ;
    homes.push({
      id: b.id, x: b.x, y: b.y, area: neighborhoodId(world, b.x, b.y), type: b.type,
      level: b.house?.level ?? 0, residents: b.occ, capacity: residentCapacity(b), network: b.comp,
      shortOfJobs: net?.labor && seeks ? net.jobless >= JOB_ALERT : null,
      smoke: f.poll, smokeMonths: f.poll > 0 ? past?.smokeMonths ?? 0 : 0,
      park: near.park, view: Math.round(f.nature * POINTS.nature) > 0, shop: near.shop,
      highCrime: b.crime >= HIGH_CRIME, noFireCover: fires ? !near.fire : null,
      burning: fires ? b.fire > 0 : null, jamShare,
      oftenJammed: jamShare === null ? null : jamShare >= OFTEN_JAMMED,
    });

    // Attribute each signed inspector term exactly once, with the HUD's weight
    // for empty homes. These are contributions before limits, not another score.
    const w = Math.max(1, b.occ);
    weight += w;
    effects.jobs += w * (net && seeks ? POINTS.jobless * net.jobless : 0);
    effects.smoke += w * POINTS.poll * f.poll;
    effects.parks += w * (POINTS.park * f.park + POINTS.nature * f.nature);
    effects.shops += w * POINTS.shop * f.shop;
    effects.civic += w * POINTS.civic * f.civic;
    effects.safety += w * (POINTS.police * f.police + POINTS.fire * f.fire + POINTS.crime * f.crime
      + (b.fire > 0 ? POINTS.onFire : 0));
    effects.roads += w * (POINTS.traffic * f.traffic + (net ? 0 : POINTS.noRoad + (seeks ? POINTS.jobless : 0)));
  }
  if (weight) for (const key of Object.keys(effects) as (keyof typeof effects)[]) effects[key] /= weight;
  return { homes, residents, effects: weight ? effects : null, locks: serviceLocks(town) };
}

export type Residents = ReturnType<typeof readResidents>;
export type Problem = 'smoke' | 'jobs' | 'crime' | 'fire' | 'road' | 'jam' | 'park' | 'shop';

export function overlappingProblems({ homes, locks }: Residents) {
  const affected: HomeReading[] = [];
  const pairs = new Map<string, { area: number; left: Problem; right: Problem; homes: HomeReading[] }>();
  for (const h of homes) {
    const issues: Problem[] = [];
    if (!locks.smoke && h.smoke > 0) issues.push('smoke');
    if (h.shortOfJobs) issues.push('jobs');
    if (h.highCrime) issues.push('crime');
    if (!locks.fire && h.noFireCover) issues.push('fire');
    if (h.network < 0) issues.push('road');
    if (h.oftenJammed) issues.push('jam');
    if (!locks.parks && !h.park) issues.push('park');
    if (!locks.shops && !h.shop) issues.push('shop');
    if (issues.length < 2) continue;
    affected.push(h);
    for (let a = 0; a < issues.length - 1; a++) for (let b = a + 1; b < issues.length; b++) {
      const left = issues[a], right = issues[b], key = `${h.area}:${left}:${right}`;
      if (!pairs.has(key)) pairs.set(key, { area: h.area, left, right, homes: [] });
      pairs.get(key)!.homes.push(h);
    }
  }
  return { affected, pairs: [...pairs.values()].sort((a, b) => b.homes.length - a.homes.length || a.area - b.area) };
}
