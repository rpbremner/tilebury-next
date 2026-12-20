/* How the inspector explains a House's level (3.4): where it stands among the three levels, what
   the next level needs, what would help on its own street, and whether it is about to drop a
   level. It words the live checklist from src/core/houses.ts and never decides growth itself. */
import { BT, BUILDINGS, HOUSE_LEVEL_NAMES, HOUSE_LEVELS, type HouseLevel } from '../core/catalog.ts';
import { TAX_PER_WORKER } from '../core/config.js';
import { assessHouse, type HouseCheck, type HouseProgress } from '../core/houses.ts';
import { taxText } from './inspector.ts';

export const LEVELS: readonly HouseLevel[] = [1, 2, 3];
const TOP = LEVELS[LEVELS.length - 1];

export function levelName(level: HouseLevel): string {
  return HOUSE_LEVEL_NAMES[level];
}

export interface CheckView {
  readonly key: HouseCheck['key'];
  readonly label: string;
  readonly met: boolean;
}

export interface HouseView {
  readonly level: string;      // "Family Home, level 2 of 3"
  readonly steps: readonly { readonly level: HouseLevel; readonly name: string; readonly current: boolean }[];
  readonly heading: string;    // "Next: Townhouses", or "Top level"
  readonly detail: string;     // what the next level holds and pays
  readonly months: string;     // "4 of 12 months"
  readonly progress: number | null; // share of those months, or null at the top level
  readonly checks: readonly CheckView[];
  readonly advice: string;     // what would help on its own street
  readonly keep: string;       // how it keeps its level, where that's worth saying
  readonly warning: string;    // when it is on course to drop a level
  readonly coversNote: boolean; // the advice already says what the road or jobs note would
}

// What the inspector knows about the street besides the checklist.
export interface Street {
  readonly split: boolean;       // the town has more than one job market
  readonly shopsNearby: boolean; // the happiness chips show nearby shopping
}

type Happiness = Extract<HouseCheck, { key: 'happiness' }>;
const isHappiness = (c: HouseCheck): c is Happiness => c.key === 'happiness';

const LABELS = {
  road: 'Road access', notBurning: 'Not on fire', occupied: 'Residents', shop: 'Working shop nearby',
  jobs: 'Jobs on its roads', park: 'Park nearby', police: 'Police cover', fire: 'Fire cover',
} as const;

// Reach as the cards give it, from the building's middle.
function reach(type: number): number {
  return BUILDINGS[type].effects?.radius ?? 0;
}

