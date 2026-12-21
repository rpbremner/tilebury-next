// Shared by the fast tests: a ledger of the town's money kept from its events, the rules
// that must hold after every step, and small towns built with the town's own tools.
import assert from 'node:assert/strict';
import { Town, type Building, type Mode, type TownEvent } from '../../../src/core/town.ts';
import { BUILDINGS, MAX_HEIGHT, SIM_STEP, TERRAIN, TICKS_PER_MONTH } from '../../../src/core/config.js';
import { residentCapacity } from '../../../src/core/economy.ts';
import { apartment, city, farm, road, shop } from '../fixtures/sheep-trade.ts';

export interface MonthClosed {
  month: number;
  year: number;
  net: number;
  tick: number;   // simulation tick it closed on
}

// The town's money as its events account for it. In Budget mode the funds are always the
// starting funds, less the price of every action, plus the net of every month closed, plus what
// undo and redo put back. A month charged twice, or money that changes without an event, breaks
// the balance.
export class Ledger {
  readonly town: Town;
  expected: number;
  readonly months: MonthClosed[] = [];
  readonly events: TownEvent[] = [];
  readonly stop: () => void;

  constructor(town: Town) {
    this.town = town;
    this.expected = town.funds;
    this.stop = town.on((e) => this.hear(e));
  }

  private hear(e: TownEvent): void {
    this.events.push(e);
    const budget = this.town.mode === 'budget';
    if (e.type === 'commit') { if (budget) this.expected -= e.cost; }
    else if (e.type === 'month') {
      this.months.push({ month: e.month, year: e.year, net: e.net, tick: this.town.sim.tick });
      if (budget) this.expected += e.net;
    } else if (e.type === 'undo' || e.type === 'redo') this.expected += e.change;
  }
}

// Breaks of the rules that must always hold (AGENTS.md): building records and the tile grid
// agree, no road runs under a building, occupants fit, corner heights are whole steps within one
// step across a tile and 0 under water, and the money and calendar make sense (with a ledger,
// the funds balance).
export function problems(town: Town, ledger?: Ledger): string[] {
  const w = town.world, s = town.sim, n = w.n, m = n + 1, out: string[] = [];
  const covered = new Map<number, number>();
  for (let i = 0; i < n * n; i++) {
    const id = w.bld[i];
    if (!id) continue;
    const b = w.buildings.get(id), x = i % n, y = (i / n) | 0;
    if (!b) { out.push(`tile ${x},${y} holds missing building ${id}`); continue; }
    if (x < b.x || y < b.y || x >= b.x + b.size || y >= b.y + b.size) out.push(`tile ${x},${y} holds building ${id} outside its footprint`);
    if (w.road[i]) out.push(`road under building ${id} at ${x},${y}`);
    covered.set(id, (covered.get(id) || 0) + 1);
  }
  for (const [id, b] of w.buildings) {
    if (b.id !== id) out.push(`building ${b.id} is listed under ${id}`);
    if ((covered.get(id) || 0) !== b.size * b.size) out.push(`building ${id} covers ${covered.get(id) || 0} tiles, not ${b.size * b.size}`);
    const def = BUILDINGS[b.type], room = def.kind === 'res' ? residentCapacity(b) : def.jobs ?? 0;
    if (!Number.isInteger(b.occ) || b.occ < 0 || b.occ > room) out.push(`building ${id} (${def.name}) has ${b.occ} occupants, with room for ${room}`);
  }
  if (s.stats.pop > s.stats.cap) out.push(`population ${s.stats.pop} above capacity ${s.stats.cap}`);
  // The economy's figures cover the road networks as they are numbered now, and add up.
  const f = s.figures;
  if (f.networks.length !== s.compCount) out.push(`the figures cover ${f.networks.length} road networks, not ${s.compCount}`);
  let residents = 0, labor = 0, jobs = 0, workers = 0;
  for (const net of f.networks) {
    residents += net.residents; labor += net.labor; jobs += net.jobs; workers += net.workers;
    if (!(net.fill >= 0 && net.fill <= 1 && net.jobless >= 0 && net.jobless <= 1)) out.push(`a road network's fill ${net.fill} or jobless share ${net.jobless} is outside 0 to 1`);
  }
  if (labor !== f.labor || jobs !== f.jobs) out.push(`the road networks have labor ${labor} and jobs ${jobs}, the town ${f.labor} and ${f.jobs}`);
  if (residents > f.pop || workers > f.workers) out.push(`the road networks have ${residents} residents and ${workers} workers, the town ${f.pop} and ${f.workers}`);
  // Workers are the staff of the workplaces now: by road network, and in the town's total also
  // those still leaving a workplace that has no road.
  const staff = f.networks.map(() => 0);
  let staffTotal = 0;
  for (const b of w.buildings.values()) {
    const def = BUILDINGS[b.type];
    if (def.kind === 'res' || !def.jobs) continue;
    staffTotal += b.occ;
    if (b.comp >= 0) staff[b.comp] += b.occ;
  }
  if (staffTotal !== f.workers) out.push(`the town has ${f.workers} workers, its workplaces ${staffTotal} staff`);
  if (f.networks.some((net, c) => net.workers !== staff[c])) out.push(`the road networks have ${f.networks.map((net) => net.workers)} workers, their workplaces ${staff} staff`);
  const { local, imports, surplus } = f.food;
  if (![local, imports, surplus].every(n => Number.isInteger(n) && n >= 0)
      || local + imports !== f.pop + surplus || (imports && surplus)) out.push('food does not balance');
  if (!(f.demand.a >= -1 && f.demand.a <= 1) || Math.sign(f.demand.a) !== Math.sign(imports - surplus)) {
    out.push('Agriculture demand does not match the food gap');
  }
  // The HUD shows the same totals.
  const st = s.stats;
  for (const k of ['pop', 'cap', 'jobs', 'workers', 'labor', 'unemp', 'income', 'upkeep'] as const) {
    if (st[k] !== f[k]) out.push(`the HUD shows ${k} ${st[k]}, the figures ${f[k]}`);
  }
  if (st.food !== f.food || st.demand !== f.demand) out.push('the HUD and the figures disagree on food or demand');
  for (let y = 0; y <= n; y++) {
    for (let x = 0; x <= n; x++) if (w.h[y * m + x] > MAX_HEIGHT) out.push(`corner ${x},${y} is above ${MAX_HEIGHT}`);
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const c = [w.h[y * m + x], w.h[y * m + x + 1], w.h[(y + 1) * m + x + 1], w.h[(y + 1) * m + x]];
      const lo = Math.min(...c), hi = Math.max(...c);
      if (hi - lo > 1) out.push(`tile ${x},${y} corners differ by ${hi - lo} steps`);
      if (w.terrain[y * n + x] === TERRAIN.WATER && hi > 0) out.push(`water tile ${x},${y} is raised`);
    }
  }
  if (!Number.isFinite(town.funds)) out.push(`funds are ${town.funds}`);
  if (!(Number.isInteger(town.month) && town.month >= 0 && town.month < 12)) out.push(`month is ${town.month}`);
  if (town.mode === 'sandbox' && town.funds !== 0) out.push(`a sandbox town has funds of ${town.funds}`);
  if (ledger && town.mode === 'budget' && town.funds !== ledger.expected) {
    out.push(`funds are ${town.funds}, but the town's events account for ${ledger.expected}`);
  }
  return out;
}

