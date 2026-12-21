/* Match-day fans on the street, for the street driver (driver.ts). The fans are the town's own:
   the view only draws what the fixture (Town.matches) and the operating sites (Sim.operations)
   record, and the fan cars (Cars.list, task 'fan') that bring them.

   - Arrivals: each fan admitted at a Stadium (its fixture's attendance going up) gets out where
     their car pulled in, walks along the pavement to the turnstiles in the middle of that side and
     goes in. A fan whose car the view didn't see arrive (after a reload or a skipped frame) starts
     from the curb of a road beside the Stadium.
   - Shops: a Shop or Shopping Mall that is hosting the match's visitors (its operation busy, with
     the Stadium as partner) has fans outside on its road side, some with bags: as many as it
     serves, up to MAX_SHOPPERS.
   - Full time: the crowd pours out of the gates and walks off along the pavement for EXODUS
     seconds: scarves up and a hop in the step after a win, heads down after a loss.

   Pictures only: nothing here changes or saves the town or draws a random number. Times are the
   town's, so everyone stops when the game is paused. The pools are allocated once. */
import { BT, SIM_STEP, TICKS_PER_MONTH } from '../../core/config.js';
import { MAX_FANS } from '../../core/matches.ts';
import type { SiteOperation } from '../../core/operations.ts';
import type { Building, Town } from '../../core/town.ts';
import { clamp, hash01, hashInt } from '../../core/util.js';
import type { ItemPool } from './items.ts';
import { FAN_HOP, FAN_PROP } from './looks.ts';

export const EXODUS = 9;          // seconds the crowd takes to leave after full time
export const MAX_SHOPPERS = 6;    // fans drawn outside one shop
const MAX_LEAVING = 20;           // fans drawn leaving one Stadium
const LEAVE_GAP = 0.17;           // seconds between fans coming out of the gates
const WALK = 1.0, STROLL = 0.7;   // tiles a second: to the gate or off after a win, after a loss
const KERB = 0.12;                // the pavement's line, this far outside a footprint
// Sides 0-3 are north, east, south and west: the way out of a footprint across each, and where
// that side's turnstiles are on the Stadium's outer wall (sprites.js modelStadium's bowl).
const OUT_X = [0, 1, 0, -1] as const, OUT_Y = [-1, 0, 1, 0] as const;
const GATE_X = [2, 3.82, 2, 0.18] as const, GATE_Y = [0.45, 2, 3.55, 2] as const;
// A shop's road side, in the order the default view shows them best.
const SHOP_SIDES = [2, 1, 3, 0] as const;

class Venue {
  readonly record: Building;
  sides = 0;            // bit d set when a road runs along side d (0 north, 1 east, 2 south, 3 west)
  kickoff = -1;         // the fixture whose arrivals are being drawn
  seen = 0;             // its attendance when last looked at
  // Fan cars on their way in: car ID (0 for none), x, y, and the frame they were last seen.
  readonly cars = new Float64Array(MAX_FANS * 4);
  // Each admitted fan's walk: from x, y, the side and the town time it got out (NaN for none).
  readonly walks = new Float64Array(MAX_FANS * 4).fill(NaN);
  // The shops hosting this match's visitors, and how many each serves.
  readonly shops: Building[] = [];
  readonly served: number[] = [];
  constructor(record: Building) { this.record = record; }
}

