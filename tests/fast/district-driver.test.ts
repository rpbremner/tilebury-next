// District sites as their operations show them (src/view/districts/driver.ts through the
// G5.3 appearance): the stage for each operation state, lights, settling, geometry that follows
// the stage and reverses, the bursts of momentary events, and the stacks' puffs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, DISTRICT_TYPES } from '../../src/core/catalog.ts';
import { TERRAIN } from '../../src/core/config.js';
import { LIGHT_DARK, LIGHT_LIT, lookFacing, lookStage, lookType, lookVariant, viewKey } from '../../src/core/look.ts';
import type { SiteOperation } from '../../src/core/operations.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { BuildingAppearance } from '../../src/view/appearance.ts';
import { CROWDS, MOMENTS, OPERATION_STAGE, SETTLE, operationStage } from '../../src/view/districts/driver.ts';
import { DISTRICT_ART, DISTRICT_KEYS, STAGE, districtPlumes, type DistrictKey } from '../../src/view/districts/index.ts';
import { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { DUST, FLAME, FrameList, GLOW, SLICE, SMOKE, SPRITE } from '../../src/view/frame.ts';
import { HouseDriver } from '../../src/view/houses/house-sprites.ts';
import { Renderer } from '../../src/view/render.js';
import { Scene } from '../../src/view/scene.ts';
import { canning } from './fixtures/operations.ts';
import { marketStreet, use } from './lib/towns.ts';

const STATES: readonly SiteOperation['state'][] = ['closed', 'open', 'busy', 'event'];

function view(town: Town) {
  const time = { clock: 0, night: 0 };
  const particles = { add() { return null; }, burst() {} };
  const farms = new FarmDriver({ town, particles, nightFactor: () => time.night });
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return time.clock; }, particles });
  const appearance = new BuildingAppearance({
    get world() { return town.world; }, get clock() { return time.clock; }, farms, houses, sim: town.sim,
    nightFactor: () => time.night,
  });
  // Lets a quoted state show: the stage must hold for SETTLE seconds.
  const settle = () => {
    appearance.update(0);
    time.clock += SETTLE + 0.01;
    appearance.update(0);
  };
  const effects = (rot = 0) => {
    const n = town.world.n, list = new FrameList();
    appearance.prepare(n, rot, { a0: 0, b0: 0, a1: n - 1, b1: n - 1 });
    for (let d = 0; d <= 2 * n - 2; d++) appearance.emit(list, d);
    const kinds: number[] = [];
    for (let i = 0; i < list.count; i++) kinds.push(list.kind[i]);
    return { list, kinds };
  };
  return { appearance, time, settle, effects };
}

// Every district building on an open lot of a flat map, as stand-in records without the
// placement rules (a Shipyard has no water here), no staff and no wild trees.
function districtTown() {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'Operations Row', size: 'medium', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const w = town.world, sites = new Map<DistrictKey, Building>();
  for (const key of DISTRICT_KEYS) {
    const type = DISTRICT_TYPES[key], s = BUILDINGS[type].size;
    let placed: Building | null = null;
    for (let y = 2; y < w.n - s - 2 && !placed; y++) {
      for (let x = 2; x < w.n - s - 2 && !placed; x++) {
        let free = w.canPlace(type, x, y, s) === null;
        for (let j = -1; j <= s && free; j++) for (let i = -1; i <= s && free; i++) if (w.bld[w.idx(x + i, y + j)]) free = false;
        if (!free) continue;
        for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) w.deco[w.idx(x + i, y + j)] = 0;
        placed = w.addBuilding(type, x, y, 0, 0);
      }
    }
    assert.ok(placed, `room for ${key}`);
    sites.set(key, placed);
  }
  town.afterChange();
  town.sim.operations.clear(); // This art fixture supplies its own states.
  return { town, sites };
}

const quote = (town: Town, b: Building, state: SiteOperation['state']) => {
  town.sim.operations.set(b.id, { state, income: 0, potential: 0 });
};

