// Separate from the offline bundle. Point this at Coordination's sheep worktree.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { plots, story } from './examples.ts';
import { barn, tradeNotice } from './reports.ts';

if (!process.argv[2]) throw new Error('Pass the worktree containing the shared sheep example.');
const load = (path: string) => import(pathToFileURL(resolve(process.argv[2], path)).href);
const { savedFarm, newsEvent, flockEvent, city, farm } = await load('tests/fast/fixtures/sheep-trade.ts');
const { tradeItem } = await load('src/core/trade-items.ts');
const { headline } = await load('src/core/news.ts');
const plot = plots.find(p => p.kind === 'sheep' && p.size === farm.size)!;
const first = story(plot).find(s => s.receipts.length === 1)!;
const before = structuredClone(savedFarm);
const row = tradeNotice(newsEvent, tradeItem);
assert.ok(row);
assert.equal(first.stage, savedFarm.stage);
assert.equal(newsEvent.item.siteId, farm.id);
assert.equal(row.headline, headline(newsEvent.item, city.name));
assert.deepEqual(first.news, [row]);
assert.deepEqual(barn(savedFarm, tradeItem), [row]);
assert.equal(tradeNotice(flockEvent, tradeItem), null);
assert.equal(tradeNotice({ type: 'news', item: { id: 2, month: 4, year: city.year, kind: 'debt' } }, tradeItem), null);
assert.deepEqual(barn(savedFarm, tradeItem), [row]);
assert.deepEqual(savedFarm, before);
console.log('Shared example: barn, trade notice and headline agree. The flock adds nothing.');
