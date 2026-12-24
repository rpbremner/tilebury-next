/* The newer businesses, services and farms: who comes, what stops them and what the city earns.
   Each has one rule about its surroundings that can be read off the map.

   - Customers walk or drive from the buildings a site can reach on its own roads (service-access.ts).
     Rivals that reach the same building share the people in it, so a second Diner on the same
     corner splits one lunch crowd.
   - Nothing here spends anyone's time or money, moves a vehicle or draws a random number. The
     month's close pays the combined quote, as it does for industry and the older services.
   - Farms follow the calendar. Only the Corn Maze and the Boardwalk earn by the season; the
     others are paid the same every month, so a town's bill doesn't lurch with the weather. */
import { BT, BUILDINGS, isPlot, type BuildingDef, type Grower } from './catalog.ts';
import { BEE_HARVEST, farmCapacity, farmFood, hasStaff, seekersShare, staffTarget, type Market } from './economy.ts';
import type { Operations, SiteOperation } from './operations.ts';
import type { ClosingMonth } from './scheduler.ts';
import { previewAccess, programs, serviceLayout, type Access, type Site } from './service-access.ts';
import type { Building, Plan, Town } from './town.ts';
import type { World } from './world.js';

export type Wish = keyof typeof WISHES;

export interface VisitUse extends SiteOperation {
  readonly reachable: number;            // customers in reach, before rivals, seasons and limits
  readonly byMetro?: number;             // of them, those who'd be too far away without a ride
  readonly served: number;               // of them, those it serves in a month
  readonly capacity: number;             // the most it could with today's crew
  readonly rivals?: number;              // working rivals that share some of its customers
  readonly sights?: readonly number[];   // one building type for each different attraction
  readonly wishes?: readonly Wish[];     // the demands a Headquarters finds met
  readonly level?: number;               // 0 to 1: food grown here, a dark sky, clean air
  readonly range?: number;               // tiles a signal carries
}

// Dollars a month at full staff, before upkeep.
export const PAY = {
  gas_station: 1,          // a car that stops
  diner: 1,                // a lunch
  supermarket: 0.75,       // a shopper, or twice that once local farms feed the whole town
  movie_theater: 1.5,      // a ticket
  nightclub: 2,            // a cover charge
  hotel: 45,               // a different attraction in reach
  broadcast_center: 1.5,   // an ad seen by GROUPS.broadcast residents
  headquarters: 200,       // a demand met
  corn_maze: 4,            // a ticket, in season
  boardwalk: 2,            // a visitor
  opera_house: 5,          // a ticket
  university: 0.75,        // a trained worker
  orchard: 14, fish_farm: 40, greenhouse: 150,
  vineyard: 60, hillside: 150,
  apiary: 6,               // a field its bees visit
} as const;

// People for each ad, and how far a signal carries: farther from higher ground, with the square
// root of the height, as a real mast's does.
export const adBreaks = { audience: 30, most: 400 } as const;
const SIGNAL = { flat: 14, step: 7 } as const;
export function signalReach(height: number): number { return SIGNAL.flat + SIGNAL.step * Math.sqrt(height); }

// What a Headquarters' staff want in reach. Any one building in a row will do.
export const WISHES = {
  university: [BT.UNIVERSITY],
  metro: [BT.METRO_STATION],
  hospital: [BT.HOSPITAL],
  school: [BT.SCHOOL],
  hotel: [BT.HOTEL],
  culture: [BT.OPERA_HOUSE, BT.CITY_MUSEUM],
  outdoors: [BT.WOODLAND_PARK, BT.BOARDWALK],
  nights: [BT.NIGHTCLUB, BT.MOVIE_THEATER, BT.STADIUM],
} as const satisfies Record<string, readonly number[]>;
const WISH_OF = new Map<number, Wish>((Object.keys(WISHES) as Wish[]).flatMap(w => WISHES[w].map(type => [type, w] as const)));

