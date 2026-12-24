/* The town: the map, the simulation, traffic and fires, money and the calendar, the tools that
   change the map, undo and redo, and the town's saved form. It runs without a browser: it never
   touches the page, storage or sound, and reads the clock on the wall only for the year a new
   city starts in when none is given. So tests run it in Node.

   It reports what happens as events (see TownEvent), synchronously after each action or complete
   month close. The shell (src/main.js) turns them into toasts, sounds and particles without drawing
   from the town's random streams. */
import { clamp, fmtMoney, hashInt } from './util.js';
import { TownRng } from './rng.ts';
import { BT, TOWN_TITLES, buildingLock } from './catalog.ts';
import { BRIDGE_COST, BUILDINGS, DAY_LENGTH, GAME_TITLE, MAP_SIZES, POP_MILESTONES, RELIEF, ROAD_COST, SIM_STEP, START_FUNDS, TERRAFORM_COST, TERRAIN, TICKS_PER_MONTH, TOOL_BY_ID, isTreeDeco } from './config.js';
import { World, treeDecoValue } from './world.js';
import { planRoadGrades, planTerraform, planWaterTerrain, tileMax, tileMin } from './terrain.js';
import { Sim } from './sim.js';
import { Cars } from './traffic.js';
import { Fires } from './fire.js';
import { SAVE_VERSION, checkSave, type SavedFires, type SavedTown, type SavedWorld } from './saves.ts';
import { headline, NEWS_LIMIT, streetSite, type NewsItem, type NewsLog, type Story } from './news.ts';
import { Scheduler } from './scheduler.ts';
import { withTaxRate, type TaxRate } from './economy.ts';
import { planMatches, saveMatches, type MatchDay } from './matches.ts';
import { endVisit, planOddEvents, visitIntact, type SquirrelVisit } from './squirrels.ts';
import { planFarms, planLaunches, type FarmState, type FlockTrip, type TradeReceipt } from './farms.ts';
import { planHouses, type HouseState } from './houses.ts';
import { newStreet, planStreet, saveStreet, updateRiot, type StreetState } from './street.ts';
import { observeCity } from './city-history.ts';
import { applyEdit, recordEdit, type Edit } from './undo.ts';
import { planCulture } from './visits.ts';

// A building record, as world.js keeps it. The simulation adds its road access and road network.
export interface Building {
  id: number;
  type: number;
  x: number;
  y: number;
  size: number;
  variant: number;
  occ: number;      // residents or workers
  happy: number;
  road: boolean;
  comp: number;     // its road network (the largest beside it), or -1 without a road: an index into Sim.figures.networks
  born: number;     // town clock when it was placed, for the grow-in animation
  base: number;
  fire: number;     // 0 or how fiercely it burns, up to 1
  burn: number;
  crime: number;
  house?: HouseState;
  farm?: FarmState;
  tradeHistory?: readonly TradeReceipt[]; // barn at the time the plot changed use
}

// The settings the town reads. The shell passes its own settings object, so changes apply at once.
export interface TownSettings {
  fires: boolean;     // buildings catch fire now and then
  dayNight: boolean;  // the time of day moves on, and traffic follows it
  allBuildingsUnlocked?: boolean;
  oddEvents?: boolean; // on unless disabled, independent of fires
}

export type Mode = 'sandbox' | 'budget';

// What happens in the town, in the order it happens.
export type TownEvent =
  // A message for the player.
  | { type: 'toast'; text: string; kind?: 'good' | 'warn' | 'bad' }
  // A sound effect, by name (see Sfx.play).
  | { type: 'sound'; name: string }
  // Puffs of dust (or soot) over a building's footprint, and of dust over a tile.
  | { type: 'burst'; building: Building; count: number; kind?: 'soot' }
  | { type: 'burstTile'; x: number; y: number; count: number }
  // A tool did its work, at this price (paid in Budget mode). Demolishing is a free bulldoze.
  | { type: 'commit'; tool: string; cost: number }
  // The map changed and the simulation has caught up with it.
  | { type: 'changed' }
  // A month closed: month and year are the new ones, net the closed month's income less upkeep
  // (paid in Budget mode).
  | { type: 'month'; month: number; year: number; net: number }
  | { type: 'news'; item: Readonly<NewsItem> }
  | { type: 'flock'; trip: FlockTrip }
  | { type: 'launch'; siteId: number }
  | { type: 'studio'; siteId: number; awardKey: string }
  // The population reached a milestone.
  | { type: 'milestone'; residents: number }
  // A building burned down and left ruins.
  | { type: 'burned'; building: Building; ruins: Building }
  // One edit reversed or reapplied. The change in funds is its refund or charge, zero in Sandbox.
  | { type: 'undo' | 'redo'; change: number };

