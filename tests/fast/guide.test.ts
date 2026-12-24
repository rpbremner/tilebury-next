import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BT, BUILDINGS, CATEGORIES, buildingLock, isPlot, lockText } from '../../src/core/catalog.ts';
import { OVERLAYS, POP_MILESTONES, SIM_STEP, TICKS_PER_MONTH, TOOLS } from '../../src/core/config.js';
import { POINTS } from '../../src/core/effects.ts';
import { NEWS_LIMIT, headline } from '../../src/core/news.ts';
import { Town } from '../../src/core/town.ts';
import { TRADE_ITEMS, offers, tradeItem } from '../../src/core/trade-items.ts';
import { MUSIC_TRACKS } from '../../src/ui/audio.js';
import { buildingCard, farmForecast } from '../../src/ui/build-info.ts';
import { encyclopedia, guideFacts, streetReactions, type CatalogOptions } from '../../src/ui/guide-catalog.ts';
import { ENCYCLOPEDIA_STATUS as status, REACTION_TEXT, SHEEP_SOURCE, type EncyclopediaCategoryId } from '../../src/ui/guide-copy.ts';
import { happinessChips } from '../../src/ui/inspector.ts';
import { civicTown, releaseSquirrels } from './fixtures/civic.ts';
import { factoryRow, millStreet } from './fixtures/factory-row.ts';
import { farm } from './fixtures/sheep-trade.ts';
import { budgetTown } from './lib/towns.ts';

function lookup(town: Town, granted = new Set<string>(), options?: CatalogOptions) {
  const pages = encyclopedia(town, {
    lock: (i: number) => lockText(MUSIC_TRACKS[i].unlock, granted.has(MUSIC_TRACKS[i].id)),
  }, guideFacts(), options);
  return (id: EncyclopediaCategoryId) => pages.find(chapter => chapter.id === id)!.entries;
}

test('catalog families cover every plot once; tools and effects agree with the toolbar and inspector', () => {
  const { town } = budgetTown(), entries = lookup(town);
  const buildings = entries('buildings'), plots = [...buildings, ...entries('outcomes')];
  assert.deepEqual(plots.flatMap(e => e.aliases!).sort(), Object.values(BUILDINGS).map(d => d.key).sort());
  for (const def of Object.values(BUILDINGS)) {
    const page = plots.find(e => e.aliases!.includes(def.key))!, card = buildingCard(def);
    assert.ok(page.name && page.text && page.how);
    const info = JSON.stringify(page.facts);
    if (def.kind !== 'ruins') assert.ok(info.includes(card.size), def.key);
    if (def.kind === 'farm') {
      // Each plot size has its own line. A grower has one size, so its card says it all.
      const size = page.facts?.find(([name]) => name.includes(card.size));
      assert.ok((isPlot(def) ? size?.[1] : page.text)?.includes(farmForecast(def)), def.key);
      if (isPlot(def)) assert.doesNotMatch(page.text, /Feeds \d+ at maturity/);
    }
    if (def.group && TOOLS.some(t => t.id === def.key)) assert.ok(info.includes(card.price), def.key);
    if (def.kind === 'outcome') {
      assert.equal(page.status, status.notSeen);
      assert.equal(page.quote, undefined);
      assert.doesNotMatch(info, /Price|\$0\b/);
    }
  }
  assert.deepEqual(entries('tools').map(e => e.id), [
    ...TOOLS.filter(t => !t.building).map(t => t.id), ...OVERLAYS.filter(o => o.id !== 'none').map(o => o.id),
  ]);
  const home = { type: BT.HOUSE, occ: 1, fire: 1, road: true, comp: 0 };
  const factors = { park: 1, shop: 1, civic: 1, nature: 1, police: 1, fire: 1, poll: 1, crime: 1, traffic: 1 };
  const network = { residents: 1, labor: 1, jobs: 0, outside: 0, workers: 0, jobless: 1, fill: 0 };
  const chips = [...happinessChips(home, factors, network), ...happinessChips(home, factors, null)].map(c => c[1]);
  for (const key of Object.keys(POINTS)) {
    const e = entries('effects').find(e => e.id === key)!;
    assert.ok(chips.includes(`${e.sub} ${e.name}`), key);
  }
});

