// The town's economy by road network (src/core/economy.ts). Each tick keeps the figures it read,
// so a month close pays their income less upkeep; staff still leaving a workplace are counted
// where they are; an edit made while paused updates the figures at once without moving anything
// else; and the example of a town split into two job markets matches the sample committed for the
// interface (fixtures/two-networks.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { figuresNow, networkOf, staffTarget, taxChoices, type MarketBuilding, type TownFigures } from '../../src/core/economy.ts';
import { BT, TICKS_PER_MONTH } from '../../src/core/config.js';
import { houseProgress } from '../../src/core/houses.ts';
import { Town, type Building, type Mode } from '../../src/core/town.ts';
import { World } from '../../src/core/world.js';
import { foodBalance } from './fixtures/food-balance.ts';
import { assertRules, budgetTown, buildTown, marketStreet, run, twoNetworkTown, use } from './lib/towns.ts';

// Rerun with UPDATE_FIXTURES=1 to record the sample again after a deliberate change to the economy.
const FIXTURE = new URL('fixtures/two-networks.json', import.meta.url);

const now = (town: Town) => figuresNow(town.world.buildings, town.sim.compCount, town.sim.stats.roads, town.sim.stats.bridges, town);

function taxStreet(mode: Mode = 'budget') {
  const street = marketStreet(mode), { town, x, y, to } = street;
  to(6);
  assert.ok(use(town, 'townhall', x + 3, y - 1));
  assert.ok(!town.setTaxRate('high'), 'no staff yet');
  assert.ok(use(town, 'machine_shop', x + 6, y));
  town.sim.step();
  town.sim.refresh();
  return { ...street, hall: town.world.buildingAt(x + 3, y - 1) as Building };
}

test('tax choices quote the same House levels and payroll, not operating fees, and trade income for happiness', () => {
  const { town, ledger, west, east, to } = taxStreet();
  const f = town.sim.figures, save = town.toSave(), options = taxChoices(f);
  assert.equal(west.house!.level, 2);
  assert.equal(f.residentTaxes, west.occ * 1.5 + east.occ);
  assert.ok(f.operatingIncome > 0);
  assert.deepEqual(options.map(o => [o.rate, o.percent, Math.sign(o.happiness)]),
    [['low', 80, 1], ['normal', 100, 0], ['high', 120, -1]]);
  assert.deepEqual(town.toSave(), save);
  const mood: number[] = [];
  for (const o of options) {
    const copy = new Town({ settings: town.settings });
    copy.fromSave(save);
    copy.setTaxRate(o.rate);
    const q = copy.sim.figures;
    assert.deepEqual([q.residentTaxes, q.workerTaxes, q.operatingIncome, q.upkeep],
      [f.residentTaxes * o.percent / 100, f.workers * 0.75 * o.percent / 100, f.operatingIncome, f.upkeep]);
    assert.equal(q.income, o.income);
    assert.equal(o.net, q.income - q.upkeep);
    assert.equal(houseProgress(copy, copy.world.buildings.get(west.id))?.next?.taxPerResident, 2 * o.percent / 100);
    assert.deepEqual(copy.sim.figures, now(copy));
    copy.sim.step();
    mood.push(copy.world.buildings.get(west.id).happy);
  }
  assert.ok(mood[0] > mood[1] && mood[1] > mood[2]);
  assert.ok(town.setTaxRate('high'));
  assert.deepEqual(town.toSave(), { ...save, taxRate: 'high' });
  assert.ok(!town.setTaxRate('high'));
  const before = town.funds;
  to(7);
  assert.equal(town.funds - before, town.sim.figures.income - town.sim.figures.upkeep);
  assert.equal(town.funds - before, ledger.months.at(-1)!.net);
  assert.equal(town.taxRate, 'high');
});

