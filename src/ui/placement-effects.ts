import type { PlacementImpact } from '../core/local-effects.ts';
import { fmtInt } from '../core/util.js';
import { counted, NOUNS } from './guide-copy.ts';

export function impactHint(impact: PlacementImpact | null): string {
  if (!impact) return '';
  const { effect, jobs, connected, residents, homeIds, firstIds, buildings } = impact;
  const lines: string[] = [];
  if (jobs) lines.push(`${counted(fmtInt(jobs), jobs, NOUNS.job)} ${connected ? 'on these roads' : 'with a road alongside'}.`);
  if (!effect) return lines.join(' ');
  const homes = homeIds.length, first = firstIds.length;
  const reach = `${counted(fmtInt(homes), homes, NOUNS.home)} (${counted(fmtInt(residents), residents, NOUNS.resident)})`;
  if (effect === 'fire' || effect === 'police') {
    const sites = counted(fmtInt(buildings), buildings, NOUNS.building);
    lines.push(`With a full crew: stronger ${effect} cover for ${sites}.`);
    if (homes) lines.push(`${reach}, ${fmtInt(first)} without cover today.`);
  } else if (effect === 'poll') {
    lines.push(homes ? `More smoke for ${reach}, ${fmtInt(first)} smoke-free today.` : 'No homes get more smoke.');
  } else {
    const bonus = { park: 'park', shop: 'shopping', civic: 'civic pride' }[effect];
    lines.push(homes ? `A bigger ${bonus} bonus for ${reach}, ${fmtInt(first)} without it today.` : `No homes gain a ${bonus} bonus.`);
  }
  return lines.join('\n');
}
