import { CATALOG_COPY, type ExpansionKey } from './catalog-copy.ts';
import { fmtInt } from './util.js';

// Never renumber: saves store these IDs, including the original type of a building in ruins.
export const BT = {
  HOUSE: 1, APARTMENT: 2, SHOP: 3, OFFICE: 4, FACTORY: 5, PARK: 6, TOWNHALL: 7,
  POLICE: 8, FIRE: 9, TOWER: 10, MALL: 11, STADIUM: 12, RUINS: 13,
  CROP_FARM_3: 14, LIVESTOCK_FARM_3: 15, SHEEP_FARM_3: 16,
  WOOL_MILL_3: 17, PETTING_FARM_3: 18, CASINO_3: 19, STUDIO_3: 20, SPACE_CENTER_3: 21, LAB_3: 22,
  CROP_FARM_2: 23, LIVESTOCK_FARM_2: 24, SHEEP_FARM_2: 25,
  WOOL_MILL_2: 26, PETTING_FARM_2: 27, CASINO_2: 28, STUDIO_2: 29, SPACE_CENTER_2: 30, LAB_2: 31,
  CROP_FARM_4: 32, LIVESTOCK_FARM_4: 33, SHEEP_FARM_4: 34,
  WOOL_MILL_4: 35, PETTING_FARM_4: 36, CASINO_4: 37, STUDIO_4: 38, SPACE_CENTER_4: 39, LAB_4: 40,
  MACHINE_SHOP: 41, WRECKING_YARD: 42, CANNERY: 43, FIREWORKS_PLANT: 44,
  CEMENT_WORKS: 45, FREIGHT_YARD: 46, SHIPYARD: 47, OPTICS_PLANT: 48,
  TOWN_PLAZA: 49, SPORTS_FIELD: 50, WOODLAND_PARK: 51,
  CLINIC: 52, PUBLIC_POOL: 53, BUS_DEPOT: 54, ART_SCHOOL: 55, CITY_MUSEUM: 56,
  AMPHITHEATER: 57, FARMERS_MARKET: 58, LIBRARY: 59, SCHOOL: 60,
  STREET_SCULPTURE: 61, SCULPTURE_GARDEN: 62, MONUMENT: 63, FOUNTAIN: 64,
  STOREFRONT: 65, COURTYARD: 66, RETIREMENT: 67, WATERFRONT: 68, COMMUTER_TOWER: 69, PENTHOUSE: 70,
  ORCHARD: 71, APIARY: 72, FISH_FARM: 73, VINEYARD: 74, CORN_MAZE: 75, GREENHOUSE: 76,
  GAS_STATION: 77, DINER: 78, SUPERMARKET: 79, MOVIE_THEATER: 80,
  NIGHTCLUB: 81, HOTEL: 82, BROADCAST_CENTER: 83, HEADQUARTERS: 84,
  COACH_STATION: 85, METRO_STATION: 86, HOSPITAL: 87, BOARDWALK: 88, OBSERVATORY: 89, OPERA_HOUSE: 90, UNIVERSITY: 91,
  WIND_SCULPTURE: 92, LIGHT_FIELD: 93,
} as const;

export type BuildingType = (typeof BT)[keyof typeof BT];

// The same stable IDs for tools, saved types and district models. Never use presentation order.
type DistrictTypes = { readonly [K in ExpansionKey]: (typeof BT)[Uppercase<K>] };
export type DistrictType = DistrictTypes[ExpansionKey];
export const DISTRICT_TYPES = Object.freeze(Object.fromEntries(
  (Object.keys(CATALOG_COPY) as ExpansionKey[]).map(key => [key, BT[key.toUpperCase() as Uppercase<ExpansionKey>]]),
)) as DistrictTypes;

export const HOUSE_LEVELS = {
  1: { capacity: 6, taxPerResident: 1 },
  2: { capacity: 9, taxPerResident: 1.5 },
  3: { capacity: 12, taxPerResident: 2 },
} as const;
export type HouseLevel = keyof typeof HOUSE_LEVELS;
export const HOUSE_LEVEL_NAMES: Readonly<Record<HouseLevel, string>> = { 1: 'Cottage', 2: 'Family Home', 3: 'Townhouses' };

export const SERVICE_SHELVES = [
  { id: 'safety', name: 'Safety & Care' },
  { id: 'transit', name: 'Transit' },
  { id: 'parks', name: 'Parks & Recreation' },
  { id: 'culture', name: 'Culture & Shows' },
  { id: 'civic', name: 'Civic & Learning' },
  { id: 'public_art', name: 'Public Art' },
] as const;
export type ServiceShelf = (typeof SERVICE_SHELVES)[number]['id'];

