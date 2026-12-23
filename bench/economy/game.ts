/* One whole Budget game: a real town, a simulated mayor and what each month's bill said. */
import { BT, BUILDINGS, TOWN_TITLES } from '../../src/core/catalog.ts';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { TownFigures } from '../../src/core/economy.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { Mayor, STYLES, type Purchase, type Reason, type StyleId } from './mayor.ts';

export const START_YEAR = 2026;

export interface GameOptions {
  readonly style: StyleId;
  readonly seed: number;
  readonly months: number;
  readonly pace: number;         // commands a month once time is running
  readonly opening: number;      // commands before it starts
  readonly slack: number;        // 0 always takes the best site
  readonly size: string;
  readonly landscape: string;
  readonly relief: string;
  readonly fires: boolean;
}

export const DEFAULTS: Omit<GameOptions, 'style' | 'seed'> = {
  months: 180, pace: 2, opening: 12, slack: 0.25, size: 'large', landscape: 'river', relief: 'rolling', fires: true,
};

export interface Month {
  readonly month: number;
  readonly pop: number;
  readonly cap: number;
  readonly jobs: number;
  readonly workers: number;
  readonly unemployment: number;
  readonly happy: number;
  readonly crime: number;
  readonly residentTaxes: number;
  readonly workerTaxes: number;
  readonly operating: number;
  readonly income: number;
  readonly upkeep: number;
  readonly roads: number;        // what roads and bridges cost of that upkeep
  readonly net: number;
  readonly funds: number;        // after the bill, before anything is built
  readonly spent: number;        // on building, since the last bill
  readonly turns: number;        // commands this mayor had to give since the last bill
  readonly waiting: Reason | null; // what the mayor is saving for, if anything
  readonly idle: boolean;        // and built nothing at all meanwhile
  readonly stuck: boolean;       // or had the money, but found nowhere to build
  readonly price: number;        // its price
  readonly unserved: number;     // share of residents without a working store
  readonly local: number;        // share of food grown here
  readonly levels: readonly [number, number, number];
  readonly title: number;        // index in TOWN_TITLES
  readonly riot: boolean;
  readonly culture: number;
}

export interface Game {
  readonly options: GameOptions;
  readonly months: readonly Month[];
  readonly bought: readonly Purchase[];
  readonly counts: Readonly<Record<string, number>>;
  readonly start: number;        // opening treasury
  readonly opened: number;       // what the opening cost
  readonly burned: number;
}

export function newTown(o: Pick<GameOptions, 'seed' | 'size' | 'landscape' | 'relief' | 'fires'>): Town {
  const town = new Town({ settings: { fires: o.fires, dayNight: true, oddEvents: true } });
  town.newCity({ name: 'Economy Lab', size: o.size, style: o.landscape, relief: o.relief, mode: 'budget', seed: o.seed, year: START_YEAR });
  return town;
}

// Four steps to a tick, so that traffic moves about as smoothly as it does on screen.
export function advance(town: Town, months = 1): void {
  const until = (Math.floor(town.sim.tick / TICKS_PER_MONTH) + months) * TICKS_PER_MONTH;
  while (town.sim.tick < until) town.update(SIM_STEP / 4, 1);
}

export function playGame(options: GameOptions): Game {
  const town = newTown(options), start = town.funds;
  const mayor = new Mayor(town, STYLES[options.style], options.seed, options.slack);
  const months: Month[] = [];
  let bill: { figures: TownFigures; net: number } | undefined, burned = 0, credit = 0, turns = options.opening;
  town.schedule.every(1, close => { bill = { figures: close.figures, net: close.net }; });
  town.on(e => { if (e.type === 'burned') burned++; });

  mayor.play(0, options.opening);
  const opened = start - town.funds;
  let before = start;
  for (let month = 1; month <= options.months; month++) {
    const { waiting, made } = mayor, built = town.funds;
    advance(town);
    const { figures: f, net } = bill!, { stats } = town.sim, levels: [number, number, number] = [0, 0, 0];
    let buildings = 0;
    for (const b of town.world.buildings.values() as Iterable<Building>) {
      if (b.house) levels[b.house.level - 1]++;
      buildings += BUILDINGS[b.type].upkeep ?? 0;
    }
    months.push({
      month, pop: f.pop, cap: f.cap, jobs: f.jobs, workers: f.workers, unemployment: f.unemp,
      happy: stats.happy ?? 0, crime: stats.crime,
      residentTaxes: f.residentTaxes, workerTaxes: f.workerTaxes, operating: f.operatingIncome, income: f.income,
      upkeep: f.upkeep, roads: f.upkeep - buildings, net, funds: town.funds, spent: before - built,
      turns, waiting: waiting?.why ?? null, idle: !!waiting && !made, stuck: turns > 0 && !waiting && !made,
      price: waiting ? BUILDINGS[waiting.type].cost : 0,
      unserved: f.retailGap && f.pop ? f.retailGap.residents / f.pop : 0, local: f.pop ? Math.min(1, f.food.local / f.pop) : 0,
      levels, title: TOWN_TITLES.findLastIndex(t => t.residents <= town.reached), riot: town.street.riot, culture: town.culture,
    });
    before = town.funds;
    credit += options.pace;
    turns = Math.floor(credit);
    credit -= turns;
    mayor.play(month, turns);
  }
  const counts: Record<string, number> = {};
  for (const b of town.world.buildings.values()) {
    const { key } = BUILDINGS[b.type];
    if (b.type !== BT.RUINS) counts[key] = (counts[key] ?? 0) + 1;
  }
  return { options, months, bought: mayor.bought, counts, start, opened, burned };
}
