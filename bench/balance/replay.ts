import assert from 'node:assert/strict';
import { Town, type Building, type Drag, type Mode } from '../../src/core/town.ts';
import { BUILDINGS, buildingLock } from '../../src/core/catalog.ts';
import { SIM_STEP, TICKS_PER_MONTH, TOOL_BY_ID } from '../../src/core/config.js';
import type { ClosingMonth } from '../../src/core/scheduler.ts';
import type { NewsItem } from '../../src/core/news.ts';
import { SAVE_VERSION } from '../../src/core/saves.ts';
import { assertRules, findSite, Ledger, START_YEAR } from '../../tests/fast/lib/towns.ts';
import { block, type District, type Project, type Site } from './sites.ts';

export { block, AGES, DISTRICTS, type District, type Project } from './sites.ts';
export const SECONDS_PER_MONTH = SIM_STEP * TICKS_PER_MONTH;
const FRAME = 1 / 64;
const SPEED = 4;
export const CLOCK = { year: START_YEAR, frameSeconds: FRAME, speed: SPEED, ticksPerMonth: TICKS_PER_MONTH };
// The openings keep the layouts they had when a new town could just afford the largest of them, and
// the city still has to pay for every expansion by its 48th month.
export const OPENING_FUNDS = 43_000, CITY_FUNDS = 80_000;

export interface Receipt extends Drag { cost: number; afterMonth?: number }

export function projectLock(town: Town, project: Project) {
  for (const action of project.actions) {
    const lock = buildingLock(TOOL_BY_ID[action.tool].building, town);
    if (lock) return lock;
  }
  return '';
}

// Count emitted facts, not retained headlines. Milestones can follow the month event,
// and a fire in the same frame can already be dated in the next month.
export function newsSince(ledger: Ledger, eventIndex = 0) {
  const { next, readThrough, items } = ledger.town.news;
  const records: NewsItem[] = [];
  for (let i = eventIndex; i < ledger.events.length; i++) {
    const event = ledger.events[i];
    if (event.type === 'news') records.push({ ...event.item });
  }
  for (const [i, item] of records.entries()) {
    assert.equal(item.id, next - records.length + i, 'Missing or repeated news in this replay');
  }
  return { records, next, readThrough, retained: items.length };
}
export type NewsTrace = ReturnType<typeof newsSince>;

// Packages here are non-overlapping straight drags on flat land. Town.plan still quotes a
// project when the treasury is short, so a builder can save without placing half a package.
export function quote(town: Town, actions: Drag[]) {
  return actions.reduce((total, d) => {
    const p = town.plan(d);
    assert.ok(p && p.count === (Math.abs(d.ex - d.sx) + 1) * (Math.abs(d.ey - d.sy) + 1) && !p.blocked?.length,
      `Invalid package: ${d.tool} at ${d.sx},${d.sy}`);
    return total + p.cost;
  }, 0);
}

export function place(town: Town, ledger: Ledger, actions: Drag[]): Receipt[] {
  return actions.map(d => {
    const p = town.plan(d);
    const expected = (Math.abs(d.ex - d.sx) + 1) * (Math.abs(d.ey - d.sy) + 1);
    // A successful drag can omit obstructed tiles. Never score a partial project.
    if (!p || p.bad || p.count !== expected || p.blocked?.length) {
      throw new Error(`Cannot place full ${JSON.stringify(d)}: ${p?.reason || p?.label || 'invalid plan'}`);
    }
    const first = ledger.events.length;
    assert.ok(town.commit(d), `rejected ${d.tool}`);
    const paid = ledger.events.slice(first).filter(e => e.type === 'commit');
    assert.deepEqual(paid, [{ type: 'commit', tool: d.tool, cost: p.cost }]);
    assertRules(town, ledger, d.tool);
    const afterMonth = Math.floor(town.sim.tick / TICKS_PER_MONTH);
    return afterMonth ? { ...d, cost: p.cost, afterMonth } : { ...d, cost: p.cost };
  });
}

function connected(town: Town) {
  assert.equal(town.sim.figures.networks.length, 1, 'separate job markets in test opening');
  for (const b of town.world.buildings.values()) {
    const def = BUILDINGS[b.type];
    if (def.needsRoad) assert.ok(b.road, `${def.name} has no street at ${b.x},${b.y}`);
  }
}