// Worth a trip. Hotel guests count each kind once.
const SIGHTS = new Set<number>([
  BT.STADIUM, BT.CITY_MUSEUM, BT.AMPHITHEATER, BT.OPERA_HOUSE, BT.OBSERVATORY, BT.BOARDWALK,
  BT.WOODLAND_PARK, BT.FARMERS_MARKET, BT.VINEYARD, BT.CORN_MAZE,
  BT.SCULPTURE_GARDEN, BT.MONUMENT, BT.FOUNTAIN, BT.WIND_SCULPTURE, BT.LIGHT_FIELD,
  BT.CASINO_3, BT.PETTING_FARM_3, BT.SPACE_CENTER_3,
]);
const MAX_SIGHTS = 8;

// People whose work a University makes worth more.
const SKILLED = new Set<number>([BT.OFFICE, BT.OPTICS_PLANT, BT.BROADCAST_CENTER, BT.HEADQUARTERS, BT.HOSPITAL]);

// Fields that do better with bees, and how far bees fly.
const BEE_FIELDS = new Set<string>(['crop', 'orchard', 'vineyard', 'corn_maze']);
export const BEE_RANGE = 6;

// The parts of the year that change a place. January is 0.
export const SEASONS = {
  blossom: [2, 3], swarm: [4], honey: [5, 6, 7], summer: [5, 6, 7], harvest: [8, 9], deepWinter: [11, 0, 1],
} as const;
const during = (season: readonly number[], month: number) => season.includes(month);
// The share of a full crowd that comes to the shore each month.
const SHORE = [0, 0, 0.25, 0.5, 0.75, 1, 1, 1, 0.75, 0.5, 0.25, 0] as const;

// ---- What's nearby, kept until the map changes ------------------------------------------------

interface Around {
  readonly hives: Map<Building, Building[]>;             // Bee Yards in range of a field, nearest first
  readonly serving: Map<number, Site[]>;                 // what reaches a home that homes care about, by home ID
}
const known = new WeakMap<object, Around>();
const FOR_HOMES = new Set<number>([
  BT.SCHOOL, BT.LIBRARY, BT.CLINIC, BT.HOSPITAL, BT.BUS_DEPOT, BT.METRO_STATION, BT.COACH_STATION,
]);

function around(town: Town): Around {
  const layout = serviceLayout(town), before = known.get(layout);
  if (before) return before;
  const found: Around = { hives: new Map(), serving: new Map() };
  for (const site of layout.sites.values()) {
    if (!FOR_HOMES.has(site.type)) continue;
    for (const b of site.stops.keys()) {
      if (BUILDINGS[b.type].kind !== 'res') continue;
      const list = found.serving.get(b.id);
      if (list) list.push(site);
      else found.serving.set(b.id, [site]);
    }
  }
  const farms = [...layout.farms.values()].flat(), hives = farms.filter(b => b.type === BT.APIARY);
  if (hives.length) for (const field of farms) {
    if (!isField(field)) continue;
    const near = hives.filter(hive => apart(hive, field) <= BEE_RANGE).sort((a, b) => nearer(field, a, b));
    if (near.length) found.hives.set(field, near);
  }
  known.set(layout, found);
  return found;
}

function isField(b: Pick<Building, 'type'>): boolean {
  const def: BuildingDef = BUILDINGS[b.type];
  return def.kind === 'farm' && BEE_FIELDS.has(def.focus);
}

type Lot = Pick<Building, 'x' | 'y' | 'size'>;
// Clear tiles between two lots, the way a bee goes.
function apart(a: Lot, b: Lot): number {
  return Math.hypot(Math.max(0, a.x - b.x - b.size, b.x - a.x - a.size), Math.max(0, a.y - b.y - b.size, b.y - a.y - a.size));
}

// The nearest hive to a field comes first, and on a tie the one farther up the map.
function nearer(field: Lot, a: Lot, b: Lot): number { return apart(a, field) - apart(b, field) || a.y - b.y || a.x - b.x; }

type Fill = (b: Pick<Building, 'comp'>) => number;
const fillFrom = (fill: Float64Array): Fill => b => b.comp >= 0 ? fill[b.comp] ?? 0 : 0;
const fillNow = (town: Town): Fill => b => town.sim.figures.networks[b.comp]?.fill ?? 0;

// Whether a farm has started to grow and somebody works it.
const working = (b: Building, fill: Fill) => !!b.farm?.stage && hasStaff(b, fill(b));

