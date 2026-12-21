import { BT, BUILDINGS, HEIGHT_STEP, LAND_Z, SIM_STEP, TERRAIN, TICKS_PER_MONTH, ZK } from '../../core/config.js';
import { COMPLAINT_MONTHS, exposedHomes, occupied, riotHome, working, type District } from '../../core/street.ts';
import { groundZ } from '../../core/terrain.js';
import type { Building, Town } from '../../core/town.ts';
import { rotX, rotY } from '../../core/util.js';
import type { BuildingAppearance } from '../appearance.ts';
import type { BuildingTreatment } from '../building-art.ts';
import type { ViewRange } from '../farms/farm-driver.ts';
import type { FrameList } from '../frame.ts';
import { FACTORY_SMOKE } from '../sprites.js';
import { millingCrowd, type CrowdSpec } from './crowd.ts';
import { complaintsTreatment, furnaceTreatment, loftTreatment } from './facades.ts';
import { MatchDayFans } from './match-day.ts';
import { Motion } from './motion.ts';
import { delivery, Errands, type Delivery, type Path, type Roof } from './routes.ts';
import { SquirrelScene } from './squirrel-visit.ts';
import { StreetArt, type StreetFrame, type StreetHost } from './street-art.ts';

const MONTH = TICKS_PER_MONTH * SIM_STEP;
const REACH = BUILDINGS[BT.FACTORY].effects.radius + 3;
interface Game { town: Town; appearance: BuildingAppearance; nightFactor(): number }
interface Loft { home: Building; moved: number; walk: Path | null }
interface Block {
  factory: Building;
  candidates: Roof[];
  plume: { x: number; y: number; z: number; roofs: Roof[] };
  smokeAt: number;
  office: Building | null;
  opened: number;
  run: Delivery | null;
}

// Prefer pavement beside the least happy occupied home. If that spot is behind
// a tower, look a little farther along the street. Residents can still gather on
// open land after a road is cut. Nothing here starts a real fire or blocks a car.
function gathering(game: Game, home: Building, rot: number): CrowdSpec {
  const { world, sim } = game.town;
  const cx = home.x + home.size / 2, cy = home.y + home.size / 2;
  const dx = rot === 0 || rot === 1 ? 1 : -1, dy = rot === 0 || rot === 3 ? 1 : -1;
  let best = Infinity, x = home.x, y = home.y;
  for (let ty = home.y - 3; ty < home.y + home.size + 3; ty++) {
    for (let tx = home.x - 3; tx < home.x + home.size + 3; tx++) {
      if (!world.inside(tx, ty)) continue;
      const i = world.idx(tx, ty);
      if (world.bld[i] || (!world.road[i] && world.terrain[i] === TERRAIN.WATER)) continue;
      let cost = Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy) + (world.road[i] ? 0 : world.deco[i] ? 8 : 3);
      if (cost >= best) continue;
      const z = groundZ(world, tx + 0.5, ty + 0.5);
      for (let step = 1; step <= 10; step++) {
        const front: Building | null = world.buildingAt(tx + dx * step, ty + dy * step);
        if (front && LAND_Z + front.base * HEIGHT_STEP + game.appearance.top(front) > z + step / (2 * ZK)) {
          cost += 10;
          break;
        }
      }
      if (cost < best) { x = tx; y = ty; best = cost; }
    }
  }
  return { x: x + 0.5, y: y + 0.5, facing: Math.atan2(cy - y - 0.5, cx - x - 0.5),
    count: Math.min(14, sim.figures.pop), spread: 0.43, seed: world.idx(x, y), target: { x: cx, y: cy } };
}

// A projection, not another simulation. Rebuild geometry on map changes and
// check the small set of potential participants at ticks. Ordinary frames just
// sample the cached routes, pooled figures and billows at the town's own time.
// Match-day fans (match-day.ts) and a squirrel visit (squirrel-visit.ts) share
// the same pool and street art.
export class StreetDriver implements StreetHost {
  private readonly game: Game;
  private readonly art: StreetArt;
  private readonly motion = new Motion();
  private readonly fans = new MatchDayFans();
  private readonly squirrels = new SquirrelScene();
  private world?: Town['world'];
  private version = -1;
  private tick = -1;
  private smokeVersion = -1;
  private figures?: Town['sim']['figures'];
  private history?: District[];
  private readonly districts = new Map<number, District>();
  private readonly blocks: Block[] = [];
  private readonly lofts: Loft[] = [];
  private readonly stacks = new Set<number>();
  private treatments = new Map<Building, BuildingTreatment>();
  private expires = Infinity;
  private riotSite: Building | null = null;
  private crowd: CrowdSpec | null = null;
  private rot = -1;
  private range!: ViewRange;
  private drawing = false;

