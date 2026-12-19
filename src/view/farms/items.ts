/* Trade items: what a sheep carries home, and the picture on the trade pop-up and in the barn.
   The IDs, the ItemArt interface and the shared shapes are in item-model.ts. Each group of items
   is drawn in its own file, by the buildings they come from:
   - items-fiddle.ts: the Secondhand Fiddle, the first item drawn and the style for the rest;
   - items-homes.ts: House, Apartments and Tower Block;
   - items-shops.ts: Shop, Office Tower and Shopping Mall;
   - items-works.ts: Factory, Park and Town Hall;
   - items-services.ts: Police Station, Fire Station and Stadium. */
import { makeCanvas } from '../sprites.js';
import { ITEM_ART, type ItemArt } from './item-model.ts';
import type { Painter } from './model.ts';
import { FIDDLE } from './items-fiddle.ts';
import { HOMES_ITEMS } from './items-homes.ts';
import { SHOPS_ITEMS } from './items-shops.ts';
import { WORKS_ITEMS } from './items-works.ts';
import { SERVICES_ITEMS } from './items-services.ts';

export { ITEM_ART } from './item-model.ts';

const ITEMS = new Map<number, ItemArt>();
for (const item of [FIDDLE, ...HOMES_ITEMS, ...SHOPS_ITEMS, ...WORKS_ITEMS, ...SERVICES_ITEMS]) {
  if (ITEMS.has(item.art)) throw new Error(`Item art ${item.art} is drawn twice`);
  ITEMS.set(item.art, item);
}

// Every item drawn, in ITEM_ART order.
export const DRAWN_ITEMS: readonly number[] = Object.values(ITEM_ART).filter((a) => ITEMS.has(a));

// How far an item reaches above the sheep's back at full scale (world units).
export function itemHeight(item: number): number {
  const art = ITEMS.get(item);
  return art && art.height !== undefined ? art.height : 0.1;
}

// An item on a sheep's back: (x, y, z) the top of the back, angle the direction of travel and k
// the sheep's scale.
export function drawCarried(p: Painter, item: number, x: number, y: number, z: number, angle: number, k = 1): void {
  const art = ITEMS.get(item);
  if (art) art.carry(p, x, y, z, angle, k);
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
