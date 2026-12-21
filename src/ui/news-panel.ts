import { MONTH_NAMES } from '../core/config.js';
import { headline, type NewsLog } from '../core/news.ts';
import { escapeHtml } from './markup.ts';
import type { UI } from './ui.js';

export function addNewsMenu(ui: UI) {
  const button = ui.addMenuItem('news', 'News', () => ui.openModal('news'));
  button.insertAdjacentHTML('beforeend', '<span id="newsCount"></span>');
}

export function updateNewsCount(ui: UI) {
  const { items, readThrough }: NewsLog = ui.game.town.news;
  const count = items.filter(item => item.id > readThrough).length;
  ui.$('newsCount')!.textContent = count ? `${count} new` : '';
}

export function openNews(ui: UI) {
  ui.openContentDialog('news', dlg => showNews(ui, dlg));
}

function showNews(ui: UI, dlg: HTMLElement) {
  const game = ui.game, log: NewsLog = game.town.news;
  ui.clearFarmNotices();
  dlg.innerHTML = `<div class="news-header"><h2>News</h2><button type="button" data-act="close">Close</button></div>` +
    (log.items.length ? '<ol class="news-list"></ol>' : '<p class="muted">No news yet. Check back for milestones, fire reports and sheep trades.</p>');
  const list = dlg.querySelector('ol');
  for (let i = log.items.length - 1; i >= 0; i--) {
    const item = log.items[i], row = document.createElement('li');
    const fresh = item.id > log.readThrough ? ' <b>New</b>' : '';
    row.innerHTML = `<div><small>${MONTH_NAMES[item.month]} ${item.year}${fresh}</small>` +
      `<span id="story-${item.id}">${escapeHtml(headline(item, game.cityName))}</span></div>`;
    if (item.x !== undefined) {
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.textContent = 'Show on map';
      jump.setAttribute('aria-describedby', `story-${item.id}`);
      jump.addEventListener('click', () => {
        ui.closeModal();
        game.jumpToNews(item);
      });
      row.appendChild(jump);
    }
    list!.appendChild(row);
  }
  if (log.readThrough < log.next - 1) {
    log.readThrough = log.next - 1;
    game.markUnsaved();
    updateNewsCount(ui);
  }
}
