/* The town's saved form and the checks a save passes before it replaces a town.

   Saves restart at version 2, with no reader for version 1 (Rob, December 17, 2026). Kept: the
   calendar, the money and the game clock; the map; every building with its ID, occupants,
   happiness and crime, and any fire with the damage it has done; burning trees; the random
   streams; House levels and streaks; farm growth and receipts; street history, Culture, City
   Statistics and the news log. Not kept, because they are rebuilt or
   start afresh: vehicles, flocks, particles, maps and trips, the undo history and this session's clock.

   A save is checked whole before any of it is used. One from a newer version, or one that fails a
   check, is refused with a SaveError, so that the shell can keep it rather than overwrite it.
   A save holds only the fields below. A later version that adds one gives itself a new version
   number, so that this version refuses its saves rather than dropping the field, and reads this
   version's saves with an upgrade step here. */
import { BT, BUILDINGS, LANDSCAPES, MAP_SIZES, MAX_HEIGHT, POP_MILESTONES, RELIEF, TERRAIN, TICKS_PER_MONTH, isRockDeco, isTreeDeco } from './config.js';
import { b64ToBytes } from './util.js';
import { World } from './world.js';
import { FIRE_TICK } from './fire.js';
import { residentCapacity, type TaxRate } from './economy.ts';
import type { FarmState, TradeReceipt } from './farms.ts';
import type { HouseState } from './houses.ts';
import { ARRIVAL_TICKS, MATCH_INTERVAL, MAX_FANS, gate, homeResult, nextKickoff, type MatchDay, type MatchResult } from './matches.ts';
import { LEANS, TRADE_ITEMS } from './trade-items.ts';
import { NEWS_LIMIT, streetSite, type NewsItem, type NewsLog, type Story } from './news.ts';
import { TownRng, type RandomState } from './rng.ts';
import { endTick, type SquirrelVisit } from './squirrels.ts';
import { inFootprint, newStreet, type District, type StreetState, type Tenant } from './street.ts';
import { KEEP_MONTHS, type CityHistoryData } from './city-history.ts';
import type { Mode } from './town.ts';

export const SAVE_VERSION = 8; // v3: typed news. v4: farms. v5: Houses. v6: street history, Culture and City Statistics. v7: farm growth months and expanded map sizes. v8: homes, farms, businesses and services for particular people.

// A building as saved. fire and burn appear only while it burns.
export interface SavedBuilding {
  id: number;
  type: number;
  x: number;
  y: number;
  variant: number;   // its look; for ruins, the type of the building that burned down
  occ: number;       // residents or workers
  happy: number;
  crime: number;
  fire?: number;     // how fiercely it burns, above 0 and up to 1
  burn?: number;     // the damage the fire has done so far
  house?: HouseState;
  farm?: FarmState;
  tradeHistory?: readonly TradeReceipt[];
}

export interface SavedWorld {
  n: number;
  seed: number;
  style: string;
  relief: string;
  terrain: string;   // a byte per tile, in base64, as are deco and road
  deco: string;
  road: string;
  h: string;         // corner heights, (n + 1) by (n + 1)
  nextId: number;    // above every building ID given out, so that none is used twice
  buildings: SavedBuilding[];
}

export type { NewsItem, NewsLog } from './news.ts';

export interface SavedFires {
  acc: number;                     // game seconds toward the next fire tick, less than one tick
  trees: Array<[number, number]>;  // burning trees: tile (y * n + x) and seconds left
}

export interface SavedTown {
  v: typeof SAVE_VERSION;
  name: string;
  mode: Mode;
  funds: number;
  month: number;
  year: number;
  timeOfDay: number;
  milestone: number;   // population milestones reached
  tick: number;
  simAcc: number;      // game seconds toward the next simulation tick
  variantSalt: number;
  rng: RandomState;
  world: SavedWorld;
  fires: SavedFires;
  news: NewsLog;
  street: StreetState;
  culture: number;
  taxRate?: Exclude<TaxRate, 'normal'>;
  matches?: MatchDay[];
  squirrels?: SquirrelVisit;
  pumps?: [id: number, cars: number][]; // The usual traffic past each Gas Station (Sim.pumps), since v8.
  emptied?: number;    // the tick its streets last started out empty, if that was lately (Sim.emptiedLately)
  cityHistory?: CityHistoryData; // Absent before observation began, including the first v6 towns.
  camera?: unknown;    // the shell's, not the town's
}

export type SaveProblem = 'older' | 'newer' | 'damaged';

export class SaveError extends Error {
  readonly kind: SaveProblem;
  constructor(kind: SaveProblem, message: string) {
    super(message);
    this.name = 'SaveError';
    this.kind = kind;
  }
}

// A save that passed every check: its fields, with the map and the random streams built from it.
export interface CheckedSave {
  saved: SavedTown;
  world: World;
  rng: TownRng;
}

