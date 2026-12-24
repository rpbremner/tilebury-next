/* City simulation: road networks and road access, influence maps (parks, shops, civic pride,
   pollution, nature, police and fire cover, crime, traffic), population, jobs within reach,
   happiness, demand and the monthly budget. Workers can only take jobs on their own road
   network, so a town split into unconnected parts has separate job markets (economy.ts). */
import { clamp } from './util.js';
import { BT, BUILDINGS, TERRAIN, isTreeDeco } from './config.js';
import { figuresNow, hasStaff, residentCapacity, sampleMarket, seekersShare, staffTarget, TAX_RATES } from './economy.ts';
import { CARE, carFree, caredFor, roomShare } from './homes.ts';
import { influenceFor, smokeOverlayValue } from './local-effects.ts';
import { matchMood } from './matches.ts';
import { squirrelDip } from './squirrels.ts';
import { POINTS, RIOT_BELOW } from './effects.ts';
import { allure, isSeasonal, pollinated } from './visits.ts';
import { DIRS } from './world.js';

export const TRAFFIC_HEAVY = 8;    // smoothed traffic on a road tile that counts as jammed
const PUMP_MEMORY = 0.05;          // how fast a Gas Station's average traffic follows the street, per tick
const SETTLE = 32;                 // ticks for traffic to build up again on the empty streets of an opened town
const MOVIE_REACH = 8, MOVIE_CALM = 0.35; // crime a working Movie Theater keeps off the streets around it

// Places people drive to for shopping, a meal or a night out.
const DESTINATIONS = new Set([
  BT.SHOP, BT.MALL, BT.GAS_STATION, BT.DINER, BT.SUPERMARKET, BT.MOVIE_THEATER, BT.NIGHTCLUB, BT.HOTEL,
]);

export class Sim {
  /** @type {number | null} */
  usualHappy = null;
  /** @type {import('./operations.ts').Operations} */
  operations = new Map();
  smokeVersion = 0;
  /** @type {Set<number>} */
  edgeNetworks = new Set();
  /** @type {{ b: import('./town.ts').Building, active: boolean }[]} */
  stacks = [];
  /** @type {{ b: import('./town.ts').Building, active: boolean }[]} */
  retailers = [];
  /** @type {Map<number, number>} The traffic past each Gas Station, averaged over about a month. A demolished one's stays, for Undo. */
  pumps = new Map();
  /** When an opened town's streets last started out empty, in ticks (restorePumps). */
  emptied = -Infinity;
  /** @type {import('./town.ts').Building[]} */
  theaters = [];
  /** @type {Map<number, number>} Fields with bees, and the Bee Yard each gets them from. */
  pollinated = new Map();
  /** @type {{ b: import('./town.ts').Building, active: boolean }[]} Newer parks and civic places, which please the neighbors only while they're open. */
  venues = [];
  /** @type {{ b: import('./town.ts').Building, active: boolean }[]} Orchards, a view once they're grown and while they're open. */
  orchards = [];
  /** @type {import('./town.ts').Building[]} */
  metros = [];
  /** @type {ReadonlySet<number>} The Metro Stations with trains: staffed, with another on the same roads. */
  trains = new Set();
  hasHospital = false;
  hasSeasons = false;

  constructor(town) {
    this.town = town;
    this.dirty = true;
    this.tick = 0;
    this.maps = null;
    this.comp = null;
    this.compCount = 0;
    this.hasHouses = false;
    this.hasFarms = false;
    this.hasSpaceCenter = false;
    // The town's economy, in total and by road network (economy.ts). The HUD reads stats, which
    // repeats the totals and adds happiness, crime and the road counts.
    this.figures = figuresNow(new Map(), 0, 0, 0);
    this.stats = this.emptyStats();
    this.trips = { homes: [], weights: [], total: 0, byComp: new Map() };
    this.stations = { police: [], fire: [] };
  }

  emptyStats() {
    return {
      pop: 0, cap: 0, jobs: 0, workers: 0, labor: 0, unemp: 0, happy: null, crime: 0,
      food: this.figures.food, demand: this.figures.demand, income: 0, upkeep: 0, roads: 0, bridges: 0, networks: 0,
    };
  }

