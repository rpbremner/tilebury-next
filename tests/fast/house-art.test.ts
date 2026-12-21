import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT } from '../../src/core/catalog.ts';
import {
  LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING,
  lookFacing, lookFamily, lookLevel, lookSize, lookStage, lookType, lookVariant,
  buildingLook, makeLook, spriteKey, viewKey,
} from '../../src/core/look.ts';
import { paintModel, spriteLayout } from '../../src/view/sprites.js';
import { HouseModel, orderHouseParts, type HousePart } from '../../src/view/houses/house-parts.ts';
import { Town } from '../../src/core/town.ts';
import { Errands } from '../../src/view/street/routes.ts';
import {
  CLASSIC_HOUSE_VARIANTS, HOUSE_PALETTES, HOUSE_ROLLOUT_3_4, HOUSE_ROLLOUT_3_7,
  HOUSE_SPRITE_HEIGHTS, HOUSE_VARIANTS, HouseDriver,
  buildHouseModel, houseHeight, houseLook, houseMassing, houseRoadFacing,
  houseShadowShapes, houseTop, houseViewBoxes, ownsHouseLook, paintHouseModel, type HouseSite,
} from '../../src/view/houses/house-sprites.ts';
import { findSite, marketStreet, use } from './lib/towns.ts';

function isChimneyPart(p: HousePart): boolean {
  const w = p.x1 - p.x0, d = p.y1 - p.y0;
  return p.z0 > 0.3 && w > 0.06 && w < 0.11 && d > 0.06 && d < 0.11;
}

test('every house variant and level sorts cleanly in all four views with zero loops and no non-chimney box overlaps', () => {
  const loops: string[] = [];
  const overlaps: string[] = [];
  const E = 1e-6;

  for (let vc = 0; vc < HOUSE_VARIANTS; vc++) {
    for (const level of [1, 2, 3] as const) {
      const m = new HouseModel();
      const boxes = buildHouseModel(m, vc, level);
      assert.ok(m.parts.length >= 3 && m.parts.length <= 120, `v${vc} L${level} part count ${m.parts.length}`);
      assert.ok(boxes.length >= 1, `v${vc} L${level} has massing boxes`);

      for (let i = 0; i < m.parts.length; i++) {
        for (let j = i + 1; j < m.parts.length; j++) {
          const A = m.parts[i], B = m.parts[j];
          const separated =
            B.x0 >= A.x1 - E || A.x0 >= B.x1 - E ||
            B.y0 >= A.y1 - E || A.y0 >= B.y1 - E ||
            B.z0 >= A.z1 - E || A.z0 >= B.z1 - E;
          if (!separated && !isChimneyPart(A) && !isChimneyPart(B)) {
            overlaps.push(`v${vc} (${HOUSE_PALETTES[vc].name}) L${level}: part ${i} [${A.x0.toFixed(3)},${A.y0.toFixed(3)},${A.z0.toFixed(3)}..${A.x1.toFixed(3)},${A.y1.toFixed(3)},${A.z1.toFixed(3)}] intersects part ${j} [${B.x0.toFixed(3)},${B.y0.toFixed(3)},${B.z0.toFixed(3)}..${B.x1.toFixed(3)},${B.y1.toFixed(3)},${B.z1.toFixed(3)}]`);
          }
        }
      }

      for (let rot = 0; rot < 4; rot++) {
        const stats = { loops: 0 };
        const sorted = orderHouseParts(m.parts, rot, 1, stats);
        assert.equal(sorted.length, m.parts.length);
        if (stats.loops > 0) {
          loops.push(`${HOUSE_PALETTES[vc].name} (v${vc}) L${level} rot ${rot}: ${stats.loops} loop(s)`);
        }
      }
    }
  }
  assert.deepEqual(overlaps, []);
  assert.deepEqual(loops, []);
});

test('part bounds fit tightly inside the 1x1 lot and each level sprite canvas height without clipping', () => {
  for (let vc = 0; vc < HOUSE_VARIANTS; vc++) {
    for (const level of [1, 2, 3] as const) {
      const m = new HouseModel();
      buildHouseModel(m, vc, level);
      const look = houseLook(vc, level, 0, 0);
      const h = houseHeight(look);
      assert.equal(h, HOUSE_SPRITE_HEIGHTS[level]);
      const layout = spriteLayout(64, 1, h);
      assert.ok(layout.width > 0 && layout.height > 0);
      for (const p of m.parts) {
        assert.ok(p.x0 >= -0.02 && p.x1 <= 1.02, `v${vc} L${level} x bounds [${p.x0}, ${p.x1}]`);
        assert.ok(p.y0 >= -0.02 && p.y1 <= 1.02, `v${vc} L${level} y bounds [${p.y0}, ${p.y1}]`);
        assert.ok(p.z1 <= h, `v${vc} L${level} part top ${p.z1} exceeds sprite height ${h}`);
      }
    }
  }
});

