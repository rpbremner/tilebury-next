import { BUILDINGS } from '../core/catalog.ts';
import { POP_MILESTONES } from '../core/config.js';
import { headline, type NewsItem } from '../core/news.ts';
import type { Building } from '../core/town.ts';
import { tradeItem } from '../core/trade-items.ts';
import { fmtInt } from '../core/util.js';
import type { World } from '../core/world.js';
import { milestoneTier, reportCopy, type ChannelId, type NewsFacts, type NewsSubject } from './news-copy.ts';

// Only the recorded facts supply the copy. Today's map can tell us where to
// look, not what burned, who traded, or what a farm became.
export function channelReport(item: NewsItem, city: string, channel: ChannelId) {
  let subject: NewsSubject | null = null;
  let facts: NewsFacts = { city };
  switch (item.kind) {
    case 'milestone':
      // Run each editorial once. Intermediate thresholds are plain population reports.
      if (POP_MILESTONES.find(n => milestoneTier(n) === milestoneTier(item.residents)) !== item.residents) break;
      subject = item;
      facts = { city, residents: fmtInt(item.residents) };
      break;
    case 'debt': case 'complaints': case 'lofts': case 'riot':
      subject = item;
      break;
    case 'match':
      subject = { kind: item.result === 'win' ? 'matchWin' : 'matchLoss' };
      break;
    case 'squirrels': case 'squirrelsGone':
      // Don't say traffic resumed on a road that may no longer exist.
      if (item.kind === 'squirrels' || item.reason !== 'removed') subject = item;
      break;
    case 'trade': {
      const { partnerType, itemId } = item.receipt;
      const partner = BUILDINGS[partnerType], good = tradeItem(itemId);
      if (good.retired || good.partnerType !== partnerType) break;
      subject = { kind: item.kind, partner: partner.key, item: itemId };
      facts = { city, partner: partner.name, item: good.name };
      break;
    }
    case 'transformation': {
      const def = BUILDINGS[item.buildingType];
      if (def.kind === 'outcome') subject = { kind: item.kind, outcome: def.outcome };
      break;
    }
    case 'fire': case 'burned': case 'extinguished': {
      const def = BUILDINGS[item.buildingType];
      subject = { kind: item.kind, building: def.key };
      facts = { city, building: def.name, jobs: def.jobs === undefined ? undefined : fmtInt(def.jobs) };
      break;
    }
  }
  return reportCopy(subject, channel, facts, headline(item, city));
}

type Address = Pick<NewsItem, 'x' | 'y' | 'siteId'>;

export function hasPlace(world: World, spot: Address): spot is Address & { x: number; y: number } {
  return Number.isInteger(spot.x) && Number.isInteger(spot.y) && world.inside(spot.x, spot.y);
}

// A change of use keeps a site's ID. Demolition followed by construction
// on the same lot does not. A legacy tile alone never selects a building.
export function reportedSite(world: World, spot: Address): Building | null {
  if (spot.siteId === undefined || !hasPlace(world, spot)) return null;
  const b: Building | null = world.buildingAt(spot.x, spot.y);
  return b && b.id === spot.siteId && b.x === spot.x && b.y === spot.y ? b : null;
}
