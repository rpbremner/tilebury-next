import { BT, BUILDINGS, outcomeType, type BuildingType, type FarmOutcome } from './catalog.ts';
import { hasStaff } from './economy.ts';
import type { TownRng } from './rng.ts';
import type { ClosingMonth } from './scheduler.ts';
import type { Building, Town } from './town.ts';
import { offers, type Lean } from './trade-items.ts';

// The barn is this list of receipts. A tile is y * world.n + x at the plot's origin.
// Trade numbers start at 1. The date is the closing month (January = 0), not the new one.
export interface TradeReceipt {
  readonly farmTile: number;
  readonly tradeNumber: number;
  readonly month: number;
  readonly year: number;
  readonly partnerId: number;
  readonly partnerType: number;
  readonly partnerTile: number;
  readonly itemId: string;
  readonly lean: Lean;
}

export interface FarmState {
  readonly stage: 0 | 1 | 2; // new, growing, grown; flock-away is a view, not a growth stage
  readonly legacyHerd?: true; // A still-growing Livestock Farm bought before Sheep emergence.
  readonly tradeIn: number; // working months left for grown sheep farms; zero when due
  readonly receipts: readonly TradeReceipt[];
}

// One disposable cue after settlement. The renderer can look up the endpoints, choose
// a route and animate it, or skip it. Neither the trip nor a return callback is saved.
export interface FlockTrip {
  readonly farmId: number;
  readonly partnerId: number;
  readonly tradeNumber: number;
  readonly itemId: string;
}

const SHEEP_CHANCE = 0.4;
const SHEEP_BY_SIZE = { 2: BT.SHEEP_FARM_2, 3: BT.SHEEP_FARM_3, 4: BT.SHEEP_FARM_4 } as const;
const TRADE_INTERVAL = 2;
const FIRST_CHANGE = 3, LAST_CHANGE = 6;

export function copyFarm(farm: FarmState): FarmState {
  return { ...farm, receipts: farm.receipts.map(r => ({ ...r })) };
}

function operating(b: Readonly<Building>, close: ClosingMonth): boolean {
  if (!b.road || b.comp < 0 || b.fire > 0) return false;
  const def = BUILDINGS[b.type];
  if (def.kind === 'park') return true;
  return def.kind === 'res' ? b.occ > 0 : hasStaff(b, close.figures.networks[b.comp].fill);
}

function partners(close: ClosingMonth) {
  const items = offers(close.reached), byRoad = new Map<number, Readonly<Building>[]>();
  for (const b of close.sites) {
    if (!items.has(b.type) || !operating(b, close)) continue;
    const group = byRoad.get(b.comp) ?? [];
    group.push(b);
    byRoad.set(b.comp, group);
  }
  return byRoad;
}

interface FarmChange {
  id: number;
  farm: FarmState;
  reveal?: BuildingType;
  receipt?: TradeReceipt;
  outcome?: FarmOutcome;
}

const specials = { music: 'studio', money: 'casino', space: 'space_center', weird: 'lab' } as const;

function changeOfUse(barn: readonly TradeReceipt[], draw: () => number): FarmOutcome | undefined {
  if (barn.length < FIRST_CHANGE || (barn.length < LAST_CHANGE && draw() >= 1 / 3)) return;
  if (draw() < 0.8) return draw() < 0.5 ? 'wool_mill' : 'petting_farm';
  // Every special has a chance. Each matching item, including today's, adds one more entry.
  const choices = [...Object.values(specials), ...barn.map(r => specials[r.lean])];
  return choices[Math.floor(draw() * choices.length)];
}

