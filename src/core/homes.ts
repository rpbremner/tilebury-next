/* Homes that wait for something before they fill: families for schools, retired people for a
   doctor, people without cars for a ride and the very rich for a very good life. Every other
   home takes anyone. The limit is on how many of its rooms can fill, on top of the usual pull of
   happiness and jobs (Sim.step). */
import { BT, BUILDINGS } from './catalog.ts';
import { seekersShare, TAX_RATES } from './economy.ts';
import { POINTS } from './effects.ts';
import { matchMood } from './matches.ts';
import type { Building, Town } from './town.ts';
import { clamp } from './util.js';
import { previewReaching, reaching } from './visits.ts';

export type Need = 'school' | 'library' | 'doctor' | 'ride';
export interface HomeNeed { readonly need: Need; readonly met: boolean }

// Any one of these meets the need, if it's working and its roads reach the home.
const PROVIDERS: Readonly<Record<Need, readonly number[]>> = {
  school: [BT.SCHOOL], library: [BT.LIBRARY], doctor: [BT.CLINIC, BT.HOSPITAL],
  ride: [BT.BUS_DEPOT, BT.METRO_STATION, BT.COACH_STATION],
};
// `alone` is the share of its rooms that fill with none of them met.
const RULES: Readonly<Record<number, { readonly needs: readonly Need[]; readonly alone: number }>> = {
  [BT.COURTYARD]: { needs: ['school', 'library'], alone: 0.5 },
  [BT.RETIREMENT]: { needs: ['doctor'], alone: 0.3 },
  [BT.COMMUTER_TOWER]: { needs: ['ride'], alone: 0.25 },
};
// The rich start to come at one happiness and take every floor at the other.
export const PICKY = { from: 70, full: 85 } as const;

export function homeNeeds(town: Town, b: Pick<Building, 'id' | 'type'>): HomeNeed[] {
  return (RULES[b.type]?.needs ?? []).map(need => ({ need, met: reaching(town, b, PROVIDERS[need]).length > 0 }));
}

// The same list for a home that isn't built.
export function previewNeeds(town: Town, type: number, x: number, y: number): HomeNeed[] {
  const needs = RULES[type]?.needs;
  if (!needs) return [];
  const near = previewReaching(town, type, x, y, needs.flatMap(need => PROVIDERS[need]));
  return needs.map(need => ({ need, met: near.some(b => PROVIDERS[need].includes(b.type)) }));
}

// Smoke's harm left where a General Hospital looks after people.
export const CARE = 0.5;
const HOSPITALS = [BT.HOSPITAL];
export function caredFor(town: Town, home: Pick<Building, 'id'>): boolean {
  return town.sim.hasHospital && reaching(town, home, HOSPITALS).length > 0;
}

export function roomShare(town: Town, b: Pick<Building, 'id' | 'type'>, happiness: number): number {
  if (b.type === BT.PENTHOUSE) return clamp((happiness - PICKY.from) / (PICKY.full - PICKY.from), 0, 1);
  const rule = RULES[b.type];
  if (!rule) return 1;
  const needs = homeNeeds(town, b);
  return rule.alone + (1 - rule.alone) * needs.filter(n => n.met).length / needs.length;
}

// A home whose people never drive.
export function carFree(type: number): boolean { return type === BT.COMMUTER_TOWER; }

// How happy people would be in a home on this lot as things stand.
export function previewHappiness(town: Town, type: number, x: number, y: number): number {
  const { sim } = town, { size } = BUILDINGS[type], roads: number[] = [], comp = sim.networkAt(x, y, size, roads);
  const jobless = !seekersShare(type) ? 0 : comp < 0 ? 1 : sim.figures.networks[comp]?.jobless ?? 1;
  const factors = sim.factorsFor({ x, y, size, roads });
  if (factors.poll && sim.hasHospital && previewReaching(town, type, x, y, HOSPITALS).length) factors.poll *= CARE;
  const appeal = sim.appeal(factors, jobless);
  return clamp(appeal + TAX_RATES[town.taxRate].happiness + matchMood(town) + (comp < 0 ? POINTS.noRoad : 0), 0, 100);
}