function settlement(town: Town, close: ClosingMonth, neighbors: number[], burned: number) {
  const { stats, tick } = town.sim;
  const { figures: f, net } = close;
  assert.equal(net, f.income - f.upkeep, `Bill at tick ${tick}`);
  const happy: unknown = stats.happy;
  assert.ok(typeof happy === 'number' && Number.isFinite(happy), `No home happiness at tick ${tick}`);
  const ratings = neighbors.map(id => town.world.buildings.get(id)?.happy as number | undefined);
  const nearby = ratings.length && ratings.every(h => h !== undefined) ? ratings.reduce((sum, h) => sum + h, 0) / ratings.length : null;
  return {
    tick, residents: f.pop, capacity: f.cap, workers: f.workers, jobs: f.jobs,
    unemployment: f.unemp * 100, happiness: happy, nearby, crime: stats.crime * 100,
    income: f.income, upkeep: f.upkeep, net, burned,
    sequence: close.number, reached: close.reached, closedMonth: close.month + 1, closedYear: close.year,
    labor: f.labor, commerceJobs: f.comJobs, industryJobs: f.indJobs, demand: f.demand, networks: f.networks,
  };
}

export type Month = ReturnType<typeof settlement>;

// F10 plans before payment and applies before emitting 'month'. Read only in the planning
// phase and publish only after seeing the corresponding ledger entry. The scheduler has no
// unsubscribe, so repeated short observations share a single passive hook per town.
const taps = new WeakMap<Town, Set<(close: ClosingMonth) => void>>();

export function observeCloses(town: Town, ledger: Ledger, neighbors: number[], record: (row: Month) => void) {
  assert.equal(ledger.town, town);
  let listeners = taps.get(town);
  if (!listeners) {
    const subscribers = new Set<(close: ClosingMonth) => void>();
    taps.set(town, subscribers);
    town.schedule.every(1, close => {
      for (const read of subscribers) read(close);
    });
    listeners = subscribers;
  }
  let pending: Month | undefined;
  const read = (close: ClosingMonth) => {
    assert.equal(pending, undefined, 'New month planned before the last payment');
    pending = settlement(town, close, neighbors, ledger.events.filter(event => event.type === 'burned').length);
  };
  listeners.add(read);
  const stop = town.on(e => {
    if (e.type !== 'month') return;
    const close = ledger.months.at(-1);
    assert.ok(pending && close && close.tick === pending.tick && close.net === e.net && e.net === pending.net);
    assert.equal(pending.sequence * TICKS_PER_MONTH, close.tick);
    assert.equal(e.month, pending.closedMonth % 12);
    assert.equal(e.year, pending.closedYear + Number(pending.closedMonth === 12));
    const row = pending;
    pending = undefined;
    record(row);
  });
  return () => { listeners.delete(read); stop(); };
}

