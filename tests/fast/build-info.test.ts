import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, TOOL_GROUPS } from '../../src/core/config.js';
import { buildingLock } from '../../src/core/catalog.ts';
import { figuresNow, networkOf, type MarketBuilding } from '../../src/core/economy.ts';
import { buildingCard, demandInfo, menuChoice, placementHint } from '../../src/ui/build-info.ts';
import { happinessChips, localNote, networkText } from '../../src/ui/inspector.ts';
import { foodBalance } from './fixtures/food-balance.ts';
import { budgetTown, findSite, twoNetworkTown } from './lib/towns.ts';

test('the bars use town totals but inspector advice and points follow each disconnected street', () => {
  const { town, home, shop, neighbor } = twoNetworkTown();
  const f = town.sim.figures, r = demandInfo('r', f);
  assert.match(r.state, /Wants homes/);
  assert.equal(r.numbers, 'Jobs 32 \u00b7 Job seekers 43');
  assert.ok(r.shortOfJobs);
  assert.match(r.advice, /Residents need more jobs/);
  assert.match(r.split, /2 separate road networks/);
  assert.match(demandInfo('c', f).numbers, /jobs 32 .*Wanted about 28 \(for 79 residents\)/);
  const first = networkOf(f, home)!, second = networkOf(f, shop)!;
  assert.equal(networkText(first), '41 job seekers \u00b7 0 jobs');
  assert.match(localNote(home, first, true), /Add workplaces.*connect/);
  assert.equal(networkText(second), '3 job seekers \u00b7 32 jobs');
  assert.match(localNote(shop, second, true), /Short of workers.*Add homes.*connect/);
  assert.equal(localNote(neighbor, networkOf(f, neighbor), true), '');
  const chips = (b: typeof home) => happinessChips(b, town.sim.factorsFor(b), networkOf(f, b)).flat().join(' ');
  assert.match(chips(home), /\u2212 25 Unemployment/);
  assert.doesNotMatch(chips(neighbor), /Unemployment/);
  const cutOff = { ...home, comp: -1, road: false };
  assert.match(chips(cutOff), /\u2212 60 No road/);
  assert.doesNotMatch(chips(cutOff), /Unemployment/);
});

test('an empty town, a small town and a large town get advice consistent with the displayed numbers', () => {
  const { town } = budgetTown();
  assert.match(demandInfo('r', town.sim.figures).advice, /Start with a road/);
  const street = new Map<number, MarketBuilding>();
  const add = (type: number, occ: number) => street.set(street.size, { type, occ, comp: 0, road: true, fire: 0 });
  add(BT.APARTMENT, 36);
  const small = figuresNow(street, 1, 1, 0);
  assert.match(demandInfo('r', small).state, /Wants homes/);
  assert.ok(demandInfo('r', small).shortOfJobs);
  assert.equal(demandInfo('r', figuresNow(street, 2, 2, 0)).split, '', 'a disconnected, empty road is not a second job market');
  for (let i = 0; i < 6; i++) add(BT.TOWER, 330);
  const large = figuresNow(street, 1, 12, 0);
  assert.match(demandInfo('r', large).state, /Needs jobs/);
  assert.match(demandInfo('r', large).numbers, /Job seekers 1,109/);
  for (const bar of ['c', 'i'] as const) {
    const guide = demandInfo(bar, large);
    assert.match(guide.meaning, /Guide only/);
    assert.match(guide.numbers, bar === 'c' ? /Wanted about 512/ : /Wanted about 613/);
    assert.match(guide.numbers, /2,016 residents/);
    for (const [value, status] of [[-0.05, 'More than needed'], [-0.049, 'About right'], [0.05, 'Wants more']] as const) {
      assert.ok(demandInfo(bar, { ...large, demand: { ...large.demand, [bar]: value } }).state.includes(status));
    }
  }
});

test('excess factory jobs do not trigger a recommendation for a different building', () => {
  const factory = { type: BT.FACTORY, occ: 0, comp: 0, road: true, fire: 0 };
  const f = figuresNow(new Map([[1, factory]]), 1, 1, 0);
  const industry = demandInfo('i', f);
  assert.match(industry.state, /More than needed/);
  assert.match(industry.numbers, /Industrial jobs 80 .* 8 \(for 0 residents\)/);
  assert.doesNotMatch(JSON.stringify(industry), /office|commerce|shop/i);
});

