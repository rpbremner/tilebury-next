import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, BUILDINGS, DISTRICT_TYPES, FARM_NAMES, buildingLock, isPlot, type BuildingDef } from '../../src/core/catalog.ts';
import * as config from '../../src/core/config.js';
import { BASE_HAPPINESS, POINTS, effectNumbers } from '../../src/core/effects.ts';
import { ON_SHORE, World, treeDecoValue } from '../../src/core/world.js';
import { buildingCard, placementHint } from '../../src/ui/build-info.ts';
import { CATALOG_COPY, type ExpansionKey } from '../../src/ui/catalog-copy.ts';
import { Town } from '../../src/core/town.ts';
import { factoryRow } from './fixtures/factory-row.ts';
import { city } from './fixtures/sheep-trade.ts';
import { assertRules, budgetTown, findSite, Ledger, use } from './lib/towns.ts';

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
    else if (def.kind === 'art') assert.ok(!def.jobs && !def.needsStaff && !def.needsRoad, key);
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

test('the district cards use the catalog copy and every Services choice is on exactly one shelf', () => {
  const services = config.TOOL_GROUPS.find(g => g.id === 'services')!;
  const choices = services.shelves.flatMap(s => s.tools);
  assert.deepEqual(choices.map(t => t.id).sort(), services.tools.map(t => t.id).sort());
  assert.ok(services.shelves.every(s => s.tools.length && s.tools.every(t => t.shelf === s.id)));
  assert.deepEqual(services.shelves.find(s => s.id === 'public_art')!.tools.map(t => t.building),
    [BT.STREET_SCULPTURE, BT.SCULPTURE_GARDEN, BT.WIND_SCULPTURE, BT.MONUMENT, BT.FOUNTAIN, BT.LIGHT_FIELD]);
  const names = new Map(config.TOOL_GROUPS.map(g => [g.id as string, g.name]));
  for (const key of Object.keys(CATALOG_COPY) as ExpansionKey[]) {
    const copy = CATALOG_COPY[key], type = DISTRICT_TYPES[key], def: BuildingDef = BUILDINGS[type], card = buildingCard(def);
    assert.equal(config.TOOL_BY_ID[key].building, type);
    assert.equal(card.category, names.get(copy.family) ?? names.get('services'), key);
    assert.deepEqual([card.name, def.label, def.does, card.build], [copy.name, copy.label, copy.does, copy.build]);
    assert.ok(card.does.startsWith(copy.does));
    if (def.needsStaff) assert.match(card.facts, /jobs .*Needs a road and staff/);
    else assert.equal(card.facts, def.kind === 'res' ? `${def.residents} residents` : 'No road needed');
  }
});

test('Budget earns Village in play; the title and its tools survive a population loss and an old save', () => {
  const { town, to } = factoryRow();
  const drag = { tool: 'fireworks_plant', sx: 19, sy: 23, ex: 19, ey: 23 };
  const before = town.toSave(), lock = buildingLock(BT.FIREWORKS_PLANT, town);
  assert.match(lock, /Village.*250 residents/);
  assert.equal(town.plan(drag, true)?.label, lock);
  assert.equal(town.commit(drag), false);
  assert.deepEqual(town.toSave(), before);
  assert.equal(town.title.name, 'Hamlet');
  for (const t of config.TOOLS) {
    if (t.building && t.building <= BT.CANNERY) assert.equal(buildingLock(t.building, town), '', t.id);
  }
  to(2);
  assert.equal(town.reached, 250);
  assert.equal(town.title.name, 'Village');
  assert.equal(town.nextTitle?.residents, 1000);
  assert.ok(town.commit(drag) && town.undo() && town.redo() && town.undo());
  assert.ok(use(town, 'bulldoze', 0, 0, town.world.n - 1, town.world.n - 1));
  const { street, culture, cityHistory, ...old } = town.toSave();
  const copy = new Town();
  copy.fromSave({ ...old, v: 5 });
  copy.update(10, 0);
  assert.equal(copy.sim.figures.pop, 0);
  assert.equal(copy.title.name, 'Village');
  assert.deepEqual(copy.news, old.news);
  assert.ok(copy.commit(drag));
  assert.match(buildingLock(BT.FREIGHT_YARD, copy), /Town.*1,000 residents/);
  assert.match(buildingLock(BT.STREET_SCULPTURE, copy), /Culture/);
});