// A walk along up to four points, sampled without allocating.
class Walk {
  readonly pts = new Float64Array(8);
  n = 0;
  length = 0;
  x = 0;
  y = 0;
  heading = 0;
  begin(x: number, y: number): this { this.pts[0] = x; this.pts[1] = y; this.n = 1; this.length = 0; return this; }
  to(x: number, y: number): this {
    const k = 2 * this.n;
    this.length += Math.hypot(x - this.pts[k - 2], y - this.pts[k - 1]);
    this.pts[k] = x; this.pts[k + 1] = y; this.n++;
    return this;
  }
  at(distance: number): void {
    let d = clamp(distance, 0, this.length);
    for (let i = 1; i < this.n; i++) {
      const x0 = this.pts[2 * i - 2], y0 = this.pts[2 * i - 1], x1 = this.pts[2 * i], y1 = this.pts[2 * i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (d > len && i < this.n - 1) { d -= len; continue; }
      const k = len ? d / len : 1;
      this.x = x0 + (x1 - x0) * k; this.y = y0 + (y1 - y0) * k;
      if (len) this.heading = Math.atan2(y1 - y0, x1 - x0);
      return;
    }
    this.x = this.pts[0]; this.y = this.pts[1];
  }
}

// The side of footprint b that a point outside it is on.
function sideOf(b: Building, x: number, y: number): number {
  const dx = x < b.x ? b.x - x : x > b.x + b.size ? x - b.x - b.size : 0;
  const dy = y < b.y ? b.y - y : y > b.y + b.size ? y - b.y - b.size : 0;
  if (dy >= dx) return y < b.y + b.size / 2 ? 0 : 2;
  return x < b.x + b.size / 2 ? 3 : 1;
}

export class MatchDayFans {
  private readonly venues = new Map<number, Venue>();
  private buildings: ReadonlyMap<number, Building> | null = null;
  private version = -1;
  private figures: unknown = null;
  private frame = 0;
  private readonly walk = new Walk();
  private town: Town | null = null;
  active = false;   // whether any fan is out on the street this frame