test('Agriculture explains the gap and previews a mature harvest without moving anyone in', () => {
  const { town } = budgetTown(), { x, y } = findSite(town, 4, 4);
  const f = town.sim.figures;
  const info = demandInfo('a', { ...f, ...foodBalance, demand: { ...f.demand, ...foodBalance.demand } });
  assert.match(info.numbers, /Residents 320 .*Grown here 260 .*Imported 60/);
  assert.match(info.meaning, /before imports.*without a city charge/);
  assert.equal(info.shortOfJobs, false);
  const plan = town.plan({ tool: 'livestock_farm_3', sx: x, sy: y, ex: x, ey: y }, true)!;
  const hint = placementHint(plan, town.world, foodBalance);
  assert.match(hint, /Feeds 180 at maturity.*120 beyond/);
  assert.match(buildingCard(BUILDINGS[BT.CROP_FARM_3]).does, /Feeds 180 at maturity/);
  assert.match(placementHint(plan, town.world, { ...foodBalance, pop: 440 }), /Replaces all current imports/);
  assert.match(placementHint(plan, town.world, { ...foodBalance, pop: 500 }), /Imports would still cover 60/);
  assert.equal(placementHint({ ...plan, bad: true }, town.world, f), '');
  assert.equal(town.sim.figures, f);
});

test('a station still hiring is not told to add homes unless its own roads are short of workers', () => {
  const station = { type: BT.FIRE, occ: 0, comp: 0, road: true, fire: 0 };
  const people = { ...station, type: BT.TOWER, occ: 300 };
  const net = () => figuresNow(new Map<number, MarketBuilding>([[1, station], [2, people]]), 1, 1, 0).networks[0];
  assert.match(localNote(station, net(), false), /^Hiring.*Cover grows/);
  people.occ = 10;
  assert.match(localNote(station, net(), true), /Short of workers.*No cover.*connect/);
  station.occ = 2;
  assert.match(localNote(station, net(), false), /Cover is limited/);
  people.occ = 0;
  assert.match(localNote(station, net(), false), /^No local job seekers/);
});

test('only populated groups appear and a fully locked group still has a thumbnail but not a usable tool', () => {
  assert.ok(TOOL_GROUPS.every(g => g.tools.length));
  const { town } = budgetTown(), { x, y } = findSite(town, 2, 1);
  const sandbox = { allUnlocked: true, reached: 0, culture: 0 };
  const farms = TOOL_GROUPS.find(g => g.id === 'farms')!.tools;
  assert.equal(menuChoice(farms, 'sheep_farm_3', sandbox).id, 'crop_farm_2');
  assert.equal(menuChoice(farms, 'livestock_farm_3', town).id, 'livestock_farm_3');
  const homes = TOOL_GROUPS.find(g => g.id === 'homes')!.tools;
  const industry = TOOL_GROUPS.find(g => g.id === 'industry')!.tools;
  const original = [BT.HOUSE, ...industry.map(t => t.building!)].map(type => BUILDINGS[type]);
  const locks = original.map(def => def.unlock);
  try {
    // Exercise the fallback when even the group's starting tools are locked.
    Object.assign(BUILDINGS[BT.HOUSE], { unlock: 'Try another home.' });
    for (const tool of industry) Object.assign(BUILDINGS[tool.building!], { unlock: 'Build a road.' });
    assert.equal(menuChoice(homes, 'house', town).id, 'apartment');
    assert.equal(menuChoice(homes, 'tower', town).id, 'tower');
    const picture = menuChoice(industry, undefined, town);
    assert.equal(picture.id, 'factory');
    assert.equal(buildingLock(picture.building, town), 'Locked: Build a road.');
    assert.equal(buildingLock(picture.building, sandbox), '');
    const row = { tool: 'house', sx: x, sy: y, ex: x + 1, ey: y }, before = town.toSave();
    assert.equal(town.plan(row)?.reason, buildingLock(BT.HOUSE, town));
    assert.equal(town.commit(row), false);
    assert.deepEqual(town.toSave(), before);
    town.mode = 'sandbox';
    town.funds = 0;
    assert.ok(town.commit(row) && town.undo());
    town.settings.allBuildingsUnlocked = false;
    assert.equal(town.redo(), false);
    town.settings.allBuildingsUnlocked = true;
    assert.ok(town.redo());
  } finally {
    original.forEach((def, i) => Object.assign(def, { unlock: locks[i] }));
  }
});
