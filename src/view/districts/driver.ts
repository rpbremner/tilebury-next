/* The district art's driver for the game: each district building shows what its site is doing, from
   the operation the town quotes for it (src/core/operations.ts, Sim.operations by building ID), or
   from how full it is if it's a home. Pictures only: nothing here changes the town, saves anything
   or draws from its random streams.

   - A site's operation state is its look's stage: closed, open, busy and event are STAGE.CLOSED,
     OPEN, BUSY and EVENT. Without an operation, parks and Public Art are open, and a staffed site
     is open only while it has staff at work (economy.ts hasStaff), never busy.
   - Lights: a site that isn't closed is drawn lit at night (LIGHT_LIT): work lights need it, and
     park and art lamps glow at night either way.
   - The stage shows once it has held for SETTLE seconds, so a reading that flickers between two
     states doesn't flicker the picture. Picking, the selection outline and shadows follow the
     same stage (restingLook); a change that moves the massing is reported as a reshape, and
     reversed the same way when the state goes back.
   - Industry is quoted open, busy or closed, never at an event, so each industry's own event is
     a moment (MOMENTS): a steel delivery, a test shell, a quarry blast, a ship's launch. While the
     site works on a stage that suits it (busy, or open and busy), the event's look shows for a few
     seconds every so often and the site's own look the rest of the time; never while it is
     closed. Only the drawn look changes: picking, the selection and shadows keep the working
     stage. A quoted event bursts the same way, with the busy look between. Homes, businesses and
     services have moments too, some only at a certain hour. A farm's event is a season, not a
     moment: an orchard stays in bloom until spring is over.
   - A look also carries a scene, from what's nearby (scenes.ts), and a picture of its loop.
   - Stacks and vents (DistrictArt.plumes) smoke or steam while the site isn't closed.
   - A Woodland Park on wooded land (groves.ts) has its pieces and trees drawn over its floor.
   Puffs, launches and bursts run on game time (update's gameDt), so they pause with the town. */
import { BUILDINGS, HEIGHT_STEP, LAND_Z } from '../../core/config.js';
import { hasStaff, type TownFigures } from '../../core/economy.ts';
import { LIGHT_DARK, LIGHT_LIT, lookFacing, lookStage, lookVariant } from '../../core/look.ts';
import type { SiteOperation } from '../../core/operations.ts';
import type { Building } from '../../core/town.ts';
import { clamp, hashInt, rotRectX, rotRectY, rotX, rotY } from '../../core/util.js';
import type { ViewRange } from '../farms/farm-driver.ts';
import { DUST, FLAME, GLOW, LEFT_EDGE, RIGHT_EDGE, SMOKE, growth, type FrameList } from '../frame.ts';
import { STAGE, type DistrictKey } from './art.ts';
import { PIECE, WILD, growLift, type Grove } from './groves.ts';
import { DISTRICT_ART, districtPlumes } from './index.ts';
import { liveScene } from './scenes.ts';

type Effect = Parameters<FrameList['effect']>[0];

export const OPERATION_STAGE: Readonly<Record<SiteOperation['state'], number>> = {
  closed: STAGE.CLOSED, open: STAGE.OPEN, busy: STAGE.BUSY, event: STAGE.EVENT,
};

export const SETTLE = 0.6;   // seconds a stage must hold before it shows

// What the driver reads of a building record.
export type OperatedSite = Pick<Building, 'id' | 'type' | 'occ' | 'road' | 'fire' | 'comp'>;

// The stage a district building shows for its site's operation, or without one. A home is shut while
// nobody lives there and busy once it's nearly full, with some slack so that it doesn't flicker.
const FULL = 0.85, SLACK = 0.1;
export function operationStage(b: OperatedSite, op: SiteOperation | undefined, figures: TownFigures | undefined, was?: number): number {
  const def = BUILDINGS[b.type];
  if (def.kind === 'res') return !b.occ ? STAGE.CLOSED : b.occ >= def.residents * (was === STAGE.BUSY ? FULL - SLACK : FULL) ? STAGE.BUSY : STAGE.OPEN;
  if (op) return OPERATION_STAGE[op.state] ?? STAGE.OPEN;
  if (!def.jobs) return STAGE.OPEN;
  const fill = b.comp >= 0 ? figures?.networks[b.comp]?.fill ?? 0 : 0;
  return hasStaff(b, fill) ? STAGE.OPEN : STAGE.CLOSED;
}

