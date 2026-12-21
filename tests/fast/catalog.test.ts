import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, BUILDINGS, FARM_NAMES, type BuildingDef } from '../../src/core/catalog.ts';
import * as config from '../../src/core/config.js';
import { BASE_HAPPINESS, POINTS, effectNumbers } from '../../src/core/effects.ts';
import { World } from '../../src/core/world.js';
import { buildingCard, placementHint } from '../../src/ui/build-info.ts';
import { Town } from '../../src/core/town.ts';
import { city } from './fixtures/sheep-trade.ts';
import { assertRules, budgetTown, findSite, Ledger } from './lib/towns.ts';

test('saved type numbers resolve to the same buildings through config and the catalog', () => {
  assert.equal(config.BT, BT);
  assert.equal(config.BUILDINGS, BUILDINGS);
  // In save order, starting at 1, not toolbar order.
  const keys = [
    'house', 'apartment', 'shop', 'office', 'factory', 'park', 'townhall',
    'police', 'fire', 'tower', 'mall', 'stadium', 'ruins',
  ];
  keys.forEach((key, i) => assert.equal(config.BUILDINGS[i + 1].key, key));
  assert.equal(Object.keys(BUILDINGS).length, Object.keys(BT).length);
  for (const [constant, type] of Object.entries(BT)) {
    const def: BuildingDef = config.BUILDINGS[type], key = constant.toLowerCase();
    assert.equal(def.key, key);
    assert.ok(def.name.trim() && def.label.trim() && def.does.trim(), key);
    assert.equal(Boolean(def.build.trim()), def.group !== null, key);
    assert.ok(Number.isInteger(def.variants) && def.variants > 0 && def.height > 0, key);
    if (def.kind === 'res') assert.ok(def.residents > 0, key);
    else if (def.kind !== 'park' && def.kind !== 'ruins') assert.ok(def.jobs > 0, key);
    if (def.kind === 'service') assert.ok(def.radius > 0, key);
  }
});

test('Agriculture follows Homes in the build menu and offices stay in Commerce', () => {
  const groups = config.TOOL_GROUPS;
  assert.deepEqual(groups.slice(0, 4).map(g => g.name), ['Homes', 'Agriculture', 'Commerce', 'Industry']);
  assert.deepEqual(groups.flatMap(g => 'bar' in g ? [g.bar] : []), ['r', 'a', 'c', 'i']);
  assert.equal(groups[1].id, 'farms');
  assert.ok(groups[2].tools.some(t => t.building === BT.OFFICE));
});

test('only buildable types have tools, each planning its own footprint at the catalog price', () => {
  const { town } = budgetTown();
  const { x, y } = findSite(town, 4, 4);
  const missing = new Set<number>(Object.values(BT).filter(type => BUILDINGS[type].group !== null));
  for (const tool of config.TOOLS) {
    if (tool.building === undefined) continue;
    assert.ok(missing.delete(tool.building), `duplicate or unknown type for ${tool.id}`);
    const def = BUILDINGS[tool.building];
    assert.equal(config.TOOL_BY_ID[def.key], tool, def.key);
    const plan = town.plan({ tool: def.key, sx: x, sy: y, ex: x, ey: y });
    assert.ok(plan && plan.count === 1 && !plan.bad, def.key);
    assert.equal(plan.type, tool.building, def.key);
    assert.equal(plan.kind, def.size === 1 ? 'rect' : 'single', def.key);
    assert.equal(plan.size, def.size, def.key);
    assert.equal(plan.cost, def.cost, def.key);
  }
  assert.deepEqual([...missing], []);
});

test('only Crop and Livestock are sold, by plot area, with no Sheep or outcome tool even in Sandbox', () => {
  const farms = config.TOOL_GROUPS.find(g => g.id === 'farms')!.tools;
  assert.deepEqual(farms.map(t => t.id).sort(), [
    'crop_farm_2', 'crop_farm_3', 'crop_farm_4', 'livestock_farm_2', 'livestock_farm_3', 'livestock_farm_4',
  ]);
  for (const mode of ['budget', 'sandbox']) {
    const town = new Town();
    town.newCity({ ...city, mode });
    const ledger = new Ledger(town), { x, y } = findSite(town, 4, 4);
    const drag = (tool: string) => ({ tool, sx: x, sy: y, ex: x, ey: y });
    for (const t of farms) {
      const { size } = BUILDINGS[t.building!], before = town.funds;
      const paid = mode === 'budget' ? 100 * size * size : 0;
      assert.ok(town.commit(drag(t.id)));
      assert.equal(town.funds, before - paid);
      assert.equal(town.commit(drag(t.id)), false, 'occupied land');
      assert.ok(town.undo());
      assert.equal(town.funds, before);
      assert.ok(town.redo());
      assert.equal(town.funds, before - paid);
      assert.ok(town.undo());
      assertRules(town, ledger, `${mode} ${t.id}`);
    }
    const before = town.toSave(), events = ledger.events.length;
    for (const def of Object.values(BUILDINGS)) {
      if (def.kind !== 'outcome' && !(def.kind === 'farm' && def.focus === 'sheep')) continue;
      if (def.kind === 'farm') assert.ok(def.name.includes(FARM_NAMES.sheep));
      assert.equal(config.TOOL_BY_ID[def.key], undefined);
      assert.equal(town.plan(drag(def.key), true), null);
      assert.equal(town.commit(drag(def.key)), false, def.key);
    }
    assert.deepEqual(town.toSave(), before);
    assert.equal(ledger.events.length, events);
    assert.ok(town.redo(), 'a rejected tool must not clear the redo stack');
  }
});

