import { BUILDINGS, TICKS_PER_MONTH } from './config.js';
import { POINTS } from './effects.ts';
import { neighborhoodId } from './neighborhoods.ts';
import { readResidents, type HomeReading, type StreetHistory } from './residents.ts';
import type { ClosingMonth } from './scheduler.ts';
import { TRAFFIC_HEAVY } from './sim.js';
import type { Building, Town } from './town.ts';
import type { World } from './world.js';

// Month closes, not wall time. Keep two years so a reader can compare the
// same month in consecutive years. Only the latest comparison needs site IDs.
const KEEP_MONTHS = 24;

export interface MonthReading {
  year: number;
  month: number;
  pop: number;
  cap: number;
  funds: number | null;
  income: number | null;
  upkeep: number | null;
  net: number | null;
  happy: number | null;
  homes: number;
  residents: number;
  withoutWork: number | null;
  // Residents in homes with each condition, not numbers of incidents.
  smoke: number | null;
  parks: number | null;
  shops: number | null;
  highCrime: number;
  noFireCover: number | null;
  noRoad: number;
  oftenJammed: number | null;
  closedYear: YearOutcomes | null;
}

export interface YearOutcomes {
  year: number;
  sinceMonth: number | null;
  firesObserved: boolean;
  burned: number;
  livedThere: number;
  lastFire: { x: number; y: number; siteId: number } | null;
  losses: number;
  lossesByArea: Record<number, number>;
  levelsGained: number;
  levelsLost: number;
}

export interface Change {
  kind: 'smoke' | 'thickness' | 'park' | 'shop' | 'road' | 'jobs' | 'crime' | 'fire' | 'jam' | 'level';
  improved: boolean;
  area: number;
  ids: number[];
  residents: number;
  x: number;
  y: number;
}

// Follow the same buildings through edits. A move, demolition, road
// renumbering or unavailable reading is not evidence that a problem cleared.
function compare(before: HomeReading[], after: HomeReading[]): Change[] {
  const previous = new Map(before.map(h => [h.id, h]));
  const changes = new Map<string, Change>();
  function add(h: HomeReading, kind: Change['kind'], improved: boolean) {
    const key = `${kind}:${h.area}:${improved}`;
    if (!changes.has(key)) changes.set(key, { kind, area: h.area, improved, ids: [], residents: 0, x: h.x, y: h.y });
    const row = changes.get(key)!;
    row.ids.push(h.id);
    row.residents += h.residents;
  }
  for (const h of after) {
    const old = previous.get(h.id);
    if (!old) continue;
    if (!!h.smoke !== !!old.smoke) add(h, 'smoke', !h.smoke);
    else if (Math.round(Math.abs(POINTS.poll * (h.smoke - old.smoke)))) add(h, 'thickness', h.smoke < old.smoke);
    if (h.park !== old.park) add(h, 'park', h.park);
    if (h.shop !== old.shop) add(h, 'shop', h.shop);
    if ((h.network < 0) !== (old.network < 0)) add(h, 'road', h.network >= 0);
    if (h.shortOfJobs !== null && old.shortOfJobs !== null && h.shortOfJobs !== old.shortOfJobs) add(h, 'jobs', !h.shortOfJobs);
    if (h.highCrime !== old.highCrime) add(h, 'crime', !h.highCrime);
    if (h.noFireCover !== null && old.noFireCover !== null && h.noFireCover !== old.noFireCover) add(h, 'fire', !h.noFireCover);
    if (h.oftenJammed !== null && old.oftenJammed !== null && h.oftenJammed !== old.oftenJammed) add(h, 'jam', !h.oftenJammed);
    if (h.level !== old.level) add(h, 'level', h.level > old.level);
  }
  return [...changes.values()].sort((a, b) => b.residents - a.residents || b.ids.length - a.ids.length).slice(0, 3);
}

interface Progress extends StreetHistory {
  tick: number;
  occupants: number;
  burning: boolean;
  samples: number;
  jams: number;
}

