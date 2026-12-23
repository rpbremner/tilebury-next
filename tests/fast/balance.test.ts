import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assess, outcomes, score, type Option } from '../../bench/balance/choices.ts';
import { checkpoint, city, decision, month, newsSince, observeCloses, place, type Month } from '../../bench/balance/replay.ts';
import { at, BUILDABLE, projectName, projectsAt } from '../../bench/balance/sites.ts';
import { roles, pacing, tradeoffs } from '../../bench/balance/diagnostics.ts';
import { pathways } from '../../bench/balance/mayors.ts';
import { board, COLUMNS, exposedHomes, openingBudget, siteMenu } from '../../bench/balance/siting.ts';
import { budgetTown, findSite, Ledger, twoNetworkTown } from './lib/towns.ts';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import { POP_MILESTONES, TICKS_PER_MONTH } from '../../src/core/config.js';
import { SAVE_VERSION } from '../../src/core/saves.ts';
import { NEWS_LIMIT } from '../../src/core/news.ts';
import { Town } from '../../src/core/town.ts';

const thresholds = { residents: 6, workers: 8, happiness: 5, cash: 600 };
const wait: Option = { id: 'wait', residents: 60, workers: 24, happiness: 50, cash: 3000, affordable: true };

test('only a substantial, two-sided edge between useful, undominated projects counts', () => {
  const homes = { ...wait, id: 'homes', residents: 66 };
  const park = { ...wait, id: 'park', happiness: 55 };
  const both = { ...homes, id: 'both', happiness: 55 };
  const rate = (...opts: Option[]) => assess([wait, ...opts], 'budget', thresholds);
  assert.equal(rate().meaningful, false);
  assert.equal(rate(homes, { ...homes, id: 'copy' }).meaningful, false);
  assert.equal(rate(homes, { ...park, happiness: 54.99 }).meaningful, false);
  assert.equal(rate(homes, { ...park, residents: 61 }).meaningful, false);
  assert.equal(rate(homes, park).meaningful, true);
  assert.deepEqual(rate(homes, park, both).frontier, ['both']);
  assert.equal(rate(homes, park, both).meaningful, false);
});

test('affordability changes the menu; Sandbox also removes financial rewards', () => {
  const list = [wait, { ...wait, id: 'homes', residents: 70 }, { ...wait, id: 'shops', cash: 4000, affordable: false }];
  assert.equal(assess(list, 'budget', thresholds).meaningful, false);
  assert.equal(assess(list, 'unrestricted', thresholds).meaningful, true);
  assert.equal(assess(list, 'sandbox', thresholds).meaningful, false);
  assert.throws(() => assess(list, 'budget', { ...thresholds, happiness: 0 }), /Invalid minimum/);
  const locked = [wait, { ...list[1], lock: 'Requires a title' }];
  assert.deepEqual(assess(locked, 'unrestricted', thresholds).available, []);
  assert.deepEqual(assess(locked, 'sandbox', thresholds).available, ['homes']);
});

test('a partial drag cannot masquerade as a cheaper development', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = findSite(town, 3, 2);
  const home = { tool: 'house', sx: x, sy: y, ex: x, ey: y };
  place(town, ledger, [home]);
  const before = town.funds;
  assert.throws(() => place(town, ledger, [{ ...home, ex: x + 2 }]), /Cannot place full/);
  assert.equal(town.funds, before);
  assert.throws(() => month(town, ledger), /separate job markets/);
});

test('paired town replays repeat, charge every action and compare at the same month close', () => {
  const d = decision(4242, 'offices', 1, 2, true);
  assert.deepEqual(decision(4242, 'offices', 1, 2, true), d);
  const rows = outcomes(d, 2);
  const waitRow = rows.find(r => r.id === 'wait')!;
  const court = d.paths.find(p => p.id === 'court')!;
  const row = rows.find(r => r.id === 'court')!;
  assert.equal(court.affordable, false);
  assert.equal(row.tick, waitRow.tick);
  assert.ok(d.neighbors.length > 0 && row.nearby !== null && row.nearby >= 0 && row.nearby <= 100);
  assert.equal(row.cash, d.funds - court.actions.reduce((s, a) => s + a.cost, 0) + court.months[0].net + row.net);
  assert.ok(!assess(rows, 'budget', thresholds).available.includes(court.id));
  assert.ok(assess(rows, 'sandbox', thresholds).available.includes(court.id));
  const noProjects = { ...d, paths: d.paths.filter(p => p.id === 'wait') };
  const results = score([d, noProjects], 2, thresholds);
  assert.equal(results.opportunities, 2);
  assert.equal(results.budget, Number(assess(rows, 'budget', thresholds).meaningful));
  assert.throws(() => outcomes(d, 3), /horizon/);
});

