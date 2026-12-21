import { GUIDE_UI as words, fillGuide, type StatsTabId } from './guide-copy.ts';
import { guidePages, type GuideOptions, type GuidePage, type GuideTab } from './guide-pages.ts';
import { escapeHtml as h } from './markup.ts';
import type { UI } from './ui.js';

const hooks = new WeakMap<UI, GuideOptions>();

export function addGuideMenu(ui: UI, options: GuideOptions = {}) {
  hooks.set(ui, options);
  ui.addMenuItem('help', words.help, () => openHelp(ui)).setAttribute('aria-keyshortcuts', 'h ?');
  ui.addMenuItem('layers', words.encyclopedia, () => openGuide(ui, 'encyclopedia'));
}

// H, ? and the menu always start a fresh visit, at the top of the index.
export function openHelp(ui: UI) {
  openGuide(ui, 'help');
}

interface Location {
  tab: GuideTab;
  page?: GuidePage;
  query?: string;
}

interface Visit {
  location: Location;
  navTop: number;
  pageTop: number;
  expanded: boolean;
  focus?: string;
}

function openGuide(ui: UI, tab: GuideTab) {
  const opener = document.activeElement;
  const target = opener instanceof HTMLElement && opener !== document.body && !opener.closest('#menu, #flyout, #modal')
    ? opener : ui.$('btnMenu');
  ui.openContentDialog(tab, dlg => mount(ui, dlg, tab, hooks.get(ui) ?? {}), target);
}

