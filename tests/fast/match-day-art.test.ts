import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, SIM_STEP } from '../../src/core/config.js';
import {
  LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, LOOK_STREET, buildingLook, lookFamily, lookLevel, lookStage, lookType, viewKey, viewSprite,
} from '../../src/core/look.ts';
import { stadiumUse } from '../../src/core/matches.ts';
import { EMPTYING, matchLook, standsFor } from '../../src/view/arena/stadium.ts';
import { PLAY, STANDS } from '../../src/view/arena/stands.ts';
import { ordinaryArt, paintBuildingSprite } from '../../src/view/building-art.ts';
import { FrameList, GLOW } from '../../src/view/frame.ts';
import { spriteLayout } from '../../src/view/sprites.js';
import {
  EXODUS, FAN_PROP, MAX_SHOPPERS, ROLE, THING, fanLook, paintStreetSprite, squirrelLook, streetSpriteHeight, type StreetItem,
} from '../../src/view/street/index.ts';
import { civicTown } from './fixtures/civic.ts';
import { use } from './lib/towns.ts';
import { marksOf, withCanvas } from './lib/canvas.ts';
import { townView as matchView } from './lib/town-view.ts';

test('the Stadium shows its own fixture: the stands fill with each admission, the floodlights shine only in play', () => {
  const { town, stadium, to } = civicTown(), v = matchView(town);
  to(10);
  assert.ok(stadium.occ > 0, 'staffed, so the old picture lit it every night');
  assert.equal(v.appearance.frameLook(stadium), buildingLook(stadium));
  assert.equal(v.appearance.frameLight(stadium), LIGHT_DARK);
  const resting = v.appearance.restingLook(stadium), boxes = JSON.stringify(v.appearance.viewBoxes(stadium, 1));
  const seen = new Set<number>(), goals: number[] = [];
  let lastStands = -1, emptied = -1;
  v.play(64 + 2 * EMPTYING / SIM_STEP + 2, () => {
    const use = stadiumUse(town, stadium.id)!, look = v.appearance.frameLook(stadium), light = v.appearance.frameLight(stadium);
    const game = town.matches.get(stadium.id)?.current;
    seen.add(look);
    assert.equal(v.appearance.restingLook(stadium), resting, 'picking and shadows keep the plain Stadium');
    assert.equal(JSON.stringify(v.appearance.viewBoxes(stadium, 1)), boxes);
    if (use.stage === 'arrivals') {
      assert.equal(lookStage(look), standsFor(game!.attendance));
      assert.equal(lookLevel(look), PLAY.NONE);
      assert.equal(light, LIGHT_DARK, 'no floodlights while the fans come in');
    } else if (use.stage === 'match') {
      assert.equal(lookStage(look), standsFor(game!.attendance));
      assert.ok(lookLevel(look) === PLAY.MATCH || lookLevel(look) === PLAY.GOAL);
      if (lookLevel(look) === PLAY.GOAL) goals.push(town.sim.tick);
      assert.equal(light, LIGHT_LIT);
    } else {
      assert.equal(light, LIGHT_DARK);
      assert.equal(lookLevel(look), PLAY.NONE);
      if (use.last) {
        assert.ok(lastStands < 0 || lookStage(look) <= lastStands, 'the stands only empty after full time');
        lastStands = lookStage(look);
        if (lastStands === STANDS.EMPTY && emptied < 0) emptied = town.sim.tick;
      }
    }
  });
  const last = stadiumUse(town, stadium.id)!.last!;
  assert.equal(last.result, 'win');
  assert.ok(last.attendance >= 8 && goals.length > 2, 'the crowd stands for the home goals');
  assert.ok(new Set(goals.map(t => Math.floor(t / 4))).size >= 2, 'two separate goals in a win');
  assert.ok(emptied > 64 && emptied <= 64 + EMPTYING / SIM_STEP + 1);
  assert.equal(v.appearance.frameLook(stadium), buildingLook(stadium));
  assert.ok(seen.size <= 9, `a handful of sprites for a whole match day, not one a frame (${seen.size})`);
  // A Stadium on fire is no venue, whatever the fixture says.
  to(240);
  assert.equal(v.appearance.frameLight(stadium), LIGHT_LIT);
  stadium.fire = 0.5;
  assert.equal(v.appearance.frameLook(stadium), buildingLook(stadium));
  assert.equal(v.appearance.frameLight(stadium), LIGHT_DARK);
  stadium.fire = 0;
});

