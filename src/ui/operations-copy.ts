/* Plain words for one site's operation (SiteOperation in src/core/operations.ts): its status, its
   part of the month's income, the residents it serves and what it is paired with. Copy only: it
   imports a type, draws nothing and decides nothing, so the inspector, cards and City Statistics
   can share one set of labels.

   - Income is this site's part of the month's forecast, before upkeep, as on the Finances page.
     Only the month's close pays it, and only in Budget mode: leave income lines out in Sandbox.
   - A reading the operation leaves out is not applicable, not zero (CITY_STATISTICS.states).
   - No rates, odds or timing here. A status word never says what the site shows on screen, so a
     special occasion is still something to find on the map. */
import type { SiteOperation } from '../core/operations.ts';

// The status beside a site's name. Open and Busy both mean it is working.
export const OPERATION_STATES: Readonly<Record<SiteOperation['state'], string>> = {
  closed: 'Closed',
  open: 'Open',
  busy: 'Busy',
  event: 'Special occasion',
};

// A label for each reading.
export const OPERATION_LABELS: Readonly<Record<Exclude<keyof SiteOperation, 'state'>, string>> = {
  income: 'Operating income',      // this site's share of the forecast, Budget mode only
  potential: 'With a full staff',  // the same site fully staffed, not the best site elsewhere
  served: 'Residents served',      // residents using it, not its staff
  capacity: 'Capacity',
  partnerId: 'Paired with',        // the name of the building it qualifies with, such as a farm
  bonus: 'Site bonus',
};

// Values and notes. Fill {count} and {total} with fillGuide() from guide-copy.ts, as counts.
export const OPERATION_TEXT = {
  status: 'Status',
  forecast: 'This site\u2019s part of this month\u2019s forecast, before upkeep. The bill is paid at the end of the month.',
  served: '{count} of {total}',
  noPartner: 'Not paired',
  bonus: 'Earned here',
  noBonus: 'Not on this site',
} as const;
