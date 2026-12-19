import assert from 'node:assert/strict';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import type { Demand } from '../../src/core/economy.ts';
import { mulberry32 } from '../../src/core/util.js';
import { findSite, Ledger } from '../../tests/fast/lib/towns.ts';
import type { Option } from './choices.ts';
import { checkpoint, city, month, newsSince, place, type Month, type NewsTrace, type Receipt } from './replay.ts';
import { board, exposedHomes, siteMenu, type Action, type Opening } from './siting.ts';

export const POLICIES = {
  newcomer: { name: 'Demand follower', rule: 'Treat the strongest bar as advice. If no suitable factory site exists, look for office jobs instead.' },
  expansion: { name: 'Expansionist', rule: `Build a ${BUILDINGS[BT.TOWER].name} while homes are in demand and offices otherwise. Save for the next project.` },
  economist: { name: 'Economist', rule: 'Alternate apartments and offices based on demand. Hold back the price of a Town Hall.' },
  planner: { name: 'Urban planner', rule: 'Prefer housing with parks. Between growth projects, address crime or low happiness.' },
  casual: { name: 'Casual builder', rule: 'Every third month, pick a different affordable project using a seeded draw.' },
  optimizer: { name: 'Cash optimizer', rule: 'See the actual next 12 months and choose the most cash, including waiting. This is not a human forecast.' },
};
export type Policy = keyof typeof POLICIES;
export const CHECKS = [1, 4, 10, 19];
export const PLAYER_MONTHS = 24;
export const FORECAST = 12;
export const LIMITS = [6, 24];

type Reason = 'built' | 'short' | 'reserve' | 'pause' | 'hold' | 'full' | 'unsuitable';
interface Turn {
  when: number;
  reason: Reason;
  intended: string;
  target: string;
  lot: number | null;
  price: number;
  exposed: number;
  actions: Receipt[];
  funds: number;
  result: Month;
  // Missing in older recordings and on turns when no menu was considered.
  menu?: { offered: number; affordable: number };
  check?: Option[];
}
export interface Pathway {
  policy: Policy;
  limit: number;
  seed: number;
  openingType: Opening;
  opening: Receipt[];
  news?: NewsTrace;
  initial: Month;
  initialCash: number;
  turns: Turn[];
}

export type FixedRun = Omit<Pathway, 'turns'> & {
  turns: Pick<Turn, 'when' | 'actions' | 'funds' | 'result' | 'target' | 'reason'>[];
};

// The original records didn't measure pollution. Recover it from the recorded commands,
// checking every month, rather than inferring exposure from a low happiness score.
export function fixedSummary(run: FixedRun, spatial: Pathway, fires: boolean) {
  assert.deepEqual([run.seed, run.policy, run.limit, run.opening, run.turns.length],
    [spatial.seed, spatial.policy, spatial.limit, spatial.opening, spatial.turns.length]);
  const town = city(run.seed, 'budget', fires, 'large');
  const ledger = new Ledger(town);
  place(town, ledger, run.opening);
  assert.deepEqual(month(town, ledger), spatial.initial);
  assert.equal(town.funds, spatial.initialCash);
  const plots: { when: number; target: string }[] = [];
  let peak = 0;
  for (const turn of run.turns) {
    assert.ok(!('lot' in turn), 'A fixed-order control must come from the original builder run');
    place(town, ledger, turn.actions);
    if (turn.reason === 'built') plots.push({ when: turn.when, target: turn.target });
    peak = Math.max(peak, exposedHomes(town));
    assert.deepEqual(month(town, ledger), turn.result, `Control differs in month ${turn.when}`);
    assert.equal(town.funds, turn.funds);
  }
  return { seed: run.seed, limit: run.limit, policy: run.policy, peak, plots, happiness: run.turns.at(-1)!.result.happiness };
}

function choose(policy: Policy, menu: Action[], forecast: Option[], current: Month,
  demand: Demand, funds: number, previous: string, draw: () => number) {
  const wanted = () => {
    const housing = demand.r > 0;
    switch (policy) {
      case 'newcomer':
        if (demand.r >= Math.max(demand.c, demand.i)) return 'apartments';
        return demand.i > demand.c ? 'factory' : 'office';
      case 'expansion': return housing ? 'tower' : 'office';
      case 'economist': return housing ? 'apartments' : 'office';
      case 'planner':
        if (previous !== 'parks' && previous !== 'police') {
          if (current.crime > 20) return 'police';
          if (current.happiness < 60) return 'parks';
        }
        return housing ? 'court' : 'office';
      case 'casual': {
        const affordable = menu.filter(p => p.id !== 'wait' && p.cost <= funds);
        if (!affordable.length) return menu.filter(p => p.id !== 'wait').sort((a, b) => a.cost - b.cost)[0]?.id ?? 'wait';
        const variety = affordable.filter(p => p.id !== previous);
        const pool = variety.length ? variety : affordable;
        return pool[Math.floor(draw() * pool.length)].id;
      }
      case 'optimizer': return forecast.reduce((a, b) => b.cash > a.cash ? b : a).id;
    }
  };
  const intended = wanted();
  const find = (id: string) => menu.find(p => p.id === id);
  let target = find(intended);
  if (!target && intended === 'factory') target = find('office');
  if (!target && intended === 'court') target = find('apartments');
  if (!target && (intended === 'parks' || intended === 'police')) target = find(demand.r > 0 ? 'court' : 'office');
  if (!target) target = find('parks') ?? find('police');
  if (!target) return { intended, target: find('wait')!, reason: 'unsuitable' as const };
  const reason: Reason = menu.length === 1 ? 'unsuitable'
    : target.cost > funds || !menu.some(p => p.id !== 'wait' && p.cost <= funds) ? 'short'
    : target.id === 'wait' ? 'hold'
    : policy === 'economist' && funds - target.cost < BUILDINGS[BT.TOWNHALL].cost ? 'reserve' : 'built';
  return { target, reason, intended };
}