// A tool action: the tool, and the tiles the drag went from and to. For buildings these are the
// top-left tiles of footprints.
export interface Drag {
  tool: string;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

export interface CityOptions {
  name: string;
  size: string;     // a key in MAP_SIZES
  style: string;    // landscape (LANDSCAPES)
  relief: string;   // flat, rolling or hilly (RELIEF)
  mode: string;     // sandbox or budget
  seed: number;
  year?: number;    // the first year; the current year unless given
}

type Tile = [number, number];
type MarkedTile = [number, number, boolean];   // with true when the action changes the tile

// What terrain.js plans for a road (planRoadGrades) and for digging water (planWaterTerrain).
type RoadGrades = { tiles: Tile[]; blocked: Tile[]; changes: number[]; reason: string };
type WaterTerrain = { ok: Tile[]; blocked: Tile[]; changes: number[] };

// What a tool action would do, what it costs, and how to show it. count is how many things it
// changes; when it is 0, reason says why nothing can change. The label is for the pointer; the
// other fields are the preview's (see Renderer.drawPreview).
export interface Plan {
  kind: 'road' | 'single' | 'hover' | 'rect';
  tool: string;
  cost: number;
  count: number;
  summary?: string;
  reason: string;
  note?: string;
  label?: string;
  bad?: boolean;
  path?: Tile[];
  blocked?: Tile[];
  tiles?: Array<Tile | MarkedTile>;
  changes?: number[];             // corner heights to set, as [x, y, height, ...]
  waterTiles?: Tile[];
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  type?: number;
  x?: number;
  y?: number;
  size?: number;
  ok?: boolean;
  variant?: number;
  ghosts?: Array<{ type: number; x: number; y: number; variant: number }> | null;
  removeIds?: Set<number>;
}

const UNDO_STEPS = 60;

export class Town {
  readonly settings: TownSettings;
  world!: World;
  rng!: TownRng;
  readonly sim: Sim;
  readonly cars: Cars;
  readonly fires: Fires;
  name = GAME_TITLE;
  mode: Mode = 'sandbox';
  funds = 0;
  month = 0;
  year = 0;
  timeOfDay = 0.33;
  milestone = 0;          // population milestones reached
  clock = 0;              // seconds the town has run in this session, in real time, paused or not
  simAcc = 0;             // game seconds toward the next simulation tick
  variantSalt = 0;        // changes with each building placed, so that neighbours look different
  news: NewsLog = { next: 1, readThrough: 0, items: [] };
  street: StreetState = newStreet();
  matches = new Map<number, MatchDay>();
  squirrels: SquirrelVisit | null = null;
  culture = 0;
  private chosenRate: TaxRate = 'normal';
  readonly schedule = new Scheduler();
  private readonly history: ReturnType<typeof observeCity>;
  private closedThrough = 0;
  private pendingEvents: TownEvent[] | null = null;
  readonly undoStack: Edit[] = [];
  readonly redoStack: Edit[] = [];
  private readonly listeners: Array<(e: TownEvent) => void> = [];

  constructor(opts: { settings?: TownSettings } = {}) {
    this.settings = opts.settings ?? { fires: true, dayNight: true, oddEvents: true };
    this.sim = new Sim(this);
    this.cars = new Cars(this);
    this.fires = new Fires(this);
    this.schedule.every(1, close => {
      const houses = this.sim.hasHouses ? planHouses(close, this.sim) : undefined;
      const farms = this.sim.hasFarms ? planFarms(close, this.world.n, this.rng) : undefined;
      if (!houses) return farms;
      return town => {
        const changed = houses(town);
        const version = town.world.version;
        farms?.(town);
        if (changed && town.world.version === version) town.emit({ type: 'changed' });
      };
    });
    this.schedule.every(1, close => planStreet(this, close));
    this.schedule.every(1, close => planCulture(this, close));
    this.schedule.every(1, close => planMatches(this, close));
    this.schedule.every(6, close => {
      if (this.sim.hasSpaceCenter) return planLaunches(close);
    });
    this.schedule.every(1, close => {
      if (close.mode !== 'budget' || close.funds < 0 || close.funds + close.net >= 0) return;
      return town => {
        const text = town.recordNews({ kind: 'debt' }, undefined, close);
        town.emit({ type: 'toast', text, kind: 'bad' });
      };
    });
    // Register once, after the rules it observes and before any listener can save.
    this.history = observeCity(this);
    // A visit starting or ending now changes the next month, not the one just observed.
    this.schedule.every(1, close => planOddEvents(this, close));
  }

