import assert from 'node:assert/strict';
import { Town, type Building, type Drag, type Mode } from '../../src/core/town.ts';
import { BUILDINGS } from '../../src/core/catalog.ts';
import { SIM_STEP, START_FUNDS, TICKS_PER_MONTH } from '../../src/core/config.js';
import { SAVE_VERSION } from '../../src/core/saves.ts';
import { assertRules, findSite, Ledger, START_YEAR } from '../../tests/fast/lib/towns.ts';
import { block, type District, type Project, type Site } from './sites.ts';

export { block, AGES, DISTRICTS, type District, type Project } from './sites.ts';
export const SECONDS_PER_MONTH = SIM_STEP * TICKS_PER_MONTH;
const FRAME = 1 / 64;
const SPEED = 4;
export const CLOCK = { year: START_YEAR, frameSeconds: FRAME, speed: SPEED, ticksPerMonth: TICKS_PER_MONTH };

export interface Receipt extends Drag { cost: number; afterMonth?: number }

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

function settlement(town: Town, net: number, neighbors: number[], burned: number) {
  const { figures: f, stats, tick } = town.sim;
  assert.equal(net, f.income - f.upkeep, `Bill at tick ${tick}`);
  const happy: unknown = stats.happy;
  assert.ok(typeof happy === 'number' && Number.isFinite(happy), `No home happiness at tick ${tick}`);
  const ratings = neighbors.map(id => town.world.buildings.get(id)?.happy as number | undefined);
  const nearby = ratings.length && ratings.every(h => h !== undefined) ? ratings.reduce((sum, h) => sum + h, 0) / ratings.length : null;
  return {
    tick, residents: f.pop, capacity: f.cap, workers: f.workers, jobs: f.jobs,
    unemployment: f.unemp * 100, happiness: happy, nearby, crime: stats.crime * 100,
    income: f.income, upkeep: f.upkeep, net, burned,
    // The event names the *next* month (zero-based). Store the paid month as 1 through 12.
    closedMonth: town.month || 12, closedYear: town.year - Number(town.month === 0),
    labor: f.labor, commerceJobs: f.comJobs, industryJobs: f.indJobs, demand: f.demand, networks: f.networks,
  };
}

export type Month = ReturnType<typeof settlement>;

// A fire in the rest of this frame or an edit made while paused may already change the
// forecast. Capture the frozen market and the observed payment together, inside the event.
export function observeCloses(town: Town, ledger: Ledger, neighbors: number[], record: (row: Month) => void) {
  assert.equal(ledger.town, town);
  return town.on(e => {
    if (e.type !== 'month') return;
    const close = ledger.months.at(-1);
    assert.ok(close && close.tick === town.sim.tick && close.net === e.net);
    record(settlement(town, e.net, neighbors, ledger.events.filter(event => event.type === 'burned').length));
  });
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

// A version 2 save keeps active fires but not cars, trips, traffic or the edit stacks.
// Replay the inputs to branch. Only use the saved form to compare the resulting states.
export function checkpoint(town: Town) {
  const { funds, mode, ...saved } = town.toSave();
  assert.equal(saved.v, SAVE_VERSION);
  return { saved, cars: town.cars.list.length, figures: town.sim.figures };
}

export interface Path extends Project {
  actions: Receipt[];
  cost: number;
  affordable: boolean;
  months: Month[];
}
export interface Decision {
  district: District;
  site: Site;
  seed: number;
  age: number;
  opening: Receipt[];
  neighbors: number[];
  history: Month[];
  funds: number;
  paths: Path[];
}

export function city(seed: number, mode: Mode, fires: boolean, size: 'small' | 'large' = 'small') {
  const town = new Town({ settings: { fires, dayNight: true } });
  town.newCity({ name: 'Balance', size, style: 'river', relief: 'flat', mode, seed, year: START_YEAR });
  return town;
}

function start(seed: number, mode: Mode, fires: boolean, layout: ReturnType<typeof block>, age: number, site: Site) {
  const town = city(seed, mode, fires, site === 'original' ? 'small' : 'large');
  const ledger = new Ledger(town);
  const purchases = place(town, ledger, layout.opening);
  const neighbors = [...new Set(layout.frontage.map(({ x, y }) => town.world.buildingAt(x, y))
    .filter((b): b is Building => b != null && BUILDINGS[b.type].kind === 'res').map(b => b.id))];
  assert.ok(neighbors.length, 'expected homes facing the empty block');
  // Sandbox mirrors the actual Budget build dates, not an unlimited-money head start.
  let cash = START_FUNDS - purchases.reduce((sum, r) => sum + r.cost, 0);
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
    const actions = place(town, ledger, project.actions);
    const cost = actions.reduce((sum, d) => sum + d.cost, 0);
    let expected = funds - cost;
    const trajectory = Array.from({ length: months }, () => {
      const row = month(town, ledger, neighbors);
      expected += row.net;
      assert.equal(town.funds, mode === 'budget' ? expected : 0);
      return row;
    });
    return { ...project, actions, cost, affordable: cost <= funds || cost === 0, months: trajectory };
  }

  const paths = layout.projects.map(project => {
    if (shared && project.id === 'wait') {
      const control = shared.paths.find(p => p.id === 'wait');
      assert.ok(control && control.months.length === months);
      return control;
    }
    // Quote the entire package in an independent Sandbox town before spending any Budget money.
    const sandbox = play(project, 'sandbox');
    if (!sandbox.affordable) return sandbox;
    const budget = play(project, 'budget');
    assert.deepEqual(budget, sandbox, `modes differed beyond price at ${project.id}, seed ${seed}`);
    return budget;
  });
  return { seed, district, site, age, opening: purchases, neighbors, history, funds, paths };
}
