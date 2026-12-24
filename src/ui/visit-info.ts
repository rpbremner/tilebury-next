/* What the newer places tell the player: a line or two for the menu card, the readings for a lot
   that isn't built yet and the rows in the inspector. The rules are in src/core/visits.ts and
   homes.ts. This only puts them into words. */
import { BT, BUILDINGS, HOUSE_LEVELS } from '../core/catalog.ts';
import { BEE_HARVEST, seekersShare } from '../core/economy.ts';
import { homeNeeds, PICKY, previewHappiness, previewNeeds, type HomeNeed, type Need } from '../core/homes.ts';
import type { SiteOperation } from '../core/operations.ts';
import { programs } from '../core/service-access.ts';
import type { Building, Mode, Town } from '../core/town.ts';
import { fmtInt, fmtMoney } from '../core/util.js';
import { adBreaks, BEE_RANGE, PAY, WISHES, type VisitUse, type Wish } from '../core/visits.ts';
import { CITY_STATISTICS as copy } from './guide-copy.ts';
import { taxText } from './inspector.ts';
import { OPERATION_LABELS as label, OPERATION_STATES as states, OPERATION_TEXT as text } from './operations-copy.ts';
import type { SiteFact } from './operation-info.ts';

const yes = (ok: boolean) => ok ? 'Yes' : 'No';
const percent = (share: number) => `${Math.round(share * 100)}%`;
const monthly = (amount: number) => `${fmtMoney(amount)}/mo`;
const list = new Intl.ListFormat('en-US', { type: 'disjunction' });

// Who it serves, who's in reach, and how each one pays.
interface Words { served: string; reach: string; pay?: string; when?: string }
const residents = 'Residents in reach';
const WORDS: Readonly<Record<number, Words>> = {
  [BT.GAS_STATION]: { served: 'Cars served', reach: 'Cars passing', pay: 'a car' },
  [BT.DINER]: { served: 'Lunches served', reach: 'People at work in reach', pay: 'a lunch' },
  [BT.SUPERMARKET]: { served: 'Shoppers', reach: residents, pay: 'a shopper, or twice that with local food' },
  [BT.MOVIE_THEATER]: { served: 'Tickets sold', reach: residents, pay: 'a ticket' },
  [BT.NIGHTCLUB]: { served: 'Guests', reach: residents, pay: 'a guest' },
  [BT.CORN_MAZE]: { served: 'Tickets sold', reach: residents, pay: 'a ticket', when: 'in September and October' },
  [BT.HOSPITAL]: { served: 'Patients', reach: residents },
  [BT.BOARDWALK]: { served: 'Visitors', reach: residents, pay: 'a visitor', when: 'at the height of summer' },
  [BT.OBSERVATORY]: { served: 'Stargazers', reach: residents },
  [BT.OPERA_HOUSE]: { served: 'Tickets sold', reach: residents, pay: 'a ticket' },
  [BT.UNIVERSITY]: { served: 'Workers trained', reach: 'Skilled workers in reach', pay: 'a worker' },
  [BT.COACH_STATION]: { served: 'Riding to other towns', reach: 'Job seekers with no work here' },
  [BT.METRO_STATION]: { served: 'Riders', reach: 'People in reach' },
  [BT.BROADCAST_CENTER]: { served: 'Ads sold', reach: 'Residents reached', pay: `an ad, for every ${fmtInt(adBreaks.audience)} residents reached` },
};
const RATE: Readonly<Record<number, number>> = {
  [BT.GAS_STATION]: PAY.gas_station, [BT.DINER]: PAY.diner, [BT.SUPERMARKET]: PAY.supermarket, [BT.MOVIE_THEATER]: PAY.movie_theater,
  [BT.NIGHTCLUB]: PAY.nightclub, [BT.CORN_MAZE]: PAY.corn_maze, [BT.BOARDWALK]: PAY.boardwalk, [BT.OPERA_HOUSE]: PAY.opera_house,
  [BT.UNIVERSITY]: PAY.university, [BT.BROADCAST_CENTER]: PAY.broadcast_center,
};
// A farm's status is the time of year on its own land.
const FARM_STATES: Readonly<Record<number, Partial<Record<SiteOperation['state'], string>>>> = {
  [BT.ORCHARD]: { event: 'In bloom', busy: 'Harvest time', open: 'Growing' },
  [BT.APIARY]: { event: 'Swarming', busy: 'Making honey', open: 'Working', closed: 'Resting' },
  [BT.FISH_FARM]: { busy: 'Netting fish', open: 'Growing' },
  [BT.VINEYARD]: { event: 'Growing', busy: 'Harvest time', open: 'Growing', closed: 'Resting' },
  [BT.CORN_MAZE]: { event: 'Maze open', busy: 'Maze open', open: 'Growing', closed: 'Between crops' },
  [BT.GREENHOUSE]: { event: 'Growing', busy: 'Growing', open: 'Growing' },
};

