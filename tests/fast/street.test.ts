import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILDINGS, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { headline, NEWS_LIMIT, type StreetStory } from '../../src/core/news.ts';
import { checkSave, SAVE_VERSION } from '../../src/core/saves.ts';
import { exposedHomes, riotHome, updateRiot } from '../../src/core/street.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { SAVE_KEY, SaveSlot } from '../../src/storage.ts';
import { factoryRow, millStreet } from './fixtures/factory-row.ts';
import { firstTenant, firstVisit, streetStarts } from './fixtures/street-stories.ts';
import { use } from './lib/towns.ts';

function advance(town: Town, ticks: number) {
  for (let i = 0; i < ticks; i++) town.update(SIM_STEP, 1);
}

function reopen(town: Town) {
  const copy = new Town({ settings: town.settings }), saved = town.toSave();
  copy.fromSave(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(copy.toSave(), saved);
  return copy;
}

const reports = (town: Town, kind: StreetStory['kind']) => town.news.items.filter(i => i.kind === kind);

test('Budget: independent starts are located facts, with one Culture per occupied loft per subsequent close', () => {
  const { town, to, at, factory, office, ledger } = factoryRow();
  to(14);
  assert.equal(town.street.blocks[0].complaints, undefined);
  assert.equal(town.street.blocks[0].firstLoft, undefined);
  assert.equal(town.culture, 0);
  const roofs = exposedHomes(town, factory);
  assert.ok(roofs.includes(at(28, 23)) && !roofs.includes(at(29, 23)));
  assert.deepEqual(new Set(roofs), new Set([...town.world.buildings.values()].filter(b =>
    BUILDINGS[b.type].kind === 'res' && town.sim.factorsFor(b).poll > 0)));

  // News owners can use these exact keys and site IDs. Dates are the closing
  // month, and the marker survives loss of the original building.
  to(15);
  const { complaints, lofts } = streetStarts;
  assert.deepEqual(reports(town, 'complaints'), [complaints]);
  assert.equal(headline(complaints, town.name).includes('%'), false);
  assert.deepEqual(town.street.blocks[0].complaints, firstVisit);
  to(27);
  assert.equal(town.street.blocks[0].firstLoft, undefined);
  to(28);
  assert.deepEqual(reports(town, 'lofts'), [lofts]);
  assert.deepEqual(town.street.blocks[0].homes[0], firstTenant);
  assert.equal(town.culture, 0);
  to(32);
  assert.equal(town.culture, 4);
  const copy = reopen(town), before = copy.toSave();
  copy.update(70, 0);
  copy.endMonth(999);
  assert.deepEqual(copy.toSave(), before);
  advance(copy, TICKS_PER_MONTH);
  to(33);
  assert.equal(copy.culture, 6);
  assert.deepEqual(town.street, copy.street);
  assert.deepEqual(town.news, copy.news);
  assert.equal(ledger.months.length, 33);
  assert.ok(town.demolish(office.id));
  assert.deepEqual(reports(reopen(town), 'complaints'), [complaints]);
});

test('a demolished district cannot earn or replay after a month, log eviction and Undo', () => {
  const { town, factory, to } = factoryRow();
  to(32);
  const before = town.culture;
  assert.ok(town.demolish(factory.id));
  to(36);
  assert.equal(town.culture, before);
  assert.deepEqual(reopen(town).street.blocks, []);
  for (let i = 0; i < NEWS_LIMIT; i++) town.recordNews({ kind: 'note', text: 'Later news' });
  assert.ok(town.undo());
  to(37);
  assert.equal(town.culture, before + 2);
  const copy = reopen(town);
  advance(copy, 32 * TICKS_PER_MONTH);
  assert.deepEqual(reports(copy, 'lofts'), []);
  assert.deepEqual(reports(copy, 'complaints'), []);
});

test('overlapping plumes cannot award two lofts or two months of Culture to the same home', () => {
  const { town, to } = factoryRow();
  assert.ok(use(town, 'factory', 21, 23));
  to(50);
  const districts = town.street.blocks;
  assert.equal(districts.length, 2);
  assert.ok(districts[0].homes.some(a => districts[1].homes.some(b => b.homeId === a.homeId)));
  const ids = districts.flatMap(block => block.homes.filter(h => h.moved).map(h => h.homeId));
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length);
  const copy = reopen(town), earned = town.culture;
  advance(copy, TICKS_PER_MONTH);
  assert.equal(copy.culture - earned, ids.length);
});

