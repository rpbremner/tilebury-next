/* A read-only index of the catalogs and the records still in this city. Open it once
   per visit: looking something up never visits a site, reads News or claims a reward. */
import {
  BT, BUILDINGS, CATEGORIES, FARM_SIZES, buildingLock, isPlot, lockText,
  type BuildingDef, type HouseLevel,
} from '../core/catalog.ts';
import { REAL_LIFE, type ExpansionKey } from '../core/catalog-copy.ts';
import {
  BRIDGE_COST, BRIDGE_UPKEEP, GAME_TITLE, OVERLAYS, POP_MILESTONES, ROAD_COST, ROAD_UPKEEP,
  START_FUNDS, TAX_PER_RESIDENT, TAX_PER_WORKER, TOOLS, type Tool,
} from '../core/config.js';
import { LABOR_SHARE, TAX_RATES, scaleTax, type TaxRate } from '../core/economy.ts';
import { BASE_HAPPINESS, POINTS, VIEW_REACH } from '../core/effects.ts';
import { GROWTH_MONTHS, MATURE_MONTHS, MIN_TRADE_WAIT, MAX_TRADE_WAIT } from '../core/farms.ts';
import { assessHouse, type HouseCheck, type HouseProgress } from '../core/houses.ts';
import { stadiumUse, type MatchResult } from '../core/matches.ts';
import { NEWS_LIMIT, headline, type StreetStory } from '../core/news.ts';
import type { Building, Town } from '../core/town.ts';
import { TRADE_ITEMS, offers } from '../core/trade-items.ts';
import { fmtInt, fmtMoney } from '../core/util.js';
import { MUSIC_TRACKS, type Music } from './audio.js';
import { buildingCard, farmForecast, landscapeHint, smokeSources } from './build-info.ts';
import {
  CITY_STATISTICS, DATA_VIEW_TEXT, EFFECTS, ENCYCLOPEDIA_CATEGORIES, ENCYCLOPEDIA_GROUPS as groups,
  ENCYCLOPEDIA_LABELS as label, ENCYCLOPEDIA_STATUS as status, FARM_STAGES, HOUSE_LEVEL_TEXT,
  HOW_TO_GET, NATURE_SOURCES, NOUNS, OUTCOME_TEXT, REACTION_TEXT, SHEEP_SOURCE, counted, fillGuide,
  type EffectKey, type EncyclopediaCategory, type EncyclopediaCategoryId, type GuideArt,
  type GuideFacts, type GuideLink,
} from './guide-copy.ts';
import { LEVELS, levelName } from './house-inspector.ts';
import { taxText } from './inspector.ts';
import { toolName } from './markup.ts';
import { quotesIncome } from './operation-info.ts';

export type Picture = GuideArt | { icon: string } | { item: string } | { level: HouseLevel }
  | { farm: BuildingDef; stage: number };
export type Fact = readonly [label: string, value: string, style?: 'key' | 'good' | 'bad'];

export interface Entry {
  id: string;
  aliases?: string[]; // All sizes link to the same page.
  name: string;
  art: Picture;
  group?: string;
  state?: 'unknown' | 'locked' | 'next';
  status?: string;
  sub?: string;
  text: string;
  facts?: Fact[];
  how?: string;
  keep?: string;
  quote?: string;
  real?: string; // One true thing about places like it.
  links?: GuideLink[];
}

export interface Chapter extends EncyclopediaCategory {
  entries: Entry[];
}

// Only register reactions supplied by the running game. Keep the surprise out of
// the title, description and search index; a notice needs evidence in this city.
export interface GuideReaction {
  id: string;
  name: string;
  art: GuideArt;
  text: string;
  how: string;
  seen: boolean;
  notice?: string;
}

export interface CatalogOptions {
  reactions?: (town: Town) => readonly GuideReaction[];
  overlayEnds?: Readonly<Record<string, readonly string[]>>;
  toolCostText?: (tool: Tool) => string;
}

