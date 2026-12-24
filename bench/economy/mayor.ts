/* Simulated mayors who play whole Budget games. They see what a player sees: the demand bars,
   happiness, crime, the shopping gap and the placement previews. They pick sensible sites, give
   themselves a few commands a month, and save up when they can't afford what they want next.
   Styles differ in what they like to build, not in how well they understand the game. */
import { BT, BUILDINGS, buildingLock, type BuildingDef } from '../../src/core/catalog.ts';
import { TAX_PER_RESIDENT, TAX_PER_WORKER } from '../../src/core/config.js';
import { farmCapacity, LABOR_SHARE, residentCapacity } from '../../src/core/economy.ts';
import { POINTS } from '../../src/core/effects.ts';
import { INDUSTRY_INCOME, previewIndustry } from '../../src/core/industry.ts';
import { influenceFor } from '../../src/core/local-effects.ts';
import { PICKY, previewHappiness, previewNeeds } from '../../src/core/homes.ts';
import { previewAccess, programs } from '../../src/core/service-access.ts';
import { previewService } from '../../src/core/services.ts';
import type { Building, Drag, Town } from '../../src/core/town.ts';
import { clamp, mulberry32 } from '../../src/core/util.js';
import { darkness, isQuoted, previewVisit, type VisitUse } from '../../src/core/visits.ts';
import { ON_SHORE } from '../../src/core/world.js';
import { Ground, type Lot, type Zone } from './ground.ts';

type Wish = readonly [type: number, residents: number];

export interface Style {
  readonly name: string;
  readonly about: string;
  readonly homes: Readonly<Record<'house' | 'apartment' | 'tower', number>>; // shares of new capacity
  readonly mixed: number;      // how often it looks for a lot that suits one of the newer homes first
  readonly commerce: number;   // how strongly this mayor answers the C bar, against the I bar
  readonly industry: number;
  readonly specials: boolean;  // tries the other industrial buildings, not only the Factory
  readonly mall: boolean;
  readonly food: number;       // share of residents to feed from local farms
  readonly mood: number;       // happiness below which parks and civic buildings come first
  readonly wishes: readonly Wish[]; // wanted for their own sake, from this many residents
  readonly wishEvery: number;  // growth commands between wishes
}

const everything: readonly Wish[] = [
  [BT.TOWNHALL, 300], [BT.STOREFRONT, 300], [BT.DINER, 300], [BT.ORCHARD, 320], [BT.CLINIC, 350], [BT.PUBLIC_POOL, 400],
  [BT.APIARY, 420], [BT.LIBRARY, 450], [BT.FARMERS_MARKET, 500], [BT.TOWN_PLAZA, 500], [BT.GAS_STATION, 600], [BT.SPORTS_FIELD, 700],
  [BT.WOODLAND_PARK, 1100], [BT.SCHOOL, 1100], [BT.COURTYARD, 1150], [BT.ART_SCHOOL, 1200], [BT.SUPERMARKET, 1200],
  [BT.BUS_DEPOT, 1300], [BT.AMPHITHEATER, 1300], [BT.MOVIE_THEATER, 1300], [BT.RETIREMENT, 1400], [BT.FISH_FARM, 1400],
  [BT.STADIUM, 1500], [BT.COACH_STATION, 1800], [BT.CITY_MUSEUM, 2600], [BT.VINEYARD, 2600], [BT.CORN_MAZE, 2600],
  [BT.NIGHTCLUB, 2700], [BT.WATERFRONT, 2700], [BT.BOARDWALK, 2800], [BT.HOTEL, 2900], [BT.OBSERVATORY, 3000],
  [BT.GREENHOUSE, 5100], [BT.HOSPITAL, 5100], [BT.METRO_STATION, 5200], [BT.UNIVERSITY, 5300], [BT.BROADCAST_CENTER, 5400],
  [BT.COMMUTER_TOWER, 5500], [BT.OPERA_HOUSE, 10000], [BT.PENTHOUSE, 10000], [BT.HEADQUARTERS, 10000],
];

