import { BUILDINGS, CATEGORIES, HOUSE_LEVELS } from '../core/catalog.ts';
import { TOOLS } from '../core/config.js';
import { scaleTax } from '../core/economy.ts';
import type { Town } from '../core/town.ts';
import { fmtInt } from '../core/util.js';
import { demandInfo } from './build-info.ts';
import { encyclopedia, guideFacts, type CatalogOptions, type Chapter, type Entry, type Picture } from './guide-catalog.ts';
import {
  CITY_STATISTICS, ENCYCLOPEDIA_LABELS as label, ENCYCLOPEDIA_STATUS as status, GUIDE_UI as words, HELP_GROUPS, HELP_TOPICS, NOUNS,
  counted, fillGuide, keyParts, type GuideKeyRow, type GuideLink, type GuideSection, type StatsTabId,
} from './guide-copy.ts';
import { LEVELS, houseHelp, levelName } from './house-inspector.ts';
import { taxText } from './inspector.ts';
import { escapeHtml as h, toolName } from './markup.ts';
import type { UI } from './ui.js';

export type GuideTab = 'help' | 'encyclopedia';
export interface GuideOptions extends CatalogOptions {
  svgIcon?: (name: string) => string;
  openStats?: (tab: StatsTabId) => void;
}

export interface GuidePage {
  tab: GuideTab;
  key: string;
  index: string; // Which item to mark in the sidebar, including for an entry.
  title: string;
  group: string;
  art: Picture;
  state?: Entry['state'];
  status?: string;
  keywords?: readonly string[];
  lines: string[];
  render: () => string;
}

const keyOf = (link: GuideLink) => 'topic' in link ? `topic/${link.topic}`
  : 'stats' in link ? `stats/${link.stats}` : link.entry ? `${link.category}/${link.entry}` : `category/${link.category}`;
const title = (name: string) => `<h3 class="guide-title" id="guideTitle">${h(name)}</h3>`;
const state = (item: Pick<Entry, 'state'>) => item.state ? ` data-state="${item.state}"` : '';
const subhead = (text: string) => text ? `<h4 class="guide-subhead">${h(text)}</h4>` : '';
const keys = (text: string) => keyParts(text).map(p => p.key ? `<kbd>${h(p.text)}</kbd>` : h(p.text)).join('');

function keyRows(rows: readonly GuideKeyRow[]) {
  return `<ul class="guide-keys">${rows.map(row =>
    `<li><span>${keys(row.action)}</span> <span>${keys(row.how)}</span></li>`).join('')}</ul>`;
}

function grouped<T>(items: T[], group: (item: T) => string, render: (item: T) => string, style: string) {
  const sections = new Map<string, string[]>();
  for (const item of items) {
    const name = group(item);
    if (!sections.has(name)) sections.set(name, []);
    sections.get(name)!.push(`<li>${render(item)}</li>`);
  }
  return Array.from(sections, ([name, rows]) =>
    `${subhead(name)}<ul class="${style}">${rows.join('')}</ul>`).join('');
}

// Search the actual copy, including key caps, resolved numbers and expandable rules.
// An inert template keeps extracting the text independent of the visible scroll panes.
function sectionLines(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return [...template.content.querySelectorAll('summary, h4, p, li')].map(el => el.textContent!.trim());
}

const normalize = (s: string) => s.toLowerCase().replaceAll('\u2019', "'").replaceAll('\u00d7', 'x');

function marked(text: string, terms: string[]) {
  const source = normalize(text);
  let result = '', from = 0;
  while (from < source.length) {
    let start = source.length, length = 0;
    for (const term of terms) {
      const i = source.indexOf(term, from);
      if (i >= 0 && i < start) { start = i; length = term.length; }
    }
    result += h(text.slice(from, start));
    if (!length) break;
    result += `<mark>${h(text.slice(start, start + length))}</mark>`;
    from = start + length;
  }
  return result;
}