test('classic Level 1 variants 0-5 emit identical painter calls to sprites.js modelHouse across all views and lights', () => {
  const LEFT = ['s', 'e', 'n', 'w'], RIGHT = ['e', 'n', 'w', 's'];
  function makeRecorder(rot: number, night: boolean, lights: boolean, seed: number) {
    const log: string[] = [];
    const rec = {
      B: 64, S: 45.25, rot, size: 1, night, lights, seed,
      left: LEFT[rot], right: RIGHT[rot],
      shadeOf(side: string) { return side === this.left ? 0.9 : side === this.right ? 0.7 : 0.6; },
      visible(side: string) { return side === this.left || side === this.right; },
      col(hex: string, f?: number) { return `col(${hex},${f ?? 1},${night})`; },
      lit(hex: string, f?: number) { return `lit(${hex},${f ?? 1})`; },
      flat(x: number, y: number, z: number, w: number, d: number, fill: string) {
        log.push(`flat:${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)},${w.toFixed(4)},${d.toFixed(4)},${fill}`);
      },
      wall(side: string, plane: number, a0: number, a1: number, z0: number, z1: number, fill: string) {
        log.push(`wall:${side},${plane.toFixed(4)},${a0.toFixed(4)},${a1.toFixed(4)},${z0.toFixed(4)},${z1.toFixed(4)},${fill}`);
      },
      windows(side: string, plane: number, a0: number, a1: number, z0: number, z1: number, c: number, r: number, opt?: object) {
        log.push(`win:${side},${plane.toFixed(4)},${a0.toFixed(4)},${a1.toFixed(4)},${z0.toFixed(4)},${z1.toFixed(4)},${c}x${r},${JSON.stringify(opt ?? {})}`);
      },
      gable(x: number, y: number, z: number, w: number, d: number, rh: number, roof: string, wall: string, o: number, axis: string) {
        log.push(`gable:${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)},${w.toFixed(4)},${d.toFixed(4)},${rh.toFixed(4)},${roof},${wall},${o},${axis}`);
      },
      box(x: number, y: number, z: number, w: number, d: number, h: number, hex: string, opt?: { faces?: Record<string, (p: unknown, s: string) => void>; top?: string }) {
        log.push(`box:${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)},${w.toFixed(4)},${d.toFixed(4)},${h.toFixed(4)},${hex},${opt?.top ?? ''}`);
        if (opt?.faces?.[this.left]) opt.faces[this.left](this, this.left);
        if (opt?.faces?.[this.right]) opt.faces[this.right](this, this.right);
      },
    };
    return { rec, log };
  }

  for (let vc = 0; vc < CLASSIC_HOUSE_VARIANTS; vc++) {
    for (let rot = 0; rot < 4; rot++) {
      for (const [night, lights] of [[false, false], [true, false], [true, true]] as const) {
        const seed = BT.HOUSE * 97 + vc;
        const orig = makeRecorder(rot, night, lights, seed);
        const ours = makeRecorder(rot, night, lights, seed);
        paintModel(orig.rec as never, BT.HOUSE, vc, 1);
        paintHouseModel(ours.rec as never, vc, 1);
        assert.deepEqual(ours.log, orig.log, `classic v${vc} rot ${rot} night=${night} lights=${lights}`);
      }
    }
  }
});

test('massing height, footprint area and shadow reach step up clearly from Level 1 to Level 2 to Level 3', () => {
  for (let vc = 0; vc < HOUSE_VARIANTS; vc++) {
    const l1 = houseLook(vc, 1), l2 = houseLook(vc, 2), l3 = houseLook(vc, 3);
    const t1 = houseTop(l1), t2 = houseTop(l2), t3 = houseTop(l3);
    assert.ok(t2 > t1 + 0.24, `v${vc} L2 top (${t2}) clearly exceeds L1 (${t1})`);
    assert.ok(t3 > t2 + 0.2, `v${vc} L3 top (${t3}) clearly exceeds L2 (${t2})`);

    for (let rot = 0; rot < 4; rot++) {
      for (const look of [l1, l2, l3]) {
        const vb = houseViewBoxes(look, rot);
        const sh = houseShadowShapes(look, rot);
        assert.equal(vb.length, houseMassing(look).length);
        assert.equal(sh.length, vb.length);
        for (const hull of sh) assert.ok(hull.length >= 4, 'convex shadow polygon');
      }
    }
  }
});

