import { BUILDINGS } from './catalog.ts';
import { fmtInt } from './util.js';

// One fact per event. Channels can tell the same story differently without consulting today's
// map, drawing another result or writing another entry. Notes include the old text-only saves.
export type Story =
  | { kind: 'note'; text: string }
  | { kind: 'milestone'; residents: number }
  | { kind: 'debt' }
  | { kind: 'fire' | 'extinguished' | 'burned'; buildingType: number };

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
    case 'fire': return `${BUILDINGS[story.buildingType].name} on fire!`;
    case 'extinguished': return `${BUILDINGS[story.buildingType].name} fire put out`;
    case 'burned': return `${BUILDINGS[story.buildingType].name} burned down`;
  }
}