export function streetReactions(town: Town): GuideReaction[] {
  const { blocks, riot } = town.street;
  let result: MatchResult | undefined = town.news.items.findLast(item => item.kind === 'match');
  let live = '';
  for (const { siteId, current, last } of town.matches.values()) {
    if (last && (!result || last.kickoff > result.kickoff)) result = last;
    if (current && stadiumUse(town, siteId)?.stage === 'match') {
      live = `Fans admitted / tickets issued: ${fmtInt(current.attendance)} / ${fmtInt(current.target)}`;
    }
  }
  const match = live || (result ? headline({ kind: 'match', ...result }, town.name) : '');
  function entry(kind: StreetStory['kind'] | 'squirrels' | 'match', recorded: boolean, name: string, art: GuideArt, how: string): GuideReaction {
    const seen = recorded || town.news.items.some(item => item.kind === kind);
    return {
      id: kind, seen, how,
      name: seen ? name : REACTION_TEXT.notSeenName,
      art: seen ? art : { icon: 'help' },
      text: !seen ? REACTION_TEXT.notSeenText : kind === 'match' ? match : headline({ kind }, town.name),
    };
  }
  const smoke = `Occupied homes in a working ${BUILDINGS[BT.FACTORY].name}\u2019s smoke`;
  return [
    entry('complaints', blocks.some(b => !!b.complaints), 'Smoke Complaints Window', { building: 'office' },
      `${smoke} \u00b7 Working ${BUILDINGS[BT.OFFICE].name} on the same roads`),
    entry('lofts', blocks.some(b => !!b.firstLoft), 'Smokestack Lofts', { icon: 'home' }, smoke),
    entry('riot', riot, 'Riots', { icon: 'people' }, `${CITY_STATISTICS.residents.happiness} < 10%`),
    entry('match', !!match, 'Match days', { building: 'stadium' }, `${BUILDINGS[BT.STADIUM].name} \u00b7 Road and staff`),
    entry('squirrels', !!town.squirrels || town.news.items.some(i => i.kind === 'squirrelsGone'),
      'Squirrels', { building: 'park' }, 'Odd events \u00b7 Park by a road'),
  ];
}

const list = new Intl.ListFormat('en-US');
const percent = (value: number) => value.toLocaleString('en-US', { style: 'percent' });
const menuName = (id: string) => CATEGORIES.find(g => g.id === id)!.name;
const dataViews = () => OVERLAYS.filter(o => o.id !== 'none');
const buildingLink = (type: number): GuideLink => ({ category: 'buildings', entry: BUILDINGS[type].key });

export function guideFacts(rate: TaxRate = 'normal'): GuideFacts {
  const sizes = Object.entries(FARM_SIZES).map(([n, name]) => `${name} ${n}\u00d7${n}`);
  const free = MUSIC_TRACKS.filter(s => !s.unlock).length;
  const farmsMenu = menuName('farms');
  const direct = TOOLS.some(({ building }) => {
    const def = building && BUILDINGS[building];
    return def && def.group && def.kind === 'farm' && def.focus === 'sheep';
  });
  return {
    homesMenu: menuName('homes'), commerceMenu: menuName('commerce'), industryMenu: menuName('industry'),
    farmsMenu, servicesMenu: menuName('services'), landscapeMenu: menuName('land'),
    gameTitle: GAME_TITLE, farmSizes: `${fmtInt(sizes.length)} sizes: ${list.format(sizes)}`,
    firstHarvest: fmtInt(GROWTH_MONTHS), fullHarvest: fmtInt(MATURE_MONTHS),
    tradeWindow: `${fmtInt(MIN_TRADE_WAIT)} to ${fmtInt(MAX_TRADE_WAIT)}`,
    sheepSource: direct ? fillGuide(SHEEP_SOURCE.build, { farmsMenu }) : SHEEP_SOURCE.livestock,
    baseHappiness: fmtInt(BASE_HAPPINESS), viewReach: fmtInt(VIEW_REACH), laborShare: percent(LABOR_SHARE),
    dataViews: list.format(dataViews().map(o => o.name.toLowerCase())), newsLimit: fmtInt(NEWS_LIMIT),
    freeSongs: fmtInt(free), earnedSongs: fmtInt(MUSIC_TRACKS.length - free),
    startFunds: fmtMoney(START_FUNDS), roadUpkeep: taxText(ROAD_UPKEEP), bridgeUpkeep: taxText(BRIDGE_UPKEEP),
    taxRate: TAX_RATES[rate].label,
    taxResident: taxText(scaleTax(TAX_PER_RESIDENT, rate)), taxWorker: taxText(scaleTax(TAX_PER_WORKER, rate)),
  };
}