  constructor(game: Game) {
    this.game = game;
    this.art = new StreetArt(this);
    game.town.on(e => {
      if (e.type === 'news' && (e.item.kind === 'fire' || e.item.kind === 'extinguished')) this.tick = -1;
    });
  }

  get time(): number { return this.game.town.sim.tick * SIM_STEP + this.game.town.simAcc; }
  get count(): number { return this.drawing ? this.art.count : 0; }
  nightFactor(): number { return this.game.nightFactor(); }
  groundAt(x: number, y: number): number { return groundZ(this.game.town.world, x, y); }
  covers(x: number, y: number): boolean { return this.stacks.has(this.game.town.world.idx(x, y)); }

  prepare(n: number, rot: number, range: ViewRange): void {
    this.sync(rot);
    this.rot = rot;
    this.range = range;
    const town = this.game.town, time = this.time;
    this.fans.track(town, time);
    this.squirrels.track(town, time);
    this.drawing = !!this.crowd || !!this.stacks.size || this.fans.active || this.squirrels.active;
    if (this.drawing) this.art.prepare(n, rot, range);
  }

  emit(list: FrameList, d: number): void {
    if (this.drawing) this.art.emit(list, d);
  }

  has(d: number): boolean { return this.drawing && this.art.has(d); }

  emitUntil(list: FrameList, d: number, order: number): void {
    if (this.drawing) this.art.emitUntil(list, d, order);
  }

  private survey(town: Town): void {
    const fresh = town.world !== this.world;
    const before = new Map<number, number>();
    if (!fresh) for (const b of this.blocks) if (b.plume.roofs.length) before.set(b.factory.id, b.smokeAt);
    this.blocks.length = 0;
    for (const factory of town.world.buildings.values()) {
      if (factory.type !== BT.FACTORY) continue;
      const homes = exposedHomes(town, factory);
      if (!homes.length) continue;
      const x = factory.x + FACTORY_SMOKE[0], y = factory.y + FACTORY_SMOKE[1];
      const z = LAND_Z + factory.base * HEIGHT_STEP + FACTORY_SMOKE[2];
      const candidates = homes.map(home => {
        const hx = home.x + home.size / 2, hy = home.y + home.size / 2;
        return { home, x: hx, y: hy, z: LAND_Z + home.base * HEIGHT_STEP + this.game.appearance.top(home),
          poll: Math.min(1, town.sim.maps!.poll[town.sim.centre(home)]), distance: Math.hypot(hx - x, hy - y) };
      });
      // A district may already have been occupied for months before its first
      // draw. Loading or moving the camera must not restart the stack.
      const known = this.districts.get(factory.id)?.homes.length;
      this.blocks.push({ factory, candidates, plume: { x, y, z, roofs: [] },
        smokeAt: before.get(factory.id) ?? (known ? 0 : this.time), office: null, opened: 0, run: null });
    }
    this.world = town.world;
    this.version = town.world.version;
  }

