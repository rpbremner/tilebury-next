/* A working example of the street art in the game's own pipeline, for the team attaching it and
   for previews. It is not imported by the game.

   drawFactoryRow builds a small Factory Row town with the game's own tools, then draws a view of
   it through the real pieces: BuildingAppearance with the loft, counter and furnace treatments,
   the real Scene walk with StreetArt.prepare and emit hooked in where the scene calls the farms
   (ExampleAppearance below shows the two calls), a sprite source that sends the street family to
   paintStreetSprite (the branch sprite-cache.ts needs), and the Canvas back end. The ground is a
   plain stand-in for the renderer's. The scripted scene (a line of complainers, the truck tipping
   its forms into the furnace, the mustard cloud and the drifting smoke over the exposed homes, the
   sheet on the line, artists, a riot at Town Hall and a march) stands in for the behavior the
   adaptation will run: it reads the example town but never changes it after building it.

   drawStreetSheet paints every street sprite and facade in all four views by day and night.

   In a page: const town = buildFactoryRow();
              drawFactoryRow(canvas.getContext('2d'), town, { width: 960, height: 640, rot: 0, night: 0, time: 12 }); */
import { BT, BUILDINGS, HEIGHT_STEP, LAND_Z, SIM_STEP, TERRAIN, TICKS_PER_MONTH, ZK } from '../../core/config.js';
import {
  LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, buildingLook, spriteLook, viewKey, viewSprite,
} from '../../core/look.ts';
import { groundZ } from '../../core/terrain.js';
import { Town, type Building } from '../../core/town.ts';
import { clamp, hexRgb, mixRgb, rgbCss, rotRectX, rotRectY, rotX, rotY, smoothstep } from '../../core/util.js';
import { BuildingAppearance, stockArt } from '../appearance.ts';
import { paintBuildingSprite, treatedArt, type BuildingTreatment } from '../building-art.ts';
import { FarmDriver, type ViewRange } from '../farms/farm-driver.ts';
import { findRoute, tilesBeside } from '../farms/flock.ts';
import { CanvasBackend, FrameList, type Context2D, type Sprite, type SpriteSource } from '../frame.ts';
import { HouseDriver } from '../houses/house-sprites.ts';
import { Scene } from '../scene.ts';
import { SpriteCache, pickBucket } from '../sprite-cache.ts';
import { FACTORY_SMOKE, makeFlameSprite, makeGlowSprite, NIGHT_MIX, NIGHT_RGB } from '../sprites.js';
import { millingCrowd, marchingCrowd, type PathLike } from './crowd.ts';
import {
  COUNTER_DOOR, FURNACE_DOOR, complaintsTreatment, doorPoint, furnaceTreatment, loftTreatment, sideHeading, sideToward, type Side,
} from './facades.ts';
import { ItemPool } from './items.ts';
import {
  COSTUMES, ROLE, RIOT_ROLES, TILT_MAX, billowLook, laundryLook, paperLook, personLook, tomatoLook, trashFireLook, truckLook,
} from './looks.ts';
import type { Plume, PlumeRoof } from './smoke.ts';
import { StreetArt, type StreetFrame } from './street-art.ts';
import { ownsStreetLook, paintStreetSprite, type StreetSprite } from './street-sprites.ts';

// ---- The sprite source: street keys to the street painters, the rest to the game's cache --------

// What sprite-cache.ts does once Coordination adds the LOOK_STREET branches (see index.ts).
export class StreetSprites implements SpriteSource {
  readonly base: SpriteCache;
  private readonly byBucket = new Map<number, Map<number, StreetSprite>>();

  constructor(base: SpriteCache) { this.base = base; }

  get(key: number, bucket: number): Sprite {
    if (!ownsStreetLook(spriteLook(key))) return this.base.get(key, bucket);
    let map = this.byBucket.get(bucket);
    if (!map) this.byBucket.set(bucket, map = new Map());
    let s = map.get(key);
    if (!s) map.set(key, s = paintStreetSprite(key, bucket));
    return s;
  }
}

