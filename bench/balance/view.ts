import type { Report } from '../balance.ts';
import { AXES, assess, availableIn, outcomes, score, type Axis, type Screen } from './choices.ts';
import { pacing, roles, tradeoffs } from './diagnostics.ts';
import { projectName, SITES, type District, type Site } from './sites.ts';
import type { Policy } from './mayors.ts';
import { headline } from '../../src/core/news.ts';

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => document.querySelector<HTMLInputElement>('#' + id)!;
const { settings, decisions, catalogCases, scores, players, controls, controlBuild, source, viewer }: Report = JSON.parse(el('data').textContent!);
const allCases = [...decisions, ...catalogCases];
const sites = [...new Set(allCases.map(d => d.site))];
const highRise = projectName('tower');
const expanded = players.length > 0;
const minimum = { ...settings.minimum };
const modes: Screen[] = ['budget', 'unrestricted', 'sandbox'];
const month = input('month');
const seed = document.querySelector<HTMLSelectElement>('#seed')!;
const reference = document.querySelector<HTMLSelectElement>('#reference')!;
const roleMenu = document.querySelector<HTMLSelectElement>('#role-menu')!;
const openingType = document.querySelector<HTMLSelectElement>('#opening-type')!;
let mode: Screen = 'budget';
let district: District = decisions[0].district;
let site: Site = catalogCases.length ? 'catalog' : decisions[0].site;
let age = settings.ages[0];
const num = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const usd = (v: number) => (v < 0 ? '-' : '') + '$' + num(Math.abs(v));
const delta = (v: number, money = false) => (v > 0 ? '+' : '') + (money ? usd(v) : num(v));

month.max = String(settings.months);
month.valueAsNumber = Math.min(12, settings.months);
for (const s of settings.seeds) seed.add(new Option(String(s), String(s)));
for (const m of modes) el(m).onclick = () => { mode = m; render(); };
for (const { months } of scores) {
  const button = document.createElement('button');
  button.textContent = `${months} ${months === 1 ? 'month' : 'months'}`;
  button.onclick = () => { month.valueAsNumber = months; render(); };
  el('shortcuts').append(button);
}

const cells: { district: District; age: number; button: HTMLButtonElement }[] = [];
const grid = el('breakdown');
grid.style.setProperty('--dates', String(settings.ages.length));
grid.append(document.createElement('span'));
for (const m of settings.ages) {
  const header = document.createElement('small');
  header.textContent = `Month ${m}`;
  grid.append(header);
}
for (const key of new Set(allCases.map(d => d.district))) {
  const name = document.createElement('span');
  name.textContent = settings.districts[key];
  grid.append(name);
  for (const m of settings.ages) {
    if (!allCases.some(d => d.district === key && d.age === m)) {
      grid.append(document.createElement('span'));
      continue;
    }
    const button = document.createElement('button');
    button.onclick = () => { district = key; age = m; render(); };
    cells.push({ district: key, age: m, button });
    grid.append(button);
  }
}

function updateMinimum() {
  const invalid = AXES.find(k => !input(k).validity.valid);
  el('validation').textContent = invalid ? `Check ${invalid}. Results still use the last valid cutoffs.` : '';
  if (invalid) return;
  for (const k of AXES) minimum[k] = input(k).valueAsNumber;
  render();
}
function reset() {
  for (const k of AXES) input(k).valueAsNumber = settings.minimum[k];
  updateMinimum();
}
for (const k of AXES) input(k).oninput = updateMinimum;
el('reset').onclick = reset;

type Result = ReturnType<typeof outcomes>[number];
function advantage(a: Result, b: Result, keys: Axis[]) {
  const labels = { residents: 'more residents', workers: 'more filled jobs', happiness: 'more happiness points', cash: 'more left' };
  return a.name + ': ' + keys.map(k => {
    const v = a[k] - b[k];
    return (k === 'cash' ? usd(v) : num(v)) + ' ' + labels[k];
  }).join(', ') + '.';
}