test('each district site shows its operation: closed, open, busy and event are the art stages, lit unless closed', () => {
  const { town, sites } = districtTown(), { appearance, settle } = view(town);
  for (const [key, b] of sites) if (BUILDINGS[b.type].kind === 'res') sites.delete(key); // They have no operation.
  assert.deepEqual(OPERATION_STAGE, { closed: STAGE.CLOSED, open: STAGE.OPEN, busy: STAGE.BUSY, event: STAGE.EVENT });
  // With nothing quoted, parks and Public Art are open; a site that needs staff has none yet.
  for (const [key, b] of sites) {
    const staffed = 'jobs' in BUILDINGS[b.type];
    assert.equal(lookStage(appearance.restingLook(b)), staffed ? STAGE.CLOSED : STAGE.OPEN, key);
    assert.equal(appearance.frameLight(b), staffed ? LIGHT_DARK : LIGHT_LIT, key);
  }
  for (const state of STATES) {
    for (const b of sites.values()) quote(town, b, state);
    settle();
    for (const [key, b] of sites) {
      const rest = appearance.restingLook(b), frame = appearance.frameLook(b);
      assert.equal(lookStage(rest), OPERATION_STAGE[state], `${key} ${state}`);
      assert.equal(appearance.frameLight(b), state === 'closed' ? LIGHT_DARK : LIGHT_LIT, `${key} ${state} light`);
      // An industry's own event shows for a moment now and then while it works on a stage that
      // suits it, its own look between; a quoted event bursts with the busy look between.
      const moment = MOMENTS[key], stage: number = OPERATION_STAGE[state], shown = [stage];
      if (moment && (state === 'event' || moment.on.includes(stage))) shown.push(STAGE.EVENT, state === 'event' ? STAGE.BUSY : stage);
      // Works of art nobody runs have their busy hours while they're open.
      if (CROWDS[key] && stage === STAGE.OPEN) shown.push(STAGE.BUSY);
      assert.ok(shown.includes(lookStage(frame)), `${key} ${state} shows ${lookStage(frame)}`);
      if (shown.length === 1 && DISTRICT_ART[key].frames === 1) assert.equal(frame, rest, key);
      // The variant may also carry a scene from what's next door.
      assert.deepEqual([lookType(rest), lookVariant(rest) % DISTRICT_ART[key].variants, lookFacing(rest)],
        [b.type, 0, lookFacing(appearance.ghostLook(b.type, b.x, b.y, 0))], key);
      assert.deepEqual(appearance.viewBoxes(b, 1).length, DISTRICT_ART[key].massing(lookVariant(rest), OPERATION_STAGE[state]).length, `${key} picks the shown stage`);
    }
  }
  // The shared example: a Cannery busy beside its farm (with two farm trucks in now and then), and
  // closed once the road is cut.
  const cannery = sites.get('cannery')!;
  town.sim.operations.set(cannery.id, canning.connected);
  settle();
  assert.deepEqual([lookStage(appearance.restingLook(cannery)), appearance.frameLight(cannery)], [STAGE.BUSY, LIGHT_LIT]);
  assert.ok(([STAGE.BUSY, STAGE.EVENT] as number[]).includes(lookStage(appearance.frameLook(cannery))));
  town.sim.operations.set(cannery.id, canning.isolated);
  settle();
  assert.deepEqual([lookStage(appearance.frameLook(cannery)), appearance.frameLight(cannery)], [STAGE.CLOSED, LIGHT_DARK]);
});

test('a home is dark while empty, open while filling and busy once nearly full, and its moment comes round', () => {
  const { town, sites } = districtTown(), { appearance, settle } = view(town);
  const homes = [...sites].filter(([, b]) => BUILDINGS[b.type].kind === 'res');
  assert.ok(homes.length > 5);
  const rest = (b: Building) => lookStage(appearance.restingLook(b));
  for (const [share, stage] of [[0, STAGE.CLOSED], [0.4, STAGE.OPEN], [0.8, STAGE.OPEN], [0.9, STAGE.BUSY], [0.8, STAGE.BUSY], [0.7, STAGE.OPEN]] as const) {
    for (const [, b] of homes) b.occ = Math.round(BUILDINGS[b.type].residents! * share);
    settle();
    for (const [key, b] of homes) assert.equal(rest(b), stage, `${key} at ${share}`);
  }
  for (const [, b] of homes) b.occ = BUILDINGS[b.type].residents!;
  settle();
  const seen = new Map(homes.map(([key]) => [key, new Set<number>()]));
  for (let k = 0; k < 700; k++) {
    appearance.update(0.1);
    for (const [key, b] of homes) seen.get(key)!.add(lookStage(appearance.frameLook(b)));
  }
  for (const [key, stages] of seen) assert.deepEqual([...stages].sort(), [STAGE.BUSY, STAGE.EVENT], key);
});

