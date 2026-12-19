import { BUILDINGS } from './catalog.ts';
import { staffTarget } from './economy.ts';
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

export const TRADE_INTERVAL = 2;

export function copyFarm(farm: FarmState): FarmState {
  return { ...farm, receipts: farm.receipts.map(r => ({ ...r })) };
}

// Staff can still be leaving after a street is cut. A positive headcount alone
// doesn't mean a workplace has anyone on this network to keep it running.
function operating(b: Readonly<Building>, close: ClosingMonth): boolean {
  if (!b.road || b.comp < 0 || b.fire > 0) return false;
  const def = BUILDINGS[b.type];
  if (def.kind === 'park') return true;
  return b.occ > 0 && (def.kind === 'res' || staffTarget(b, close.figures.networks[b.comp].fill) > 0);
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
  receipt?: TradeReceipt;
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
    const sheep = def.kind === 'farm' && def.focus === 'sheep';
    if ((!sheep && farm.stage === 2) || !operating(b, close)) continue;
    if (farm.stage < 2) {
      const stage = farm.stage === 0 ? 1 : 2;
      changes.push({ id, farm: { ...farm, stage, tradeIn: sheep && stage === 2 ? TRADE_INTERVAL : 0 } });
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
    changes.push({ id, receipt, farm: { ...farm, receipts: [...farm.receipts, receipt], tradeIn: TRADE_INTERVAL } });
  }
  if (!changes.length) return;

  return (town: Town) => {
    // Commit the whole batch before any listener can see a trip or take a save.
    let grew = false;
    for (const { id, farm, receipt } of changes) {
      const b: Building = town.world.buildings.get(id);
      if (b.farm!.stage !== farm.stage) grew = true;
      b.farm = farm;
      if (receipt) {
        town.sealBuilding(id);
        town.sealBuilding(receipt.partnerId);
      }
    }
    if (grew) town.world.version++;
    for (const { id, receipt } of changes) {
      if (!receipt) continue;
      town.recordNews({ kind: 'trade', receipt }, town.world.buildings.get(id), close);
      const { partnerId, tradeNumber, itemId } = receipt;
      town.emit({ type: 'flock', trip: { farmId: id, partnerId, tradeNumber, itemId } });
    }
    if (grew) town.emit({ type: 'changed' });
  };
}