// The nearest working Bee Yard to each field in range of one.
function keepers(town: Town, fill: Fill): Map<Building, Building> {
  const found = new Map<Building, Building>();
  for (const [field, hives] of around(town).hives) {
    const hive = hives.find(b => working(b, fill));
    if (hive) found.set(field, hive);
  }
  return found;
}

// Fields with a crop for bees to work, and the Bee Yard each gets them from.
export function pollinated(town: Town, fill: Float64Array): Map<number, number> {
  const at = fillFrom(fill), found = new Map<number, number>();
  for (const [field, hive] of keepers(town, at)) if (working(field, at)) found.set(field.id, hive.id);
  return found;
}

// Whether a place can look after homes now. A ride has to go somewhere: trains need another
// station, and coaches need a road out of town.
function serves(town: Town, b: Building): boolean {
  const { sim } = town;
  if (!hasStaff(b, fillNow(town)(b))) return false;
  return b.type === BT.METRO_STATION ? sim.trains.has(b.id) : b.type !== BT.COACH_STATION || sim.edgeNetworks.has(b.comp);
}

// The working places of one type that reach a home on its roads.
export function reaching(town: Town, home: Pick<Building, 'id'>, types: readonly number[]): Building[] {
  return (around(town).serving.get(home.id) ?? []).filter(({ type, building: b }) => types.includes(type) && serves(town, b)).map(s => s.building);
}

// The same for a home that isn't built. Roads are as long in both directions.
export function previewReaching(town: Town, type: number, x: number, y: number, types: readonly number[]): Building[] {
  const access = previewAccess(town, type, x, y, Math.max(...types.map(t => programs[t].reach)));
  return [...access?.stops ?? []].filter(([b, steps]) => types.includes(b.type) && steps <= programs[b.type].reach && serves(town, b)).map(([b]) => b);
}

// ---- The sky ------------------------------------------------------------------------------------

const GLOW_RANGE = 8, GLOW_LIMIT = 30;
const BRIGHT = new Set<number>([
  BT.STADIUM, BT.MALL, BT.SUPERMARKET, BT.MOVIE_THEATER, BT.NIGHTCLUB, BT.GAS_STATION, BT.GREENHOUSE, BT.HOTEL,
  BT.LIGHT_FIELD, BT.CASINO_2, BT.CASINO_3, BT.CASINO_4,
]);

// How dark the sky is over a lot, from 1 for open country to 0 downtown. Every lit building within
// range counts by its size, and the brightest count three times. Parks, fields and art are dark.
export function darkness(world: World, x: number, y: number, size: number): number {
  const lot = { x, y, size };
  let glow = 0;
  for (const b of world.buildings.values() as Iterable<Building>) {
    const { kind } = BUILDINGS[b.type], bright = BRIGHT.has(b.type);
    if (!bright && (kind === 'park' || kind === 'art' || kind === 'farm' || kind === 'ruins') || b.x === x && b.y === y) continue;
    if (apart(b, lot) < GLOW_RANGE) glow += b.size * b.size * (bright ? 3 : 1);
  }
  return Math.max(0, 1 - glow / GLOW_LIMIT);
}

// How much of its effect on the neighbors a place on this lot has. Nobody is proud of an
// Observatory that can't see the stars.
export function allure(world: World, type: number, x: number, y: number): number {
  return type === BT.OBSERVATORY ? darkness(world, x, y, BUILDINGS[type].size) : 1;
}

// ---- Readings -----------------------------------------------------------------------------------

// Whether a building in reach is one of a place's customers, or a sight or a demand it counts.
export function comesHere(type: number, b: Pick<Building, 'type' | 'occ' | 'fire'>): boolean {
  if (b.fire) return false;
  const { kind, jobs, art } = BUILDINGS[b.type], home = kind === 'res' && b.occ > 0;
  switch (type) {
    case BT.GAS_STATION: return false;
    case BT.DINER: return !!jobs && b.occ > 0 && b.type !== type;
    case BT.UNIVERSITY: return SKILLED.has(b.type) && b.occ > 0;
    case BT.HOTEL: return SIGHTS.has(art);
    case BT.HEADQUARTERS: return WISH_OF.has(b.type);
    case BT.METRO_STATION: return home || !!jobs && b.occ > 0;
    case BT.COACH_STATION: return home && seekersShare(b.type) > 0;
    default: return home;
  }
}

