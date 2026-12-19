/* The town's saved form and the checks a save passes before it replaces a town.

   Saves restart at version 2, with no reader for version 1 (Rob, December 17, 2026). Kept: the
   calendar, the money and the game clock; the map; every building with its ID, occupants,
   happiness and crime, and any fire with the damage it has done; burning trees; the random
   streams; and the news log. Not kept, because they are rebuilt or start afresh: vehicles,
   particles, the simulation's maps and trips, the undo history, and this session's clock.

   A save is checked whole before any of it is used. One from a newer version, or one that fails a
   check, is refused with a SaveError, so that the shell can keep it rather than overwrite it.
   A save holds only the fields below. A later version that adds one gives itself a new version
   number, so that this version refuses its saves rather than dropping the field, and reads this
   version's saves with an upgrade step here. */
import { BT, BUILDINGS, LANDSCAPES, MAP_SIZES, MAX_HEIGHT, POP_MILESTONES, RELIEF, TERRAIN, TICKS_PER_MONTH, isRockDeco, isTreeDeco } from './config.js';
import { b64ToBytes } from './util.js';
import { World } from './world.js';
import { FIRE_TICK } from './fire.js';
import { NEWS_LIMIT, type NewsItem, type NewsLog, type Story } from './news.ts';
import { TownRng, type RandomState } from './rng.ts';
import type { Mode } from './town.ts';

export const SAVE_VERSION = 3; // Version 2 had only text and an optional tile for each story.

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
const WORLD_KEYS = ['n', 'seed', 'style', 'relief', 'terrain', 'deco', 'road', 'h', 'nextId', 'buildings'];
const BUILDING_KEYS = ['id', 'type', 'x', 'y', 'variant', 'occ', 'happy', 'crime', 'fire', 'burn'];
const RANDOM_KEYS = ['occupancy', 'traffic', 'fire', 'events', 'trees'];
const NEWS_KEYS = ['id', 'month', 'year', 'x', 'y'];

type Fields = Record<string, unknown>;

function need(ok: unknown, what: string): asserts ok {
  if (!ok) throw new SaveError('damaged', `Damaged save: ${what}`);
}
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown): v is number => Number.isInteger(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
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
  only(d, TOWN_KEYS, 'the town');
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
  const world = checkWorld(d.world);
  need(isFields(d.rng), 'random streams');
  only(d.rng, RANDOM_KEYS, 'the random streams');
  let rng: TownRng;
  try { rng = new TownRng(world.seed, d.rng as unknown as RandomState); } catch { throw new SaveError('damaged', 'Damaged save: random streams'); }
  checkFires(d.fires, world);
  const news = readNews(d.news, world, d.v);
  return { saved: { ...d, v: SAVE_VERSION, news } as SavedTown, world, rng };
}

function checkWorld(o: unknown): World {
  need(isFields(o), 'map');
  only(o, WORLD_KEYS, 'the map');
  const n = o.n;
  need(int(n) && Object.values(MAP_SIZES).includes(n), 'map size');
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
  need(Array.isArray(o.buildings), 'buildings');
  const ids = new Set<number>();
  for (const r of o.buildings as unknown[]) {
    need(isFields(r), 'building');
    only(r, BUILDING_KEYS, 'a building');
    need(int(r.id) && r.id >= 1 && r.id < o.nextId && !ids.has(r.id), 'building ID');
    ids.add(r.id);
    const def = int(r.type) ? BUILDINGS[r.type] : undefined;
    need(def, `building ${r.id}'s type`);
    need(int(r.variant) && r.variant >= 0 && r.variant <= 255, `building ${r.id}'s variant`);
    // Ruins take the size of the building that burned down, whose type they keep as their variant.
    const burned = r.type === BT.RUINS ? BUILDINGS[r.variant] : def;
    need(burned && burned.kind !== 'ruins', `building ${r.id}'s variant`);
    need(int(r.x) && int(r.y) && w.canPlace(r.type, r.x, r.y, burned.size) === null, `building ${r.id}'s site`);
    const room = def.kind === 'res' ? def.residents : def.jobs ?? 0;
    need(int(r.occ) && r.occ >= 0 && r.occ <= room, `building ${r.id}'s occupants`);
    need(finite(r.happy) && r.happy >= 0 && r.happy <= 100, `building ${r.id}'s happiness`);
    need(finite(r.crime) && r.crime >= 0 && r.crime <= 1, `building ${r.id}'s crime`);
    if (r.fire === undefined) need(r.burn === undefined, `building ${r.id}'s fire damage`);
    else {
      need(finite(r.fire) && r.fire > 0 && r.fire <= 1 && def.fireRisk > 0, `building ${r.id}'s fire`);
      need(finite(r.burn) && r.burn >= 0, `building ${r.id}'s fire damage`);
    }
    w.restoreBuilding(r, burned.size);
  }
  w.nextId = o.nextId;
  return w;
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

function readNews(o: unknown, world: World, version: number): NewsLog {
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
      case 'fire': case 'extinguished': case 'burned':
        // A type may have become fireproof since this report.
        need(int(it.buildingType) && BUILDINGS[it.buildingType] && it.buildingType !== BT.RUINS, 'news building type');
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
