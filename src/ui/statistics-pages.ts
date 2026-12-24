import { BT, BUILDINGS, CATEGORIES, HOUSE_LEVELS, buildingLock, nextArtwork, titleRequirement } from '../core/catalog.ts';
import type { CityReport } from '../core/city-history.ts';
import { BRIDGE_UPKEEP, POP_MILESTONES, ROAD_UPKEEP, TAX_PER_RESIDENT, TAX_PER_WORKER, TOOL_GROUPS } from '../core/config.js';
import { residentTaxRate, scaleTax, staffTarget, TAX_RATES } from '../core/economy.ts';
import type { Building, Town } from '../core/town.ts';
import { fmtInt, fmtMoney } from '../core/util.js';
import { CITY_STATISTICS as copy, ENCYCLOPEDIA_STATUS as status, NOUNS, counted, fillGuide } from './guide-copy.ts';
import { LEVELS, levelName } from './house-inspector.ts';
import { taxText } from './inspector.ts';
import { countOf, operatingPay, workingCrew } from './operation-info.ts';
import { OPERATION_LABELS as label } from './operations-copy.ts';
import { date, empty, kpi, networkName, note, rows, section, share, table } from './statistics-markup.ts';

const { population: pop, jobs, finances: money, states } = copy;

const services = TOOL_GROUPS.find(g => g.id === 'services')!;
const publicArt = services.shelves.find(s => s.id === 'public_art')!;

export function populationPage(town: Town, { residents, months }: CityReport) {
  const f = town.sim.figures, { homes } = residents;
  const types = [...new Set(homes.map(h => h.type))].sort((a, b) => a - b);
  const houses = homes.filter(h => h.type === BT.HOUSE);
  const milestone = POP_MILESTONES[town.milestone], next = town.nextTitle, artwork = nextArtwork(town.culture);
  const headline = `<div class="stats-kpis">` +
    kpi(pop.residents, fmtInt(f.pop), f.cap ? share(f.pop, f.cap) : '') +
    kpi('Town title', town.title.name, next ? `Next: ${titleRequirement(next)}` : '') +
    kpi('Culture', fmtInt(town.culture), 'From art and artists') +
    kpi(pop.room, fmtInt(f.cap)) +
    kpi(pop.full, homes.length ? `${fmtInt(homes.filter(h => h.residents === h.capacity).length)} / ${fmtInt(homes.length)}` : states.notApplicable) +
    '</div>';
  const art = rows(publicArt.tools.map(t => {
    const def = BUILDINGS[t.building!];
    const access = buildingLock(t.building, town) ? status.locked : status.unlocked;
    return [def.name, def.kind === 'art' ? `${access} \u00b7 ${fmtInt(def.requiredCulture)} Culture` : access];
  }));
  const byType = types.length ? table(pop.homes, ['', 'Homes', pop.residents, pop.room], types.map(type => {
    const group = homes.filter(h => h.type === type);
    return [BUILDINGS[type].name, fmtInt(group.length), fmtInt(group.reduce((n, h) => n + h.residents, 0)),
      fmtInt(group.reduce((n, h) => n + h.capacity, 0))];
  })) : empty(states.none);
  const levels = houses.length ? rows(LEVELS.map(level => {
    const count = houses.filter(h => h.level === level).length;
    return [levelName(level), fmtInt(count), count / houses.length];
  })) : empty(states.none);
  const history = months.length ? table(pop.history, ['Month', pop.residents, pop.room], months.slice().reverse().map(m =>
    [date(m), fmtInt(m.pop), fmtInt(m.cap)])) : empty(states.noHistory);
  return headline + (!f.pop && !residents.residents ? note(pop.empty) : '') +
    section(pop.milestone, milestone ? rows([[fillGuide(pop.milestoneValue, { count: fmtInt(milestone) }),
      `${fmtInt(f.pop)} / ${fmtInt(milestone)}`, Math.min(1, f.pop / milestone)]]) : note(pop.allMilestones)) +
    section(`${services.name} \u203a ${publicArt.name}`, note('Occupied artist lofts earn Culture each month while their Factory works, and so does an Opera House that sells at least half its seats. An Art School at least half full earns it every three months. Placing art costs no Culture. ' +
      (artwork ? `${artwork.name} unlocks at ${fmtInt(artwork.requiredCulture)} Culture.` : 'All Public Art is unlocked.')) + art) +
    section(pop.homes, byType, counted(fmtInt(homes.length), homes.length, NOUNS.home)) +
    (residents.residents !== f.pop ? note('The town total is from the last count. Homes show who lives there now.') : '') +
    section(pop.houseLevels, levels) + section(pop.history, history);
}