function startYear(town: Town, sinceMonth: number | null): YearOutcomes {
  return { year: town.year, sinceMonth, firesObserved: town.settings.fires, burned: 0, livedThere: 0,
    lastFire: null, losses: 0, lossesByArea: {}, levelsGained: 0, levelsLost: 0 };
}

function startHome(b: Building, tick: number): Progress {
  return { tick, occupants: b.occ, burning: b.fire > 0, samples: 0, jams: 0, smokeMonths: 0, jamShare: null };
}

// Detached, numeric observations for the save owner. No storage or alternate
// save slot here. Never replay bill, fire, promotion or news events on restore.
export interface CityHistoryData {
  seed: number;
  tick: number;
  sampledThrough: number;
  started: number;
  observations: number;
  homes: [number, Progress][];
  months: MonthReading[];
  year: YearOutcomes;
}

const histories = new WeakMap<Town, CityHistory>();
export function observeCity(town: Town): CityHistory {
  let observer = histories.get(town);
  if (!observer) {
    observer = new CityHistory(town);
    histories.set(town, observer);
  }
  return observer;
}

class CityHistory {
  private readonly town: Town;
  private world!: World;
  private tick = 0;
  private started = 0;
  private observations = 0;
  private progress = new Map<number, Progress>();
  private months: MonthReading[] = [];
  private year!: YearOutcomes;
  private previous: HomeReading[] = [];
  private recent: Change[] = [];

  constructor(town: Town) {
    this.town = town;
    this.syncWorld();
    town.on(event => {
      if (event.type !== 'burned' || BUILDINGS[event.building.type].kind !== 'res') return;
      this.syncWorld();
      this.year.burned++;
      this.year.livedThere += event.building.occ;
      this.year.lastFire = { x: event.ruins.x, y: event.ruins.y, siteId: event.ruins.id };
      this.progress.delete(event.building.id);
    });
    town.schedule.every(1, close => {
      this.sample();
      // Capture the sites before settlement. The House rule replaces its
      // immutable level record, then we compare after it has applied.
      const sites = town.sim.hasHouses ? close.sites : [];
      return () => this.closeMonth(close, sites);
    });
  }

  private syncWorld() {
    const { town } = this;
    if (this.world === town.world) return;
    this.world = town.world;
    this.tick = this.started = town.sim.tick;
    this.observations = 0;
    this.months = [];
    this.recent = [];
    this.progress.clear();
    this.year = startYear(town, this.tick % (12 * TICKS_PER_MONTH) ? town.month : null);
    this.previous = readResidents(town).homes;
    for (const h of this.previous) this.progress.set(h.id, startHome(this.world.buildings.get(h.id), this.tick));
  }

  // Called by the HUD and at every close. Also safe at the start of finishTick:
  // two calls on the same tick never count twice. Don't invent missed samples.
  sample(): void {
    this.syncWorld();
    const { sim } = this.town, tick = sim.tick;
    if (tick === this.tick) return;
    const traffic = sim.maps!.traffic;
    this.year.firesObserved ||= this.town.settings.fires;
    this.observations++;
    for (const b of this.world.buildings.values() as Iterable<Building & { roads: number[] }>) {
      if (BUILDINGS[b.type].kind !== 'res') continue;
      let p = this.progress.get(b.id);
      if (!p) this.progress.set(b.id, p = startHome(b, tick));
      if (p.tick === this.tick && !p.burning && !b.fire && p.occupants > b.occ) {
        const area = neighborhoodId(this.world, b.x, b.y), loss = p.occupants - b.occ;
        this.year.losses += loss;
        this.year.lossesByArea[area] = (this.year.lossesByArea[area] ?? 0) + loss;
      }
      p.tick = tick;
      p.occupants = b.occ;
      p.burning = b.fire > 0;
      if (b.road) {
        p.samples++;
        for (const road of b.roads) {
          if (traffic[road] >= TRAFFIC_HEAVY) { p.jams++; break; }
        }
      }
    }
    this.tick = tick;
  }