function showDecision(months: number) {
  const d = allCases.find(d => d.site === site && d.seed === Number(seed.value) && d.district === district && d.age === age)!;
  const start = d.history.at(-1)!;
  const rows = outcomes(d, months);
  const test = assess(rows, mode, minimum);
  const allowed = (r: Result) => availableIn(r, mode);
  el('case').textContent = `${SITES[site].name}: ${settings.districts[district]}, month ${age}`;
  const cash = mode === 'budget' ? `${usd(d.funds)} available` : mode === 'sandbox' ? 'unlimited money' : `${usd(d.funds)} with the limit waived`;
  el('starting').textContent = `Before building: ${cash}, ${num(start.residents)} residents, ${start.workers} of ${start.jobs} jobs filled, ${num(start.happiness)} happiness. ${test.available.length} of ${rows.length - 1} projects available.`;
  const pair = test.pairs[0];
  if (pair) {
    const a = rows.find(r => r.id === pair.a)!, b = rows.find(r => r.id === pair.b)!;
    el('example').textContent = `After ${months} ${months === 1 ? 'month' : 'months'}: ${advantage(a, b, pair.left)} ${advantage(b, a, pair.right)}`;
  } else {
    el('example').textContent = `No qualifying tradeoff. ${test.useful.length} of the available projects beat waiting on at least one measure, but no two have a clear advantage over each other.`;
  }

  const ref = rows.find(r => allowed(r) && r.id === reference.value) ?? rows.find(r => r.id === 'wait')!;
  reference.replaceChildren(...rows.filter(allowed).map(r => new Option(r.name, r.id)));
  reference.value = ref.id;
  el('against').textContent = `Reference at month ${months}: ${num(ref.residents)} residents, ${num(ref.workers)} filled jobs, ${num(ref.happiness)} happiness, ${usd(ref.income)} income less ${usd(ref.upkeep)} upkeep, ${usd(ref.net)} monthly net${mode === 'sandbox' ? '.' : `, ${usd(ref.cash)} left.`}`;

  const table = el('projects');
  table.replaceChildren();
  for (const r of rows) {
    const tr = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = r.name;
    tr.append(title);
    const add = (text: string) => {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    };
    add(usd(r.cost));
    if (!allowed(r)) {
      tr.className = 'blocked';
      for (let i = 0; i < 6; i++) add('N/A');
      add(r.lock || `${usd(r.cost - d.funds)} short`);
    } else {
      add(delta(r.residents - ref.residents));
      add(delta(r.workers - ref.workers));
      add(delta(Math.round((r.happiness - ref.happiness) * 10) / 10));
      add(r.nearby === null || ref.nearby === null ? 'n/a' : delta(Math.round((r.nearby - ref.nearby) * 10) / 10));
      add(delta(r.net - ref.net, true));
      add(mode === 'sandbox' ? 'N/A' : delta(r.cash - ref.cash, true));
      if (test.pairs.some(p => p.a === r.id || p.b === r.id)) {
        tr.className = 'pick';
        add('Tradeoff');
      } else if (r.id === 'wait') add('Control');
      else if (!test.useful.includes(r.id)) add('Below cutoff');
      else add(test.frontier.includes(r.id) ? 'No clear rival' : 'Beaten on exact values');
    }
    table.append(tr);
  }
  el('neighborhood').textContent = `Town mood measures overall happiness. Neighbors tracks the same ${d.neighbors.length} existing homes at the central site, weighted equally, even for a project on the edge. Building roles use Neighbors. The original tradeoff test uses Town mood.`;
  el('caption').textContent = mode === 'sandbox' ? 'Prices and monthly net are for context only. No money is charged or earned in Sandbox.'
    : mode === 'budget' ? 'Select “Ignore cash limit” to inspect unaffordable projects. A shortfall means the project was blocked, not that its effect was zero.'
    : 'This is a hypothetical comparison, not a loan feature. It deducts full prices even when the starting cash would have been insufficient.';
}

