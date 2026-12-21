/* The squirrels' visit to the road by a park (core/squirrels.ts), for the street driver
   (driver.ts). The town decides when they come, which park and road tiles they hold and when they
   leave, and slows ordinary traffic on those tiles; this draws them.

   - A file of squirrels runs out of the park onto the road, one after another.
   - On the road they hold their ground. Most dart about the lanes, stop to sit up or to nibble an
     acorn, and hop aside just far enough to let a creeping car past. One sits up on the crown of
     the road, between the lanes, and turns to face each car as it comes.
   - When the visit ends they file back into the park the way they came, the one in the middle of
     the road last. If its road or park goes, or odd events are switched off, the town ends the
     visit at once, even while paused, and they scatter in under a second of real time.

   Pictures only: positions are a function of the visit, the town's time and the cars nearby, so a
   pause stops them and a reload puts them back where they were. Nothing is saved, nothing touches
   the town and no random number is drawn; the storage is allocated once per visit. */
import { SIM_STEP } from '../../core/config.js';
import { visitIntact, type SquirrelVisit } from '../../core/squirrels.ts';
import type { Town } from '../../core/town.ts';
import { clamp, hash01, smoothstep } from '../../core/util.js';
import type { ItemPool } from './items.ts';
import { SQUIRREL_POSE } from './looks.ts';

export const SQUIRRELS = 9;
const GAP = 0.2;         // seconds between squirrels leaving the park, or going back to it
const RUN = 2.4;         // tiles a second
const DART = 0.38;       // seconds a dart from one spot to the next takes
const SPREAD = 0.33;     // how far from its tile's middle a squirrel's spots are
const SCATTER = 0.7;     // real seconds to scatter when the road or park goes
const NEAR = 0.42, CLEAR = 0.27;   // how close a car comes along and across before a squirrel hops aside
const MAX_CARS = 16;
// What the scene is drawing: nothing, the visit, the file going home, or a scatter.
const NONE = 0, VISIT = 1, HOME = 2, SCATTERING = 3;

export class SquirrelScene {
  private world: Town['world'] | null = null;
  private visit: SquirrelVisit | null = null;
  private mode = NONE;
  private since = 0;                 // town time it began leaving, or the clock time it scattered
  // Per squirrel: its tile's middle (x, y), and where it was last drawn (x, y, heading, drawn).
  private readonly home = new Float64Array(SQUIRRELS * 2);
  private readonly last = new Float64Array(SQUIRRELS * 4);
  // The park: its middle and the point on its edge nearest the first road tile.
  private hx = 0; private hy = 0; private ex = 0; private ey = 0;
  private along = 0;                 // the first tile's road runs east-west (0) or north-south (PI/2)
  private readonly cars = new Float64Array(MAX_CARS * 4);   // x, y and the way each nearby car goes
  private nCars = 0;
  private readonly pos = { x: 0, y: 0, heading: 0, pose: 0, alpha: 1 };

  get active(): boolean { return this.mode !== NONE; }

  // Once a frame, before sample: notice a visit starting, ending or being cut short.
  track(town: Town, time: number): void {
    if (town.world !== this.world) {
      this.world = town.world;
      this.visit = null;
      this.mode = NONE;
    }
    const visit = town.squirrels, known = this.visit;
    if (visit) {
      if (this.mode !== VISIT || !known || known.parkId !== visit.parkId || known.started !== visit.started) this.begin(town, visit);
      this.visit = visit;
      this.mode = VISIT;
    } else if (this.mode === VISIT && known) {
      const intact = town.settings.oddEvents !== false && visitIntact(town.world, known);
      this.mode = intact && town.sim.tick >= known.ends ? HOME : SCATTERING;
      this.since = this.mode === HOME ? time : town.clock;
    } else if (this.mode === HOME && known && (town.settings.oddEvents === false || !visitIntact(town.world, known))) {
      this.mode = SCATTERING;
      this.since = town.clock;
    }
    if (this.mode === HOME && time - this.since > SQUIRRELS * GAP + 4) this.mode = NONE;
    if (this.mode === SCATTERING && town.clock - this.since > SCATTER) this.mode = NONE;
  }

  private begin(town: Town, visit: SquirrelVisit): void {
    const n = town.world.n, park = town.world.buildings.get(visit.parkId);
    const px = park?.x ?? visit.x, py = park?.y ?? visit.y, size = park?.size ?? visit.size;
    for (let i = 0; i < SQUIRRELS; i++) {
      const tile = visit.tiles[i % visit.tiles.length];
      this.home[2 * i] = tile % n + 0.5;
      this.home[2 * i + 1] = Math.floor(tile / n) + 0.5;
      this.last[4 * i + 3] = 0;
    }
    this.hx = px + size / 2; this.hy = py + size / 2;
    this.ex = clamp(this.home[0], px + 0.15, px + size - 0.15);
    this.ey = clamp(this.home[1], py + 0.15, py + size - 0.15);
    const t0 = visit.tiles[0], x0 = t0 % n, y0 = Math.floor(t0 / n);
    this.along = town.world.hasRoad(x0 - 1, y0) || town.world.hasRoad(x0 + 1, y0) ? 0 : Math.PI / 2;
  }