// Everyone and everything a place is for. Coaches pick up job seekers all along their roads.
export function customersOf(town: Town, { type, comp, stops }: Access): Building[] {
  const all: Iterable<Building> = type === BT.COACH_STATION ? town.world.buildings.values() : stops.keys();
  return [...all].filter(b => (type !== BT.COACH_STATION || b.comp === comp) && comesHere(type, b));
}

export function isVisited(type: number): boolean {
  return type >= BT.STOREFRONT && !!programs[type];
}
// Everything this module quotes: the visited sites, the growers and the Broadcast Center.
export function isQuoted(type: number): boolean {
  const def: BuildingDef = BUILDINGS[type];
  return isVisited(type) || type === BT.BROADCAST_CENTER || isGrower(def);
}
export function isGrower(def: BuildingDef): def is BuildingDef & { kind: 'farm'; focus: Grower } {
  return def.kind === 'farm' && !isPlot(def);
}
// Whose readings change with the month, whatever else happens.
export function isSeasonal(type: number): boolean { return type === BT.BOARDWALK || isGrower(BUILDINGS[type]); }

// Which of them the city earns from.
export function paysCity(type: number): boolean {
  return isQuoted(type) && type !== BT.COACH_STATION && type !== BT.METRO_STATION && type !== BT.HOSPITAL && type !== BT.OBSERVATORY;
}

interface Pass {
  readonly town: Town;
  readonly fill: Fill;
  readonly pop: number;
  readonly local: number;                              // residents its farms feed
  readonly labor: (comp: number) => number;            // job seekers there beyond the local jobs
  readonly outside: (comp: number) => number;
  readonly bees: Map<Building, Building>;              // each field in range of a working Bee Yard
  readonly shared: Map<number, Map<Building, number>>; // by type, once counted (sharing)
}

function open({ fill }: Pick<Pass, 'fill'>, b: Building): boolean {
  const { kind } = BUILDINGS[b.type];
  if (b.fire > 0) return false;
  return kind === 'park' || kind === 'art' || (kind === 'res' ? b.occ > 0 : hasStaff(b, fill(b)));
}

// Whether anyone would choose this one over the next. A Boardwalk in smoke, an Observatory under
// bright lights and a maze that hasn't grown yet take nobody's customers.
function draws(pass: Pick<Pass, 'town' | 'fill'>, b: Building): boolean {
  if (!open(pass, b)) return false;
  switch (b.type) {
    case BT.BOARDWALK: return cleanAir(pass.town, b.x, b.y, b.size) > 0;
    case BT.OBSERVATORY: return darkness(pass.town.world, b.x, b.y, b.size) > 0;
    case BT.CORN_MAZE: return !!b.farm?.stage;
    default: return true;
  }
}

