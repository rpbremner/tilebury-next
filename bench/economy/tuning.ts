/* Turns a short list of number changes, such as { "cost": { "office": 3000 } }, into edits of a
   temporary copy of the source. Anything these fields don't cover can be a plain text change. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Change, Variant } from './pool.ts';

type Numbers = Readonly<Record<string, number>>;
export interface Tuning {
  readonly name: string;
  readonly why?: string;
  readonly cost?: Numbers;             // by building key
  readonly upkeep?: Numbers;
  readonly residents?: Numbers;
  readonly jobs?: Numbers;
  readonly radius?: Numbers;           // reach and strength of a building's effect
  readonly strength?: Numbers;
  readonly residentTax?: readonly [number, number, number]; // by House level
  readonly industry?: Readonly<Record<string, readonly [base: number, linked?: number]>>;
  readonly config?: Numbers;           // constants in config.js
  readonly set?: readonly Change[];
}

const CORE = join(import.meta.dirname, '..', '..', 'src', 'core');

export function variantOf(t: Tuning): Variant {
  const catalog = readFileSync(join(CORE, 'catalog.ts'), 'utf8'), blocks = new Map<string, string>();
  const entry = (key: string) => {
    const at = catalog.indexOf(`  [BT.${key.toUpperCase()}]: {`), end = catalog.indexOf('\n  },', at);
    if (at < 0 || end < 0) throw new Error(`${t.name}: no catalog entry for ${key}`);
    return catalog.slice(at, end);
  };
  for (const field of ['cost', 'upkeep', 'residents', 'jobs', 'radius', 'strength'] as const) {
    for (const [key, value] of Object.entries(t[field] ?? {})) {
      const before = entry(key), now = blocks.get(before) ?? before;
      const next = now.replace(new RegExp(`\\b${field}: [\\d.]+`), `${field}: ${value}`);
      if (!new RegExp(`\\b${field}: ${String(value).replace('.', '\\.')}\\b`).test(next)) throw new Error(`${t.name}: ${key} has no ${field}`);
      blocks.set(before, next);
    }
  }
  const set: Change[] = [...blocks].map(([from, to]) => ({ file: 'catalog.ts', from, to }));
  t.residentTax?.forEach((rate, i) => {
    const from = catalog.match(new RegExp(`${i + 1}: \\{ capacity: \\d+, taxPerResident: [\\d.]+ \\}`))![0];
    set.push({ file: 'catalog.ts', from, to: from.replace(/taxPerResident: [\d.]+/, `taxPerResident: ${rate}`) });
  });
  const industry = readFileSync(join(CORE, 'industry.ts'), 'utf8');
  for (const [key, [base, linked]] of Object.entries(t.industry ?? {})) {
    const from = industry.match(new RegExp(`\\[BT\\.${key.toUpperCase()}\\]: \\{ base: [^}]*\\}`))![0];
    set.push({ file: 'industry.ts', from, to: `[BT.${key.toUpperCase()}]: { base: ${base}${linked === undefined ? '' : `, linked: ${linked}`} }` });
  }
  const config = readFileSync(join(CORE, 'config.js'), 'utf8');
  for (const [name, value] of Object.entries(t.config ?? {})) {
    const from = config.match(new RegExp(`export const ${name} = [^;]+;`))![0];
    set.push({ file: 'config.js', from, to: `export const ${name} = ${value};` });
  }
  set.push(...t.set ?? []);
  return { name: t.name, why: t.why, set: set.filter(c => c.from !== c.to) };
}
