/* Trade items: what a sheep carries home, and the picture on the trade pop-up and in the barn.
   The IDs, the ItemArt interface and the shared shapes are in item-model.ts. Each group of items
   is drawn in its own file, by the buildings they come from:
   - items-fiddle.ts: the Secondhand Fiddle, the first item drawn and the style for the rest;
   - items-homes.ts: House, Apartments and Tower Block;
   - items-shops.ts: Shop, Office Tower and Shopping Mall;
   - items-works.ts: Factory, Park and Town Hall;
   - items-services.ts: Police Station, Fire Station and Stadium. */
import { makeCanvas } from '../sprites.js';
import { ITEM_ART, ITEM_ART_BY_ID, type ItemArt } from './item-model.ts';
import type { Painter } from './model.ts';
import { FIDDLE } from './items-fiddle.ts';
import { HOMES_ITEMS } from './items-homes.ts';
import { SHOPS_ITEMS } from './items-shops.ts';
import { WORKS_ITEMS } from './items-works.ts';
import { SERVICES_ITEMS } from './items-services.ts';

export { ITEM_ART, ITEM_ART_BY_ID } from './item-model.ts';

// The art number for a trade item's permanent ID (a receipt's itemId), or 0 (none) if unknown.
export function itemArtFor(id: string): number { return ITEM_ART_BY_ID[id] ?? ITEM_ART.NONE; }

const ITEMS = new Map<number, ItemArt>();
for (const item of [FIDDLE, ...HOMES_ITEMS, ...SHOPS_ITEMS, ...WORKS_ITEMS, ...SERVICES_ITEMS]) {
  if (ITEMS.has(item.art)) throw new Error(`Item art ${item.art} is drawn twice`);
  ITEMS.set(item.art, item);
}

// Every item drawn, in ITEM_ART order.
export const DRAWN_ITEMS: readonly number[] = Object.values(ITEM_ART).filter((a) => ITEMS.has(a));

// How much bigger than drawn an item is carried, so that the small ones show on the lead sheep at
// the game's normal zoom: chosen from each item's area there on a 2x screen (the preview's
// carryPixels hook and preview/farms/out/carry-pixels.mjs), toward 140 pixels, at most twice, and
// no more than 1.35 times the sheep's length. The rocket ride and the balloon stay as drawn.
const A = ITEM_ART;
const CARRY_BOOST: Readonly<Partial<Record<number, number>>> = {
  [A.SECONDHAND_FIDDLE]: 1.75,
  [A.HALF_A_DUET_SONGBOOK]: 1.65, [A.EMPTIED_RENT_ENVELOPE]: 2, [A.BACKYARD_TELESCOPE]: 1.45, [A.HOA_COVENANT_BINDER]: 1.5,
  [A.HALLWAY_PRACTICE_PAD]: 1.6, [A.LANDLORDS_RENT_LEDGER]: 1.65, [A.TENANT_HANDBOOK]: 2,
  [A.PENTHOUSE_NOISE_WAIVER]: 1.6, [A.ROOFTOP_SATELLITE_DISH]: 1.4, [A.DENIED_FLOOR_LEASE_RIDER]: 1.9,
  [A.BACK_ROOM_DECK_OF_CARDS]: 2, [A.ASTRONAUT_GARDEN_GNOME]: 1.3, [A.RECALLED_SODA_SIX_PACK]: 1.65,
  [A.OFFICE_DRUM_MACHINE]: 1.9, [A.STOCK_CERTIFICATES]: 2, [A.GRAZING_NON_COMPETE]: 2, [A.LUNAR_ACREAGE_DEED]: 1.65, [A.CRACKED_LAPTOP]: 2,
  [A.DESIGNER_HANDBAG]: 1.5, [A.MANNEQUIN_OCCUPANCY_PERMIT]: 1.85,
  [A.BREAK_ROOM_TURNTABLE]: 1.35, [A.UNION_DUES_JAR]: 1.45, [A.REJECTED_SATELLITE_PANEL]: 1.25, [A.SEALED_LOADING_DOCK_BARREL]: 1.25,
  [A.BUSKERS_GUITAR_CASE]: 1.4, [A.UNLISTED_DONOR_PLAQUE]: 1.45, [A.DRAINED_POND_INVENTORY]: 1.45,
  [A.UNMARKED_ZONING_ENVELOPE]: 1.4, [A.CIVIC_FANFARE_SCORE]: 1.5, [A.LAUNCH_CORRIDOR_EASEMENT]: 1.4, [A.REDACTED_COUNCIL_MINUTES]: 1.6,
  [A.EVIDENCE_CASH_BAG]: 1.65, [A.SHEEP_WITNESS_STATEMENT]: 1.65, [A.FILED_LIGHTS_COMPLAINT]: 1.9, [A.INTERROGATION_ROOM_CASSETTE]: 1.85,
  [A.PANCAKE_FUNDRAISER_CASHBOX]: 1.4, [A.STATION_KARAOKE_MACHINE]: 1.4, [A.TABBED_BLOCK_PHOTO]: 1.65,
  [A.STADIUM_ORGAN_CARTRIDGE]: 1.75, [A.NAMING_RIGHTS_DRAFT]: 1.75, [A.DUD_HALFTIME_ROCKET]: 1.5,
};
function boost(item: number): number { return CARRY_BOOST[item] ?? 1; }

// How far an item reaches above the sheep's back at full scale (world units).
export function itemHeight(item: number): number {
  const art = ITEMS.get(item);
  return (art && art.height !== undefined ? art.height : 0.1) * boost(item);
}

// An item on a sheep's back: (x, y, z) the top of the back, angle the direction of travel and k
// the sheep's scale.
export function drawCarried(p: Painter, item: number, x: number, y: number, z: number, angle: number, k = 1): void {
  const art = ITEMS.get(item);
  if (art) art.carry(p, x, y, z, angle, k * boost(item));
}

// The picture on the trade pop-up and in the barn list, px pixels square.
export function itemIcon(item: number, px: number): HTMLCanvasElement {
  const c = makeCanvas(px, px), g = c.getContext('2d')!, art = ITEMS.get(item);
  if (art) {
    g.save();
    g.scale(px / 100, px / 100);
    art.icon(g, px);
    g.restore();
  }
  return c;
}
