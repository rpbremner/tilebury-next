// Compares two bench/profile.ts results and flags anything more than 10% worse.
//   node bench/compare.ts <before.json> <after.json>
import { readFile } from 'node:fs/promises';

const files = process.argv.slice(2, 4);
if (files.length < 2) {
  console.error('usage: node bench/compare.ts <before.json> <after.json>');
  process.exit(2);
}
const [a, b] = await Promise.all(files.map(async (f) => JSON.parse(await readFile(f, 'utf8'))));
for (const r of [a, b]) {
  if (r.errors?.length) throw new Error(`${r.label}: cannot compare a failed profile: ${r.errors.join('; ')}`);
  if (r.renderer === 'webgl2') {
    for (const [key, view] of Object.entries<{ frames: number; batched: number }>(r.views)) {
      if (!view.frames || view.batched !== view.frames) throw new Error(`${r.label}: incomplete WebGL2 batching in ${key}`);
    }
  }
}
if (a.machine?.gpu !== b.machine?.gpu || a.size !== b.size) {
  console.log(`Note: different setups (${a.size}, ${a.machine?.gpu} vs ${b.size}, ${b.machine?.gpu}); compare with care.`);
}
console.log(`before: ${a.commit} ${a.label} (${a.renderer ?? 'canvas'}) ${a.date}\nafter:  ${b.commit} ${b.label} (${b.renderer ?? 'canvas'}) ${b.date}\n`);

let worse = 0;
const row = (name: string, x: number | undefined, y: number | undefined, higherIsBetter: boolean) => {
  if (x === undefined || y === undefined) return;
  const change = x ? (y - x) / Math.abs(x) : 0;
  const bad = higherIsBetter ? change < -0.1 : change > 0.1;
  if (bad) worse++;
  const pct = `${change >= 0 ? '+' : ''}${(change * 100).toFixed(0)}%`;
  console.log(`${bad ? '!!' : '  '} ${name.padEnd(40)} ${String(x).padStart(9)} ${String(y).padStart(9)} ${pct.padStart(6)}`);
};

for (const k of Object.keys(a.views ?? {})) {
  row(`${k}: fps`, a.views[k].fps, b.views?.[k]?.fps, true);
  row(`${k}: script ms per frame`, a.views[k].jsMean, b.views?.[k]?.jsMean, false);
}
for (const k of Object.keys(a.hitches ?? {})) {
  for (const r of [a, b]) {
    const h = r.hitches?.[k];
    if (r.renderer === 'webgl2' && h && h.batched !== h.frames) {
      console.log(`Note: ${r.label} ${k}: ${h.batched ?? 'unknown'}/${h.frames} frames had one WebGL2 batch.`);
    }
  }
  row(`hitch ${k}: worst frame ms`, a.hitches[k].worstInterval, b.hitches?.[k]?.worstInterval, false);
  row(`hitch ${k}: longest script ms`, a.hitches[k].maxJs, b.hitches?.[k]?.maxJs, false);
}
for (const k of Object.keys(a.costs ?? {})) row(`cost ${k}`, a.costs[k], b.costs?.[k], false);
console.log(worse ? `\n${worse} figure(s) more than 10% worse.` : '\nNothing more than 10% worse.');
