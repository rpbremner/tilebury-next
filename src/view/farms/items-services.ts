/* Trade items from the town's services, drawn in the Secondhand Fiddle's style (items-fiddle.ts):
   - items-services-police.ts: the Police Station's four;
   - items-services-fire.ts: the Fire Station's four;
   - items-services-stadium.ts: the Stadium's three;
   - items-services-kit.ts: the pieces they share.
   See items.ts and item-model.ts. */
import { type ItemArt } from './item-model.ts';
import { PANCAKE_FUNDRAISER_CASHBOX, RESCUED_WEATHER_BALLOON, STATION_KARAOKE_MACHINE, TABBED_BLOCK_PHOTO } from './items-services-fire.ts';
import { EVIDENCE_CASH_BAG, FILED_LIGHTS_COMPLAINT, INTERROGATION_ROOM_CASSETTE, SHEEP_WITNESS_STATEMENT } from './items-services-police.ts';
import { DUD_HALFTIME_ROCKET, NAMING_RIGHTS_DRAFT, STADIUM_ORGAN_CARTRIDGE } from './items-services-stadium.ts';

export const SERVICES_ITEMS: readonly ItemArt[] = [
  EVIDENCE_CASH_BAG,
  SHEEP_WITNESS_STATEMENT,
  FILED_LIGHTS_COMPLAINT,
  INTERROGATION_ROOM_CASSETTE,
  PANCAKE_FUNDRAISER_CASHBOX,
  STATION_KARAOKE_MACHINE,
  RESCUED_WEATHER_BALLOON,
  TABBED_BLOCK_PHOTO,
  STADIUM_ORGAN_CARTRIDGE,
  NAMING_RIGHTS_DRAFT,
  DUD_HALFTIME_ROCKET,
];