test('at night the floodlights glow over a match, and a quiet Stadium stays dark', () => {
  const { town, stadium, to } = civicTown(), night = { value: 1 }, v = matchView(town, night);
  const front = stadium.x + stadium.y + 6;
  function glows(rot = 0) {
    const n = town.world.n, list = new FrameList();
    v.appearance.prepare(n, rot, { a0: 0, b0: 0, a1: n - 1, b1: n - 1 });
    for (let d = 0; d <= 2 * n - 2; d++) v.appearance.emit(list, d);
    const depths: number[] = [];
    for (let i = 0; i < list.count; i++) if (list.kind[i] === GLOW) depths.push(list.depth[i]);
    return depths;
  }
  to(241);
  assert.equal(stadiumUse(town, stadium.id)!.stage, 'match');
  assert.deepEqual(glows(), [front, front, front, front, front], 'four lamp heads and the pitch, after the whole bowl');
  for (let rot = 1; rot < 4; rot++) assert.equal(glows(rot).length, 5);
  night.value = 0;
  assert.deepEqual(glows(), [], 'no glow by day');
  night.value = 1;
  to(288);
  assert.equal(stadiumUse(town, stadium.id)!.stage, 'scheduled');
  assert.deepEqual(glows(), []);
  assert.equal(v.appearance.frameLight(stadium), LIGHT_DARK);
});