const TOWN_KEYS = ['v', 'name', 'mode', 'funds', 'month', 'year', 'timeOfDay', 'milestone', 'tick', 'simAcc', 'variantSalt', 'rng', 'world', 'fires', 'news', 'camera'];
const V6_KEYS = [...TOWN_KEYS, 'culture', 'street', 'cityHistory', 'taxRate', 'matches', 'squirrels'];
const V8_KEYS = [...V6_KEYS, 'pumps', 'emptied'];
const WORLD_KEYS = ['n', 'seed', 'style', 'relief', 'terrain', 'deco', 'road', 'h', 'nextId', 'buildings'];
const BUILDING_KEYS = ['id', 'type', 'x', 'y', 'variant', 'occ', 'happy', 'crime', 'fire', 'burn'];
const HOUSE_KEYS = [...BUILDING_KEYS, 'house'];
const FARM_KEYS = [...BUILDING_KEYS, 'farm'];
const OUTCOME_KEYS = [...BUILDING_KEYS, 'tradeHistory'];
const RECEIPT_KEYS = ['farmTile', 'tradeNumber', 'month', 'year', 'partnerId', 'partnerType', 'partnerTile', 'itemId', 'lean'];
// Bounds on disk, not the current balance rules. Widen with a version upgrade.
const V4_BARN = { maxWait: 2, firstResult: 3, lastResult: 6 } as const;
const V7_FARM = { firstHarvest: 4, maturity: 8, maxWait: 7 } as const;
const V6_FARM_FIELDS = ['stage', 'tradeIn', 'receipts', 'legacyHerd'];
const V7_FARM_FIELDS = ['stage', 'grownMonths', 'tradeIn', 'receipts', 'legacyHerd'];
const V6_MAP_WIDTHS = [48, 64, 96];
const V5_HOUSE = { earliest: { 1: 0, 2: 6, 3: 18 }, decline: 12, styles: 6 } as const;
const V6_STREET = { complaints: 7, duration: 10, lofts: 13 } as const;
const maxHome = (version: number) => version >= 8 ? 600 : 360; // The High-Rise was the largest home through v7. Room to spare since.
const PROGRESS_KEYS = ['tick', 'occupants', 'burning', 'samples', 'jams', 'smokeMonths', 'jamShare'];
const MONTH_KEYS = ['year', 'month', 'pop', 'cap', 'funds', 'income', 'upkeep', 'net', 'happy', 'homes', 'residents',
  'withoutWork', 'smoke', 'parks', 'shops', 'highCrime', 'noFireCover', 'noRoad', 'oftenJammed', 'closedYear'];
const YEAR_KEYS = ['year', 'sinceMonth', 'firesObserved', 'burned', 'livedThere', 'lastFire', 'losses', 'lossesByArea',
  'levelsGained', 'levelsLost'];
const RANDOM_KEYS = ['occupancy', 'traffic', 'fire', 'events', 'trees'];
const NEWS_KEYS = ['id', 'month', 'year', 'x', 'y'];

type Fields = Record<string, unknown>;
type Calendar = { year: number; month: number; closed: number };

