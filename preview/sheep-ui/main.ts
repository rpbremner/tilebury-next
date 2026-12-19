import { CATEGORIES } from '../../src/core/catalog.ts';
import { earlier, itemText, plots, sizes, stages, story, type Plot } from './examples.ts';
import { animateLot, illustration, mascot, showLot, thumbnail } from './postcard.ts';
import { barn, dateOf, type Report } from './reports.ts';

const $ = (id: string) => document.getElementById(id)!;
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!;
const compact = matchMedia('(max-width: 640px)');
const choices = document.querySelector<HTMLElement>('.choices')!;
const cards = document.querySelector<HTMLElement>('.cards')!;
const newsList = document.querySelector<HTMLOListElement>('.news-list')!;
const sections = { flyout: 'build', inspector: 'select', reports: 'news' } as const;
type Panel = keyof typeof sections;

let selected = plots.find(p => p.kind === 'sheep' && p.size === 3)!;
let shown = selected;
let placed: Plot | null = null;
let panel: Panel | null = 'flyout';
let placing = true, night = false, tapped: Plot | null = null;
let pointer = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
let index = 0, elapsed = 0, playing = false, seen = 0;

const scene = () => placed ? story(placed)[index] : null;
const atEnd = () => placed !== null && index === story(placed).length - 1;
const activePlot = () => placing || !placed ? shown : placed;

function node(tag: string, text = '', className = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function setPanel(next: Panel | null) {
  if (panel && $(panel).contains(document.activeElement)) {
    button(sections[panel]).focus({ preventScroll: true });
  }
  panel = next;
  for (const [id, tool] of Object.entries(sections)) {
    $(id).classList.toggle('hidden', panel !== id);
    button(tool).setAttribute('aria-expanded', String(panel === id));
  }
  $('build').classList.toggle('open', panel === 'flyout');
  $('build').classList.toggle('active', placing);
  $('select').classList.toggle('active', !placing && panel !== 'reports');
  $('news').classList.toggle('active', panel === 'reports');
  $('game').dataset.panel = panel ?? '';
  if (panel) $(panel).scrollTop = 0;
  tapped = null;
}

function drawMap() {
  const p = activePlot();
  const empty = !placing && !placed;
  const label = empty ? 'Choose a farm' : placing
    ? `${panel === 'flyout' ? '' : 'Place '}${p.name} \u00b7 ${p.footprint}`
    : scene()!.result?.title ?? `${p.name} \u00b7 ${stages[scene()!.stage]}`;
  $('flag').textContent = label;
  $('plot').setAttribute('aria-label', empty ? label : placing
    ? `Place ${p.sizeName} ${p.name} on the marked plot` : `Inspect ${label}`);
  $('plot').dataset.mode = placing ? 'build' : empty ? 'empty' : 'inspect';
  const touch = pointer === 'touch' || pointer === 'pen';
  $('place-help').textContent = !placing ? '' : touch && panel === 'flyout'
    ? 'Tap the map to close. Tap the plot to place.'
    : `${touch ? 'Tap' : 'Click'} the outlined plot to ${placed ? 'start a new example' : 'place the farm'}.`;
  $('build').querySelector('.label')!.textContent = compact.matches ? 'Build' : 'Farms';
  showLot(p, placing ? null : scene(), empty, night, elapsed);
}

function showCard(plot: Plot) {
  shown = plot;
  for (const [i, p] of plots.entries()) {
    cards.children[i].setAttribute('aria-hidden', String(p !== plot));
    const tool = tools[i];
    tool.setAttribute('aria-checked', String(p === selected));
    tool.classList.toggle('active', p === selected);
    tool.tabIndex = p === plot ? 0 : -1;
  }
  drawMap();
}

function openFarms(keyboard: boolean) {
  clearNotice();
  placing = true;
  setPanel('flyout');
  showCard(selected);
  controls();
  if (keyboard) tools[plots.indexOf(selected)].focus();
}

function closePanel() {
  setPanel(null);
  shown = selected;
  refresh();
}

function inspect() {
  placing = false;
  setPanel(placed ? 'inspector' : null);
  refresh();
}

function isTouch(e: MouseEvent) {
  const type = (e instanceof PointerEvent && e.pointerType) || (e.detail && pointer);
  return type === 'touch' || type === 'pen';
}

// A stable card deck keeps the nine choices still under a moving pointer.
$('menuHeader').textContent = CATEGORIES.find(c => c.id === 'farms')!.header;
choices.append(node('span', '', 'corner'));
for (const p of plots.slice(0, sizes.length)) {
  const head = node('div', p.sizeName, 'size');
  head.append(node('strong', p.footprint));
  choices.append(head);
}
const tools = plots.map((p, i) => {
  if (i % sizes.length === 0) choices.append(node('b', p.label, 'row-label'));
  const tool = document.createElement('button');
  tool.className = 'tool';
  tool.setAttribute('role', 'menuitemradio');
  tool.setAttribute('aria-label', `${p.sizeName} ${p.name}, ${p.footprint}`);
  const card = node('div', '', 'tool-card');
  card.id = `card-${p.kind}-${p.size}`;
  tool.setAttribute('aria-describedby', card.id);
  const name = node('div', '', 'card-title');
  name.append(node('strong', `${p.sizeName} ${p.name}`), node('span', `${p.jobs} jobs`));
  card.append(name, node('div', `${p.footprint} \u00b7 ${p.price} \u00b7 ${p.upkeep} \u00b7 ${p.pollution}`, 'card-cost'),
    node('p', p.does), node('p', p.build, 'advice'));
  cards.append(card);
  tool.append(thumbnail(p.kind, p.size), node('span', p.price, 'label'));
  // Opening the menu under a stationary mouse must not override keyboard focus.
  tool.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && shown !== p) showCard(p);
  });
  tool.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse' || panel !== 'flyout' || shown !== p) return;
    const focused = tools.findIndex(b => b.matches(':focus-visible'));
    const next = plots[focused] ?? selected;
    if (shown !== next) showCard(next);
  });
  tool.addEventListener('focus', () => { if (shown !== p) showCard(p); });
  tool.addEventListener('click', e => {
    selected = p;
    updateTool();
    showCard(p);
    if (isTouch(e) && tapped !== p) {
      tapped = p;
      card.scrollIntoView({ block: 'nearest' });
    } else closePanel();
  });
  choices.append(tool);
  return tool;
});

