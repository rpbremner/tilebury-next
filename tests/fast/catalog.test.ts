import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import * as config from '../../src/core/config.js';
import { budgetTown, findSite } from './lib/towns.ts';

test('saved type numbers resolve to the same buildings through config and the catalog', () => {
  assert.equal(config.BT, BT);
  assert.equal(config.BUILDINGS, BUILDINGS);
  // In save order, starting at 1, not toolbar order.
  const keys = [
    'house', 'apartment', 'shop', 'office', 'factory', 'park', 'townhall',
    'police', 'fire', 'tower', 'mall', 'stadium', 'ruins',
  ];
  assert.deepEqual(BT, Object.fromEntries(keys.map((key, i) => [key.toUpperCase(), i + 1])));
  assert.equal(Object.keys(BUILDINGS).length, keys.length);
  keys.forEach((key, i) => {
    const def = config.BUILDINGS[i + 1];
    assert.equal(def.key, key);
    assert.ok(def.name.trim() && def.label.trim() && def.does.trim(), key);
    assert.equal(Boolean(def.build.trim()), def.kind !== 'ruins', key);
    assert.ok(Number.isInteger(def.variants) && def.variants > 0 && def.height > 0, key);
    if (def.kind === 'res') assert.ok(def.residents > 0, key);
    else if (def.kind !== 'park' && def.kind !== 'ruins') assert.ok(def.jobs > 0, key);
    if (def.kind === 'service') assert.ok(def.radius > 0, key);
  });
});

test('each building except ruins has one tool that plans its footprint at the catalog price', () => {
  const { town } = budgetTown();
  const { x, y } = findSite(town, 4, 4);
  const missing = new Set<number>(Object.values(BT));
  for (const tool of config.TOOLS) {
    if (tool.building === undefined) continue;
    assert.ok(missing.delete(tool.building), `duplicate or unknown type for ${tool.id}`);
    const def = BUILDINGS[tool.building];
    assert.equal(config.TOOL_BY_ID[def.key], tool, def.key);
    const plan = town.plan({ tool: def.key, sx: x, sy: y, ex: x, ey: y });
    assert.ok(plan && plan.count === 1 && !plan.bad, def.key);
    assert.equal(plan.type, tool.building, def.key);
    assert.equal(plan.kind, def.size === 1 ? 'rect' : 'single', def.key);
    assert.equal(plan.size, def.size, def.key);
    assert.equal(plan.cost, def.cost, def.key);
  }
  assert.deepEqual([...missing], [BT.RUINS]);
});