function need(ok: unknown, what: string): asserts ok {
  if (!ok) throw new SaveError('damaged', `Damaged save: ${what}`);
}
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown): v is number => Number.isInteger(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function knownBuilding(type: unknown, version: number): type is number {
  const last = version >= 8 ? Infinity : version >= 6 ? BT.FOUNTAIN : version >= 4 ? BT.LAB_4 : BT.RUINS;
  return int(type) && !!BUILDINGS[type] && type <= last;
}
function only(o: Fields, keys: string[], what: string): void {
  for (const k of Object.keys(o)) need(keys.includes(k), `${what} has an unknown field, ${k}`);
}
function bytes(v: unknown, length: number, what: string): Uint8Array {
  need(typeof v === 'string', what);
  let out: Uint8Array;
  try { out = b64ToBytes(v); } catch { throw new SaveError('damaged', `Damaged save: ${what}`); }
  need(out.length === length, what);
  return out;
}

// Checks a saved town (as parsed, so not yet trusted) and builds its map. Throws a SaveError and
// changes nothing when the save is from another version or fails a check.
export function checkSave(d: unknown): CheckedSave {
  need(isFields(d), 'not a saved town');
  need(int(d.v), 'no version');
  if (d.v > SAVE_VERSION) throw new SaveError('newer', `Saved by a newer version of the game (version ${d.v})`);
  if (d.v < 2) throw new SaveError('older', `Saved by an older version of the game (version ${d.v})`);
  only(d, d.v >= 8 ? V8_KEYS : d.v >= 6 ? V6_KEYS : TOWN_KEYS, 'the town');
  need(typeof d.name === 'string', 'name');
  need(d.mode === 'sandbox' || d.mode === 'budget', 'mode');
  need(finite(d.funds) && (d.mode === 'budget' || d.funds === 0), 'funds');
  need(int(d.tick) && d.tick >= 0, 'tick');
  // The calendar moves on a month every TICKS_PER_MONTH ticks from January.
  need(int(d.month) && d.month === Math.floor(d.tick / TICKS_PER_MONTH) % 12, 'month');
  need(int(d.year), 'year');
  need(finite(d.timeOfDay) && d.timeOfDay >= 0 && d.timeOfDay < 1, 'time of day');
  need(int(d.milestone) && d.milestone >= 0 && d.milestone <= POP_MILESTONES.length, 'milestones');
  need(finite(d.simAcc) && d.simAcc >= 0, 'time toward the next tick');
  need(int(d.variantSalt) && d.variantSalt >= 0, 'variant salt');
  const now = { year: d.year, month: d.month, closed: Math.floor(d.tick / TICKS_PER_MONTH) };
  const world = checkWorld(d.world, d.v, now);
  if (Object.hasOwn(d, 'taxRate')) {
    need(d.mode === 'budget' && (d.taxRate === 'low' || d.taxRate === 'high'), 'tax rate');
    need([...world.buildings.values()].some(b => b.type === BT.TOWNHALL), 'Town Hall');
  }
  need(isFields(d.rng), 'random streams');
  only(d.rng, RANDOM_KEYS, 'the random streams');
  let rng: TownRng;
  try { rng = new TownRng(world.seed, d.rng as unknown as RandomState); } catch { throw new SaveError('damaged', 'Damaged save: random streams'); }
  checkFires(d.fires, world);
  const news = readNews(d.news, world, d.v, now, d.mode);
  if (Object.hasOwn(d, 'matches')) checkMatches(d.matches, world, d.tick, d.mode, news);
  if (Object.hasOwn(d, 'squirrels')) checkVisit(d.squirrels, world, d.tick, news, now);
  if (Object.hasOwn(d, 'pumps')) checkPumps(d.pumps, world);
  if (Object.hasOwn(d, 'emptied')) need(Object.hasOwn(d, 'pumps') && count(d.emptied, d.tick - 1), 'Gas Station traffic');
  // Older saves never earned Culture. Don't infer time in smoke from the city's age.
  // Since v8 an Art School or an Opera House can earn it too, without waiting for a loft.
  const culture = d.v >= 6 ? d.culture : 0;
  need(int(culture) && Number.isSafeInteger(culture) && culture >= 0 &&
    culture <= world.n * world.n * Math.max(0, now.closed - (d.v >= 8 ? 0 : V6_STREET.lofts)), 'Culture');
  const street = d.v >= 6 ? readStreet(d.street, world, now.closed, d.tick) : newStreet();
  if (Object.hasOwn(d, 'cityHistory')) checkCityHistory(d.cityHistory, world, now, d.tick, d.mode, d.v);
  // Include House, legacy-herd and farm-growth upgrades for older saves.
  const savedWorld = d.v < SAVE_VERSION ? world.serialize() : d.world;
  return { saved: { ...d, v: SAVE_VERSION, news, culture, street, world: savedWorld } as SavedTown, world, rng };
}

function count(v: unknown, max = Number.MAX_SAFE_INTEGER): v is number {
  return int(v) && v >= 0 && v <= max;
}

function checkPumps(o: unknown, w: World): void {
  need(Array.isArray(o) && o.length > 0, 'Gas Station traffic');
  const seen = new Set<number>();
  for (const row of o as unknown[]) {
    need(Array.isArray(row) && row.length === 2, 'Gas Station traffic');
    const [id, cars] = row as unknown[];
    need(int(id) && !seen.has(id) && w.buildings.get(id)?.type === BT.GAS_STATION && finite(cars) && cars >= 0 && cars < 1e6, 'Gas Station traffic');
    seen.add(id);
  }
}

function checkVisit(o: unknown, w: World, tick: number, news: NewsLog, now: Calendar): void {
  need(isFields(o), 'squirrel visit');
  only(o, ['parkId', 'x', 'y', 'size', 'tiles', 'started', 'ends'], 'squirrel visit');
  const { parkId, x, y, size, tiles, started, ends } = o;
  need(count(parkId) && count(x) && count(y) && count(size), 'squirrel site');
  const park = w.buildings.get(parkId);
  need(park && BUILDINGS[park.type].kind === 'park' && park.x === x && park.y === y && park.size === size, 'squirrel park');
  need(count(started, tick) && ends === endTick(started) && tick < ends, 'squirrel timing');
  need(Array.isArray(tiles) && tiles.length && tiles.length <= 3, 'squirrel roads');
  const seen: number[] = [];
  for (const tile of tiles as unknown[]) {
    need(count(tile, w.n * w.n - 1) && w.road[tile] && !seen.includes(tile), 'squirrel road');
    const tx = tile % w.n, ty = Math.floor(tile / w.n);
    const distance = Math.max(0, x - tx, tx - x - size + 1) + Math.max(0, y - ty, ty - y - size + 1);
    need(seen.length ? seen.some(i => Math.abs(tx - i % w.n) + Math.abs(ty - Math.floor(i / w.n)) === 1)
      : distance === 1, 'road not by park');
    seen.push(tile);
  }
  // A city can outgrow the bounded log while the visit is still in progress.
  const notice = news.items.findLast(i => i.kind === 'squirrels' || i.kind === 'squirrelsGone');
  if (notice) need(notice.kind === 'squirrels' && notice.siteId === parkId &&
    (now.year - notice.year) * 12 + now.month - notice.month === now.closed - Math.floor(started / TICKS_PER_MONTH),
    'squirrel notice');
  else need(news.items.length === NEWS_LIMIT, 'missing squirrel notice');
}

const CROWD_KEYS = ['kickoff', 'attendance', 'target'];

function crowd(o: Fields, tile?: number) {
  const { kickoff, target, attendance } = o;
  need(count(kickoff) && kickoff > ARRIVAL_TICKS && !(kickoff % TICKS_PER_MONTH) &&
    (tile === undefined || nextKickoff(kickoff - ARRIVAL_TICKS - 1, tile) === kickoff), 'match date');
  need(count(target, MAX_FANS) && count(attendance, target), 'match attendance');
  return { kickoff, target, attendance };
}

function result(o: Fields, world: World, mode: Mode, tile?: number): MatchResult {
  const facts = crowd(o, tile);
  need((o.result === 'win' || o.result === 'loss') && (tile === undefined ||
    o.result === homeResult(world.seed, tile, facts.kickoff)), 'match result');
  need(o.receipts === gate(mode, facts.attendance), 'match receipts');
  return { ...facts, result: o.result, receipts: o.receipts };
}

function checkMatches(rows: unknown, world: World, tick: number, mode: Mode, news: NewsLog): void {
  need(Array.isArray(rows) && rows.length && rows.length < world.nextId, 'Stadiums');
  const seen = new Set<number>();
  for (const row of rows as unknown[]) {
    need(isFields(row), 'match day');
    only(row, ['siteId', 'current', 'last'], 'match day');
    const { siteId, current, last } = row;
    need(count(siteId, world.nextId - 1) && siteId && !seen.has(siteId) && (current || last), 'Stadium ID');
    seen.add(siteId);
    const site = world.buildings.get(siteId);
    need(!site || site.type === BT.STADIUM, 'Stadium site');
    const tile = site ? world.idx(site.x, site.y) : undefined;
    let latest = 0;
    if ('last' in row) {
      need(isFields(last), 'last match');
      only(last, [...CROWD_KEYS, 'result', 'receipts'], 'last match');
      const score = result(last, world, mode, tile);
      latest = score.kickoff;
      need(latest + TICKS_PER_MONTH <= tick && (site || tick < latest + 3 * TICKS_PER_MONTH), 'settled match');
      for (const report of news.items) if (report.kind === 'match' && report.siteId === siteId) {
        need(report.kickoff < latest || Object.entries(score).every(([k, v]) =>
          report[k as keyof MatchResult] === v), 'match news disagrees with result');
      }
    }
    if (!('current' in row)) continue;
    need(site && isFields(current), 'fixture');
    only(current, [...CROWD_KEYS, 'tickets'], 'fixture');
    const { kickoff, target, attendance } = crowd(current, tile);
    need(kickoff - ARRIVAL_TICKS <= tick && tick < kickoff + TICKS_PER_MONTH &&
      (!latest || latest + MATCH_INTERVAL <= kickoff), 'fixture date');
    if (tick >= kickoff) { need(!('tickets' in current), 'tickets after kickoff'); continue; }
    const { tickets } = current;
    need(Array.isArray(tickets) && tickets.length === target, 'match tickets');
    let admitted = 0;
    for (const homeId of tickets as unknown[]) {
      need(count(homeId, world.nextId - 1), 'ticket ID');
      if (!homeId) { admitted++; continue; }
      const home = world.buildings.get(homeId);
      need(!home || BUILDINGS[home.type].kind === 'res', 'ticket home');
    }
    need(admitted === attendance, 'admissions');
  }
}

// First and last tick offsets from January. Years before the first observation
// have no outcomes, even in an old town with an established street history.
function checkOutcomes(o: unknown, world: World, year: number, first: number, last: number, most: number): void {
  need(isFields(o), 'annual outcomes');
  only(o, YEAR_KEYS, 'annual outcomes');
  need(o.year === year && o.sinceMonth === (first ? Math.floor(first / TICKS_PER_MONTH) : null), 'outcome dates');
  const sites = world.n * world.n;
  const closes = Math.floor(last / TICKS_PER_MONTH) - Math.floor(first / TICKS_PER_MONTH);
  need(count(o.levelsGained) && count(o.levelsLost) && o.levelsGained + o.levelsLost <= closes * sites, 'House changes');
  need(count(o.losses, (last - first) * sites * most) && isFields(o.lossesByArea), 'occupancy losses');
  let losses = 0;
  for (const [area, n] of Object.entries(o.lossesByArea)) {
    need(/^[0-8]$/.test(area) && count(n, o.losses) && n > 0, 'neighborhood losses');
    losses += n;
  }
  need(losses === o.losses, 'occupancy loss total');
  need(typeof o.firesObserved === 'boolean' && count(o.burned, world.nextId - 1) &&
    count(o.livedThere, o.burned * most), 'fire losses');
  const at = o.lastFire;
  if (!o.burned) {
    need(at === null, 'unexpected fire site');
    return;
  }
  need(o.firesObserved && isFields(at), 'last fire');
  only(at, ['x', 'y', 'siteId'], 'last fire');
  need(int(at.x) && int(at.y) && world.inside(at.x, at.y) &&
    int(at.siteId) && at.siteId > 0 && at.siteId < world.nextId, 'last fire site');
  // Cleared ruins are fine. A replacement on the same tile has another ID.
  const ruins = world.buildings.get(at.siteId);
  if (ruins) need(ruins.type === BT.RUINS && BUILDINGS[ruins.variant].kind === 'res' &&
    ruins.x === at.x && ruins.y === at.y, 'last fire identity');
}

// Population and the bill come from the closing market. Topic counts use
// occupants after movement and House settlement, not that earlier population.
function checkMonth(o: unknown, world: World, mode: Mode, year: number, month: number, start: number, most: number): void {
  need(isFields(o), 'monthly reading');
  only(o, MONTH_KEYS, 'monthly reading');
  need(o.year === year && o.month === month, 'monthly reading date');
  need(count(o.homes, world.n * world.n) && count(o.cap, o.homes * most) && o.cap >= o.homes &&
    count(o.pop, o.cap) && count(o.residents, o.cap), 'monthly population');
  need(o.homes ? finite(o.happy) && o.happy >= 0 && o.happy <= 100 : o.happy === null, 'monthly happiness');
  need(o.withoutWork === null || (o.pop > 0 && count(o.withoutWork, o.pop)), 'monthly unemployment');
  need(count(o.highCrime, o.residents) && count(o.noRoad, o.residents), 'monthly crime and access');
  for (const n of [o.smoke, o.parks, o.shops, o.noFireCover]) {
    need(n === null || count(n, o.residents), 'monthly coverage');
  }
  need(o.oftenJammed === null || (o.homes > 0 && start <= month * TICKS_PER_MONTH &&
    count(o.oftenJammed, o.residents - o.noRoad)), 'monthly traffic');
  if (mode === 'budget') {
    need(finite(o.funds) && count(o.income) && count(o.upkeep) && o.net === o.income - o.upkeep, 'monthly bill');
  } else {
    need(o.funds === null && o.income === null && o.upkeep === null && o.net === null, 'Sandbox bill');
  }
  if (month === 11) checkOutcomes(o.closedYear, world, year, start, 12 * TICKS_PER_MONTH, most);
  else need(o.closedYear === null, 'unexpected annual outcomes');
}

function checkCityHistory(o: unknown, world: World, now: Calendar, tick: number, mode: Mode, version: number): asserts o is CityHistoryData {
  const most = maxHome(version);
  need(isFields(o), 'city history');
  only(o, ['seed', 'tick', 'sampledThrough', 'started', 'observations', 'homes', 'months', 'year'], 'city history');
  const { started, homes, months } = o;
  need(o.seed === world.seed && count(tick) && o.tick === tick && o.sampledThrough === tick &&
    count(started, tick), 'city history clock');
  const boundary = now.closed * TICKS_PER_MONTH, first = Math.max(started, boundary);
  need(o.observations === tick - first, 'city observation count');
  const closes = now.closed - Math.floor(started / TICKS_PER_MONTH);
  need(Array.isArray(months) && months.length === Math.min(closes, KEEP_MONTHS), 'city history length');
  const january = now.closed - now.month;
  const start = (jan: number) => Math.max(0, started - jan * TICKS_PER_MONTH);
  checkOutcomes(o.year, world, now.year, start(january), tick - january * TICKS_PER_MONTH, most);
  for (let i = 0; i < months.length; i++) {
    const index = now.closed - months.length + i, month = index % 12, jan = index - month;
    checkMonth(months[i], world, mode, now.year - (january - jan) / 12, month, start(jan), most);
  }

  const live = new Set<number>();
  for (const b of world.buildings.values()) if (BUILDINGS[b.type].kind === 'res') live.add(b.id);
  need(Array.isArray(homes) && homes.length === live.size, 'city history homes');
  for (const row of homes as unknown[]) {
    need(Array.isArray(row) && row.length === 2, 'home observation');
    const [id, p] = row as unknown[];
    need(int(id) && live.delete(id) && isFields(p), 'home observation ID');
    only(p, PROGRESS_KEYS, 'home observation');
    // A home can have missed ticks while off the map before Undo. Traffic
    // and fire can also change between a simulation tick and a paused save.
    need(count(p.tick, tick) && p.tick >= first && p.occupants === world.buildings.get(id).occ &&
      typeof p.burning === 'boolean', 'home observation');
    need(count(p.samples, p.tick - first) && count(p.jams, p.samples) && count(p.smokeMonths, closes), 'home counts');
    need(p.jamShare === null || (boundary - started >= TICKS_PER_MONTH && months.at(-1).oftenJammed !== null &&
      finite(p.jamShare) && count(p.jamShare * TICKS_PER_MONTH, TICKS_PER_MONTH)), 'home traffic share');
  }
}

// Read the history of real building IDs, not the transient cast or the paths.
// A road can be cut, a loft empty, or an office gone since the last close.
function readStreet(o: unknown, world: World, closed: number, tick: number): StreetState {
  need(isFields(o), 'street history');
  only(o, ['riot', 'blocks'], 'street history');
  need(typeof o.riot === 'boolean' && (!o.riot || tick > 0) && Array.isArray(o.blocks), 'street conditions');
  const blocks: District[] = [], factories = new Set<number>(), adopted = new Set<number>(), counters = new Set<number>();
  for (const row of o.blocks as unknown[]) {
    need(isFields(row), 'factory district');
    only(row, ['factoryId', 'homes', 'complaints', 'firstLoft'], 'factory district');
    const { factoryId, homes, complaints, firstLoft } = row;
    need(int(factoryId) && !factories.has(factoryId) && Array.isArray(homes), 'factory district');
    const factory = world.buildings.get(factoryId);
    need(factory?.type === BT.FACTORY, 'street factory');
    factories.add(factoryId);
    const block: District = { factoryId, homes: [] };
    if (complaints !== undefined) {
      need(isFields(complaints), 'complaints');
      only(complaints, ['officeId', 'opened'], 'complaints');
      const { officeId, opened } = complaints;
      need(int(officeId) && officeId > 0 && officeId < world.nextId &&
        (!world.buildings.has(officeId) || world.buildings.get(officeId).type === BT.OFFICE), 'complaints office');
      need(int(opened) && opened >= V6_STREET.complaints && opened <= closed, 'complaints date');
      if (opened + V6_STREET.duration > closed) {
        need(!counters.has(officeId), 'duplicate counter');
        counters.add(officeId);
      }
      block.complaints = { officeId, opened };
    }
    if (firstLoft !== undefined) {
      need(int(firstLoft) && firstLoft >= V6_STREET.lofts && firstLoft <= closed, 'first loft');
      block.firstLoft = firstLoft;
    }
    const seen = new Set<number>();
    for (const h of homes as unknown[]) {
      need(isFields(h), 'street home');
      only(h, ['homeId', 'since', 'moved'], 'street home');
      const { homeId, since, moved } = h;
      need(int(homeId) && !seen.has(homeId), 'street home ID');
      const home = world.buildings.get(homeId);
      need(home && BUILDINGS[home.type].kind === 'res' && inFootprint(factory, home), 'home outside the district');
      need(int(since) && since >= 1 && since <= closed, 'exposure date');
      const tenant: Tenant = { homeId, since };
      if (moved !== undefined) {
        need(int(moved) && block.firstLoft && moved >= block.firstLoft && moved >= since + V6_STREET.lofts - 1 && moved <= closed, 'move-in date');
        need(!adopted.has(homeId), 'duplicate loft');
        adopted.add(homeId);
        tenant.moved = moved;
      }
      block.homes.push(tenant);
      seen.add(homeId);
    }
    need(block.homes.length || block.firstLoft || block.complaints, 'empty district');
    blocks.push(block);
  }
  return { riot: o.riot, blocks };
}

function checkWorld(o: unknown, version: number, now: Calendar): World {
  need(isFields(o), 'map');
  only(o, WORLD_KEYS, 'the map');
  const n = o.n;
  need(int(n) && Object.values(MAP_SIZES).includes(n) && (version >= 7 || V6_MAP_WIDTHS.includes(n)), 'map size');
  need(int(o.seed) && o.seed >= 0 && o.seed <= 0xffffffff, 'map seed');
  need(typeof o.style === 'string' && Object.hasOwn(LANDSCAPES, o.style), 'landscape');
  need(typeof o.relief === 'string' && Object.hasOwn(RELIEF, o.relief), 'terrain relief');
  const w = new World(n, o.seed, o.style), m = n + 1;
  w.relief = o.relief;
  w.terrain.set(bytes(o.terrain, n * n, 'terrain'));
  w.deco.set(bytes(o.deco, n * n, 'trees and rocks'));
  w.road.set(bytes(o.road, n * n, 'roads'));
  w.h.set(bytes(o.h, m * m, 'heights'));
  for (let i = 0; i < n * n; i++) {
    need(w.terrain[i] <= TERRAIN.WATER && w.road[i] <= 1, 'terrain or roads');
    need(w.deco[i] === 0 || isTreeDeco(w.deco[i]) || isRockDeco(w.deco[i]), 'trees and rocks');
  }
  // Corner heights are whole steps up to MAX_HEIGHT, a tile's corners differ by a step at most,
  // and water lies at 0 (AGENTS.md).
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const c = [w.h[y * m + x], w.h[y * m + x + 1], w.h[(y + 1) * m + x + 1], w.h[(y + 1) * m + x]];
      const lo = Math.min(...c), hi = Math.max(...c);
      need(hi <= MAX_HEIGHT && hi - lo <= 1 && (w.terrain[y * n + x] !== TERRAIN.WATER || hi === 0), 'heights');
    }
  }
  w.computeWaterDist();
  // The tile grid holds building IDs in 32 bits.
  need(int(o.nextId) && o.nextId >= 1 && o.nextId <= 0xffffffff, 'next building ID');
  w.nextId = o.nextId;
  need(Array.isArray(o.buildings), 'buildings');
  const ids = new Set<number>();
  for (const r of o.buildings as unknown[]) {
    need(isFields(r), 'building');
    need(int(r.id) && r.id >= 1 && r.id < o.nextId && !ids.has(r.id), 'building ID');
    ids.add(r.id);
    need(knownBuilding(r.type, version), `building ${r.id}'s type`);
    const def = BUILDINGS[r.type];
    const leveled = version >= 5 && r.type === BT.HOUSE;
    only(r, leveled ? HOUSE_KEYS : def.kind === 'farm' ? FARM_KEYS : def.kind === 'outcome' ? OUTCOME_KEYS : BUILDING_KEYS, 'a building');
    need(int(r.variant) && r.variant >= 0 && r.variant <= 255, `building ${r.id}'s variant`);
    // Ruins take the size of the building that burned down, whose type they keep as their variant.
    const burned = r.type === BT.RUINS ? BUILDINGS[r.variant] : def;
    need(burned && burned.kind !== 'ruins' &&
      (r.type !== BT.RUINS || knownBuilding(r.variant, version)), `building ${r.id}'s variant`);
    need(int(r.x) && int(r.y) && w.canPlace(r.type, r.x, r.y, burned.size) === null, `building ${r.id}'s site`);
    const farm = def.kind === 'farm'
      ? checkFarm(r.farm, def.focus === 'sheep', r.id, r.y * n + r.x, w, now, version, def.focus === 'livestock')
      : undefined;
    if (def.kind === 'outcome') {
      need(Array.isArray(r.tradeHistory) && r.tradeHistory.length >= V4_BARN.firstResult &&
        r.tradeHistory.length <= V4_BARN.lastResult, 'outcome history');
      checkHistory(r.tradeHistory, r.id, r.y * n + r.x, w, now);
    }
    const house = leveled ? checkHouse(r.house, now.closed) : undefined;
    const room = def.kind === 'res' ? residentCapacity({ type: r.type, house }) : def.jobs ?? 0;
    need(int(r.occ) && r.occ >= 0 && r.occ <= room, `building ${r.id}'s occupants`);
    need(finite(r.happy) && r.happy >= 0 && r.happy <= 100, `building ${r.id}'s happiness`);
    need(finite(r.crime) && r.crime >= 0 && r.crime <= 1, `building ${r.id}'s crime`);
    if (r.fire === undefined) need(r.burn === undefined, `building ${r.id}'s fire damage`);
    else {
      need(finite(r.fire) && r.fire > 0 && r.fire <= 1 && def.fireRisk > 0, `building ${r.id}'s fire`);
      need(finite(r.burn) && r.burn >= 0, `building ${r.id}'s fire damage`);
    }
    w.restoreBuilding(farm ? { ...r, farm } : r, burned.size);
    const restored = w.buildings.get(r.id);
    // Older Houses used this draw modulo six. Keep the actual style, not a new roll out of twelve.
    if (version < 6 && r.type === BT.HOUSE) restored.variant %= V5_HOUSE.styles;
  }
  return w;
}

