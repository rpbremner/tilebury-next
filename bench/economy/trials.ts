/* Controlled trials. Take a town a mayor really built, add one thing, change nothing else, and
   compare the next three years with the same town left alone. Homes are tried where there are
   jobs to fill, workplaces where people need work and everything else in a balanced town, since a
   building is only worth judging where a player would want it. */
import { BT, BUILDINGS, TOWN_TITLES, buildingLock, type BuildingDef } from '../../src/core/catalog.ts';
import { POP_MILESTONES } from '../../src/core/config.js';
import { LABOR_SHARE, type TaxRate } from '../../src/core/economy.ts';
import type { SavedTown } from '../../src/core/saves.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { advance, DEFAULTS, newTown } from './game.ts';
import type { Ground } from './ground.ts';
import { Mayor, STYLES, type StyleId } from './mayor.ts';

const SETTLE = 12, WATCH = 36, SKIP = 12; // months before the trial, in it, and left out while it fills
const RICH = 1_000_000;

export type Setting = 'balanced' | 'needsWork' | 'needsHomes';

export interface TrialOptions {
  readonly style: StyleId;
  readonly seed: number;
  readonly residents: number;
  readonly only?: readonly string[]; // building keys
}

export interface Outcome {
  readonly key: string;
  readonly setting: Setting;
  readonly residents: number;    // in the host town
  readonly title: number;
  readonly count: number;
  readonly cost: number;         // of the buildings themselves
  readonly streets: number;
  readonly net: number;          // change in the monthly bill, for each building
  readonly people: number;       // change in residents, for each building
  readonly workers: number;
  readonly mood: number;         // change in happiness for the residents already there
}

interface Host { saved: SavedTown; ground: Ground; homes: number[]; setting: Setting; base: Reading }
interface Reading { net: number; people: number; workers: number; mood: number }

// What a home's people look for goes up beside it. The trial then compares the same town with and
// without the home. A Metro Station needs the other end of its line first.
const NEARBY: Readonly<Record<number, readonly number[]>> = {
  [BT.COURTYARD]: [BT.SCHOOL, BT.LIBRARY], [BT.RETIREMENT]: [BT.CLINIC], [BT.COMMUTER_TOWER]: [BT.BUS_DEPOT],
  [BT.PENTHOUSE]: [BT.SHOP, BT.PARK, BT.PARK, BT.PARK, BT.POLICE, BT.FIRE, BT.TOWNHALL],
};
const FIRST: Readonly<Record<number, readonly number[]>> = { [BT.METRO_STATION]: [BT.METRO_STATION] };

const settingFor = (type: number): Setting => {
  const { kind } = BUILDINGS[type];
  if (type === BT.RETIREMENT) return 'balanced'; // It neither takes jobs nor needs any.
  if (type === BT.COACH_STATION || type === BT.HOSPITAL) return 'needsWork';
  return kind === 'res' ? 'needsHomes' : (kind === 'com' && type !== BT.SHOP) || kind === 'ind' ? 'needsWork' : 'balanced';
};

// Three years with nothing else built. Averages leave out the first year, while places fill.
function watch(town: Town, homes: readonly number[]): Reading {
  const sum = { net: 0, people: 0, workers: 0, mood: 0 };
  let months = 0;
  town.schedule.every(1, close => {
    if (++months <= SKIP) return;
    sum.net += close.net;
    sum.people += close.figures.pop;
    sum.workers += close.figures.workers;
    let weight = 0, mood = 0;
    for (const id of homes) {
      const b: Building | undefined = town.world.buildings.get(id);
      if (!b) continue;
      weight += b.occ;
      mood += b.occ * b.happy;
    }
    sum.mood += weight ? mood / weight : 0;
  });
  advance(town, WATCH);
  const n = WATCH - SKIP;
  return { net: sum.net / n, people: sum.people / n, workers: sum.workers / n, mood: sum.mood / n };
}

// A town this mayor built until it had this many residents. Fires stay on meanwhile, so that it has
// the stations a real one would.
function settle({ style, seed, residents }: TrialOptions, ready = (_: Town) => true): { town: Town; mayor: Mayor } {
  const town = newTown({ ...DEFAULTS, seed, fires: true }), mayor = new Mayor(town, STYLES[style], seed, 0);
  town.settings.oddEvents = false;
  mayor.play(0, DEFAULTS.opening);
  for (let m = 1; m < 240 && !(town.sim.figures.pop >= residents && ready(town)); m++) { advance(town); mayor.play(m, 3); }
  return { town, mayor };
}