function updateTool() {
  $('build').querySelector('.pic')!.replaceChildren(thumbnail(selected.kind, selected.size));
}

choices.addEventListener('keydown', e => {
  const i = tools.findIndex(t => t === e.target);
  const positions: Record<string, number> = {
    ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - sizes.length, ArrowDown: i + sizes.length,
    Home: 0, End: tools.length - 1,
  };
  if (i < 0 || !(e.key in positions)) return;
  e.preventDefault();
  tools[(positions[e.key] + tools.length) % tools.length].focus();
});

function slip(report: Report, heading: string, source: string) {
  const row = node('div', '', 'slip');
  const copy = node('div');
  copy.append(node('small', source), node('strong', heading), node('p', report.note));
  row.append(illustration(report.icon, (placed ?? selected).size), copy);
  return row;
}

function inspector() {
  const frame = scene();
  if (!placed || !frame) return;
  const p = placed, result = frame.result;
  $('portrait').replaceChildren(result ? thumbnail('mill', p.size, 0) : thumbnail(p.kind, p.size, frame.stage));
  $('site-title').textContent = result?.title ?? p.name;
  $('subtitle').textContent = `${result ? 'Formerly Sheep Farm' : 'Farms'} \u00b7 ${p.sizeName} ${p.footprint}`;
  $('growth').replaceChildren();
  $('change').replaceChildren();
  if (result) {
    $('change').append(node('b', dateOf(result)), node('p', result.note));
    $('description').textContent = 'The mill took over the whole plot. The flock no longer trades.';
  } else {
    stages.forEach((label, i) => {
      const step = node('li');
      if (i === frame.stage) step.setAttribute('aria-current', 'step');
      step.append(thumbnail(p.kind, p.size, i), node('span', label));
      $('growth').append(step);
    });
    $('description').textContent = p.kind === 'sheep' && frame.stage < 2
      ? 'Grows on its own over a few months. With a road and staff, the grown flock can trade with buildings on its roads.'
      : p.does;
  }
  $('barn').classList.toggle('hidden', p.kind !== 'sheep');
  const rows = result ? frame.news.slice(1) : barn(frame, itemText);
  $('barn').querySelector('h3')!.textContent = result ? 'Last trades' : 'Barn';
  $('count').textContent = rows.length ? `${rows.length} ${rows.length === 1 ? 'item' : 'items'}` : 'Empty';
  $('inventory').replaceChildren(...rows.map(r => slip(r, r.title, `${r.source} \u00b7 ${dateOf(r)}`)));
  if (!rows.length) $('inventory').append(node('p', 'The flock brings its finds here automatically.', 'empty'));
  $('facts').replaceChildren();
  if (!result) {
    const facts = node('div', '', 'insp-row');
    facts.append(node('span', 'Workers'), node('b', `${p.jobs} / ${p.jobs}`));
    const cost = node('div', p.build, 'insp-footer');
    cost.append(node('div', `${p.price} to build \u00b7 ${p.upkeep}`));
    $('facts').append(facts, node('div', `Road access \u00b7 ${p.pollution}`, 'connection'), cost);
  }
}

let noticeTimer = 0;
function clearNotice() {
  clearTimeout(noticeTimer);
  $('notice').replaceChildren();
}

function notify(r: Report, transformation: boolean) {
  clearNotice();
  const source = transformation ? `Sheep Farm transformed \u00b7 ${dateOf(r)}` : `${r.source} to the Sheep Farm`;
  const toast = slip(r, r.title, source);
  toast.classList.add('panel', transformation ? 'transformation' : 'receipt');
  $('notice').append(toast);
  noticeTimer = window.setTimeout(clearNotice, transformation ? 8000 : 5800);
}

