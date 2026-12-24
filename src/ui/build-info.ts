import { BT, BUILDINGS, CATEGORIES, HOUSE_LEVELS, SERVICE_SHELVES, buildingLock, type BuildingDef, type BuildProgress } from '../core/catalog.ts';
import type { Tool } from '../core/config.js';
import { POINTS, VIEW_REACH, effectNumbers } from '../core/effects.ts';
import { farmCapacity, foodBalance, jobGap, type Demand, type TownFigures } from '../core/economy.ts';
import type { Mode, Plan } from '../core/town.ts';
import type { World } from '../core/world.js';
import { fmtInt, fmtMoney } from '../core/util.js';
import { operationLimits } from './operation-info.ts';

export const smokeSources = [BUILDINGS[BT.FACTORY].name, `${BUILDINGS[BT.CEMENT_WORKS].name} (while operating)`];

// A House starts small and grows on its own, so its card gives the range.
function capacityText(def: BuildingDef) {
  if (def.residents) {
    const top = def.art === BT.HOUSE ? HOUSE_LEVELS[3].capacity : def.residents;
    return `${fmtInt(def.residents)} residents${top > def.residents ? `, up to ${fmtInt(top)}` : ''}`;
  }
  return def.jobs ? `${fmtInt(def.jobs)} jobs` : '';
}

export function farmForecast(def: BuildingDef, figures?: Pick<TownFigures, 'pop' | 'food'>, bees = 0): string {
  const harvest = farmCapacity(def) + bees;
  const feeds = `Feeds ${fmtInt(harvest)} at maturity${bees ? ', with help from bees' : ''}.`;
  if (!figures) return feeds;
  const { imports, surplus } = foodBalance(figures.pop, figures.food.local + harvest);
  return feeds + ' ' + (imports ? `Imports would still cover ${fmtInt(imports)}.`
    : surplus ? `Enough for ${fmtInt(surplus)} beyond today's population.` : 'Replaces all current imports.');
}

export function buildingCard(def: BuildingDef, mode?: Mode) {
  const group = CATEGORIES.find(g => g.id === (def.kind === 'farm' ? 'farms' : def.group));
  const shelf = def.shelf && SERVICE_SHELVES.find(s => s.id === def.shelf);
  const capacity = capacityText(def);
  const requirement = def.needsStaff ? 'Needs a road and staff' : group && !def.needsRoad ? 'No road needed' : '';
  const price = fmtMoney(def.cost);
  const upkeep = def.upkeep ? `${fmtMoney(def.upkeep)}/mo` : 'free to run';
  const output = def.effects?.map === 'poll' ? def.effects.strength : 0;
  const near = ' Homes within {reach} tiles gain up to {closest} happiness points';
  const effect = def.art === BT.CEMENT_WORKS ? ' While operating, homes within {reach} tiles lose up to {closest} happiness points.'
    : def.kind === 'park' && def.art !== BT.PARK || def.art === BT.BOARDWALK ? `${near}.`
    : def.art >= BT.STOREFRONT && def.effects?.map === 'shop' ? `${near} from shopping.`
    : def.art >= BT.STOREFRONT && def.effects?.map === 'civic' ? `${near} from civic pride.` : '';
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
    name: def.name, category: group?.name, menu: shelf ? `${group!.name} \u203a ${shelf.name}` : group?.name,
    facts: [capacity, requirement].filter(Boolean).join(' \u00b7 '),
    size: `${def.size}\u00d7${def.size}`,
    pollution: group ? `Pollution output: ${output}${def.art === BT.CEMENT_WORKS ? ' while operating' : ''}` : '',
    operations: mode ? operationLimits(def.art, mode) : [],
    does: def.kind === 'farm' ? `${fill(def.does)} ${farmForecast(def)}` : fill(def.does + effect),
    build: fill(def.build), price, upkeep,
  };
}

export function landscapeHint(id: string, hint: string) {
  return id === 'trees' || id === 'water'
    ? `${hint} Homes within ${VIEW_REACH} tiles gain up to ${POINTS.nature} happiness points from the view.`
    : hint;
}

export function upkeepSuffix(def: BuildingDef, count = 1) {
  return def.upkeep && count ? ` + ${fmtMoney(def.upkeep * count)}/mo` : '';
}

