import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILDINGS, DISTRICT_TYPES } from '../../src/core/catalog.ts';
import {
  LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, buildingLook, lookFacing, lookFamily, lookSize, lookStage, lookType, lookVariant, makeLook,
  viewKey, viewSprite,
} from '../../src/core/look.ts';
import { rotX, rotY } from '../../src/core/util.js';
import { districtArt, stockArt } from '../../src/view/appearance.ts';
import { paintBuildingSprite } from '../../src/view/building-art.ts';
import { MAX_BUILDING_HEIGHT } from '../../src/view/building-geometry.ts';
import { FarmModel, orderParts } from '../../src/view/farms/model.ts';
import { houseFacingToward } from '../../src/view/houses/house-sprites.ts';
import { SpriteAtlas } from '../../src/view/sprite-atlas.ts';
import { SpriteCache, spriteBounds } from '../../src/view/sprite-cache.ts';
import { buildingIcon, renderSprite, spriteLayout } from '../../src/view/sprites.js';
import {
  DISTRICT_ART, DISTRICT_KEYS, STAGE, districtBuildingArt, districtIcon, districtLook, districtPlumes, districtSprite, frontFacing,
  type DistrictKey,
} from '../../src/view/districts/index.ts';
import { EXAMPLE_TYPES, buildDistrictTown, drawDistrictSheet, drawDistrictTown } from '../../src/view/districts/example.ts';
import { SLICE, SPRITE } from '../../src/view/frame.ts';

// The catalog's keys and footprints for the expansion's art.
const ROSTER: Readonly<Record<DistrictKey, number>> = {
  machine_shop: 1, wrecking_yard: 3, cannery: 2, fireworks_plant: 1, cement_works: 3, freight_yard: 3, shipyard: 4, optics_plant: 2,
  town_plaza: 2, sports_field: 3, woodland_park: 4, clinic: 2, public_pool: 3, bus_depot: 2, art_school: 2, city_museum: 3,
  amphitheater: 3, farmers_market: 2, library: 2, school: 2,
  street_sculpture: 1, sculpture_garden: 2, monument: 3, fountain: 4,
  storefront: 1, courtyard: 2, retirement: 2, waterfront: 2, commuter_tower: 3, penthouse: 2,
  orchard: 2, apiary: 1, fish_farm: 2, vineyard: 3, corn_maze: 4, greenhouse: 2,
  gas_station: 1, diner: 1, supermarket: 2, movie_theater: 2, nightclub: 2, hotel: 3, broadcast_center: 3, headquarters: 4,
  coach_station: 2, metro_station: 1, hospital: 3, boardwalk: 3, observatory: 2, opera_house: 3, university: 4,
  wind_sculpture: 2, light_field: 3,
};

// ---- A canvas that records what is painted, for Node --------------------------------------------

class Gradient { addColorStop(): void {} }