function newsCount() {
  const unread = Math.max(0, (scene()?.news.length ?? 0) - seen);
  $('unread').textContent = unread ? String(unread) : '';
  $('news').setAttribute('aria-label', unread ? `News, ${unread} new` : 'News');
}

function openNews() {
  clearNotice();
  placing = false;
  setPanel('reports');
  const frame = scene(), recent = frame?.news ?? [];
  newsList.replaceChildren();
  for (const [i, report] of [...recent, ...earlier].entries()) {
    const current = i < recent.length, transformation = !current || report === frame?.result;
    const entry = node('li');
    const date = node('small', dateOf(report));
    if (i < recent.length - seen) date.append(node('b', 'New'));
    entry.append(date, node('strong', report.headline), node('p', report.note));
    if (transformation) entry.append(node('div', report.source, 'effect'));
    const action = document.createElement('button');
    action.textContent = current ? 'Show on map' : 'View notice';
    action.addEventListener('click', () => {
      // A historical trade doesn't select the building that replaced the farm.
      if (current && (!frame?.result || transformation)) inspect();
      else closePanel();
      notify(report, transformation);
      button('plot').focus({ preventScroll: true });
    });
    entry.append(action);
    newsList.append(entry);
  }
  seen = recent.length;
  newsList.scrollTop = 0;
  refresh();
}

// The clock plays only example scenes. Neither a return animation nor opening News
// can add an item. Closing the inspector never stops playback.
let request = 0, lastTime = 0;
function tick(now: number) {
  const frame = scene()!;
  elapsed += Math.max(0, now - lastTime);
  lastTime = now;
  if (playing && elapsed >= frame.duration) {
    jump(index + 1, true);
    return;
  }
  animateLot(elapsed);
  if (playing || (frame.result && elapsed < 2700)) request = requestAnimationFrame(tick);
}

function controls() {
  cancelAnimationFrame(request);
  const start = !placed || placing, live = playing && !placing && panel !== 'reports';
  const label = start ? 'Play example' : atEnd() ? 'Replay' : live ? 'Pause' : 'Resume';
  $('date').textContent = dateOf(start ? story(shown)[0] : scene()!);
  button('play').title = label;
  $('play').setAttribute('aria-label', label);
  $('play').querySelector('span')!.textContent = label;
  $('play-symbol').setAttribute('d', live ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M6 4v16l13-8z');
  button('restart').disabled = start;
  button('step').disabled = !start && atEnd();
  if (!document.hidden && !start && panel !== 'reports' && (live || (scene()?.result && elapsed < 2700))) {
    lastTime = performance.now();
    request = requestAnimationFrame(tick);
  }
}

function refresh() {
  newsCount();
  controls();
  drawMap();
}

function jump(next: number, play: boolean) {
  index = next;
  const frame = scene()!;
  playing = play && !atEnd();
  elapsed = !play && !frame.result && frame.receipts.length ? 3600 : 0;
  inspector();
  refresh();
  if (frame.news.length) notify(frame.news[0], !!frame.result);
}

function start(play: boolean) {
  clearNotice();
  if (placing || !placed) placed = selected;
  placing = false;
  seen = 0;
  setPanel('inspector');
  document.querySelector('.insp-body')!.scrollTop = 0;
  jump(0, play);
}

button('restart').onclick = () => start(true);
button('step').onclick = () => {
  if (!placed || placing) start(false);
  else if (!atEnd()) {
    if (panel === 'reports') setPanel('inspector');
    jump(index + 1, false);
  }
};
button('play').onclick = () => {
  if (placing || !placed || atEnd()) start(true);
  else {
    playing = panel === 'reports' || !playing;
    if (panel === 'reports') inspect();
    else controls();
  }
};
button('build').onclick = e => {
  if (panel === 'flyout') closePanel();
  else openFarms(e.detail === 0);
};
button('select').onclick = inspect;
button('news').onclick = () => { if (panel === 'reports') closePanel(); else openNews(); };
button('light').onclick = () => {
  night = !night;
  $('light').querySelector('.label')!.textContent = night ? 'Day' : 'Night';
  $('light').querySelector('path')!.setAttribute('d', night
    ? 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5'
    : 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z');
  drawMap();
};
for (const close of document.querySelectorAll<HTMLButtonElement>('.close')) {
  close.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  close.onclick = closePanel;
}
document.addEventListener('pointerdown', e => { pointer = e.pointerType; }, true);
$('map').addEventListener('click', e => {
  const target = e.target instanceof Element && e.target.closest('#plot');
  if (panel === 'reports' || (panel === 'flyout' && isTouch(e))) { closePanel(); return; }
  if (!target) { if (panel) closePanel(); return; }
  if (placing) start(true);
  else if (placed) inspect();
  else openFarms(e.detail === 0);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (placing) placing = false;
    closePanel();
    clearNotice();
  }
});
document.addEventListener('visibilitychange', controls);
const layout = new ResizeObserver(() => {
  $('game').style.setProperty('--rack-height', `${$('rack').offsetHeight}px`);
  drawMap();
});
layout.observe($('rack'));
layout.observe($('game'));
$('mascot').append(mascot());
updateTool();
openFarms(false);
