import { MUSIC_TRACKS, type Music } from './audio.js';
import { escapeHtml } from './markup.ts';
import type { UI } from './ui.js';

type Icon = (name: string) => string;

// The current song, with buttons to step through the others.
export function buildSongPicker(music: Music, svgIcon: Icon) {
  const row = document.createElement('div');
  row.className = 'menu-song';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Song');
  row.innerHTML = `<button type="button" class="icon-btn" data-step="-1" title="Previous song" aria-label="Previous song">${svgIcon('chevl')}</button>` +
    `<span class="song">${svgIcon('note')}<span class="song-name" aria-live="polite"></span></span>` +
    `<button type="button" class="icon-btn" data-step="1" title="Next song" aria-label="Next song">${svgIcon('chevr')}</button>`;
  for (const b of row.querySelectorAll('button')) b.addEventListener('click', () => music.select(music.next(Number(b.dataset.step))));
  return row;
}

export function buildSongList(music: Music) {
  const list = document.createElement('details');
  list.id = 'songList';
  list.innerHTML = '<summary></summary><p id="songHint"></p>';
  list.addEventListener('keydown', e => {
    if (e.key === ' ') e.stopPropagation(); // Activate the control rather than pausing the town.
  });
  for (const [i, song] of MUSIC_TRACKS.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-item';
    button.innerHTML = `<span class="song-icon"></span><span>${escapeHtml(song.name)}<small>${escapeHtml(song.genre)}</small></span>`;
    button.addEventListener('click', () => music.select(i));
    list.appendChild(button);
  }
  return list;
}

export function updateSongControls(ui: UI, svgIcon: Icon) {
  const row = ui.$('menu')!.querySelector<HTMLElement>('.menu-song')!, on = !!ui.game.settings.music;
  const music: Music = ui.game.music;
  ui.setText('song', row.querySelector('.song-name'), music.name);
  row.title = `Song ${music.playlist.indexOf(music.track) + 1} of ${music.playlist.length}`;
  row.classList.toggle('off', !on);
  for (const b of row.querySelectorAll('button')) b.disabled = !on;
  const list = ui.$('songList')!, hint = ui.$('songHint')!;
  const next = MUSIC_TRACKS.find((_, i) => music.lock(i));
  list.querySelector('summary')!.textContent = `Songs: ${music.playlist.length} of ${MUSIC_TRACKS.length} unlocked`;
  hint.hidden = !next;
  hint.textContent = next ? `Next: ${next.name}. ${next.unlock}` : '';
  list.querySelectorAll('button').forEach((button, i) => {
    const song = MUSIC_TRACKS[i], lock = music.lock(i), current = i === music.track;
    button.disabled = !on || !!lock;
    button.title = lock;
    button.setAttribute('aria-current', String(current));
    button.setAttribute('aria-label', `${song.name}, ${song.genre}${lock ? ', locked' : ''}`);
    button.querySelector('.song-icon')!.innerHTML = svgIcon(lock ? 'lock' : current ? 'note' : 'play');
  });
}
