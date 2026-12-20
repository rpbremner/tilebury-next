import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import { afterHouseMonth, assessHouse, houseProgress, NEW_HOUSE, type HouseCheck, type HouseState } from '../../src/core/houses.ts';
import { buildingCard } from '../../src/ui/build-info.ts';
import { houseHelp, houseView, taxHelp, type Street } from '../../src/ui/house-inspector.ts';
import { december, july, june, may, top } from './fixtures/house-growth.ts';
import { marketStreet } from './lib/towns.ts';

const street: Street = { split: false, shopsNearby: false };
const near = { shop: true, park: true, police: true, fire: true };
const view = (sample: typeof may, s = street) => houseView(sample.progress, sample.building, s);
const marks = (v: ReturnType<typeof houseView>) => v.checks.map(c => `${c.met ? '+' : '-'}${c.label}`);
const home = (house: HouseState, happy: number, fire = 0) => ({ occ: 6, happy, fire, house });

test('the two Houses say what each needs, and what the next level holds and pays', () => {
  const east = view(june.east);
  assert.equal(east.level, 'Cottage, level 1 of 3');
  assert.deepEqual(east.steps.map(s => [s.name, s.current]), [['Cottage', true], ['Family Home', false], ['Townhouses', false]]);
  assert.deepEqual([east.heading, east.detail, east.months, east.progress],
    ['Next: Family Home', 'Room for 9 residents at $2.50 each', '0 of 6 months', 0]);
  assert.deepEqual(marks(east), ['+Happiness 60+', '-Working shop nearby', '+Jobs on its roads']);
  assert.equal(east.advice, `To grow, build a Shop within ${BUILDINGS[BT.SHOP].effects!.radius} tiles.`);
  assert.equal(view(may).advice, 'Grows at the end of this month if nothing changes.');
  assert.equal(view(july).advice, 'Grows in 5 months if nothing changes.');

  const west = view(june.west);
  assert.deepEqual([west.level, west.heading, west.detail], ['Family Home, level 2 of 3', 'Next: Townhouses', 'Room for 12 residents at $3 each']);
  assert.deepEqual(marks(west).filter(m => m.startsWith('-')), ['-Police cover', '-Fire cover']);
  assert.equal(west.advice, 'To grow, build a Police Station and a Fire Station nearby.');
  assert.match(view(december).advice, /Police Station and a Fire Station nearby and raise happiness by 4 points\.$/);

  const highest = view(top);
  assert.deepEqual([highest.heading, highest.months, highest.progress, highest.checks, highest.advice], ['Top level', '', null, [], '']);
  assert.equal(highest.keep, 'It keeps this level while happiness stays at 57 or more and a working shop is nearby.');
  assert.ok(!JSON.stringify([east, west, highest]).includes('\u2014'));
});

test('a falling House counts down to the month it drops, and says when it is safe again', () => {
  const net = { labor: 3.3, jobs: 8, jobless: 0 };
  const level2 = assessHouse(home({ level: 2, goodMonths: 0, badMonths: 5 }, 41.6), near, net);
  assert.equal(houseView(level2, { fire: 0 }, street).warning, 'Drops to Cottage in 7 months: happiness is below 45.');
  // The countdown follows the rule: seven more failing closes bring the drop.
  let state: HouseState = level2;
  for (let i = 0; i < 7; i++) state = afterHouseMonth(assessHouse(home(state, 41.6), near, net));
  assert.deepEqual(state, NEW_HOUSE);
  const last = assessHouse(home({ level: 3, goodMonths: 0, badMonths: 11 }, 70), { ...near, shop: false }, net);
  assert.equal(houseView(last, { fire: 0 }, street).warning,
    'Drops to Family Home at the end of this month: no working shop is nearby.');
  const fixed = houseView(assessHouse(home({ level: 3, goodMonths: 0, badMonths: 4 }, 70), near, net), { fire: 0 }, street);
  assert.deepEqual([fixed.warning, fixed.keep], ['', 'Recovering: it keeps its level if this holds to the end of the month.']);
  const burning = houseView(assessHouse(home({ level: 2, goodMonths: 2, badMonths: 3 }, 30, 0.5), near, net), { fire: 0.5 }, street);
  assert.deepEqual([burning.advice, burning.warning, burning.checks], ['Growth is paused while it burns.', '', []]);
});

