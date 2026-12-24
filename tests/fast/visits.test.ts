// The newer homes, farms, businesses and services (src/core/visits.ts, homes.ts): one rule each
// about what's around them, read off a street on an empty map.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, DISTRICT_TYPES } from '../../src/core/catalog.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { COACH_SEATS, residentCapacity } from '../../src/core/economy.ts';
import { homeNeeds, PICKY, previewHappiness, previewNeeds, roomShare } from '../../src/core/homes.ts';
import { placementImpact } from '../../src/core/local-effects.ts';
import { checkSave, SAVE_VERSION, type SavedTown } from '../../src/core/saves.ts';
import { programs, serviceLayout } from '../../src/core/service-access.ts';
import { Town, type Building, type Plan } from '../../src/core/town.ts';
import { TERRAIN } from '../../src/core/config.js';
import { World } from '../../src/core/world.js';
import { PAY, customersOf, darkness, isQuoted, planCulture, previewVisit, signalReach, visitUse, WISHES, type VisitUse } from '../../src/core/visits.ts';
import { demandInfo } from '../../src/ui/build-info.ts';
import { inspectorOperation } from '../../src/ui/operation-info.ts';
import { placementReading } from '../../src/ui/placement-effects.ts';
import { assertRules, budgetTown, use } from './lib/towns.ts';

const GROWN = { stage: 2, grownMonths: 8, tradeIn: 0, receipts: [] } as const;
const SEEDLING = { ...GROWN, stage: 0, grownMonths: 0 } as const;

// A long road across a flat, empty map that stops short of its edges. Buildings go down full.
function street(end = 40) {
  const { town, ledger } = budgetTown();
  town.settings.fires = town.settings.dayNight = false;
  const w = town.world = new World(64, 1, 'river');
  assert.ok(use(town, 'road', 2, 12, end, 12));
  const place = (type: number, x: number, y: number, occ?: number): Building => {
    assert.equal(w.canPlace(type, x, y), null, BUILDINGS[type].name);
    const def = BUILDINGS[type], b: Building = w.addBuilding(type, x, y, 0, occ ?? def.jobs ?? def.residents ?? 0);
    if (def.kind === 'farm') b.farm = { ...GROWN };
    return b;
  };
  const read = () => { town.sim.markDirty(); town.sim.recompute(); return town.sim.figures; };
  const at = (b: Building) => visitUse(town, b.id) as VisitUse;
  // Enough people to fill every job, out of reach of everything else.
  const crowd = (n = 4) => { for (let i = 0; i < n; i++) place(BT.TOWER, end - 2 - 3 * i, 13); };
  return { town, ledger, w, place, read, at, crowd };
}

test('a Diner feeds people at work nearby, and two of them share the same lunch crowd', () => {
  const { place, read, at, crowd } = street();
  crowd();
  const diner = place(BT.DINER, 6, 11), office = place(BT.OFFICE, 8, 10), lunches = 120 / programs[BT.DINER].group;
  read();
  assert.deepEqual([at(diner).reachable, at(diner).served, at(diner).income], [120, lunches, lunches * PAY.diner]);
  assert.equal(at(diner).rivals, undefined);

  const rival = place(BT.DINER, 4, 11);
  read();
  for (const b of [diner, rival]) assert.deepEqual([at(b).served, at(b).rivals], [lunches / 2, 1]);
  rival.occ = 0;
  read();
  assert.equal(at(diner).served, lunches, 'an empty Diner takes nobody\u2019s customers');
  office.occ = 0;
  read();
  assert.deepEqual([at(diner).state, at(diner).income], ['closed', 0]);
});

test('a Supermarket is shopping for a wide area and earns up to double on local food', () => {
  const { town, place, read, at, crowd } = street();
  crowd();
  const home = place(BT.APARTMENT, 6, 11), market = place(BT.SUPERMARKET, 12, 10);
  read();
  assert.ok(town.sim.hasShopping(home));
  const imported = at(market);
  assert.equal(imported.level, 0);
  assert.equal(imported.income, PAY.supermarket * imported.served);
  for (const x of [2, 4, 6, 8, 10]) place(BT.GREENHOUSE, x, 13);
  read();
  assert.ok(town.sim.figures.food.surplus > 0);
  assert.deepEqual([at(market).level, at(market).income], [1, 2 * PAY.supermarket * at(market).served]);
});

test('Storefront Apartments are a shop for as long as anyone lives upstairs', () => {
  const { town, place, read } = street();
  const home = place(BT.HOUSE, 6, 11), corner = place(BT.STOREFRONT, 8, 11);
  read();
  assert.ok(town.sim.hasShopping(home) && town.sim.hasShopping(corner));
  assert.equal(town.sim.figures.retailGap!.homes, 0);
  corner.occ = 0;
  read();
  assert.ok(!town.sim.hasShopping(home));
  corner.occ = 30;
  read();
  town.settings.fires = true;
  town.fires.ignite(corner);
  assert.ok(!town.sim.hasShopping(home), 'the shop shuts as soon as it catches fire');
  town.fires.putOut(corner);
  assert.ok(town.sim.hasShopping(home));
});