  // Calls listener with every event from now on. Returns a function that stops it.
  on(listener: (e: TownEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  emit(e: TownEvent): void {
    if (this.pendingEvents) { this.pendingEvents.push(e); return; }
    for (const listener of this.listeners) listener(e);
  }

  // A listener can save at the first burst, trade or report. By then the bill,
  // calendar, operating sites and any loss of access must all agree.
  private publishAfter(apply: () => void): void {
    if (this.pendingEvents) return apply();
    const events: TownEvent[] = [];
    this.pendingEvents = events;
    try { apply(); } finally { this.pendingEvents = null; }
    for (const e of events) this.emit(e);
  }

  // ---- City lifecycle ---------------------------------------------------

  private resetWorld(world: World, rng: TownRng): void {
    this.rng = rng;
    this.world = world;
    this.clock = 0;
    this.variantSalt = 0;
    this.simAcc = 0;
    this.news = { next: 1, readThrough: 0, items: [] };
    this.street = newStreet();
    this.matches.clear();
    this.squirrels = null;
    this.culture = 0;
    this.chosenRate = 'normal';
    this.closedThrough = 0;
    this.sim.reset();
    this.cars.clear();
    this.fires.reset();
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  newCity(opts: CityOptions): void {
    const n = (MAP_SIZES as Record<string, number>)[opts.size] || 64;
    const relief = (RELIEF as Record<string, string>)[opts.relief] ? opts.relief : 'rolling';
    const world = World.generate(n, opts.seed >>> 0, opts.style, relief);
    this.resetWorld(world, new TownRng(world.seed));
    this.name = opts.name;
    this.mode = opts.mode === 'budget' ? 'budget' : 'sandbox';
    this.funds = this.mode === 'budget' ? START_FUNDS : 0;
    this.month = 0;
    this.year = opts.year ?? new Date().getFullYear();
    this.timeOfDay = 0.33;
    this.milestone = 0;
    this.sim.recompute();
    this.history.restore();
  }

  // What it takes to carry on later (saves.ts). Vehicles, the simulation's maps and trips, the
  // undo history and this session's clock are not kept.
  toSave(): SavedTown {
    const saved: SavedTown = {
      v: SAVE_VERSION, name: this.name, mode: this.mode, funds: this.funds, month: this.month, year: this.year,
      timeOfDay: this.timeOfDay, milestone: this.milestone, tick: this.sim.tick, simAcc: this.simAcc,
      variantSalt: this.variantSalt, rng: this.rng.toSave(), world: this.world.serialize() as SavedWorld,
      fires: this.fires.toSave() as SavedFires,
      culture: this.culture, street: saveStreet(this.street, this.world),
      news: { ...this.news, items: this.news.items.map(item =>
        item.kind === 'trade' ? { ...item, receipt: { ...item.receipt } } : { ...item }) },
    };
    if (this.chosenRate !== 'normal' && saved.world.buildings.some(b => b.type === BT.TOWNHALL)) {
      saved.taxRate = this.chosenRate;
    }
    if (this.matches.size) {
      const days = saveMatches(this);
      if (days.length) saved.matches = days;
    }
    if (this.squirrels && this.settings.oddEvents !== false) saved.squirrels = structuredClone(this.squirrels);
    // One that has just been knocked down or burned is still in the list until the next tick.
    const pumps = [...this.sim.pumps].filter(([id]) => this.world.buildings.get(id)?.type === BT.GAS_STATION);
    if (pumps.length) {
      saved.pumps = pumps;
      if (this.sim.emptiedLately) saved.emptied = this.sim.emptied;
    }
    if (this.history.hasRecords) saved.cityHistory = this.history.snapshot();
    return saved;
  }

  // Carries on from a saved town (d as parsed from the save, so not yet trusted), exactly as it
  // was saved: no time passes, nothing is paid, and the figures are refreshed for the town as it
  // stands. Burning buildings and trees keep burning, and engines are sent again at the next fire
  // tick; with fires off, they go out. Throws a SaveError, and changes nothing, for a save from
  // another version or one that fails a check (saves.ts).
  fromSave(d: unknown): void {
    const { saved, world, rng } = checkSave(d);
    this.resetWorld(world, rng);
    this.name = saved.name;
    this.mode = saved.mode;
    this.funds = saved.funds;
    this.month = saved.month;
    this.year = saved.year;
    this.timeOfDay = saved.timeOfDay;
    this.milestone = saved.milestone;
    this.sim.tick = saved.tick;
    this.closedThrough = Math.floor(saved.tick / TICKS_PER_MONTH);
    this.simAcc = saved.simAcc;
    this.variantSalt = saved.variantSalt;
    this.news = saved.news;
    this.street = saved.street;
    if (saved.matches) for (const day of structuredClone(saved.matches)) this.matches.set(day.siteId, day);
    if (saved.squirrels && this.settings.oddEvents !== false) this.squirrels = structuredClone(saved.squirrels);
    this.culture = saved.culture;
    this.chosenRate = saved.taxRate ?? 'normal';
    this.fires.restore(saved.fires);
    // Fires go out before the maps are built, so that a station that was burning covers its area.
    if (!this.settings.fires) this.fires.extinguishAll();
    if (saved.pumps) this.sim.restorePumps(saved.pumps, saved.emptied);
    this.sim.recompute();
    // The crime map from the buildings' own crime, which a tick rebuilds every four ticks.
    this.sim.computeCrimeMap();
    this.history.restore(saved.cityHistory);
  }

  // ---- Time -----------------------------------------------------------------

  // Moves the town on by dt seconds of real time at a game speed (0 when paused). The simulation
  // ticks every SIM_STEP game seconds, at most 8 times a call; then traffic and fires move on.
  update(dt: number, speed: number): void {
    this.clock += dt;
    if (this.squirrels && this.settings.oddEvents === false) endVisit(this, 'disabled');
    const gameDt = dt * speed;
    if (speed > 0) {
      this.simAcc += gameDt;
      let steps = 0;
      while (this.simAcc >= SIM_STEP && steps < 8) {
        this.simAcc -= SIM_STEP;
        this.sim.step();
        steps++;
      }
      if (this.settings.dayNight) this.timeOfDay = (this.timeOfDay + gameDt / DAY_LENGTH) % 1;
    }
    this.cars.update(gameDt);
    this.fires.update(gameDt);
  }

  // The last part of Sim.step. A rule due today sees all milestones crossed by this tick's
  // population sample. Announce only the highest, after the calendar is safe to save.
  finishTick(): void {
    this.history.sample();
    const { pop, income, upkeep } = this.sim.figures;
    const { month, year, milestone } = this;
    while (this.milestone < POP_MILESTONES.length && pop >= POP_MILESTONES[this.milestone]) this.milestone++;
    if (this.sim.tick % TICKS_PER_MONTH === 0) this.endMonth(income - upkeep);
    else updateRiot(this, this);
    if (this.milestone !== milestone) {
      const residents = this.reached;
      const text = this.recordNews({ kind: 'milestone', residents }, undefined, { month, year });
      this.emit({ type: 'toast', text, kind: 'good' });
      this.emit({ type: 'sound', name: 'milestone' });
      this.emit({ type: 'milestone', residents });
    }
  }

  endMonth(net: number): void {
    const number = this.sim.tick / TICKS_PER_MONTH;
    if (!Number.isInteger(number) || number <= this.closedThrough) return;
    if (number !== this.closedThrough + 1) throw new Error('Skipped a month close');
    const date = { month: this.month, year: this.year };
    const actions = this.schedule.plan(this, number, net);
    this.closedThrough = number;
    this.month++;
    if (this.month >= 12) { this.month = 0; this.year++; }
    if (this.mode === 'budget') this.funds += net;
    this.publishAfter(() => {
      for (const apply of actions) apply(this);
      if (this.sim.hasSeasons) this.sim.refresh(); // Last month's tickets aren't this month's forecast.
      updateRiot(this, date); // House changes can refresh the HUD at the close.
      this.emit({ type: 'month', month: this.month, year: this.year, net });
    });
  }

  // Save the fact even when the alert is throttled. A place can be a building or just a tile.
  recordNews(story: Story, at?: { x: number; y: number; id?: number }, date: { month: number; year: number } = this): string {
    if (story.kind === 'complaints' || story.kind === 'lofts' || story.kind === 'riot') {
      const site = at?.id && this.world.buildings.get(at.id);
      if (!at || !site || !streetSite(story.kind, at.x, at.y, site)) throw new Error('Invalid street news site');
    }
    if (story.kind === 'match' || story.kind === 'squirrels' || story.kind === 'squirrelsGone') {
      const site = at?.id && this.world.buildings.get(at.id);
      const cleared = story.kind === 'squirrelsGone' && story.reason === 'removed' && at?.id === undefined;
      if (!at || !cleared && (!site || site.x !== at.x || site.y !== at.y ||
        (story.kind === 'match' ? BUILDINGS[site.type].key !== 'stadium' : BUILDINGS[site.type].kind !== 'park'))) {
        throw new Error('Invalid civic news site');
      }
    }
    const item: NewsItem = { ...story, id: this.news.next, month: date.month, year: date.year };
    if (at) {
      if (!Number.isInteger(at.x) || !Number.isInteger(at.y) || !this.world.inside(at.x, at.y)) throw new RangeError('Invalid news tile');
      item.x = at.x;
      item.y = at.y;
      if (at.id !== undefined) {
        if (this.world.buildingAt(at.x, at.y)?.id !== at.id) throw new Error('Invalid news site');
        item.siteId = at.id;
      }
    }
    const text = headline(item, this.name);
    this.news.next++;
    this.news.items.push(item);
    if (this.news.items.length > NEWS_LIMIT) this.news.items.shift();
    this.emit({ type: 'news', item });
    return text;
  }

  // ---- Tools ---------------------------------------------------------------

  setOddEvents(enabled: boolean): void {
    this.settings.oddEvents = enabled;
    if (!enabled) endVisit(this, 'disabled');
  }

  // A temporary closure suspends the choice. Only the effective rate changes
  // the bill and happiness. Removing the last Hall retires the choice.
  get taxPreference(): TaxRate { return this.chosenRate; }
  get taxRate(): TaxRate { return this.sim.figures.tax?.rate ?? 'normal'; }

  setTaxRate(rate: TaxRate): boolean {
    const next = withTaxRate(this.sim.figures, rate);
    if (next === this.sim.figures) return false;
    this.chosenRate = rate;
    this.sim.figures = next;
    this.sim.stats.income = next.income;
    this.emit({ type: 'changed' });
    return true;
  }

  get reached(): number { return POP_MILESTONES[this.milestone - 1] ?? 0; }
  get title() { return TOWN_TITLES.findLast(t => t.residents <= this.reached)!; }
  get nextTitle() { return TOWN_TITLES.find(t => t.residents > this.reached); }

  get allUnlocked(): boolean {
    return this.mode === 'sandbox' && this.settings.allBuildingsUnlocked !== false;
  }

  // Works out what a tool action would do and what it costs, with its label and preview. With
  // hover, the action is a single click on the tile under the pointer, before any drag.
  plan(d: Drag, hover = false): Plan | null {
    const t = TOOL_BY_ID[d.tool], w = this.world, n = w.n;
    if (!Object.hasOwn(TOOL_BY_ID, d.tool)) return null;
    const lock = buildingLock(t.building, this);
    if (lock) return {
      kind: 'hover', tool: t.id, type: t.building, x: d.ex, y: d.ey, size: BUILDINGS[t.building!].size,
      ok: false, bad: true, cost: 0, count: 0, reason: lock, label: lock,
    };
    const budget = this.mode === 'budget', toolCost = t.cost ?? 0;
    const finish = (p: Plan): Plan => {
      if (p.count > 0 && p.cost > 0 && budget) p.label = `${p.summary} \u00b7 ${fmtMoney(p.cost)}`;
      else if (p.count > 0) p.label = p.summary;
      else p.label = hover ? '' : p.reason || '';
      if (p.count > 0 && p.note) p.label += ` \u00b7 ${p.note}`;
      if (!this.affords(p.cost)) { p.label = `${fmtMoney(p.cost)}: not enough money`; p.bad = true; }
      if (!p.count && p.reason) p.bad = true;
      if (hover) {
        // While hovering, only building tools get a label: their price, or why they can't go here.
        if (!t.building) p.label = '';
        else if (p.count && !p.bad) p.label = budget ? fmtMoney(p.cost) : '';
        else if (!p.count) p.label = p.reason || '';
      }
      return p;
    };

    if (t.id === 'road') {
      const path = lPath(d.sx, d.sy, d.ex, d.ey).filter(([x, y]) => w.inside(x, y));
      if (!path.length) return null;
      const g = planRoadGrades(w, path) as RoadGrades;
      let cost = heightSteps(w, g.changes) * TERRAFORM_COST;
      for (const [x, y] of g.tiles) cost += w.terrain[y * n + x] === TERRAIN.WATER ? BRIDGE_COST : ROAD_COST;
      return finish({
        kind: 'road', tool: t.id, path, blocked: g.blocked, tiles: g.tiles, changes: g.changes, cost, count: g.tiles.length,
        summary: `${g.tiles.length} road tile${g.tiles.length === 1 ? '' : 's'}`,
        note: g.blocked.length ? `${g.blocked.length} can\u2019t be built` : '',
        reason: g.blocked.length ? g.reason : (hover ? '' : 'Road already here'),
      });
    }

    if (t.mode === 'single') {
      const type = t.building!, def = BUILDINGS[type];
      const reason = w.canPlace(type, d.ex, d.ey);
      return finish({
        kind: hover ? 'hover' : 'single', tool: t.id, type, x: d.ex, y: d.ey, size: def.size, ok: !reason,
        variant: this.previewVariant(type, d.ex, d.ey), cost: reason ? 0 : def.cost, count: reason ? 0 : 1, summary: def.name,
        reason: reason || '',
      });
    }

    // Rectangle tools.
    const x0 = clamp(Math.min(d.sx, d.ex), 0, n - 1), x1 = clamp(Math.max(d.sx, d.ex), 0, n - 1);
    const y0 = clamp(Math.min(d.sy, d.ey), 0, n - 1), y1 = clamp(Math.max(d.sy, d.ey), 0, n - 1);

    if (t.id === 'raise' || t.id === 'lower' || t.id === 'level') {
      const sx = clamp(d.sx, 0, n - 1), sy = clamp(d.sy, 0, n - 1);
      const target = Math.round((tileMin(w, sx, sy) + tileMax(w, sx, sy)) / 2);
      const changes = planTerraform(w, t.id, x0, y0, x1, y1, target);
      const steps = heightSteps(w, changes);
      return finish({
        kind: 'rect', tool: t.id, x0, y0, x1, y1, tiles: changedTiles(w, changes), changes,
        cost: steps * toolCost, count: steps, summary: `${steps} step${steps === 1 ? '' : 's'} of ground`,
        reason: steps ? '' : (t.id === 'level' ? 'Already level' : 'Nothing can move here'),
      });
    }

    if (t.id === 'water') {
      const tiles: MarkedTile[] = [], cand: Tile[] = [];
      let reason = '';
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const k = y * n + x;
          if (w.bld[k]) { tiles.push([x, y, false]); reason = 'Clear buildings first'; } else if (w.terrain[k] !== TERRAIN.WATER) cand.push([x, y]);
        }
      }
      const pw = (cand.length ? planWaterTerrain(w, cand) : { ok: [], blocked: [], changes: [] }) as WaterTerrain;
      for (const [x, y] of pw.ok) tiles.push([x, y, true]);
      for (const [x, y] of pw.blocked) tiles.push([x, y, false]);
      if (pw.blocked.length) reason = 'Roads or buildings hold the ground up here';
      if (!pw.ok.length && !reason && !hover) reason = 'Nothing to change';
      const count = pw.ok.length;
      return finish({
        kind: 'rect', tool: t.id, x0, y0, x1, y1, tiles, changes: pw.changes, waterTiles: pw.ok,
        cost: count * toolCost + heightSteps(w, pw.changes) * TERRAFORM_COST, count,
        summary: `${count} tile${count === 1 ? '' : 's'}`, reason,
      });
    }

    const tiles: MarkedTile[] = [], ghosts: Array<{ type: number; x: number; y: number; variant: number }> = [];
    let cost = 0, count = 0, reason = '';
    const type = t.building || 0, def = type ? BUILDINGS[type] : null;
    const removeIds = new Set<number>();
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = y * n + x, ter = w.terrain[k], occupied = w.bld[k] !== 0;
        let ok = 0;
        if (def) {
          const why = w.canPlace(type, x, y);
          if (!why) { ok = 1; cost += def.cost; ghosts.push({ type, x, y, variant: this.previewVariant(type, x, y) }); } else { ok = -1; reason = why; }
        } else if (t.id === 'bulldoze') {
          if (occupied) { ok = 1; removeIds.add(w.bld[k]); } else if (w.road[k] || w.deco[k]) ok = 1;
        } else if (t.id === 'trees') {
          if (ter !== TERRAIN.WATER && !occupied && !w.road[k] && !isTreeDeco(w.deco[k])) { ok = 1; cost += toolCost; }
        } else if (t.id === 'grass') {
          if (ter !== TERRAIN.GRASS && !occupied) { ok = 1; cost += toolCost; }
        } else if (t.id === 'sand') {
          if (occupied) { ok = -1; reason = 'Clear buildings first'; } else if (ter !== TERRAIN.SAND) { ok = 1; cost += toolCost; }
        }
        if (ok !== 0) tiles.push([x, y, ok > 0]);
        if (ok > 0) count++;
      }
    }
    let summary;
    if (def) summary = `${count} \u00d7 ${def.name}`;
    else if (t.id === 'bulldoze') summary = removeIds.size ? `Clear ${count} tile${count === 1 ? '' : 's'} (${removeIds.size} building${removeIds.size === 1 ? '' : 's'})` : `Clear ${count} tile${count === 1 ? '' : 's'}`;
    else summary = `${count} tile${count === 1 ? '' : 's'}`;
    if (!count && !reason && !hover) reason = t.id === 'bulldoze' ? 'Nothing to clear' : 'Nothing to change';
    return finish({
      kind: hover && def ? 'hover' : 'rect', tool: t.id, x0, y0, x1, y1, tiles, ghosts: def ? ghosts : null,
      cost, count, summary, reason, type, x: x0, y: y0, size: 1, ok: count > 0, variant: def ? this.previewVariant(type, x0, y0) : 0,
      removeIds,
    });
  }

