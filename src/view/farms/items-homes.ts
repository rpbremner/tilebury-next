/* Trade items from homes: the House, the Apartments and the Tower Block (the game's High-Rise).
   Each building's items are drawn in its own file; the shared shapes are in items-homes-kit.ts.
   See items.ts and item-model.ts. */
import type { ItemArt } from './item-model.ts';
import { BACKYARD_TELESCOPE, EMPTIED_RENT_ENVELOPE, HALF_A_DUET_SONGBOOK, HOA_COVENANT_BINDER } from './items-homes-house.ts';
import { HALLWAY_PRACTICE_PAD, LANDLORDS_RENT_LEDGER, TENANT_HANDBOOK } from './items-homes-apartments.ts';
import { DENIED_FLOOR_LEASE_RIDER, PENTHOUSE_NOISE_WAIVER, ROOFTOP_SATELLITE_DISH } from './items-homes-tower.ts';

export const HOMES_ITEMS: readonly ItemArt[] = [
  HALF_A_DUET_SONGBOOK,
  EMPTIED_RENT_ENVELOPE,
  BACKYARD_TELESCOPE,
  HOA_COVENANT_BINDER,
  HALLWAY_PRACTICE_PAD,
  LANDLORDS_RENT_LEDGER,
  TENANT_HANDBOOK,
  PENTHOUSE_NOISE_WAIVER,
  ROOFTOP_SATELLITE_DISH,
  DENIED_FLOOR_LEASE_RIDER,
];