// An event over in a moment: its look shows for `length` seconds every `every` seconds of game time
// (the last `launch` seconds before it are its launch), while the site works on one of the stages
// `on`, or during a quoted event; the site's own look shows between (the busy look in an event).
// Some belong to an hour of the day. With the day and night cycle off, every hour will do.
export interface Moment {
  readonly every: number; readonly length: number; readonly launch: number; readonly on: readonly number[];
  readonly at?: 'day' | 'night' | 'dawn';
}
const BUSY: readonly number[] = [STAGE.BUSY], WORKING: readonly number[] = [STAGE.OPEN, STAGE.BUSY];
const now = (every: number, length: number, on = WORKING, at?: Moment['at']): Moment => ({ every, length, launch: 0, on, at });
export const MOMENTS: Partial<Readonly<Record<DistrictKey, Moment>>> = {
  machine_shop: { every: 26, length: 6, launch: 0, on: WORKING },        // a steel delivery
  wrecking_yard: { every: 22, length: 6, launch: 0, on: BUSY },          // a flatbed of cubes leaves
  cannery: { every: 24, length: 7, launch: 0, on: BUSY },                // two farm trucks in at harvest
  fireworks_plant: { every: 7, length: 1.4, launch: 0.6, on: WORKING },  // a test shell
  cement_works: { every: 13, length: 3.2, launch: 0, on: BUSY },         // a blast on the hillside quarry's bench
  freight_yard: { every: 20, length: 8, launch: 0, on: BUSY },           // every door busy, a line at the gate
  shipyard: { every: 48, length: 10, launch: 0, on: BUSY },              // a launch on the flooded dock
  optics_plant: { every: 18, length: 3, launch: 0, on: WORKING },        // a laser test from the dome

  storefront: now(44, 10, BUSY), courtyard: now(40, 9), retirement: now(34, 8), waterfront: now(46, 10),
  commuter_tower: now(48, 10, WORKING, 'night'), penthouse: now(52, 10, WORKING, 'night'),
  gas_station: now(30, 6), diner: now(38, 8), supermarket: now(34, 7), movie_theater: now(36, 11, WORKING, 'night'), fish_farm: now(32, 7),
  nightclub: now(40, 8, WORKING, 'night'), hotel: now(24, 14, WORKING, 'dawn'), broadcast_center: now(32, 8, WORKING, 'day'),
  headquarters: now(38, 9, WORKING, 'day'),
  coach_station: now(28, 7), metro_station: now(36, 7), hospital: now(42, 8), boardwalk: now(40, 9, BUSY),
  observatory: now(34, 12, WORKING, 'night'), opera_house: now(34, 12), university: now(50, 11, WORKING, 'day'),
  wind_sculpture: now(60, 12, WORKING, 'night'), light_field: now(48, 10, WORKING, 'night'),
};
// Works of art nobody runs still have their busy hours.
export const CROWDS: Partial<Readonly<Record<DistrictKey, { readonly every: number; readonly length: number }>>> = {
  wind_sculpture: { every: 74, length: 30 }, light_field: { every: 82, length: 34 },
};
// Those whose moment also throws sparks or dust into the air (emitMoment).
const BURSTS = new Set<DistrictKey>(['fireworks_plant', 'cement_works']);
// The stage a site working on `stage` shows t seconds into the cycle of its moment m.
export function momentStage(m: Moment | undefined, stage: number, t: number): number {
  if (!m || stage === STAGE.CLOSED || (stage !== STAGE.EVENT && !m.on.includes(stage))) return stage;
  return t < m.length ? STAGE.EVENT : stage === STAGE.EVENT ? STAGE.BUSY : stage;
}
// Where a test shell leaves the rack and bursts, and where the quarry blast rises, at facing 0.
const SHELL = { x0: 0.3, y0: 0.66, z0: 0.12, x1: 0.55, y1: 0.45, z1: 1.45 };
const BLAST = { x0: 1.3, x1: 2.05, y: 0.62, z: 0.45 };

