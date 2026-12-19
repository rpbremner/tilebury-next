/* Trade items from homes: the House, the Apartments and the Tower Block (the game's High-Rise).
   Stand-ins for now; see items.ts and item-model.ts. */
import { ITEM_ART, standIn, type ItemArt } from './item-model.ts';

export const HOMES_ITEMS: readonly ItemArt[] = [
  standIn(ITEM_ART.HALF_A_DUET_SONGBOOK),
  standIn(ITEM_ART.EMPTIED_RENT_ENVELOPE),
  standIn(ITEM_ART.BACKYARD_TELESCOPE),
  standIn(ITEM_ART.HOA_COVENANT_BINDER),
  standIn(ITEM_ART.HALLWAY_PRACTICE_PAD),
  standIn(ITEM_ART.LANDLORDS_RENT_LEDGER),
  standIn(ITEM_ART.TENANT_HANDBOOK),
  standIn(ITEM_ART.PENTHOUSE_NOISE_WAIVER),
  standIn(ITEM_ART.ROOFTOP_SATELLITE_DISH),
  standIn(ITEM_ART.DENIED_FLOOR_LEASE_RIDER),
];
