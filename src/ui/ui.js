/* DOM interface: HUD, toolbar with category flyouts, data views and their legend, menu,
   inspector, minimap, dialogs and toasts. */
import { clamp, fmtInt, fmtMoney, hexRgb, rotX, rotY, unrotRectX, unrotRectY, unrotX, unrotY } from '../core/util.js';
import { BRIDGE_COST, BT, BUILDINGS, GAME_TITLE, LANDSCAPES, MAP_SIZES, MONTH_NAMES, OVERLAYS, RELIEF, ROAD_COST, START_FUNDS, TERRAIN, TOOLS, TOOL_BY_ID, TOOL_GROUPS, isRockDeco, isTreeDeco } from '../core/config.js';
import { buildingLock, dispatchLimit, FARM_NAMES, FARM_SIZES, isPlot, nextArtwork, titleRequirement } from '../core/catalog.ts';
import { BEE_HARVEST, farmCapacity, farmFood, networkOf, residentCapacity } from '../core/economy.ts';
import { POINTS } from '../core/effects.ts';
import { farmProgress } from '../core/farms.ts';
import { observeCity } from '../core/city-history.ts';
import { HIGH_CRIME } from '../core/residents.ts';
import { houseProgress } from '../core/houses.ts';
import { tradeItem } from '../core/trade-items.ts';
import { buildingIcon } from '../view/sprites.js';
import { districtIcon, STAGE } from '../view/districts/index.ts';
import { farmTypeIcon } from '../view/farms/farm-driver.ts';
import { farmIcon } from '../view/farms/farm-sprites.ts';
import { itemArtFor, itemIcon } from '../view/farms/items.ts';
import { barn, dateOf, tradeNotice } from './farm-reports.ts';
import { GRASS_COLORS, OVERLAY_PALETTES, SAND_COLORS, WATER_COLORS } from '../view/render.js';
import { activeNetworks, buildingCard, demandInfo, landscapeHint, menuChoice, upkeepSuffix } from './build-info.ts';
import { placementReading } from './placement-effects.ts';
import { inspectorOperation, siteTaxes } from './operation-info.ts';
import { OPERATION_TEXT } from './operations-copy.ts';
import { civicEffects, happinessChips, jobShortfall, localNote, networkText, taxText, visitChange } from './inspector.ts';
import { mountTownTax } from './town-tax.ts';
import { houseView } from './house-inspector.ts';
import { housePicture, houseStyle } from './house-pictures.ts';
import { MUSIC_TRACKS } from './audio.js';
import { escapeHtml, toolName } from './markup.ts';
import { addGuideMenu, openHelp } from './guide.ts';
import { streetReactions } from './guide-catalog.ts';
import { CITY_STATISTICS, HELP_TOPICS, WELCOME, fillGuide, keyParts } from './guide-copy.ts';
import { openCityStatistics } from './city-statistics.ts';
import { statisticsMarks } from './resident-page.ts';
import { happinessTone } from './statistics-markup.ts';
import { mountNews } from './news-panel.ts';
import { buildSongPicker, updateSongControls } from './song-picker.ts';

const ICONS = {
  cursor: '<path class="f" d="M5 3.5 18.5 11l-6 1.6 3.2 6.3-2.6 1.3-3.2-6.4L5 17.5z"/>',
  road: '<path d="M8.5 21 11 3M15.5 21 13 3"/><path d="M12 6.5v2M12 11.5v2M12 16.5v2"/>',
  bulldoze: '<rect x="2.5" y="16" width="11" height="4" rx="2"/><path d="M3.5 16v-4h3V8h4.5l2.5 4v4"/><path d="M16.5 10v8.5l4 1"/><path d="M13.5 14h3"/>',
  trees: '<path d="M7.5 3 3.5 10h2.5l-3 5h9l-3-5h2.5z"/><path d="M7.5 15v6"/><circle cx="17" cy="10" r="4"/><path d="M17 14v7"/>',
  water: '<path d="M3 8.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  land: '<path d="M2 19c3-6 6.5-9 10-9s7 3 10 9z"/><path d="M8 4.5l1 3M12 3v4M16 4.5l-1 3"/>',
  sand: '<path d="M2 17c3.5-4.5 7.5-6 11-4s6 2.5 9-1"/><path d="M2 21h20"/><circle class="f" cx="7" cy="19" r="0.9"/><circle class="f" cx="12" cy="17.5" r="0.9"/><circle class="f" cx="17" cy="19" r="0.9"/>',
  raise: '<path d="M3 20.5h18"/><path d="M4.5 20.5c2.4-4.7 4.8-7 7.5-7s5.1 2.3 7.5 7"/><path d="M12 10.5V3.5M8.8 6.7 12 3.5l3.2 3.2"/>',
  lower: '<path d="M3 13.5h3.5c1.6 0 2.6 5 5.5 5s3.9-5 5.5-5H21"/><path d="M12 3v8M8.8 7.8 12 11l3.2-3.2"/>',
  level: '<path d="M3 15.5h18M3 20h18"/><path d="m8 4 4 4 4-4M8 8.5l4 4 4-4"/>',
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  shield: '<path d="M12 3 5 5.8v5.4c0 4.4 2.9 7.9 7 9.8 4.1-1.9 7-5.4 7-9.8V5.8z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  layers: '<path d="M12 4 3 8.5l9 4.5 9-4.5z"/><path d="m3 12.5 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
  rotl: '<path d="M11 4a8 8 0 1 0 8 8"/><path d="m16 15 3-3 3 3"/>',
  rotr: '<path d="M13 4a8 8 0 1 1-8 8"/><path d="m2 15 3-3 3 3"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6.2 6-6.2s6 2.6 6 6.2"/><path d="M16 5a3.2 3.2 0 0 1 0 6M18 14.2c2 .9 3 3 3 5.8"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c2 0 2.7-1.8 1.6-3.2-1.7-2.1-.4-4.3 2.2-4.3H18c2 0 3-1.4 3-3C21 6.2 16.8 3 12 3Z"/><circle class="f" cx="7" cy="12" r="1.4"/><circle class="f" cx="10.5" cy="7.8" r="1.4"/><circle class="f" cx="16" cy="8.3" r="1.4"/>',
  jobs: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/>',
  happy: '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4"/><circle class="f" cx="9" cy="9.5" r="1.1"/><circle class="f" cx="15" cy="9.5" r="1.1"/>',
  money: '<circle cx="12" cy="12" r="9"/><path d="M15 8.6c-.6-.9-1.7-1.5-3-1.5-1.8 0-3 1-3 2.3 0 3.2 6 1.8 6 5 0 1.4-1.3 2.4-3 2.4-1.5 0-2.6-.6-3.2-1.6M12 5.2v13.6"/>',
  pause: '<path class="f" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>',
  play: '<path class="f" d="M7 5l12 7-12 7z"/>',
  fast: '<path class="f" d="M3 6l9 6-9 6zM12 6l9 6-9 6z"/>',
  faster: '<path class="f" d="M1.5 7l7 5-7 5zM8.5 7l7 5-7 5zM15.5 7l7 5-7 5z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  news: '<path d="M5 20h14a2 2 0 0 0 2-2V4H7v14a2 2 0 0 1-4 0V8h4M10 8h8M10 12h8M10 16h5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle class="f" cx="9" cy="9" r="1.3"/><circle class="f" cx="15" cy="15" r="1.3"/><circle class="f" cx="15" cy="9" r="1.3"/><circle class="f" cx="9" cy="15" r="1.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.4"/><circle class="f" cx="12" cy="17" r="1.1"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13"/>',
  note: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  volume: '<path class="f" d="M3.5 9.5h4L12.5 5v14l-5-4.5h-4z"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.8 6.2a8.5 8.5 0 0 1 0 11.6"/>',
  chevl: '<path d="m14.5 6-6 6 6 6"/>',
  chevr: '<path d="m9.5 6 6 6-6 6"/>',
};

function svgIcon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

const BUILD_GROUPS = TOOL_GROUPS.filter(g => g.id !== 'land');
const BAR_GROUPS = BUILD_GROUPS.filter(g => g.bar);
const GROUPS = Object.fromEntries(TOOL_GROUPS.map(g => [g.id, g]));

function toolLabel(t) { return t.building ? BUILDINGS[t.building].label : t.id === 'trees' ? 'Trees' : t.name; }

function toolCostText(t) {
  if (t.building) return fmtMoney(BUILDINGS[t.building].cost) + upkeepSuffix(BUILDINGS[t.building]);
  if (t.id === 'road') return `${fmtMoney(ROAD_COST)} per tile, ${fmtMoney(BRIDGE_COST)} on water, plus any groundwork`;
  if (t.id === 'raise' || t.id === 'lower' || t.id === 'level') return `${fmtMoney(t.cost)} per step of ground moved`;
  if (t.id === 'water') return `${fmtMoney(t.cost)} per tile, plus any groundwork`;
  if (t.cost) return `${fmtMoney(t.cost)} per tile`;
  return '';
}

function toolCardHtml(t, mode) {
  const card = t.building && buildingCard(BUILDINGS[t.building], mode);
  const cost = card ? `${card.size} \u00b7 ${card.price} \u00b7 ${card.upkeep} \u00b7 ${card.pollution}` : toolCostText(t);
  const text = card ? `${card.does} ${card.build}` : landscapeHint(t.id, t.hint);
  return `<div class="card-title"><strong>${escapeHtml(toolName(t))}</strong><span>${escapeHtml(card?.facts || '')}</span></div>` +
    `<div class="card-cost">${escapeHtml(cost)}</div>` +
    `<p>${escapeHtml(text)}</p>` + (card?.operations.length
      ? `<div class="card-cost" data-operation>${escapeHtml(card.operations.map(([k, v]) => `${k}: ${v}`).join(' \u00b7 '))}</div>` : '');
}

function demandHtml(group, info, tooltip) {
  const shortcuts = !tooltip && info.shortOfJobs ? ['commerce', 'industry'].map(id =>
    `<button type="button" class="advice-link" data-open="${id}">${GROUPS[id].name}</button>`).join(' ') : '';
  return `<div class="bar-head"><b>${tooltip ? group.bar.toUpperCase() + ' &nbsp;' : ''}${escapeHtml(group.name)}</b><strong>${escapeHtml(info.state)}</strong></div>` +
    `<div class="bar-numbers">${escapeHtml(info.numbers)}</div><div class="bar-meaning">${escapeHtml(info.meaning)}</div>` +
    (info.advice && (group.bar !== 'c' || tooltip) ? `<div class="bar-advice">${escapeHtml(info.advice)}</div>` : '') +
    (shortcuts ? `<div class="job-links" role="group" aria-label="Add jobs">${shortcuts}</div>` : '') +
    (info.split ? `<div class="bar-split">${escapeHtml(info.split)}</div>` : '');
}

