import { BUILDINGS } from '../core/catalog.ts';
import { seekersShare, staffTarget, TAX_RATES, type MarketBuilding, type NetworkFigures } from '../core/economy.ts';
import { BASE_HAPPINESS, POINTS } from '../core/effects.ts';
import { matchMood } from '../core/matches.ts';
import type { Building, Town } from '../core/town.ts';
import { fmtInt, fmtMoney } from '../core/util.js';

export function taxText(amount: number) {
  return Number.isInteger(amount) ? fmtMoney(amount) : '$' + amount.toLocaleString('en-US', { minimumFractionDigits: 2 });
}

function count(n: number, word: string) {
  return `${fmtInt(n)} ${word}${Math.round(n) === 1 ? '' : 's'}`;
}

export function networkText(net: NetworkFigures) {
  return `${count(net.labor, 'job seeker')} \u00b7 ${count(net.jobs, 'job')}` + (net.outside ? ` \u00b7 ${count(net.outside, 'coach seat')}` : '');
}

// Job seekers on these roads beyond the jobs there and out of town, once there are any jobs at all.
export function jobShortfall(net: NetworkFigures) {
  const missing = Math.round(net.labor) - net.jobs - net.outside;
  return net.jobs && missing > 0 ? missing : 0;
}

export function localNote(b: MarketBuilding, net: NetworkFigures | null, split: boolean) {
  const def = BUILDINGS[b.type];
  if (!def.needsRoad) return '';
  if (!net) return def.kind === 'res'
    ? 'Add a road alongside so people can move in.'
    : 'Add a road alongside so these jobs count.';

  const connect = split ? ' or connect them to the rest of town.' : '.';
  const seekers = Math.round(net.labor);
  if (def.jobs) {
    const target = staffTarget(b, net.fill);
    if (target < def.jobs) {
      const why = !seekers ? 'No local job seekers.' : 'Short of workers.';
      const cover = def.kind !== 'service' ? '' : !b.occ ? ' No cover yet.' : ' Cover is limited.';
      return `${why}${cover} Add homes on these roads${connect}`;
    }
    if (b.occ < target) return 'Hiring.' + (def.kind === 'service' ? ' Cover grows as workers arrive.' : '');
  } else if (def.kind === 'res' && net.jobless >= 0.1 && seekersShare(b.type)) {
    const missing = jobShortfall(net);
    const shortfall = missing ? `Short by ${count(missing, 'job')}. ` : '';
    return `${shortfall}Add workplaces on these roads${connect}`;
  }
  return '';
}

const FACTORS = [
  ['park', 'Park nearby'], ['shop', 'Shops nearby'], ['civic', 'Civic pride'], ['nature', 'Nice views'],
  ['police', 'Police cover'], ['fire', 'Fire cover'], ['poll', 'Pollution exposure'], ['crime', 'Crime'], ['traffic', 'Traffic'],
] as const;
type Factors = Record<(typeof FACTORS)[number][0], number>;

// Use the difference from the ordinary reading, not the uncapped park
// penalty. The simulation protects the riot threshold and House progress.
export function visitChange(town: Town, home: Building) {
  return town.squirrels ? town.sim.happiness(home) - home.happy : 0;
}

export function civicEffects(town: Town, home?: Building) {
  const effects: { label: string; tone: string; sign: string; magnitude: string }[] = [];
  function add(label: string, points: number) {
    if (!points) return;
    const magnitude = Math.round(Math.abs(points) * 10) / 10;
    effects.push({ label, tone: points < 0 ? 'bad' : 'good', sign: points < 0 ? '\u2212' : '+',
      magnitude: magnitude ? String(magnitude) : '<0.1' });
  }
  const { sim } = town, rate = TAX_RATES[town.taxRate];
  if (town.mode === 'budget') add(`${rate.label} taxes`, rate.happiness);
  add('Match result', matchMood(town));
  if (town.squirrels) add('Squirrels (temporary)', home ? visitChange(town, home)
    : (sim.stats.happy ?? 0) - (sim.usualHappy ?? 0));
  return effects;
}

export function happinessChips(b: MarketBuilding, factors: Factors, net: NetworkFigures | null) {
  const chips: { label: string; points: number }[] = [];
  for (const [key, label] of FACTORS) chips.push({ label, points: POINTS[key] * factors[key] });
  // No network also means maximum joblessness. Show both penalties as one problem to fix.
  // Neither joblessness matters to retired people.
  const jobless = seekersShare(b.type) ? POINTS.jobless : 0;
  if (net) chips.push({ label: 'Unemployment', points: jobless * net.jobless });
  else chips.push({ label: 'No road', points: POINTS.noRoad + jobless });
  if (b.fire > 0) chips.push({ label: 'On fire', points: POINTS.onFire });
  const result = [['base', `Starts at ${BASE_HAPPINESS}`]];
  chips.sort((a, b) => Number(a.points < 0) - Number(b.points < 0) || Math.abs(b.points) - Math.abs(a.points));
  for (const { label, points } of chips) {
    const magnitude = Math.round(Math.abs(points));
    if (magnitude) result.push([points > 0 ? 'good' : 'bad', `${points > 0 ? '+' : '\u2212'} ${magnitude} ${label}`]);
  }
  return result;
}
