/* The browser shell: the page and its canvas, the renderer, the interface, sound and music,
   particles, settings, the saved city in the browser's storage, and the frame loop. The town
   itself (src/core/town.ts) runs without a browser: the shell draws it, passes the player's
   actions to it, and turns what it reports into toasts, sounds and particles. */
import { clamp, smoothstep } from './core/util.js';
import { BUILDINGS, GAME_TITLE, OVERLAYS, SPEEDS, TOOL_BY_ID } from './core/config.js';
import { buildingLock } from './core/catalog.ts';
import { headline } from './core/news.ts';
import { Town } from './core/town.ts';
import { Renderer } from './view/render.js';
import { Particles } from './view/particles.js';
import { BuildingAppearance } from './view/appearance.ts';
import { FarmDriver } from './view/farms/farm-driver.ts';
import { StreetDriver } from './view/street/driver.ts';
import { HOUSE_ROLLOUT_3_7, HouseDriver } from './view/houses/house-sprites.ts';
import { MUSIC_TRACKS, Music, Sfx, volumeGain } from './ui/audio.js';
import { Input } from './ui/input.js';
import { hasPlace, reportedSite } from './ui/news-report.ts';
import { UI } from './ui/ui.js';
import { SETTINGS_KEY, SaveSlot } from './storage.ts';

// The browser's storage, or null where the page may not use it.
function browserStorage() {
  try {
    return window.localStorage;
  } catch (e) {
    return null;
  }
}