// How many places of one type people choose between in each building. Count once for all of them,
// not once for every place.
function sharing(pass: Pass, type: number): Map<Building, number> {
  let counts = pass.shared.get(type);
  if (counts) return counts;
  pass.shared.set(type, counts = new Map());
  for (const site of serviceLayout(pass.town).sites.values()) {
    if (site.type !== type || !draws(pass, site.building)) continue;
    for (const b of site.stops.keys()) counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  return counts;
}

// Other places of the same type that share some of its customers. Only the inspector and the
// preview ask. A demand met or a ride given takes nothing from the next one.
const UNRIVALED = new Set<number>([BT.HEADQUARTERS, BT.COACH_STATION, BT.METRO_STATION]);
function withRivals(use: VisitUse, town: Town, site: Access, placed?: Building): VisitUse {
  const { type, stops } = site, now = { town, fill: fillNow(town) };
  if (UNRIVALED.has(type)) return use;
  const mine = customersOf(town, site);
  let rivals = 0;
  for (const other of serviceLayout(town).sites.values()) {
    if (other.type !== type || other.building === placed || !draws(now, other.building)) continue;
    if (type === BT.GAS_STATION ? stops.has(other.building) : mine.some(b => other.stops.has(b))) rivals++;
  }
  return rivals ? { ...use, rivals } : use;
}

const evening = ({ settings, timeOfDay: t }: Town) => settings.dayNight && (t >= 0.72 || t < 0.2);

function visit(pass: Pass, site: Access, placed?: Building): VisitUse {
  const { town } = pass, { type, comp, stops } = site, { places, group } = programs[type];
  const jobs = BUILDINGS[type].jobs!, month = town.month;
  const crew = comp < 0 || placed?.fire ? 0 : !placed ? 1 : Math.min(placed.occ, staffTarget(placed, pass.fill(placed))) / jobs;
  let capacity = crew ? Math.max(1, Math.round(places * crew)) : 0;
  // This site and any rival split the people in a building evenly.
  const uncounted = placed && draws(pass, placed) ? 0 : 1;
  const share = (b: Building) => 1 / ((sharing(pass, type).get(b) ?? 0) + uncounted);

  let reachable = 0, rode = 0, crowd = 0, partnerId: number | undefined, best = 0;
  let sights: number[] | undefined, wishes: Wish[] | undefined, level: number | undefined, bonus: boolean | undefined;
  // What each visitor pays, how grown the place is, and how much of the pay needs a full staff.
  let pay = 0, grown = 1, staffed = 1;
  const count = (b: Building) => {
    reachable += b.occ;
    crowd += b.occ * share(b);
    if (site.rides?.has(b)) rode += b.occ;
  };
  const residents = () => { for (const b of stops.keys()) if (BUILDINGS[b.type].kind === 'res' && b.occ && !b.fire) count(b); };

  switch (type) {
    case BT.GAS_STATION: {
      const { sim } = town;
      const traffic = (placed && sim.pumps.get(placed.id)) ?? sim.passing(site.roads, comp);
      reachable = Math.round(traffic * 5);
      let stations = 1;
      for (const b of stops.keys()) if (b.type === type && open(pass, b)) stations++;
      crowd = reachable / stations;
      pay = PAY.gas_station;
      break;
    }
    case BT.DINER:
      for (const b of stops.keys()) if (b.type !== type && BUILDINGS[b.type].jobs && open(pass, b)) count(b);
      pay = PAY.diner;
      break;
    case BT.SUPERMARKET:
      residents();
      level = pass.pop ? Math.min(1, pass.local / pass.pop) : 0;
      pay = PAY.supermarket * (1 + level);
      break;
    case BT.MOVIE_THEATER: residents(); pay = PAY.movie_theater; break;
    case BT.NIGHTCLUB: residents(); pay = PAY.nightclub; break;
    case BT.HOTEL: {
      sights = [];
      for (const b of stops.keys()) {
        const { art } = BUILDINGS[b.type];
        if (!SIGHTS.has(art) || sights.includes(art) || !open(pass, b)) continue;
        sights.push(art);
        crowd += share(b);
      }
      reachable = sights.length;
      // Guests come for the sights, however many staff make the beds.
      capacity = crew ? MAX_SIGHTS : 0;
      pay = PAY.hotel;
      staffed = crew;
      break;
    }
    case BT.HEADQUARTERS: {
      const met = new Set<Wish>();
      for (const b of stops.keys()) {
        const wish = WISH_OF.get(b.type);
        if (wish && !met.has(wish) && open(pass, b)) met.add(wish);
      }
      wishes = (Object.keys(WISHES) as Wish[]).filter(w => met.has(w));
      reachable = crowd = wishes.length;
      capacity = crew ? places : 0;
      pay = PAY.headquarters;
      staffed = crew;
      break;
    }
    case BT.UNIVERSITY:
      for (const b of stops.keys()) if (SKILLED.has(b.type) && open(pass, b)) count(b);
      pay = PAY.university;
      break;
    case BT.OPERA_HOUSE: residents(); pay = PAY.opera_house; break;
    case BT.OBSERVATORY:
      residents();
      level = darkness(town.world, site.x, site.y, BUILDINGS[type].size);
      crowd *= level;
      break;
    case BT.BOARDWALK:
      residents();
      level = cleanAir(town, site.x, site.y, BUILDINGS[type].size);
      crowd *= SHORE[month] * level;
      pay = PAY.boardwalk;
      break;
    case BT.CORN_MAZE:
      residents();
      bonus = during(SEASONS.harvest, month);
      if (!bonus) crowd = 0;
      if (placed?.farm) grown = placed.farm.stage / 2;
      pay = PAY.corn_maze;
      break;
    case BT.HOSPITAL:
      // Busiest and smokiest first, as a Neighborhood Clinic's calls are.
      for (const [b, steps] of stops) {
        if (BUILDINGS[b.type].kind !== 'res' || !b.occ || b.fire) continue;
        count(b);
        const calls = b.occ * (1 + Math.min(1, town.sim.maps!.poll[town.sim.centre(b)])) / (1 + steps / 12);
        if (calls > best) { best = calls; partnerId = b.id; }
      }
      break;
    case BT.COACH_STATION: {
      const seats = pass.outside(comp) + (placed ? 0 : capacity);
      bonus = town.sim.edgeNetworks.has(comp);
      reachable = Math.round(Math.max(0, pass.labor(comp) - (placed ? 0 : jobs))); // A new one hires some of them itself.
      crowd = bonus && seats ? reachable * capacity / seats : 0;
      break;
    }
    case BT.METRO_STATION: {
      for (const b of stops.keys()) if ((BUILDINGS[b.type].kind === 'res' || BUILDINGS[b.type].jobs) && open(pass, b)) reachable += b.occ;
      const other = town.sim.metros.find(b => b !== placed && b.comp === comp && open(pass, b));
      partnerId = other?.id;
      crowd = other ? reachable : 0;
      break;
    }
  }

  // Half a customer each is still one between two. Only the town's whole bill is rounded.
  const demand = crowd / group, served = grown ? Math.min(capacity, demand) : 0;
  let state: VisitUse['state'] = !served ? 'closed' : served * 2 >= capacity ? 'busy' : 'open';
  if (type === BT.OBSERVATORY && capacity) state = !level ? 'closed' : evening(town) && served * 2 >= capacity ? 'busy' : 'open';
  // The corn stands green all summer. The maze opens in the fall, by lantern light after dark.
  if (type === BT.CORN_MAZE && capacity && grown) state = served ? evening(town) ? 'event' : 'busy' : month >= 4 && month <= 7 ? 'open' : 'closed';
  return {
    state, reachable, served, capacity, income: pay * served * grown * staffed, potential: pay * Math.min(places, demand) * grown,
    ...(rode && { byMetro: rode }), ...(partnerId !== undefined && { partnerId }), ...(bonus !== undefined && { bonus }),
    ...(sights && { sights }), ...(wishes && { wishes }), ...(level !== undefined && { level }),
  };
}

// Any smoke at all keeps strollers away and spoils grapes. Half a stack's worth ruins them.
function cleanAir(town: Town, x: number, y: number, size: number): number {
  return Math.max(0, 1 - 2 * town.sim.maps!.poll[town.sim.centre({ x, y, size })]);
}

// Every home the signal reaches, wherever its road goes. A second mast shares the audience.
function broadcast(pass: Pass, lot: Lot & { base: number; comp: number }, placed?: Building): VisitUse {
  const { town } = pass, type = BT.BROADCAST_CENTER, jobs = BUILDINGS[type].jobs!, masts: Building[] = [];
  const crew = lot.comp < 0 || placed?.fire ? 0 : !placed ? 1 : Math.min(placed.occ, staffTarget(placed, pass.fill(placed))) / jobs;
  const range = signalReach(lot.base), homes: Building[] = [];
  const hears = (mast: Lot & { base: number }, b: Lot, r = signalReach(mast.base)) =>
    Math.hypot(b.x + b.size / 2 - mast.x - mast.size / 2, b.y + b.size / 2 - mast.y - mast.size / 2) <= r;
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    if (b.type === type) { if (b !== placed && open(pass, b)) masts.push(b); continue; }
    if (BUILDINGS[b.type].kind === 'res' && b.occ && !b.fire && hears(lot, b, range)) homes.push(b);
  }
  let reachable = 0, crowd = 0;
  const rivals = new Set<Building>();
  for (const b of homes) {
    let n = 1;
    for (const mast of masts) if (hears(mast, b)) { rivals.add(mast); n++; }
    reachable += b.occ;
    crowd += b.occ / n;
  }
  const { audience, most } = adBreaks, demand = crowd / audience;
  const capacity = crew ? Math.max(1, Math.round(most * crew)) : 0, served = Math.min(capacity, demand);
  return {
    state: !served ? 'closed' : served * 2 >= capacity ? 'busy' : 'open', reachable, served, capacity, range,
    income: PAY.broadcast_center * served, potential: PAY.broadcast_center * Math.min(most, demand),
    ...(rivals.size && { rivals: rivals.size }),
  };
}