// ---- A Factory Row town, built with the player's tools --------------------------------------

export interface ExampleTown {
  town: Town;
  factory: Building;
  office: Building;
  townHall: Building;
  plume: Plume;
  homes: Building[];          // exposed homes, nearest the stack first
  appearance: ExampleAppearance;
  street: StreetArt;
  furnaceSide: Side;
  counterSide: Side;
  line: RoutePath;            // from the counter's window along the sidewalk toward the homes
  errand: RoutePath | null;   // an artist's walk from the first loft
  march: RoutePath;           // a road the riot marches down
  scene: { time: number; night: number };
}

// The playtest's Path (scripts/factory-row/routes.ts): a polyline with a pose at any distance.
export class RoutePath implements PathLike {
  readonly points: [number, number][];
  readonly lengths: number[] = [0];
  readonly length: number;

  constructor(points: [number, number][]) {
    this.points = points;
    for (let i = 1; i < points.length; i++) {
      this.lengths.push(this.lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    this.length = this.lengths[this.lengths.length - 1];
  }

  pose(distance: number, out: { x: number; y: number; heading: number }, returning = false, offset = 0): void {
    const d = clamp(distance, 0, this.length);
    let i = 1;
    while (i + 1 < this.points.length && this.lengths[i] < d) i++;
    const [x, y] = this.points[i - 1], dx = this.points[i][0] - x, dy = this.points[i][1] - y;
    const len = this.lengths[i] - this.lengths[i - 1] || 1, k = (d - this.lengths[i - 1]) / len;
    out.x = x + k * dx - offset * dy / len;
    out.y = y + k * dy + offset * dx / len;
    out.heading = Math.atan2(dy, dx) + (returning ? Math.PI : 0);
  }
}

// Road tiles to a sidewalk line on the right of travel, as the playtest walked them.
function sidewalk(tiles: readonly (readonly [number, number])[]): [number, number][] {
  return tiles.map(([x, y], i) => {
    const prev = tiles[i - 1] ?? tiles[i], next = tiles[i + 1] ?? tiles[i];
    return [x + 0.5 + 0.36 * Math.sign(next[1] - prev[1]), y + 0.5 - 0.36 * Math.sign(next[0] - prev[0])] as [number, number];
  });
}

// The two G5.3 hooks the street art needs, in the place the scene already calls the farms.
export class ExampleAppearance extends BuildingAppearance {
  street: StreetArt | null = null;
  prepare(n: number, rot: number, range: ViewRange): void {
    super.prepare(n, rot, range);
    this.street?.prepare(n, rot, range);
  }
  emit(list: FrameList, d: number): void {
    super.emit(list, d);
    this.street?.emit(list, d);
  }
}

export function buildFactoryRow(): ExampleTown {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'Factory Row', size: 'small', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const place = (tool: string, sx: number, sy: number, ex = sx, ey = sy) => {
    if (!town.commit({ tool, sx, sy, ex, ey })) throw new Error(`could not place ${tool} at ${sx},${sy}`);
  };
  for (const [sx, sy, ex, ey] of [[13, 17, 30, 17], [11, 22, 34, 22], [13, 27, 32, 27], [13, 17, 13, 27], [18, 15, 18, 31],
    [24, 17, 24, 27], [30, 17, 30, 30]]) place('road', sx, sy, ex, ey);
  for (const [x, y] of [[19, 23], [19, 24], [19, 25], [19, 26], [20, 25], [23, 25], [23, 26]]) {
    if (town.world.deco[town.world.idx(x, y)]) place('bulldoze', x, y);
  }
  place('office', 16, 25);
  place('factory', 21, 25);
  place('apartment', 23, 24);
  place('house', 23, 23);
  place('house', 25, 23, 29, 23);
  place('apartment', 25, 21);
  place('house', 26, 21, 29, 21);
  place('house', 25, 24);
  place('tower', 25, 18);
  place('park', 23, 21);
  place('park', 20, 26);
  for (const [x, y] of [[14, 20], [19, 21], [20, 21], [21, 21], [29, 19], [29, 20]]) place('shop', x, y);
  place('townhall', 16, 20);
  place('police', 14, 25);
  place('fire', 14, 28);
  place('house', 14, 18, 17, 18);
  place('house', 21, 16, 23, 16);
  place('house', 31, 21, 33, 21);
  place('house', 31, 23, 31, 26);
  for (let i = 0; i < 2 * TICKS_PER_MONTH; i++) town.update(SIM_STEP, 1);

  const world = town.world, at = (x: number, y: number): Building => world.buildingAt(x, y);
  const factory = at(21, 25), office = at(16, 25), townHall = at(16, 20);
  const particles = { add() { return null; }, burst() {} };
  const scene = { time: 0, night: 0 };
  const farms = new FarmDriver({ town, particles, nightFactor: () => scene.night });
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return town.clock; }, particles });
  const appearance = new ExampleAppearance({ get world() { return town.world; }, get clock() { return town.clock; }, houses, farms });
  appearance.update(0);

  // Read the town's own pollution map, as the adaptation's exposure does: the homes it reaches.
  const stack = { x: factory.x + FACTORY_SMOKE[0], y: factory.y + FACTORY_SMOKE[1], z: LAND_Z + factory.base * HEIGHT_STEP + FACTORY_SMOKE[2] };
  const roofs: (PlumeRoof & { home: Building })[] = [];
  for (const b of world.buildings.values()) {
    if (BUILDINGS[b.type].kind !== 'res') continue;
    const poll = town.sim.factorsFor(b).poll;
    if (!(poll > 0)) continue;
    const hx = b.x + b.size / 2, hy = b.y + b.size / 2;
    roofs.push({ home: b, x: hx, y: hy, z: LAND_Z + b.base * HEIGHT_STEP + appearance.top(b), poll: Math.min(1, poll), distance: Math.hypot(hx - stack.x, hy - stack.y) });
  }
  roofs.sort((p, q) => p.distance - q.distance || p.home.id - q.home.id);
  const plume: Plume = { ...stack, roofs };

  const road = (x: number, y: number) => world.hasRoad(x, y);
  const roadSide = (b: Building, prefer: Side[]): Side => {
    for (const side of prefer) {
      const d = { n: 0, e: 1, s: 2, w: 3 }[side];
      if (tilesBeside(b, d).every(([x, y]) => road(x, y))) return side;
    }
    return prefer[0];
  };
  const counterSide = roadSide(office, ['e', 's', 'w', 'n']), furnaceSide = roadSide(factory, ['s', 'e', 'n', 'w']);
  appearance.setTreatment(office, complaintsTreatment(counterSide));
  appearance.setTreatment(factory, furnaceTreatment(furnaceSide));
  // The lofts: the homes nearest the stack, the first with the sign.
  const homes = roofs.map((r) => r.home), lofts = homes.slice(0, 4);
  lofts.forEach((home, k) => appearance.setTreatment(home, loftTreatment(home.type, k === 0)));

  // The line: from the window, along the sidewalk toward the homes in the smoke.
  const [wx, wy] = doorPoint(office, COUNTER_DOOR, counterSide, 0.1);
  const start: [number, number] = [Math.floor(doorPoint(office, COUNTER_DOOR, counterSide, 0.5)[0]), Math.floor(doorPoint(office, COUNTER_DOOR, counterSide, 0.5)[1])];
  const toward = findRoute(world.n, road, [start], tilesBeside(homes[homes.length - 1]).filter(([x, y]) => road(x, y))) ?? [start];
  const line = new RoutePath([[wx, wy], ...sidewalk(toward.slice(0, 8))]);
  const loft = lofts[0], shop = at(20, 21);
  const from = tilesBeside(loft).filter(([x, y]) => road(x, y)), to = tilesBeside(shop).filter(([x, y]) => road(x, y));
  const walk = findRoute(world.n, road, from, to);
  const errand = walk ? new RoutePath(sidewalk(walk)) : null;
  const march = new RoutePath(sidewalk(Array.from({ length: 11 }, (_, k) => [24, 17 + k] as [number, number])));

  const street = new StreetArt({
    get time() { return scene.time; },
    nightFactor: () => scene.night,
    groundAt: (x, y) => groundZ(town.world, x, y),
    sample: (frame) => sampleScene(example, frame),
  });
  appearance.street = street;
  const example: ExampleTown = { town, factory, office, townHall, plume, homes, appearance, street, furnaceSide, counterSide, line, errand, march, scene };
  return example;
}

