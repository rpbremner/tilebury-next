import type { CityReport } from '../core/city-history.ts';
import { TOOL_GROUPS } from '../core/config.js';
import type { TownFigures } from '../core/economy.ts';
import type { Town } from '../core/town.ts';
import { demandInfo } from './build-info.ts';
import { CITY_STATISTICS as copy, type StatsTabId } from './guide-copy.ts';
import { escapeHtml as esc } from './markup.ts';
import { bindComparisons, residentsPage, type MapSpot } from './resident-page.ts';
import { financesPage, jobsPage, populationPage } from './statistics-pages.ts';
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

export function openCityStatistics(ui: UI, initial: StatsTabId, trigger: HTMLElement | null, icon: (name: string) => string) {
  const town: Town = ui.game.town;
  ui.openContentDialog('statistics', dlg => {
    dlg.classList.add('city-stats');
    const tabs = copy.tabs.map(t => `<button type="button" role="tab" id="cityStatsTab-${t.id}" aria-controls="cityStatsPage">` +
      (t.icon === 'demand' ? '<i class="stats-glyph-demand" aria-hidden="true"></i>' : icon(t.icon)) +
      `<span>${esc(t.label)}</span></button>`).join('');
    dlg.innerHTML = `<header class="stats-head">
      <h2 id="cityStatsTitle">${copy.title}</h2>
      <div class="stats-tabs" role="tablist" aria-label="${copy.title}">${tabs}</div>
      <button type="button" class="icon-btn stats-close" data-act="close" aria-label="${copy.close}">${icon('close')}</button>
    </header>
    <div class="stats-page" id="cityStatsPage" role="tabpanel" tabindex="0"></div>`;
    const buttons = [...dlg.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const page = dlg.querySelector<HTMLElement>('#cityStatsPage')!;
    const spots: MapSpot[] = [];
    const mapButton = (label: string, spot: MapSpot) =>
      `<button type="button" class="stats-go" data-spot="${spots.push(spot) - 1}" aria-label="${copy.showOnMap}: ${esc(label)}">${copy.showOnMap}</button>`;
    page.addEventListener('click', e => {
      const button = (e.target as Element).closest<HTMLButtonElement>('[data-spot]');
      if (button) ui.showStatisticsSite(spots[Number(button.dataset.spot)]);
    });
    // The clock is paused for the dialog. Don't scan homes just to read a bar.
    let report: CityReport | undefined;
    function contents(tab: StatsTabId) {
      if (tab === 'demand') return demandDetails(town.sim.figures);
      if (tab === 'jobs') return jobsPage(town);
      report ??= ui.cityHistory.report();
      if (tab === 'population') return populationPage(town, report);
      if (tab === 'finances') return financesPage(town, report);
      return residentsPage(town, report, mapButton);
    }
    function show(index: number) {
      const tab = copy.tabs[index];
      buttons.forEach((button, i) => {
        button.setAttribute('aria-selected', String(index === i));
        button.tabIndex = index === i ? 0 : -1;
      });
      page.setAttribute('aria-labelledby', buttons[index].id);
      spots.length = 0;
      page.innerHTML = `<p class="stats-intro">${esc(tab.intro)}</p>` + contents(tab.id);
      if (tab.id === 'residents') bindComparisons(page, report!);
      page.scrollTop = 0;
      return buttons[index];
    }
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => show(index).focus({ preventScroll: true }));
      button.addEventListener('focus', () => button.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
      button.addEventListener('keydown', e => {
        const n = buttons.length;
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'ArrowLeft' ? (index + n - 1) % n
          : e.key === 'ArrowRight' ? (index + 1) % n : -1;
        if (next < 0) return;
        e.preventDefault();
        show(next).focus({ preventScroll: true });
      });
    });
    return show(copy.tabs.findIndex(tab => tab.id === initial));
  }, trigger);
}