function checkHouse(value: unknown, closed: number): HouseState {
  need(isFields(value), 'House progression');
  only(value, ['level', 'goodMonths', 'badMonths'], 'House progression');
  const { level, goodMonths, badMonths } = value;
  need(level === 1 || level === 2 || level === 3, 'House level');
  // A ready House can wait for jobs or a place in the monthly quota, so good months
  // can exceed the normal threshold. Today's neighborhood need not match last month's.
  need(int(goodMonths) && goodMonths >= 0 && (level !== 3 || !goodMonths), 'House growth');
  need(int(badMonths) && badMonths >= 0 && badMonths < V5_HOUSE.decline && (level !== 1 || !badMonths), 'House decline');
  need(!(goodMonths && badMonths) && goodMonths + badMonths <= closed - V5_HOUSE.earliest[level], 'House history');
  return { level, goodMonths, badMonths };
}

// The partner can be long gone. Check the historical facts, not today's roads,
// staff or buildings on those tiles. Never reconstruct a missing receipt from news.
function checkReceipt(r: unknown, world: World, now: Calendar): asserts r is TradeReceipt {
  need(isFields(r), 'trade receipt');
  only(r, RECEIPT_KEYS, 'a trade receipt');
  const n = world.n;
  need(int(r.farmTile) && r.farmTile >= 0 && r.farmTile < n * n, 'farm tile');
  need(int(r.tradeNumber) && r.tradeNumber >= 1 && r.tradeNumber <= V4_BARN.lastResult, 'trade number');
  need(int(r.year) && int(r.month) && r.month >= 0 && r.month < 12, 'trade date');
  const ago = (now.year - r.year) * 12 + now.month - r.month;
  need(ago >= 1 && ago <= now.closed, 'unsettled trade');
  need(int(r.partnerId) && r.partnerId >= 1 && r.partnerId < world.nextId, 'trade partner');
  need(int(r.partnerType) && r.partnerType >= BT.HOUSE && r.partnerType < BT.RUINS, 'trade partner type');
  need(TRADE_ITEMS.some(item => item.id === r.itemId) && LEANS.some(lean => lean === r.lean), 'trade item');
  const size = BUILDINGS[r.partnerType].size;
  need(int(r.partnerTile) && r.partnerTile >= 0 && r.partnerTile !== r.farmTile &&
    r.partnerTile % n + size <= n && Math.floor(r.partnerTile / n) + size <= n, 'trade partner tile');
}