  // Once a frame, before sample: follow the fan cars and record who has been admitted since.
  track(town: Town, time: number): void {
    const world = town.world;
    this.town = town;
    if (world.buildings !== this.buildings || world.version !== this.version) this.survey(town);
    const frame = ++this.frame;
    if (!this.venues.size) { this.active = false; return; }
    const cars = town.cars.list;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.task?.kind !== 'fan' || c.state !== 'drive') continue;
      const v = this.venues.get(c.dest);
      if (!v || c.task.kickoff !== v.kickoff) continue;
      let slot = -1;
      for (let k = 0; k < MAX_FANS; k++) {
        if (v.cars[4 * k] === c.id) { slot = k; break; }
        if (slot < 0 && v.cars[4 * k] === 0) slot = k;
      }
      if (slot < 0) continue;
      v.cars[4 * slot] = c.id; v.cars[4 * slot + 1] = c.x; v.cars[4 * slot + 2] = c.y; v.cars[4 * slot + 3] = frame;
    }
    if (town.sim.figures !== this.figures) this.collectShops(town);
    let active = false;
    for (const v of this.venues.values()) {
      const day = town.matches.get(v.record.id), game = day?.current;
      if (game && game.kickoff !== v.kickoff) {
        v.kickoff = game.kickoff;
        v.seen = game.attendance;
        v.walks.fill(NaN);
        v.cars.fill(0);
      }
      if (game?.tickets && game.attendance > v.seen) {
        for (let i = v.seen; i < game.attendance && i < MAX_FANS; i++) this.admit(v, i, time, frame);
        v.seen = game.attendance;
      }
      for (let k = 0; k < MAX_FANS; k++) {
        if (v.cars[4 * k + 3] !== frame) v.cars[4 * k] = 0;
        active ||= !Number.isNaN(v.walks[4 * k + 3]);
      }
      const out = day?.last && !game ? time - (day.last.kickoff + TICKS_PER_MONTH) * SIM_STEP : -1;
      active ||= (out >= 0 && out < EXODUS) || v.shops.length > 0;
    }
    this.active = active;
  }

  private survey(town: Town): void {
    const world = town.world, fresh = world.buildings !== this.buildings;
    this.buildings = world.buildings;
    this.version = world.version;
    this.figures = null;
    if (fresh) this.venues.clear();
    for (const [id, v] of this.venues) if (world.buildings.get(id) !== v.record) this.venues.delete(id);
    for (const b of world.buildings.values()) {
      if (b.type !== BT.STADIUM) continue;
      let v = this.venues.get(b.id);
      if (!v) this.venues.set(b.id, v = new Venue(b));
      v.sides = 0;
      for (let k = 0; k < b.size; k++) {
        if (world.hasRoad(b.x + k, b.y - 1)) v.sides |= 1;
        if (world.hasRoad(b.x + b.size, b.y + k)) v.sides |= 2;
        if (world.hasRoad(b.x + k, b.y + b.size)) v.sides |= 4;
        if (world.hasRoad(b.x - 1, b.y + k)) v.sides |= 8;
      }
    }
  }

  // Fan i of v's fixture got out of a car that just pulled in, or failing that at a curb.
  private admit(v: Venue, i: number, time: number, frame: number): void {
    const b = v.record, w = v.walks;
    let best = -1, far = Infinity;
    for (let k = 0; k < MAX_FANS; k++) {
      if (!v.cars[4 * k] || v.cars[4 * k + 3] === frame) continue;
      const d = Math.hypot(v.cars[4 * k + 1] - b.x - b.size / 2, v.cars[4 * k + 2] - b.y - b.size / 2);
      if (d < far) { far = d; best = k; }
    }
    if (best >= 0) {
      const x = v.cars[4 * best + 1], y = v.cars[4 * best + 2];
      v.cars[4 * best] = 0;
      w[4 * i] = x; w[4 * i + 1] = y; w[4 * i + 2] = sideOf(b, x, y); w[4 * i + 3] = time;
      return;
    }
    if (!v.sides) return;
    let side = hashInt(i, v.kickoff, 0x47415445) % 4;
    while (!(v.sides & (1 << side))) side = (side + 1) & 3;
    const along = 0.4 + 3.2 * hash01(i, v.kickoff, 0x4b455242), ox = OUT_X[side], oy = OUT_Y[side];
    const x = ox ? (ox > 0 ? b.x + b.size + 0.3 : b.x - 0.3) : b.x + along;
    const y = oy ? (oy > 0 ? b.y + b.size + 0.3 : b.y - 0.3) : b.y + along;
    w[4 * i] = x; w[4 * i + 1] = y; w[4 * i + 2] = side; w[4 * i + 3] = time;
  }

  private collectShops(town: Town): void {
    this.figures = town.sim.figures;
    for (const v of this.venues.values()) { v.shops.length = 0; v.served.length = 0; }
    town.sim.operations.forEach(this.collect);
  }

  private readonly collect = (op: SiteOperation, id: number): void => {
    if (op.state !== 'busy' || !op.partnerId || !op.served) return;
    const v = this.venues.get(op.partnerId), shop = this.town?.world.buildings.get(id);
    if (!v || !shop || (shop.type !== BT.SHOP && shop.type !== BT.MALL)) return;
    v.shops.push(shop);
    v.served.push(op.served);
  };

  // Adds this frame's fans to the pool.
  sample(town: Town, time: number, pool: ItemPool): void {
    if (!this.active) return;
    for (const v of this.venues.values()) {
      for (let i = 0; i < MAX_FANS; i++) if (!Number.isNaN(v.walks[4 * i + 3])) this.arrival(v, i, time, pool);
      const last = town.matches.get(v.record.id)?.last;
      if (last && !town.matches.get(v.record.id)?.current) this.exodus(v, last, time, pool);
      for (let k = 0; k < v.shops.length; k++) this.shoppers(town, v.shops[k], v.served[k], k, time, pool);
    }
  }

  private arrival(v: Venue, i: number, time: number, pool: ItemPool): void {
    const b = v.record, w = v.walks, t = time - w[4 * i + 3];
    if (t < 0) return;
    const side = w[4 * i + 2], ox = OUT_X[side], oy = OUT_Y[side], gx = b.x + GATE_X[side], gy = b.y + GATE_Y[side];
    const lane = ((i % 3) - 1) * 0.16, sx = w[4 * i], sy = w[4 * i + 1];
    const kx = ox > 0 ? b.x + b.size + KERB : b.x - KERB, ky = oy > 0 ? b.y + b.size + KERB : b.y - KERB;
    const walk = this.walk.begin(sx, sy);
    // Onto the pavement, along it to the turnstiles in the middle of the side, and in.
    if (ox) walk.to(kx, clamp(sy, b.y + 0.2, b.y + b.size - 0.2)).to(kx, gy + lane).to(gx, gy + lane * 0.5);
    else walk.to(clamp(sx, b.x + 0.2, b.x + b.size - 0.2), ky).to(gx + lane, ky).to(gx + lane * 0.5, gy);
    const d = t * WALK;
    if (d >= walk.length) { w[4 * i + 3] = NaN; return; }
    walk.at(d);
    const fan = pool.add('fan', walk.x, walk.y);
    fan.heading = walk.heading;
    fan.stride = d * 14;
    fan.seed = i;
    fan.raise = (i % 4 === 1 ? FAN_PROP.CHEER : FAN_PROP.SCARF) / 3;
    fan.alpha = Math.min(1, t / 0.25, (walk.length - d) / 0.3);
  }

  private exodus(v: Venue, last: { kickoff: number; attendance: number; result: 'win' | 'loss' }, time: number, pool: ItemPool): void {
    const t = time - (last.kickoff + TICKS_PER_MONTH) * SIM_STEP;
    if (t < 0 || t >= EXODUS || !v.sides) return;
    const b = v.record, won = last.result === 'win', speed = won ? WALK : STROLL;
    const count = Math.min(MAX_LEAVING, last.attendance);
    let side = 0;
    for (let j = 0; j < count; j++) {
      const out = t - LEAVE_GAP * j;
      if (out < 0) break;
      do side = (side + 1) & 3; while (!(v.sides & (1 << side)));
      const ox = OUT_X[side], oy = OUT_Y[side], gx = b.x + GATE_X[side], gy = b.y + GATE_Y[side], dir = j & 1 ? 1 : -1;
      const lane = ((j % 3) - 1) * 0.14, away = 1.8 + 1.6 * hash01(j, last.kickoff, 0x4f555421);
      // Out of the turnstiles to the pavement, then off along it one way or the other.
      const kx = ox ? (ox > 0 ? b.x + b.size + KERB : b.x - KERB) : gx + lane;
      const ky = oy ? (oy > 0 ? b.y + b.size + KERB : b.y - KERB) : gy + lane;
      const walk = this.walk.begin(oy ? gx + lane : gx, ox ? gy + lane : gy).to(kx, ky);
      walk.to(ox ? kx : kx + dir * away, oy ? ky : ky + dir * away);
      const d = out * speed;
      if (d >= walk.length) continue;
      walk.at(d);
      const fan = pool.add('fan', walk.x, walk.y);
      fan.heading = walk.heading;
      fan.stride = d * 14;
      fan.seed = j + 3;
      const cheer = won && j % 3 !== 2;
      fan.raise = (cheer ? FAN_PROP.CHEER : won ? FAN_PROP.SCARF : FAN_PROP.GLUM) / 3;
      if (cheer && Math.floor((out + 0.13 * j) / 0.3) % 2 === 0) fan.pose = FAN_HOP;
      fan.alpha = Math.min(1, d / 0.35, (walk.length - d) / 0.4);
    }
  }

  // Fans outside a shop hosting the match's visitors, two deep along its road side.
  private shoppers(town: Town, shop: Building, served: number, k: number, time: number, pool: ItemPool): void {
    const world = town.world, s = shop.size;
    let side = -1;
    for (let q = 0; q < SHOP_SIDES.length && side < 0; q++) {
      const d = SHOP_SIDES[q], ox = OUT_X[d], oy = OUT_Y[d];
      for (let i = 0; i < s && side < 0; i++) {
        const tx = ox ? (ox > 0 ? shop.x + s : shop.x - 1) : shop.x + i, ty = oy ? (oy > 0 ? shop.y + s : shop.y - 1) : shop.y + i;
        if (world.hasRoad(tx, ty)) side = d;
      }
    }
    if (side < 0) return;
    const ox = OUT_X[side], oy = OUT_Y[side], n = Math.min(MAX_SHOPPERS, served);
    for (let i = 0; i < n; i++) {
      const seed = hashInt(shop.id, i, 0x53484f50);
      const along = (i + 0.5) / n * s + 0.06 * (hash01(seed, 1, 7) - 0.5) + 0.04 * Math.sin(time * 0.9 + i * 1.7);
      const out = 0.1 + 0.13 * (i & 1);
      const x = ox ? (ox > 0 ? shop.x + s + out : shop.x - out) : shop.x + along;
      const y = oy ? (oy > 0 ? shop.y + s + out : shop.y - out) : shop.y + along;
      const fan = pool.add('fan', x, y);
      // Most face the shop's windows; every third turns to the fan beside them.
      fan.heading = Math.atan2(-oy, -ox) + (i % 3 === 2 ? Math.PI / 2 : 0);
      fan.pose = 1;
      fan.seed = seed + k;
      fan.raise = (i % 3 === 1 ? FAN_PROP.BAG : FAN_PROP.SCARF) / 3;
      fan.alpha = 1;
    }
  }
}