test('observing the bill is passive; Undo and Redo change the forecast, not the paid month', () => {
  function replay(observe: boolean) {
    const { town, ledger, home } = twoNetworkTown();
    const closes: Month[] = [];
    const stop = observe && observeCloses(town, ledger, [home.id], m => closes.push(m));
    const before = town.funds;
    const x = home.x + 11;
    assert.ok(town.commit({ tool: 'road', sx: x, sy: home.y + 1, ex: x, ey: home.y + 5 }));
    const price = before - town.funds;
    const advance = () => { for (let i = 0; i < TICKS_PER_MONTH; i++) town.update(0.5, 1); };
    advance();
    const paid = town.funds;
    const rng = town.rng.toSave();
    assert.ok(town.undo());
    assert.equal(town.sim.figures.networks.length, 2);
    assert.equal(town.funds, paid + price);
    assert.deepEqual(town.rng.toSave(), rng);
    advance();
    const next = town.funds;
    assert.ok(town.redo());
    assert.equal(town.sim.figures.networks.length, 1);
    assert.equal(town.funds, next - price);
    assert.equal(ledger.expected, town.funds);
    if (stop) {
      stop();
      assert.deepEqual(closes.map(c => c.networks.length), [1, 2]);
      assert.deepEqual(closes.map(c => c.net), ledger.months.slice(-2).map(c => c.net));
    }
    return { saved: town.toSave(), figures: town.sim.figures, payments: ledger.months, funds: town.funds };
  }
  assert.deepEqual(replay(true), replay(false));
});

test('a reopened December closes exactly once with a fresh ledger in both modes', () => {
  for (const mode of ['budget', 'sandbox'] as const) {
    const t = city(42, mode, false);
    const { x, y } = findSite(t, 4, 2), drag = at(x, y);
    place(t, new Ledger(t), [drag('road', 0, 1, 3, 1), drag('house', 0, 0, 3, 0)]);
    for (let i = 1; i < 12 * TICKS_PER_MONTH; i++) t.update(0.5, 1);
    t.update(0.125, 1);
    const saved = t.toSave(), copy = new Town({ settings: t.settings });
    assert.equal(saved.v, SAVE_VERSION);
    copy.fromSave(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(copy.toSave(), saved);
    const ledger = new Ledger(copy), result = month(copy, ledger);
    assert.deepEqual([result.closedYear, result.closedMonth], [saved.year, 12]);
    assert.deepEqual([copy.month, copy.year, ledger.months.length], [0, saved.year + 1, 1]);
    assert.equal(copy.funds, saved.funds + (mode === 'budget' ? result.net : 0));
  }
});

test('the lab keeps the scheduled closing sample even if applying a rule refreshes the forecast', () => {
  const town = city(42, 'budget', false);
  const { x, y } = findSite(town, 5, 3), drag = at(x, y);
  const setup = new Ledger(town);
  place(town, setup, [drag('road', 0, 1, 4, 1), drag('apartment', 0, 0, 1, 0)]);
  setup.stop();
  const { street, culture, ...saved } = town.toSave();
  for (const b of saved.world.buildings) b.occ = 60;
  const old = { ...saved, v: 2, tick: 12 * TICKS_PER_MONTH - 1, month: 11,
    news: { next: 2, items: [{ id: 1, year: saved.year, month: 10, text: 'Earlier report', x, y }] } };
  town.fromSave(old);
  const start = checkpoint(town).saved;
  assert.equal(start.v, SAVE_VERSION);
  assert.deepEqual(start.news.items, [{ ...old.news.items[0], kind: 'note' }]);
  const ledger = new Ledger(town);
  let applied = 0;
  town.schedule.every(3, close => {
    const site = close.sites[0];
    return t => {
      applied++;
      assert.equal(t.funds, close.funds + close.net);
      t.recordNews({ kind: 'note', text: 'Quarter ended' }, site, close);
      assert.ok(t.commit(drag('park', 2, 0)));
    };
  });
  const result = month(town, ledger);
  assert.deepEqual([result.sequence, result.closedMonth, result.closedYear, result.reached], [12, 12, saved.year, 100]);
  assert.equal(town.sim.figures.upkeep - result.upkeep, BUILDINGS[BT.PARK].upkeep);
  assert.equal(town.funds, saved.funds + result.net - BUILDINGS[BT.PARK].cost);
  const reports = newsSince(ledger);
  assert.deepEqual(reports.records.map(r => [r.kind, r.id, r.month, r.year]),
    [['note', 2, 11, saved.year], ['milestone', 3, 11, saved.year]]);
  assert.equal(reports.records[0].siteId, town.world.buildingAt(x, y).id);
  assert.ok(town.undo() && town.redo());
  assert.deepEqual(newsSince(ledger), reports);
  town.news.readThrough = 2;
  const after = town.toSave();
  ledger.stop();
  town.fromSave(JSON.parse(JSON.stringify(after)));
  assert.deepEqual(town.toSave(), after);
  const next = new Ledger(town);
  assert.equal(month(town, next).sequence, 13);
  assert.deepEqual(newsSince(next).records, []);
  assert.equal(applied, 1);
});

test('the event trace retains every story after the bounded news log rolls over', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = findSite(town, 1, 1);
  place(town, ledger, [at(x, y)('house', 0, 0)]);
  const home = town.world.buildingAt(x, y);
  town.fires.ignite(home);
  const index = ledger.events.length;
  for (let i = 0; i < NEWS_LIMIT + 1; i++) town.recordNews({ kind: 'note', text: String(i) });
  const news = newsSince(ledger);
  assert.equal(news.records.length, NEWS_LIMIT + 2);
  assert.equal(news.retained, NEWS_LIMIT);
  assert.equal(news.records[0].kind, 'fire');
  assert.equal(news.records[0].siteId, home.id);
  assert.deepEqual(newsSince(ledger, index).records, news.records.slice(1));
  assert.deepEqual(town.news.items, news.records.slice(-NEWS_LIMIT));
});

