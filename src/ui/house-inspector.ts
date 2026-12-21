/* How the inspector explains a House's level (3.4): where it stands among the three levels, what
   the next level needs, what would help on its own street, and whether it is on course to drop a
   level. It words the live checklist from src/core/houses.ts and never decides growth itself. */
import { BT, BUILDINGS, HOUSE_LEVEL_NAMES, HOUSE_LEVELS, type HouseLevel } from '../core/catalog.ts';
import { scaleTax, type TaxRate } from '../core/economy.ts';
import { effectNumbers } from '../core/effects.ts';
import { assessHouse, type HouseCheck, type HouseProgress } from '../core/houses.ts';
import type { Mode } from '../core/town.ts';
import { taxText } from './inspector.ts';

export const LEVELS: readonly HouseLevel[] = [1, 2, 3];
const TOP = LEVELS[LEVELS.length - 1];
const SOON = 3; // months left at which a coming drop is shown as urgent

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
  readonly urgent: boolean;    // the drop is close
  readonly coversNote: boolean; // the advice already says what the road or jobs note would
}

// What the inspector knows about the street besides the checklist.
export interface Street {
  readonly split: boolean;       // the town has more than one job market
  readonly jobsShort: number;    // job seekers on its roads beyond the jobs there, as the local note counts
  readonly shopsNearby: boolean; // a store within range, even if it is not working
  readonly parkNearby: boolean;  // the happiness chips show a park nearby
  readonly temporaryDip?: boolean;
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

// A value just below the threshold mustn't round up to it and contradict the Happiness row.
function happinessLabel(c: Happiness): string {
  if (c.met) return `Happiness ${c.minimum}+`;
  const shown = Math.round(c.value);
  return shown < c.minimum ? `Happiness ${shown} of ${c.minimum}` : `Happiness just under ${c.minimum}`;
}

function pointsShort(c: Happiness): string {
  return count(Math.max(1, Math.ceil(c.minimum - c.value)), 'point');
}

// Road access and residents go without saying until they're missing. A fire has its own note.
function shown(c: HouseCheck): boolean {
  if (c.key === 'notBurning') return false;
  return !c.met || (c.key !== 'road' && c.key !== 'occupied');
}

function checkView(c: HouseCheck, temporaryDip?: boolean): CheckView {
  const label = isHappiness(c) ? happinessLabel(c) + (temporaryDip ? ' (usual)' : '') : LABELS[c.key];
  return { key: c.key, label, met: c.met };
}

type Next = NonNullable<HouseProgress['next']>;
const PARK = effectNumbers(BUILDINGS[BT.PARK])!;
// At each month's end the town promotes only a few Houses, longest current run first, so being ready is not a promise.
const FEW = 'Only a few Houses grow each month, longest run first';

// The cheapest visible way to raise happiness that the advice hasn't already given.
function happinessLever(street: Street, parkListed: boolean): string {
  return parkListed ? '' : street.parkNearby ? ' (the chips below show what helps)'
    : ` (a Park within ${PARK.reach} tiles adds up to ${count(PARK.closest, 'point')})`;
}

function growthAdvice(p: HouseProgress, next: Next, burning: boolean, street: Street) {
  // Any check that fails at the month's end restarts the run, a fire's included.
  const run = p.goodMonths > 0 ? `${p.goodMonths}-month run` : '';
  if (burning) {
    const lost = run ? ` If it is still burning at the end of the month, its ${run} starts over.` : '';
    return { advice: `A fire stops its growth.${lost}`, coversNote: false };
  }
  const keepRun = run ? ` Fix this by the end of the month to keep its ${run}.` : '';
  const unmet = new Set(next.checks.filter(c => !c.met).map(c => c.key));
  if (unmet.has('road')) return { advice: `To grow, add a road alongside.${keepRun}`, coversNote: true };
  const parts: string[] = [], actions: string[] = [];
  if (unmet.has('occupied')) parts.push('No one has moved in yet.');
  // Growing adds residents, so the street needs work for them as well as for today's.
  const jobs = unmet.has('jobs') || !next.jobsForGrowth;
  if (unmet.has('jobs')) actions.push(`add workplaces on these roads${street.split ? ' (or connect them to the rest of town)' : ''}`);
  else if (!next.jobsForGrowth) actions.push(`add workplaces on these roads for ${next.capacity - p.capacity} more residents`);
  if (unmet.has('shop')) actions.push(street.shopsNearby ? 'check the nearby store for road access and workers' : `build a Shop within ${reach(BT.SHOP)} tiles`);
  if (unmet.has('park')) actions.push(`add a Park within ${reach(BT.PARK)} tiles`);
  const stations = (['police', 'fire'] as const).filter(k => unmet.has(k))
    .map(k => k === 'police' ? 'a Police Station' : 'a Fire Station');
  if (stations.length) actions.push(`build ${list(stations)} nearby`);
  const happiness = next.checks.find(isHappiness);
  if (happiness && !happiness.met) actions.push(`raise happiness by ${pointsShort(happiness)}${happinessLever(street, unmet.has('park'))}`);
  if (actions.length) {
    parts.push(`To grow, ${list(actions)}.`);
    if (jobs && street.jobsShort > 0) parts.push(`These roads are ${count(street.jobsShort, 'job')} short.`);
    if (unmet.has('shop') && street.shopsNearby) parts.push('Office Towers don\u2019t count, and a new Shop counts once it has workers.');
  } else if (!unmet.size) {
    const left = next.months - p.goodMonths;
    parts.push(left > 1 ? `Can grow in ${left} months if nothing changes.`
      : left === 1 ? `Can grow at the end of this month. ${FEW}.`
      : `Ready to grow. ${FEW}, and only where their roads have jobs for the newcomers.`);
  }
  if (unmet.size && run) parts.push(keepRun.trim());
  return { advice: parts.join(' '), coversNote: jobs };
}

// Each month that ends without the House's own conditions, or without a road or on fire, counts.
function keepText(p: HouseProgress, burning: boolean, street: Street) {
  const none = { keep: '', warning: '', urgent: false };
  if (!p.keep) return none;
  const failing = p.keep.checks.filter(c => !c.met);
  const left = p.keep.months - p.badMonths, lower = levelName((p.level - 1) as HouseLevel);
  // A fire can't outlast a year of bad months on its own. It only extends a count already running.
  if (failing.length && failing.every(c => c.key === 'notBurning')) {
    if (!p.badMonths) return none;
    const outcome = left <= 1 ? `it drops to ${lower}` : `it moves a month closer to dropping to ${lower}`;
    return { ...none, warning: `If it is still burning at the end of the month, ${outcome}.`, urgent: left <= SOON };
  }
  if (failing.length) {
    const reasons = failing.map(c => isHappiness(c) ? `happiness is below ${c.minimum}`
      : c.key === 'shop' ? 'no working shop is nearby' : c.key === 'road' ? 'it has no road' : 'it is on fire');
    // Below the top level, the growth advice already leads with a missing road and its own happiness lever.
    const growing = !!p.next && !burning;
    const fixes = failing.flatMap(c => isHappiness(c) ? [`raise happiness by ${pointsShort(c)}${growing ? '' : happinessLever(street, false)}`]
      : c.key === 'shop' ? [`build a Shop within ${reach(BT.SHOP)} tiles`] : c.key === 'road' && !growing ? ['add a road alongside'] : []);
    const when = left <= 1 ? 'at the end of this month' : `in ${left} months`;
    const fix = fixes.length ? ` To keep this level, ${list(fixes)}.` : '';
    return { keep: '', warning: `Drops to ${lower} ${when}: ${list(reasons)}.${fix}`, urgent: left <= SOON };
  }
  if (p.badMonths > 0) {
    return { ...none, keep: 'Recovering: if this holds to the end of the month, its count toward dropping a level starts over.' };
  }
  if (p.next) return none;
  const conditions = p.keep.checks.flatMap(c => isHappiness(c) ? [`happiness stays at ${c.minimum} or more`]
    : c.key === 'shop' ? ['a working shop is nearby'] : []);
  return { ...none, keep: `It keeps this level while ${list(conditions)}.` };
}

export function houseView(p: HouseProgress, b: { readonly fire: number }, street: Street, mode: Mode = 'budget'): HouseView {
  const burning = b.fire > 0, next = p.next;
  const steps = LEVELS.map(level => ({ level, name: levelName(level), current: level === p.level }));
  const growth = next ? growthAdvice(p, next, burning, street) : { advice: '', coversNote: false };
  const months = next ? Math.min(p.goodMonths, next.months) : 0;
  return {
    level: `${levelName(p.level)}, level ${p.level} of ${TOP}`,
    steps,
    heading: next ? `Next: ${levelName(next.level)}` : 'Top level',
    detail: next ? `Room for ${next.capacity} residents` + (mode === 'budget' ? ` at ${taxText(next.taxPerResident)} each` : '') : '',
    months: next ? `${months} of ${next.months} months` : '',
    progress: next ? months / next.months : null,
    checks: next && !burning ? next.checks.filter(shown).map(c => checkView(c, street.temporaryDip)) : [],
    ...growth,
    ...keepText(p, burning, street),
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
  park: 'a Park nearby', police: 'police cover', fire: 'fire cover',
};

export function houseHelp(taxRate: TaxRate = 'normal'): string {
  const [first, second, third] = LEVELS.map(rulesAt);
  const grow = first.next!, top = second.next!, keep2 = second.keep!, keep3 = third.keep!;
  const minimum = (checks: readonly HouseCheck[]) => checks.find(isHappiness)!.minimum;
  const needs = (checks: readonly HouseCheck[], except = new Set<string>()) =>
    checks.flatMap(c => NEEDS[c.key] && !except.has(c.key) ? [NEEDS[c.key]!] : []);
  const before = new Set<string>(grow.checks.map(c => c.key));
  const keepsShop = keep3.checks.some(c => c.key === 'shop');
  const access = ['road', 'notBurning'].every(key => keep2.checks.some(c => c.key === key));
  const [one, two, three] = LEVELS.map(level => levelName(level));
  const rate = (level: HouseLevel) => taxText(scaleTax(HOUSE_LEVELS[level].taxPerResident, taxRate));
  return `A House starts as a ${one} for ${HOUSE_LEVELS[1].capacity} residents and grows on its own into a ` +
    `${two} for ${grow.capacity}, then ${three} for ${top.capacity}. Residents pay ${rate(1)} a month each in taxes, ` +
    `${rate(2)} in a ${two} and ${rate(3)} in ${three}. ` +
    `It needs ${grow.months} months in a row with happiness of ${minimum(grow.checks)} or more, ` +
    `${list(needs(grow.checks))}. ${three} take ${top.months} more months with happiness of ` +
    `${minimum(top.checks)} or more and also ${list(needs(top.checks, before))}. ` +
    `${FEW}, and only where their roads have jobs for the newcomers. ` +
    `A ${two} drops a level after ${keep2.months} months in a row with happiness below ${minimum(keep2.checks)}, ` +
    `and ${three} after ${keep3.months} months below ${minimum(keep3.checks)}${keepsShop ? ' or without a working shop' : ''}.` +
    `${access ? ' Months without a road or on fire count too.' : ''} Select a House to see what it needs.`;
}
