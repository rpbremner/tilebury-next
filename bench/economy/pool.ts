/* Plays many games at once, on this source or on a temporary copy with some numbers changed. The
   copy means that trying a price never touches the game's own files. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const ROOT = join(import.meta.dirname, '..', '..');

// Each change replaces text that appears exactly once in a file under src/core.
export interface Change { readonly file: string; readonly from: string; readonly to: string }
export interface Variant { readonly name: string; readonly why?: string; readonly set: readonly Change[] }

// Naming a commit plays that version of the game with today's mayors.
export function prepare(variant?: Variant, commit?: string): { root: string; done(): void } {
  if (!variant?.set.length && !commit) return { root: ROOT, done() {} };
  const id = createHash('sha256').update(JSON.stringify([commit, variant?.set])).digest('hex').slice(0, 12);
  const root = join(tmpdir(), `tilebury-economy-${process.pid}-${id}`);
  const done = () => rmSync(root, { recursive: true, force: true });
  try {
    mkdirSync(join(root, 'src/core'), { recursive: true });
    if (commit) {
      const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
      const files = git('ls-tree', '--name-only', commit, 'src/core/').trim().split('\n');
      if (!files.includes('src/core/visits.ts')) {
        throw new Error(`${commit.slice(0, 7)} is from before the buildings these mayors know how to use. Run its own copy of the lab in a separate worktree, on the same --seeds.`);
      }
      for (const path of files) writeFileSync(join(root, path), git('show', `${commit}:${path}`));
    } else cpSync(join(ROOT, 'src/core'), join(root, 'src/core'), { recursive: true });
    for (const part of ['bench/economy', 'package.json']) cpSync(join(ROOT, part), join(root, part), { recursive: true });
    for (const { file, from, to } of variant?.set ?? []) {
      const path = join(root, 'src/core', file), text = readFileSync(path, 'utf8'), at = text.indexOf(from);
      if (at < 0 || text.indexOf(from, at + 1) >= 0) throw new Error(`${variant!.name}: "${from}" must appear exactly once in ${file}`);
      writeFileSync(path, text.slice(0, at) + to + text.slice(at + from.length));
    }
  } catch (e) {
    done(); // the caller never gets the chance
    throw e;
  }
  return { root, done };
}

export interface Job { readonly kind: 'game' | 'trial' | 'taxes'; readonly args: unknown }

// Results come back in the order of the jobs, whichever worker finished first.
export async function runAll<T>(jobs: readonly Job[], variant?: Variant, commit?: string, workers = Math.max(1, availableParallelism() - 3)): Promise<T[]> {
  const { root, done } = prepare(variant, commit), results = new Array<T>(jobs.length);
  let next = 0;
  try {
    await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, () => new Promise<void>((resolve, reject) => {
      const worker = new Worker(pathToFileURL(join(root, 'bench/economy/worker.ts')));
      const send = () => {
        if (next >= jobs.length) { void worker.terminate(); resolve(); return; }
        const id = next++;
        worker.postMessage({ id, ...jobs[id] });
      };
      worker.on('message', (m: { id: number; result: T }) => { results[m.id] = m.result; send(); });
      worker.on('error', reject);
      send();
    })));
  } finally {
    done();
  }
  return results;
}
