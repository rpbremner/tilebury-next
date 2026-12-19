/* Trade items from shops and offices: the Shop (besides the fiddle, in items-fiddle.ts), the
   Office Tower and the Shopping Mall. Stand-ins for now; see items.ts and item-model.ts. */
import { ITEM_ART, standIn, type ItemArt } from './item-model.ts';

export const SHOPS_ITEMS: readonly ItemArt[] = [
  standIn(ITEM_ART.BACK_ROOM_DECK_OF_CARDS),
  standIn(ITEM_ART.ASTRONAUT_GARDEN_GNOME),
  standIn(ITEM_ART.RECALLED_SODA_SIX_PACK),
  standIn(ITEM_ART.OFFICE_DRUM_MACHINE),
  standIn(ITEM_ART.STOCK_CERTIFICATES),
  standIn(ITEM_ART.GRAZING_NON_COMPETE),
  standIn(ITEM_ART.LUNAR_ACREAGE_DEED),
  standIn(ITEM_ART.CRACKED_LAPTOP),
  standIn(ITEM_ART.DESIGNER_HANDBAG),
  standIn(ITEM_ART.KIDDIE_ROCKET_RIDE),
  standIn(ITEM_ART.MANNEQUIN_OCCUPANCY_PERMIT),
];