// ---- The scripted scene ----------------------------------------------------------------------

const pool = new ItemPool();
const pose = { x: 0, y: 0, heading: 0 };
const LOOP = 16, TIP = 6;

// A stand-in for the adaptation's own sampling: the playtest's scenes, run on a loop of town time.
function sampleScene(ex: ExampleTown, frame: StreetFrame): void {
  pool.begin();
  const t = frame.time, loop = t % LOOP;
  // The line of complainers with their forms; the one at the window hands hers in.
  const GAP = 0.46, serve = (loop % 2.25) / 2.25;
  for (let i = 0; i < 7; i++) {
    ex.line.pose(0.25 + i * GAP, pose, true);
    const p = pool.add(i === 6 ? 'sheet' : 'form', pose.x, pose.y);
    p.heading = pose.heading;
    p.seed = i + 2;
    p.stride = 0.6;
    p.raise = i === 0 ? smoothstep(0.35, 0.8, serve) : i === 6 ? 0.15 : 0;
  }
  // One who has been served walks home empty-handed.
  const back = (loop * 1.34) % ex.line.length;
  ex.line.pose(back, pose, false, 0.33);
  const done = pool.add('neighbor', pose.x, pose.y);
  done.heading = pose.heading; done.seed = 1; done.stride = back * 14;

  // The truck at the furnace: parked, then the bed tips the forms in, then settles.
  const { factory, furnaceSide: side } = ex, [tx, ty] = doorPoint(factory, FURNACE_DOOR, side, 0.64);
  const truck = pool.add('truck', tx, ty);
  truck.heading = sideHeading(side);
  truck.tilt = TILT_MAX * smoothstep(TIP - 1.2, TIP, loop) * (1 - smoothstep(TIP + 2.2, TIP + 3.7, loop));
  truck.load = 1 - smoothstep(TIP - 0.4, TIP + 1.6, loop);
  truck.beacon = loop < TIP + 2 && Math.sin(t * 9) > 0;
  const [hx, hy] = doorPoint(factory, FURNACE_DOOR, side, -0.18);
  const heat = pool.add('heat', hx, hy, 0.2);
  heat.heading = sideHeading(side);
  heat.intensity = smoothstep(TIP - 0.7, TIP + 0.4, loop) * (1 - smoothstep(TIP + 2, TIP + 4, loop)) * 0.85 + 0.15;
  if (loop > TIP - 0.6 && loop < TIP + 1.6) {
    const [dx, dy] = doorPoint(factory, FURNACE_DOOR, side, 0);
    const out = sideHeading(side), ox = Math.cos(out), oy = Math.sin(out);
    for (let i = 0; i < 10; i++) {
      const u = (i / 10 + t * 1.24) % 1, jitter = 0.17 * Math.sin(17 * i + t * 3), forward = 0.16 + (-0.22 - 0.16) * u;
      const q = pool.add('paper', dx + ox * forward + oy * jitter, dy + oy * forward + ox * jitter,
        0.54 + (0.1 - 0.54) * u + Math.sin(Math.PI * u) * 0.23);
      q.truck = truck;
      q.angle = i + 3 * u;
    }
  }

  // The washing in the last exposed House yard, turning mustard after the cloud passes.
  const yard = ex.homes.filter((h) => h.type === BT.HOUSE).at(-1);
  if (yard) {
    const laundry = pool.add('line', yard.x + 0.5, yard.y + 0.97);
    laundry.heading = Math.PI / 2;
    laundry.stain = smoothstep(TIP + 2, TIP + 4.2, loop);
  }

  // Artists coming and going, carrying nothing; a move-in puff at the newest loft.
  if (ex.errand) {
    for (let k = 0; k < 2; k++) {
      const d = ((t * 0.75 + k * 2.4) % (2 * ex.errand.length));
      const going = d < ex.errand.length;
      ex.errand.pose(going ? d : 2 * ex.errand.length - d, pose, !going, 0.12 * (k - 0.5));
      const artist = pool.add('artist', pose.x, pose.y);
      artist.heading = pose.heading; artist.seed = 3 + k * 2; artist.stride = d * 14;
    }
  }
  const newest = ex.homes[3] ?? ex.homes[0];
  const puff = pool.add('dust', newest.x + newest.size / 2, newest.y + newest.size / 2);
  puff.age = t % 7;

  // A riot at Town Hall, a column marching to join it, and a burning trash can.
  const hall = ex.townHall;
  millingCrowd({ x: hall.x + 1, y: hall.y + 2.55, facing: -Math.PI / 2, count: 22, seed: hall.y * ex.town.world.n + hall.x,
    target: { x: hall.x + 1, y: hall.y + 1.9 }, fire: true }, t, pool);
  marchingCrowd(ex.march, (t * 0.7) % (ex.march.length + 4), { count: 12, seed: 977 }, t, pool, pose);

  frame.addAll(pool.items, pool.count);
  frame.plume(ex.plume, loop - TIP, 1e9);
}