export interface DistrictSite {
  readonly record: Building;
  readonly key: DistrictKey;
  base: number;       // its look at STAGE.OPEN (type, variant, size, facing)
  target: number;     // the stage its operation asks for now
  since: number;      // clock when the target last changed
  stage: number;      // the stage shown
  frame: number;      // its look this frame
  rest: number;       // its look for picking, the selection and shadows
  light: number;      // LIGHT_LIT or LIGHT_DARK
  phase: number;      // seconds that offset this site's puffs and bursts from its neighbors'
  plumes: Float64Array; // x, y, z (world) and 1 for steam, per stack or vent
  grove: Grove | null;  // a Woodland's pieces and trees over its floor (groves.ts)
}

export interface DistrictHost {
  readonly world: { readonly version: number; readonly buildings: ReadonlyMap<number, Building> };
  readonly clock: number;
  readonly sim?: { readonly operations?: ReadonlyMap<number, SiteOperation>; readonly figures?: TownFigures };
  // The time of day, for moments that belong to an hour. Without one, any hour will do.
  readonly town?: { readonly timeOfDay: number; readonly settings: { readonly dayNight: boolean } };
}

export interface DistrictLooks {
  keyOf(type: number): DistrictKey | undefined;       // the district art a building type draws, if any
  look(b: Building, key: DistrictKey): number;         // a site's look at STAGE.OPEN
  // The woods drawn over a site whose look `base` is a floor (groves.ts): `prior` while they
  // still stand, otherwise new ones; null for any other look.
  grove?(b: Building, base: number, prior: Grove | null): Grove | null;
}

class Row {
  sites: DistrictSite[] = [];
  n = 0;
  groves: DistrictSite[] = [];   // Woodlands with a column of their floor on this diagonal
  g = 0;
}

function sameMassing(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) for (let k = 0; k < 5; k++) if (a[i][k] !== b[i][k]) return false;
  return true;
}

export function withStage(look: number, stage: number): number { return (look & ~(3 << 2)) | ((stage & 3) << 2); }
// A picture of a loop goes in the level field (districts/art.ts).
export function withFrame(look: number, frame: number): number { return (look & ~(3 << 4)) | ((frame & 3) << 4); }

export class DistrictDriver {
  private readonly host: DistrictHost;
  private readonly looks: DistrictLooks;
  private readonly reshape: (b: Building) => void;
  private readonly sites = new Map<Building, DistrictSite>();
  private time = 0;
  private asked = 0;
  private readonly rows: Row[] = [];
  private N = 0;
  private rot = 0;
  private night = 0;

  // reshape hears of a site whose massing moved.
  constructor(host: DistrictHost, looks: DistrictLooks, reshape: (b: Building) => void) {
    this.host = host;
    this.looks = looks;
    this.reshape = reshape;
  }

  // A new or reloaded town: nothing carries over.
  reset(): void {
    this.sites.clear();
    this.rows.length = 0;
  }

  // After an edit: forget sites that are gone, and turn the others again (a road, hillside or
  // shoreline can turn a surviving model; retrace its whole shadow).
  resync(): void {
    const world = this.host.world;
    for (const row of this.rows) row.n = row.g = row.sites.length = row.groves.length = 0;
    for (const [b, s] of this.sites) {
      if (world.buildings.get(b.id) !== b || this.looks.keyOf(b.type) !== s.key) {
        this.sites.delete(b);
        continue;
      }
      const base = this.looks.look(b, s.key);
      s.grove = this.looks.grove?.(b, base, s.grove) ?? null;
      if (base === s.base) continue;
      s.base = base;
      s.plumes = this.plumesOf(b, s.key, base);
      this.show(s);
      this.reshape(b);
    }
  }

