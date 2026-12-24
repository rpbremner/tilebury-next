import { BT, BUILDINGS } from './catalog.ts';
import { hasStaff, networkOf, type TownFigures } from './economy.ts';
import { RIOT_BELOW } from './effects.ts';
import type { ClosingMonth } from './scheduler.ts';
import type { Building, Town } from './town.ts';
import { hash01 } from './util.js';
import type { World } from './world.js';

// Dates here count closed months since founding, not years or wall time. The visit is
// one finite run; its opening also remembers that this factory already had its turn.
export const COMPLAINT_MONTHS = 10;
export interface Visit { officeId: number; opened: number }
export interface Tenant { homeId: number; since: number; moved?: number }
export interface District {
  factoryId: number;
  homes: Tenant[];
  complaints?: Visit;
  firstLoft?: number;
}
export interface StreetState {
  riot: boolean;
  blocks: District[];
}

// Artists take over plain old buildings. They can't afford the shore or a doorman.
const LOFTS = new Set<number>([BT.HOUSE, BT.APARTMENT, BT.TOWER]);

export function newStreet(): StreetState { return { riot: false, blocks: [] }; }

// An edit can temporarily remove a site. Undo restores its ID, but a saved city has
// no undo stack. Keep old facts about a closed counter even if its office is gone.
export function saveStreet(street: StreetState, world: World): StreetState {
  const blocks: District[] = [];
  for (const block of street.blocks) {
    if (!world.buildings.has(block.factoryId)) continue;
    const homes = block.homes.filter(h => world.buildings.has(h.homeId)).map(h => ({ ...h }));
    if (!homes.length && !block.complaints && !block.firstLoft) continue;
    const copy = { ...block, homes };
    if (block.complaints) copy.complaints = { ...block.complaints };
    blocks.push(copy);
  }
  return { riot: street.riot, blocks };
}

// Two independent, stateless draws per factory lot, as in Factory Row. A rebuild,
// a reload and the order in which the player built the town cannot reroll either.
export function streetDelays(seed: number, tile: number) {
  function wait(tag: number, earliest: number, span: number): number {
    const roll = hash01(tile, tag, seed);
    return roll < 2 / 3 ? earliest + Math.floor(roll * 1.5 * span) : Infinity;
  }
  // Retire the earliest appointments instead of bunching them up on a new
  // opening day. Later dates, completed visits and the artists' draw stay put.
  const counter = wait(0x464f524d, 6, 14);
  return { complaints: counter < 10 ? Infinity : counter, lofts: wait(0x4c4f4654, 12, 19) };
}

export function working(b: Building, figures: TownFigures): boolean {
  return hasStaff(b, networkOf(figures, b)?.fill ?? 0);
}

export function occupied(b: Building): boolean {
  return b.occ > 0 && b.road && !b.fire;
}

// Attribute a sample of the pollution map to this stack, not another source
// whose influence happens to overlap it. Sim samples the home's central tile.
export function inFootprint(factory: Building, home: Building): boolean {
  const dx = home.x + (home.size >> 1) + 0.5 - (factory.x + factory.size / 2);
  const dy = home.y + (home.size >> 1) + 0.5 - (factory.y + factory.size / 2);
  return dx * dx + dy * dy <= BUILDINGS[BT.FACTORY].effects.radius ** 2;
}

// The chimney is off center. Keep the move-in order in step with FACTORY_SMOKE.
export const STACK_X = 1.62, STACK_Y = 0.32;
function distance(factory: Building, home: Building): number {
  return (home.x + home.size / 2 - factory.x - STACK_X) ** 2 + (home.y + home.size / 2 - factory.y - STACK_Y) ** 2;
}

// Structural candidates only. Staff, occupancy, fire and access are live checks,
// not cached properties of a roof. Never walk the whole city for each factory.
export function exposedHomes(town: Town, factory: Building): Building[] {
  const { sim, world } = town, n = world.n, r = BUILDINGS[BT.FACTORY].effects.radius;
  const cx = factory.x + factory.size / 2, cy = factory.y + factory.size / 2;
  const homes: Building[] = [];
  for (let y = Math.max(0, cy - r); y < Math.min(n, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x < Math.min(n, cx + r); x++) {
      const i = y * n + x;
      if (!world.bld[i] || !sim.maps!.poll[i]) continue;
      const home: Building = world.buildings.get(world.bld[i]);
      if (BUILDINGS[home.type].kind === 'res' && sim.centre(home) === i && inFootprint(factory, home)) homes.push(home);
    }
  }
  return homes.sort((a, b) => distance(factory, a) - distance(factory, b) || a.y - b.y || a.x - b.x);
}

// The population is sampled before movement. Require someone still living here.
export function riotHome(town: Town): Building | null {
  const { figures, stats } = town.sim;
  if (!(figures.pop > 0) || stats.happy === null || !(Math.round(stats.happy) < RIOT_BELOW)) return null;
  let site: Building | null = null;
  for (const b of town.world.buildings.values()) {
    if (!b.occ || BUILDINGS[b.type].kind !== 'res') continue;
    if (!site || b.happy < site.happy || (b.happy === site.happy && b.occ > site.occ)) site = b;
  }
  return site;
}