// The device-space bounds of everything painted, through the current transform and inside the
// current clip (the lot's shadows and light pools are clipped to the lot, as on a real canvas).
class Recorder {
  readonly canvas: Canvas;
  fillStyle: unknown = '#000'; strokeStyle: unknown = '#000';
  lineWidth = 1; lineCap = 'butt'; lineJoin = 'miter'; globalAlpha = 1; globalCompositeOperation = 'source-over';
  font = ''; textAlign = 'start'; textBaseline = 'alphabetic';
  ops = 0; bad = 0; fills: string[] = [];
  minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
  private m = [1, 0, 0, 1, 0, 0];
  private clipBox = [-Infinity, -Infinity, Infinity, Infinity];
  private path = [Infinity, Infinity, -Infinity, -Infinity];
  private readonly stack: { m: number[]; clip: number[] }[] = [];
  constructor(canvas: Canvas) { this.canvas = canvas; }
  private pt(x: number, y: number): void {
    const [a, b, c, d, e, f] = this.m, X = a * x + c * y + e, Y = b * x + d * y + f;
    if (!Number.isFinite(X) || !Number.isFinite(Y)) { this.bad++; return; }
    this.path = [Math.min(this.path[0], X), Math.min(this.path[1], Y), Math.max(this.path[2], X), Math.max(this.path[3], Y)];
  }
  // A path only shows once it's filled or stroked, and only inside the clip. It may be a clip itself.
  private mark(): void {
    const [x0, y0, x1, y1] = this.path, [cx0, cy0, cx1, cy1] = this.clipBox;
    if (x0 > cx1 || x1 < cx0 || y0 > cy1 || y1 < cy0) return;
    this.minX = Math.min(this.minX, Math.max(x0, cx0)); this.maxX = Math.max(this.maxX, Math.min(x1, cx1));
    this.minY = Math.min(this.minY, Math.max(y0, cy0)); this.maxY = Math.max(this.maxY, Math.min(y1, cy1));
  }
  private box(x0: number, y0: number, x1: number, y1: number): void { this.pt(x0, y0); this.pt(x1, y0); this.pt(x0, y1); this.pt(x1, y1); }
  private alone(x: number, y: number, w: number, h: number): void {
    const { path } = this;
    this.beginPath();
    this.box(x, y, x + w, y + h);
    this.mark();
    this.path = path;
  }
  save(): void { this.stack.push({ m: [...this.m], clip: [...this.clipBox] }); }
  restore(): void { const s = this.stack.pop(); if (s) { this.m = s.m; this.clipBox = s.clip; } }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const m = this.m;
    this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
  }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.m = [a, b, c, d, e, f]; }
  translate(x: number, y: number): void { this.transform(1, 0, 0, 1, x, y); }
  scale(x: number, y: number): void { this.transform(x, 0, 0, y, 0, 0); }
  rotate(r: number): void { this.transform(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0); }
  beginPath(): void { this.path = [Infinity, Infinity, -Infinity, -Infinity]; }
  closePath(): void {}
  clip(): void {
    const [x0, y0, x1, y1] = this.path, c = this.clipBox;
    this.clipBox = [Math.max(c[0], x0), Math.max(c[1], y0), Math.min(c[2], x1), Math.min(c[3], y1)];
  }
  moveTo(x: number, y: number): void { this.pt(x, y); }
  lineTo(x: number, y: number): void { this.pt(x, y); }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void { this.pt(cx, cy); this.pt(x, y); }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): void { this.pt(ax, ay); this.pt(bx, by); this.pt(x, y); }
  arc(x: number, y: number, r: number): void { this.box(x - r, y - r, x + r, y + r); }
  ellipse(x: number, y: number, rx: number, ry: number): void { this.box(x - rx, y - ry, x + rx, y + ry); }
  rect(x: number, y: number, w: number, h: number): void { this.box(x, y, x + w, y + h); }
  fill(): void { this.ops++; this.mark(); this.fills.push(String(this.fillStyle)); }
  stroke(): void { this.ops++; this.mark(); this.fills.push(`stroke ${String(this.strokeStyle)}`); }
  fillRect(x: number, y: number, w: number, h: number): void { this.ops++; this.alone(x, y, w, h); this.fills.push(String(this.fillStyle)); }
  strokeRect(x: number, y: number, w: number, h: number): void { this.ops++; this.alone(x, y, w, h); }
  clearRect(): void {}
  fillText(): void { this.ops++; }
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

function inside(s: { canvas: unknown }, what: string): Recorder {
  const c = s.canvas as Canvas, r = c.ctx;
  assert.equal(r.bad, 0, `${what}: no NaN or infinite coordinates`);
  assert.ok(r.ops > 0, `${what}: paints something`);
  assert.ok(r.minX >= -0.6 && r.minY >= -0.6 && r.maxX <= c.width + 0.6 && r.maxY <= c.height + 0.6,
    `${what}: art [${r.minX.toFixed(1)}, ${r.minY.toFixed(1)}]-[${r.maxX.toFixed(1)}, ${r.maxY.toFixed(1)}] inside ${c.width}x${c.height}`);
  return r;
}

