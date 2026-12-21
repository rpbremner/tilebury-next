import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, POP_MILESTONES } from '../../src/core/config.js';
import { buildingLook, lookFacing, lookFamily, lookLevel, lookStage, lookType, lookVariant } from '../../src/core/look.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { BuildingAppearance } from '../../src/view/appearance.ts';
import type { BuildingTreatment } from '../../src/view/building-art.ts';
import { withArt } from '../../src/view/building-art.ts';
import { frontFacing, STAGE as DISTRICT_STAGE } from '../../src/view/districts/index.ts';
import { withStage } from '../../src/view/districts/driver.ts';
import { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { ART, LOOK_ANIMAL, STAGE } from '../../src/view/farms/model.ts';
import { FrameList, SPRITE } from '../../src/view/frame.ts';
import { HouseDriver, type HouseSite } from '../../src/view/houses/house-sprites.ts';
import { Renderer } from '../../src/view/render.js';
import { spriteBounds } from '../../src/view/sprite-cache.ts';
import { marketStreet, use } from './lib/towns.ts';

function setup(town: Town) {
  const bursts: [number, number][] = [];
  const particles = { add() {}, burst(b: HouseSite, n: number) { bursts.push([b.id, n]); } };
  const farms = new FarmDriver({ town, particles, nightFactor: () => 1 });
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return town.clock; }, particles });
  const appearance = new BuildingAppearance({ get world() { return town.world; }, get clock() { return town.clock; }, farms, houses });
  appearance.update(0);
  return { appearance, bursts, farms, houses };
}

const facade: BuildingTreatment = {
  base: BT.HOUSE,
  paint(_p, _look, drawBase) { drawBase(); },
};

test('District Row: the real tools, ghosts, placed models and reopened town agree on the site', () => {
  const town = new Town();
  town.newCity({ name: 'District Row', size: 'small', style: 'island', relief: 'flat', mode: 'budget', seed: 243, year: 2031 });
  town.milestone = POP_MILESTONES.indexOf(2500) + 1; // Shipyard
  const { appearance } = setup(town), w = town.world;
  assert.ok(use(town, 'road', 13, 22, 30, 22));
  assert.ok(use(town, 'trees', 14, 18, 17, 21));
  assert.ok(use(town, 'water', 19, 17, 22, 17));
  assert.equal(w.canPlace(BT.CEMENT_WORKS, 25, 23), null, 'a hillside is optional');
  assert.equal(w.cementRiseSide(25, 23), -1);
  assert.ok(use(town, 'raise', 28, 27));
  assert.equal(w.cementRiseSide(25, 23), -1, 'a rise off the corner is not behind the quarry');
  assert.ok(town.undo());
  assert.ok(use(town, 'raise', 26, 27));
  assert.equal(w.cementRiseSide(25, 23), 2, 'the rear center rises above the pad');
  const sites = [
    [BT.WOODLAND_PARK, 14, 18, 2], [BT.SHIPYARD, 19, 18, 0],
    [BT.CEMENT_WORKS, 25, 23, 0], [BT.MACHINE_SHOP, 28, 23, 0],
  ] as const;
  const looks = new Map<number, number>();
  for (const [type, x, y, front] of sites) {
    const def = BUILDINGS[type], drag = { tool: def.key, sx: x, sy: y, ex: x, ey: y };
    const plan = town.plan(drag, true)!;
    assert.ok(plan.ok && !plan.bad, `${def.key}: ${plan.reason}`);
    const ghost = appearance.ghostLook(type, x, y, plan.variant!);
    assert.equal(lookFacing(ghost), frontFacing(front));
    assert.ok(town.commit(drag));
    const b = w.buildingAt(x, y);
    // The ghost's model, turned the same way. With no operation quoted yet, a site that needs
    // staff stays closed until it has some. The woods keep the trees planted here, in a grove
    // model of their own.
    const placed = withStage(ghost, 'jobs' in def ? DISTRICT_STAGE.CLOSED : DISTRICT_STAGE.OPEN), frame = appearance.frameLook(b);
    assert.equal(withArt(frame, lookType(placed)), placed);
    if (type === BT.WOODLAND_PARK) assert.ok(lookType(frame) > 64, 'a grove of the kept trees');
    else assert.equal(frame, placed);
    assert.equal(appearance.restingLook(b), frame);
    looks.set(b.id, frame);
  }
  const shop = w.buildingAt(28, 23), version = w.version;
  appearance.beginGround();
  assert.ok(use(town, 'road', 28, 24));
  assert.equal(lookFacing(appearance.ghostLook(shop.type, shop.x, shop.y, shop.variant)), frontFacing(2));
  const changed: number[] = [];
  assert.ok(appearance.consumeReshapes(version, b => changed.push(b.x)));
  assert.deepEqual(changed, [shop.x]);
  assert.equal(lookFacing(appearance.frameLook(shop)), frontFacing(2));
  assert.ok(town.undo());
  assert.equal(appearance.frameLook(shop), looks.get(shop.id));
  town.fromSave(town.toSave());
  for (const [id, look] of looks) assert.equal(appearance.restingLook(town.world.buildings.get(id)), look);
});