// Titles use a subset of the population milestones, not today's census.
export const TOWN_TITLES = [
  { name: 'Hamlet', residents: 0 },
  { name: 'Village', residents: 250 },
  { name: 'Town', residents: 1000 },
  { name: 'Large Town', residents: 2500 },
  { name: 'City', residents: 5000 },
  { name: 'Metropolis', residents: 10000 },
] as const;
export type TownTitle = (typeof TOWN_TITLES)[number];
const [, VILLAGE, TOWN, LARGE_TOWN, CITY, METROPOLIS] = TOWN_TITLES;

export function titleRequirement(title: TownTitle): string {
  return `${title.name} (${fmtInt(title.residents)} residents)`;
}

export const CATEGORIES = [
  { id: 'homes', name: 'Homes', bar: 'r', color: '#6fd08c', header: 'Residents need road access to jobs.' },
  { id: 'farms', name: 'Agriculture', bar: 'a', color: '#d79570', header: 'Farms grow on their own.' },
  { id: 'commerce', name: 'Commerce', bar: 'c', color: '#5aa9f0', header: 'Offices add jobs. Shops, malls and supermarkets also help nearby Houses grow.' },
  { id: 'industry', name: 'Industry', bar: 'i', color: '#f0c94a', header: 'Industrial jobs on very different sites. Each card lists its pollution.' },
  { id: 'services', name: 'Services', header: 'Public services, parks and Public Art', shelves: SERVICE_SHELVES },
  { id: 'land', name: 'Landscape', header: 'Terrain, water and trees' },
] as const;

export type Category = (typeof CATEGORIES)[number];
// A null group never generates a tool, including in unlocked Sandbox.
type BuildingMenu =
  | { group: 'services'; shelf: ServiceShelf }
  | { group: Exclude<Category['id'], 'land' | 'services'> | null; shelf?: never };
type Influence = Readonly<{ map: 'park' | 'shop' | 'civic' | 'poll'; radius: number; strength: number }>;
// Crop, Livestock and Sheep Farms come in three plot sizes. The growers have one each.
type PlotFocus = 'crop' | 'livestock' | 'sheep';
export type Grower = 'orchard' | 'apiary' | 'fish_farm' | 'vineyard' | 'corn_maze' | 'greenhouse';
type PlotSize = 2 | 3 | 4;
export type FarmOutcome = keyof typeof outcomes;

type KindFields =
  // tax: monthly, per resident. seekers: the share of residents who look for work.
  | { kind: 'res'; residents: number; tax?: number; seekers?: number; jobs?: never; upkeep?: never; radius?: never }
  | { kind: 'farm'; focus: PlotFocus | Grower; size: 1 | PlotSize; food: number; jobs: number; residents?: never; upkeep?: number; radius?: never }
  | { kind: 'outcome'; outcome: FarmOutcome; notice: string; income: number; jobs: number; residents?: never; upkeep?: never; radius?: never }
  | { kind: 'com' | 'ind'; residents?: never; jobs: number; upkeep?: never; radius?: never }
  | { kind: 'park'; residents?: never; jobs?: never; upkeep: number; radius?: never }
  | { kind: 'art'; requiredCulture: number; residents?: never; jobs?: never; upkeep?: never; radius?: never }
  | { kind: 'civic'; residents?: never; jobs: number; upkeep: number; radius?: never }
  | { kind: 'service'; residents?: never; jobs: number; upkeep: number; cover: 'police' | 'fire'; radius: number; vehicles: number }
  | { kind: 'ruins'; residents?: never; jobs?: never; upkeep?: never; radius?: never };

export type BuildingDef = Readonly<{
  key: Lowercase<keyof typeof BT>;
  name: string;
  label: string;
  shortcut: string;
  placement?: 'single'; // Opt a 1x1 lot out of the rectangle brush.
  levels: 1 | 2 | 3 | 4;
  unlock: string | null;
  requiredTitle?: TownTitle;
  size: 1 | 2 | 3 | 4;  // Footprint in tiles. Ruins take the size of the building that burned down.
  cost: number;
  art: BuildingType;     // Model ID for the building look, not a sprite cache key.
  variants: number;
  height: number;        // Tallest variant in tiles, used to size the sprite canvas.
  fireRisk: number;      // Scales how often the building catches fire.
  needsRoad: boolean;
  needsStaff: boolean;
  effects: Influence | null;
  does: string;
  build: string;
} & BuildingMenu & KindFields>;

const base = {
  levels: 1, unlock: null, shortcut: '', needsRoad: true, needsStaff: false, effects: null,
} as const;
const happiness = 'Homes within {reach} tiles gain up to {closest} happiness points.';

