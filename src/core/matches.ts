import { BT, BUILDINGS } from './catalog.ts';
import { TICKS_PER_MONTH } from './config.js';
import { hasStaff } from './economy.ts';
import { carFree } from './homes.ts';
import type { QuoteSites } from './operations.ts';
import type { ClosingMonth } from './scheduler.ts';
import { serviceLayout, type Access } from './service-access.ts';
import type { Building, Mode, Town } from './town.ts';
import { hash01 } from './util.js';

// All dates are simulation ticks since founding. Two months to drive in,
// one to play. Stagger the six-month calendar by lot, never by build order.
export const ARRIVAL_TICKS = 2 * TICKS_PER_MONTH;
export const MATCH_INTERVAL = 6 * TICKS_PER_MONTH;
export const MAX_FANS = 32;
export const TICKET_PRICE = 20;

interface Crowd {
  kickoff: number;
  target: number;
  attendance: number;
}
export interface Fixture extends Crowd {
  // One resident per car. An unpunched ticket names the home to leave
  // from; zero means admitted. The list closes permanently at kickoff.
  tickets?: number[];
}
export interface MatchResult extends Crowd {
  result: 'win' | 'loss';
  receipts: number;
}
export interface MatchDay {
  siteId: number;
  current?: Fixture;
  last?: MatchResult;
}

export function nextKickoff(tick: number, tile: number): number {
  const phase = tile * TICKS_PER_MONTH % MATCH_INTERVAL;
  return tick - tick % MATCH_INTERVAL + phase + TICKS_PER_MONTH + ARRIVAL_TICKS +
    (tick % MATCH_INTERVAL >= phase + TICKS_PER_MONTH ? MATCH_INTERVAL : 0);
}

export function homeResult(seed: number, tile: number, kickoff: number): MatchResult['result'] {
  return hash01(tile, kickoff, seed ^ 0x474f414c) < 0.5 ? 'win' : 'loss';
}

export function gate(mode: Mode, attendance: number): number {
  return mode === 'budget' ? attendance * TICKET_PRICE : 0;
}

// The inspector can also read the current count between traffic and the
// next simulation sample. Drawing reads operations and matches directly.
export function stadiumUse(town: Town, id: number) {
  const b: Building | undefined = town.world.buildings.get(id);
  const op = town.sim.operations.get(id);
  if (b?.type !== BT.STADIUM || !op) return;
  const day = town.matches.get(id), game = day?.current;
  const kickoff = game?.kickoff ?? nextKickoff(town.sim.tick, town.world.idx(b.x, b.y));
  return {
    stage: op.state === 'closed' ? 'closed' : !game ? 'scheduled' : game.tickets ? 'arrivals' : 'match',
    opens: kickoff - ARRIVAL_TICKS, kickoff, fullTime: kickoff + TICKS_PER_MONTH,
    attendance: game?.attendance ?? 0, target: game?.target ?? 0, receipts: op.income, last: day?.last,
  } as const;
}

// A simultaneous fixture at another venue can't double the town-wide swing.
export function matchMood(town: Town): number {
  if (!town.matches.size) return 0;
  let points = 0, games = 0;
  for (const day of town.matches.values()) {
    if (!day.last) continue;
    const age = Math.floor((town.sim.tick - day.last.kickoff) / TICKS_PER_MONTH) - 1;
    if (age >= 2) continue;
    points += (day.last.result === 'win' ? 8 : -5) * (age ? 0.5 : 1);
    games++;
  }
  return games ? points / games : 0;
}

export const quoteMatches: QuoteSites = (town, fill, sites) => {
  if (!town.sim.comp) return 0;
  let total = 0;
  for (const { building: b, stops } of serviceLayout(town).stadiums) {
    const game = town.matches.get(b.id)?.current;
    const state = !hasStaff(b, fill[b.comp]) ? 'closed' : !game ? 'open' : game.tickets ? 'busy' : 'event';
    const income = game && state === 'event' ? gate(town.mode, game.attendance) : 0;
    total += income;
    sites.set(b.id, { state, income, potential: gate(town.mode, game?.target ?? 0),
      served: game?.attendance ?? 0, capacity: game?.target ?? 0 });
    if (state !== 'event' || !game?.attendance) continue;
    // Split the actual crowd between working retailers in road order.
    // This is footfall, not a second tax or a turnstile at every shop.
    const shops: Building[] = [];
    for (const [shop, steps] of stops) {
      if (steps > 8) break;
      if ((shop.type === BT.SHOP || shop.type === BT.MALL) && hasStaff(shop, fill[shop.comp])) shops.push(shop);
    }
    let left = game.attendance;
    for (let i = 0; left && i < shops.length; i++) {
      const id = shops[i].id, visitors = Math.ceil(left / (shops.length - i)), prior = sites.get(id);
      sites.set(id, { state: 'busy', served: (prior?.served ?? 0) + visitors, income: 0, potential: 0,
        partnerId: prior?.partnerId ?? b.id });
      left -= visitors;
    }
  }
  return total;
};