const fraction = (a: number, b: number) => b ? `${a} / ${b}` : 'N/A';
function buttonRow(id: string, title: string, selected: boolean, click: () => void) {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  th.scope = 'row';
  const button = document.createElement('button');
  button.textContent = title;
  button.setAttribute('aria-pressed', String(selected));
  button.onclick = click;
  th.append(button);
  tr.append(th);
  el(id).append(tr);
  return tr;
}
function showSites(m: number) {
  el('by-site').replaceChildren();
  for (const key of sites) {
    const rows = allCases.filter(d => d.site === key).map(d => outcomes(d, m));
    const tests = rows.map(opts => assess(opts, mode, minimum));
    const tr = buttonRow('by-site', SITES[key].name, key === site, () => {
      site = key;
      roleMenu.value = key === 'catalog' ? 'catalog' : 'sites';
      render();
    });
    tr.insertCell().textContent = fraction(tests.filter(t => t.meaningful).length, tests.length);
    for (const id of ['tower', 'factory', 'office', key === 'catalog' ? 'park' : 'parks', 'police']) {
      const eligible = tests.filter(t => t.available.includes(id));
      tr.insertCell().textContent = fraction(eligible.filter(t => t.pairs.some(p => p.a === id || p.b === id)).length, eligible.length);
    }
    if (key !== site) continue;
    el('site-note').textContent = SITES[key].detail;
    const paired = rows.flatMap((opts, i) => {
      const available = opts.filter(o => tests[i].available.includes(o.id));
      const tower = available.find(o => o.id === 'tower');
      const other = available.find(o => o.id === (key === 'pocket' ? 'lane' : 'court'));
      return tower && other ? [{ tower, other }] : [];
    });
    const wins = (k: Axis) => paired.filter(({ tower, other }) => tower[k] - other[k] >= minimum[k]).length;
    el('housing').textContent = !paired.length ? `No equal-capacity ${highRise} comparison fits this selection.`
      : `${highRise} vs. ${paired[0].other.name}: in ${paired.length} matched decisions the ${highRise} had a noticeable advantage in residents ${wins('residents')} times, filled jobs ${wins('workers')} times, happiness ${wins('happiness')} times${mode === 'sandbox' ? '' : ` and cash ${wins('cash')} times`}. This compares just those two projects, not the whole menu.`;
  }
}

function showRoles(months: number) {
  const sampleCases = roleMenu.value === 'catalog' ? catalogCases : decisions;
  const table = roles(sampleCases, months, mode, minimum);
  const comparable = table.filter(r => r.comparable).length;
  const count = table.filter(r => r.competitive).length;
  el('coverage').textContent = `At month ${months}, ${count} of ${comparable} comparable building types held up in at least one situation. The catalog has ${table.length} buildable types. ${sampleCases.length} situations across ${settings.seeds.length} ${settings.seeds.length === 1 ? 'map' : 'maps'}.` +
    (settings.fires ? '' : ' Fires were off, so these comparisons cannot value fire prevention.');
  const body = el('roles');
  body.replaceChildren();
  for (const entry of table) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = entry.name;
    tr.append(th);
    for (const v of [entry.tested, entry.tested ? entry.available : null, entry.available ? entry.comparable : null,
      ...[entry.useful, entry.competitive, entry.maps].map(n => entry.comparable ? n : null)]) {
      tr.insertCell().textContent = v === null ? 'N/A' : num(v);
    }
    const link = tr.insertCell();
    if (entry.example) {
      const sample = sampleCases.find(d => `${d.site}:${d.district}:${d.age}:${d.seed}` === entry.example)!;
      const btn = document.createElement('button');
      btn.textContent = SITES[sample.site].name;
      btn.onclick = () => {
        site = sample.site;
        district = sample.district;
        age = sample.age;
        seed.value = String(sample.seed);
        reference.value = 'wait';
        render();
        el('case-details').focus();
      };
      link.append(btn);
    } else link.textContent = entry.comparable ? 'No clear role' : entry.tested ? 'Unavailable' : 'Not tested';
    body.append(tr);
  }
  const t = tradeoffs(decisions, months, mode, minimum);
  el('headline').textContent = `${t.any} of ${t.opportunities} fixed-site situations had a two-sided tradeoff. ${t.growth} included a pair without stand-alone parks or police, while ${t.amenitiesOnly} depended on at least one of those two options.`;
  el('split-pairs').textContent = `Removing those options and comparing the remaining menu again gives ${t.withoutAmenities} situations with a tradeoff.` +
    (mode === 'budget' ? ` In ${t.bothPriced} of the original ${t.any}, cash covered both prices in every qualifying pair. The projects still compete for land.` : '');
  el('sensitivity').textContent = `Doubling the cutoffs leaves ${t.doubled} situations with a tradeoff. Using the town-size floors gives ${t.scaled}. Both counts use the same ${t.opportunities} situations.`;
}

