import type { SiteOperation } from '../../../src/core/operations.ts';

// A fully staffed Cannery near one linked farm and the same building after the
// road is cut. The second one cannot collect its base payment without workers.
export const canning = {
  connected: { state: 'busy', income: 52, potential: 52, partnerId: 12, bonus: true },
  isolated: { state: 'closed', income: 0, potential: 16, bonus: false },
} as const satisfies Record<string, SiteOperation>;