test('without a quote, a staffed site opens with staff at work and never looks busy', () => {
  const { town, x, y, to } = marketStreet(), { appearance, settle } = view(town);
  assert.ok(use(town, 'machine_shop', x + 4, y));
  assert.ok(use(town, 'town_plaza', x + 3, y + 2));
  const shop = town.world.buildingAt(x + 4, y), plaza = town.world.buildingAt(x + 3, y + 2);
  assert.equal(operationStage(shop, undefined, town.sim.figures), STAGE.CLOSED);
  assert.equal(lookStage(appearance.frameLook(shop)), STAGE.CLOSED);
  to(2);
  assert.ok(shop.occ > 0, 'the shop has hired');
  town.sim.operations.clear(); // Specifically exercise the unquoted fallback.
  settle();
  assert.equal(lookStage(appearance.restingLook(shop)), STAGE.OPEN);
  assert.notEqual(lookStage(appearance.frameLook(shop)), STAGE.BUSY, 'a delivery now and then, never busy');
  assert.equal(appearance.frameLight(shop), LIGHT_LIT);
  assert.equal(lookStage(appearance.frameLook(plaza)), STAGE.OPEN);
  shop.fire = 1;
  settle();
  assert.equal(lookStage(appearance.frameLook(shop)), STAGE.CLOSED, 'nobody works in a fire');
  shop.fire = 0;
});

test('a stage shows once it holds; its geometry follows, is reshaped and reverses', () => {
  const { town, sites } = districtTown(), { appearance, settle, time } = view(town);
  const cannery = sites.get('cannery')!, version = town.world.version;
  for (const b of sites.values()) quote(town, b, 'open');
  settle();
  appearance.beginGround();
  const open = appearance.viewBoxes(cannery, 2);
  assert.equal(open.length, DISTRICT_ART.cannery.massing(0, STAGE.OPEN).length);
  // A reading that flickers to closed and back before it settles changes nothing.
  quote(town, cannery, 'closed');
  appearance.update(0);
  time.clock += SETTLE / 2;
  appearance.update(0);
  quote(town, cannery, 'open');
  time.clock += SETTLE;
  appearance.update(0);
  assert.equal(lookStage(appearance.frameLook(cannery)), STAGE.OPEN);
  assert.equal(appearance.pendingShapes, false);
  // Closed moves the massing (the truck leaves): one reshape for the shadows, picking follows.
  quote(town, cannery, 'closed');
  settle();
  assert.equal(lookStage(appearance.restingLook(cannery)), STAGE.CLOSED);
  assert.equal(appearance.viewBoxes(cannery, 2).length, DISTRICT_ART.cannery.massing(0, STAGE.CLOSED).length);
  const visited: number[] = [];
  assert.ok(appearance.consumeReshapes(version, b => visited.push(b.x)));
  assert.deepEqual(visited, [cannery.x]);
  // Busy brings back the open massing, a second reshape; open after busy needs none.
  quote(town, cannery, 'busy');
  settle();
  assert.ok(appearance.consumeReshapes(town.world.version, b => visited.push(b.x)));
  assert.deepEqual(visited, [cannery.x, cannery.x]);
  quote(town, cannery, 'open');
  settle();
  assert.equal(appearance.pendingShapes, false, 'open and busy share their massing');
  assert.equal(appearance.viewBoxes(cannery, 2), open, 'the same cached boxes as before');
  assert.equal(town.world.version, version, 'showing an operation never edits the town');
});

