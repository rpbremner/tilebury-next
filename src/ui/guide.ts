import { BRIDGE_UPKEEP, BUILDINGS, ROAD_UPKEEP, TAX_PER_RESIDENT, TAX_PER_WORKER, TOOLS, TOOL_GROUPS, type Tool } from '../core/config.js';
import { POINTS } from '../core/effects.ts';
import { buildingCard, landscapeHint } from './build-info.ts';
import { houseHelp } from './house-inspector.ts';
import { taxText } from './inspector.ts';
import { escapeHtml, toolName } from './markup.ts';
import type { UI } from './ui.js';

export function addGuideMenu(ui: UI) {
  ui.addMenuItem('help', 'How to play', () => ui.openModal('help'));
}

// The menu and the H and ? shortcuts all open the same guide.
export function openHelp(ui: UI) {
  ui.openContentDialog('help', dlg => { dlg.innerHTML = helpHtml(); });
}

function helpHtml() {
  const row = (t: Tool) => {
    const card = t.building && buildingCard(BUILDINGS[t.building]);
    const detail = card ? `<b>${escapeHtml(card.facts)}</b><br>${card.size} \u00b7 ${card.price} \u00b7 ${card.upkeep} \u00b7 ${card.pollution}<br>${escapeHtml(card.does)}`
      : escapeHtml(landscapeHint(t.id, t.hint!));
    return `<tr><td>${escapeHtml(toolName(t))}</td><td>${t.key ? `<kbd>${t.key}</kbd>` : ''}</td><td>${detail}</td></tr>`;
  };
  const groups = [['tools', 'Tools']].concat(TOOL_GROUPS.map(g => [g.id, g.name]));
  const toolRows = groups.map(([id, title]) => `<tr class="grp"><td colspan="3">${escapeHtml(title)}</td></tr>` +
    TOOLS.filter(t => t.group === id).map(row).join('')).join('');
  return `
      <h2>How to play</h2>
      <table class="keys">
        <tr><td>Move the map</td><td colspan="2">Drag with the Select tool, right- or middle-drag, or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrow keys</td></tr>
        <tr><td>Zoom</td><td colspan="2">Mouse wheel, pinch, or <kbd>+</kbd> <kbd>\u2212</kbd></td></tr>
        <tr><td>Turn the view</td><td colspan="2"><kbd>Q</kbd> <kbd>E</kbd>, or the arrow buttons at the top</td></tr>
        <tr><td>Build</td><td colspan="2">Pick a tool, then click or drag on the map. On touch, tap a building to read its card, then tap the map once to close the menu and again to build. Right-click or <kbd>Esc</kbd> cancels.</td></tr>
        <tr><td>Data views</td><td colspan="2"><kbd>V</kbd> steps through traffic, crime, police and fire cover, and happiness</td></tr>
        <tr><td>Undo / redo</td><td colspan="2"><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> or <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd></td></tr>
        <tr><td>Pause</td><td colspan="2"><kbd>Space</kbd></td></tr>
        <tr><td>Grid lines</td><td colspan="2"><kbd>G</kbd></td></tr>
        <tr><td>Music</td><td colspan="2"><kbd>M</kbd> turns it on or off. Change songs and set the volumes in the menu</td></tr>
        <tr><td>News</td><td colspan="2">Open News in the menu to read recent reports. Choose Show on map to visit the site.</td></tr>
        <tr><td>Demolish selected</td><td colspan="2"><kbd>Delete</kbd> or <kbd>Backspace</kbd></td></tr>
        <tr><td>Help</td><td colspan="2"><kbd>H</kbd> or <kbd>?</kbd></td></tr>
      </table>
      <h3>Demand bars</h3>
      <p>Click a bar to open its menu. Above the line means the town wants more. Below it, the bar turns red.</p>
      <p><b>R</b> compares jobs with job seekers. Small towns get a head start. A higher bar and happier residents help homes fill up. If the bar turns red, add jobs on roads that serve homes.</p>
      <p><b>C</b> (shops and offices) and <b>I</b> (factories) compare jobs with population. These bars are guides only.</p>
      <p><b>Budget.</b> Monthly taxes start at ${taxText(TAX_PER_RESIDENT)} per resident and increase as Houses grow. Each worker pays ${taxText(TAX_PER_WORKER)}. Upkeep covers services, roads (${taxText(ROAD_UPKEEP)} per tile) and bridges (${taxText(BRIDGE_UPKEEP)} per tile).</p>
      <h3>Tools</h3>
      <table class="keys tools">${toolRows}</table>
      <h3>How the town grows</h3>
      <p><b>Jobs.</b> People can only work on their own road network. Select a building to check its local jobs and job seekers.</p>
      <p><b>Houses.</b> ${escapeHtml(houseHelp())}</p>
      <p><b>Farms.</b> Give a farm a road and workers to help it grow. Once grown, a Sheep Farm sends its flock out to trade. Select the farm to see the barn, or open News to find the latest trade. Eventually the farm becomes something else.</p>
      <p><b>Happiness.</b> Select a home to see what helps or hurts it. The meter takes a few moments to catch up. Nearby shopping adds up to ${POINTS.shop} points and civic pride up to ${POINTS.civic}.</p>
      <p><b>Pollution.</b> Output is measured at the source. Exposure drops with distance and adds up at each home. An exposure of 1 or more costs the maximum ${Math.abs(POINTS.poll)} happiness points.</p>
      <p><b>Traffic.</b> Residents drive to work, shops and parks by the quickest route, busiest at the morning and evening rush. Busy roads back up, and homes on jammed streets are less happy, so give traffic more than one way through.</p>
      <p><b>Crime</b> rises with crowding, joblessness and unhappiness. A police station cuts it nearby and sends patrols where it is worst.</p>
      <p><b>Fires</b> break out now and then, far less often near a fire station. Engines drive from the nearest station; a fire left burning brings the building down. You can turn fires off in the menu.</p>
      <p><b>Hills.</b> Roads follow the slope, and buildings need fairly level ground: use Raise, Lower and Level under Landscape. Your city saves automatically in this browser.</p>
      <div class="actions"><button type="button" class="primary" data-act="close">Got it</button></div>`;
}
