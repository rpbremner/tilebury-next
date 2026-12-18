// The city's place in the browser's storage (src/storage.ts), with a stand-in for the browser's
// storage: a save that can't be opened or read is never overwritten, nor is one another window
// wrote; setting a save aside for a new city can be retried; the save from before version 2 is
// set aside once and never loaded; a failed write leaves the last save as it was; and the original
// game's keys are never touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEPT_KEY, OLD_BACKUP_KEY, OLD_SAVE_KEY, SAVE_KEY, SaveSlot } from '../../src/storage.ts';
import { Town } from '../../src/core/town.ts';
import { SAVE_VERSION } from '../../src/core/saves.ts';
import { budgetTown } from './lib/towns.ts';

// A stand-in for the browser's storage that records the keys it was asked about, and whose reads
// or writes can fail.
class Store {
  readonly items = new Map<string, string>();
  readonly touched = new Set<string>();
  full = false;
  blocked = false;
  constructor(items: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(items)) this.items.set(k, v);
  }
  getItem(key: string): string | null {
    this.touched.add(key);
    if (this.blocked) throw new Error('SecurityError');
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.touched.add(key);
    if (this.full) throw new Error('QuotaExceededError');
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.touched.add(key);
    this.items.delete(key);
  }
  snapshot(): Record<string, string> {
    return Object.fromEntries(this.items);
  }
}

const ORIGINAL = { 'tilebury.save.v1': 'the original game\'s city', 'tilebury.settings.v1': '{"sound":true}' };
const load = (town: Town) => (data: unknown) => town.fromSave(data);
const saved = () => JSON.stringify(budgetTown().town.toSave());

test('the save from before version 2 is set aside once and never loaded, and the original game\'s keys are left alone', () => {
  const store = new Store({ ...ORIGINAL, [OLD_SAVE_KEY]: 'the old city' }), slot = new SaveSlot(store);
  slot.setAsideOldSave();
  assert.deepEqual(store.snapshot(), { ...ORIGINAL, [OLD_BACKUP_KEY]: 'the old city' });
  // An old copy of the game saves again: the backup is never overwritten, nor is the new save.
  store.items.set(OLD_SAVE_KEY, 'saved again by an old copy');
  slot.setAsideOldSave();
  assert.equal(store.items.get(OLD_BACKUP_KEY), 'the old city');
  assert.equal(slot.open(() => assert.fail('loaded')), 'absent');
  assert.ok(slot.write({ v: 2 }));
  assert.ok([...store.touched].every((key) => key.startsWith('tilebury-next.')), [...store.touched].join(', '));
  assert.equal(store.items.get('tilebury.save.v1'), ORIGINAL['tilebury.save.v1']);
});

test('a damaged save is kept until the player starts a new city, which sets it aside', () => {
  for (const damaged of ['{"v":2,"name":', JSON.stringify({ ...JSON.parse(saved()), funds: 'lots' })]) {
    const store = new Store({ [SAVE_KEY]: damaged }), slot = new SaveSlot(store), town = new Town();
    assert.equal(slot.open(load(town)), 'damaged');
    // The startup city, autosaves and saving on leaving the page all leave it alone.
    assert.equal(slot.write({ v: 2 }), false);
    assert.equal(store.items.get(SAVE_KEY), damaged);
    // Starting a new city sets it aside, and saving starts again.
    assert.ok(slot.replace());
    assert.ok(slot.write({ v: 2, name: 'New' }));
    assert.deepEqual(store.snapshot(), { [KEPT_KEY]: damaged, [SAVE_KEY]: '{"v":2,"name":"New"}' });
  }
});

test('setting a damaged save aside can be retried after the new city fails to save', () => {
  const store = new Store({ [SAVE_KEY]: 'not JSON' }), first = new SaveSlot(store);
  assert.equal(first.open(load(new Town())), 'damaged');
  assert.ok(first.replace());
  store.full = true;
  assert.equal(first.write({ v: 2 }), false);
  assert.deepEqual(store.snapshot(), { [SAVE_KEY]: 'not JSON', [KEPT_KEY]: 'not JSON' });
  // The page is opened again, with room in storage now.
  store.full = false;
  const again = new SaveSlot(store);
  assert.equal(again.open(load(new Town())), 'damaged');
  assert.ok(again.replace());
  assert.ok(again.write({ v: 2 }));
  assert.deepEqual(store.snapshot(), { [SAVE_KEY]: '{"v":2}', [KEPT_KEY]: 'not JSON' });
});

