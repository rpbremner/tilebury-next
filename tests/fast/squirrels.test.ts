import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { checkSave, type SavedTown } from '../../src/core/saves.ts';
import { TRAFFIC_HEAVY } from '../../src/core/sim.js';
import { updateRiot } from '../../src/core/street.ts';
import { Town } from '../../src/core/town.ts';
import { channelReport } from '../../src/ui/news-report.ts';
import { civicTown, releaseSquirrels, squirrelTrial } from './fixtures/civic.ts';
import { use } from './lib/towns.ts';

test('only ordinary traffic slows on the marked roads; the local dip never alters the underlying town', () => {
  const { town, to, park } = civicTown();
  to(80);
  assert.ok(use(town, 'house', 30, 26));
  const { sim, world, cars } = town, home = world.buildingAt(22, 19), far = world.buildingAt(30, 26);
  const before = town.toSave(), version = world.version, figures = sim.figures, happy = sim.stats.happy!;
  assert.ok(releaseSquirrels(town) && !releaseSquirrels(town));
  const visit = town.squirrels!;
  assert.equal(visit.parkId, park.id);
  assert.ok(visit.tiles.includes(world.idx(22, 20)) && visit.tiles.every(i => world.road[i]));
  assert.equal(world.version, version);
  assert.equal(sim.figures, figures);
  assert.ok(sim.happiness(home) < home.happy && sim.stats.happy! < happy);
  assert.equal(sim.overlayValue('happy', sim.centre(home)), sim.happiness(home) / 100);
  assert.equal(sim.happiness(far), far.happy);
  town.update(80, 0);
  assert.deepEqual(town.toSave(), { ...before, news: town.news, squirrels: visit });

  function distance(kind: string) {
    cars.clear();
    const c = cars.launch(kind, home, world.buildingAt(21, 19), kind === 'fire');
    assert.ok(c && visit.tiles.includes(c.path[0]));
    c.speed = 1;
    const start = c.t;
    cars.step(c, 0.1, null);
    return c.t - start;
  }
  const slowed = distance('car'), patrol = distance('police');
  assert.ok(slowed > 0 && slowed < patrol);
  assert.equal(distance('fire'), patrol);
  town.setOddEvents(false);
  assert.equal(distance('car'), patrol);
  assert.equal(sim.stats.happy, happy);
  assert.ok(!town.squirrels && !releaseSquirrels(town));
  assert.deepEqual(town.world.serialize(), before.world);
  assert.deepEqual(town.fires.toSave(), before.fires);
  assert.equal(town.funds, before.funds);
  town.setOddEvents(true);
  assert.ok(releaseSquirrels(town));
  for (const b of world.buildings.values()) b.happy = 11;
  sim.refresh();
  assert.equal(Math.round(sim.stats.happy!), 10);
  updateRiot(town, town);
  assert.equal(town.street.riot, false);
  for (const b of world.buildings.values()) b.happy = 9;
  sim.refresh();
  updateRiot(town, town);
  assert.ok(town.street.riot && Math.round(sim.stats.happy!) < 10);
});

test('slowing passing cars does not manufacture a heavy-traffic penalty on Park Street', () => {
  const quiet = civicTown(), visit = squirrelTrial();
  const roads = visit.town.squirrels!.tiles;
  quiet.to(visit.town.sim.tick);
  for (const street of [quiet, visit]) {
    const { town, to } = street;
    let peak = 0;
    while (town.sim.tick < 111) {
      to(town.sim.tick + 1);
      for (const tile of roads) peak = Math.max(peak, town.sim.maps!.traffic[tile]);
    }
    assert.ok(peak > 0 && peak < TRAFFIC_HEAVY);
  }
  assert.ok(Math.abs(quiet.town.sim.usualHappy! - visit.town.sim.usualHappy!) < 1);
});