function cityRecords(town: Town) {
  const goods = new Set<string>(), outcomes = new Set<string>();
  const remember = (type: number) => {
    const def = BUILDINGS[type];
    if (def?.kind === 'outcome') outcomes.add(def.outcome);
  };
  const sites: Iterable<Building> = town.world.buildings.values();
  for (const b of sites) {
    remember(b.type === BT.RUINS ? b.variant : b.type);
    for (const receipt of b.farm?.receipts ?? b.tradeHistory ?? []) goods.add(receipt.itemId);
  }
  for (const item of town.news.items) {
    if (item.kind === 'trade') goods.add(item.receipt.itemId);
    else if ('buildingType' in item) remember(item.buildingType);
  }
  return { goods, outcomes };
}

function buildingPages(town: Town, facts: GuideFacts, seen: Set<string>) {
  const buildings: Entry[] = [], outcomes: Entry[] = [];
  const tools = new Map(TOOLS.map(t => [t.building, t]));
  const families = new Map<string, number[]>();
  for (const key of Object.keys(BUILDINGS)) {
    const type = Number(key), d = BUILDINGS[type];
    const family = d.kind === 'outcome' ? d.outcome : d.kind === 'farm' ? `${d.focus}_farm` : d.key;
    if (!families.has(family)) families.set(family, []);
    families.get(family)!.push(type);
  }
  for (const types of families.values()) {
    types.sort((a, b) => BUILDINGS[a].size - BUILDINGS[b].size);
    const type = types.find(t => t === BUILDINGS[t].art) ?? types[0];
    const def = BUILDINGS[type], card = buildingCard(def, town.mode), tool = def.group && tools.get(type);
    const sizes: Fact[] = [];
    for (const t of types) {
      const d = BUILDINGS[t];
      if (!isPlot(d) && d.kind !== 'outcome') continue;
      const c = buildingCard(d);
      const scale = FARM_SIZES[d.size as keyof typeof FARM_SIZES];
      const values = [counted(fmtInt(d.jobs!), d.jobs!, NOUNS.job)];
      if (d.group && tools.has(t)) values.push(c.price);
      if (d.kind === 'farm') values.push(farmForecast(d));
      sizes.push([`${scale} ${c.size}`, values.join(' \u00b7 ')]);
    }
    const art = { building: def.key }, aliases = types.map(t => BUILDINGS[t].key);
    if (def.kind === 'outcome') {
      const known = seen.has(def.outcome);
      if (def.income && town.mode === 'budget') sizes.push([CITY_STATISTICS.finances.operating, `${fmtMoney(def.income)}/mo`]);
      const descriptions: Readonly<Record<string, string>> = OUTCOME_TEXT;
      const links: GuideLink[] = [{ topic: 'farms' }, { category: 'goods' }];
      if (def.outcome === 'studio') links.push({ category: 'songs' });
      outcomes.push({
        id: def.outcome, aliases, name: card.name, art, sub: status.notBuilt,
        status: known ? status.seen : status.notSeen, state: known ? undefined : 'unknown',
        text: known ? card.does : descriptions[def.outcome] ?? HOW_TO_GET.outcome,
        facts: sizes, how: HOW_TO_GET.outcome, quote: known ? def.notice : undefined, links,
      });
      continue;
    }
    const farm = isPlot(def), grower = def.kind === 'farm' && !farm, ruins = def.kind === 'ruins';
    const name = farm ? card.name.replace(`${FARM_SIZES[def.size as keyof typeof FARM_SIZES]} `, '') : card.name;
    const group = farm || grower ? facts.farmsMenu : card.category ?? groups.buildings.notBuilt;
    const lock = tool && buildingLock(type, town);
    const info: Fact[] = [];
    if (tool) info.push([label.menu, card.menu!]);
    if (tool && !lock && def.unlock && (!town.allUnlocked || def.kind === 'art')) info.push([label.toReach, def.unlock]);
    if (tool?.key) info.push([label.key, tool.key, 'key']);
    if (farm) info.push(...sizes);
    else if (!ruins) info.push([label.size, card.size]);
    if (tool && !farm) info.push([label.price, card.price]);
    if (tool) info.push([label.upkeep, card.upkeep]);
    info.push(...card.operations);
    const links: GuideLink[] = [];
    if (def.unlock) links.push({ stats: 'population' });
    if (type === BT.TOWNHALL && town.mode === 'budget') links.push({ topic: 'money' });
    else if (def.kind === 'ind') links.push({ topic: 'industry' }, { stats: 'jobs' });
    else if (def.kind === 'com') links.push({ topic: 'commerce' }, { stats: 'jobs' });
    else if (def.kind === 'res') { if (type !== BT.HOUSE) links.push({ topic: 'homes' }); }
    else if (card.operations.length && !grower) links.push({ topic: 'services' }, { stats: 'residents' });
    if (town.mode === 'budget' && (quotesIncome(type) || type === BT.STADIUM || type === BT.TOWNHALL)) links.push({ stats: 'finances' });
    if (def.kind === 'art') links.push({ topic: 'art' });
    if (type === BT.HOUSE) links.push({ topic: 'homes' }, { category: 'levels' });
    if (farm || grower) links.push({ topic: 'farms' }, { category: 'levels' });
    if (farm && def.kind === 'farm' && def.focus === 'sheep') links.push({ category: 'goods' }, { category: 'outcomes' });
    const effect = def.kind === 'service' ? def.cover : def.effects?.map;
    if (effect) links.push({ category: 'effects', entry: effect });
    if (ruins) links.push({ topic: 'safety' });
    const sub = def.needsRoad && !def.needsStaff ? [card.facts, 'Needs a road'].filter(Boolean).join(' \u00b7 ') : card.facts;
    buildings.push({
      id: def.key, aliases, name, art, group, sub: farm ? undefined : sub,
      state: lock ? 'locked' : undefined, status: lock ? status.locked : tool ? status.unlocked : status.notBuilt,
      text: [farm ? def.does : card.does, card.build, card.pollution].filter(Boolean).join(' '), facts: info, links,
      how: lock || (tool ? fillGuide(HOW_TO_GET.building, { ...facts, menu: card.category })
        : ruins ? HOW_TO_GET.ruins : farm && def.kind === 'farm' && def.focus === 'sheep' ? facts.sheepSource : status.notBuilt),
      real: REAL_LIFE[def.key as ExpansionKey],
    });
  }
  const order: string[] = [...CATEGORIES.map(g => g.name), groups.buildings.notBuilt];
  buildings.sort((a, b) => order.indexOf(a.group!) - order.indexOf(b.group!));
  return { buildings, outcomes };
}