  // Stable "random" variant for previews, so that the ghost matches the placed building.
  private previewVariant(type: number, x: number, y: number): number {
    return hashInt(x, y, type * 7919 + this.variantSalt) & 255;
  }

  private applyHeights(changes: number[]): void {
    const w = this.world, m = w.n + 1;
    for (let i = 0; i < changes.length; i += 3) w.h[changes[i + 1] * m + changes[i]] = changes[i + 2];
  }

  // Whether the town can pay for an action: always in Sandbox mode, and in Budget mode when it has
  // the money. Free actions, such as Bulldoze, go ahead even in debt.
  private affords(cost: number): boolean {
    return this.mode !== 'budget' || cost <= 0 || cost <= this.funds;
  }

  private refuse(text: string, kind: 'warn' | 'bad'): void {
    this.emit({ type: 'toast', text, kind });
    this.emit({ type: 'sound', name: 'error' });
  }

  // Carries out a tool action, if it changes anything and the town can pay for it. True if it did.
  commit(d: Drag): boolean {
    const p = this.plan(d);
    if (!p) return false;
    if (!p.count) {
      if (p.reason && p.reason !== 'Road already here') this.refuse(p.reason, 'warn');
      return false;
    }
    if (!this.affords(p.cost)) {
      this.refuse(`Not enough money: that costs ${fmtMoney(p.cost)}`, 'bad');
      return false;
    }
    const paid = this.mode === 'budget' ? p.cost : 0;
    this.publishAfter(() => this.commitPlan(p, paid));
    return true;
  }

