// The town's economy by road network (src/core/economy.ts). Each tick keeps the figures it read,
// so a month close pays their income less upkeep; staff still leaving a workplace are counted
// where they are; an edit made while paused updates the figures at once without moving anything
// else; and the example of a town split into two job markets matches the sample committed for the
// interface (fixtures/two-networks.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { figuresNow, networkOf, staffTarget, type TownFigures } from '../../src/core/economy.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import type { Building, Town } from '../../src/core/town.ts';
import { assertRules, budgetTown, buildTown, run, twoNetworkTown, use } from './lib/towns.ts';

// Rerun with UPDATE_FIXTURES=1 to record the sample again after a deliberate change to the economy.
const FIXTURE = new URL('fixtures/two-networks.json', import.meta.url);

const now = (town: Town) => figuresNow(town.world.buildings, town.sim.compCount, town.sim.stats.roads, town.sim.stats.bridges);

// The market part of the figures: all but the workers and the bill.
function market(f: TownFigures) {
  const { workers, income, upkeep, networks, ...rest } = f;
  return { ...rest, networks: networks.map(({ workers, ...net }) => net) };
}

test('each tick keeps the figures it read, and a month close pays their income less upkeep', () => {
  const { town, ledger } = budgetTown();
  buildTown(town, ledger);
  const sim = town.sim, gaps: number[] = [];
  town.on((e) => { if (e.type === 'month') gaps.push(e.net - (sim.figures.income - sim.figures.upkeep)); });
  for (let i = 0; i < 3 * TICKS_PER_MONTH; i++) {
    // The town as it stands before a tick is the market that tick reads.
    const before = now(town);
    sim.step();
    assertRules(town, ledger, `tick ${sim.tick}`);
    const f = sim.figures, s = sim.stats;
    assert.deepEqual(market(f), market(before), `tick ${sim.tick}`);
    assert.deepEqual(
      [f.pop, f.cap, f.jobs, f.workers, f.labor, f.unemp, f.demand, f.income, f.upkeep],
      [s.pop, s.cap, s.jobs, s.workers, s.labor, s.unemp, s.demand, s.income, s.upkeep], 'the HUD shows the same totals');
    assert.ok([f, f.demand, f.networks, ...f.networks].every((o) => Object.isFrozen(o)));
  }
  assert.ok(sim.figures.workers > 0 && sim.figures.networks.length === 1);
  assert.deepEqual(gaps, [0, 0, 0]);
});

test('staff still leaving a burning workplace, or one cut off from the roads, count where they are', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  run(town, ledger, 0.5, 1, () => town.sim.tick >= 2 * TICKS_PER_MONTH);
  const sim = town.sim, factory: Building = town.world.buildingAt(x + 10, y + 2);
  const shops: Building[] = [6, 7, 8, 9].map((i) => town.world.buildingAt(x + i, y + 5));
  assert.ok(factory.occ > 0 && shops.every((b) => b.occ > 0), 'staffed');
  const jobs = networkOf(sim.figures, factory)!.jobs;

  // The factory catches fire. At the next tick its jobs drop out of its network, its staff head
  // for none, and those still leaving count on its network. The rules check workers by network.
  town.fires.ignite(factory);
  sim.step();
  assertRules(town, ledger, 'burning');
  assert.equal(networkOf(sim.figures, factory)!.jobs, jobs - 80);
  assert.equal(staffTarget(factory, networkOf(sim.figures, factory)!.fill), 0);
  assert.ok(factory.occ > 0, 'still leaving');

  // The shops' road goes while paused: their staff count in the town's total, in no network.
  assert.ok(use(town, 'bulldoze', x + 6, y + 6, x + 9, y + 6));
  assertRules(town, ledger, 'cut off');
  const f = sim.figures, staff = shops.reduce((t, b) => t + b.occ, 0);
  assert.ok(shops.every((b) => b.comp === -1 && networkOf(f, b) === null && staffTarget(b, 1) === 0));
  assert.equal(f.workers - f.networks.reduce((t, net) => t + net.workers, 0), staff);
  assert.ok(staff > 0);
});

test('switching fires off while paused gives a burning workplace its jobs back at once', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  run(town, ledger, 0.5, 1, () => town.sim.tick >= 2 * TICKS_PER_MONTH);
  const sim = town.sim, factory: Building = town.world.buildingAt(x + 10, y + 2), jobs = sim.figures.jobs;
  town.fires.ignite(factory);
  sim.step();
  assert.equal(sim.figures.jobs, jobs - 80);
  const tick = sim.tick;
  // As the shell does when the player turns fires off.
  town.settings.fires = false;
  town.fires.extinguishAll();
  assertRules(town, ledger, 'fires off');
  assert.equal(sim.tick, tick);
  assert.equal(sim.figures.jobs, jobs);
  assert.equal(sim.stats.jobs, jobs);
});

