// Parks join into one lawn, and keep the wild trees on their lots in the picture without
// anything standing in them (sprites.js modelPark, districts/parks.ts, districts/groves.ts, the
// scene and the G5.3 appearance).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, isTreeDeco } from '../../src/core/config.js';
import { LIGHT_DAY, LOOK_BUILDING, LOOK_DECO, decoLook, lookFamily, lookType, lookVariant, makeLook, viewKey, viewSprite } from '../../src/core/look.ts';
import { Town } from '../../src/core/town.ts';
import { hexRgb, rgbCss } from '../../src/core/util.js';
import { treeDecoValue } from '../../src/core/world.js';
import { BuildingAppearance, districtArt } from '../../src/view/appearance.ts';
import { withArt } from '../../src/view/building-art.ts';
import { groveParts, makeGrove } from '../../src/view/districts/groves.ts';
import { DISTRICT_ART, STAGE } from '../../src/view/districts/index.ts';
import { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { FrameList, SPRITE } from '../../src/view/frame.ts';
import { HouseDriver } from '../../src/view/houses/house-sprites.ts';
import { Renderer } from '../../src/view/render.js';
import { Scene } from '../../src/view/scene.ts';
import { paintSprite } from '../../src/view/sprite-cache.ts';
import { PARK_WOODED } from '../../src/view/sprites.js';
import { marksOf, withCanvas } from './lib/canvas.ts';
import { findSite, marketStreet, use } from './lib/towns.ts';

function view(town: Town) {
  const particles = { add() { return null; }, burst() {} };
  const farms = new FarmDriver({ town, particles, nightFactor: () => 0 });
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return town.clock; }, particles });
  const appearance = new BuildingAppearance({ get world() { return town.world; }, get clock() { return town.clock; }, farms, houses, sim: town.sim });
  appearance.update(0);
  return appearance;
}

// The scene's records for the whole town, rotation 0.
function draw(town: Town, appearance: BuildingAppearance): FrameList {
  const { wtile, vh, bva, bvb } = Renderer.prototype, w = town.world, list = new FrameList();
  new Scene().emit({
    game: { world: w, clock: town.clock + 10, cars: { list: [] }, particles: { list: [] }, appearance },
    N: w.n, rot: 0, v: { T: 40, zk: 24.5 }, wtile, vh, bva, bvb, onScreen: () => true,
  }, { a0: 0, b0: 0, a1: w.n - 1, b1: w.n - 1 }, list);
  return list;
}

const TRUNK = rgbCss(hexRgb('#6b4a2f'));

test('a park\'s lawn or paving reaches past every edge of its lot, so that neighboring parks join', () => withCanvas(() => {
  const B = 64, looks: [string, number, number][] = [];
  for (let v = 0; v < 2 * PARK_WOODED; v++) looks.push([`Park ${v}`, makeLook(LOOK_BUILDING, BT.PARK, v, 1, 1, 0, 0), 1]);
  for (const key of ['town_plaza', 'sports_field', 'woodland_park'] as const) {
    for (let v = 0; v < DISTRICT_ART[key].variants; v++) {
      for (const stage of [STAGE.OPEN, STAGE.CLOSED]) looks.push([`${key} ${v} s${stage}`, districtArt.look(key, v, stage), DISTRICT_ART[key].size]);
    }
  }
  for (const [what, look, size] of looks) {
    for (let rot = 0; rot < 4; rot++) {
      const s = paintSprite(viewSprite(viewKey(look, rot), LIGHT_DAY), B), ground = marksOf(s)[0];
      // The lot's diamond on the sprite: its back corner at the anchor, size tiles across.
      const left = s.ax - size * B / 2, right = s.ax + size * B / 2, top = s.ay, bottom = s.ay + size * B / 2;
      assert.ok(ground.x0 < left - 0.4 && ground.x1 > right + 0.4 && ground.y0 < top - 0.2 && ground.y1 > bottom + 0.2,
        `${what} view ${rot}: ground [${ground.x0.toFixed(1)}, ${ground.y0.toFixed(1)}]-[${ground.x1.toFixed(1)}, ${ground.y1.toFixed(1)}] covers the lot [${left}, ${top}]-[${right}, ${bottom}]`);
    }
  }
}));

