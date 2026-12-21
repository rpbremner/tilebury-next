/* The street art's place in the frame list, as FarmDriver's for the farms: once a frame, prepare
   asks its host for the frame's items and plumes and sorts what they draw onto the view diagonals;
   the scene walk then calls emit for each diagonal, after the buildings on it, so a person behind a
   house is hidden by it and smoke over a roof is drawn over that roof but under the houses in
   front. Where a diagonal also has cars, the scene draws them among these records back to front
   (emitUntil), so a squirrel or a fan in front of a car isn't painted over by it. People (fans
   included), the truck, forms, washing, billows, the trash can, tomatoes and squirrels become
   sprite records of the street look family; the furnace's glow, the fire's flames and smoke and
   the dust of a move-in use the game's own flame, glow, dust, soot and smoke effects.

   Nothing here advances, saves or draws a random number. Time is the host's town time; the
   records allocate nothing once the pools have grown. */
import { LIGHT_DARK, LIGHT_LIT, viewKey } from '../../core/look.ts';
import { clamp, rotX, rotY } from '../../core/util.js';
import type { ViewRange } from '../farms/farm-driver.ts';
import { DUST, FLAME, GLOW, SMOKE, SOOT, SPRITE, type FrameList } from '../frame.ts';
import type { StreetItem } from './items.ts';
import {
  BILLOW_LIFT, NIGHT_TINTS, ROLE, billowLook, headingFacing, laundryLook, paperLook, personLook, squirrelLook, tomatoLook,
  trashFireLook, truckLook, walkPose, type Role,
} from './looks.ts';
import { duskAlpha, samplePlume, type Plume, type Puff } from './smoke.ts';

type EffectKind = typeof GLOW | typeof FLAME | typeof DUST | typeof SOOT | typeof SMOKE;
type Kind = typeof SPRITE | EffectKind;

interface Mover { kind: Kind; key: number; light: number; a: number; b: number; z: number; alpha: number; radius: number; order: number }

class Row {
  movers: Mover[] = [];
  n = 0;
  next = 0;   // the first mover not yet emitted this frame
}

export interface StreetHost {
  // Town seconds, including the fractional tick, as the behavior samples its scenes with (the
  // playtest used sim.tick x SIM_STEP + simAcc, which stops when the game is paused).
  readonly time: number;
  nightFactor(): number;                     // 0 by day to 1 at night: game.nightFactor()
  groundAt(x: number, y: number): number;    // the ground's height: terrain.js groundZ(world, x, y)
  sample(frame: StreetFrame): void;          // add this frame's items and plumes to `frame`
}

// What a host's sample() can add to during prepare.
export interface StreetFrame {
  readonly time: number;
  readonly night: number;
  add(item: StreetItem): void;
  addAll(items: readonly StreetItem[], count?: number): void;
  // A factory's drifting smoke. sinceTip: seconds since its truck tipped a load (negative for
  // none); age: seconds since its smoke began reaching these homes.
  plume(plume: Plume, sinceTip: number, age: number): void;
}

const PERSON: Readonly<Partial<Record<StreetItem['kind'], Role>>> = {
  neighbor: ROLE.NEIGHBOR, form: ROLE.FORM, sheet: ROLE.SHEET, artist: ROLE.ARTIST, fan: ROLE.FAN,
};

export class StreetArt implements StreetFrame {
  time = 0;
  night = 0;
  private N = 0;
  private rot = 0;
  private readonly host: StreetHost;
  private readonly rows: Row[] = [];
  private readonly puffs: Puff[] = [];
  // Trucks added this frame, so their flying forms can be drawn just after them.
  private readonly trucks: (StreetItem | null)[] = [];
  private readonly truckRows: number[] = [];
  private readonly truckOrders: number[] = [];
  private nTrucks = 0;
  private range: ViewRange | null = null;
  count = 0;   // records added this frame

  constructor(host: StreetHost) { this.host = host; }

  // Call once a frame before the scene's emit, with the scene's map size, rotation and range.
  prepare(N: number, rot: number, range: ViewRange): void {
    this.N = N;
    this.rot = rot;
    this.range = range;
    this.time = this.host.time;
    this.night = clamp(this.host.nightFactor(), 0, 1);
    const rows = this.rows;
    while (rows.length < 2 * N - 1) rows.push(new Row());
    for (let d = 0; d < rows.length; d++) rows[d].n = rows[d].next = 0;
    this.count = 0;
    for (let i = 0; i < this.nTrucks; i++) this.trucks[i] = null;
    this.nTrucks = 0;
    this.host.sample(this);
    for (let d = 0; d < rows.length; d++) if (rows[d].n > 1) sortRow(rows[d]);
  }