const fills = (s: { canvas: unknown }) => (s.canvas as Canvas).ctx.fills.join('|');
const STAGES = [STAGE.OPEN, STAGE.BUSY, STAGE.CLOSED, STAGE.EVENT];

// Night tinting keeps every channel under 130, so a brighter solid fill is a light: a lamp, a lit window.
const bright = (painted: readonly string[]) => painted.some((f) => {
  const c = /rgba?\((\d+),(\d+),(\d+)/.exec(f);
  return !!c && Math.max(+c[1], +c[2], +c[3]) >= 200;
});

// ---- The map -------------------------------------------------------------------------------------

test('the map holds the expansion roster with each footprint, and each entry describes its stages', () => {
  assert.deepEqual([...DISTRICT_KEYS].sort(), Object.keys(ROSTER).sort());
  for (const key of DISTRICT_KEYS) {
    const art = DISTRICT_ART[key];
    assert.equal(art.key, key);
    assert.equal(art.size, ROSTER[key], `${key} footprint`);
    assert.ok(art.height > 0 && art.height <= MAX_BUILDING_HEIGHT, `${key} height ${art.height}`);
    assert.ok(Number.isInteger(art.variants) && art.variants >= 1 && art.variants <= 64);
    assert.equal(art.stages.length, 4);
    assert.ok(art.stages.every((s) => s.length > 3) && new Set(art.stages).size === 4, `${key} names four different stages`);
    assert.ok(art.front.length > 10);
  }
});

// ---- Parts, sorting and massing ------------------------------------------------------------------

test('every key, variant and stage sorts in all four views with no loops, inside its lot and headroom', () => {
  const problems: string[] = [];
  for (const key of DISTRICT_KEYS) {
    const art = DISTRICT_ART[key], E = 0.03;
    for (let v = 0; v < art.variants; v++) {
      for (const stage of STAGES) {
        const m = art.model(v, stage);
        assert.ok(m.parts.length >= 2 && m.parts.length <= 400, `${key} v${v} s${stage}: ${m.parts.length} parts`);
        for (const q of m.parts) {
          if (!(q.x0 >= -E && q.y0 >= -E && q.x1 <= art.size + E && q.y1 <= art.size + E && q.z1 <= art.height + 1e-9)) {
            problems.push(`${key} v${v} s${stage}: part [${q.x0.toFixed(2)},${q.y0.toFixed(2)},${q.z0.toFixed(2)}..${q.x1.toFixed(2)},${q.y1.toFixed(2)},${q.z1.toFixed(2)}] leaves its lot or headroom`);
          }
        }
        for (let rot = 0; rot < 4; rot++) {
          const stats = { loops: 0 };
          assert.equal(orderParts(m.parts, rot, art.size, stats).length, m.parts.length);
          if (stats.loops) problems.push(`${key} v${v} s${stage} rot ${rot}: ${stats.loops} sorting loop(s)`);
        }
        const mass = art.massing(v, stage);
        assert.ok(mass.length >= 1, `${key} has mass to pick`);
        for (const [x, y, w, d, h] of mass) {
          if (!(x >= -E && y >= -E && x + w <= art.size + E && y + d <= art.size + E && w > 0 && d > 0 && h > 0 && h <= art.height + 1e-9)) {
            problems.push(`${key} v${v} s${stage}: mass [${[x, y, w, d, h].map((n) => n.toFixed(2))}] outside`);
          }
        }
        assert.equal(art.massing(v, stage), mass, 'massing is cached per variant and stage');
        assert.ok(Object.isFrozen(mass) && Object.isFrozen(mass[0]));
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('build() hands sprites.js the same parts that paint() sorts and draws', () => withCanvas(() => {
  for (const key of DISTRICT_KEYS) {
    const art = DISTRICT_ART[key], seed = DISTRICT_KEYS.indexOf(key) * 97;
    const m = new FarmModel();
    art.build(m, 0, STAGE.BUSY);
    const built = renderSprite(48, art.size, art.height, (p) => { for (const q of orderParts(m.parts, p.rot, art.size)) q.draw(p); }, true, true, seed, 1);
    const painted = districtSprite(key, 48, { stage: STAGE.BUSY, view: 1, light: LIGHT_LIT });
    const layout = spriteLayout(48, art.size, art.height);
    assert.deepEqual([painted.canvas.width, painted.canvas.height, painted.ax, painted.ay], [layout.width, layout.height, layout.ax, layout.ay]);
    assert.equal(fills(built), fills(painted), key);
  }
}));

// ---- Pictures ------------------------------------------------------------------------------------

test('every key paints inside its canvas in four views, by day, dark and lit, for each stage and variant', () => withCanvas(() => {
  for (const key of DISTRICT_KEYS) {
    const art = DISTRICT_ART[key];
    for (const stage of STAGES) {
      for (let view = 0; view < 4; view++) {
        const day = inside(districtSprite(key, 64, { stage, view }), `${key} s${stage} v${view} day`);
        const lit = districtSprite(key, 64, { stage, view, light: LIGHT_LIT });
        inside(lit, `${key} s${stage} v${view} lit`);
        if (view === 0) {
          const dark = inside(districtSprite(key, 64, { stage, view, light: LIGHT_DARK }), `${key} s${stage} dark`);
          assert.notEqual(day.fills.join('|'), dark.fills.join('|'), `${key} darkens at night`);
          if (art.lit === 'staff' && stage !== STAGE.CLOSED) assert.notEqual(fills(lit), dark.fills.join('|'), `${key} s${stage}: lights come on when staffed`);
          // Lamps that need no staff: Public Art is lit every night; the parks at least for their events.
          if (art.lit === 'always' && (art.family === 'public_art' || stage === STAGE.EVENT)) assert.ok(bright(dark.fills), `${key} s${stage}: its lamps glow with nobody there`);
        }
      }
    }
    for (let v = 1; v < art.variants; v++) {
      const a = inside(districtSprite(key, 64, { variant: v }), `${key} variant ${v}`);
      assert.notEqual(a.fills.join('|'), fills(districtSprite(key, 64, { variant: 0 })), `${key} variant ${v} differs`);
    }
    // Activity is legible: the busy, closed and event stages each look different from the open one.
    const open = fills(districtSprite(key, 64));
    for (const stage of [STAGE.BUSY, STAGE.CLOSED, STAGE.EVENT]) assert.notEqual(fills(districtSprite(key, 64, { stage })), open, `${key} stage ${stage}`);
  }
}));

test('the toolbar picture uses buildingIcon\'s scale for each footprint', () => withCanvas(() => {
  const scale = [0, 0.95, 0.52, 0.36, 0.28];
  for (const key of DISTRICT_KEYS) {
    const art = DISTRICT_ART[key], icon = districtIcon(key, 64) as unknown as Canvas;
    const layout = spriteLayout(Math.round(64 * scale[art.size]), art.size, art.height);
    assert.deepEqual([icon.width, icon.height], [layout.width, layout.height], key);
    assert.ok(icon.ctx.ops > 0);
    const thumb = buildingIcon(BUILDINGS[DISTRICT_TYPES[key]].art, 64) as unknown as Canvas;
    assert.deepEqual(thumb.ctx.fills, icon.ctx.fills, key);
  }
}));

// ---- G5.3 and looks ------------------------------------------------------------------------------

// Every view of the Commuter High-Rise in one stage and light, the largest pictures there are.
const towers = (stage: number, light = LIGHT_LIT) => {
  const type = DISTRICT_TYPES.commuter_tower, { variants } = DISTRICT_ART.commuter_tower;
  return Array.from({ length: 4 * variants }, (_, i) =>
    viewSprite(viewKey(districtLook(type, 'commuter_tower', i >> 2, stage), i & 3), light));
};

// A texture for the closest zoom with nothing on it, and what each picture on the screen really shows.
const screen = (sprites: SpriteCache) => {
  const pictures = new Map<string, unknown>(), sent: unknown[] = [];
  const gl = new Proxy({}, {
    get: (_, name) => (...args: unknown[]) => {
      if (name !== 'texSubImage3D') return;
      pictures.set(String(args.slice(2, 5)), args.at(-1));
      sent.push(args.at(-1));
    },
  }) as WebGL2RenderingContext;
  const atlas = new SpriteAtlas(gl, {}, 256, sprites);
  const show = (keys: readonly number[], frames = 1, next?: number) => {
    for (let i = 0; i < frames; i++) {
      atlas.begin();
      for (const key of keys) atlas.get(key, next);
      if (atlas.hasWork) atlas.fill();
    }
    return keys.map((key) => { const s = atlas.get(key); return s && pictures.get(String([s.x, s.y, s.layer])); });
  };
  return { atlas, show, sent };
};
// As many different high-rises as fit on it.
const crowd = (sprites: SpriteCache) => {
  const all = [LIGHT_LIT, LIGHT_DARK].flatMap((light) => towers(STAGE.OPEN, light)), { atlas, show } = screen(sprites);
  let room = 0;
  while (room < all.length && (show(all.slice(0, room + 1), 4), !atlas.full)) room++;
  assert.ok(room > 4 && room < all.length, `room for ${room}`);
  return all.slice(0, room);
};

test('a full texture never leaves a building showing what it was doing before', (t) => withCanvas(() => {
  t.mock.method(performance, 'now', () => 0);
  const sprites = new SpriteCache(), open = crowd(sprites), now = [towers(STAGE.CLOSED)[0], ...open.slice(1)], { atlas, show } = screen(sprites);
  const want = (keys: readonly number[]) => keys.map((key) => sprites.get(key, 256).canvas);
  assert.deepEqual(show(open, 40).map((canvas, i) => canvas === want(open)[i]), open.map(() => true));
  assert.deepEqual(show(now, 3).map((canvas, i) => canvas === want(now)[i]), now.map(() => true));
  assert.equal(atlas.full, false);
}));

test('a full texture makes room for something new without starting over', (t) => withCanvas(() => {
  t.mock.method(performance, 'now', () => 0);
  const sprites = new SpriteCache(), open = crowd(sprites), { atlas, show, sent } = screen(sprites);
  const hotels = [0, 1].map((facing) => viewSprite(viewKey(districtLook(DISTRICT_TYPES.hotel, 'hotel'), facing), LIGHT_LIT));
  show(open, 40);
  const near = open.slice(0, 4), before = sent.length;
  assert.ok(show([...near, ...hotels], 4).every(Boolean));
  for (const key of near) assert.ok(!sent.slice(before).includes(sprites.get(key, 256).canvas), 'what was already up stays up');
  assert.equal(atlas.full, false);
}));

test('the next light gets another try once the view has moved on', (t) => withCanvas(() => {
  t.mock.method(performance, 'now', () => 0);
  const sprites = new SpriteCache(), open = crowd(sprites), { show, sent } = screen(sprites);
  const [day] = towers(STAGE.OPEN, LIGHT_DAY), view = [day, ...open.slice(1)], [night] = open;
  const painted = () => sent.includes(sprites.get(night, 256).canvas);
  show(view, 200, night);
  assert.equal(painted(), false, 'there is no room to paint it ahead of time');
  show([day], 200, night);
  assert.ok(painted());
}));

test('pictures of one size don\u2019t pile up, and those on the screen stay', (t) => withCanvas(() => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const sprites = new SpriteCache(), keys = [STAGE.OPEN, STAGE.BUSY, STAGE.CLOSED].flatMap((stage) => towers(stage));
  const megabytes = () => [...sprites.byBucket.get(256)!.map.values()].reduce((sum, { canvas: c }) => sum + 4 * c.width * c.height, 0) / 2 ** 20;
  for (const key of keys) sprites.get(key, 256);
  const all = megabytes();
  assert.ok(all > 100);
  sprites.evict(now, 256);
  assert.equal(megabytes(), all);
  now = 2000;
  const seen = keys.slice(0, 3).map((key) => sprites.get(key, 256));
  sprites.evict(now, 256);
  assert.ok(megabytes() <= 96 && megabytes() > 80, `${megabytes()} MB`);
  assert.deepEqual(keys.slice(0, 3).map((key) => sprites.byBucket.get(256)!.map.get(key) === seen[keys.indexOf(key)]), [true, true, true]);
}));

test('saved district IDs select the same model for cached sprites, atlas bounds, picking and shadows', () => withCanvas(() => {
  const sprites = new SpriteCache();
  assert.deepEqual(Object.keys(DISTRICT_TYPES).sort(), Object.keys(ROSTER).sort());
  for (const [i, key] of (Object.keys(ROSTER) as DistrictKey[]).entries()) {
    const type = DISTRICT_TYPES[key], def = BUILDINGS[type], art = DISTRICT_ART[key];
    assert.equal(type, 41 + i, key);
    assert.deepEqual([def.key, def.art, def.size, def.variants, def.height], [key, type, art.size, art.variants, art.height]);
    const look = buildingLook({ type, variant: 255 });
    assert.equal(look, districtLook(type, key, 255));
    assert.equal(stockArt(look), districtArt);
    const bounds = spriteBounds(look, 32);
    const sprite = sprites.get(viewSprite(viewKey(look, 3), LIGHT_LIT), 32);
    inside(sprite, key);
    assert.deepEqual([sprite.canvas.width, sprite.canvas.height, sprite.ax, sprite.ay],
      [bounds.canvas.width, bounds.canvas.height, bounds.ax, bounds.ay]);
    const mass = art.massing(255);
    assert.equal(stockArt(look).geometry.viewBoxes(look, 3).length, mass.length);
    assert.equal(stockArt(look).geometry.shadowShapes(look, 3).length, mass.length);
  }
}));

test('districtBuildingArt owns its looks, paints them and gives picking and shadow geometry in every rotation', () => withCanvas(() => {
  const types = Object.fromEntries(DISTRICT_KEYS.map((key, i) => [key, 180 + i])) as Record<DistrictKey, number>;
  const art = districtBuildingArt(types);
  for (const key of DISTRICT_KEYS) {
    const d = DISTRICT_ART[key];
    for (const facing of [0, 1, 2, 3]) {
      const look = art.look(key, d.variants + 1, STAGE.EVENT, facing);
      assert.deepEqual([lookFamily(look), lookType(look), lookVariant(look), lookSize(look), lookStage(look), lookFacing(look)],
        [LOOK_BUILDING, types[key], 1 % d.variants, d.size, STAGE.EVENT, facing]);
      assert.equal(look, districtLook(types[key], key, d.variants + 1, STAGE.EVENT, facing));
      assert.ok(art.owns(look) && art.keyOf(look) === key);
      assert.equal(art.height(look), d.height);
      for (let rot = 0; rot < 4; rot++) {
        const boxes = art.geometry.viewBoxes(look, rot), hulls = art.geometry.shadowShapes(look, rot);
        assert.equal(boxes.length, d.massing(1 % d.variants, STAGE.EVENT).length);
        assert.equal(hulls.length, boxes.length);
        for (const [a0, b0, a1, b1] of boxes) assert.ok(a0 >= -0.05 && b0 >= -0.05 && a1 <= d.size + 0.05 && b1 <= d.size + 0.05);
        // Facing f seen with rotation r is the facing-0 look seen with rotation f + r.
        assert.deepEqual(boxes, art.geometry.viewBoxes(art.look(key, d.variants + 1, STAGE.EVENT, 0), (facing + rot) & 3));
      }
      assert.ok(art.geometry.top(look) <= d.height + 1e-9);
    }
    const look = art.look(key);
    inside(paintBuildingSprite(viewSprite(viewKey(look, 1), LIGHT_LIT), 48, art), `${key} through paintBuildingSprite`);
  }
  assert.equal(art.owns(makeLook(LOOK_BUILDING, 3, 0, 1, 1, 0, 0)), false, 'a Shop is not district art');
  assert.throws(() => districtBuildingArt({ machine_shop: 200, cannery: 200 }), /two keys/);
  assert.throws(() => districtBuildingArt({ machine_shop: 300 }), RangeError);
  assert.throws(() => art.paint({} as never, makeLook(LOOK_BUILDING, 3, 0, 1, 1, 0, 0)), RangeError);
}));

test('plumes and fronts turn with the facing as the painter turns the model', () => {
  for (let d = 0; d < 4; d++) assert.equal(frontFacing(d), houseFacingToward(d));
  for (const key of DISTRICT_KEYS) {
    const art = DISTRICT_ART[key];
    for (let f = 0; f < 4; f++) {
      const turned = districtPlumes(key, f);
      assert.equal(turned.length, art.plumes.length);
      turned.forEach((q, i) => {
        const o = art.plumes[i];
        assert.deepEqual([q.x, q.y, q.z, q.kind], [rotX(f, art.size, o.x, o.y), rotY(f, art.size, o.x, o.y), o.z, o.kind]);
      });
    }
  }
  assert.ok(DISTRICT_KEYS.some((k) => DISTRICT_ART[k].plumes.some((q) => q.kind === 'smoke')), 'a smokestack to hand to the particles');
});

// ---- The working example -------------------------------------------------------------------------

test('the working example draws district buildings beside a real town through the real scene, every rotation, day and night', (t) => withCanvas(() => {
  t.mock.method(Math, 'random', () => { throw new Error('district art drew a random number'); });
  const ex = buildDistrictTown();
  const save = ex.town.toSave(), version = ex.town.world.version, ours = new Set(Object.values(EXAMPLE_TYPES));
  assert.ok(ex.sites.length >= 12 && new Set(ex.sites.map((s) => DISTRICT_ART[s.key].family)).size === 4, 'every family, in several sizes');
  for (let rot = 0; rot < 4; rot++) {
    for (const night of [0, 1]) {
      const list = drawDistrictTown(new Canvas().ctx as unknown as CanvasRenderingContext2D, ex, { width: 1400, height: 1000, rot, night });
      const seen = new Set<number>();
      for (let i = 0; i < list.count; i++) {
        if ((list.kind[i] === SPRITE || list.kind[i] === SLICE) && lookFamily(list.key[i]) === LOOK_BUILDING) seen.add(lookType(list.key[i]));
      }
      for (const site of ex.sites) assert.ok(seen.has(site.record.type), `rot ${rot} night ${night}: ${site.key} is drawn`);
      assert.ok([...seen].some((type) => !ours.has(type)), 'the ordinary town is drawn with it');
    }
  }
  // Picking, the selection outline and shadows come from the district massing, turned to face the road.
  for (const site of ex.sites) {
    const art = DISTRICT_ART[site.key];
    assert.equal(lookFacing(site.look), lookFacing(ex.appearance.restingLook(site.record)));
    for (let rot = 0; rot < 4; rot++) assert.equal(ex.appearance.viewBoxes(site.record, rot).length, art.massing(site.record.variant, lookStage(site.look)).length);
    assert.ok(ex.appearance.top(site.record) > 0 && ex.appearance.top(site.record) <= art.height + 1e-9);
  }
  assert.ok(drawDistrictSheet(new Canvas().ctx as unknown as CanvasRenderingContext2D, { bucket: 32 }) > 1500);
  assert.equal(ex.town.world.version, version);
  assert.deepEqual(ex.town.toSave(), save, 'drawing never changes the town');
}));
