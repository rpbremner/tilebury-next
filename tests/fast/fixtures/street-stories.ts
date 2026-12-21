import type { NewsItem, StreetStory } from '../../../src/core/news.ts';
import type { Tenant, Visit } from '../../../src/core/street.ts';

// Same fact for either channel. The normal Budget openings in factory-row.ts
// produce these records. The news ID identifies the fact, siteId the location.
export const streetStarts = {
  complaints: { kind: 'complaints', id: 5, year: 2032, month: 2, siteId: 1, x: 16, y: 25 },
  lofts: { kind: 'lofts', id: 6, year: 2033, month: 3, siteId: 3, x: 23, y: 24 },
  riot: { kind: 'riot', id: 2, year: 2031, month: 1, siteId: 2, x: 21, y: 24 },
} as const satisfies { [K in StreetStory['kind']]: NewsItem & { kind: K; siteId: number; x: number; y: number } };

// Settlement survives eviction from News. These dates count completed months.
export const firstVisit = { officeId: 1, opened: 15 } as const satisfies Visit;
export const firstTenant = { homeId: 3, since: 1, moved: 28 } as const satisfies Tenant;
