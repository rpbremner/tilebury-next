import { BT, BUILDINGS } from './catalog.ts';
import type { TradeReceipt } from './farms.ts';
import type { MatchResult } from './matches.ts';
import { tradeItem } from './trade-items.ts';
import { fmtInt } from './util.js';

// One fact per event. Channels can tell the same story differently without consulting today's
// map, drawing another result or writing another entry. Notes include the old text-only saves.
export type StreetStory = { kind: 'complaints' } | { kind: 'lofts' } | { kind: 'riot' };

export type Story =
  | StreetStory
  | { kind: 'note'; text: string }
  | { kind: 'milestone'; residents: number }
  | { kind: 'debt' }
  | ({ kind: 'match' } & MatchResult)
  | { kind: 'squirrels' }
  | { kind: 'squirrelsGone'; reason: 'ended' | 'disabled' | 'removed' }
  | { kind: 'trade'; receipt: TradeReceipt }
  | { kind: 'transformation'; buildingType: number }
  | { kind: 'fire' | 'extinguished' | 'burned'; buildingType: number };

export type StoryKind = Story['kind'];

// The reported place is the counter, the first loft or the home where the
// riot began. Never resolve a historical report to today's replacement.
export function streetSite(kind: StreetStory['kind'], x: number, y: number,
  site: { x: number; y: number; type: number }): boolean {
  return site.x === x && site.y === y &&
    (kind === 'complaints' ? site.type === BT.OFFICE : BUILDINGS[site.type].kind === 'res');
}

export type NewsItem = Story & {
  id: number;
  month: number;
  year: number;
  x?: number;
  y?: number;
  siteId?: number; // A tile alone is a destination, not proof of a building's identity.
};

export const NEWS_LIMIT = 32;

export interface NewsLog {
  next: number;
  readThrough: number;
  items: NewsItem[]; // oldest first
}

export function headline(story: Story, city: string): string {
  switch (story.kind) {
    case 'note': return story.text;
    case 'milestone': return `${city} reached ${fmtInt(story.residents)} residents!`;
    case 'debt': return 'The treasury is in the red: build homes and jobs to raise taxes';
    case 'complaints': return 'Residents lined up to file complaints about factory smoke.';
    case 'lofts': return 'Artists moved into Smokestack Lofts.';
    case 'riot': return 'Residents began rioting.';
    case 'match': return `Stadium: ${story.result}, ${story.attendance} / ${story.target}`;
    case 'squirrels': return 'Squirrels on the road by the park.';
    case 'squirrelsGone': return 'The squirrels left.';
    case 'trade': {
      const { partnerType, itemId } = story.receipt;
      return `Flock from the Sheep Farm traded with the ${BUILDINGS[partnerType].name} for ${tradeItem(itemId).name}.`;
    }
    case 'transformation': {
      const def = BUILDINGS[story.buildingType];
      if (def.kind !== 'outcome') throw new Error('Invalid farm transformation');
      return `${def.name}: ${def.notice}`;
    }
    case 'fire': return `${BUILDINGS[story.buildingType].name} on fire!`;
    case 'extinguished': return `${BUILDINGS[story.buildingType].name} fire put out`;
    case 'burned': return `${BUILDINGS[story.buildingType].name} burned down`;
  }
}
