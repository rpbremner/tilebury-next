import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Music, MUSIC_GAP, MUSIC_TRACKS } from '../../src/ui/audio.js';

test('a locked song cannot load by preference, selection, autoplay or retry; a grant survives reopening', t => {
  const loads: string[] = [], alerts: string[] = [];
  class Player extends EventTarget {
    error = true;
    set src(url: string) { loads.push(url); }
    play() {}
    pause() {}
  }
  Object.assign(globalThis, {
    window: new EventTarget(), document: Object.assign(new EventTarget(), { createElement: () => new Player() }), Audio: Player,
  });
  const song = { id: 'test', name: 'Test track', src: 'test.mp3', unlock: 'Open a studio.' };
  MUSIC_TRACKS.push(song);
  t.after(() => {
    MUSIC_TRACKS.pop();
    for (const key of ['document', 'window', 'Audio']) Reflect.deleteProperty(globalThis, key);
  });
  const game = {
    settings: { music: true, musicTrackId: song.id }, saveSettings() {},
    ui: { onMusicChanged() {}, toast(text: string) { alerts.push(text); } },
  };
  const player = new Music(game);
  assert.deepEqual([player.track, player.next(-1)], [0, 2]);
  player.kick();
  player.select(3);
  assert.deepEqual(alerts, ['Locked: Open a studio.']);
  const audio = player.element();
  for (const event of ['ended', 'ended', 'error']) {
    audio.dispatchEvent(new Event(event));
    player.update(MUSIC_GAP);
  }
  assert.deepEqual(loads, [0, 1, 2, 0].map(i => MUSIC_TRACKS[i].src));
  assert.ok(player.unlock(song.id));
  assert.equal(player.unlock(song.id), false);
  assert.equal(player.track, 0);
  assert.equal(loads.length, 4);
  const reopened = new Music({ ...game, settings: structuredClone(game.settings) });
  reopened.select(reopened.next(-1));
  assert.equal(loads.at(-1), song.src);
});