function withoutWork(labor: number, jobless: number) {
  return labor ? `${fmtInt(labor * jobless)} (${share(jobless, 1)})` : states.notApplicable;
}

function industryJobs(town: Town) {
  const groups = new Map<number, { sites: number; active: number; crew: number; bonus?: number }>();
  for (const [id, op] of town.sim.operations) {
    const b: Building = town.world.buildings.get(id);
    if (BUILDINGS[b.type].kind !== 'ind') continue;
    const group = groups.get(b.type) ?? { sites: 0, active: 0, crew: 0 };
    group.sites++;
    if (op.state !== 'closed') group.active++;
    group.crew += workingCrew(town, b);
    if (op.bonus !== undefined) group.bonus = (group.bonus ?? 0) + Number(op.bonus);
    groups.set(b.type, group);
  }
  if (!groups.size) return '';
  const title = CATEGORIES.find(g => g.id === 'industry')!.name;
  return section(title, table(title, ['', 'Working sites', 'On shift', `${label.bonus} eligible`], [...groups].map(([type, g]) => [
    BUILDINGS[type].name, countOf(g.active, g.sites), fmtInt(g.crew), g.bonus === undefined ? states.notApplicable : countOf(g.bonus, g.sites),
  ])));
}

export function jobsPage(town: Town) {
  const f = town.sim.figures;
  // Staff leaving a disconnected or burning site still appear in Workers but
  // don't fill a vacancy across town. Count open slots at eligible sites only.
  let open = 0, farmJobs = 0;
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    const slots = staffTarget(b, 1);
    if (!slots) continue;
    open += slots - b.occ;
    if (BUILDINGS[b.type].kind === 'farm') farmJobs += slots;
  }
  const category = (id: string) => fillGuide(jobs.kind, { menu: CATEGORIES.find(c => c.id === id)!.name });
  const networks = f.networks.flatMap((net, i) => net.residents || net.jobs || net.workers ?
    [[networkName(i), fmtInt(net.residents), fmtInt(net.labor), fmtInt(net.jobs), fmtInt(net.workers), withoutWork(net.labor, net.jobless)]] : []);
  // A fire can start or end between the last market sample and opening the
  // page. Don't subtract a newer farm count from an older, smaller total.
  const remainder = f.jobs - f.comJobs - f.indJobs;
  const kinds: [string, string][] = [[category('commerce'), fmtInt(f.comJobs)], [category('industry'), fmtInt(f.indJobs)]];
  if (farmJobs <= remainder) kinds.unshift([category('farms'), fmtInt(farmJobs)]);
  kinds.push([jobs.otherJobs, fmtInt(farmJobs <= remainder ? remainder - farmJobs : remainder)]);
  return `<div class="stats-kpis">` + kpi(jobs.jobs, fmtInt(f.jobs)) + kpi(jobs.workers, fmtInt(f.workers)) +
    kpi(jobs.open, fmtInt(open)) + kpi(jobs.seekers, fmtInt(f.labor)) + kpi(jobs.withoutWork, withoutWork(f.labor, f.unemp)) + '</div>' +
    (!f.jobs ? note(jobs.empty) : '') +
    (f.outside ? note(`Coach Stations can also take up to ${counted(fmtInt(f.outside), f.outside, NOUNS.resident)} to jobs in other towns.`) : '') +
    (open + f.workers !== f.jobs ? note('Open jobs count current vacancies. Workers can still be leaving a closed workplace.') : '') +
    section(jobs.byKind, rows(kinds)) + section(jobs.networks, networks.length ? table(jobs.networks,
      ['', pop.residents, jobs.seekers, jobs.jobs, jobs.workers, jobs.withoutWork], networks) : empty(states.none)) +
    industryJobs(town);
}

