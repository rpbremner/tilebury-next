// The look interface (src/core/look.ts): a look keeps every field and refuses one out of range,
// facing and the camera's rotation combine into one view, and every look has a sprite key of its
// own, a whole number below 2^30, with building keys apart from those of trees, rocks and vehicles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, BUILDINGS, CAR_COLOR_COUNT, DECO_ROCK_MAX, DECO_ROCK_MIN, DECO_TREE_MAX, DECO_TREE_MIN } from '../../src/core/config.js';
import { mulberry32, rotX, rotY } from '../../src/core/util.js';
import {
  LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, LOOK_DECO, LOOK_VEHICLE, VEHICLE_KINDS, buildingLook, decoLook,
  lookFacing, lookFamily, lookLevel, lookShape, lookSize, lookStage, lookType, lookVariant, makeLook, spriteKey,
  spriteLight, spriteLook, vehicleLook, viewKey, viewSprite,
} from '../../src/core/look.ts';

// Each field of a look, in makeLook's order, with its lowest and highest value.
const FIELDS: Array<[string, number, number]> = [
  ['family', 1, 7], ['type', 0, 255], ['variant', 0, 63], ['size', 1, 7], ['level', 1, 4], ['stage', 0, 3], ['facing', 0, 3],
];
const LIGHTS = [LIGHT_DAY, LIGHT_DARK, LIGHT_LIT];

function make(f: number[]): number { return makeLook(f[0], f[1], f[2], f[3], f[4], f[5], f[6]); }

function fields(look: number): number[] {
  return [lookFamily(look), lookType(look), lookVariant(look), lookSize(look), lookLevel(look), lookStage(look), lookFacing(look)];
}

test('a look keeps every field, and its sprite key keeps it turned to the camera, and the light', () => {
  const rnd = mulberry32(5);
  const cases = [FIELDS.map(([, lo]) => lo), FIELDS.map(([, , hi]) => hi)];
  for (let n = 0; n < 2000; n++) cases.push(FIELDS.map(([, lo, hi]) => lo + Math.floor(rnd() * (hi - lo + 1))));
  for (const f of cases) {
    const look = make(f);
    assert.deepEqual(fields(look), f);
    assert.equal(lookShape(look), lookShape(make([...f.slice(0, 6), 0])), 'the shape leaves out the facing');
    for (let rotation = 0; rotation < 4; rotation++) {
      for (const light of LIGHTS) {
        const key = spriteKey(look, rotation, light);
        assert.deepEqual(fields(spriteLook(key)), [...f.slice(0, 6), (f[6] + rotation) & 3]);
        assert.equal(spriteLight(key), light);
        assert.equal(key, viewSprite(viewKey(look, rotation), light));
      }
    }
  }
  // The highest key there can be is below 2^30, so keys stay small integers that V8 keeps unboxed.
  const top = make(FIELDS.map(([, , hi]) => hi));
  assert.equal(top, 2 ** 26 - 1);
  assert.ok(spriteKey(top, 0, LIGHT_LIT) < 2 ** 30);
});

test('a look out of range is refused', () => {
  const low = FIELDS.map(([, lo]) => lo);
  FIELDS.forEach(([name, lo, hi], i) => {
    for (const bad of [lo - 1, hi + 1, lo + 0.5, NaN]) {
      const f = low.slice();
      f[i] = bad;
      assert.throws(() => make(f), RangeError, `${name} ${bad}`);
    }
  });
  const look = make(low);
  for (const bad of [-1, 4, 0.5]) assert.throws(() => viewKey(look, bad), RangeError, `rotation ${bad}`);
  for (const bad of [-1, 3, 0.5]) assert.throws(() => spriteKey(look, 0, bad), RangeError, `light ${bad}`);
  for (const bad of [0, 2 ** 23 - 1, 2 ** 26, look + 0.5]) assert.throws(() => viewKey(bad, 0), RangeError, `look ${bad}`);
  assert.throws(() => vehicleLook('tram', 0, false, 0), RangeError);
});

test('vehicle kinds keep their types: the bus, ambulance and freight truck come after the first three', () => {
  assert.deepEqual(VEHICLE_KINDS, ['car', 'police', 'fire', 'bus', 'ambulance', 'freight']);
  VEHICLE_KINDS.forEach((kind, type) => {
    const look = vehicleLook(kind, 3, true, 2);
    assert.deepEqual(fields(look), [LOOK_VEHICLE, type, 3, 1, 1, 1, 2], kind);
  });
});

