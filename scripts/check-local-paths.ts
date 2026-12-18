// The repository is public, so no local path or internal address may reach it. Fails when a file
// contains a drive-letter path (C:\ or C:/; a URL such as https:// doesn't count), a home folder
// (/Users/, /home/), a OneDrive or AppData folder, or .scout; when it names a company package
// feed's host; or when package-lock.json downloads anything from somewhere other than the public
// npm registry (installing through a company feed records the feed's addresses: run
// `npm run fix:lockfile`).
//   node scripts/check-local-paths.ts           tracked files and new files, as they are now
//   node scripts/check-local-paths.ts <range>   every commit in a range, before pushing it,
//                                               for example origin/main..HEAD
// This file is skipped: it has to spell out the patterns.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { privateAddresses } from './public-lockfile.ts';

const SELF = 'scripts/check-local-paths.ts';
const LOCKFILE = 'package-lock.json';
// One pattern for both modes: a JavaScript regular expression here, and git grep -E for commits.
const PATTERN = '(^|[^A-Za-z0-9])[A-Za-z]:[\\\\/]|/Users/|/home/|OneDrive|AppData|\\.scout' +
  '|pkgs\\.visualstudio\\.com|pkgs\\.dev\\.azure\\.com|vsblob\\.vsassets\\.io|packagefeedproxy';
const matcher = new RegExp(PATTERN);

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

// The lockfile's own rule, for addresses the patterns don't know.
const lockfileProblems = (text: string, where: string) => {
  const odd = privateAddresses(JSON.parse(text));
  return odd.length ? [`${where}: ${odd.length} download addresses aren't the public registry's, for example ${odd[0]}`] : [];
};

const found: string[] = [];
const range = process.argv[2];
if (range) {
  for (const commit of git('rev-list', range).split('\n').filter(Boolean)) {
    try {
      found.push(...git('grep', '-I', '-n', '-E', '-e', PATTERN, commit, '--', '.', `:!${SELF}`, `:!${LOCKFILE}`).split('\n').filter(Boolean));
    } catch (e) {
      if ((e as { status?: number }).status !== 1) throw e;  // 1: nothing found
    }
    let lock = '';
    try { lock = git('show', `${commit}:${LOCKFILE}`); } catch { /* no lockfile in this commit */ }
    if (lock) found.push(...lockfileProblems(lock, `${commit.slice(0, 7)}:${LOCKFILE}`));
  }
} else {
  for (const file of git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean)) {
    if (file === SELF) continue;
    let bytes: Buffer;
    try { bytes = readFileSync(file); } catch { continue; }  // deleted in the working tree
    if (bytes.includes(0)) continue;  // binary
    const text = bytes.toString('utf8');
    if (file === LOCKFILE) { found.push(...lockfileProblems(text, file)); continue; }
    text.split(/\r?\n/).forEach((line, i) => {
      if (matcher.test(line)) found.push(`${file}:${i + 1}: ${line.trim().slice(0, 160)}`);
    });
  }
}

if (found.length) {
  console.error(`Local paths or internal addresses found; the repository is public, so replace them with plain descriptions:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(range ? `No local paths or internal addresses in the commits ${range}.` : 'No local paths or internal addresses in the files.');
