import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { Town } from '../../src/core/town.ts';
import { MUSIC_TRACKS, type Music } from '../../src/ui/audio.js';
import { farm, flockEvent, savedFarm } from '../fast/fixtures/sheep-trade.ts';
import { meadowbank } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: { town: Town; music: Music; saveGame(): boolean; setSpeed(speed: number): void };
};

test('the game reopens with the Fiddle but no trip; replaying the same Studio cannot unlock a second track', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const example = meadowbank(), studio = meadowbank(10);
    example.to(4 * TICKS_PER_MONTH - 1);
    studio.to(14 * TICKS_PER_MONTH - 1);
    const context = await browser.newContext();
    await context.addInitScript(([key, save]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, save);
    }, [SAVE_KEY, JSON.stringify(example.town.toSave())]);
    const first = await openGame(context, site.url, 16);
    const trips = await first.page.evaluate(dt => {
      const g = (window as GameWindow).tilebury, trips: unknown[] = [];
      g.setSpeed(0);
      g.town.on(e => { if (e.type === 'flock') trips.push(e); });
      g.town.update(dt, 1);
      if (!g.saveGame()) throw new Error('Trade not saved');
      return trips;
    }, SIM_STEP);
    assert.deepEqual(trips, [flockEvent]);
    await first.page.clock.runFor(32);
    await first.page.close();
    const second = await openGame(context, site.url, 17);
    const result = await second.page.evaluate(({ dt, farmId, songs, before, settingsKey }) => {
      const g = (window as GameWindow).tilebury, t = g.town;
      const barn = t.world.buildings.get(farmId).farm;
      // No actual songs are locked yet. Treat the last two as locked in this context only.
      g.music.lock = i => i > 0 && !g.music.unlocked.has(songs[i]) ? 'Locked' : '';
      for (let attempt = 0; attempt < 2; attempt++) {
        t.fromSave(before);
        t.update(dt, 1);
      }
      return { barn, granted: JSON.parse(localStorage.getItem(settingsKey)!).unlockedSongs };
    }, { dt: SIM_STEP, farmId: farm.id, songs: MUSIC_TRACKS.map(t => t.id), before: studio.town.toSave(), settingsKey: SETTINGS_KEY });
    assert.deepEqual(result, { barn: savedFarm, granted: [MUSIC_TRACKS[1].id] });
    assert.deepEqual([...first.errors, ...second.errors], []);
  } finally {
    await browser.close();
    await site.close();
  }
});
