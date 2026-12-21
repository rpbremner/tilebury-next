import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS } from '../../src/core/config.js';
import {
  LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, buildingLook, lookFacing, lookFamily, lookLevel, lookType, spriteKey, spriteLook,
  viewKey, viewSprite,
} from '../../src/core/look.ts';
import type { Building } from '../../src/core/town.ts';
import { rotX, rotY } from '../../src/core/util.js';
import { BuildingAppearance } from '../../src/view/appearance.ts';
import { paintBuildingSprite } from '../../src/view/building-art.ts';
import { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { CanvasBackend, DUST, FLAME, FrameList, GLOW, SOOT, SPRITE } from '../../src/view/frame.ts';
import { HouseDriver } from '../../src/view/houses/house-sprites.ts';
import { spriteLayout } from '../../src/view/sprites.js';
import { RoutePath, buildFactoryRow, drawFactoryRow, drawStreetSheet } from '../../src/view/street/example.ts';
import {
  BILLOW_MAX, BILLOW_MIN, BILLOW_STEPS, NIGHT_TINTS, billowLook, billowRadius, billowStep, laundryLook, paperLook,
  personLook, tomatoLook, trashFireLook, truckLook,
} from '../../src/view/street/looks.ts';
import {
  COSTUMES, ItemPool, LOOK_STREET, MUSTARD_SECONDS, RIOT_ROLES, ROLE, StreetArt, THING, TILT_MAX, WIND, complaintsTreatment, duskAlpha,
  furnaceTreatment, headingFacing, loftTreatment, marchingCrowd, millingCrowd, paintStreetSprite, samplePlume,
  streetSpriteHeight, walkPose, type Plume, type Puff, type StreetItem,
} from '../../src/view/street/index.ts';
import { marketStreet, use } from './lib/towns.ts';

// ---- A canvas that records what is painted, for Node --------------------------------------------

class Gradient { addColorStop(): void {} }

// Tracks the device-space bounds of every path point, rectangle and line of text, through the
// current transform, so a sprite whose art runs off its canvas fails.
class Recorder {
  readonly canvas: Canvas;
  fillStyle: unknown = '#000'; strokeStyle: unknown = '#000';
  lineWidth = 1; lineCap = 'butt'; lineJoin = 'miter'; globalAlpha = 1; globalCompositeOperation = 'source-over';
  font = ''; textAlign = 'start'; textBaseline = 'alphabetic';
  ops = 0; bad = 0; fills: string[] = [];
  minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
  private m = [1, 0, 0, 1, 0, 0];
  private readonly stack: number[][] = [];
  constructor(canvas: Canvas) { this.canvas = canvas; }
  private pt(x: number, y: number): void {
    const [a, b, c, d, e, f] = this.m, X = a * x + c * y + e, Y = b * x + d * y + f;
    if (!Number.isFinite(X) || !Number.isFinite(Y)) { this.bad++; return; }
    this.minX = Math.min(this.minX, X); this.maxX = Math.max(this.maxX, X);
    this.minY = Math.min(this.minY, Y); this.maxY = Math.max(this.maxY, Y);
  }
  private box(x0: number, y0: number, x1: number, y1: number): void {
    this.pt(x0, y0); this.pt(x1, y0); this.pt(x0, y1); this.pt(x1, y1);
  }
  save(): void { this.stack.push([...this.m]); }
  restore(): void { this.m = this.stack.pop() ?? this.m; }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const m = this.m;
    this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
  }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.m = [a, b, c, d, e, f]; }
  translate(x: number, y: number): void { this.transform(1, 0, 0, 1, x, y); }
  scale(x: number, y: number): void { this.transform(x, 0, 0, y, 0, 0); }
  rotate(r: number): void { this.transform(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0); }
  beginPath(): void {}
  closePath(): void {}
  clip(): void {}
  moveTo(x: number, y: number): void { this.pt(x, y); }
  lineTo(x: number, y: number): void { this.pt(x, y); }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void { this.pt(cx, cy); this.pt(x, y); }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): void { this.pt(ax, ay); this.pt(bx, by); this.pt(x, y); }
  arc(x: number, y: number, r: number): void { this.box(x - r, y - r, x + r, y + r); }
  ellipse(x: number, y: number, rx: number, ry: number): void { this.box(x - rx, y - ry, x + rx, y + ry); }
  rect(x: number, y: number, w: number, h: number): void { this.box(x, y, x + w, y + h); }
  fill(): void { this.ops++; this.fills.push(String(this.fillStyle)); }
  stroke(): void { this.ops++; }
  // A gradient square only shows the disc inside it.
  fillRect(x: number, y: number, w: number, h: number): void {
    this.ops++;
    if (this.fillStyle instanceof Gradient) this.box(x + 0.15 * w, y + 0.15 * h, x + 0.85 * w, y + 0.85 * h);
    else { this.box(x, y, x + w, y + h); this.fills.push(String(this.fillStyle)); }
  }
  strokeRect(x: number, y: number, w: number, h: number): void { this.ops++; this.box(x, y, x + w, y + h); }
  clearRect(): void {}
  measureText(text: string): { width: number } { return { width: text.length * 50 }; }
  fillText(text: string, x: number, y: number): void {
    this.ops++;
    const w = this.measureText(text).width;
    this.box(x - w / 2, y - 45, x + w / 2, y + 45);
  }
  drawImage(): void { this.ops++; }
  createRadialGradient(): Gradient { return new Gradient(); }
  createLinearGradient(): Gradient { return new Gradient(); }
}

