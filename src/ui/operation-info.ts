import { BT, BUILDINGS } from '../core/catalog.ts';
import { TAX_PER_WORKER } from '../core/config.js';
import { hasStaff, networkOf, residentTaxRate, scaleTax, staffTarget } from '../core/economy.ts';
import { INDUSTRY_INCOME } from '../core/industry.ts';
import { neighborhoodAt } from '../core/neighborhoods.ts';
import type { SiteOperation } from '../core/operations.ts';
import { programs, serviceLayout, type Access } from '../core/service-access.ts';
import { serviceUse, type ServiceUse } from '../core/services.ts';
import { TRAFFIC_HEAVY } from '../core/sim.js';
import type { Building, Mode, Town } from '../core/town.ts';
import { fmtInt, fmtMoney } from '../core/util.js';
import { CITY_STATISTICS as copy, counted, fillGuide, NOUNS } from './guide-copy.ts';
import { OPERATION_LABELS as label, OPERATION_STATES as states, OPERATION_TEXT as text } from './operations-copy.ts';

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
  return BUILDINGS[type].kind === 'ind' || !!fees[type];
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

export function payFacts(pay: Pay): SiteFact[] {
  const facts: SiteFact[] = [[label.income, monthly(pay.income)]];
  if (pay.potential !== undefined && pay.potential !== pay.income) facts.push([label.potential, monthly(pay.potential)]);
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
  facts.push([`Within ${reach(type)}`, counted(fmtInt(use.reachable), use.reachable, NOUNS.resident)]);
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

export function inspectorOperation(town: Town, b: Building) {
  const use = serviceUse(town, b.id), op = use ?? town.sim.operations.get(b.id);
  const pay = operatingPay(town, b);
  if (!op && !pay) return;
  const facts: SiteFact[] = [];
  const crew = workingCrew(town, b);
  if (op) {
    if (use) facts.push(...useFacts(town, b, use, serviceLayout(town).sites.get(b.id)));
    else facts.push([text.status, states[op.state]], ...connections(town, b, op));
    if (crew !== b.occ) facts.push(['On shift', fmtInt(crew)]);
  }
  if (pay) facts.push(...payFacts(pay));
  // A closed door or empty seats can be a shortage of visitors, jobs or
  // deliveries. Don't prescribe hiring when the service has room to spare.
  const noSupply = b.type === BT.SHIPYARD && !op?.bonus || b.type === BT.FARMERS_MARKET && !op?.partnerId;
  const spareRoom = use && (!use.reachable || use.served < use.capacity || b.type === BT.BUS_DEPOT && crew > 0);
  const skipHiring = b.road && (noSupply || !!spareRoom);
  return { facts, forecast: !!pay, skipHiring };
}
