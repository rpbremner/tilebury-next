/* The lab's results as short tables. Figures are medians, so that one odd map can't set them, except
   where a column says it's an average or asks for the worst game. */
import { BUILDINGS } from '../../src/core/catalog.ts';
import type { Game } from './game.ts';
import { STYLES } from './mayor.ts';
import { mean, measure, median, type Measures } from './measures.ts';
import type { Outcome, TaxTrial } from './trials.ts';

type Rows = Record<string, Record<string, unknown>>;

const share = (n: number) => Number.isFinite(n) ? `${Math.round(n * 100)}%` : '-';
const dollars = (n: number) => `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`;
const thousands = (n: number) => Number.isFinite(n) ? `${Math.round(n / 1000)}k` : '-';
const VILLAGE_ON = [1, 2, 3, 4]; // Village, Town, Large Town and City

function gameRow(all: readonly Measures[]) {
  const mid = (f: (m: Measures) => number | null | undefined) => median(all.map(f).filter((n): n is number => Number.isFinite(n)));
  const phases = (f: (m: Measures, k: number) => number | undefined, show: (n: number) => string) =>
    VILLAGE_ON.map(k => show(mid(m => f(m, k)))).join(' ');
  return {
    // A game that never got there counts as later than all the others, or failing would look fast.
    'Month of Village, Town, Large Town, City': [0, 1, 2, 3].map(k => {
      const at = median(all.map(m => m.reached[k] ?? Infinity)), got = all.filter(m => m.reached[k] !== null).length;
      return `${Number.isFinite(at) ? Math.round(at) : 'never'}${got < all.length ? ` (${got} of ${all.length})` : ''}`;
    }).join(' '),
    'Months short of money': phases((m, k) => m.phases[k]?.waiting, share),
    'Months only saving': phases((m, k) => m.phases[k]?.idle, share),
    // Few games run out of sites, so a median would hide it.
    'Months out of sites, average': VILLAGE_ON.map(k => share(mean(all.flatMap(m => m.phases[k]?.stuck ?? [])))).join(' '),
    'Last short of money': `month ${Math.round(mid(m => m.lastWait))}`,
    'Usual wait': mid(m => m.wait),
    'Longest wait, worst game': Math.max(...all.map(m => m.longest)),
    'Income kept': phases((m, k) => m.phases[k]?.margin, share),
    'Months of income in hand': phases((m, k) => m.phases[k]?.cushion, n => Number.isFinite(n) ? n.toFixed(1) : '-'),
    'Lowest funds, worst game': dollars(Math.min(...all.map(m => m.lowest))),
    'Losing months, worst game': Math.max(...all.map(m => m.red)),
    'Funds at years 5, 10, 15': [0, 1, 2].map(k => thousands(mid(m => m.funds[k]))).join(' '),
    'Spent': share(mid(m => m.spent)),
    'Residents': Math.round(mid(m => m.pop)),
    'Happiness': Math.round(mid(m => m.happy)),
  };
}

export function gameRows(games: readonly Game[], byStyle: boolean): Rows {
  if (!byStyle) return { all: gameRow(games.map(measure)) };
  const styles = [...new Set(games.map(g => g.options.style))];
  return Object.fromEntries(styles.map(s => [STYLES[s].name, gameRow(games.filter(g => g.options.style === s).map(measure))]));
}

const SIZES = [[0, 900], [900, 2500], [2500, 5000], [5000, Infinity]] as const;

// Net is what one of these adds to the monthly bill, and payback how long that takes to return its
// price with the streets it needed. Lift is happiness added for the people already there, in points
// times residents: 1,000 is ten more points for 100 people.
export function trialRows(all: readonly Outcome[]): Rows {
  const rows: Rows = {};
  for (const def of Object.values(BUILDINGS)) {
    const found = all.filter(o => o.key === def.key);
    if (!found.length) continue;
    const row: Record<string, unknown> = { Price: dollars(median(found.map(o => o.cost / o.count))), Trials: found.length };
    for (const [from, to] of SIZES) {
      const some = found.filter(o => o.residents >= from && o.residents < to);
      if (!some.length) continue;
      const net = median(some.map(o => o.net)), paid = median(some.map(o => (o.cost + o.streets) / o.count));
      const lift = median(some.map(o => o.mood * o.residents / o.count));
      row[to === Infinity ? `${from}+ residents` : `${from} to ${to}`] =
        `${dollars(net)} ${net > 0 ? `${Math.round(paid / net)} mo` : 'never'}, lift ${Math.round(lift / 10) * 10}`;
    }
    rows[def.name] = row;
  }
  return rows;
}

export function taxRows(all: readonly TaxTrial[]): Rows {
  const change = (rate: 'low' | 'high', f: (t: TaxTrial['normal']) => number) => share(median(all.map(t => f(t[rate]) / f(t.normal) - 1)));
  const mood = (rate: 'low' | 'high') => median(all.map(t => t[rate].mood - t.normal.mood)).toFixed(1);
  return Object.fromEntries((['low', 'high'] as const).map(rate => [rate, {
    'Net income': change(rate, t => t.net), 'Residents': change(rate, t => t.people), 'Happiness': mood(rate),
  }]));
}