test('the catalog menu offers every buildable type, using the current names and real prices', () => {
  const t = city(42, 'budget', false);
  t.milestone = POP_MILESTONES.indexOf(5000) + 1;
  t.culture = BUILDINGS[BT.FOUNTAIN].requiredCulture;
  const { x, y } = findSite(t, 4, 5);
  assert.ok(t.commit(at(x, y)('water', 0, 4, 3, 4))); // Include the required Shipyard frontage.
  const entries = projectsAt(x, y, 'catalog').filter(p => p.id !== 'wait');
  assert.deepEqual(entries.map(p => p.id), BUILDABLE.map(def => def.key));
  for (const type of [BT.SHEEP_FARM_2, BT.SHEEP_FARM_3, BT.SHEEP_FARM_4]) {
    const { key, name } = BUILDINGS[type];
    assert.equal(projectName(key), name, 'archived projects keep their names');
    assert.ok(!entries.some(p => p.id === key), 'new runs cannot place Sheep directly');
  }
  assert.equal(entries.find(p => p.id === 'tower')!.name, BUILDINGS[BT.TOWER].name);
  for (const [i, item] of entries.entries()) {
    const p = t.plan(item.actions[0]);
    assert.equal(p?.cost, BUILDABLE[i].cost);
    assert.equal(p?.size, BUILDABLE[i].size);
  }
});

test('a town-wide gain is not a gain for the same homes, and a bundle does not earn two roles', () => {
  const d = decision(4242, 'starter', 1, 1, false);
  const base = d.paths[0].months[0];
  const path = (id: string, residents: number, happiness: number, nearby: number | null) => {
    const p = d.paths.find(item => item.id === id)!;
    return { ...p, months: [{ ...base, residents, happiness, nearby }] };
  };
  const sample = { ...d, funds: 10000, paths: [
    path('wait', 100, 50, 50), path('office', 130, 45, 48),
    path('parks', 100, 60, 50), path('court', 100, 50, 60),
  ] };
  const rows = roles([sample], 1, 'budget', thresholds);
  assert.equal(rows.find(r => r.key === 'park')!.useful, 0);
  assert.equal(rows.find(r => r.key === 'apartment')!.tested, 0);
  assert.equal(rows.find(r => r.key === 'office')!.competitive, 1);
  const before = tradeoffs([sample], 1, 'budget', thresholds);
  assert.deepEqual([before.any, before.amenitiesOnly, before.bothPriced, before.withoutAmenities], [1, 1, 1, 0]);
  sample.paths[2].months[0].nearby = null;
  assert.equal(roles([sample], 1, 'budget', thresholds).find(r => r.key === 'office')!.comparable, 0);
});

