import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeCity } from '../../src/core/city-history.ts';
import { BT, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { POINTS } from '../../src/core/effects.ts';
import { neighborhoodAt } from '../../src/core/neighborhoods.ts';
import { overlappingProblems, readResidents } from '../../src/core/residents.ts';
import { TRAFFIC_HEAVY } from '../../src/core/sim.js';
import { Town, type TownEvent } from '../../src/core/town.ts';
import { World } from '../../src/core/world.js';
import { factoryRow } from './fixtures/factory-row.ts';
import { city } from './fixtures/sheep-trade.ts';
import { budgetTown, marketStreet, twoNetworkTown, use } from './lib/towns.ts';

test('Residents counts only working shops while keeping civic points separate from local jobs', () => {
  const { town, home, neighbor } = twoNetworkTown();
  const homes = readResidents(town).homes;
  assert.ok(homes.find(h => h.id === home.id)?.shortOfJobs);
  assert.equal(homes.find(h => h.id === neighbor.id)?.shortOfJobs, false);
  const w = town.world = new World(48, 1, 'river');
  const house = w.addBuilding(BT.HOUSE, 10, 10, 0, 3);
  w.addBuilding(BT.OFFICE, 9, 11, 0, 0);
  w.addBuilding(BT.TOWNHALL, 13, 10, 0, 0);
  w.addBuilding(BT.FACTORY, 10, 8, 0, 0);
  house.crime = 0.35;
  town.afterChange();
  const before = town.toSave(), report = readResidents(town), h = report.homes[0];
  assert.equal(report.effects!.shops, 0, 'the nearby Office is not retail');
  assert.ok(report.effects!.civic > 0 && report.effects!.smoke < 0);
  assert.equal(report.effects!.roads, POINTS.noRoad + POINTS.jobless);
  assert.equal(report.effects!.jobs, 0);
  assert.deepEqual([h.shop, h.shortOfJobs, h.highCrime, h.noFireCover, h.burning, h.jamShare],
    [false, null, true, null, null, null]);
  const { affected, pairs } = overlappingProblems(report);
  assert.equal(affected.length, 1);
  assert.ok(pairs.some(p => p.left === 'smoke' && p.right === 'crime'));
  assert.ok(pairs.every(p => !['jobs', 'fire', 'jam'].includes(p.left) && !['jobs', 'fire', 'jam'].includes(p.right)));
  assert.deepEqual(town.toSave(), before);
  const area = neighborhoodAt(w, house.x, house.y);
  assert.match(area, /Factory Row/);
  assert.ok(use(town, 'road', 11, 10));
  assert.equal(neighborhoodAt(w, house.x, house.y), area);
});

test('monthly observations follow one address, count a jam only once per tick, and never replay a bill or fire', () => {
  const { town } = budgetTown();
  const w = town.world = new World(48, 25, 'river');
  const b = w.addBuilding(BT.APARTMENT, 12, 11, 0, 25);
  w.addRoad(12, 12);
  w.addRoad(13, 11);
  town.afterChange();
  const history = observeCity(town);
  assert.equal(observeCity(town), history);
  assert.ok(use(town, 'factory', 9, 10));
  assert.deepEqual(history.report().changes.map(c => [c.kind, c.improved, c.ids]), [['smoke', false, [b.id]]]);
  const funds = town.funds;
  for (let i = 0; i < TICKS_PER_MONTH; i++) {
    const traffic = i < TICKS_PER_MONTH / 2 ? TRAFFIC_HEAVY * 2 : 0;
    town.sim.maps!.traffic[w.idx(12, 12)] = town.sim.maps!.traffic[w.idx(13, 11)] = traffic;
    town.sim.step();
    history.sample();
    history.sample();
  }
  const { months, residents, year } = history.report();
  assert.equal(months.length, 1);
  assert.equal(months[0].month, 0);
  assert.equal(months[0].net, town.funds - funds);
  assert.equal(residents.homes[0].smokeMonths, 1);
  assert.equal(residents.homes[0].jamShare, 0.5);
  assert.ok(year.losses > 0);
  const snapshot = history.snapshot(), save = town.toSave();
  assert.deepEqual(save.cityHistory, snapshot);
  town.fromSave(save);
  assert.deepEqual(history.snapshot(), snapshot);
  assert.deepEqual(history.report().months, months);
  assert.equal(history.report().residents.homes[0].smokeMonths, 1);
  assert.deepEqual(town.toSave(), save);
  const home = town.world.buildings.get(b.id);
  town.fires.ignite(home);
  town.fires.destroy(home);
  town.afterChange();
  assert.deepEqual([history.report().year.burned, history.report().year.livedThere], [1, home.occ]);
  assert.equal(history.report().year.losses, year.losses);
  assert.equal(snapshot.year.burned, 0);
  budgetTown(2, town);
  assert.equal(history.report().year.burned, 0);
  assert.equal(history.report().months.length, 0);
});

test('the actual House promotion and year rollover are observed without changing play', () => {
  const { town, to } = marketStreet(), control = marketStreet();
  const history = observeCity(town);
  to(6);
  assert.equal(history.report().year.levelsGained, 1);
  const june = history.report().months.at(-1)!;
  assert.equal(june.month, 5);
  assert.ok(june.cap < town.sim.figures.cap, 'the paid month predates the promotion');
  to(12);
  control.to(12);
  assert.deepEqual(town.toSave(), control.town.toSave());
  const { months, year } = history.report();
  assert.equal(months.at(-1)?.month, 11);
  assert.equal(months.at(-1)?.year, year.year - 1);
  assert.equal(months.at(-1)?.closedYear?.levelsGained, 1);
  assert.equal(year.levelsGained, 0);
});

test('two job markets without a HUD: fast ticks and a midmonth save retain the actual checks', () => {
  const { town, home, ledger } = twoNetworkTown();
  const { cityHistory } = town.toSave();
  assert.ok(cityHistory);
  const march = cityHistory.months[2];
  const f = town.sim.figures;
  assert.deepEqual([march.pop, march.cap, march.homes], [f.pop, f.cap, readResidents(town).homes.length]);
  assert.equal(march.withoutWork, Math.round(f.networks[0].labor)); // spare jobs elsewhere don't help
  assert.deepEqual([march.income, march.upkeep, march.net, march.funds], [f.income, f.upkeep, ledger.months[2].net, town.funds]);
  assert.deepEqual([march.smoke, march.noRoad, march.noFireCover], [0, 0, null]);

  // One busy street for the first eight ticks. Cars move only after the batch.
  const traffic = town.sim.maps!.traffic;
  traffic.fill(0);
  traffic[town.world.idx(home.x, home.y + 1)] = TRAFFIC_HEAVY * 3;
  town.update(SIM_STEP * 2, 4);
  town.update(SIM_STEP / 2, 1);
  const saved = town.toSave(), data = saved.cityHistory!;
  const row = data.homes.find(([id]) => id === home.id)![1];
  assert.deepEqual([data.observations, row.samples, row.jams], [8, 8, 8]);
  const copy = new Town({ settings: town.settings }), events: TownEvent[] = [];
  copy.on(e => events.push(e));
  const hud = observeCity(copy);
  copy.fromSave(JSON.parse(JSON.stringify(saved)));
  copy.fromSave(saved);
  copy.update(5, 0);
  hud.sample();
  hud.sample();
  assert.deepEqual(hud.report().changes, []);
  assert.deepEqual(copy.toSave(), saved);
  assert.equal(events.length, 0);
  row.jams = 0;
  data.months.length = 0;
  assert.deepEqual(copy.toSave(), town.toSave(), 'neither town borrows the save buffers');

  copy.update(SIM_STEP * 2, 4);
  hud.sample();
  const { months, residents } = hud.report();
  assert.equal(events.filter(e => e.type === 'month').length, 1);
  assert.equal(months.length, 4);
  assert.equal(residents.homes.find(b => b.id === home.id)!.jamShare, 0.5);
  assert.equal(months[3].oftenJammed, residents.homes.filter(b => b.oftenJammed).reduce((n, b) => n + b.residents, 0));
  assert.equal(months[3].residents, residents.residents);
  assert.equal(months[3].net, copy.funds - saved.funds);
});

test('an absent home misses checks across Undo; a paused edit or a replacement cannot manufacture them', () => {
  const { town, home } = twoNetworkTown();
  const history = observeCity(town);
  town.sim.step();
  const before = history.snapshot();
  assert.ok(town.demolish(home.id));
  assert.ok(!town.toSave().cityHistory!.homes.some(([id]) => id === home.id));
  assert.ok(town.undo());
  assert.deepEqual(history.snapshot(), before);
  assert.ok(town.redo());
  town.sim.step();
  assert.ok(town.undo());
  const saved = town.toSave();
  town.fromSave(saved);
  assert.deepEqual(town.toSave(), saved);
  for (let i = 2; i < TICKS_PER_MONTH; i++) town.sim.step();
  const homes = history.report().residents.homes;
  assert.equal(homes.find(b => b.id === home.id)!.jamShare, null);
  assert.ok(homes.some(b => b.jamShare !== null));
  assert.ok(town.demolish(home.id) && use(town, 'house', home.x, home.y));
  const replacement = town.world.buildingAt(home.x, home.y);
  assert.notEqual(replacement.id, home.id);
  assert.equal(history.report().residents.homes.find(h => h.id === replacement.id)!.jamShare, null);
  town.fromSave(town.toSave());
  assert.ok(!history.snapshot().homes.some(([id]) => id === home.id));
});

test('Factory Row keeps two years of paid months, longer smoke runs and distinct street history', () => {
  const { town, ledger, to, at } = factoryRow();
  to(32);
  const saved = town.toSave(), { cityHistory, ...firstV6 } = saved;
  assert.ok(cityHistory);
  const { months } = cityHistory;
  assert.equal(months.length, 24);
  assert.deepEqual(months.map(m => m.net), ledger.months.slice(-24).map(m => m.net));
  assert.deepEqual(months.flatMap(m => m.closedYear?.year ?? []), [2031, 2032]);
  const exposed = at(23, 24).id;
  const copy = new Town({ settings: town.settings }), history = observeCity(copy);
  const smoke = () => history.report().residents.homes.find(b => b.id === exposed)!.smokeMonths;
  copy.fromSave(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(copy.toSave(), saved);
  assert.equal(smoke(), 32);
  const { residents } = history.report();
  assert.equal(months.at(-1)!.smoke, residents.homes.filter(h => h.smoke > 0).reduce((n, h) => n + h.residents, 0));
  assert.deepEqual(history.report().changes, []);

  // A base v6 city has street outcomes, not old statistical observations.
  copy.fromSave(firstV6);
  assert.deepEqual(copy.toSave(), firstV6);
  assert.deepEqual(history.report().months, []);
  assert.equal(history.report().year.sinceMonth, saved.month);
  assert.equal(smoke(), 0);
  for (let i = 0; i < TICKS_PER_MONTH; i++) copy.sim.step();
  copy.endMonth(999);
  assert.equal(history.report().months.length, 1);
  assert.equal(smoke(), 1);
  to(33);
  assert.equal(copy.culture, town.culture);
  const next = copy.toSave();
  copy.fromSave(next);
  assert.deepEqual(copy.toSave(), next);
});

test('a burn listener can save the loss once, and clearing the ruins does not erase it', () => {
  const { town, home } = twoNetworkTown();
  town.settings.fires = true;
  const copy = new Town({ settings: { fires: false, dayNight: true } });
  town.on(e => {
    if (e.type === 'burned') copy.fromSave(town.toSave());
  });
  town.fires.ignite(home);
  town.fires.destroy(home);
  town.afterChange();
  const { year } = observeCity(copy).report();
  assert.deepEqual([year.burned, year.livedThere, year.firesObserved], [1, home.occ, true]);
  assert.equal(year.lastFire!.siteId, copy.world.buildingAt(home.x, home.y).id);
  assert.ok(copy.demolish(year.lastFire!.siteId) && use(copy, 'house', home.x, home.y));
  copy.fromSave(copy.toSave());
  assert.deepEqual(observeCity(copy).report().year, year);
});

test('an empty Sandbox records neither a paid bill nor readings it could not observe', () => {
  const town = new Town();
  town.newCity({ ...city, mode: 'sandbox' });
  town.settings.fires = false;
  for (let i = 0; i < 12 * TICKS_PER_MONTH; i++) town.sim.step();
  const saved = town.toSave(), december = saved.cityHistory!.months[11];
  assert.deepEqual([december.homes, december.residents, december.highCrime], [0, 0, 0]);
  assert.deepEqual([december.happy, december.withoutWork, december.noFireCover, december.oftenJammed], [null, null, null, null]);
  assert.deepEqual([december.income, december.upkeep, december.net, december.funds], [null, null, null, null]);
  assert.equal(december.closedYear!.firesObserved, false);
  town.fromSave(saved);
  assert.deepEqual(town.toSave(), saved);
  december.funds = 0;
  assert.throws(() => town.fromSave(saved), { kind: 'damaged' });
});

test('partial or inconsistent city history is refused before replacing the current town', () => {
  const { town, to, at, factory } = factoryRow();
  to(26);
  town.update(SIM_STEP, 4);
  town.settings.fires = true;
  const home = at(23, 24);
  town.fires.ignite(home);
  town.fires.destroy(home);
  town.afterChange();
  const saved = town.toSave();
  const target = twoNetworkTown().town, before = target.toSave();
  const damage: Record<string, (h: any) => void> = {
    'unknown fact': h => h.reward = 1,
    'other city': h => h.seed++,
    'wrong tick': h => h.tick--,
    'not settled': h => h.sampledThrough--,
    'future start': h => h.started = h.tick + 1,
    'missing checks': h => h.observations--,
    'lost home': h => h.homes.pop(),
    'duplicate home': h => h.homes[1] = h.homes[0],
    'non-home ID': h => h.homes[0][0] = factory.id,
    'extra home data': h => h.homes[0][1].income = 100,
    'unknown occupants': h => h.homes[0][1].occupants++,
    'future check': h => h.homes[0][1].tick++,
    'too many checks': h => h.homes[0][1].samples = h.observations + 1,
    'more jams than checks': h => h.homes[0][1].jams = h.homes[0][1].samples + 1,
    'impossible traffic share': h => h.homes[0][1].jamShare = 0.3,
    'too many smoke closes': h => h.homes[0][1].smokeMonths = 27,
    'unbounded history': h => h.months.push(h.months[0]),
    'missing month': h => h.months.shift(),
    'repeated month': h => h.months[1] = h.months[0],
    'wrong year': h => h.months[0].year--,
    'missing bill': h => delete h.months[0].funds,
    'incorrect net': h => h.months[0].net++,
    'invalid happiness': h => h.months[0].happy = NaN,
    'excess topic count': h => h.months[0].smoke = h.months[0].residents + 1,
    'lost December': h => h.months.find((m: any) => m.closedYear).closedYear = null,
    'extra annual field': h => h.months.find((m: any) => m.closedYear).closedYear.score = 100,
    'future annual record': h => h.year.year++,
    'truncated year': h => h.year.sinceMonth = 1,
    'invented area': h => h.year.lossesByArea[9] = 1,
    'wrong total': h => h.year.losses++,
    'fractional change': h => h.year.levelsLost = 0.5,
    'missing ruins': h => h.year.lastFire = null,
    'wrong ruins': h => h.year.lastFire.siteId = factory.id,
  };
  for (const [why, change] of Object.entries(damage)) {
    const bad = structuredClone(saved);
    change(bad.cityHistory);
    assert.throws(() => target.fromSave(bad), { name: 'SaveError', kind: 'damaged' }, why);
    assert.deepEqual(target.toSave(), before, why);
  }
  assert.throws(() => target.fromSave({ ...saved, cityHistory: null }), { kind: 'damaged' });
  assert.ok(target.undo(), 'the old edit stack is intact');
  target.fromSave(saved);
  assert.deepEqual(target.toSave(), saved);
});