  reset() {
    this.usualHappy = null;
    this.dirty = true;
    this.tick = 0;
    this.maps = null;
    this.comp = null;
    this.compCount = 0;
    this.edgeNetworks.clear();
    this.stacks.length = 0;
    this.retailers.length = 0;
    this.pumps.clear();
    this.emptied = -Infinity;
    this.theaters.length = 0;
    this.pollinated = new Map();
    this.venues.length = 0;
    this.orchards.length = 0;
    this.metros.length = 0;
    this.trains = new Set();
    this.hasHospital = false;
    this.hasSeasons = false;
    this.operations.clear();
    this.figures = figuresNow(new Map(), 0, 0, 0);
    this.stats = this.emptyStats();
    this.trips = { homes: [], weights: [], total: 0, byComp: new Map() };
    this.stations = { police: [], fire: [] };
  }

  markDirty() { this.dirty = true; }

  // The averages come back with a saved town, but not the cars that made them, so they can't fall
  // until the streets have had time to fill up again.
  /** @param {Iterable<readonly [id: number, cars: number]>} pumps */
  restorePumps(pumps, emptied = this.tick) {
    this.pumps = new Map(pumps);
    this.emptied = emptied;
  }

  // Whether that was so lately that opening the town again starts no new wait. Otherwise a town
  // opened every month would never notice that its drivers had gone.
  get emptiedLately() { return this.tick > this.emptied && this.tick < this.emptied + 2 * SETTLE; }

  ensureMaps() {
    const n = this.town.world.n, len = n * n;
    if (!this.maps || this.maps.n !== n) {
      const f = () => new Float32Array(len);
      this.maps = { n, park: f(), shop: f(), civic: f(), poll: f(), nature: f(), police: f(), fire: f(), crime: f(), traffic: f() };
      this.comp = new Int32Array(len);
    }
    return this.maps;
  }

  // Connected road networks: a component id per road tile, -1 elsewhere.
  buildNetwork() {
    const world = this.town.world, n = world.n, len = n * n, comp = this.comp;
    comp.fill(-1);
    this.edgeNetworks.clear();
    const stack = new Int32Array(len), sizes = [];
    let id = 0;
    for (let s = 0; s < len; s++) {
      if (!world.road[s] || comp[s] >= 0) continue;
      let top = 0, size = 0;
      stack[top++] = s;
      comp[s] = id;
      while (top) {
        const i = stack[--top], x = i % n, y = (i / n) | 0;
        size++;
        if (!x || !y || x === n - 1 || y === n - 1) this.edgeNetworks.add(id);
        for (let d = 0; d < 4; d++) {
          const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const j = ny * n + nx;
          if (world.road[j] && comp[j] < 0) { comp[j] = id; stack[top++] = j; }
        }
      }
      sizes.push(size);
      id++;
    }
    this.compCount = id;
    this.compSize = sizes;
  }

  // Previews and placed lots take the same largest adjoining network, including
  // the same first side on ties. Keep all road entrances in their travel order.
  /** @param {number} x @param {number} y @param {number} size @param {number[]} [roads] */
  networkAt(x, y, size, roads) {
    const world = this.town.world;
    let main = -1;
    const consider = (tx, ty) => {
      if (!world.hasRoad(tx, ty)) return;
      const tile = ty * world.n + tx, network = this.comp[tile];
      roads?.push(tile);
      if (main < 0 || this.compSize[network] > this.compSize[main]) main = network;
    };
    for (let i = 0; i < size; i++) {
      consider(x + i, y - 1);
      consider(x + i, y + size);
      consider(x - 1, y + i);
      consider(x + size, y + i);
    }
    return main;
  }