// All sizes share their medium model ID. The look also carries the actual plot size.
const plotArt = {
  crop: BT.CROP_FARM_3, livestock: BT.LIVESTOCK_FARM_3, sheep: BT.SHEEP_FARM_3,
  wool_mill: BT.WOOL_MILL_3, petting_farm: BT.PETTING_FARM_3, casino: BT.CASINO_3,
  studio: BT.STUDIO_3, space_center: BT.SPACE_CENTER_3, lab: BT.LAB_3,
} as const;
export const FARM_NAMES = { crop: 'Crop', livestock: 'Livestock', sheep: 'Sheep' } as const;
export const FARM_SIZES = { 2: 'Small', 3: 'Medium', 4: 'Large' } as const;
const FIELD_FOOD = 20; // people fed per tile of an ordinary field
const farmPurpose = {
  crop: 'A steady harvest. The land stays a farm.',
  livestock: 'Raises a mix of animals. As it finishes growing, it may turn out to be a Sheep Farm, whose flock can trade its way into a different business.',
  sheep: 'Grows on its own, then every so often sends its flock out along its roads to trade. Adds a few jobs and no pollution, and eventually turns into something else.',
};

function farm(focus: PlotFocus, size: PlotSize) {
  const name = FARM_NAMES[focus], scale = FARM_SIZES[size];
  return {
    ...base, kind: 'farm', focus, group: focus === 'sheep' ? null : 'farms', needsStaff: true, size,
    key: `${focus}_farm_${size}`, name: `${scale} ${name} Farm`, label: `${name} ${size}x${size}`,
    cost: 100 * size * size, jobs: 2 * size, food: FIELD_FOOD, art: plotArt[focus], variants: 1, height: 1.6, fireRisk: 1,
    does: farmPurpose[focus], build: focus === 'sheep' ? '' : 'Connect the plot by road to homes with workers.',
  } as const;
}

// A Crop, Livestock or Sheep Farm, drawn and traded by the farms' own code.
export function isPlot(def: BuildingDef): boolean {
  return def.kind === 'farm' && Object.hasOwn(FARM_NAMES, def.focus);
}

const outcomes = {
  wool_mill: {
    name: 'Wool Mill', does: `An ordinary result of a sheep farm's trading. Replaces the farm on the same plot.`,
    notice: 'Permit office stamp: "Change of use approved. Sheep reassigned to inventory."',
  },
  petting_farm: {
    name: 'Petting Farm', does: `An ordinary result of a sheep farm's trading. Replaces the farm on the same plot.`,
    notice: 'Gate sign: "Petting Farm. Open daily. The sheep have agreed to this in writing."',
  },
  casino: {
    name: 'Casino', does: `A rare result of a sheep farm's trading. In Budget mode, pays monthly income while it has workers.`,
    notice: 'Gaming register: "License issued. Applicant signed with a hoofprint; clerk\'s notary seal attached."',
  },
  studio: {
    name: 'Music Production Studio', does: `A rare result of a sheep farm's trading. Unlocks the next locked song, if one is left. Each spot on a map earns a song only once, even if rebuilt.`,
    notice: `Neighbor's noise complaint, amended: "Withdrawn. Also, are they hiring backup singers?"`,
  },
  space_center: {
    name: 'Space Center', does: `A rare result of a sheep farm's trading. Launches a rocket every so often.`,
    notice: 'County airspace notice: "Vertical launches approved for this parcel. Please bring in outdoor livestock."',
  },
  lab: {
    name: 'Evil Research Lab', does: `A rare result of a sheep farm's trading. Brings fog, flickering street lights, an odd hum and a glow at night, with no effect on money, happiness or growth.`,
    notice: 'Night inspection memo: "Fog and hum logged within municipal tolerance. No further action."',
  },
};

// Same jobs and footprint as the farm. No tool, including in unlocked Sandbox.
function result(outcome: FarmOutcome, size: PlotSize) {
  const text = outcomes[outcome];
  return {
    ...base, ...text, kind: 'outcome', outcome, group: null, needsStaff: true, size,
    key: `${outcome}_${size}`, label: text.name, build: '', cost: 0, jobs: 2 * size,
    income: outcome === 'casino' ? 100 : 0, art: plotArt[outcome], variants: 1, height: 1.6, fireRisk: 1,
  } as const;
}

function district<K extends ExpansionKey>(key: K, requiredTitle?: TownTitle) {
  const { name, label, does, build } = CATALOG_COPY[key];
  return { ...base, key, art: DISTRICT_TYPES[key], name, label, does, build,
    requiredTitle, unlock: requiredTitle ? titleRequirement(requiredTitle) : null } as const;
}