function checkFarm(
  f: unknown, sheep: boolean, id: number, tile: number, world: World, now: Calendar, version: number, livestock: boolean,
): FarmState {
  need(isFields(f), 'farm');
  only(f, version >= 7 ? V7_FARM_FIELDS : V6_FARM_FIELDS, 'a farm');
  need(int(f.stage) && f.stage >= 0 && f.stage <= 2 && f.stage <= now.closed, 'growth stage');
  const { firstHarvest, maturity } = V7_FARM;
  let grownMonths: number;
  if (version >= 7) {
    need(int(f.grownMonths), 'farm growth');
    if (f.stage === 0) need(f.grownMonths >= 0 && f.grownMonths < firstHarvest && f.grownMonths <= now.closed, 'farm growth');
    else if (f.stage === 1) {
      // A pre-v7 farm could reach stage one at its very first close.
      need(f.grownMonths >= firstHarvest && f.grownMonths < maturity &&
        1 + f.grownMonths - firstHarvest <= now.closed, 'farm growth');
    } else need(f.grownMonths === maturity, 'farm growth');
    grownMonths = f.grownMonths;
  } else {
    grownMonths = f.stage === 0 ? 0 : f.stage === 1 ? firstHarvest : maturity;
  }
  const canBeLegacy = version >= 6 && livestock;
  if ('legacyHerd' in f) need(canBeLegacy && f.stage < 2 && f.legacyHerd === true, 'pre-Agriculture herd');
  const maxWait = version >= 7 ? V7_FARM.maxWait : V4_BARN.maxWait;
  need(int(f.tradeIn) && f.tradeIn >= 0 && f.tradeIn <= maxWait, 'months to next trade');
  need(Array.isArray(f.receipts) && f.receipts.length < V4_BARN.lastResult, 'barn');
  if (!sheep || f.stage < 2) need(!f.receipts.length && !f.tradeIn, 'inactive barn');
  checkHistory(f.receipts, id, tile, world, now);
  const legacy = (version < 6 && livestock && f.stage < 2) || !!f.legacyHerd;
  return {
    stage: f.stage as 0 | 1 | 2,
    grownMonths,
    ...(legacy ? { legacyHerd: true } : {}),
    tradeIn: f.tradeIn,
    receipts: f.receipts,
  };
}