export const WISH_NAMES: Readonly<Record<Wish, string>> = Object.fromEntries((Object.keys(WISHES) as Wish[])
  .map(w => [w, list.format(WISHES[w].map(type => BUILDINGS[type].name))])) as Record<Wish, string>;

const steps = (type: number) => `${fmtInt(programs[type].reach)} road steps`;
const perMonth = (type: number) => type === BT.COACH_STATION ? '' : '/mo'; // The same people ride every day.
const plural = (name: string) => name.endsWith('y') ? `${name.slice(0, -1)}ies` : `${name}s`;

// The most each place can do, before any lot is picked.
export function visitLimits(type: number, mode: Mode): SiteFact[] {
  const facts: SiteFact[] = [], budget = mode === 'budget';
  const earns = (line: string) => { if (budget) facts.push([label.income, line]); };
  const words = WORDS[type];
  if (words) {
    const most = type === BT.BROADCAST_CENTER ? adBreaks.most : programs[type].places;
    // A signal has a range of its own, a Gas Station has only its street, and coaches stop everywhere.
    const where = type === BT.BROADCAST_CENTER || type === BT.GAS_STATION ? ''
      : ` \u00b7 ${type === BT.COACH_STATION ? 'anywhere on its roads' : steps(type)}`;
    facts.push([words.served, `Up to ${fmtInt(most)}${perMonth(type)}${where}`]);
    const pay = RATE[type], double = type === BT.SUPERMARKET ? 2 : 1;
    if (pay) earns(`${taxText(pay)} ${words.pay}. Up to ${monthly(pay * most * double)}${words.when ? ` ${words.when}` : ''}`);
    return facts;
  }
  switch (type) {
    case BT.HOTEL:
      facts.push(['Attractions', `Up to ${fmtInt(programs[type].places)} different ones \u00b7 ${steps(type)}`]);
      earns(`${monthly(PAY.hotel)} for each. Up to ${monthly(PAY.hotel * programs[type].places)}`);
      break;
    case BT.HEADQUARTERS:
      facts.push(['Its demands', `${Object.values(WISH_NAMES).join(' \u00b7 ')}. All within ${steps(type)}`]);
      earns(`${monthly(PAY.headquarters)} for each demand met. Up to ${monthly(PAY.headquarters * programs[type].places)}`);
      break;
    case BT.ORCHARD: earns(`${monthly(PAY.orchard)} once grown`); break;
    case BT.FISH_FARM: earns(`${monthly(PAY.fish_farm)} once grown`); break;
    case BT.GREENHOUSE: earns(`${monthly(PAY.greenhouse)} once grown`); break;
    case BT.VINEYARD: earns(`${monthly(PAY.vineyard)} once grown, or ${monthly(PAY.hillside)} on a hillside`); break;
    case BT.APIARY:
      facts.push(['Fields with bees', `${percent(BEE_HARVEST - 1)} bigger harvest \u00b7 ${fmtInt(BEE_RANGE)} tiles`]);
      earns(`${monthly(PAY.apiary)} for each field its bees visit`);
      break;
  }
  return facts;
}