  // The street records on view diagonal d, after the buildings on it.
  emit(list: FrameList, d: number): void {
    this.emitUntil(list, d, Infinity);
  }

  // Whether diagonal d has street records to draw this frame.
  has(d: number): boolean {
    const row = this.rows[d];
    return !!row && row.next < row.n;
  }

  // The records on diagonal d that are not yet drawn and lie behind `order` (a + b), so that the
  // scene can draw the cars on the same diagonal among them, back to front.
  emitUntil(list: FrameList, d: number, order: number): void {
    const row = this.rows[d];
    if (!row) return;
    for (; row.next < row.n && row.movers[row.next].order < order; row.next++) {
      const m = row.movers[row.next];
      if (m.kind === SPRITE) list.sprite(m.key, m.light, m.a, m.b, m.z, d, m.alpha);
      else list.effect(m.kind, m.a, m.b, m.z, d, m.alpha, m.radius);
    }
  }

  addAll(items: readonly StreetItem[], count = items.length): void {
    for (let i = 0; i < count; i++) this.add(items[i]);
  }

  add(it: StreetItem): void {
    const alpha = it.alpha ?? 1;
    if (!(alpha > 0)) return;
    const a = rotX(this.rot, this.N, it.x, it.y), b = rotY(this.rot, this.N, it.x, it.y);
    if (!this.near(a, b)) return;
    const d = Math.floor(a) + Math.floor(b), order = a + b;
    const z = this.host.groundAt(it.x, it.y) + it.z, facing = headingFacing(it.heading), time = this.time;
    switch (it.kind) {
      case 'neighbor': case 'form': case 'sheet': case 'artist': case 'rioter': case 'fan': {
        const role = it.kind === 'rioter' ? it.role ?? ROLE.FIST : PERSON[it.kind]!;
        const pose = it.kind === 'rioter' ? (it.pose ?? 1) & 3 : it.kind === 'fan' && it.pose !== undefined ? it.pose & 3 : walkPose(it.stride);
        const look = personLook(role, it.seed, it.raise, pose, facing);
        this.sprite(d, order, look, role === ROLE.TORCH ? LIGHT_LIT : LIGHT_DARK, a, b, z, alpha);
        return;
      }
      case 'squirrel':
        // The lit night sprite keeps a squirrel's coat as a street lamp shows it (critters.ts).
        this.sprite(d, order, squirrelLook(it.seed, it.pose ?? 0, facing), LIGHT_LIT, a, b, z, alpha);
        return;
      case 'truck': {
        this.sprite(d, order, truckLook(it.load ?? 0, it.tilt ?? 0, !!it.beacon, facing), LIGHT_DARK, a, b, z, alpha);
        this.trucks[this.nTrucks] = it;
        this.truckRows[this.nTrucks] = d;
        this.truckOrders[this.nTrucks++] = order;
        return;
      }
      case 'paper': {
        let row = d, after = order;
        for (let i = 0; i < this.nTrucks; i++) {
          if (this.trucks[i] === it.truck) { row = this.truckRows[i]; after = this.truckOrders[i] + 0.001; break; }
        }
        this.sprite(row, after, paperLook(it.angle ?? 0), LIGHT_DARK, a, b, z, alpha);
        return;
      }
      case 'line': {
        const sway = Math.floor(time * 2.1 / (Math.PI / 2) + 0.5) & 3;
        this.sprite(d, order, laundryLook(it.stain ?? 0, !!it.taken, sway, facing), LIGHT_DARK, a, b, z, alpha);
        return;
      }
      case 'tomato':
        this.sprite(d, order, tomatoLook(it.angle ?? 0), LIGHT_DARK, a, b, z, alpha);
        return;
      case 'heat': {
        // Only a furnace wall that faces the camera shows its fire.
        const h = it.heading + this.rot * Math.PI / 2;
        if (Math.cos(h) + Math.sin(h) < 0) return;
        const f = clamp(it.intensity ?? 0, 0, 1) * (0.93 + 0.07 * Math.sin(time * 13));
        if (f <= 0.01) return;
        this.effect(d, order + 0.01, GLOW, a, b, z - it.z, alpha * Math.min(1, 0.35 + 0.65 * f), 0.22 + 0.3 * f);
        for (let k = 0; k < 2; k++) {
          const flick = 0.5 + 0.5 * Math.sin(time * (11 + 4 * k) + k * 2.1);
          this.effect(d, order + 0.02 + k * 0.001, FLAME, a + (k - 0.5) * 0.12, b - (k - 0.5) * 0.12, z - 0.05,
            alpha * (0.3 + 0.65 * f) * (0.75 + 0.25 * flick), (0.07 + 0.08 * f) * (0.85 + 0.25 * flick));
        }
        return;
      }
      case 'dust': {
        const age = it.age ?? 0;
        if (age < 0 || age >= 1.4) return;
        const R = (0.24 + 0.25 * age) / 0.707, rise = 0.31 * age, fade = alpha * 0.59 * (1 - age / 1.4);
        for (let k = 0; k < 12; k++) {
          const pa = a + R * Math.cos(k * 2.4), pb = b + R * Math.sin(k * 2.4);
          this.effect(Math.floor(pa) + Math.floor(pb), pa + pb, DUST, pa, pb, z + rise, fade, 0.414 * (0.24 + 0.25 * age));
        }
        return;
      }
      case 'fire': {
        const f = clamp(it.intensity ?? 1, 0, 1);
        this.sprite(d, order, trashFireLook(Math.floor(time * 7.5)), LIGHT_LIT, a, b, z, alpha);
        for (let k = 0; k < 2; k++) {
          const flick = 0.5 + 0.5 * Math.sin(time * (9 + 5 * k) + k * 1.7);
          this.effect(d, order + 0.01 + k * 0.001, FLAME, a + (k - 0.5) * 0.08, b + (0.5 - k) * 0.05, z + 0.27,
            alpha * f * (0.7 + 0.3 * flick), (0.1 + 0.05 * flick) * (0.7 + 0.3 * f));
        }
        for (let k = 0; k < 4; k++) {
          const u = (time * 0.55 + k / 4) % 1;
          const pa = a + 0.35 * u + 0.05 * Math.sin(time * 1.3 + k), pb = b - 0.45 * u;
          this.effect(Math.floor(pa) + Math.floor(pb), pa + pb + 0.02, SOOT, pa, pb, z + 0.55 + 1.1 * u,
            alpha * f * 0.45 * (1 - u), 0.06 + 0.13 * u);
        }
        return;
      }
    }
  }