function toolPages(facts: GuideFacts, options: CatalogOptions) {
  const entries: Entry[] = [];
  for (const t of TOOLS) {
    if (t.building !== undefined) continue;
    const group = t.group === 'tools' ? groups.tools.toolbar : t.group === 'land'
      ? fillGuide(groups.tools.landscape, facts) : menuName(t.group);
    const info: Fact[] = [[label.menu, group]];
    if (t.key) info.push([label.key, t.key, 'key']);
    const cost = options.toolCostText?.(t) ?? toolPrice(t);
    if (cost) info.push([label.price, cost]);
    entries.push({
      id: t.id, name: toolName(t), group, art: { icon: t.icon ?? 'cursor' },
      text: landscapeHint(t.id, t.hint ?? ''), facts: info, status: status.unlocked,
      links: [{ topic: t.group === 'land' ? 'land' : 'building' }, { topic: 'controls' }],
    });
  }
  const descriptions: Readonly<Record<string, string>> = DATA_VIEW_TEXT;
  for (const { id, name } of dataViews()) {
    const info: Fact[] = [[label.menu, groups.tools.views], [label.key, 'V', 'key']];
    const ends = options.overlayEnds?.[id];
    if (ends) info.push([label.colors, ends.join(' \u2192 ')]);
    if (id === 'smoke') info.push([label.comesFrom, list.format(smokeSources)]);
    entries.push({
      id, name, group: groups.tools.views, art: { icon: 'layers' }, facts: info, status: status.unlocked,
      text: descriptions[id] ?? `Shows ${name.toLowerCase()} on the map.`, links: [{ topic: 'views' }],
    });
  }
  return entries;
}