test('a facade follows the same House through promotion and decline without owning its level', () => {
  const { town, x, y, east, west, to } = marketStreet();
  assert.ok(use(town, 'shop', x + 9, y));
  to(5);
  const { appearance: a, bursts, houses } = setup(town);
  const { variant, born } = east, original = buildingLook(east), before = town.toSave();
  a.setTreatment(east, facade);
  const model = lookType(a.frameLook(east));
  assert.equal(BUILDINGS[model], undefined);
  a.setTreatment(west, facade);
  assert.equal(lookType(a.frameLook(west)), model, 'the treatment uses one model across sites');
  assert.deepEqual(town.toSave(), before);
  assert.equal(a.pendingShapes, false);
  assert.equal(a.ghostLook(BT.HOUSE, east.x, east.y, variant), original);
  function check(level: number) {
    const base = buildingLook(east), frame = a.frameLook(east);
    assert.equal(houses.look(east), base);
    assert.equal(a.restingLook(east), base);
    assert.deepEqual([lookType(frame), lookLevel(frame), lookVariant(frame)], [model, level, variant % 6]);
    assert.equal(a.artFor(frame).seed(frame), a.artFor(base).seed(base));
    assert.deepEqual(spriteBounds(frame, 64, a.artFor), spriteBounds(base, 64));
    assert.equal(a.shadowShapes(east, 2), houses.shadowShapes(east, 2));
    assert.equal(a.viewBoxes(east, 3), houses.viewBoxes(east, 3));
  }
  check(1);
  to(6);
  check(2);
  assert.ok(use(town, 'police', x + 2, y + 2) && use(town, 'fire', x + 5, y + 2));
  a.update(0);
  a.update(0);
  assert.ok(a.scaleY(east) < 1);
  to(19);
  a.update(0);
  check(3);
  assert.ok(town.demolish(town.world.buildingAt(x + 9, y).id));
  to(31);
  a.update(0);
  check(2);
  assert.deepEqual(bursts.filter(([id]) => id === east.id), [[east.id, 5], [east.id, 7]]);
  a.setTreatment(east, null);
  assert.notEqual(a.frameLook(east), original);
  assert.equal(a.frameLook(east), buildingLook(east));
  assert.deepEqual([east.born, east.variant], [born, variant]);
});

