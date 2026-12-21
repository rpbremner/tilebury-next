// Historical display sample, including Sheep Farms from older cities. Not a list of live tools.
import { BT } from '../../src/core/catalog.ts';
import { fmtMoney } from '../../src/core/util.js';
import { tradeNotice, type Dated, type Receipt, type Report } from '../../src/ui/farm-reports.ts';

export const kinds = ['crop', 'livestock', 'sheep'] as const;
export const sizes = [2, 3, 4] as const;
export const stages = ['New plot', 'Growing', 'Grown'] as const;
export type Kind = typeof kinds[number];
export type Size = typeof sizes[number];
export type Stage = 0 | 1 | 2;
export const scale = { 2: 'Small', 3: 'Medium', 4: 'Large' };

const examples = {
  crop: {
    label: 'Crop',
    does: 'A steady harvest. The land stays a farm.',
  },
  livestock: {
    label: 'Livestock',
    does: 'Raises a mix of animals. As it finishes growing, it may turn out to be a Sheep Farm, whose flock can trade its way into a different business.',
  },
  sheep: {
    label: 'Sheep',
    does: 'Grows on its own, then every so often sends its flock out along its roads to trade. Adds a few jobs and no pollution, and eventually turns into something else.',
  },
};

export const plots = kinds.flatMap(kind => sizes.map((size, index) => {
  const data = examples[kind];
  return {
    kind, size, label: data.label, name: `${data.label} Farm`, sizeName: scale[size],
    footprint: `${size}\u00d7${size}`, price: fmtMoney([400, 900, 1600][index]),
    jobs: [4, 6, 8][index], upkeep: 'free to run', pollution: 'Pollution output: 0',
    does: data.does, build: kind === 'sheep' ? '' : 'Connect the plot by road to homes with workers.',
  };
}));
export type Plot = typeof plots[number];

const items = new Map([
  ['secondhand-fiddle', {
    name: 'Secondhand Fiddle', note: 'Pawn tag: "Sold by the bride, the morning after. No returns."',
  }],
  ['back-room-deck', {
    name: 'Back-Room Deck of Cards', note: `Clerk's warning: "Don't play the dentist with it. He already knows."`,
  }],
  ['backyard-telescope', {
    name: 'Backyard Telescope', note: 'Tripod locked at window height. HOA warning letter still taped to the barrel.',
  }],
]);

export function itemText(id: string) {
  const item = items.get(id);
  if (!item) throw new RangeError(`Missing example item: ${id}`);
  return item;
}

function change(month: number, year: number, icon: string, title: string, source: string, note: string, siteId?: number): Report {
  return { kind: 'transformation', month, year, siteId, title, icon, source, note, headline: `${title}: ${note}` };
}

// Old reports illustrate notices without putting results in the build menu or predicting this farm.
export const earlier = [
  change(7, 2025, 'petting', 'Petting Farm', 'On the former Sheep Farm plot',
    'Gate sign: "Petting Farm. Open daily. The sheep have agreed to this in writing."'),
  change(1, 2024, 'studio', 'Music Production Studio', 'Unlocks the next locked song, if one is left.',
    `Neighbor's noise complaint, amended: "Withdrawn. Also, are they hiring backup singers?"`),
  change(10, 2022, 'casino', 'Casino', 'In Budget mode, pays monthly income while it has workers.',
    `Gaming register: "License issued. Applicant signed with a hoofprint; clerk's notary seal attached."`),
  change(5, 2020, 'space', 'Space Center', 'Launches a rocket every so often.',
    'County airspace notice: "Vertical launches approved for this parcel. Please bring in outdoor livestock."'),
  change(2, 2019, 'lab', 'Evil Research Lab', 'Fog, flickering lights and a hum. No effect on money, happiness or growth.',
    'Night inspection memo: "Fog and hum logged within municipal tolerance. No further action."'),
];

const receipts: readonly Receipt[] = [
  { month: 2, year: 2027, partnerType: BT.SHOP, itemId: 'secondhand-fiddle' },
  { month: 8, year: 2027, partnerType: BT.SHOP, itemId: 'back-room-deck' },
  { month: 1, year: 2028, partnerType: BT.HOUSE, itemId: 'backyard-telescope' },
];
const id = 1;
const trades = receipts.map(receipt => tradeNotice({ type: 'news', item: { kind: 'trade', receipt, siteId: id } }, itemText)!);
const mill = change(1, 2028, 'mill', 'Wool Mill', 'On the former Sheep Farm plot',
  'Permit office stamp: "Change of use approved. Sheep reassigned to inventory."', id);

export type Scene = Dated & {
  id: number;
  news: readonly Report[];
  duration: number;
} & (
  | { farm: { stage: Stage; receipts: readonly Receipt[] }; result?: never }
  | { farm?: never; tradeHistory: readonly Receipt[]; result: Report }
);

// Playback time only. The calendar has turned to April when March's receipt arrives.
export const tripMs = 4200;
const growing: Scene[] = ([0, 1, 2] as const).map(stage => ({
  id, farm: { stage, receipts: [] }, month: stage * 4, year: 2026, news: [], duration: 2600,
}));
const sheep: Scene[] = [
  ...growing,
  ...trades.slice(0, -1).map(({ month, year }, index) => ({
    id, farm: { stage: 2 as const, receipts: receipts.slice(0, index + 1) }, month: month + 1, year,
    news: trades.slice(0, index + 1).reverse(), duration: tripMs + 5200,
  })),
  // Both reports belong to the same close. The site keeps the receipts independently of News.
  { id, month: mill.month + 1, year: mill.year, tradeHistory: receipts,
    news: [mill, ...trades.slice().reverse()], result: mill, duration: 0 },
];

export function story(plot: Plot) {
  return plot.kind === 'sheep' ? sheep : growing;
}