test('a Nightclub brings crime and a Movie Theater keeps some of it off the streets', () => {
  const crimeBy = (...venues: number[]) => {
    const { town, place, read, crowd } = street();
    crowd(1);
    place(BT.OFFICE, 30, 10);
    place(BT.OFFICE, 32, 10);
    const home = place(BT.APARTMENT, 9, 11);
    venues.forEach((type, i) => place(type, 6 - 2 * i, 10));
    read();
    for (let i = 0; i < 60; i++) town.sim.step();
    return town.sim.maps!.crime[town.sim.centre(home)];
  };
  const quiet = crimeBy(), club = crimeBy(BT.NIGHTCLUB), both = crimeBy(BT.NIGHTCLUB, BT.MOVIE_THEATER);
  assert.ok(club > quiet * 1.5, `${club} against ${quiet}`);
  assert.ok(both < club * 0.9, `${both} against ${club}`);
});

test('a Hotel counts each kind of attraction once, and hotels split them', () => {
  const { place, read, at, crowd } = street();
  crowd();
  const hotel = place(BT.HOTEL, 4, 9);
  read();
  assert.deepEqual([at(hotel).state, at(hotel).income], ['closed', 0], 'nothing to see');
  place(BT.CITY_MUSEUM, 8, 9);
  place(BT.CITY_MUSEUM, 12, 9);
  place(BT.MONUMENT, 16, 9);
  read();
  assert.deepEqual(at(hotel).sights, [BT.CITY_MUSEUM, BT.MONUMENT]);
  assert.equal(at(hotel).income, 2 * PAY.hotel);
  place(BT.HOTEL, 4, 13);
  read();
  assert.equal(at(hotel).income, PAY.hotel);
  const others = [8, 12, 16, 20].map(x => place(BT.HOTEL, x, 13));
  read();
  assert.equal(at(hotel).rivals, 5);
  assert.ok(others.every(b => at(b).income === 2 * PAY.hotel / 6), 'six hotels don\u2019t make two sights into twelve');
});

test('however many share a few customers, none are lost and none appear', () => {
  const { town, place, read, at, crowd } = street();
  crowd();
  place(BT.SHOP, 6, 11);
  const lunches = 8 / programs[BT.DINER].group, diners: Building[] = [];
  for (let n = 1; n <= 5; n++) {
    diners.push(place(BT.DINER, 6 + n, 11));
    const { operatingIncome } = read(), sold = diners.reduce((sum, b) => sum + at(b).served, 0);
    assert.ok(Math.abs(sold - lunches) < 1e-9, `${n} Diners sold ${sold}`);
    assert.ok(Math.abs(operatingIncome - lunches * PAY.diner) < 1e-9);
    assert.ok(diners.every(b => at(b).state !== 'closed'));
  }
  assert.ok(Number.isInteger(town.sim.figures.income), 'the city is still paid in whole dollars');
});

test('a place nobody would choose takes nobody else\u2019s customers', () => {
  const { town, w, place, read, at, crowd } = street(62);
  crowd(3);
  place(BT.APARTMENT, 16, 11);
  for (let x = 4; x < 16; x++) w.terrain[w.idx(x, 16)] = TERRAIN.WATER;
  const alone = (type: number, month: number, [x, y]: number[], [x2, y2]: number[], spoil: (b: Building) => void) => {
    town.month = month;
    const good = place(type, x, y), bad = place(type, x2, y2), { name } = BUILDINGS[type];
    read();
    const half = at(good).served;
    assert.ok(half > 0 && at(good).rivals === 1, name);
    spoil(bad);
    assert.deepEqual([at(good).served, at(good).rivals], [2 * half, undefined], `${name}: ${half} each`);
    for (const b of [good, bad]) w.removeBuilding(b.id);
  };
  alone(BT.CORN_MAZE, 8, [6, 8], [10, 8], b => { b.farm = { ...SEEDLING }; read(); });
  alone(BT.BOARDWALK, 6, [6, 13], [10, 13], b => { town.sim.maps!.poll[town.sim.centre(b)] = 1; town.sim.refresh(); });
  alone(BT.OBSERVATORY, 6, [6, 13], [24, 13], () => { for (const x of [20, 26]) place(BT.MALL, x, 13); read(); });
});

test('a Headquarters pays for each demand the city meets, and only once each', () => {
  const { place, read, at, crowd } = street(62);
  crowd(9);
  const hq = place(BT.HEADQUARTERS, 4, 8);
  read();
  assert.deepEqual([at(hq).wishes, at(hq).income], [[], 0]);
  let x = 9;
  for (const [wish, [type]] of Object.entries(WISHES)) {
    const size = BUILDINGS[type].size;
    place(type, x, 12 - size);
    x += size;
    if (wish === 'nights') place(BT.MOVIE_THEATER, 8, 13);
  }
  read();
  assert.equal(at(hq).wishes!.length, 8);
  assert.equal(at(hq).potential, 8 * PAY.headquarters);
});

test('a Gas Station follows the traffic at its door slowly, and splits it with the next one', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd();
  const pumps = place(BT.GAS_STATION, 6, 11);
  read();
  town.sim.step();
  assert.equal(at(pumps).served, 0);
  const jam = () => { town.sim.maps!.traffic[w.idx(6, 12)] = 8; };
  for (let i = 0; i < 10; i++) { jam(); town.sim.step(); }
  const early = at(pumps).served;
  assert.ok(early > 0 && early < 20, `${early} cars after ten ticks`);
  for (let i = 0; i < 90; i++) { jam(); town.sim.step(); }
  const usual = at(pumps).served;
  assert.ok(usual >= 34 && usual <= 40, `${usual} cars once the jam is usual`);
  place(BT.GAS_STATION, 8, 11);
  read();
  assert.equal(at(pumps).served, Math.round(at(pumps).reachable / 2));
});

