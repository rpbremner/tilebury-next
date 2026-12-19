import { POP_MILESTONES } from './config.js';
import type { TownFigures } from './economy.ts';
import type { Building, Mode, Town } from './town.ts';

// number counts from 1 since founding; month and year name the month being closed.
export interface ClosingMonth {
  readonly number: number;
  readonly month: number;
  readonly year: number;
  readonly figures: TownFigures;
  readonly reached: number;
  readonly funds: number;
  readonly mode: Mode;
  readonly net: number;
  readonly sites: readonly Readonly<Building>[];
}

type Apply = (town: Town) => void;
type Plan = (close: ClosingMonth) => Apply | void;

// Register rules once per Town. Their phase comes from the saved tick, not a running timer.
// All due rules read the same closing town before any of their results take effect.
export class Scheduler {
  private readonly rules: { months: number; plan: Plan }[] = [];

  every(months: number, plan: Plan): void {
    if (!Number.isSafeInteger(months) || months < 1) throw new RangeError('Expected a positive number of months');
    this.rules.push({ months, plan });
  }

  plan(town: Town, number: number, net: number): Apply[] {
    let sites: ClosingMonth['sites'] | undefined;
    const close: ClosingMonth = {
      number, net, month: town.month, year: town.year, mode: town.mode, funds: town.funds,
      figures: town.sim.figures, reached: POP_MILESTONES[town.milestone - 1] ?? 0,
      // Site rules (trades, town reactions) decide in tile order, not construction order.
      // A town-wide rule like the treasury warning needs no map scan.
      get sites() {
        return sites ??= Array.from(town.world.buildings.values(), (b: Building) => ({ ...b }))
          .sort((a, b) => a.y - b.y || a.x - b.x);
      },
    };
    const actions: Apply[] = [];
    for (const rule of this.rules) {
      if (number % rule.months) continue;
      const apply = rule.plan(close);
      if (apply) actions.push(apply);
    }
    return actions;
  }
}