test('one factory can get either, both or neither story; no fresh roll on load', () => {
  const { town } = factoryRow('sandbox');
  const start = town.toSave();
  // Seed 3's early complaint no longer opens. Seed 6 still gets a later
  // counter without artists; seed 4 keeps its artists without an early line.
  for (const [seed, complaints, lofts] of [[0, 0, 1], [3, 0, 0], [4, 0, 1], [6, 1, 0], [13, 0, 0], [243, 1, 1]]) {
    town.fromSave({ ...start, world: { ...start.world, seed } });
    advance(town, 9 * TICKS_PER_MONTH);
    town.fromSave(town.toSave());
    advance(town, 33 * TICKS_PER_MONTH);
    assert.equal(reports(town, 'complaints').length, complaints, `complaints, seed ${seed}`);
    assert.equal(reports(town, 'lofts').length, lofts, `lofts, seed ${seed}`);
    assert.equal(town.culture > 0, !!lofts);
  }
});

test('interruptions reset pending waits, late tenants wait their turn and dormant lofts earn nothing', () => {
  const { town, factory, at, office, to } = factoryRow();
  to(10);
  assert.ok(use(town, 'bulldoze', 21, 27, 22, 27));
  to(16);
  assert.equal(town.street.blocks.length, 0);
  assert.ok(town.undo() && town.demolish(office.id));
  to(19);
  assert.equal(town.street.blocks[0].homes[0].since, 17);
  to(48);
  assert.equal(reports(town, 'complaints').length, 0);
  assert.equal(reports(town, 'lofts').length, 1);
  assert.ok(use(town, 'house', 20, 23));
  to(54);
  const late = at(20, 23);
  assert.ok(late.occ > 0);
  assert.equal(town.street.blocks[0].homes.find(h => h.homeId === late.id)?.since, 49);
  assert.equal(town.street.blocks[0].homes.find(h => h.homeId === late.id)?.moved, undefined);
  const earned = town.culture;
  assert.ok(earned > 0 && town.demolish(factory.id));
  assert.deepEqual(reopen(town).street.blocks, []);
  assert.ok(town.undo());
  assert.equal(town.culture, earned);
  assert.ok(use(town, 'bulldoze', 21, 27, 22, 27));
  to(57);
  assert.equal(town.culture, earned);
  assert.equal(reopen(town).culture, earned);
});

test('real HUD plunge starts one riot near occupied homes, pauses, reloads and recovers without a penalty', () => {
  const t = millStreet();
  advance(t, 17);
  assert.ok(Math.round(t.sim.stats.happy!) >= 10);
  assert.equal(t.street.riot, false);
  const expected = t.funds;
  advance(t, 1);
  assert.ok(t.sim.stats.pop && Math.round(t.sim.stats.happy!) < 10);
  assert.equal(t.street.riot, true);
  const site = riotHome(t)!;
  assert.ok(site.occ > 0);
  const { riot } = streetStarts;
  assert.equal(riot.siteId, site.id);
  assert.deepEqual(reports(t, 'riot'), [riot]);
  assert.equal(t.funds, expected);
  const copy = reopen(t);
  copy.update(50, 0);
  advance(copy, 25);
  assert.deepEqual(reports(copy, 'riot'), [riot]);
  assert.ok(copy.demolish(copy.world.buildingAt(21, 26).id));
  assert.ok(use(copy, 'park', 21, 26, 22, 26));
  advance(copy, 12);
  assert.ok(Math.round(copy.sim.stats.happy!) >= 10);
  assert.equal(copy.street.riot, false);
  assert.deepEqual(reports(reopen(copy), 'riot'), [riot]);
});