export function month(town: Town, ledger: Ledger, neighbors: number[] = []) {
  connected(town);
  const index = ledger.months.length;
  const next = (Math.floor(town.sim.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH;
  const rows: Month[] = [];
  const stop = observeCloses(town, ledger, neighbors, row => rows.push(row));
  try {
    // A reopened town can be partway through a month, with a new ledger.
    const frames = Math.ceil(SECONDS_PER_MONTH / (FRAME * SPEED));
    for (let i = 0; i < frames && !rows.length; i++) town.update(FRAME, SPEED);
  } finally {
    stop();
  }
  assert.equal(rows.length, 1);
  assert.equal(ledger.months.length, index + 1);
  assert.equal(rows[0].tick, next);
  assertRules(town, ledger, `close at tick ${next}`);
  return rows[0];
}

// The save keeps fires, typed news, farm receipts and the tick that sets the schedule phase.
// It does not keep vehicles, traffic, trips or the edit stacks.
// Replay the inputs to branch. Only use the saved form to compare the resulting states.
export function checkpoint(town: Town) {
  const { funds, mode, ...saved } = town.toSave();
  assert.equal(saved.v, SAVE_VERSION);
  // This assertion compares Budget with Sandbox. Set aside the treasury's
  // history too, not the other readings. The closing bills are compared separately.
  for (const m of saved.cityHistory?.months ?? []) m.funds = m.income = m.upkeep = m.net = null;
  return { saved, cars: town.cars.list.length, figures: town.sim.figures };
}

export interface Path extends Project {
  actions: Receipt[];
  cost: number;
  affordable: boolean;
  lock?: string;
  news?: Partial<Record<Mode, NewsTrace>>;
  months: Month[];
}
export interface Decision {
  district: District;
  site: Site;
  seed: number;
  age: number;
  opening: Receipt[];
  openingNews?: NewsTrace;
  neighbors: number[];
  history: Month[];
  funds: number;
  paths: Path[];
}

export function city(seed: number, mode: Mode, fires: boolean, size: 'small' | 'large' = 'small', funds = OPENING_FUNDS) {
  const town = new Town({ settings: { fires, dayNight: true } });
  town.newCity({ name: 'Balance', size, style: 'river', relief: 'flat', mode, seed, year: START_YEAR });
  if (mode === 'budget') town.funds = funds;
  return town;
}

function start(seed: number, mode: Mode, fires: boolean, layout: ReturnType<typeof block>, age: number, site: Site) {
  const funds = layout.phases.length ? CITY_FUNDS : OPENING_FUNDS;
  const town = city(seed, mode, fires, site === 'original' ? 'small' : 'large', funds);
  const ledger = new Ledger(town);
  const purchases = place(town, ledger, layout.opening);
  const neighbors = [...new Set(layout.frontage.map(({ x, y }) => town.world.buildingAt(x, y))
    .filter((b): b is Building => b != null && BUILDINGS[b.type].kind === 'res').map(b => b.id))];
  assert.ok(neighbors.length, 'expected homes facing the empty block');
  // Sandbox mirrors the actual Budget build dates, not an unlimited-money head start.
  let cash = funds - purchases.reduce((sum, r) => sum + r.cost, 0);
  let phase = 0;
  const history: Month[] = [];
  for (let i = 0; i < age; i++) {
    const phaseActions = layout.phases[phase];
    if (phaseActions && cash >= quote(town, phaseActions)) {
      const receipts = place(town, ledger, phaseActions);
      purchases.push(...receipts);
      cash -= receipts.reduce((sum, r) => sum + r.cost, 0);
      phase++;
    }
    const row = month(town, ledger, neighbors);
    history.push(row);
    cash += row.net;
    if (mode === 'budget') assert.equal(cash, town.funds);
  }
  assert.equal(phase, layout.phases.length, `City has not funded all its expansions after ${age} months on seed ${seed}`);
  return { town, ledger, checkpoint: { purchases, history, neighbors, ...checkpoint(town) } };
}

export function decision(seed: number, district: District, age: number, months: number, fires: boolean,
  site: Site = 'original', shared?: Decision): Decision {
  assert.ok(Number.isInteger(age) && age > 0 && Number.isInteger(months) && months > 0);
  const { x, y } = site === 'original' ? findSite(city(seed, 'budget', fires), 16, 9)
    : findSite(city(seed, 'budget', fires, 'large'), 26, 26);
  const layout = block(district, x, y, site);
  const base = start(seed, 'budget', fires, layout, age, site);
  const funds = base.town.funds;
  const openingNews = newsSince(base.ledger);
  const { purchases, history, neighbors } = base.checkpoint;
  if (site === 'narrow') {
    assert.equal(base.town.plan({ tool: 'tower', sx: x + 6, ex: x + 6, sy: y + 3, ey: y + 3 })?.count, 0);
  }
  if (shared) {
    assert.ok(site === 'edge' && shared.site === 'streets');
    assert.deepEqual([seed, district, age, funds, purchases, history],
      [shared.seed, shared.district, shared.age, shared.funds, shared.opening, shared.history]);
  }

  function play(project: Project, mode: Mode) {
    const run = mode === 'budget' && project.id === 'wait' ? base : start(seed, mode, fires, layout, age, site);
    const { town, ledger } = run;
    assert.deepEqual(run.checkpoint, base.checkpoint, `opening diverged at ${project.id}, seed ${seed}`);
    if (mode === 'budget') assert.equal(town.funds, funds);
    const eventIndex = ledger.events.length;
    const actions = place(town, ledger, project.actions);
    const cost = actions.reduce((sum, d) => sum + d.cost, 0);
    let expected = funds - cost;
    const trajectory = Array.from({ length: months }, () => {
      const row = month(town, ledger, neighbors);
      expected += row.net;
      assert.equal(town.funds, mode === 'budget' ? expected : 0);
      return row;
    });
    const path = { ...project, actions, cost, affordable: cost <= funds || cost === 0, months: trajectory };
    return { path, news: newsSince(ledger, eventIndex) };
  }

  const paths = layout.projects.map(project => {
    if (shared && project.id === 'wait') {
      const control = shared.paths.find(p => p.id === 'wait');
      assert.ok(control && control.months.length === months);
      return control;
    }
    // Quote the entire package in an independent Sandbox town before spending any Budget money.
    const lock = projectLock(base.town, project);
    const sandbox = play(project, 'sandbox');
    if (lock || !sandbox.path.affordable) {
      return { ...sandbox.path, lock: lock || undefined, news: { sandbox: sandbox.news } };
    }
    const budget = play(project, 'budget');
    // A debt story belongs only to Budget. Compare outcomes, not the two news logs.
    assert.deepEqual(budget.path, sandbox.path, `modes differed beyond price at ${project.id}, seed ${seed}`);
    return { ...budget.path, news: { budget: budget.news, sandbox: sandbox.news } };
  });
  return { seed, district, site, age, opening: purchases, openingNews, neighbors, history, funds, paths };
}