  // Adds this frame's squirrels to the pool.
  sample(town: Town, time: number, pool: ItemPool): void {
    const visit = this.visit;
    if (this.mode === NONE || !visit) return;
    this.nearbyCars(town, visit);
    const clock = town.clock, seed = visit.started * 31 + visit.parkId;
    for (let i = 0; i < SQUIRRELS; i++) {
      const p = this.pos;
      if (this.mode === VISIT) {
        if (!this.onRoad(i, time - visit.started * SIM_STEP, seed)) continue;
      } else if (this.mode === HOME) {
        if (!this.goingHome(i, time - this.since)) {
          this.last[4 * i + 3] = 0;
          continue;
        }
      } else {
        if (!this.last[4 * i + 3]) continue;
        const t = clock - this.since, away = hash01(i, seed, 0x53434154) * 2 * Math.PI;
        p.x = this.last[4 * i] + Math.cos(away) * t * RUN;
        p.y = this.last[4 * i + 1] + Math.sin(away) * t * RUN;
        p.heading = away;
        p.pose = Math.floor(t * 12) & 1;
        p.alpha = 1 - t / SCATTER;
      }
      if (this.mode !== SCATTERING) {
        const l = this.last;
        l[4 * i] = p.x; l[4 * i + 1] = p.y; l[4 * i + 2] = p.heading; l[4 * i + 3] = 1;
      }
      const it = pool.add('squirrel', p.x, p.y);
      it.heading = p.heading;
      it.pose = p.pose;
      it.seed = i % 3 === 2 ? 1 : 0;
      it.alpha = clamp(p.alpha, 0, 1);
    }
  }