  private commitPlan(p: Plan, paid: number): void {
    const edit = recordEdit(this.world, paid, p.removeIds, () => this.applyPlan(p));
    this.redoStack.length = 0;
    // Removing a live fire is a boundary, even when it was only part of a larger drag.
    if (edit.removed.some(b => b.fire) || edit.tiles.some(([i, , t]) => this.fires.trees.has(i) && (t.id || !isTreeDeco(t.deco)))) {
      this.undoStack.length = 0;
      this.fires.forgetGone();
    } else {
      this.undoStack.push(edit);
      if (this.undoStack.length > UNDO_STEPS) this.undoStack.shift();
    }
    this.funds -= paid;
    this.emit({ type: 'commit', tool: p.tool, cost: p.cost });
    this.afterChange();
  }

  private applyPlan(p: Plan): void {
    const t = TOOL_BY_ID[p.tool], w = this.world, n = w.n;
    if (t.id === 'road') {
      const blocked = p.blocked!.length;
      this.applyHeights(p.changes!);
      for (const [x, y] of p.tiles!) w.addRoad(x, y);
      w.version++;
      if (blocked) this.emit({ type: 'toast', text: `${p.reason}: ${blocked} tile${blocked === 1 ? '' : 's'} left out`, kind: 'warn' });
      this.emit({ type: 'sound', name: 'road' });
    } else if (t.id === 'bulldoze') {
      // A park comes off as one piece, leaving all its trees for a separate edit.
      const open = p.tiles!.filter(([x, y, ok]) => ok && !w.bld[y * n + x]);
      for (const id of p.removeIds!) {
        const b = w.removeBuilding(id);
        if (b) this.emit({ type: 'burst', building: b, count: 8 + b.size * 6 });
      }
      for (const [x, y] of open) {
        const k = y * n + x;
        if (w.road[k] || w.deco[k]) { w.road[k] = 0; w.deco[k] = 0; this.emit({ type: 'burstTile', x, y, count: 3 }); }
      }
      w.version++;
      this.emit({ type: 'sound', name: 'bulldoze' });
    } else if (t.building) {
      if (t.mode === 'single') {
        const b = w.addBuilding(t.building, p.x, p.y, p.variant, 0);
        b.born = this.clock;
        this.emit({ type: 'burst', building: b, count: 14 });
      } else {
        for (const g of p.ghosts!) {
          const b = w.addBuilding(g.type, g.x, g.y, g.variant, 0);
          b.born = this.clock + (Math.abs(g.x - p.x0!) + Math.abs(g.y - p.y0!)) * 0.03;
          this.emit({ type: 'burst', building: b, count: 4 });
        }
      }
      this.variantSalt++;
      this.emit({ type: 'sound', name: 'place' });
    } else if (t.id === 'raise' || t.id === 'lower' || t.id === 'level') {
      this.applyHeights(p.changes!);
      w.version++;
      this.emit({ type: 'sound', name: 'terrain' });
    } else if (t.id === 'water') {
      this.applyHeights(p.changes!);
      for (const [x, y] of p.waterTiles!) { const k = y * n + x; w.terrain[k] = TERRAIN.WATER; w.deco[k] = 0; }
      w.computeWaterDist();
      w.version++;
      this.emit({ type: 'sound', name: 'terrain' });
    } else {
      let terrainChanged = false;
      for (const [x, y, ok] of p.tiles!) {
        if (!ok) continue;
        const k = y * n + x;
        if (t.id === 'trees') w.deco[k] = randomTreeDeco(this.rng.trees);
        else if (t.id === 'grass') { w.terrain[k] = TERRAIN.GRASS; terrainChanged = true; }
        else if (t.id === 'sand') { w.terrain[k] = TERRAIN.SAND; if (isTreeDeco(w.deco[k])) w.deco[k] = 0; terrainChanged = true; }
      }
      if (terrainChanged) w.computeWaterDist();
      w.version++;
      this.emit({ type: 'sound', name: t.id === 'trees' ? 'place' : 'terrain' });
    }
  }

