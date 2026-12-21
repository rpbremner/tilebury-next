import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeCity } from '../../src/core/city-history.ts';
import { BT, TICKS_PER_MONTH } from '../../src/core/config.js';
import { POINTS } from '../../src/core/effects.ts';
import { neighborhoodAt } from '../../src/core/neighborhoods.ts';
import { overlappingProblems, readResidents } from '../../src/core/residents.ts';
import { TRAFFIC_HEAVY } from '../../src/core/sim.js';
import { World } from '../../src/core/world.js';
import { budgetTown, marketStreet, twoNetworkTown, use } from './lib/towns.ts';

test('Residents keeps actual shopping and civic points separate from working retail and local jobs', () => {
  const { town, home, neighbor } = twoNetworkTown();
  let homes = readResidents(town).homes;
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
  assert.ok(report.effects!.shops > 0 && report.effects!.civic > 0 && report.effects!.smoke < 0);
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
  town.fromSave(save);
  assert.equal(history.report().months.length, 0);
  history.restore(snapshot);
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
  assert.equal(history.report().months.at(-1)?.month, 5);
  to(12);
  control.to(12);
  assert.deepEqual(town.toSave(), control.town.toSave());
  const { months, year } = history.report();
  assert.equal(months.at(-1)?.month, 11);
  assert.equal(months.at(-1)?.year, year.year - 1);
  assert.equal(year.levelsGained, 0);
});
