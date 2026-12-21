// node tests/browser/match-day.ts            isolated smoke of Park Street in the real game: the
//                                            night match at tick 240 with squirrels released on the
//                                            road beside the Stadium, then a quiet night, and a day
//                                            match, in four views and both renderers
// node tests/browser/match-day.ts --shots    also saves a few pictures in dist/arena-shots/
// node tests/browser/match-day.ts --show     opens the town at dusk before the night match, with
//                                            the squirrels out, to play (Space starts the clock)
// Real Budget cities in disposable browser contexts, built into dist/site. The squirrels are
// released with the test fixture before the city is opened; the game itself never offers that.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { buildSite, ROOT } from '../../scripts/build.ts';
import { BT, SIM_STEP } from '../../src/core/config.js';
import { LIGHT_LIT, LOOK_BUILDING, LOOK_STREET, lookFamily, lookLevel, lookStage, lookType } from '../../src/core/look.ts';
import { PLAY, STANDS } from '../../src/view/arena/stands.ts';
import { ROLE, THING } from '../../src/view/street/looks.ts';
import { civicTown, releaseSquirrels } from '../fast/fixtures/civic.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serve } from './lib/server.ts';

const SHOTS = join(ROOT, 'dist', 'arena-shots');

// Park Street at `from`, with the squirrels let out on the road by the park then if `release`.
function opening(from: number, release: boolean) {
  const { town, to, stadium } = civicTown();
  to(from);
  if (release) assert.ok(releaseSquirrels(town));
  return { town, stadium: stadium.id };
}

async function open(browser: Browser, url: string, renderer: string, from: number, release: boolean, zoom = 40) {
  const { town, stadium } = opening(from, release);
  const context: BrowserContext = await browser.newContext({ viewport: { width: 960, height: 640 } });
  const camera = { u: 0.5, v: 11.2, zoom, rot: 0 };
  await context.addInitScript(([key, settings, save]) => {
    if (localStorage.getItem(key) !== null) return;
    localStorage.setItem(key, save);
    localStorage.setItem(settings, JSON.stringify({ music: false, sound: false, fires: false, allBuildingsUnlocked: false }));
  }, [SAVE_KEY, SETTINGS_KEY, JSON.stringify({ ...town.toSave(), camera })]);
  const { page, errors } = await openGame(context, `${url}?renderer=${renderer}`, 240);
  return { context, page, errors, stadium };
}

// Plays the town on to `tick` two frames a tick, as the game does (so the view sees the fan cars
// come in), then draws it from `rot` centered on the Stadium and reports the frame's records.
async function sample(page: Page, stadium: number, tick: number, rot: number) {
  return page.evaluate(({ tick, rot, step, stadium }) => {
    const g = (window as any).tilebury, r = g.renderer;
    g.setSpeed(0);
    while (g.sim.tick < tick) {
      g.town.update(step / 2, 1);
      g.appearance.update(step / 2);
      r.render(1 / 60);
    }
    r.rot = rot;
    const b = g.world.buildings.get(stadium);
    r.centerOn(b.x + 2, b.y + 2);
    const gpu = r.webgl, draw = gpu?.draw;
    let submitted = false;
    if (gpu) gpu.draw = function (...args: unknown[]) { return submitted = draw.apply(this, args); };
    try {
      r.render(0);
      // The atlas spreads cold uploads across frames.
      for (let i = 0; gpu && !submitted && i < 24; i++) r.render(0);
    } finally {
      if (gpu) gpu.draw = draw;
    }
    const list = r.frameList, looks: number[] = [], lights: number[] = [];
    let glows = 0;
    for (let i = 0; i < list.count; i++) {
      if (list.kind[i] === 3 && list.depth[i] >= 0) glows++;
      if (list.kind[i] !== 1 && list.kind[i] !== 2) continue;
      looks.push(list.key[i]);
      lights.push(list.light[i]);
    }
    const day = g.town.matches.get(stadium), [sx, sy] = r.toScreen(b.x + 2, b.y + 2, 0.6);
    return { looks, lights, glows, gpu: !!gpu, submitted, tick: g.sim.tick, night: g.nightFactor(), visit: !!g.town.squirrels,
      fixture: day?.current ? (day.current.tickets ? 'arrivals' : 'match') : day?.last ? `after ${day.last.result}` : 'none',
      attendance: day?.current?.attendance ?? day?.last?.attendance ?? 0, sx, sy, w: r.w, h: r.h };
  }, { tick, rot, step: SIM_STEP, stadium });
}