export const STYLES = {
  steady: {
    name: 'Steady', about: 'Follows the demand bars, mixes homes and adds services as the town grows.',
    homes: { house: 0.3, apartment: 0.7, tower: 0 }, mixed: 0.3, commerce: 1, industry: 1, specials: true, mall: false, food: 0.3, mood: 60,
    wishes: [[BT.TOWNHALL, 400], [BT.CLINIC, 600], [BT.PUBLIC_POOL, 700], [BT.LIBRARY, 900], [BT.SCHOOL, 1300], [BT.STADIUM, 2200],
      [BT.HOSPITAL, 5000], [BT.UNIVERSITY, 5000], [BT.OPERA_HOUSE, 10000]],
    wishEvery: 8,
  },
  cozy: {
    name: 'Cozy streets', about: 'Rows of Houses with shops, parks and cover so that they grow into Townhouses.',
    homes: { house: 0.85, apartment: 0.15, tower: 0 }, mixed: 0.15, commerce: 1.3, industry: 0.8, specials: true, mall: false, food: 0.2, mood: 70,
    wishes: [[BT.TOWNHALL, 250], [BT.TOWN_PLAZA, 300], [BT.LIBRARY, 400], [BT.CLINIC, 450], [BT.SPORTS_FIELD, 500], [BT.SCHOOL, 1100],
      [BT.BOARDWALK, 2500], [BT.OBSERVATORY, 2500]],
    wishEvery: 8,
  },
  dense: {
    name: 'Dense center', about: 'Apartments and offices, with services only when something goes wrong.',
    homes: { house: 0, apartment: 1, tower: 0 }, mixed: 0.4, commerce: 2, industry: 0.5, specials: false, mall: false, food: 0, mood: 50,
    wishes: [[BT.TOWNHALL, 800], [BT.COACH_STATION, 1500], [BT.METRO_STATION, 5000]], wishEvery: 14,
  },
  skyline: {
    name: 'Skyline', about: 'High-Rises, offices and malls around plazas and big parks.',
    homes: { house: 0, apartment: 0.25, tower: 0.75 }, mixed: 0.4, commerce: 2, industry: 0.6, specials: false, mall: true, food: 0, mood: 60,
    wishes: [[BT.TOWNHALL, 400], [BT.TOWN_PLAZA, 500], [BT.WOODLAND_PARK, 1100], [BT.STADIUM, 1500], [BT.CITY_MUSEUM, 2600], [BT.HOTEL, 2800],
      [BT.METRO_STATION, 5000], [BT.OPERA_HOUSE, 10000], [BT.HEADQUARTERS, 10000]],
    wishEvery: 6,
  },
  works: {
    name: 'Mill town', about: 'Industry first, on every kind of site it can find.',
    homes: { house: 0.3, apartment: 0.7, tower: 0 }, mixed: 0.1, commerce: 0.5, industry: 2, specials: true, mall: false, food: 0.3, mood: 50,
    wishes: [[BT.TOWNHALL, 700], [BT.CLINIC, 900], [BT.BUS_DEPOT, 1300], [BT.HOSPITAL, 5000]], wishEvery: 10,
  },
  farms: {
    name: 'Farm country', about: 'Grows its own food, with room for flocks, a market and a cannery.',
    homes: { house: 0.6, apartment: 0.4, tower: 0 }, mixed: 0.15, commerce: 1, industry: 1, specials: true, mall: false, food: 1, mood: 60,
    wishes: [[BT.FARMERS_MARKET, 300], [BT.APIARY, 400], [BT.TOWNHALL, 500], [BT.PUBLIC_POOL, 700], [BT.WOODLAND_PARK, 1100],
      [BT.SUPERMARKET, 1200], [BT.VINEYARD, 2500], [BT.CORN_MAZE, 2500]],
    wishEvery: 8,
  },
  collector: {
    name: 'Collector', about: 'Wants one of everything as soon as it unlocks.',
    homes: { house: 0.4, apartment: 0.6, tower: 0 }, mixed: 0.3, commerce: 1, industry: 1, specials: true, mall: true, food: 0.4, mood: 60,
    wishes: everything, wishEvery: 3,
  },
} as const satisfies Record<string, Style>;
export type StyleId = keyof typeof STYLES;

export type Reason = 'homes' | 'jobs' | 'shops' | 'safety' | 'mood' | 'spare' | 'food' | 'wish';
export interface Purchase { month: number; why: Reason; type: number; count: number; cost: number; streets: number }
export interface Want { why: Reason; type: number; count: number }

interface Home { b: Building; tile: number; x: number; y: number; cap: number }

const def = (type: number): BuildingDef => BUILDINGS[type];
const SMOKE = [BT.FACTORY, BT.CEMENT_WORKS] as readonly number[];
const AMENITIES = [BT.PARK, BT.TOWN_PLAZA, BT.SPORTS_FIELD, BT.WOODLAND_PARK, BT.TOWNHALL, BT.STADIUM, BT.CLINIC, BT.LIBRARY, BT.SCHOOL,
  BT.ART_SCHOOL, BT.PUBLIC_POOL, BT.CITY_MUSEUM, BT.AMPHITHEATER, BT.FARMERS_MARKET, BT.BUS_DEPOT, BT.HOSPITAL, BT.BOARDWALK,
  BT.OBSERVATORY, BT.OPERA_HOUSE, BT.UNIVERSITY] as readonly number[];
const ONCE = [BT.TOWNHALL, BT.STADIUM, BT.OBSERVATORY, BT.OPERA_HOUSE] as readonly number[];
const NEW_HOMES = [BT.STOREFRONT, BT.COURTYARD, BT.RETIREMENT, BT.WATERFRONT, BT.COMMUTER_TOWER, BT.PENTHOUSE] as const;
const HOME_WISHES: Readonly<Record<number, readonly number[]>> = {
  [BT.COURTYARD]: [BT.SCHOOL, BT.LIBRARY], [BT.RETIREMENT]: [BT.CLINIC, BT.HOSPITAL],
  [BT.COMMUTER_TOWER]: [BT.BUS_DEPOT, BT.METRO_STATION, BT.COACH_STATION],
};
const NEW_BUSINESSES = [BT.GAS_STATION, BT.DINER, BT.SUPERMARKET, BT.MOVIE_THEATER, BT.NIGHTCLUB, BT.HOTEL, BT.BROADCAST_CENTER,
  BT.HEADQUARTERS] as const;
