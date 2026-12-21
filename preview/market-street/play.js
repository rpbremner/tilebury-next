import '../../src/main.js';
import { BT, MONTH_NAMES, TICKS_PER_MONTH } from '../../src/core/config.js';
import { houseProgress } from '../../src/core/houses.ts';
import { fmtMoney } from '../../src/core/util.js';
import { lookVariant } from '../../src/core/look.ts';
import { houseIcon } from '../../src/view/houses/house-sprites.ts';
import { opening } from './memory.js';

window.addEventListener('hashchange', () => location.reload());
window.addEventListener('DOMContentLoaded', () => {
  const game = window.tilebury, town = game.town, world = game.world, r = game.renderer;
  const { x, y, west, east } = opening;
  const street = !!west;
  const el = id => document.getElementById(id);
  const guide = el('walk'), action = el('action');
  const narrow = matchMedia('(max-width: 860px), (max-height: 560px)');
  guide.open = innerHeight >= 610;
  el('place').textContent = town.name;
  el('switch').textContent = street ? 'Explore Orchard Park' : 'Return to Market Street';
  el('switch').onclick = () => { location.hash = street ? 'neighborhood' : 'street'; };
  el('restart').onclick = () => location.reload();
  // This build intentionally cannot save a city beyond the current page.
  for (const b of document.querySelectorAll('#menu .menu-item')) {
    if (b.textContent === 'Save now') b.remove();
  }
  function frame() {
    if (game.world !== world) return;
    r.zoomFocus = null;
    const bounds = guide.getBoundingClientRect();
    const left = narrow.matches ? 0 : bounds.right;
    const top = narrow.matches ? bounds.bottom : el('hud').getBoundingClientRect().bottom;
    const bottom = el('toolbar').getBoundingClientRect().top;
    r.rot = 0;
    r.setZoomNow(Math.min((r.w - left - 24) / (street ? 8 : 17), (bottom - top - 8) / (street ? 4.6 : 9)));
    r.centerOn(x + (street ? 5.5 : 8.5), y + (street ? 0.7 : 7.5));
    r.pan(left / 2, (top + bottom - r.h) / 2);
    game.ui.onViewRotated();
  }
  el('find').onclick = () => {
    if (innerHeight < 610) guide.open = false;
    frame();
  };
  window.addEventListener('resize', frame);
  guide.addEventListener('toggle', frame);
  let counts = '';
  function show(items) {
    const key = JSON.stringify(items);
    if (counts === key) return;
    counts = key;
    const cards = items.map(([title, info, level, variant]) => {
      const card = document.createElement('div'), img = new Image(), label = document.createElement('span');
      img.alt = '';
      img.src = houseIcon(112, level, variant).toDataURL();
      card.className = 'level';
      label.textContent = info;
      card.append(img, title, label);
      return card;
    });
    el('levels').replaceChildren(...cards);
  }

  const shop = { tool: 'shop', sx: x + 9, sy: y, ex: x + 9, ey: y };
  const police = { tool: 'police', sx: x + 2, sy: y + 2, ex: x + 2, ey: y + 2 };
  const fire = { tool: 'fire', sx: x + 5, sy: y + 2, ex: x + 5, ey: y + 2 };
  function prompt(message, label, plans = []) {
    el('guideText').textContent = message;
    const quotes = plans.map(p => town.plan(p));
    const cost = quotes.reduce((sum, p) => sum + p.cost, 0);
    const available = quotes.every(p => p.count) && (!cost || town.funds >= cost);
    if (!available) el('guideText').textContent = 'The suggested lot or budget has changed. Keep building freely or restart the street.';
    action.textContent = available && plans.length ? `${label} · ${fmtMoney(cost)}` : available ? label : 'Keep playing';
    action.onclick = () => {
      if (available) {
        for (const p of plans) if (!town.commit(p)) return;
      }
      if (innerHeight < 610) guide.open = false;
      game.setSpeed(street && town.sim.tick < 6 * TICKS_PER_MONTH ? 1 : 3);
      update();
    };
    action.hidden = !plans.length && game.speedIndex !== 0;
  }
  function update() {
    if (game.world !== world) { guide.hidden = true; return; }
    el('townDate').textContent = `${MONTH_NAMES[town.month]} ${town.year}`;
    if (!street) {
      const homes = [0, 0, 0];
      for (const b of world.buildings.values()) if (b.house) homes[b.house.level - 1]++;
      show(homes.map((n, i) => [`Level ${i + 1}`, `${n} homes`, i + 1, 2]));
      prompt('Try building a Shop or cutting a road. Watch which blocks grow and which stay the same.', 'Play at 4×');
      return;
    }
    const pair = [world.buildings.get(west), world.buildings.get(east)];
    if (pair.some(b => !b?.house)) {
      el('levels').replaceChildren();
      counts = '';
      prompt('A starting House was removed. Undo the edit or restart to compare the pair again.', 'Resume');
      return;
    }
    const [a, b] = pair.map(home => houseProgress(town, home));
    show([a, b].map((p, i) => [
      `${i ? 'East' : 'West'} · Level ${p.level}`, `${pair[i].occ} / ${p.capacity} residents`,
      p.level, lookVariant(game.houses.look(pair[i])),
    ]));
    if (town.sim.tick < 6 * TICKS_PER_MONTH) {
      prompt('Two cottages share a road. Watch the roofs when June ends. Which one changes?', 'Play June');
    } else if (a.level === 1) {
      prompt('The west cottage needs a run of good months with a staffed Shop and enough jobs on its roads.', 'Run at 4×');
    } else if (b.level === 1) {
      const next = world.buildingAt(shop.sx, shop.sy);
      if (next?.type !== BT.SHOP && !b.next.checks.find(c => c.key === 'shop').met) {
        prompt('The west cottage grew. The east end has jobs, but no working Shop nearby. Try opening one.', 'Build east Shop', [shop]);
      } else {
        prompt(`The east cottage needs ${b.next.months} good months. It has ${b.goodMonths} so far.`, 'Run at 4×');
      }
    } else if (a.level === 3 && b.level === 3) {
      prompt('Both homes reached level 3. Keep building, or explore the different streets in Orchard Park.', 'Keep playing');
    } else {
      const missing = [police, fire].filter(p => !world.buildingAt(p.sx, p.sy));
      if (missing.length) {
        const name = missing.length === 2 ? 'both stations' : missing[0] === police ? 'Police Station' : 'Fire Station';
        prompt('Both homes can grow again. Police and fire cover are the next step on this street.', `Build ${name}`, missing);
      } else {
        const p = b.next ? b : a;
        prompt(`With staffed stations, watch for townhouses after ${p.next.months} good months.`, 'Run at 4×');
      }
    }
  }
  game.setSpeed(0);
  update();
  frame();
  let previous = [1, 1];
  town.on(event => {
    if (event.type !== 'month' && event.type !== 'changed') return;
    if (street && game.world === world && event.type === 'month') {
      const levels = [west, east].map(id => world.buildings.get(id)?.house?.level ?? 0);
      if (levels.some((level, i) => level > previous[i])) {
        game.setSpeed(0);
      }
      previous = levels;
    }
    update();
  });
  new MutationObserver(update).observe(el('speedButtons'), { subtree: true, attributes: true, attributeFilter: ['class'] });
});
