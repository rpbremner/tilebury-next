/* Fires. Now and then a building catches fire; a staffed fire station nearby makes that much
   rarer. A fire grows until engines from the nearest fire stations on the same road network
   arrive and put it out. Left alone it burns the building down to ruins. Flames can spread to
   neighboring buildings and trees, and from tree to tree. The flames and smoke are the view's
   (Particles.fireEffects), drawn from the buildings and trees burning here. */
import { BT, BUILDINGS, isTreeDeco } from './config.js';
import { dispatchLimit } from './catalog.ts';
import { DIRS } from './world.js';

const FIRE_RATE = 1 / 90000;   // chance per second that a building of fire risk 1 catches fire
const FIRE_GROW = 1 / 25;      // intensity (0..1) gained per second while nobody fights the fire
const FIRE_FIGHT = 1 / 7;      // intensity removed per second by each fire engine on site
const FIRE_RUIN = 26;          // intensity-seconds of burning that bring down a 1x1 building
const TREE_BURN = 9;           // seconds a clump of trees burns
export const FIRE_TICK = 0.5;
export const ENGINES_PER_STATION = BUILDINGS[BT.FIRE].vehicles;

// Whether a fire here closes a workplace, or the store on the ground floor.
const changesTrade = b => BUILDINGS[b.type].jobs || b.type === BT.STOREFRONT;

export class Fires {
  constructor(town) {
    this.town = town;
    this.trees = new Map();    // burning tree tile -> seconds left
    this.burning = [];         // buildings on fire, refreshed every tick
    this.reset();
  }

  reset() {
    this.trees.clear();
    this.burning.length = 0;
    this.acc = 0;
    this.time = 0;
    this.lastAlarm = -1e9;
    this.lastNews = -1e9;
  }

  update(gameDt) {
    if (gameDt > 0) {
      this.acc += gameDt;
      while (this.acc >= FIRE_TICK) {
        this.acc -= FIRE_TICK;
        this.tick(FIRE_TICK);
      }
    }
  }

  ruinAt(b) { return FIRE_RUIN * (1 + 0.35 * (b.size - 1)); }

  tick(dt) {
    const town = this.town, world = town.world, sim = town.sim, m = sim.maps;
    this.time += dt;
    if (!town.settings.fires || !m || m.n !== world.n) { this.burning.length = 0; return; }
    const doomed = [];
    for (const b of world.buildings.values()) {
      if (b.fire > 0) {
        const crew = town.cars.enginesFor(b.id, true);
        if (crew > 0) b.fire -= FIRE_FIGHT * crew * dt;
        else b.fire = Math.min(1, b.fire + FIRE_GROW * dt);
        if (b.fire <= 0) { this.putOut(b); continue; }
        b.burn += b.fire * dt;
        if (b.burn >= this.ruinAt(b)) { doomed.push(b); continue; }
        if (b.fire > 0.5) this.spreadFrom(b, dt);
        if (this.time >= (b.nextCall || 0)) this.call(b);
      } else {
        const risk = BUILDINGS[b.type].fireRisk;
        if (!(risk > 0)) continue;
        const cover = Math.min(1, m.fire[sim.centre(b)]);
        if (town.rng.fire() < FIRE_RATE * risk * b.size * (1 - 0.85 * cover) * dt) this.ignite(b);
      }
    }
    const treesChanged = this.tickTrees(dt);
    for (const b of doomed) this.destroy(b);
    this.burning.length = 0;
    for (const b of world.buildings.values()) if (b.fire > 0) this.burning.push(b);
    if (treesChanged) world.version++;
    if (doomed.length || treesChanged) town.afterChange();
  }

