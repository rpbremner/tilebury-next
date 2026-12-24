import { BT, BUILDINGS, outcomeType, type BuildingType, type FarmOutcome } from './catalog.ts';
import { hasStaff, type TownFigures } from './economy.ts';
import { MAX_TRADE_WAIT, MIN_TRADE_WAIT, tradeWait, type TownRng } from './rng.ts';
import type { ClosingMonth } from './scheduler.ts';
import type { Building, Town } from './town.ts';
import { offers, type Lean } from './trade-items.ts';

export { MIN_TRADE_WAIT, MAX_TRADE_WAIT, tradeWait };
export const GROWTH_MONTHS = 4;
export const MATURE_MONTHS = 8;
export const FIRST_CHANGE = 3, LAST_CHANGE = 6;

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
  readonly grownMonths: number; // completed working months toward maturity, 0..MATURE_MONTHS
  readonly legacyHerd?: true; // A still-growing Livestock Farm bought before Sheep emergence.
  readonly tradeIn: number; // working months left for grown sheep farms; zero when due
  readonly receipts: readonly TradeReceipt[];
}

export const NEW_FARM: FarmState = Object.freeze({
  stage: 0, grownMonths: 0, tradeIn: 0, receipts: Object.freeze([]),
});

export interface FarmGrowth {
  readonly stage: 0 | 1 | 2;
  readonly grownMonths: number;
  readonly growthMonths: typeof GROWTH_MONTHS;
  readonly matureMonths: typeof MATURE_MONTHS;
  readonly monthsToNextStage: number;
  readonly monthsToMature: number;
}

export interface FarmTradeStatus {
  readonly working: boolean;
  readonly tradeIn: number;
  readonly due: boolean;
  readonly hasPartner: boolean;
  readonly completedTrades: number;
  readonly minWait: typeof MIN_TRADE_WAIT;
  readonly maxWait: typeof MAX_TRADE_WAIT;
}