// Reuse forecasts only for identical action histories on this seed. Every forecast starts at
// the real decision date and takes just one action, not the builder's subsequent moves.
export function pathways(seed: number, fires: boolean, policies = Object.keys(POLICIES) as Policy[],
  duration = PLAYER_MONTHS, openingType: Opening = 'stress') {
  assert.ok(Number.isInteger(duration) && duration > 0 && duration <= PLAYER_MONTHS);
  const { x, y } = findSite(city(seed, 'budget', fires, 'large'), 26, 26);
  const { opening, lots } = board(x, y, Math.max(...LIMITS), openingType);
  const cache = new Map<string, Option[]>();
  function begin() {
    const town = city(seed, 'budget', fires, 'large');
    const ledger = new Ledger(town);
    const paid = place(town, ledger, opening);
    const initial = month(town, ledger);
    return { town, ledger, paid, initial };
  }
  function project(menu: Action[], turns: Turn[], live: ReturnType<typeof begin>) {
    // Equal building names no longer mean equal openings or equal proposed locations.
    const key = JSON.stringify([turns.map(t => t.actions), menu.map(p => [p.id, p.actions])]);
    const saved = cache.get(key);
    if (saved) return saved;
    const results = menu.filter(p => p.id === 'wait' || p.cost <= live.town.funds).map(p => {
      const { town, ledger } = begin();
      for (const turn of turns) {
        place(town, ledger, turn.actions);
        month(town, ledger);
      }
      assert.equal(town.funds, live.town.funds);
      assert.deepEqual(checkpoint(town), checkpoint(live.town));
      place(town, ledger, p.actions);
      assert.equal(town.funds, live.town.funds - p.cost);
      assert.equal(exposedHomes(town), 0, `Unsafe forecast: ${p.name}`);
      let end = month(town, ledger);
      for (let i = 1; i < FORECAST; i++) end = month(town, ledger);
      return { id: p.id, residents: end.residents, workers: end.workers, happiness: end.happiness,
        cash: town.funds, affordable: true };
    });
    cache.set(key, results);
    return results;
  }

  const paths: Pathway[] = [];
  for (const policy of policies) {
    for (const limit of LIMITS) {
      const live = begin();
      const { town, ledger, paid, initial } = live;
      const initialCash = town.funds;
      const draw = mulberry32(seed ^ 0x5e9b);
      const turns: Turn[] = [];
      const used = new Set<number>();
      const district = lots.slice(0, limit);
      let previous = '';
      for (let when = 1; when <= duration; when++) {
        let reason: Reason;
        let intended = 'wait', target = 'wait', price = 0;
        let lot: number | null = null;
        let actions: Receipt[] = [];
        let check: Option[] | undefined;
        let options: Turn['menu'];
        if (used.size >= limit) reason = 'full';
        else if (policy === 'casual' && (when - 1) % 3 !== 0) reason = 'pause';
        else {
          const menu = siteMenu(town, district, used, policy === 'economist' ? BUILDINGS[BT.TOWNHALL].cost : 0);
          options = { offered: menu.length - 1, affordable: menu.filter(p => p.id !== 'wait' && p.cost <= town.funds).length };
          const sample = CHECKS.includes(when);
          const forecast = sample || policy === 'optimizer' ? project(menu, turns, live) : [];
          if (sample) check = forecast;
          const pick = choose(policy, menu, forecast, turns.at(-1)?.result ?? initial,
            town.sim.figures.demand, town.funds, previous, draw);
          reason = pick.reason;
          intended = pick.intended;
          target = pick.target.id;
          lot = pick.target.lot;
          price = pick.target.cost;
          if (reason === 'built') {
            assert.ok(lot !== null && lot < limit && !used.has(lot), 'Invalid plot reservation');
            const before = town.funds;
            actions = place(town, ledger, pick.target.actions);
            assert.equal(before - town.funds, price);
            previous = target;
            used.add(lot);
          }
        }
        const exposed = exposedHomes(town);
        assert.equal(exposed, 0, `Factory reached housing: ${policy} seed ${seed}, month ${when}`);
        const result = month(town, ledger);
        turns.push({ when, reason, intended, target, lot, price, exposed, actions, result, funds: town.funds, menu: options, check });
      }
      paths.push({ seed, policy, limit, openingType, opening: paid, initial, initialCash, turns, news: newsSince(ledger) });
    }
  }
  return paths;
}
