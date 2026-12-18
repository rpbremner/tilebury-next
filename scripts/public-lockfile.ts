// Points package-lock.json's download addresses at the public npm registry. Installing through a
// company package feed records the feed's addresses in the lockfile, but this repository is
// public: CI, and anyone who forks it, should download from the public registry. The packages and
// their integrity hashes, which npm checks on every install, stay the same. On a machine set up to
// install through a feed, npm swaps the public registry's address for the feed's when it installs
// (its replace-registry-host setting), so this changes nothing there.
//   node scripts/public-lockfile.ts [file]    rewrite the lockfile (package-lock.json by default)
import { readFileSync, writeFileSync } from 'node:fs';

export const PUBLIC_REGISTRY = 'https://registry.npmjs.org/';

// A feed's npm address ends in the same path as the public registry's, after /npm/registry/.
const FEED = /^https:\/\/[^/]+\/(?:[^/]+\/)*npm\/registry\/(.+)$/;

// Addresses in a parsed lockfile that aren't the public registry's, as "path: address".
export function privateAddresses(lock: { packages?: Record<string, { resolved?: string }> }): string[] {
  const out: string[] = [];
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    const url = entry.resolved;
    if (url && !url.startsWith(PUBLIC_REGISTRY)) out.push(`${path || '(root)'}: ${url}`);
  }
  return out;
}

if (import.meta.main) {
  const file = process.argv[2] ?? 'package-lock.json';
  const text = readFileSync(file, 'utf8');
  const lock = JSON.parse(text);
  let changed = 0;
  const unknown: string[] = [];
  for (const [path, entry] of Object.entries<{ resolved?: string }>(lock.packages ?? {})) {
    const url = entry.resolved;
    if (!url || url.startsWith(PUBLIC_REGISTRY)) continue;
    const m = FEED.exec(url);
    if (!m) { unknown.push(`${path}: ${url}`); continue; }
    entry.resolved = PUBLIC_REGISTRY + m[1];
    changed++;
  }
  if (unknown.length) {
    console.error('Not changed. These addresses don\'t look like a package feed\'s:');
    console.error(unknown.join('\n'));
    process.exit(1);
  }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  if (changed) writeFileSync(file, JSON.stringify(lock, null, 2).replace(/\n/g, eol) + eol);
  console.log(changed ? `${changed} download addresses now point at the public registry.` : 'All download addresses already point at the public registry.');
}