  private sync(rot: number): void {
    const { town } = this.game, { sim, world, street } = town;
    const edited = world !== this.world || world.version !== this.version;
    let changed = edited || this.time >= this.expires;
    const freshSmoke = this.smokeVersion !== sim.smokeVersion;
    if (!changed && !freshSmoke && rot === this.rot && this.tick === sim.tick && this.figures === sim.figures &&
        this.history === street.blocks) return;
    if (this.history !== street.blocks) {
      this.history = street.blocks;
      this.districts.clear();
      for (const h of street.blocks) this.districts.set(h.factoryId, h);
      changed = true;
    }
    if (edited) this.survey(town);
    if (!edited && freshSmoke) {
      for (const block of this.blocks) for (const roof of block.candidates) {
        roof.poll = Math.min(1, sim.maps!.poll[sim.centre(roof.home)]);
      }
    }
    this.smokeVersion = sim.smokeVersion;
    this.tick = sim.tick;
    this.figures = sim.figures;
    for (const b of this.blocks) {
      const roofs = b.plume.roofs, old = roofs.length;
      let n = 0, different = false;
      if (working(b.factory, sim.figures)) {
        for (const roof of b.candidates) {
          if (!occupied(roof.home)) continue;
          if (roofs[n] !== roof) { roofs[n] = roof; different = true; }
          n++;
        }
      }
      if (!n) b.smokeAt = Infinity;
      if (n && !Number.isFinite(b.smokeAt)) b.smokeAt = this.time;
      roofs.length = n;
      const visit = this.districts.get(b.factory.id)?.complaints;
      const opened = visit ? visit.opened * MONTH : 0;
      const office = visit && n && this.time < opened + COMPLAINT_MONTHS * MONTH
        ? world.buildings.get(visit.officeId) : null;
      const counter = office?.type === BT.OFFICE && office.comp === b.factory.comp && working(office, sim.figures) ? office : null;
      // Occupancy moves the smoke, not a truck already on its way to the office.
      if (different || old !== n) changed = true;
      if (b.office !== counter) {
        b.office = counter;
        b.opened = opened;
        b.run = counter ? delivery(town, b.factory, counter, roofs) : null;
        changed = true;
      }
    }
    if (changed) this.bind(town);
    const site = street.riot ? riotHome(town) : null;
    if (edited || site !== this.riotSite || rot !== this.rot) {
      this.riotSite = site;
      this.crowd = site && gathering(this.game, site, rot);
    }
    if (this.crowd) this.crowd.count = Math.min(14, sim.figures.pop);
  }

  private bind(town: Town): void {
    const next = new Map<Building, BuildingTreatment>(), { appearance } = this.game;
    this.expires = Infinity;
    this.stacks.clear();
    this.lofts.length = 0;
    let errands: Errands | undefined;
    for (const b of this.blocks) {
      if (!b.plume.roofs.length) continue;
      this.stacks.add(town.world.idx(b.factory.x, b.factory.y));
      if (b.run && this.time >= b.opened + b.run.close) b.run = null;
      if (b.run && b.office) {
        this.expires = Math.min(this.expires, b.opened + b.run.close);
        next.set(b.office, complaintsTreatment(b.run.counter.side));
        next.set(b.factory, furnaceTreatment(b.run.furnace.side));
      }
      const district = this.districts.get(b.factory.id);
      if (!district?.firstLoft) continue;
      let first = Infinity, sign: Building | undefined;
      for (const h of district.homes) {
        if (!h.moved) continue;
        const home: Building | undefined = town.world.buildings.get(h.homeId);
        if (!home || !occupied(home)) continue;
        if (h.moved < first) { first = h.moved; sign = home; }
        next.set(home, loftTreatment(home.type, false));
        errands ??= new Errands(town);
        this.lofts.push({ home, moved: h.moved * MONTH, walk: errands.walk(home) });
      }
      if (sign) next.set(sign, loftTreatment(sign.type, true));
    }
    for (const home of this.treatments.keys()) {
      if (!next.has(home) && town.world.buildings.get(home.id) === home) appearance.setTreatment(home, null);
    }
    for (const [home, treatment] of next) {
      if (this.treatments.get(home) !== treatment) appearance.setTreatment(home, treatment);
    }
    this.treatments = next;
  }

  sample(frame: StreetFrame): void {
    const { motion, range, rot } = this, n = this.game.town.world.n, time = frame.time;
    motion.begin();
    for (let i = 0; i < this.blocks.length; i++) {
      const { plume, run, opened, smokeAt } = this.blocks[i];
      if (!plume.roofs.length) continue;
      const t = time - opened;
      if (run) {
        motion.neighbors(run, t);
        motion.truck(run, t);
      }
      const a = rotX(rot, n, plume.x, plume.y), b = rotY(rot, n, plume.x, plume.y);
      if (a >= range.a0 - REACH && a <= range.a1 + REACH && b >= range.b0 - REACH && b <= range.b1 + REACH) {
        frame.plume(plume, run ? t - run.tip : -1, time - smokeAt);
      }
    }
    for (let i = 0; i < this.lofts.length; i++) {
      const loft = this.lofts[i];
      motion.artist(loft.home, loft.walk, time - loft.moved);
    }
    if (this.crowd) {
      millingCrowd(this.crowd, time, motion);
      motion.add('fire', this.crowd.x + 0.34, this.crowd.y - 0.28);
    }
    const town = this.game.town;
    this.fans.sample(town, time, motion);
    this.squirrels.sample(town, time, motion);
    frame.addAll(motion.items, motion.count);
  }
}