  plume(plume: Plume, sinceTip: number, age: number): void {
    const n = samplePlume(plume, this.time, sinceTip, age, this.puffs, 0), night = this.night;
    const tint = Math.round(night * (NIGHT_TINTS - 1));
    for (let i = 0; i < n; i++) {
      const p = this.puffs[i];
      const a = rotX(this.rot, this.N, p.x, p.y), b = rotY(this.rot, this.N, p.x, p.y);
      if (!this.near(a, b)) continue;
      const look = billowLook(p.radius, p.mustard, p.mustard ? 0 : tint);
      this.sprite(Math.floor(a) + Math.floor(b), a + b + 0.5, look, LIGHT_DARK, a, b, p.z - BILLOW_LIFT, duskAlpha(p.alpha, night));
    }
  }

  // Within the scene's range, with room for a sprite reaching in from beyond it.
  private near(a: number, b: number): boolean {
    const r = this.range;
    return !r || (a >= r.a0 - 2 && a <= r.a1 + 3 && b >= r.b0 - 2 && b <= r.b1 + 3);
  }

  private slot(d: number): Mover | null {
    const row = this.rows[d];
    if (!row) return null;
    this.count++;
    return row.movers[row.n++] ??= { kind: SPRITE, key: 0, light: 0, a: 0, b: 0, z: 0, alpha: 0, radius: 0, order: 0 };
  }

  // A street sprite whose art is centered on the middle of a one-tile canvas at view (a, b, z).
  private sprite(d: number, order: number, look: number, light: number, a: number, b: number, z: number, alpha: number): void {
    const m = this.slot(d);
    if (!m) return;
    m.kind = SPRITE; m.key = viewKey(look, this.rot); m.light = light;
    m.a = a - 0.5; m.b = b - 0.5; m.z = z; m.alpha = Math.min(1, alpha); m.radius = 0; m.order = order;
  }

  private effect(d: number, order: number, kind: EffectKind, a: number, b: number, z: number, alpha: number, radius: number): void {
    const m = this.slot(d);
    if (!m) return;
    m.kind = kind; m.key = 0; m.light = 0;
    m.a = a; m.b = b; m.z = z; m.alpha = Math.min(1, alpha); m.radius = radius; m.order = order;
  }
}

// Back to front within a diagonal: by a + b, as the screen's y, keeping the order of ties.
function sortRow(row: Row): void {
  const m = row.movers;
  for (let i = 1; i < row.n; i++) {
    const cur = m[i];
    let j = i - 1;
    while (j >= 0 && m[j].order > cur.order) { m[j + 1] = m[j]; j--; }
    m[j + 1] = cur;
  }
}