  private closeMonth(close: ClosingMonth, sites: ClosingMonth['sites']) {
    const { town, world } = this;
    for (const b of sites) if (b.house) {
      const level = world.buildings.get(b.id)?.house?.level;
      if (!level) continue;
      if (level > b.house.level) this.year.levelsGained += level - b.house.level;
      if (level < b.house.level) this.year.levelsLost += b.house.level - level;
    }
    const fullMonth = this.started <= this.tick - TICKS_PER_MONTH && this.observations > 1;
    for (const [id, p] of this.progress) {
      const b: Building | undefined = world.buildings.get(id);
      if (!b) { this.progress.delete(id); continue; }
      p.occupants = b.occ; // a change of level isn't an ordinary move-out
      p.jamShare = fullMonth && p.samples === this.observations ? p.jams / p.samples : null;
      p.samples = p.jams = 0;
      p.smokeMonths = town.sim.maps!.poll[town.sim.centre(b)] > 0 ? p.smokeMonths + 1 : 0;
    }
    this.observations = 0;
    const current = readResidents(town, this.progress);
    const { homes, residents, locks } = current, f = close.figures, budget = close.mode === 'budget';
    const count = (test: (h: HomeReading) => boolean) => homes.reduce((n, h) => n + (test(h) ? h.residents : 0), 0);
    this.months.push({
      year: close.year, month: close.month, pop: f.pop, cap: f.cap, happy: town.sim.stats.happy,
      funds: budget ? town.funds : null, income: budget ? f.income : null,
      upkeep: budget ? f.upkeep : null, net: budget ? close.net : null,
      homes: homes.length, residents, withoutWork: f.labor ? Math.round(f.labor * f.unemp) : null,
      smoke: locks.smoke ? null : count(h => h.smoke > 0), parks: locks.parks ? null : count(h => h.park),
      shops: locks.shops ? null : count(h => h.shop), highCrime: count(h => h.highCrime),
      noFireCover: town.settings.fires && !locks.fire ? count(h => !!h.noFireCover) : null,
      noRoad: count(h => h.network < 0),
      oftenJammed: homes.some(h => h.jamShare !== null) ? count(h => !!h.oftenJammed) : null,
      closedYear: town.year !== this.year.year ? this.year : null,
    });
    if (this.months.length > KEEP_MONTHS) this.months.shift();
    this.recent = compare(this.previous, homes);
    this.previous = homes;
    if (town.year !== this.year.year) this.year = startYear(town, null);
  }

  report() {
    this.syncWorld();
    const residents = readResidents(this.town, this.progress);
    const changes = compare(this.previous, residents.homes);
    const last = changes.length ? undefined : this.months.at(-1);
    return { residents, changes: last ? this.recent : changes, changedIn: last, year: this.year, months: this.months };
  }

  snapshot(): CityHistoryData {
    this.syncWorld();
    return structuredClone({
      seed: this.world.seed, tick: this.town.sim.tick, sampledThrough: this.tick, started: this.started,
      observations: this.observations, homes: [...this.progress.entries()].filter(([id]) => this.world.buildings.has(id)),
      months: this.months, year: this.year,
    });
  }

  // Takes data already validated by the save reader, after the town is restored.
  restore(checked: CityHistoryData): void {
    this.syncWorld();
    if (checked.seed !== this.world.seed || checked.tick !== this.town.sim.tick || checked.year.year !== this.town.year) {
      throw new Error('City history does not match this town');
    }
    const data = structuredClone(checked);
    this.tick = data.sampledThrough;
    this.started = data.started;
    this.observations = data.observations;
    this.progress = new Map(data.homes);
    this.months = data.months.slice(-KEEP_MONTHS);
    this.year = data.year;
    this.previous = readResidents(this.town, this.progress).homes;
    this.recent = [];
  }
}

export type CityReport = ReturnType<CityHistory['report']>;