const limit = document.querySelector<HTMLSelectElement>('#limit')!;
const playerSeed = document.querySelector<HTMLSelectElement>('#player-seed')!;
let policy: Policy = 'newcomer';
const plotName = (i: number) => String.fromCharCode(65 + Math.floor(i / settings.columns)) + (i % settings.columns + 1);
const shortName: Record<string, string> = {
  apartments: 'Apts.', tower: highRise, court: 'Court', office: 'Office', factory: 'Factory', parks: 'Parks', police: 'Police',
};
function layout(id: string, plots: Map<number, { target: string; when: number }>, peak: number, happiness: number) {
  const root = el('lots-' + id);
  root.replaceChildren();
  let factories = 0;
  for (let i = 0; i < Number(limit.value); i++) {
    const item = plots.get(i);
    const cell = document.createElement('span');
    const label = document.createElement('small');
    label.textContent = plotName(i) + (item ? ` · ${item.when}` : '');
    cell.append(label, item ? shortName[item.target] : 'Open');
    if (!item) cell.className = 'unused';
    else if (item.target === 'factory') { cell.className = 'factory'; factories++; }
    else if (['apartments', 'court', 'tower'].includes(item.target)) cell.className = 'homes';
    root.append(cell);
  }
  el(id + '-caption').textContent = `Happiness: ${num(happiness)}. Factories built: ${factories}. Most home buildings exposed to pollution at once: ${peak}.`;
}

