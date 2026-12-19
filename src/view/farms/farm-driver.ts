/* The farm art's driver for the game (3.3): it shows the farms at work from the town's own records
   and events, so that the renderer only has to ask it what to draw. It listens to the town and
   - sends a sheep farm's flock out on each flock event, along the roads to the partner's door and
     home again with the item on the lead sheep's back (flock.ts);
   - plays a farm's change of use when its building record turns into what it became: dust over
     the plot, the sheep scattering, and the new building growing in behind the dust (transform.ts);
   - runs a Space Center's launch on each launch event (space-center.ts);
   - turns each farm building's gate, or its front, toward a road (flock.ts roadFacing).
   Like the town's cues, all of this is only a picture: nothing is saved, nothing is awarded, and
   any of it can be dropped (a cut road, a demolished partner, a new town) without changing the
   town. Trips run on game time, pausing and speeding up with the game as cars do. Changes,
   launches and effects run on the town's real-time clock, as dust, growth and fires do.

   The game's side:
   - main.js: `this.farms = new FarmDriver(this)` once the particles exist, and
     `this.farms.update(dt * speed)` just after `this.town.update(dt, speed)`.
   - scene.ts: a building's look is `farms.look(bl) || buildingLook(bl)`, and a farm building's
     vertical scale `farms.scaleY(bl)`, both 0 or the usual growth for other buildings. Call
     `farms.prepare(N, rot, range)` before the diagonals and `farms.emit(list, d)` after each
     diagonal's buildings, for the effects over the farms and the sheep on the roads.
   - render.js: multiply each street light's alpha by `farms.streetLight(a, b, rot, N)`, take a farm
     building's shadows, top and picking boxes from shadowShapes, top and viewBoxes, and its
     placement ghost from ghostLook. ui.js: farm thumbnails from farmTypeIcon. */
import { BUILDINGS, HEIGHT_STEP, LAND_Z } from '../../core/config.js';
import { LIGHT_DARK, LIGHT_LIT, lookSize, viewKey } from '../../core/look.ts';
import { groundZ } from '../../core/terrain.js';
import { clamp, rotRectX, rotRectY, rotX, rotY, unrotX, unrotY } from '../../core/util.js';
import { DIRS } from '../../core/world.js';
import { DUST, FLAME, GLOW, SMOKE, SOOT, type FrameList } from '../frame.ts';
import { farmArt, farmIcon, farmLook, farmShadowShapes, farmTop, farmViewBoxes } from './farm-sprites.ts';
import {
  dealTime, exitTiles, findRoute, planTrip, roadFacing, sampleTrip, tilesBeside, tripDuration, type SheepState, type Trip,
} from './flock.ts';
import { itemArtFor } from './items.ts';
import { ART, STAGE, type FxItem } from './model.ts';
import { flockSize } from './sheep-farm.ts';
import { sheepLook } from './sheep.ts';
import { CHANGE, changeDust, planChange, sampleChange, type Change } from './transform.ts';

// What the driver reads of a building record (Building in src/core/town.ts).
export interface FarmSite {
  readonly id: number;
  readonly type: number;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly base: number;                       // foundation height in steps
  readonly occ: number;                        // workers: a farm building runs when above 0
  readonly born: number;                       // town clock when placed
  readonly farm?: { readonly stage: number };  // a farm's growth; none after it changes
}

export interface FarmWorld {
  readonly n: number;
  readonly version: number;                    // bumped on every change to buildings and roads
  readonly buildings: ReadonlyMap<number, FarmSite>;
  hasRoad(x: number, y: number): boolean;
}

// The town's flock and launch events, as far as the driver reads them.
export interface FlockCue { readonly farmId: number; readonly partnerId: number; readonly itemId: string }
export interface TownCue { readonly type: string; readonly trip?: FlockCue; readonly siteId?: number }