class Canvas {
  width = 0; height = 0;
  readonly ctx = new Recorder(this);
  getContext(): Recorder { return this.ctx; }
}

function withCanvas<T>(run: () => T): T {
  const g = globalThis as { document?: unknown };
  const before = g.document;
  g.document = { createElement: () => new Canvas() };
  try { return run(); } finally {
    if (before === undefined) Reflect.deleteProperty(g, 'document'); else g.document = before;
  }
}

// The canvas a painted sprite came back on, with its recorded bounds checked against its size.
function inside(s: { canvas: unknown }, what: string): Recorder {
  const c = s.canvas as Canvas, r = c.ctx;
  assert.equal(r.bad, 0, `${what}: no NaN or infinite coordinates`);
  assert.ok(r.ops > 0, `${what}: paints something`);
  assert.ok(r.minX >= -0.6 && r.minY >= -0.6 && r.maxX <= c.width + 0.6 && r.maxY <= c.height + 0.6,
    `${what}: art [${r.minX.toFixed(1)}, ${r.minY.toFixed(1)}]-[${r.maxX.toFixed(1)}, ${r.maxY.toFixed(1)}] inside ${c.width}x${c.height}`);
  return r;
}

const B = 64;

// ---- Looks -----------------------------------------------------------------------------------

function everyStreetLook(): number[] {
  const looks: number[] = [];
  for (const role of [ROLE.NEIGHBOR, ROLE.FORM, ROLE.SHEET, ROLE.ARTIST, ...RIOT_ROLES]) {
    for (let costume = 0; costume < COSTUMES; costume++) {
      for (const raise of [0, 1 / 3, 2 / 3, 1]) looks.push(personLook(role, costume, raise, costume & 3, costume & 3));
    }
  }
  for (const load of [0, 0.5, 1]) for (const tilt of [0, TILT_MAX / 2, TILT_MAX]) for (const beacon of [false, true]) looks.push(truckLook(load, tilt, beacon, 0));
  for (let k = 0; k < 8; k++) looks.push(paperLook(k), tomatoLook(k), trashFireLook(k));
  for (const stain of [0, 0.5, 1]) for (const taken of [false, true]) looks.push(laundryLook(stain, taken, 1, 2));
  for (let s = 0; s < BILLOW_STEPS; s++) for (let tint = 0; tint < NIGHT_TINTS; tint++) looks.push(billowLook(billowRadius(s), false, tint), billowLook(billowRadius(s), true, 0));
  return looks;
}

test('street looks keep their own family and fields, and a facing turns with the camera', () => {
  for (const look of everyStreetLook()) {
    assert.equal(lookFamily(look), LOOK_STREET);
    for (let rot = 0; rot < 4; rot++) {
      assert.ok(spriteKey(look, rot, LIGHT_LIT) < 2 ** 28);
      const f = lookFacing(look), base = look & ~3;
      assert.equal(viewKey(look, rot), viewKey(base, (f + rot) & 3));
    }
  }
  assert.deepEqual([-Math.PI / 2, 0, Math.PI / 2, Math.PI, -Math.PI].map(headingFacing), [0, 1, 2, 3, 3]);
  assert.deepEqual([0.1, 1.7, 3.2, 4.8, 6.4].map(walkPose), [0, 1, 2, 1, 0]);
  assert.equal(billowStep(BILLOW_MIN), 0);
  assert.equal(billowStep(BILLOW_MAX * 2), BILLOW_STEPS - 1);
  assert.equal(lookLevel(truckLook(1, 0, true, 3)), 2);
  assert.throws(() => personLook(ROLE.FORM, 0, 0, 0, 0) && streetSpriteHeight(viewKey(personLook(ROLE.FORM, 0, 0, 0, 0), 0) | (99 << 15)), RangeError);
});

