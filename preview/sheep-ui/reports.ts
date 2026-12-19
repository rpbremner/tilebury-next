import { BUILDINGS, MONTH_NAMES } from '../../src/core/config.js';
import type { NewsItem } from '../../src/core/news.ts';

// Only the facts the interface reads. The barn and the news feed have independent lifetimes.
export type Dated = { readonly month: number; readonly year: number };
export type Receipt = Dated & { readonly itemId: string; readonly partnerType: number };
type ItemText = (id: string) => { name: string; note: string };
type ReportEvent = { type: 'news'; item: NewsItem | { kind: 'trade'; receipt: Receipt } } | { type: 'flock' };

export interface Report extends Dated {
  title: string;
  icon: string;
  source: string;
  note: string;
  headline: string;
}

export function dateOf({ month, year }: Dated) {
  return `${MONTH_NAMES[month]} ${year}`;
}

function trade(receipt: Receipt, lookup: ItemText): Report {
  const { itemId, partnerType, month, year } = receipt;
  const { name, note } = lookup(itemId);
  const partner = BUILDINGS[partnerType].name;
  return {
    icon: itemId, title: name, month, year, note, source: `From the ${partner}`,
    headline: `Flock from the Sheep Farm traded with the ${partner} for ${name}.`,
  };
}

export function barn(farm: { readonly receipts: readonly Receipt[] }, lookup: ItemText) {
  return farm.receipts.map(receipt => trade(receipt, lookup)).reverse();
}

export function tradeNotice(event: ReportEvent, lookup: ItemText) {
  return event.type === 'news' && event.item.kind === 'trade' ? trade(event.item.receipt, lookup) : null;
}
