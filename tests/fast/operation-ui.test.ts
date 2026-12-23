import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import { observeCity } from '../../src/core/city-history.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { serviceUse } from '../../src/core/services.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { fmtMoney } from '../../src/core/util.js';
import { World } from '../../src/core/world.js';
import { buildingCard } from '../../src/ui/build-info.ts';
import { civicEffects } from '../../src/ui/inspector.ts';
import { inspectorOperation, operatingPay, siteName } from '../../src/ui/operation-info.ts';
import { OPERATION_LABELS as label, OPERATION_TEXT as text } from '../../src/ui/operations-copy.ts';
import { placementReading } from '../../src/ui/placement-effects.ts';
import { residentsPage, statisticsMarks, type MapSpot } from '../../src/ui/resident-page.ts';
import { financesPage } from '../../src/ui/statistics-pages.ts';
import { HIGHLIGHT_CAP } from '../../src/view/render.js';
import { civicTown } from './fixtures/civic.ts';
import { assertRules, findSite, meadowbank, twoNetworkTown, use } from './lib/towns.ts';

const plan = (town: Town, tool: string, x: number, y: number) =>
  town.plan({ tool, sx: x, sy: y, ex: x, ey: y }, true)!;
const inspect = (town: Town, b: Building) => new Map(inspectorOperation(town, b)!.facts);

test('a Stadium result crosses the year, fades by half and expires separately from the tax choice', () => {
  const { town, stadium, to } = civicTown();
  const home = town.world.buildingAt(22, 19);
  const result = to(22 * TICKS_PER_MONTH).last!;
  assert.equal(result.result, 'loss');
  assert.equal(inspect(town, stadium).get('Next kickoff'), 'Apr 2033');
  assert.ok(town.setTaxRate('low'));
  const chips = () => civicEffects(town, home).map(c => `${c.label} ${c.sign}${c.magnitude}`);
  assert.deepEqual(chips(), ['Low taxes +10', 'Match result \u22125']);
  to(23 * TICKS_PER_MONTH);
  assert.deepEqual(chips(), ['Low taxes +10', 'Match result \u22122.5']);
  const report = observeCity(town).report();
  assert.match(residentsPage(town, report, () => ''), /Low taxes \+10.*Match result \u22122\.5/s);
  to(24 * TICKS_PER_MONTH);
  assert.equal(inspect(town, stadium).get('Last match \u00b7 Oct 2032'), 'Loss');
  assert.deepEqual(chips(), ['Low taxes +10']);
});

test('the Cannery quote follows the working farm; the Casino enters the bill only after conversion', () => {
  const { town, plot, to, ledger } = meadowbank(119);
  to(TICKS_PER_MONTH);
  const before = town.toSave(), lot = plan(town, 'cannery', 8, 8);
  const preview = placementReading(town, lot)!;
  assert.ok(preview.hint.includes(siteName(town, plot().id)));
  assert.equal(placementReading(town, { ...lot }, preview), preview);
  assert.deepEqual(town.toSave(), before);
  assert.ok(use(town, 'cannery', 8, 8));
  const plant: Building = town.world.buildingAt(8, 8);
  const line = () => inspect(town, plant);
  assert.equal(line().get(label.partnerId), text.noPartner, 'no claim before hiring');
  assert.equal(line().get(label.income), '$0/mo');
  to(8 * TICKS_PER_MONTH - 1);
  assert.equal(line().get(label.partnerId), siteName(town, plot().id));
  const paired = town.sim.operations.get(plant.id)!;
  assert.ok(paired.income > 0 && paired.income < paired.potential);
  assert.equal(line().get(label.income), `${fmtMoney(paired.income)}/mo`);
  assert.equal(line().get(label.potential), `${fmtMoney(paired.potential)}/mo`);
  to(8 * TICKS_PER_MONTH);
  assert.equal(plot().type, BT.SHEEP_FARM_3);
  assert.equal(line().get(label.partnerId), text.noPartner);
  assert.ok(town.sim.operations.get(plant.id)!.potential < paired.potential);
  assert.ok(use(town, 'crop_farm_2', 11, 8));
  to(32 * TICKS_PER_MONTH);
  assert.equal(plot().type, BT.CASINO_3);
  const casino = operatingPay(town, plot())!;
  assert.equal(casino.income, BUILDINGS[BT.CASINO_3].income);
  assert.equal(inspect(town, plot()).get(label.income), `${fmtMoney(casino.income)}/mo`);
  assert.equal(inspect(town, plot()).has(label.potential), false);
  const funds = town.funds;
  to(33 * TICKS_PER_MONTH);
  const f = town.sim.figures;
  assert.equal(f.operatingIncome, town.sim.operations.get(plant.id)!.income + casino.income);
  assert.equal(town.funds - funds, f.income - f.upkeep);
  assert.equal(ledger.months.at(-1)!.net, town.funds - funds);
  const report = observeCity(town).report();
  assert.equal(report.months.at(-1)!.income, f.income);
  assert.match(financesPage(town, report), /Casino<\/th><td>1<\/td><td>\$100<\/td>/);
});