test('a Gas Station keeps its usual traffic when the town is opened again', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd();
  const pumps = place(BT.GAS_STATION, 6, 11), other = place(BT.GAS_STATION, 20, 11);
  read();
  for (let i = 0; i < 6 * TICKS_PER_MONTH; i++) {
    for (const x of [6, 20]) town.sim.maps!.traffic[w.idx(x, 12)] = 8;
    town.sim.step();
  }
  town.sim.refresh();
  const income = at(pumps).income, total = town.sim.figures.income, saved: SavedTown = JSON.parse(JSON.stringify(town.toSave()));
  assert.ok(income > 30);
  const copy = new Town({ settings: town.settings });
  copy.fromSave(saved);
  assert.deepEqual([visitUse(copy, pumps.id)!.income, copy.sim.figures.income], [income, total]);
  assert.deepEqual(copy.toSave(), saved);
  for (let i = 0; i < TICKS_PER_MONTH; i++) copy.sim.step();
  assert.equal(visitUse(copy, pumps.id)!.income, income, 'empty streets on opening aren\u2019t a quiet month');
  for (let i = 0; i < 6 * TICKS_PER_MONTH; i++) copy.sim.step();
  assert.ok(visitUse(copy, pumps.id)!.income < income / 2, 'but a quiet half year is');

  // Opened every month with nobody driving past, it still finds out.
  let often = saved;
  for (let month = 0; month < 8; month++) {
    copy.fromSave(often);
    for (let i = 0; i < TICKS_PER_MONTH; i++) copy.sim.step();
    often = JSON.parse(JSON.stringify(copy.toSave()));
    copy.fromSave(often);
    assert.deepEqual(copy.toSave(), often);
  }
  assert.ok(visitUse(copy, pumps.id)!.income < income / 2);
  assert.throws(() => checkSave({ ...saved, emptied: saved.tick }), { kind: 'damaged' });

  w.removeBuilding(other.id);
  assert.deepEqual(town.toSave().pumps!.map(([id]) => id), [pumps.id], 'a save never lists one that has gone');
  for (const bad of [[], [[pumps.id, -1]], [[pumps.id, 1e308]], [[pumps.id, 1], [pumps.id, 1]], [[1e6, 1]], [[pumps.id]]]) {
    assert.throws(() => checkSave({ ...saved, pumps: bad }), { kind: 'damaged' }, JSON.stringify(bad));
  }
});

test('undoing a demolition brings a Gas Station back with its usual traffic', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd();
  const pumps = place(BT.GAS_STATION, 6, 11);
  read();
  for (let i = 0; i < 3 * TICKS_PER_MONTH; i++) { town.sim.maps!.traffic[w.idx(6, 12)] = 8; town.sim.step(); }
  town.sim.maps!.traffic.fill(0); // Nobody happens to be passing.
  town.sim.refresh();
  const { income } = at(pumps), { pumps: saved } = town.toSave();
  assert.ok(income > 30);
  assert.ok(town.demolish(pumps.id) && town.undo());
  assert.equal(at(pumps).income, income);
  assert.deepEqual(town.toSave().pumps, saved);
});

test('homes wait for what their people need, and the preview agrees before they are built', () => {
  const { town, place, read, crowd } = street();
  crowd();
  const homes: [type: number, needs: (readonly [type: number, share: number])[], alone: number][] = [
    [BT.COURTYARD, [[BT.SCHOOL, 0.75], [BT.LIBRARY, 1]], 0.5],
    [BT.RETIREMENT, [[BT.CLINIC, 1]], 0.3],
    [BT.COMMUTER_TOWER, [[BT.BUS_DEPOT, 1]], 0.25],
  ];
  for (const [type, providers, alone] of homes) {
    const b = place(type, 5, 13), size = BUILDINGS[type].size, added: Building[] = [];
    read();
    assert.equal(roomShare(town, b, 100), alone, BUILDINGS[type].name);
    for (const [provider, share] of providers) {
      added.push(place(provider, 5 + 3 * added.length, 12 - BUILDINGS[provider].size));
      read();
      assert.equal(roomShare(town, b, 100), share, `${BUILDINGS[type].name} with ${BUILDINGS[provider].name}`);
    }
    const needs = homeNeeds(town, b);
    town.world.removeBuilding(b.id);
    read();
    assert.deepEqual(previewNeeds(town, type, 5, 13), needs, `${BUILDINGS[type].name}, ${size}x${size}`);
    added[0].occ = 0; // Nobody works there now.
    read();
    assert.equal(previewNeeds(town, type, 5, 13)[0].met, false);
    for (const p of added) town.world.removeBuilding(p.id);
  }
  const tower = place(BT.PENTHOUSE, 5, 13);
  assert.deepEqual([60, 70, 77.5, 85, 100].map(h => roomShare(town, tower, h)), [0, 0, 0.5, 1, 1]);
  assert.equal(roomShare(town, { id: 0, type: BT.WATERFRONT }, 0), 1);
});