test('an edit made while paused updates the figures at once, and moves nothing else', () => {
  const { town, ledger, home, shop } = twoNetworkTown();
  const sim = town.sim, x = home.x, y = home.y, e = x + 11;
  const still = () => ({
    tick: sim.tick, month: town.month, rng: town.rng.toSave(),
    people: [...town.world.buildings.values()].map((b: Building) => [b.id, b.occ, b.happy, b.crime]),
  });
  const apart = now(town), before = still();
  const heard = () => ledger.events.splice(0).map((ev) => ev.type === 'sound' ? `sound ${ev.name}` : ev.type);
  heard();

  // A road along the east end joins the two streets into one job market.
  assert.ok(use(town, 'road', e, y + 1, e, y + 5));
  assertRules(town, ledger, 'joined');
  let f = sim.figures;
  const [homes, shops] = apart.networks, joined = networkOf(f, home), labor = homes.labor + shops.labor;
  assert.equal(f.networks.length, 1);
  assert.equal(networkOf(f, shop), joined);
  assert.deepEqual(joined, {
    residents: homes.residents + shops.residents, labor, jobs: shops.jobs, workers: shops.workers,
    fill: Math.min(1, labor / shops.jobs), jobless: Math.max(0, labor - shops.jobs) / labor,
  });
  assert.equal(f.unemp, joined!.jobless);
  assert.ok(f.unemp < apart.unemp);

  // Cutting it splits them again.
  assert.ok(use(town, 'bulldoze', e, y + 3));
  assertRules(town, ledger, 'cut');
  f = sim.figures;
  assert.deepEqual(f.networks, apart.networks);
  assert.equal(f.unemp, apart.unemp);
  assert.equal(networkOf(f, home), f.networks[0]);
  assert.equal(networkOf(f, shop), f.networks[1]);

  // No time passed, no one moved, no random number was drawn, and the tools reported only themselves.
  assert.deepEqual(still(), before);
  assert.deepEqual(heard(), ['sound road', 'commit', 'changed', 'burstTile', 'sound bulldoze', 'commit', 'changed']);
});

test('the two-network example matches the sample committed for the interface', () => {
  const { town, ledger, home, shop, neighbor } = twoNetworkTown();
  const f = town.sim.figures;
  assert.equal(f.networks.length, 2);
  const homes = networkOf(f, home)!, shops = networkOf(f, shop)!;
  assert.equal(homes, f.networks[0]);
  assert.equal(shops, f.networks[1]);
  assert.equal(networkOf(f, neighbor), shops);
  // The first street's homes can reach no job.
  assert.ok(homes.residents > 0);
  assert.deepEqual([homes.jobs, homes.workers, homes.fill, homes.jobless], [0, 0, 0, 1]);
  // The second street's jobs outnumber its labor, so its house has work for everyone and its shops
  // are short of workers, though some work there.
  assert.ok(neighbor.occ > 0 && shop.occ > 0 && shops.labor > 0 && shops.labor < shops.jobs && shops.workers > 0);
  assert.equal(shops.jobless, 0);
  // The town as a whole says the opposite of each street: it has more labor than jobs, most of its
  // labor is jobless, and its demand bars still ask for homes.
  assert.ok(f.labor > f.jobs && f.unemp > 0.5 && f.demand.r > 0);
  // The last tick closed a month and paid its income less upkeep.
  assert.equal(ledger.months.at(-1)?.tick, town.sim.tick);
  assert.equal(ledger.months.at(-1)?.net, f.income - f.upkeep);

  const pick = (b: Building) => ({ id: b.id, type: b.type, occ: b.occ, road: b.road, comp: b.comp, fire: b.fire });
  const sample = JSON.parse(JSON.stringify({
    about: [
      'A Budget town (seed 4242, small river map, fires off) with two streets that no road joins, after three months at one tick a step:',
      'twoNetworkTown() in tests/fast/lib/towns.ts, checked by tests/fast/economy.test.ts (rerun with UPDATE_FIXTURES=1 to record it again).',
      'figures is Sim.figures (TownFigures in src/core/economy.ts) after the last tick, which closed March.',
      'Road network 0, the first street, has homes and no jobs, so all its labor is jobless. Network 1, the second street, has four shops and one house: more jobs than labor, so its house has work for everyone and its shops are short of workers.',
      'The town as a whole says the opposite: more labor than jobs, most of it jobless, and demand for homes. The demand bars show the town totals; the inspector explains each building from its own network, figures.networks[comp].',
    ],
    tick: town.sim.tick, month: town.month, year: town.year,
    figures: f, home: pick(home), shop: pick(shop), neighbor: pick(neighbor),
  }));
  if (process.env.UPDATE_FIXTURES === '1') writeFileSync(FIXTURE, JSON.stringify(sample, null, 2) + '\n');
  assert.deepEqual(sample, JSON.parse(readFileSync(FIXTURE, 'utf8')));
});
