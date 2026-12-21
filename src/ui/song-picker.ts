import type { Music } from './audio.js';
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

export function updateSongControls(ui: UI) {
  const row = ui.$('menu')!.querySelector<HTMLElement>('.menu-song')!, on = !!ui.game.settings.music;
  const music: Music = ui.game.music;
  ui.setText('song', row.querySelector('.song-name'), music.name);
  row.classList.toggle('off', !on);
  for (const b of row.querySelectorAll('button')) b.disabled = !on;
}