  // The driver's record of a district building, made on first sight; undefined for others.
  site(b: Building): DistrictSite | undefined {
    let s = this.sites.get(b);
    if (s) return s;
    const key = this.looks.keyOf(b.type);
    if (!key) return undefined;
    const base = this.looks.look(b, key), stage = this.target(b);
    s = {
      record: b, key, base, target: stage, since: this.host.clock, stage, frame: base, rest: base, light: LIGHT_DARK,
      phase: (hashInt(b.id, b.x * 31 + b.y, 0x5eed) % 1000) / 1000 * 60, plumes: this.plumesOf(b, key, base),
      grove: this.looks.grove?.(b, base, null) ?? null,
    };
    this.sites.set(b, s);
    this.show(s);
    return s;
  }

  // Moves the puffs and bursts on by gameDt seconds of game time, and lets settled stages show.
  update(gameDt: number): void {
    this.time += gameDt;
    const clock = this.host.clock, ask = clock - this.asked >= SETTLE * 2;
    if (ask) this.asked = clock;
    for (const s of this.sites.values()) {
      const target = this.target(s.record, s.stage);
      if (target !== s.target) { s.target = target; s.since = clock; }
      const before = s.rest;
      if (s.target !== s.stage && clock - s.since >= SETTLE) {
        s.stage = s.target;
        this.show(s);
      }
      // Smoke and traffic can change what's around a building without an edit.
      if (ask && liveScene(s.key)) {
        const base = this.looks.look(s.record, s.key);
        if (base !== s.base) { s.base = base; this.show(s); }
      }
      if (s.rest !== before && !sameMassing(this.massingOf(s.key, before), this.massingOf(s.key, s.rest))) this.reshape(s.record);
      // Moments and loops keep their rhythm while a new state settles.
      if (MOMENTS[s.key] || DISTRICT_ART[s.key].frames > 1) s.frame = this.now(s);
    }
  }

  // The look a site draws this instant: its own stage, or its moment's, on one picture of its loop.
  // A closed building holds still.
  private now(s: DistrictSite): number {
    const m = MOMENTS[s.key], { frames, beat } = DISTRICT_ART[s.key], crowd = CROWDS[s.key];
    const usual = crowd && s.stage === STAGE.OPEN && (this.time + s.phase) % crowd.every < crowd.length ? STAGE.BUSY : s.stage;
    const stage = m && this.hour(m.at) ? momentStage(m, usual, this.cycle(s, m)) : usual, look = withStage(s.base, stage);
    return frames === 1 || stage === STAGE.CLOSED ? look : withFrame(look, Math.floor((this.time + s.phase) / beat) % frames);
  }

  private hour(at: Moment['at']): boolean {
    const town = this.host.town;
    if (!at || !town?.settings.dayNight) return true;
    const t = town.timeOfDay;
    return at === 'dawn' ? t >= 0.2 && t < 0.31 : at === 'day' ? t >= 0.28 && t < 0.72 : t < 0.2 || t >= 0.78;
  }

  // The stage the site's operation asks for this moment.
  private target(b: Building, was?: number): number {
    const sim = this.host.sim;
    return operationStage(b, sim?.operations?.get(b.id), sim?.figures, was);
  }

  private show(s: DistrictSite): void {
    s.rest = withStage(s.base, s.stage);
    s.frame = this.now(s);
    s.light = s.stage === STAGE.CLOSED ? LIGHT_DARK : LIGHT_LIT;
  }

  private massingOf(key: DistrictKey, look: number): readonly (readonly number[])[] {
    return DISTRICT_ART[key].massing(lookVariant(look), lookStage(look));
  }

  // Seconds into a site's cycle of moments.
  private cycle(s: DistrictSite, m: Moment): number {
    const t = (this.time + s.phase) % m.every;
    return t < 0 ? t + m.every : t;
  }

