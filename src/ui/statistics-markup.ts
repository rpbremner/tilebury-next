import { MONTH_NAMES } from '../core/config.js';
import { fmtInt } from '../core/util.js';
import { CITY_STATISTICS as copy, fillGuide } from './guide-copy.ts';
import { escapeHtml as esc } from './markup.ts';

export function date({ year, month }: { year: number; month: number }) {
  return `${MONTH_NAMES[month]} ${year}`;
}

export function networkName(network: number) {
  return network < 0 ? copy.residents.noRoad : fillGuide(copy.jobs.network, { count: fmtInt(network + 1) });
}

export function share(n: number, total: number) {
  return total ? `${fmtInt(n / total * 100)}%` : copy.states.notApplicable;
}

export function happinessTone(happy: number | null) {
  return happy === null ? '' : happy >= 65 ? 'good' : happy >= 45 ? 'ok' : 'bad';
}

export function section(title: string, html: string, detail = '') {
  return `<section class="stats-sec"><h3>${esc(title)}${detail ? `<small>${esc(detail)}</small>` : ''}</h3>${html}</section>`;
}

export function note(text: string) { return `<p class="stats-note">${esc(text)}</p>`; }
export function empty(text: string) { return `<p class="stats-empty">${esc(text)}</p>`; }

export function kpi(label: string, value: string, detail = '', tone = '') {
  return `<div class="stats-kpi" data-tone="${tone}"><span>${esc(label)}</span><b>${esc(value)}</b>` +
    (detail ? `<small>${esc(detail)}</small>` : '') + '</div>';
}

export function rows(items: [string, string, number?][]) {
  return `<dl class="stats-rows">${items.map(([label, value, fraction]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd>` + (fraction === undefined ? '' :
      `<span class="stats-meter" aria-hidden="true"><i style="width:${Math.round(100 * fraction)}%"></i></span>`) + '</div>').join('')}</dl>`;
}

export function table(title: string, headings: string[], data: string[][]) {
  return `<div class="stats-scroll" tabindex="0" role="region" aria-label="${esc(title)}"><table class="stats-table">
    <thead><tr>${headings.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${data.map(([label, ...values]) => `<tr><th scope="row">${esc(label)}</th>` +
      values.map(v => `<td>${esc(v)}</td>`).join('') + '</tr>').join('')}</tbody>
  </table></div>`;
}
