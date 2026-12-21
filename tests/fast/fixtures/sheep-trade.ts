// Shared 3.3 example. A 48-wide flat river town, fires off. Build the road and the
// three sites in ID order. The Livestock Farm becomes a Sheep Farm at maturity.
// The apartment supplies workers and is also a possible partner.
import type { FarmState } from '../../../src/core/farms.ts';
import type { TownEvent } from '../../../src/core/town.ts';

export const city = { name: 'Meadowbank', size: 'small', style: 'river', relief: 'flat', mode: 'budget', seed: 16, year: 2026 };
// Facing counts quarter turns of the model. Its unturned gate is on the south side.
export const farm = { id: 1, x: 3, y: 7, size: 3, facing: 0 };
export const shop = { id: 2, x: 14, y: 14, size: 1 };
export const apartment = { id: 3, x: 5, y: 11, size: 1 };
export const road = [
  [4, 10], [5, 10], [6, 10], [7, 10], [8, 10], [9, 10], [10, 10],
  [11, 10], [12, 10], [13, 10], [14, 10], [14, 11], [14, 12], [14, 13],
] as const;

// Map seed, result, trade count and conversion close for this layout, with real Livestock placement.
export const studioSeed = 34;
export const meadowbankChanges = [
  [city.seed, 'WOOL_MILL', 3, 26], [29, 'PETTING_FARM', 4, 31], [119, 'CASINO', 4, 32],
  [studioSeed, 'STUDIO', 6, 45], [357, 'SPACE_CENTER', 4, 32], [272, 'LAB', 5, 40],
] as const;

// Saved on the building at the close of March 2027 (close 15: 8 months to mature + 7-month wait).
// UI: tradeItem(receipt.itemId) gives the name and note. News can expire without changing the barn.
export const savedFarm = {
  stage: 2, grownMonths: 8, tradeIn: 6,
  receipts: [{
    farmTile: 339, tradeNumber: 1, month: 2, year: 2027,
    partnerId: 2, partnerType: 3, partnerTile: 686, itemId: 'secondhand-fiddle', lean: 'music',
  }],
} as const satisfies FarmState;

export const newsEvent = {
  type: 'news',
  item: { id: 1, kind: 'trade', month: 2, year: 2027, siteId: 1, x: 3, y: 7, receipt: savedFarm.receipts[0] },
} as const satisfies TownEvent;

// Temporary Town.on event only. In this layout the gate faces south and the road
// above doubles as the outbound route. No route, clock or flock in the save.
export const flockEvent = {
  type: 'flock',
  trip: { farmId: 1, partnerId: 2, tradeNumber: 1, itemId: 'secondhand-fiddle' },
} as const satisfies TownEvent;