export function homeLimits(type: number, mode: Mode): SiteFact[] {
  const def = BUILDINGS[type];
  if (def.kind !== 'res') return [];
  const facts: SiteFact[] = [];
  if (mode === 'budget' && type >= BT.STOREFRONT) facts.push(['Taxes', `${taxText(def.tax ?? HOUSE_LEVELS[1].taxPerResident)}/mo per resident`]);
  if (!seekersShare(type)) facts.push(['Job seekers', 'None']);
  if (type === BT.PENTHOUSE) facts.push(['Happiness needed', `${fmtInt(PICKY.from)}% to move in, ${fmtInt(PICKY.full)}% to fill up`]);
  return facts;
}

function status(town: Town, b: Pick<Building, 'type' | 'id'>, op: SiteOperation): string {
  const farm = FARM_STATES[b.type], site: Building | undefined = town.world.buildings.get(b.id);
  if (!farm || !site?.occ || !site.road || site.fire) return states[op.state];
  if (!site.farm?.stage) return 'New plot';
  // Tickets are on sale, but nobody lives near enough to buy one.
  if (b.type === BT.CORN_MAZE && op.bonus && op.state === 'closed') return states.closed;
  return farm[op.state] ?? states[op.state];
}

type Lot = Pick<Building, 'type' | 'x' | 'y'> & { id?: number };

export function visitFacts(town: Town, lot: Lot, op: VisitUse | SiteOperation): SiteFact[] {
  const { type, id } = lot, use = op as VisitUse, facts: SiteFact[] = [], words = WORDS[type];
  if (id !== undefined) facts.push([text.status, status(town, { type, id }, op)]);
  if (words) {
    // A share of one customer still leaves a till with something in it.
    const served = use.served && Math.max(1, use.served);
    facts.push([words.served, `${fmtInt(served)} of ${fmtInt(use.capacity)}${perMonth(type)}`],
      [words.reach, fmtInt(use.reachable) + (use.byMetro ? ` (${fmtInt(use.byMetro)} by Metro)` : '')]);
  }
  if (use.rivals) facts.push(['Sharing with', `${fmtInt(use.rivals)} other ${use.rivals === 1 ? BUILDINGS[type].name : plural(BUILDINGS[type].name)}`]);
  switch (type) {
    case BT.SUPERMARKET: facts.push(['Food grown here', percent(use.level ?? 0)]); break;
    case BT.OBSERVATORY: facts.push(['Darkness of the sky', percent(use.level ?? 0)]); break;
    case BT.BOARDWALK: facts.push(['Clean air', percent(use.level ?? 0)]); break;
    case BT.BROADCAST_CENTER: facts.push(['Signal carries', `${fmtInt(use.range ?? 0)} tiles`]); break;
    case BT.HOTEL:
      facts.push(['Attractions in reach', use.sights?.length
        ? `${fmtInt(use.sights.length)}: ${use.sights.map(t => BUILDINGS[t].name.replace(/^(Medium|Small|Large) /, '')).join(', ')}` : copy.states.none]);
      break;
    case BT.HEADQUARTERS: {
      const met = use.wishes ?? [], missing = (Object.keys(WISHES) as Wish[]).filter(w => !met.includes(w));
      facts.push(['Demands met', `${fmtInt(met.length)} of ${fmtInt(met.length + missing.length)}`]);
      if (missing.length) facts.push(['Still wants', missing.map(w => WISH_NAMES[w]).join(' \u00b7 ')]);
      break;
    }
    case BT.CORN_MAZE: facts.push(['Maze season', 'September and October']); break;
    case BT.COACH_STATION: facts.push(['Road to map edge', yes(!!use.bonus)]); break;
    case BT.METRO_STATION: facts.push(['Another working station on these roads', yes(use.partnerId !== undefined)]); break;
    case BT.VINEYARD: facts.push(['Rising ground', yes(!!op.bonus)]); break;
    case BT.APIARY: facts.push(id === undefined ? ['Fields in reach', fmtInt(use.reachable)]
      : ['Fields its bees visit', `${fmtInt(use.served)} of ${fmtInt(use.reachable)} in reach`]); break;
  }
  return facts;
}