export interface FarmTown {
  readonly world: FarmWorld;
  readonly clock: number;                      // real-time seconds, running while paused
  on(listener: (e: TownCue) => void): unknown;
}

// The game's particles (src/view/particles.js): dust puffs, drawn in front of an anchor building.
export interface DustSink {
  add(kind: 'dust', x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number,
    grow: number, a: number, life: number, anchor: FarmSite | null): unknown;
}

// The game shell (the Game object in src/main.js).
export interface FarmGame {
  readonly town: FarmTown;
  readonly particles: DustSink;
  nightFactor(): number;                       // 0 by day, 1 at night
}

export interface DriverOptions {
  // The farm art for a building type, 0 for other buildings (default: catalogArt).
  artOf?: (type: number) => number;
  // The ground's height under a world point (default: the terrain's groundZ).
  groundAt?: (world: FarmWorld, x: number, y: number) => number;
}

// The visible tiles in view coordinates, as Scene gets them.
export interface ViewRange { readonly a0: number; readonly a1: number; readonly b0: number; readonly b1: number }

const FOCUS_ART: Readonly<Record<string, number>> = {
  crop: ART.CROP_FARM, livestock: ART.LIVESTOCK_FARM, sheep: ART.SHEEP_FARM,
};
const OUTCOME_ART: Readonly<Record<string, number>> = {
  wool_mill: ART.WOOL_MILL, petting_farm: ART.PETTING_FARM, casino: ART.CASINO,
  studio: ART.STUDIO, space_center: ART.SPACE_CENTER, lab: ART.LAB,
};

// The farm art for a building type, from the catalog: a farm's focus, or what a farm became; 0 for
// other buildings. It doesn't read the catalog's `art`, so stand-ins there don't matter here.
export function catalogArt(type: number): number {
  const def: { readonly kind?: string; readonly focus?: string; readonly outcome?: string } | undefined = BUILDINGS[type];
  if (!def) return 0;
  if (def.kind === 'farm') return FOCUS_ART[def.focus ?? ''] ?? 0;
  if (def.kind === 'outcome') return OUTCOME_ART[def.outcome ?? ''] ?? 0;
  return 0;
}

// The toolbar and inspector picture of a farm building type (as sprites.js buildingIcon), or null.
export function farmTypeIcon(type: number, px: number, artOf = catalogArt): ReturnType<typeof farmIcon> | null {
  const art = artOf(type);
  return art ? farmIcon(art, BUILDINGS[type].size, px) : null;
}

