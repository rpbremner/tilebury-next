/* What's around a building that changes how it looks: which of its art's scenes to show
   (DistrictSpec.scenes). Every scene follows from something the player built, and the town never
   depends on it. The core's rules are in src/core/visits.ts.

   Distances are clear tiles between two lots. Most scenes change only when the map does. Smoke and
   traffic come and go, so the driver asks again now and then. */
import { BT, BUILDINGS } from '../../core/config.js';
import type { Building } from '../../core/town.ts';
import type { DistrictKey } from './art.ts';

export interface SceneTown {
  readonly world: { readonly buildings: ReadonlyMap<number, Building> };
  readonly pop: number;
  smoke(b: Building): number;     // 0 to 1 over the middle of its lot
  traffic(b: Building): number;   // the busiest road beside it, in the units of TRAFFIC_HEAVY
}

type Lot = Pick<Building, 'x' | 'y' | 'size'>;
function apart(a: Lot, b: Lot): number {
  return Math.hypot(Math.max(0, a.x - b.x - b.size, b.x - a.x - a.size), Math.max(0, a.y - b.y - b.size, b.y - a.y - a.size));
}

const LIVESTOCK = new Set<number>([
  BT.LIVESTOCK_FARM_2, BT.LIVESTOCK_FARM_3, BT.LIVESTOCK_FARM_4, BT.SHEEP_FARM_2, BT.SHEEP_FARM_3, BT.SHEEP_FARM_4,
  BT.PETTING_FARM_2, BT.PETTING_FARM_3, BT.PETTING_FARM_4,
]);
const TALL = new Set<number>([BT.TOWER, BT.COMMUTER_TOWER, BT.PENTHOUSE]);
const FIELDS = new Set<number>([BT.CROP_FARM_2, BT.CROP_FARM_3, BT.CROP_FARM_4, BT.ORCHARD, BT.VINEYARD, BT.CORN_MAZE]);
const homes = { has: (type: number) => BUILDINGS[type].kind === 'res' };
interface Types { has(type: number): boolean }
const any = (...types: number[]): Types => new Set(types);

// The nearest of these within range, not counting itself.
function nearest(town: SceneTown, b: Building, types: Types, range: number): Building | undefined {
  let best: Building | undefined, close = Infinity;
  for (const other of town.world.buildings.values()) {
    if (other === b || !types.has(other.type)) continue;
    const d = apart(b, other);
    if (d <= range && d < close) { best = other; close = d; }
  }
  return best;
}
const near = (types: Types, range: number) => (town: SceneTown, b: Building) => nearest(town, b, types, range) ? 1 : 0;
const inTown = (types: Types) => near(types, Infinity);

const SCENES: Partial<Readonly<Record<DistrictKey, (town: SceneTown, b: Building, facing: number) => number>>> = {
  storefront: near(any(BT.SUPERMARKET), 6),
  courtyard: near(any(BT.SCHOOL), 6),
  // Something worth watching goes by, or the young people next door stay up late.
  retirement: (town, b) => nearest(town, b, any(BT.NIGHTCLUB), 10) ? 2
    : nearest(town, b, any(BT.POLICE, BT.FIRE, BT.BUS_DEPOT), 4) || town.traffic(b) >= 6 ? 1 : 0,
  // Everyone's boat is a little bigger than next door's.
  waterfront: (town, b) => {
    let neighbors = 0;
    for (const other of town.world.buildings.values()) if (other !== b && other.type === b.type && apart(b, other) <= 10) neighbors++;
    return Math.min(3, neighbors);
  },
  commuter_tower: near(any(BT.BUS_DEPOT, BT.METRO_STATION, BT.COACH_STATION), 6),
  penthouse: near(any(BT.PARK), 1),
  orchard: (town, b) => nearest(town, b, any(BT.SCHOOL), 2) || nearest(town, b, homes, 0) ? 1 : 0,
  apiary: near(FIELDS, 2),
  fish_farm: near(any(BT.SHOP, BT.DINER, BT.SUPERMARKET, BT.FARMERS_MARKET), 5),
  vineyard: (town, b) => town.smoke(b) > 0 ? 1 : nearest(town, b, any(BT.HOTEL), Infinity) ? 2 : 0,
  corn_maze: near(any(BT.TOWER, BT.OFFICE, BT.COMMUTER_TOWER), 6),
  greenhouse: near(homes, 3),
  gas_station: (town, b) => town.traffic(b) >= 8 ? 1 : 0,
  diner: (town, b) => nearest(town, b, any(BT.RETIREMENT), 8) ? 2 : nearest(town, b, any(BT.POLICE), 5) ? 1 : 0,
  supermarket: near(LIVESTOCK, 6),
  movie_theater: near(LIVESTOCK, 10),
  nightclub: near(any(BT.RETIREMENT), 10),
  hotel: near(any(BT.AMPHITHEATER, BT.OPERA_HOUSE), 6),
  broadcast_center: town => town.pop >= 10000 ? 2 : town.pop >= 6500 ? 1 : 0,
  headquarters: near(LIVESTOCK, 8),
  coach_station: inTown(any(BT.HOTEL)),
  metro_station: near(any(BT.PARK, BT.TOWN_PLAZA), 3),
  hospital: town => town.pop >= 8000 ? 1 : 0,
  boardwalk: (town, b) => town.smoke(b) > 0 ? 1 : 0,
  // The dome turns to whichever tall home is nearest. Its scenes count around the model from the
  // back, 1 to 4, so take off the turn the whole building has made.
  observatory: (town, b, facing) => {
    const home = nearest(town, b, TALL, 14);
    if (!home) return 0;
    const dx = home.x + home.size / 2 - b.x - b.size / 2, dy = home.y + home.size / 2 - b.y - b.size / 2;
    const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    return 1 + ((side - facing) & 3);
  },
  opera_house: near(any(BT.RETIREMENT), 12),
  university: near(any(BT.POLICE), 8),
  wind_sculpture: near(LIVESTOCK, 8),
  light_field: near(any(BT.OBSERVATORY), 14),
};

export function sceneOf(key: DistrictKey, town: SceneTown, b: Building, facing: number): number { return SCENES[key]?.(town, b, facing) ?? 0; }

// Whether a scene can change without an edit, so that the driver asks again.
const LIVE = new Set<DistrictKey>(['retirement', 'vineyard', 'gas_station', 'broadcast_center', 'hospital', 'boardwalk']);
export function liveScene(key: DistrictKey): boolean { return LIVE.has(key); }
