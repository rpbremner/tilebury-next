import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dealTime, facingToward, findRoute, gateTiles, planTrip, roadFacing, sampleTrip, tilesBeside, tripDuration, type SheepState,
} from '../../src/view/farms/flock.ts';
import { ITEM_ART } from '../../src/view/farms/items.ts';
import { CHANGE, planChange, sampleChange } from '../../src/view/farms/transform.ts';

const N = 18;

// A farm with a straight road along side d (0 north, 1 east, 2 south, 3 west), facing it, and a
// one-tile partner across the road a few tiles along.
function town(size: number, d: number) {
  const road = new Uint8Array(N * N), farm = { x: 7, y: 7, size, facing: facingToward(d) };
  const line = d === 0 ? farm.y - 1 : d === 1 ? farm.x + size : d === 2 ? farm.y + size : farm.x - 1;
  for (let k = 0; k < N; k++) road[(d % 2 === 0 ? line * N + k : k * N + line)] = 1;
  const along = farm.x + size + 3, across = d === 0 || d === 3 ? line - 1 : line + 1;
  const partner = d % 2 === 0 ? { x: along, y: across, size: 1 } : { x: across, y: farm.y + size + 3, size: 1 };
  const isRoad = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && road[y * N + x] === 1;
  return { farm, partner, isRoad };
}

function inside(fp: { x: number; y: number; size: number }, x: number, y: number, margin = 0): boolean {
  return x > fp.x - margin && x < fp.x + fp.size + margin && y > fp.y - margin && y < fp.y + fp.size + margin;
}

test('a gate between two tiles routes from either, and a gate mid-tile from one', () => {
  for (let d = 0; d < 4; d++) {
    for (const size of [2, 3, 4]) {
      const { farm, isRoad } = town(size, d), tiles = gateTiles(farm);
      assert.equal(tiles.length, size % 2 === 0 ? 2 : 1, `size ${size}, side ${d}`);
      for (const [x, y] of tiles) assert.ok(isRoad(x, y), `gate tile ${x},${y} is on the road, side ${d}`);
    }
  }
});

test('a farm faces the road beside it, preferring the sides in view, and the south with none', () => {
  for (let d = 0; d < 4; d++) {
    for (const size of [2, 3, 4]) {
      const { farm, isRoad } = town(size, d);
      assert.equal(roadFacing(farm, isRoad), facingToward(d), `size ${size}, road on side ${d}`);
    }
  }
  const south = town(3, 2), north = town(3, 0), east = town(3, 1);
  const both = (a: typeof south, b: typeof south) => (x: number, y: number) => a.isRoad(x, y) || b.isRoad(x, y);
  assert.equal(roadFacing(south.farm, both(south, north)), facingToward(2));
  assert.equal(roadFacing(east.farm, both(east, north)), facingToward(1));
  assert.equal(roadFacing(south.farm, () => false), 0);
});

test('the flock leaves by the gate, keeps to the road, visits the door and comes home', () => {
  for (let d = 0; d < 4; d++) {
    for (const size of [2, 3, 4]) {
      const { farm, partner, isRoad } = town(size, d);
      const route = findRoute(N, isRoad, gateTiles(farm), tilesBeside(partner));
      assert.ok(route, `a route, size ${size}, side ${d}`);
      const trip = planTrip({ farm, partner, route, count: size + 3, item: ITEM_ART.SECONDHAND_FIDDLE });
      const pts = trip.pts, n = pts.length / 2;
      assert.ok(inside(farm, pts[0], pts[1]) && inside(farm, pts[2 * n - 2], pts[2 * n - 1]), 'starts and ends in the yard');
      assert.ok(!inside(partner, trip.door[0], trip.door[1]) && inside(partner, trip.door[0], trip.door[1], 0.5), 'the door is just outside the partner');
      for (let i = 0; i < n; i++) {
        const x = pts[2 * i], y = pts[2 * i + 1];
        const ok = isRoad(Math.floor(x), Math.floor(y)) || inside(farm, x, y, 1e-9) || inside(partner, x, y, 0.5);
        assert.ok(ok, `point ${x.toFixed(2)},${y.toFixed(2)} is on the road, size ${size}, side ${d}`);
        if (!inside(farm, x, y, 1e-9) && i > 0 && inside(farm, pts[2 * i - 2], pts[2 * i - 1], 1e-9)) {
          const out = d === 0 ? y < farm.y : d === 1 ? x > farm.x + size : d === 2 ? y > farm.y + size : x < farm.x;
          assert.ok(out, `leaves the plot on its gate side, size ${size}, side ${d}`);
        }
      }
    }
  }
});

test('sheep appear at the gate, the lead takes the item at the deal, and all are home at the end', () => {
  const { farm, partner, isRoad } = town(3, 2);
  const trip = planTrip({ farm, partner, route: findRoute(N, isRoad, gateTiles(farm), tilesBeside(partner))!, count: 6, item: ITEM_ART.SECONDHAND_FIDDLE });
  const out: SheepState[] = [];
  assert.equal(sampleTrip(trip, 0, out), 0);
  assert.ok(sampleTrip(trip, 2, out) > 0);
  const before = dealTime(trip) - 0.05, after = dealTime(trip) + 0.05;
  sampleTrip(trip, before, out);
  assert.equal(out[0].carry, 0);
  const seen = sampleTrip(trip, after, out);
  assert.equal(out[0].carry, ITEM_ART.SECONDHAND_FIDDLE);
  for (let i = 1; i < seen; i++) assert.equal(out[i].carry, 0);
  for (let t = 0; t <= tripDuration(trip); t += 0.25) {
    const k = sampleTrip(trip, t, out);
    assert.ok(k <= trip.count);
    for (let i = 0; i < k; i++) {
      assert.ok(out[i].frame >= 0 && out[i].frame <= 3 && out[i].dir >= 0 && out[i].dir <= 3);
      assert.ok(out[i].alpha >= 0 && out[i].alpha <= 1);
    }
  }
  assert.equal(sampleTrip(trip, tripDuration(trip) + 0.01, out), 0);
});

test('a changing farm scatters its sheep outward, facing the way they run, and they are gone by the end', () => {
  for (const size of [2, 3, 4]) {
    const fp = { x: 5, y: 5, size }, cx = 5 + size / 2, cy = 5 + size / 2, change = planChange(fp, 17 * size);
    const out: SheepState[] = [];
    assert.equal(sampleChange(change, 0, out), 0, 'nobody runs before the dust rises');
    const seen = sampleChange(change, CHANGE.SCATTER + 0.6, out);
    assert.ok(seen > 0);
    for (let i = 0; i < seen; i++) {
      const s = out[i], dx = s.x - cx, dy = s.y - cy;
      const away = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
      assert.equal(s.dir, away, `sheep at ${s.x.toFixed(2)},${s.y.toFixed(2)} faces away from the plot`);
      assert.equal(s.carry, 0);
    }
    assert.equal(sampleChange(change, CHANGE.END, out), 0, 'all gone by the end');
  }
});
