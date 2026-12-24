import { BT, BUILDINGS } from '../core/catalog.ts';
import { TAX_PER_WORKER, TICKS_PER_MONTH } from '../core/config.js';
import { hasStaff, networkOf, residentTaxRate, scaleTax, staffTarget } from '../core/economy.ts';
import { INDUSTRY_INCOME } from '../core/industry.ts';
import { nextKickoff, stadiumUse, TICKET_PRICE } from '../core/matches.ts';
import { neighborhoodAt } from '../core/neighborhoods.ts';
import type { SiteOperation } from '../core/operations.ts';
import { programs, serviceLayout, type Access } from '../core/service-access.ts';
import { serviceUse, type ServiceUse } from '../core/services.ts';
import { TRAFFIC_HEAVY } from '../core/sim.js';
import type { SquirrelVisit } from '../core/squirrels.ts';
import type { Building, Mode, Town } from '../core/town.ts';
import { fmtInt, fmtMoney } from '../core/util.js';
import { isQuoted, paysCity, visitUse, type VisitUse } from '../core/visits.ts';
import { CITY_STATISTICS as copy, counted, fillGuide, NOUNS } from './guide-copy.ts';
import { OPERATION_LABELS as label, OPERATION_STATES as states, OPERATION_TEXT as text } from './operations-copy.ts';
import { date } from './statistics-markup.ts';
import { homeLimits, homeReading, mostLabel, visitAdvice, visitFacts, visitLimits } from './visit-info.ts';

export type SiteFact = [label: string, value: string];
type Lot = Pick<Building, 'type' | 'x' | 'y'> & { id?: number };

// Which programs charge, not what they charge. A zero quote from one of these
// is a useful reading; the other programs have no income line at all.
const fees: Readonly<Record<number, string>> = {
  [BT.PUBLIC_POOL]: 'Swim fees', [BT.CITY_MUSEUM]: 'Admissions',
  [BT.AMPHITHEATER]: 'Tickets', [BT.FARMERS_MARKET]: 'Stall rent',
};
const conditions: Readonly<Record<number, string>> = {
  [BT.CANNERY]: 'Farm link', [BT.CEMENT_WORKS]: 'Rising ground',
  [BT.FREIGHT_YARD]: 'Road to map edge', [BT.SHIPYARD]: 'Open water',
  [BT.TOWN_PLAZA]: 'Working shop nearby', [BT.AMPHITHEATER]: 'Working shop nearby',
  [BT.SPORTS_FIELD]: 'Homes on two sides',
};

export function countOf(count: number, total: number) {
  return fillGuide(text.served, { count: fmtInt(count), total: fmtInt(total) });
}

const monthly = (amount: number) => `${fmtMoney(amount)}/mo`;
const reach = (type: number) => `${fmtInt(programs[type].reach)} ${BUILDINGS[type].kind === 'park' ? 'walking' : 'road'} steps`;

// Catalog limits, before any particular site has been picked.
export function operationLimits(type: number, mode: Mode): SiteFact[] {
  if (isQuoted(type)) return visitLimits(type, mode);
  if (BUILDINGS[type].kind === 'res') return homeLimits(type, mode);
  if (type === BT.TOWNHALL && mode === 'budget') return [[copy.finances.rates, 'Select once staffed']];
  if (type === BT.STADIUM) {
    const facts: SiteFact[] = [['Match days', 'Needs a road and staff']];
    if (mode === 'budget') facts.push(['Tickets', `${fmtMoney(TICKET_PRICE)} per fan admitted`]);
    return facts;
  }
  const rate = INDUSTRY_INCOME[type], program = programs[type];
  if (rate && mode === 'budget') {
    const base = rate.base ? monthly(rate.base) : '';
    const linked = rate.linked ? `${monthly(rate.linked)} (${conditions[type]})` : '';
    return [[`${label.income} (full staff)`, [base, linked].filter(Boolean).join(' / ')]];
  }
  if (!program) return [];
  const places = `${fmtInt(program.places)} ${type === BT.BUS_DEPOT ? 'seats/run' : 'visits/mo'}`;
  const facts: SiteFact[] = [[label.capacity, `${places} \u00b7 ${reach(type)}`]];
  if (mode === 'budget' && fees[type]) facts.push([label.income, fees[type]]);
  return facts;
}

export function workingCrew(town: Town, b: Building) {
  return Math.min(b.occ, staffTarget(b, networkOf(town.sim.figures, b)?.fill ?? 0));
}

// Taxes count everyone still on the payroll, not just the operating crew.
export function siteTaxes(town: Town, b: Building) {
  const def = BUILDINGS[b.type];
  if (town.mode !== 'budget' || !(def.residents || def.jobs)) return;
  return scaleTax(b.occ * (def.kind === 'res' ? residentTaxRate(b) : TAX_PER_WORKER), town.taxRate);
}

interface Pay { income: number; potential?: number }