test('test shells and quarry blasts burst now and then during an event; stacks and vents puff while open', () => {
  const { town, sites } = districtTown(), { appearance, settle, effects, time } = view(town);
  const fireworks = sites.get('fireworks_plant')!, cement = sites.get('cement_works')!, cannery = sites.get('cannery')!;
  for (const b of sites.values()) quote(town, b, 'closed');
  settle();
  assert.deepEqual(effects().kinds, [], 'a closed town is still');
  quote(town, fireworks, 'event');
  quote(town, cement, 'event');
  quote(town, cannery, 'open');
  settle();
  time.clock += 2;   // past the fade in of a newly drawn site
  time.night = 1;
  const seen = { fireworks: new Set<number>(), cement: new Set<number>(), flame: 0, glow: 0, dust: 0 };
  for (let k = 0; k < 140; k++) {
    appearance.update(0.1);
    seen.fireworks.add(lookStage(appearance.frameLook(fireworks)));
    seen.cement.add(lookStage(appearance.frameLook(cement)));
    assert.equal(lookStage(appearance.restingLook(fireworks)), STAGE.EVENT, 'geometry keeps the event');
    const { kinds } = effects(k & 3);
    seen.flame += kinds.filter(x => x === FLAME).length;
    seen.glow += kinds.filter(x => x === GLOW).length;
    seen.dust += kinds.filter(x => x === DUST).length;
    assert.ok(kinds.includes(SMOKE), 'the cannery and the kiln puff');
  }
  assert.deepEqual([...seen.fireworks].sort(), [STAGE.BUSY, STAGE.EVENT]);
  assert.deepEqual([...seen.cement].sort(), [STAGE.BUSY, STAGE.EVENT]);
  assert.ok(seen.flame > 0 && seen.glow > 0 && seen.dust > 0, `launch ${seen.flame}, flash ${seen.glow}, blast ${seen.dust}`);
  // The kiln's smoke starts at the top of its stack, turned with the site.
  const stack = districtPlumes('cement_works', lookFacing(appearance.restingLook(cement)))[0];
  quote(town, fireworks, 'closed');
  quote(town, cannery, 'closed');
  quote(town, cement, 'open');
  settle();
  const { list } = effects();
  let low = Infinity;
  for (let i = 0; i < list.count; i++) if (list.kind[i] === SMOKE) low = Math.min(low, list.z[i]);
  assert.ok(low >= stack.z + 0.12 + cement.base * 0.3 - 1e-9, `smoke from the stack top, lowest ${low}`);
  time.night = 0;
});

test('industry shows its own event now and then while it works on a stage that suits it, never while closed or paused', () => {
  const { town, sites } = districtTown(), { appearance, settle, effects, time } = view(town);
  const industry = [...sites].filter(([key, b]) => MOMENTS[key] && BUILDINGS[b.type].kind === 'ind'), fireworks = sites.get('fireworks_plant')!;
  assert.deepEqual(industry.map(([key]) => key).sort(),
    ['cannery', 'cement_works', 'fireworks_plant', 'freight_yard', 'machine_shop', 'optics_plant', 'shipyard', 'wrecking_yard']);
  const { wtile, vh, bva, bvb } = Renderer.prototype, w = town.world;
  for (const state of ['closed', 'open', 'busy'] as const) {
    for (const [, b] of industry) quote(town, b, state);
    settle();
    time.clock += 2;   // past the fade in of a newly drawn site
    time.night = 1;
    const stage = OPERATION_STAGE[state], seen = new Map<DistrictKey, Set<number>>(), boxes = new Map<DistrictKey, unknown>();
    let launches = 0, drawn = 0;
    for (const [key, b] of industry) boxes.set(key, appearance.viewBoxes(b, 1));
    for (let k = 0; k < 600; k++) {   // a minute of game time: every moment comes round
      appearance.update(0.1);
      for (const [key, b] of industry) {
        if (!seen.has(key)) seen.set(key, new Set());
        seen.get(key)!.add(lookStage(appearance.frameLook(b)));
        assert.equal(lookStage(appearance.restingLook(b)), stage, `${key} ${state}: picking and shadows keep the stage`);
        assert.equal(appearance.viewBoxes(b, 1), boxes.get(key), `${key} ${state}: the same boxes`);
      }
      launches += effects().kinds.filter(x => x === FLAME).length;
      if (!drawn && lookStage(appearance.frameLook(fireworks)) === STAGE.EVENT) {
        // Both renderers draw the scene's records: the shown moment is the record's look.
        const list = new FrameList(), key = viewKey(appearance.frameLook(fireworks), 0);
        new Scene().emit({
          game: { world: w, clock: time.clock, cars: { list: [] }, particles: { list: [] }, appearance },
          N: w.n, rot: 0, v: { T: 40, zk: 24.5 }, wtile, vh, bva, bvb, onScreen: () => true,
        }, { a0: 0, b0: 0, a1: w.n - 1, b1: w.n - 1 }, list);
        for (let i = 0; i < list.count; i++) if (list.key[i] === key) drawn++;
      }
    }
    for (const [key] of industry) {
      const on = state !== 'closed' && MOMENTS[key]!.on.includes(stage);
      assert.deepEqual([...seen.get(key)!].sort(), on ? [stage, STAGE.EVENT].sort() : [stage], `${key} ${state}`);
    }
    if (state === 'closed') assert.equal(launches, 0, 'no shells over a closed plant');
    else assert.ok(launches > 0, `shells rise from a plant that is ${state}`);
    if (state !== 'closed') assert.ok(drawn > 0, `the scene draws the shell's burst while ${state}`);
  }
  // Paused (no game time passes), the moments hold still.
  const held = industry.map(([, b]) => appearance.frameLook(b));
  for (let k = 0; k < 20; k++) appearance.update(0);
  assert.deepEqual(industry.map(([, b]) => appearance.frameLook(b)), held);
  time.night = 0;
});