test('only the rounded city reading below 10 counts; no local trigger, population floor or second recovery threshold', () => {
  const t = millStreet(), left: Building = t.world.buildingAt(21, 24), right: Building = t.world.buildingAt(22, 24);
  const sample = (a: number, b: number, occupants = 1) => {
    left.occ = right.occ = occupants;
    left.happy = a;
    right.happy = b;
    t.sim.refresh();
    const before = t.rng.toSave();
    updateRiot(t, t);
    assert.deepEqual(t.rng.toSave(), before);
    return t.street.riot;
  };
  assert.equal(sample(0, 0, 0), false);
  assert.equal(sample(0, 20), false);
  assert.equal(sample(9.5, 9.5), false);
  assert.equal(sample(9.49, 9.49), true);
  assert.equal(sample(9, 9), true);
  assert.equal(sample(10, 10), false);
  assert.equal(sample(0, 0), true);
  assert.equal(reports(t, 'riot').length, 2);
  assert.equal(sample(0, 0, 0), false);
  assert.ok(t.demolish(left.id) && t.demolish(right.id));
  assert.equal(t.sim.stats.happy, null);
  assert.equal(riotHome(t), null);
});

test('legacy v2-v5 have no inherited exposures, events or Culture, even on an established street', () => {
  const { town, to } = factoryRow();
  to(8);
  const { culture, street, cityHistory, ...beforeV6 } = town.toSave();
  for (const v of [2, 3, 4, 5]) {
    const old = structuredClone({ ...beforeV6, v });
    if (v < 5) for (const b of old.world.buildings) {
      if (b.house) { delete b.house; b.occ = Math.min(b.occ, 6); }
    }
    const t = new Town({ settings: town.settings });
    t.fromSave(v === 2 ? { ...old, news: { items: [], next: 1 } } : old);
    assert.equal(t.street.riot, false);
    assert.equal(t.street.blocks.length, 0);
    assert.equal(t.culture, 0);
    assert.equal(t.sim.tick, old.tick);
    assert.equal(t.funds, old.funds);
    assert.deepEqual(t.rng.toSave(), old.rng);
    assert.equal(t.toSave().cityHistory, undefined);
    advance(t, TICKS_PER_MONTH);
    assert.equal(t.street.blocks[0].homes[0].since, 9);
    const readings = t.toSave().cityHistory!;
    assert.equal(readings.started, old.tick);
    assert.deepEqual(readings.months.map(m => m.month), [8]);
  }
});

test('strict v6 refuses broken history and unknown facts before replacing a city or writing over its slot', () => {
  const { town, to } = factoryRow();
  to(33);
  const saved = town.toSave(), copy = reopen(town);
  assert.throws(() => copy.recordNews({ kind: 'riot' }), /street news site/);
  assert.throws(() => copy.recordNews({ kind: 'lofts' }, copy.world.buildingAt(16, 25)), /street news site/);
  const story = saved.news.items.findIndex(i => i.kind === 'lofts');
  for (const change of [
    (s: any) => delete s.street, (s: any) => delete s.culture, (s: any) => s.culture = -1,
    (s: any) => s.culture = 1.1, (s: any) => s.street.riot = 'false', (s: any) => s.street.odds = 1,
    (s: any) => s.street.blocks.push(s.street.blocks[0]), (s: any) => s.street.blocks[0].factoryId = 1,
    (s: any) => s.street.blocks[0].homes[0].since = 0, (s: any) => s.street.blocks[0].homes[0].moved = 50,
    (s: any) => s.street.blocks[0].homes.push(s.street.blocks[0].homes[0]),
    (s: any) => s.street.blocks[0].complaints.officeId = 2, (s: any) => s.street.blocks[0].complaints.opened = 0,
    (s: any) => s.news.items[story].kind = 'unknown', (s: any) => s.news.items[story].kind = 'complaints',
    (s: any) => delete s.news.items[story].siteId, (s: any) => s.news.items[story].reward = 1,
    (s: any) => { s.v = 5; delete s.street; delete s.culture; delete s.cityHistory; },
  ]) {
    const bad = structuredClone(saved);
    change(bad);
    assert.throws(() => copy.fromSave(bad), { kind: 'damaged' });
    assert.deepEqual(copy.toSave(), saved);
  }
  for (const [kind, data] of [
    ['damaged', { ...saved, street: {} }], ['damaged', { ...saved, cityHistory: {} }],
    ['newer', { ...saved, v: SAVE_VERSION + 1, cityHistory: {} }],
  ] as const) {
    const raw = JSON.stringify(data), store = new Map([[SAVE_KEY, raw]]);
    const slot = new SaveSlot({
      getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k),
    });
    assert.equal(slot.open(d => copy.fromSave(d)), kind);
    assert.equal(slot.write(town.toSave()), false);
    assert.equal(store.get(SAVE_KEY), raw);
  }
  assert.deepEqual(checkSave(saved).saved, saved);
});