function showBuilders() {
  const runs = players.filter(p => p.limit === Number(limit.value) && p.openingType === openingType.value);
  const names = new Map(decisions.find(d => d.site === 'streets')!.paths.map(p => [p.id, p.name]));
  el('builders').replaceChildren();
  for (const key of new Set(runs.map(r => r.policy))) {
    const group = runs.filter(r => r.policy === key);
    const turns = group.flatMap(p => p.turns);
    const samples = turns.flatMap(t => t.check ? [assess(t.check, 'budget', minimum)] : []);
    const tr = buttonRow('builders', settings.policies[key].name, policy === key, () => { policy = key; showBuilders(); });
    const last = group.map(p => p.turns.at(-1)!);
    const average = (f: (turn: typeof last[number]) => number) => last.reduce((s, t) => s + f(t), 0) / group.length;
    tr.insertCell().textContent = num(average(t => t.result.residents));
    tr.insertCell().textContent = num(average(t => t.result.happiness));
    tr.insertCell().textContent = usd(Math.round(average(t => t.funds)));
    for (const reasons of [['built'], ['short'], ['reserve', 'pause', 'hold'], ['unsuitable'], ['full']]) {
      tr.insertCell().textContent = num(turns.filter(t => reasons.includes(t.reason)).length / group.length);
    }
    tr.insertCell().textContent = fraction(samples.filter(s => s.meaningful).length, samples.length);
  }
  const chosen = runs.find(p => p.policy === policy && p.seed === Number(playerSeed.value))!;
  const timing = pacing(chosen, settings.secondsPerMonth);
  el('opening').textContent = `Before the first payment, the ${chosen.openingType === 'starter' ? 'smaller' : 'cash-constrained'} opening spends ${usd(timing.openingCost)} of ${usd(settings.startingFunds ?? chosen.initialCash - chosen.initial.net + timing.openingCost)}. Each script can buy at most one project per month. These assumptions affect both shortages and savings.`;
  const matched = controls.filter(c => c.policy === policy && c.limit === chosen.limit);
  const old = matched.find(c => c.seed === chosen.seed);
  el('change').hidden = el('old-board').hidden = !old;
  if (old) {
    const before = matched.reduce((s, c) => s + c.happiness, 0) / matched.length;
    const after = runs.filter(p => p.policy === policy).reduce((s, p) => s + p.turns.at(-1)!.result.happiness, 0) / matched.length;
    el('change').textContent = `${settings.policies[policy].name}, ${matched.length} matched maps: average final happiness was ${num(before)} with fixed plots and ${num(after)} with site selection. Projects and their timing can also change. This compares two scripts, not two groups of players.`;
    layout('before', new Map(old.plots.map((p, i) => [i, p])), old.peak, old.happiness);
  }
  el('builder-title').textContent = settings.policies[policy].name;
  el('builder-rule').textContent = settings.policies[policy].rule.replace('Build towers', `Build a ${highRise}`);
  el('funding').textContent = `At normal speed, the preferred project was unaffordable for ${timing.preferredWaitSeconds} seconds. ` +
    (timing.forcedWaitSeconds === null ? 'This recording did not track whether cheaper options were available. '
      : `No suitable project was affordable for ${timing.forcedWaitSeconds} of those seconds. `) +
    (timing.cushionMonth === null ? 'No sustained cash cushion before the last open plot.'
      : `From decision month ${timing.cushionMonth} (${timing.cushionSeconds} seconds), cash at each close exceeded that month's income through month ${timing.activeMonths}, excluding months with no plots.`) +
    ` Project substitutions: ${timing.substitutions}. Additional roads: ${usd(timing.roadCost)}.`;
  const other = players.find(p => p.seed === chosen.seed && p.policy === policy && p.limit === chosen.limit &&
    p.openingType !== chosen.openingType);
  el('paired').hidden = !other;
  if (other) {
    const previous = pacing(other, settings.secondsPerMonth);
    el('paired').textContent = `Same map, builder and land limit with the ${other.openingType === 'starter' ? 'smaller' : 'cash-constrained'} opening: ` +
      `${usd(previous.openingCost)} spent up front, ${previous.projects} projects built, ${previous.preferredWaitSeconds} seconds short of the preferred project` +
      (previous.forcedWaitSeconds === null ? '.' : ` and ${previous.forcedWaitSeconds} seconds with no affordable project.`);
  }
  const list = el('news-items');
  list.replaceChildren();
  el('news').hidden = !chosen.news;
  if (chosen.news) {
    el('news-scope').textContent = `${chosen.news.records.length} reports issued, ${chosen.news.retained} still in the town log. These are facts, not additional payments or adaptation counts.`;
    for (const item of chosen.news.records) {
      const li = document.createElement('li');
      li.textContent = `${item.month + 1}/${item.year}: ${headline(item, 'Balance')}`;
      list.append(li);
    }
  }
  const first = chosen.initial, last = chosen.turns.at(-1)!;
  const plotted = new Map<number, { target: string; when: number }>();
  for (const t of chosen.turns) if (t.reason === 'built' && t.lot !== null) plotted.set(t.lot, t);
  layout('now', plotted, Math.max(...chosen.turns.map(t => t.exposed)), last.result.happiness);
  el('builder-outcome').textContent = `${num(first.residents)} to ${num(last.result.residents)} residents, ${num(first.happiness)} to ${num(last.result.happiness)} happiness and ${usd(chosen.initialCash)} to ${usd(last.funds)} in the treasury.`;
  const history = el('timeline');
  history.replaceChildren();
  for (const turn of chosen.turns) {
    const name = names.get(turn.target)!;
    const actual = turn.intended === turn.target ? name : `${name} instead of ${names.get(turn.intended)}`;
    const reason = { built: actual, short: turn.target === 'wait' ? 'Nothing affordable' : `Short for ${actual}`,
      reserve: 'Keep reserve', hold: 'Wait for return', pause: 'Take a break', full: 'No plot left',
      unsuitable: `No site for ${names.get(turn.intended)}` };
    const tr = document.createElement('tr');
    const test = turn.check && assess(turn.check, 'budget', minimum);
    if (test?.meaningful) tr.className = 'pick';
    const result = turn.result;
    const roads = turn.actions.filter(a => a.tool === 'road').reduce((sum, a) => sum + a.cost, 0);
    for (const text of [String(turn.when), reason[turn.reason], turn.lot === null ? 'N/A' : plotName(turn.lot),
      usd(turn.reason === 'built' ? turn.price : 0), usd(roads),
      usd(result.net), usd(turn.funds), num(result.residents), num(result.workers), num(result.happiness),
      test ? (test.meaningful ? 'Yes' : 'No') : 'N/A']) tr.insertCell().textContent = text;
    history.append(tr);
  }
}