function list(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// A value just below the threshold mustn't round up to it.
function happinessLabel(c: Happiness): string {
  if (c.met) return `Happiness ${c.minimum}+`;
  let shown = Math.round(c.value);
  if (shown >= c.minimum) shown = Math.floor(c.value * 10) / 10;
  return `Happiness ${shown} of ${c.minimum}`;
}

// Road access and residents go without saying until they're missing. A fire pauses everything,
// and the fire note already says so.
function shown(c: HouseCheck): boolean {
  if (c.key === 'notBurning') return false;
  return !c.met || (c.key !== 'road' && c.key !== 'occupied');
}

function checkView(c: HouseCheck): CheckView {
  return { key: c.key, label: isHappiness(c) ? happinessLabel(c) : LABELS[c.key], met: c.met };
}

type Next = NonNullable<HouseProgress['next']>;

function growthAdvice(p: HouseProgress, next: Next, burning: boolean, street: Street) {
  if (burning) return { advice: 'Growth is paused while it burns.', coversNote: false };
  const unmet = new Set(next.checks.filter(c => !c.met).map(c => c.key));
  if (unmet.has('road')) return { advice: 'To grow, add a road alongside.', coversNote: true };
  const parts: string[] = [], actions: string[] = [];
  if (unmet.has('occupied')) parts.push('No one has moved in yet.');
  const connect = street.split ? ' (or connect them to the rest of town)' : '';
  // Growing adds residents, so the street needs work for them as well as for today's.
  const jobs = unmet.has('jobs') || !next.jobsForGrowth;
  if (unmet.has('jobs')) actions.push(`add workplaces on these roads${connect}`);
  else if (!next.jobsForGrowth) actions.push(`add workplaces on these roads for ${next.capacity - p.capacity} more residents`);
  if (unmet.has('shop')) actions.push(`build a Shop within ${reach(BT.SHOP)} tiles`);
  if (unmet.has('park')) actions.push(`add a Park within ${reach(BT.PARK)} tiles`);
  const stations = (['police', 'fire'] as const).filter(k => unmet.has(k))
    .map(k => k === 'police' ? 'a Police Station' : 'a Fire Station');
  if (stations.length) actions.push(`build ${list(stations)} nearby`);
  const happiness = next.checks.find(isHappiness);
  if (happiness && !happiness.met) actions.push(`raise happiness by ${count(Math.ceil(happiness.minimum - happiness.value), 'point')}`);
  if (actions.length) {
    parts.push(`To grow, ${list(actions)}.`);
    if (unmet.has('shop') && street.shopsNearby) parts.push('Offices and shops without workers don\u2019t count.');
  } else if (!unmet.size) {
    const left = next.months - p.goodMonths;
    parts.push(left > 1 ? `Grows in ${left} months if nothing changes.`
      : left === 1 ? 'Grows at the end of this month if nothing changes.'
      : 'Ready to grow. Only a few Houses grow each month, so it may wait its turn.');
  }
  if (unmet.size && p.goodMonths > 0) parts.push(`Fix this by the end of the month to keep its ${p.goodMonths}-month run.`);
  return { advice: parts.join(' '), coversNote: jobs };
}

// Only the House's own conditions for keeping its level, never the access every home needs.
function keepText(p: HouseProgress, burning: boolean) {
  if (!p.keep || burning) return { keep: '', warning: '' };
  const failing = p.keep.checks.filter(c => !c.met && c.key !== 'notBurning');
  if (failing.length) {
    const left = p.keep.months - p.badMonths;
    const reasons = failing.map(c => isHappiness(c) ? `happiness is below ${c.minimum}`
      : c.key === 'shop' ? 'no working shop is nearby' : 'it has no road');
    const lower = levelName((p.level - 1) as HouseLevel);
    const when = left <= 1 ? 'at the end of this month' : `in ${left} months`;
    return { keep: '', warning: `Drops to ${lower} ${when}: ${list(reasons)}.` };
  }
  if (p.badMonths > 0) return { keep: 'Recovering: it keeps its level if this holds to the end of the month.', warning: '' };
  if (p.next) return { keep: '', warning: '' };
  const conditions = p.keep.checks.flatMap(c => isHappiness(c) ? [`happiness stays at ${c.minimum} or more`]
    : c.key === 'shop' ? ['a working shop is nearby'] : []);
  return { keep: `It keeps this level while ${list(conditions)}.`, warning: '' };
}

export function houseView(p: HouseProgress, b: { readonly fire: number }, street: Street): HouseView {
  const burning = b.fire > 0, next = p.next;
  const steps = LEVELS.map(level => ({ level, name: levelName(level), current: level === p.level }));
  const growth = next ? growthAdvice(p, next, burning, street) : { advice: '', coversNote: false };
  const months = next ? Math.min(p.goodMonths, next.months) : 0;
  return {
    level: `${levelName(p.level)}, level ${p.level} of ${TOP}`,
    steps,
    heading: next ? `Next: ${levelName(next.level)}` : 'Top level',
    detail: next ? `Room for ${next.capacity} residents at ${taxText(next.taxPerResident)} each` : '',
    months: next ? `${months} of ${next.months} months` : '',
    progress: next ? months / next.months : null,
    checks: next && !burning ? next.checks.filter(shown).map(checkView) : [],
    ...growth,
    ...keepText(p, burning),
  };
}

// The rules as the simulation applies them, for Help: read from the checklist, not restated.
function rulesAt(level: HouseLevel) {
  const near = { shop: true, park: true, police: true, fire: true };
  return assessHouse({ occ: 1, happy: 100, fire: 0, house: { level, goodMonths: 0, badMonths: 0 } }, near,
    { labor: 0, jobs: 1, jobless: 0 });
}

const NEEDS: Partial<Record<HouseCheck['key'], string>> = {
  shop: 'a working Shop or Shopping Mall nearby', jobs: 'jobs on its roads',
  park: 'a park nearby', police: 'police cover', fire: 'fire cover',
};

export function houseHelp(): string {
  const [first, second, third] = LEVELS.map(rulesAt);
  const grow = first.next!, top = second.next!, keep2 = second.keep!, keep3 = third.keep!;
  const minimum = (checks: readonly HouseCheck[]) => checks.find(isHappiness)!.minimum;
  const needs = (checks: readonly HouseCheck[], except = new Set<string>()) =>
    checks.flatMap(c => NEEDS[c.key] && !except.has(c.key) ? [NEEDS[c.key]!] : []);
  const before = new Set<string>(grow.checks.map(c => c.key));
  const keepsShop = keep3.checks.some(c => c.key === 'shop');
  const [one, two, three] = LEVELS.map(level => levelName(level));
  return `A House starts as a ${one} for ${HOUSE_LEVELS[1].capacity} residents and grows on its own into a ` +
    `${two} for ${grow.capacity}, then ${three} for ${top.capacity}, paying more tax at each level. ` +
    `It needs ${grow.months} months in a row with happiness of ${minimum(grow.checks)} or more, ` +
    `${list(needs(grow.checks))}. ${three} take ${top.months} more months with happiness of ` +
    `${minimum(top.checks)} or more and also ${list(needs(top.checks, before))}. ` +
    'Only a few Houses grow each month, and only where their roads have jobs for the newcomers. ' +
    `A ${two} drops a level after ${keep2.months} months in a row with happiness below ${minimum(keep2.checks)}, ` +
    `and ${three} after ${keep3.months} months below ${minimum(keep3.checks)}${keepsShop ? ' or without a working shop' : ''}. ` +
    'Select a House to see what it needs.';
}

export function taxHelp(): string {
  const rate = (level: HouseLevel) => taxText(HOUSE_LEVELS[level].taxPerResident);
  return `Monthly taxes: ${taxText(TAX_PER_WORKER)} per worker and ${rate(1)} per resident, or ` +
    `${rate(2)} in a ${levelName(2)} and ${rate(3)} in ${levelName(3)}.`;
}