  // Burning trees burn out, and can set fire to neighbouring trees and buildings.
  tickTrees(dt) {
    const world = this.town.world, n = world.n, m = this.town.sim.maps;
    if (!this.trees.size) return false;
    let changed = false;
    const lit = [];
    for (const [i, left] of this.trees) {
      if (!isTreeDeco(world.deco[i]) || world.bld[i] || world.road[i]) { this.trees.delete(i); continue; }
      if (left <= dt) {
        this.town.sealTree(i);
        world.deco[i] = 0;
        this.trees.delete(i);
        changed = true;
        continue;
      }
      this.trees.set(i, left - dt);
      const x = i % n, y = (i / n) | 0, damp = 1 - 0.5 * Math.min(1, m.fire[i]);
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const j = ny * n + nx;
        if (world.bld[j]) {
          const nb = world.buildings.get(world.bld[j]);
          if (nb && nb.fire <= 0 && this.town.rng.fire() < 0.006 * BUILDINGS[nb.type].fireRisk * damp * dt) this.ignite(nb);
        } else if (isTreeDeco(world.deco[j]) && !this.trees.has(j) && this.town.rng.fire() < 0.022 * damp * dt) lit.push(j);
      }
    }
    for (const j of lit) this.igniteTree(j);
    return changed;
  }

  igniteTree(i) {
    if (this.trees.size >= 80 || this.trees.has(i)) return;
    this.town.sealTree(i);
    this.trees.set(i, TREE_BURN);
  }

  // A strong fire can jump to buildings and trees on the tiles around it.
  spreadFrom(b, dt) {
    const world = this.town.world, n = world.n, m = this.town.sim.maps, s = b.size;
    for (let side = 0; side < 4; side++) {
      for (let j = 0; j < s; j++) {
        const x = side === 0 ? b.x + j : (side === 1 ? b.x + s : (side === 2 ? b.x + j : b.x - 1));
        const y = side === 0 ? b.y - 1 : (side === 1 ? b.y + j : (side === 2 ? b.y + s : b.y + j));
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const i = y * n + x, damp = 1 - 0.6 * Math.min(1, m.fire[i]);
        const id = world.bld[i];
        if (id) {
          const nb = world.buildings.get(id);
          if (nb && nb.fire <= 0 && this.town.rng.fire() < 0.012 * b.fire * BUILDINGS[nb.type].fireRisk * damp * dt) this.ignite(nb);
        } else if (isTreeDeco(world.deco[i]) && !this.trees.has(i) && this.trees.size < 80 && this.town.rng.fire() < 0.03 * b.fire * damp * dt) {
          this.igniteTree(i);
        }
      }
    }
  }

  ignite(b) {
    const town = this.town;
    if (b.fire > 0 || !(BUILDINGS[b.type].fireRisk > 0) || !town.settings.fires) return;
    town.sealBuilding(b.id);
    b.fire = 0.25;
    b.burn = 0;
    // Losing jobs can change a nearby store's staffing target even between ticks.
    if (changesTrade(b) || town.matches.size) town.sim.refresh();
    this.call(b);
    const text = town.recordNews({ kind: 'fire', buildingType: b.type }, b);
    if (town.clock - this.lastAlarm > 5) {
      this.lastAlarm = town.clock;
      town.emit({ type: 'toast', text, kind: 'bad' });
      town.emit({ type: 'sound', name: 'alarm' });
    }
  }

  // Sends engines from the nearest fire stations with engines to spare: two for big or fierce fires.
  call(b) {
    const town = this.town, world = town.world, cars = town.cars;
    b.nextCall = this.time + 2;
    const wanted = b.size >= 3 || b.fire > 0.75 ? 2 : 1;
    let have = cars.enginesFor(b.id, false);
    if (have >= wanted || !b.roads || !b.roads.length) return;
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    const dist = (st) => Math.abs(st.x + st.size / 2 - cx) + Math.abs(st.y + st.size / 2 - cy);
    const options = town.sim.stations.fire.filter(st => st !== b && st.fire <= 0 && world.buildings.get(st.id) === st &&
      cars.outFrom(st.id) < dispatchLimit(st));
    options.sort((p, q) => dist(p) - dist(q));
    for (const st of options) {
      if (have >= wanted) break;
      if (cars.sendEngine(st, b)) have++;
    }
  }

  putOut(b) {
    const town = this.town;
    b.fire = 0;
    b.burn = 0;
    if (changesTrade(b) || town.matches.size) town.sim.refresh();
    town.cars.recallFor(b.id);
    const text = town.recordNews({ kind: 'extinguished', buildingType: b.type }, b);
    if (town.clock - this.lastNews > 4) {
      this.lastNews = town.clock;
      town.emit({ type: 'toast', text, kind: 'good' });
    }
  }

  destroy(b) {
    const town = this.town, world = town.world;
    town.sealBuilding(b.id);
    town.cars.recallFor(b.id);
    world.removeBuilding(b.id);
    const r = world.addBuilding(BT.RUINS, b.x, b.y, b.type, 0, b.size);
    r.born = town.clock;
    town.emit({ type: 'burst', building: r, count: 10 + b.size * 8, kind: 'soot' });
    town.emit({ type: 'burned', building: b, ruins: r });
    const text = town.recordNews({ kind: 'burned', buildingType: b.type }, r);
    town.emit({ type: 'toast', text, kind: 'bad' });
    town.emit({ type: 'sound', name: 'collapse' });
  }

  extinguishAll() {
    for (const b of this.town.world.buildings.values()) { b.fire = 0; b.burn = 0; }
    this.trees.clear();
    this.burning.length = 0;
    this.town.cars.recallAll('fire');
    // Workplaces that were burning have jobs again, even while the game is paused.
    if (this.town.sim.maps) this.town.sim.refresh();
  }

  // The fires as saved (saves.ts): game seconds toward the next fire tick, and the burning trees as
  // [tile, seconds left], in the order they burn. Burning buildings keep their own fire and damage.
  toSave() {
    return { acc: this.acc, trees: [...this.trees] };
  }

  // Don't wait for another tick: a paused town must show and save only live fires.
  forgetGone() {
    const world = this.town.world;
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const b = this.burning[i];
      if (world.buildings.get(b.id) !== b) this.burning.splice(i, 1);
    }
    for (const i of this.trees.keys()) {
      if (!isTreeDeco(world.deco[i]) || world.bld[i] || world.road[i]) this.trees.delete(i);
    }
  }

  // Carries on with saved fires, after reset() and once the buildings are back. Engines are called
  // again at the next fire tick, and alarms aren't sounded again.
  restore(saved) {
    this.acc = saved.acc;
    for (const [tile, left] of saved.trees) this.trees.set(tile, left);
    for (const b of this.town.world.buildings.values()) if (b.fire > 0) this.burning.push(b);
  }

  // Inspector line for a burning building.
  status(b) {
    if (!(b.fire > 0)) return '';
    const cars = this.town.cars;
    if (cars.enginesFor(b.id, true)) return 'On fire: firefighters are putting it out.';
    if (cars.enginesFor(b.id, false)) return 'On fire: a fire engine is on its way.';
    if (!this.town.sim.stations.fire.length) return 'On fire! Build a fire station to send engines.';
    return 'On fire! No free fire engine can reach it yet.';
  }
}