// What each farm's year looks like on its lot (districts/driver.ts). A new plot hasn't opened yet.
function season(town: Town, type: number): SiteOperation['state'] {
  const { month } = town;
  switch (type) {
    case BT.ORCHARD: return during(SEASONS.blossom, month) ? 'event' : during(SEASONS.harvest, month) ? 'busy' : 'open';
    case BT.APIARY: return during(SEASONS.deepWinter, month) ? 'closed' : during(SEASONS.swarm, month) ? 'event' : during(SEASONS.honey, month) ? 'busy' : 'open';
    case BT.VINEYARD: return during(SEASONS.harvest, month) ? 'busy' : during(SEASONS.deepWinter, month) ? 'closed'
      : during(SEASONS.summer, month) && evening(town) ? 'event' : 'open';
    case BT.GREENHOUSE: return during(SEASONS.deepWinter, month) ? 'event' : 'busy';
    case BT.FISH_FARM: return month % 3 === 2 ? 'busy' : 'open';
    default: return 'open';
  }
}

// A grower with nobody to visit it. `grown` is its share of a full harvest.
function growing(pass: Pass, lot: Lot & Pick<Building, 'type' | 'comp'>, grown: number, placed?: Building): SiteOperation & { reachable?: number; rivals?: number } {
  const { town } = pass, { type, x, y, size } = lot, jobs = BUILDINGS[type].jobs!;
  const crew = lot.comp < 0 || placed?.fire ? 0 : !placed ? 1 : Math.min(placed.occ, staffTarget(placed, pass.fill(placed))) / jobs;
  let full = 0, idle = 0, bonus: boolean | undefined, served: number | undefined, reachable: number | undefined, rivals = 0;
  switch (type) {
    case BT.ORCHARD: full = PAY.orchard; break;
    case BT.FISH_FARM: full = PAY.fish_farm; break;
    case BT.GREENHOUSE: full = PAY.greenhouse; break;
    case BT.VINEYARD:
      bonus = town.world.riseSide(x, y, size) >= 0;
      full = (bonus ? PAY.hillside : PAY.vineyard) * cleanAir(town, x, y, size);
      break;
    case BT.APIARY: {
      // Bees find nothing in a new plot, or in a field nobody works.
      const busy = placed && working(placed, pass.fill);
      const fields = busy ? [...pass.bees].filter(([, hive]) => hive === placed).map(([field]) => field) : freeFields(pass, lot);
      served = !placed || busy ? fields.filter(b => working(b, pass.fill)).length : 0;
      reachable = fields.length;
      // Yards that are nearer to a field its bees could reach, or as near and came first.
      rivals = new Set([...pass.bees].filter(([field, hive]) => hive !== placed && apart(lot, field) <= BEE_RANGE && nearer(field, lot, hive) >= 0)
        .map(([, hive]) => hive)).size;
      full = PAY.apiary * reachable;
      idle = PAY.apiary * (reachable - served);
      break;
    }
  }
  return {
    state: crew > 0 && grown > 0 ? season(town, type) : 'closed',
    income: Math.round((full - idle) * crew * grown), potential: Math.round(full),
    ...(bonus !== undefined && { bonus }), ...(served !== undefined && { served, reachable }), ...(rivals && { rivals }),
  };
}