test('an object with facing f, seen with rotation r, is drawn as one with facing 0 seen with rotation f + r', () => {
  // A sprite paints its model turned by the view with rotX and rotY, and turning twice is turning
  // by the sum, so the pairs of facing and rotation with the same sum look the same.
  for (const size of [1, 2, 3, 4]) {
    for (let f = 0; f < 4; f++) {
      for (let r = 0; r < 4; r++) {
        for (const [x, y] of [[0, 0], [size, 0], [0.25, 0.7 * size], [size, size]]) {
          const fx = rotX(f, size, x, y), fy = rotY(f, size, x, y), v = (f + r) & 3;
          assert.deepEqual([rotX(r, size, fx, fy), rotY(r, size, fx, fy)], [rotX(v, size, x, y), rotY(v, size, x, y)]);
        }
      }
    }
  }
  // They share one sprite: a car heading in direction f is drawn in view (f + r) & 3, as always.
  for (let f = 0; f < 4; f++) {
    for (let r = 0; r < 4; r++) {
      const key = spriteKey(vehicleLook('police', 0, true, f), r, LIGHT_DARK);
      assert.equal(key, spriteKey(vehicleLook('police', 0, true, (f + r) & 3), 0, LIGHT_DARK));
      assert.equal(lookFacing(spriteLook(key)), (f + r) & 3);
    }
  }
});

test('every look has a sprite key of its own, and building keys never reach trees, rocks or vehicles', () => {
  const seen = new Map<number, string>(), whats = new Set<string>();
  const range = { building: [Infinity, -Infinity], other: [Infinity, -Infinity] };
  const add = (look: number, rotation: number, light: number) => {
    const key = spriteKey(look, rotation, light);
    const what = `${fields(look).slice(0, 6).join(',')} view ${(lookFacing(look) + rotation) & 3} light ${light}`;
    const before = seen.get(key);
    assert.ok(before === undefined || before === what, `${what} has the key of ${before}`);
    seen.set(key, what);
    whats.add(what);
    const r = lookFamily(look) === LOOK_BUILDING ? range.building : range.other;
    r[0] = Math.min(r[0], key);
    r[1] = Math.max(r[1], key);
  };
  // Today's buildings (ruins come in every size), and building types 16 and 255 with variants up
  // to 63: under the old scheme, type 16 with variant 18 or more had the keys of trees.
  const buildings: Array<[number, number[], number[]]> = Object.keys(BUILDINGS).map(Number).map((type) => {
    const def = BUILDINGS[type];
    return [type, [...Array(def.variants).keys()], type === BT.RUINS ? [1, 2, 3, 4] : [def.size]];
  });
  buildings.push([16, [0, 18, 63], [1, 7]], [255, [0, 63], [1, 7]]);
  for (const [type, variants, sizes] of buildings) {
    for (const variant of variants) for (const size of sizes) for (let level = 1; level <= 4; level++) for (let stage = 0; stage < 4; stage++) {
      for (let facing = 0; facing < 4; facing++) {
        const look = makeLook(LOOK_BUILDING, type, variant, size, level, stage, facing);
        for (let rotation = 0; rotation < 4; rotation++) for (const light of LIGHTS) add(look, rotation, light);
      }
    }
  }
  // Trees and rocks look the same from every side, and are drawn with rotation 0.
  for (let deco = DECO_TREE_MIN; deco <= DECO_ROCK_MAX; deco++) {
    if (deco > DECO_TREE_MAX && deco < DECO_ROCK_MIN) continue;
    for (const light of [LIGHT_DAY, LIGHT_DARK]) add(decoLook(deco), 0, light);
  }
  for (const kind of VEHICLE_KINDS) {
    for (let color = 0; color < CAR_COLOR_COUNT; color++) for (const flash of [false, true]) for (let dir = 0; dir < 4; dir++) {
      for (let rotation = 0; rotation < 4; rotation++) for (const light of [LIGHT_DAY, LIGHT_DARK]) add(vehicleLook(kind, color, flash, dir), rotation, light);
    }
  }
  // One key for each look, view and light: the facings and rotations with the same view share it.
  assert.equal(seen.size, whats.size);
  assert.ok(range.building[1] < range.other[0], 'building keys are below all others');
  // Whatever a building's fields, its key is below that of every tree, rock and vehicle.
  assert.ok(spriteKey(make([LOOK_BUILDING, 255, 63, 7, 4, 3, 3]), 0, LIGHT_LIT) < spriteKey(make([LOOK_DECO, 0, 0, 1, 1, 0, 0]), 0, LIGHT_DAY));
});

test('a building record gives its look: ruins take the variant and size of what burned', () => {
  assert.deepEqual(fields(buildingLook({ type: BT.HOUSE, variant: 13, size: 1 })), [LOOK_BUILDING, BT.HOUSE, 13 % BUILDINGS[BT.HOUSE].variants, 1, 1, 0, 0]);
  assert.deepEqual(fields(buildingLook({ type: BT.RUINS, variant: BT.OFFICE, size: 2 })), [LOOK_BUILDING, BT.RUINS, BT.OFFICE & 3, 2, 1, 0, 0]);
  // A placement preview has no size of its own and takes its type's.
  assert.equal(lookSize(buildingLook({ type: BT.STADIUM, variant: 0 })), BUILDINGS[BT.STADIUM].size);
});
