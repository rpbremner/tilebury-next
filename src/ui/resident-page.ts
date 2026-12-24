import { BT, BUILDINGS, SERVICE_SHELVES, type BuildingDef, type ServiceShelf } from '../core/catalog.ts';
import type { Change, CityReport } from '../core/city-history.ts';
import { BASE_HAPPINESS } from '../core/effects.ts';
import { neighborhoodName } from '../core/neighborhoods.ts';
import { JOB_ALERT, OFTEN_JAMMED, overlappingProblems, type HomeReading, type Problem, type Residents } from '../core/residents.ts';
import { serviceLayout } from '../core/service-access.ts';
import { serviceUse } from '../core/services.ts';
import type { Town } from '../core/town.ts';
import { fmtInt } from '../core/util.js';
import { customersOf, visitUse } from '../core/visits.ts';
import type { World } from '../core/world.js';
import { activeNetworks } from './build-info.ts';
import { CITY_STATISTICS as copy, counted, fillGuide, NOUNS, type ResidentsTopicId } from './guide-copy.ts';
import { civicEffects, visitChange } from './inspector.ts';
import { escapeHtml as esc } from './markup.ts';
import { homesInReach, siteName, useFacts, visitEffect } from './operation-info.ts';
import { date, empty, happinessTone, networkName, note, rows, section, share, table } from './statistics-markup.ts';
import { visitFacts } from './visit-info.ts';

const { residents: text, states } = copy;
type Homes = readonly HomeReading[];
export interface MapSpot {
  x: number;
  y: number;
  siteId: number;
  ids: readonly number[];
  overlay?: 'smoke' | 'fire' | 'traffic';
}
type MapButton = (label: string, spot: MapSpot) => string;

// The renderer takes a bounded prefix. Lead with the site that passed
// jumpToNews's identity check, even if it's last in a long list.
export function statisticsMarks(world: World, spot: MapSpot, selectedId: number) {
  const homeIds = new Set<number>();
  if (selectedId && selectedId === spot.siteId) homeIds.add(selectedId);
  for (const id of spot.ids) if (world.buildings.has(id)) homeIds.add(id);
  return { world, version: world.version, homeIds };
}

const people = (homes: Homes) => homes.reduce((n, h) => n + h.residents, 0);
const homeCount = (n: number) => counted(fmtInt(n), n, NOUNS.home);
function count(residents: number, homes: number, total?: Residents) {
  return fillGuide(text.topicsTotal, {
    residents: counted(fmtInt(residents), residents, NOUNS.resident) + (total?.residents ? ` (${share(residents, total.residents)})` : ''),
    homes: homeCount(homes) + (total?.homes.length ? ` (${share(homes, total.homes.length)})` : ''),
  });
}

function value(label: string, state = '') {
  return `<span class="stats-value"${state ? ` data-state="${state}"` : ''}>${esc(label)}</span>`;
}

function parkVisit(town: Town, homes: Homes, go: MapButton) {
  const visit = town.squirrels;
  if (!visit) return '';
  const { parkId, x, y } = visit;
  const affected = homes.filter(h => visitChange(town, town.world.buildings.get(h.id)) < 0);
  const name = `Squirrels \u00b7 ${siteName(town, parkId)}`;
  const button = go(name, { x, y, siteId: parkId, ids: affected.map(h => h.id) });
  const details = [visitEffect(town, visit), count(people(affected), affected.length)];
  return `<dl class="stats-rows"><div><dt><b>${esc(name)}</b>${note(details.join(' \u00b7 '))}</dt><dd>${button}</dd></div></dl>`;
}

