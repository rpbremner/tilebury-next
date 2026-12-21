import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { afterHouseMonth, assessHouse, houseProgress, NEW_HOUSE, type HouseCheck, type HouseState } from '../../src/core/houses.ts';
import type { Building } from '../../src/core/town.ts';
import { World } from '../../src/core/world.js';
import { buildingCard } from '../../src/ui/build-info.ts';
import { houseHelp, houseView, type Street } from '../../src/ui/house-inspector.ts';
import { december, july, june, may, top } from './fixtures/house-growth.ts';
import { marketStreet } from './lib/towns.ts';

// The example's blocks all have a park.
const street: Street = { split: false, jobsShort: 0, shopsNearby: false, parkNearby: true };
const near = { shop: true, park: true, police: true, fire: true };
const view = (sample: typeof may, s = street) => houseView(sample.progress, sample.building, s);
const marks = (v: ReturnType<typeof houseView>) => v.checks.map(c => `${c.met ? '+' : '-'}${c.label}`);
const home = (house: HouseState, happy: number, fire = 0) => ({ occ: 6, happy, fire, house });
const FEW = 'Only a few Houses grow each month, longest run first';

test('the two Houses say what each needs, and what the next level holds and pays', () => {
  const east = view(june.east);
  assert.equal(east.level, 'Cottage, level 1 of 3');
  assert.deepEqual(east.steps.map(s => [s.name, s.current]), [['Cottage', true], ['Family Home', false], ['Townhouses', false]]);
  assert.deepEqual([east.heading, east.detail, east.months, east.progress],
    ['Next: Family Home', 'Room for 9 residents at $2 each', '0 of 6 months', 0]);
  assert.deepEqual(marks(east), ['+Happiness 60+', '-Working shop nearby', '+Jobs on its roads']);
  assert.equal(east.advice, `To grow, build a Shop within ${BUILDINGS[BT.SHOP].effects!.radius} tiles.`);
  assert.equal(view(may).advice, `Can grow at the end of this month. ${FEW}.`);
  assert.equal(view(july).advice, 'Can grow in 5 months if nothing changes.');

  const west = view(june.west);
  assert.deepEqual([west.level, west.heading, west.detail], ['Family Home, level 2 of 3', 'Next: Townhouses', 'Room for 12 residents at $2.50 each']);
  assert.deepEqual(marks(west).filter(m => m.startsWith('-')), ['-Police cover', '-Fire cover']);
  assert.equal(west.advice, 'To grow, build a Police Station and a Fire Station nearby.');
  assert.match(view(december).advice,
    /Police Station and a Fire Station nearby and raise happiness by 4 points \(the chips below show what helps\)\.$/);
  assert.match(view(december, { ...street, parkNearby: false }).advice, /raise happiness by 4 points \(a Park within 5 tiles adds up to 17 points\)\.$/);

  const highest = view(top);
  assert.deepEqual([highest.heading, highest.months, highest.progress, highest.checks, highest.advice], ['Top level', '', null, [], '']);
  assert.equal(highest.keep, 'It keeps this level while happiness stays at 57 or more and a working shop is nearby.');
  assert.ok(!JSON.stringify([east, west, highest]).includes('\u2014'));
});

