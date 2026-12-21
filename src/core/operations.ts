import type { Town } from './town.ts';

// One site's contribution to the monthly forecast, before upkeep. Rebuild on a
// new market reading. Only the town close can actually pay the combined bill.
export interface SiteOperation {
  readonly state: 'closed' | 'open' | 'busy' | 'event';
  readonly income: number;
  readonly potential: number; // full staff at this site, not the best site elsewhere
  readonly served?: number;   // residents using a service, not employees
  readonly capacity?: number;
  readonly partnerId?: number;
  readonly bonus?: boolean;
}

export type Operations = Map<number, SiteOperation>; // by building ID
export type QuoteSites = (town: Town, fill: Float64Array, sites: Operations) => number;