// The scheduler supplies one closing snapshot in tile order. Pick a building, not
// an item from the whole street: a shop with more offers isn't any more likely.
export function planFarms(close: ClosingMonth, width: number, rng: TownRng) {
  const changes: FarmChange[] = [];
  let byRoad: ReturnType<typeof partners> | undefined;
  for (const b of close.sites) {
    const { farm, id } = b;
    if (!farm) continue;
    const def = BUILDINGS[b.type];
    if (def.kind !== 'farm') continue;
    const sheep = def.focus === 'sheep';
    if ((!sheep && farm.stage === 2) || !operating(b, close)) continue;
    if (farm.stage < 2) {
      const stage = farm.stage === 0 ? 1 : 2;
      // The saved type and stage already record the result. Never revisit a grown herd
      // or make an existing Sheep Farm pass a new test, even if it is still growing.
      const reveal = stage === 2 && def.focus === 'livestock' && !farm.legacyHerd && rng.livestock(b.y * width + b.x, width) < SHEEP_CHANCE
        ? SHEEP_BY_SIZE[def.size] : undefined;
      const tradeIn = stage === 2 && (sheep || reveal) ? TRADE_INTERVAL : 0;
      changes.push({ id, reveal, farm: stage === 2 ? { stage, tradeIn, receipts: farm.receipts } : { ...farm, stage, tradeIn } });
      continue;
    }
    if (farm.tradeIn > 1) {
      changes.push({ id, farm: { ...farm, tradeIn: farm.tradeIn - 1 } });
      continue;
    }
    byRoad ??= partners(close);
    const group = byRoad.get(b.comp);
    if (!group) {
      if (farm.tradeIn) changes.push({ id, farm: { ...farm, tradeIn: 0 } });
      continue;
    }
    const farmTile = b.y * width + b.x, tradeNumber = farm.receipts.length + 1;
    const draw = rng.sheepTrade(farmTile, tradeNumber);
    const partner = group[Math.floor(draw() * group.length)];
    const pool = offers(close.reached).get(partner.type)!;
    const item = pool[Math.floor(draw() * pool.length)];
    const receipt: TradeReceipt = Object.freeze({
      farmTile, tradeNumber, month: close.month, year: close.year, partnerId: partner.id,
      partnerType: partner.type, partnerTile: partner.y * width + partner.x, itemId: item.id, lean: item.lean,
    });
    const receipts = [...farm.receipts, receipt];
    changes.push({ id, receipt, farm: { ...farm, receipts, tradeIn: TRADE_INTERVAL }, outcome: changeOfUse(receipts, draw) });
  }
  if (!changes.length) return;

  return (town: Town) => {
    // Commit the whole batch before any listener can see a trip or take a save.
    let changed = false;
    for (const { id, farm, reveal, receipt, outcome } of changes) {
      const b: Building = town.world.buildings.get(id);
      if (b.farm!.stage !== farm.stage || outcome) changed = true;
      if (outcome) {
        // The same ID still owns every tile. Its staff stay, and the old bill is already paid.
        b.type = outcomeType(outcome, b.size);
        b.tradeHistory = farm.receipts;
        delete b.farm;
        b.born = town.clock;
        if (outcome === 'space_center') town.sim.hasSpaceCenter = true;
      } else {
        if (reveal) {
          b.type = reveal;
          town.sealBuilding(id);
        }
        b.farm = farm;
      }
      if (receipt) {
        town.sealBuilding(id);
        town.sealBuilding(receipt.partnerId);
      }
    }
    if (changed) {
      town.world.version++;
      town.sim.refresh(); // The old bill is paid. Show the new harvest before the first notice.
    }
    for (const { id, receipt, outcome } of changes) {
      if (!receipt) continue;
      const site: Building = town.world.buildings.get(id);
      town.recordNews({ kind: 'trade', receipt }, site, close);
      if (outcome) town.recordNews({ kind: 'transformation', buildingType: site.type }, site, close);
      if (outcome === 'studio') {
        town.emit({ type: 'studio', siteId: id, awardKey: `${town.world.seed}:${width}:${receipt.farmTile}` });
      }
    }
    if (changed) town.emit({ type: 'changed' });
    for (const { id, receipt } of changes) {
      if (!receipt) continue;
      const { partnerId, tradeNumber, itemId } = receipt;
      town.emit({ type: 'flock', trip: { farmId: id, partnerId, tradeNumber, itemId } });
    }
  };
}

export function planLaunches(close: ClosingMonth) {
  const ready = close.sites.filter(b => {
    const def = BUILDINGS[b.type];
    return def.kind === 'outcome' && def.outcome === 'space_center' && operating(b, close);
  });
  if (!ready.length) return;
  return (town: Town) => {
    for (const b of ready) town.emit({ type: 'launch', siteId: b.id });
  };
}
