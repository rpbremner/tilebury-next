// Homes marked on the map (render.js syncMarks, drawHighlights): a placement's reach, with the
// homes it reaches first, and the homes a City Statistics map link lists.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT } from '../../src/core/config.js';
import { rotX, rotY } from '../../src/core/util.js';
import { World } from '../../src/core/world.js';
import { HIGHLIGHT_CAP, MARK, Renderer } from '../../src/view/render.js';

interface Ui { placementEffect?: { homeIds: number[]; firstIds: number[] } | null; statisticsMap?: { world: World; version: number; homeIds: Set<number> } | null }

function marker(world: World) {
  const ui: Ui = {};
  const r = {
    game: { ui, world },
    marks: { n: 0, listed: 0, ids: new Int32Array(HIGHLIGHT_CAP), kinds: new Uint8Array(HIGHLIGHT_CAP), effect: null, stats: null, stamp: 0 },
    sync() { Renderer.prototype.syncMarks.call(this); return this.marks; },
    list() { return Array.from(this.marks.ids.subarray(0, this.marks.n)).map((id, i) => [id, this.marks.kinds[i]]); },
  };
  return { ui, r };
}

test('a placement marks the homes it reaches, those it reaches first apart, and only redraws when they change', () => {
  const world = new World(16, 1, 'flat'), { ui, r } = marker(world);
  assert.equal(r.sync().n, 0);
  ui.placementEffect = { homeIds: [5, 6, 7], firstIds: [6] };
  const stamp = r.sync().stamp;
  assert.deepEqual(r.list(), [[5, MARK.REACHED], [6, MARK.FIRST], [7, MARK.REACHED]]);
  // The interface makes a new reach on every move of the pointer, mostly for the same homes.
  ui.placementEffect = { homeIds: [5, 6, 7], firstIds: [6] };
  assert.equal(r.sync().stamp, stamp, 'the same homes are not drawn again');
  ui.placementEffect = { homeIds: [5, 6, 7], firstIds: [] };
  assert.equal(r.sync().stamp, stamp + 1);
  assert.deepEqual(r.list(), [[5, MARK.REACHED], [6, MARK.REACHED], [7, MARK.REACHED]]);
  // A map link's homes come first; a stale link (the map has changed) marks nothing.
  ui.statisticsMap = { world, version: world.version, homeIds: new Set([9, 10]) };
  r.sync();
  assert.deepEqual(r.list(), [[9, MARK.LISTED], [10, MARK.LISTED], [5, MARK.REACHED], [6, MARK.REACHED], [7, MARK.REACHED]]);
  ui.placementEffect = null;
  r.sync();
  assert.deepEqual(r.list(), [[9, MARK.LISTED], [10, MARK.LISTED]]);
  ui.statisticsMap = { world, version: world.version - 1, homeIds: new Set([9]) };
  assert.equal(r.sync().n, 0);
  // However many homes, at most HIGHLIGHT_CAP are marked.
  ui.statisticsMap = null;
  ui.placementEffect = { homeIds: Array.from({ length: 1000 }, (_, i) => i + 1), firstIds: [1000] };
  assert.equal(r.sync().n, HIGHLIGHT_CAP);
});

test('a mark goes round the footprint on the ground, in every rotation', () => {
  const world = new World(12, 3, 'flat');
  const home = world.addBuilding(BT.TOWER, 4, 3, 0, 0), N = world.n;
  for (let rot = 0; rot < 4; rot++) {
    const pts: [number, number][] = [];
    const path = { moveTo(a: number, b: number) { pts.push([a, b]); }, lineTo(a: number, b: number) { pts.push([a, b]); }, closePath() {} };
    Renderer.prototype.footprintPath.call({ N, rot, game: { world } }, home, path);
    assert.equal(pts.length, 4 * home.size);
    // Lifted to the ground's height at each corner (K2 = 2 ZK per unit of height).
    const corners = [[4, 3], [7, 3], [7, 6], [4, 6]].map(([x, y]) => [rotX(rot, N, x, y), rotY(rot, N, x, y)]);
    for (const [a, b] of corners) {
      assert.ok(pts.some(([pa, pb]) => Math.abs((pa - a) - (pb - b)) < 1e-9 && pa < a && pb < b), `rot ${rot}: corner ${a},${b}`);
    }
  }
});
