import { BUILDINGS, CATEGORIES, type BuildingDef } from '../core/catalog.ts';
import type { Tool } from '../core/config.js';
import { POINTS, VIEW_REACH, effectNumbers } from '../core/effects.ts';
import { jobGap, type Demand, type TownFigures } from '../core/economy.ts';
import type { Plan } from '../core/town.ts';
import type { World } from '../core/world.js';
import { fmtInt, fmtMoney } from '../core/util.js';

export function buildingCard(def: BuildingDef) {
  const group = CATEGORIES.find(g => g.id === def.group);
  const capacity = def.residents ? `${fmtInt(def.residents)} residents` : def.jobs ? `${fmtInt(def.jobs)} jobs` : '';
  const requirement = def.needsStaff ? 'Needs a road and staff' : group && !def.needsRoad ? 'No road needed' : '';
  const price = fmtMoney(def.cost);
  const upkeep = def.upkeep ? `${fmtMoney(def.upkeep)}/mo` : 'free to run';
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
    name: def.name, category: group?.name, facts: [capacity, requirement].filter(Boolean).join(' \u00b7 '),
    size: `${def.size}\u00d7${def.size}`,
    does: fill(def.does), build: fill(def.build), price, upkeep,
  };
}

export function landscapeHint(id: string, hint: string) {
  return id === 'trees' || id === 'water'
    ? `${hint} Trees and water within ${VIEW_REACH} tiles add up to ${POINTS.nature} happiness points.`
    : hint;
}

export function upkeepSuffix(def: BuildingDef, count = 1) {
  return def.upkeep && count ? ` + ${fmtMoney(def.upkeep * count)}/mo` : '';
}

// Count existing homes in range, not an uncapped gain or a promise of staffing.
// Sample each home's central tile once, as Sim.factorsFor does. Work is bounded
// by one building's radius, regardless of city size.
export function placementHint(plan: Plan, world: World): string {
  if (!plan.type || plan.bad || plan.count !== 1) return '';
  const def = BUILDINGS[plan.type];
  const pollution = def.effects?.map === 'poll';
  if (!pollution && def.kind !== 'park' && def.kind !== 'service') return '';
  const r = def.radius ?? def.effects?.radius;
  const { x, y } = plan.ghosts?.[0] ?? plan;
  if (!r || x === undefined || y === undefined) return '';
  const cx = x + def.size / 2, cy = y + def.size / 2;
  let homes = 0;
  for (let ty = Math.max(0, Math.floor(cy - r)); ty < Math.min(world.n, cy + r); ty++) {
    for (let tx = Math.max(0, Math.floor(cx - r)); tx < Math.min(world.n, cx + r); tx++) {
      const b = world.buildingAt(tx, ty);
      if (!b || BUILDINGS[b.type].kind !== 'res' || tx !== b.x + (b.size >> 1) || ty !== b.y + (b.size >> 1)) continue;
      if ((tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2 <= r * r) homes++;
    }
  }
  const range = pollution ? 'pollution range' : def.needsStaff ? 'range with a road and staff' : 'park range';
  return `${fmtInt(homes)} home${homes === 1 ? '' : 's'} in ${range}`;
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
    const advice = !f.jobs && !seekers ? 'Start with a road and a few homes.'
      : f.jobs < seekers ? 'Add Commerce or Industry on roads that serve homes.'
      : up ? 'Build on streets with jobs.' : '';
    return {
      state: up ? '\u25b2 Wants homes' : down ? '\u25bc Needs jobs' : '\u2248 Balanced',
      numbers: `Jobs ${fmtInt(f.jobs)} \u00b7 Job seekers ${fmtInt(seekers)}`,
      meaning: 'A higher bar helps homes fill up. Small towns get a head start.',
      advice,
      split: f.networks.length > 1
        ? `${fmtInt(f.networks.length)} separate road networks. People only work on their own.` : '',
    };
  }
  const commerce = bar === 'c';
  const supply = commerce ? `Shop and office jobs ${fmtInt(f.comJobs)}` : `Factory jobs ${fmtInt(f.indJobs)}`;
  return {
    state: up ? '\u25b2 Wants more' : down ? '\u25bc More than needed' : '\u2248 About right',
    numbers: `${supply} \u00b7 Wanted about ${fmtInt(jobGap(bar, f.pop, 0))} (for ${fmtInt(f.pop)} residents)`,
    meaning: commerce
      ? 'Guide only: about 1 job per 4 residents.'
      : 'Guide only: about 3 jobs per 10 residents.',
    advice: up ? (commerce ? 'Mix shops and offices with homes.' : 'Build only if people need jobs.')
      : down && !commerce ? 'Office Towers add jobs without pollution.' : '',
    split: '',
  };
}