test('Market Street growth redraws only the changed House and never replays a promotion on load', () => {
  const { town, west, east, x, y, to } = marketStreet();
  const bursts: number[] = [];
  const driver = new HouseDriver({
    get world() { return town.world; },
    particles: { burst: site => bursts.push(site.id) },
  });
  to(5);
  driver.update();
  const before = town.world.version, initial = driver.top(west)!;
  to(6);
  const changed: number[] = [];
  driver.reshapedSince(before, b => changed.push(b.id));
  assert.deepEqual(changed, [west.id]);
  assert.ok(driver.top(west)! > initial);
  assert.equal(driver.look(west), buildingLook(west));
  assert.equal(driver.look(east), buildingLook(east));
  // An intervening edit may advance the world version before the effect is drawn.
  assert.ok(use(town, 'shop', x + 9, y));
  driver.update();
  driver.update();
  assert.deepEqual(bursts, [west.id]);
  to(12);
  driver.update();
  assert.equal(driver.look(east), buildingLook(east));
  assert.equal(lookLevel(driver.look(east)), 2);
  town.fromSave(town.toSave());
  driver.update();
  assert.deepEqual(bursts, [west.id, east.id]);
  assert.equal(driver.reshapedSince(0), false);
});

test('HouseDriver keeps six classic styles and fixed facing until the variety rollout', () => {
  // Stored variant 130 (as in scout/house-growth Market Street town): 130 % 6 = 4, 130 % 12 = 10.
  const west = { id: 1, type: BT.HOUSE, size: 1, x: 4, y: 9, variant: 130, house: { level: 1 as const } };
  const buildings = new Map<number, HouseSite>([
    [1, west],
    [2, { id: 2, type: BT.HOUSE, size: 1, x: 14, y: 9, variant: 130, house: { level: 1 } }],
    [3, { id: 3, type: BT.SHOP, size: 1, x: 5, y: 9, variant: 0 }],
  ]);
  const roads = new Set<string>(['4,10', '5,10', '14,10']);
  let version = 1;
  let clock = 1.0;
  const bursts: [number, number][] = [];
  const world = {
    get version() { return version; },
    buildings,
    hasRoad: (x: number, y: number) => roads.has(`${x},${y}`),
  };

  // Default HouseDriver (HOUSE_ROLLOUT_3_4): 6 classic variants, facing 0, stage 0 -> exact match to core buildingLook.
  const driver = new HouseDriver({
    get world() { return world; },
    get clock() { return clock; },
    particles: { burst: (b, n) => bursts.push([b.id, n]) },
  }, HOUSE_ROLLOUT_3_4);
  driver.update();
  const defaultLook = driver.look(west);
  const coreBuildingLook = makeLook(LOOK_BUILDING, BT.HOUSE, west.variant % 6, 1, 1, 0, 0);
  assert.equal(defaultLook, coreBuildingLook);
  assert.equal(driver.ghostLook(BT.HOUSE, 4, 9, 130), coreBuildingLook);
  assert.equal(driver.ghostLook(BT.SHOP, 5, 9, 0), 0);
  assert.deepEqual(bursts, []);
  assert.ok(ownsHouseLook(defaultLook));
  assert.equal(lookFamily(defaultLook), LOOK_BUILDING);
  assert.equal(lookType(defaultLook), BT.HOUSE);
  assert.equal(lookVariant(defaultLook), 4);
  assert.equal(lookSize(defaultLook), 1);
  assert.equal(lookLevel(defaultLook), 1);
  assert.equal(lookStage(defaultLook), 0);
  assert.equal(lookFacing(defaultLook), 0);

  // Unrelated map edit bumps version without reshaping Houses.
  version = 2;
  driver.update();
  assert.equal(driver.reshapedSince(1), false);
  assert.equal(driver.levelChangedSince(1), false);
  assert.deepEqual(bursts, []);

  // West House levels up to Level 2 at month close (version 3): reshape + pop + dust fire once for ID 1.
  buildings.set(1, { ...west, house: { level: 2 } });
  version = 3;
  clock = 10.0;
  driver.update();
  const reshaped: number[] = [];
  const leveled: [number, number][] = [];
  assert.equal(driver.look(buildings.get(1)!), makeLook(LOOK_BUILDING, BT.HOUSE, 4, 1, 2, 0, 0));
  assert.equal(driver.reshapedSince(2, (s) => reshaped.push(s.id)), true);
  assert.equal(driver.levelChangedSince(2, (s, lv) => leveled.push([s.id, lv])), true);
  assert.deepEqual(reshaped, [1]);
  assert.deepEqual(leveled, [[1, 2]]);
  assert.deepEqual(bursts, [[1, 5]]);
  assert.ok(driver.scaleY(buildings.get(1)!, 10.1) !== 1, 'pop-in active right after level change');
  assert.equal(driver.scaleY(buildings.get(1)!, 11.0), 1, 'pop-in settles after 0.45s');

  // Level-down reshapes shadows without celebratory dust burst.
  buildings.set(1, { ...west, house: { level: 1 } });
  version = 4;
  clock = 20.0;
  driver.update();
  assert.deepEqual(bursts, [[1, 5]]);
  buildings.set(1, { ...west, house: { level: 2 } });
  version = 5;
  clock = 25.0;
  driver.update();

  // Demolish + Undo restoring a fresh record object with the same ID and level: no bogus reshape.
  buildings.delete(1);
  version = 6;
  assert.equal(driver.reshapedSince(5), false);
  buildings.set(1, { ...west, house: { level: 2 } });
  version = 7;
  assert.equal(driver.reshapedSince(6), false);
  assert.equal(lookLevel(driver.look(buildings.get(1)!, 26.0)), 2);

  // Enabling Step 2 (HOUSE_ROLLOUT_3_7: 12 styles, road facing, window stage):
  driver.configure(HOUSE_ROLLOUT_3_7);
  roads.delete('4,10');
  roads.add('5,9'); // road now east of West House (4,9) -> facing 3
  version = 8;
  const richLook = driver.look(buildings.get(1)!, 26.5);
  assert.equal(lookVariant(richLook), 130 % 12);
  assert.equal(lookFacing(richLook), 3);
  assert.equal(lookStage(richLook), (4 * 73 + 9 * 31) & 3);
  assert.equal(lookVariant(driver.ghostLook(BT.HOUSE, 4, 9, 130)), 130 % 12);
  assert.equal(lookFacing(driver.ghostLook(BT.HOUSE, 4, 9, 130)), 3);

  // Facing + camera rotation symmetry across all sprite keys.
  for (let f = 0; f < 4; f++) {
    for (let r = 0; r < 4; r++) {
      assert.equal(viewKey(houseLook(3, 3, f, 1), r), viewKey(houseLook(3, 3, 0, 1), (f + r) & 3));
      assert.notEqual(spriteKey(houseLook(3, 3, f, 1), r, LIGHT_DAY), spriteKey(houseLook(3, 3, f, 1), r, LIGHT_LIT));
    }
  }
});

