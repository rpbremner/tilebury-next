import { TOOL_GROUPS } from '../core/config.js';
import type { TownFigures } from '../core/economy.ts';
import { demandInfo } from './build-info.ts';
import { CITY_STATISTICS as copy } from './guide-copy.ts';
import { escapeHtml as esc } from './markup.ts';
import type { UI } from './ui.js';

export function demandDetails(figures: TownFigures): string {
  let bars = '';
  for (const group of TOOL_GROUPS) {
    if (!('bar' in group)) continue;
    const value = figures.demand[group.bar], info = demandInfo(group.bar, figures);
    const negative = value < 0 ? '1' : '0';
    const notes = [info.meaning, info.advice, info.split].filter(Boolean).map(text => `<p>${esc(text)}</p>`).join('');
    bars += `<li class="stats-bar" data-group="${group.id}" data-neg="${negative}" style="--stripe:${group.color}">
      <b class="stats-bar-letter">${group.bar.toUpperCase()}</b>
      <div class="stats-bar-head"><b>${esc(group.name)}</b><strong>${esc(info.state)}</strong></div>
      <span class="stats-gauge" aria-hidden="true"><i data-neg="${negative}" style="width:${Math.round(Math.abs(value) * 50)}%"></i></span>
      <div class="stats-bar-text"><p class="stats-bar-numbers">${esc(info.numbers)}</p>${notes}</div>
    </li>`;
  }
  return `<ul class="stats-demand">${bars}</ul>`;
}

export function openDemand(ui: UI, trigger: HTMLElement, icon: (name: string) => string) {
  const demand = copy.tabs.find(t => t.id === 'demand')!;
  ui.openContentDialog('statistics', dlg => {
    dlg.classList.add('city-stats');
    dlg.innerHTML = `<header class="stats-head">
      <h2 id="cityStatsTitle">${copy.title}</h2>
      <button type="button" class="icon-btn stats-close" data-act="close" aria-label="${copy.close}">${icon('close')}</button>
    </header>
    <div class="stats-page" tabindex="0"><h3>${demand.label}</h3><p class="stats-intro">${demand.intro}</p>
      ${demandDetails(ui.game.sim.figures)}
    </div>`;
    return dlg.querySelector<HTMLButtonElement>('.stats-close');
  }, trigger);
}