test('with a damaged save already set aside, another goes under the next kept key', () => {
  const store = new Store({ [KEPT_KEY]: 'the first damaged save', [SAVE_KEY]: 'not JSON' }), slot = new SaveSlot(store);
  assert.equal(slot.open(load(new Town())), 'damaged');
  assert.ok(slot.replace() && slot.write({ v: 2 }));
  assert.deepEqual(store.snapshot(), { [KEPT_KEY]: 'the first damaged save', [`${KEPT_KEY}.2`]: 'not JSON', [SAVE_KEY]: '{"v":2}' });
});

test('with every kept key taken, a damaged save stays where it is and saving stays off', () => {
  const kept = Object.fromEntries([KEPT_KEY, ...[2, 3, 4, 5, 6, 7, 8, 9].map((k) => `${KEPT_KEY}.${k}`)].map((k) => [k, `kept under ${k}`]));
  const store = new Store({ ...kept, [SAVE_KEY]: 'not JSON' }), slot = new SaveSlot(store);
  assert.equal(slot.open(load(new Town())), 'damaged');
  assert.equal(slot.replace(), false);
  assert.ok(slot.stuck);
  assert.equal(slot.write({ v: 2 }), false);
  assert.deepEqual(store.snapshot(), { ...kept, [SAVE_KEY]: 'not JSON' });
});

test('two windows with the same damaged save: the second\'s new city leaves the first\'s alone', () => {
  const store = new Store({ [SAVE_KEY]: 'not JSON' }), first = new SaveSlot(store), second = new SaveSlot(store);
  assert.equal(first.open(load(new Town())), 'damaged');
  assert.equal(second.open(load(new Town())), 'damaged');
  assert.ok(first.replace() && first.write({ v: 2, name: 'First' }));
  assert.equal(second.replace(), false);
  assert.equal(second.kept, 'changed');
  assert.equal(second.write({ v: 2, name: 'Second' }), false);
  assert.deepEqual(store.snapshot(), { [KEPT_KEY]: 'not JSON', [SAVE_KEY]: '{"v":2,"name":"First"}' });
});

test('a save from a newer version is never overwritten, even for a new city', () => {
  const newer = JSON.stringify({ ...JSON.parse(saved()), v: SAVE_VERSION + 1 });
  const store = new Store({ [SAVE_KEY]: newer }), slot = new SaveSlot(store);
  assert.equal(slot.open(load(new Town())), 'newer');
  assert.equal(slot.replace(), false);
  assert.equal(slot.write({ v: 2 }), false);
  assert.deepEqual(store.snapshot(), { [SAVE_KEY]: newer });
});

test('a save that can\'t be read is kept, then set aside for a new city once storage can be read', () => {
  const good = saved(), store = new Store({ [SAVE_KEY]: good }), slot = new SaveSlot(store);
  store.blocked = true;
  assert.equal(slot.open(() => assert.fail('loaded')), 'unreadable');
  store.blocked = false;
  assert.equal(slot.write({ v: 2 }), false);
  assert.equal(store.items.get(SAVE_KEY), good);
  assert.ok(slot.replace() && slot.write({ v: 2 }));
  assert.deepEqual(store.snapshot(), { [KEPT_KEY]: good, [SAVE_KEY]: '{"v":2}' });
});

test('a save written by another window since this one opened is never overwritten', () => {
  for (const other of [saved(), JSON.stringify({ ...JSON.parse(saved()), v: SAVE_VERSION + 1 })]) {
    const store = new Store({ [SAVE_KEY]: saved() }), slot = new SaveSlot(store);
    assert.equal(slot.open(load(new Town())), 'loaded');
    assert.ok(slot.write({ v: 2, name: 'Mine' }));
    store.items.set(SAVE_KEY, other);
    assert.equal(slot.write({ v: 2, name: 'Mine again' }), false);
    assert.equal(slot.kept, 'changed');
    assert.equal(slot.replace(), false);
    assert.deepEqual(store.snapshot(), { [SAVE_KEY]: other });
  }
});

test('a good save loads, and a write that fails leaves it as it was', () => {
  const good = saved(), store = new Store({ [SAVE_KEY]: good }), slot = new SaveSlot(store), town = new Town();
  assert.equal(slot.open(load(town)), 'loaded');
  assert.equal(JSON.stringify(town.toSave()), good);
  store.full = true;
  assert.equal(slot.write(town.toSave()), false);
  assert.equal(store.items.get(SAVE_KEY), good);
  store.full = false;
  assert.ok(slot.replace() && slot.write(town.toSave()));
});

test('without storage, nothing is read or written', () => {
  const slot = new SaveSlot(null);
  slot.setAsideOldSave();
  assert.equal(slot.open(() => assert.fail('loaded')), 'absent');
  assert.equal(slot.write({ v: 2 }), false);
  assert.equal(slot.replace(), false);
});