test('the cards agree with the influence of each building on a neighboring House', () => {
  for (const type of Object.values(BT)) {
    const def: BuildingDef = BUILDINGS[type], card = buildingCard(def);
    assert.doesNotMatch(JSON.stringify(card), /\{\w+\}|undefined|\u2014|colour|centre|neighbour|flats|tower block/i);
    if (!def.group) continue;
    const numbers = effectNumbers(def);
    const { town } = budgetTown();
    // Bare, flat land isolates one source, with a road for the house and one for the station.
    const w = town.world = new World(48, 4242, 'river');
    const sim = town.sim, x = 20 + def.size, y = 20 + (def.size >> 1);
    w.addRoad(19, 20);
    w.addRoad(x + 1, y);
    const home = w.addBuilding(BT.HOUSE, x, y, 0, 0);
    const plan = town.plan({ tool: def.key, sx: 20, sy: 20, ex: 20, ey: 20 }, true);
    assert.ok(plan?.count);
    if (def.kind === 'service') assert.match(placementHint(plan, w), /1 building in range/);
    if (def.kind === 'park' || def.kind === 'ind') assert.match(placementHint(plan, w), /^1 home in /);
    w.addBuilding(type, 20, 20, 0, def.jobs ?? 0);
    sim.recompute();
    const exposure = sim.factorsFor(home).poll;
    if (exposure > 0) {
      assert.ok(def.effects?.map === 'poll');
      assert.equal(card.pollution, `Pollution output: ${def.effects.strength}`);
    } else assert.equal(card.pollution, 'Pollution output: 0', def.name);
    if (!numbers) continue;
    const factor = def.kind === 'service' ? def.cover : def.effects!.map;
    const delta = sim.factorsFor(home)[factor] * POINTS[factor];
    assert.equal(Math.round(Math.abs(delta)), numbers.closest, def.name);
    assert.match(card.does, new RegExp(`within ${numbers.reach} tiles`), def.name);
    assert.match(card.does, new RegExp(`up to ${numbers.closest} (happiness )?points`), def.name);
    const start = home.happy;
    sim.step();
    assert.ok(Math.abs(home.happy - (start + (BASE_HAPPINESS + delta - start) * 0.3)) < 1e-6, def.name);

    // Check the whole boundary, not just one tile beside the source.
    const map = sim.maps![factor], center = 20 + def.size / 2;
    for (let i = 0; i < map.length; i++) {
      const distance = Math.hypot(i % w.n + 0.5 - center, Math.floor(i / w.n) + 0.5 - center);
      assert.equal(map[i] > 0, def.needsStaff ? distance < numbers.reach : distance <= numbers.reach, `${def.name} at ${distance}`);
      if (def.needsStaff && distance <= numbers.fullReach!) assert.equal(map[i], 1, def.name);
    }
  }
});

test('a station preview counts multi-tile workplaces once and fire cover skips fireproof buildings', () => {
  const { town } = budgetTown();
  const w = town.world = new World(48, 4242, 'river');
  w.addBuilding(BT.FACTORY, 13, 10, 0, 0);
  w.addBuilding(BT.PARK, 15, 10, 0, 0);
  w.addBuilding(BT.OFFICE, 30, 10, 0, 0);
  const hint = (tool: string) => placementHint(town.plan({ tool, sx: 10, sy: 10, ex: 10, ey: 10 }, true)!, w);
  assert.match(hint('fire'), /1 building in range/);
  assert.match(hint('police'), /2 buildings in range/);
  assert.match(hint('factory'), /^0 homes/);
});

test('building descriptions stand on their own without naming another catalog item', () => {
  for (const def of Object.values(BUILDINGS)) {
    const { does, build } = buildingCard(def);
    for (const other of Object.values(BUILDINGS)) {
      if (def !== other) assert.ok(!`${does} ${build}`.includes(other.name), `${def.name} mentions ${other.name}`);
    }
  }
});