test('a falling House counts down to the month it drops and says how to keep its level, fires included', () => {
  const net = { labor: 3.3, jobs: 8, jobless: 0 };
  const level2 = assessHouse(home({ level: 2, goodMonths: 0, badMonths: 5 }, 41.6), near, net);
  const falling = houseView(level2, { fire: 0 }, street);
  assert.equal(falling.warning, 'Drops to Cottage in 7 months: happiness is below 45. To keep this level, raise happiness by 4 points.');
  assert.equal(falling.urgent, false);
  // The countdown follows the rule: seven more failing closes bring the drop.
  let state: HouseState = level2;
  for (let i = 0; i < 7; i++) state = afterHouseMonth(assessHouse(home(state, 41.6), near, net));
  assert.deepEqual(state, NEW_HOUSE);
  const last = houseView(assessHouse(home({ level: 3, goodMonths: 0, badMonths: 11 }, 70), { ...near, shop: false }, net), { fire: 0 }, street);
  assert.deepEqual([last.warning, last.urgent], [
    'Drops to Family Home at the end of this month: no working shop is nearby. To keep this level, build a Shop within 6 tiles.', true]);
  const fixed = houseView(assessHouse(home({ level: 3, goodMonths: 0, badMonths: 4 }, 70), near, net), { fire: 0 }, street);
  assert.deepEqual([fixed.warning, fixed.keep],
    ['', 'Recovering: if this holds to the end of the month, its count toward dropping a level starts over.']);
  const unhappyTop = houseView(assessHouse(home({ level: 3, goodMonths: 0, badMonths: 2 }, 50.5), near, net), { fire: 0 }, street);
  assert.equal(unhappyTop.warning, 'Drops to Family Home in 10 months: happiness is below 57. ' +
    'To keep this level, raise happiness by 7 points (the chips below show what helps).');
  const roadless = houseView(assessHouse({ occ: 0, happy: 50, fire: 0, house: { level: 2, goodMonths: 0, badMonths: 0 } }, near, null),
    { fire: 0 }, street);
  assert.deepEqual([roadless.advice, roadless.warning], ['To grow, add a road alongside.', 'Drops to Cottage in 12 months: it has no road.'],
    'the road is asked for once');

  // A fire at the month's end breaks a run and extends a drop count already under way.
  const burning = (house: HouseState) => houseView(assessHouse(home(house, 80, 0.5), near, net), { fire: 0.5 }, street);
  const running = burning({ level: 2, goodMonths: 2, badMonths: 0 });
  assert.deepEqual([running.advice, running.warning, running.checks],
    ['A fire stops its growth. If it is still burning at the end of the month, its 2-month run starts over.', '', []]);
  assert.equal(afterHouseMonth(assessHouse(home({ level: 2, goodMonths: 2, badMonths: 0 }, 80, 0.5), near, net)).goodMonths, 0);
  assert.equal(burning({ level: 2, goodMonths: 0, badMonths: 2 }).warning,
    'If it is still burning at the end of the month, it moves a month closer to dropping to Cottage.');
  const ending = burning({ level: 2, goodMonths: 0, badMonths: 11 });
  assert.deepEqual([ending.warning, ending.urgent], ['If it is still burning at the end of the month, it drops to Cottage.', true]);
  assert.equal(afterHouseMonth(assessHouse(home({ level: 2, goodMonths: 0, badMonths: 11 }, 80, 0.5), near, net)).level, 1);
});

test('a House short of something says what, how much and what a broken run costs', () => {
  const ready = { level: 1, goodMonths: 6, badMonths: 0 } as const;
  const short = houseView(assessHouse(home(ready, 80), near, { labor: 6.6, jobs: 6, jobless: 0.09 }), { fire: 0 }, street);
  assert.deepEqual([short.months, short.progress], ['6 of 6 months', 1]);
  assert.equal(short.advice, 'To grow, add workplaces on these roads for 3 more residents.');
  assert.ok(short.coversNote, 'the job advice replaces the local note');
  const shortByFour = houseView(assessHouse(home(ready, 80), near, { labor: 33, jobs: 29, jobless: 0.12 }), { fire: 0 },
    { ...street, jobsShort: 4 });
  assert.equal(shortByFour.advice, 'To grow, add workplaces on these roads for 3 more residents. These roads are 4 jobs short.');
  const turn = houseView(assessHouse(home({ ...ready, goodMonths: 7 }, 80), near, { labor: 3.3, jobs: 20, jobless: 0 }), { fire: 0 }, street);
  assert.equal(turn.advice, `Ready to grow. ${FEW}, and only where their roads have jobs for the newcomers.`);
  const broken = houseView(assessHouse(home({ ...ready, goodMonths: 3 }, 71.6), { ...near, shop: false },
    { labor: 10, jobs: 6, jobless: 0.4 }), { fire: 0 }, { split: true, jobsShort: 4, shopsNearby: true, parkNearby: true });
  assert.deepEqual(marks(broken), ['+Happiness 60+', '-Working shop nearby', '-Jobs on its roads']);
  assert.equal(broken.advice, 'To grow, add workplaces on these roads (or connect them to the rest of town) and check the nearby store for road access and workers. ' +
    'These roads are 4 jobs short. Office Towers don\u2019t count, and a new Shop counts once it has workers. ' +
    'Fix this by the end of the month to keep its 3-month run.');
  const close = houseView(assessHouse(home({ level: 2, goodMonths: 0, badMonths: 0 }, 71.6), near, { labor: 3.3, jobs: 8, jobless: 0 }), { fire: 0 }, street);
  assert.equal(close.checks.find(c => c.key === 'happiness')!.label, 'Happiness just under 72', 'never rounds up to the threshold');
  const roadless = (goodMonths: number) => houseView(assessHouse({ occ: 0, happy: 20, fire: 0, house: { ...NEW_HOUSE, goodMonths } }, near, null),
    { fire: 0 }, street);
  assert.deepEqual([roadless(0).advice, roadless(0).coversNote, roadless(0).checks[0].label], ['To grow, add a road alongside.', true, 'Road access']);
  assert.equal(roadless(4).advice, 'To grow, add a road alongside. Fix this by the end of the month to keep its 4-month run.');
});

