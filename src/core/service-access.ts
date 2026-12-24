import { BT, BUILDINGS } from './catalog.ts';
import { TERRAIN } from './config.js';
import type { Building, Town } from './town.ts';
import { DIRS, type World } from './world.js';

// First-play settings: road steps between entrances, monthly places and
// residents per visitor. The depot has seats per run and carries real trips.
interface Program { reach: number; places: number; group: number }
export const programs: Readonly<Record<number, Program>> = {
  [BT.TOWN_PLAZA]: { reach: 5, places: 64, group: 3 },
  [BT.SPORTS_FIELD]: { reach: 6, places: 72, group: 4 },
  [BT.WOODLAND_PARK]: { reach: 8, places: 96, group: 4 },
  [BT.CLINIC]: { reach: 18, places: 40, group: 8 },
  [BT.PUBLIC_POOL]: { reach: 10, places: 96, group: 3 },
  [BT.BUS_DEPOT]: { reach: 16, places: 8, group: 1 },
  [BT.ART_SCHOOL]: { reach: 9, places: 24, group: 8 },
  [BT.CITY_MUSEUM]: { reach: 16, places: 40, group: 6 },
  [BT.AMPHITHEATER]: { reach: 14, places: 60, group: 4 },
  [BT.FARMERS_MARKET]: { reach: 10, places: 120, group: 2 },
  [BT.LIBRARY]: { reach: 8, places: 60, group: 3 },
  [BT.SCHOOL]: { reach: 6, places: 72, group: 6 },

  // The newer places (visits.ts). A group is the people it takes to make one customer, who may be
  // workers, passing cars or sights to see instead of residents.
  [BT.GAS_STATION]: { reach: 6, places: 40, group: 1 },
  [BT.DINER]: { reach: 5, places: 36, group: 6 },
  [BT.SUPERMARKET]: { reach: 14, places: 80, group: 8 },
  [BT.MOVIE_THEATER]: { reach: 14, places: 90, group: 12 },
  [BT.NIGHTCLUB]: { reach: 16, places: 120, group: 15 },
  [BT.HOTEL]: { reach: 20, places: 8, group: 1 },
  [BT.HEADQUARTERS]: { reach: 24, places: 8, group: 1 },
  [BT.CORN_MAZE]: { reach: 20, places: 160, group: 5 },
  [BT.COACH_STATION]: { reach: 16, places: 120, group: 1 },
  [BT.METRO_STATION]: { reach: 6, places: 240, group: 4 },
  [BT.HOSPITAL]: { reach: 24, places: 160, group: 10 },
  [BT.BOARDWALK]: { reach: 18, places: 160, group: 5 },
  [BT.OBSERVATORY]: { reach: 24, places: 30, group: 20 },
  [BT.OPERA_HOUSE]: { reach: 26, places: 200, group: 20 },
  [BT.UNIVERSITY]: { reach: 16, places: 800, group: 1 },
};

export interface Access {
  readonly type: number;
  readonly x: number;
  readonly y: number;
  readonly comp: number;
  readonly roads: number[];
  readonly stops: Map<Building, number>;          // nearest first
  readonly rides?: ReadonlySet<Building>;         // of those, the ones too far without the Metro
}

// Match Sim.recompute's largest adjoining network and its tie break for a
// proposed lot. A second frontage doesn't join two different labor markets.
// Give a reach to walk out from a lot that isn't a service, such as a home.
export function previewAccess(town: Town, type: number, x: number, y: number, reach = programs[type]?.reach): Access | null {
  if (reach === undefined || town.world.canPlace(type, x, y)) return null;
  const { world, sim } = town, size = BUILDINGS[type].size, roads: number[] = [];
  let comp = -1;
  function add(tx: number, ty: number) {
    if (!world.hasRoad(tx, ty) || !sim.comp || !sim.compSize) return;
    const tile = world.idx(tx, ty), c = sim.comp[tile];
    roads.push(tile);
    if (comp < 0 || sim.compSize[c] > sim.compSize[comp]) comp = c;
  }
  for (let i = 0; i < size; i++) {
    add(x + i, y - 1); add(x + i, y + size); add(x - 1, y + i); add(x + size, y + i);
  }
  return byMetro(walkFor(town).from({ type, x, y, roads, comp }, reach), serviceLayout(town).metros, reach);
}

