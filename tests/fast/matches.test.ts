import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT } from '../../src/core/catalog.ts';
import { observeCity } from '../../src/core/city-history.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { taxChoices } from '../../src/core/economy.ts';
import { matchMood, stadiumUse, TICKET_PRICE } from '../../src/core/matches.ts';
import { checkSave, type SavedTown } from '../../src/core/saves.ts';
import { Town } from '../../src/core/town.ts';
import { channelReport, reportedSite } from '../../src/ui/news-report.ts';
import { civicTown } from './fixtures/civic.ts';
import { use } from './lib/towns.ts';

test('resident cars queue at real gates; a bottleneck costs admissions and a cut road stops play', t => {
  function run(access: 'both' | 'one' | 'none') {
    const { town, stadium, shop, to } = civicTown(), { cars, sim, world } = town;
    const scheduled = to(10);
    assert.equal(scheduled.stage, 'scheduled');
    const open = to(scheduled.opens);
    assert.equal(open.stage, 'arrivals');
    if (access !== 'both') assert.ok(use(town, 'bulldoze', 24, 25, 27, 25));
    if (access === 'none') assert.ok(use(town, 'bulldoze', 24, 20, 27, 20));
    const seats = new Set<number>();
    let waited = false;
    while (sim.tick < open.kickoff) {
      for (const c of cars.list) if (c.task?.kind === 'fan' && c.state === 'drive') {
        if (c.wait > 0) waited = true;
        if (seats.has(c.task.seat)) continue;
        seats.add(c.task.seat);
        const home = world.buildings.get(c.task.home);
        assert.equal(home.type, BT.APARTMENT);
        assert.ok(home.occ && home.roads.includes(c.path[0]));
        assert.ok(!c.emergency && c.cell >= 0 && cars.cells[c.cell] === c);
        assert.equal(c.dest, stadium.id);
        assert.ok(world.buildings.get(c.dest).roads.includes(c.path.at(-1)));
      }
      town.update(0.125, 1);
    }
    const match = to(open.kickoff);
    assert.ok(match.attendance <= seats.size);
    assert.equal(match.receipts, match.attendance * TICKET_PRICE);
    if (access === 'none') {
      assert.equal(match.stage, 'closed');
      assert.equal(match.receipts, 0);
      assert.ok(town.undo() && town.undo());
      assert.equal(to(open.fullTime).last, undefined, 'no match recreated after a missed kickoff');
      assert.ok(!town.news.items.some(i => i.kind === 'match'));
    } else {
      assert.equal(match.stage, 'match');
      assert.equal(match.target, open.target);
      assert.equal(sim.operations.get(stadium.id)?.state, 'event');
      if (access === 'both') {
        assert.equal(sim.operations.get(shop.id)?.partnerId, stadium.id);
        const shops = [...sim.operations.values()].filter(op => op.partnerId === stadium.id);
        assert.equal(shops.reduce((sum, op) => sum + op.served!, 0), match.attendance);
        town.settings.fires = true;
        town.fires.ignite(shop);
        assert.ok(!sim.operations.has(shop.id));
        town.fires.extinguishAll();
        town.settings.fires = false;
      }
      assert.equal(to(open.fullTime).last?.attendance, match.attendance, 'no late trips');
    }
    return { actual: match.attendance, issued: open.target, waited };
  }
  const both = run('both'), one = run('one'), none = run('none');
  t.diagnostic(JSON.stringify({ both, one, none }));
  assert.equal(both.issued, one.issued);
  assert.ok(both.actual > one.actual && one.actual > none.actual && one.waited);
});

