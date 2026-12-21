import '../../src/main.js';
import { first, openings } from './memory.js';

window.addEventListener('hashchange', () => location.reload());
window.addEventListener('DOMContentLoaded', () => {
  // Saves omit vehicles. Play three seconds before the first frame so the
  // delivery truck and fans are already moving. No month closes in this span.
  const game = window.tilebury, { ui, renderer, world } = game;
  if (first.traffic) {
    for (let i = 0; i < 3 * 16; i++) game.update(1 / 16);
    ui.update();
  }
  game.setSpeed(0);

  // Frame the opening between the controls. On a phone, look across
  // the farms into town. Never undo a player's pan, turn or zoom.
  let framed;
  function frameOpening() {
    if (game.world !== world) return;
    if (framed && (framed.u !== renderer.camU || framed.v !== renderer.camV ||
        framed.rot !== renderer.rot || framed.zoom !== renderer.targetZoom)) return;
    const camera = first.save.camera;
    const { u, v, rot, zoom } = ui.compact.matches ? { ...camera, ...first.compact } : camera;
    const top = Math.max(ui.$('hud').getBoundingClientRect().bottom, ui.$('controls').getBoundingClientRect().bottom,
      ui.compact.matches ? ui.$('newsDock').querySelector('.news-bar').getBoundingClientRect().bottom : 0);
    const bottom = ui.$('toolbar').getBoundingClientRect().top;
    const x = first.id === 'factory-row' ? Math.max(0, (352 - renderer.w) / 2) : 0;
    renderer.setZoomNow(zoom);
    renderer.camU = u;
    renderer.camV = v;
    renderer.rot = rot;
    renderer.pan(x, (top + bottom - renderer.h) / 2);
    ui.onViewRotated();
    framed = { u: renderer.camU, v: renderer.camV, rot, zoom };
  }
  frameOpening();
  window.addEventListener('resize', frameOpening);

  // One entry in place of Save now. Use the game's modal for pause, focus,
  // Escape and dismissal, leaving the normal controls and toolbar alone.
  const menu = ui.$('menu');
  for (const b of menu.querySelectorAll('.menu-item')) if (b.textContent === 'Save now') b.remove();
  const starts = ui.addMenuItem('play', 'Choose a start\u2026', () => {
    ui.openContentDialog('starts', dlg => {
      dlg.innerHTML = `<h2>Choose a start</h2><p class="muted">This replaces your current city.</p>
        <div class="field"></div><div class="actions"><button type="button" data-act="close">Cancel</button></div>`;
      const list = dlg.querySelector('.field');
      for (const { id, label } of openings) {
        list.append(ui.addMenuItem('play', label, () => {
          if (location.hash === `#${id}`) location.reload();
          else location.hash = id;
        }));
      }
    }, ui.$('btnMenu'));
  });
  starts.setAttribute('aria-haspopup', 'dialog');
  starts.addEventListener('keydown', e => { if (e.key === ' ') e.stopPropagation(); });
  const note = document.createElement('small');
  note.className = 'muted';
  note.textContent = 'Temporary town. Reload to start over.';
  menu.prepend(note, starts);
});
