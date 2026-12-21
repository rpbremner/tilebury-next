import { BT } from '../core/catalog.ts';
import { taxChoices, type TownFigures } from '../core/economy.ts';
import type { Building, Town } from '../core/town.ts';
import { fmtMoney } from '../core/util.js';
import { CITY_STATISTICS } from './guide-copy.ts';
import type { UI } from './ui.js';

// Keep the buttons and their focus in place as the bill changes underneath them.
export function mountTownTax(ui: UI, hall: Building) {
  const { game } = ui, town: Town = game.town;
  if (hall.type !== BT.TOWNHALL || town.mode !== 'budget') return;
  const panel = ui.$('inspector')!, body = panel.querySelector('.insp-body')!, head = panel.querySelector('.insp-head')!;
  const short = matchMedia('(max-height: 420px)');
  const field = document.createElement('fieldset');
  field.id = 'townTax';
  field.className = 'field';
  const legend = document.createElement('legend'), hint = document.createElement('div');
  legend.textContent = CITY_STATISTICS.finances.rates;
  hint.className = 'growth-detail';
  const group = document.createElement('div');
  group.className = 'seg';
  field.append(legend, hint, group);
  ui.$('inspRows')!.before(field);

  // A second Hall can keep the town-wide rate alive without enabling this one.
  const working = () => town.mode === 'budget' && town.sim.operations.get(hall.id)?.state === 'open';
  let dismissed = false;
  field.addEventListener('pointerdown', e => {
    dismissed = e.pointerType !== 'mouse' && ui.closePopups();
  });
  field.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') return e.stopPropagation();
    if (e.key === 'Backspace' || e.key === 'Delete') return e.preventDefault();
    const buttons = [...group.querySelectorAll('button')];
    const at = buttons.indexOf(e.target as HTMLButtonElement), n = buttons.length;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (at + n - 1) % n
      : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (at + 1) % n : -1;
    if (next < 0) return;
    e.preventDefault();
    buttons[next].focus();
  });

  let previous: TownFigures | undefined;
  return () => {
    // In phone landscape the fixed header can leave less than one line for
    // the choices. Let it scroll with the rest of this inspector instead.
    const top = short.matches ? body : panel;
    if (head.parentElement !== top) {
      top.prepend(head);
      body.scrollTop = 0;
    }
    const { figures } = town.sim;
    if (previous === figures) return;
    previous = figures;
    const choices = working() ? taxChoices(figures) : [];
    if (!choices.length && field.disabled) return;
    field.disabled = !choices.length;
    if (!choices.length) {
      hint.textContent = 'Needs a road and staff';
      group.replaceChildren();
      return;
    }
    if (!group.childElementCount) {
      hint.textContent = 'Monthly net forecast \u00b7 Happiness target';
      for (const { rate, label, happiness } of choices) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.rate = rate;
        button.innerHTML = '<span></span><small></small><b></b><span></span>';
        button.firstElementChild!.textContent = label;
        button.lastElementChild!.textContent = `${happiness > 0 ? '+' : ''}${happiness} pts`;
        button.addEventListener('click', e => {
          if (game.modalOpen || (e.detail && dismissed) || !button.isConnected ||
              game.selectedBuilding() !== hall || !working()) return;
          // The town's changed event updates the HUD and marks the city unsaved.
          town.setTaxRate(rate);
        });
        group.append(button);
      }
    }
    choices.forEach(({ rate, label, percent, net, happiness }, i) => {
      const button = group.children[i], on = rate === town.taxRate;
      if (button.getAttribute('aria-pressed') !== String(on)) {
        button.setAttribute('aria-pressed', String(on));
        button.classList.toggle('on', on);
        button.querySelector('small')!.textContent = `${on ? '\u2713 ' : ''}${percent}%`;
      }
      const value = button.querySelector('b')!, amount = `${net >= 0 ? '+' : ''}${fmtMoney(net)}`;
      if (value.textContent !== amount) {
        value.innerHTML = amount.replaceAll(',', ',<wbr>');
        button.setAttribute('aria-label', `${label}, ${percent}%, monthly net ${amount}, happiness target ${happiness > 0 ? '+' : ''}${happiness} points`);
      }
    });
  };
}