function checkHistory(receipts: unknown[], id: number, tile: number, world: World, now: Calendar): void {
  let previous = -Infinity;
  for (const [index, r] of receipts.entries()) {
    checkReceipt(r, world, now);
    need(r.farmTile === tile && r.partnerId !== id && r.tradeNumber === index + 1, 'receipt identity');
    const date = r.year * 12 + r.month;
    need(date > previous, 'receipt order');
    previous = date;
  }
}

function checkFires(o: unknown, w: World): void {
  need(isFields(o), 'fires');
  only(o, ['acc', 'trees'], 'the fires');
  need(finite(o.acc) && o.acc >= 0 && o.acc < FIRE_TICK, 'time toward the next fire tick');
  need(Array.isArray(o.trees), 'burning trees');
  const tiles = new Set<number>();
  for (const t of o.trees as unknown[]) {
    need(Array.isArray(t) && t.length === 2, 'a burning tree');
    const [i, left] = t as unknown[];
    need(int(i) && i >= 0 && i < w.n * w.n && !tiles.has(i), 'a burning tree\'s tile');
    need(isTreeDeco(w.deco[i]) && !w.bld[i] && !w.road[i], 'a burning tree\'s tile');
    need(finite(left) && left > 0, 'a burning tree\'s time');
    tiles.add(i);
  }
}