test('a temporary closure suspends the Budget tax choice; losing the last Hall clears it', () => {
  const { town, x, y, hall } = taxStreet();
  assert.ok(town.setTaxRate('low'));
  const saved = town.toSave(), copy = new Town();
  copy.fromSave(saved);
  assert.deepEqual(copy.toSave(), saved);
  for (const taxRate of [0, null, 'normal', 'other']) {
    assert.throws(() => copy.fromSave({ ...saved, taxRate }), { kind: 'damaged' });
  }
  const { street, culture, cityHistory, ...old } = saved;
  assert.throws(() => copy.fromSave({ ...old, v: 5 }), { kind: 'damaged' });
  assert.deepEqual(copy.toSave(), saved);
  town.settings.fires = true;
  town.fires.ignite(hall);
  assert.equal(town.taxRate, 'normal');
  assert.ok(!town.setTaxRate('low'));
  copy.fromSave(town.toSave());
  assert.equal(copy.taxRate, 'normal');
  copy.fires.putOut(copy.world.buildings.get(hall.id));
  assert.equal(copy.taxRate, 'low');
  town.fires.putOut(hall);
  assert.equal(town.taxRate, 'low');
  assert.ok(town.setTaxRate('high'));
  const stop = town.on(e => { if (e.type === 'burstTile') copy.fromSave(town.toSave()); });
  assert.ok(use(town, 'bulldoze', x + 3, y + 1, x + 4, y + 1));
  stop();
  assert.deepEqual(copy.toSave(), town.toSave());
  assert.equal(town.sim.operations.get(hall.id)?.state, 'closed');
  assert.deepEqual(taxChoices(town.sim.figures), []);
  assert.ok(town.undo());
  assert.equal(town.taxRate, 'high');
  assert.ok(town.setTaxRate('low'));
  assert.ok(town.demolish(hall.id));
  const removed = town.toSave();
  assert.equal(removed.taxRate, undefined);
  assert.throws(() => copy.fromSave({ ...removed, taxRate: 'high' }), { kind: 'damaged' });
  assert.ok(town.undo());
  assert.equal(town.taxRate, 'normal');
  const sandbox = taxStreet('sandbox').town;
  assert.ok(!sandbox.setTaxRate('high'));
  assert.deepEqual(taxChoices(sandbox.sim.figures), []);
  assert.throws(() => copy.fromSave({ ...sandbox.toSave(), taxRate: 'high' }), { kind: 'damaged' });
});

// The market is sampled before hiring. Retail coverage follows the new shift.
function market(f: TownFigures) {
  const { workers, income, upkeep, workerTaxes, operatingIncome, networks, retailGap, demand: { c, ...demand }, ...rest } = f;
  return { ...rest, demand, networks: networks.map(({ workers, ...net }) => net) };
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
    assert.ok(f.retailGap!.residents >= 0 && f.retailGap!.residents <= f.pop);
    if (f.retailGap!.residents === before.retailGap!.residents) assert.equal(f.demand.c, before.demand.c);
    assert.equal(f.income, Math.round(f.residentTaxes + f.workerTaxes) + f.operatingIncome);
    assert.equal(f.operatingIncome, [...sim.operations.values()].reduce((total, site) => total + site.income, 0));
    assert.deepEqual(
      [f.pop, f.cap, f.jobs, f.workers, f.labor, f.unemp, f.demand, f.income, f.upkeep],
      [s.pop, s.cap, s.jobs, s.workers, s.labor, s.unemp, s.demand, s.income, s.upkeep], 'the HUD shows the same totals');
    assert.ok([f, f.food, f.demand, f.networks, ...f.networks].every((o) => Object.isFrozen(o)));
  }
  assert.ok(sim.figures.workers > 0 && sim.figures.networks.length === 1);
  assert.deepEqual(gaps, [0, 0, 0]);
});

