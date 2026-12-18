import { BUILDINGS, CATEGORIES, type BuildingDef } from '../core/catalog.ts';
import type { Tool } from '../core/config.js';
import { POINTS, VIEW_REACH, effectNumbers } from '../core/effects.ts';
import { jobGap, type Demand, type TownFigures } from '../core/economy.ts';
import { fmtInt, fmtMoney } from '../core/util.js';

export function buildingCard(def: BuildingDef) {
  const group = CATEGORIES.find(g => g.id === def.group);
  const category = group ? group.name + ('bar' in group ? ` (${group.bar.toUpperCase()})` : '') : '';
  const facts = [category];
  if (def.residents) facts.push(`${fmtInt(def.residents)} residents`);
  if (def.jobs) facts.push(`${fmtInt(def.jobs)} jobs`);
  if (group && !def.needsRoad) facts.push('No road needed');
  if (def.needsStaff) facts.push('Needs a road and staff');
  const price = fmtMoney(def.cost);
  const upkeep = def.upkeep ? `${fmtMoney(def.upkeep)} a month` : 'free to run';
  const tokens: Record<string, string | number | undefined> = {
    ...effectNumbers(def), residents: def.residents, jobs: def.jobs,
    vehicles: def.kind === 'service' ? def.vehicles : undefined, price, upkeep,
  };
  const fill = (sentence: string) => sentence.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = tokens[key];
    if (value === undefined) throw new Error(`Unknown card token {${key}} for ${def.key}`);
    return typeof value === 'number' ? fmtInt(value) : value;
  });
  return {
    name: def.name, category, facts: facts.join(' \u00b7 '), size: `${def.size}\u00d7${def.size}`,
    does: fill(def.does), build: fill(def.build), price, upkeep,
  };
}

export function landscapeHint(id: string, hint: string) {
  return id === 'trees' || id === 'water'
    ? `${hint} Trees and water within ${VIEW_REACH} tiles of a home give it up to ${POINTS.nature} points of Nice views.`
    : hint;
}

export function upkeepSuffix(def: BuildingDef, count = 1) {
  return def.upkeep && count ? ` + ${fmtMoney(def.upkeep * count)}/mo` : '';
}

// The catalog has no unlock requirements yet. Keep a locked choice available for reading.
export function lockMessage(type: number | undefined, allUnlocked: boolean): string {
  const reason = type && BUILDINGS[type].unlock;
  return reason && !allUnlocked ? `Locked: ${reason}` : '';
}

// If nothing can be picked, the first tool still supplies the thumbnail and card.
export function menuChoice(tools: readonly Tool[], last: string | undefined, allUnlocked: boolean) {
  const available = (t: Tool) => !lockMessage(t.building, allUnlocked);
  return tools.find(t => t.id === last && available(t)) ?? tools.find(available) ?? tools[0];
}

export function demandInfo(bar: keyof Demand, f: TownFigures) {
  const value = f.demand[bar];
  const up = value >= 0.05, down = value <= -0.05;
  if (bar === 'r') {
    const seekers = Math.round(f.labor);
    const advice = !f.jobs && !seekers ? 'Start with a road and a few homes, then add workplaces nearby.'
      : f.jobs < seekers ? 'Some job seekers have no work: add Commerce or Industry on the same roads as the homes.'
      : up ? 'Build homes on the same roads as the jobs.' : 'Jobs and homes are in step.';
    return {
      state: up ? '\u25b2 Wants homes' : down ? '\u25bc Needs jobs' : '\u2248 Balanced',
      numbers: `Jobs ${fmtInt(f.jobs)} \u00b7 Job seekers ${fmtInt(seekers)}`,
      meaning: 'Compares jobs with job seekers, with a head start for small towns. While it\u2019s up, homes fill up more; while it\u2019s down, they empty a little.',
      advice,
      split: f.networks.length > 1
        ? `Your roads form ${fmtInt(f.networks.length)} separate networks, and people only take jobs on their own. Select a building to see its network.` : '',
    };
  }
  const commerce = bar === 'c';
  const supply = commerce ? `Shop and office jobs ${fmtInt(f.comJobs)}` : `Factory jobs ${fmtInt(f.indJobs)}`;
  return {
    state: up ? '\u25b2 Wants more' : down ? '\u25bc More than needed' : '\u2248 About right',
    numbers: `${supply} \u00b7 Wanted about ${fmtInt(jobGap(bar, f.pop, 0))} (for ${fmtInt(f.pop)} residents)`,
    meaning: commerce
      ? 'Aims for about 1 job per 4 residents. A guide only: shops and offices help through their jobs (the R bar) and by making nearby homes happier.'
      : 'Aims for about 3 jobs per 10 residents. A guide only: factories help through their jobs (the R bar), but pollute nearby homes.',
    advice: up ? (commerce ? 'Build shops, offices or a mall near homes.' : 'If people need jobs, build a factory well away from homes.')
      : down ? (commerce ? 'Plenty for now.' : 'Plenty for now. Office Towers add jobs without pollution.')
      : 'About the right amount for now.',
    split: '',
  };
}
