import '../../src/main.js';
import { openings } from './memory.js';

window.addEventListener('hashchange', () => location.reload());
window.addEventListener('DOMContentLoaded', () => {
  // The shell's listener has opened the slot, but its first frame hasn't run.
  const game = window.tilebury, { ui, renderer, world } = game;
  game.setSpeed(0);

  // Allow for a wrapped HUD and the office at the west end of the street.
  // Shift only by the change in clearance, never undo the player's pan or zoom.
  let dx = 0, dy = 0;
  function frameStreet() {
    if (game.world !== world) return;
    const top = Math.max(ui.$('hud').getBoundingClientRect().bottom, ui.$('controls').getBoundingClientRect().bottom);
    const bottom = ui.$('toolbar').getBoundingClientRect().top;
    const x = Math.max(0, (352 - renderer.w) / 2), y = Math.max(0, (top + bottom - renderer.h) / 2);
    renderer.pan(x - dx, y - dy);
    dx = x;
    dy = y;
  }
  frameStreet();
  window.addEventListener('resize', frameStreet);

  const menu = ui.$('menu');
  for (const b of menu.querySelectorAll('.menu-item')) if (b.textContent === 'Save now') b.remove();
  const starts = openings.map(({ id, label }) => {
    const button = ui.addMenuItem('play', label, () => {
      if (location.hash === `#${id}`) location.reload();
      else location.hash = id;
    });
    button.addEventListener('keydown', e => { if (e.key === ' ') e.stopPropagation(); });
    return button;
  });
  const note = document.createElement('small');
  note.className = 'muted';
  note.textContent = 'Temporary town. Reload to start over.';
  menu.prepend(note, ...starts, Object.assign(document.createElement('div'), { className: 'menu-sep' }));
});
