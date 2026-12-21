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
  list.innerHTML = '<summary>Songs</summary>';
  list.addEventListener('keydown', e => {
    if (e.key === ' ') e.stopPropagation(); // Activate the control rather than pausing the town.
  });
  list.addEventListener('click', e => {
    const button = e.target instanceof Element && e.target.closest<HTMLButtonElement>('button[data-track]');
    if (button && !button.disabled) music.select(Number(button.dataset.track));
  });
  return list;
}

export function updateSongControls(ui: UI, svgIcon: Icon) {
  const row = ui.$('menu')!.querySelector<HTMLElement>('.menu-song')!, on = !!ui.game.settings.music;
  const music: Music = ui.game.music;
  ui.setText('song', row.querySelector('.song-name'), music.name);
  row.classList.toggle('off', !on);
  for (const b of row.querySelectorAll('button')) b.disabled = !on;
  // Keep the catalog index, not the position in the playable list. Grants can arrive
  // out of order. Leave the other buttons (and keyboard focus) in place on a grant.
  const list = ui.$('songList')!;
  let next = list.querySelector('button');
  for (const i of music.playlist) {
    const song = MUSIC_TRACKS[i], current = i === music.track;
    if (next?.dataset.track !== String(i)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'menu-item';
      button.dataset.track = String(i);
      button.setAttribute('aria-label', `${song.name}, ${song.genre}`);
      button.innerHTML = `<span class="song-icon"></span><span>${escapeHtml(song.name)}<small>${escapeHtml(song.genre)}</small></span>`;
      list.insertBefore(button, next);
      next = button;
    }
    const button = next;
    button.disabled = !on;
    button.setAttribute('aria-current', String(current));
    button.querySelector('.song-icon')!.innerHTML = svgIcon(current ? 'note' : 'play');
    next = button.nextElementSibling as HTMLButtonElement | null;
  }
}