const FARMS = [BT.CROP_FARM_2, BT.LIVESTOCK_FARM_3, BT.CROP_FARM_3, BT.LIVESTOCK_FARM_2, BT.CROP_FARM_4, BT.LIVESTOCK_FARM_4,
  BT.ORCHARD, BT.APIARY, BT.FISH_FARM, BT.VINEYARD, BT.CORN_MAZE, BT.GREENHOUSE] as const;

export class Mayor {
  readonly town: Town;
  readonly style: Style;
  readonly ground: Ground;
  readonly bought: Purchase[] = [];
  waiting: Want | null = null;
  made = 0;                        // commands given this month
  private pace = 2;                // commands in a usual month
  private readonly draw: () => number;
  private readonly slack: number;  // how far from the best site a pick may stray
  private month = 0;
  private growth = 0;              // growth commands since the last wish
  private lastMood = -9;
  private lastSpare = 0;
  private readonly later = new Map<number, number>(); // types with no good site or price yet, and when to look again
  private homes: Home[] = [];

  constructor(town: Town, style: Style, seed: number, slack = 0, earlier?: Ground) {
    this.town = town;
    this.style = style;
    this.slack = slack;
    this.draw = mulberry32(seed ^ 0x4d41594f);
    this.ground = new Ground(town, earlier);
  }

  // Places some of one building as this mayor would, for a controlled comparison.
  tryOut(type: number, count: number): Purchase | null {
    this.look();
    const first = this.bought.length;
    let left = count;
    while (left > 0) {
      const before = this.bought.length;
      this.later.delete(type);
      this.act({ why: 'wish', type, count: left });
      if (this.bought.length === before) break;
      left -= this.bought.at(-1)!.count;
    }
    const made = this.bought.slice(first);
    if (left > 0 || !made.length) return null;
    return { month: 0, why: 'wish', type, count, cost: made.reduce((a, p) => a + p.cost, 0), streets: made.reduce((a, p) => a + p.streets, 0) };
  }