export function assertRules(town: Town, ledger: Ledger | undefined, where: string): void {
  assert.deepEqual(problems(town, ledger), [], `rules broken (${where})`);
}

// Drags a tool from tile (x0, y0) to (x1, y1), as the player would; for buildings, (x, y) is the
// top-left tile of the footprint. True when the town carried it out.
export function use(town: Town, tool: string, x0: number, y0: number, x1 = x0, y1 = y0): boolean {
  return town.commit({ tool, sx: x0, sy: y0, ex: x1, ey: y1 });
}

// The dry area of wd x ht tiles with the least height range, nearest the middle of the map.
export function findSite(town: Town, wd: number, ht: number): { x: number; y: number } {
  const w = town.world, n = w.n, m = n + 1;
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = 1; y + ht < n - 1; y++) {
    for (let x = 1; x + wd < n - 1; x++) {
      let wet = false;
      for (let j = 0; j < ht && !wet; j++) for (let i = 0; i < wd; i++) if (w.terrain[(y + j) * n + x + i] === TERRAIN.WATER) { wet = true; break; }
      if (wet) continue;
      let lo = 99, hi = -1;
      for (let j = 0; j <= ht; j++) for (let i = 0; i <= wd; i++) { const v = w.h[(y + j) * m + x + i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      const score = (hi - lo) * 1000 + Math.abs(x + wd / 2 - n / 2) + Math.abs(y + ht / 2 - n / 2);
      if (!best || score < best.score) best = { x, y, score };
    }
  }
  if (!best) throw new Error(`no dry ${wd}x${ht} site on this map`);
  return { x: best.x, y: best.y };
}

export const START_YEAR = 2026;

// Same starting street for the growth rules, the renderer and the playable neighborhood.
export function marketStreet(mode: Mode = 'budget') {
  const town = new Town({ settings: { fires: false, dayNight: false } });
  town.newCity({ name: 'Market Street', size: 'small', style: 'river', relief: 'flat', mode, seed: 16, year: START_YEAR });
  const ledger = new Ledger(town), site = findSite(town, 13, 6), x = site.x + 1, y = site.y + 2;
  assert.ok(use(town, 'road', x - 1, y + 1, x + 11, y + 1));
  for (const end of [x, x + 10]) {
    assert.ok(use(town, 'house', end, y));
    assert.ok(use(town, 'park', end - 1, y - 1, end + 1, y - 1));
  }
  assert.ok(use(town, 'shop', x + 1, y));
  const west: Building = town.world.buildingAt(x, y), east: Building = town.world.buildingAt(x + 10, y);
  const to = (m: number) => run(town, ledger, SIM_STEP, 1, () => town.sim.tick >= m * TICKS_PER_MONTH);
  return { town, ledger, x, y, west, east, to };
}

// The shared trade example, built with the same tools as the browser game.
export function meadowbank(seed = city.seed) {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ ...city, seed });
  const ledger = new Ledger(town);
  assert.ok(use(town, 'road', ...road[0], ...road.at(-1)!));
  assert.ok(road.every(([x, y]) => town.world.hasRoad(x, y)));
  assert.ok(use(town, 'livestock_farm_3', farm.x, farm.y));
  assert.ok(use(town, 'shop', shop.x, shop.y));
  assert.ok(use(town, 'apartment', apartment.x, apartment.y));
  const plot = (): Building => town.world.buildings.get(farm.id);
  const to = (tick: number) => run(town, ledger, SIM_STEP, 1, () => town.sim.tick >= tick);
  return { town, ledger, plot, to };
}