test('a calendar visit saves on its first notice, survives pause, then ends once even without fires', () => {
  const { town, to } = civicTown();
  const notices: SavedTown[] = [];
  town.on(e => {
    if (e.type !== 'news' || (e.item.kind !== 'squirrels' && e.item.kind !== 'squirrelsGone')) return;
    town.endMonth(999);
    notices.push(checkSave(town.toSave()).saved);
    for (const channel of [3, 6] as const) assert.equal(channelReport(e.item, town.name, channel).beat, 'odd');
  });
  to(40 * TICKS_PER_MONTH);
  assert.equal(notices.length, 0, 'no visit in the first three years');
  to(50 * TICKS_PER_MONTH);
  assert.equal(notices.length, 2);
  const [start, end] = notices, active = start.squirrels!;
  const probe = civicTown();
  probe.to(active.started);
  assert.equal(start.cityHistory!.months.at(-1)!.happy, probe.town.sim.usualHappy);
  probe.to(active.ends);
  assert.ok(end.cityHistory!.months.at(-1)!.happy! < probe.town.sim.usualHappy!);
  assert.equal(active.ends, end.tick);
  assert.equal(end.squirrels, undefined);
  const copy = new Town({ settings: { fires: false, dayNight: true } });
  copy.fromSave(start);
  copy.update(120, 0);
  assert.deepEqual(copy.toSave(), start);
  assert.notEqual(copy.squirrels?.tiles, active.tiles);
  while (copy.sim.tick < active.ends) copy.update(0.125, 4);
  assert.equal(copy.squirrels, null);
  const facts = (t: Town) => t.news.items.filter(i => i.kind === 'squirrels' || i.kind === 'squirrelsGone');
  assert.deepEqual(facts(copy), facts(town));
  copy.fromSave(end);
  copy.endMonth(999);
  assert.deepEqual(copy.toSave(), end);
  const off = new Town({ settings: { fires: true, dayNight: true, oddEvents: false } });
  off.fromSave(start);
  assert.equal(off.squirrels, null);
  assert.deepEqual(off.news, start.news);
  assert.ok(off.settings.fires);
});

test('switch-off, losing a marked road or clearing the park ends the visit even while paused', () => {
  for (const cause of ['disabled', 'street', 'park']) {
    const { town, park } = squirrelTrial();
    const first = town.squirrels!, road = first.tiles[0], n = town.world.n;
    town.on(() => checkSave(town.toSave()));
    if (cause === 'disabled') town.settings.oddEvents = false;
    if (cause === 'park') {
      assert.ok(town.demolish(park.id));
      assert.ok(!releaseSquirrels(town));
    }
    if (cause === 'street') assert.ok(use(town, 'bulldoze', road % n, Math.floor(road / n)));
    town.update(21, 0);
    assert.equal(town.sim.tick, first.started);
    assert.equal(town.squirrels, null);
    if (cause !== 'disabled') assert.ok(town.undo());
    assert.equal(town.squirrels, null);
    assert.equal(town.news.items.filter(i => i.kind === 'squirrelsGone').length, 1);
    if (cause === 'street') assert.ok(channelReport(town.news.items.at(-1)!, town.name, 3).plain);
    town.setOddEvents(true);
    assert.ok(releaseSquirrels(town));
    assert.deepEqual(town.squirrels, first);
  }
});

test('the active visit requires intact local roads, a real park, bounded clock and a matching fact', () => {
  const { town, hall } = squirrelTrial(), good = town.toSave();
  assert.throws(() => town.recordNews({ kind: 'squirrels' }, hall), /civic news site/);
  const damage: ((s: any) => void)[] = [
    s => s.squirrels.parkId = hall.id, s => s.squirrels.tiles = [], s => s.squirrels.tiles.push(s.squirrels.tiles[0]),
    s => s.squirrels.tiles[1] = 25 * 48 + 21, s => s.squirrels.tiles[0] = 21 * 48 + 22,
    s => s.squirrels.ends++, s => s.squirrels.started++, s => s.squirrels.cost = 500,
    s => s.news.items.at(-1).siteId = hall.id, s => s.news.items.at(-1).damage = 1,
  ];
  for (const change of damage) {
    const bad = structuredClone(good);
    change(bad);
    assert.throws(() => town.fromSave(bad), { kind: 'damaged' });
    assert.deepEqual(town.toSave(), good);
  }
});
