// Never renumber: saves store these IDs, including the original type of a building in ruins.
export const BT = {
  HOUSE: 1, APARTMENT: 2, SHOP: 3, OFFICE: 4, FACTORY: 5, PARK: 6, TOWNHALL: 7,
  POLICE: 8, FIRE: 9, TOWER: 10, MALL: 11, STADIUM: 12, RUINS: 13,
} as const;

export type BuildingType = (typeof BT)[keyof typeof BT];

export const CATEGORIES = [
  { id: 'homes', name: 'Homes', bar: 'r', color: '#6fd08c', header: 'Homes fill the R bar.' },
  { id: 'commerce', name: 'Commerce', bar: 'c', color: '#5aa9f0', header: 'Shops and offices fill the C bar.' },
  { id: 'industry', name: 'Industry', bar: 'i', color: '#f0c94a', header: 'Factories fill the I bar.' },
  { id: 'farms', name: 'Farms', header: 'A few jobs and no pollution. Farms grow on their own.' },
  { id: 'services', name: 'Services', header: 'Make homes happier and safer, for a monthly upkeep.' },
  { id: 'land', name: 'Landscape', header: 'Shape the ground, water and trees.' },
] as const;

export type Category = (typeof CATEGORIES)[number];
type BuildingGroup = Exclude<Category['id'], 'land'>;
type Influence = Readonly<{ map: 'park' | 'shop' | 'civic' | 'poll'; radius: number; strength: number }>;

type KindFields =
  | { kind: 'res'; residents: number; jobs?: never; upkeep?: never; radius?: never }
  | { kind: 'com' | 'ind'; residents?: never; jobs: number; upkeep?: never; radius?: never }
  | { kind: 'park'; residents?: never; jobs?: never; upkeep: number; radius?: never }
  | { kind: 'civic'; residents?: never; jobs: number; upkeep: number; radius?: never }
  | { kind: 'service'; residents?: never; jobs: number; upkeep: number; radius: number; vehicles: number }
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
const home = 'Room for {residents} residents, who move in once it has a road. Homes fill up more when people are happy and the R bar is up.';