// A new Budget town on a small map, with a fixed seed and start year, and its ledger.
export function budgetTown(seed = 4242, town = new Town()): { town: Town; ledger: Ledger } {
  town.newCity({ name: 'Fast Budget', size: 'small', style: 'river', relief: 'rolling', mode: 'budget', seed, year: START_YEAR });
  return { town, ledger: new Ledger(town) };
}

// Builds a small town on level ground: two streets joined at both ends, houses, apartments,
// shops, a factory and parks. Checks the rules after every action. Returns the site.
export function buildTown(town: Town, ledger: Ledger): { x: number; y: number } {
  const W = 16, H = 10, { x, y } = findSite(town, W, H);
  // Levelling may find the ground level already; everything else must go ahead.
  use(town, 'level', x, y, x + W - 1, y + H - 1);
  assertRules(town, ledger, 'level');
  const actions: Array<[string, number, number, number, number]> = [
    ['road', x, y + 1, x + W - 1, y + 1],
    ['road', x, y + 6, x + W - 1, y + 6],
    ['road', x + 1, y + 1, x + 1, y + 6],
    ['road', x + W - 2, y + 1, x + W - 2, y + 6],
    ['house', x + 2, y + 2, x + 9, y + 2],
    ['apartment', x + 2, y + 5, x + 5, y + 5],
    ['shop', x + 6, y + 5, x + 9, y + 5],
    ['factory', x + 10, y + 2, x + 10, y + 2],
    ['park', x + 2, y + 7, x + 4, y + 7],
  ];
  for (const [tool, x0, y0, x1, y1] of actions) {
    assert.ok(use(town, tool, x0, y0, x1, y1), `${tool} from ${x0},${y0} to ${x1},${y1}`);
    assertRules(town, ledger, tool);
  }
  return { x, y };
}

// The example of a town split into two job markets: on level ground, a street of homes and a
// street of shops with one house, which no road joins, in a Budget town with fires off, run for
// three months at one tick a step. The town as a whole and each street tell different stories:
// the first street's homes can reach no jobs, and the second street's shops are short of workers
// while its house has work for everyone. Returns the house at the west end of the first street
// (network 0), and a shop and the house on the second (network 1).
export function twoNetworkTown(): { town: Town; ledger: Ledger; home: Building; shop: Building; neighbor: Building } {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  const { ledger } = budgetTown(4242, town);
  const W = 12, H = 7, { x, y } = findSite(town, W, H);
  use(town, 'level', x, y, x + W - 1, y + H - 1);
  assertRules(town, ledger, 'level');
  const actions: Array<[string, number, number, number, number]> = [
    ['road', x, y + 1, x + W - 1, y + 1],      // the first street
    ['house', x, y, x + W - 1, y],             // homes on its north side
    ['apartment', x, y + 2, x + 1, y + 2],     // and two blocks of apartments on its south side
    ['road', x, y + 5, x + W - 1, y + 5],      // the second street, three rows further south
    ['shop', x + 2, y + 6, x + 5, y + 6],      // shops on its south side
    ['house', x + 7, y + 6, x + 7, y + 6],     // and one house
  ];
  for (const [tool, x0, y0, x1, y1] of actions) {
    assert.ok(use(town, tool, x0, y0, x1, y1), `${tool} from ${x0},${y0} to ${x1},${y1}`);
    assertRules(town, ledger, tool);
  }
  run(town, ledger, 0.5, 1, () => town.sim.tick >= 3 * TICKS_PER_MONTH);
  const at = (bx: number, by: number) => town.world.buildingAt(bx, by);
  return { town, ledger, home: at(x, y), shop: at(x + 2, y + 6), neighbor: at(x + 7, y + 6) };
}

// Runs the town in steps of dt seconds at a game speed, checking the rules after every step,
// until done() says so. Gives up after a simulated hour.
export function run(town: Town, ledger: Ledger, dt: number, speed: number, done: () => boolean): void {
  for (let t = 0; !done(); t += dt) {
    assert.ok(t < 3600, 'the run never ended');
    town.update(dt, speed);
    assertRules(town, ledger, `tick ${town.sim.tick}, ${town.month + 1}/${town.year}`);
  }
}
