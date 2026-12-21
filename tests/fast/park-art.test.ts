// Parks join into one lawn, and keep the wild trees on their lots in the picture without
// anything standing in them (sprites.js modelPark, districts/parks.ts, districts/groves.ts, the
// scene and the G5.3 appearance).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, HEIGHT_STEP, LAND_Z, isTreeDeco } from '../../src/core/config.js';
import {
  LIGHT_DAY, LOOK_BUILDING, LOOK_DECO, decoLook, lookFacing, lookFamily, lookType, lookVariant, makeLook, viewKey, viewSprite,
} from '../../src/core/look.ts';
import { Town } from '../../src/core/town.ts';
import { hexRgb, rgbCss, unrotX, unrotY } from '../../src/core/util.js';
import { BuildingAppearance, districtArt } from '../../src/view/appearance.ts';
import { FLOOR, FLOOR_LOOK, PIECES, pieceLook, woodsPieces } from '../../src/view/districts/groves.ts';
import { DISTRICT_ART, STAGE } from '../../src/view/districts/index.ts';
import { woodlandRoom } from '../../src/view/districts/parks.ts';
import { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { FrameList, SLICE, SPRITE } from '../../src/view/frame.ts';
import { HouseDriver } from '../../src/view/houses/house-sprites.ts';
import { Renderer } from '../../src/view/render.js';
import { Scene } from '../../src/view/scene.ts';
import { paintSprite } from '../../src/view/sprite-cache.ts';
import { PARK_WOODED, treeCluster } from '../../src/view/sprites.js';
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

// The scene's records for the whole town.
function draw(town: Town, appearance: BuildingAppearance, rot = 0): FrameList {
  const { wtile, vh, bva, bvb } = Renderer.prototype, w = town.world, list = new FrameList();
  new Scene().emit({
    game: { world: w, clock: town.clock + 10, cars: { list: [] }, particles: { list: [] }, appearance },
    N: w.n, rot, v: { T: 40, zk: 24.5 }, wtile, vh, bva, bvb, onScreen: () => true,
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

test('a Woodland Park shows the wild trees where they stood, from sprites every wooded woodland shares', () => withCanvas(() => {
  const town = new Town();
  town.newCity({ name: 'Grove Row', size: 'small', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const appearance = view(town), w = town.world, { x, y } = findSite(town, 15, 4), n = w.n;
  const lot = (x0: number) => Array.from({ length: 16 }, (_, k) => w.deco[w.idx(x0 + (k & 3), y + (k >> 2))]);
  use(town, 'trees', x, y, x + 3, y + 3);
  use(town, 'trees', x + 10, y + 1, x + 11, y + 2);
  const trees = lot(x), some = lot(x + 10);
  assert.ok(use(town, 'woodland_park', x, y));
  use(town, 'bulldoze', x + 5, y, x + 8, y + 3);
  assert.ok(use(town, 'woodland_park', x + 5, y));
  assert.ok(use(town, 'woodland_park', x + 10, y));
  const woods = w.buildingAt(x, y), plain = w.buildingAt(x + 5, y), edge = w.buildingAt(x + 10, y);
  assert.deepEqual([lot(x), lot(x + 10)], [trees, some], 'the saved trees stay on the lots');
  const look = appearance.frameLook(woods), base = look - FLOOR_LOOK;
  assert.deepEqual([lookType(look), lookVariant(look)], [BT.WOODLAND_PARK, woods.variant % 2 + FLOOR], 'its floor, under no model of its own');
  const ghost = appearance.ghostLook(BT.WOODLAND_PARK, plain.x, plain.y, plain.variant), shown = appearance.frameLook(plain);
  assert.deepEqual([lookType(shown), lookVariant(shown), lookFacing(shown)], [lookType(ghost), lookVariant(ghost), lookFacing(ghost)], 'the plain woods where no trees stood');
  assert.equal(lookType(appearance.ghostLook(BT.WOODLAND_PARK, x, y, 0)), BT.WOODLAND_PARK, 'the ghost is the plain woods over the real trees');
  for (let rot = 0; rot < 4; rot++) {
    assert.deepEqual(appearance.viewBoxes(woods, rot), districtArt.geometry.viewBoxes(base, rot), 'picking, the selection and shadows are the woodland\'s');
  }
  // The floor has the woods' ground, trail and pond, and nothing standing on them.
  const floor = marksOf(paintSprite(viewSprite(viewKey(look, 0), LIGHT_DAY), 48, appearance.artFor)).map(m => m.style);
  assert.ok(!floor.includes(TRUNK), 'no trees on the floor');

  const keys = new Set<number>();
  for (let rot = 0; rot < 4; rot++) {
    const list = draw(town, appearance, rot), stood = new Set<string>(), floorAt = new Map<number, number[]>();
    for (let i = 0; i < list.count; i++) {
      const key = list.key[i], family = lookFamily(key);
      if (list.kind[i] !== SPRITE && list.kind[i] !== SLICE) continue;
      keys.add(key);
      if (family === LOOK_BUILDING) assert.ok(BUILDINGS[lookType(key)], `building sprite ${lookType(key)} is a catalog model`);
      if (family === LOOK_BUILDING && lookType(key) === BT.WOODLAND_PARK && lookVariant(key) < PIECES && list.kind[i] === SLICE) {
        for (let c = list.c0[i]; c <= list.c1[i]; c++) floorAt.set(c * 1000 + list.depth[i], [...(floorAt.get(c * 1000 + list.depth[i]) ?? []), i]);
      }
      const item = family === LOOK_DECO ? lookVariant(key) > 0 : family === LOOK_BUILDING && lookType(key) === BT.WOODLAND_PARK && lookVariant(key) >= PIECES;
      if (family === LOOK_DECO && lookVariant(key) === 0) {
        const wx = unrotX(rot, n, list.a[i] + 0.5, list.b[i] + 0.5), wy = unrotY(rot, n, list.a[i] + 0.5, list.b[i] + 0.5);
        assert.ok(!w.bld[w.idx(Math.floor(wx), Math.floor(wy))], 'no whole tree cluster drawn over a woodland');
      }
      if (!item) continue;
      // Each piece and tree comes after the floor's slice of its column, on the same diagonal.
      assert.equal(list.kind[i], SLICE);
      assert.equal(list.c0[i], list.c1[i]);
      const under = floorAt.get(list.c0[i] * 1000 + list.depth[i]);
      assert.ok(under && under.some(j => j < i), `rot ${rot}: an item drawn before the floor of its column`);
      if (family === LOOK_DECO) {
        const wx = unrotX(rot, n, list.a[i] + 0.5, list.b[i] + 0.5), wy = unrotY(rot, n, list.a[i] + 0.5, list.b[i] + 0.5);
        stood.add(`${wx.toFixed(6)},${wy.toFixed(6)}`);
        assert.ok(w.buildingAt(Math.floor(wx), Math.floor(wy))?.type === BT.WOODLAND_PARK, 'trees only on the woods');
      }
    }
    // Every wild tree with room stands where it stood; none in the pond or on the trail.
    for (const [b, decos] of [[woods, trees], [edge, some]] as const) {
      const facing = lookFacing(appearance.frameLook(b));
      decos.forEach((deco, k) => {
        if (!isTreeDeco(deco)) return;
        for (const [tx, ty] of treeCluster(deco)) {
          const i = k & 3, j = k >> 2, room = woodlandRoom(unrotX(facing, 4, i + tx, j + ty), unrotY(facing, 4, i + tx, j + ty), false);
          const at = `${(b.x + i + tx).toFixed(6)},${(b.y + j + ty).toFixed(6)}`;
          assert.equal(stood.has(at), room, `rot ${rot}: a wild tree at ${at} ${room ? 'kept' : 'clear of the trail and pond'}`);
        }
      });
    }
  }
  // A bounded set of sprites whatever the trees: floors, pieces and single cluster trees.
  const woodsKeys = [...keys].filter(k => lookType(k) === BT.WOODLAND_PARK || lookFamily(k) === LOOK_DECO);
  assert.ok(woodsKeys.every(k => lookFamily(k) === LOOK_DECO ? lookVariant(k) <= 4 : lookVariant(k) < PIECES + 32));

  // A piece sprite shows its piece inside its one-tile canvas, in every view.
  for (let view = 0; view < 4; view++) {
    for (let k = 0; k < woodsPieces(STAGE.BUSY).length; k++) {
      const s = paintSprite(viewSprite(viewKey(pieceLook(k, STAGE.BUSY, 0), view), LIGHT_DAY), 64, appearance.artFor);
      const marks = marksOf(s).filter(m => m.style !== 'gradient');
      assert.ok(marks.length > 0, `piece ${k} paints`);
      for (const m of marks) assert.ok(m.x0 >= -1 && m.y0 >= -1 && m.x1 <= s.canvas.width + 1 && m.y1 <= s.canvas.height + 1, `piece ${k} view ${view} inside its sprite`);
    }
  }

  // The same trees and facing keep their woods across a reload, with the art every wooded
  // woodland shares.
  town.fromSave(town.toSave());
  assert.equal(appearance.frameLook(town.world.buildingAt(x, y)), look);
  assert.equal(appearance.artFor(look), appearance.artFor(appearance.frameLook(town.world.buildingAt(x + 10, y))));
}));

test('a Park\'s kept trees stand on its foundation where the ground slopes', () => {
  const town = new Town();
  town.newCity({ name: 'Slope Park', size: 'small', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const appearance = view(town), w = town.world, { x, y } = findSite(town, 6, 6);
  assert.ok(use(town, 'raise', x + 2, y + 2));
  use(town, 'trees', x + 2, y + 1, x + 3, y + 3);
  for (const [i, j] of [[2, 1], [3, 1], [2, 3], [3, 3], [3, 2]]) assert.ok(use(town, 'park', x + i, y + j), `park at ${i},${j}`);
  const list = draw(town, appearance);
  let sloped = 0;
  for (const [i, j] of [[2, 1], [3, 1], [2, 3], [3, 3], [3, 2]]) {
    const park = w.buildingAt(x + i, y + j), tile = w.idx(park.x, park.y);
    if (!isTreeDeco(w.deco[tile])) continue;
    const key = viewKey(decoLook(w.deco[tile]), 0), lawn = LAND_Z + park.base * HEIGHT_STEP;
    const at = [...Array(list.count).keys()].find(k => list.key[k] === key && list.a[k] === park.x && list.b[k] === park.y);
    assert.ok(at !== undefined, `the tree at ${i},${j} is drawn`);
    assert.equal(list.z[at], lawn, 'on the lawn, on top of its foundation');
    const m = w.n + 1, h = w.h;
    if (Math.min(h[park.y * m + park.x], h[park.y * m + park.x + 1], h[(park.y + 1) * m + park.x], h[(park.y + 1) * m + park.x + 1]) < park.base) sloped++;
  }
  assert.ok(sloped > 0, 'some of the parks stand on a slope');
});

test('a Town Plaza and a Sports Field keep the trees in the saved town but none on the square or the pitch', () => {
  const town = new Town();
  town.newCity({ name: 'Pitch Row', size: 'small', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const appearance = view(town), w = town.world, { x, y } = findSite(town, 7, 3);
  use(town, 'trees', x, y, x + 5, y + 2);
  const before = w.deco.slice();
  assert.ok(use(town, 'town_plaza', x, y));
  assert.ok(use(town, 'sports_field', x + 3, y));
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
    const k = w.idx(x + i, y + j);
    if (w.bld[k]) assert.equal(w.deco[k], before[k], 'the saved trees stay');
  }
  for (let rot = 0; rot < 4; rot++) {
    const list = draw(town, appearance, rot);
    for (let i = 0; i < list.count; i++) {
      if ((list.kind[i] !== SPRITE && list.kind[i] !== SLICE) || lookFamily(list.key[i]) !== LOOK_DECO) continue;
      const wx = unrotX(rot, w.n, list.a[i] + 0.5, list.b[i] + 0.5), wy = unrotY(rot, w.n, list.a[i] + 0.5, list.b[i] + 0.5);
      assert.ok(!w.bld[w.idx(Math.floor(wx), Math.floor(wy))], `rot ${rot}: a tree drawn on the square or the pitch`);
    }
  }
});
