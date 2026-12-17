// The repository is public, so no local path may reach it. Fails when a file contains a
// drive-letter path (C:\ or C:/; a URL such as https:// doesn't count), a home folder (/Users/,
// /home/), a OneDrive or AppData folder, or .scout.
//   node scripts/check-local-paths.ts           tracked files and new files, as they are now
//   node scripts/check-local-paths.ts <range>   every commit in a range, before pushing it,
//                                               for example origin/main..HEAD
// This file is skipped: it has to spell out the patterns.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SELF = 'scripts/check-local-paths.ts';
// One pattern for both modes: a JavaScript regular expression here, and git grep -E for commits.
const PATTERN = '(^|[^A-Za-z0-9])[A-Za-z]:[\\\\/]|/Users/|/home/|OneDrive|AppData|\\.scout';
const matcher = new RegExp(PATTERN);

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

const found: string[] = [];
const range = process.argv[2];
if (range) {
  for (const commit of git('rev-list', range).split('\n').filter(Boolean)) {
    try {
      found.push(...git('grep', '-I', '-n', '-E', '-e', PATTERN, commit, '--', '.', `:!${SELF}`).split('\n').filter(Boolean));
    } catch (e) {
      if ((e as { status?: number }).status !== 1) throw e;  // 1: nothing found
    }
  }
} else {
  for (const file of git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean)) {
    if (file === SELF) continue;
    let bytes: Buffer;
    try { bytes = readFileSync(file); } catch { continue; }  // deleted in the working tree
    if (bytes.includes(0)) continue;  // binary
    bytes.toString('utf8').split(/\r?\n/).forEach((line, i) => {
      if (matcher.test(line)) found.push(`${file}:${i + 1}: ${line.trim().slice(0, 160)}`);
    });
  }
}

if (found.length) {
  console.error(`Local paths found; the repository is public, so replace them with plain descriptions:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(range ? `No local paths in the commits ${range}.` : 'No local paths in the files.');