test('a ride has to go somewhere: to a second station, or to the edge of the map', () => {
  const { town, w, place, read, crowd } = street();
  crowd();
  const tower = place(BT.COMMUTER_TOWER, 5, 13);
  const ride = () => { read(); return homeNeeds(town, tower)[0].met; };
  place(BT.METRO_STATION, 5, 11);
  assert.equal(ride(), false, 'one station runs no trains');
  const there = place(BT.METRO_STATION, 20, 11);
  assert.equal(ride(), true);
  w.removeBuilding(there.id);
  place(BT.COACH_STATION, 8, 10);
  assert.equal(ride(), false, 'no way out of town');
  for (let x = 0; x < 2; x++) w.addRoad(x, 12);
  assert.equal(ride(), true);
});

test('nobody moves into a Penthouse Tower until its own happiness gets there', () => {
  const { town, w, place, read, crowd } = street();
  crowd();
  const tower = place(BT.PENTHOUSE, 8, 13, 0);
  for (const x of [6, 7, 8, 9, 10, 11]) place(BT.PARK, x, 15);
  for (const x of [7, 10]) for (const y of [13, 14]) place(BT.PARK, x, y);
  for (const x of [6, 11]) for (const y of [13, 14]) w.terrain[w.idx(x, y)] = TERRAIN.WATER;
  place(BT.MALL, 4, 9);
  place(BT.TOWNHALL, 8, 10);
  place(BT.POLICE, 10, 10);
  read();
  let empty = 0;
  for (let i = 0; i < 40; i++) {
    town.sim.step();
    if (tower.happy < PICKY.from) { assert.equal(tower.occ, 0); empty++; }
  }
  assert.ok(empty > 0 && tower.happy > PICKY.from && tower.occ > 0, `${tower.occ} people at ${tower.happy}`);
});

test('retired people neither look for work nor mind that there is none', () => {
  const { town, place, read } = street();
  const village = place(BT.RETIREMENT, 5, 13), flats = place(BT.APARTMENT, 8, 11);
  const f = read();
  assert.equal(f.labor, flats.occ * 0.55);
  assert.equal(f.residentTaxes, village.occ * BUILDINGS[BT.RETIREMENT].tax + flats.occ);
  assert.deepEqual([town.sim.jobless(village), town.sim.jobless(flats)], [0, 1]);
  assert.ok(previewHappiness(town, BT.RETIREMENT, 10, 13) > previewHappiness(town, BT.COURTYARD, 10, 13));
});

test('a Coach Station finds work out of town only for people with none here, and only from the edge', () => {
  const { town, w, place, read, at } = street();
  place(BT.TOWER, 5, 13);
  const shop = place(BT.SHOP, 9, 11), coaches = place(BT.COACH_STATION, 11, 10);
  let f = read();
  const jobless = f.unemp;
  assert.deepEqual([f.outside, at(coaches).served, at(coaches).bonus], [0, 0, false]);
  assert.ok(jobless > 0.8);
  for (let x = 0; x < 2; x++) w.addRoad(x, 12);
  f = read();
  assert.equal(f.outside, COACH_SEATS);
  assert.equal(at(coaches).served, COACH_SEATS);
  assert.ok(Math.abs(f.unemp - (f.labor - f.jobs - COACH_SEATS) / f.labor) < 1e-9);
  assert.equal(f.networks[0].fill, 1, 'the jobs here still come first');
  assert.ok(shop.occ > 0 && f.workers === f.jobs);
  assert.equal(f.workerTaxes, f.workers * 0.75, 'other towns tax the rest');

  // Coaches stop everywhere on their roads, not just at the station's own corner.
  const far = place(BT.APARTMENT, 38, 11), village = place(BT.RETIREMENT, 34, 13);
  read();
  const riders = customersOf(town, serviceLayout(town).sites.get(coaches.id)!);
  assert.deepEqual([riders.includes(far), riders.includes(village)], [true, false]);
});

test('coach seats count as jobs in the Homes advice, and a new station hires some of its own riders', () => {
  const { town, w, place, read, at } = street();
  for (let x = 0; x < 2; x++) w.addRoad(x, 12);
  place(BT.APARTMENT, 5, 11);
  place(BT.APARTMENT, 6, 11);
  read();
  assert.ok(demandInfo('r', town.sim.figures).shortOfJobs);
  const promise = previewVisit(town, { type: BT.COACH_STATION, x: 9, y: 10 }) as VisitUse;
  assert.equal(promise.reachable, 66 - 12);
  const coaches = place(BT.COACH_STATION, 9, 10), homes = demandInfo('r', read());
  assert.equal(at(coaches).reachable, promise.reachable);
  assert.deepEqual([homes.shortOfJobs, homes.numbers], [false, `Jobs 12 + ${COACH_SEATS} by coach \u00b7 Job seekers 66`]);

  // Cut off from everyone it drives, it has no seats to offer, though its staff haven't gone home yet.
  w.removeBuilding(coaches.id);
  const cut = place(BT.COACH_STATION, 2, 10);
  assert.equal(read().outside, COACH_SEATS);
  assert.ok(use(town, 'bulldoze', 4, 12, 4, 12));
  assert.deepEqual([read().outside, at(cut).capacity, town.sim.figures.unemp, cut.occ > 0], [0, 0, 1, true]);
});