function happiness(town: Town, { effects, homes }: Residents, go: MapButton) {
  const happy: number | null = town.sim.stats.happy, tone = happinessTone(happy);
  const visit = parkVisit(town, homes, go);
  if (happy === null || !effects) return section(text.happiness, value(states.noData, 'empty') + visit);
  const band = tone === 'good' ? text.levels.good : tone === 'ok' ? text.levels.fair : text.levels.poor;
  const chips = [...text.topicList, { id: 'civic', short: text.civic } as const].map(({ id, short }) => {
    const n = effects[id], points = Math.round(Math.abs(n));
    const sign = !points ? '' : n < 0 ? '\u2212' : '+';
    return `<li class="chip ${!points ? 'base' : n < 0 ? 'bad' : 'good'}">${esc(short)} ${sign}${points}</li>`;
  });
  for (const { label, tone, sign, magnitude } of civicEffects(town)) {
    chips.push(`<li class="chip ${tone}">${esc(label)} ${sign}${esc(magnitude)}</li>`);
  }
  return section(text.happiness, `<div class="stats-score" data-tone="${tone}"><b>${fmtInt(happy)}%</b><span>${band}</span></div>` +
    note(fillGuide(text.whyNote, { baseHappiness: fmtInt(BASE_HAPPINESS) })) +
    `<ul class="stats-chips" aria-label="${text.why}">${chips.join('')}</ul>` + visit +
    note('Happiness stays between 0 and 100 and takes time to catch up. Each empty home counts as one resident in the average.') +
    note('A working shop helps nearby Houses grow and makes residents happier. An Office Tower provides jobs, not shopping.'));
}

const changes: Record<Change['kind'], readonly [string, string]> = {
  smoke: ['Smoke cleared', 'Smoke arrived'], thickness: ['Less smoke', 'More smoke'],
  park: ['Gained a park nearby', 'Lost the last park nearby'],
  shop: ['Gained a working shop nearby', 'Lost the last working shop nearby'],
  road: ['Road access restored', 'Road access lost'], jobs: ['Job shortage eased', 'Job shortage on these roads'],
  crime: ['Crime is no longer high', text.highCrime], fire: ['Gained fire cover', 'Lost fire cover'],
  jam: ['Jams eased', text.oftenJammed], level: [text.levelsGained, text.levelsLost],
};

function developments(town: Town, report: CityReport, go: MapButton) {
  const items = report.changes.map(c => {
    const area = neighborhoodName(town.world, c.area), event = changes[c.kind][c.improved ? 0 : 1];
    const label = `${area}: ${event}`;
    const overlay = c.kind === 'smoke' || c.kind === 'thickness' ? 'smoke' : c.kind === 'jam' ? 'traffic' : undefined;
    return `<li class="stats-change" data-tone="${c.improved ? 'good' : 'bad'}"><p>${esc(label)} \u00b7 ${count(c.residents, c.ids.length)}</p>` +
      go(label, { x: c.x, y: c.y, siteId: c.ids[0], ids: c.ids, overlay }) + '</li>';
  });
  if (report.months.length && !report.comparisonReady && !items.length) return '';
  return section(text.changed, items.length ? `<ul class="stats-changes">${items.join('')}</ul>` :
    empty(report.months.length ? text.nothingChanged : states.noHistory), date(items.length && report.changedIn ? report.changedIn : town));
}

// Visit one real home in the largest local cluster, retaining every matching
// ID for the map. The map jump checks the ID again, just like a news story.
function cluster(homes: Homes): HomeReading | undefined {
  const areas = new Map<number, number>();
  for (const h of homes) areas.set(h.area, (areas.get(h.area) ?? 0) + 1);
  const most = Math.max(0, ...areas.values());
  return homes.find(h => areas.get(h.area) === most);
}