test('every street sprite paints inside its canvas in all four views, by day, dark and lit', () => withCanvas(() => {
  let people = 0;
  for (const look of everyStreetLook()) {
    const h = streetSpriteHeight(look);
    for (let view = 0; view < 4; view++) {
      const v = viewKey(look, view);
      const day = paintStreetSprite(viewSprite(v, LIGHT_DAY), B), dark = paintStreetSprite(viewSprite(v, LIGHT_DARK), B);
      const lit = paintStreetSprite(viewSprite(v, LIGHT_LIT), B);
      const layout = spriteLayout(B, 1, h);
      for (const [s, name] of [[day, 'day'], [dark, 'dark'], [lit, 'lit']] as const) {
        assert.deepEqual([s.canvas.width, s.canvas.height, s.ax, s.ay], [layout.width, layout.height, layout.ax, layout.ay]);
        inside(s, `type ${lookType(look)} look ${look} view ${view} ${name}`);
      }
      if (lookType(look) <= ROLE.THROW) {
        people++;
        assert.notDeepEqual((day.canvas as unknown as Canvas).ctx.fills, (dark.canvas as unknown as Canvas).ctx.fills, 'people darken at night');
      }
    }
  }
  assert.ok(people > 0);
}));

// ---- Facades ---------------------------------------------------------------------------------

function appearanceFor(town: ReturnType<typeof marketStreet>['town']) {
  const particles = { add() { return null; }, burst() {} };
  const farms = new FarmDriver({ town, particles, nightFactor: () => 0 });
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return town.clock; }, particles });
  const a = new BuildingAppearance({ get world() { return town.world; }, get clock() { return town.clock; }, farms, houses });
  a.update(0);
  return { a, houses };
}

function paintTreated(a: BuildingAppearance, b: Building, what: string): void {
  const look = a.frameLook(b);
  for (let view = 0; view < 4; view++) {
    for (const light of [LIGHT_DAY, LIGHT_DARK, LIGHT_LIT]) {
      inside(paintBuildingSprite(viewSprite(viewKey(look, view), light), B, a.artFor(look)), `${what} view ${view} light ${light}`);
    }
  }
}

test('a loft follows its House through every level on the House\'s own geometry, and leaves no trace', () => withCanvas(() => {
  const { town, x, y, east, to } = marketStreet();
  assert.ok(use(town, 'shop', x + 9, y));
  to(5);
  const { a, houses } = appearanceFor(town), before = town.toSave();
  a.setTreatment(east, loftTreatment(BT.HOUSE, true));
  assert.deepEqual(town.toSave(), before);
  const art = lookType(a.frameLook(east));
  assert.equal(BUILDINGS[art], undefined, 'a treatment model, not a catalog building');
  const levels: number[] = [];
  const check = () => {
    a.update(0);
    const level = lookLevel(a.frameLook(east));
    levels.push(level);
    assert.equal(lookType(a.frameLook(east)), art);
    assert.equal(a.restingLook(east), buildingLook(east), 'the House underneath keeps its own level');
    for (let rot = 0; rot < 4; rot++) {
      assert.deepEqual(a.viewBoxes(east, rot), houses.viewBoxes(east, rot));
      assert.deepEqual(a.shadowShapes(east, rot), houses.shadowShapes(east, rot));
    }
    paintTreated(a, east, `House loft level ${level}`);
  };
  check();
  to(6);
  check();
  assert.ok(use(town, 'police', x + 2, y + 2) && use(town, 'fire', x + 5, y + 2));
  to(19);
  check();
  assert.deepEqual(levels, [1, 2, 3]);
  a.setTreatment(east, null);
  assert.equal(a.frameLook(east), buildingLook(east));
  const after = town.toSave();
  a.setTreatment(east, loftTreatment(BT.HOUSE, false));
  assert.deepEqual(town.toSave(), after, 'a treatment is not saved and changes nothing in the town');
}));