test('trips between two Metro Stations go under the streets, but one station carries nobody', () => {
  const cars = (stations: number) => {
    const { town, place, read, at } = street();
    town.settings.oddEvents = false;
    for (const x of [3, 6]) place(BT.TOWER, x, 13);
    for (const x of [32, 34, 36]) place(BT.OFFICE, x, 13);
    const metro = [[4, 11], [34, 11]].slice(0, stations).map(([x, y]) => place(BT.METRO_STATION, x, y));
    read();
    let seen = 0;
    for (let i = 0; i < 400; i++) { town.update(0.1, 1); seen += town.cars.civilians; }
    return { seen, served: metro.map(b => at(b).served), riders: town.cars.riders };
  };
  const none = cars(0), one = cars(1), two = cars(2);
  assert.ok(none.seen > 1000);
  assert.deepEqual([one.served, one.riders, one.seen > none.seen * 0.9], [[0], 0, true]);
  assert.ok(two.served.every(n => n > 0) && two.riders > 0);
  assert.ok(two.seen < none.seen * 0.35, `${two.seen} against ${none.seen}`);
});

test('what is near one Metro Station is in reach of the others while both have staff', () => {
  const { town, w, place, read, at, crowd } = street(62);
  crowd(2);
  const theater = place(BT.MOVIE_THEATER, 5, 10), here = place(BT.APARTMENT, 9, 11), there = place(BT.APARTMENT, 40, 11);
  const clinic = place(BT.CLINIC, 11, 10), school = place(BT.SCHOOL, 3, 13);
  const stations = [place(BT.METRO_STATION, 3, 11), place(BT.METRO_STATION, 39, 11)];
  read();
  assert.deepEqual([at(theater).reachable, at(theater).byMetro], [here.occ + there.occ, there.occ]);
  assert.equal(at(theater).served, 120 / programs[BT.MOVIE_THEATER].group);
  const seen = (b: Building) => [...serviceLayout(town).sites.get(b.id)!.stops.keys()];
  assert.ok(seen(school).includes(there), 'children ride too');
  assert.ok(!seen(clinic).includes(there), 'but nurses go by road');
  // A home by the far station, and a theater on the same lot, hear the same from their previews.
  assert.deepEqual(previewNeeds(town, BT.COURTYARD, 40, 13).map(n => n.met), [true, false]);
  w.removeBuilding(theater.id);
  read();
  assert.equal((previewVisit(town, { type: BT.MOVIE_THEATER, x: 5, y: 10 }) as VisitUse).byMetro, there.occ);
  const again = place(BT.MOVIE_THEATER, 5, 10);
  stations[1].occ = 0;
  read();
  assert.deepEqual([at(again).reachable, at(again).byMetro], [here.occ, undefined], 'no staff, no trains');
});

test('trains stop with the shift, even while its last workers are on their way home', () => {
  const { place, read, at } = street(62);
  const theater = place(BT.MOVIE_THEATER, 5, 10), there = place(BT.APARTMENT, 40, 11, 30);
  place(BT.APARTMENT, 9, 11, 30);
  const stations = [place(BT.METRO_STATION, 3, 11), place(BT.METRO_STATION, 39, 11)];
  read();
  assert.equal(at(theater).byMetro, there.occ);
  place(BT.HEADQUARTERS, 44, 8);
  read();
  assert.ok(stations.every(b => b.occ > 0 && at(b).state === 'closed'));
  assert.deepEqual([at(theater).state === 'closed', at(theater).byMetro], [false, undefined]);
});

test('people leave their cars at home as soon as the trains start, with no edit to the map', () => {
  const { town, place, read, crowd } = street(62);
  crowd(2);
  const home = place(BT.APARTMENT, 9, 11), office = place(BT.OFFICE, 42, 10);
  const stations = [place(BT.METRO_STATION, 3, 11, 0), place(BT.METRO_STATION, 39, 11, 0)];
  read();
  const ride = () => { town.cars.update(0.1); return town.cars.rideMetro(home, office); };
  assert.equal(ride(), false);
  for (const b of stations) b.occ = 8;
  town.sim.refresh();
  assert.equal(ride(), true);
});

test('nobody in a Commuter High-Rise drives, not even to a match', () => {
  const { town, place, read } = street();
  place(BT.OFFICE, 10, 13);
  const tower = place(BT.COMMUTER_TOWER, 5, 13);
  read();
  town.sim.rebuildTrips();
  assert.ok(tower.occ > 0);
  assert.equal(town.sim.trips.total, 0);
  place(BT.STADIUM, 14, 8);
  const flats = place(BT.APARTMENT, 20, 11), fans = new Set<number>();
  read();
  for (let i = 0; i < 8 * TICKS_PER_MONTH; i++) {
    town.sim.step();
    for (const { current } of town.matches.values()) for (const id of current?.tickets ?? []) fans.add(id);
  }
  assert.deepEqual([fans.has(flats.id), fans.has(tower.id)], [true, false]);
});