function topics(town: Town, total: Residents, go: MapButton) {
  const { homes, locks } = total, f = town.sim.figures;
  const short = homes.filter(h => h.shortOfJobs), smoke = homes.filter(h => h.smoke > 0);
  const parks = homes.filter(h => h.park), views = homes.filter(h => h.view && !h.park), shops = homes.filter(h => h.shop);
  const missingStores = homes.filter(h => h.residents && !h.shop);
  const crime = homes.filter(h => h.highCrime), noCover = homes.filter(h => h.noFireCover), burning = homes.filter(h => h.burning);
  const safety = homes.filter(h => h.highCrime || h.burning || (!locks.fire && h.noFireCover));
  const noRoad = homes.filter(h => h.network < 0), networks = activeNetworks(f);
  const observed = homes.filter(h => h.jamShare !== null), jams = observed.filter(h => h.oftenJammed);
  const roads = homes.filter(h => h.network < 0 || h.oftenJammed || networks > 1);
  const amounts = (group: Homes) => count(people(group), group.length, total);
  const amount = (group: Homes) => count(people(group), group.length);
  const work = fillGuide(text.jobsCount, { count: fmtInt(f.unemp * f.labor), total: fmtInt(f.labor) });
  const longest = smoke.reduce((n, h) => Math.max(n, h.smokeMonths), 0);
  const sources = [...new Set(town.sim.stacks.filter(s => s.active).map(s => BUILDINGS[s.b.type].name))];
  const persistent = smoke.filter(h => h.smokeMonths >= 6);
  const peakJam = observed.reduce((n, h) => Math.max(n, h.jamShare!), 0);
  const risk = `${text.highCrime}: ${amount(crime)}. ` + (!town.settings.fires ? value(states.firesOff, 'na') :
    `${text.noFireCover}: ${locks.fire ? value(locks.fire, 'locked') : amount(noCover)}. ${text.burning}: ${amount(burning)}.`);
  const traffic = `${text.noRoad}: ${amount(noRoad)}. ` +
    (networks > 1 ? `${fmtInt(networks)} separate road networks. ` : '') +
    `${text.oftenJammed}: ` + (!observed.length ? value(noRoad.length === homes.length ? states.notApplicable : states.noData, noRoad.length === homes.length ? 'na' : 'empty') :
      `${amount(jams)}. At least ${share(OFTEN_JAMMED, 1)} of last month\u2019s checks. ${homeCount(observed.length)} observed. Highest share: ${share(peakJam, 1)}.`);
  interface Topic { group: Homes; reading: string; detail: string; lock?: string; first?: HomeReading; state?: string }
  const facts: Record<ResidentsTopicId, Topic> = {
    jobs: {
      group: short, reading: f.labor ? `${work} (${share(f.unemp, 1)})` : states.notApplicable, state: f.labor ? '' : 'na',
      detail: f.labor ? `${amount(short)} on roads where at least ${share(JOB_ALERT, 1)} of job seekers have no work.` : '',
    },
    smoke: {
      group: smoke, reading: amounts(smoke), lock: locks.smoke,
      detail: (sources.length ? `Sources: ${sources.join(' \u00b7 ')}. ` : '') +
        (longest ? `Longest current run: ${fmtInt(longest)} ${longest === 1 ? 'month' : 'months'} in smoke.` +
          (persistent.length ? ` Six or more months: ${amount(persistent)}.` : '') : ''),
    },
    parks: { group: parks, reading: amounts(parks), detail: `Trees or water nearby without a park: ${amount(views)}.`, lock: locks.parks },
    shops: {
      group: missingStores.length ? missingStores : shops, reading: amounts(shops), lock: locks.shops,
      detail: missingStores.length ? `Still without a store: ${amount(missingStores)}. The map highlights these homes.` : '',
    },
    safety: { group: safety, reading: amounts(safety), detail: risk, first: burning[0] },
    roads: {
      group: roads, reading: !roads.length && !observed.length ? states.noData : amounts(roads),
      state: !roads.length && !observed.length ? 'empty' : '', detail: traffic, first: noRoad[0] ?? jams[0],
    },
  };
  const list = text.topicList.map(topic => {
    const { group, reading, detail, lock, first, state } = facts[topic.id];
    const target = first ?? cluster(group);
    const place = target ? neighborhoodName(town.world, target.area) : '';
    const line = lock ? value(lock, 'locked') : !homes.length ? value(states.notApplicable, 'na') : value(reading, state);
    const overlay = topic.id === 'smoke' ? 'smoke' : topic.id === 'roads' && target?.oftenJammed ? 'traffic'
      : topic.id === 'safety' && target?.noFireCover ? 'fire' : undefined;
    const mapLabel = topic.id === 'shops' && missingStores.length ? 'Homes without a working shop' : topic.name;
    const button = !lock && target ? go(`${mapLabel}: ${place}`, {
      x: target.x, y: target.y, siteId: target.id, ids: group.map(h => h.id), overlay,
    }) : '';
    return `<li class="stats-topic" data-topic="${topic.id}"><b>${esc(topic.name)}</b>${line}${button}` +
      `<div class="stats-about">${esc(topic.about)} ${!lock && homes.length ? detail : ''}` +
      `${button ? ` ${esc(place)}: ${homeCount(group.filter(h => h.area === target!.area).length)}.` : ''}</div></li>`;
  });
  return section(text.topics, `<ul class="stats-topics">${list.join('')}</ul>`, count(total.residents, homes.length));
}