test('only the floodlit sprite lights the lamps and the pitch; match days add fans, teams and raised scarves', () => withCanvas(() => {
  const base = buildingLook({ type: BT.STADIUM, variant: 0 }), B = 64;
  const paint = (look: number, light: number, view = 0) => marksOf(paintBuildingSprite(viewSprite(viewKey(look, view), light), B, ordinaryArt));
  // A lamp's glare, a halo or the floodlit lines: near white.
  const glare = (m: { style: string }) => m.style === 'gradient' || /^rgba?\((2[4-5]\d),(2[4-5]\d),/.test(m.style);
  for (let view = 0; view < 4; view++) {
    const plain = paint(base, LIGHT_DAY, view), dark = paint(base, LIGHT_DARK, view);
    assert.ok(!dark.some(glare), `view ${view}: an idle night keeps the lamps off`);
    assert.ok(!paint(matchLook(base, STANDS.FULL, PLAY.NONE), LIGHT_DARK, view).some(glare), 'and so do the fans coming in');
    assert.ok(paint(matchLook(base, STANDS.HALF, PLAY.MATCH), LIGHT_LIT, view).filter(glare).length >= 8);
    const full = paint(matchLook(base, STANDS.FULL, PLAY.MATCH), LIGHT_DAY, view);
    const goal = paint(matchLook(base, STANDS.FULL, PLAY.GOAL), LIGHT_DAY, view);
    assert.ok(full.length > plain.length + 300, `view ${view}: fans and players (${full.length - plain.length} marks)`);
    assert.ok(goal.length > full.length, 'scarves held up for a goal');
    const { width, height } = spriteLayout(B, 4, BUILDINGS[BT.STADIUM].height);
    for (const m of goal) assert.ok(m.x0 >= -1 && m.y0 >= -1 && m.x1 <= width + 1 && m.y1 <= height + 1, `inside the sprite: ${JSON.stringify(m)}`);
  }
}));

test('fans and squirrels have looks of their own and paint inside their sprites in every view and light', () => withCanvas(() => {
  const types = [...Object.values(ROLE), ...Object.values(THING)];
  assert.equal(new Set(types).size, types.length, 'no street type is used twice');
  assert.ok(Object.values(ROLE).every(t => t < 16) && Object.values(THING).every(t => t >= 16 && t < 32));
  const looks: number[] = [];
  for (let prop = 0; prop < 4; prop++) for (const pose of [0, 1, 2, 3]) looks.push(fanLook(prop * 3, prop, pose, pose));
  for (let coat = 0; coat < 2; coat++) for (let pose = 0; pose < 4; pose++) looks.push(squirrelLook(coat, pose, (pose + coat) & 3));
  for (const look of looks) {
    assert.equal(lookFamily(look), LOOK_STREET);
    const h = streetSpriteHeight(look);
    for (let view = 0; view < 4; view++) {
      const fills: string[][] = [];
      for (const light of [LIGHT_DAY, LIGHT_DARK, LIGHT_LIT]) {
        const s = paintStreetSprite(viewSprite(viewKey(look, view), light), 64), { width, height } = spriteLayout(64, 1, h);
        const marks = marksOf(s);
        assert.ok(marks.length > 6);
        for (const m of marks) {
          assert.ok(m.x0 >= -0.6 && m.y0 >= -0.6 && m.x1 <= width + 0.6 && m.y1 <= height + 0.6,
            `type ${lookType(look)} view ${view} light ${light}: [${m.x0.toFixed(1)}, ${m.y0.toFixed(1)}]-[${m.x1.toFixed(1)}, ${m.y1.toFixed(1)}] in ${width}x${height}`);
        }
        fills.push(marks.map(m => m.style));
      }
      assert.notDeepEqual(fills[0], fills[1], 'darker at night');
      if (lookType(look) === THING.SQUIRREL) assert.notDeepEqual(fills[1], fills[2], 'a squirrel shows under a street lamp');
    }
  }
}));

test('fans walk in from the cars that brought them, wait outside the shops hosting them and leave by the result', () => {
  const { town, stadium, shop, to } = civicTown(), v = matchView(town);
  to(14);
  const b = stadium, near = (it: StreetItem, pad: number) =>
    it.x >= b.x - pad && it.x <= b.x + b.size + pad && it.y >= b.y - pad && it.y <= b.y + b.size + pad;
  let admitted = 0, walkers = 0, gate = 0, shoppers = 0, cheering = 0;
  v.play(64 + EXODUS / SIM_STEP + 4, ({ items }) => {
    const game = town.matches.get(b.id)?.current, use = stadiumUse(town, b.id)!, fans = items.filter(it => it.kind === 'fan');
    if (use.stage === 'arrivals') {
      admitted = game!.attendance;
      for (const it of fans) {
        assert.ok(near(it, 1.2), 'between the curb and the turnstiles');
        walkers++;
        if (near(it, -0.2)) gate++;
      }
    }
    if (use.stage === 'match') {
      const op = town.sim.operations.get(shop.id)!;
      assert.equal(op.partnerId, b.id);
      const outside = fans.filter(it => it.pose === 1 && Math.abs(it.x - shop.x - 0.5) < 1 && Math.abs(it.y - shop.y - 0.5) < 1);
      assert.equal(outside.length, Math.min(MAX_SHOPPERS, op.served!));
      shoppers = Math.max(shoppers, outside.length);
      assert.ok(fans.every(it => !near(it, -0.6)), 'nobody is drawn walking about in the stands');
    }
    if (use.stage === 'scheduled' && use.last && town.sim.tick < 64 + EXODUS / SIM_STEP) {
      cheering += fans.filter(it => near(it, 4) && it.raise === FAN_PROP.CHEER / 3).length;
    }
    if (use.stage === 'scheduled' && town.sim.tick > 64 + EXODUS / SIM_STEP) assert.equal(fans.length, 0);
  });
  assert.ok(admitted >= 8 && walkers > admitted && gate > 0, JSON.stringify({ admitted, walkers, gate }));
  assert.ok(shoppers >= 3 && cheering > 20, JSON.stringify({ shoppers, cheering }));
});

test('visitors stay on the connected section of a Mall frontage after a road cut', () => {
  const { town, to } = civicTown('sandbox'), v = matchView(town);
  assert.ok(use(town, 'mall', 24, 17));
  to(48);
  v.frame();
  assert.ok(use(town, 'bulldoze', 25, 20, 26, 20));
  const mall = town.world.buildingAt(24, 17);
  const served = town.sim.operations.get(mall.id)?.served;
  assert.ok(served);
  const outside = v.frame().items.filter(it => it.kind === 'fan' && it.pose === 1 &&
    it.x >= 24 && it.x < 27 && it.y >= 20 && it.y < 21);
  assert.equal(outside.length, Math.min(served, MAX_SHOPPERS));
  for (const it of outside) assert.ok(it.x < 25);
});

test('match-day fans stop with the clock and come back the same after a reload', () => {
  const { town, to } = civicTown(), v = matchView(town);
  to(30);
  v.play(40);
  const before = v.frame().items.filter(it => it.kind === 'fan');
  assert.ok(before.length > 0);
  town.update(3, 0);
  assert.deepEqual(v.frame().items.filter(it => it.kind === 'fan'), before, 'paused');
  v.play(56);
  const during = v.frame().items.filter(it => it.kind === 'fan');
  assert.ok(during.length > 0);
  town.fromSave(town.toSave());
  assert.deepEqual(v.frame().items.filter(it => it.kind === 'fan'), during, 'the shops keep their visitors');
});
