import type { Decision } from './replay.ts';

export const AXES = ['residents', 'workers', 'happiness', 'cash'] as const;
export type Axis = typeof AXES[number];
export type Differences = Record<Axis, number>;
export type Screen = 'budget' | 'unrestricted' | 'sandbox';
export interface Option extends Differences {
  id: string;
  affordable: boolean;
  lock?: string;
}

export function availableIn(option: Option, mode: Screen) {
  return mode === 'sandbox' || (!option.lock && (mode === 'unrestricted' || option.affordable));
}

export function outcomes(d: Decision, months: number) {
  return d.paths.map(p => {
    if (!Number.isInteger(months) || months < 1 || months > p.months.length) throw new Error('Invalid horizon');
    // On an unaffordable path this is a projection, not a balance the Budget player can attain.
    let cash = d.funds - p.cost;
    for (let m = 0; m < months; m++) cash += p.months[m].net;
    return { id: p.id, name: p.name, affordable: p.affordable, lock: p.lock, cost: p.cost, cash, ...p.months[months - 1] };
  });
}

// Judge each decision BEFORE aggregating seeds. Averages could invent a tradeoff that occurred
// on no individual map. "Unrestricted" removes only the affordability gate, not the price.
export function assess(options: Option[], mode: Screen, minimum: Differences) {
  const axes = AXES.filter(a => mode !== 'sandbox' || a !== 'cash');
  if (axes.some(a => !Number.isFinite(minimum[a]) || minimum[a] <= 0)) throw new Error('Invalid minimum difference');
  const wait = options.find(o => o.id === 'wait');
  if (!wait) throw new Error('Missing no-build comparison');
  const edges = (a: Option, b: Option) => axes.filter(k => a[k] - b[k] >= minimum[k]);
  const available = options.filter(o => o !== wait && availableIn(o, mode));
  const useful = available.filter(o => edges(o, wait).length > 0);
  const dominates = (a: Option, b: Option) => axes.every(k => a[k] >= b[k]) && axes.some(k => a[k] > b[k]);
  const frontier = useful.filter(b => !useful.some(a => dominates(a, b)));
  const pairs = [];
  for (const [i, a] of frontier.entries()) {
    for (const b of frontier.slice(i + 1)) {
      const left = edges(a, b), right = edges(b, a);
      if (left.length && right.length) pairs.push({ a: a.id, b: b.id, left, right });
    }
  }
  return {
    available: available.map(o => o.id), useful: useful.map(o => o.id),
    frontier: frontier.map(o => o.id), pairs, meaningful: pairs.length > 0,
  };
}

export function score(decisions: Decision[], months: number, minimum: Differences) {
  if (!decisions.length) throw new Error('No decision opportunities');
  const counts = { months, opportunities: decisions.length, budget: 0, unrestricted: 0, sandbox: 0, lost: 0, gained: 0 };
  for (const d of decisions) {
    const options = outcomes(d, months);
    const b = assess(options, 'budget', minimum).meaningful;
    const u = assess(options, 'unrestricted', minimum).meaningful;
    counts.budget += Number(b);
    counts.unrestricted += Number(u);
    counts.sandbox += Number(assess(options, 'sandbox', minimum).meaningful);
    counts.lost += Number(!b && u);
    counts.gained += Number(b && !u);
  }
  return counts;
}