// Fields a new Bee Yard would serve: those no working one is in range of, and those it's nearer.
function freeFields({ town, bees }: Pass, lot: Lot): Building[] {
  return ([...town.world.buildings.values()] as Building[]).filter(b => {
    if (!isField(b) || b.comp < 0 || apart(lot, b) > BEE_RANGE) return false;
    const hive = bees.get(b);
    return !hive || nearer(b, lot, hive) < 0;
  });
}

// How many more people a new farm would feed thanks to bees: those already here, on a new field,
// or its own, on the fields that have none yet.
export function beeGain(town: Town, type: number, x: number, y: number): number {
  const def: BuildingDef = BUILDINGS[type], lot = { x, y, size: def.size }, field = isField({ type });
  if (!town.sim.comp || !field && type !== BT.APIARY) return 0;
  const fill = fillNow(town);
  const near = ([...town.world.buildings.values()] as Building[]).filter(b => working(b, fill) && apart(b, lot) <= BEE_RANGE);
  if (field) return near.some(b => b.type === BT.APIARY) ? Math.round(farmCapacity(def) * BEE_HARVEST) - farmCapacity(def) : 0;
  const bees = keepers(town, fill);
  return near.reduce((more, b) => isField(b) && !bees.has(b) ? more + farmFood(b, fill(b), true) - farmFood(b, fill(b)) : more, 0);
}