type Sample = Awaited<ReturnType<typeof sample>>;

function read(s: Sample) {
  const stadium = s.looks.map((k, i) => [k, s.lights[i]]).filter(([k]) => lookFamily(k) === LOOK_BUILDING && lookType(k) === BT.STADIUM);
  const street = s.looks.filter(k => lookFamily(k) === LOOK_STREET).map(lookType);
  assert.ok(stadium.length > 0, 'the Stadium is in view');
  return {
    stands: Math.max(...stadium.map(([k]) => lookStage(k))), play: Math.max(...stadium.map(([k]) => lookLevel(k))),
    lit: stadium.every(([, l]) => l === LIGHT_LIT), dark: stadium.every(([, l]) => l !== LIGHT_LIT),
    fans: street.filter(t => t === ROLE.FAN).length, squirrels: street.filter(t => t === THING.SQUIRREL).length,
    glows: s.glows,
  };
}

async function shot(page: Page, s: Sample, name: string, w = 560, h = 400) {
  mkdirSync(SHOTS, { recursive: true });
  const x = Math.max(0, Math.min(s.w - w, s.sx - w / 2)), y = Math.max(0, Math.min(s.h - h, s.sy - h * 0.55));
  await page.screenshot({ path: join(SHOTS, `${name}.png`), clip: { x, y, width: w, height: h } });
}

function check(s: Sample, renderer: string) {
  assert.equal(s.gpu, renderer === 'webgl2', 'the smoke needs both back ends');
  assert.equal(s.submitted, s.gpu, 'WebGL2 should finish warming the match-day sprites');
}

