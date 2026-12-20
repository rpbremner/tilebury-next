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
} as const;

export type BuildingType = (typeof BT)[keyof typeof BT];

export const HOUSE_LEVELS = {
  1: { capacity: 6, taxPerResident: 2 },
  2: { capacity: 9, taxPerResident: 2.5 },
  3: { capacity: 12, taxPerResident: 3 },
} as const;
export type HouseLevel = keyof typeof HOUSE_LEVELS;
export const HOUSE_LEVEL_NAMES: Readonly<Record<HouseLevel, string>> = { 1: 'Cottage', 2: 'Family Home', 3: 'Townhouses' };

export const CATEGORIES = [
  { id: 'homes', name: 'Homes', bar: 'r', color: '#6fd08c', header: 'Residents need road access to jobs.' },
  { id: 'commerce', name: 'Commerce', bar: 'c', color: '#5aa9f0', header: 'Local jobs and a happiness boost for nearby homes.' },
  { id: 'industry', name: 'Industry', bar: 'i', color: '#f0c94a', header: 'Industrial jobs and local pollution.' },
  { id: 'farms', name: 'Farms', header: 'Farms grow on their own.' },
  { id: 'services', name: 'Services', header: 'Happiness and public safety' },
  { id: 'land', name: 'Landscape', header: 'Terrain, water and trees' },
] as const;

export type Category = (typeof CATEGORIES)[number];
type BuildingGroup = Exclude<Category['id'], 'land'>;
type Influence = Readonly<{ map: 'park' | 'shop' | 'civic' | 'poll'; radius: number; strength: number }>;
type FarmFocus = 'crop' | 'livestock' | 'sheep';
type PlotSize = 2 | 3 | 4;
export type FarmOutcome = keyof typeof outcomes;

type KindFields =
  | { kind: 'res'; residents: number; jobs?: never; upkeep?: never; radius?: never }
  | { kind: 'farm'; focus: FarmFocus; jobs: number; residents?: never; upkeep?: never; radius?: never }
  | { kind: 'outcome'; outcome: FarmOutcome; notice: string; income: number; jobs: number; residents?: never; upkeep?: never; radius?: never }
  | { kind: 'com' | 'ind'; residents?: never; jobs: number; upkeep?: never; radius?: never }
  | { kind: 'park'; residents?: never; jobs?: never; upkeep: number; radius?: never }
  | { kind: 'civic'; residents?: never; jobs: number; upkeep: number; radius?: never }
  | { kind: 'service'; residents?: never; jobs: number; upkeep: number; cover: 'police' | 'fire'; radius: number; vehicles: number }
  | { kind: 'ruins'; residents?: never; jobs?: never; upkeep?: never; radius?: never };

export type BuildingDef = Readonly<{
  key: Lowercase<keyof typeof BT>;
  name: string;
  group: BuildingGroup | null; // No tool for ruins or other buildings the player can't build.
  label: string;
  shortcut: string;
  levels: 1 | 2 | 3 | 4;
  unlock: string | null;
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
} & KindFields>;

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
const farmPurpose = {
  crop: 'Grows crops on its own over a few months and stays a farm. Adds a few jobs and no pollution.',
  livestock: 'Raises a mix of animals, grows on its own over a few months, and stays a farm. Adds a few jobs and no pollution.',
  sheep: 'Grows on its own, then periodically sends its flock by road to trade with a reachable building. Adds a few jobs and no pollution, and eventually turns into something else.',
};

