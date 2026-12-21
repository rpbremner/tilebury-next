import { hash01, hashInt, mulberry32 } from './util.js';

export const MIN_TRADE_WAIT = 5;
export const MAX_TRADE_WAIT = 7;

export function tradeWait(tile: number, completedTrades: number, seed: number): number {
  return MIN_TRADE_WAIT + hashInt(tile, completedTrades, seed ^ 0x57414954) % (MAX_TRADE_WAIT - MIN_TRADE_WAIT + 1);
}

export interface RandomState {
  occupancy: number;
  traffic: number;
  fire: number;
  events: number;
  trees: number;
}

// Each town owns its streams. Fixed tags, rather than draws from a master stream, keep
// existing sequences intact when a new source of randomness is added.
export class TownRng {
  private readonly seed: number;
  readonly occupancy;
  readonly traffic;
  readonly fire;
  readonly events;
  readonly trees;

  constructor(seed: number, saved?: RandomState) {
    this.seed = seed;
    function stream(name: keyof RandomState, tag: number) {
      if (saved === undefined) return mulberry32(seed ^ tag);
      const state = saved?.[name];
      if (state !== (state >>> 0)) throw new Error(`Corrupt save: invalid ${name} random state`);
      return mulberry32(state);
    }
    this.occupancy = stream('occupancy', 0x4f434355);
    this.traffic = stream('traffic', 0x43415253);
    this.fire = stream('fire', 0x46495245);
    this.events = stream('events', 0x45564e54);
    this.trees = stream('trees', 0x54524545);
  }

  toSave(): RandomState {
    return {
      occupancy: this.occupancy.state(), traffic: this.traffic.state(), fire: this.fire.state(),
      events: this.events.state(), trees: this.trees.state(),
    };
  }

  // One result for this land, even if rebuilt with another size or ID. No stream to save.
  livestock(tile: number, width: number): number {
    return hash01(tile, width, this.seed ^ 0x48455244); // HERD
  }

  // Deterministic productive-month wait per plot and completed trade count. Leaves
  // both the saved streams and sheepTrade's per-trade sequence untouched.
  sheepWait(tile: number, completedTrades: number): number {
    return tradeWait(tile, completedTrades, this.seed);
  }

  // One fresh sequence per trade, keyed by the farm's origin tile (y * width + x), not
  // its building ID. Revisiting a trade never depends on what other farms have done.
  sheepTrade(tile: number, tradeNumber: number): () => number {
    return mulberry32(hashInt(tile, tradeNumber, this.seed ^ 0x53484545));
  }
}