export function guidePages(ui: UI, options: GuideOptions) {
  const town: Town = ui.game.town;
  const facts = guideFacts(town.taxRate), chapters = encyclopedia(town, ui.game.music, facts, options);
  const pages = new Map<string, GuidePage>(), aliases = new Map<string, string>();
  const types = new Map<string, number>(Object.entries(BUILDINGS).map(([type, d]) => [d.key, Number(type)]));
  const fill = (text: string) => fillGuide(text, facts);
  const icons = new Map<string, string>();
  function icon(name: string) {
    if (options.svgIcon) return options.svgIcon(name);
    if (!icons.has(name)) {
      // Older shells expose the icon set through the toolbar button factory.
      const button = ui.makeToolButton({ id: name, name, icon: name });
      icons.set(name, button.querySelector('svg')!.outerHTML);
    }
    return icons.get(name)!;
  }
  function image(picture: Picture) {
    if ('icon' in picture) return icon(picture.icon);
    const src = 'level' in picture ? ui.houseThumb(picture.level, 0)
      : 'farm' in picture ? ui.growthThumb(picture.farm, picture.stage)
      : 'item' in picture ? ui.tradePicture(picture.item)
      : types.has(picture.building) ? ui.thumb(types.get(picture.building)) : '';
    return src ? `<img alt="" src="${src}">` : '';
  }
  const art = (picture: Picture, large = false) =>
    `<span class="guide-art${large ? ' guide-art-lg' : ''}" aria-hidden="true">${image(picture)}</span>`;

  function seeAlso(links: readonly GuideLink[] = []) {
    const buttons = links.map(link => {
      const ref = keyOf(link), key = aliases.get(ref) ?? ref;
      let name = pages.get(key)?.title;
      if ('stats' in link && options.openStats) {
        name = fillGuide(words.statsLink, { name: CITY_STATISTICS.tabs.find(t => t.id === link.stats)!.label });
      }
      return name ? `<button type="button" class="guide-link" data-go="${h(key)}">${h(name)}</button>` : '';
    }).join('');
    return buttons ? `<nav class="guide-see" aria-label="${h(words.seeAlso)}"><h4>${h(words.seeAlso)}</h4>` +
      `<div class="guide-links">${buttons}</div></nav>` : '';
  }

  function slot(section: Extract<GuideSection, { kind: 'slot' }>) {
    switch (section.slot) {
      case 'demand-bars': return `<ul class="guide-demand">${CATEGORIES.map(g => {
        if (!('bar' in g) || !g.bar) return '';
        const { meaning } = demandInfo(g.bar, town.sim.figures);
        return `<li style="--stripe:${h(g.color)}"><b>${h(g.bar.toUpperCase())}</b> ` +
          `<span><strong>${h(g.name)}</strong> ${h(meaning)}</span></li>`;
      }).join(' ')}</ul>`;
      case 'tool-keys': return keyRows(TOOLS.filter(t => t.key).map(t => ({ action: toolName(t), how: `[${t.key}]` })));
      case 'house-levels': return `<ul class="guide-levels">${LEVELS.map(level => {
        const { capacity, taxPerResident } = HOUSE_LEVELS[level];
        const tax = town.mode === 'budget' ? ` <span>${h(taxText(scaleTax(taxPerResident, town.taxRate)))}/mo each</span>` : '';
        return `<li>${image({ level })}<b>${h(levelName(level))}</b> ` +
          `<span>${h(counted(fmtInt(capacity), capacity, NOUNS.resident))}</span>${tax}</li>`;
      }).join(' ')}</ul>`;
      case 'house-rules':
        if (town.mode === 'budget') return `<p>${h(houseHelp(town.taxRate))}</p>`;
        // The inspector's long summary includes tax rates. Use the same checklists
        // as the Encyclopedia instead in a town that doesn't collect taxes.
        return chapters.find(c => c.id === 'levels')!.entries.filter(e => 'level' in e.art)
          .map(e => `<p><b>${h(e.name)}.</b> ${h(e.how || e.text)} ${h(e.keep ?? '')}</p>`).join(' ');
    }
  }

  function sectionHtml(s: GuideSection) {
    const heading = s.heading ? `<h4>${h(fill(s.heading))}</h4> ` : '';
    const body = s.kind === 'text' ? `<p>${keys(fill(s.text))}</p>` : s.kind === 'keys' ? keyRows(s.rows) : slot(s);
    return s.kind === 'slot' && s.more
      ? `<details class="guide-more"><summary>${h(fill(s.more))}</summary> ${heading}${body}</details>`
      : `<section class="guide-sec">${heading}${body}</section>`;
  }

  function chapterHtml(c: Chapter) {
    const grid = grouped(c.entries, e => e.group ?? '', e => {
      const key = keyOf({ category: c.id, entry: e.id });
      const caption = e.name === e.status ? e.how : e.status ?? e.sub;
      return `<button type="button" class="guide-card" data-go="${h(key)}"${state(e)}>${art(e.art)}` +
        `<span class="guide-card-name">${h(e.name)}</span>` +
        `<span class="guide-card-sub">${h(caption ?? '')}</span></button>`;
    }, 'guide-grid');
    const next = c.id === 'songs' && c.entries.find(e => e.state === 'next');
    const progress = ['goods', 'songs', 'outcomes'].includes(c.id) ? `<b>${h(c.count)}.</b> ` : '';
    const tip = next ? `<details class="guide-more"><summary>${h(status.next)}: ${h(next.name)}</summary>` +
      `<p>${h(next.how)}</p></details>` : '';
    return `${title(c.title)}<p class="guide-intro">${progress}${h(c.intro)}</p>${tip}` +
      (grid || `<p class="guide-empty">${h(words.empty)}</p>`) +
      (c.id === 'buildings' ? seeAlso([{ category: 'outcomes' }]) : '');
  }

  function entryHtml(e: Entry) {
    const tone = e.state === 'next' ? 'accent' : e.state === 'locked' ? 'ok' : e.state ? '' : 'good';
    const badge = e.status && e.name !== e.status ? `<div class="guide-badges"><span class="guide-badge" data-tone="${tone}">${h(e.status)}</span></div>` : '';
    const rows = e.facts?.map(([name, value, style]) => {
      const text = style === 'key' ? `<kbd>${h(value)}</kbd>` : style
        ? `<span class="chip ${style}">${h(value)}</span>` : h(value);
      return `<div><dt>${h(name)}</dt><dd>${text}</dd></div>`;
    }).join('');
    const locked = e.state === 'next' || e.state === 'locked';
    const how = e.keep ? label.toReach : label.howToGet;
    return `<div class="guide-entry"${state(e)}><div class="guide-entry-head">${art(e.art, true)}<div>` +
      `${title(e.name)}${e.sub && e.status ? `<p class="guide-sub">${h(e.sub)}</p>` : ''}${badge}</div></div>` +
      (e.text ? `<p>${h(e.text)}</p>` : '') +
      (rows ? `<dl class="guide-facts">${rows}</dl>` : '') +
      (e.how ? `<p class="guide-how"${locked ? ' data-tone="ok"' : ''}><b>${h(how)}.</b> ${h(e.how)}</p>` : '') +
      (e.keep ? `<p class="guide-how"><b>${h(label.toKeep)}.</b> ${h(e.keep)}</p>` : '') +
      (e.quote ? `<blockquote class="guide-quote">${h(e.quote)}</blockquote>` : '') +
      (e.real ? `<p class="guide-how"><b>${h(label.realLife)}.</b> ${h(e.real)}</p>` : '') +
      `</div>${seeAlso(e.links)}`;
  }

  for (const t of HELP_TOPICS) {
    const key = keyOf({ topic: t.id }), name = fill(t.title);
    // Keep the mode comparison, not a monthly tax bill, in Sandbox.
    const sections = t.sections.filter(s => town.mode === 'budget' || t.id !== 'money'
      || (s.kind === 'text' && s.text.includes('{startFunds}'))).map(sectionHtml);
    pages.set(key, {
      key, index: key, title: name, tab: 'help', group: words.help, art: { icon: t.icon },
      lines: [fill(t.summary), ...sections.flatMap(sectionLines)], keywords: t.keywords,
      render: () => title(name) + sections.join('') + seeAlso(t.links),
    });
  }
  for (const c of chapters) {
    const index = keyOf({ category: c.id });
    pages.set(index, {
      key: index, index, tab: 'encyclopedia', title: c.title, group: words.categories, art: c.art,
      lines: [c.intro], keywords: c.keywords, render: () => chapterHtml(c),
    });
    for (const e of c.entries) {
      const key = keyOf({ category: c.id, entry: e.id });
      for (const entry of e.aliases ?? []) aliases.set(keyOf({ category: c.id, entry }), key);
      const lines = [e.text, e.how, e.keep, e.group, e.sub, e.quote, e.real, ...(e.facts ?? []).map(([k, v]) => `${k}: ${v}`)];
      pages.set(key, {
        key, index, tab: 'encyclopedia', title: e.name, group: c.title, art: e.art, status: e.status, state: e.state,
        lines: lines.filter((s): s is string => !!s), render: () => entryHtml(e),
      });
    }
  }

  function navigation(tab: GuideTab, current?: string) {
    const attrs = (key: string) => `data-go="${h(key)}"${current === key ? ' aria-current="page"' : ''}`;
    if (tab === 'encyclopedia') {
      return `<p class="guide-intro">${h(fill(words.encyclopediaIntro))}</p><ul class="guide-cats">${chapters.map(c =>
        `<li><button type="button" class="guide-cat" ${attrs(keyOf({ category: c.id }))}>${art(c.art)}` +
        `<span><b>${h(c.title)}</b><small>${h(c.count)}</small></span></button></li>`).join('')}</ul>`;
    }
    return `<div class="guide-groups">${HELP_GROUPS.map(g =>
      `<section class="guide-group"><h3>${h(fill(g.title))}</h3><ul class="guide-list">${g.topics.map(t =>
        `<li><button type="button" class="guide-item" ${attrs(keyOf({ topic: t.id }))}>${icon(t.icon)}` +
        `<span><b>${h(fill(t.title))}</b><small>${h(fill(t.summary))}</small></span></button></li>`).join('')}</ul></section>`
    ).join('')}</div>`;
  }

  const index = Array.from(pages.values(), page => ({
    page, name: normalize(page.title),
    text: normalize([page.title, page.group, page.status, ...page.lines, ...(page.keywords ?? [])].join(' ')),
  }));
  function search(query: string) {
    const phrase = normalize(query.trim()), terms = phrase.split(/\s+/);
    const rank = (name: string) => name === phrase ? 0 : name.startsWith(phrase) ? 1 : name.includes(phrase) ? 2 : 3;
    // A song's instructions still mention the next locked song once this one is earned.
    const hits = index.filter(({ page, text }) => terms.every(term => {
      if (term !== 'locked') return text.includes(term);
      if (page.tab === 'encyclopedia' && page.key !== page.index) {
        return page.state === 'locked' || page.state === 'next';
      }
      return /\blocked\b/.test(text);
    }))
      .sort((a, b) => rank(a.name) - rank(b.name));
    const results = grouped(hits, i => i.page.group, ({ page: p }) => {
      const line = p.lines.find(s => normalize(s).includes(phrase)) ??
        p.lines.find(s => terms.some(term => normalize(s).includes(term))) ?? p.lines[0];
      return `<button type="button" class="guide-result" data-go="${h(p.key)}"${state(p)}>${art(p.art)}` +
        `<span><b>${marked(p.title, terms)}</b>${p.status ? `<small>${marked(p.status, terms)}</small>` : ''}` +
        (line ? `<p>${marked(line, terms)}</p>` : '') + '</span></button>';
    }, 'guide-results');
    const message = fillGuide(words.noResults, { query });
    const empty = `<p class="guide-empty"><b>${h(message.replace(/(\S{20})/gu, '$1\u200b'))}</b>${h(words.noResultsHint)}</p>`;
    return {
      html: title(words.results) + (results || empty),
      announcement: `${words.results}: ${counted(fmtInt(hits.length), hits.length, NOUNS.entry)}`,
    };
  }
  return { pages, navigation, search, icon };
}
