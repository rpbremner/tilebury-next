/* Particles: factory smoke, dust, flames and soot. Cosmetic only: the simulation never reads them. */
import { BT, HEIGHT_STEP, LAND_Z } from '../core/config.js';
import { groundZ } from '../core/terrain.js';
import { FACTORY_SMOKE } from './sprites.js';

const PARTICLE_CAP = 800;
const SMOKE_CAP = 450;          // factory smoke stops being added past this many particles, leaving room for fires

// Particles. Those with an anchor building (bx, by, bs) are drawn just in front of it.
export class Particles {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.smokeTimer = 0;
  }

  clear() { this.list.length = 0; }

  add(kind, x, y, z, vx, vy, vz, r, grow, a, life, anchor) {
    if (this.list.length >= (kind === 'smoke' ? SMOKE_CAP : PARTICLE_CAP)) return null;
    const p = {
      kind, x, y, z, vx, vy, vz, r, grow, a, a0: a, life, max: life, floor: z,
      bx: anchor ? anchor.x : 0, by: anchor ? anchor.y : 0, bs: anchor ? anchor.size || 1 : 0,
    };
    this.list.push(p);
    return p;
  }

  // Puffs of dust (or soot) over a building's footprint.
  burst(b, count, kind) {
    const s = b.size || 1, z = LAND_Z + (b.base || 0) * HEIGHT_STEP + 0.05, soot = kind === 'soot';
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2, sp = (0.3 + Math.random() * 0.6) * (soot ? 0.4 : 1);
      this.add(soot ? 'soot' : 'dust', b.x + Math.random() * s, b.y + Math.random() * s, z + (soot ? Math.random() * 0.4 : 0),
        Math.cos(ang) * sp, Math.sin(ang) * sp, soot ? 0.25 + Math.random() * 0.3 : 0.4 + Math.random() * 0.5,
        0.07 + Math.random() * 0.08 * Math.sqrt(s), soot ? 0.22 : 0.25, soot ? 0.6 : 0.7,
        soot ? 1.6 + Math.random() * 1.2 : 0.7 + Math.random() * 0.5, b);
    }
  }

  burstTile(x, y, count) {
    const z = groundZ(this.game.world, x + 0.5, y + 0.5) + 0.05;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2, sp = 0.3 + Math.random() * 0.5;
      this.add('dust', x + Math.random(), y + Math.random(), z, Math.cos(ang) * sp, Math.sin(ang) * sp,
        0.4 + Math.random() * 0.4, 0.06 + Math.random() * 0.06, 0.25, 0.7, 0.6 + Math.random() * 0.4, null);
    }
  }

  // dt drives existing particles in real time; gameDt controls factory smoke.
  update(dt, gameDt) {
    const world = this.game.world;
    this.smokeTimer += gameDt;
    if (this.smokeTimer >= 0.3) {
      this.smokeTimer = 0;
      for (const b of world.buildings.values()) {
        if (b.type !== BT.FACTORY || b.occ <= 0 || b.fire > 0) continue;
        this.add('smoke', b.x + FACTORY_SMOKE[0] + (Math.random() - 0.5) * 0.05, b.y + FACTORY_SMOKE[1],
          LAND_Z + b.base * HEIGHT_STEP + FACTORY_SMOKE[2], 0.05 + Math.random() * 0.05, -0.14 - Math.random() * 0.06,
          0.22 + Math.random() * 0.08, 0.06, 0.09, 0.5, 3.5, b);
      }
    }
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list[i] = list[list.length - 1]; list.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === 'dust') {
        p.vx *= 0.9; p.vy *= 0.9; p.vz -= 1.2 * dt;
        if (p.z < p.floor) { p.z = p.floor; p.vz = 0; }
      } else if (p.kind !== 'smoke') {
        p.vx *= 0.97; p.vy *= 0.97;
      }
      p.r += p.grow * dt;
      p.a = p.a0 * Math.min(1, p.life / p.max * 1.6);
    }
  }
}