// Issue tickets in rounds, nearest road entrance first. Homes across a
// disconnected road or next to just the same curb don't yield phantom trips.
function book(site: Access, kickoff: number, reserved: Map<number, number>): Fixture {
  const tickets: number[] = [];
  for (let round = 0; tickets.length < MAX_FANS; round++) {
    const before = tickets.length;
    for (const [home, steps] of site.stops) {
      if (!steps || home.fire || BUILDINGS[home.type].kind !== 'res' || carFree(home.type) || home.occ <= round * 6) continue;
      const taken = reserved.get(home.id) ?? 0;
      if (taken >= home.occ) continue;
      tickets.push(home.id);
      reserved.set(home.id, taken + 1);
      if (tickets.length === MAX_FANS) break;
    }
    if (before === tickets.length) break;
  }
  return { kickoff, target: tickets.length, attendance: 0, tickets };
}

// Plan with the same operating sample and receipts that the treasury will
// settle. A cut road can interrupt the window, but Undo cannot replay a close.
export function planMatches(town: Town, close: ClosingMonth) {
  const venues = serviceLayout(town).stadiums, { world, matches } = town;
  if (!venues.length && !matches.size) return;
  const tick = close.number * TICKS_PER_MONTH;
  const next = new Map(matches), reserved = new Map<number, number>();
  const reports: { b: Building; last: MatchResult }[] = [];
  let changed = false;
  for (const [id, day] of matches) {
    if (world.buildings.has(id)) continue;
    // Keep a just-finished result through its mood, even after demolition.
    if (day.last && tick < day.last.kickoff + 3 * TICKS_PER_MONTH) next.set(id, { siteId: id, last: day.last });
    else next.delete(id);
    changed = true;
  }
  for (const site of venues) {
    const b = site.building, id = b.id, day = matches.get(id), game = day?.current;
    const op = town.sim.operations.get(id)!, tile = world.idx(b.x, b.y);
    const opening = nextKickoff(tick - 1, tile);
    if (opening - ARRIVAL_TICKS === tick && op.state === 'open') {
      next.set(id, { ...day, siteId: id, current: book(site, opening, reserved) });
    } else if (game && tick === game.kickoff && op.state === 'busy') {
      const { kickoff, target, attendance } = game;
      next.set(id, { ...day, current: { kickoff, target, attendance } });
    } else if (game && tick === game.kickoff + TICKS_PER_MONTH && op.state === 'event') {
      const last = { ...game, receipts: op.income, result: homeResult(world.seed, tile, game.kickoff) };
      next.set(id, { siteId: id, last });
      reports.push({ b, last });
    } else if (game && tick >= game.kickoff) {
      if (day.last) next.set(id, { siteId: id, last: day.last });
      else next.delete(id);
    } else continue;
    changed = true;
  }
  if (!changed) return;
  return (target: Town) => {
    target.matches = next;
    target.sim.refresh(); // Show the next bill, with no spent gate left on it.
    for (const { b, last } of reports) {
      target.sealBuilding(b.id);
      target.recordNews({ kind: 'match', ...last }, b, close);
    }
    target.emit({ type: 'changed' });
  };
}

export function saveMatches(town: Town): MatchDay[] {
  const days: MatchDay[] = [];
  for (const day of town.matches.values()) {
    if (town.world.buildings.has(day.siteId)) days.push(day);
    else if (day.last && town.sim.tick < day.last.kickoff + 3 * TICKS_PER_MONTH) days.push({ siteId: day.siteId, last: day.last });
  }
  return structuredClone(days);
}