export function quotesIncome(type: number) {
  return BUILDINGS[type].kind === 'ind' || !!fees[type] || paysCity(type);
}

// Casino income is already in figures.operatingIncome, outside the operations
// map. Keep its flat staffed rate separate from the shift and attendance quotes.
export function operatingPay(town: Town, b: Building): Pay | undefined {
  if (town.mode !== 'budget') return;
  const def = BUILDINGS[b.type];
  if (def.kind === 'outcome' && def.income) {
    return { income: hasStaff(b, networkOf(town.sim.figures, b)?.fill ?? 0) ? def.income : 0 };
  }
  if (b.type === BT.STADIUM) return { income: town.sim.operations.get(b.id)!.income };
  if (quotesIncome(b.type)) return town.sim.operations.get(b.id);
}

export function payFacts(pay: Pay, most: string = label.potential): SiteFact[] {
  const now = monthly(pay.income), facts: SiteFact[] = [[label.income, now]];
  if (pay.potential !== undefined && monthly(pay.potential) !== now) facts.push([most, monthly(pay.potential)]);
  return facts;
}

export function siteName(town: Town, id: number) {
  const b: Building | undefined = town.world.buildings.get(id);
  return b ? `${BUILDINGS[b.type].name} \u00b7 ${neighborhoodAt(town.world, b.x, b.y)}` : copy.states.noData;
}

export function connections(town: Town, lot: Lot, op: SiteOperation, access?: Access): SiteFact[] {
  const { type, x, y } = lot, { partnerId, bonus } = op;
  const partner = partnerId === undefined ? '' : siteName(town, partnerId);
  const facts: SiteFact[] = [];
  if (type === BT.CLINIC) {
    const caller = partnerId === undefined ? undefined : town.world.buildings.get(partnerId);
    const steps = caller ? access?.stops.get(caller) : undefined;
    const distance = steps === undefined ? '' : ` \u00b7 ${counted(fmtInt(steps), steps, ['road step', 'road steps'])}`;
    facts.push(['Caller\u2019s home', partner ? partner + distance : copy.states.none]);
  } else if (type === BT.FARMERS_MARKET) facts.push(['Supply farm', partner || copy.states.none]);
  else if (type === BT.CANNERY) facts.push([label.partnerId, partner || text.noPartner]);
  else if (type === BT.TOWN_PLAZA || type === BT.AMPHITHEATER) facts.push([conditions[type], partner || copy.states.none]);
  else if (bonus !== undefined && conditions[type]) facts.push([conditions[type], bonus ? 'Yes' : 'No']);
  if (bonus !== undefined) {
    const qualified = lot.id === undefined || op.state === 'closed' ? 'Eligible' : text.bonus;
    facts.push([label.bonus, bonus ? qualified : 'Not now']);
  }
  if (type === BT.FIREWORKS_PLANT || type === BT.FACTORY) {
    const center = town.sim.centre({ x, y, size: BUILDINGS[type].size });
    const cover = town.sim.maps!.fire[center];
    facts.push(['Fire cover', !town.settings.fires ? copy.states.firesOff : cover >= 1 ? 'Full' : cover > 0 ? 'Partial' : copy.states.none]);
  }
  if ((type === BT.SCHOOL || type === BT.LIBRARY) && access && access.comp >= 0) {
    const { sim } = town;
    const busy = access.roads.some(i => sim.comp![i] === access.comp && sim.maps!.traffic[i] >= TRAFFIC_HEAVY);
    facts.push(['Heavy traffic at entrance', busy ? 'Yes' : 'No']);
  }
  return facts;
}

// The simulation samples bus loads at a tick. Boarding and unloading can
// happen between ticks. A proposed depot has seats but no passengers yet.
export function useFacts(town: Town, lot: Lot, use: ServiceUse, access?: Access): SiteFact[] {
  const { type, id } = lot, bus = type === BT.BUS_DEPOT;
  const facts: SiteFact[] = [];
  if (id !== undefined) {
    const riders = bus ? town.cars.buses.get(id)?.task.riders ?? 0 : 0;
    const state = bus && use.capacity ? riders ? 'busy' : 'open' : use.state;
    facts.push([text.status, states[state]]);
    if (bus) facts.push(['Riders now', fmtInt(riders)]);
    if (type === BT.CLINIC) facts.push(['Ambulances out', fmtInt(town.cars.outFrom(id))]);
  }
  if (bus) facts.push(['Seats/run', fmtInt(use.capacity)]);
  else facts.push([`${label.served} / ${label.capacity.toLowerCase()}`, `${countOf(use.served, use.capacity)}/mo`]);
  // Riders by Metro live around another station, not down the street.
  const riders = [...access?.rides ?? []].filter(b => b.occ && !b.fire && BUILDINGS[b.type].kind === 'res').reduce((n, b) => n + b.occ, 0);
  facts.push([riders ? 'Residents in reach' : `Within ${reach(type)}`,
    counted(fmtInt(use.reachable), use.reachable, NOUNS.resident) + (riders ? ` (${fmtInt(riders)} by Metro)` : '')]);
  if (use.trees !== undefined) facts.push(['Trees kept', fmtInt(use.trees)]);
  facts.push(...connections(town, lot, use, access));
  return facts;
}

