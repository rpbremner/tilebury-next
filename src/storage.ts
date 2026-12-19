/* The city's place in the browser's storage, kept so that a city is never lost:
   - One save, under SAVE_KEY.
   - A save this version can't open, because it is damaged or comes from a newer version, or that
     the browser wouldn't let it read, is never overwritten. Saving stays off until the player
     starts a new city, which first sets the save aside under a key of its own (KEPT_KEY, or a
     numbered key after it); a newer save stays where it is, and saving stays off.
   - A save written by another window since this one read or wrote it is never overwritten either:
     this window stops saving.
   - The save from before version 2, under OLD_SAVE_KEY, is moved once to OLD_BACKUP_KEY. It is
     never loaded or overwritten.
   - The original game's keys ('tilebury.save.v1' and 'tilebury.settings.v1') are never read,
     moved or written: every key here starts with 'tilebury-next.'.
   The shell (src/main.js) owns the slot; the tests give it a stand-in for the browser's storage. */
import { SAVE_VERSION, SaveError } from './core/saves.ts';

// Keep the slot across format upgrades. The version inside the save protects it from older builds.
export const SAVE_KEY = 'tilebury-next.save.v2';
export const SETTINGS_KEY = 'tilebury-next.settings.v1';
export const OLD_SAVE_KEY = 'tilebury-next.save.v1';
export const OLD_BACKUP_KEY = 'tilebury-next.save.v1.backup';
export const KEPT_KEY = 'tilebury-next.save.v2.kept';
const KEPT_KEYS = [KEPT_KEY, ...[2, 3, 4, 5, 6, 7, 8, 9].map((k) => `${KEPT_KEY}.${k}`)];

// The parts of the browser's storage the slot uses.
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

// What opening the saved city found.
export type Opened = 'loaded' | 'absent' | 'damaged' | 'newer' | 'unreadable';

// Why saving is off: the save is damaged, from a newer version, couldn't be read, or was written
// by another window.
export type Kept = 'damaged' | 'newer' | 'unreadable' | 'changed';

function isNewer(raw: string): boolean {
  try {
    const v = JSON.parse(raw)?.v;
    return typeof v === 'number' && v > SAVE_VERSION;
  } catch {
    return false;
  }
}

export class SaveSlot {
  private readonly store: KeyValueStore | null;
  kept: Kept | null = null;
  // True when a save that couldn't be opened or read couldn't be set aside either, so that
  // starting a new city won't turn saving back on.
  stuck = false;
  // What went wrong last: the reason a save was refused, or the error from a read or write.
  problem: unknown = null;
  // The save as this slot last read or wrote it, or null for none. A write goes ahead only while
  // the stored save is still this one.
  private last: string | null = null;

  // store is null when the browser gives no storage; then nothing is read or written.
  constructor(store: KeyValueStore | null) {
    this.store = store;
  }

  // Moves the save from before version 2 to its backup key, once. A failed move leaves it in place.
  setAsideOldSave(): void {
    const s = this.store;
    if (!s) return;
    try {
      const old = s.getItem(OLD_SAVE_KEY);
      if (old === null || s.getItem(OLD_BACKUP_KEY) !== null) return;
      s.setItem(OLD_BACKUP_KEY, old);
      s.removeItem(OLD_SAVE_KEY);
    } catch {
      // Storage blocked or full: the old save stays where it is.
    }
  }

  // Opens the saved city, handing the parsed save to load, which throws a SaveError to refuse it.
  // A save that can't be read, isn't JSON or that load refuses is kept as it is, and saving stays off.
  open(load: (data: unknown) => void): Opened {
    if (!this.store) return 'absent';
    let raw: string | null;
    try {
      raw = this.store.getItem(SAVE_KEY);
    } catch (e) {
      this.problem = e;
      return this.kept = 'unreadable';
    }
    this.last = raw;
    if (raw === null) return 'absent';
    try {
      load(JSON.parse(raw));
      return 'loaded';
    } catch (e) {
      this.problem = e;
      return this.kept = e instanceof SaveError && e.kind === 'newer' ? 'newer' : 'damaged';
    }
  }

  // Writes the city, unless saving is off, or another window has saved since this slot read or
  // wrote the save, which turns saving off. True if it was written. A write that fails, as when
  // storage is full, leaves the last save as it was, and the next one tries again.
  write(data: unknown): boolean {
    const s = this.store;
    if (this.kept || !s) return false;
    try {
      if (s.getItem(SAVE_KEY) !== this.last) {
        this.kept = 'changed';
        return false;
      }
      const raw = JSON.stringify(data);
      s.setItem(SAVE_KEY, raw);
      this.last = raw;
      return true;
    } catch (e) {
      this.problem = e;
      return false;
    }
  }

  // The player has chosen to start a new city. A save that was damaged or couldn't be read is set
  // aside, if it can be, so that saving starts again: under the first free kept key, or one that
  // already holds the same save from an earlier try. A save from a newer version, or one another
  // window wrote (including one that replaced the damaged save since this window read it), stays,
  // and so does the block. True when saving is on.
  replace(): boolean {
    const s = this.store;
    if (!s) return false;
    if (this.kept === 'newer' || this.kept === 'changed') return false;
    if (this.kept === null) return true;
    try {
      const raw = s.getItem(SAVE_KEY);
      if (this.kept === 'damaged' && raw !== this.last) {
        this.kept = 'changed';
        return false;
      }
      if (raw !== null) {
        if (isNewer(raw)) {
          this.kept = 'newer';
          return false;
        }
        let key = KEPT_KEYS.find((k) => s.getItem(k) === raw);
        if (!key) {
          key = KEPT_KEYS.find((k) => s.getItem(k) === null);
          if (!key) {
            this.stuck = true;
            return false;
          }
          s.setItem(key, raw);
        }
      }
      this.last = raw;
      this.kept = null;
      this.stuck = false;
      return true;
    } catch (e) {
      this.problem = e;
      this.stuck = true;
      return false;
    }
  }
}
