import type { Building } from '../../core/town.ts';
import { clamp, lerp, smoothstep } from '../../core/util.js';
import { ItemPool } from './items.ts';
import { TILT_MAX } from './looks.ts';
import { GAP, SERVICE, type Delivery, type Path } from './routes.ts';

// The visit, queue and errands are poses at town time. A slow frame cannot skip
// a settlement, nor can a redraw, rotation or pause move anyone a step.
export class Motion extends ItemPool {
  private readonly ahead = { x: 0, y: 0, heading: 0 };

  artist(home: Building, walk: Path | null, age: number): void {
    if (age < 1.4) {
      const dust = this.add('dust', home.x + home.size / 2, home.y + home.size / 2);
      dust.age = age;
    }
    if (!walk || age < 0.3 || !walk.length) return;
    const duration = walk.length / (0.73 + 0.04 * (home.id % 4));
    const t = (age - 0.3) % (2 * duration + 6.5);
    if (t > 2 * duration + 2.4) return;
    const distance = walk.length * clamp(Math.min(t, 2 * duration + 2.4 - t) / duration, 0, 1);
    const artist = this.add('artist', 0, 0);
    walk.pose(distance, artist, t > duration + 1.2);
    artist.stride = distance * 14;
    artist.seed = home.id;
  }

  neighbors(run: Delivery, t: number): void {
    const { walks, yard, pickup, firstPost, spaces, speed } = run;
    const washing = walks[0].points.at(-1)!;
    const laundry = this.add('line', washing[0], washing[1]);
    laundry.heading = yard.front.heading;
    laundry.stain = smoothstep(run.stain, run.stain + 2.2, t);
    laundry.taken = t >= pickup;
    if (pickup - 1.75 <= t && t < pickup) {
      const k = 0.28 * (1 - smoothstep(pickup - 1.75, pickup - 0.65, t));
      const resident = this.add('neighbor', washing[0] - yard.front.dx * k, washing[1] - yard.front.dy * k);
      resident.heading = laundry.heading;
      resident.seed = run.sheetSlot;
      resident.stride = k * 12;
    }
    const turn = (t - firstPost) / SERVICE, head = Math.floor(turn);
    const advanced = Math.max(0, head + smoothstep(0, 0.36, turn - head));
    const inTransit = Math.ceil(run.longest / speed / SERVICE) + 1;
    const last = Math.min(run.sheetSlot, head + spaces + inTransit);
    for (let i = Math.max(0, head - inTransit); i <= last; i++) {
      const post = firstPost + i * SERVICE, sheet = i === run.sheetSlot;
      if (sheet && t < pickup) continue;
      const walk = walks[sheet ? 0 : (i + 1) % walks.length], goingHome = t >= post;
      const coming = sheet ? walk.length - (t - pickup) * speed
        : i < spaces ? (firstPost - 3.6 + i * 0.84 - t) * speed
          : (post - (spaces - 1) * SERVICE - t) * speed + (spaces - 1) * GAP;
      const distance = goingHome ? (t - post) * speed : Math.max(coming, (i - advanced) * GAP);
      if (distance > walk.length) continue;
      const person = this.add(goingHome ? 'neighbor' : sheet ? 'sheet' : 'form', 0, 0);
      walk.pose(distance, person, !goingHome, goingHome ? 0.33 * smoothstep(0, 0.45, distance) : 0);
      person.seed = i;
      person.stride = distance * 14;
      if (!goingHome) person.raise = smoothstep(post - 0.8, post - 0.15, t);
    }
  }

  truck(run: Delivery, t: number): void {
    const { drive, furnace, counter, depart, load, leave, dock, tip } = run;
    const returning = t >= leave;
    const d = clamp((t - (returning ? leave : depart)) / run.leg, 0, 1) * drive.length;
    const truck = this.add('truck', 0, 0);
    const along = returning ? drive.length - d : d;
    drive.pose(along, truck, returning);
    // Look ahead into a turn, then back up to the opening.
    drive.pose(along + (returning ? -0.34 : 0.34), this.ahead);
    const end = returning ? furnace : counter;
    if (drive.length - d <= 0.68) truck.heading = end.heading;
    else {
      truck.heading = Math.atan2(this.ahead.y - truck.y, this.ahead.x - truck.x);
      if (drive.length - d < 1.38) {
        const angle = end.heading - truck.heading;
        truck.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - smoothstep(0.68, 1.38, drive.length - d));
      }
    }
    truck.beacon = t > depart && t < dock && Math.sin(t * 9) > 0;
    truck.load = smoothstep(load, leave - 0.55, t) * (1 - smoothstep(tip - 0.5, tip + 1.6, t));
    truck.tilt = TILT_MAX * smoothstep(dock, tip, t) * (1 - smoothstep(tip + 1.8, tip + 3.3, t));
    const heat = this.add('heat', furnace.x - furnace.dx * 0.18, furnace.y - furnace.dy * 0.18, 0.2);
    heat.heading = furnace.heading;
    heat.intensity = smoothstep(tip - 0.7, tip + 0.4, t) * (1 - smoothstep(tip + 2, tip + 4, t));
    const filling = t >= load && t < leave - 0.28;
    const dumping = t >= tip - 0.6 && t < tip + 1.6;
    if (!(filling || dumping)) return;
    const door = filling ? counter : furnace;
    for (let i = 0; i < 10; i++) {
      const u = (i / 10 + t * 1.24) % 1, jitter = 0.17 * Math.sin(17 * i + t * 3);
      const forward = filling ? lerp(-0.12, 0.27, u) : lerp(0.16, -0.22, u);
      const q = this.add('paper', door.x + door.dx * forward + door.dy * jitter,
        door.y + door.dy * forward + door.dx * jitter,
        lerp(filling ? 0.33 : 0.54, filling ? 0.46 : 0.1, u) + Math.sin(Math.PI * u) * (filling ? 0.37 : 0.23));
      q.truck = truck;
      q.heading = door.heading;
      q.angle = i + 3 * u;
    }
  }
}