export function homesInReach(access: Access): number[] {
  const ids: number[] = [];
  for (const b of access.stops.keys()) {
    if (b.occ && !b.fire && BUILDINGS[b.type].kind === 'res') ids.push(b.id);
  }
  return ids;
}

// Both events keep absolute ticks. Use the town's calendar, including
// December crossings and results from an earlier year.
function dateAt(town: Town, tick: number) {
  const month = town.month + Math.floor(tick / TICKS_PER_MONTH) - Math.floor(town.sim.tick / TICKS_PER_MONTH);
  return date({ year: town.year + Math.floor(month / 12), month: (month % 12 + 12) % 12 });
}

export function visitEffect(town: Town, visit: SquirrelVisit) {
  return `Slower traffic until ${dateAt(town, visit.ends)}`;
}

function stadiumFacts(town: Town, b: Building): SiteFact[] {
  const { stage, opens, kickoff, attendance, target, receipts, last } = stadiumUse(town, b.id)!;
  const facts: SiteFact[] = [];
  const budget = town.mode === 'budget', now = town.sim.tick;
  if (stage === 'closed') facts.push([text.status, states.closed]);
  if (stage === 'match') facts.push(['Match now', dateAt(town, kickoff)]);
  const next = now < kickoff ? kickoff : nextKickoff(now, town.world.idx(b.x, b.y));
  facts.push(['Next kickoff', dateAt(town, next)]);
  if (now < kickoff) {
    // Kickoff is the cutoff, not another month of travel.
    facts.push([stage === 'arrivals' ? 'Fan travel now' : 'Fan travel', `${dateAt(town, opens)} \u2013 ${dateAt(town, kickoff - 1)}`]);
  }
  if (now >= opens) facts.push(['Fans admitted / tickets issued', `${fmtInt(attendance)} / ${fmtInt(target)}`]);
  if (budget && stage === 'match') facts.push(['Ticket forecast', fmtMoney(receipts)]);
  if (last) {
    facts.push([`Last match \u00b7 ${dateAt(town, last.kickoff)}`, last.result === 'win' ? 'Win' : 'Loss']);
    facts.push(['Last attendance', countOf(last.attendance, last.target)]);
    if (budget) facts.push(['Last ticket receipts', fmtMoney(last.receipts)]);
  }
  return facts;
}

export function inspectorOperation(town: Town, b: Building) {
  if (BUILDINGS[b.type].kind === 'res') {
    const home = homeReading(town, b);
    return home && { ...home, forecast: false, skipHiring: false };
  }
  if (isQuoted(b.type)) {
    const op = visitUse(town, b.id);
    if (!op) return;
    const pay = operatingPay(town, b), use = op as VisitUse;
    // Empty tables and off-season months aren't a shortage of workers.
    const quiet = use.capacity !== undefined && use.served < use.capacity;
    return { facts: [...visitFacts(town, b, op), ...(pay ? payFacts(pay, mostLabel(b)) : [])], forecast: !!pay, skipHiring: b.road && quiet,
      advice: visitAdvice(b, op) };
  }
  const use = serviceUse(town, b.id), op = use ?? town.sim.operations.get(b.id);
  // A gate is a single match's quote, not monthly output at full staffing.
  const pay = b.type === BT.STADIUM ? undefined : operatingPay(town, b);
  const visit = town.squirrels?.parkId === b.id ? town.squirrels : null;
  if (!op && !pay && !visit) return;
  const facts: SiteFact[] = [];
  if (visit) facts.push(['Squirrels', visitEffect(town, visit)]);
  const crew = workingCrew(town, b);
  if (op) {
    if (use) facts.push(...useFacts(town, b, use, serviceLayout(town).sites.get(b.id)));
    else if (b.type === BT.STADIUM) facts.push(...stadiumFacts(town, b));
    else facts.push([text.status, states[op.state]], ...connections(town, b, op));
    if ((b.type === BT.SHOP || b.type === BT.MALL) && op.served) facts.push(['Stadium visitors', fmtInt(op.served)]);
    if (crew !== b.occ) facts.push(['On shift', fmtInt(crew)]);
  }
  if (pay) facts.push(...payFacts(pay));
  // A closed door or empty seats can be a shortage of visitors, jobs or
  // deliveries. Don't prescribe hiring when the service has room to spare.
  const noSupply = b.type === BT.SHIPYARD && !op?.bonus || b.type === BT.FARMERS_MARKET && !op?.partnerId;
  const spareRoom = use && (!use.reachable || use.served < use.capacity || b.type === BT.BUS_DEPOT && crew > 0);
  const skipHiring = b.road && (noSupply || !!spareRoom);
  return { facts, forecast: !!pay, skipHiring, advice: '' };
}