  // Clears one building, as the inspector's Demolish button does: free, like Bulldoze. True if
  // there was a building to clear.
  demolish(id: number): boolean {
    const b = this.world.buildings.get(id);
    if (!b) return false;
    return this.commit({ tool: 'bulldoze', sx: b.x, sy: b.y, ex: b.x, ey: b.y });
  }

  // Refresh the forecast and routes even while paused. No tick, payment or new traffic.
  afterChange(): void {
    this.fires.forgetGone();
    this.sim.markDirty();
    this.sim.recompute();
    if (this.chosenRate !== 'normal' && !this.sim.figures.tax) {
      let hall = false;
      for (const b of this.world.buildings.values()) if (b.type === BT.TOWNHALL) { hall = true; break; }
      if (!hall) this.chosenRate = 'normal';
    }
    this.sim.computeCrimeMap();
    this.sim.rebuildTrips();
    this.cars.update(0);
    this.history.refreshHomes();
    if (this.squirrels && !visitIntact(this.world, this.squirrels)) endVisit(this, 'removed');
    this.emit({ type: 'changed' });
  }

  // ---- Undo / redo -------------------------------------------------------

  // On each stack the next edit is at the top. A simulation event makes its last matching
  // edit and all edits below that one unreachable, but doesn't block newer independent work.
  private seal(touches: (edit: Edit) => boolean): void {
    for (const stack of [this.undoStack, this.redoStack]) {
      const last = stack.findLastIndex(touches);
      if (last >= 0) stack.splice(0, last + 1);
    }
  }

