/* Trade items from the town's services: the Police Station, the Fire Station and the Stadium.
   Stand-ins for now; see items.ts and item-model.ts. */
import { ITEM_ART, standIn, type ItemArt } from './item-model.ts';

export const SERVICES_ITEMS: readonly ItemArt[] = [
  standIn(ITEM_ART.EVIDENCE_CASH_BAG),
  standIn(ITEM_ART.SHEEP_WITNESS_STATEMENT),
  standIn(ITEM_ART.FILED_LIGHTS_COMPLAINT),
  standIn(ITEM_ART.INTERROGATION_ROOM_CASSETTE),
  standIn(ITEM_ART.PANCAKE_FUNDRAISER_CASHBOX),
  standIn(ITEM_ART.STATION_KARAOKE_MACHINE),
  standIn(ITEM_ART.RESCUED_WEATHER_BALLOON),
  standIn(ITEM_ART.TABBED_BLOCK_PHOTO),
  standIn(ITEM_ART.STADIUM_ORGAN_CARTRIDGE),
  standIn(ITEM_ART.NAMING_RIGHTS_DRAFT),
  standIn(ITEM_ART.DUD_HALFTIME_ROCKET),
];