// ---- Drawing a view --------------------------------------------------------------------------

export interface ViewOptions {
  width: number; height: number;   // CSS pixels
  rot?: number;                    // camera rotation 0-3
  night?: number;                  // 0 day to 1 night
  time?: number;                   // town seconds
  zoom?: number;                   // tile width in CSS pixels; the game opens at 40
  dpr?: number;
  center?: [number, number];       // world tile the view centers on
}

const GRASS = hexRgb('#7cbf63'), ROAD = hexRgb('#8b8f96'), WATER = hexRgb('#4f9fc9'), SAND = hexRgb('#e2cf9a');
let effectArt: { glow: HTMLCanvasElement; flame: HTMLCanvasElement } | null = null;

export function drawFactoryRow(ctx: CanvasRenderingContext2D, ex: ExampleTown, o: ViewOptions): FrameList {
  const { town, appearance } = ex, world = town.world, N = world.n, m = N + 1;
  const rot = o.rot ?? 0, night = clamp(o.night ?? 0, 0, 1), T = o.zoom ?? 40, dpr = o.dpr ?? 1;
  ex.scene.time = o.time ?? 0;
  ex.scene.night = night;
  const [cx, cy] = o.center ?? [22, 24];
  const ca = rotX(rot, N, cx, cy), cb = rotY(rot, N, cx, cy);
  const v = { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox: o.width / 2 - (ca - cb) * T / 2, oy: o.height / 2 - (ca + cb) * T / 4 + LAND_Z * ZK * T };
  const span = Math.ceil(Math.max(o.width, o.height) / T) + 3;
  const r: ViewRange = {
    a0: Math.max(0, Math.floor(ca) - span), a1: Math.min(N - 1, Math.ceil(ca) + span),
    b0: Math.max(0, Math.floor(cb) - span), b1: Math.min(N - 1, Math.ceil(cb) + span),
  };
  const corner = (a: number, b: number) => {
    switch (rot) {
      case 1: return world.h[(N - a) * m + b];
      case 2: return world.h[(N - b) * m + (N - a)];
      case 3: return world.h[a * m + (N - b)];
      default: return world.h[b * m + a];
    }
  };
  const wtile = (a: number, b: number) => {
    switch (rot) {
      case 1: return (N - 1 - a) * N + b;
      case 2: return (N - 1 - b) * N + (N - 1 - a);
      case 3: return a * N + (N - 1 - b);
      default: return b * N + a;
    }
  };

  // Sky and a plain ground: the renderer's own ground cache draws the real one.
  const sky = mixRgb(hexRgb('#bfe3f5'), hexRgb('#16203f'), night);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = rgbCss(sky);
  ctx.fillRect(0, 0, o.width, o.height);
  const tint = (c: number[]) => rgbCss(mixRgb(c, NIGHT_RGB, NIGHT_MIX * night));
  for (let d = r.a0 + r.b0; d <= r.a1 + r.b1; d++) {
    for (let a = Math.max(r.a0, d - r.b1); a <= Math.min(r.a1, d - r.b0); a++) {
      const b = d - a, i = wtile(a, b), x = i % N, y = (i / N) | 0;
      const ter = world.terrain[i], color = world.hasRoad(x, y) ? ROAD : ter === TERRAIN.WATER ? WATER : ter === TERRAIN.SAND ? SAND : GRASS;
      ctx.fillStyle = tint(color);
      ctx.beginPath();
      for (const [da, db] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const z = LAND_Z + corner(a + da, b + db) * HEIGHT_STEP;
        ctx.lineTo(v.ox + (a + da - (b + db)) * v.hw, v.oy + (a + da + b + db) * v.hq - z * v.zk);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  // The real scene walk, with the street art hooked in through ExampleAppearance.
  appearance.update(0);
  const list = new FrameList();
  const view = {
    game: { world, clock: town.clock, cars: { list: [] }, particles: { list: [] }, appearance },
    N, rot, v,
    wtile, vh: corner,
    onScreen: (a: number, b: number, below: number) => {
      const sx = v.ox + (a - b) * v.hw, sy = v.oy + (a + b) * v.hq;
      return sx > -T && sx < o.width + T && sy > -T - v.zk && sy < o.height + T + below + 3 * v.zk;
    },
    bva: (b: Building) => rotRectX(rot, N, b.x, b.y, b.size),
    bvb: (b: Building) => rotRectY(rot, N, b.x, b.y, b.size),
  };
  new Scene().emit(view, r, list);
  const bucket = pickBucket(T * dpr), sprites = spriteSource(appearance);
  effectArt ??= { glow: makeGlowSprite(), flame: makeFlameSprite() };
  const backend = new CanvasBackend(effectArt.glow, effectArt.flame);
  // The renderer hands the same canvas context to the back end (render.js drawObjects).
  backend.begin(ctx as unknown as Context2D, sprites, v, o.width, o.height, bucket, T / bucket, night, dpr);
  backend.flush(list);
  return list;
}

const sources = new WeakMap<BuildingAppearance, StreetSprites>();
function spriteSource(appearance: BuildingAppearance): StreetSprites {
  let s = sources.get(appearance);
  if (!s) sources.set(appearance, s = new StreetSprites(new SpriteCache(appearance.artFor)));
  return s;
}

// ---- A sheet of every street sprite and facade -----------------------------------------------

export interface SheetOptions {
  bucket?: number;   // sprite size bucket for the buildings (default 64)
  detail?: number;   // sprite size bucket for the people and props (default: bucket)
  night?: boolean;
  only?: 'facades' | 'street';
}

// Paints rows of sprites onto ctx: each facade (Lofts on every House level, Apartments and the
// High-Rise; the counter and the furnace on each side), then the people, the truck, the props
// and the billows, each in the four views. Returns the height used, in pixels.
export function drawStreetSheet(ctx: CanvasRenderingContext2D, o: SheetOptions = {}): number {
  const B = o.bucket ?? 64, D = o.detail ?? B, light = o.night ? LIGHT_LIT : LIGHT_DAY;
  let y = 8;
  const label = (text: string) => {
    ctx.fillStyle = o.night ? '#e8ecf4' : '#20242c';
    ctx.font = '600 12px "Segoe UI", sans-serif';
    ctx.fillText(text, 8, y + 12);
    y += 18;
  };
  const row = (items: { draw: (x: number, top: number) => [number, number] }[]) => {
    let x = 8, tallest = 0;
    for (const it of items) {
      const [w, h] = it.draw(x, y);
      x += w + 6;
      tallest = Math.max(tallest, h);
    }
    y += tallest + 10;
  };
  const sprite = (s: { canvas: { width: number; height: number }; ax: number; ay: number }) => (x: number, top: number): [number, number] => {
    ctx.drawImage(s.canvas as CanvasImageSource, x, top);
    return [s.canvas.width, s.canvas.height];
  };
  const treated = (type: number, variant: number, level: number, t: BuildingTreatment, view: number) => {
    const base = buildingLook({ type, variant, house: { level: level as 1 | 2 | 3 } });
    const art = treatedArt(stockArt(base), t);
    return sprite(paintBuildingSprite(viewSprite(viewKey(base, view), light), B, art));
  };
  const views = [0, 1, 2, 3];
  if (o.only !== 'street') {
    label('Lofts: Cottage, Family Home, Townhouses (styles 0, 1, 2), four views each');
    for (const level of [1, 2, 3]) {
      row(views.flatMap((view) => [0, 1, 2].map((vc) => ({ draw: treated(BT.HOUSE, vc, level, loftTreatment(BT.HOUSE, vc === 0), view) }))));
    }
    label('Lofts: Apartments and High-Rise');
    row(views.map((view) => ({ draw: treated(BT.APARTMENT, 3, 1, loftTreatment(BT.APARTMENT, true), view) })));
    row(views.map((view) => ({ draw: treated(BT.TOWER, 0, 1, loftTreatment(BT.TOWER, true), view) })));
    label('Department of Complaints counter (east) and furnace (south)');
    row(views.map((view) => ({ draw: treated(BT.OFFICE, 1, 1, complaintsTreatment('e'), view) })));
    row(views.map((view) => ({ draw: treated(BT.FACTORY, 0, 1, furnaceTreatment('s'), view) })));
  }
  if (o.only === 'facades') return y;
  const street = (look: number, l = light) => sprite(paintStreetSprite(viewSprite(viewKey(look, 0), l), D));
  label('People: form, raised form, sheet, walking home, artist; rioters');
  for (const facing of [0, 1, 2, 3]) {
    row([
      ...[0, 1, 2].map((p) => ({ draw: street(personLook(ROLE.FORM, facing * 2, 0, p, facing)) })),
      { draw: street(personLook(ROLE.FORM, 5, 1, 1, facing)) },
      { draw: street(personLook(ROLE.SHEET, 6, 0.33, 0, facing)) },
      { draw: street(personLook(ROLE.NEIGHBOR, 1, 0, 2, facing)) },
      ...[0, 1].map((k) => ({ draw: street(personLook(ROLE.ARTIST, k * 3 + facing, 0, k * 2, facing)) })),
      ...RIOT_ROLES.map((role, k) => ({ draw: street(personLook(role, (k + facing) % COSTUMES, role === ROLE.THROW ? 0.67 : 0, k % 4, facing), role === ROLE.TORCH && o.night ? LIGHT_LIT : light) })),
    ]);
  }
  label('Truck: driving, loaded with the beacon, tipping, empty; forms, washing, fire, tomato');
  row(views.map((view) => ({ draw: street(truckLook(view % 2, view === 2 ? TILT_MAX * 0.6 : 0, view === 1, view)) })).concat([
    { draw: street(truckLook(0.3, TILT_MAX, false, 1)) },
    { draw: street(paperLook(0.7)) },
    { draw: street(laundryLook(0, false, 1, 2)) },
    { draw: street(laundryLook(1, false, 3, 1)) },
    { draw: street(laundryLook(1, true, 0, 2)) },
    { draw: street(trashFireLook(1), o.night ? LIGHT_LIT : light) },
    { draw: street(tomatoLook(1)) },
  ]));
  label('Smoke billows: small to large by day, dusk and night, and the mustard cloud');
  row([0.1, 0.25, 0.4, 0.55].flatMap((radius) => [0, 2, 3].map((tint) => ({ draw: street(billowLook(radius, false, tint), LIGHT_DARK) })))
    .concat([0.2, 0.45, 0.62].map((radius) => ({ draw: street(billowLook(radius, true, 0)) }))));
  return y;
}