  recompute() {
    const world = this.town.world, n = world.n, m = this.ensureMaps();
    m.park.fill(0); m.shop.fill(0); m.civic.fill(0); m.poll.fill(0);
    this.stacks.length = 0;
    this.retailers.length = 0;
    this.theaters.length = 0;
    this.venues.length = 0;
    this.orchards.length = 0;
    this.metros.length = 0;
    this.buildNetwork();
    this.hasHouses = false;
    this.hasFarms = false;
    this.hasSpaceCenter = false;
    this.hasHospital = false;
    this.hasSeasons = false;
    for (const b of world.buildings.values()) {
      if (b.house) this.hasHouses = true;
      if (b.farm) this.hasFarms = true;
      const def = BUILDINGS[b.type], s = b.size, effect = def.effects;
      if (def.outcome === 'space_center') this.hasSpaceCenter = true;
      b.roads = [];
      b.comp = this.networkAt(b.x, b.y, s, b.roads);
      b.road = b.roads.length > 0;
      if (effect?.map === 'park' || effect?.map === 'civic') {
        if (b.type >= BT.STOREFRONT) this.venues.push({ b, active: false });
        else stampInfluence(m[effect.map], n, b.x + s / 2, b.y + s / 2, effect.radius, effect.strength);
      } else if (effect?.map === 'shop') this.retailers.push({ b, active: false });
      else if (effect?.map === 'poll') this.stacks.push({ b, active: false });
      if (b.type === BT.MOVIE_THEATER) this.theaters.push(b);
      else if (b.type === BT.ORCHARD) this.orchards.push({ b, active: false });
      else if (b.type === BT.HOSPITAL) this.hasHospital = true;
      else if (b.type === BT.METRO_STATION) this.metros.push(b);
      if (isSeasonal(b.type)) this.hasSeasons = true;
    }
    this.always = this.venues.length ? { park: m.park.slice(), civic: m.civic.slice() } : null;
    computeNature(world, m.nature, this.orchards);
    this.computeCover();
    const rc = world.countRoads();
    this.stats.roads = rc.roads;
    this.stats.bridges = rc.bridges;
    this.stats.networks = this.compCount;
    // The networks may be numbered afresh, so the figures follow them at once.
    this.dirty = false;
    this.refresh();
  }

  // A Factory always stamps its original plume. A kiln smokes on a working
  // shift, even when its income rounds to zero. Rebuild only on transitions,
  // never subtract a rounded stamp from overlapping sources.
  updateSmoke(fill) {
    let changed = false;
    for (const stack of this.stacks) {
      const b = stack.b;
      const active = b.type === BT.FACTORY || hasStaff(b, fill[b.comp]);
      if (stack.active !== active) { stack.active = active; changed = true; }
    }
    if (!changed) return;
    this.smokeVersion++;
    const { poll, n } = this.maps;
    poll.fill(0);
    for (const { b, active } of this.stacks) {
      if (!active) continue;
      const { radius, strength } = influenceFor(b.type);
      stampInfluence(poll, n, b.x + b.size / 2, b.y + b.size / 2, radius, strength);
    }
  }

  // Demand, mood and House growth use the same map, including on paused road
  // edits. A retailer opening or closing can change coverage without a map edit.
  // The families over a storefront run it themselves, so it's open while anyone lives there.
  updateShopping(fill) {
    let changed = false;
    for (const retailer of this.retailers) {
      const b = retailer.b;
      const active = BUILDINGS[b.type].kind === 'res' ? b.occ > 0 && b.road && !b.fire : hasStaff(b, fill[b.comp]);
      if (retailer.active !== active) { retailer.active = active; changed = true; }
    }
    if (!changed) return;
    const { shop, n } = this.maps;
    shop.fill(0);
    for (const { b, active } of this.retailers) {
      if (!active) continue;
      const { radius, strength } = influenceFor(b.type);
      stampInfluence(shop, n, b.x + b.size / 2, b.y + b.size / 2, radius, strength);
    }
  }

  // An unstaffed newer park or civic place is only a locked gate. Opening or closing one restores
  // what's always there and stamps the open ones again.
  updateVenues(fill) {
    let changed = false;
    for (const venue of this.venues) {
      const active = hasStaff(venue.b, fill[venue.b.comp]);
      if (venue.active !== active) { venue.active = active; changed = true; }
    }
    if (!changed) return;
    const { n, park, civic } = this.maps, world = this.town.world;
    park.set(this.always.park);
    civic.set(this.always.civic);
    for (const { b, active } of this.venues) {
      if (!active) continue;
      const { map, radius, strength } = influenceFor(b.type);
      stampInfluence(this.maps[map], n, b.x + b.size / 2, b.y + b.size / 2, radius, strength * allure(world, b.type, b.x, b.y));
    }
  }

  // A new or closed orchard is only sticks (districts/farmland.ts).
  updateOrchards(fill) {
    let changed = false;
    for (const orchard of this.orchards) {
      const { b } = orchard, active = !!b.farm?.stage && hasStaff(b, fill[b.comp]);
      if (orchard.active !== active) { orchard.active = active; changed = true; }
    }
    if (changed) computeNature(this.town.world, this.maps.nature, this.orchards);
  }