test('the scene draws each site in its light, every rotation', () => {
  const { town, sites } = districtTown(), { appearance, settle } = view(town);
  const museum = sites.get('city_museum')!, sculpture = sites.get('street_sculpture')!;
  quote(town, museum, 'busy');
  settle();
  const { wtile, vh, bva, bvb } = Renderer.prototype, w = town.world;
  for (let rot = 0; rot < 4; rot++) {
    const camera = {
      game: { world: w, clock: 1, cars: { list: [] }, particles: { list: [] }, appearance },
      N: w.n, rot, v: { T: 40, zk: 24.5 }, wtile, vh, bva, bvb, onScreen: () => true,
    };
    const list = new FrameList();
    new Scene().emit(camera, { a0: 0, b0: 0, a1: w.n - 1, b1: w.n - 1 }, list);
    const lights = new Map<number, Set<number>>();
    for (let i = 0; i < list.count; i++) {
      if (list.kind[i] !== SPRITE && list.kind[i] !== SLICE) continue;
      const type = lookType(list.key[i]);
      if (!lights.has(type)) lights.set(type, new Set());
      lights.get(type)!.add(list.light[i]);
    }
    assert.deepEqual([...lights.get(museum.type)!], [LIGHT_LIT], `rot ${rot}: the busy museum is lit`);
    assert.deepEqual([...lights.get(sculpture.type)!], [LIGHT_LIT], 'art with no quote is open');
    assert.deepEqual([...lights.get(BT.SHIPYARD)!], [LIGHT_DARK], 'the unstaffed yard is dark');
  }
});

test('the bank round a waterfront building\u2019s own water is painted with no other shore in view', () => {
  const { town } = districtTown(), w = town.world, { x, y, size } = [...w.buildings.values()].find(b => b.type === BT.FISH_FARM)!;
  for (let i = 0; i < size; i++) w.terrain[w.idx(x + i, y + size)] = TERRAIN.WATER;
  const filled: unknown[] = [], g = globalThis as { Path2D?: unknown };
  g.Path2D = class { moveTo() {} lineTo() {} closePath() {} };
  try {
    const { wtile, vh, ownWater, drawShore } = Renderer.prototype;
    drawShore.call({
      game: { world: w, clock: 0 }, N: w.n, rot: 0, foam: [], shoreEnds: [], wtile, vh, ownWater, onScreen: () => true,
      setIso() {}, tint: (hex: string) => hex, ctx: { fill: (path: unknown) => filled.push(path) },
    }, { a0: x, b0: y, a1: x + size - 1, b1: y + size - 1 }, 'banks', null);
  } finally { delete g.Path2D; }
  assert.equal(filled.length, 1);
});