  sealBuilding(id: number): void {
    this.seal(e => e.added.some(b => b.id === id) || e.removed.some(b => b.id === id));
  }

  sealTree(tile: number): void {
    this.seal(e => e.tiles.some(([i]) => i === tile));
  }

  undo(): boolean { return this.replay('undo'); }
  redo(): boolean { return this.replay('redo'); }

  // Each placement edit adds one type, even for a rectangle. Undoing a
  // demolition restores existing buildings and is not a new purchase.
  get redoLock(): string { return buildingLock(this.redoStack.at(-1)?.added[0]?.type, this); }

  private replay(type: 'undo' | 'redo'): boolean {
    const undo = type === 'undo';
    const source = undo ? this.undoStack : this.redoStack, target = undo ? this.redoStack : this.undoStack;
    const edit = source.at(-1);
    if (!edit) return false;
    const lock = undo ? '' : this.redoLock;
    if (lock) { this.refuse(lock, 'warn'); return false; }
    if (!undo && !this.affords(edit.paid)) {
      this.refuse(`Not enough money: that costs ${fmtMoney(edit.paid)}`, 'bad');
      return false;
    }
    const conflict = applyEdit(this.world, this.fires.trees, edit, undo);
    if (conflict) {
      source.length = 0;
      this.refuse(`Can't ${type}: ${conflict}`, 'warn');
      return false;
    }
    source.pop();
    target.push(edit);
    const change = undo ? edit.paid : 0 - edit.paid;
    this.funds += change;
    this.publishAfter(() => {
      this.emit({ type, change });
      this.afterChange();
    });
    this.emit({ type: 'sound', name: 'click' });
    return true;
  }
}