  updateTrains(fill) {
    const open = this.metros.filter(b => hasStaff(b, fill[b.comp]));
    const trains = open.filter(b => open.some(other => other !== b && other.comp === b.comp));
    if (trains.length !== this.trains.size || trains.some(b => !this.trains.has(b.id))) this.trains = new Set(trains.map(b => b.id));
  }

  hasShopping(home) {
    return Math.round(POINTS.shop * this.maps.shop[this.centre(home)]) > 0;
  }

  // An inspector can point out an existing shop that's still waiting for staff.
  hasRetailSite(home) {
    const x = home.x + (home.size >> 1) + 0.5, y = home.y + (home.size >> 1) + 0.5;
    return this.retailers.some(({ b }) =>
      (b.x + b.size / 2 - x) ** 2 + (b.y + b.size / 2 - y) ** 2 <= influenceFor(b.type).radius ** 2);
  }

  readFigures(market = sampleMarket(this.town.world.buildings.values(), this.compCount, this.edgeNetworks)) {
    const s = this.stats;
    // Clinic calls depend on the same shift's exposure, including after paused edits.
    this.updateSmoke(market.fill);
    this.updateShopping(market.fill);
    this.updateVenues(market.fill);
    this.updateOrchards(market.fill);
    this.updateTrains(market.fill);
    const f = figuresNow(this.town.world.buildings, market, s.roads, s.bridges, this.town, this.operations);
    this.figures = f;
    this.pollinated = pollinated(this.town, market.fill);
    s.pop = f.pop; s.cap = f.cap; s.jobs = f.jobs; s.workers = f.workers; s.labor = f.labor; s.unemp = f.unemp;
    s.food = f.food;
    s.demand = f.demand;
    s.income = f.income;
    s.upkeep = f.upkeep;
  }

  // After an edit, load or month-end change: nobody moves, no random number
  // is drawn and nothing is paid. Weight happiness and crime as a tick does.
  refresh() {
    this.readFigures();
    const buildings = this.town.world.buildings, s = this.stats;
    let happySum = 0, happyWeight = 0, crimeSum = 0, crimeWeight = 0;
    for (const b of buildings.values()) {
      if (BUILDINGS[b.type].kind !== 'res') continue;
      const wgt = Math.max(1, b.occ);
      happySum += b.happy * wgt;
      happyWeight += wgt;
      crimeSum += b.crime * wgt;
      crimeWeight += wgt;
    }
    this.usualHappy = happyWeight > 0 ? happySum / happyWeight : null;
    this.refreshMood();
    s.crime = crimeWeight > 0 ? crimeSum / crimeWeight : 0;
  }

  /** @param {import('./town.ts').Building} b */
  happiness(b) {
    const visit = this.town.squirrels;
    if (!visit) return b.happy;
    // An odd event alone can't tip the city into a riot. Keep the displayed
    // reading and the riot threshold consistent, including during a visit.
    const room = Math.max(0, (this.usualHappy ?? 0) - RIOT_BELOW);
    return b.happy - Math.min(squirrelDip(visit, b), room);
  }

  // Removing a short-lived dip immediately restores the ordinary reading,
  // including while paused, without resampling jobs, traffic or the bill.
  refreshMood() {
    this.stats.happy = this.usualHappy;
    if (!this.town.squirrels) return;
    let sum = 0, weight = 0;
    for (const b of this.town.world.buildings.values()) {
      if (BUILDINGS[b.type].kind !== 'res') continue;
      const w = Math.max(1, b.occ);
      sum += this.happiness(b) * w;
      weight += w;
    }
    this.stats.happy = weight ? sum / weight : null;
  }

  // Police and fire cover around staffed stations that have a road.
  computeCover() {
    const world = this.town.world, n = world.n, m = this.maps;
    m.police.fill(0);
    m.fire.fill(0);
    this.stations.police.length = 0;
    this.stations.fire.length = 0;
    for (const b of world.buildings.values()) {
      if (b.type !== BT.POLICE && b.type !== BT.FIRE) continue;
      const def = BUILDINGS[b.type], staff = b.occ / def.jobs;
      if (!b.road || b.fire > 0 || staff <= 0) continue;
      const police = b.type === BT.POLICE;
      (police ? this.stations.police : this.stations.fire).push(b);
      stampCover(police ? m.police : m.fire, n, b.x + b.size / 2, b.y + b.size / 2, def.radius, staff);
    }
  }