test('a road clinic, school, plaza and moving bus use their own catchments, not the whole Sandbox', () => {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'West End', mode: 'sandbox', size: 'small', style: 'island', relief: 'flat', seed: 243 });
  const area = findSite(town, 18, 8), x = area.x, y = area.y + 2;
  const at = (dx: number, dy: number): Building => town.world.buildingAt(x + dx, y + dy);
  assert.ok(use(town, 'road', x, y, x + 17, y));
  assert.ok(use(town, 'apartment', x, y - 1, x + 5, y - 1));
  assert.ok(use(town, 'office', x + 14, y - 2));
  assert.ok(use(town, 'road', x, y + 4, x + 17, y + 4));
  assert.ok(use(town, 'apartment', x + 2, y + 3));
  assert.ok(use(town, 'clinic', x + 1, y + 1));
  assert.ok(use(town, 'school', x + 4, y + 1));
  assert.ok(use(town, 'bus_depot', x + 8, y + 1));
  assert.ok(use(town, 'town_plaza', x + 6, y - 2));
  for (let i = 0; i < TICKS_PER_MONTH; i++) town.sim.step();
  const clinic = at(1, 1), school = at(4, 1), bus = at(8, 1), plaza = at(6, -2), other = at(2, 3);
  assert.ok(other.occ && !town.cars.riders);
  const preview = placementReading(town, plan(town, 'farmers_market', x + 11, y + 1))!;
  assert.doesNotMatch(preview.hint, /\$|Operating income/);
  assert.doesNotMatch(JSON.stringify(buildingCard(BUILDINGS[BT.FACTORY], town.mode).operations), /\$/);
  for (let i = 0; i < 50 && !town.cars.riders; i++) town.cars.update(0.1);
  const riders = town.cars.buses.get(bus.id)?.task.riders;
  assert.ok(riders > 0 && !serviceUse(town, bus.id)!.served, 'passengers boarded between ticks');
  assert.equal(inspect(town, bus).get('Riders now'), String(riders));
  assert.equal(inspect(town, bus).get('Seats/run'), String(serviceUse(town, bus.id)!.capacity));
  const call = serviceUse(town, clinic.id)!;
  const caller = town.world.buildings.get(call.partnerId!)!;
  const steps = Math.min(Math.abs(caller.x - clinic.x), Math.abs(caller.x - (clinic.x + 1)));
  assert.equal(inspect(town, clinic).get('Caller\u2019s home'),
    `${siteName(town, caller.id)} \u00b7 ${steps} road step${steps === 1 ? '' : 's'}`);
  assert.equal(inspect(town, clinic).has(label.partnerId), false);
  const before = town.toSave(), report = observeCity(town).report(), spots: MapSpot[] = [];
  const page = residentsPage(town, report, (_, spot) => { spots.push(spot); return ''; });
  assert.equal(page.match(/class="stats-topic"/g)?.length, 6);
  assert.match(page, /Places to meet.*Learning.*Clinic.*Transit/s);
  for (const b of [clinic, school, bus, plaza]) {
    assert.ok(serviceUse(town, b.id)!.reachable > 0);
    assert.equal(inspect(town, b).has(label.income), false);
    const spot = spots.find(s => s.siteId === b.id)!;
    assert.ok(spot.ids.includes(at(2, -1).id));
    if (b !== plaza) assert.ok(!spot.ids.includes(other.id), 'a close home across disconnected streets');
  }
  assert.doesNotMatch(financesPage(town, report), /Operating income|\$/);
  assert.deepEqual(town.toSave(), before);
  assertRules(town, undefined, 'service activity');
});

test('the jobs and smoke preview matches a paused edit, the overlay and recent Changes', () => {
  const { town, home } = twoNetworkTown();
  const { x, y } = home, history = observeCity(town);
  const preview = placementReading(town, plan(town, 'factory', x + 4, y + 2))!;
  assert.match(preview.hint, /80 jobs on these roads.*41 job seekers .* 0 jobs/s);
  assert.ok(use(town, 'factory', x + 4, y + 2));
  const report = history.report(), smoke = report.changes.find(c => c.kind === 'smoke')!;
  assert.ok(smoke.ids.length && !smoke.improved);
  for (const id of preview.effect.firstIds) {
    const b = town.world.buildings.get(id);
    assert.ok(town.sim.overlayValue('smoke', town.world.idx(b.x, b.y)) > 0);
  }
  const spots: MapSpot[] = [];
  const page = residentsPage(town, report, (_, spot) => { spots.push(spot); return ''; });
  assert.match(page, /What changed.*Smoke arrived.*City happiness/s);
  const change = spots[report.changes.indexOf(smoke)];
  assert.equal(change.overlay, 'smoke');
  assert.deepEqual(change.ids, smoke.ids);
  assert.ok(town.undo() && use(town, 'town_plaza', x + 4, y + 2));
  const plaza = town.world.buildingAt(x + 4, y + 2);
  assert.ok(serviceUse(town, plaza.id)!.served);
  assert.ok(!inspect(town, plaza).has(label.income) && !inspect(town, plaza).has(label.potential));
});

test('map marks put the selected site ahead of the renderer limit without highlighting a replacement', () => {
  const world = new World(48, 1, 'river');
  const sites: Building[] = Array.from({ length: HIGHLIGHT_CAP + 1 }, (_, i) =>
    world.addBuilding(BT.HOUSE, i % 48, Math.floor(i / 48), 0, 0));
  const b = sites.at(-1)!, spot = { x: b.x, y: b.y, siteId: b.id, ids: sites.map(s => s.id) };
  const marks = statisticsMarks(world, spot, b.id);
  assert.equal(marks.homeIds.size, sites.length);
  assert.equal([...marks.homeIds][0], b.id);
  world.removeBuilding(b.id);
  const replacement = world.addBuilding(BT.HOUSE, b.x, b.y, 0, 0);
  const revisited = statisticsMarks(world, spot, 0);
  assert.ok(!revisited.homeIds.has(b.id) && !revisited.homeIds.has(replacement.id));
});
