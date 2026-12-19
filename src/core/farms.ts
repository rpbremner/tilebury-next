import type { Lean } from './trade-items.ts';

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