test('Sandbox opens ordinary tools only; Redo checks access but restoring an existing lot does not', () => {
  const town = new Town();
  town.newCity({ ...city, mode: 'sandbox' });
  const { x, y } = findSite(town, 4, 4);
  for (const t of config.TOOLS) {
    if (!t.building) continue;
    const lock = buildingLock(t.building, town);
    if (BUILDINGS[t.building].kind !== 'art') assert.equal(lock, '', t.id);
    else {
      assert.match(lock, /Culture/);
      assert.equal(use(town, t.id, x, y), false, t.id);
    }
  }
  assert.ok(use(town, 'optics_plant', x, y));
  const saved = town.toSave();
  assert.ok(town.undo());
  town.settings.allBuildingsUnlocked = false;
  assert.equal(town.redo(), false);
  assert.equal(town.world.buildings.size, 0);
  town.fromSave(saved);
  assert.ok(town.demolish(saved.world.buildings[0].id) && town.undo());
  assert.deepEqual(town.toSave(), saved);
  assert.match(buildingLock(BT.OPTICS_PLANT, town), /City.*5,000 residents/);
});

test('Public Art uses earned Culture, not exposure, current tenants, the clock or an art purchase', () => {
  const { town, to } = factoryRow();
  const drag = { tool: 'street_sculpture', sx: 19, sy: 24, ex: 19, ey: 24 };
  to(28);
  assert.equal(town.culture, 0);
  assert.match(town.plan(drag)?.reason ?? '', /Culture/);
  assert.equal(town.commit(drag), false);
  to(34);
  assert.equal(town.culture, 8);
  const lofts = town.street.blocks[0].homes.filter(h => h.moved);
  assert.ok(lofts.length);
  for (const h of lofts) assert.ok(town.demolish(h.homeId));
  to(35);
  const saved = town.toSave(), copy = new Town({ settings: town.settings });
  copy.fromSave(saved);
  copy.update(60, 0);
  assert.deepEqual(copy.toSave(), saved);
  assert.equal(copy.culture, 8);
  const { figures } = copy.sim, smoke = copy.sim.maps!.poll.slice();
  assert.ok(smoke.some(n => n > 0));
  assert.ok(copy.commit(drag) && copy.undo() && copy.redo());
  assert.equal(copy.funds, saved.funds - BUILDINGS[BT.STREET_SCULPTURE].cost);
  assert.equal(copy.culture, 8);
  assert.deepEqual(copy.sim.figures, figures);
  assert.deepEqual(copy.sim.maps!.poll, smoke);
  assert.match(buildingLock(BT.SCULPTURE_GARDEN, copy), /Culture/);
});

test('only buildable types have tools, each placing its own footprint at the catalog price', () => {
  const { town, to } = factoryRow(), reopened = new Town();
  to(42); // Real Culture and calendar for the Public Art saves.
  town.milestone = config.POP_MILESTONES.length;
  town.culture = BUILDINGS[BT.LIGHT_FIELD].requiredCulture;
  town.funds = 10 * Math.max(...Object.values(BUILDINGS).map(def => def.cost));
  const { x, y } = findSite(town, 4, 5);
  use(town, 'bulldoze', x, y, x + 3, y + 4);
  assert.ok(use(town, 'water', x, y + 4, x + 3, y + 4)); // The shore, for what stands on it.
  const missing = new Set<number>(Object.values(BT).filter(type => BUILDINGS[type].group !== null));
  for (const tool of config.TOOLS) {
    if (tool.building === undefined) continue;
    assert.ok(missing.delete(tool.building), `duplicate or unknown type for ${tool.id}`);
    const def: BuildingDef = BUILDINGS[tool.building], row = ON_SHORE.has(tool.building) ? y + 4 - def.size : y;
    assert.equal(config.TOOL_BY_ID[def.key], tool, def.key);
    const drag = { tool: def.key, sx: x, sy: row, ex: x, ey: row };
    const plan = town.plan(drag);
    assert.ok(plan && plan.count === 1 && !plan.bad, def.key);
    assert.equal(plan.type, tool.building, def.key);
    assert.equal(plan.kind, def.size === 1 && !def.placement ? 'rect' : 'single', def.key);
    assert.equal(plan.size, def.size, def.key);
    assert.equal(plan.cost, def.cost, def.key);
    assert.ok(town.commit(drag), def.key);
    reopened.fromSave(town.toSave());
    const b = reopened.world.buildingAt(x + def.size - 1, row + def.size - 1);
    assert.equal(b.type, tool.building, def.key);
    assert.equal(b.variant, plan.variant, def.key);
    assert.ok(town.undo(), def.key);
  }
  assert.deepEqual([...missing], []);
});