function render() {
  if (!el('players-panel').hidden) { showBuilders(); return; }
  const m = month.valueAsNumber;
  el('horizon').textContent = `${m} (${num(m * settings.secondsPerMonth)}s at 1×)`;
  const counts = score(decisions, m, minimum);
  for (const key of modes) {
    const button = el(key);
    button.setAttribute('aria-pressed', String(key === mode));
  }
  showRoles(m);
  el('sensitivity').textContent += ` Requiring cash up front removes ${counts.lost} and adds ${counts.gained} compared with waiving only the spending limit.`;
  if (sites.length > 1) showSites(m);
  const selected = allCases.filter(d => d.site === site);
  const tests = selected.map(d => assess(outcomes(d, m), mode, minimum));
  const totals = el('totals');
  el('count-scope').textContent = `${SITES[site].name}: counts out of ${tests.length} decisions after ${m} months. Each project counts at most once per decision, even with several rivals.`;
  totals.replaceChildren();
  for (const { id, name } of selected[0].paths) {
    if (id === 'wait') continue;
    const tr = document.createElement('tr');
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = name;
    tr.append(title);
    for (const key of ['available', 'useful', 'frontier'] as const) tr.insertCell().textContent = String(tests.filter(t => t[key].includes(id)).length);
    tr.insertCell().textContent = String(tests.filter(t => t.pairs.some(p => p.a === id || p.b === id)).length);
    totals.append(tr);
  }
  for (const cell of cells) {
    const sample = selected.filter(d => d.district === cell.district && d.age === cell.age);
    const result = score(sample, m, minimum);
    cell.button.setAttribute('aria-pressed', String(cell.district === district && cell.age === age));
    cell.button.textContent = `${result[mode]} / ${result.opportunities}`;
    cell.button.setAttribute('aria-label', `${settings.districts[cell.district]}, month ${cell.age}: ${cell.button.textContent}`);
  }
  showDecision(m);
}

month.oninput = render;
el('role-scope').hidden = !catalogCases.length;
roleMenu.value = catalogCases.length ? 'catalog' : 'sites';
roleMenu.onchange = () => {
  site = roleMenu.value === 'catalog' ? 'catalog' : decisions[0].site;
  render();
};
seed.onchange = reference.onchange = () => showDecision(month.valueAsNumber);
el('origin').textContent = source === 'archive' ? `Archived observations from game ${settings.core}. No new simulation. Current building names are used.`
  : source === 'smoke' ? `Compatibility sample on ${settings.core}. Not a balance study.` : `Recorded on game ${settings.core}.`;
el('land').hidden = sites.length === 1;
el('stress-note').hidden = false;
el('residential-label').textContent = highRise;
if (expanded) {
  el('panels').hidden = false;
  el('panels').after(el('assumptions'));
  for (const s of settings.seeds) playerSeed.add(new Option(String(s), String(s)));
  for (const n of settings.plotLimits) limit.add(new Option(`${n} plots`, String(n)));
  limit.value = String(settings.plotLimits.at(-1));
  const paired = settings.opening === 'both';
  el('opening-scope').hidden = !paired;
  openingType.value = paired ? 'starter' : players[0].openingType;
  openingType.onchange = playerSeed.onchange = limit.onchange = showBuilders;
  el('player-scope').textContent = `Each script starts from the same Budget town on each of ${settings.seeds.length} maps. Scripts know the exact influence maps, avoid all housing pollution by design, and reserve a whole 3 by 3 plot per project. Averages show outcomes and months spent building or waiting. These are not predictions of human behavior.`;
  el('sample-note').textContent = `Tradeoffs count sampled decisions with a plot left. At months ${settings.checkMonths.join(', ')} each affordable project is compared with waiting for ${settings.forecast} months without more construction. The cutoffs above apply here too.`;
  for (const panel of ['sites', 'players']) {
    const tab = el(panel + '-tab');
    tab.setAttribute('aria-pressed', String(panel === 'sites'));
    el(panel + '-panel').hidden = panel !== 'sites';
    tab.onclick = () => {
      for (const id of ['sites', 'players']) {
        el(id + '-panel').hidden = id !== panel;
        el(id + '-tab').setAttribute('aria-pressed', String(id === panel));
      }
      render();
    };
  }
}
el('scope').textContent = `Viewer ${viewer}. Recording ${settings.build}, game core ${settings.core}.${controlBuild ? ` Fixed sites and earlier builder commands from ${controlBuild}.` : ''} ${settings.size === 'large' || expanded ? 'Large' : 'Small'} flat river maps. Seeds: ${settings.seeds.join(', ')}. Traffic and day/night on. Fires ${settings.fires ? 'on' : 'off'}.`;
el('method').textContent = 'The office and apartment districts differ by three offices versus ten apartment buildings. Each project uses the same opening as its no-build comparison. No further construction follows.' +
  (expanded ? ' The established city uses its own income to expand four times. Results above combine different situations, not a prediction of how often players encounter them.' : '');
reset();