function toolPrice(t: Tool) {
  if (t.id === 'road') return `${fmtMoney(ROAD_COST)} per tile, ${fmtMoney(BRIDGE_COST)} on water, plus any groundwork`;
  if (!t.cost) return '';
  const unit = ['raise', 'lower', 'level'].includes(t.id) ? 'step of ground moved' : 'tile';
  return `${fmtMoney(t.cost)} per ${unit}` + (t.id === 'water' ? ', plus any groundwork' : '');
}

// Read the rules, not the progress of one particular House. They must also be
// available before the player has built one.
function requirements(rule: NonNullable<HouseProgress['keep']>, keep: boolean) {
  const condition = (c: HouseCheck) => {
    switch (c.key) {
      case 'happiness': return `happiness of ${fmtInt(c.minimum)} or more`;
      case 'jobs': return `jobs on its roads with at most ${percent(c.maximum)} unemployment`;
      case 'shop': return 'a working shop nearby';
      case 'park': return `a ${BUILDINGS[BT.PARK].name} nearby`;
      case 'police': return 'police cover';
      case 'fire': return 'fire cover';
      case 'occupied': return 'residents';
      case 'road': return 'road access';
      case 'notBurning': return 'no fire';
    }
  };
  const run = `${fmtInt(rule.months)} months in a row`, needs = list.format(rule.checks.map(condition));
  return keep ? `The House needs ${needs}. Missing any of these for ${run} costs a level.`
    : `${run} with ${needs}. Only a few Houses grow each month, longest run first, with jobs for the newcomers.`;
}

function levelPages(town: Town) {
  const budget = town.mode === 'budget';
  const rules = LEVELS.map(level => assessHouse(
    { occ: 1, happy: 100, fire: 0, house: { level, goodMonths: 0, badMonths: 0 } },
    { shop: true, park: true, police: true, fire: true }, null,
  ));
  const entries: Entry[] = rules.map(({ level, capacity, taxPerResident, keep }, i) => {
    const info: Fact[] = [[label.room, counted(fmtInt(capacity), capacity, NOUNS.resident)]];
    if (budget) info.push([label.taxes, `${taxText(scaleTax(taxPerResident, town.taxRate))} per resident each month`]);
    const grow = rules[i - 1]?.next;
    const description = HOUSE_LEVEL_TEXT[level];
    return {
      id: `house-${level}`, name: levelName(level), art: { level }, group: groups.levels.house,
      text: !budget && /tax/i.test(description) ? '' : description, facts: info,
      how: grow ? requirements(grow, false) : undefined, keep: keep ? requirements(keep, true) : undefined,
      links: [{ topic: 'homes' }, buildingLink(BT.HOUSE)],
    };
  });
  const farm = Object.values<BuildingDef>(BUILDINGS).find(d => d.kind === 'farm');
  if (farm) FARM_STAGES.forEach(({ name, text }, stage) => entries.push({
    id: `farm-${stage}`, name, text, group: groups.levels.farm, art: { farm, stage },
    links: [{ topic: 'farms' }, { category: 'goods' }],
  }));
  return entries;
}

function goodsPages(town: Town, found: Set<string>): Entry[] {
  const reached = town.reached;
  return TRADE_ITEMS.filter(item => !item.retired || found.has(item.id)).map(item => {
    const { id, name, partnerType } = item;
    const partner = BUILDINGS[partnerType], from = partner.name, known = found.has(id);
    const available = (population: number) => offers(population).get(partnerType)?.some(o => o.id === id);
    const later = !item.retired && !available(reached);
    const minimum = item.stage === 'Grown' && POP_MILESTONES.find(available);
    const condition = minimum ? `Reach ${counted(fmtInt(minimum), minimum, NOUNS.resident)}.` : HOW_TO_GET.goodLater;
    const lock = later ? lockText(condition, false) : '';
    const access = partner.kind === 'park' ? '' : partner.kind === 'res' ? ' with residents' : ' with workers';
    const route = `Connect the farm by road to the ${from}${access}.`;
    return {
      id, name, art: { item: id }, group: from, facts: [[label.from, from]],
      state: lock ? 'locked' : known ? undefined : 'unknown',
      status: lock ? status.locked : known ? status.found : status.notFound,
      text: `A ${item.lean} find for the barn. What the flock brings home can influence what the farm becomes.`,
      how: item.retired ? 'No longer traded.' : [lock || (minimum ? condition : ''), HOW_TO_GET.good, route].filter(Boolean).join(' '),
      quote: known ? item.note : undefined,
      links: [buildingLink(partnerType), { topic: 'farms' }, { category: 'outcomes' }],
    };
  });
}