test('the gate is operating income once, not tax, including a reload, listener save and Undo', () => {
  const { town, hall, stadium, shop, to } = civicTown();
  const open = to(32);
  assert.ok(hall.occ > 0 && open.attendance > 0 && open.attendance < open.target && !open.receipts);
  const arrivals = town.toSave();
  town.fromSave(arrivals);
  assert.deepEqual(town.toSave(), arrivals);
  assert.equal(to(32).attendance, open.attendance);
  const match = to(open.kickoff), { sim } = town;
  assert.ok(match.attendance >= open.attendance && match.attendance < match.target);
  const q = taxChoices(sim.figures).find(o => o.rate === 'high')!;
  assert.equal(q.operatingIncome, match.receipts);
  assert.ok(town.setTaxRate(q.rate));
  assert.equal(sim.figures.income, q.income);
  assert.ok(town.demolish(stadium.id));
  assert.equal(sim.figures.operatingIncome, 0);
  assert.ok(!sim.operations.has(shop.id));
  assert.ok(town.undo());
  assert.deepEqual(stadiumUse(town, stadium.id), match);
  assert.ok(town.demolish(shop.id) && town.undo());
  assert.equal(sim.operations.get(shop.id)?.state, 'busy');
  to(match.fullTime - 1);
  const saved = town.toSave(), before = town.funds;
  town.fromSave(JSON.parse(JSON.stringify(saved)));
  town.update(5, 0);
  assert.deepEqual(town.toSave(), saved);
  // The paid bill samples residents before movement. Full time refreshes
  // the forecast with the new population and no second gate.
  let closingIncome = 0;
  town.schedule.every(1, ({ figures, number }) => {
    if (number * TICKS_PER_MONTH !== match.fullTime) return;
    assert.equal(figures.operatingIncome, match.receipts);
    closingIncome = Math.round(figures.residentTaxes + figures.workerTaxes) + match.receipts;
  });
  let during: SavedTown | undefined, count = 0;
  town.on(e => {
    if (e.type !== 'news' || e.item.kind !== 'match') return;
    count++;
    town.endMonth(999);
    during = checkSave(town.toSave()).saved;
  });
  const after = to(match.fullTime), month = observeCity(town).report().months.at(-1)!;
  assert.equal(count, 1);
  assert.deepEqual(after.last, { kickoff: match.kickoff, result: 'win', target: match.target,
    attendance: match.attendance, receipts: match.receipts });
  assert.equal(month.net, town.funds - before);
  assert.equal(month.income, closingIncome);
  assert.equal(sim.figures.operatingIncome, 0);
  assert.ok(!sim.operations.has(shop.id));
  assert.ok(matchMood(town) > 0);
  const item = town.news.items.find(i => i.kind === 'match')!;
  assert.equal(reportedSite(town.world, item)?.id, stadium.id);
  for (const channel of [3, 6] as const) assert.equal(channelReport(item, town.name, channel).beat, 'sports');
  const copy = new Town({ settings: town.settings });
  copy.fromSave(during);
  copy.endMonth(999);
  assert.deepEqual(copy.news, town.news);
  assert.deepEqual(copy.toSave().cityHistory, town.toSave().cityHistory);
  assert.equal(copy.funds, town.funds);
  assert.ok(!town.undo(), 'settlement seals the purchase');
  assert.ok(town.demolish(stadium.id));
  assert.equal(reportedSite(town.world, item), null);
  copy.fromSave(town.toSave());
  assert.equal(matchMood(copy), matchMood(town));
  assert.ok(town.undo());
  to(match.fullTime + 2 * TICKS_PER_MONTH);
  assert.equal(matchMood(town), 0);
  assert.equal(count, 1);
  const next = to(after.kickoff);
  assert.deepEqual(next.last, after.last);
  assert.equal(next.stage, 'match');
  town.fromSave(town.toSave());
  to(next.fullTime);
  assert.equal(count, 2);
  checkSave(town.toSave());
});

test('a legacy Sandbox with two venues keeps both fixtures, results and traffic without a treasury', () => {
  const { town, stadium, to } = civicTown('sandbox');
  assert.ok(use(town, 'stadium', 24, 16));
  const other = town.world.buildingAt(24, 16).id;
  const { street, culture, ...old } = town.toSave();
  town.fromSave({ ...old, v: 5 });
  assert.equal(town.toSave().matches, undefined);
  const m = to(48);
  assert.ok(m.attendance > 0 && !m.receipts);
  assert.equal(stadiumUse(town, other)?.stage, 'match');
  assert.equal(town.matches.size, 2);
  town.fromSave(town.toSave());
  to(m.fullTime);
  const scores = town.news.items.filter(i => i.kind === 'match');
  assert.deepEqual(scores.map(i => i.siteId), [other, stadium.id]);
  assert.ok(scores.every(i => !i.receipts));
  assert.equal(observeCity(town).report().months.at(-1)!.income, null);
  assert.equal(town.funds, 0);
  const done = town.toSave();
  town.fromSave(done);
  assert.deepEqual(town.toSave(), done);
});

test('invalid fixture clocks, tickets, scores and reports never replace an open town', () => {
  const { town, stadium, to } = civicTown();
  function refuse(change: (save: any) => void) {
    const good = town.toSave(), bad = structuredClone(good);
    change(bad);
    assert.throws(() => town.fromSave(bad), { kind: 'damaged' });
    assert.deepEqual(town.toSave(), good);
  }
  to(32);
  refuse(s => s.matches.push(s.matches[0]));
  refuse(s => s.matches[0].siteId = 1);
  refuse(s => s.matches[0].current.attendance++);
  refuse(s => s.matches[0].current.kickoff += TICKS_PER_MONTH);
  refuse(s => s.matches[0].current.tickets[0] = stadium.id);
  to(48);
  refuse(s => s.matches[0].current.tickets = []);
  refuse(s => s.matches[0].current.receipts = 999);
  to(64);
  refuse(s => s.matches[0].last.attendance--);
  refuse(s => s.matches[0].last.result = 'loss');
  refuse(s => s.news.items.at(-1).receipts++);
  refuse(s => s.news.items.at(-1).month++);
  refuse(s => s.news.items.at(-1).siteId = 1);
});