// The same town again with nothing random in it and enough money for anything.
function copyOf(saved: SavedTown): Town {
  const copy = new Town({ settings: { fires: false, dayNight: true, oddEvents: false } });
  copy.fromSave({ ...structuredClone(saved), funds: RICH });
  return copy;
}

export interface TaxTrial extends Readonly<Record<TaxRate, Reading>> { readonly residents: number }

const homesOf = (town: Town) => [...town.world.buildings.values() as Iterable<Building>].filter(b => BUILDINGS[b.type].kind === 'res').map(b => b.id);

export function taxTrial(options: TrialOptions): TaxTrial {
  const saved = settle(options, town => !!town.sim.figures.tax).town.toSave();
  const at = (rate: TaxRate) => {
    const copy = copyOf(saved);
    copy.setTaxRate(rate);
    return watch(copy, homesOf(copy));
  };
  return { residents: options.residents, low: at('low'), normal: at('normal'), high: at('high') };
}

export function trials(options: TrialOptions): Outcome[] {
  const { town, mayor } = settle(options), { style, seed } = options;
  const reopen = (saved: SavedTown, ground: Ground) => {
    const copy = copyOf(saved);
    return { copy, mayor: new Mayor(copy, STYLES[style], seed, 0, ground) };
  };
  // Enough unfilled jobs for a big building's people, or idle workers for a big employer.
  const host = (setting: Setting, first: readonly number[], people: number): Host | null => {
    const { copy, mayor: m } = reopen(town.toSave(), mayor.ground), f = copy.sim.figures;
    copy.milestone = POP_MILESTONES.length;
    // About a sixth more homes, or jobs, than the town can use.
    const homes = Math.max(2, Math.round(f.pop / 260), Math.ceil(people / LABOR_SHARE / BUILDINGS[BT.APARTMENT].residents));
    const offices = Math.max(1, Math.round(f.jobs / 650), Math.ceil(people * LABOR_SHARE / BUILDINGS[BT.OFFICE].jobs));
    if (setting === 'needsWork' && !m.tryOut(BT.APARTMENT, homes)) return null;
    if (setting === 'needsHomes' && !m.tryOut(BT.OFFICE, offices)) return null;
    for (const type of first) if (!m.tryOut(type, 1)) return null;
    advance(copy, SETTLE);
    const saved = copy.toSave(), alone = reopen(saved, m.ground).copy, here = homesOf(copy);
    return { saved, ground: m.ground, homes: here, setting, base: watch(alone, here) };
  };

  const hosts = new Map<string, Host | null>(), out: Outcome[] = [];
  for (const def of Object.values<BuildingDef>(BUILDINGS)) {
    if (!def.group || def.kind === 'art' || (options.only && !options.only.includes(def.key))) continue;
    // Judge a building in towns of the size that can have it, or that soon will.
    const type = Object.values(BT).find(t => BUILDINGS[t] === def)!, setting = settingFor(type), first = FIRST[type] ?? [];
    if ((def.requiredTitle?.residents ?? 0) > options.residents * 2) continue;
    const people = Math.max(def.residents ?? 0, def.jobs ?? 0), big = people > 400 ? people : 0, key = [setting, big, ...first].join();
    if (!hosts.has(key)) hosts.set(key, host(setting, first, big));
    const h = hosts.get(key);
    if (!h) continue;
    const { copy, mayor: m } = reopen(h.saved, h.ground);
    copy.milestone = POP_MILESTONES.length;
    if (buildingLock(type, copy)) continue;
    // Several small ones at once, so that their effect stands out from the town's daily noise.
    const count = def.cost < 200 ? 6 : def.cost < 700 ? 3 : 1, made = m.tryOut(type, count);
    if (!made) continue;
    let { base } = h;
    if (NEARBY[type]) {
      const home = [...copy.world.buildings.values() as Iterable<Building>].findLast(b => b.type === type)!;
      if (!NEARBY[type].every(p => m.tryNear(p, home))) continue;
      const without = copyOf(copy.toSave());
      without.demolish(home.id);
      base = watch(without, h.homes);
    }
    const r = watch(copy, h.homes);
    out.push({
      key: def.key, setting, residents: Math.round(base.people), title: TOWN_TITLES.findLastIndex(t => t.residents <= base.people),
      count, cost: made.cost, streets: made.streets, net: (r.net - base.net) / count, people: (r.people - base.people) / count,
      workers: (r.workers - base.workers) / count, mood: r.mood - base.mood,
    });
  }
  return out;
}
