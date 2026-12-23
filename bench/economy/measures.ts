/* What a recorded game says about the economy. Every measure comes from months that were played,
   grouped by the town's title, so a fast town and a slow one are compared at the same size. */
import type { Game, Month } from './game.ts';

export const PHASES = ['Hamlet', 'Village', 'Town', 'Large Town', 'City'] as const;

export interface Phase {
  readonly waiting: number;    // share of months that ended short of money for the next thing wanted
  readonly idle: number;       // share in which nothing at all was built for that reason
  readonly stuck: number;      // and share in which nothing was built for want of a site
  readonly margin: number;     // share of income left after upkeep
  readonly cushion: number;    // treasury in months of income, on a typical month
}

export interface Measures {
  readonly reached: readonly (number | null)[]; // month of each title after Hamlet
  readonly phases: readonly (Phase | null)[];
  readonly lowest: number;     // treasury at its lowest
  readonly red: number;        // months that lost money, after the first quarter
  readonly lastWait: number;   // last month in which the mayor had to save for something
  readonly wait: number;       // months in which nothing could be built, on a typical wait
  readonly longest: number;    // and in the longest one
  readonly funds: readonly number[]; // treasury at years 5, 10 and 15
  readonly spent: number;      // share of everything received that was spent
  readonly pop: number;
  readonly happy: number;
}

export const mean = (rows: readonly number[]) => rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : 0;
export function median(rows: readonly number[]): number {
  if (!rows.length) return NaN;
  const s = [...rows].sort((a, b) => a - b), k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}

// Lengths of the unbroken spells in which nothing could be built for lack of money. A slow mayor's
// months without a turn don't end one.
export function waits(rows: readonly Month[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const m of rows) {
    if (m.idle || (run && !m.turns)) run++;
    else if (run) { out.push(run); run = 0; }
  }
  if (run) out.push(run);
  return out;
}

function phase(rows: readonly Month[]): Phase | null {
  if (rows.length < 3) return null;
  const turns = rows.filter(m => m.turns);
  return {
    waiting: mean(turns.map(m => Number(m.waiting !== null))),
    idle: mean(turns.map(m => Number(m.idle))),
    stuck: mean(turns.map(m => Number(m.stuck))),
    margin: rows.reduce((a, m) => a + m.net, 0) / Math.max(1, rows.reduce((a, m) => a + m.income, 0)),
    cushion: median(rows.map(m => m.funds / Math.max(1, m.income))),
  };
}

export function measure(game: Game): Measures {
  const { months, start } = game, last = months.at(-1)!, spells = waits(months);
  return {
    reached: [1, 2, 3, 4].map(t => months.find(m => m.title >= t)?.month ?? null),
    phases: PHASES.map((_, t) => phase(months.filter(m => m.title === t))),
    lowest: Math.min(...months.map(m => m.funds - m.net)),
    red: months.filter(m => m.month > 3 && m.net < 0).length,
    lastWait: months.findLast(m => m.waiting !== null)?.month ?? 0,
    wait: median(spells) || 0,
    longest: Math.max(0, ...spells),
    funds: [60, 120, 180].map(k => months[k - 1]?.funds ?? NaN),
    spent: 1 - last.funds / (start + months.reduce((a, m) => a + Math.max(0, m.net), 0)),
    pop: last.pop,
    happy: mean(months.slice(-24).map(m => m.happy)),
  };
}
