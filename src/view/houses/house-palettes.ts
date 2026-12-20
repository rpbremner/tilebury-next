/* Color lineages and architectural metadata for Tilebury's three House levels (3.4, report 04).

   Variants 0-5 preserve the exact wall and roof colors of Tilebury's existing House starter
   models so every current House develops along a recognizable family palette from Level 1
   (Cottage) through Level 2 (Family Home) to Level 3 (Townhouses). Variants 6-11 add six
   complementary residential lineages that also introduce architectural variety at Level 1. */

export interface HousePalette {
  readonly index: number;
  readonly name: string;
  readonly group: 'classic' | 'expanded';
  readonly wall: string;
  readonly wallAlt: string;     // secondary or twin-unit wall tone at Level 2 and Level 3
  readonly roof: string;
  readonly roofAlt: string;     // twin or accent roof tone
  readonly trim: string;
  readonly stone: string;       // plinth, stoop, coping or chimney masonry
  readonly door: string;
  readonly doorAlt: string;
  readonly shutter: string;     // awning, balcony rail or accent trim
  readonly level1Style: string;
  readonly level2Style: string;
  readonly level3Style: string;
}

export const CLASSIC_HOUSE_VARIANTS = 6;
export const HOUSE_VARIANTS = 12;

export const HOUSE_PALETTES: readonly HousePalette[] = [
  // ---- 0-5: Classic Tilebury House palettes (exact Level 1 wall & roof hexes) ----
  {
    index: 0,
    name: 'Terracotta Cream',
    group: 'classic',
    wall: '#f3e7d3',
    wallAlt: '#dfbfa5',
    roof: '#b4554b',
    roofAlt: '#8c3f37',
    trim: '#fbf6ec',
    stone: '#c9bfb0',
    door: '#6b4a33',
    doorAlt: '#3e5c70',
    shutter: '#53735e',
    level1Style: 'Side-gable starter cottage',
    level2Style: 'Porch colonial with garden tree',
    level3Style: 'Twin gable townhouses with forecourt',
  },
  {
    index: 1,
    name: 'Sandstone Umber',
    group: 'classic',
    wall: '#e9d5b5',
    wallAlt: '#c99f7e',
    roof: '#7b5a48',
    roofAlt: '#5c4132',
    trim: '#f5efe4',
    stone: '#b8ad9e',
    door: '#6b4a33',
    doorAlt: '#7c362c',
    shutter: '#4b6475',
    level1Style: 'End-gable cottage with chimney',
    level2Style: 'Cross-gable family home with garage',
    level3Style: 'Stepped cornice rowhouses with bays',
  },
  {
    index: 2,
    name: 'Harbor Slate',
    group: 'classic',
    wall: '#dce5ec',
    wallAlt: '#b8cad8',
    roof: '#56606d',
    roofAlt: '#3e4754',
    trim: '#f4f7fa',
    stone: '#b5bcc4',
    door: '#425264',
    doorAlt: '#7a3e3a',
    shutter: '#3d5166',
    level1Style: 'Side-gable cottage with garage',
    level2Style: 'Hipped four-square with attic dormer',
    level3Style: 'Slate mansard twin townhomes',
  },
  {
    index: 3,
    name: 'Rose & Sea-Teal',
    group: 'classic',
    wall: '#f1d8cc',
    wallAlt: '#d6b6aa',
    roof: '#3f7d7f',
    roofAlt: '#2d6163',
    trim: '#faf4f0',
    stone: '#c6bab4',
    door: '#5f3f32',
    doorAlt: '#2e5d60',
    shutter: '#3b6a6c',
    level1Style: 'End-gable cottage with chimney',
    level2Style: 'Dutch gambrel house with bay window',
    level3Style: 'Twin Victorian bay-front townhomes',
  },
  {
    index: 4,
    name: 'Sage & Cedar',
    group: 'classic',
    wall: '#e4e9d6',
    wallAlt: '#c2cfb2',
    roof: '#a2673b',
    roofAlt: '#7f4d28',
    trim: '#f6f5ec',
    stone: '#bcb9ac',
    door: '#5c422d',
    doorAlt: '#3f5a3e',
    shutter: '#5b6f52',
    level1Style: 'Side-gable cottage with chimney',
    level2Style: 'Craftsman dormer home with porch',
    level3Style: 'Courtyard duplex with iron balcony',
  },
  {
    index: 5,
    name: 'Buttercup & Barn Red',
    group: 'classic',
    wall: '#f6ecc6',
    wallAlt: '#dcc896',
    roof: '#8b4040',
    roofAlt: '#682e2e',
    trim: '#fcf8ec',
    stone: '#c7beae',
    door: '#5e3829',
    doorAlt: '#355068',
    shutter: '#6e3b3b',
    level1Style: 'End-gable cottage with garage',
    level2Style: 'Split-wing villa with upper terrace',
    level3Style: 'Grand twin townhome with roof garden',
  },

  // ---- 6-11: Expanded residential lineages (variety across all three levels) ----
  {
    index: 6,
    name: 'Warm Brick & Charcoal',
    group: 'expanded',
    wall: '#d89178',
    wallAlt: '#b96d55',
    roof: '#4d5560',
    roofAlt: '#39404a',
    trim: '#f5efe8',
    stone: '#cfc6ba',
    door: '#2f4558',
    doorAlt: '#4f2c26',
    shutter: '#3c4650',
    level1Style: 'Hipped brick bungalow with stoop',
    level2Style: 'Brick Georgian with portico and hedge',
    level3Style: 'Twin brick brownstones with stoops',
  },
  {
    index: 7,
    name: 'Meadow Mint & Walnut',
    group: 'expanded',
    wall: '#d5e5d8',
    wallAlt: '#b4cdb9',
    roof: '#6e5342',
    roofAlt: '#533d30',
    trim: '#f4f7f2',
    stone: '#bdbbb2',
    door: '#5b3f2e',
    doorAlt: '#7d3b32',
    shutter: '#486853',
    level1Style: 'L-plan garden cottage with shrub',
    level2Style: 'Veranda L-wing home with birch tree',
    level3Style: 'Twin stepped-gable canal townhouses',
  },
  {
    index: 8,
    name: 'Limestone & Patina',
    group: 'expanded',
    wall: '#ebe2cf',
    wallAlt: '#cfc2a8',
    roof: '#4d7c6b',
    roofAlt: '#376152',
    trim: '#faf7f0',
    stone: '#c2b9aa',
    door: '#3b574d',
    doorAlt: '#5d4230',
    shutter: '#456b5d',
    level1Style: 'Front-porch bungalow',
    level2Style: 'Copper-dormer hipped home with garage',
    level3Style: 'Copper mansard townhomes with balconies',
  },
  {
    index: 9,
    name: 'Thistle & Plum Slate',
    group: 'expanded',
    wall: '#e0dce7',
    wallAlt: '#c1bacf',
    roof: '#5b5066',
    roofAlt: '#443a4e',
    trim: '#f7f5fa',
    stone: '#beb8c4',
    door: '#4f3654',
    doorAlt: '#375066',
    shutter: '#50455c',
    level1Style: 'Cross-gable cottage with canopy',
    level2Style: 'Bay-window family house with fence',
    level3Style: 'Twin steep-gable Victorian rowhouses',
  },
  {
    index: 10,
    name: 'Honey Cedar & Timber',
    group: 'expanded',
    wall: '#ead4aa',
    wallAlt: '#ccb07d',
    roof: '#5d4638',
    roofAlt: '#463327',
    trim: '#f7f1e3',
    stone: '#b8afa0',
    door: '#4c3526',
    doorAlt: '#385743',
    shutter: '#5c4a38',
    level1Style: 'Dormer cottage with pine',
    level2Style: 'Timber chalet home with balcony',
    level3Style: 'Twin craftsman gabled court duplex',
  },
  {
    index: 11,
    name: 'Chalk Stucco & Clay',
    group: 'expanded',
    wall: '#f2efe8',
    wallAlt: '#d9d0c1',
    roof: '#bf6446',
    roofAlt: '#9c4b31',
    trim: '#ffffff',
    stone: '#cbc3b5',
    door: '#5c4130',
    doorAlt: '#3b6472',
    shutter: '#4f705c',
    level1Style: 'Clay-hipped casita with garden wall',
    level2Style: 'Two-story stucco villa with loggia',
    level3Style: 'Grand clay-tiled twin villa townhomes',
  },
];

export function housePalette(variant: number): HousePalette {
  const n = HOUSE_PALETTES.length;
  return HOUSE_PALETTES[((variant % n) + n) % n];
}