export interface FarmProgress extends FarmGrowth {
  readonly working: boolean;
  readonly trade: FarmTradeStatus | null;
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
const CHANGE_CHANCES = [1 / 6, 1 / 4, 1 / 3, 1] as const;
const ORDINARY_CHANCE = 0.86;
const SPECIALS = [
  ['music', 'studio', 4],
  ['money', 'casino', 2],
  ['space', 'space_center', 1],
  ['weird', 'lab', 2],
] as const satisfies readonly (readonly [Lean, FarmOutcome, number])[];

export function stageForGrowth(grownMonths: number): 0 | 1 | 2 {
  return grownMonths >= MATURE_MONTHS ? 2 : grownMonths >= GROWTH_MONTHS ? 1 : 0;
}

export function copyFarm(farm: FarmState): FarmState {
  return {
    stage: farm.stage,
    grownMonths: farm.grownMonths,
    ...(farm.legacyHerd ? { legacyHerd: true } : {}),
    tradeIn: farm.tradeIn,
    receipts: farm.receipts.map(r => ({ ...r })),
  };
}

export function farmGrowth(farm: Pick<FarmState, 'stage' | 'grownMonths'>): FarmGrowth {
  const monthsToMature = Math.max(0, MATURE_MONTHS - farm.grownMonths);
  const monthsToNextStage = farm.stage === 0 ? Math.max(0, GROWTH_MONTHS - farm.grownMonths)
    : farm.stage === 1 ? monthsToMature : 0;
  return {
    stage: farm.stage,
    grownMonths: farm.grownMonths,
    growthMonths: GROWTH_MONTHS,
    matureMonths: MATURE_MONTHS,
    monthsToNextStage,
    monthsToMature,
  };
}

function operatingIn(b: Readonly<Building>, figures: Pick<TownFigures, 'networks'>): boolean {
  if (!b.road || b.comp < 0 || b.fire > 0) return false;
  const def = BUILDINGS[b.type];
  if (def.kind === 'park') return true;
  return def.kind === 'res' ? b.occ > 0 : hasStaff(b, figures.networks[b.comp]?.fill ?? 0);
}

function operating(b: Readonly<Building>, close: ClosingMonth): boolean {
  return operatingIn(b, close.figures);
}

export function farmTradeStatus(
  town: Pick<Town, 'sim' | 'world' | 'reached'>,
  b: Readonly<Building>,
): FarmTradeStatus | null {
  const def = BUILDINGS[b.type];
  if (!b.farm || b.farm.stage < 2 || def?.kind !== 'farm' || def.focus !== 'sheep') return null;
  const figures = town.sim.figures;
  const working = operatingIn(b, figures);
  const items = offers(town.reached);
  let hasPartner = false;
  if (b.comp >= 0) {
    for (const site of town.world.buildings.values() as Iterable<Building>) {
      if (site.comp === b.comp && items.has(site.type) && operatingIn(site, figures)) {
        hasPartner = true;
        break;
      }
    }
  }
  return {
    working,
    tradeIn: b.farm.tradeIn,
    due: b.farm.tradeIn <= 1,
    hasPartner,
    completedTrades: b.farm.receipts.length,
    minWait: MIN_TRADE_WAIT,
    maxWait: MAX_TRADE_WAIT,
  };
}

export function farmProgress(
  town: Pick<Town, 'sim' | 'world' | 'reached'>,
  b: Readonly<Building>,
): FarmProgress | null {
  const def = BUILDINGS[b.type];
  if (!b.farm || def?.kind !== 'farm') return null;
  return {
    ...farmGrowth(b.farm),
    working: operatingIn(b, town.sim.figures),
    trade: farmTradeStatus(town, b),
  };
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

function changeOfUse(barn: readonly TradeReceipt[], draw: () => number): FarmOutcome | undefined {
  if (barn.length < FIRST_CHANGE) return;
  const chance = CHANGE_CHANCES[Math.min(barn.length, LAST_CHANGE) - FIRST_CHANGE];
  if (chance < 1 && draw() >= chance) return;
  if (draw() < ORDINARY_CHANCE) return draw() < 0.5 ? 'wool_mill' : 'petting_farm';
  // Every special stays reachable; matching finds raise its share while Space stays rarest.
  let total = 0;
  const weights = SPECIALS.map(([lean, outcome, weight]) => {
    let count = 1;
    for (const r of barn) if (r.lean === lean) count++;
    total += count * weight;
    return [outcome, total] as const;
  });
  const pick = draw() * total;
  return weights.find(([, end]) => pick < end)?.[0] ?? weights.at(-1)![0];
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
    const farmTile = b.y * width + b.x;
    if (farm.stage < 2) {
      const grownMonths = farm.grownMonths + 1;
      const stage = stageForGrowth(grownMonths);
      // The saved type and stage already record the result. Never revisit a grown herd
      // or make an existing Sheep Farm pass a new test, even if it is still growing.
      const reveal = stage === 2 && def.focus === 'livestock' && !farm.legacyHerd && rng.livestock(farmTile, width) < SHEEP_CHANCE
        ? SHEEP_BY_SIZE[def.size as keyof typeof SHEEP_BY_SIZE] : undefined;
      const tradeIn = stage === 2 && (sheep || reveal) ? rng.sheepWait(farmTile, 0) : 0;
      changes.push({
        id,
        reveal,
        farm: {
          stage,
          grownMonths,
          ...(stage < 2 && farm.legacyHerd ? { legacyHerd: true } : {}),
          tradeIn,
          receipts: farm.receipts,
        },
      });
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
    const tradeNumber = farm.receipts.length + 1;
    const draw = rng.sheepTrade(farmTile, tradeNumber);
    const partner = group[Math.floor(draw() * group.length)];
    const pool = offers(close.reached).get(partner.type)!;
    const item = pool[Math.floor(draw() * pool.length)];
    const receipt: TradeReceipt = Object.freeze({
      farmTile, tradeNumber, month: close.month, year: close.year, partnerId: partner.id,
      partnerType: partner.type, partnerTile: partner.y * width + partner.x, itemId: item.id, lean: item.lean,
    });
    const receipts = [...farm.receipts, receipt];
    changes.push({
      id,
      receipt,
      farm: { ...farm, receipts, tradeIn: rng.sheepWait(farmTile, receipts.length) },
      outcome: changeOfUse(receipts, draw),
    });
  }
  if (!changes.length) return;

  return (town: Town) => {
    // Commit the whole batch before any listener can see a trip or take a save.
    let changed = false, redraw = false;
    for (const { id, farm, reveal, receipt, outcome } of changes) {
      const b: Building = town.world.buildings.get(id);
      if (b.farm!.stage !== farm.stage || outcome) changed = true;
      if (outcome) {
        redraw = true; // A casino lights up the sky.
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
      // The old bill is paid. Show the new harvest before the first notice.
      if (redraw) town.sim.recompute();
      else town.sim.refresh();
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
