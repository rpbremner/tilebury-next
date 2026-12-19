// Every farm look's parts can be put back to front in all four views. Parts whose boxes overlap
// keep the order they were added in, so boxes that overlap in a chain (a fence's pieces round a
// plot, a cow beside the fence) can form a loop the sort can't settle, and it then draws parts out
// of order: the far fence over the roof, a trough over the pig behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FarmModel, orderParts } from '../../src/view/farms/model.ts';
import { FARM_ARTS } from '../../src/view/farms/farm-sprites.ts';

// Each model built while painting, with its parts' boxes; the parts draw nothing.
const models = new Set<FarmModel>();
FarmModel.prototype.add = function (this: FarmModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
  this.parts.push({ x0, y0, z0, x1, y1, z1, draw: () => {} });
  models.add(this);
};

// A painter that takes any call: the art only builds its model from the size, look and view.
const anything: object = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () { yield 0; yield 0; } : anything),
  apply: () => anything,
});
function painter(rot: number) {
  const known: Record<string | symbol, unknown> = { rot, B: 160, S: 160, night: false, lights: true };
  return new Proxy({}, { get: (_t, k) => (k in known ? known[k] : k === Symbol.toPrimitive ? () => 0 : anything) });
}

test('every farm look sorts back to front in all four views', { timeout: 30000 }, () => {
  const loops: string[] = [];
  for (const art of FARM_ARTS) {
    for (const size of [2, 3, 4]) for (let stage = 0; stage < art.looks.length; stage++) for (let rot = 0; rot < 4; rot++) {
      models.clear();
      art.paint(painter(rot) as never, 0, size, stage);
      assert.ok(models.size > 0, `${art.name} builds a model`);
      for (const m of models) {
        const stats = { loops: 0 };
        orderParts(m.parts, rot, size, stats);
        if (stats.loops) loops.push(`${art.name} ${size}x${size} "${art.looks[stage]}" view ${rot}: ${stats.loops}`);
      }
    }
  }
  assert.deepEqual(loops, []);
});