// A House's next level: any risk of dropping a level first, then what it needs and what would help.
function houseGrowthHtml(v) {
  const checks = v.checks.map(c => `<li class="chip ${c.met ? 'good' : 'bad'}"><span aria-hidden="true">${c.met ? '\u2713' : '\u2715'}</span> ` +
    `<span class="vh">${c.met ? 'Has' : 'Needs'}: </span>${escapeHtml(c.label)}</li>`).join('');
  return (v.warning ? `<p class="growth-warn${v.urgent ? ' urgent' : ''}">${escapeHtml(v.warning)}</p>` : '') +
    `<div class="growth-head"><b>${escapeHtml(v.heading)}</b>${v.months ? `<span>${escapeHtml(v.months)}</span>` : ''}</div>` +
    (v.detail ? `<div class="growth-detail">${escapeHtml(v.detail)}</div>` : '') +
    (v.progress === null ? '' : `<div class="meter"><i style="width:${Math.round(100 * v.progress)}%"></i></div>`) +
    (checks ? `<ul class="growth-checks">${checks}</ul>` : '') +
    (v.advice ? `<p class="growth-advice">${escapeHtml(v.advice)}</p>` : '') +
    (v.keep ? `<p class="growth-advice">${escapeHtml(v.keep)}</p>` : '');
}

// Ends of each data view's color scale.
export const OVERLAY_ENDS = {
  traffic: ['Quiet', 'Jammed'],
  crime: ['Safe', 'High crime'],
  police: ['No cover', 'Full cover'],
  fire: ['No cover', 'Full cover'],
  happy: ['Unhappy (0%)', 'Happy (100%)'],
  smoke: ['No smoke', 'Heavy smoke'],
};

// A data view's colors as an opaque CSS gradient.
function overlayGradient(id) {
  const pal = OVERLAY_PALETTES[id] || (id === 'smoke' ? OVERLAY_PALETTES.bad : OVERLAY_PALETTES.good);
  return `linear-gradient(90deg, ${pal.map(c => c.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgb($1,$2,$3)')).join(', ')})`;
}

export class UI {
  constructor(game) {
    this.game = game;
    this.cityHistory = observeCity(game.town);
    this.toolButtons = new Map();
    this.catButtons = new Map();
    this.barButtons = new Map();
    this.compact = window.matchMedia('(max-width: 640px)');
    this.buildGroup = BUILD_GROUPS[0].id;
    this.flyout = null;
    this.shown = {};
    this.inspected = null;
    this.mmVersion = -1;
    this.mmRot = -1;
    this.mmOff = document.createElement('canvas');
    this.thumbs = {};
    this.tradePictures = new Map();
    this.pendingTrades = new Map();
    this.noticeTimer = null;
    this.buildHud();
    this.buildToolbar();
    this.buildControls();
    this.buildMenu();
    this.news = mountNews(this, svgIcon);
    this.setupMinimap();
    this.applySettings();
    this.onOverlayChanged();
    document.addEventListener('pointerdown', (e) => this.onDocumentPointer(e));
    this.$('modal').addEventListener('pointerdown', e => {
      if (e.target !== e.currentTarget) return;
      // Don't let the browser move focus again after restoring an explicit target.
      if (this.dialogReturnFocus) e.preventDefault();
      this.closeModal();
    });
    this.$('flyout').addEventListener('keydown', e => this.onFlyoutKey(e));
    this.compact.addEventListener('change', () => {
      if (this.flyout && this.flyout !== 'data') this.openFlyout(this.flyout);
    });
    const layout = () => {
      const bottom = Math.max(this.$('hud').getBoundingClientRect().bottom, this.$('controls').getBoundingClientRect().bottom);
      document.body.style.setProperty('--panel-top', `${Math.ceil(bottom) + 6}px`);
      this.cursorBottom = this.$('toolbar').getBoundingClientRect().top - 8;
      this.updateTax?.();
      this.news.camera.layout();
      if (this.flyout) this.positionFlyout();
    };
    // The HUD can wrap onto a second line as the city grows.
    new ResizeObserver(layout).observe(this.$('hud'));
    window.addEventListener('resize', layout);
    layout();
  }

  $(id) { return document.getElementById(id); }

  thumb(type) {
    if (!this.thumbs[type]) this.thumbs[type] = (farmTypeIcon(type, 88) ?? buildingIcon(BUILDINGS[type].art, 88)).toDataURL();
    return this.thumbs[type];
  }

  growthThumb(def, stage) {
    const key = `${def.key}:${stage}`;
    // A grower's new plot is its bare look, and a grown one its harvest.
    return this.thumbs[key] ??= (isPlot(def) ? farmIcon(def.art, def.size, 112, stage)
      : districtIcon(def.key, 112, { stage: [STAGE.CLOSED, STAGE.OPEN, STAGE.BUSY][stage] })).toDataURL();
  }

  houseThumb(level, style) {
    return this.thumbs[`house:${level}:${style}`] ??= housePicture(88, level, style).toDataURL();
  }

  tradePicture(id) {
    if (!this.tradePictures.has(id)) this.tradePictures.set(id, itemIcon(itemArtFor(id), 128).toDataURL());
    return this.tradePictures.get(id);
  }

  // ---- HUD ---------------------------------------------------------------