// A new building's grow-in, as scene.ts eases it (a copy: scene.ts doesn't export it).
function growth(age: number): number {
  if (age >= 0.45) return 1;
  const t = clamp(age / 0.45, 0, 1), c1 = 1.70158, c3 = c1 + 1;
  return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

const FX_KIND = { smoke: SMOKE, dust: DUST, soot: SOOT, flame: FLAME, glow: GLOW } as const;
const FADE_FROM = 0.3, FADE_OVER = 1.2;   // seconds: a building's effects fade in after it appears

// net: the road network the building trades on; rest: its settled look (restingLook).
interface Site { record: FarmSite; art: number; facing: number; net: number; rest: number; reshapedAt: number }
interface Run {
  readonly farm: FarmSite; readonly partner: FarmSite; readonly facing: number;
  readonly route: readonly (readonly [number, number])[]; readonly trip: Trip;
  t: number; dealt: boolean;
}
interface Changing { readonly site: FarmSite; readonly from: number; readonly start: number; readonly plan: Change }
interface Mover { a: number; b: number; z: number; key: number; alpha: number }
class Row {
  sites: Site[] = [];
  nSites = 0;
  movers: Mover[] = [];
  nMovers = 0;
}

export class FarmDriver {
  private readonly game: FarmGame;
  private readonly artOf: (type: number) => number;
  private readonly groundAt: (world: FarmWorld, x: number, y: number) => number;
  private readonly arts = new Map<number, number>();         // building type -> art, cached
  private world: FarmWorld | null = null;
  private version = -1;
  private readonly sites = new Map<number, Site>();         // farm buildings by id
  private readonly labs: Site[] = [];                        // those that dim street lights
  private readonly trips = new Map<number, Run>();          // by farm id
  private readonly changes = new Map<number, Changing>();   // by site id
  private readonly launches = new Map<number, number>();    // site id -> clock at its last launch
  // Road networks, labeled as sim.js labels them: a network per road tile (-1 elsewhere), and sizes.
  private nets = new Int32Array(0);
  private netsVersion = -1;
  private readonly netSizes: number[] = [];
  private stack = new Int32Array(0);
  private reshaped = -1;                                     // world version when a settled look last changed
  // The frame being drawn (prepare).
  private readonly rows: Row[] = [];
  private N = 0;
  private rot = 0;
  private night = 0;
  private clock = 0;
  private readonly sheep: SheepState[] = [];
  private readonly fx: FxItem[] = [];

  constructor(game: FarmGame, options: DriverOptions = {}) {
    this.game = game;
    this.artOf = options.artOf ?? catalogArt;
    this.groundAt = options.groundAt ?? groundZ;
    game.town.on((e) => this.cue(e));
  }

  // A town event. The driver subscribes itself; this is public for games that relay events.
  cue(e: TownCue): void {
    if (e.type === 'flock' && e.trip) this.flock(e.trip);
    else if (e.type === 'launch' && e.siteId !== undefined) this.launch(e.siteId);
  }

  // Moves the trips on by gameDt seconds of game time (0 while paused) and ends what is over.
  update(gameDt: number): void {
    const world = this.sync(), clock = this.game.town.clock;
    for (const [id, run] of this.trips) {
      run.t += gameDt;
      if (!run.dealt && run.t >= dealTime(run.trip)) {
        run.dealt = true;
        const [x, y] = run.trip.door;
        this.dust(x - 0.25, y - 0.25, 0.5, this.groundAt(world, x, y) + 0.05, 10, false, null);
      }
      if (run.t >= tripDuration(run.trip)) this.trips.delete(id);
    }
    for (const [id, c] of this.changes) if (clock - c.start >= CHANGE.END) this.changes.delete(id);
  }

  // ---- What the scene asks ---------------------------------------------------------------------

  // A farm building's look this frame (its art, size, stage and facing), or 0 for other buildings.
  look(bl: FarmSite): number {
    const s = this.site(bl);
    if (!s) return 0;
    const clock = this.game.town.clock, c = this.changes.get(bl.id);
    // Until the dust is thick, the plot still shows the farm it was.
    if (c && clock - c.start < CHANGE.SWAP) {
      return farmLook(c.from, bl.size, Math.min(STAGE.GROWN, farmArt(c.from).looks.length - 1), s.facing);
    }
    return farmLook(s.art, bl.size, this.stage(bl, s, clock), s.facing);
  }

  // A building's vertical scale this frame: its growth in, and a farm building's beat.
  scaleY(bl: FarmSite): number {
    const s = this.site(bl), clock = this.game.town.clock;
    if (!s) return growth(clock - bl.born);
    const c = this.changes.get(bl.id);
    if (c && clock - c.start < CHANGE.SWAP) return 1;
    const art = farmArt(s.art), beat = art.squash && bl.occ > 0 ? art.squash(clock, bl.size) : 1;
    return growth(this.age(bl, clock)) * beat;
  }

  // Sorts this frame's farm effects and sheep onto the view diagonals they're drawn on. Call it once
  // a frame, before emit.
  prepare(N: number, rot: number, r: ViewRange): void {
    const world = this.sync(), clock = this.game.town.clock, rows = this.rows;
    this.N = N; this.rot = rot; this.clock = clock;
    this.night = this.game.nightFactor();
    while (rows.length < 2 * N - 1) rows.push(new Row());
    for (const row of rows) row.nSites = row.nMovers = 0;
    // Effects go over a farm building on its frontmost diagonal, as its smoke and flames do.
    for (const s of this.sites.values()) {
      const b = s.record;
      if (!farmArt(s.art).fx) continue;
      const a = rotRectX(rot, N, b.x, b.y, b.size), bb = rotRectY(rot, N, b.x, b.y, b.size);
      if (a + b.size <= r.a0 || a > r.a1 || bb + b.size <= r.b0 || bb > r.b1) continue;
      const row = rows[a + bb + 2 * (b.size - 1)];
      if (row) row.sites[row.nSites++] = s;
    }
    for (const run of this.trips.values()) {
      const n = sampleTrip(run.trip, run.t, this.sheep);
      for (let i = 0; i < n; i++) this.addSheep(world, this.sheep[i], run.farm);
    }
    for (const c of this.changes.values()) {
      const n = sampleChange(c.plan, clock - c.start, this.sheep);
      for (let i = 0; i < n; i++) this.addSheep(world, this.sheep[i], c.site);
    }
  }

  // The effects over the farm buildings fronting diagonal d, then the sheep on it.
  emit(list: FrameList, d: number): void {
    const row = this.rows[d];
    if (!row) return;
    for (let i = 0; i < row.nSites; i++) this.emitFx(list, row.sites[i], d);
    for (let i = 0; i < row.nMovers; i++) {
      const m = row.movers[i];
      list.sprite(m.key, LIGHT_DARK, m.a - 0.5, m.b - 0.5, m.z, d, m.alpha);
    }
  }

  // A multiplier for a street light's glow at view tile point (a, b): staffed labs nearby make the
  // lights sag and stutter. 1 for most lights.
  streetLight(a: number, b: number, rot: number, N: number): number {
    this.sync();
    if (!this.labs.length) return 1;
    const x = unrotX(rot, N, a, b), y = unrotY(rot, N, a, b), clock = this.game.town.clock;
    let m = 1;
    for (const s of this.labs) {
      const bl = s.record, fade = this.fade(bl, clock);
      if (bl.occ <= 0 || fade <= 0) continue;
      const k = farmArt(s.art).streetLights!(clock, x - bl.x - bl.size / 2, y - bl.y - bl.size / 2, this.game.nightFactor());
      m *= 1 - fade * (1 - k);
    }
    return m;
  }

  // A farm building's settled look, for what is cached until the town changes (shadows, picking):
  // no flock out, no event under way and no change in progress. 0 for other buildings.
  restingLook(bl: FarmSite): number {
    const s = this.site(bl);
    return s ? s.rest : 0;
  }

  // Growth, conversion and turning the gate can change a cached shadow without
  // changing any building ID. Report the affected footprints to both zoom caches.
  reshapedSince(version: number, visit?: (site: FarmSite) => void): boolean {
    this.sync();
    if (this.reshaped <= version) return false;
    if (visit) for (const site of this.sites.values()) if (site.reshapedAt > version) visit(site.record);
    return true;
  }

  // Shadow polygons, picking boxes and top height of a farm building, as sprites.js gives them for
  // the others; null for other buildings.
  shadowShapes(bl: FarmSite, rot: number): number[][][] | null {
    const look = this.restingLook(bl);
    return look ? farmShadowShapes(look, rot) : null;
  }

  viewBoxes(bl: FarmSite, rot: number): number[][] | null {
    const look = this.restingLook(bl);
    return look ? farmViewBoxes(look, rot) : null;
  }

  top(bl: FarmSite): number | null {
    const look = this.restingLook(bl);
    return look ? farmTop(look) : null;
  }

  // The look of a farm building about to be placed at (x, y), for the placement ghost: a new plot,
  // already facing the road it would face. 0 for other buildings.
  ghostLook(type: number, x: number, y: number, size: number): number {
    const art = this.artFor(type);
    if (!art) return 0;
    const world = this.sync();
    this.label(world);
    return farmLook(art, size, STAGE.NEW, roadFacing({ x, y, size }, this.onNet(world, this.netBeside(world, x, y, size))));
  }

  // ---- The town's cues -------------------------------------------------------------------------

  private flock(cue: FlockCue): void {
    const world = this.sync();
    const farm = world.buildings.get(cue.farmId), partner = world.buildings.get(cue.partnerId);
    if (!farm || !partner || this.trips.has(farm.id) || this.changes.has(farm.id)) return;
    const s = this.sites.get(farm.id);
    // A farm that has just changed plays its change instead (see scan).
    if (!s || s.record !== farm || s.art !== ART.SHEEP_FARM) return;
    const isRoad = (x: number, y: number) => world.hasRoad(x, y);
    const fp = { x: farm.x, y: farm.y, size: farm.size, facing: s.facing };
    const route = findRoute(world.n, isRoad, exitTiles(fp, this.onNet(world, s.net)), tilesBeside(partner));
    if (!route) return;
    const trip = planTrip({ farm: fp, partner, route, count: flockSize(farm.size), item: itemArtFor(cue.itemId) });
    this.trips.set(farm.id, { farm, partner, facing: s.facing, route, trip, t: 0, dealt: false });
  }

  private launch(siteId: number): void {
    this.sync();
    const s = this.sites.get(siteId), event = s && farmArt(s.art).event, clock = this.game.town.clock;
    if (!event) return;
    const last = this.launches.get(siteId);
    if (last !== undefined && clock - last < event.length) return;   // still flying
    this.launches.set(siteId, clock);
  }

  // ---- Keeping up with the town ----------------------------------------------------------------

  // The town's current world, after catching up with any change to it (cheap when there is none).
  private sync(): FarmWorld {
    const world = this.game.town.world;
    if (world !== this.world) {
      // A new or reloaded town: nothing carries over.
      this.world = world;
      this.version = -1;
      this.netsVersion = -1;
      this.reshaped = -1;
      this.sites.clear();
      this.trips.clear();
      this.changes.clear();
      this.launches.clear();
    }
    if (world.version !== this.version) this.scan(world);
    return world;
  }

  // The driver's record of a farm building, current with the town, or undefined for others.
  private site(bl: FarmSite): Site | undefined {
    this.sync();
    const s = this.sites.get(bl.id);
    return s && s.record === bl ? s : undefined;
  }

  private artFor(type: number): number {
    let art = this.arts.get(type);
    if (art === undefined) this.arts.set(type, art = this.artOf(type));
    return art;
  }

  // Labels the road networks for this world version, as sim.js buildNetwork does: tiles in order,
  // each new network flooded across its four neighbors.
  private label(world: FarmWorld): void {
    if (this.netsVersion === world.version) return;
    this.netsVersion = world.version;
    const n = world.n, len = n * n, sizes = this.netSizes;
    if (this.nets.length !== len) { this.nets = new Int32Array(len); this.stack = new Int32Array(len); }
    const nets = this.nets.fill(-1), stack = this.stack;
    sizes.length = 0;
    for (let s = 0; s < len; s++) {
      if (nets[s] >= 0 || !world.hasRoad(s % n, (s / n) | 0)) continue;
      const id = sizes.length;
      let top = 0, size = 0;
      nets[s] = id;
      stack[top++] = s;
      while (top) {
        const i = stack[--top], x = i % n, y = (i / n) | 0;
        size++;
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy, j = ny * n + nx;
          if (nx < 0 || ny < 0 || nx >= n || ny >= n || nets[j] >= 0 || !world.hasRoad(nx, ny)) continue;
          nets[j] = id;
          stack[top++] = j;
        }
      }
      sizes.push(size);
    }
  }

  // The network a building at (x, y) trades on: the largest beside it, ties to the first found in
  // sim.js's order (north, south, west and east of each column and row). -1 with no road beside it.
  private netBeside(world: FarmWorld, x: number, y: number, s: number): number {
    const n = world.n, nets = this.nets, sizes = this.netSizes;
    let best = -1;
    for (let i = 0; i < s; i++) {
      for (let k = 0; k < 4; k++) {
        const tx = k === 0 || k === 1 ? x + i : k === 2 ? x - 1 : x + s, ty = k === 0 ? y - 1 : k === 1 ? y + s : y + i;
        if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
        const net = nets[ty * n + tx];
        if (net >= 0 && (best < 0 || sizes[net] > sizes[best])) best = net;
      }
    }
    return best;
  }

  // Whether a tile is a road on network `net`.
  private onNet(world: FarmWorld, net: number): (x: number, y: number) => boolean {
    const n = world.n, nets = this.nets;
    return (x, y) => net >= 0 && x >= 0 && y >= 0 && x < n && y < n && nets[y * n + x] === net;
  }

  // Looks the farm buildings over after the town changed: where they face, what has become
  // something else, and what the trips, changes and launches under way still have to go on.
  private scan(world: FarmWorld): void {
    this.version = world.version;
    const clock = this.game.town.clock;
    for (const [id, s] of this.sites) if (world.buildings.get(id) !== s.record) this.sites.delete(id);
    this.labs.length = 0;
    for (const b of world.buildings.values()) {
      const art = this.artFor(b.type);
      if (!art) { this.sites.delete(b.id); continue; }
      this.label(world);
      // The gate faces the network the town trades on from this plot, as sim.js picks it.
      const net = this.netBeside(world, b.x, b.y, b.size), facing = roadFacing(b, this.onNet(world, net));
      const old = this.sites.get(b.id);
      if (old && old.art !== art) this.startChange(b, old.art, clock);
      const s = old || { record: b, art, facing, net, rest: 0, reshapedAt: -1 };
      s.art = art;
      s.facing = facing;
      s.net = net;
      const look = farmArt(art), rest = farmLook(art, b.size,
        look.eventStage ? look.eventStage(b.size, Infinity) : Math.min(b.farm?.stage ?? 0, look.looks.length - 1), facing);
      if (old && old.rest !== rest) s.reshapedAt = this.reshaped = world.version;
      s.rest = rest;
      this.sites.set(b.id, s);
      if (look.streetLights) this.labs.push(s);
    }
    for (const [id, run] of this.trips) {
      const s = this.sites.get(id);
      if (!s || s.art !== ART.SHEEP_FARM || s.facing !== run.facing || world.buildings.get(run.partner.id) !== run.partner
        || run.route.some(([x, y]) => !world.hasRoad(x, y))) this.trips.delete(id);
    }
    for (const id of this.changes.keys()) if (!this.sites.has(id)) this.changes.delete(id);
    for (const id of this.launches.keys()) {
      const s = this.sites.get(id);
      if (!s || !farmArt(s.art).event) this.launches.delete(id);
    }
  }

  // A farm building turned into something else: drop its trip and play the change.
  private startChange(b: FarmSite, from: number, clock: number): void {
    this.trips.delete(b.id);
    this.changes.set(b.id, { site: b, from, start: clock, plan: planChange(b, b.x * 31 + b.y * 7 + b.size) });
    this.dust(b.x, b.y, b.size, LAND_Z + b.base * HEIGHT_STEP + 0.05, changeDust(b.size), true, b);
  }

  // Puffs of dust over a square, as particles.burst makes them. Big puffs rise higher and last longer,
  // for a farm changing into something else.
  private dust(x: number, y: number, s: number, z: number, count: number, big: boolean, anchor: FarmSite | null): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2, sp = (0.3 + Math.random() * 0.6) * (big ? 1.4 : 1);
      this.game.particles.add('dust', x + Math.random() * s, y + Math.random() * s, z, Math.cos(ang) * sp, Math.sin(ang) * sp,
        (0.4 + Math.random() * 0.5) * (big ? 1.5 : 1), (0.07 + Math.random() * 0.08 * Math.sqrt(s)) * (big ? 1.6 : 1),
        0.25, 0.7, (0.7 + Math.random() * 0.5) * (big ? 1.7 : 1), anchor);
    }
  }

  // ---- Drawing ---------------------------------------------------------------------------------

  private stage(bl: FarmSite, s: Site, clock: number): number {
    const art = farmArt(s.art);
    if (s.art === ART.SHEEP_FARM && this.trips.has(bl.id)) return STAGE.FLOCK_AWAY;
    if (art.eventStage) return art.eventStage(bl.size, this.since(bl.id, clock));
    return Math.min(bl.farm?.stage ?? 0, art.looks.length - 1);
  }

  // Seconds since a site's launch began, or Infinity.
  private since(id: number, clock: number): number {
    const start = this.launches.get(id);
    return start === undefined ? Infinity : clock - start;
  }

  // Seconds a building has shown its current look: since the swap in a change, else since placed.
  private age(bl: FarmSite, clock: number): number {
    const c = this.changes.get(bl.id);
    return c ? clock - c.start - CHANGE.SWAP : clock - bl.born;
  }

  private fade(bl: FarmSite, clock: number): number {
    return clamp((this.age(bl, clock) - FADE_FROM) / FADE_OVER, 0, 1);
  }

  private addSheep(world: FarmWorld, s: SheepState, farm: FarmSite): void {
    const rot = this.rot, N = this.N, a = rotX(rot, N, s.x, s.y), b = rotY(rot, N, s.x, s.y);
    const row = this.rows[Math.floor(a) + Math.floor(b)];
    if (!row) return;
    // In the yard the sheep stand on the farm's foundation; outside, on the ground.
    const yard = s.x >= farm.x && s.x <= farm.x + farm.size && s.y >= farm.y && s.y <= farm.y + farm.size;
    const m = row.movers[row.nMovers] || (row.movers[row.nMovers] = { a: 0, b: 0, z: 0, key: 0, alpha: 0 });
    row.nMovers++;
    m.a = a;
    m.b = b;
    m.z = (yard ? LAND_Z + farm.base * HEIGHT_STEP : this.groundAt(world, s.x, s.y)) + s.z;
    m.key = viewKey(sheepLook(s.dir, s.frame, s.carry), rot);
    m.alpha = s.alpha;
  }

  // A building's effects this frame, turned with its facing and the view, as the preview draws
  // them. Props are small sprites, lit while the building is staffed; the rest are the game's
  // own smoke, dust, soot, flame and glow.
  private emitFx(list: FrameList, s: Site, d: number): void {
    const b = s.record, art = farmArt(s.art), clock = this.clock, fade = this.fade(b, clock);
    if (fade <= 0) return;
    const lights = b.occ > 0, light = lights ? LIGHT_LIT : LIGHT_DARK, rot = this.rot, N = this.N;
    const n = art.fx!({ size: b.size, t: clock, since: this.since(b.id, clock), night: this.night, lights }, this.fx);
    const z0 = LAND_Z + b.base * HEIGHT_STEP;
    for (let i = 0; i < n; i++) {
      const it = this.fx[i];
      const wx = b.x + rotX(s.facing, b.size, it.x, it.y), wy = b.y + rotY(s.facing, b.size, it.x, it.y);
      const a = rotX(rot, N, wx, wy), bb = rotY(rot, N, wx, wy), z = z0 + it.z;
      if (it.kind === 'prop') {
        const look = (it.look & ~3) | ((it.look + s.facing) & 3), sz = lookSize(look);
        list.sprite(viewKey(look, rot), light, a - sz / 2, bb - sz / 2, z, d, it.alpha * fade, it.scaleY);
      } else {
        list.effect(FX_KIND[it.kind], a, bb, z, d, it.alpha * fade, it.radius);
      }
    }
  }
}