// Each reading belongs to one site's catchment. A home can walk to two
// plazas or reach several schools, so don't add these as distinct residents.
function activity(town: Town, go: MapButton) {
  const places: string[] = [], learning: string[] = [], care: string[] = [], transit: string[] = [];
  for (const site of serviceLayout(town).sites.values()) {
    const b = site.building, def: BuildingDef = BUILDINGS[b.type], older = serviceUse(town, b.id);
    const newer = older || def.group !== 'services' ? undefined : visitUse(town, b.id);
    if (!older && !newer) continue;
    const group = def.shelf === 'safety' ? care : def.shelf === 'transit' ? transit
      : b.type === BT.LIBRARY || b.type === BT.SCHOOL || b.type === BT.ART_SCHOOL || b.type === BT.UNIVERSITY ? learning : places;
    const name = siteName(town, b.id);
    const facts = older ? useFacts(town, b, older, site) : visitFacts(town, b, newer!);
    const details = facts.map(([key, reading]) => `${key}: ${reading}`);
    if (def.needsRoad) details.push(networkName(b.comp));
    const visit = go(name, { x: b.x, y: b.y, siteId: b.id, ids: older ? homesInReach(site) : customersOf(town, site).map(c => c.id) });
    group.push(`<div data-service="${def.key}"><dt><b>${esc(name)}</b>${note(details.join(' \u00b7 '))}</dt>` +
      `<dd>${visit}</dd></div>`);
  }
  const group = (title: string, list: string[]) => list.length ? section(title, `<dl class="stats-rows">${list.join('')}</dl>`) : '';
  const shelf = (id: ServiceShelf) => SERVICE_SHELVES.find(s => s.id === id)!.name;
  return group('Places to meet', places) + group('Learning', learning) + group(shelf('safety'), care) + group(shelf('transit'), transit);
}

function overlaps(town: Town, residents: Residents, go: MapButton) {
  if (!residents.homes.length) return section(text.overlaps, value(states.notApplicable, 'na'));
  const names: Record<Problem, string> = {
    jobs: 'Short of jobs', smoke: 'Factory smoke', crime: text.highCrime, fire: text.noFireCover,
    road: text.noRoad, jam: text.oftenJammed, park: 'No park nearby', shop: 'No working shop nearby',
  };
  const { pairs, affected } = overlappingProblems(residents);
  const list = pairs.slice(0, 3).map(({ area, left, right, homes }) => {
    const label = `${neighborhoodName(town.world, area)}: ${names[left]} + ${names[right]}`;
    const h = homes[0];
    return `<li class="stats-change"><p>${esc(label)} \u00b7 ${count(people(homes), homes.length)}</p>` +
      go(label, { x: h.x, y: h.y, siteId: h.id, ids: homes.map(b => b.id), overlay: left === 'smoke' ? 'smoke' : undefined }) + '</li>';
  });
  return section(text.overlaps, list.length ? `<ul class="stats-changes">${list.join('')}</ul>` +
    note('Each home counts once in the total. It can appear in more than one pair.') : note(text.noOverlaps),
    count(people(affected), affected.length));
}

function outcomes(town: Town, { year }: CityReport, go: MapButton) {
  const losses = Object.entries(year.lossesByArea).sort((a, b) => b[1] - a[1]);
  const livedThere = fillGuide(text.livedThere, { residents: counted(fmtInt(year.livedThere), year.livedThere, NOUNS.resident) });
  const fire = year.burned ? `${homeCount(year.burned)} (${livedThere})` : town.settings.fires ? '0' : states.firesOff;
  const since = year.sinceMonth === null ? '' : note(`Records start in ${date({ year: year.year, month: year.sinceMonth })}.`);
  return section(text.thisYear, since + rows([
    [text.lostToFire, fire], [text.occupancyLosses, fmtInt(year.losses)],
    [text.levelsGained, fmtInt(year.levelsGained)], [text.levelsLost, fmtInt(year.levelsLost)],
  ]) + (year.lastFire ? go(text.lostToFire, { ...year.lastFire, ids: [] }) : '') +
    (losses.length ? note('Drops between checks, not unique movers. Changes of House level don\u2019t count.') +
      rows(losses.map(([area, n]) => [neighborhoodName(town.world, Number(area)), fmtInt(n)])) : ''), String(year.year));
}

