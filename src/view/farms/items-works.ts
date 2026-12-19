/* Trade items from work and civic buildings: the Factory, the Park and the Town Hall. Each is
   drawn in items-works-factory.ts, items-works-park.ts or items-works-hall.ts, with shared shapes
   in items-works-kit.ts; see items.ts and item-model.ts. */
import type { ItemArt } from './item-model.ts';
import { FACTORY_ITEMS } from './items-works-factory.ts';
import { PARK_ITEMS } from './items-works-park.ts';
import { HALL_ITEMS } from './items-works-hall.ts';

export const WORKS_ITEMS: readonly ItemArt[] = [...FACTORY_ITEMS, ...PARK_ITEMS, ...HALL_ITEMS];