  // The cars on or beside the visit's tiles this frame, with the unit vector of their travel.
  private nearbyCars(town: Town, visit: SquirrelVisit): void {
    const n = town.world.n, list = town.cars.list;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < visit.tiles.length; k++) {
      const x = visit.tiles[k] % n, y = Math.floor(visit.tiles[k] / n);
      x0 = Math.min(x0, x - 1); y0 = Math.min(y0, y - 1); x1 = Math.max(x1, x + 2); y1 = Math.max(y1, y + 2);
    }
    this.nCars = 0;
    for (let j = 0; j < list.length && this.nCars < MAX_CARS; j++) {
      const c = list[j];
      if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1 || c.alpha <= 0.05) continue;
      const k = 4 * this.nCars++;
      this.cars[k] = c.x; this.cars[k + 1] = c.y;
      this.cars[k + 2] = c.dir === 1 ? 1 : c.dir === 3 ? -1 : 0;
      this.cars[k + 3] = c.dir === 2 ? 1 : c.dir === 0 ? -1 : 0;
    }
  }

  // Squirrel i, t seconds into the visit: out of the park, then holding the road. False while it
  // is still in the park.
  private onRoad(i: number, t: number, seed: number): boolean {
    const p = this.pos, cx = this.home[2 * i], cy = this.home[2 * i + 1];
    const out = t - i * GAP;
    if (out < 0) return false;
    const sx = i ? cx + this.spot(i, 0, seed, 0) : cx, sy = i ? cy + this.spot(i, 0, seed, 1) : cy;
    const leg1 = Math.hypot(this.ex - this.hx, this.ey - this.hy), leg2 = Math.hypot(sx - this.ex, sy - this.ey);
    const d = out * RUN;
    if (d < leg1 + leg2) {
      // In single file from the middle of the park, out over its edge and onto the road.
      const first = d < leg1, k = first ? d / (leg1 || 1) : (d - leg1) / (leg2 || 1);
      const ax = first ? this.hx : this.ex, ay = first ? this.hy : this.ey, bx = first ? this.ex : sx, by = first ? this.ey : sy;
      p.x = ax + (bx - ax) * k; p.y = ay + (by - ay) * k;
      p.heading = Math.atan2(by - ay, bx - ax);
      p.pose = Math.floor(out * 12) & 1;
      p.alpha = Math.min(1, d / 0.3);
      if (!first) this.dodge(p, CLEAR, NEAR, cx, cy);
      return true;
    }
    p.alpha = 1;
    const u = out - (leg1 + leg2) / RUN;
    if (i === 0) {
      // The one on the crown of the road watches the nearest car, or looks up and down the road.
      // Cars in their lanes pass either side; only one cutting across makes it jump.
      p.x = cx; p.y = cy; p.pose = SQUIRREL_POSE.ALERT;
      p.heading = this.along + (Math.floor(u / 2.6) & 1 ? Math.PI : 0);
      let near = 2.5;
      for (let k = 0; k < this.nCars; k++) {
        const dx = this.cars[4 * k] - cx, dy = this.cars[4 * k + 1] - cy, dist = Math.hypot(dx, dy);
        if (dist < near) { near = dist; p.heading = Math.atan2(dy, dx); }
      }
      this.dodge(p, 0.12, 0.3, cx, cy);
      return true;
    }
    const period = 1.6 + 1.1 * hash01(i, seed, 0x50455249), c = Math.floor(u / period), phase = u - c * period;
    const ax = cx + this.spot(i, c, seed, 0), ay = cy + this.spot(i, c, seed, 1);
    if (phase < period - DART) {
      p.x = ax; p.y = ay;
      const look = hash01(i, c, seed ^ 0x4c4f4f4b);
      p.pose = look < 0.55 ? SQUIRREL_POSE.NIBBLE : SQUIRREL_POSE.ALERT;
      p.heading = look * 2 * Math.PI;
    } else {
      const bx = cx + this.spot(i, c + 1, seed, 0), by = cy + this.spot(i, c + 1, seed, 1);
      const f = smoothstep(0, 1, (phase - period + DART) / DART);
      p.x = ax + (bx - ax) * f; p.y = ay + (by - ay) * f;
      p.heading = Math.atan2(by - ay, bx - ax);
      p.pose = Math.floor(u * 12) & 1;
    }
    this.dodge(p, CLEAR, NEAR, cx, cy);
    return true;
  }

  // A spot of squirrel i's on its tile, for its cth dart: the x (axis 0) or y offset.
  private spot(i: number, c: number, seed: number, axis: number): number {
    return (2 * hash01(i * 2 + axis, c, seed ^ 0x53504f54) - 1) * SPREAD;
  }

  // Out of the way of a car coming along its lane, back again once it has passed: while the car is
  // within `near` tiles along its way, to the crown of the road (cx, cy is on it) or to the far side
  // of the car, whichever is nearer, so a car in the other lane never meets it there either.
  private dodge(p: { x: number; y: number; heading: number; pose: number }, clear: number, near: number, cx: number, cy: number): void {
    for (let k = 0; k < this.nCars; k++) {
      const fx = this.cars[4 * k + 2], fy = this.cars[4 * k + 3];
      if (!fx && !fy) continue;
      const qx = this.cars[4 * k], qy = this.cars[4 * k + 1], dx = p.x - qx, dy = p.y - qy;
      const along = dx * fx + dy * fy, across = dy * fx - dx * fy;
      if (Math.abs(along) >= near || Math.abs(across) >= clear) continue;
      const crown = (cy - qy) * fx - (cx - qx) * fy, kerb = crown >= 0 ? -clear : clear;
      const target = Math.abs(crown) >= 0.1 && Math.abs(crown - across) < Math.abs(kerb - across) ? crown : kerb;
      const push = (target - across) * smoothstep(near, near * 0.4, Math.abs(along));
      p.x -= fy * push; p.y += fx * push;
      if (Math.abs(push) > 0.03) {
        const side = push < 0 ? -1 : 1;
        p.heading = Math.atan2(fx * side, -fy * side);
        p.pose = SQUIRREL_POSE.RUN;
      }
    }
  }

  // Squirrel i, t seconds after the visit ended: back to the park in single file, the one from
  // the crown of the road last, still clear of the cars, which are back up to speed. False once it
  // is home.
  private goingHome(i: number, t: number): boolean {
    const p = this.pos, l = this.last, order = i === 0 ? SQUIRRELS - 1 : i - 1;
    if (!l[4 * i + 3]) return false;
    const sx = l[4 * i], sy = l[4 * i + 1], leave = t - order * GAP, cx = this.home[2 * i], cy = this.home[2 * i + 1];
    if (leave < 0) {
      // Waiting its turn, up on its haunches toward the cars.
      p.x = sx; p.y = sy; p.heading = Math.atan2(sy - this.ey, sx - this.ex); p.pose = SQUIRREL_POSE.ALERT; p.alpha = 1;
      this.dodge(p, i ? CLEAR : 0.12, i ? NEAR : 0.3, cx, cy);
      return true;
    }
    const leg1 = Math.hypot(this.ex - sx, this.ey - sy), leg2 = Math.hypot(this.hx - this.ex, this.hy - this.ey);
    const d = leave * RUN;
    if (d >= leg1 + leg2) return false;
    const first = d < leg1, k = first ? d / (leg1 || 1) : (d - leg1) / (leg2 || 1);
    const ax = first ? sx : this.ex, ay = first ? sy : this.ey, bx = first ? this.ex : this.hx, by = first ? this.ey : this.hy;
    p.x = ax + (bx - ax) * k; p.y = ay + (by - ay) * k;
    p.heading = Math.atan2(by - ay, bx - ax);
    p.pose = Math.floor(leave * 12) & 1;
    p.alpha = Math.min(1, (leg1 + leg2 - d) / 0.3);
    if (first) this.dodge(p, CLEAR, NEAR, cx, cy);
    return true;
  }
}
