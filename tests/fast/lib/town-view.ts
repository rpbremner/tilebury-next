// The game's own building appearance and street driver over a town, drawn a frame at a time,
// for the match-day and squirrel tests.
import { SIM_STEP } from '../../../src/core/config.js';
import type { Town } from '../../../src/core/town.ts';
import { BuildingAppearance } from '../../../src/view/appearance.ts';
import { FarmDriver } from '../../../src/view/farms/farm-driver.ts';
import { FrameList } from '../../../src/view/frame.ts';
import { HouseDriver } from '../../../src/view/houses/house-sprites.ts';
import { StreetDriver } from '../../../src/view/street/driver.ts';
import type { StreetItem } from '../../../src/view/street/items.ts';

export function townView(town: Town, night = { value: 0 }) {
  const particles = { add() { return null; }, burst() {} };
  const farms = new FarmDriver({ town, particles, nightFactor: () => night.value });
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return town.clock; }, particles });
  const appearance = new BuildingAppearance({
    get world() { return town.world; }, get clock() { return town.clock; }, get sim() { return town.sim; }, town, farms, houses,
    nightFactor: () => night.value,
  });
  const street = new StreetDriver({ town, appearance, nightFactor: () => night.value });
  // One frame: the records on every diagonal, and the street items behind them.
  function frame(rot = 0) {
    const n = town.world.n, range = { a0: 0, b0: 0, a1: n - 1, b1: n - 1 }, list = new FrameList();
    appearance.update(0);
    appearance.prepare(n, rot, range);
    street.prepare(n, rot, range);
    for (let d = 0; d <= 2 * n - 2; d++) { appearance.emit(list, d); street.emit(list, d); }
    const items: StreetItem[] = [];
    street.sample({
      time: street.time, night: night.value, plume: () => {},
      add: item => items.push({ ...item }),
      addAll: (pool, count = pool.length) => items.push(...pool.slice(0, count).map(item => ({ ...item }))),
    });
    return { list, items };
  }
  // Plays on to `tick` two frames a tick, as the game does, calling `each` after every frame.
  function play(tick: number, each?: (f: ReturnType<typeof frame>) => void) {
    while (town.sim.tick < tick) {
      town.update(SIM_STEP / 2, 1);
      const f = frame();
      each?.(f);
    }
  }
  return { appearance, street, frame, play, night };
}