test('a preferred-project shortage differs from a forced wait, including for an archived turn', () => {
  const [p] = pathways(4242, false, ['newcomer'], 1);
  const t = p.turns[0];
  assert.equal(t.reason, 'short');
  assert.ok(t.menu && t.menu.affordable > 0);
  assert.equal(pacing(p, 8).preferredWaitSeconds, 8);
  assert.equal(pacing(p, 8).forcedWaitSeconds, 0);
  t.menu.affordable = 0;
  assert.equal(pacing(p, 8).forcedWaitSeconds, 8);
  delete t.menu;
  assert.equal(pacing(p, 8).forcedWaitSeconds, null);
  const [starter] = pathways(4242, false, ['newcomer'], 1, 'starter');
  assert.ok(starter.initialCash > p.initialCash);
  assert.ok(pacing(starter, 8).openingCost < pacing(p, 8).openingCost);
  assert.equal(starter.turns[0].reason, 'built');
  for (const path of [p, starter]) {
    const preview = openingBudget(4242, path.openingType);
    assert.equal(preview.construction, pacing(path, 8).openingCost);
    assert.equal(preview.beforeFirstPayment + path.initial.net, path.initialCash);
  }
  assert.equal(openingBudget(4242, 'starter').treasury, openingBudget(4242, 'stress').treasury);
});

function planningTown() {
  const town = city(4242, 'budget', false, 'large');
  const ledger = new Ledger(town);
  const { x, y } = findSite(town, 26, 26);
  const { opening, lots } = board(x, y, 24);
  place(town, ledger, opening);
  // Save enough for both the remote factory and the housing that follows it.
  for (let i = 0; i < 18; i++) month(town, ledger);
  return { town, ledger, lots, drag: at(x, y) };
}

test('industry skips unsafe sites and pays all intervening roads; later housing respects the buffer', () => {
  const { town, ledger, lots } = planningTown();
  const before = town.toSave();
  assert.ok(!siteMenu(town, lots.slice(0, COLUMNS), new Set()).some(p => p.id === 'factory'));
  const factory = siteMenu(town, lots, new Set()).find(p => p.id === 'factory')!;
  assert.deepEqual(town.toSave(), before);
  assert.ok(factory.lot !== null && factory.lot >= COLUMNS);
  const cash = town.funds;
  const paid = place(town, ledger, factory.actions);
  assert.equal(town.funds, cash - factory.cost);
  assert.equal(paid.filter(a => a.tool === 'road').length, 3 * Math.floor(factory.lot / COLUMNS));
  assert.equal(exposedHomes(town), 0);
  const used = new Set([factory.lot]);
  const next = siteMenu(town, lots, used);
  const polluted = lots.filter(l => l.id !== factory.lot &&
    town.sim.factorsFor({ x: l.x + 1, y: l.y + 1, size: 1 }).poll > 0);
  assert.ok(polluted.length);
  assert.ok(!siteMenu(town, polluted, used).some(p => ['apartments', 'court', 'tower'].includes(p.id)));
  const homes = next.find(p => p.id === 'apartments')!;
  assert.ok(homes && !homes.actions.some(d => d.tool === 'road'));
  assert.ok(town.funds >= homes.cost);
  place(town, ledger, homes.actions);
  assert.equal(exposedHomes(town), 0);
});

test('the same close factory that a builder avoids remains possible as a deliberate stress case', () => {
  const { town, ledger, lots } = planningTown();
  const menu = siteMenu(town, [lots[0]], new Set());
  assert.ok(menu.some(o => o.id === 'office'));
  assert.ok(!menu.some(o => o.id === 'factory'));
  place(town, ledger, lots[0].projects.find(p => p.id === 'factory')!.actions);
  assert.ok(exposedHomes(town) > 0);
});

test('parks target actual residents and stop once they have full coverage', () => {
  const { town, ledger, lots, drag } = planningTown();
  const parks = siteMenu(town, lots.slice().reverse(), new Set()).find(p => p.id === 'parks')!;
  assert.ok(parks.lot !== null && parks.lot < COLUMNS);
  place(town, ledger, [drag('park', 1, 5, 12, 5)]);
  assert.ok(!siteMenu(town, lots, new Set([0, 1, 2, 3])).some(p => p.id === 'parks'));
});