test('houseRoadFacing turns the front door toward an adjacent street', () => {
  assert.equal(houseRoadFacing(5, 5, (x, y) => x === 5 && y === 6), 0); // road south (+y)
  assert.equal(houseRoadFacing(5, 5, (x, y) => x === 6 && y === 5), 3); // road east (+x)
  assert.equal(houseRoadFacing(5, 5, (x, y) => x === 4 && y === 5), 1); // road west (-x)
  assert.equal(houseRoadFacing(5, 5, (x, y) => x === 5 && y === 4), 2); // road north (-y)
  assert.equal(houseRoadFacing(5, 5, () => false), 0);                  // no road -> south default
  // A corner House faces north rather than west, as the street's doors do (lofts' artists).
  assert.equal(houseRoadFacing(5, 5, (x, y) => (x === 5 && y === 4) || (x === 4 && y === 5)), 2);
});

test('a House beside a disconnected stub faces the street of its own road network, as its ghost and artists do', () => {
  const town = new Town({ settings: { fires: false, dayNight: false } });
  town.newCity({ name: 'Stub Street', size: 'small', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const { x, y } = findSite(town, 9, 5), hx = x + 4, hy = y + 2, w = town.world;
  assert.ok(use(town, 'road', x, hy - 1, x + 8, hy - 1));  // the street, north of the lot
  assert.ok(use(town, 'road', hx, hy + 1));                 // a stub to the south, joined to nothing
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return town.clock; }, sim: town.sim }, HOUSE_ROLLOUT_3_7);
  const ghost = houses.ghostLook(BT.HOUSE, hx, hy, 3);
  assert.ok(use(town, 'house', hx, hy));
  const home = w.buildingAt(hx, hy), faced = (look: number) => (lookFacing(look) + 2) & 3;
  assert.equal(home.comp, town.sim.comp![w.idx(hx, hy - 1)], 'the town puts it on the street, not the stub');
  assert.equal(faced(houses.look(home)), 0, 'its front faces north, to the street');
  assert.equal(lookFacing(ghost), lookFacing(houses.look(home)), 'as the ghost showed');
  assert.ok(new Errands(town).walk(home)!.points[0][1] < hy, 'its artists leave by the same door');
  // Joining the stub to the street makes both its own: the south side comes first again.
  assert.ok(use(town, 'road', hx + 1, hy + 1, hx + 5, hy + 1) && use(town, 'road', hx + 5, hy, hx + 5, hy - 1));
  assert.equal(faced(houses.look(home)), 2);
  assert.ok(new Errands(town).walk(home)!.points[0][1] > hy + 0.5);
  // A host without the town's networks keeps the first street in the doors' order.
  assert.equal(faced(new HouseDriver({ get world() { return town.world; } }, HOUSE_ROLLOUT_3_7).look(home)), 2);
});