test('an Office fills the job target but only a working store covers a neighborhood', () => {
  const { town } = budgetTown();
  const w = town.world = new World(48, 16, 'river');
  for (let x = 10; x < 30; x++) w.addRoad(x, 10);
  const home = w.addBuilding(BT.APARTMENT, 10, 9, 0, 45);
  w.addBuilding(BT.APARTMENT, 26, 9, 0, 45);
  w.addBuilding(BT.OFFICE, 14, 8, 0, 45);
  town.afterChange();
  const { sim } = town;
  assert.equal(sim.figures.comJobs, 120);
  assert.equal(sim.figures.demand.c, 1);
  assert.equal(sim.factorsFor(home).shop, 0);
  const west = w.addBuilding(BT.SHOP, 11, 9, 0, 0);
  town.afterChange();
  assert.deepEqual(sim.figures.retailGap, { homes: 2, residents: 90 }, 'the new store has not hired');
  sim.step();
  assert.deepEqual(sim.figures.retailGap, { homes: 1, residents: 45 });
  assert.equal(sim.figures.demand.c, 0.5);
  assert.ok(sim.factorsFor(home).shop > 0);
  w.addBuilding(BT.SHOP, 25, 9, 0, 2);
  town.afterChange();
  assert.equal(sim.figures.retailGap!.residents, 0);
  assert.ok(sim.figures.demand.c < 0);
  const tick = sim.tick;
  town.fires.ignite(west);
  assert.ok(sim.figures.demand.c > 0);
  assert.equal(sim.factorsFor(home).shop, 0);
  town.fires.putOut(west);
  assert.ok(sim.figures.demand.c < 0);
  assert.equal(sim.tick, tick);
});

test('Mill Road measures current residents before imports, with no charge or surplus payment', () => {
  const site = { road: true, comp: 0, fire: 0 };
  const sample = (pop: number, stage: 0 | 1 | 2) => figuresNow(new Map<number, MarketBuilding>([
    [1, { ...site, type: BT.TOWER, occ: pop }],
    [2, { ...site, type: BT.CROP_FARM_2, occ: 4, farm: { stage } }],
    [3, { ...site, type: BT.LIVESTOCK_FARM_3, occ: 6, farm: { stage } }],
  ]), 1, 12, 0);
  const { pop, cap, food, demand: { a } } = sample(320, 2);
  assert.deepEqual({ pop, food, demand: { a } }, foodBalance);
  assert.ok(cap > pop);
  assert.equal(sample(0, 2).demand.a, 0);
  assert.equal(sample(1, 0).demand.a, 1 / 80);
  assert.equal(sample(260, 2).demand.a, 0);
  assert.equal(sample(200, 2).demand.a, -0.3);
  assert.equal(sample(40, 2).demand.a, -1);
  const young = sample(200, 1), grown = sample(200, 2);
  assert.deepEqual(young.food, { local: 130, imports: 70, surplus: 0 });
  assert.deepEqual(grown.food, { local: 260, imports: 0, surplus: 60 });
  const rest = ({ food, demand: { a, ...jobs }, ...other }: TownFigures) => ({ ...other, jobsDemand: jobs });
  assert.deepEqual(rest(young), rest(grown));
});

test('a working farm needs staff on site and a staffing target on its own roads', () => {
  const plot = { type: BT.CROP_FARM_2, road: true, comp: 0, fire: 0, occ: 1, farm: { stage: 2 } } as const;
  const sample = (change: Partial<MarketBuilding>, residents = 20) => figuresNow(new Map<number, MarketBuilding>([
    [1, { ...plot, ...change }],
    [2, { type: BT.HOUSE, comp: 0, road: true, fire: 0, occ: 1 }],
    [3, { type: BT.APARTMENT, comp: 1, road: true, fire: 0, occ: residents }],
    [4, { type: BT.OFFICE, comp: 0, road: true, fire: 0, occ: 0 }],
  ]), 2, 8, 0);
  assert.equal(sample({}).food.local, 0, 'a worker is leaving despite abundant labor on another street');
  assert.equal(sample({ comp: 1 }).food.local, 80);
  assert.equal(sample({ comp: 1, fire: 1 }).food.local, 0);
  assert.equal(sample({ comp: 1, occ: 0 }).food.local, 0);
  assert.equal(sample({ comp: -1, road: false }).food.local, 0);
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
    residents: homes.residents + shops.residents, labor, jobs: shops.jobs, outside: 0, workers: shops.workers,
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