function mount(ui: UI, dlg: HTMLElement, start: GuideTab, options: GuideOptions) {
  const book = guidePages(ui, options);
  dlg.classList.add('guide');
  dlg.setAttribute('aria-labelledby', 'guideName');
  const tabs: GuideTab[] = ['help', 'encyclopedia'];
  dlg.innerHTML = `
    <header class="guide-head" tabindex="-1" aria-labelledby="guideHeading">
      <span class="vh" id="guideName">${h(words.dialog)}</span><h2 class="vh" id="guideHeading"></h2>
      <div class="guide-tabs" role="tablist" aria-label="${h(words.dialog)}">${tabs.map(t =>
        `<button type="button" role="tab" id="guide-${t}" aria-controls="guidePanel" data-tab="${t}">${h(words[t])}</button>`
      ).join('')}</div>
      <label class="guide-search"><span class="vh">${h(words.searchLabel)}</span>
        <input type="search" placeholder="${h(words.search)}" autocomplete="off" maxlength="100" spellcheck="false">
      </label>
      <button type="button" class="icon-btn guide-close" data-act="close" aria-label="${h(words.close)}">${book.icon('close')}</button>
      <span class="vh" role="status"></span>
    </header>
    <div class="guide-main" id="guidePanel" role="tabpanel">
      <nav class="guide-nav"></nav>
      <article class="guide-page" tabindex="-1" aria-labelledby="guideTitle"></article>
    </div>`;
  const header = dlg.querySelector('header')!, heading = header.querySelector('h2')!;
  const tabButtons = [...header.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panel = dlg.querySelector<HTMLElement>('.guide-main')!;
  const nav = panel.querySelector('nav')!, page = panel.querySelector('article')!;
  const input = header.querySelector('input')!, announcement = header.querySelector('[role="status"]')!;
  const history: Visit[] = [];
  let here: Location = { tab: start };

  function remember(focus?: string) {
    history.push({
      location: here, navTop: nav.scrollTop, pageTop: page.scrollTop,
      expanded: !!page.querySelector('details[open]'), focus,
    });
  }

  function show(location: Location) {
    const { tab, query, page: doc } = location;
    const view = query ? 'search' : doc ? 'page' : 'index';
    const changed = here.tab !== tab || here.page?.index !== doc?.index;
    here = location;
    dlg.dataset.view = view;
    heading.textContent = words[tab];
    panel.setAttribute('aria-labelledby', `guide-${tab}`);
    for (const button of tabButtons) {
      const selected = button.dataset.tab === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    if (changed || !nav.childElementCount) {
      nav.setAttribute('aria-label', tab === 'help' ? words.topics : words.categories);
      nav.innerHTML = book.navigation(tab, doc?.index);
    }
    if (input.value !== (query ?? '')) input.value = query ?? '';
    const previous = history.at(-1)?.location;
    const place = previous?.query ? words.results : previous?.page?.title ?? words[tab];
    const back = `<button type="button" class="guide-crumb" aria-label="${h(fillGuide(words.backTo, { place }))}">` +
      `${book.icon('chevl')}${h(place)}</button>`;
    const results = query ? book.search(query) : null;
    page.hidden = view === 'index';
    page.innerHTML = page.hidden ? '' : back + (results?.html ?? doc!.render());
    announcement.textContent = results?.announcement ?? '';
    dlg.scrollTop = page.scrollTop = 0;
    if (page.hidden) nav.scrollTop = 0;
    else if (changed) nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }

  function go(button: HTMLElement) {
    const key = button.dataset.go!;
    if (key.startsWith('stats/')) {
      options.openStats?.(key.slice('stats/'.length) as StatsTabId);
      return;
    }
    const doc = book.pages.get(key);
    if (!doc) return;
    if (nav.contains(button) && (here.page || here.query)) {
      // Selecting another section in the sidebar starts a new branch.
      history.length = 0;
      history.push({ location: { tab: doc.tab }, navTop: 0, pageTop: 0, expanded: false, focus: key });
    } else remember(key);
    show({ tab: doc.tab, page: doc });
    page.focus({ preventScroll: true });
  }

  function back(searchFocus = false) {
    const last = history.pop();
    if (!last) return;
    show(last.location);
    const details = page.querySelector('details');
    if (details) details.open = last.expanded;
    nav.scrollTop = last.navTop;
    page.scrollTop = last.pageTop;
    if (here.query || searchFocus) input.focus({ preventScroll: true });
    else {
      const pane = here.page ? page : nav;
      const previous = [...pane.querySelectorAll<HTMLElement>('[data-go]')].find(b => b.dataset.go === last.focus);
      (previous ?? (here.page ? page : header)).focus({ preventScroll: true });
      previous?.scrollIntoView({ block: 'nearest' });
    }
  }

  function selectTab(index: number) {
    history.length = 0;
    show({ tab: tabs[index] });
    tabButtons[index].focus({ preventScroll: true });
  }
  tabButtons.forEach((button, i) => button.addEventListener('click', () => selectTab(i)));
  panel.addEventListener('click', e => {
    const button = e.target instanceof Element && e.target.closest('button');
    if (!button) return;
    if (button.classList.contains('guide-crumb')) back();
    else if (button.dataset.go) go(button);
  });
  input.addEventListener('input', () => {
    const query = input.value;
    if (!query.trim()) {
      if (here.query) back(true);
      return;
    }
    if (!here.query) remember();
    show({ tab: here.tab, query });
  });

  // Bound to this mount's children, never to the shared dialog or window.
  function keydown(e: KeyboardEvent) {
    if (e.isComposing) return;
    const tab = tabButtons.indexOf(e.target as HTMLButtonElement);
    if (e.key === 'Tab') {
      const stops = [...dlg.querySelectorAll<HTMLElement>('button:not(:disabled), input, summary')]
        .filter(el => el.tabIndex >= 0 && el.getClientRects().length);
      if (e.shiftKey && (e.target === header || e.target === stops[0])) stops.at(-1)!.focus();
      else if (!e.shiftKey && e.target === stops.at(-1)) stops[0].focus();
      else return;
    } else if (tab !== -1 && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      selectTab(e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : 1 - tab);
    } else if (e.target === input && here.query && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      const first = page.querySelector<HTMLElement>('.guide-result');
      if (first) e.key === 'Enter' ? go(first) : first.focus();
    } else if (e.target === input && here.query && e.key === 'Escape') {
      back(true);
    } else if (e.target !== input && e.key === '/' && !e.ctrlKey && !e.metaKey) {
      input.focus();
    } else if (history.length && ((e.altKey && e.key === 'ArrowLeft') || (e.key === 'Backspace' && e.target !== input))) {
      back();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  header.addEventListener('keydown', keydown);
  panel.addEventListener('keydown', keydown);
  show(here);
  return header;
}