const NEEDS: Readonly<Record<Need, readonly [fact: string, missing: string]>> = {
  school: [`${BUILDINGS[BT.SCHOOL].name} in reach`, `an ${BUILDINGS[BT.SCHOOL].name}`],
  library: [`${BUILDINGS[BT.LIBRARY].name} in reach`, `a ${BUILDINGS[BT.LIBRARY].name}`],
  doctor: ['Doctor in reach', `a ${BUILDINGS[BT.CLINIC].name} or ${BUILDINGS[BT.HOSPITAL].name}`],
  ride: ['Ride in reach', `a ${BUILDINGS[BT.BUS_DEPOT].name}, ${BUILDINGS[BT.METRO_STATION].name} or ${BUILDINGS[BT.COACH_STATION].name}`],
};
const needFacts = (needs: readonly HomeNeed[]): SiteFact[] => needs.map(n => [NEEDS[n.need][0], yes(n.met)]);

// What a home is waiting for, and one line on what to do about it. Without a road, that comes first.
export function homeReading(town: Town, b: Building): { facts: SiteFact[]; advice: string } | undefined {
  const settled = b.road && !b.fire;
  if (b.type === BT.PENTHOUSE) {
    const advice = b.happy < PICKY.from ? `Nobody moves in below ${fmtInt(PICKY.from)}% happiness.`
      : Math.round(b.happy) < PICKY.full ? `Some floors stay empty below ${fmtInt(PICKY.full)}% happiness.` : '';
    return { facts: [['Fills up at', `${fmtInt(PICKY.full)}% happiness`]], advice: settled ? advice : '' };
  }
  const needs = homeNeeds(town, b);
  if (!needs.length) return;
  const missing = needs.filter(n => !n.met).map(n => NEEDS[n.need][1]);
  return { facts: needFacts(needs), advice: settled && missing.length ? `Some rooms stay empty until ${missing.join(' and ')} can reach it.` : '' };
}

export function homePreview(town: Town, type: number, x: number, y: number): SiteFact[] {
  const facts = needFacts(previewNeeds(town, type, x, y)), road = town.world.hasRoadAccess({ x, y, size: BUILDINGS[type].size });
  facts.push(['Happiness here', `About ${fmtInt(previewHappiness(town, type, x, y))}%${road ? '' : ' (no road yet)'}`]);
  if (type === BT.PENTHOUSE) facts.push(['Fills up at', `${fmtInt(PICKY.full)}% happiness`]);
  return facts;
}

// What the most a place could make depends on, when it isn't only a full staff.
export function mostLabel({ type, farm }: Pick<Building, 'type' | 'farm'>): string | undefined {
  if (type === BT.APIARY) return 'Once every field is growing';
  return BUILDINGS[type].kind === 'farm' && farm?.stage !== 2 ? 'Once grown, with a full staff' : undefined;
}

// What's stopping a place with workers from doing business, when it isn't them.
export function visitAdvice(b: Building, op: VisitUse | SiteOperation): string {
  if (!b.occ || !b.road || b.fire) return '';
  const use = op as VisitUse;
  switch (b.type) {
    case BT.COACH_STATION: return use.bonus ? '' : 'Its coaches need a road to the edge of the map.';
    case BT.METRO_STATION: return use.partnerId === undefined ? 'It needs another working Metro Station on these roads to run trains to.' : '';
    case BT.OBSERVATORY: return use.level ? '' : 'It\u2019s too bright here to see a single star.';
    case BT.HOTEL: return use.sights?.length ? '' : 'There\u2019s nothing within reach for guests to see.';
    case BT.BOARDWALK: return use.level ? '' : 'Smoke is keeping everyone away.';
    case BT.VINEYARD: return b.farm?.stage && !op.potential ? 'Smoke is spoiling the grapes.' : '';
    case BT.APIARY: return use.served || !b.farm?.stage ? '' : use.reachable ? 'Nothing is growing yet in the fields its bees can reach.'
      : use.rivals ? 'Every field its bees can reach already has bees from another Bee Yard.'
      : 'There are no crops, orchards, vineyards or corn within reach of the bees.';
  }
  return '';
}
