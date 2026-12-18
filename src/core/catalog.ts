// Never renumber: saves store these IDs, including the original type of a building in ruins.
export const BT = {
  HOUSE: 1, APARTMENT: 2, SHOP: 3, OFFICE: 4, FACTORY: 5, PARK: 6, TOWNHALL: 7,
  POLICE: 8, FIRE: 9, TOWER: 10, MALL: 11, STADIUM: 12, RUINS: 13,
} as const;

export type BuildingType = (typeof BT)[keyof typeof BT];

type KindFields =
  | { kind: 'res'; residents: number; jobs?: never; upkeep?: never; radius?: never }
  | { kind: 'com' | 'ind'; residents?: never; jobs: number; upkeep?: never; radius?: never }
  | { kind: 'park'; residents?: never; jobs?: never; upkeep: number; radius?: never }
  | { kind: 'civic'; residents?: never; jobs: number; upkeep: number; radius?: never }
  | { kind: 'service'; residents?: never; jobs: number; upkeep: number; radius: number }
  | { kind: 'ruins'; residents?: never; jobs?: never; upkeep?: never; radius?: never };

export type BuildingDef = Readonly<{
  key: Lowercase<keyof typeof BT>;
  name: string;
  size: 1 | 2 | 3 | 4;  // Footprint in tiles. Ruins take the size of the building that burned down.
  cost: number;
  variants: number;
  height: number;        // Tallest variant in tiles, used to size the sprite canvas.
  fireRisk: number;      // Scales how often the building catches fire.
  desc: string;
} & KindFields>;

const catalog = {
  [BT.HOUSE]: {
    key: 'house', name: 'House', size: 1, cost: 120, kind: 'res', residents: 6, variants: 6, height: 1.0, fireRisk: 1,
    desc: 'A family home for up to 6 residents.'
  },
  [BT.APARTMENT]: {
    key: 'apartment', name: 'Apartments', size: 1, cost: 600, kind: 'res', residents: 60, variants: 4, height: 2.75, fireRisk: 1.5,
    desc: 'Mid-rise flats for up to 60 residents.'
  },
  [BT.TOWER]: {
    key: 'tower', name: 'Tower Block', size: 3, cost: 6000, kind: 'res', residents: 360, variants: 2, height: 4.6, fireRisk: 2,
    desc: 'Two residential towers on a podium, for up to 360 residents.'
  },
  [BT.SHOP]: {
    key: 'shop', name: 'Shop', size: 1, cost: 250, kind: 'com', jobs: 8, variants: 5, height: 1.0, fireRisk: 1.2,
    desc: '8 jobs. Homes close to shops are happier.'
  },
  [BT.OFFICE]: {
    key: 'office', name: 'Office Tower', size: 2, cost: 2000, kind: 'com', jobs: 120, variants: 4, height: 6.6, fireRisk: 1,
    desc: '120 jobs in a glass tower.'
  },
  [BT.MALL]: {
    key: 'mall', name: 'Shopping Mall', size: 3, cost: 8000, kind: 'com', jobs: 240, variants: 2, height: 1.5, fireRisk: 1.5,
    desc: '240 jobs, and homes for miles around love it.'
  },
  [BT.FACTORY]: {
    key: 'factory', name: 'Factory', size: 2, cost: 1500, kind: 'ind', jobs: 80, variants: 3, height: 2.6, fireRisk: 4,
    desc: '80 jobs, but its pollution upsets nearby homes.'
  },
  [BT.PARK]: {
    key: 'park', name: 'Park', size: 1, cost: 150, kind: 'park', upkeep: 10, variants: 4, height: 1.0, fireRisk: 0,
    desc: 'Green space that lifts the mood of nearby homes.'
  },
  [BT.POLICE]: {
    key: 'police', name: 'Police Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 80, variants: 1, height: 1.7, fireRisk: 0.5,
    radius: 14, desc: 'Cuts crime within about 14 tiles. Needs a road and staff.'
  },
  [BT.FIRE]: {
    key: 'fire', name: 'Fire Station', size: 2, cost: 2500, kind: 'service', jobs: 20, upkeep: 80, variants: 1, height: 1.7, fireRisk: 0,
    radius: 14, desc: 'Makes fires rarer within about 14 tiles and sends engines to put them out.'
  },
  [BT.TOWNHALL]: {
    key: 'townhall', name: 'Town Hall', size: 2, cost: 5000, kind: 'civic', jobs: 20, upkeep: 50, variants: 1, height: 1.8, fireRisk: 0.5,
    desc: 'Civic landmark that lifts happiness across a wide area.'
  },
  [BT.STADIUM]: {
    key: 'stadium', name: 'Stadium', size: 4, cost: 20000, kind: 'civic', jobs: 60, upkeep: 200, variants: 1, height: 2.0, fireRisk: 0.5,
    desc: 'A crowd-pleaser that lifts happiness across a very wide area.'
  },
  [BT.RUINS]: {
    key: 'ruins', name: 'Ruins', size: 1, cost: 0, kind: 'ruins', variants: 4, height: 0.6, fireRisk: 0,
    desc: 'What is left after a fire. Bulldoze to clear.'
  },
} as const satisfies Record<BuildingType, BuildingDef>;

// Keep the exact definition for BT constants while allowing placed buildings' numeric type.
export const BUILDINGS: typeof catalog & { readonly [type: number]: BuildingDef } = catalog;