// A ride between two stations takes no longer than a few steps on foot, so what's near one
// is near the others. Nurses, buses and people buying gas still go by road.
const RIDE = 3;
const BY_ROAD = new Set<number>([BT.CLINIC, BT.BUS_DEPOT, BT.COACH_STATION, BT.METRO_STATION, BT.GAS_STATION]);

// `metros` are the stations with trains running (Sim.trains).
function byMetro<T extends Access>(site: T, metros: readonly Site[], reach: number): T {
  const { type, stops } = site;
  if (metros.length < 2 || BY_ROAD.has(type) || BUILDINGS[type].kind === 'park') return site;
  let from: Site | undefined, away = Infinity;
  for (const s of metros) {
    const steps = stops.get(s.building) ?? Infinity;
    if (steps < away && steps <= programs[s.type].reach) { from = s; away = steps; }
  }
  if (!from) return site;
  const rides = new Set<Building>();
  for (const to of metros) {
    if (to === from || to.comp !== from.comp) continue;
    for (const [b, walk] of to.stops) {
      const total = away + RIDE + walk;
      if (total > reach) break; // Nearest first, so the rest are farther still.
      if (total >= (stops.get(b) ?? Infinity) || BY_ROAD.has(b.type) || b.x === site.x && b.y === site.y) continue;
      if (!stops.has(b) || rides.has(b)) rides.add(b);
      stops.set(b, total);
    }
  }
  return rides.size ? { ...site, rides, stops: new Map([...stops].sort((a, b) => a[1] - b[1])) } : site;
}

type Frontage = Pick<Access, 'type' | 'x' | 'y' | 'roads' | 'comp'>;

// One bounded flood per site, not a route search for every prospective visitor.
class Walk {
  private readonly town: Town;
  private readonly queue: Int32Array;
  private readonly seen: Uint8Array;

  constructor(town: Town) {
    this.town = town;
    this.queue = new Int32Array(town.world.road.length);
    this.seen = new Uint8Array(this.queue.length);
  }

  from({ type, x, y, roads, comp }: Frontage, reach = programs[type].reach): Access {
    const { world: w, sim } = this.town, { queue, seen } = this, n = w.n;
    const def = BUILDINGS[type], park = def.kind === 'park', stops = new Map<Building, number>();
    let head = 0, tail = 0;
    if (park) {
      for (let j = y; j < y + def.size; j++) for (let i = x; i < x + def.size; i++) {
        const tile = w.idx(i, j);
        queue[tail++] = tile;
        seen[tile] = 1;
      }
    } else if (comp >= 0 && sim.comp) {
      for (const tile of roads) if (sim.comp[tile] === comp) {
        queue[tail++] = tile;
        seen[tile] = 1;
      }
    }
    while (head < tail) {
      const tile = queue[head++], tx = tile % n, ty = (tile / n) | 0, steps = seen[tile] - 1;
      for (const [dx, dy] of DIRS) {
        const nx = tx + dx, ny = ty + dy;
        if (!w.inside(nx, ny)) continue;
        const i = w.idx(nx, ny);
        if (seen[i]) continue;
        const b: Building | undefined = w.bld[i] ? w.buildings.get(w.bld[i]) : undefined;
        // Walk to a lawn across dry ground or another park, but not through
        // buildings or unbridged water.
        if (b && !(park && BUILDINGS[b.type].kind === 'park')) {
          if ((b.x !== x || b.y !== y) && (park || b.comp === comp) && !stops.has(b)) stops.set(b, steps);
        } else if (steps < reach && (w.road[i] || park && w.terrain[i] !== TERRAIN.WATER)) {
          queue[tail++] = i;
          seen[i] = steps + 2;
        }
      }
    }
    for (let i = 0; i < tail; i++) seen[queue[i]] = 0;
    return { type, x, y, comp, roads, stops };
  }
}

