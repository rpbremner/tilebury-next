import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Music, MUSIC_GAP, MUSIC_TRACKS } from '../../src/ui/audio.js';

test('each music file has a distinct saved ID and appears exactly once in the player', () => {
  const files = readdirSync(new URL('../../public/music/', import.meta.url)).filter(f => f.endsWith('.mp3'));
  assert.equal(new Set(MUSIC_TRACKS.map(t => t.id)).size, MUSIC_TRACKS.length);
  assert.deepEqual(MUSIC_TRACKS.map(t => t.src).sort(), files.map(f => `music/${f}`).sort());
});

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
  t.after(() => {
    for (const key of ['document', 'window', 'Audio']) Reflect.deleteProperty(globalThis, key);
  });
  const song = MUSIC_TRACKS[3];
  const game = {
    settings: { music: true, musicTrackId: song.id }, saveSettings() {},
    ui: { onMusicChanged() {}, toast(text: string) { alerts.push(text); } },
  };
  const player = new Music(game);
  assert.deepEqual([player.track, player.next(-1)], [0, 2]);
  player.kick();
  player.select(3);
  assert.match(alerts[0], /^Locked: .*Music Production Studio/);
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
  assert.deepEqual(reopened.playlist, [0, 1, 2, 3]);
  reopened.select(reopened.next(-1));
  assert.equal(loads.at(-1), song.src);
  reopened.select(4);
  assert.equal(reopened.track, 3, 'the next studio recording is still locked');
});