test('a House ready to grow explains a wait for jobs or its turn, and a broken run before it resets', () => {
  const ready = { level: 1, goodMonths: 6, badMonths: 0 } as const;
  const short = houseView(assessHouse(home(ready, 80), near, { labor: 6.6, jobs: 6, jobless: 0.09 }), { fire: 0 }, street);
  assert.deepEqual([short.months, short.progress], ['6 of 6 months', 1]);
  assert.equal(short.advice, 'To grow, add workplaces on these roads for 3 more residents.');
  assert.ok(short.coversNote, 'the job advice replaces the local note');
  const turn = houseView(assessHouse(home({ ...ready, goodMonths: 7 }, 80), near, { labor: 3.3, jobs: 20, jobless: 0 }), { fire: 0 }, street);
  assert.equal(turn.advice, 'Ready to grow. Only a few Houses grow each month, so it may wait its turn.');
  const broken = houseView(assessHouse(home({ ...ready, goodMonths: 3 }, 71.6), { ...near, shop: false },
    { labor: 10, jobs: 6, jobless: 0.4 }), { fire: 0 }, { split: true, shopsNearby: true });
  assert.deepEqual(marks(broken), ['+Happiness 60+', '-Working shop nearby', '-Jobs on its roads']);
  assert.match(broken.advice, /^To grow, add workplaces on these roads \(or connect them to the rest of town\) and build a Shop within 6 tiles\. /);
  assert.match(broken.advice, /Offices and shops without workers don\u2019t count\. Fix this by the end of the month to keep its 3-month run\.$/);
  const close = houseView(assessHouse(home({ level: 2, goodMonths: 0, badMonths: 0 }, 71.6), near, { labor: 3.3, jobs: 8, jobless: 0 }), { fire: 0 }, street);
  assert.equal(close.checks.find(c => c.key === 'happiness')!.label, 'Happiness 71.6 of 72', 'never rounds up to the threshold');
  const roadless = houseView(assessHouse({ occ: 0, happy: 20, fire: 0, house: NEW_HOUSE }, near, null), { fire: 0 }, street);
  assert.deepEqual([roadless.advice, roadless.coversNote, roadless.checks[0].label], ['To grow, add a road alongside.', true, 'Road access']);
});

test('the live street, cards and Help agree with the growth rule', () => {
  const { town, east, x, y, to } = marketStreet();
  to(6);
  const unmet = (v: ReturnType<typeof houseView>) => v.checks.filter(c => !c.met).map(c => c.key);
  const live = () => houseView(houseProgress(town, east)!, east, street);
  assert.deepEqual(unmet(live()), ['shop']);
  assert.ok(town.commit({ tool: 'shop', sx: x + 9, sy: y, ex: x + 9, ey: y }));
  to(7);
  assert.equal(live().advice, 'Grows in 5 months if nothing changes.');
  to(12);
  assert.equal(live().level, 'Family Home, level 2 of 3');

  assert.equal(buildingCard(BUILDINGS[BT.HOUSE]).facts, '6 residents, up to 12');
  assert.equal(buildingCard(BUILDINGS[BT.APARTMENT]).facts, '60 residents');
  assert.match(buildingCard(BUILDINGS[BT.HOUSE]).does, /grows on its own/);
  const rule = (level: 1 | 2 | 3) => assessHouse(home({ level, goodMonths: 0, badMonths: 0 }, 100), near, { labor: 0, jobs: 1, jobless: 0 });
  const minimum = (checks: readonly HouseCheck[]) => checks.flatMap(c => c.key === 'happiness' ? [c.minimum] : [])[0];
  const help = houseHelp();
  for (const fact of [
    `Family Home for ${rule(1).next!.capacity}`, `Townhouses for ${rule(2).next!.capacity}`,
    `${rule(1).next!.months} months in a row with happiness of ${minimum(rule(1).next!.checks)}`,
    `${rule(2).next!.months} more months with happiness of ${minimum(rule(2).next!.checks)}`,
    `happiness below ${minimum(rule(2).keep!.checks)}`, `below ${minimum(rule(3).keep!.checks)} or without a working shop`,
  ]) assert.ok(help.includes(fact), fact);
  assert.equal(taxHelp(), 'Monthly taxes: $1.50 per worker and $2 per resident, or $2.50 in a Family Home and $3 in Townhouses.');
});