export function updateRiot(town: Town, date: Pick<Town, 'month' | 'year'>): void {
  const site = riotHome(town);
  if (!!site === town.street.riot) return;
  town.street.riot = !!site;
  if (site) town.recordNews({ kind: 'riot' }, site, date);
}

function nearestOffice(factory: Building, offices: readonly Building[], busy: Set<number>): Building | undefined {
  let best: Building | undefined, nearest = Infinity;
  for (const office of offices) {
    if (office.comp !== factory.comp || busy.has(office.id)) continue;
    const d = (factory.x - office.x) ** 2 + (factory.y - office.y) ** 2;
    if (d < nearest) { best = office; nearest = d; }
  }
  return best;
}

// Keep a completed adoption or prior visit across an Undo even if the player
// let time run while a site was demolished. A replacement never gets its ID.
function canReturn(town: Town, id: number): boolean {
  return town.undoStack.some(edit => edit.removed.some(b => b.id === id)) ||
    town.redoStack.some(edit => edit.added.some(b => b.id === id));
}

// Plan against the same closing sample as Houses and farms. No geometry, motion,
// RNG position, payment or second clock belongs to the street.
export function planStreet(town: Town, close: ClosingMonth) {
  const { world, street } = town, now = close.number;
  if (!street.blocks.length && (!close.figures.indJobs || !close.figures.cap)) return;
  const factories: Building[] = [], offices: Building[] = [];
  for (const b of close.sites) {
    if (b.type === BT.FACTORY) factories.push(b);
    if (b.type === BT.OFFICE && working(b, close.figures)) offices.push(b);
  }
  if (!factories.length && !street.blocks.length) return;

  const prior = new Map<number, District>(), busy = new Set<number>(), adopted = new Set<number>();
  const blocks: District[] = [], absent: District[] = [];
  const reports: { kind: 'complaints' | 'lofts'; site: Building }[] = [];
  let culture = 0;
  for (const block of street.blocks) {
    const missing = !world.buildings.has(block.factoryId);
    if (missing && !canReturn(town, block.factoryId)) continue;
    const visit = block.complaints;
    if (visit && now < visit.opened + COMPLAINT_MONTHS) busy.add(visit.officeId);
    if (missing) {
      if (block.firstLoft || visit) absent.push(block);
      continue;
    }
    prior.set(block.factoryId, block);
    for (const h of block.homes) if (h.moved) adopted.add(h.homeId);
  }

  for (const factory of factories) {
    const old = prior.get(factory.id);
    const homes = working(factory, close.figures) ? exposedHomes(town, factory).filter(occupied) : [];
    if (!old && !homes.length) continue;
    const block: District = { ...old, factoryId: factory.id, homes: [] };
    const previous = new Map(old?.homes.map(h => [h.homeId, h]));
    const wait = streetDelays(world.seed, world.idx(factory.x, factory.y));
    const visit = block.complaints;
    let quietUntil = Math.max(visit ? visit.opened + COMPLAINT_MONTHS + 3 : 0, block.firstLoft ? block.firstLoft + 4 : 0);
    let wantsCounter = false;
    for (const home of homes) {
      const resident = previous.get(home.id) ?? { homeId: home.id, since: now };
      block.homes.push(resident);
      previous.delete(home.id);
      if (resident.moved) {
        quietUntil = Math.max(quietUntil, resident.moved + 2);
        culture++; // One completed month in an occupied loft, never on the move-in itself.
      }
      if (home.comp === factory.comp && now - resident.since >= wait.complaints) wantsCounter = true;
    }

    // Let the two stories qualify independently, but don't bury a reveal under
    // the queue. An office can host only one line. Artists don't need one.
    if (!visit && wantsCounter && now >= quietUntil) {
      const office = nearestOffice(factory, offices, busy);
      if (office) {
        busy.add(office.id);
        block.complaints = { officeId: office.id, opened: now };
        reports.push({ kind: 'complaints', site: office });
        quietUntil = now + COMPLAINT_MONTHS + 3;
      }
    }
    if (now >= quietUntil) {
      for (let i = 0; i < homes.length; i++) {
        const home = homes[i], resident = block.homes[i];
        if (adopted.has(home.id) || !LOFTS.has(home.type) || now - resident.since < wait.lofts) continue;
        adopted.add(home.id);
        block.homes[i] = { ...resident, moved: now };
        if (!block.firstLoft) {
          block.firstLoft = now;
          reports.push({ kind: 'lofts', site: home });
        }
        break;
      }
    }
    // A gap breaks a pending wait. A finished loft can go dormant: no treatment,
    // errand or Culture until its occupants and the working stack are back.
    for (const h of previous.values()) {
      if (h.moved && (world.buildings.has(h.homeId) || canReturn(town, h.homeId))) block.homes.push(h);
    }
    if (block.homes.length || block.complaints || block.firstLoft) blocks.push(block);
  }
  for (const block of absent) {
    // Another operating stack may have claimed the same roof in the meantime.
    blocks.push({ ...block, homes: block.homes.filter(h => h.moved && !adopted.has(h.homeId)) });
  }
  return (target: Town) => {
    target.street.blocks = blocks;
    target.culture += culture;
    for (const report of reports) target.recordNews({ kind: report.kind }, report.site, close);
  };
}
