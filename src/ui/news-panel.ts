import { neighborhoodAt } from '../core/neighborhoods.ts';
import type { NewsItem } from '../core/news.ts';
import type { Town } from '../core/town.ts';
import { fmtInt } from '../core/util.js';
import { dateOf, type Dated } from './farm-reports.ts';
import { newsCamera } from './news-camera.ts';
import { CHANNELS, NEWS_BEATS, NEWS_UI as words, fillNews, type ChannelId, type NewsBeat, type NewsStage } from './news-copy.ts';
import { mountNotices } from './news-notices.ts';
import { channelReport, hasPlace, reportedSite } from './news-report.ts';
import type { UI } from './ui.js';

// How long a new story's headline stays under the pill, and the least time any headline stays
// before a newer one takes its place, in milliseconds.
const FLASH = 5000, FLASH_OUT = 300, DWELL = 2000;

function text<K extends keyof HTMLElementTagNameMap>(tag: K, value: string) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}

export function mountNews(ui: UI, icon: (key: string) => string) {
  const game = ui.game, town: Town = game.town;
  const dock = ui.$('newsDock')!, card = ui.$('newsCard')!, feed = ui.$('newsFeed')!;
  const button = (selector: string) => dock.querySelector<HTMLButtonElement>(selector)!;
  const open = button('.news-open'), close = button('.news-close'), toggle = button('.news-feed-toggle');
  const back = button('.news-return'), jump = button('.news-foot .news-jump');
  const [older, newer] = dock.querySelectorAll<HTMLButtonElement>('.news-step button');
  const radios = dock.querySelectorAll<HTMLButtonElement>('.news-ch');
  const story = dock.querySelector<HTMLElement>('.news-story')!;
  const headline = ui.$('newsHeadline')!, desk = story.querySelector('p')!, note = story.querySelector('small')!;
  const station = ui.$('newsStation')!, unread = open.querySelector<HTMLElement>('.news-unread')!;
  const flash = dock.querySelector<HTMLElement>('.news-flash')!, slip = ui.$('farmNotice')!;
  const sheet = matchMedia('(max-width: 860px), (max-height: 540px)');
  const camera = newsCamera(ui, dock, sheet);
  const notices = mountNotices(dock, icon, () => town);
  let stage: NewsStage = 'pill', channel: ChannelId = 3;
  let log = town.news, next = 0, version = -1, readAtOpen = log.readThrough;
  let current: NewsItem | undefined;
  // Stories that arrived since the last look: only reports recorded while this town plays, never
  // the ones a save brings back. heard is the next ID that would be a new arrival.
  let heard = log.next, scheduled = false;
  const arrivals: NewsItem[] = [];
  // The flash: its story, when it went up, and the newest story waiting for it to have been read.
  let flashing: NewsItem | null = null, shownAt = 0, flashTimer = 0, queued: NewsItem | null = null, dwellTimer = 0;
  let waiting: NewsItem | null = null, expires = 0;

  dock.setAttribute('aria-label', words.region);
  dock.querySelector('.news-channels')!.setAttribute('aria-label', words.channels);
  open.insertAdjacentHTML('afterbegin', icon('news'));
  open.querySelector('span')!.textContent = words.dock;
  open.title = words.open;
  back.insertAdjacentHTML('afterbegin', icon('undo'));
  back.querySelector('span')!.textContent = words.previousView;
  back.setAttribute('aria-label', words.previousViewLabel);
  toggle.textContent = words.feed;
  close.setAttribute('aria-label', words.close);
  close.innerHTML = icon('close');
  older.setAttribute('aria-label', words.older);
  older.innerHTML = icon('chevl');
  newer.setAttribute('aria-label', words.newer);
  newer.innerHTML = icon('chevr');
  jump.textContent = words.showOnMap;
  card.querySelector('.news-empty')!.textContent = words.empty;
  const flashStation = flash.querySelector('b')!, flashBeat = flash.querySelector('small > span')!;
  const flashHeadline = flash.querySelector('strong')!;

  // A new story's headline, on the channel being watched, under the pill for a few seconds.
  // It is only a picture: it never takes a tap, focus or the reader's place, and the unread count
  // beside News stays the announcement.
  function paintFlash() {
    if (!flashing) return;
    const copy = channelReport(flashing, town.name, channel);
    flashStation.textContent = CHANNELS[channel].name;
    flashBeat.textContent = NEWS_BEATS[copy.beat];
    flashHeadline.textContent = copy.headline;
  }

  function hideFlash() {
    clearTimeout(flashTimer);
    clearTimeout(dwellTimer);
    dwellTimer = 0;
    flashing = queued = null;
    flash.hidden = true;
    flash.removeAttribute('data-out');
  }

  // A burst never flickers: a newer story waits until the one showing has had its moment.
  function showFlash(item: NewsItem) {
    const since = performance.now() - shownAt;
    if (flashing && !flash.hasAttribute('data-out') && since < DWELL) {
      queued = item;
      dwellTimer ||= window.setTimeout(() => {
        const next = queued;
        dwellTimer = 0;
        queued = null;
        if (next && flashing && canFlash()) showFlash(next);
        else if (next && !waiting) hold(next);
      }, DWELL - since);
      return;
    }
    clearTimeout(flashTimer);
    clearTimeout(dwellTimer);
    queued = null;
    dwellTimer = 0;
    flashing = item;
    shownAt = performance.now();
    paintFlash();
    flash.removeAttribute('data-out');
    flash.hidden = false;
    flashTimer = window.setTimeout(() => {
      flash.toggleAttribute('data-out', true);
      flashTimer = window.setTimeout(hideFlash, FLASH_OUT);
    }, FLASH);
  }

  // Only in the corner's quiet state: never over a story, the notifications list, a dialog, a
  // phone's inspector sheet or the farm slip.
  function canFlash() {
    return stage === 'pill' && !notices.open && !game.modalOpen && !ui.tipGroup && !ui.flyout &&
      ui.$('menu')!.classList.contains('hidden') && !(sheet.matches && ui.inspected) && !slip.childElementCount;
  }

  // A receipt or control may briefly cover the headline. Hold just the
  // newest story, never a backlog of interruptions after the player returns.
  function hold(item: NewsItem) {
    waiting = item;
    expires = performance.now() + 2 * FLASH;
  }

  // Runs once the town has finished reporting, so a fire's alarm or a milestone's fanfare has
  // already played: the sting never doubles them (Sfx keeps the quiet). A burst shows only its
  // newest story. A sheep trade or farm change gets no flash: its illustrated farm slip, shown when
  // the flock is home, is that story's notice, and notify(..., 'trade') gives it the sting then.
  function announce() {
    scheduled = false;
    const item = arrivals.splice(0).filter(i => log.items.includes(i) && i.kind !== 'trade' && i.kind !== 'transformation').at(-1);
    if (!item || game.modalOpen || item.id <= log.readThrough) return;
    waiting = null;
    if (stage === 'pill') {
      if (!canFlash()) { hold(item); return; }
      showFlash(item);
    }
    game.sfx.play('news');
  }

  function arrive() {
    for (const item of log.items) if (item.id >= heard) arrivals.push(item);
    heard = log.next;
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(announce);
  }

  function count() {
    let n = 0;
    for (const item of log.items) if (item.id > log.readThrough) n++;
    unread.textContent = n ? fillNews(words.unread, { count: fmtInt(n) }) : '';
    dock.toggleAttribute('data-fresh', n > 0);
  }

  // One saved high-water mark, shared by both channels. Keep the "New"
  // labels for this visit. Arrivals while browsing don't advance the mark.
  function readThrough(item: NewsItem | undefined) {
    if (!item || item.id <= log.readThrough) return;
    log.readThrough = item.id;
    game.markUnsaved();
    count();
  }

  function attendance(item: NewsItem) {
    return item.kind === 'match' ? `Attendance: ${fmtInt(item.attendance)} of ${fmtInt(item.target)}` : '';
  }

  function stamp(el: HTMLElement, item: NewsItem, beat: NewsBeat) {
    el.replaceChildren(text('span', NEWS_BEATS[beat]), text('time', dateOf(item)));
    if (stage === 'feed' && item.kind === 'match') el.append(text('span', attendance(item)));
    if (hasPlace(town.world, item)) el.append(text('span', neighborhoodAt(town.world, item.x, item.y)));
    if (item.id > readAtOpen) {
      const badge = text('span', words.newReport);
      badge.className = 'news-new';
      el.append(badge);
    }
  }

  function showFeed() {
    // Keep the actual buttons under a reader's pointer or keyboard focus
    // when a new report arrives. Only the oldest rows can expire.
    while (feed.lastElementChild && Number((feed.lastElementChild as HTMLElement).dataset.id) < log.items[0].id) {
      if (feed.lastElementChild.contains(document.activeElement)) toggle.focus({ preventScroll: true });
      feed.lastElementChild.remove();
    }
    for (const item of log.items) {
      const copy = channelReport(item, town.name, channel);
      const id = `newsItem-${item.id}`;
      let row = ui.$(id);
      if (!row) {
        row = document.createElement('li');
        row.className = 'news-item';
        row.id = id;
        row.dataset.id = String(item.id);
        const entry = document.createElement('button');
        entry.type = 'button';
        entry.className = 'news-item-open';
        entry.id = `story-${item.id}`;
        entry.addEventListener('click', () => choose(item));
        row.append(entry);
        if (hasPlace(town.world, item)) {
          const go = text('button', words.showOnMap);
          go.type = 'button';
          go.className = 'news-jump';
          go.setAttribute('aria-describedby', entry.id);
          go.addEventListener('click', () => choose(item, true));
          row.append(go);
        }
        feed.prepend(row);
      }
      row.toggleAttribute('data-unread', item.id > readAtOpen);
      row.toggleAttribute('data-current', item === current);
      row.toggleAttribute('data-plain', copy.plain);
      const meta = document.createElement('small');
      stamp(meta, item, copy.beat);
      const entry = row.firstElementChild!;
      entry.replaceChildren(meta, text('b', copy.headline));
      if (copy.desk) entry.append(text('span', copy.desk));
    }
  }

  function render() {
    station.querySelector('b')!.textContent = CHANNELS[channel].name;
    if (stage === 'pill') return;
    toggle.hidden = !current;
    card.toggleAttribute('data-empty', !current);
    if (!current) return;
    if (stage === 'feed') {
      showFeed();
      return;
    }
    const copy = channelReport(current, town.name, channel);
    stamp(station.querySelector('small')!, current, copy.beat);
    // An edit can rename the neighborhood or remove the site. Don't ask
    // a screen reader to announce the unchanged story again.
    if (headline.textContent !== copy.headline) headline.textContent = copy.headline;
    if (desk.textContent !== copy.desk) desk.textContent = copy.desk;
    jump.hidden = !hasPlace(town.world, current);
    // The station header is hidden on short screens. Keep the attendance
    // with the story itself, even if the venue is no longer there.
    const gone = !jump.hidden && current.siteId !== undefined && !reportedSite(town.world, current);
    const detail = [attendance(current), gone ? words.siteGone : ''].filter(Boolean).join(' \u00b7 ');
    if (note.textContent !== detail) note.textContent = detail;
    note.hidden = !detail;
    const index = log.items.indexOf(current), total = log.items.length;
    older.disabled = index <= 0;
    newer.disabled = index === total - 1;
    dock.querySelector('.news-pos')!.textContent = fillNews(words.position, { index: fmtInt(total - index), total: fmtInt(total) });
  }

  function setStage(value: NewsStage) {
    stage = value;
    dock.dataset.stage = stage;
    if (stage !== 'pill') hideFlash();
    open.setAttribute('aria-expanded', String(stage !== 'pill'));
    open.title = stage === 'pill' ? words.open : words.close;
    toggle.setAttribute('aria-expanded', String(stage === 'feed'));
    if (stage !== 'feed') feed.replaceChildren();
    if (stage !== 'chyron') {
      headline.textContent = desk.textContent = note.textContent = '';
      station.querySelector('small')!.replaceChildren();
    }
    story.scrollTop = 0;
    render();
    camera.layout();
  }

  function fold(keepStory = false) {
    if (!keepStory) current = undefined;
    if (stage === 'pill') return;
    if (card.contains(document.activeElement)) open.focus({ preventScroll: true });
    setStage('pill');
  }

  function closeNotices() {
    if (!notices.open) return;
    notices.setOpen(false);
    camera.layout();
  }

  function leave() {
    fold();
    closeNotices();
    camera.reset();
  }

  // A different town (including a re-open of the same save) can reuse
  // every news and building ID. Never carry over its cursor or return trip,
  // its arrivals or its notifications.
  function sync() {
    if (log === town.news) return;
    leave();
    log = town.news;
    next = 0;
    heard = log.next;
    arrivals.length = 0;
    waiting = null;
    hideFlash();
    notices.clear();
    if (game.selectedId) game.select(0);
  }

  function update() {
    sync();
    if (log.next !== heard) arrive();
    if (flashing && game.modalOpen) hideFlash();
    if (waiting) {
      if (game.modalOpen || waiting.id <= log.readThrough || performance.now() >= expires || !log.items.includes(waiting)) {
        waiting = null;
      } else if (!scheduled && canFlash()) {
        showFlash(waiting);
        waiting = null;
        game.sfx.play('news');
      }
    }
    const added = next !== log.next;
    if (!added && (stage === 'pill' || version === town.world.version)) return;
    next = log.next;
    version = town.world.version;
    if (added) count();
    if (current && !log.items.includes(current)) current = log.items[0];
    if (stage === 'pill') return;
    current ??= log.items.at(-1);
    render();
  }

  function choose(item: NewsItem | undefined, visit = false) {
    if (game.modalOpen || log !== town.news || (item && !log.items.includes(item))) return;
    const fromFeed = stage === 'feed';
    current = item;
    readThrough(item);
    setStage('chyron');
    if (fromFeed) toggle.focus({ preventScroll: true });
    if (visit && item && hasPlace(town.world, item)) game.jumpToNews(item);
  }

  function expand() {
    update();
    closeNotices();
    ui.closePopups(false);
    ui.dismissTradeNotice();
    game.cancelDrag();
    if (sheet.matches && game.selectedId) game.select(0);
    readAtOpen = log.readThrough;
    const latest = log.items.at(-1);
    choose(current && latest && latest.id <= log.readThrough ? current : latest);
  }

  function step(by: number) {
    if (!current) return;
    const item = log.items[log.items.indexOf(current) + by];
    if (!item) return;
    const focus = document.activeElement;
    choose(item);
    if (focus === older && older.disabled) newer.focus();
    if (focus === newer && newer.disabled) older.focus();
  }

  function tune(id: ChannelId) {
    channel = id;
    dock.dataset.channel = String(id);
    for (const radio of radios) {
      const on = radio.dataset.channel === String(id);
      radio.setAttribute('aria-checked', String(on));
      radio.tabIndex = on ? 0 : -1;
    }
    story.scrollTop = 0;
    render();
    paintFlash();
  }

  for (const radio of radios) {
    const id = Number(radio.dataset.channel) as ChannelId;
    radio.textContent = CHANNELS[id].short;
    radio.setAttribute('aria-label', CHANNELS[id].label);
    radio.addEventListener('click', () => tune(id));
    radio.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      tune(e.key === 'Home' ? 3 : e.key === 'End' ? 6 : channel === 3 ? 6 : 3);
      button('[aria-checked="true"]').focus();
    });
  }
  open.addEventListener('click', () => stage === 'pill' ? expand() : fold());
  close.addEventListener('click', () => fold());
  toggle.addEventListener('click', () => {
    if (stage === 'feed') choose(current);
    else {
      readThrough(log.items.at(-1));
      setStage('feed');
      feed.scrollTop = 0;
    }
  });
  older.addEventListener('click', () => step(-1));
  newer.addEventListener('click', () => step(1));
  jump.addEventListener('click', () => choose(current, true));
  back.addEventListener('click', () => {
    open.focus({ preventScroll: true });
    camera.restore();
    fold();
  });

  // The list shares the card's place under the pill, so one folds the other.
  function openNotices() {
    update();
    ui.closePopups(false);
    ui.dismissTradeNotice();
    game.cancelDrag();
    if (sheet.matches && game.selectedId) game.select(0);
    fold();
    hideFlash();
    notices.setOpen(true);
    camera.layout();
  }
  notices.bell.addEventListener('click', () => notices.open ? closeNotices() : openNotices());
  notices.shut.addEventListener('click', closeNotices);

  function inspectorOpened() {
    if (sheet.matches && game.selectedId) {
      fold(true);
      closeNotices();
      hideFlash();
    }
    camera.layout();
  }
  sheet.addEventListener('change', inspectorOpened);
  dock.addEventListener('keydown', e => {
    // Keep native Space activation and scrolling. Don't pan the map or
    // demolish the selected site while operating the report controls.
    if (e.key === ' ' || e.key.startsWith('Arrow') || e.key === 'Delete' || e.key === 'Backspace') e.stopPropagation();
  });
  document.addEventListener('keydown', e => {
    if (game.modalOpen || ui.flyout || !ui.$('menu')!.classList.contains('hidden') || game.drag ||
        e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || e.repeat ||
        (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]'))) return;
    const key = e.key.toLowerCase();
    if (key === 'j' && stage === 'chyron' && current && !jump.hidden) choose(current, true);
    else if (key === 'c') tune(channel === 3 ? 6 : 3);
    else if (key === '[' || key === ']') {
      if (stage === 'pill') expand();
      else step(key === '[' ? 1 : -1);
    } else return;
    e.preventDefault();
  });

  function escape() {
    if (notices.open) {
      closeNotices();
      return true;
    }
    if (stage === 'pill') return false;
    if (stage === 'feed') choose(current);
    else fold();
    return true;
  }

  // The interface's messages (UI.toast) and the farm slip's trade: kept in the list, never shown
  // a second time. A trade's slip is its story's notice, so it gets the story's sting.
  function notify(message: string, kind?: string, when?: Dated) {
    sync();
    notices.notify(message, kind, when);
    if (kind === 'trade' && !game.modalOpen) game.sfx.play('news');
  }

  tune(channel);
  update();
  // The bell keeps the receipt even when there isn't room for the picture.
  const coversNotice = () => notices.open || sheet.matches && (stage !== 'pill' || !!ui.inspected);
  return { update, escape, inspectorOpened, leave, camera, coversNotice, notify };
}