const comparisons = [text.byHomeType, text.byNetwork, text.history];
function comparison(report: CityReport, index: number) {
  const title = comparisons[index], { homes, locks } = report.residents;
  const headings = [copy.population.residents, 'Homes', 'Factory smoke', 'Parks', 'Working shops', text.highCrime, text.noFireCover, text.noRoad, text.oftenJammed];
  const na = (n: number | null) => n === null ? states.notApplicable : fmtInt(n);
  if (index === 2) {
    if (!report.months.length) return empty(states.noHistory);
    const years = report.months.slice().reverse().flatMap(m => m.closedYear ? [m.closedYear] : []);
    const annual = years.length ? table('Annual outcomes',
      ['Year', text.lostToFire, 'Residents there', text.occupancyLosses, text.levelsGained, text.levelsLost], years.map(y => [
        y.sinceMonth === null ? String(y.year) : `From ${date({ year: y.year, month: y.sinceMonth })}`,
        y.firesObserved || y.burned ? fmtInt(y.burned) : states.firesOff,
        y.burned ? fmtInt(y.livedThere) : states.notApplicable, fmtInt(y.losses), fmtInt(y.levelsGained), fmtInt(y.levelsLost),
      ])) : '';
    return table(title, ['Month', text.happiness, copy.jobs.withoutWork, ...headings], report.months.slice().reverse().map(m =>
      [date(m), m.happy === null ? states.noData : `${fmtInt(m.happy)}%`, na(m.withoutWork), fmtInt(m.residents),
        fmtInt(m.homes), na(m.smoke), na(m.parks), na(m.shops), fmtInt(m.highCrime), na(m.noFireCover), fmtInt(m.noRoad),
        m.oftenJammed === null ? states.noData : fmtInt(m.oftenJammed)])) +
      note('Topic counts show residents in affected homes at month\u2019s end.') + annual;
  }
  if (!homes.length) return empty(states.noData);
  const groups = new Map<number, HomeReading[]>();
  for (const h of homes) {
    const key = index === 0 ? h.type : h.network;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(h);
  }
  return table(title, ['', ...headings], [...groups].map(([key, group]) => {
    const n = people(group);
    const reading = (filter: (h: HomeReading) => boolean) => {
      const count = people(group.filter(filter));
      return n ? `${fmtInt(count)} (${share(count, n)})` : states.notApplicable;
    };
    return [index === 0 ? BUILDINGS[key].name : networkName(key), fmtInt(n), fmtInt(group.length),
      locks.smoke || reading(h => h.smoke > 0), locks.parks || reading(h => h.park), locks.shops || reading(h => h.shop),
      reading(h => h.highCrime), group[0].noFireCover === null ? states.firesOff : locks.fire || reading(h => !!h.noFireCover),
      reading(h => h.network < 0), group.some(h => h.jamShare !== null) ? fmtInt(people(group.filter(h => h.oftenJammed))) : states.noData];
  })) + note('Topic counts show residents in affected homes. Percentages are shares of the group.');
}

export function residentsPage(town: Town, report: CityReport, go: MapButton) {
  const buttons = comparisons.map((label, i) => `<button type="button" aria-pressed="${i === 0}">${label}</button>`).join('');
  return developments(town, report, go) + happiness(town, report.residents, go) + topics(town, report.residents, go) +
    activity(town, go) + overlaps(town, report.residents, go) + outcomes(town, report, go) +
    section(text.compare, `<div class="stats-seg" role="group" aria-label="${text.compare}">${buttons}</div>` +
      `<div id="statsComparison">${comparison(report, 0)}</div>`);
}

export function bindComparisons(page: HTMLElement, report: CityReport) {
  const buttons = page.querySelectorAll<HTMLButtonElement>('.stats-seg button');
  buttons.forEach((button, index) => button.addEventListener('click', () => {
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    page.querySelector('#statsComparison')!.innerHTML = comparison(report, index);
  }));
}