test('a Park keeps the wild trees on its lot standing on its lawn, with nothing of its own in them', () => withCanvas(() => {
  const { town, x, y } = marketStreet(), w = town.world, appearance = view(town);
  use(town, 'trees', x + 5, y + 2, x + 6, y + 2);
  use(town, 'bulldoze', x + 7, y + 2);
  const ghost = appearance.ghostLook(BT.PARK, x + 5, y + 2, 1);
  assert.ok(use(town, 'park', x + 5, y + 2, x + 7, y + 2));
  const wooded = w.buildingAt(x + 5, y + 2), bare = w.buildingAt(x + 7, y + 2), tile = w.idx(wooded.x, wooded.y);
  assert.ok(isTreeDeco(w.deco[tile]), 'the trees stay on the lot');
  assert.equal(lookVariant(ghost), 1 + PARK_WOODED, 'the ghost shows the wooded park');
  assert.equal(lookVariant(appearance.frameLook(wooded)), wooded.variant % PARK_WOODED + PARK_WOODED);
  assert.equal(lookVariant(appearance.frameLook(bare)), bare.variant % PARK_WOODED);
  // A wooded park leaves out its own trees (and its bench, fountain, pond and lamp).
  for (let style = 0; style < PARK_WOODED; style++) {
    const fills = (v: number) => marksOf(paintSprite(viewSprite(viewKey(makeLook(LOOK_BUILDING, BT.PARK, v, 1, 1, 0, 0), 0), LIGHT_DAY), 64)).map(m => m.style);
    assert.ok(fills(style).includes(TRUNK), `style ${style} plants trees`);
    assert.ok(!fills(style + PARK_WOODED).includes(TRUNK), `wooded style ${style} leaves room`);
  }
  // The scene draws the lot's own trees right after the park, on its diagonal.
  const list = draw(town, appearance), park = viewKey(appearance.frameLook(wooded), 0);
  let at = -1;
  for (let i = 0; i < list.count; i++) if (list.kind[i] === SPRITE && list.key[i] === park) at = i;
  assert.ok(at >= 0);
  assert.equal(list.key[at + 1], viewKey(decoLook(w.deco[tile]), 0));
  assert.equal(list.depth[at + 1], list.depth[at]);
  assert.ok(town.demolish(wooded.id));
  assert.ok(isTreeDeco(w.deco[tile]), 'clearing the park leaves its trees');
}));

test('a Woodland Park shows the wild trees where they stood, clear of its trail and pond, in place of its own', () => {
  // In the art's coordinates: a kept tree in open woods and one where the pond is.
  const grove = { trees: [{ x: 0.5, y: 0.5, kind: 1, s: 1, salt: 7 }, { x: 2.15, y: 1.95, kind: 0, s: 1, salt: 8 }] };
  for (const stage of [STAGE.OPEN, STAGE.EVENT]) {
    const own = DISTRICT_ART.woodland_park.model(0, stage), parts = groveParts(grove, 0, stage);
    const at = (x: number, y: number) => parts.filter(q => Math.abs((q.x0 + q.x1) / 2 - x) < 1e-9 && Math.abs((q.y0 + q.y1) / 2 - y) < 1e-9);
    assert.equal(at(0.5, 0.5).length, 1, 'the kept tree stands where it stood');
    assert.equal(at(2.15, 1.95).length, 0, 'not in the pond');
    const planted: [number, number][] = [];
    for (let k = 0; k < own.trees.length; k += 4) planted.push([own.trees[k], own.trees[k + 1]]);
    const gone = planted.filter(([x, y]) => x < 1 && y < 1);
    assert.ok(gone.length > 0 && gone.every(([x, y]) => at(x, y).length === 0), 'the art\'s trees on that tile give way');
    assert.ok(planted.filter(([x, y]) => x > 1.3 || y > 1.3).every(([x, y]) => at(x, y).length === 1), 'the rest of its woods stay');
  }

  // Through the appearance: trees planted, then the woods placed over them.
  const town = new Town();
  town.newCity({ name: 'Grove Row', size: 'small', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const appearance = view(town), w = town.world, { x, y } = findSite(town, 10, 4);
  use(town, 'trees', x, y, x + 3, y + 3);
  assert.ok(use(town, 'woodland_park', x, y));
  use(town, 'bulldoze', x + 5, y, x + 8, y + 3);
  assert.ok(use(town, 'woodland_park', x + 5, y));
  const woods = w.buildingAt(x, y), plain = w.buildingAt(x + 5, y), look = appearance.frameLook(woods);
  assert.ok(lookType(look) > 64 && lookType(appearance.frameLook(plain)) === BT.WOODLAND_PARK, 'a grove model only where trees stood');
  assert.equal(lookType(appearance.ghostLook(BT.WOODLAND_PARK, x, y, 0)), BT.WOODLAND_PARK, 'the ghost is the plain woods over the real trees');
  for (let rot = 0; rot < 4; rot++) {
    assert.deepEqual(appearance.viewBoxes(woods, rot), districtArt.geometry.viewBoxes(withArt(appearance.restingLook(woods), BT.WOODLAND_PARK), rot),
      'picking, the selection and shadows are the woodland\'s');
  }
  withCanvas(() => {
    const painted = marksOf(paintSprite(viewSprite(viewKey(look, 1), LIGHT_DAY), 48, appearance.artFor));
    assert.ok(painted.some(m => m.style === TRUNK));
  });
  // The scene draws no tree clusters of their own on the woods' tiles: the grove has them.
  const list = draw(town, appearance);
  for (let i = 0; i < list.count; i++) {
    if (list.kind[i] !== SPRITE || lookFamily(list.key[i]) !== LOOK_DECO) continue;
    const a = list.a[i], b = list.b[i];
    assert.ok(!(a >= x && a < x + 4 && b >= y && b < y + 4), `a tree cluster drawn at ${a},${b} under the woods`);
  }
  // The same trees and facing keep their grove across a reload.
  town.fromSave(town.toSave());
  assert.equal(appearance.frameLook(town.world.buildingAt(x, y)), look);
  assert.ok(makeGrove([[0, 0, treeDecoValue(2, 1, 0)]], 2, 4).trees.every(t => t.x > 3 && t.y > 3), 'turned with the facing');
});
