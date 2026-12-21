import { BT, BUILDINGS } from '../core/catalog.ts';
import { previewIndustry } from '../core/industry.ts';
import { placementImpact, type PlacementImpact } from '../core/local-effects.ts';
import { previewAccess, programs } from '../core/service-access.ts';
import { previewService } from '../core/services.ts';
import type { Plan, Town } from '../core/town.ts';
import { fmtInt } from '../core/util.js';
import { placementHint } from './build-info.ts';
import { CITY_STATISTICS, counted, NOUNS } from './guide-copy.ts';
import { networkText } from './inspector.ts';
import { connections, countOf, homesInReach, payFacts, quotesIncome, siteName, useFacts, type SiteFact } from './operation-info.ts';
import { OPERATION_LABELS as label } from './operations-copy.ts';

export function impactHint(impact: PlacementImpact | null, type?: number): string {
  if (!impact) return '';
  const { effect, jobs, connected, residents, homeIds, firstIds, buildings } = impact;
  const lines: string[] = [];
  if (jobs) lines.push(`${counted(fmtInt(jobs), jobs, NOUNS.job)} ${connected ? 'on these roads' : 'with a road alongside'}.`);
  if (!effect) {
    if (type === BT.OFFICE) lines.push('No shopping. Nearby Houses still need a working Shop or Mall to grow.');
    return lines.join('\n');
  }
  const homes = homeIds.length, first = firstIds.length;
  const reach = `${counted(fmtInt(homes), homes, NOUNS.home)} (${counted(fmtInt(residents), residents, NOUNS.resident)})`;
  if (effect === 'fire' || effect === 'police') {
    const sites = counted(fmtInt(buildings), buildings, NOUNS.building);
    lines.push(`With a full crew: stronger ${effect} cover for ${sites}.`);
    if (homes) lines.push(`${reach}, ${fmtInt(first)} without cover today.`);
  } else if (effect === 'poll') {
    const when = type === BT.CEMENT_WORKS ? 'While operating: ' : '';
    lines.push(when + (homes ? `More smoke for ${reach}, ${fmtInt(first)} smoke-free today.` : 'No homes get more smoke.'));
  } else {
    const bonus = { park: 'park', shop: 'shopping', civic: 'civic pride' }[effect];
    const when = effect === 'shop' ? 'Once staffed: ' : '';
    lines.push(when + (homes ? `A bigger ${bonus} bonus for ${reach}, ${fmtInt(first)} without it today.` : `No homes gain a ${bonus} bonus.`));
  }
  return lines.join('\n');
}

interface Reading {
  type: number;
  x: number;
  y: number;
  figures: Town['sim']['figures'];
  fires: boolean;
  effect: PlacementImpact;
  hint: string;
}

// Hover and drag both send many pointer events inside the same footprint.
// Reuse the quote until either the lot or the simulation's market changes.
export function placementReading(town: Town, plan: Plan, previous?: Reading | null): Reading | null {
  if (!plan.type || plan.bad || plan.count !== 1) return null;
  const { x, y } = plan.ghosts?.[0] ?? plan;
  if (x === undefined || y === undefined) return null;
  const { type } = plan, { figures } = town.sim, { fires } = town.settings, def = BUILDINGS[type];
  if (previous?.figures === figures && previous.fires === fires && previous.type === type && previous.x === x && previous.y === y) return previous;
  const effect = placementImpact(town, plan);
  if (!effect) return null;
  const lines = [impactHint(effect, type)];
  const roads = (comp: number) => {
    const net = figures.networks[comp];
    lines.push(net ? `Now: ${networkText(net)}` : CITY_STATISTICS.residents.noRoad);
  };
  const add = (facts: SiteFact[]) => {
    for (const [key, value] of facts) lines.push(`${key}: ${value}`);
  };
  if (def.kind === 'farm') lines.push(placementHint(plan, town.world, figures));
  if (def.kind === 'ind') {
    const op = previewIndustry(town, type, x, y);
    if (op) {
      roads(op.comp);
      lines.push(`Estimated crew: ${countOf(op.crew, def.jobs)}`);
      if (town.mode === 'budget') add(payFacts(op));
      add(connections(town, { type, x, y }, op));
      if (op.displacedId !== undefined) lines.push(`Farm now serves: ${siteName(town, op.displacedId)}`);
    }
  } else if (programs[type]) {
    const lot = { type, x, y }, use = previewService(town, lot);
    if (use) {
      // Parks already highlight the change in happiness, not their walking
      // catchment. For a road service mark only occupied homes along its route.
      const access = def.needsRoad ? previewAccess(town, type, x, y) : null;
      if (access) {
        roads(access.comp);
        if (effect.connected) lines.push(`${label.potential}:`);
        effect.homeIds = homesInReach(access);
        effect.residents = use.reachable;
      }
      add(useFacts(town, lot, use, access ?? undefined));
      if (town.mode === 'budget' && quotesIncome(type)) add(payFacts(use));
    }
  }
  return { type, x, y, figures, fires, effect, hint: lines.filter(Boolean).join('\n') };
}
