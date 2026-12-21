import { fmtInt } from '../core/util.js';
import { dateOf, type Dated } from './farm-reports.ts';
import { NEWS_BEATS, NEWS_UI as words, fillNews } from './news-copy.ts';

// Notifications: the game's other messages, in the News corner. The bell sits in the pill with an
// unseen count and opens a list of them, newest first. UI.toast still shows each message briefly
// in #toasts and passes it here to keep; so does the illustrated farm slip, with its trade. The
// list lasts while the same city stays open and is never saved. public/css/broadcast.css styles it.

// Drawn like the interface's own icons (24 by 24, stroked).
const BELL = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
  '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21.5h4"/></svg>';
const KEEP = 30; // the newest messages the list keeps

interface Notice {
  readonly text: string;
  readonly kind: string;
  count: number;
  seen: boolean;
  readonly row: HTMLLIElement;
}

function text<K extends keyof HTMLElementTagNameMap>(tag: K, value: string) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}

export function mountNotices(dock: HTMLElement, icon: (key: string) => string, today: () => Dated) {
  const bell = dock.querySelector<HTMLButtonElement>('.news-bell')!;
  const badge = bell.querySelector<HTMLElement>('.news-bell-count')!;
  const panel = dock.querySelector<HTMLElement>('.news-notices')!;
  const list = panel.querySelector<HTMLOListElement>('.news-notices-list')!;
  const shut = panel.querySelector<HTMLButtonElement>('.news-notices-close')!;
  const toasts = dock.querySelector<HTMLElement>('#toasts');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const notices: Notice[] = []; // newest first
  let open = false;

  bell.insertAdjacentHTML('afterbegin', BELL);
  bell.querySelector('span')!.textContent = words.notifications;
  panel.querySelector('.news-notices-title')!.textContent = words.notifications;
  panel.querySelector('.news-notices-empty')!.textContent = words.noNotifications;
  shut.setAttribute('aria-label', words.closeNotifications);
  shut.innerHTML = icon('close');

  function show() {
    let unseen = 0;
    for (const notice of notices) if (!notice.seen) unseen++;
    const count = fmtInt(unseen);
    badge.textContent = unseen ? count : '';
    bell.setAttribute('aria-label', unseen ? fillNews(words.notificationsUnread, { count }) : words.notifications);
    bell.title = open ? words.closeNotifications : words.openNotifications;
    panel.toggleAttribute('data-empty', !notices.length);
  }

  function paint(notice: Notice, when: Dated) {
    const meta = document.createElement('small');
    if (notice.kind === 'trade') meta.append(text('span', NEWS_BEATS.trade));
    meta.append(text('time', dateOf(when)));
    if (notice.count > 1) meta.append(text('span', fillNews(words.repeated, { count: fmtInt(notice.count) })));
    notice.row.dataset.kind = notice.kind;
    notice.row.replaceChildren(meta, text('span', notice.text));
  }

  // UI.toast still shows each message. The same message again replaces its earlier toast, so a
  // repeated refusal never stacks up copies of itself.
  function coalesce(line: string) {
    if (!toasts) return;
    const same = [...toasts.children].filter(el => el.textContent === line && !el.classList.contains('out'));
    for (const el of same.slice(0, -1)) el.remove();
  }

  // Keep one entry per message: a repeat moves it to the top with a count.
  function notify(message: string, kind = '', when = today()) {
    const raw = String(message ?? ''), line = raw.trim();
    if (!line) return;
    const at = notices.findIndex(n => n.text === line && n.kind === kind);
    const notice = at >= 0 ? notices.splice(at, 1)[0]
      : { text: line, kind, count: 0, seen: false, row: Object.assign(document.createElement('li'), { className: 'news-notice' }) };
    notice.count++;
    notice.seen = open;
    notice.row.toggleAttribute('data-unread', open);
    paint(notice, when);
    notices.unshift(notice);
    list.prepend(notice.row);
    while (notices.length > KEEP) notices.pop()!.row.remove();
    show();
    if (!open && !reduced.matches) badge.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    queueMicrotask(() => coalesce(raw));
  }

  function setOpen(value: boolean) {
    if (open === value) return;
    open = value;
    dock.toggleAttribute('data-notices', open);
    bell.setAttribute('aria-expanded', String(open));
    if (open) {
      // Mark what was waiting for this look, until the next one.
      for (const notice of notices) {
        notice.row.toggleAttribute('data-unread', !notice.seen);
        notice.seen = true;
      }
      list.scrollTop = 0;
    } else if (panel.contains(document.activeElement)) bell.focus({ preventScroll: true });
    show();
  }

  function clear() {
    notices.length = 0;
    list.replaceChildren();
    toasts?.replaceChildren();
    show();
  }

  show();
  return {
    notify, setOpen, clear, bell, shut,
    get open() { return open; },
  };
}