const catalog = {
  [BT.HOUSE]: {
    ...base, group: 'homes', label: 'House', shortcut: '1', art: BT.HOUSE,
    key: 'house', name: 'House', size: 1, cost: 120, kind: 'res', residents: 6, variants: 6, height: 1.0, fireRisk: 1,
    does: home,
    build: 'The cheapest home. Start small when the R bar is up: build beside a road, near jobs, trees or water, and away from factories.',
  },
  [BT.APARTMENT]: {
    ...base, group: 'homes', label: 'Apartments', shortcut: '2', art: BT.APARTMENT,
    key: 'apartment', name: 'Apartments', size: 1, cost: 600, kind: 'res', residents: 60, variants: 4, height: 2.75, fireRisk: 1.5,
    does: home,
    build: 'Build when the R bar is up and land near jobs is scarce. Apartments fit the most residents per tile and per dollar.',
  },
  [BT.TOWER]: {
    ...base, group: 'homes', label: 'High-Rise', art: BT.TOWER,
    key: 'tower', name: 'High-Rise', size: 3, cost: 6000, kind: 'res', residents: 360, variants: 2, height: 4.6, fireRisk: 2,
    does: home,
    build: 'Build when the R bar is high and there are plenty of jobs on its roads. It fills a deep lot from one road, where Apartments would each need a road alongside.',
  },
  [BT.SHOP]: {
    ...base, group: 'commerce', label: 'Shop', shortcut: '3', art: BT.SHOP,
    key: 'shop', name: 'Shop', size: 1, cost: 250, kind: 'com', jobs: 8, variants: 5, height: 1.0, fireRisk: 1.2,
    effects: { map: 'shop', radius: 6, strength: 0.8 },
    does: 'Raises happiness of homes within {reach} tiles, by up to {closest} points for the closest and up to {cap} with other shops, offices and malls nearby.',
    build: 'Build a few among homes, wherever homes lack the "Shops nearby" bonus, or when the C bar is up.',
  },
  [BT.OFFICE]: {
    ...base, group: 'commerce', label: 'Office', shortcut: '4', art: BT.OFFICE,
    key: 'office', name: 'Office Tower', size: 2, cost: 2000, kind: 'com', jobs: 120, variants: 4, height: 6.6, fireRisk: 1,
    effects: { map: 'shop', radius: 5, strength: 0.5 },
    does: 'The most jobs for the money. Homes within {reach} tiles are a little happier, by up to {closest} points.',
    build: 'Build when people need work (the R bar is down, or homes show "Unemployment") or the C bar is up, on the same roads as the homes.',
  },
  [BT.MALL]: {
    ...base, group: 'commerce', label: 'Mall', art: BT.MALL,
    key: 'mall', name: 'Shopping Mall', size: 3, cost: 8000, kind: 'com', jobs: 240, variants: 2, height: 1.5, fireRisk: 1.5,
    effects: { map: 'shop', radius: 11, strength: 1 },
    does: 'Raises happiness of homes within {reach} tiles, by up to {closest} points for the closest and up to {cap} with other shops and offices. The widest reach of any shop.',
    build: 'Build in the middle of a big neighborhood when people need jobs or nearby shops, or when the C bar is up.',
  },
  [BT.FACTORY]: {
    ...base, group: 'industry', label: 'Factory', shortcut: '5', art: BT.FACTORY,
    key: 'factory', name: 'Factory', size: 2, cost: 1500, kind: 'ind', jobs: 80, variants: 3, height: 2.6, fireRisk: 4,
    effects: { map: 'poll', radius: 7, strength: 1.2 },
    does: 'Its pollution lowers the happiness of homes within {reach} tiles, by up to {closest} points for the closest. Catches fire more often than any other building.',
    build: 'Build when people need jobs and the I bar is up, more than {reach} tiles from homes and in reach of a Fire Station.',
  },
  [BT.PARK]: {
    ...base, group: 'services', label: 'Park', shortcut: '6', art: BT.PARK, needsRoad: false,
    key: 'park', name: 'Park', size: 1, cost: 150, kind: 'park', upkeep: 10, variants: 4, height: 1.0, fireRisk: 0,
    effects: { map: 'park', radius: 5, strength: 1 },
    does: 'Raises happiness of homes within {reach} tiles, by up to {closest} points for the closest and up to {cap} with a second park.',
    build: 'Build among unhappy homes, especially those near a factory. A park makes up for some of the pollution.',
  },
  [BT.POLICE]: {
    ...base, group: 'services', label: 'Police', shortcut: '8', art: BT.POLICE, needsStaff: true,
    key: 'police', name: 'Police Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 80, variants: 1, height: 1.7, fireRisk: 0.5,
    radius: 14, vehicles: 2,
    does: 'Cuts crime within {reach} tiles, strongest within {fullReach}. Up to {vehicles} patrol cars visit buildings in range on its roads, mostly high-crime ones. Each visit halves that building\'s crime. Nearby homes gain up to {closest} happiness points.',
    build: 'Build where the Crime view shows red near homes.',
  },
  [BT.FIRE]: {
    ...base, group: 'services', label: 'Fire', shortcut: '9', art: BT.FIRE, needsStaff: true,
    key: 'fire', name: 'Fire Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 80, variants: 1, height: 1.7, fireRisk: 0,
    radius: 14, vehicles: 2,
    does: 'Makes fires much rarer within {reach} tiles, strongest within {fullReach}, and sends up to {vehicles} fire engines to fires anywhere on its roads. Nearby homes gain up to {closest} happiness points.',
    build: 'Build one early, close to factories and big buildings. A fire left burning destroys the building.',
  },
  [BT.TOWNHALL]: {
    ...base, group: 'services', label: 'Town Hall', shortcut: '7', art: BT.TOWNHALL,
    key: 'townhall', name: 'Town Hall', size: 2, cost: 5000, kind: 'civic', jobs: 20, upkeep: 50, variants: 1, height: 1.8, fireRisk: 0.5,
    effects: { map: 'civic', radius: 10, strength: 1 },
    does: 'Raises happiness of homes within {reach} tiles, by up to {closest} points for the closest.',
    build: 'Build in the middle of a dense neighborhood. Its civic pride and the Stadium\'s add up to at most {cap} points, so spread them out.',
  },
  [BT.STADIUM]: {
    ...base, group: 'services', label: 'Stadium', art: BT.STADIUM,
    key: 'stadium', name: 'Stadium', size: 4, cost: 20000, kind: 'civic', jobs: 60, upkeep: 200, variants: 1, height: 2.0, fireRisk: 0.5,
    effects: { map: 'civic', radius: 16, strength: 1.2 },
    does: 'Raises happiness of homes within {reach} tiles, by up to {closest} points for the closest.',
    build: 'Build when the town is big. It reaches more homes than anything else.',
  },
  [BT.RUINS]: {
    ...base, group: null, label: 'Ruins', art: BT.RUINS, needsRoad: false,
    key: 'ruins', name: 'Ruins', size: 1, cost: 0, kind: 'ruins', variants: 4, height: 0.6, fireRisk: 0,
    does: 'What\'s left after a fire.',
    build: '',
  },
} as const satisfies Record<BuildingType, BuildingDef>;

// Keep the exact definition for BT constants while allowing placed buildings' numeric type.
export const BUILDINGS: typeof catalog & { readonly [type: number]: BuildingDef } = catalog;