  private plumesOf(b: Building, key: DistrictKey, look: number): Float64Array {
    const list = DISTRICT_ART[key].plumes.length ? districtPlumes(key, lookFacing(look)) : [];
    const out = new Float64Array(list.length * 4), z0 = LAND_Z + b.base * HEIGHT_STEP;
    list.forEach((q, i) => {
      out[i * 4] = b.x + q.x; out[i * 4 + 1] = b.y + q.y; out[i * 4 + 2] = z0 + q.z; out[i * 4 + 3] = q.kind === 'steam' ? 1 : 0;
    });
    return out;
  }

  // ---- Drawing ---------------------------------------------------------------------------------

  // Sorts this frame's puffs and bursts onto the view diagonals they're drawn on, as the farms'
  // effects are: over a building, on its frontmost diagonal; and a Woodland's woods onto each
  // diagonal its floor has columns on. Call once a frame, before emit.
  prepare(N: number, rot: number, r: ViewRange, night: number): void {
    const rows = this.rows;
    this.N = N; this.rot = rot; this.night = night;
    while (rows.length < 2 * N - 1) rows.push(new Row());
    for (const row of rows) row.n = row.g = 0;
    for (const s of this.sites.values()) {
      if (!s.grove && !s.plumes.length && !BURSTS.has(s.key)) continue;
      const b = s.record, a = rotRectX(rot, N, b.x, b.y, b.size), bb = rotRectY(rot, N, b.x, b.y, b.size);
      if (a + b.size <= r.a0 || a > r.a1 || bb + b.size <= r.b0 || bb > r.b1) continue;
      const front = a + bb + 2 * (b.size - 1);
      if (s.grove) {
        for (let d = front - b.size + 1; d <= front; d++) {
          const row = rows[d];
          if (row) row.groves[row.g++] = s;
        }
      }
      if (!s.plumes.length && !BURSTS.has(s.key)) continue;
      const row = rows[front];
      if (row) row.sites[row.n++] = s;
    }
  }

  emit(list: FrameList, d: number): void {
    const row = this.rows[d];
    if (!row) return;
    for (let i = 0; i < row.g; i++) this.emitWoods(list, row.groves[i], d);
    for (let i = 0; i < row.n; i++) {
      const s = row.sites[i], fade = clamp((this.host.clock - s.record.born - 0.3) / 1.2, 0, 1);
      if (fade <= 0) continue;
      if (s.stage !== STAGE.CLOSED) this.emitPlumes(list, s, d, fade);
      const m = MOMENTS[s.key];
      if (m && s.stage !== STAGE.CLOSED && (s.stage === STAGE.EVENT || m.on.includes(s.stage))) this.emitMoment(list, s, m, d, fade);
    }
  }

  // A Woodland's pieces and trees in the columns of its floor drawn on diagonal d (as scene.ts
  // cuts the building): the two outermost on its first diagonal and so inward, to the middle two
  // on its frontmost. Each sprite goes in every column it reaches, in the woods' painter's order.
  private emitWoods(list: FrameList, s: DistrictSite, d: number): void {
    const b = s.record, size = b.size, rot = this.rot, N = this.N;
    const A = rotRectX(rot, N, b.x, b.y, size), B = rotRectY(rot, N, b.x, b.y, size), back = A + B + 2 * (size - 1) - d;
    if (back < 0 || back >= size) return;
    const plan = s.grove!.plan((lookFacing(s.base) + rot) & 3, lookStage(s.frame));
    const grow = growth(this.host.clock - b.born), z0 = LAND_Z + b.base * HEIGHT_STEP, center = A - B;
    for (let side = 0; side < 2; side++) {
      const c = side === 0 ? (back === 0 ? -1 : -1 - back) : back, edges = c === -size ? LEFT_EDGE : c === size - 1 ? RIGHT_EDGE : 0;
      for (let j = plan.start[c + size], end = plan.start[c + size + 1]; j < end; j++) {
        const i = plan.order[j], a = plan.a[i], bb = plan.b[i], kind = plan.kinds[i];
        list.slice(plan.keys[i], kind === PIECE ? s.light : LIGHT_DARK, A + a, B + bb, z0 + growLift(a, bb, grow), d,
          kind === WILD ? 1 : grow, center + c, center + c, edges);
      }
    }
  }