test('every ready House can grow at the close, but only the month\u2019s few places go, longest wait first', () => {
  const { town } = marketStreet();
  const w = town.world = new World(48, 16, 'river');
  for (let x = 1; x <= 6; x++) w.addRoad(x, 5);
  for (let x = 5; x >= 1; x--) {
    const b: Building = w.addBuilding(BT.HOUSE, x, 4, 0, 6);
    b.happy = 90;
    b.house = { ...NEW_HOUSE, goodMonths: 5 };
  }
  for (let x = 1; x <= 5; x++) w.addBuilding(BT.SHOP, x, 6, 0, 6);
  town.fromSave({ ...town.toSave(), tick: 8 * TICKS_PER_MONTH - 1, month: 7 });
  const homes: Building[] = [1, 2, 3, 4, 5].map(x => town.world.buildingAt(x, 4));
  const advice = (b: Building) => houseView(houseProgress(town, b)!, b, street).advice;
  for (const b of homes) assert.equal(advice(b), `Can grow at the end of this month. ${FEW}.`);
  town.sim.step();
  const waiting = homes.filter(b => b.house!.level === 1);
  assert.deepEqual([homes.length - waiting.length, waiting.length], [3, 2]);
  for (const b of waiting) assert.equal(advice(b), `Ready to grow. ${FEW}, and only where their roads have jobs for the newcomers.`);
});

test('the live street, cards and Help agree with the growth rule', () => {
  const { town, east, x, y, to } = marketStreet();
  to(6);
  const unmet = (v: ReturnType<typeof houseView>) => v.checks.filter(c => !c.met).map(c => c.key);
  const live = () => houseView(houseProgress(town, east)!, east, street);
  assert.deepEqual(unmet(live()), ['shop']);
  assert.ok(town.commit({ tool: 'shop', sx: x + 9, sy: y, ex: x + 9, ey: y }));
  to(7);
  assert.equal(live().advice, 'Can grow in 5 months if nothing changes.');
  to(12);
  assert.equal(live().level, 'Family Home, level 2 of 3');

  assert.equal(buildingCard(BUILDINGS[BT.HOUSE]).facts, '6 residents, up to 12');
  assert.equal(buildingCard(BUILDINGS[BT.APARTMENT]).facts, '60 residents');
  assert.equal(buildingCard(BUILDINGS[BT.HOUSE]).does, 'A low-cost home that grows on its own.');
  const rule = (level: 1 | 2 | 3) => assessHouse(home({ level, goodMonths: 0, badMonths: 0 }, 100), near, { labor: 0, jobs: 1, jobless: 0 });
  const minimum = (checks: readonly HouseCheck[]) => checks.flatMap(c => c.key === 'happiness' ? [c.minimum] : [])[0];
  const help = houseHelp();
  for (const fact of [
    `Family Home for ${rule(1).next!.capacity}`, `Townhouses for ${rule(2).next!.capacity}`,
    'Residents pay $1.50 a month each in taxes, $2 in a Family Home and $2.50 in Townhouses.',
    `${rule(1).next!.months} months in a row with happiness of ${minimum(rule(1).next!.checks)}`,
    `${rule(2).next!.months} more months with happiness of ${minimum(rule(2).next!.checks)}`,
    `happiness below ${minimum(rule(2).keep!.checks)}`, `below ${minimum(rule(3).keep!.checks)} or without a working shop`,
    'Months without a road or on fire count too.', 'a Park nearby',
  ]) assert.ok(help.includes(fact), fact);
});
