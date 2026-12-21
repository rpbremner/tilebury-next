import { assess, availableIn, AXES, outcomes, type Axis, type Differences, type Screen } from './choices.ts';
import { PROJECT_TYPES } from './sites.ts';
import type { Pathway } from './mayors.ts';
import type { Decision } from './replay.ts';

// These are provisional comparison margins, not inputs to the game or the builders.
export function margins(start: Pick<Differences, 'residents' | 'workers'> & { net: number }, base: Differences) {
  return {
    residents: Math.max(base.residents, 0.02 * start.residents),
    workers: Math.max(base.workers, 0.02 * start.workers),
    happiness: base.happiness,
    cash: Math.max(base.cash, start.net),
  };
}

export function roles(decisions: Decision[], months: number, mode: Screen, base: Differences) {
  const axes = AXES.filter(k => mode !== 'sandbox' || k !== 'cash');
  const types = PROJECT_TYPES.filter(def => def.group !== null || decisions.some(d => d.paths.some(p => p.id === def.key)));
  const table = types.map(def => ({
    key: def.key, name: def.name, tested: 0, available: 0, comparable: 0, useful: 0, competitive: 0,
    maps: new Set<number>(), example: '',
  }));
  for (const d of decisions) {
    const threshold = margins(d.history.at(-1)!, base);
    const rows = outcomes(d, months);
    const available = rows.filter(r => availableIn(r, mode));
    const wait = available.find(r => r.id === 'wait');
    if (!wait) throw new Error('Missing no-build comparison');
    // Comparing changing populations can manufacture a happiness win. Keep the same
    // home IDs on all paths. If even one is gone, do not grade this site's menu.
    const complete = available.every(r => Number.isFinite(r.nearby));
    type Row = typeof rows[number];
    const value = (r: Row, k: Axis) => k === 'happiness' ? r.nearby! : r[k];
    const beats = (a: Row, b: Row) => axes.some(k => value(a, k) - value(b, k) >= threshold[k]);
    for (const entry of table) {
      // Bundles can compete with a building but cannot establish either component's role.
      const ids = d.paths.filter(p => {
        const tools = p.actions.filter(a => a.tool !== 'road');
        return tools.length > 0 && tools.every(a => a.tool === entry.key);
      }).map(p => p.id);
      if (!ids.length) continue;
      entry.tested++;
      const candidates = available.filter(r => ids.includes(r.id));
      if (!candidates.length) continue;
      entry.available++;
      if (!complete) continue;
      entry.comparable++;
      const useful = candidates.filter(r => beats(r, wait));
      if (!useful.length) continue;
      entry.useful++;
      const survives = useful.some(r => !available.some(other =>
        other !== r && (mode === 'sandbox' || other.cost <= r.cost) &&
        axes.every(k => value(other, k) >= value(r, k)) && beats(other, r)));
      if (!survives) continue;
      entry.competitive++;
      entry.maps.add(d.seed);
      entry.example ||= `${d.site}:${d.district}:${d.age}:${d.seed}`;
    }
  }
  return table.map(({ maps, ...entry }) => ({ ...entry, maps: maps.size }));
}

// Retain the original exact dominance test for continuity. Count decisions, not pairs.
export function tradeoffs(decisions: Decision[], months: number, mode: Screen, base: Differences) {
  const result = { opportunities: decisions.length, any: 0, growth: 0, amenitiesOnly: 0, bothPriced: 0,
    withoutAmenities: 0, scaled: 0, doubled: 0 };
  const twice = { residents: 2 * base.residents, workers: 2 * base.workers, happiness: 2 * base.happiness, cash: 2 * base.cash };
  for (const d of decisions) {
    const rows = outcomes(d, months);
    const { pairs } = assess(rows, mode, base);
    const amenity = (id: string) => id === 'parks' || id === 'police';
    if (pairs.length) {
      result.any++;
      if (pairs.some(p => !amenity(p.a) && !amenity(p.b))) result.growth++;
      else result.amenitiesOnly++;
      const prices = new Map(rows.map(r => [r.id, r.cost]));
      if (mode === 'budget' && pairs.every(p => prices.get(p.a)! + prices.get(p.b)! <= d.funds)) result.bothPriced++;
    }
    result.withoutAmenities += Number(assess(rows.filter(r => !amenity(r.id)), mode, base).meaningful);
    result.scaled += Number(assess(rows, mode, margins(d.history.at(-1)!, base)).meaningful);
    result.doubled += Number(assess(rows, mode, twice).meaningful);
  }
  return result;
}

export function pacing(run: Pathway, secondsPerMonth: number) {
  const active = run.turns.filter(t => t.reason !== 'full');
  const short = active.filter(t => t.reason === 'short');
  const forced = short.every(t => t.menu !== undefined)
    ? short.filter(t => t.menu!.offered > 0 && t.menu!.affordable === 0).length : null;
  const lastTight = active.findLastIndex(t => t.funds <= t.result.income);
  const first = active[lastTight + 1];
  return {
    openingCost: run.opening.reduce((sum, r) => sum + r.cost, 0),
    preferredWaitSeconds: short.length * secondsPerMonth,
    forcedWaitSeconds: forced === null ? null : forced * secondsPerMonth,
    // A full district is not evidence that the player has more money than they can spend.
    cushionMonth: first?.when ?? null,
    cushionSeconds: first ? first.when * secondsPerMonth : null,
    activeMonths: active.length,
    projects: active.filter(t => t.reason === 'built').length,
    roadCost: active.reduce((sum, t) => sum + t.actions.filter(a => a.tool === 'road').reduce((s, a) => s + a.cost, 0), 0),
    peakExposedHomes: Math.max(0, ...run.turns.map(t => t.exposed)),
    noSuitableSiteMonths: active.filter(t => t.reason === 'unsuitable').length,
    fullMonths: run.turns.length - active.length,
    substitutions: active.filter(t => t.reason === 'built' && t.target !== t.intended).length,
  };
}