test('smoke does half the harm to homes in reach of a General Hospital', () => {
  const { town, place, read, crowd } = street();
  crowd();
  const home = place(BT.APARTMENT, 6, 11);
  place(BT.FACTORY, 3, 10);
  read();
  const smoke = town.sim.factorsFor(home).poll;
  assert.ok(smoke > 0.5);
  const hospital = place(BT.HOSPITAL, 12, 9);
  read();
  assert.equal(town.sim.factorsFor(home).poll, smoke / 2);
  // A home that isn't there yet hears the same.
  const promise = previewHappiness(town, BT.RETIREMENT, 6, 13), village = place(BT.RETIREMENT, 6, 13);
  read();
  assert.equal(promise, Math.max(0, town.sim.appeal(town.sim.factorsFor(village), 0)));
  hospital.occ = 0;
  read();
  assert.equal(town.sim.factorsFor(home).poll, smoke);
});

test('the newer parks and civic places please the neighbors only while they are open', () => {
  for (const type of [BT.HOSPITAL, BT.BOARDWALK, BT.OBSERVATORY, BT.OPERA_HOUSE, BT.UNIVERSITY]) {
    const { town, w, place, read, crowd } = street();
    crowd(6);
    const { size, effects, jobs, name } = BUILDINGS[type], { map } = effects!;
    for (let x = 6; x < 6 + size; x++) w.terrain[w.idx(x, 13 + size)] = TERRAIN.WATER;
    const b = place(type, 6, 13), home = place(BT.APARTMENT, 7 + size, 13);
    place(map === 'park' ? BT.PARK : BT.TOWNHALL, 7 + size, map === 'park' ? 11 : 10); // An older one never closes.
    const mood = () => town.sim.maps![map][town.sim.centre(home)];
    read();
    const open = mood();
    b.occ = 0;
    town.sim.refresh();
    const shut = mood();
    assert.ok(shut > 0 && open > shut + 0.1, `${name}: ${open} open, ${shut} closed`);
    b.occ = jobs!;
    town.sim.refresh();
    assert.equal(mood(), open, `${name} opens again without an edit`);
  }
});

test('an Orchard is a view once it has something to show, and while it is open', () => {
  const { town, place, read, crowd } = street();
  crowd();
  const orchard = place(BT.ORCHARD, 6, 10), home = place(BT.APARTMENT, 8, 11);
  orchard.farm = { ...SEEDLING };
  read();
  assert.equal(town.sim.factorsFor(home).nature, 0);
  for (let i = 0; i < 12 * TICKS_PER_MONTH && !orchard.farm!.stage; i++) town.sim.step();
  assert.equal(orchard.farm!.stage, 1);
  const view = town.sim.factorsFor(home).nature;
  assert.ok(view > 0);
  for (const [occ, nature] of [[0, 0], [6, view]]) {
    orchard.occ = occ;
    town.sim.refresh();
    assert.equal(town.sim.factorsFor(home).nature, nature, `${occ} at work`);
  }
});

test('the shore belongs to boats: three more buildings need one whole side on open water and face it', () => {
  const { town, w } = street();
  for (const type of [BT.WATERFRONT, BT.FISH_FARM, BT.BOARDWALK]) {
    const { size, build, name } = BUILDINGS[type];
    assert.equal(w.canPlace(type, 20, 20), build, name);
    for (let y = 20; y < 20 + size; y++) w.terrain[w.idx(20 + size, y)] = TERRAIN.WATER;
    assert.equal(w.canPlace(type, 20, 20), null, name);
    assert.equal(w.districtFront(type, 20, 20), 1, `${name} faces the water`);
    w.road[w.idx(20 + size, 20)] = 1;
    assert.equal(w.canPlace(type, 20, 20), build, `${name}: a bridge isn\u2019t open water`);
    assert.equal(w.canPlace(type, 20, 20, size), null, 'but one that\u2019s there already can stay');
    w.road[w.idx(20 + size, 20)] = 0;
    for (let y = 20; y < 20 + size; y++) w.terrain[w.idx(20 + size, y)] = TERRAIN.GRASS;
  }
  assert.ok(town);
});

test('a Vineyard is worth more against a hillside and nothing in smoke', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd();
  const vines = place(BT.VINEYARD, 6, 13);
  read();
  assert.deepEqual([at(vines).bonus, at(vines).income], [false, PAY.vineyard]);
  for (let x = 6; x < 10; x++) for (const y of [17, 18]) w.h[y * (w.n + 1) + x] = 1;
  read();
  assert.deepEqual([at(vines).bonus, at(vines).income], [true, PAY.hillside]);
  assert.equal(w.districtFront(BT.VINEYARD, 6, 13), 0, 'the winery faces away from the hill');
  place(BT.FACTORY, 6, 10);
  read();
  assert.equal(at(vines).income, 0);
  assert.equal(town.sim.figures.operatingIncome, town.sim.operations.get(w.buildingAt(6, 10).id)!.income);
});