function readNews(o: unknown, world: World, version: number, now: Calendar, mode: Mode): NewsLog {
  need(isFields(o), 'news');
  const old = version === 2, n = world.n;
  only(o, old ? ['next', 'items'] : ['next', 'items', 'readThrough'], 'the news');
  need(int(o.next) && Number.isSafeInteger(o.next) && o.next >= 1, 'next news ID');
  const readThrough = old ? 0 : o.readThrough;
  need(int(readThrough) && readThrough >= 0 && readThrough < o.next, 'last news read');
  need(Array.isArray(o.items) && (old || o.items.length <= NEWS_LIMIT), 'news');
  const items: NewsItem[] = [];
  let last = 0;
  for (const it of o.items as unknown[]) {
    need(isFields(it), 'a news item');
    need(int(it.id) && it.id > last && it.id < o.next, 'a news item\'s ID');
    last = it.id;
    need(int(it.month) && it.month >= 0 && it.month < 12 && int(it.year), 'a news item\'s date');
    const kind = old ? 'note' : it.kind;
    let story: Story;
    switch (kind) {
      case 'note':
        need(typeof it.text === 'string', 'news text');
        story = { kind, text: it.text };
        break;
      case 'milestone':
        need(int(it.residents) && it.residents > 0, 'milestone population');
        story = { kind, residents: it.residents };
        break;
      case 'debt': story = { kind }; break;
      case 'squirrels': case 'squirrelsGone': {
        const ago = (now.year - it.year) * 12 + now.month - it.month;
        need(version >= 6 && ago >= 0 && ago <= now.closed && int(it.x) && int(it.y) &&
          (int(it.siteId) || kind === 'squirrelsGone' && it.reason === 'removed'), 'squirrel notice');
        const park = world.buildings.get(it.siteId);
        need(!park || BUILDINGS[park.type].kind === 'park' && park.x === it.x && park.y === it.y, 'squirrel news identity');
        if (kind === 'squirrels') story = { kind };
        else {
          need(it.reason === 'ended' || it.reason === 'disabled' || it.reason === 'removed', 'squirrel departure');
          story = { kind, reason: it.reason };
        }
        break;
      }
      case 'match': {
        const size = BUILDINGS[BT.STADIUM].size;
        need(version >= 6 && int(it.siteId) && count(it.x, n - size) && count(it.y, n - size), 'match news site');
        const site = world.buildings.get(it.siteId);
        need(!site || site.type === BT.STADIUM && site.x === it.x && site.y === it.y, 'match news identity');
        const facts = result(it, world, mode, world.idx(it.x, it.y));
        const ago = (now.year - it.year) * 12 + now.month - it.month;
        need(ago >= 1 && facts.kickoff === (now.closed - ago) * TICKS_PER_MONTH &&
          !items.some(i => i.kind === kind && i.siteId === it.siteId && i.kickoff === facts.kickoff), 'match news date');
        story = { kind, ...facts };
        break;
      }
      case 'complaints': case 'lofts': case 'riot': {
        need(version >= 6 && int(it.siteId) && int(it.x) && int(it.y), 'street news site');
        const ago = (now.year - it.year) * 12 + now.month - it.month;
        need(ago >= 0 && ago <= now.closed, 'street news date');
        const b = world.buildings.get(it.siteId);
        if (b) need(streetSite(kind, it.x, it.y, b), 'street news identity');
        story = { kind };
        break;
      }
      case 'trade': {
        need(version >= 4 && int(it.siteId) && int(it.x) && int(it.y), 'trade news site');
        const r = it.receipt;
        checkReceipt(r, world, now);
        need(r.farmTile === it.y * n + it.x && r.partnerId !== it.siteId &&
          r.year === it.year && r.month === it.month, 'trade news facts');
        const b = world.buildings.get(it.siteId);
        if (b) {
          const earned = (b.farm?.receipts ?? b.tradeHistory)?.[r.tradeNumber - 1];
          need(earned && Object.entries(r).every(([k, v]) => earned[k] === v), 'trade news does not match barn');
        }
        story = { kind, receipt: { ...r } };
        break;
      }
      case 'transformation': {
        need(version >= 4 && int(it.siteId) && int(it.buildingType) &&
          BUILDINGS[it.buildingType]?.kind === 'outcome', 'farm transformation');
        const b = world.buildings.get(it.siteId);
        if (b) {
          const last = b.tradeHistory?.at(-1);
          need(it.buildingType === b.type && b.x === it.x && b.y === it.y &&
            last?.year === it.year && last?.month === it.month, 'transformation news facts');
        }
        story = { kind, buildingType: it.buildingType };
        break;
      }
      case 'fire': case 'extinguished': case 'burned':
        // A type may have become fireproof since this report.
        need(knownBuilding(it.buildingType, version) && it.buildingType !== BT.RUINS, 'news building type');
        story = { kind, buildingType: it.buildingType };
        break;
      default: throw new SaveError('damaged', 'Damaged save: unknown news story');
    }
    only(it, old ? [...NEWS_KEYS, 'text'] : [...NEWS_KEYS, 'siteId', ...Object.keys(story)], 'a news item');
    const item: NewsItem = { ...story, id: it.id, month: it.month, year: it.year };
    if (it.x !== undefined || it.y !== undefined || it.siteId !== undefined) {
      need(int(it.x) && int(it.y) && it.x >= 0 && it.y >= 0 && it.x < n && it.y < n, 'a news item\'s place');
      item.x = it.x;
      item.y = it.y;
      if (it.siteId !== undefined) {
        need(int(it.siteId) && it.siteId > 0 && it.siteId < world.nextId, 'news site ID');
        item.siteId = it.siteId;
      }
    }
    items.push(item);
  }
  return { next: o.next, readThrough, items: items.slice(-NEWS_LIMIT) };
}