function passOf(town: Town, fill: Float64Array, market: Market | undefined, local: number): Pass {
  const net = (comp: number) => town.sim.figures.networks[comp], at = fillFrom(fill);
  return {
    town, local, pop: market?.pop ?? town.sim.figures.pop, fill: at,
    labor: comp => comp < 0 ? 0 : market ? market.netLabor[comp] - market.netJobs[comp] : (net(comp)?.labor ?? 0) - (net(comp)?.jobs ?? 0),
    outside: comp => comp < 0 ? 0 : market ? market.netOutside[comp] : net(comp)?.outside ?? 0,
    bees: keepers(town, at), shared: new Map(),
  };
}

// The quote for all of them, as quoteIndustry and quoteServices make theirs.
export function quoteVisits(town: Town, fill: Float64Array, sites: Operations, market?: Market, local = 0): number {
  if (!town.sim?.comp) return 0;
  const pass = passOf(town, fill, market, local);
  let income = 0;
  const add = (id: number, op: SiteOperation) => { sites.set(id, op); income += op.income; };
  for (const site of serviceLayout(town).sites.values()) if (isVisited(site.type)) add(site.building.id, visit(pass, site, site.building));
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    if (b.type === BT.BROADCAST_CENTER) add(b.id, broadcast(pass, b, b));
    else if (b.farm && isGrower(BUILDINGS[b.type]) && !isVisited(b.type)) add(b.id, growing(pass, b, b.farm.stage / 2, b));
  }
  return income;
}

// The same reading for a lot that isn't built, once grown and with its own crew full.
export function previewVisit(town: Town, plan: Pick<Plan, 'type' | 'x' | 'y' | 'bad'>): VisitUse | SiteOperation | null {
  const { type, x, y } = plan, { sim, world } = town;
  if (plan.bad || !type || x === undefined || y === undefined || !isQuoted(type) || !sim.comp || world.canPlace(type, x, y)) return null;
  const fill = Float64Array.from(sim.figures.networks, n => n.fill), pass = passOf(town, fill, undefined, sim.figures.food.local);
  if (isVisited(type)) {
    const site = previewAccess(town, type, x, y);
    return site && withRivals(visit(pass, site), town, site);
  }
  const { size } = BUILDINGS[type], comp = sim.networkAt(x, y, size);
  if (type === BT.BROADCAST_CENTER) return broadcast(pass, { x, y, size, comp, base: world.padHeight(x, y, size) });
  return growing(pass, { type, x, y, size, comp }, 1);
}

// The reading for one of these sites, if it has one.
export function visitUse(town: Town, id: number): VisitUse | SiteOperation | undefined {
  const b: Building | undefined = town.world.buildings.get(id);
  if (!b || !isQuoted(b.type)) return;
  const op = town.sim.operations.get(id), site = isVisited(b.type) ? serviceLayout(town).sites.get(id) : undefined;
  return op && site ? withRivals(op as VisitUse, town, site, b) : op;
}

// An Opera House earns Culture for each month of good houses, and an Art School for a term's show
// if at least half its places are taken. Occupied artist lofts earn theirs in street.ts.
export const TERM = 3;
export function planCulture(town: Town, close: ClosingMonth) {
  let earned = 0;
  for (const { type, building: b } of serviceLayout(town).sites.values()) {
    if (type !== BT.OPERA_HOUSE && (type !== BT.ART_SCHOOL || close.number % TERM)) continue;
    if ((town.sim.operations.get(b.id)?.served ?? 0) * 2 >= programs[type].places) earned++;
  }
  if (earned) return (target: Town) => { target.culture += earned; };
}