  // Each stack's puffs rise and drift as the factories' smoke does (particles.js); steam goes
  // up faster and is gone sooner. Busy sites puff harder.
  private emitPlumes(list: FrameList, s: DistrictSite, d: number, fade: number): void {
    const busy = s.stage === STAGE.BUSY || s.stage === STAGE.EVENT, rot = this.rot, N = this.N, q = s.plumes;
    for (let j = 0; j < q.length; j += 4) {
      const steam = q[j + 3] === 1, life = steam ? 1.8 : 3.2, n = steam ? 5 : 8;
      for (let k = 0; k < n; k++) {
        const t = ((this.time + s.phase + k * life / n) % life + life) % life, u = t / life;
        const x = q[j] + (steam ? 0.04 : 0.075) * t, y = q[j + 1] - (steam ? 0.08 : 0.17) * t, z = q[j + 2] + (steam ? 0.34 : 0.26) * t;
        const alpha = (steam ? 0.42 : 0.5) * (busy ? 1.2 : 1) * Math.min(1, (1 - u) * 1.6) * Math.min(1, u * 8) * fade;
        const r = (steam ? 0.05 : 0.06) + (steam ? 0.07 : 0.09) * t;
        list.effect(SMOKE, rotX(rot, N, x, y), rotY(rot, N, x, y), z, d, alpha, r);
      }
    }
  }

  private emitMoment(list: FrameList, s: DistrictSite, m: Moment, d: number, fade: number): void {
    const t = this.cycle(s, m);
    if (s.key === 'fireworks_plant') {
      // The shell climbs from the rack, then the burst flashes at night.
      if (m.launch > 0 && t >= m.every - m.launch) {
        const u = (t - (m.every - m.launch)) / m.launch, e = 1 - (1 - u) * (1 - u);
        this.at(list, s, d, SHELL.x0 + (SHELL.x1 - SHELL.x0) * u, SHELL.y0 + (SHELL.y1 - SHELL.y0) * u,
          SHELL.z0 + (SHELL.z1 - SHELL.z0) * e, FLAME, 0.9 * fade, 0.05);
      }
      if (t < 0.5 && this.night > 0.05) {
        this.at(list, s, d, SHELL.x1, SHELL.y1, SHELL.z1, GLOW, (1 - t / 0.5) * Math.min(1, this.night * 1.5) * fade, 0.55);
      }
    } else if (s.key === 'cement_works' && t < m.length) {
      // Dust billows off the bench and settles.
      const u = t / m.length;
      for (let k = 0; k < 6; k++) {
        const x = BLAST.x0 + (BLAST.x1 - BLAST.x0) * k / 5, lift = 0.1 + 0.25 * u + 0.05 * (k & 1);
        this.at(list, s, d, x, BLAST.y - 0.05 * u, BLAST.z + lift, DUST, 0.55 * (1 - u) * Math.min(1, t * 6) * fade,
          0.1 + 0.14 * u + 0.02 * (k % 3));
      }
    }
  }

  // An effect at (x, y, z) in the site's own coordinates at facing 0.
  private at(list: FrameList, s: DistrictSite, d: number, x: number, y: number, z: number, kind: Effect, alpha: number, r: number): void {
    const b = s.record, f = lookFacing(s.base), wx = b.x + rotX(f, b.size, x, y), wy = b.y + rotY(f, b.size, x, y);
    list.effect(kind, rotX(this.rot, this.N, wx, wy), rotY(this.rot, this.N, wx, wy), LAND_Z + b.base * HEIGHT_STEP + z, d, alpha, r);
  }
}