test('the example town carries lofts on every home type, the counter and the furnace', () => withCanvas(() => {
  const ex = buildFactoryRow(), a = ex.appearance;
  const save = ex.town.toSave();
  const types = new Set<number>();
  for (const home of ex.homes) {
    a.setTreatment(home, loftTreatment(home.type, true));
    types.add(home.type);
    paintTreated(a, home, `loft on type ${home.type}`);
    assert.equal(a.top(home), ex.appearance.artFor(a.restingLook(home)).geometry.top(a.restingLook(home)));
  }
  assert.ok(types.has(BT.HOUSE) && types.has(BT.APARTMENT), `exposed home types ${[...types]}`);
  const tower = [...ex.town.world.buildings.values()].find((b: Building) => b.type === BT.TOWER)!;
  a.setTreatment(tower, loftTreatment(BT.TOWER, true));
  paintTreated(a, tower, 'High-Rise loft');
  for (const side of ['n', 'e', 's', 'w'] as const) {
    a.setTreatment(ex.office, complaintsTreatment(side));
    paintTreated(a, ex.office, `counter ${side}`);
    a.setTreatment(ex.factory, furnaceTreatment(side));
    paintTreated(a, ex.factory, `furnace ${side}`);
    assert.equal(complaintsTreatment(side), complaintsTreatment(side), 'one shared definition per side');
  }
  assert.throws(() => a.setTreatment(ex.factory, complaintsTreatment('e')), /does not match/);
  assert.throws(() => loftTreatment(BT.SHOP, false), RangeError);
  assert.deepEqual(ex.town.toSave(), save);
}));

// ---- Records ---------------------------------------------------------------------------------

test('StreetArt puts each record on its diagonal in every rotation and reuses its storage', () => {
  const items: StreetItem[] = [];
  const host = {
    time: 3.25,
    nightFactor: () => 0.4,
    groundAt: () => 0.12,
    sample: (frame: { addAll(i: readonly StreetItem[]): void }) => frame.addAll(items),
  };
  const art = new StreetArt(host), N = 32, range = { a0: 0, a1: N - 1, b0: 0, b1: N - 1 };
  const pool = new ItemPool();
  pool.begin();
  for (const [kind, x, y] of [['form', 10.3, 12.8], ['artist', 4.9, 20.2], ['rioter', 15.5, 7.75], ['truck', 9.5, 9.5]] as const) {
    const it = pool.add(kind, x, y);
    it.heading = 0.3;
    if (kind === 'rioter') it.role = ROLE.TORCH;
  }
  items.push(...pool.items.slice(0, pool.count));
  for (let rot = 0; rot < 4; rot++) {
    art.prepare(N, rot, range);
    const list = new FrameList();
    for (let d = 0; d <= 2 * N - 2; d++) art.emit(list, d);
    assert.equal(list.count, items.length);
    for (let i = 0; i < list.count; i++) {
      const it = items[i === 0 ? 0 : i], a = list.a[i] + 0.5, b = list.b[i] + 0.5;
      assert.equal(list.kind[i], SPRITE);
      assert.equal(lookFamily(spriteLook(viewSprite(list.key[i], 0))), LOOK_STREET);
      assert.equal(list.depth[i], Math.floor(a) + Math.floor(b));
      void it;
    }
    const placed = items.map((it) => [rotX(rot, N, it.x, it.y), rotY(rot, N, it.x, it.y)].map((v) => +v.toFixed(6)).join());
    const drawn = Array.from({ length: list.count }, (_, i) => [list.a[i] + 0.5, list.b[i] + 0.5].map((v) => +v.toFixed(6)).join());
    assert.deepEqual(drawn.sort(), placed.sort());
    const torch = Array.from({ length: list.count }, (_, i) => i).find((i) => lookType(viewSprite(list.key[i], 0) >>> 2) === ROLE.TORCH)!;
    assert.equal(list.light[torch], LIGHT_LIT, 'torches glow at night');
  }
  const rows = (art as unknown as { rows: { movers: unknown[] }[] }).rows;
  const sizes = rows.map((r) => r.movers.length);
  for (let k = 0; k < 5; k++) art.prepare(N, k & 3, range);
  assert.deepEqual(rows.map((r) => r.movers.length), sizes, 'no new records once the pools have grown');
});