function farm(focus: FarmFocus, size: PlotSize) {
  const name = FARM_NAMES[focus], scale = FARM_SIZES[size];
  return {
    ...base, kind: 'farm', focus, group: 'farms', needsStaff: true, size,
    key: `${focus}_farm_${size}`, name: `${scale} ${name} Farm`, label: `${name} ${size}x${size}`,
    cost: 100 * size * size, jobs: 2 * size, art: plotArt[focus], variants: 1, height: 1.6, fireRisk: 1,
    does: farmPurpose[focus], build: 'Connect the plot by road to homes with workers.',
  } as const;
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
    name: 'Casino', does: `A rare result of a sheep farm's trading. Pays monthly income.`,
    notice: 'Gaming register: "License issued. Applicant signed with a hoofprint; clerk\'s notary seal attached."',
  },
  studio: {
    name: 'Music Production Studio', does: `A rare result of a sheep farm's trading. Unlocks the next locked song and its genre in the song picker.`,
    notice: `Neighbor's noise complaint, amended: "Withdrawn. Also, are they hiring backup singers?"`,
  },
  space_center: {
    name: 'Space Center', does: `A rare result of a sheep farm's trading. Launches a rocket every so often.`,
    notice: 'County airspace notice: "Vertical launches approved for this parcel. Please bring in outdoor livestock."',
  },
  lab: {
    name: 'Evil Research Lab', does: `A rare result of a sheep farm's trading. Brings fog, flickering street lights, an odd hum, and a glow at night, with no effect on money, happiness, or growth.`,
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

const catalog = {
  [BT.HOUSE]: {
    ...base, group: 'homes', label: 'House', shortcut: '1', art: BT.HOUSE, levels: 3,
    key: 'house', name: 'House', size: 1, cost: 120, kind: 'res', residents: HOUSE_LEVELS[1].capacity, variants: 6, height: 1.0, fireRisk: 1,
    does: 'A low-cost starter home. It grows on its own when its street is happy and has jobs and shops.',
    build: 'Choose a street near trees or water.',
  },
  [BT.APARTMENT]: {
    ...base, group: 'homes', label: 'Apartments', shortcut: '2', art: BT.APARTMENT,
    key: 'apartment', name: 'Apartments', size: 1, cost: 600, kind: 'res', residents: 60, variants: 4, height: 2.75, fireRisk: 1.5,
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
    does: happiness,
    build: 'Tuck it into a gap on a residential street.',
  },
  [BT.OFFICE]: {
    ...base, group: 'commerce', label: 'Office', shortcut: '4', art: BT.OFFICE,
    key: 'office', name: 'Office Tower', size: 2, cost: 2000, kind: 'com', jobs: 120, variants: 4, height: 6.6, fireRisk: 1,
    effects: { map: 'shop', radius: 5, strength: 0.5 },
    does: happiness,
    build: 'Add jobs on streets with high unemployment.',
  },
  [BT.MALL]: {
    ...base, group: 'commerce', label: 'Mall', art: BT.MALL,
    key: 'mall', name: 'Shopping Mall', size: 3, cost: 8000, kind: 'com', jobs: 240, variants: 2, height: 1.5, fireRisk: 1.5,
    effects: { map: 'shop', radius: 11, strength: 1 },
    does: happiness,
    build: 'Place it in the center of a large neighborhood.',
  },
  [BT.FACTORY]: {
    ...base, group: 'industry', label: 'Factory', shortcut: '5', art: BT.FACTORY,
    key: 'factory', name: 'Factory', size: 2, cost: 1500, kind: 'ind', jobs: 80, variants: 3, height: 2.6, fireRisk: 4,
    effects: { map: 'poll', radius: 7, strength: 1.2 },
    does: 'Homes within {reach} tiles lose up to {closest} happiness points. High fire risk.',
    build: 'Choose an outlying site with fire cover.',
  },
  [BT.PARK]: {
    ...base, group: 'services', label: 'Park', shortcut: '6', art: BT.PARK, needsRoad: false,
    key: 'park', name: 'Park', size: 1, cost: 150, kind: 'park', upkeep: 10, variants: 4, height: 1.0, fireRisk: 0,
    effects: { map: 'park', radius: 5, strength: 1 },
    does: 'Homes within {reach} tiles gain up to {closest} happiness points, or {cap} with multiple parks.',
    build: 'Place near unhappy homes.',
  },
  [BT.POLICE]: {
    ...base, group: 'services', label: 'Police', shortcut: '8', art: BT.POLICE, needsStaff: true,
    key: 'police', name: 'Police Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 80, variants: 1, height: 1.7, fireRisk: 0.5,
    cover: 'police', radius: 14, vehicles: 2,
    does: 'Cuts crime within {reach} tiles, strongest within {fullReach}. Up to {vehicles} patrol cars halve crime at each stop. Nearby homes gain up to {closest} happiness points.',
    build: 'Target red areas in the Crime view.',
  },
  [BT.FIRE]: {
    ...base, group: 'services', label: 'Fire', shortcut: '9', art: BT.FIRE, needsStaff: true,
    key: 'fire', name: 'Fire Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 80, variants: 1, height: 1.7, fireRisk: 0,
    cover: 'fire', radius: 14, vehicles: 2,
    does: 'Reduces fire risk within {reach} tiles, especially within {fullReach}. Up to {vehicles} engines serve all connected streets. Nearby homes gain up to {closest} happiness points.',
    build: 'Prioritize areas with high fire risk.',
  },
  [BT.TOWNHALL]: {
    ...base, group: 'services', label: 'Town Hall', shortcut: '7', art: BT.TOWNHALL,
    key: 'townhall', name: 'Town Hall', size: 2, cost: 5000, kind: 'civic', jobs: 20, upkeep: 50, variants: 1, height: 1.8, fireRisk: 0.5,
    effects: { map: 'civic', radius: 10, strength: 1 },
    does: happiness,
    build: 'Build where civic pride is low.',
  },
  [BT.STADIUM]: {
    ...base, group: 'services', label: 'Stadium', art: BT.STADIUM,
    key: 'stadium', name: 'Stadium', size: 4, cost: 20000, kind: 'civic', jobs: 60, upkeep: 200, variants: 1, height: 2.0, fireRisk: 0.5,
    effects: { map: 'civic', radius: 16, strength: 1.2 },
    does: happiness,
    build: 'Cover several neighborhoods at once.',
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
} as const satisfies Record<BuildingType, BuildingDef>;

// Keep the exact definition for BT constants while allowing placed buildings' numeric type.
export const BUILDINGS: typeof catalog & { readonly [type: number]: BuildingDef } = catalog;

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

export function buildingLock(type: number | undefined, allUnlocked: boolean): string {
  return type ? lockText(BUILDINGS[type].unlock, allUnlocked) : '';
}

// Dispatch checks eligibility separately. Even a skeleton crew can send one vehicle.
export function dispatchLimit(station: { type: number; occ: number }): number {
  const def = BUILDINGS[station.type];
  if (def.kind !== 'service') throw new Error(`${def.name} is not a station`);
  return Math.max(1, Math.round(def.vehicles * station.occ / def.jobs));
}