function loadSettings() {
  const defaults = { sound: true, sfxLevel: 75, music: true, musicLevel: 50, musicTrack: 0, grid: false, dayNight: true, minimap: true, fires: true, oddEvents: true };
  try {
    const settings = Object.assign(defaults, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
    settings.oddEvents = settings.oddEvents !== false;
    return settings;
  } catch (e) {
    return defaults;
  }
}

class Game {
  constructor() {
    this.settings = loadSettings();
    this.canvas = document.getElementById('view');
    // The town reads its settings from this same object.
    this.town = new Town({ settings: this.settings });
    this.town.on((e) => this.onTownEvent(e));
    this.tool = 'inspect';
    this.groupTool = {};
    this.overlay = 'none';
    this.drag = null;
    this.hoverWorld = null;
    this.hoverScreen = null;
    this.speedIndex = 1;
    this.selectedId = 0;
    this.modalOpen = false;
    this.unsaved = false;
    this.saveTimer = 0;
    this.uiTimer = 0;

    this.particles = new Particles(this);
    this.farms = new FarmDriver(this);
    this.houses = new HouseDriver(this, HOUSE_ROLLOUT_3_7);
    this.appearance = new BuildingAppearance(this);
    this.street = new StreetDriver(this);
    this.sfx = new Sfx();
    this.sfx.enabled = this.settings.sound;
    this.sfx.volume = volumeGain(this.settings.sfxLevel);
    this.music = new Music(this);
    this.renderer = new Renderer(this.canvas, this);

    // The saved city (src/storage.ts). A save that can't be opened is kept, and this town isn't
    // saved over it until the player chooses to start a new city.
    this.slot = new SaveSlot(browserStorage());
    this.slot.setAsideOldSave();
    this.unsavedWarning = null;   // the reason last shown for not saving, until a save goes through
    const opened = this.loadGame();
    if (opened !== 'loaded') this.newCity({ name: GAME_TITLE, size: 'medium', style: 'river', relief: 'rolling', mode: 'sandbox', seed: Math.floor(Math.random() * 1e6) }, false);
    this.ui = new UI(this);
    this.input = new Input(this, this.canvas);
    this.ui.onToolChanged();
    this.ui.onSpeedChanged();
    this.ui.update();
    if (opened === 'absent') this.ui.openModal('welcome');
    else if (opened !== 'loaded') {
      // The dialog explains, so saves that fail for the same reason don't say it again.
      this.unsavedWarning = this.savingProblem();
      this.ui.openModal('kept');
    } else if (this.openedVersion < 8) this.ui.openModal('returning');

    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.saveGame(); });
    window.addEventListener('pagehide', () => this.saveGame());

    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---- The town --------------------------------------------------------------

  // The town's state, for the renderer, the interface, and the tests and benchmarks (which reach
  // the game only through window.tilebury).
  get world() { return this.town.world; }
  get sim() { return this.town.sim; }
  get cars() { return this.town.cars; }
  get fires() { return this.town.fires; }
  get cityName() { return this.town.name; }
  get mode() { return this.town.mode; }
  get allUnlocked() { return this.town.allUnlocked; }
  get funds() { return this.town.funds; }
  get month() { return this.town.month; }
  get year() { return this.town.year; }
  get timeOfDay() { return this.town.timeOfDay; }
  set timeOfDay(t) { this.town.timeOfDay = t; }
  get milestone() { return this.town.milestone; }
  get clock() { return this.town.clock; }
  get undoStack() { return this.town.undoStack; }
  get redoStack() { return this.town.redoStack; }
  get variantSalt() { return this.town.variantSalt; }

  plan(d, hover) { return this.town.plan(d, hover); }
  afterChange() { this.town.afterChange(); }
  undo() { return this.town.undo(); }
  redo() { return this.town.redo(); }

  // What the town reports, shown and played at once.
  onTownEvent(e) {
    // Some reports are immediately echoed as plain toasts. The dock now
    // announces them; keep the alarm sounds and all other tool/game alerts.
    const report = this.lastReport;
    this.lastReport = e.type === 'news' ? e.item : null;
    switch (e.type) {
      case 'toast': if (this.ui && (!report || e.text !== headline(report, this.cityName))) this.ui.toast(e.text, e.kind); break;
      case 'sound': this.sfx.play(e.name); break;
      case 'burst': this.particles.burst(e.building, e.count, e.kind); break;
      case 'burstTile': this.particles.burstTile(e.x, e.y, e.count); break;
      case 'burned': if (this.selectedId === e.building.id) this.select(e.ruins.id); break;
      case 'undo': case 'redo': this.drag = null; break;
      case 'month':
        if (this.mode === 'budget' && e.net) this.refreshCursor();
        this.ui?.updateProgress();
        break;
      case 'milestone': this.ui?.updateProgress(); break;
      case 'studio': {
        // The claim and its song must travel together, even if an earlier city save is reopened.
        const claimed = Array.isArray(this.settings.studioAwards) ? this.settings.studioAwards : [];
        if (claimed.includes(e.awardKey)) break;
        const next = MUSIC_TRACKS.find((_, i) => this.music.lock(i));
        if (next) {
          this.settings.studioAwards = [...claimed, e.awardKey];
          this.music.unlock(next.id);
          this.ui?.noteStudioRelease(e.siteId, next);
        }
        break;
      }
      case 'news':
        this.markUnsaved();
        this.ui?.news.update();
        if (e.item.kind === 'trade') this.ui?.queueTrade(e);
        break;
      case 'changed':
        this.markUnsaved();
        if (this.selectedId && !this.world.buildings.has(this.selectedId)) this.select(0);
        this.refreshCursor();
        if (this.ui) this.ui.update();
        break;
    }
  }

  // ---- City lifecycle ---------------------------------------------------

  markUnsaved() {
    this.unsaved = true;
    this.saveTimer = Math.min(this.saveTimer, 3);
  }

  // Replaces the city with a new one. chosen is false for the city the game starts with when it
  // has no save to open; a city the player chooses first sets aside a save that couldn't be opened,
  // so that saving can start again (src/storage.ts), or says why it can't.
  newCity(opts, chosen = true) {
    if (chosen && !this.slot.replace()) this.unsavedWarning = null;
    this.town.newCity(opts);
    this.particles.clear();
    this.selectedId = 0;
    this.drag = null;
    this.planCache = null;
    const r = this.renderer, n = this.world.n;
    r.resize();
    r.rot = 0;
    r.setZoomNow(clamp(r.fitZoom() * 1.7, 22, 56));
    r.centerOn(n / 2, n / 2);
    if (this.ui) {
      this.ui.clearFarmNotices();
      this.ui.closeFlyout();
      this.ui.showInspector(null);
      this.ui.onViewRotated();
      this.ui.update();
    }
    this.saveGame();
  }

  // Saves the city, unless saving is off (src/storage.ts). True if it was saved. When it can't
  // save, it says why, once until a save goes through; with quiet, the caller says so.
  saveGame(quiet = false) {
    if (!this.world) return false;
    const r = this.renderer, { world, ...saved } = this.town.toSave();
    // The camera is saved too, ahead of the map.
    const ok = this.slot.write({ ...saved, camera: { u: r.camU, v: r.camV, zoom: r.targetZoom, rot: r.rot }, world });
    if (ok) {
      this.unsaved = false;
      this.unsavedWarning = null;
    } else {
      // Not saved yet, so the timer tries again, even while paused.
      this.unsaved = true;
      if (quiet) return ok;
      const why = this.savingProblem();
      if (!this.slot.kept) console.warn(why, this.slot.problem);
      if (this.ui && why !== this.unsavedWarning) {
        this.unsavedWarning = why;
        this.ui.toast(why, 'bad');
      }
    }
    return ok;
  }

  // The menu's Save now: saves, then says that it did, or why it couldn't.
  saveNow() {
    if (this.saveGame(true)) this.ui.toast('City saved');
    else this.ui.toast(this.savingProblem(), 'bad');
  }

  // Why the city isn't being saved, for the player.
  savingProblem() {
    switch (this.slot.kept) {
      case 'newer': return 'Not saving: a newer version of Tilebury saved your city. Open the newest version to play it.';
      case 'changed': return 'Not saving: this city was saved in another window. Reload the page to carry on from there.';
      case 'damaged': case 'unreadable': return this.slot.stuck
        ? 'Not saving: your old save couldn\u2019t be set aside, so it\u2019s kept as it was, and this city won\u2019t be saved.'
        : 'Not saving, so that your saved city is kept as it was. Start a new city to save again.';
      default: return 'Couldn\u2019t save: the browser\u2019s storage is full or blocked. The game will keep trying.';
    }
  }

  // Opens the saved city: 'loaded', 'absent', or 'damaged', 'newer' or 'unreadable' for a save
  // that is kept, unopened, while saving stays off.
  loadGame() {
    let camera = null;
    const opened = this.slot.open((d) => {
      this.town.fromSave(d);
      // A saved visit discarded by the switch must stay gone, even on pause.
      if (d.squirrels && !this.town.squirrels) this.markUnsaved();
      camera = d.camera;
      this.openedVersion = d.v;
    });
    if (opened !== 'loaded') {
      if (opened !== 'absent') console.warn('The saved city could not be opened. It is kept as it was, and this city is not saved.', this.slot.problem);
      return opened;
    }
    this.particles.clear();
    this.drag = null;
    this.planCache = null;
    this.select(0);
    const r = this.renderer;
    r.resize();
    if (camera) {
      r.rot = (camera.rot | 0) & 3;
      r.setZoomNow(camera.zoom || 40);
      r.camU = +camera.u || 0;
      r.camV = +camera.v || 0;
      r.clampCamera();
    } else {
      r.setZoomNow(40);
      r.centerOn(this.world.n / 2, this.world.n / 2);
    }
    this.ui?.clearFarmNotices();
    this.ui?.closeFlyout();
    this.ui?.update();
    return opened;
  }

  screenshot() {
    const r = this.renderer;
    r.hideOverlays = true;
    r.render(0);
    r.hideOverlays = false;
    this.canvas.toBlob((blob) => {
      if (!blob) { this.ui.toast('Screenshot failed', 'bad'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${this.cityName.replace(/[^\w-]+/g, '_') || 'city'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      this.ui.toast('Screenshot saved');
    }, 'image/png');
  }

  // ---- Settings, speed, time, view --------------------------------------------

  setSetting(key, value) {
    if (key === 'oddEvents') this.town.setOddEvents(value);
    else this.settings[key] = value;
    this.saveSettings();
    if (key === 'sound') this.sfx.enabled = value;
    if (key === 'music') this.music.setEnabled(value);
    if (key === 'fires' && !value) this.fires.extinguishAll();
    this.ui.applySettings();
    this.ui.update();
  }

  saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { /* storage unavailable */ }
  }

  toggleSetting(key) { this.setSetting(key, !this.settings[key]); }

  toggleMusic() {
    this.toggleSetting('music');
    this.ui.toast(this.settings.music ? `Music on: ${this.music.name}` : 'Music off');
  }

  // key: 'sfxLevel' or 'musicLevel'; percent: 0 to 100 (see volumeGain).
  setVolume(key, percent, save) {
    const p = clamp(Math.round(+percent) || 0, 0, 100);
    this.settings[key] = p;
    if (key === 'sfxLevel') this.sfx.setVolume(volumeGain(p));
    else this.music.setVolume(volumeGain(p));
    if (save) this.saveSettings();
  }

  setSpeed(i) {
    this.speedIndex = clamp(i, 0, SPEEDS.length - 1);
    if (this.speedIndex > 0) this.lastSpeed = this.speedIndex;
    this.ui.onSpeedChanged();
  }

  togglePause() { this.setSpeed(this.speedIndex === 0 ? (this.lastSpeed || 1) : 0); }

  rotate(step) {
    this.renderer.rotate(step);
    this.ui.onViewRotated();
    this.refreshCursor();
  }

  setOverlay(id) {
    this.overlay = id;
    this.ui.onOverlayChanged();
  }

  cycleOverlay() {
    const ids = OVERLAYS.map(o => o.id);
    this.setOverlay(ids[(ids.indexOf(this.overlay) + 1) % ids.length]);
  }

  nightFactor() {
    if (!this.settings.dayNight) return 0;
    const t = this.timeOfDay;
    return Math.max(1 - smoothstep(0.2, 0.3, t), smoothstep(0.72, 0.82, t));
  }

  // ---- Tools ---------------------------------------------------------------

  setTool(id) {
    if (!Object.hasOwn(TOOL_BY_ID, id)) return;
    const t = TOOL_BY_ID[id];
    const lock = buildingLock(t.building, this.town);
    if (lock) { this.ui.toast(lock, 'warn'); return; }
    this.drag = null;
    this.tool = id;
    if (t.group !== 'tools') this.groupTool[t.group] = id;
    if (id !== 'inspect') this.select(0);
    this.ui.onToolChanged();
    this.refreshCursor();
  }

  escape() {
    if (this.ui.closePopups(false)) return;
    if (this.drag) { this.cancelDrag(); return; }
    if (this.ui.news.escape()) return;
    if (this.selectedId) { this.select(0); return; }
    this.setTool('inspect');
  }

  // Top-left tile of the footprint centered under the pointer.
  anchor(t, w) {
    const off = ((t.building ? BUILDINGS[t.building].size : 1) - 1) / 2;
    return { x: Math.floor(w.x - off), y: Math.floor(w.y - off) };
  }

  setHover(w, screen) {
    this.hoverWorld = w;
    this.hoverScreen = screen;
    this.refreshCursor();
  }

  beginDrag(w) {
    const t = TOOL_BY_ID[this.tool];
    if (t.mode === 'pan') return;
    const a = this.anchor(t, w);
    this.drag = { tool: t.id, sx: a.x, sy: a.y, ex: a.x, ey: a.y };
    this.refreshCursor();
  }

  updateDrag(w) {
    if (!this.drag) return;
    const a = this.anchor(TOOL_BY_ID[this.drag.tool], w);
    if (a.x !== this.drag.ex || a.y !== this.drag.ey) {
      this.drag.ex = a.x;
      this.drag.ey = a.y;
      this.refreshCursor();
    }
  }

  endDrag() {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    if (!this.town.commit(d)) this.refreshCursor();
  }

  cancelDrag() {
    if (!this.drag) return;
    this.drag = null;
    this.refreshCursor();
  }

  refreshCursor() {
    if (!this.ui) return;
    this.planCache = null;
    this.ui.updateCursor(this.currentPlan(), this.hoverScreen);
  }

  // Plan for the drag in progress, or for a single click at the hovered tile.
  currentPlan() {
    if (this.planCache && this.planCache.version === this.world.version) return this.planCache.plan;
    let plan = null;
    const t = TOOL_BY_ID[this.tool];
    if (this.drag) plan = this.plan(this.drag);
    else if (this.hoverWorld && t.mode !== 'pan') {
      const a = this.anchor(t, this.hoverWorld);
      plan = this.plan({ tool: t.id, sx: a.x, sy: a.y, ex: a.x, ey: a.y }, true);
    }
    this.planCache = { version: this.world.version, plan };
    return plan;
  }

  getPreview() {
    const plan = this.currentPlan();
    if (!plan) return null;
    if (plan.kind === 'rect' && !this.drag && !TOOL_BY_ID[this.tool].building) {
      return { kind: 'hover', x: plan.x0, y: plan.y0, size: 1, ok: true };
    }
    return plan;
  }

  // ---- Selection -----------------------------------------------------------

  jumpToNews(spot) {
    // City Statistics shares the site check, but isn't a report in the log.
    if (this.modalOpen || !hasPlace(this.world, spot)) return;
    if ('id' in spot && !this.town.news.items.includes(spot)) return;
    const b = reportedSite(this.world, spot);
    this.input.keys.clear();
    this.setHover(null, null);
    this.setTool('inspect');
    this.select(b ? b.id : 0);
    const x = b ? b.x + b.size / 2 : spot.x + 0.5, y = b ? b.y + b.size / 2 : spot.y + 0.5;
    if ('id' in spot) return this.ui.news.camera.visit(x, y);
    this.ui.news.leave();
    const r = this.renderer;
    r.zoomFocus = null;
    r.centerOn(x, y);
    r.clampCamera();
  }

  clickAt(screen, w) {
    let b = this.renderer.pickBuilding(screen.x, screen.y);
    if (!b) b = this.world.buildingAt(Math.floor(w.x), Math.floor(w.y));
    this.select(b ? b.id : 0);
    if (b) this.sfx.play('click');
  }

  select(id) {
    this.selectedId = id;
    if (this.ui) this.ui.showInspector(id ? this.world.buildings.get(id) : null);
  }

  selectedBuilding() {
    return this.selectedId ? this.world.buildings.get(this.selectedId) || null : null;
  }

  demolishSelected() {
    const b = this.selectedBuilding();
    if (b) this.town.demolish(b.id);
  }

  // ---- Loop ----------------------------------------------------------------

  update(dt) {
    this.input.update(dt);
    this.ui.news.camera.advance(dt);
    this.music.update(dt);
    const speed = this.modalOpen ? 0 : SPEEDS[this.speedIndex];
    this.town.update(dt, speed);
    this.appearance.update(dt * speed);
    this.particles.fireEffects(dt);
    this.particles.update(dt, dt * speed);
    this.uiTimer -= dt;
    if (this.uiTimer <= 0) {
      this.uiTimer = 0.25;
      this.ui.update();
      this.ui.revealTrade();
    }
    this.saveTimer -= dt;
    if (this.saveTimer <= 0) {
      this.saveTimer = 20;
      if (this.unsaved || speed > 0) this.saveGame();
    }
  }

  frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    try {
      this.update(dt);
      this.renderer.render(dt);
    } catch (e) {
      console.error(e);
    }
    requestAnimationFrame((t) => this.frame(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.tilebury = new Game();
});