test('the drifting smoke settles over the exposed roofs, turns mustard after a tip and keeps its opacity at dusk', () => {
  const plume: Plume = {
    x: 10, y: 10, z: 2.6,
    roofs: [{ x: 13.5, y: 10.5, z: 0.7, poll: 0.8, distance: Math.hypot(3.5, 0.5) }, { x: 9.5, y: 15.5, z: 0.7, poll: 0.3, distance: Math.hypot(0.5, 5.5) }],
  };
  const out: Parameters<typeof samplePlume>[4] = [];
  const n = samplePlume(plume, 40, -1, 1e9, out);
  assert.ok(n > 10 && n < 60, `${n} parcels`);
  for (let i = 0; i < n; i++) {
    const p = out[i];
    assert.ok(p.x > 8.5 && p.x < 15 && p.y > 9 && p.y < 17, `parcel at ${p.x}, ${p.y}`);
    assert.ok(p.z > 0.7 && p.z < 3.8 && p.radius > 0.1 && p.radius < 0.62 && p.alpha >= 0 && p.alpha < 0.8);
    assert.equal(p.mustard, false);
  }
  assert.deepEqual(out.slice(0, n), (() => { const again: typeof out = []; samplePlume(plume, 40, -1, 1e9, again); return again.slice(0, n); })());
  const dyed = samplePlume(plume, 40, 1, 1e9, out);
  assert.ok(out.slice(0, dyed).some((p) => p.mustard), 'the cloud just after a tip is mustard');
  assert.equal(samplePlume(plume, 40, -1, 0, out), 0, 'no smoke before it has had time to arrive');

  // The renderer's own passes: the day picture at alpha, then the night one at alpha x night.
  const backend = new CanvasBackend({ width: 1, height: 1 }, { width: 1, height: 1 });
  const ctx = new Recorder(new Canvas()) as unknown as Parameters<CanvasBackend['begin']>[0];
  const key = viewKey(billowLook(0.3, false, 1), 0);
  for (const night of [0, 0.0005, 0.2, 0.5, 0.8, 0.9985, 0.9995, 1]) {
    backend.begin(ctx, { get: () => { throw new Error('unused'); } }, { ox: 0, oy: 0, hw: 1, hq: 1, zk: 1 }, 1, 1, 64, 1, night);
    for (const alpha of [0.05, 0.2, 0.5, 0.9]) {
      const a = duskAlpha(alpha, night), first = backend.day ? a : 0, second = backend.dark ? backend.darkAlpha(key, a) : 0;
      assert.ok(Math.abs(first + second * (1 - first) - alpha) < 1e-9, `night ${night} alpha ${alpha}`);
    }
  }
});

test('the mustard after a tip is a brief puff, no bigger or thicker than the smoke it replaces', () => {
  const plume: Plume = {
    x: 10, y: 10, z: 2.6,
    roofs: [{ x: 13.5, y: 10.5, z: 0.7, poll: 0.8, distance: Math.hypot(3.5, 0.5) }, { x: 9.5, y: 15.5, z: 0.7, poll: 0.3, distance: Math.hypot(0.5, 5.5) }],
  };
  const plain: Puff[] = [], dyed: Puff[] = [], longest = Math.hypot(0.5, 5.5) / WIND;
  let mustard = 0, last = -1;
  for (let since = 0; since < 30; since += 0.05) {
    const n = samplePlume(plume, 40 + since, -1, 1e9, plain);
    assert.equal(samplePlume(plume, 40 + since, since, 1e9, dyed), n);
    for (let k = 0; k < n; k++) {
      const p = plain[k], d = dyed[k];
      assert.deepEqual([d.x, d.y, d.z, d.radius], [p.x, p.y, p.z, p.radius], 'the same parcel, the same size');
      if (!d.mustard) continue;
      mustard++;
      last = since;
      assert.ok(d.alpha <= p.alpha, `a mustard parcel at ${since.toFixed(2)} s is thinner than the smoke`);
    }
  }
  // Parcels leave the stack as mustard for under two seconds, then drift at most the longest stream.
  assert.ok(mustard > 20, `${mustard} mustard parcels`);
  assert.ok(last < MUSTARD_SECONDS + longest && MUSTARD_SECONDS < 2, `mustard until ${last.toFixed(2)} s`);
});