test('a Bee Yard is paid by the field, each field takes bees from the nearest, and grows a quarter more', () => {
  const { town, place, read, at, crowd } = street();
  crowd();
  const field = place(BT.CROP_FARM_3, 6, 13), orchard = place(BT.ORCHARD, 6, 10);
  place(BT.LIVESTOCK_FARM_2, 9, 13); // Cows don't need bees.
  const plain = read().food.local;
  const bees = place(BT.APIARY, 8, 11);
  read();
  assert.deepEqual([at(bees).served, at(bees).income], [2, 2 * PAY.apiary]);
  assert.equal(town.sim.figures.food.local, plain + 0.25 * 180 + 0.25 * 80 + 5);
  assert.deepEqual([...town.sim.pollinated], [[field.id, bees.id], [orchard.id, bees.id]]);
  const other = place(BT.APIARY, 5, 11);
  read();
  assert.equal(at(bees).served! + at(other).served!, 2);
  town.world.removeBuilding(other.id);

  // Bees find nothing in a new plot, or in a field nobody works.
  field.farm = { ...SEEDLING };
  orchard.occ = 0;
  read();
  assert.deepEqual([at(bees).reachable, at(bees).served, at(bees).income], [2, 0, 0]);
  assert.match(inspectorOperation(town, bees)!.advice, /Nothing is growing yet/);
  field.farm = { ...GROWN };
  bees.farm = { ...SEEDLING };
  read();
  assert.deepEqual([at(bees).reachable, at(bees).served, inspectorOperation(town, bees)!.advice], [2, 0, ''], 'it isn\u2019t open yet either');
});

test('the forecast for a field or a Bee Yard counts the bees, and a yard with nothing to do says why', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd(1);
  const hint = (type: number, x: number, y: number) => placementReading(town, { type, x, y, count: 1 } as Plan)!.hint;
  const orchard = place(BT.ORCHARD, 6, 10), before = read().food.local;
  const promise = hint(BT.APIARY, 8, 11);
  assert.match(promise, /Feeds 25 at maturity, with help from bees\..*Once every field is growing: \$6\/mo/s);
  const bees = place(BT.APIARY, 8, 11);
  assert.equal(read().food.local, before + 25);
  orchard.occ = 0; // An idle field has nothing for them, but still counts as one they could visit.
  read();
  assert.match(hint(BT.CROP_FARM_2, 9, 13), /Feeds 100 at maturity, with help from bees\./);
  w.removeBuilding(orchard.id);
  read();
  assert.match(hint(BT.ORCHARD, 6, 10), /Feeds 100 at maturity, with help from bees\./);

  place(BT.ORCHARD, 6, 10);
  const late = place(BT.APIARY, 9, 11);
  read();
  assert.deepEqual([at(bees).served, at(late).reachable, at(late).rivals], [1, 0, 1]);
  assert.match(inspectorOperation(town, late)!.advice, /from another Bee Yard/);
  assert.match(hint(BT.APIARY, 10, 11), /Feeds 5 at maturity\..*Sharing with: 1 other Bee Yard.*Fields in reach: 0/s);
});

test('two Bee Yards as near to a field as each other: the preview and the town pick the same one', () => {
  const { town, place, read, at, crowd } = street();
  crowd();
  place(BT.CROP_FARM_2, 10, 13);
  const right = place(BT.APIARY, 13, 13);
  read();
  assert.equal((previewVisit(town, { type: BT.APIARY, x: 8, y: 13 }) as VisitUse).served, 1);
  const left = place(BT.APIARY, 8, 13);
  read();
  assert.deepEqual([at(left).served, at(right).served], [1, 0]);
  town.world.removeBuilding(right.id);
  read();
  assert.equal((previewVisit(town, { type: BT.APIARY, x: 13, y: 13 }) as VisitUse).served, 0);
});

test('the Corn Maze sells tickets in September and October, and the Boardwalk shuts for the winter', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd();
  place(BT.TOWER, 14, 9);
  const maze = place(BT.CORN_MAZE, 4, 8);
  for (let x = 9; x < 12; x++) w.terrain[w.idx(x, 16)] = TERRAIN.WATER;
  const pier = place(BT.BOARDWALK, 9, 13);
  const year = Array.from({ length: 12 }, (_, month) => { town.month = month; read(); return [at(maze), at(pier)].map(use => use.income); });
  assert.deepEqual(year.map(([tickets]) => tickets > 0), Array.from({ length: 12 }, (_, m) => m === 8 || m === 9));
  assert.deepEqual([year[0][1], year[1][1], year[11][1]], [0, 0, 0]);
  assert.ok(year[6][1] > year[4][1] && year[4][1] > year[2][1] && year[2][1] > 0);

  // The forecast turns with the calendar, not at the first tick of the new month.
  town.month = 9;
  read();
  assert.ok(at(maze).income > 0);
  while (town.month === 9) town.sim.step();
  assert.deepEqual([town.month, at(maze).income], [10, 0]);
});

test('an Observatory is only a source of pride under a dark sky', () => {
  const { town, w, place, read, crowd } = street();
  crowd();
  const dome = place(BT.OBSERVATORY, 6, 13), home = place(BT.APARTMENT, 18, 11);
  const pride = () => { read(); return town.sim.factorsFor(home).civic; };
  const dark = pride();
  assert.equal(darkness(w, dome.x, dome.y, 2), 1);
  assert.ok(dark > 0.3);
  place(BT.PARK, 9, 11);
  assert.equal(pride(), dark, 'a park has no lights');
  place(BT.APARTMENT, 4, 11);
  assert.ok(pride() < dark);
  place(BT.MALL, 9, 13);
  place(BT.CITY_MUSEUM, 6, 9);
  assert.equal(pride(), 0);
  assert.equal((town.sim.operations.get(dome.id) as VisitUse).state, 'closed');
  w.removeBuilding(dome.id);
  read();
  const lot = (x: number) => placementImpact(town, { type: BT.OBSERVATORY, x, y: 13, count: 1 } as Parameters<typeof placementImpact>[1])!;
  assert.deepEqual([lot(6).homeIds, lot(24).homeIds.length > 0], [[], true], 'the preview knows how bright it is');
});