  // Growth needs working providers now, not the last eight-tick safety sample.
  // Stamp once for a whole close, or just the selected tile.
  /**
   * @param {Iterable<Readonly<import('./town.ts').Building>>} sites
   * @param {import('./economy.ts').TownFigures} figures
   * @param {Readonly<import('./town.ts').Building>} [selected]
   * @returns {(b: Readonly<import('./town.ts').Building>) => import('./houses.ts').Nearby}
   */
  houseCoverage(sites, figures, selected) {
    const n = selected ? 1 : this.town.world.n;
    const police = new Float32Array(n * n), fire = new Float32Array(n * n);
    for (const b of sites) {
      if (b.type !== BT.POLICE && b.type !== BT.FIRE) continue;
      if (b.comp < 0 || !hasStaff(b, figures.networks[b.comp].fill)) continue;
      const def = BUILDINGS[b.type], cx = b.x + b.size / 2 - (selected?.x ?? 0), cy = b.y + b.size / 2 - (selected?.y ?? 0);
      stampCover(b.type === BT.POLICE ? police : fire, n, cx, cy, def.radius, b.occ / def.jobs);
    }
    return b => {
      const tile = this.centre(b), i = selected ? 0 : tile;
      // Match the inspector: a benefit must contribute at least one displayed point.
      return {
        shop: this.hasShopping(b), park: Math.round(POINTS.park * this.maps.park[tile]) > 0,
        police: Math.round(POINTS.police * police[i]) > 0, fire: Math.round(POINTS.fire * fire[i]) > 0,
      };
    };
  }