test('a riot gathers round its site, chants in time and is the same at the same moment', () => {
  const pool = new ItemPool();
  const spec = { x: 20, y: 18, facing: -Math.PI / 2, count: 24, seed: 4242, fire: true };
  pool.begin();
  assert.equal(millingCrowd(spec, 7.3, pool), 24);
  const people = pool.items.slice(0, pool.count).filter((it) => it.kind === 'rioter');
  assert.equal(people.length, 24);
  assert.ok(pool.items.slice(0, pool.count).some((it) => it.kind === 'fire'));
  assert.deepEqual(new Set(people.map((p) => p.role)), new Set(RIOT_ROLES), 'fists, torches, forks, placards and a thrower');
  for (const p of people) assert.ok(Math.hypot(p.x - 20, p.y - 18) < 1.2, 'packed round the site');
  const beats = new Set(people.map((p) => p.pose));
  assert.ok(beats.size <= 2, 'in rough unison');
  const snapshot = JSON.stringify(pool.items.slice(0, pool.count));
  pool.begin();
  millingCrowd(spec, 7.3, pool);
  assert.equal(JSON.stringify(pool.items.slice(0, pool.count)), snapshot);
  pool.begin();
  millingCrowd(spec, 7.3 + 1 / 3, pool);
  assert.notEqual(JSON.stringify(pool.items.slice(0, pool.count)), snapshot, 'the chant moves on with town time');

  const road = new RoutePath([[5.86, 3], [5.86, 12]]);
  pool.begin();
  const marching = marchingCrowd(road, 4, { count: 12, seed: 9 }, 2, pool);
  assert.equal(marching, 12);
  for (const p of pool.items.slice(0, pool.count)) {
    assert.ok(p.y <= 7 && p.y >= 3 && Math.abs(p.x - 5.86) < 0.3);
    assert.equal(headingFacing(p.heading), 2, 'marching south');
  }
});

test('the working example draws Factory Row through the real scene in every rotation, day and night', (t) => withCanvas(() => {
  t.mock.method(Math, 'random', () => { throw new Error('street art drew a random number'); });
  const ex = buildFactoryRow();
  const save = ex.town.toSave(), version = ex.town.world.version;
  let glowing = 0;
  for (let rot = 0; rot < 4; rot++) {
    for (const night of [0, 0.6, 1]) {
      const ctx = new Canvas().ctx as unknown as CanvasRenderingContext2D;
      const list = drawFactoryRow(ctx, ex, { width: 960, height: 640, rot, night, time: 6.3 });
      const kinds = new Set<number>(), types = new Set<number>(), treated = new Set<number>();
      for (let i = 0; i < list.count; i++) {
        kinds.add(list.kind[i]);
        if (list.kind[i] !== SPRITE && list.kind[i] !== 2) continue;
        const look = list.key[i];
        if (lookFamily(look) === LOOK_STREET) types.add(lookType(look));
        else if (lookFamily(look) === 1 && !BUILDINGS[lookType(look)]) treated.add(lookType(look));
      }
      for (const role of [ROLE.FORM, ROLE.SHEET, ROLE.NEIGHBOR, ROLE.ARTIST]) assert.ok(types.has(role), `rot ${rot} night ${night}: role ${role}`);
      for (const thing of [THING.TRUCK, THING.BILLOW, THING.TRASH_FIRE]) assert.ok(types.has(thing), `rot ${rot} night ${night}: thing ${thing}`);
      assert.ok(RIOT_ROLES.some((r) => types.has(r)), 'rioters');
      assert.ok(treated.size >= 3, `lofts, counter and furnace use treatment models (${treated.size})`);
      // The trash fire burns in every view; the furnace glows only where its wall faces the camera.
      for (const k of [FLAME, SOOT]) assert.ok(kinds.has(k), `effect ${k}`);
      if (kinds.has(GLOW)) glowing++;
    }
  }
  assert.equal(glowing, 6, 'the furnace glow shows in the two rotations that face its wall');
  const list = drawFactoryRow(new Canvas().ctx as unknown as CanvasRenderingContext2D, ex, { width: 960, height: 640, time: 1.1 });
  assert.ok(Array.from(list.kind.subarray(0, list.count)).includes(DUST), 'a move-in puff');
  assert.ok(drawStreetSheet(new Canvas().ctx as unknown as CanvasRenderingContext2D) > 500);
  assert.equal(ex.town.world.version, version);
  assert.deepEqual(ex.town.toSave(), save, 'drawing never changes the town');
}));