// Count each existing building at its central tile, as the influence maps do.
// A station's local cover is separate from vehicles traveling on its roads.
export function placementHint(plan: Plan, world: World, figures?: Pick<TownFigures, 'pop' | 'food'>, bees?: number): string {
  if (!plan.type || plan.bad || plan.count !== 1) return '';
  const def = BUILDINGS[plan.type];
  if (def.kind === 'farm') return farmForecast(def, figures, bees);
  const pollution = def.effects?.map === 'poll';
  if (!pollution && def.kind !== 'park' && def.kind !== 'service') return '';
  const r = def.radius ?? def.effects?.radius;
  const { x, y } = plan.ghosts?.[0] ?? plan;
  if (!r || x === undefined || y === undefined) return '';
  const cx = x + def.size / 2, cy = y + def.size / 2;
  let count = 0;
  for (let ty = Math.max(0, Math.floor(cy - r)); ty < Math.min(world.n, cy + r); ty++) {
    for (let tx = Math.max(0, Math.floor(cx - r)); tx < Math.min(world.n, cx + r); tx++) {
      const b = world.buildingAt(tx, ty);
      if (!b || tx !== b.x + (b.size >> 1) || ty !== b.y + (b.size >> 1)) continue;
      const target = BUILDINGS[b.type];
      if (def.kind === 'service' ? def.cover === 'fire' && !target.fireRisk : target.kind !== 'res') continue;
      if ((tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2 <= r * r) count++;
    }
  }
  const plural = count === 1 ? '' : 's';
  if (def.kind === 'service') return `Once staffed: ${fmtInt(count)} building${plural} in range`;
  return `${fmtInt(count)} home${plural} in ${pollution ? 'pollution' : 'park'} range`;
}

// If nothing can be picked, the first tool still supplies the thumbnail and card.
export function menuChoice(tools: readonly Tool[], last: string | undefined, town: BuildProgress) {
  const available = (t: Tool) => !buildingLock(t.building, town);
  return tools.find(t => t.id === last && available(t)) ?? tools.find(available) ?? tools[0];
}

// A road stub with neither residents nor jobs isn't another job market.
export function activeNetworks(f: TownFigures): number {
  return f.networks.reduce((count, n) => (n.residents || n.jobs) ? count + 1 : count, 0);
}

export function demandInfo(bar: keyof Demand, f: TownFigures) {
  const value = f.demand[bar];
  const up = value >= 0.05, down = value <= -0.05;
  if (bar === 'r') {
    const seekers = Math.round(f.labor), networks = activeNetworks(f), away = Math.round(f.outside ?? 0);
    const shortOfJobs = f.jobs + away < seekers;
    const advice = !f.jobs && !seekers ? 'Start with a road and a few homes.'
      : shortOfJobs ? 'Residents need more jobs on their roads.'
      : up ? 'Build on streets with jobs.' : '';
    return {
      state: up ? '\u25b2 Wants homes' : down ? '\u25bc Needs jobs' : '\u2248 Balanced',
      numbers: `Jobs ${fmtInt(f.jobs)}${away ? ` + ${fmtInt(away)} by coach` : ''} \u00b7 Job seekers ${fmtInt(seekers)}`,
      meaning: 'A higher bar helps homes fill up. Small towns get a head start.',
      advice, shortOfJobs,
      split: networks > 1
        ? `${fmtInt(networks)} separate road networks. People can\u2019t commute between them.` : '',
    };
  }
  if (bar === 'a') {
    const { local, imports, surplus } = f.food;
    const flow = surplus ? `Shipped out ${fmtInt(surplus)}` : `Imported ${fmtInt(imports)}`;
    return {
      state: imports ? '\u25b2 Imports' : surplus ? '\u25bc Surplus' : '\u2248 Balanced',
      numbers: `Residents ${fmtInt(f.pop)} \u00b7 Grown here ${fmtInt(local)} \u00b7 ${flow}`,
      meaning: 'Agriculture measures the gap before imports. Grocers cover it automatically, without a city charge.',
      advice: surplus ? 'Surplus leaves town.' : '',
      shortOfJobs: false,
      split: '',
    };
  }
  const commerce = bar === 'c';
  const supply = commerce ? `Commerce jobs ${fmtInt(f.comJobs)}` : `Industrial jobs ${fmtInt(f.indJobs)}`;
  const gap = commerce && f.retailGap;
  const needsShops = gap && gap.residents > 0;
  return {
    state: needsShops ? '\u25b2 Needs shops' : up ? '\u25b2 Wants more' : down ? '\u25bc More than needed' : '\u2248 About right',
    numbers: `${supply} \u00b7 Wanted about ${fmtInt(jobGap(bar, f.pop, 0))} (for ${fmtInt(f.pop)} residents)`,
    meaning: commerce
      ? 'Guide only: about 1 job per 4 residents. The bar also rises for residents without a working shop. Most businesses add jobs, not shopping.'
      : 'Guide only: about 3 jobs per 10 residents.',
    advice: needsShops ? 'Open Residents to locate these homes. Place a Shop, Supermarket or Mall nearby and make sure it has workers.'
      : up ? (commerce ? 'Add jobs where people need work.' : 'Build only if people need jobs.') : '',
    shortOfJobs: false,
    split: gap && f.pop ? gap.homes
      ? `${fmtInt(gap.homes)} ${gap.homes === 1 ? 'home' : 'homes'} (${fmtInt(gap.residents)} ${gap.residents === 1 ? 'resident' : 'residents'}) without a working shop nearby.`
      : 'Every occupied home has a working shop nearby.' : '',
  };
}
