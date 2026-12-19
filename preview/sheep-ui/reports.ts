import { BUILDINGS, MONTH_NAMES } from '../../src/core/config.js';
import type { NewsItem } from '../../src/core/news.ts';

// Only the facts the interface reads. The barn and the news feed have independent lifetimes.
export type Dated = { readonly month: number; readonly year: number };
export type Receipt = Dated & { readonly itemId: string; readonly partnerType: number };
type ItemText = (id: string) => { name: string; note: string };
type ReportEvent = { type: 'news'; item: NewsItem | { kind: 'trade'; receipt: Receipt; siteId?: number } } | { type: 'flock' };
type Site = {
  readonly id: number;
  readonly farm?: { readonly receipts: readonly Receipt[] };
  readonly tradeHistory?: readonly Receipt[];
};

export interface Report extends Dated {
  kind: 'trade' | 'transformation';
  siteId?: number;
  title: string;
  icon: string;
  source: string;
  note: string;
  headline: string;
}

export function dateOf({ month, year }: Dated) {
  return `${MONTH_NAMES[month]} ${year}`;
}

function trade(receipt: Receipt, siteId: number | undefined, lookup: ItemText): Report {
  const { itemId, partnerType, month, year } = receipt;
  const { name, note } = lookup(itemId);
  const partner = BUILDINGS[partnerType].name;
  return {
    kind: 'trade', siteId, icon: itemId, title: name, month, year, note, source: `From the ${partner}`,
    headline: `Flock from the Sheep Farm traded with the ${partner} for ${name}.`,
  };
}

export function barn(site: Site, lookup: ItemText) {
  const receipts = site.farm?.receipts ?? site.tradeHistory ?? [];
  return receipts.map(receipt => trade(receipt, site.id, lookup)).reverse();
}

export function tradeNotice(event: ReportEvent, lookup: ItemText) {
  if (event.type !== 'news' || event.item.kind !== 'trade') return null;
  return trade(event.item.receipt, event.item.siteId, lookup);
}