  buildHud() {
    // The city name panel is hidden on phones; keep the title with Population.
    this.$('stPop').innerHTML = '<div class="population"><div><small id="townTitle"></small></div>' +
      '<span></span><small class="muted" id="nextTitle"></small>' +
      `<small id="popCulture">${svgIcon('palette')}<b></b></small></div>`;
    this.$('stFunds').insertAdjacentHTML('beforebegin',
      '<div class="stat" id="stCulture"><div><small>Culture</small><span></span><small id="nextArt"></small></div></div>');
    const set = (id, iconName, tab) => {
      const stat = this.$(id);
      stat.insertAdjacentHTML('afterbegin', svgIcon(iconName));
      stat.tabIndex = 0;
      stat.setAttribute('role', 'button');
      stat.setAttribute('aria-haspopup', 'dialog');
      stat.setAttribute('aria-controls', 'dialog');
      stat.addEventListener('click', () => this.openCityStatistics(tab, stat));
      stat.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (!e.repeat) stat.click();
      });
    };
    set('stPop', 'people', 'population');
    set('stJobs', 'jobs', 'jobs');
    set('stHappy', 'happy', 'residents');
    set('stCulture', 'palette', 'population');
    set('stFunds', 'money', 'finances');
    for (const g of BAR_GROUPS) {
      const btn = document.createElement('button'), letter = g.bar.toUpperCase();
      btn.type = 'button';
      btn.className = 'rci';
      btn.dataset.group = g.id;
      btn.style.setProperty('--stripe', g.color);
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-controls', 'dialog');
      btn.innerHTML = `<span class="bar"><i id="rci${letter}"></i></span><b>${letter}</b>`;
      btn.addEventListener('click', () => this.openCityStatistics('demand', btn));
      btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.showDemand(g); });
      btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) this.showDemand(g); });
      btn.addEventListener('pointerleave', () => this.hideTooltip());
      btn.addEventListener('blur', () => this.hideTooltip());
      this.barButtons.set(g.id, btn);
      this.$('rciPanel').appendChild(btn);
    }
  }

  showDemand(g) {
    this.showTip(demandHtml(g, demandInfo(g.bar, this.game.sim.figures), true), this.barButtons.get(g.id));
    this.tipGroup = g;
  }

  updateDemand(figures) {
    if (this.lastFigures === figures) return;
    this.lastFigures = figures;
    for (const g of BAR_GROUPS) {
      const d = figures.demand[g.bar], btn = this.barButtons.get(g.id), el = btn.querySelector('i');
      const pct = Math.round(Math.abs(d) * 50);
      el.style.height = pct + '%';
      el.style.top = d >= 0 ? (50 - pct) + '%' : '50%';
      el.dataset.neg = d < 0 ? '1' : '';
      const info = demandInfo(g.bar, figures);
      btn.setAttribute('aria-label', fillGuide(CITY_STATISTICS.demand.barLabel, {
        letter: g.bar.toUpperCase(), name: g.name, state: info.state.replace(/^[\u25b2\u25bc\u2248]\s*/, ''),
      }));
      if (this.flyout === g.id) this.updateMenuHeader(g, info);
    }
    if (this.tipGroup) this.showDemand(this.tipGroup);
  }

  setText(key, el, text) {
    if (this.shown[key] !== text) { this.shown[key] = text; el.textContent = text; }
  }

  statLabel(id, name, value) {
    if (this.shown[id] === value) return;
    this.shown[id] = value;
    this.$(id).setAttribute('aria-label', fillGuide(CITY_STATISTICS.opens, { name, value }));
  }

  updateProgress() {
    const { game, shown } = this, { town } = game;
    this.setText('pop', this.$('stPop').querySelector('span'), fmtInt(town.sim.figures.pop));
    const changed = shown.milestone !== town.milestone || shown.culture !== town.culture || shown.allUnlocked !== town.allUnlocked;
    if (shown.milestone !== town.milestone) {
      const title = town.title.name, next = town.nextTitle, requirement = next ? titleRequirement(next) : '';
      this.$('townTitle').textContent = title;
      this.$('nextTitle').textContent = next ? `\u2192${fmtInt(next.residents)}` : '';
      this.$('nextTitle').title = requirement;
      shown.rank = next ? `${title}. Next: ${requirement}` : title;
    }
    if (shown.culture !== town.culture) {
      const value = fmtInt(town.culture), next = nextArtwork(town.culture);
      const hint = next ? `Next: ${next.name} at ${fmtInt(next.requiredCulture)}` : 'All Public Art unlocked';
      const stat = this.$('stCulture'), compact = this.$('popCulture');
      stat.title = compact.title = `Culture: ${value}. ${hint}. Artists in lofts, Art Schools and Opera Houses earn it.`;
      stat.querySelector('span').textContent = value;
      compact.querySelector('b').textContent = value;
      this.$('nextArt').textContent = next ? `\u2192${fmtInt(next.requiredCulture)}` : '';
      this.statLabel('stCulture', 'Culture', `${value}. ${hint}`);
    }
    this.statLabel('stPop', this.$('stPop').title, `${shown.pop}, ${shown.rank}. Culture: ${fmtInt(town.culture)}`);
    if (!changed) return;
    // A different city or a change of Sandbox settings can invalidate a
    // remembered tool, even if the player is using another group right now.
    if (shown.milestone > town.milestone || shown.culture > town.culture || (shown.allUnlocked && !town.allUnlocked)) {
      if (buildingLock(TOOL_BY_ID[game.tool].building, town)) game.setTool('inspect');
      else this.onToolChanged();
    }
    shown.milestone = town.milestone;
    shown.culture = town.culture;
    shown.allUnlocked = town.allUnlocked;
    if (this.flyout && this.flyout !== 'data') this.updateMenuLocks();
  }

  update() {
    const game = this.game, s = game.sim.figures;
    this.news.update();
    if (game.overlay === 'happy') this.happinessLegend();
    this.cityHistory.sample();
    if (this.statisticsMap && (this.statisticsMap.world !== game.world || this.statisticsMap.version !== game.world.version)) {
      this.statisticsMap = null;
    }
    this.setText('name', this.$('cityName'), game.cityName);
    this.setText('date', this.$('cityDateText'), `${MONTH_NAMES[game.month]} ${game.year}`);
    const clockEl = this.$('cityClock');
    if (game.settings.dayNight) {
      const mins = Math.floor(game.timeOfDay * 24 * 60);
      const hh = String(Math.floor(mins / 60)).padStart(2, '0'), mm = String(Math.floor(mins % 60 / 10) * 10).padStart(2, '0');
      const isNight = game.nightFactor() > 0.5;
      if (this.shown.clockIcon !== isNight) {
        this.shown.clockIcon = isNight;
        clockEl.innerHTML = svgIcon(isNight ? 'moon' : 'sun') + '<span></span>';
        this.shown.clock = null;
      }
      this.setText('clock', clockEl.querySelector('span'), `${hh}:${mm}`);
      clockEl.hidden = false;
    } else clockEl.hidden = true;

    this.updateProgress();
    this.setText('jobs', this.$('stJobs').querySelector('span'), `${fmtInt(s.workers)} / ${fmtInt(s.jobs)}`);
    const happyEl = this.$('stHappy'), happy = game.sim.stats.happy;
    this.setText('happy', happyEl.querySelector('span'), happy === null ? '\u2013' : `${Math.round(happy)}%`);
    happyEl.dataset.level = happinessTone(happy);
    const fundsEl = this.$('stFunds'), netEl = this.$('stNet');
    if (game.mode === 'sandbox') {
      this.setText('funds', fundsEl.querySelector('span'), '\u221e');
      fundsEl.title = 'Sandbox mode: unlimited funds';
      this.setText('net', netEl, '');
    } else {
      this.setText('funds', fundsEl.querySelector('span'), fmtMoney(game.funds));
      fundsEl.title = 'Funds (monthly change)';
      const net = s.income - s.upkeep;
      this.setText('net', netEl, `${net >= 0 ? '+' : ''}${fmtMoney(net)}/mo`);
      netEl.dataset.sign = net >= 0 ? 'pos' : 'neg';
    }
    fundsEl.dataset.neg = game.mode === 'budget' && game.funds < 0 ? '1' : '';
    this.statLabel('stJobs', this.$('stJobs').title, this.shown.jobs);
    this.statLabel('stHappy', CITY_STATISTICS.residents.happiness, happy === null ? CITY_STATISTICS.states.noData : this.shown.happy);
    this.statLabel('stFunds', CITY_STATISTICS.finances.funds,
      game.mode === 'sandbox' ? 'Unlimited' : `${this.shown.funds}, ${this.shown.net}`);
    if (this.placement && (s !== this.placement.figures || game.settings.fires !== this.placement.fires)) {
      this.updateCursor(game.currentPlan(), game.hoverScreen);
    }
    this.updateDemand(s);
    this.$('btnUndo').disabled = !game.undoStack.length;
    this.$('btnRedo').disabled = !game.redoStack.length || !!game.town.redoLock;
    if (this.inspected) this.updateInspector();
    if (game.settings.minimap) this.drawMinimap();
  }

  // ---- Toolbar and flyouts -----------------------------------------------------

  // Select, Road and Bulldoze sit on the toolbar; the other tools open from category buttons,
  // which show the tool last used from them.
  buildToolbar() {
    const bar = this.$('toolbar');
    const group = (label) => {
      const wrap = document.createElement('div');
      wrap.className = 'tool-group';
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', label);
      bar.appendChild(wrap);
      return wrap;
    };
    const direct = group('Tools');
    for (const t of TOOLS.filter(x => x.group === 'tools')) {
      const btn = this.makeToolButton(t);
      btn.addEventListener('click', () => { this.closePopups(); this.game.setTool(t.id); this.game.sfx.play('click'); });
      this.toolButtons.set(t.id, btn);
      direct.appendChild(btn);
    }
    const cats = group('Build');
    const build = this.makeCategoryButton('build', 'Build');
    build.addEventListener('click', e => this.onCategory(this.buildGroup, e));
    build.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && !this.flyout) {
        this.showTip(`<div class="tt-head"><b>Build</b></div>${BUILD_GROUPS.map(g => g.name).join(', ')}`, build);
      }
    });
    build.addEventListener('pointerleave', () => this.hideTooltip());
    this.catButtons.set('build', build);
    cats.appendChild(build);
    for (const g of TOOL_GROUPS) {
      const btn = this.makeCategoryButton(g.id, g.name);
      if (g.id !== 'land') btn.classList.add('building-group');
      if (g.bar) {
        btn.style.setProperty('--stripe', g.color);
        btn.classList.add('striped');
        btn.insertAdjacentHTML('beforeend', `<b class="letter">${g.bar.toUpperCase()}</b>`);
      }
      btn.addEventListener('click', e => this.onCategory(g.id, e));
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && this.flyout !== g.id) this.showGroupTooltip(g, btn); });
      btn.addEventListener('pointerleave', () => this.hideTooltip());
      this.catButtons.set(g.id, btn);
      cats.appendChild(btn);
    }
    const views = group('Data views');
    const db = this.makeCategoryButton('data', 'Data');
    db.id = 'btnData';
    db.querySelector('.pic').innerHTML = svgIcon('layers');
    db.insertAdjacentHTML('beforeend', '<span class="key">V</span>');
    db.addEventListener('click', () => { this.hideTooltip(); this.toggleFlyout('data'); this.game.sfx.play('click'); });
    db.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || this.flyout === 'data') return;
      const views = OVERLAYS.filter(o => o.id !== 'none').map(o => o.name.toLowerCase());
      this.showTip(`<div class="tt-head"><b>Data views</b><kbd>V</kbd></div><div>Color the map by ${escapeHtml(new Intl.ListFormat('en-US', { type: 'disjunction' }).format(views))}.</div>`, db);
    });
    db.addEventListener('pointerleave', () => this.hideTooltip());
    views.appendChild(db);
  }

  makeToolButton(t) {
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.type = 'button';
    btn.dataset.tool = t.id;
    btn.setAttribute('aria-label', toolName(t));
    if (t.building) {
      const img = document.createElement('img');
      img.className = 'thumb';
      img.alt = '';
      img.src = this.thumb(t.building);
      btn.appendChild(img);
    } else {
      btn.insertAdjacentHTML('beforeend', svgIcon(t.icon));
    }
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = toolLabel(t);
    btn.appendChild(label);
    if (t.key) {
      const k = document.createElement('span');
      k.className = 'key';
      k.textContent = t.key;
      btn.appendChild(k);
    }
    if (t.group === 'tools') {
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.showTooltip(t, btn); });
      btn.addEventListener('pointerleave', () => this.hideTooltip());
    }
    return btn;
  }

  makeCategoryButton(id, name) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool cat';
    btn.dataset.group = id;
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-controls', 'flyout');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = `<span class="pic"></span><span class="label">${escapeHtml(name)}</span>`;
    return btn;
  }

  // A category button picks the tool last used from it and opens its flyout; pressed again, it
  // closes the flyout.
  onCategory(g, event) {
    const game = this.game;
    this.hideTooltip();
    if (this.flyout === g && !event.currentTarget.matches('[role="tab"]')) { this.closeFlyout(); return; }
    const choice = menuChoice(GROUPS[g].tools, game.groupTool[g], game.town);
    if (choice.id !== game.tool && !buildingLock(choice.building, game.town)) game.setTool(choice.id);
    this.touchMenu = this.isTouch(event);
    this.openFlyout(g);
    if (event.detail === 0) {
      const fly = this.$('flyout');
      (fly.querySelector('[role="tab"][aria-selected="true"]') || fly.querySelector('#serviceShelf') ||
        fly.querySelector('.tool.active') || fly.querySelector('.tool')).focus();
    }
    game.sfx.play('click');
  }

  isTouch(e) {
    // Older browsers send a MouseEvent for a tap's click.
    const type = e.pointerType || (e.detail && this.lastPointer);
    return type === 'touch' || type === 'pen';
  }

  toggleFlyout(g) {
    if (this.flyout === g) this.closeFlyout();
    else this.openFlyout(g);
  }

  openFlyout(g) {
    const fly = this.$('flyout');
    this.closeFlyout();
    this.toggleMenu(false);
    fly.innerHTML = '';
    fly.scrollTop = 0;
    fly.classList.toggle('list', g === 'data');
    fly.classList.toggle('touch-menu', !!this.touchMenu);
    fly.style.setProperty('--stripe', GROUPS[g]?.color || 'transparent');
    fly.setAttribute('role', g === 'data' ? 'menu' : 'region');
    fly.setAttribute('aria-label', g === 'data' ? 'Data views' : GROUPS[g].name);
    this.flyout = g;
    if (g === 'data') {
      for (const o of OVERLAYS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ov-item';
        b.dataset.overlay = o.id;
        b.setAttribute('role', 'menuitemradio');
        b.innerHTML = `<i class="sw" style="background:${o.id === 'none' ? 'transparent' : overlayGradient(o.id)}"></i><span>${escapeHtml(o.name)}</span>`;
        b.addEventListener('click', () => { this.game.setOverlay(o.id); this.closeFlyout(); this.game.sfx.play('click'); });
        fly.appendChild(b);
      }
    } else {
      this.buildChoices(fly, GROUPS[g]);
    }
    document.body.classList.add('flyout-open');
    fly.classList.remove('hidden');
    this.anchor = this.flyoutAnchor();
    this.anchor.setAttribute('aria-expanded', 'true');
    this.anchor.classList.add('open');
    this.positionFlyout();
    this.refreshFlyout();
  }

  buildTabs(fly, group) {
    const tabs = document.createElement('div');
    tabs.className = 'build-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Build');
    for (const g of BUILD_GROUPS) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.id = `tab-${g.id}`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-label', g.name);
      tab.setAttribute('aria-selected', String(g.id === group.id));
      tab.setAttribute('aria-controls', 'buildPanel');
      tab.tabIndex = g.id === group.id ? 0 : -1;
      if (g.bar) {
        tab.style.setProperty('--stripe', g.color);
        tab.innerHTML = `<b>${g.bar.toUpperCase()}</b> `;
      }
      tab.append(g.name);
      tab.addEventListener('click', e => { if (this.flyout !== g.id) this.onCategory(g.id, e); });
      tabs.appendChild(tab);
    }
    fly.appendChild(tabs);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'icon-btn close-build';
    close.setAttribute('aria-label', 'Close Build');
    close.innerHTML = svgIcon('close');
    close.addEventListener('click', () => this.closeFlyout());
    fly.appendChild(close);
  }

  buildChoices(fly, group) {
    const game = this.game, tabs = this.compact.matches && group.id !== 'land';
    if (tabs) this.buildTabs(fly, group);
    const panel = document.createElement('div');
    panel.id = 'buildPanel';
    panel.dataset.group = group.id;
    if (tabs) {
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', `tab-${group.id}`);
    }
    panel.innerHTML = `<div id="menuHeader"></div><div class="choices" role="menu" aria-label="${group.name}"></div><div class="cards"></div>`;
    fly.appendChild(panel);
    if (group.shelves) return this.buildShelves(panel, group);
    this.updateMenuHeader(group, group.bar && demandInfo(group.bar, game.sim.figures));
    this.fillChoices(panel, group, group.tools);
  }

  buildShelves(panel, group) {
    const { game } = this, { shelves } = group;
    panel.classList.add('service-picker');
    panel.querySelector('.choices').id = 'serviceChoices';
    this.$('menuHeader').innerHTML =
      `<select id="serviceShelf" aria-label="${escapeHtml(group.name)}" aria-controls="serviceChoices"></select> ` +
      '<button type="button" class="advice-link" id="serviceJump" aria-controls="serviceChoices"></button> ' +
      '<span id="menuCulture"></span>';
    const select = this.$('serviceShelf'), jump = this.$('serviceJump');
    for (const shelf of shelves) select.add(new Option(shelf.name, shelf.id));
    const art = shelves.find(s => s.id === 'public_art');
    const show = id => {
      const shelf = shelves.find(s => s.id === id);
      select.value = panel.dataset.shelf = shelf.id;
      this.$('serviceChoices').setAttribute('aria-label', shelf.name);
      jump.dataset.shelf = shelf === art ? 'parks' : art.id;
      jump.textContent = shelf === art ? 'Parks' : art.name;
      this.fillChoices(panel, group, shelf.tools);
    };
    const change = id => {
      show(id);
      const choice = TOOL_BY_ID[this.cardTool];
      // A shelf can be entirely locked. Never leave the previous shelf's
      // brush armed behind it.
      game.setTool(buildingLock(choice.building, game.town) ? 'inspect' : choice.id);
      this.positionFlyout();
    };
    select.addEventListener('change', () => change(select.value));
    jump.addEventListener('click', () => change(jump.dataset.shelf));
    show(menuChoice(group.tools, game.groupTool[group.id], game.town).shelf);
  }

  fillChoices(panel, group, tools) {
    const { game } = this;
    const choices = panel.querySelector('.choices'), cards = panel.querySelector('.cards');
    choices.replaceChildren();
    cards.replaceChildren();
    this.cardTool = menuChoice(tools, game.tool, game.town).id;
    this.tappedTool = null;
    let growers;
    if (group.id === 'farms') {
      // Crop and Livestock Farms by plot size, then the farms that come in one.
      panel.classList.add('farm-picker');
      choices.innerHTML = '<span aria-hidden="true"></span>' + Object.entries(FARM_SIZES).map(([size, name]) =>
        `<span class="farm-size" aria-hidden="true">${name} <b>${size}\u00d7${size}</b></span>`).join('');
      const plots = Object.keys(FARM_NAMES).flatMap(focus => group.tools.filter(t => BUILDINGS[t.building].focus === focus));
      tools = [...plots, ...group.tools.filter(t => !plots.includes(t))];
      growers = document.createElement('div');
      growers.className = 'growers';
    }
    let row;
    for (const t of tools) {
      const btn = this.makeToolButton(t);
      btn.setAttribute('role', 'menuitemradio');
      btn.setAttribute('aria-describedby', `card-${t.id}`);
      const plot = group.id === 'farms' && isPlot(BUILDINGS[t.building]);
      if (plot) {
        const def = BUILDINGS[t.building];
        if (row !== def.focus) {
          row = def.focus;
          const label = document.createElement('span');
          label.className = 'farm-name';
          label.setAttribute('aria-hidden', 'true');
          label.textContent = FARM_NAMES[row];
          choices.appendChild(label);
        }
        btn.dataset.size = def.size;
        btn.querySelector('.label').textContent = fmtMoney(def.cost);
      }
      const card = document.createElement('div');
      card.id = `card-${t.id}`;
      card.className = 'tool-card';
      card.innerHTML = toolCardHtml(t, game.mode);
      if (t.building && BUILDINGS[t.building].unlock) {
        btn.insertAdjacentHTML('beforeend', '<span class="lock" aria-hidden="true">&#128274;</span>');
        card.insertAdjacentHTML('afterbegin', '<div class="lock-line"></div>');
      }
      cards.appendChild(card);
      btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.showCard(t.id); });
      btn.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') this.showCard(this.cardTool); });
      btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) this.showCard(t.id); });
      btn.addEventListener('click', e => {
        const repeat = this.tappedTool === t.id;
        this.cardTool = t.id;
        this.showCard(t.id);
        if (this.isTouch(e) && !repeat) card.scrollIntoView({ block: 'nearest' });
        if (buildingLock(t.building, game.town)) { this.tappedTool = null; return; }
        game.setTool(t.id);
        if (!this.isTouch(e) || repeat) this.closeFlyout();
        else this.tappedTool = t.id;
        game.sfx.play('click');
      });
      if (growers && !plot && !growers.isConnected) choices.appendChild(growers);
      (growers && !plot ? growers : choices).appendChild(btn);
    }
    this.updateMenuLocks();
    this.showCard(this.cardTool);
  }

  // The city keeps running behind a flyout. Refresh in place, without
  // moving focus, replacing a touch preview or selecting the new tool.
  updateMenuLocks() {
    const { town } = this.game;
    if (this.flyout === 'services') this.$('menuCulture').textContent = `Culture: ${fmtInt(town.culture)}`;
    for (const icon of this.$('flyout').querySelectorAll('.tool .lock')) {
      const btn = icon.parentElement, t = TOOL_BY_ID[btn.dataset.tool];
      const lock = buildingLock(t.building, town);
      btn.setAttribute('aria-disabled', String(!!lock));
      const line = this.$(`card-${t.id}`).querySelector('.lock-line');
      line.textContent = lock;
      icon.hidden = line.hidden = !lock;
    }
  }

  showCard(id) {
    const fly = this.$('flyout');
    for (const card of fly.querySelectorAll('.tool-card')) {
      const hidden = String(card.id !== `card-${id}`);
      if (card.getAttribute('aria-hidden') === hidden) continue;
      card.setAttribute('aria-hidden', hidden);
      fly.querySelector('.cards').scrollTop = 0; // On a phone the last one may have been scrolled.
    }
  }

  updateMenuHeader(group, info) {
    const header = this.$('menuHeader');
    if (!info) { header.textContent = group.header; return; }
    // Keep advice links under the pointer (and focused) while only the counts change.
    if (header.dataset.advice === info.advice && header.dataset.state === info.state && header.dataset.split === info.split) {
      const nums = header.querySelector('.bar-numbers');
      if (nums.textContent !== info.numbers) nums.textContent = info.numbers;
      return;
    }
    header.dataset.advice = info.advice;
    header.dataset.state = info.state;
    header.dataset.split = info.split;
    header.innerHTML = demandHtml(group, info, false);
    for (const btn of header.querySelectorAll('[data-open]')) {
      btn.addEventListener('click', e => this.onCategory(btn.dataset.open, e));
    }
  }

  onFlyoutKey(e) {
    const target = e.target, row = target.closest('[role="menu"], [role="tablist"]');
    if (target.id === 'serviceShelf' && e.key === 'Escape') {
      e.preventDefault();
      this.closeFlyout();
      return;
    }
    if (!row || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const items = [...row.querySelectorAll('button')];
    const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
    // Up and down move between rows of plot sizes, and step along everything else.
    const sized = target.dataset.size && row.closest('.farm-picker');
    const stride = vertical && sized ? Object.keys(FARM_SIZES).length : 1;
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -stride : stride;
    const next = e.key === 'Home' ? items[0] : e.key === 'End' ? items.at(-1)
      : items[(items.indexOf(target) + step + items.length) % items.length];
    if (next.getAttribute('role') === 'tab') next.click();
    else next.focus();
  }

  flyoutAnchor() {
    if (this.flyout === 'data') return this.$('btnData');
    return this.catButtons.get(this.compact.matches && this.flyout !== 'land' ? 'build' : this.flyout);
  }

  closeFlyout() {
    if (!this.flyout) return false;
    const anchor = this.anchor;
    anchor.setAttribute('aria-expanded', 'false');
    anchor.classList.remove('open');
    if (this.$('flyout').contains(document.activeElement)) anchor.focus({ preventScroll: true });
    this.flyout = null;
    document.body.classList.remove('flyout-open');
    this.$('flyout').classList.add('hidden');
    this.hideTooltip();
    return true;
  }

  // Above the toolbar, centered on its button but kept on screen and clear of the minimap.
  positionFlyout() {
    const fly = this.$('flyout'), anchor = this.flyoutAnchor();
    const r = anchor.getBoundingClientRect(), bar = this.$('toolbar').getBoundingClientRect();
    const w = fly.offsetWidth, top = bar.top - 8 - fly.offsetHeight;
    let right = window.innerWidth - 8;
    const mm = this.$('minimapPanel');
    if (!mm.classList.contains('hidden') && getComputedStyle(mm).display !== 'none') {
      const m = mm.getBoundingClientRect();
      if (m.top < bar.top - 8 && m.bottom > top) right = Math.min(right, m.left - 8);
    }
    fly.style.left = clamp(r.left + r.width / 2 - w / 2, 8, Math.max(8, right - w)) + 'px';
    fly.style.bottom = (window.innerHeight - bar.top + 8) + 'px';
  }

  refreshFlyout() {
    if (!this.flyout) return;
    const game = this.game;
    for (const b of this.$('flyout').querySelectorAll('[data-tool], [data-overlay]')) {
      const isTool = !!b.dataset.tool;
      const on = isTool ? b.dataset.tool === game.tool : b.dataset.overlay === game.overlay;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    }
  }

  // Input consumes a touch or pen gesture that dismisses a panel, before
  // it can place or demolish anything. A modal instead keeps News inert.
  closePopups(includeNews = true) {
    let closed = this.closeFlyout();
    if (!this.$('menu').classList.contains('hidden')) { this.toggleMenu(false); closed = true; }
    this.hideTooltip();
    return closed || (includeNews && this.news.escape());
  }

  onDocumentPointer(e) {
    this.lastPointer = e.pointerType;
    const t = e.target, menu = this.$('menu');
    if (t === this.$('view') || t === this.$('minimap')) this.news.camera.stop();
    if (!menu.classList.contains('hidden') && !menu.contains(t) && !this.$('btnMenu').contains(t)) this.toggleMenu(false);
    if (this.flyout && !this.$('flyout').contains(t) && !t.closest('.cat')) this.closeFlyout();
  }

  showTip(html, btn) {
    this.tipGroup = null;
    const tip = this.$('tooltip');
    const bar = btn.classList.contains('rci');
    tip.classList.toggle('demand-tip', bar);
    tip.style.setProperty('--stripe', btn.style.getPropertyValue('--stripe'));
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    const r = btn.getBoundingClientRect(), tr = tip.getBoundingClientRect();
    tip.style.left = clamp(r.left + r.width / 2 - tr.width / 2, 8, window.innerWidth - tr.width - 8) + 'px';
    tip.style.top = (bar ? Math.min(r.bottom + 8, Math.max(8, innerHeight - tr.height - 8)) : Math.max(8, r.top - tr.height - 10)) + 'px';
  }

  showTooltip(t, btn) {
    const cost = toolCostText(t);
    this.showTip(`<div class="tt-head"><b>${escapeHtml(toolName(t))}</b>${t.key ? `<kbd>${t.key}</kbd>` : ''}</div>` +
      `<div>${escapeHtml(t.hint)}</div>` + (cost ? `<div class="tt-cost">${escapeHtml(cost)}</div>` : ''), btn);
  }

  showGroupTooltip(g, btn) {
    const names = g.shelves ? g.shelves.map(s => s.name).join(', ') : [...new Set(g.tools.map(t => {
      const def = BUILDINGS[t.building];
      return def && isPlot(def) ? `${FARM_NAMES[def.focus]} Farm` : toolName(t);
    }))].join(', ');
    const header = g.shelves ? `Culture: ${fmtInt(this.game.town.culture)}` : g.header;
    this.showTip(`<div class="tt-head"><b>${escapeHtml(g.name)}</b></div><div>${escapeHtml(names)}</div><div class="muted">${escapeHtml(header)}</div>`, btn);
  }

  hideTooltip() { this.tipGroup = null; this.$('tooltip').classList.add('hidden'); }

  onToolChanged() {
    this.statisticsMap = null;
    const game = this.game, tool = TOOL_BY_ID[game.tool];
    if (game.tool !== 'inspect') this.news.leave();
    for (const [id, btn] of this.toolButtons) {
      const on = id === game.tool;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (tool.building) this.buildGroup = tool.group;
    for (const [id, btn] of this.catButtons) {
      const g = GROUPS[id === 'build' ? this.buildGroup : id];
      const t = menuChoice(g.tools, game.groupTool[g.id], game.town);
      game.groupTool[g.id] = t.id;
      btn.classList.toggle('active', tool.group === g.id);
      if (btn.dataset.shows !== t.id) {
        btn.dataset.shows = t.id;
        btn.querySelector('.pic').innerHTML = t.building ? `<img class="thumb" alt="" src="${this.thumb(t.building)}">` : svgIcon(t.icon);
        btn.setAttribute('aria-label', `${id === 'build' ? 'Build' : g.name}: ${toolName(t)}`);
      }
    }
    this.refreshFlyout();
    this.updateHint();
    this.$('view').dataset.tool = game.tool;
  }

  updateHint() {
    const t = TOOL_BY_ID[this.game.tool];
    const def = t.building ? BUILDINGS[t.building] : null;
    let text;
    if (def) {
      const how = t.mode === 'single' ? `${def.size}\u00d7${def.size}, click to place.` : 'click, or drag to place a row.';
      text = `${def.name} (${toolCostText(t)}): ${how} ${def.needsRoad ? 'Needs a road alongside.' : 'No road needed.'}`;
    } else text = `${toolName(t)}: ${t.hint}`;
    this.$('toolHint').textContent = text;
  }

  // Floating label next to the pointer while placing.
  updateCursor(plan, screen) {
    const el = this.$('cursorLabel');
    this.placement = plan && screen ? placementReading(this.game.town, plan, this.placement) : null;
    this.placementEffect = this.placement?.effect ?? null;
    if (!plan || !screen) { el.classList.add('hidden'); return; }
    const nearby = this.placement?.hint ?? '';
    if (!plan.label && !nearby) { el.classList.add('hidden'); return; }
    const upkeep = this.game.mode === 'budget' && plan.type && plan.count ? upkeepSuffix(BUILDINGS[plan.type], plan.count) : '';
    const price = plan.bad && upkeep ? `${fmtMoney(plan.cost)}${upkeep}: not enough money` : plan.label + upkeep;
    this.setText('cursor', el, [price, nearby].filter(Boolean).join('\n'));
    el.dataset.bad = plan.bad ? '1' : '';
    el.classList.remove('hidden');
    const left = screen.x > innerWidth / 2;
    el.style.left = (screen.x + (left ? -18 : 18)) + 'px';
    el.style.top = Math.max(8, Math.min(screen.y + 14, this.cursorBottom - el.offsetHeight)) + 'px';
    el.style.transform = left ? 'translateX(-100%)' : '';
  }

  // ---- Data views ------------------------------------------------------------

  happinessLegend() {
    const sim = this.game.sim;
    const hint = !sim.figures.cap ? 'Build homes to see their colors.'
      : !sim.tick ? 'Start the clock to see local differences.' : '';
    const el = this.$('happyHint');
    if (el && el.textContent !== hint) el.textContent = hint;
  }

  onOverlayChanged() {
    this.statisticsMap = null;
    const id = this.game.overlay, o = OVERLAYS.find(x => x.id === id) || OVERLAYS[0], on = id !== 'none';
    const db = this.$('btnData');
    db.classList.toggle('active', on);
    db.querySelector('.label').textContent = on ? o.name.replace(' cover', '') : 'Data';
    const lg = this.$('legend');
    lg.classList.toggle('hidden', !on);
    if (on) {
      const ends = OVERLAY_ENDS[id] || ['Low', 'High'];
      const title = id === 'happy' ? 'Happiness by home' : o.name;
      lg.innerHTML = `<b>${escapeHtml(title)}</b><i class="lg-bar" style="background:${overlayGradient(id)}"></i>` +
        `<span class="lg-ends"><span>${ends[0]}</span><span>${ends[1]}</span></span>` +
        (id === 'happy' ? '<span id="happyHint"></span>' : '');
      if (id === 'happy') this.happinessLegend();
    }
    this.refreshFlyout();
  }

  // ---- Controls and menu -----------------------------------------------

  buildControls() {
    const speeds = this.$('speedButtons');
    const names = ['pause', 'play', 'fast', 'faster'];
    const labels = ['Pause (Space)', 'Normal speed', 'Fast (2\u00d7)', 'Fastest (4\u00d7)'];
    names.forEach((n, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'icon-btn';
      b.dataset.speed = i;
      b.title = labels[i];
      b.setAttribute('aria-label', labels[i]);
      b.innerHTML = svgIcon(n);
      b.addEventListener('click', () => { this.game.setSpeed(i); this.game.sfx.play('click'); });
      speeds.appendChild(b);
    });
    this.$('btnRotL').innerHTML = svgIcon('rotl');
    this.$('btnRotR').innerHTML = svgIcon('rotr');
    this.$('btnUndo').innerHTML = svgIcon('undo');
    this.$('btnRedo').innerHTML = svgIcon('redo');
    this.$('btnMenu').innerHTML = svgIcon('menu');
    this.$('btnRotL').addEventListener('click', () => { this.game.rotate(-1); this.game.sfx.play('click'); });
    this.$('btnRotR').addEventListener('click', () => { this.game.rotate(1); this.game.sfx.play('click'); });
    this.$('btnUndo').addEventListener('click', () => this.game.undo());
    this.$('btnRedo').addEventListener('click', () => this.game.redo());
    this.$('btnMenu').addEventListener('click', (e) => { e.stopPropagation(); this.toggleMenu(); });
  }

  onSpeedChanged() {
    for (const b of this.$('speedButtons').children) b.classList.toggle('active', +b.dataset.speed === this.game.speedIndex);
  }

  onViewRotated() {
    if (this.game.settings.minimap) this.drawMinimap(true);
  }

  /** @param {keyof typeof ICONS} icon @param {string} label @param {() => void} action */
  addMenuItem(icon, label, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menu-item';
    b.innerHTML = svgIcon(icon) + `<span>${escapeHtml(label)}</span>`;
    b.addEventListener('click', () => { this.toggleMenu(false); action(); });
    this.$('menu').appendChild(b);
    return b;
  }

  buildMenu() {
    const menu = this.$('menu');
    this.addMenuItem('plus', 'New city\u2026', () => this.openModal('newcity'));
    this.addMenuItem('save', 'Save now', () => this.game.saveNow());
    this.addMenuItem('camera', 'Screenshot', () => this.game.screenshot());
    addGuideMenu(this, { svgIcon, toolCostText, overlayEnds: OVERLAY_ENDS, reactions: streetReactions,
      openStats: tab => this.openCityStatistics(tab) });
    menu.appendChild(Object.assign(document.createElement('div'), { className: 'menu-sep' }));
    const toggles = [['grid', 'Grid lines (G)'], ['dayNight', 'Day & night cycle'], ['fires', 'Fires'], ['oddEvents', 'Odd events'],
      ['sound', 'Sound effects', 'sfxLevel'], ['music', 'Music (M)', 'musicLevel'], ['minimap', 'Minimap']];
    for (const [key, label, volume] of toggles) {
      const l = document.createElement('label');
      l.className = 'menu-toggle';
      l.innerHTML = `<span>${label}</span><input type="checkbox" data-setting="${key}"><i class="switch"></i>`;
      l.querySelector('input').addEventListener('change', (e) => this.game.setSetting(key, e.target.checked));
      menu.appendChild(l);
      if (volume) menu.appendChild(this.buildVolume(volume, key, key === 'sound' ? 'Sound effects volume' : 'Music volume'));
      if (key === 'music') menu.appendChild(buildSongPicker(this.game.music, svgIcon));
    }
  }

  // A volume slider under its on/off switch. Dragging changes the level at once; letting go saves
  // it and, for sound effects, plays one so the new level can be heard.
  buildVolume(key, sw, name) {
    const row = document.createElement('div');
    row.className = 'menu-volume';
    row.dataset.volume = key;
    row.dataset.switch = sw;
    row.innerHTML = `${svgIcon('volume')}<input type="range" min="0" max="100" step="5" aria-label="${name}"><output aria-hidden="true"></output>`;
    const input = row.querySelector('input'), out = row.querySelector('output');
    input.addEventListener('input', () => { this.game.setVolume(key, input.value, false); out.textContent = `${input.value}%`; });
    input.addEventListener('change', () => {
      this.game.setVolume(key, input.value, true);
      if (key === 'sfxLevel') this.game.sfx.play('place');
    });
    if (key === 'musicLevel' && this.game.music.fixedVolume) row.classList.add('hidden');
    return row;
  }

  onMusicChanged() {
    updateSongControls(this);
  }

  toggleMenu(force) {
    const menu = this.$('menu');
    const open = force === undefined ? menu.classList.contains('hidden') : force;
    if (open) this.closeFlyout();
    menu.classList.toggle('hidden', !open);
    this.$('btnMenu').setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  applySettings() {
    const s = this.game.settings;
    for (const input of this.$('menu').querySelectorAll('input[data-setting]')) input.checked = !!s[input.dataset.setting];
    for (const row of this.$('menu').querySelectorAll('.menu-volume')) {
      const input = row.querySelector('input'), on = !!s[row.dataset.switch], value = s[row.dataset.volume];
      input.value = value;
      input.disabled = !on;
      row.querySelector('output').textContent = `${value}%`;
      row.classList.toggle('off', !on);
    }
    this.onMusicChanged();
    this.$('minimapPanel').classList.toggle('hidden', !s.minimap);
    if (s.minimap) this.drawMinimap(true);
  }

  toast(msg, kind) {
    this.news.notify(msg, kind);
    const box = this.$('toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 2600);
  }

  // The town records the trade before the trip begins. Keep only a visual
  // notice here, never a second grant or a timer that changes a saved town.
  queueTrade(event) {
    const report = tradeNotice(event, tradeItem);
    const site = this.game.world.buildings.get(report.siteId);
    this.pendingTrades.set(event.item.id, { report, site, type: site.type });
  }

  // Announce the grant with its own flock, not before the transformation is visible.
  noteStudioRelease(siteId, song) {
    for (const trade of this.pendingTrades.values()) {
      if (trade.site.id === siteId && BUILDINGS[trade.type].outcome === 'studio') trade.song = song;
    }
  }

  clearFarmNotices() {
    this.pendingTrades.clear();
    this.showingRelease = false;
    this.dismissTradeNotice();
  }

  // Opening News can dismiss the ordinary slip, never a pending trip or
  // the Studio's announcement (the report doesn't know which song it earned).
  dismissTradeNotice() {
    if (this.showingRelease) return;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
    this.$('farmNotice').replaceChildren();
  }

  revealTrade() {
    const game = this.game;
    if (!this.pendingTrades.size || game.modalOpen) return;
    // Log every return immediately, even with the bell open. Share one
    // picture per burst and give a new recording first claim on it.
    let picture;
    for (const [id, trade] of this.pendingTrades) {
      const { site, report, type, song } = trade;
      if (game.world.buildings.get(site.id) !== site) { this.pendingTrades.delete(id); continue; }
      if (game.farms.awaitingReveal(site.id)) continue;
      this.pendingTrades.delete(id);
      const def = BUILDINGS[type], changed = def.kind === 'outcome';
      if (changed && def.outcome === 'lab') game.sfx.play('lab');
      this.news.notify([changed ? def.name : report.title, changed ? `Last trade: ${report.title}` : report.source,
        song && `Unlocked: ${song.name} \u00b7 ${song.genre}`].filter(Boolean).join(' \u00b7 '), 'trade', report);
      if (!picture || song || (changed && !picture.song)) picture = trade;
    }
    if (!picture || this.news.coversNotice() || this.showingRelease) return;
    const { type, report, song } = picture, def = BUILDINGS[type], changed = def.kind === 'outcome';
    if (this.noticeTimer !== null && !changed) return;
    clearTimeout(this.noticeTimer);
    const box = this.$('farmNotice');
    const image = changed ? this.thumb(type) : this.tradePicture(report.icon);
    const source = changed ? 'Sheep Farm transformed' : report.source;
    box.innerHTML = `<div class="panel farm-slip${changed ? ' farm-change' : ''}">
      <img alt="" src="${image}">
      <div><small>${escapeHtml(source)} \u00b7 ${dateOf(report)}</small>
      <strong>${escapeHtml(changed ? def.name : report.title)}</strong>
      <p>${escapeHtml(changed ? def.notice : report.note)}</p>
      ${song ? `<b>Unlocked: ${escapeHtml(song.name)} \u00b7 ${escapeHtml(song.genre)}</b>` : ''}
      ${changed ? `<b>Last trade: ${escapeHtml(report.title)}</b>` : ''}</div></div>`;
    this.showingRelease = !!song;
    this.noticeTimer = setTimeout(() => {
      box.replaceChildren();
      this.noticeTimer = null;
      this.showingRelease = false;
    }, changed ? 8000 : 5800);
  }

  updateFarmDetails(b, def) {
    const stage = b.farm?.stage, count = (b.farm?.receipts ?? b.tradeHistory).length;
    const key = `${b.id}:${b.type}:${stage}:${count}`;
    if (this.shown.farm === key) return;
    this.shown.farm = key;
    const records = barn(b, tradeItem);
    const converted = def.kind === 'outcome';
    let html = '';
    if (converted) {
      html = `<div class="farm-conversion"><b>${dateOf(records[0])}</b><p>${escapeHtml(def.notice)}</p></div>`;
    } else {
      this.$('inspector').querySelector('.insp-thumb').src = this.growthThumb(def, stage);
      html = '<ol class="farm-growth" aria-label="Growth">' + ['New plot', 'Growing', 'Grown'].map((name, i) =>
        `<li${stage === i ? ' aria-current="step"' : ''}><img src="${this.growthThumb(def, i)}" alt="">${name}</li>`).join('') + '</ol>';
    }
    if (converted || def.focus === 'sheep') {
      const total = count ? `${count} ${count === 1 ? 'item' : 'items'}` : 'Empty';
      html += `<section class="farm-barn"><h3>${converted ? 'Last trades' : 'Barn'}<small>${total}</small></h3>`;
      if (!count) html += '<p>The flock brings its finds here automatically.</p>';
      for (const r of records) html += `<div class="farm-slip"><img src="${this.tradePicture(r.icon)}" alt="">
        <div><small>${escapeHtml(r.source)} \u00b7 ${dateOf(r)}</small>
        <strong>${escapeHtml(r.title)}</strong><p>${escapeHtml(r.note)}</p></div></div>`;
      html += '</section>';
    }
    this.$('farmDetails').innerHTML = html;
  }

  // ---- Inspector -------------------------------------------------------

  showInspector(b) {
    this.statisticsMap = null;
    const panel = this.$('inspector');
    if (!b) {
      panel.classList.add('hidden');
      this.inspected = null;
      this.updateTax = null;
      panel.replaceChildren();
      this.news.camera.layout();
      return;
    }
    const def = BUILDINGS[b.type], card = buildingCard(def), ruins = b.type === BT.RUINS;
    const converted = def.kind === 'outcome', farm = def.kind === 'farm' || converted;
    const house = b.type === BT.HOUSE && !!b.house;
    const subtitle = ruins ? `Burned-down ${(BUILDINGS[b.variant] || def).name}`
      : converted || isPlot(def) ? `${converted ? 'Formerly Sheep Farm' : GROUPS.farms.name} \u00b7 ${FARM_SIZES[b.size]} ${card.size}`
      : farm ? `${GROUPS.farms.name} \u00b7 ${card.size}`
      : `${card.menu} \u00b7 ${card.pollution}`;
    const description = converted && def.outcome === 'studio' && this.game.music.playlist.length === MUSIC_TRACKS.length
      ? 'All available songs are unlocked.' : card.does;
    this.inspected = b.id;
    this.inspectedType = b.type;
    panel.innerHTML = `
      <div class="insp-head">
        <img class="insp-thumb" alt="" src="${this.thumb(b.type)}">
        <div><div class="insp-title">${escapeHtml(card.name)}</div><div class="insp-sub" id="inspSub">${escapeHtml(subtitle)}</div></div>
        <button type="button" class="icon-btn" id="inspClose" aria-label="Close inspector">${svgIcon('close')}</button>
      </div>
      <div class="insp-body">
        <div id="inspDoes">${escapeHtml(description)}</div>
        ${farm ? '<div id="farmDetails"></div>' : ''}
        ${house ? '<ol class="house-levels" id="houseLevels" aria-label="Levels"></ol><section class="house-growth" id="houseGrowth" aria-label="Growth"></section>' : ''}
        <div id="inspRows"></div>
        <div id="inspFactors" class="factors"></div>
        <div class="insp-note" id="inspNote"></div>
        ${!def.group ? '' : `<div class="insp-footer">${escapeHtml(card.build)}
          <div>${card.price} to build${def.upkeep ? '' : ` \u00b7 ${card.upkeep}`}</div></div>`}
        <button type="button" class="danger" id="inspDemolish">${svgIcon('trash')}<span>${ruins ? 'Clear ruins' : 'Demolish'}</span></button>
      </div>`;
    panel.classList.remove('hidden');
    this.updateTax = mountTownTax(this, b);
    this.news.inspectorOpened();
    this.$('inspClose').addEventListener('click', () => this.game.select(0));
    this.$('inspDemolish').addEventListener('click', () => this.game.demolishSelected());
    this.shown.insp = null;
    this.shown.farm = null;
    this.shown.house = null;
    this.shown.growth = null;
    this.updateInspector();
  }

  // The picture, subtitle and level steps change only when the House changes level.
  updateHouseLevel(b, view) {
    const style = houseStyle(b, this.game), key = `${b.id}:${b.house.level}:${style}`;
    if (this.shown.house === key) return;
    this.shown.house = key;
    this.$('inspector').querySelector('.insp-thumb').src = this.houseThumb(b.house.level, style);
    this.$('inspSub').textContent = `${buildingCard(BUILDINGS[b.type]).category} \u00b7 ${view.level}`;
    this.$('houseLevels').innerHTML = view.steps.map(s => `<li${s.current ? ' aria-current="step"' : ''}>` +
      `<img src="${this.houseThumb(s.level, style)}" alt="">${escapeHtml(s.name)}</li>`).join('');
  }

  updateInspector() {
    const game = this.game, b = game.selectedBuilding();
    if (!b) { this.showInspector(null); return; }
    if (b.id === this.inspected && b.type !== this.inspectedType && (b.farm || b.tradeHistory) && game.farms.awaitingReveal(b.id)) return;
    if (b.id !== this.inspected || b.type !== this.inspectedType) { this.showInspector(b); return; }
    const def = BUILDINGS[b.type], figures = game.sim.figures, net = networkOf(figures, b);
    const split = activeNetworks(figures) > 1;
    this.updateTax?.();
    if (def.kind === 'farm' || def.kind === 'outcome') this.updateFarmDetails(b, def);
    const operation = inspectorOperation(game.town, b);
    const rows = [];
    let factors = [], house = null;
    const bar = (v, max, cls) => `<div class="meter${cls ? ' ' + cls : ''}"><i style="width:${max ? Math.round(100 * clamp(v / max, 0, 1)) : 0}%"></i></div>`;
    if (def.kind === 'res') {
      const capacity = residentCapacity(b), happy = game.sim.happiness(b);
      rows.push(['Residents', `${b.occ} / ${capacity}`, bar(b.occ, capacity)]);
      rows.push(['Happiness', `${Math.round(happy)}%`, bar(happy, 100)]);
    } else if (def.jobs) {
      rows.push(['Workers', `${b.occ} / ${def.jobs}`, bar(b.occ, def.jobs)]);
    }
    if (operation) for (const [name, reading] of operation.facts) rows.push([name, reading, '']);
    if (def.kind === 'farm') {
      const bees = game.sim.pollinated.has(b.id), current = farmFood(b, net?.fill ?? 0, bees);
      const capacity = Math.round(farmCapacity(def) * (bees ? BEE_HARVEST : 1));
      rows.push(['Residents fed', `${current} / ${capacity}${bees ? ' (with bees)' : ''}`, bar(current, capacity)]);
      const progress = farmProgress(game.town, b);
      if (progress.monthsToMature) {
        const left = progress.monthsToNextStage;
        rows.push(['Working months', `${progress.grownMonths} / ${progress.matureMonths}`,
          bar(progress.grownMonths, progress.matureMonths)]);
        rows.push([progress.stage ? 'Full harvest' : 'First harvest',
          progress.working ? `In ${left} ${left === 1 ? 'month' : 'months'}` : 'Growth on hold', '']);
      } else if (progress.trade) {
        const { working, due, tradeIn, hasPartner } = progress.trade;
        const next = !working ? 'Trading on hold' : !hasPartner && due ? 'Waiting for a partner'
          : due ? 'At month-end' : `In ${tradeIn} working months`;
        rows.push(['Next trade', next, '']);
      }
      if (def.focus === 'livestock' && (b.farm.stage === 2 || b.farm.legacyHerd)) this.$('inspDoes').textContent = 'A mixed herd. The land stays a farm.';
    }
    if (def.kind === 'service') {
      const name = b.type === BT.FIRE ? 'Fire engines out' : 'Patrol cars out';
      const out = game.cars.outFrom(b.id);
      const limit = b.road && !b.fire && b.occ ? dispatchLimit(b) : 0;
      // Vehicles sent before the staff changed can still be returning.
      rows.push([name, limit && out <= limit ? `${out} / ${limit}` : String(out), '']);
    }
    if (def.kind === 'res' || def.kind === 'com' || def.kind === 'ind') {
      rows.push(['Crime', b.crime < 0.15 ? 'Low' : (b.crime < HIGH_CRIME ? 'Moderate' : 'High'), bar(b.crime, 1, 'bad')]);
    }
    if (b.fire > 0) {
      const ruin = game.fires.ruinAt(b);
      rows.push(['Fire damage', `${Math.round(100 * Math.min(1, b.burn / ruin))}%`, bar(b.burn, ruin, 'bad')]);
    }
    const taxes = siteTaxes(game.town, b);
    if (taxes !== undefined) rows.push(['Taxes', `${taxText(taxes)}/mo`, '']);
    if (def.upkeep) rows.push(['Upkeep', `${fmtMoney(def.upkeep)}/mo`, '']);
    if (net && (def.residents || def.jobs)) rows.push(['On its roads', networkText(net), '']);
    if (def.kind === 'res') {
      const f = game.sim.factorsFor(b), progress = houseProgress(game.town, b);
      factors = happinessChips(b, f, net);
      for (const { label, tone, sign, magnitude } of civicEffects(game.town, b)) factors.push([tone, `${sign} ${magnitude} ${label}`]);
      if (progress) {
        house = houseView(progress, b, {
          split, jobsShort: net ? jobShortfall(net) : 0,
          shopsNearby: game.sim.hasRetailSite(b), parkNearby: Math.round(POINTS.park * f.park) > 0,
          temporaryDip: visitChange(game.town, b) < 0,
        }, game.mode);
        this.updateHouseLevel(b, house);
        // Its own key, so the live region rereads the growth text only when that text changes.
        const growth = houseGrowthHtml(house);
        if (this.shown.growth !== growth) this.$('houseGrowth').innerHTML = this.shown.growth = growth;
      }
    } else if (def.needsRoad) factors.push(b.road ? ['good', 'Road access'] : ['bad', 'No road access']);
    // A House's growth advice already covers a missing road or jobs.
    const advice = game.fires.status(b) || (house?.coversNote ? '' : operation?.advice ||
      (operation?.skipHiring ? '' : localNote(b, net, split)));
    const note = [advice, operation?.forecast ? OPERATION_TEXT.forecast : ''].filter(Boolean).join(' ');
    const html = JSON.stringify([rows, factors, note]);
    if (this.shown.insp === html) return;
    this.shown.insp = html;
    this.$('inspRows').innerHTML = rows.map(([k, v, m]) => `<div class="insp-row"><span>${escapeHtml(k)}</span><b>${escapeHtml(v)}</b></div>${m}`).join('');
    this.$('inspFactors').innerHTML = factors.map(([cls, t]) => `<span class="chip ${cls}">${escapeHtml(t)}</span>`).join('');
    const noteEl = this.$('inspNote');
    noteEl.textContent = note;
    noteEl.dataset.alert = b.fire > 0 ? '1' : '';
  }

  // ---- Minimap ---------------------------------------------------------

  setupMinimap() {
    const mm = this.$('minimap');
    this.mmW = 200; this.mmH = 112;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    mm.width = this.mmW * dpr; mm.height = this.mmH * dpr;
    mm.style.width = this.mmW + 'px'; mm.style.height = this.mmH + 'px';
    this.mmDpr = dpr;
    const jump = (e) => {
      const rect = mm.getBoundingClientRect(), r = this.game.renderer;
      const n = this.game.world.n, g = this.mmGeom(n);
      const U = (e.clientX - rect.left - this.mmW / 2) / (g.s / 2), V = (e.clientY - rect.top - g.offY) / (g.s / 4);
      const a = (U + V) / 2, b = (V - U) / 2;
      r.centerOn(clamp(unrotX(r.rot, n, a, b), 0, n), clamp(unrotY(r.rot, n, a, b), 0, n));
      r.clampCamera();
    };
    mm.addEventListener('pointerdown', (e) => { mm.setPointerCapture(e.pointerId); jump(e); });
    mm.addEventListener('pointermove', (e) => { if (e.buttons) jump(e); });
  }

  mmGeom(n) {
    const s = Math.min((this.mmW - 10) / n, (this.mmH - 10) * 2 / n);
    return { s, offY: (this.mmH - n * s / 2) / 2 };
  }

  // One pixel per tile, laid out in view coordinates so the minimap turns with the camera.
  // Higher ground is drawn lighter.
  rebuildMinimapImage() {
    const world = this.game.world, n = world.n, m = n + 1, h = world.h, rot = this.game.renderer.rot;
    const off = this.mmOff;
    if (off.width !== n) { off.width = n; off.height = n; }
    const g = off.getContext('2d');
    const img = g.createImageData(n, n), data = img.data;
    const kindCol = {
      res: [104, 196, 92], com: [80, 150, 230], ind: [226, 190, 70], park: [60, 160, 80], civic: [236, 110, 100],
      service: [160, 130, 230], ruins: [96, 86, 80], farm: hexRgb(GROUPS.farms.color), outcome: [243, 155, 112],
    };
    for (let vb = 0; vb < n; vb++) {
      for (let va = 0; va < n; va++) {
        const x = unrotRectX(rot, n, va, vb, 1), y = unrotRectY(rot, n, va, vb, 1), i = y * n + x;
        const id = world.bld[i];
        let c, f = 1;
        if (id) c = kindCol[BUILDINGS[world.buildings.get(id).type].kind] || [200, 200, 200];
        else if (world.road[i]) c = [96, 100, 108];
        else if (world.terrain[i] === TERRAIN.WATER) c = hexRgb(WATER_COLORS[Math.min(3, Math.max(0, world.waterDist[i] - 1))]);
        else {
          if (world.terrain[i] === TERRAIN.SAND) c = hexRgb(SAND_COLORS[0]);
          else if (isTreeDeco(world.deco[i])) c = [70, 130, 60];
          else if (isRockDeco(world.deco[i])) c = [150, 150, 140];
          else c = hexRgb(GRASS_COLORS[world.shade[i]]);
          const k = y * m + x;
          f = 0.9 + 0.035 * Math.max(h[k], h[k + 1], h[k + m], h[k + m + 1]);
        }
        const o = (vb * n + va) * 4;
        data[o] = c[0] * f; data[o + 1] = c[1] * f; data[o + 2] = c[2] * f; data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }

  drawMinimap(force) {
    const game = this.game, world = game.world, r = game.renderer;
    if (!world) return;
    if (force || this.mmVersion !== world.version || this.mmRot !== r.rot) {
      this.rebuildMinimapImage();
      this.mmVersion = world.version;
      this.mmRot = r.rot;
    }
    const ctx = this.$('minimap').getContext('2d'), d = this.mmDpr, n = world.n, g = this.mmGeom(n);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.mmW * d, this.mmH * d);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(g.s / 2 * d, g.s / 4 * d, -g.s / 2 * d, g.s / 4 * d, this.mmW / 2 * d, g.offY * d);
    ctx.drawImage(this.mmOff, 0, 0);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const pts = [[0, 0], [r.w, 0], [r.w, r.h], [0, r.h]].map(([sx, sy]) => {
      const p = r.toWorld(sx, sy), a = rotX(r.rot, n, p.x, p.y), b = rotY(r.rot, n, p.x, p.y);
      return [this.mmW / 2 + (a - b) * g.s / 2, g.offY + (a + b) * g.s / 4];
    });
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();
  }

  // ---- Dialogs -----------------------------------------------------------

  /** @param {import('./guide-copy.ts').StatsTabId} tab @param {HTMLElement | null} [returnFocus] */
  openCityStatistics(tab, returnFocus = null) {
    openCityStatistics(this, tab, returnFocus, svgIcon);
  }

  /** @param {import('./resident-page.ts').MapSpot} spot */
  showStatisticsSite(spot) {
    this.closeModal();
    this.game.setOverlay(OVERLAYS.some(o => o.id === spot.overlay) ? spot.overlay : 'none');
    this.game.jumpToNews(spot);
    this.statisticsMap = statisticsMarks(this.game.world, spot, this.game.selectedId);
  }

  openModal(kind) {
    if (kind === 'help') return openHelp(this);
    this.openContentDialog(kind, dlg => {
      if (kind === 'welcome') dlg.innerHTML = this.welcomeHtml();
      else if (kind === 'kept') dlg.innerHTML = this.keptHtml();
      else if (kind === 'returning') dlg.innerHTML = this.returningHtml();
      else if (kind === 'newcity') {
        dlg.innerHTML = this.newCityHtml();
        this.bindNewCity(dlg);
      }
    });
  }

  /**
   * Mount into the empty dialog and optionally return its initial focus target.
   * Without one, focus the top of the dialog, not a button below the fold.
   * @param {string} kind
   * @param {(dialog: HTMLElement) => HTMLElement | null | void} mount
   * @param {HTMLElement | null} [returnFocus]
   */
  openContentDialog(kind, mount, returnFocus = null) {
    const modal = this.$('modal');
    let trigger = document.activeElement;
    if (modal.contains(trigger)) trigger = this.dialogReturnFocus;
    if (this.$('flyout').contains(trigger)) trigger = this.anchor;
    if (kind === 'newcity' || this.$('menu').contains(trigger)) trigger = this.$('btnMenu');
    this.dialogReturnFocus = returnFocus ?? (trigger === document.body ? null : trigger);
    this.closePopups(false);
    this.game.modalOpen = true;
    this.game.cancelDrag();
    this.game.input?.keys.clear();
    // A new root also retires panel-specific listeners, scroll state, classes and ARIA.
    const dlg = document.createElement('div');
    dlg.id = 'dialog';
    dlg.className = 'dialog panel';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.tabIndex = -1;
    dlg.dataset.kind = kind;
    modal.replaceChildren(dlg);
    let initial;
    try {
      initial = mount(dlg);
    } catch (error) {
      this.closeModal();
      throw error;
    }
    const heading = dlg.querySelector('h2');
    if (heading && !dlg.hasAttribute('aria-label') && !dlg.hasAttribute('aria-labelledby')) {
      heading.id ||= 'dialogTitle';
      dlg.setAttribute('aria-labelledby', heading.id);
    }
    if (!this.modalBackground) {
      this.modalBackground = [...document.body.children].filter(el => el !== modal && !el.inert && !el.matches('script, noscript'));
      for (const el of this.modalBackground) el.inert = true;
    }
    modal.classList.remove('hidden');
    dlg.querySelectorAll('[data-act="close"]').forEach(b => b.addEventListener('click', () => this.closeModal()));
    dlg.scrollTop = 0;
    if (initial instanceof HTMLElement && dlg.contains(initial)) {
      initial.focus({ preventScroll: true });
      if (document.activeElement === initial) return;
    }
    dlg.focus({ preventScroll: true });
  }

  closeModal() {
    const modal = this.$('modal');
    const target = this.dialogReturnFocus;
    this.dialogReturnFocus = null;
    modal.classList.add('hidden');
    if (this.modalBackground) for (const el of this.modalBackground) el.inert = false;
    this.modalBackground = null;
    this.game.modalOpen = false;
    if (target instanceof HTMLElement && target.isConnected && !modal.contains(target)) target.focus({ preventScroll: true });
    if (this.game.settings.sound) this.game.sfx.ensure();
  }

  welcomeHtml() {
    // Keep the short opening sentence of each First steps tip. The Guide has the rest.
    const tips = HELP_TOPICS.find(t => t.id === WELCOME.tips).sections.filter(s => s.kind === 'text')
      .map(s => `<li><b>${escapeHtml(s.heading)}.</b> ${escapeHtml(s.text.split(/(?<=\.) /, 1)[0])}</li>`).join('');
    const footer = keyParts(WELCOME.footer).map(p => p.key ? `<kbd>${escapeHtml(p.text)}</kbd>` : escapeHtml(p.text)).join('');
    return `
      <h2>${escapeHtml(fillGuide(WELCOME.title, { gameTitle: GAME_TITLE }))}</h2>
      <p>${escapeHtml(WELCOME.lead)}</p>
      <ul class="tips">${tips}</ul>
      <p class="muted">${footer}</p>
      <div class="actions"><button type="button" class="primary" data-act="close">${escapeHtml(WELCOME.start)}</button></div>`;
  }

  // At startup, when the saved city couldn't be opened: it is kept, and this town isn't saved over it.
  keptHtml() {
    const kept = this.game.slot.kept;
    const startAgain = 'To start saving again, start a new city from the menu: the old save is then set aside, not deleted.';
    const [title, text] = kept === 'newer'
      ? [`Your city was saved by a newer version of ${GAME_TITLE}`,
        'This version can\u2019t open it, so it\u2019s kept as it was, and this town won\u2019t be saved over it. To play it, open the newest version: reloading the page usually gets it.']
      : kept === 'unreadable'
        ? ['Your saved city couldn\u2019t be read', `The browser wouldn\u2019t let the game read it. It\u2019s kept as it was, and this town won\u2019t be saved over it. ${startAgain}`]
        : ['Your saved city couldn\u2019t be opened', `It may be damaged. It\u2019s kept as it was, and this town won\u2019t be saved over it. ${startAgain}`];
    return `
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(text)}</p>
      <div class="actions"><button type="button" class="primary" data-act="close">Play anyway</button></div>`;
  }

  // The first time a city opens with the buildings of save version 8. Its bill isn't what it was,
  // so say so while time stands still.
  returningHtml() {
    const { mode, sim: { figures: f } } = this.game, net = f.income - f.upkeep;
    const added = Object.values(BUILDINGS).filter(def => def.group && def.art >= BT.STOREFRONT).length;
    const balance = net < 0
      ? `Your city now loses ${fmtMoney(-net)} a month. Add homes or workplaces, or take down services you can spare.`
      : `Your city now makes ${fmtMoney(net)} a month, which may be less than before.`;
    return `
      <h2>Welcome back</h2>
      <p>There are ${fmtInt(added)} new buildings to place: homes, farms, businesses, services and public art. Some are ready now, and the rest arrive as your city grows.</p>
      ${mode === 'budget' ? `<p>Prices, taxes and running costs have changed too. ${balance}</p>` : ''}
      <div class="actions"><button type="button" class="primary" data-act="close">Carry on</button></div>`;
  }

  newCityHtml() {
    const seg = (field, options, value) => `<div class="seg" data-field="${field}">` +
      options.map(([v, label, sub]) => `<button type="button" data-value="${v}" class="${v === value ? 'on' : ''}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('') + '</div>';
    const g = this.game;
    const sizes = Object.entries(MAP_SIZES).map(([key, n]) => [key, key[0].toUpperCase() + key.slice(1), `${n}\u00d7${n}`]);
    return `
      <h2>New city</h2>
      <label class="field"><span>City name</span><input id="ncName" maxlength="24" value="${escapeHtml(g.cityName)}" autocomplete="off"></label>
      <div class="field"><span>Landscape</span>${seg('style', Object.entries(LANDSCAPES).map(([k, v]) => [k, v]), g.world.style)}</div>
      <div class="field"><span>Terrain</span>${seg('relief', Object.entries(RELIEF).map(([k, v]) => [k, v]), RELIEF[g.world.relief] ? g.world.relief : 'rolling')}</div>
      <div class="field"><span>Map size</span>${seg('size', sizes, Object.keys(MAP_SIZES).find(k => MAP_SIZES[k] === g.world.n) || 'medium')}</div>
      <div class="field"><span>Mode</span>${seg('mode', [['sandbox', 'Sandbox', 'Unlimited money'], ['budget', 'Budget', `Start with ${fmtMoney(START_FUNDS)}`]], g.mode)}</div>
      <label class="field"><span>Seed</span><span class="seed"><input id="ncSeed" inputmode="numeric" value="${Math.floor(Math.random() * 1e6)}" autocomplete="off"><button type="button" class="icon-btn" id="ncDice" aria-label="Random seed">${svgIcon('dice')}</button></span></label>
      <p class="muted">This replaces your current city.</p>
      <div class="actions"><button type="button" data-act="close">Cancel</button><button type="button" class="primary" id="ncCreate">Create city</button></div>`;
  }

  bindNewCity(dlg) {
    dlg.querySelectorAll('.seg').forEach(seg => {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      });
    });
    this.$('ncDice').addEventListener('click', () => { this.$('ncSeed').value = Math.floor(Math.random() * 1e6); });
    this.$('ncCreate').addEventListener('click', () => {
      const val = (f) => dlg.querySelector(`.seg[data-field="${f}"] .on`).dataset.value;
      const seedText = this.$('ncSeed').value.trim();
      let seed = parseInt(seedText, 10);
      if (!Number.isFinite(seed)) seed = [...seedText].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);
      const name = this.$('ncName').value.trim() || GAME_TITLE;
      this.closeModal();
      this.game.newCity({ name, size: val('size'), style: val('style'), relief: val('relief'), mode: val('mode'), seed: seed >>> 0 });
      this.toast(`Founded ${name}`);
    });
  }
}