const walks = new WeakMap<World, Walk>();
function walkFor(town: Town): Walk {
  let walk = walks.get(town.world);
  if (!walk) walks.set(town.world, walk = new Walk(town));
  return walk;
}

export interface Site extends Access { readonly building: Building }
interface Exit { id: 0; x: 0; y: 0; size: number; roads: number[]; comp: number }
interface Layout {
  readonly version: number;
  readonly comp: Town['sim']['comp'];
  readonly trains: Town['sim']['trains'];
  readonly sites: Map<number, Site>;
  readonly stadiums: Site[];
  readonly farms: Map<number, Building[]>;
  readonly dispatch: Building[];
  readonly depots: Map<number, Site[]>;
  readonly metros: Site[];                 // the ones with trains
  readonly parks: Map<number, Site[]>;
  readonly exits: Map<number, Exit>;
}

// Only geometry lives across readings, with one exception: which Metro Stations have trains. Undo
// rebinds buildings, and even a farm's change of use bumps version. A loaded town always has a
// new World.
const layouts = new WeakMap<World, Layout>();

export function serviceLayout(town: Town): Layout {
  const { world, sim } = town, previous = layouts.get(world);
  if (previous && previous.version === world.version && previous.comp === sim.comp && previous.trains === sim.trains) return previous;
  const metros: Site[] = [];
  for (const b of world.buildings.values() as Iterable<Building & { roads: number[] }>) {
    if (sim.trains.has(b.id)) metros.push({ ...walkFor(town).from(b), building: b });
  }
  const layout: Layout = {
    version: world.version, comp: sim.comp, trains: sim.trains, sites: new Map(), stadiums: [], farms: new Map(), dispatch: [], depots: new Map(), metros, parks: new Map(), exits: new Map(),
  };
  for (const b of world.buildings.values() as Iterable<Building & { roads: number[] }>) {
    if (b.farm && b.comp >= 0) {
      const farms = layout.farms.get(b.comp);
      if (farms) farms.push(b);
      else layout.farms.set(b.comp, [b]);
    }
    if (b.type === BT.CLINIC || b.type === BT.HOSPITAL || b.type === BT.FARMERS_MARKET || b.type === BT.FREIGHT_YARD) layout.dispatch.push(b);
    if (b.type === BT.STADIUM) layout.stadiums.push({ ...walkFor(town).from(b, 18), building: b });
    if (!programs[b.type]) continue;
    const site = byMetro({ ...walkFor(town).from(b), building: b }, metros, programs[b.type].reach);
    layout.sites.set(b.id, site);
    const stops = b.type === BT.BUS_DEPOT ? layout.depots : BUILDINGS[b.type].kind === 'park' ? layout.parks : null;
    if (stops) for (const home of site.stops.keys()) {
      if (BUILDINGS[home.type].kind !== 'res' || home.comp < 0 || home.comp !== b.comp) continue;
      const choices = stops.get(home.id);
      if (choices) choices.push(site);
      else stops.set(home.id, [site]);
    }
  }
  layout.stadiums.sort((a, b) => a.y - b.y || a.x - b.x);
  if (sim.comp && layout.dispatch.some(b => b.type === BT.FREIGHT_YARD)) {
    // The router accepts several end tiles at once. The enclosing box makes
    // its heuristic zero, so it finds the cheapest edge on the yard's roads.
    const n = world.n;
    const add = (tile: number) => {
      const comp = sim.comp![tile];
      if (comp < 0) return;
      let exit = layout.exits.get(comp);
      if (!exit) layout.exits.set(comp, exit = { id: 0, x: 0, y: 0, size: n, roads: [], comp });
      exit.roads.push(tile);
    };
    for (let i = 0; i < n; i++) {
      add(i); add(n * (n - 1) + i);
      if (i > 0 && i < n - 1) { add(i * n); add(i * n + n - 1); }
    }
  }
  layouts.set(world, layout);
  return layout;
}