test('one ground diff includes both growths, but not a flock, dust reveal or launch', () => {
  const { town, west, x, y } = marketStreet(), w = town.world;
  const farm: Building = w.addBuilding(BT.SHEEP_FARM_2, x + 4, y - 1, 0, 2);
  const { appearance: a, farms } = setup(town);
  const renderer = { game: { appearance: a }, snapGround: Renderer.prototype.snapGround, diffGround: Renderer.prototype.diffGround };
  const s = renderer.snapGround(w);
  assert.equal(a.ghostLook(farm.type, farm.x, farm.y, 0), a.restingLook(farm));
  farm.farm = { ...farm.farm!, stage: 2 };
  west.house = { ...west.house!, level: 2 };
  w.version++;
  assert.deepEqual(renderer.diffGround(s, w), { x0: x, y0: y - 1, x1: x + 5, y1: y, landChanged: false, added: null });
  const shapes = a.shadowShapes(farm, 1);
  a.setTreatment(farm, { ...facade, base: ART.SHEEP_FARM });
  const painted = a.frameLook(farm);
  assert.equal(a.artFor(painted).geometry.shadowShapes(painted, 1), shapes);
  farms.cue({ type: 'flock', trip: { farmId: farm.id, partnerId: west.id, itemId: 'secondhand-fiddle' } });
  a.update(1);
  assert.equal(lookStage(a.frameLook(farm)), STAGE.FLOCK_AWAY);
  assert.equal(lookStage(a.restingLook(farm)), STAGE.GROWN);
  assert.equal(a.shadowShapes(farm, 1), shapes);
  const list = new FrameList();
  a.prepare(w.n, 1, { a0: 0, b0: 0, a1: w.n - 1, b1: w.n - 1 });
  for (let d = 0; d <= 2 * w.n - 2; d++) a.emit(list, d);
  assert.ok(list.key.subarray(0, list.count).some((key, i) => list.kind[i] === SPRITE && lookFamily(key) === LOOK_ANIMAL));
  assert.equal(renderer.diffGround(s, w), null);

  farm.type = BT.SPACE_CENTER_2;
  delete farm.farm;
  w.version++;
  assert.deepEqual(renderer.diffGround(s, w), { x0: x + 4, y0: y - 1, x1: x + 5, y1: y, landChanged: false, added: null });
  a.setTreatment(farm, { ...facade, base: ART.SPACE_CENTER });
  assert.equal(lookType(a.frameLook(farm)), ART.SHEEP_FARM);
  const pad = a.restingLook(farm), boxes = a.viewBoxes(farm, 2);
  assert.equal(lookType(pad), ART.SPACE_CENTER);
  town.update(2, 0);
  a.update(0);
  const center = a.frameLook(farm);
  assert.notEqual(lookType(center), lookType(painted));
  farms.cue({ type: 'launch', siteId: farm.id });
  assert.equal(lookType(a.frameLook(farm)), lookType(center));
  assert.notEqual(lookStage(a.frameLook(farm)), lookStage(pad));
  assert.equal(a.restingLook(farm), pad);
  assert.equal(a.viewBoxes(farm, 2), boxes);
  assert.equal(renderer.diffGround(s, w), null);
});

test('an architectural change on an ordinary building cannot leak to Undo or a loaded city', () => {
  const { town, x, y } = marketStreet();
  const { appearance: a } = setup(town);
  const shop: Building = town.world.buildingAt(x + 1, y);
  const raised: BuildingTreatment = {
    base: BT.SHOP, height: () => 1,
    massing: () => [[0.1, 0.1, 0.8, 0.8, 2]],
    paint(p) { p.box(0.1, 0.1, 0, 0.8, 0.8, 2, '#975733'); },
  };
  const save = town.toSave(), version = town.world.version;
  assert.throws(() => a.setTreatment(shop, facade), /does not match/);
  a.setTreatment(shop, { ...facade, base: BT.SHOP });
  const painted = a.frameLook(shop), geometry = a.artFor(painted).geometry;
  assert.equal(geometry.top(painted), a.top(shop));
  assert.equal(geometry.viewBoxes(painted, 3), a.viewBoxes(shop, 3));
  a.setTreatment(shop, raised);
  assert.equal(a.top(shop), 2);
  const frame = a.frameLook(shop);
  assert.notEqual(lookType(frame), lookType(painted));
  assert.ok(a.artFor(frame).height(frame) >= a.top(shop));
  assert.equal(town.world.version, version);
  const edits: number[] = [];
  assert.ok(a.consumeReshapes(version, b => edits.push(b.x)));
  assert.deepEqual(edits, [shop.x]);
  assert.ok(town.demolish(shop.id) && town.undo());
  a.update(0);
  const replacement = town.world.buildings.get(shop.id);
  assert.ok(a.pendingShapes, 'the ID grid is unchanged after Undo but the raised roof is gone');
  assert.equal(a.restingLook(replacement), buildingLook(shop));
  a.setTreatment(replacement, raised);
  assert.equal(a.frameLook(replacement), frame);
  town.fromSave(save);
  a.update(0);
  assert.equal(a.pendingShapes, false);
  const loaded = town.world.buildings.get(shop.id);
  assert.equal(a.frameLook(loaded), buildingLook(shop));
  a.setTreatment(loaded, { ...raised, massing: () => [[0, 0, 1, 1, 10]] });
  assert.throws(() => a.shadowShapes(loaded, 0), /outside camera bounds/);
});
