import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { taxText } from '../../src/ui/inspector.ts';
import type { Town } from '../../src/core/town.ts';
import type { Renderer } from '../../src/view/render.js';
import { marketStreet } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; renderer: Renderer; selectedId: number;
    select(id: number): void; setSpeed(speed: number): void; update(dt: number): void;
    saveGame(): boolean;
  };
};

test('Market Street: promotion changes the selected roof in place on WebGL2 and Canvas', async () => {
  const { town, west, east, x, y, to } = marketStreet();
  to(5);
  const site = await serveGame(), browser = await launch();
  try {
    for (const query of ['', '?renderer=canvas']) {
      const context = await browser.newContext();
      await context.addInitScript(([key, save]) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, save);
      }, [SAVE_KEY, JSON.stringify(town.toSave())]);
      const { page, errors } = await openGame(context, site.url + query, 340);
      const result = await page.evaluate(({ w, e, x, y, step, month }) => {
        const g = (window as GameWindow).tilebury, r = g.renderer, t = g.town;
        const west = t.world.buildings.get(w), east = t.world.buildings.get(e);
        t.settings.fires = false;
        r.setZoomNow(76);
        r.centerOn(x + 5.5, y + 0.5);
        g.select(w);
        function read(m: number) {
          g.setSpeed(1);
          for (let i = t.sim.tick; i < m * month; i++) g.update(step);
          g.setSpeed(0);
          g.update(0.6); // let the pop settle without another tick
          r.render(0);
          const outline: number[][] = r.silhouette(west);
          const roof = outline.reduce((a, b) => a[1] <= b[1] ? a : b);
          const rows = document.querySelector('#inspRows')!.textContent;
          return {
            levels: [west.house.level, east.house.level],
            rows, residents: west.occ,
            roof: roof[1], picked: r.pickBuilding(roof[0], roof[1] + 2)?.id, selected: g.selectedId,
          };
        }
        const before = read(5), june = read(6);
        const build = (tool: string, dx: number, dy: number) =>
          t.commit({ tool, sx: x + dx, ex: x + dx, sy: y + dy, ey: y + dy });
        if (!build('shop', 9, 0)) throw new Error('The east Shop could not open');
        const december = read(12);
        if (!build('police', 2, 2) || !build('fire', 5, 2)) throw new Error('Services could not open');
        const top = read(24);
        return { before, june, december, top, gpu: !!r.webgl, saved: g.saveGame() };
      }, { w: west.id, e: east.id, x, y, step: SIM_STEP, month: TICKS_PER_MONTH });
      const { before, june, december, top } = result;
      assert.equal(result.gpu, !query);
      assert.ok(result.saved);
      assert.deepEqual([before.levels, june.levels, december.levels, top.levels],
        [[1, 1], [2, 1], [2, 2], [3, 3]]);
      assert.ok(before.roof > june.roof && june.roof === december.roof && december.roof > top.roof);
      for (const stage of [before, june, december, top]) {
        assert.equal(stage.selected, west.id);
        assert.equal(stage.picked, west.id);
      }
      for (const [stage, capacity, rate] of [[june, 9, 1.5], [top, 12, 2]] as const) {
        assert.ok(stage.rows.includes(`${stage.residents} / ${capacity}`), stage.rows);
        assert.ok(stage.rows.includes(`${taxText(stage.residents * rate)}/mo`), stage.rows);
      }
      await page.close();
      const again = await openGame(context, site.url + query, 341);
      assert.deepEqual(await again.page.evaluate(ids => {
        const { town } = (window as GameWindow).tilebury;
        return ids.map(id => town.world.buildings.get(id).house.level);
      }, [west.id, east.id]), [3, 3]);
      assert.deepEqual([...errors, ...again.errors], []);
      await context.close();
    }
  } finally {
    await browser.close();
    await site.close();
  }
});
