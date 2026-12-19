/* Trade items from work and civic buildings: the Factory, the Park and the Town Hall. Stand-ins
   for now; see items.ts and item-model.ts. */
import { ITEM_ART, standIn, type ItemArt } from './item-model.ts';

export const WORKS_ITEMS: readonly ItemArt[] = [
  standIn(ITEM_ART.BREAK_ROOM_TURNTABLE),
  standIn(ITEM_ART.UNION_DUES_JAR),
  standIn(ITEM_ART.REJECTED_SATELLITE_PANEL),
  standIn(ITEM_ART.SEALED_LOADING_DOCK_BARREL),
  standIn(ITEM_ART.BUSKERS_GUITAR_CASE),
  standIn(ITEM_ART.UNLISTED_DONOR_PLAQUE),
  standIn(ITEM_ART.DRAINED_POND_INVENTORY),
  standIn(ITEM_ART.UNMARKED_ZONING_ENVELOPE),
  standIn(ITEM_ART.CIVIC_FANFARE_SCORE),
  standIn(ITEM_ART.LAUNCH_CORRIDOR_EASEMENT),
  standIn(ITEM_ART.REDACTED_COUNCIL_MINUTES),
];
