/* Controlled trials. Take a town a mayor really built, add one thing, change nothing else, and
   compare the next three years with the same town left alone. Homes are tried where there are
   jobs to fill, workplaces where people need work and everything else in a balanced town, since a
   building is only worth judging where a player would want it. */
import { BT, BUILDINGS, TOWN_TITLES, buildingLock } from '../../src/core/catalog.ts';
import type { TaxRate } from '../../src/core/economy.ts';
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

const settingFor = (type: number): Setting => {
  const { kind } = BUILDINGS[type];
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
  const host = (setting: Setting): Host | null => {
    const { copy, mayor: m } = reopen(town.toSave(), mayor.ground), f = copy.sim.figures;
    // About a sixth more homes, or jobs, than the town can use.
    if (setting === 'needsWork' && !m.tryOut(BT.APARTMENT, Math.max(2, Math.round(f.pop / 260)))) return null;
    if (setting === 'needsHomes' && !m.tryOut(BT.OFFICE, Math.max(1, Math.round(f.jobs / 650)))) return null;
    advance(copy, SETTLE);
    const homes = homesOf(copy);
    const saved = copy.toSave(), alone = reopen(saved, m.ground).copy;
    return { saved, ground: m.ground, homes, setting, base: watch(alone, homes) };
  };

  const hosts = new Map<Setting, Host | null>(), out: Outcome[] = [];
  for (const def of Object.values(BUILDINGS)) {
    if (!def.group || def.kind === 'art' || (options.only && !options.only.includes(def.key))) continue;
    const type = Object.values(BT).find(t => BUILDINGS[t] === def)!, setting = settingFor(type);
    if (!hosts.has(setting)) hosts.set(setting, host(setting));
    const h = hosts.get(setting);
    if (!h) continue;
    const { copy, mayor: m } = reopen(h.saved, h.ground);
    if (buildingLock(type, copy)) continue;
    // Several small ones at once, so that their effect stands out from the town's daily noise.
    const count = def.cost < 200 ? 6 : def.cost < 700 ? 3 : 1, made = m.tryOut(type, count);
    if (!made) continue;
    const r = watch(copy, h.homes);
    out.push({
      key: def.key, setting, residents: Math.round(h.base.people), title: TOWN_TITLES.findLastIndex(t => t.residents <= copy.reached),
      count, cost: made.cost, streets: made.streets, net: (r.net - h.base.net) / count, people: (r.people - h.base.people) / count,
      workers: (r.workers - h.base.workers) / count, mood: r.mood - h.base.mood,
    });
  }
  return out;
}