  // Puts something where its roads reach this home, as someone building the two together would.
  tryNear(type: number, home: Building): boolean {
    const { town } = this, reach = programs[type]?.reach, { size, key, needsRoad } = def(type);
    const near = this.ground.lots(type, size, needsRoad, ['town', 'mixed'])
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y)).slice(0, 30);
    const lot = near.find(({ x, y }) => reach === undefined
      || [...previewAccess(town, type, x, y)?.stops ?? []].some(([b, steps]) => b.id === home.id && steps <= reach));
    return !!lot && !!town.commit({ tool: key, sx: lot.x, sy: lot.y, ex: lot.x, ey: lot.y });
  }

  private count(type: number): number {
    let k = 0;
    for (const b of this.town.world.buildings.values()) if (b.type === type) k++;
    return k;
  }

  private look(): void {
    const { world, sim } = this.town;
    this.homes = [];
    for (const b of world.buildings.values() as Iterable<Building>) {
      if (def(b.type).kind !== 'res') continue;
      const tile = sim.centre(b);
      this.homes.push({ b, tile, x: tile % world.n + 0.5, y: Math.floor(tile / world.n) + 0.5, cap: residentCapacity(b) });
    }
  }

  // ---- What this mayor wants next -------------------------------------------------------------

  // Growth keeps jobs level with the workers its homes will hold once they fill at today's mood.
  private grow(): Want {
    const { figures: f, stats } = this.town.sim, { homes, style } = this;
    const cap = homes.reduce((sum, h) => sum + h.cap, 0), mood = stats.happy ?? 60;
    const labor = LABOR_SHARE * cap * Math.min(1, 0.2 + 0.85 * mood / 100), short = labor - f.jobs;
    if (short > Math.max(6, 0.03 * labor)) return this.jobs(short);
    const room = Math.max(24, f.jobs * 0.2 - short) / LABOR_SHARE;
    const newer = this.draw() < style.mixed ? this.newHome(room) : null;
    if (newer) return newer;
    const share = { house: 0, apartment: 0, tower: 0 };
    for (const { b, cap } of homes) share[b.type === BT.HOUSE ? 'house' : b.type === BT.TOWER ? 'tower' : 'apartment'] += cap;
    const kinds = Object.keys(share) as (keyof typeof share)[];
    const lag = (k: keyof typeof share) => style.homes[k] - (cap ? share[k] / cap : 0);
    const type = { house: BT.HOUSE, apartment: BT.APARTMENT, tower: BT.TOWER };
    const pick = kinds.filter(k => style.homes[k] > 0 && !this.blocked(type[k])).sort((a, b) => lag(b) - lag(a))[0];
    // Someone with money to spare stops filling rows of small lots and builds upward.
    const upward = this.rich && f.pop > 900 && style.homes.house < 0.5 && !this.blocked(BT.TOWER);
    if (upward || (pick === 'tower' && f.pop > 150)) return { why: 'homes', type: BT.TOWER, count: 1 };
    if (pick === 'house') return { why: 'homes', type: BT.HOUSE, count: Math.min(8, Math.max(3, Math.ceil(room / 9))) };
    return { why: 'homes', type: BT.APARTMENT, count: Math.min(4, Math.max(1, Math.ceil(room / 60))) };
  }

  // More in hand than half a year of income: what's scarce is the player's time, not money.
  private get rich(): boolean {
    return this.town.funds > this.reserve + 6 * this.town.sim.figures.income;
  }

  // Money that would only pile up: what each command has to spend from the monthly surplus, or a
  // quarter of a big treasury. Anything cheaper is worth no more per dollar, so a busy mayor picks
  // what does most for the town instead of what costs least.
  private get spare(): number {
    const { funds, sim: { figures: f } } = this.town;
    return Math.max((f.income - f.upkeep) / this.pace, this.rich ? (funds - this.reserve) / 4 : 0);
  }

  // Worth looking at: paid for now, or after a season of saving.
  private within(type: number): boolean {
    const { funds, sim } = this.town;
    return !this.blocked(type) && def(type).cost + this.reserve <= funds + 4 * Math.max(0, sim.figures.income - sim.figures.upkeep);
  }

  // The best lot for one of these, on the shore if that's where it goes.
  private place(type: number): { x: number; y: number } | null {
    return ON_SHORE.has(type) ? this.shore(type) : this.site(type);
  }

  // The newer home that would pay most for its price where what its people want is in reach. A
  // town has only so many of each kind of person.
  private newHome(room: number): Want | null {
    const { town, spare } = this, { pop } = town.sim.figures;
    let best: Want | null = null;
    // A High-Rise is what someone with money to spare would build otherwise.
    const plain = def(this.rich && pop > 900 && !this.blocked(BT.TOWER) ? BT.TOWER : BT.APARTMENT);
    let top = 0.5 * plain.residents! * TAX_PER_RESIDENT / Math.max(plain.cost, spare);
    for (const type of NEW_HOMES) {
      const d = def(type), at = this.within(type) ? this.place(type) : null;
      if (!at) continue;
      const needs = previewNeeds(town, type, at.x, at.y), happy = previewHappiness(town, type, at.x, at.y);
      const met = type === BT.PENTHOUSE ? clamp((happy - PICKY.from) / (PICKY.full - PICKY.from), 0, 1)
        : needs.length ? 0.25 + 0.75 * needs.filter(n => n.met).length / needs.length : 1;
      const count = d.size === 1 ? Math.min(4, Math.max(1, Math.round(room / d.residents!))) : 1;
      const people = d.residents! * count * met * Math.min(1, 0.2 + 0.85 * happy / 100), tax = d.kind === 'res' ? d.tax ?? TAX_PER_RESIDENT : 0;
      const value = people * tax / Math.max(count * d.cost, spare) / (1 + 2 * this.count(type) * d.residents! / Math.max(300, pop));
      if (value > top) { top = value; best = { why: 'homes', type, count }; }
    }
    return best;
  }

  // A place that lives on customers, if it would earn more here than an Office for the same money.
  private business(short: number): Want | null {
    const { town, spare } = this, crewFor = (type: number) => Math.min(def(type).jobs!, short + 12);
    let best: Want | null = null, top = TAX_PER_WORKER * crewFor(BT.OFFICE) / Math.max(def(BT.OFFICE).cost, spare);
    for (const type of NEW_BUSINESSES) {
      const d = def(type), at = this.within(type) ? this.site(type) : null;
      const use = at && previewVisit(town, { type, x: at.x, y: at.y, bad: false });
      if (!use) continue;
      const crew = crewFor(type), value = (use.potential * crew / d.jobs! + TAX_PER_WORKER * crew) / Math.max(d.cost, spare);
      if (value > top) { top = value; best = { why: 'jobs', type, count: 1 }; }
    }
    return best;
  }

  private jobs(short: number): Want {
    const { figures: f } = this.town.sim, { style } = this;
    const commerce = (0.25 * f.pop + 8 - f.comJobs) * style.commerce + short * 0.05 * style.commerce;
    const industry = (0.3 * f.pop + 8 - f.indJobs) * style.industry + short * 0.05 * style.industry;
    if (commerce >= industry) {
      const place = this.business(short);
      if (place) return place;
      if ((style.mall || this.rich) && f.pop > 900 && short > 90 && !this.blocked(BT.MALL)) return { why: 'jobs', type: BT.MALL, count: 1 };
      return short < 30 && !this.blocked(BT.SHOP) ? { why: 'jobs', type: BT.SHOP, count: Math.max(1, Math.round(short / 8)) }
        : { why: 'jobs', type: BT.OFFICE, count: 1 };
    }
    // The best return on the workers there are, with a taste for something new.
    let best: Want = { why: 'jobs', type: BT.FACTORY, count: 1 }, top = 0;
    for (const id of Object.keys(INDUSTRY_INCOME)) {
      const type = Number(id), d = def(type), rate = INDUSTRY_INCOME[type];
      if ((!style.specials && type !== BT.FACTORY) || this.blocked(type)) continue;
      const crew = Math.min(d.jobs!, short + 12), pay = (rate.linked ?? rate.base) * crew / d.jobs! + TAX_PER_WORKER * crew;
      const value = pay / Math.max(d.cost, this.spare) / (1 + this.count(type) * (type === BT.FACTORY ? 300 : 900) / Math.max(300, f.pop));
      if (value > top) { top = value; best = { why: 'jobs', type, count: type === BT.MACHINE_SHOP ? Math.min(3, Math.max(1, Math.round(short / 12))) : 1 }; }
    }
    return best;
  }

  private blocked(type: number): boolean {
    return (this.later.get(type) ?? 0) > this.month || !!buildingLock(type, this.town);
  }

  private covered(map: Float32Array): number {
    let all = 0, some = 0;
    for (const h of this.homes) { all += h.cap; some += h.cap * Math.min(1, map[h.tile]); }
    return all ? some / all : 1;
  }

  // What an amenity would do for residents, in points of happiness times people, and what it would
  // pay or cost a month. The card and the placement preview tell a player the same things.
  private worth(type: number, { x, y }: { x: number; y: number }): { points: number; net: number } {
    const { town } = this, d = def(type), maps = town.sim.maps!, effect = d.effects, plan = { type, x, y, bad: false };
    let points = effect ? this.gain(type, x, y, maps[effect.map]) * Math.abs(POINTS[effect.map]) : 0;
    if (type === BT.OBSERVATORY) points *= darkness(town.world, x, y, d.size);
    if (type === BT.HOSPITAL) for (const h of this.homes) {
      if (Math.hypot(h.x - x, h.y - y) < 16) points += h.cap * Math.min(1, maps.poll[h.tile]) * Math.abs(POINTS.poll) / 2;
    }
    const income = !d.needsRoad || !programs[type] ? 0 : (isQuoted(type) ? previewVisit(town, plan) : previewService(town, plan))?.potential ?? 0;
    return { points, net: income - (d.upkeep ?? 0) };
  }

  // The amenity that does most for its price, over two years of running it.
  private improve(why: 'mood' | 'spare', limit: number): Want | null {
    let best: Want | null = null, top = 0;
    for (const type of AMENITIES) {
      const d = def(type), count = type === BT.PARK ? 2 : 1;
      if (this.blocked(type) || d.cost * count > limit || (ONCE.includes(type) && this.count(type))) continue;
      const site = this.place(type);
      if (!site) continue;
      const { points, net } = this.worth(type, site);
      const value = (0.6 * points * (count > 1 ? 1.6 : 1) + 24 * net * count) / (count * d.cost);
      // Spare cash still isn't worth spending on something nobody would notice.
      if (value > Math.max(top, why === 'spare' ? 0.12 : 0)) { top = value; best = { why, type, count }; }
    }
    return best;
  }

  private urgent(): Want | null {
    const { sim, settings } = this.town, { figures: f, stats } = sim, maps = sim.maps!;
    const gap = f.retailGap && f.pop ? f.retailGap.residents / f.pop : 0;
    if (f.pop > 30 && gap > 0.12 && !this.blocked(BT.SHOP)) return { why: 'shops', type: BT.SHOP, count: 1 };
    if (settings.fires && f.pop > 120 && this.covered(maps.fire) < 0.55 && this.another(BT.FIRE, 1000)) return { why: 'safety', type: BT.FIRE, count: 1 };
    if (f.pop > 200 && stats.crime > 0.2 && this.covered(maps.police) < 0.6 && this.another(BT.POLICE, 1200)) return { why: 'safety', type: BT.POLICE, count: 1 };
    if (f.pop > 40 && (stats.happy ?? 60) < this.style.mood && this.month - this.lastMood >= 3) {
      const want = this.improve('mood', this.town.funds - this.reserve);
      if (want) return want;
      this.lastMood = this.month; // nothing affordable would help, so look again next season
    }
    // With half a year of income in hand, make the town nicer.
    if (this.style.mood >= 60 && this.town.funds > this.reserve + 6 * f.income && this.month > this.lastSpare) {
      this.lastSpare = this.month;
      return this.improve('spare', this.town.funds - this.reserve);
    }
    return null;
  }

  // One station, then one more for every so many residents, once the last has its first shift.
  private another(type: number, residents: number): boolean {
    let k = 0;
    for (const b of this.town.world.buildings.values()) {
      if (b.type !== type) continue;
      if (b.occ < def(type).jobs! * 0.5) return false;
      k++;
    }
    return k < 1 + Math.floor(this.town.sim.figures.pop / residents) && !this.blocked(type);
  }

  private wish(): Want | null {
    const { pop } = this.town.sim.figures;
    for (const [type, residents] of this.style.wishes) {
      if (pop >= residents && !this.count(type) && !this.blocked(type)) return { why: 'wish', type, count: 1 };
    }
    return null;
  }

  private want(): Want {
    const { figures: f } = this.town.sim;
    const urgent = this.urgent();
    if (urgent) return urgent;
    if (this.growth >= this.style.wishEvery) {
      const wish = this.wish();
      if (wish) return wish;
    }
    if (this.style.food && f.pop > 60 && !this.blocked(BT.CROP_FARM_3)) {
      let planned = 0;
      for (const b of this.town.world.buildings.values()) planned += farmCapacity(def(b.type));
      if (planned < this.style.food * f.pop * 0.9) {
        const farms = FARMS.filter(type => !this.blocked(type));
        return { why: 'food', type: farms[Math.floor(this.draw() * farms.length)], count: 1 };
      }
    }
    return this.grow();
  }

  // ---- Where to put it ------------------------------------------------------------------------

  private zones(type: number): readonly Zone[] {
    const d = def(type);
    if (SMOKE.includes(type) || type === BT.FIREWORKS_PLANT || type === BT.WRECKING_YARD || type === BT.CEMENT_WORKS || type === BT.FREIGHT_YARD) return ['works'];
    if (type === BT.ORCHARD) return ['town', 'mixed'];
    if (type === BT.VINEYARD || type === BT.OBSERVATORY) return ['mixed', 'town'];
    if (d.kind === 'farm') return ['mixed', 'works'];
    if (d.kind === 'ind' || type === BT.OFFICE) return ['mixed', 'works'];
    if (d.kind === 'res' || type === BT.SHOP || d.kind === 'park') return ['town'];
    return ['town', 'mixed'];
  }

  private gain(type: number, x: number, y: number, map: Float32Array): number {
    const d = def(type), cx = x + d.size / 2, cy = y + d.size / 2, station = d.kind === 'service';
    const { radius, strength } = station ? { radius: d.radius, strength: 1 } : influenceFor(type)!;
    let total = 0;
    for (const h of this.homes) {
      const dist = Math.hypot(h.x - cx, h.y - cy);
      if (dist > radius) continue;
      const before = Math.min(1, map[h.tile]);
      const add = station ? Math.min(1, 1.6 * (1 - dist / radius)) : strength * (1 - dist / (radius + 1));
      total += h.cap * ((station ? Math.max(before, add) : Math.min(1, before + add)) - before);
    }
    return total;
  }

  // The newer places, by what their cards and previews say about a lot.
  private rateNew(type: number, { x, y }: Lot, away: number): number {
    const { town } = this, { sim } = town, d = def(type), maps = sim.maps!;
    if (d.kind === 'res') {
      const f = sim.factorsFor({ x, y, size: d.size });
      if (f.poll > 0) return -Infinity;
      const needs = previewNeeds(town, type, x, y);
      return previewHappiness(town, type, x, y) + 60 * needs.filter(n => n.met).length + this.newShoppers(type, x, y) - 0.35 * away;
    }
    const use = isQuoted(type) ? previewVisit(town, { type, x, y, bad: false }) as VisitUse | null : null;
    let value = (use?.potential ?? 0) - 0.05 * away;
    if (type === BT.ORCHARD) for (const h of this.homes) if (Math.abs(h.x - x - 1) <= 3 && Math.abs(h.y - y - 1) <= 3) value += h.cap * 0.3;
    if (type === BT.HOSPITAL) for (const h of this.homes) if (Math.hypot(h.x - x, h.y - y) < 16) value += h.cap * (0.1 + Math.min(1, maps.poll[h.tile]));
    if (type === BT.METRO_STATION) value += use?.reachable ?? 0;
    if (d.effects) {
      const { map } = d.effects, dark = type === BT.OBSERVATORY ? darkness(town.world, x, y, d.size) : 1;
      value += this.gain(type, x, y, maps[map]) * dark * (map === 'shop' ? 0.15 : 0.5) + this.newShoppers(type, x, y);
    }
    return value;
  }

  // Residents with nowhere to shop who would have somewhere.
  private newShoppers(type: number, x: number, y: number): number {
    const effect = influenceFor(type), { size } = def(type);
    if (effect?.map !== 'shop') return 0;
    return this.homes.reduce((n, h) => n + (Math.hypot(h.x - x - size / 2, h.y - y - size / 2) <= effect.radius && !this.town.sim.hasShopping(h.b) ? h.cap : 0), 0);
  }

  private rate(type: number, { x, y, block }: Lot): number {
    const { town, ground } = this, { sim } = town, d = def(type), maps = sim.maps!;
    const away = Math.hypot(x + d.size / 2 - ground.center.x, y + d.size / 2 - ground.center.y);
    if (type >= BT.STOREFRONT) return this.rateNew(type, { x, y, block }, away);
    if (d.kind === 'res') {
      const f = sim.factorsFor({ x, y, size: d.size });
      if (f.poll > 0) return -Infinity;
      return POINTS.park * f.park + POINTS.shop * f.shop + POINTS.civic * f.civic + POINTS.nature * f.nature +
        POINTS.police * f.police + POINTS.fire * f.fire + POINTS.crime * f.crime - 0.35 * away;
    }
    if (type === BT.SHOP || type === BT.MALL) {
      const { radius } = influenceFor(type)!;
      let reach = 0;
      for (const h of this.homes) {
        if (Math.hypot(h.x - x - d.size / 2, h.y - y - d.size / 2) <= radius && !sim.hasShopping(h.b)) reach += h.cap;
      }
      return reach + 0.15 * this.gain(type, x, y, maps.shop) - 0.05 * away;
    }
    if (d.kind === 'park' || type === BT.TOWNHALL || type === BT.STADIUM) {
      const { map } = influenceFor(type)!;
      let value = this.gain(type, x, y, maps[map]);
      if (type === BT.WOODLAND_PARK || type === BT.SPORTS_FIELD || type === BT.TOWN_PLAZA) value *= previewService(town, { type, x, y, bad: false })?.bonus ? 1.15 : 1;
      // Leave street frontage for homes when the middle of a block will do.
      return value * (type === BT.PARK && town.world.roadSides(x, y, 1) ? 0.9 : 1) - 0.01 * away;
    }
    if (d.kind === 'service') return this.gain(type, x, y, maps[d.cover]) - 0.05 * away;
    if (programs[type]) return (previewService(town, { type, x, y, bad: false })?.served ?? 0) - 0.05 * away;
    if (d.kind === 'ind') {
      if (type === BT.CANNERY) return previewIndustry(town, type, x, y)?.bonus ? -away : -Infinity;
      if (type === BT.FIREWORKS_PLANT) {
        let near = 0;
        for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) if (town.world.buildingAt(i, j)) near++;
        return -4 * near - 0.1 * away;
      }
      return -away - (block.zone === 'works' ? 0 : 2);
    }
    return -away - (block.zone === 'town' ? 6 : 0);
  }

  // The best lot on the blocks already open. A less careful mayor picks among the better ones.
  private site(type: number): Lot | null {
    const d = def(type), lots = this.ground.lots(type, d.size, d.needsRoad, this.zones(type));
    let pool = lots;
    if (type === BT.OBSERVATORY) pool = lots.filter(lot => darkness(this.town.world, lot.x, lot.y, d.size) > 0.3);
    if ((programs[type] || type >= BT.STOREFRONT) && pool.length > 40) {
      // The best streets in town for the rich, near what they need for families, and the middle for the rest.
      const wanted = HOME_WISHES[type], { x, y } = this.ground.center;
      const near = [...this.town.world.buildings.values() as Iterable<Building>].filter(b => wanted?.includes(b.type));
      const score = (lot: Lot) => type === BT.PENTHOUSE ? -previewHappiness(this.town, type, lot.x, lot.y)
        : Math.min(...(near.length ? near : [{ x, y }]).map(b => Math.hypot(lot.x - b.x, lot.y - b.y)));
      pool = pool.map(lot => ({ lot, d: score(lot) })).sort((a, b) => a.d - b.d).slice(0, 40).map(r => r.lot);
    }
    const rated = pool.map(lot => ({ lot, value: this.rate(type, lot) })).filter(r => r.value > -Infinity);
    if (!rated.length) return null;
    rated.sort((a, b) => b.value - a.value);
    if (d.effects && d.effects.map !== 'poll' && rated[0].value <= 0) return null;
    return rated[Math.floor(this.draw() * this.slack * Math.min(12, rated.length))].lot;
  }

  // A row of small lots in one drag, from the best one outward.
  private row(type: number, lot: Lot, count: number): Drag {
    const { world } = this.town, d = def(type);
    let a = lot.x, b = lot.x;
    const free = (x: number) => x >= lot.block.x && x < lot.block.x + 12 && !world.canPlace(type, x, lot.y) &&
      (!d.needsRoad || world.roadSides(x, lot.y, 1) > 0);
    while (b - a + 1 < count) {
      const left = free(a - 1), right = free(b + 1);
      if (!left && !right) break;
      if (right && (!left || b + 1 - lot.x <= lot.x - a + 1)) b++;
      else a--;
    }
    return { tool: d.key, sx: a, sy: lot.y, ex: b, ey: lot.y };
  }

  // ---- Doing it -------------------------------------------------------------------------------

  get reserve(): number { return 200 + this.town.sim.figures.upkeep; }

  // Straight streets from a lot to the nearest edge of the map, for a yard's trucks.
  private exit(): boolean {
    const { town, ground } = this, { world, sim } = town, n = world.n;
    if (sim.edgeNetworks.has(ground.main)) return true;
    let best: { drag: Drag; cost: number } | null = null;
    for (const b of ground.blocks.filter(b => b.zone === 'works')) {
      const x0 = b.x - 1, y1 = b.y + b.h;
      for (const drag of [{ sx: x0, sy: y1, ex: x0, ey: n - 1 }, { sx: x0, sy: y1, ex: 0, ey: y1 }, { sx: x0, sy: y1, ex: n - 1, ey: y1 }]) {
        const d = { tool: 'road', ...drag }, p = town.plan(d);
        if (p?.count && !p.blocked?.length && (!best || p.cost < best.cost)) best = { drag: d, cost: p.cost };
      }
    }
    return !!best && best.cost + this.reserve < town.funds && town.commit(best.drag) && sim.edgeNetworks.has(ground.main);
  }

  // Raise the ground behind a cement works or a vineyard if the hill isn't there already.
  private rise(x: number, y: number): void {
    const { town } = this;
    if (town.world.riseSide(x, y, 3) >= 0) return;
    for (const dy of [4, -2]) {
      if (town.commit({ tool: 'raise', sx: x + 1, sy: y + dy, ex: x + 1, ey: y + dy })) {
        if (town.world.riseSide(x, y, 3) >= 0) return;
        town.undo();
      }
    }
  }

  // A lane out of town to a dark lot within sight of the most homes, for an Observatory.
  private lane(type: number): { x: number; y: number } | null {
    const { town, ground } = this, { world, sim } = town, n = world.n, { size } = def(type);
    let best: { drag: Drag; x: number; y: number; value: number } | null = null;
    for (const b of ground.blocks) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const length of [9, 13]) {
      const sx = dx > 0 ? b.x + 12 : b.x - 1, sy = dy > 0 ? b.y + b.h : b.y - 1, x = sx + dx * length, y = sy + dy * length;
      if (Math.min(x, y) < 4 || Math.max(x, y) > n - 5 || !world.hasRoad(sx, sy)) continue;
      const at = { x: x + (dx || 1) - (dx < 0 ? size - 1 : 0), y: y - (dy > 0 ? size - 1 : 0) };
      const dark = world.canPlace(type, at.x, at.y) ? 0 : darkness(world, at.x, at.y, size);
      if (dark < 0.5) continue;
      const drag = { tool: 'road', sx, sy, ex: x, ey: y }, p = town.plan(drag);
      if (!p?.count || p.blocked?.length || p.cost > 1500) continue;
      const value = this.gain(type, at.x, at.y, sim.maps!.civic) * dark - p.cost / 10;
      if (!best || value > best.value) best = { drag, ...at, value };
    }
    if (!best || best.drag && town.plan(best.drag)!.cost + def(type).cost + this.reserve > town.funds || !town.commit(best.drag)) return null;
    return world.roadSides(best.x, best.y, size) ? best : null;
  }

  // The lot on open water nearest the middle of town that a street already reaches.
  private shore(type: number): { x: number; y: number } | null {
    const { world } = this.town, n = world.n, { size } = def(type);
    let best: { x: number; y: number; d: number } | null = null;
    for (const b of this.ground.blocks) for (let y = Math.max(1, b.y - 6); y < Math.min(n - 5, b.y + 10); y++) {
      for (let x = Math.max(1, b.x - 6); x < Math.min(n - 5, b.x + 16); x++) {
        if (world.waterSide(x, y, size) < 0 || world.canPlace(type, x, y) || !world.roadSides(x, y, size)) continue;
        const d = Math.hypot(x - this.ground.ox, y - this.ground.oy);
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    return best;
  }

  // Carries out one want. Returns the commands it took, or 0 if there's no money or no place.
  private act(w: Want): number {
    const { town, ground } = this, d = def(w.type), before = town.funds, shore = ON_SHORE.has(w.type);
    if (d.cost + this.reserve > town.funds) { this.waiting = w; return 0; }
    let commands = 1, count = Math.max(1, Math.min(w.count, Math.floor((town.funds - this.reserve) / d.cost)));
    let lot = shore ? null : this.site(w.type), away: { x: number; y: number } | null = null;
    if (!lot && w.type === BT.OBSERVATORY) { away = this.lane(w.type); if (away) commands++; }
    else if (!lot && !shore) {
      const room = ground.lots(w.type, d.size, d.needsRoad, this.zones(w.type)).length > 0;
      const opened = room && d.effects ? null : ground.open(this.zones(w.type), d.size, town.funds - this.reserve - d.cost);
      if (opened) { commands++; lot = this.site(w.type); }
    }
    const at = shore ? this.shore(w.type) : lot ?? away;
    if (!at || ((w.type === BT.FREIGHT_YARD || w.type === BT.COACH_STATION) && !this.exit())) {
      this.later.set(w.type, this.month + (w.why === 'mood' || w.why === 'spare' || w.why === 'shops' ? 4 : 12));
      if (w.why === 'food') this.later.set(BT.CROP_FARM_3, this.month + 6);
      return commands - 1;
    }
    if (w.type === BT.CEMENT_WORKS || w.type === BT.VINEYARD) this.rise(at.x, at.y);
    const streets = before - town.funds;
    const drag = d.size === 1 && !d.placement ? this.row(w.type, lot!, count) : { tool: d.key, sx: at.x, sy: at.y, ex: at.x, ey: at.y };
    count = drag.ex - drag.sx + 1;
    if (!town.commit(drag)) { this.later.set(w.type, this.month + 6); return commands - 1; }
    this.bought.push({ month: this.month, why: w.why, type: w.type, count, cost: count * d.cost, streets });
    if (w.why === 'mood') this.lastMood = this.month;
    if (w.why === 'spare') this.lastSpare = this.month;
    if (w.why === 'wish') this.growth = 0;
    else if (w.why === 'homes' || w.why === 'jobs') this.growth++;
    this.waiting = null;
    this.look();
    return commands;
  }

  // One month of play. Clearing a burned lot is free and quick, so it doesn't use up a command.
  play(month: number, commands: number): void {
    const { town } = this;
    this.month = month;
    if (month) this.pace += (Math.max(0.25, commands) - this.pace) / 12;
    this.waiting = null;
    this.made = 0;
    for (const b of [...town.world.buildings.values()]) if (b.type === BT.RUINS) town.demolish(b.id);
    this.look();
    for (let tries = 0; this.made < commands && tries < 12; tries++) {
      const w = this.want();
      this.made += this.act(w);
      if (!this.waiting) continue;
      // Give up for a while on something years away, and get on with growing.
      const net = town.sim.figures.income - town.sim.figures.upkeep;
      const months = (def(w.type).cost + this.reserve - town.funds) / Math.max(1, net);
      if (w.why === 'wish' && months > 14) { this.later.set(w.type, month + 8); this.growth = 0; this.waiting = null; continue; }
      break;
    }
  }
}