  // Neighbourhood crime from each building's own crime level.
  computeCrimeMap() {
    const world = this.town.world, n = world.n, map = this.maps.crime;
    map.fill(0);
    for (const b of world.buildings.values()) {
      if (b.crime > 0.03) stampInfluence(map, n, b.x + b.size / 2, b.y + b.size / 2, 4, b.crime * 0.6);
    }
    for (let i = 0; i < map.length; i++) if (map[i] > 1) map[i] = 1;
    // While everyone's at the movies, they aren't out getting into trouble.
    for (const b of this.theaters) {
      if (!this.operations.get(b.id)?.served) continue;
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2, r = MOVIE_REACH;
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(n, cy + r); y++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(n, cx + r); x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (d <= r) map[y * n + x] *= 1 - MOVIE_CALM * (1 - d / (r + 1));
        }
      }
    }
  }

  centre(b) { return (b.y + (b.size >> 1)) * this.town.world.n + b.x + (b.size >> 1); }

  // The busiest of these road tiles on one network.
  /** @param {readonly number[]} roads @param {number} comp */
  passing(roads, comp) {
    let traffic = 0;
    for (const r of roads) if (this.comp[r] === comp) traffic = Math.max(traffic, this.maps.traffic[r]);
    return traffic;
  }

  // The share of a home's job seekers with nowhere to work. Retired people aren't looking.
  /** @param {{ type: number, comp: number }} b */
  jobless(b) {
    if (!seekersShare(b.type)) return 0;
    return b.comp >= 0 ? this.figures.networks[b.comp]?.jobless ?? 1 : 1;
  }

  // Influence factors at a building's central tile (each 0..1).
  factorsFor(b) {
    if (this.dirty || !this.maps) this.recompute();
    const m = this.maps, i = this.centre(b);
    let traffic = 0;
    if (b.roads) for (const r of b.roads) traffic = Math.max(traffic, m.traffic[r]);
    let poll = Math.min(1, m.poll[i]);
    if (poll && caredFor(this.town, b)) poll *= CARE;
    return {
      park: Math.min(1, m.park[i]), shop: Math.min(1, m.shop[i]), civic: Math.min(1, m.civic[i]),
      poll, nature: m.nature[i], police: Math.min(1, m.police[i]),
      fire: Math.min(1, m.fire[i]), crime: Math.min(1, m.crime[i]),
      traffic: clamp((traffic - 2) / (TRAFFIC_HEAVY - 2), 0, 1),
    };
  }

  // The happiness a home's surroundings lead to, before a fire or a missing road.
  /** @param {ReturnType<Sim['factorsFor']>} f @param {number} jobless */
  appeal(f, jobless) {
    return 50 + 20 * f.park + 12 * f.shop + 14 * f.civic + 10 * f.nature + 5 * f.police + 4 * f.fire
      - 48 * f.poll - 25 * jobless - 24 * f.crime - 12 * f.traffic;
  }

  clearTrips() {
    const trips = this.trips;
    trips.homes.length = 0;
    trips.weights.length = 0;
    trips.total = 0;
    trips.byComp.clear();
  }

  addTrips(b, def) {
    if (!b.road || b.fire > 0) return;
    const trips = this.trips;
    if (def.kind === 'res') {
      if (b.occ > 0 && !carFree(b.type)) { trips.homes.push(b); trips.total += b.occ; trips.weights.push(trips.total); }
      return;
    }
    const work = b.occ > 0 && def.jobs, shop = DESTINATIONS.has(b.type) && hasStaff(b, this.figures.networks[b.comp].fill);
    const fun = def.kind === 'park' || def.kind === 'civic';
    if (!work && !shop && !fun) return;
    let g = trips.byComp.get(b.comp);
    if (!g) { g = { work: [], shops: [], fun: [] }; trips.byComp.set(b.comp, g); }
    if (work) g.work.push(b);
    if (shop) g.shops.push(b);
    if (fun) g.fun.push(b);
  }

  // Road networks may have been renumbered and restored buildings are new objects.
  rebuildTrips() {
    this.clearTrips();
    for (const b of this.town.world.buildings.values()) this.addTrips(b, BUILDINGS[b.type]);
  }

  step() {
    const town = this.town, world = town.world;
    if (this.dirty || !this.maps) this.recompute();
    const m = this.maps;
    if (this.tick % 8 === 0) this.computeCover();
    if (this.tick % 4 === 0) this.computeCrimeMap();
    for (let i = 0; i < m.traffic.length; i++) if (m.traffic[i] > 0) m.traffic[i] *= 0.9;

    // The market before anyone moves in or out: demand, staffing and the bill use this population.
    const market = sampleMarket(world.buildings.values(), this.compCount, this.edgeNetworks);
    const { fill, jobless, demand } = market;
    // Finish hiring first so even the first home in map order sees this shift's smoke.
    for (const b of world.buildings.values()) {
      const jobs = BUILDINGS[b.type].jobs;
      if (!jobs) continue;
      const target = staffTarget(b, fill[b.comp]);
      const stepSize = Math.max(1, Math.round(jobs * 0.1));
      if (b.occ < target) b.occ = Math.min(target, b.occ + stepSize);
      else if (b.occ > target) b.occ = Math.max(target, b.occ - stepSize);
      if (b.type === BT.GAS_STATION) {
        const now = this.passing(b.roads, b.comp), usual = this.pumps.get(b.id) ?? now;
        // Streets that are only just filling up again don't mean a quiet month.
        this.pumps.set(b.id, now < usual && this.tick < this.emptied + SETTLE ? usual : usual + (now - usual) * PUMP_MEMORY);
      }
    }
    this.readFigures(market);

    this.clearTrips();
    const civicMood = TAX_RATES[town.taxRate].happiness + matchMood(town);
    let happySum = 0, happyWeight = 0, crimeSum = 0, crimeWeight = 0;
    for (const b of world.buildings.values()) {
      const def = BUILDINGS[b.type], ci = this.centre(b);
      const seeks = def.kind !== 'res' || seekersShare(b.type) > 0;
      const u = !seeks ? 0 : b.comp >= 0 ? jobless[b.comp] : 1;
      const capacity = def.kind === 'res' ? residentCapacity(b) : 0;
      if (def.kind === 'res') {
        let h = this.appeal(this.factorsFor(b), u);
        if (!b.road) h -= 35;
        if (b.fire > 0) h -= 40;
        h = clamp(h + civicMood, 0, 100);
        b.happy += (h - b.happy) * 0.3;
        // Jobs pull people in, or push them away. Retired people come either way.
        const share = Math.min(clamp(0.15 + 0.85 * h / 100 + (seeks ? 0.25 * demand.r : 0), 0, 1), roomShare(town, b, b.happy));
        const want = b.road ? Math.round(capacity * share) : 0;
        if (want > b.occ) {
          if (town.rng.occupancy() < 0.6) {
            b.occ = Math.min(want, b.occ + Math.max(1, Math.round(capacity * 0.07 * (0.5 + town.rng.occupancy()))));
          }
        } else if (want < b.occ && town.rng.occupancy() < 0.35) {
          b.occ = Math.max(want, b.occ - Math.max(1, Math.round(capacity * 0.05)));
        }
        const wgt = Math.max(1, b.occ);
        happySum += b.happy * wgt;
        happyWeight += wgt;
      }

      // Crime grows with crowding, joblessness and unhappiness, and police cover cuts it.
      let pressure = 0;
      if (def.kind === 'res') pressure = 0.06 + 0.3 * b.occ / capacity + 0.45 * u + Math.max(0, 55 - b.happy) / 120;
      else if (def.kind === 'com') pressure = 0.1 + (b.type === BT.NIGHTCLUB ? 0.8 : 0.3) * b.occ / def.jobs;
      else if (def.kind === 'ind') pressure = 0.16;
      else if (def.kind === 'civic' || def.kind === 'park') pressure = 0.06;
      else if (def.kind === 'ruins') pressure = 0.2;
      const level = clamp(pressure * (1 - 0.85 * Math.min(1, m.police[ci])), 0, 1);
      b.crime += (level - b.crime) * 0.15;
      if (def.kind === 'res') { crimeSum += b.crime * Math.max(1, b.occ); crimeWeight += Math.max(1, b.occ); }

      this.addTrips(b, def);
    }

    this.usualHappy = happyWeight > 0 ? happySum / happyWeight : null;
    this.refreshMood();
    this.stats.crime = crimeWeight > 0 ? crimeSum / crimeWeight : 0;

    this.tick++;
    town.finishTick();
  }

  // Value 0..1 shown by a data view on tile i, or -1 to leave the tile untinted.
  overlayValue(mode, i) {
    const m = this.maps, world = this.town.world;
    if (!m) return -1;
    switch (mode) {
      case 'traffic': return world.road[i] ? clamp(m.traffic[i] / TRAFFIC_HEAVY, 0, 0.999) : -1;
      case 'crime': return world.bld[i] || world.road[i] ? Math.min(0.999, m.crime[i]) : -1;
      case 'smoke': return smokeOverlayValue(this, i);
      case 'police': return world.terrain[i] === TERRAIN.WATER ? -1 : Math.min(0.999, m.police[i]);
      case 'fire': return world.terrain[i] === TERRAIN.WATER ? -1 : Math.min(0.999, m.fire[i]);
      case 'happy': {
        const id = world.bld[i];
        if (!id) return -1;
        const b = world.buildings.get(id);
        return BUILDINGS[b.type].kind === 'res' ? Math.min(0.999, this.happiness(b) / 100) : -1;
      }
    }
    return -1;
  }
}

export function stampInfluence(map, n, cx, cy, r, strength) {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(n - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(n - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= r) map[y * n + x] += strength * (1 - d / (r + 1));
    }
  }
}

// Service cover: full near the station, fading toward the edge of its radius.
export function stampCover(map, n, cx, cy, r, staff) {
  const strength = 0.4 + 0.6 * staff;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(n - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(n - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d > r) continue;
      const v = strength * Math.min(1, 1.6 * (1 - d / r));
      const i = y * n + x;
      if (v > map[i]) map[i] = v;
    }
  }
}

// Homes near water, trees and orchards enjoy a small happiness bonus.
function computeNature(world, out, orchards) {
  const n = world.n, terrain = world.terrain, deco = world.deco;
  const grown = new Uint8Array(n * n);
  for (const { b, active } of orchards) {
    if (active) for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) grown[y * n + x] = 1;
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let water = 0, trees = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= n) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= n) continue;
          const j = yy * n + xx;
          if (terrain[j] === TERRAIN.WATER) water++;
          else if (isTreeDeco(deco[j])) trees++;
          else if (grown[j]) trees += 2;
        }
      }
      out[y * n + x] = Math.min(1, water * 0.12 + trees * 0.08);
    }
  }
}