async function smoke(url: string, shots: boolean) {
  const browser = await launch(), report: Record<string, unknown> = {};
  try {
    for (const renderer of ['webgl2', 'canvas']) {
      const pictures = shots && renderer === 'webgl2';
      // The night match, with the squirrels holding the road the fans drive in on.
      const night = await open(browser, url, renderer, 232, true);
      const arriving = await sample(night.page, night.stadium, 236, 0);
      check(arriving, renderer);
      const a = read(arriving);
      assert.ok(arriving.fixture === 'arrivals' && arriving.night > 0.9 && a.dark && a.stands >= STANDS.HALF && a.play === PLAY.NONE, JSON.stringify({ arriving, a }));
      assert.ok(a.squirrels >= 6 && a.glows === 0, JSON.stringify(a));
      if (pictures) await shot(night.page, arriving, 'night-arrivals-squirrels-r0');
      const views = [];
      for (let rot = 0; rot < 4; rot++) {
        const s = await sample(night.page, night.stadium, 240, rot);
        check(s, renderer);
        const m = read(s);
        assert.ok(s.fixture === 'match' && m.lit && m.stands >= STANDS.HALF && m.play >= PLAY.MATCH, `rot ${rot}: ${JSON.stringify({ s: s.fixture, m })}`);
        assert.ok(m.glows >= 5 && m.squirrels >= 6 && m.fans >= 3, `rot ${rot}: ${JSON.stringify(m)}`);
        views.push(m);
        if (pictures || (shots && rot === 0)) await shot(night.page, s, `night-match-${renderer}-r${rot}`);
      }
      const leaving = await sample(night.page, night.stadium, 258, 0);
      const l = read(leaving);
      assert.ok(leaving.fixture.startsWith('after') && l.dark && l.fans >= 3 && l.glows === 0, JSON.stringify({ f: leaving.fixture, l }));
      if (pictures) await shot(night.page, leaving, `night-full-time-${leaving.fixture.replace(' ', '-')}-r0`);
      const quiet = await sample(night.page, night.stadium, 288, 0);
      const q = read(quiet);
      assert.ok(quiet.night > 0.9 && q.dark && q.stands === STANDS.EMPTY && q.play === PLAY.NONE, JSON.stringify(q));
      assert.ok(q.glows === 0 && q.fans === 0 && q.squirrels === 0 && !quiet.visit, JSON.stringify(q));
      if (pictures) await shot(night.page, quiet, 'quiet-night-r0');
      assert.deepEqual(night.errors, []);
      await night.context.close();

      // A day match: no floodlights, so the crowd, the teams and the fans carry it.
      const day = await open(browser, url, renderer, 34, true);
      const early = await sample(day.page, day.stadium, 42, 0);
      const e = read(early);
      assert.ok(early.night < 0.05 && e.stands >= STANDS.SPARSE && e.squirrels >= 6, JSON.stringify(e));
      if (pictures) await shot(day.page, early, 'day-arrivals-squirrels-r0');
      const match = await sample(day.page, day.stadium, 52, 0);
      const d = read(match);
      assert.ok(match.fixture === 'match' && d.play >= PLAY.MATCH && d.stands >= STANDS.HALF && d.fans >= 3 && d.glows === 0, JSON.stringify(d));
      if (shots) await shot(day.page, match, `day-match-${renderer}-r0`);
      const after = await sample(day.page, day.stadium, 66, 1);
      const f = read(after);
      assert.ok(after.fixture.startsWith('after') && f.fans >= 3, JSON.stringify({ fixture: after.fixture, f }));
      if (pictures) await shot(day.page, after, `day-full-time-${after.fixture.replace(' ', '-')}-r1`);
      assert.deepEqual(day.errors, []);
      await day.context.close();

      if (pictures) {
        // Closer in, as a player looks at the road the squirrels hold.
        const near = await open(browser, url, renderer, 232, true, 80);
        const s = await sample(near.page, near.stadium, 238, 0);
        await shot(near.page, s, 'night-squirrels-zoom80-r0', 640, 440);
        const lit = await sample(near.page, near.stadium, 240, 2);
        await shot(near.page, lit, 'night-match-zoom80-r2', 640, 440);
        await near.context.close();
        const close = await open(browser, url, renderer, 34, true, 80);
        const m = await sample(close.page, close.stadium, 52, 0);
        await shot(close.page, m, 'day-match-zoom80-r0', 640, 440);
        const out = await sample(close.page, close.stadium, 68, 0);
        await shot(close.page, out, 'day-full-time-zoom80-r0', 640, 440);
        await close.context.close();
      }
      report[renderer] = { arriving: { attendance: arriving.attendance, ...a }, night: views[0], leaving: { fixture: leaving.fixture, ...l }, quiet: q, day: d, after: { fixture: after.fixture, ...f } };
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify(report, null, 1));
  if (shots) console.log(`Pictures in ${SHOTS}`);
}

async function show(url: string) {
  const browser = await chromium.launch({ channel: 'msedge', headless: false });
  try {
    const { town } = opening(200, true);
    const context = await browser.newContext({ viewport: null });
    await context.addInitScript(([key, save]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, save);
    }, [SAVE_KEY, JSON.stringify({ ...town.toSave(), camera: { u: 0.5, v: 11.2, zoom: 40, rot: 0 } })]);
    const page = await context.newPage();
    await page.goto(url);
    await page.evaluate(() => (window as any).tilebury.setSpeed(0));
    console.log('Press Space to play. Close the window to discard the demonstration city.');
    await page.waitForEvent('close', { timeout: 0 });
  } finally { await browser.close(); }
}

const site = await serve(process.env.TILEBURY_SITE || await buildSite(join(ROOT, 'dist', 'site')));
try {
  if (process.argv.includes('--show')) await show(site.url);
  else await smoke(site.url, process.argv.includes('--shots'));
} finally { await site.close(); }
