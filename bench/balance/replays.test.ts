// Longer scenarios run separately in a window scheduled with Tilebury Coordination.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decision } from './replay.ts';
import { CITY_AGE } from './sites.ts';
import { pathways } from './mayors.ts';

test('land and road constraints change the real menu without credit for inaccessible housing', () => {
  const pocket = decision(4242, 'apartments', 6, 1, false, 'pocket');
  const lane = pocket.paths.find(p => p.id === 'lane')!;
  assert.ok(lane.actions.some(a => a.tool === 'road' && a.cost > 0));
  assert.equal(lane.months[0].capacity, pocket.paths.find(p => p.id === 'tower')!.months[0].capacity);
  const narrow = decision(4242, 'apartments', 6, 1, false, 'narrow');
  assert.ok(!narrow.paths.some(p => p.id === 'tower'));
  assert.ok(narrow.paths.find(p => p.id === 'four')!.months[0].capacity < lane.months[0].capacity);
});

test('the same income-funded city supports a matched central and remote decision', () => {
  const a = decision(4242, 'city', CITY_AGE, 1, false, 'streets');
  const b = decision(4242, 'city', CITY_AGE, 1, false, 'edge', a);
  assert.ok(a.history.at(-1)!.residents >= 2500);
  assert.ok(a.opening.some(r => r.afterMonth && r.afterMonth > 0));
  assert.equal(a.paths[0], b.paths[0]);
  const factory = (d: typeof a) => d.paths.find(p => p.id === 'factory')!.actions[0];
  assert.ok(factory(b).sx > factory(a).sx + 7);
});

test('builders replay identical starts and the short forecast includes doing nothing', () => {
  const runs = pathways(901, false, ['casual', 'optimizer'], 4);
  assert.deepEqual(pathways(901, false, ['casual'], 4), runs.slice(0, 2));
  for (const path of runs) {
    assert.deepEqual(path.turns[0].check, runs.find(r => r.limit === path.limit)!.turns[0].check);
    for (const t of path.turns) {
      if (path.policy === 'casual' && [2, 3].includes(t.when)) assert.equal(t.reason, 'pause');
      if (!t.check) continue;
      assert.ok(t.check.some(o => o.id === 'wait'));
      if (path.policy === 'optimizer') {
        assert.equal(t.check.find(o => o.id === t.target)!.cash, Math.max(...t.check.map(o => o.cash)));
      }
    }
  }
});

test('both land limits start from the same town, with each street extension paid once', () => {
  const [compact, open] = pathways(901, false, ['planner'], 16, 'starter');
  const stop = compact.turns.findIndex(t => t.reason === 'full');
  assert.ok(stop > 0);
  assert.deepEqual(compact.opening, open.opening);
  assert.deepEqual(compact.initial, open.initial);
  assert.ok(compact.turns.slice(stop).every(t => !t.actions.length && t.reason === 'full' && !t.check));
  assert.ok(open.turns.some(t => t.actions.some(a => a.tool === 'road' && a.cost > 0)));
  for (const path of [compact, open]) {
    const lots = path.turns.filter(t => t.reason === 'built').map(t => t.lot);
    assert.equal(lots.length, new Set(lots).size);
    assert.ok(lots.every(lot => lot !== null && lot >= 0 && lot < path.limit));
    let cash = path.initialCash;
    for (const turn of path.turns) {
      const spent = turn.actions.reduce((total, action) => total + action.cost, 0);
      assert.equal(spent, turn.reason === 'built' ? turn.price : 0);
      assert.ok(spent <= cash);
      cash += turn.result.net - spent;
      assert.equal(turn.funds, cash);
    }
  }
});