test('a hidden Sheep tool has no purchase price; new buildings and reaction records need no hand-built page', () => {
  const { town } = budgetTown();
  town.mode = 'sandbox';
  const original = [...TOOLS], farms = CATEGORIES.find(g => g.id === 'farms')!, originalName = farms.name;
  const type = Math.max(...Object.values(BT)) + 1;
  const extra = { ...BUILDINGS[BT.FACTORY], key: 'test-works', name: 'Test Works', unlock: 'Add a road.' };
  try {
    Object.assign(farms, { name: 'Agriculture' });
    Object.assign(BUILDINGS, { [type]: extra });
    TOOLS.splice(0, TOOLS.length, ...original.filter(t => {
      const def = t.building && BUILDINGS[t.building];
      return !def || def.kind !== 'farm' || def.focus !== 'sheep';
    }), { id: extra.key, building: type, group: extra.group, key: '', mode: 'single' });
    assert.equal(lookup(town)('buildings').find(e => e.id === extra.key)?.status, status.unlocked);
    town.settings.allBuildingsUnlocked = false;
    const entries = lookup(town, undefined, {
      reactions: () => [{ id: 'test', name: 'Reaction', art: { icon: 'happy' }, text: 'Activity', how: 'Cause', seen: false, notice: 'Surprise' }],
    });
    const sheep = entries('buildings').filter(e => e.aliases?.includes(BUILDINGS[BT.SHEEP_FARM_3].key));
    assert.equal(sheep.length, 1);
    assert.equal(sheep[0].group, farms.name);
    assert.equal(sheep[0].how, SHEEP_SOURCE.livestock);
    assert.equal(sheep[0].status, status.notBuilt);
    assert.doesNotMatch(JSON.stringify(sheep[0].facts), /Price|Menu|\$/);
    const works = entries('buildings').find(e => e.id === extra.key)!;
    assert.equal(works.state, 'locked');
    assert.equal(works.how, buildingLock(type, town));
    assert.ok(entries('effects').find(e => e.id === 'poll')?.links?.some(l => 'entry' in l && l.entry === extra.key));
    const reaction = entries('effects').find(e => e.id === 'test')!;
    assert.deepEqual([reaction.name, reaction.how, reaction.status, reaction.quote], ['Reaction', 'Cause', status.notSeen, undefined]);
  } finally {
    Object.assign(farms, { name: originalName });
    Reflect.deleteProperty(BUILDINGS, type);
    TOOLS.splice(0, TOOLS.length, ...original);
  }
});

test('the Guide uses real title, art and street evidence without revealing unseen reactions or reading News', () => {
  const { town, to } = factoryRow();
  const pages = () => lookup(town, undefined, { reactions: streetReactions });
  const building = (id: string) => pages()('buildings').find(e => e.id === id)!;
  const seen = () => pages()('effects').filter(e => e.status === status.seen).map(e => e.id);
  assert.equal(building('clinic').how, buildingLock(BT.CLINIC, town));
  to(14);
  assert.equal(building('clinic').status, status.unlocked);
  const hidden = pages()('effects').filter(e => e.state === 'unknown');
  assert.deepEqual(hidden.map(e => e.id), ['complaints', 'lofts', 'riot', 'match', 'squirrels']);
  for (const e of hidden) {
    assert.equal(e.name, REACTION_TEXT.notSeenName);
    assert.equal(e.text, REACTION_TEXT.notSeenText);
    assert.equal(e.quote, undefined);
  }
  to(15);
  assert.deepEqual(seen(), ['complaints']);
  to(28);
  assert.deepEqual(seen(), ['complaints', 'lofts']);
  assert.equal(building('street_sculpture').status, status.locked);
  to(34);
  const before = town.toSave();
  assert.equal(building('street_sculpture').status, status.unlocked);
  assert.ok(building('street_sculpture').facts?.some(([, v]) => v.includes('Public Art')));
  assert.equal(building('fountain').how, buildingLock(BT.FOUNTAIN, town));
  assert.deepEqual(town.toSave(), before);
  for (let i = 0; i < NEWS_LIMIT; i++) town.recordNews({ kind: 'note', text: 'Later news' });
  assert.deepEqual(seen(), ['complaints', 'lofts']);
  const mill = millStreet();
  for (let i = 0; i < 18; i++) mill.update(SIM_STEP, 1);
  const riot = streetReactions(mill).find(r => r.id === 'riot')!;
  assert.ok(riot.seen);
  assert.equal(riot.text, headline({ kind: 'riot' }, mill.name));
});