// Provisional construction and staffing figures.
// Only police and fire stations have the dispatch contract (kind 'service').
const industry = { group: 'industry', kind: 'ind', needsStaff: true } as const;
const home = { group: 'homes', kind: 'res' } as const;
const commerce = { group: 'commerce', kind: 'com', needsStaff: true } as const;
const park = { group: 'services', shelf: 'parks', kind: 'park', needsRoad: false, fireRisk: 0 } as const;
const civic = { group: 'services', kind: 'civic', needsStaff: true, fireRisk: 0.5 } as const;

function grower(key: Grower, title: TownTitle) {
  return { ...district(key, title), kind: 'farm', group: 'farms', focus: key, needsStaff: true, fireRisk: 1 } as const;
}

// Provisional thresholds. Culture is earned once, not spent on each placement.
function publicArt(requiredCulture: number) {
  return { group: 'services', shelf: 'public_art', kind: 'art', needsRoad: false, fireRisk: 0,
    requiredCulture, unlock: `${fmtInt(requiredCulture)} Culture` } as const;
}

const catalog = {
  [BT.HOUSE]: {
    ...base, group: 'homes', label: 'House', shortcut: '1', art: BT.HOUSE, levels: 3,
    key: 'house', name: 'House', size: 1, cost: 120, kind: 'res', residents: HOUSE_LEVELS[1].capacity, variants: 6, height: 1.0, fireRisk: 1,
    does: 'A low-cost home that grows on its own.',
    build: 'Choose a street near trees or water.',
  },
  [BT.APARTMENT]: {
    ...base, group: 'homes', label: 'Apartments', shortcut: '2', art: BT.APARTMENT,
    key: 'apartment', name: 'Apartments', size: 1, cost: 900, kind: 'res', residents: 60, variants: 4, height: 2.75, fireRisk: 1.5,
    does: 'High-density housing for a small lot.',
    build: 'Choose a street with jobs to fill.',
  },
  [BT.TOWER]: {
    ...base, group: 'homes', label: 'High-Rise', art: BT.TOWER,
    key: 'tower', name: 'High-Rise', size: 3, cost: 6000, kind: 'res', residents: 360, variants: 2, height: 4.6, fireRisk: 2,
    does: 'Fills a deep lot from one street.',
    build: 'Connect it to plenty of jobs.',
  },
  [BT.SHOP]: {
    ...base, group: 'commerce', label: 'Shop', shortcut: '3', art: BT.SHOP,
    key: 'shop', name: 'Shop', size: 1, cost: 250, kind: 'com', jobs: 8, variants: 5, height: 1.0, fireRisk: 1.2,
    effects: { map: 'shop', radius: 6, strength: 0.8 },
    does: 'With staff, adds up to {closest} happiness points within {reach} tiles and helps homes grow.',
    build: 'Fill a gap on a residential street.',
  },
  [BT.OFFICE]: {
    ...base, group: 'commerce', label: 'Office', shortcut: '4', art: BT.OFFICE,
    key: 'office', name: 'Office Tower', size: 2, cost: 3500, kind: 'com', jobs: 120, variants: 4, height: 6.6, fireRisk: 1,
    does: 'Provides jobs without smoke. Does not provide shopping or meet the retail requirement for growth.',
    build: 'Choose a street with lots of job seekers.',
  },
  [BT.MALL]: {
    ...base, group: 'commerce', label: 'Mall', art: BT.MALL,
    key: 'mall', name: 'Shopping Mall', size: 3, cost: 8000, kind: 'com', jobs: 240, variants: 2, height: 1.5, fireRisk: 1.5,
    effects: { map: 'shop', radius: 11, strength: 1 },
    does: 'With staff, adds up to {closest} happiness points within {reach} tiles and helps homes grow.',
    build: 'Serve a large neighborhood. Leave room for traffic.',
  },
  [BT.FACTORY]: {
    ...base, group: 'industry', label: 'Factory', shortcut: '5', art: BT.FACTORY,
    key: 'factory', name: 'Factory', size: 2, cost: 2400, kind: 'ind', jobs: 80, variants: 3, height: 2.6, fireRisk: 4,
    effects: { map: 'poll', radius: 7, strength: 1.2 },
    does: 'Homes within {reach} tiles lose up to {closest} happiness points, even while it has no workers. High fire risk.',
    build: 'Choose an outlying site with fire cover.',
  },
  [BT.PARK]: {
    ...base, ...park, label: 'Park', shortcut: '6', art: BT.PARK,
    key: 'park', name: 'Park', size: 1, cost: 150, upkeep: 10, variants: 4, height: 1.0,
    effects: { map: 'park', radius: 5, strength: 1 },
    does: 'Homes within {reach} tiles gain up to {closest} happiness points, or {cap} with multiple parks.',
    build: 'Place near unhappy homes.',
  },
  [BT.POLICE]: {
    ...base, group: 'services', shelf: 'safety', label: 'Police', shortcut: '8', art: BT.POLICE, needsStaff: true,
    key: 'police', name: 'Police Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 50, variants: 1, height: 1.7, fireRisk: 0.5,
    cover: 'police', radius: 14, vehicles: 2,
    does: 'Cuts crime within {reach} tiles, strongest within {fullReach}. Up to {vehicles} patrol cars visit buildings in that range on its roads, halving crime at each stop. Nearby homes gain up to {closest} happiness points.',
    build: 'Target red areas in the Crime view.',
  },
  [BT.FIRE]: {
    ...base, group: 'services', shelf: 'safety', label: 'Fire', shortcut: '9', art: BT.FIRE, needsStaff: true,
    key: 'fire', name: 'Fire Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 50, variants: 1, height: 1.7, fireRisk: 0,
    cover: 'fire', radius: 14, vehicles: 2,
    does: 'Reduces fire risk within {reach} tiles, especially within {fullReach}. Up to {vehicles} engines serve all connected streets. Nearby homes gain up to {closest} happiness points.',
    build: 'Prioritize areas with high fire risk.',
  },
  [BT.TOWNHALL]: {
    ...base, group: 'services', shelf: 'civic', label: 'Town Hall', shortcut: '7', art: BT.TOWNHALL,
    key: 'townhall', name: 'Town Hall', size: 2, cost: 5000, kind: 'civic', jobs: 20, upkeep: 40, variants: 1, height: 1.8, fireRisk: 0.5,
    effects: { map: 'civic', radius: 10, strength: 1 },
    does: `${happiness} In Budget mode, a working Town Hall lets you set taxes Low, Normal or High.`,
    build: 'Build where civic pride is low.',
  },
  [BT.STADIUM]: {
    ...base, group: 'services', shelf: 'culture', label: 'Stadium', art: BT.STADIUM,
    key: 'stadium', name: 'Stadium', size: 4, cost: 20000, kind: 'civic', jobs: 60, upkeep: 100, variants: 1, height: 2.0, fireRisk: 0.5,
    effects: { map: 'civic', radius: 16, strength: 1.2 },
    does: `${happiness} While staffed, it hosts home matches: fans drive in from homes on its roads, and each result sways happiness across town for a while. In Budget mode, tickets bring in money.`,
    build: 'Cover several neighborhoods, with homes and shops along its roads.',
  },
  [BT.RUINS]: {
    ...base, group: null, label: 'Ruins', art: BT.RUINS, needsRoad: false,
    key: 'ruins', name: 'Ruins', size: 1, cost: 0, kind: 'ruins', variants: 4, height: 0.6, fireRisk: 0,
    does: 'Clear for free to reuse this lot.',
    build: '',
  },
  [BT.CROP_FARM_2]: farm('crop', 2),
  [BT.CROP_FARM_3]: farm('crop', 3),
  [BT.CROP_FARM_4]: farm('crop', 4),
  [BT.LIVESTOCK_FARM_2]: farm('livestock', 2),
  [BT.LIVESTOCK_FARM_3]: farm('livestock', 3),
  [BT.LIVESTOCK_FARM_4]: farm('livestock', 4),
  [BT.SHEEP_FARM_2]: farm('sheep', 2),
  [BT.SHEEP_FARM_3]: farm('sheep', 3),
  [BT.SHEEP_FARM_4]: farm('sheep', 4),
  [BT.WOOL_MILL_2]: result('wool_mill', 2),
  [BT.WOOL_MILL_3]: result('wool_mill', 3),
  [BT.WOOL_MILL_4]: result('wool_mill', 4),
  [BT.PETTING_FARM_2]: result('petting_farm', 2),
  [BT.PETTING_FARM_3]: result('petting_farm', 3),
  [BT.PETTING_FARM_4]: result('petting_farm', 4),
  [BT.CASINO_2]: result('casino', 2),
  [BT.CASINO_3]: result('casino', 3),
  [BT.CASINO_4]: result('casino', 4),
  [BT.STUDIO_2]: result('studio', 2),
  [BT.STUDIO_3]: result('studio', 3),
  [BT.STUDIO_4]: result('studio', 4),
  [BT.SPACE_CENTER_2]: result('space_center', 2),
  [BT.SPACE_CENTER_3]: result('space_center', 3),
  [BT.SPACE_CENTER_4]: result('space_center', 4),
  [BT.LAB_2]: result('lab', 2),
  [BT.LAB_3]: result('lab', 3),
  [BT.LAB_4]: result('lab', 4),
  [BT.MACHINE_SHOP]: {
    ...district('machine_shop'), ...industry, size: 1, height: 0.8, variants: 3, cost: 450, jobs: 12, fireRisk: 2.2,
  },
  [BT.WRECKING_YARD]: {
    ...district('wrecking_yard'), ...industry, size: 3, height: 1.7, variants: 2, cost: 600, jobs: 12, fireRisk: 3,
  },
  [BT.CANNERY]: {
    ...district('cannery'), ...industry, size: 2, height: 1.4, variants: 3, cost: 1500, jobs: 36, fireRisk: 2.5,
  },
  [BT.FIREWORKS_PLANT]: {
    ...district('fireworks_plant', VILLAGE), ...industry, size: 1, placement: 'single', height: 1.85, variants: 2, cost: 1100, jobs: 12, fireRisk: 40,
  },
  [BT.CEMENT_WORKS]: {
    ...district('cement_works', VILLAGE), ...industry, size: 3, height: 2.65, variants: 2, cost: 3600, jobs: 90, fireRisk: 3,
    effects: { map: 'poll', radius: 6, strength: 1 },
  },
  [BT.FREIGHT_YARD]: {
    ...district('freight_yard', TOWN), ...industry, size: 3, height: 1.2, variants: 2, cost: 4000, jobs: 54, fireRisk: 2.5,
  },
  [BT.SHIPYARD]: {
    ...district('shipyard', LARGE_TOWN), ...industry, size: 4, height: 2.4, variants: 2, cost: 11000, jobs: 200, fireRisk: 4.5,
  },
  [BT.OPTICS_PLANT]: {
    ...district('optics_plant', CITY), ...industry, size: 2, height: 1.95, variants: 1, cost: 6200, jobs: 20, fireRisk: 1.2,
  },
  [BT.TOWN_PLAZA]: {
    ...district('town_plaza'), ...park, size: 2, height: 1, variants: 2, cost: 500, upkeep: 15,
    effects: { map: 'park', radius: 7, strength: 0.85 },
  },
  [BT.SPORTS_FIELD]: {
    ...district('sports_field', VILLAGE), ...park, size: 3, height: 1.45, variants: 2, cost: 1200, upkeep: 35,
    effects: { map: 'park', radius: 10, strength: 1.05 },
  },
  [BT.WOODLAND_PARK]: {
    ...district('woodland_park', TOWN), ...park, size: 4, height: 1, variants: 2, cost: 2000, upkeep: 40,
    effects: { map: 'park', radius: 14, strength: 1.2 },
  },
  [BT.CLINIC]: {
    ...district('clinic', VILLAGE), ...civic, shelf: 'safety', size: 2, height: 1, variants: 2, cost: 2500, jobs: 20, upkeep: 55,
  },
  [BT.PUBLIC_POOL]: {
    ...district('public_pool', VILLAGE), ...civic, shelf: 'parks', size: 3, height: 0.7, variants: 2, cost: 2500, jobs: 20, upkeep: 70,
  },
  [BT.BUS_DEPOT]: {
    ...district('bus_depot', TOWN), ...civic, shelf: 'transit', size: 2, height: 0.8, variants: 2, cost: 2500, jobs: 20, upkeep: 60,
  },
  [BT.ART_SCHOOL]: {
    ...district('art_school', TOWN), ...civic, shelf: 'culture', size: 2, height: 1, variants: 2, cost: 2500, jobs: 20, upkeep: 60,
  },
  [BT.CITY_MUSEUM]: {
    ...district('city_museum', LARGE_TOWN), ...civic, shelf: 'culture', size: 3, height: 1.4, variants: 2, cost: 3800, jobs: 18, upkeep: 45,
  },
  [BT.AMPHITHEATER]: {
    ...district('amphitheater', TOWN), ...civic, shelf: 'culture', size: 3, height: 2, variants: 2, cost: 2500, jobs: 20, upkeep: 70,
  },
  [BT.FARMERS_MARKET]: {
    ...district('farmers_market', VILLAGE), ...civic, shelf: 'civic', size: 2, height: 0.8, variants: 2, cost: 2500, jobs: 20, upkeep: 60,
  },
  [BT.LIBRARY]: {
    ...district('library', VILLAGE), ...civic, shelf: 'civic', size: 2, height: 1, variants: 2, cost: 3000, jobs: 18, upkeep: 45,
  },
  [BT.SCHOOL]: {
    ...district('school', TOWN), ...civic, shelf: 'civic', size: 2, height: 0.85, variants: 2, cost: 2500, jobs: 20, upkeep: 60,
  },
  [BT.STREET_SCULPTURE]: {
    ...district('street_sculpture'), ...publicArt(4), size: 1, height: 1, variants: 4, cost: 150,
  },
  [BT.SCULPTURE_GARDEN]: {
    ...district('sculpture_garden'), ...publicArt(12), size: 2, height: 1.1, variants: 2, cost: 700,
  },
  [BT.MONUMENT]: {
    ...district('monument'), ...publicArt(24), size: 3, height: 2.7, variants: 2, cost: 1800,
  },
  [BT.FOUNTAIN]: {
    ...district('fountain'), ...publicArt(40), size: 4, height: 1.6, variants: 2, cost: 2600,
  },

  [BT.STOREFRONT]: {
    ...district('storefront', VILLAGE), ...home, size: 1, height: 2.1, variants: 3, cost: 1000, residents: 36, tax: 1.25, fireRisk: 1.4,
    effects: { map: 'shop', radius: 4, strength: 0.6 },
  },
  [BT.COURTYARD]: {
    ...district('courtyard', TOWN), ...home, size: 2, height: 1.66, variants: 2, cost: 3600, residents: 128, tax: 1.5, fireRisk: 1.5,
  },
  [BT.RETIREMENT]: {
    ...district('retirement', TOWN), ...home, size: 2, height: 0.95, variants: 2, cost: 3000, residents: 72, tax: 2, seekers: 0, fireRisk: 1,
  },
  [BT.WATERFRONT]: {
    ...district('waterfront', LARGE_TOWN), ...home, size: 2, height: 1.2, variants: 2, cost: 6500, residents: 48, tax: 5, fireRisk: 1,
  },
  [BT.COMMUTER_TOWER]: {
    ...district('commuter_tower', CITY), ...home, size: 3, height: 5.4, variants: 2, cost: 13000, residents: 540, tax: 1.25, fireRisk: 2,
  },
  [BT.PENTHOUSE]: {
    ...district('penthouse', METROPOLIS), ...home, size: 2, height: 6.4, variants: 2, cost: 45000, residents: 40, tax: 25, fireRisk: 1,
  },

  [BT.ORCHARD]: { ...grower('orchard', VILLAGE), size: 2, height: 0.8, variants: 2, cost: 700, jobs: 6, food: 20 },
  [BT.APIARY]: { ...grower('apiary', VILLAGE), size: 1, height: 0.7, variants: 2, cost: 300, jobs: 2, food: 5 },
  [BT.FISH_FARM]: { ...grower('fish_farm', TOWN), size: 2, height: 0.75, variants: 2, cost: 1600, jobs: 8, food: 60 },
  [BT.VINEYARD]: { ...grower('vineyard', LARGE_TOWN), size: 3, height: 1.2, variants: 2, cost: 4500, jobs: 14, food: 5 },
  [BT.CORN_MAZE]: { ...grower('corn_maze', LARGE_TOWN), size: 4, height: 0.9, variants: 2, cost: 1800, jobs: 10, food: 20 },
  [BT.GREENHOUSE]: { ...grower('greenhouse', CITY), size: 2, height: 0.9, variants: 2, cost: 6500, jobs: 24, food: 200, upkeep: 30 },

  [BT.GAS_STATION]: { ...district('gas_station'), ...commerce, size: 1, height: 0.75, variants: 2, cost: 400, jobs: 4, fireRisk: 3 },
  [BT.DINER]: { ...district('diner', VILLAGE), ...commerce, size: 1, height: 1.08, variants: 2, cost: 550, jobs: 8, fireRisk: 1.8 },
  [BT.SUPERMARKET]: {
    ...district('supermarket', TOWN), ...commerce, size: 2, height: 0.9, variants: 2, cost: 3200, jobs: 40, fireRisk: 1.2,
    effects: { map: 'shop', radius: 9, strength: 1 },
  },
  [BT.MOVIE_THEATER]: { ...district('movie_theater', TOWN), ...commerce, size: 2, height: 1.4, variants: 2, cost: 3200, jobs: 16, fireRisk: 1.5 },
  [BT.NIGHTCLUB]: { ...district('nightclub', LARGE_TOWN), ...commerce, size: 2, height: 1.25, variants: 2, cost: 4500, jobs: 20, fireRisk: 2.5 },
  [BT.HOTEL]: { ...district('hotel', LARGE_TOWN), ...commerce, size: 3, height: 3.3, variants: 2, cost: 8000, jobs: 60, fireRisk: 1.3 },
  [BT.BROADCAST_CENTER]: { ...district('broadcast_center', CITY), ...commerce, size: 3, height: 3.9, variants: 2, cost: 18000, jobs: 80, fireRisk: 1 },
  [BT.HEADQUARTERS]: { ...district('headquarters', METROPOLIS), ...commerce, size: 4, height: 2.7, variants: 2, cost: 90000, jobs: 800, fireRisk: 1 },

  [BT.COACH_STATION]: {
    ...district('coach_station', TOWN), ...civic, shelf: 'transit', size: 2, height: 1, variants: 2, cost: 3000, jobs: 12, upkeep: 70,
  },
  [BT.METRO_STATION]: {
    ...district('metro_station', CITY), ...civic, shelf: 'transit', size: 1, height: 0.74, variants: 2, cost: 6000, jobs: 8, upkeep: 50,
    placement: 'single',
  },
  [BT.HOSPITAL]: {
    ...district('hospital', CITY), ...civic, shelf: 'safety', size: 3, height: 3.32, variants: 2, cost: 14000, jobs: 180, upkeep: 220,
    effects: { map: 'civic', radius: 12, strength: 0.8 },
  },
  [BT.BOARDWALK]: {
    ...district('boardwalk', LARGE_TOWN), ...civic, shelf: 'parks', size: 3, height: 2.5, variants: 2, cost: 6500, jobs: 30, upkeep: 80,
    fireRisk: 1.8, effects: { map: 'park', radius: 12, strength: 1.1 },
  },
  [BT.OBSERVATORY]: {
    ...district('observatory', LARGE_TOWN), ...civic, shelf: 'culture', size: 2, height: 1.45, variants: 2, cost: 5500, jobs: 12, upkeep: 55,
    effects: { map: 'civic', radius: 20, strength: 1 },
  },
  [BT.OPERA_HOUSE]: {
    ...district('opera_house', METROPOLIS), ...civic, shelf: 'culture', size: 3, height: 2.1, variants: 2, cost: 70000, jobs: 80, upkeep: 320,
    effects: { map: 'civic', radius: 18, strength: 1.4 },
  },
  [BT.UNIVERSITY]: {
    ...district('university', CITY), ...civic, shelf: 'civic', size: 4, height: 2.6, variants: 2, cost: 30000, jobs: 160, upkeep: 350,
    effects: { map: 'civic', radius: 14, strength: 1.1 },
  },

  [BT.WIND_SCULPTURE]: { ...district('wind_sculpture'), ...publicArt(18), size: 2, height: 2.2, variants: 2, cost: 1200 },
  [BT.LIGHT_FIELD]: { ...district('light_field'), ...publicArt(60), size: 3, height: 0.8, variants: 2, cost: 4000 },
} as const satisfies Record<BuildingType, BuildingDef>;