function songPages(music: Pick<Music, 'lock'>): Entry[] {
  const next = MUSIC_TRACKS.findIndex((_, i) => music.lock(i));
  return MUSIC_TRACKS.map(({ id, name, genre, unlock }, i) => {
    const lock = music.lock(i);
    return {
      id, name, art: { icon: 'note' }, facts: [[label.genre, genre]],
      status: lock ? i === next ? status.next : status.locked : unlock ? status.unlocked : status.free,
      state: lock ? i === next ? 'next' : 'locked' : undefined,
      text: lock ? '' : 'Choose this song under Music in the menu.',
      how: lock || unlock, links: [{ topic: 'music' }, { category: 'outcomes', entry: 'studio' }],
    };
  });
}

const effectNames: Record<EffectKey, string> = {
  park: 'Park nearby', shop: 'Shops nearby', civic: 'Civic pride', nature: 'Nice views', police: 'Police cover',
  fire: 'Fire cover', poll: 'Pollution exposure', crime: 'Crime', traffic: 'Traffic', jobless: 'Unemployment',
  noRoad: 'No road', onFire: 'On fire',
};

function effectPages(facts: GuideFacts, reactions: readonly GuideReaction[]) {
  const effects: Entry[] = EFFECTS.map(({ key, art, text }) => {
    const points = key === 'noRoad' ? POINTS.noRoad + POINTS.jobless : POINTS[key];
    const delta = `${points > 0 ? '+' : '\u2212'} ${fmtInt(Math.abs(points))}`;
    const sources = Object.values<BuildingDef>(BUILDINGS).filter(d =>
      d.effects?.map === key || (d.kind === 'service' && d.cover === key));
    const info: Fact[] = [[label.upTo, delta, points > 0 ? 'good' : 'bad']];
    if (key === 'nature') info.push([label.comesFrom, NATURE_SOURCES]);
    if (sources.length) info.push([label.comesFrom, list.format(sources.map(d => d.name))]);
    return {
      id: key, name: effectNames[key], art, sub: delta, facts: info, text: fillGuide(text, facts),
      group: points > 0 ? groups.effects.raise : groups.effects.lower,
      links: [{ topic: 'happiness' }, ...sources.map(d => ({ category: 'buildings', entry: d.key } as const))],
    };
  });
  for (const { id, name, art, text, how, seen, notice } of reactions) effects.push({
    id, name, art, text, how, group: groups.effects.reactions, quote: seen ? notice : undefined,
    status: seen ? status.seen : status.notSeen, state: seen ? undefined : 'unknown',
  });
  return effects;
}

export function encyclopedia(town: Town, music: Pick<Music, 'lock'>, facts: GuideFacts, options: CatalogOptions = {}): Chapter[] {
  const records = cityRecords(town);
  const reactions = options.reactions?.(town) ?? [];
  const pages: Record<EncyclopediaCategoryId, Entry[]> = {
    ...buildingPages(town, facts, records.outcomes),
    tools: toolPages(facts, options), levels: levelPages(town),
    goods: goodsPages(town, records.goods), songs: songPages(music),
    effects: effectPages(facts, reactions),
  };
  return ENCYCLOPEDIA_CATEGORIES.map(category => {
    const entries = pages[category.id], street = category.id === 'effects' && reactions.length > 0;
    const total = fmtInt(street ? EFFECTS.length : entries.length);
    const count = fillGuide(category.count, {
      ...facts, count: total, total, found: fmtInt(records.goods.size), seen: fmtInt(records.outcomes.size),
      unlocked: fmtInt(pages.songs.filter(s => !s.state).length),
    });
    const local = category.id === 'goods' || category.id === 'outcomes';
    const intro = fillGuide(category.intro, facts) + (local ? ' Counts reflect this city’s buildings, barns and recent news.' : '');
    if (street) return { ...category, entries, title: `${category.title} \u00b7 ${groups.effects.reactions}`,
      count: `${count} \u00b7 ${fmtInt(reactions.length)} ${groups.effects.reactions}`, intro: `${intro} ${REACTION_TEXT.none}` };
    return { ...category, entries, count, intro };
  });
}