test('match and park discoveries use real events, not a schedule, and never mark News read', () => {
  const { town, to } = civicTown();
  const seen = () => streetReactions(town).filter(r => r.seen).map(r => r.id);
  const travel = to(32);
  assert.deepEqual(seen(), []);
  to(travel.kickoff);
  assert.deepEqual(seen(), ['match']);
  const result = to(travel.fullTime).last!;
  assert.ok(releaseSquirrels(town));
  town.setOddEvents(false);
  const saved = town.toSave();
  town.fromSave(saved);
  const entries = lookup(town, undefined, { reactions: streetReactions })('effects');
  assert.deepEqual(entries.filter(e => e.status === status.seen).map(e => e.id), ['match', 'squirrels']);
  assert.equal(entries.find(e => e.id === 'match')?.text, headline({ kind: 'match', ...result }, town.name));
  assert.deepEqual(town.toSave(), saved);
  for (let i = 0; i < NEWS_LIMIT; i++) town.recordNews({ kind: 'note', text: 'Later news' });
  assert.deepEqual(seen(), ['match'], 'only the Stadium still has a record');
});

test('a v5 town shows only surviving evidence of discoveries, independently of population locks and music grants', () => {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.fromSave(JSON.parse(readFileSync(new URL('./fixtures/meadowbank-v5.json', import.meta.url), 'utf8')));
  const before = town.toSave(), initial = lookup(town);
  const get = (category: EncyclopediaCategoryId, id: string) => lookup(town)(category).find(e => e.id === id)!;
  const fiddle = tradeItem('secondhand-fiddle'), pad = tradeItem('practice-pad');
  assert.equal(get('goods', fiddle.id).quote, fiddle.note);
  assert.equal(get('goods', pad.id).quote, undefined);
  assert.equal(get('goods', pad.id).status, status.notFound);
  for (const item of TRADE_ITEMS.filter(i => !i.retired)) {
    const page = initial('goods').find(e => e.id === item.id)!;
    assert.equal(page.name, item.name);
    assert.ok(page.text && page.how?.includes(BUILDINGS[item.partnerType].name));
    if (item.id !== fiddle.id) assert.equal(page.quote, undefined);
  }
  assert.deepEqual(town.toSave(), before);
  while (town.sim.tick < 11 * TICKS_PER_MONTH) town.update(SIM_STEP, 1);
  assert.equal(get('goods', pad.id).quote, pad.note);
  assert.equal(get('outcomes', 'wool_mill').status, status.seen);
  const converted = town.toSave();
  assert.ok(town.demolish(farm.id));
  assert.equal(get('goods', fiddle.id).status, status.found, 'still in recent news');
  const expire = () => {
    for (let i = 0; i < NEWS_LIMIT; i++) town.recordNews({ kind: 'note', text: 'Later report' });
  };
  expire();
  assert.equal(get('goods', fiddle.id).status, status.notFound);
  assert.equal(get('outcomes', 'wool_mill').status, status.notSeen);
  town.fromSave(converted);
  expire();
  assert.equal(get('goods', fiddle.id).quote, fiddle.note, 'the former farm still has its last trades');
  assert.equal(get('outcomes', 'wool_mill').status, status.seen);
  const late = TRADE_ITEMS.find(i => i.stage === 'Grown' && !i.retired)!;
  const at = POP_MILESTONES.findIndex(n => offers(n).get(late.partnerType)?.includes(late));
  assert.equal(get('goods', late.id).state, 'locked');
  assert.ok(get('goods', late.id).how?.includes(String(POP_MILESTONES[at])));
  town.milestone = at + 1;
  assert.equal(get('goods', late.id).status, status.notFound);
  const [next, granted] = MUSIC_TRACKS.filter(s => s.unlock);
  const songs = lookup(town, new Set([granted.id]))('songs');
  assert.deepEqual(songs.map(s => s.name), MUSIC_TRACKS.map(s => s.name));
  assert.deepEqual(songs.filter(s => s.state === 'next').map(s => s.id), [next.id]);
  assert.equal(songs.find(s => s.id === granted.id)?.status, status.unlocked);
  assert.equal(get('outcomes', 'studio').status, status.notSeen);
});
