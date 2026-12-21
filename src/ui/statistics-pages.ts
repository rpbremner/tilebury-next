import { BT, BUILDINGS, CATEGORIES, HOUSE_LEVELS, buildingLock, titleRequirement } from '../core/catalog.ts';
import type { CityReport } from '../core/city-history.ts';
import { BRIDGE_UPKEEP, POP_MILESTONES, ROAD_UPKEEP, TAX_PER_RESIDENT, TAX_PER_WORKER, TOOL_GROUPS } from '../core/config.js';
import { hasStaff, networkOf, residentTaxRate, staffTarget } from '../core/economy.ts';
import type { Building, Town } from '../core/town.ts';
import { fmtInt, fmtMoney } from '../core/util.js';
import { CITY_STATISTICS as copy, ENCYCLOPEDIA_STATUS as status, NOUNS, counted, fillGuide } from './guide-copy.ts';
import { LEVELS, levelName } from './house-inspector.ts';
import { taxText } from './inspector.ts';
import { date, empty, kpi, networkName, note, rows, section, share, table } from './statistics-markup.ts';

const { population: pop, jobs, finances: money, states } = copy;

const services = TOOL_GROUPS.find(g => g.id === 'services')!;
const publicArt = services.shelves.find(s => s.id === 'public_art')!;

export function populationPage(town: Town, { residents, months }: CityReport) {
  const f = town.sim.figures, { homes } = residents;
  const types = [...new Set(homes.map(h => h.type))].sort((a, b) => a - b);
  const houses = homes.filter(h => h.type === BT.HOUSE);
  const milestone = POP_MILESTONES[town.milestone], next = town.nextTitle;
  const headline = `<div class="stats-kpis">` +
    kpi(pop.residents, fmtInt(f.pop), f.cap ? share(f.pop, f.cap) : '') +
    kpi('Town title', town.title.name, next ? `Next: ${titleRequirement(next)}` : '') +
    kpi('Culture', fmtInt(town.culture), 'Occupied artist lofts') +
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
    section(`${services.name} \u203a ${publicArt.name}`, art) +
    section(pop.homes, byType, counted(fmtInt(homes.length), homes.length, NOUNS.home)) +
    (residents.residents !== f.pop ? note('The town total is from the last count. Homes show who lives there now.') : '') +
    section(pop.houseLevels, levels) + section(pop.history, history);
}

function withoutWork(labor: number, jobless: number) {
  return labor ? `${fmtInt(labor * jobless)} (${share(jobless, 1)})` : states.notApplicable;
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
    (open + f.workers !== f.jobs ? note('Open jobs count current vacancies. Workers can still be leaving a closed workplace.') : '') +
    section(jobs.byKind, rows(kinds)) + section(jobs.networks, networks.length ? table(jobs.networks,
      ['', pop.residents, jobs.seekers, jobs.jobs, jobs.workers, jobs.withoutWork], networks) : empty(states.none));
}

function signedMoney(n: number) { return `${n >= 0 ? '+' : ''}${fmtMoney(n)}`; }

export function financesPage(town: Town, { months }: CityReport) {
  if (town.mode === 'sandbox') return `<div class="stats-kpis">${kpi(money.funds, '\u221e')}</div>` + note(money.sandbox);
  const { figures: f, stats } = town.sim;
  const net = f.income - f.upkeep;
  let residentTaxes = 0, operating = 0, buildings = 0;
  for (const b of town.world.buildings.values() as Iterable<Building>) {
    const def = BUILDINGS[b.type];
    if (def.kind === 'res') residentTaxes += b.occ * residentTaxRate(b);
    if (def.kind === 'outcome' && def.income && hasStaff(b, networkOf(f, b)?.fill ?? 0)) operating += def.income;
    buildings += def.upkeep ?? 0;
  }
  const history = months.length ? table(money.history, ['Month', money.income, money.upkeep, money.change, money.funds],
    months.slice().reverse().map(m => [date(m), fmtMoney(m.income!), fmtMoney(m.upkeep!), signedMoney(m.net!), fmtMoney(m.funds!)]))
    : empty(states.noHistory);
  return '<div class="stats-kpis">' + kpi(money.funds, fmtMoney(town.funds), '', town.funds < 0 ? 'bad' : '') +
    kpi(money.change, signedMoney(net), '', net < 0 ? 'bad' : 'good') +
    kpi(money.income, fmtMoney(f.income)) + kpi(money.upkeep, fmtMoney(f.upkeep)) + '</div>' + note(money.forecast) +
    '<div class="stats-cols">' + section(money.income, rows([
      [money.residentTaxes, taxText(residentTaxes)], [money.workerTaxes, taxText(f.workers * TAX_PER_WORKER)],
      [money.operating, fmtMoney(operating)],
    ])) + section(money.upkeep, rows([
      [money.buildings, fmtMoney(buildings)], [money.roads, taxText((stats.roads - stats.bridges) * ROAD_UPKEEP)],
      [money.bridges, taxText(stats.bridges * BRIDGE_UPKEEP)],
    ])) + '</div>' + note('The breakdown uses current residents and workers, before rounding. The forecast uses the last population count.') +
    section(money.rates, rows([
      [money.perResident, fillGuide(money.range, { low: taxText(TAX_PER_RESIDENT), high: taxText(HOUSE_LEVELS[3].taxPerResident) })],
      [money.perWorker, fillGuide(money.rate, { value: taxText(TAX_PER_WORKER) })],
    ])) + section(money.history, history);
}