// Tiles of an L-shaped path: along the dominant axis first, then the other.
function lPath(sx: number, sy: number, ex: number, ey: number): Tile[] {
  const pts: Tile[] = [];
  const xFirst = Math.abs(ex - sx) >= Math.abs(ey - sy);
  const stepX = Math.sign(ex - sx), stepY = Math.sign(ey - sy);
  let x = sx, y = sy;
  pts.push([x, y]);
  if (xFirst) {
    while (x !== ex) { x += stepX; pts.push([x, y]); }
    while (y !== ey) { y += stepY; pts.push([x, y]); }
  } else {
    while (y !== ey) { y += stepY; pts.push([x, y]); }
    while (x !== ex) { x += stepX; pts.push([x, y]); }
  }
  return pts;
}

function randomTreeDeco(random: () => number): number {
  const r = random();
  const species = r < 0.35 ? 0 : r < 0.8 ? 1 : r < 0.92 ? 2 : 3;
  return treeDecoValue(1 + Math.floor(random() * 3), species, random() < 0.5 ? 0 : 1);
}

// Steps of ground moved by a list of corner changes [x, y, height, ...].
function heightSteps(world: World, changes: number[]): number {
  const m = world.n + 1;
  let steps = 0;
  for (let i = 0; i < changes.length; i += 3) steps += Math.abs(changes[i + 2] - world.h[changes[i + 1] * m + changes[i]]);
  return steps;
}

// Tiles that touch any changed corner, for previews.
function changedTiles(world: World, changes: number[]): MarkedTile[] {
  const n = world.n, seen = new Set<number>(), out: MarkedTile[] = [];
  for (let i = 0; i < changes.length; i += 3) {
    for (let dy = -1; dy <= 0; dy++) {
      for (let dx = -1; dx <= 0; dx++) {
        const x = changes[i] + dx, y = changes[i + 1] + dy;
        if (x < 0 || y < 0 || x >= n || y >= n || seen.has(y * n + x)) continue;
        seen.add(y * n + x);
        out.push([x, y, true]);
      }
    }
  }
  return out;
}