test('Crop and Livestock are sold by plot area, with no Sheep or outcome tool even in Sandbox', () => {
  const farms = config.TOOL_GROUPS.find(g => g.id === 'farms')!.tools.filter(t => isPlot(BUILDINGS[t.building!]));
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

test('a Fireworks Plant drag buys only the last lot, unlike a row of Machine Shops', () => {
  const { town, ledger } = budgetTown(), { x, y } = findSite(town, 3, 1), funds = town.funds;
  town.milestone = config.POP_MILESTONES.indexOf(250) + 1;
  assert.ok(use(town, 'fireworks_plant', x, y, x + 2, y));
  assert.equal(town.funds, funds - BUILDINGS[BT.FIREWORKS_PLANT].cost);
  assert.equal(town.world.buildings.size, 1);
  assert.equal(town.world.buildingAt(x + 2, y).type, BT.FIREWORKS_PLANT);
  assert.ok(town.undo() && use(town, 'machine_shop', x, y, x + 2, y));
  assert.equal(town.world.buildings.size, 3);
  assertRules(town, ledger, 'workshop row');
});

test('a Shipyard needs an entire unbridged shore at purchase, not forever after', () => {
  const { town, ledger } = budgetTown();
  town.milestone = config.POP_MILESTONES.indexOf(2500) + 1;
  const w = town.world = new World(48, 4242, 'river');
  const plot = { tool: 'shipyard', sx: 10, sy: 10, ex: 10, ey: 10 };
  const blocked = () => {
    const before = town.toSave(), plan = town.plan(plot, true)!;
    assert.equal(plan.reason, BUILDINGS[BT.SHIPYARD].build);
    assert.ok(plan.bad && !plan.ok && !plan.cost && !plan.count);
    assert.equal(town.commit(plot), false);
    assert.deepEqual(town.toSave(), before);
  };
  blocked();
  assert.ok(use(town, 'water', 14, 10, 14, 12) && use(town, 'water', 10, 9));
  blocked(); // Three on one side plus one on another.
  assert.ok(use(town, 'water', 14, 13) && use(town, 'road', 14, 11));
  blocked();
  assert.ok(town.undo());
  assert.equal(w.shipyardSide(10, 10), 1);
  assert.equal(town.plan(plot, true)?.cost, BUILDINGS[BT.SHIPYARD].cost);
  assert.ok(town.commit(plot) && town.undo() && town.redo());
  const id = w.buildingAt(13, 13).id;
  assert.ok(use(town, 'grass', 14, 11));
  assert.equal(w.shipyardSide(10, 10), -1);
  assert.ok(town.demolish(id) && town.undo());
  assertRules(town, ledger, 'filled shore');
  const saved = town.toSave();
  town.fromSave(saved);
  assert.deepEqual(town.toSave(), saved);
  assert.equal(town.world.buildingAt(10, 10).id, id);
});

test('parks preserve tree clusters but not rocks through placement, Undo, Redo and reopening', () => {
  for (const type of [BT.PARK, BT.TOWN_PLAZA, BT.SPORTS_FIELD, BT.WOODLAND_PARK]) {
    const { town, ledger } = budgetTown(), def = BUILDINGS[type];
    town.milestone = config.POP_MILESTONES.indexOf(1000) + 1;
    const w = town.world = new World(48, 4242, 'river');
    const tree = w.idx(10, 10), rock = w.idx(10 + def.size - 1, 10 + def.size - 1);
    w.deco[rock] = config.DECO_ROCK_MIN;
    w.deco[tree] = treeDecoValue(4, 3, 1);
    town.afterChange();
    const before = w.deco.slice(), nature = town.sim.maps!.nature.slice(), funds = town.funds;
    assert.ok(use(town, def.key, 10, 10));
    assert.equal(w.deco[tree], before[tree]);
    if (rock !== tree) assert.equal(w.deco[rock], 0);
    assert.deepEqual(town.sim.maps!.nature, nature);
    const placed = w.deco.slice();
    assert.ok(town.undo());
    assert.equal(town.funds, funds);
    assert.deepEqual(w.deco, before);
    assert.ok(town.redo());
    assert.deepEqual(w.deco, placed);
    assert.ok(town.demolish(w.bld[tree]));
    assert.deepEqual(w.deco, placed);
    assert.ok(town.undo());
    assert.ok(use(town, 'bulldoze', 10, 10, 10 + def.size - 1, 10 + def.size - 1));
    assert.deepEqual(w.deco, placed);
    assert.ok(town.undo());
    assert.deepEqual(w.deco, placed);
    assertRules(town, ledger, def.key);
    town.fromSave(town.toSave());
    assert.deepEqual(town.world.deco, placed);
    assert.equal(town.world.buildingAt(10, 10).type, type);
    assert.deepEqual(town.sim.maps!.nature, nature);
  }
});

test('placing a park over a burning tree ends the fire without leaving a refundable edit', () => {
  const { town } = budgetTown(), { x, y } = findSite(town, 1, 1);
  const i = town.world.idx(x, y);
  town.world.deco[i] = treeDecoValue(3, 1, 1);
  town.fires.igniteTree(i);
  assert.ok(use(town, 'park', x, y));
  assert.equal(town.fires.trees.size, 0);
  assert.equal(town.undo(), false);
  town.fromSave(town.toSave());
  assert.equal(town.world.buildingAt(x, y).type, BT.PARK);
});

test('new building IDs are not valid old lots, ruins or fire reports', () => {
  const { town } = budgetTown(), { x, y } = findSite(town, 1, 1);
  assert.ok(use(town, 'machine_shop', x, y));
  const { street, culture, cityHistory, ...old } = town.toSave();
  const site = old.world.buildings[0];
  for (const v of [4, 5]) {
    assert.throws(() => town.fromSave({ ...old, v }), { kind: 'damaged' });
    const world = { ...old.world, buildings: [{ ...site, type: BT.RUINS, variant: site.type }] };
    assert.throws(() => town.fromSave({ ...old, v, world }), { kind: 'damaged' });
    const empty = { ...old.world, buildings: [] };
    const report = { id: 1, kind: 'fire', month: 0, year: old.year, buildingType: site.type };
    const news = { next: 2, readThrough: 0, items: [report] };
    assert.throws(() => town.fromSave({ ...old, v, world: empty, news }), { kind: 'damaged' });
  }
});

test('the cards agree with the influence of each building on a neighboring House', () => {
  for (const type of Object.values(BT)) {
    const def: BuildingDef = BUILDINGS[type], card = buildingCard(def);
    assert.doesNotMatch(JSON.stringify(card), /\{\w+\}|undefined|\u2014|colour|centre|neighbour|flats|tower block/i);
    if (!def.group) continue;
    const numbers = effectNumbers(def);
    const { town } = budgetTown();
    town.milestone = config.POP_MILESTONES.length;
    town.culture = BUILDINGS[BT.LIGHT_FIELD].requiredCulture;
    // Bare, flat land isolates one source, with a road for the house and one for the station.
    const w = town.world = new World(48, 4242, 'river');
    const sim = town.sim, x = 20 + def.size, y = 20 + (def.size >> 1);
    if (ON_SHORE.has(type)) assert.ok(use(town, 'water', 20, 19, 19 + def.size, 19));
    w.addRoad(19, 20);
    // A newer park or civic place needs its staff to please anyone. They live out of its lights.
    const staffed = def.effects && def.jobs && (def.effects.map === 'shop' || type >= BT.STOREFRONT);
    if (type === BT.CEMENT_WORKS || staffed) {
      for (let i = 8; i < 19; i++) w.addRoad(i, 20);
      w.addBuilding(BT.APARTMENT, 7, 20, 0, 52);
    }
    w.addRoad(x + 1, y);
    const home = w.addBuilding(BT.HOUSE, x, y, 0, 0);
    const plan = town.plan({ tool: def.key, sx: 20, sy: 20, ex: 20, ey: 20 }, true);
    assert.ok(plan?.count);
    if (def.kind === 'service') assert.match(placementHint(plan, w), /1 building in range/);
    if (type === BT.PARK || type === BT.FACTORY) assert.match(placementHint(plan, w), /^1 home in /);
    else if ((def.kind === 'park' || def.kind === 'ind') && !def.effects) assert.equal(placementHint(plan, w), '', def.key);
    w.addBuilding(type, 20, 20, 0, def.jobs ?? def.residents ?? 0);
    sim.recompute();
    const exposure = sim.factorsFor(home).poll;
    if (exposure > 0) {
      assert.ok(def.effects?.map === 'poll');
      assert.equal(card.pollution, `Pollution output: ${def.effects.strength}${type === BT.CEMENT_WORKS ? ' while operating' : ''}`);
    } else assert.equal(card.pollution, 'Pollution output: 0', def.name);
    if (!numbers) continue;
    const factor = def.kind === 'service' ? def.cover : def.effects!.map;
    const delta = sim.factorsFor(home)[factor] * POINTS[factor];
    assert.equal(Math.round(Math.abs(delta)), numbers.closest, def.name);
    assert.match(card.does, new RegExp(`within ${numbers.reach} tiles`), def.name);
    assert.match(card.does, new RegExp(`up to ${numbers.closest} (happiness )?points`), def.name);
    const start = home.happy, view = sim.factorsFor(home).nature * POINTS.nature; // The shore is a view too.
    sim.step();
    assert.ok(Math.abs(home.happy - (start + (BASE_HAPPINESS + delta + view - start) * 0.3)) < 1e-6, def.name);

    // Check the whole boundary, not just one tile beside the source.
    const map = sim.maps![factor], center = 20 + def.size / 2;
    for (let i = 0; i < map.length; i++) {
      const distance = Math.hypot(i % w.n + 0.5 - center, Math.floor(i / w.n) + 0.5 - center);
      assert.equal(map[i] > 0, def.kind === 'service' ? distance < numbers.reach : distance <= numbers.reach, `${def.name} at ${distance}`);
      if (def.kind === 'service' && distance <= numbers.fullReach!) assert.equal(map[i], 1, def.name);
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

// Whose siting advice has to say what it depends on.
const NAMES: Readonly<Record<number, readonly number[]>> = {
  [BT.PUBLIC_POOL]: [BT.APARTMENT, BT.HOUSE], [BT.CANNERY]: [BT.ORCHARD, BT.FISH_FARM, BT.GREENHOUSE],
  [BT.COURTYARD]: [BT.SCHOOL, BT.LIBRARY], [BT.RETIREMENT]: [BT.CLINIC, BT.HOSPITAL],
  [BT.COMMUTER_TOWER]: [BT.BUS_DEPOT, BT.COACH_STATION, BT.METRO_STATION], [BT.GREENHOUSE]: [BT.OBSERVATORY],
  [BT.NIGHTCLUB]: [BT.POLICE], [BT.HOSPITAL]: [BT.RETIREMENT], [BT.UNIVERSITY]: [BT.OFFICE, BT.OPTICS_PLANT, BT.HOSPITAL],
};
test('building descriptions stand on their own, and siting advice names only what a place depends on', () => {
  for (const type of Object.values(BT)) {
    const def = BUILDINGS[type], { does, build } = buildingCard(def), named = NAMES[type] ?? [];
    for (const target of named) assert.ok(build.includes(BUILDINGS[target].name), `${def.name} siting: ${BUILDINGS[target].name}`);
    for (const other of Object.values(BT)) {
      const { name } = BUILDINGS[other];
      if (type === other) continue;
      assert.ok(!does.includes(name), `${def.name} mentions ${name}`);
      if (!named.includes(other)) assert.ok(!build.includes(name), `${def.name} siting: ${name}`);
    }
  }
});