test('a Broadcast Center reaches farther from higher ground', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd();
  place(BT.TOWER, 21, 13);
  const at4 = signalReach(4);
  assert.ok(signalReach(0) < signalReach(1) && at4 - signalReach(3) < signalReach(1) - signalReach(0), 'each step adds less');
  assert.equal((previewVisit(town, { type: BT.BROADCAST_CENTER, x: 4, y: 13 }) as VisitUse | null)?.served ?? 0, 0);
  for (let y = 13; y <= 16; y++) for (let x = 4; x <= 7; x++) w.h[y * (w.n + 1) + x] = 1;
  for (let i = 0; i <= 3; i++) w.h[13 * (w.n + 1) + 4 + i] = 0;
  const mast = place(BT.BROADCAST_CENTER, 4, 13);
  read();
  assert.equal(at(mast).range, signalReach(1));
  assert.equal(at(mast).reachable, 360, 'one step up reaches the first tower');
});

test('a University makes skilled work nearby worth more, and learning and opera earn Culture', () => {
  const { town, place, read, at, crowd } = street();
  crowd(6);
  const campus = place(BT.UNIVERSITY, 4, 8);
  place(BT.FACTORY, 9, 10);
  place(BT.OFFICE, 11, 10);
  read();
  assert.deepEqual([at(campus).served, at(campus).income], [120, 120 * PAY.university]);

  const school = place(BT.ART_SCHOOL, 13, 10);
  for (const x of [15, 16, 17]) place(BT.APARTMENT, x, 11);
  read();
  assert.ok(town.sim.operations.get(school.id)!.served! * 2 >= programs[BT.ART_SCHOOL].places);
  const earned = (number: number) => {
    const before = town.culture;
    planCulture(town, { number } as Parameters<typeof planCulture>[1])?.(town);
    return town.culture - before;
  };
  assert.deepEqual([1, 2, 3, 4].map(earned), [0, 0, 1, 0]);
  place(BT.OPERA_HOUSE, 18, 9);
  read();
  assert.deepEqual([4, 6].map(earned), [1, 2]);
});

test('a preview promises what the same building earns once it is built and staffed', () => {
  const { town, w, place, read, at, crowd } = street();
  crowd();
  town.month = 8;
  place(BT.OFFICE, 14, 10);
  place(BT.APARTMENT, 16, 11);
  place(BT.CROP_FARM_2, 12, 13);
  place(BT.CITY_MUSEUM, 17, 9);
  place(BT.DINER, 20, 11);
  for (let x = 4; x < 12; x++) w.terrain[w.idx(x, 16)] = TERRAIN.WATER;
  read();
  for (const type of Object.values(DISTRICT_TYPES).filter(isQuoted)) {
    const { size, name } = BUILDINGS[type], x = 5;
    // Below the road and on the shore if it needs one, or above it if it's too big for that.
    if (size === 2 && !w.hasRoad(4, 14)) { w.addRoad(4, 13); w.addRoad(4, 14); }
    const y = [13, 14, 8].find(y => !w.canPlace(type, x, y))!;
    read();
    const promise = previewVisit(town, { type, x, y });
    assert.ok(promise, name);
    const b = place(type, x, y);
    // Its own jobs can leave the town short of workers. Compare with every job filled.
    for (const other of w.buildings.values()) if (BUILDINGS[other.type].jobs) other.occ = BUILDINGS[other.type].jobs!;
    const f = read();
    if (f.networks[0].fill === 1) assert.equal(at(b).income, promise.potential, `${name} ${size}x${size}`);
    w.removeBuilding(b.id);
  }
});

test('a city with one of everything runs, saves and opens again; an older save can\u2019t hold them', () => {
  const { town, ledger, w, place, read, crowd } = street(62);
  crowd(10);
  let x = 3;
  for (let i = 3; i < 60; i++) w.terrain[w.idx(i, 7)] = TERRAIN.WATER;
  for (const type of Object.values(DISTRICT_TYPES).filter(t => t >= BT.STOREFRONT)) {
    const { size } = BUILDINGS[type];
    if (x + size > 60) break;
    if (!w.canPlace(type, x, 8)) place(type, x, 8);
    for (let y = 8 + size; y < 12; y++) if (!w.road[w.idx(x, y)]) w.addRoad(x, y);
    x += size;
  }
  read();
  town.culture = 0;
  for (let i = 0; i < 14 * TICKS_PER_MONTH; i++) {
    town.update(0.5, 1);
    if (i % TICKS_PER_MONTH === 0) assertRules(town, ledger, `tick ${i}`);
  }
  const save = JSON.parse(JSON.stringify(town.toSave()));
  assert.equal(save.v, SAVE_VERSION);
  const copy = checkSave(save);
  assert.equal(copy.world.buildings.size, w.buildings.size);
  for (const b of w.buildings.values() as Iterable<Building>) assert.ok(b.occ <= (BUILDINGS[b.type].kind === 'res' ? residentCapacity(b) : BUILDINGS[b.type].jobs ?? 0));
  delete save.cityHistory;
  assert.throws(() => checkSave({ ...save, v: 7 }), { kind: 'damaged' });
});
