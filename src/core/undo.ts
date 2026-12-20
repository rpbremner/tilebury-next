/* One player edit. Only the differences survive the action; neither direction runs a tool
   again. In particular a road may grade land outside the drag, and trees have random looks. */
import { TERRAIN } from './config.js';
import type { SavedBuilding } from './saves.ts';
import { tileMax, tileMin } from './terrain.js';
import type { Building } from './town.ts';
import { savedBuilding, type World } from './world.js';

type Change<T> = [index: number, before: T, after: T];
type Tile = { terrain: number; deco: number; road: number; id: number };
type Grid = Pick<World, 'terrain' | 'deco' | 'road' | 'bld'>;

// The saved fields plus the footprint, grow-in origin and simulation order for this session.
type Row = SavedBuilding & { size: number; born: number; position: number };

export interface Edit {
  paid: number;
  tiles: Change<Tile>[];
  corners: Change<number>[];
  added: Row[];
  removed: Row[];
}

function tile(g: Grid, i: number): Tile {
  return { terrain: g.terrain[i], deco: g.deco[i], road: g.road[i], id: g.bld[i] };
}

function capture(w: World, wanted: (id: number) => boolean): Row[] {
  const rows: Row[] = [];
  let position = 0;
  for (const b of w.buildings.values()) {
    if (wanted(b.id)) rows.push({ ...savedBuilding(b), size: b.size, born: b.born, position });
    position++;
  }
  return rows;
}

export function recordEdit(w: World, paid: number, removeIds: Set<number> | undefined, act: () => void): Edit {
  const before = { terrain: w.terrain.slice(), deco: w.deco.slice(), road: w.road.slice(), bld: w.bld.slice() };
  const heights = w.h.slice(), first = w.nextId;
  const removed = removeIds?.size ? capture(w, id => removeIds.has(id)) : [];
  act();
  const added = w.nextId > first ? capture(w, id => id >= first) : [];
  const tiles: Change<Tile>[] = [], corners: Change<number>[] = [];
  for (let i = 0; i < w.terrain.length; i++) {
    // Include the whole footprint, even on grass where there was no decoration to clear.
    if (before.bld[i] !== w.bld[i] || before.terrain[i] !== w.terrain[i] ||
        before.deco[i] !== w.deco[i] || before.road[i] !== w.road[i]) {
      tiles.push([i, tile(before, i), tile(w, i)]);
    }
  }
  for (let i = 0; i < w.h.length; i++) if (heights[i] !== w.h[i]) corners.push([i, heights[i], w.h[i]]);
  return { paid, tiles, corners, added, removed };
}

// Check both the recorded side and the proposed grade before touching the live map. A changed
// corner can be shared with tiles outside the edit, including a road or building that pins it.
function checkGround(w: World, trees: ReadonlyMap<number, number>, edit: Edit, from: 1 | 2, to: 1 | 2): string | null {
  const n = w.n, ground = { n, h: edit.corners.length ? w.h.slice() : w.h };
  const changed = new Set<number>();
  for (const c of edit.corners) {
    if (w.h[c[0]] !== c[from]) return 'the ground has changed';
    ground.h[c[0]] = c[to];
  }
  for (const c of edit.tiles) {
    const i = c[0], expected = c[from], next = c[to];
    if (w.bld[i] !== expected.id) return 'a building has changed';
    if (w.terrain[i] !== expected.terrain || w.deco[i] !== expected.deco || w.road[i] !== expected.road) return 'the site has changed';
    if (trees.has(i) && next.deco !== expected.deco) return 'a tree caught fire';
    if (next.terrain === TERRAIN.WATER && tileMax(ground, i % n, Math.floor(i / n))) return 'the ground has changed';
    if (edit.corners.length) changed.add(i);
  }
  for (const [k] of edit.corners) {
    const cx = k % (n + 1), cy = Math.floor(k / (n + 1));
    for (let y = Math.max(0, cy - 1); y <= Math.min(n - 1, cy); y++) {
      for (let x = Math.max(0, cx - 1); x <= Math.min(n - 1, cx); x++) {
        const i = y * n + x;
        if (w.bld[i] || (!changed.has(i) && (w.road[i] || w.terrain[i] === TERRAIN.WATER)) ||
            tileMax(ground, x, y) - tileMin(ground, x, y) > 1) return 'the ground has changed';
      }
    }
  }
  return null;
}

// Map iteration assigns seeded draws to buildings. Put the returning rows back in their slots
// without replacing any surviving building or changing the order of the survivors.
function restoreRows(w: World, rows: Row[]): void {
  if (!rows.length) return;
  const start = rows[0].position;
  const tail: Building[] = start < w.buildings.size ? [...w.buildings.values()].slice(start) : [];
  for (const b of tail) w.buildings.delete(b.id);
  let i = 0;
  const fillTo = (position: number) => {
    while (i < tail.length && w.buildings.size < position) {
      const b = tail[i++];
      w.buildings.set(b.id, b);
    }
  };
  for (const r of rows) {
    fillTo(r.position);
    w.restoreBuilding(r, r.size).born = r.born;
  }
  fillTo(Infinity);
}

// Returns a reason on a stale edit, with neither the map nor the inverse changed.
export function applyEdit(w: World, trees: ReadonlyMap<number, number>, edit: Edit, undo: boolean): string | null {
  const from = undo ? 2 : 1, to = undo ? 1 : 2;
  const leaving = undo ? edit.added : edit.removed, returning = undo ? edit.removed : edit.added;
  for (const r of leaving) {
    const b = w.buildings.get(r.id);
    if (!b || b.id !== r.id || b.type !== r.type || b.variant !== r.variant ||
        b.x !== r.x || b.y !== r.y || b.size !== r.size) return 'a building has changed';
    if (b.fire > 0) return 'a building caught fire';
    if (b.house?.level !== r.house?.level) return 'a House changed level';
    if (b.farm?.receipts.length !== r.farm?.receipts.length) return 'a farm has traded';
  }
  for (const r of returning) {
    if (w.buildings.has(r.id) || w.canPlace(r.type, r.x, r.y, r.size)) return 'the building no longer fits here';
  }
  const conflict = checkGround(w, trees, edit, from, to);
  if (conflict) return conflict;

  // Occupancy, happiness, crime and qualifying months can change between Undo and Redo.
  for (const r of leaving) Object.assign(r, savedBuilding(w.removeBuilding(r.id)));
  let terrainChanged = false;
  for (const c of edit.tiles) {
    const i = c[0], next = c[to];
    if (w.terrain[i] !== next.terrain) terrainChanged = true;
    w.terrain[i] = next.terrain;
    w.deco[i] = next.deco;
    w.road[i] = next.road;
  }
  for (const c of edit.corners) w.h[c[0]] = c[to];
  restoreRows(w, returning);
  if (terrainChanged) w.computeWaterDist();
  w.version++;
  return null;
}