function signedMoney(n: number) { return `${n >= 0 ? '+' : ''}${fmtMoney(n)}`; }

// Only a breakdown. The total, taxes and change always come from the bill,
// never from adding the individual display rows back to income.
function operatingSources(town: Town) {
  const groups = new Map<number, { sites: number; income: number; potential?: number }>();
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    const pay = operatingPay(town, b);
    if (!pay) continue;
    const key = BUILDINGS[b.type].art; // one Casino line for every plot size
    const group = groups.get(key) ?? { sites: 0, income: 0 };
    group.sites++;
    group.income += pay.income;
    if (pay.potential !== undefined) group.potential = (group.potential ?? 0) + pay.potential;
    groups.set(key, group);
  }
  if (!groups.size) return '';
  const potential = [...groups.values()].some(g => g.potential !== undefined);
  const headings = ['', 'Sites', money.income];
  if (potential) headings.push(label.potential);
  return section(money.operating, table(money.operating, headings, [...groups].map(([type, g]) => {
    const name = BUILDINGS[type].name + (type === BT.STADIUM ? ' tickets' : '');
    const row = [name, fmtInt(g.sites), fmtMoney(g.income)];
    if (potential) row.push(g.potential === undefined ? states.notApplicable : fmtMoney(g.potential));
    return row;
  })));
}

export function financesPage(town: Town, { months }: CityReport) {
  if (town.mode === 'sandbox') return `<div class="stats-kpis">${kpi(money.funds, '\u221e')}</div>` + note(money.sandbox);
  const { figures: f, stats } = town.sim;
  const net = f.income - f.upkeep, rate = TAX_RATES[town.taxRate];
  let buildings = 0, topTax = HOUSE_LEVELS[3].taxPerResident as number;
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    const def = BUILDINGS[b.type];
    buildings += def.upkeep ?? 0;
    if (def.kind === 'res') topTax = Math.max(topTax, residentTaxRate(b));
  }
  const history = months.length ? table(money.history, ['Month', money.income, money.upkeep, money.change, money.funds],
    months.slice().reverse().map(m => [date(m), fmtMoney(m.income!), fmtMoney(m.upkeep!), signedMoney(m.net!), fmtMoney(m.funds!)]))
    : empty(states.noHistory);
  return '<div class="stats-kpis">' + kpi(money.funds, fmtMoney(town.funds), '', town.funds < 0 ? 'bad' : '') +
    kpi(money.change, signedMoney(net), '', net < 0 ? 'bad' : 'good') +
    kpi(money.income, fmtMoney(f.income)) + kpi(money.upkeep, fmtMoney(f.upkeep)) + '</div>' + note(money.forecast) +
    '<div class="stats-cols">' + section(money.income, rows([
      [money.residentTaxes, taxText(f.residentTaxes)], [money.workerTaxes, taxText(f.workerTaxes)],
      [money.operating, fmtMoney(f.operatingIncome)],
    ])) + section(money.upkeep, rows([
      [money.buildings, fmtMoney(buildings)], [money.roads, taxText((stats.roads - stats.bridges) * ROAD_UPKEEP)],
      [money.bridges, taxText(stats.bridges * BRIDGE_UPKEEP)],
    ])) + '</div>' + note('The forecast uses the last population count.') + operatingSources(town) +
    section(money.rates, rows([
      [money.perResident, fillGuide(money.range, { low: taxText(scaleTax(TAX_PER_RESIDENT, town.taxRate)),
        high: taxText(scaleTax(topTax, town.taxRate)) })],
      [money.perWorker, fillGuide(money.rate, { value: taxText(scaleTax(TAX_PER_WORKER, town.taxRate)) })],
    ]), `${rate.label} \u00b7 ${rate.percent}%`) + section(money.history, history);
}