// Keep the exact definition for BT constants while allowing placed buildings' numeric type.
export const BUILDINGS: typeof catalog & { readonly [type: number]: BuildingDef } = catalog;

// Somewhere to eat or shop next to a square or a stage.
const SHOPS = new Set<number>([BT.SHOP, BT.MALL, BT.SUPERMARKET, BT.DINER]);
export function isShop(type: number): boolean { return SHOPS.has(type); }

export function outcomeType(outcome: FarmOutcome, size: number): BuildingType {
  const type = Object.values(BT).find(type => {
    const def = BUILDINGS[type];
    return def.kind === 'outcome' && def.outcome === outcome && def.size === size;
  });
  if (!type) throw new RangeError(`Missing ${size}x${size} ${outcome}`);
  return type;
}

// A nonempty message both prevents use and tells the player how to unlock the item.
export function lockText(instruction: string | null | undefined, granted: boolean): string {
  return instruction && !granted ? `Locked: ${instruction}` : '';
}

export interface BuildProgress {
  readonly reached: number;
  readonly culture: number;
  readonly allUnlocked: boolean; // Ordinary tools only.
}

export function buildingLock(type: number | undefined, town: BuildProgress): string {
  if (!type) return '';
  const def = BUILDINGS[type];
  const granted = def.kind === 'art' ? town.culture >= def.requiredCulture
    : town.allUnlocked || (!!def.requiredTitle && town.reached >= def.requiredTitle.residents);
  return lockText(def.unlock, granted);
}

const works = Object.values(BUILDINGS).filter(def => def.kind === 'art')
  .sort((a, b) => a.requiredCulture - b.requiredCulture);

export function nextArtwork(culture: number) {
  return works.find(work => work.requiredCulture > culture);
}

// Dispatch checks eligibility separately. Even a skeleton crew can send one vehicle.
export function dispatchLimit(station: { type: number; occ: number }): number {
  const def = BUILDINGS[station.type];
  if (def.kind !== 'service') throw new Error(`${def.name} is not a station`);
  return Math.max(1, Math.round(def.vehicles * station.occ / def.jobs));
}
