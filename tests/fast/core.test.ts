// The core runs without a browser: every import in src/core resolves inside src/core, and no core
// file uses the page, storage, sound, canvases or animation frames.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const CORE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'core');
const FILES = readdirSync(CORE, { recursive: true, encoding: 'utf8' }).filter((f) => /\.[jt]s$/.test(f)).sort();

// Browser globals the core must not use.
const BROWSER = new Set([
  'window', 'self', 'document', 'navigator', 'location', 'localStorage', 'sessionStorage', 'indexedDB',
  'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Audio', 'AudioContext', 'Image',
  'OffscreenCanvas', 'HTMLCanvasElement', 'CanvasRenderingContext2D',
]);

interface Token {
  kind: 'name' | 'number' | 'string' | 'regex' | 'punct';
  text: string;
}

// Splits JavaScript or TypeScript into names, numbers, strings, regular expressions and
// punctuation, leaving out comments. A template literal gives a string for each stretch of text,
// with the tokens of its ${} expressions between them. A '/' after a name, number, string or
// closing bracket divides; anywhere else it starts a regular expression.
function tokenize(src: string): Token[] {
  const out: Token[] = [], holes: number[] = [];
  let depth = 0, i = 0;
  const regexAllowed = () => {
    const p = out[out.length - 1];
    if (!p) return true;
    if (p.kind === 'name') return /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(p.text);
    return p.kind === 'punct' && !/^[)\]}]$/.test(p.text);
  };
  // Template text from i to the closing backtick, or to a ${ that opens an expression.
  const templateText = () => {
    let s = '';
    while (i < src.length && src[i] !== '`' && !(src[i] === '$' && src[i + 1] === '{')) {
      if (src[i] === '\\') { s += src[i + 1]; i += 2; } else s += src[i++];
    }
    out.push({ kind: 'string', text: s });
    if (src[i] === '$') { holes.push(depth); i += 2; } else i++;
  };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (c === '"' || c === "'") {
      let s = '', j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++]; }
      out.push({ kind: 'string', text: s });
      i = j + 1;
      continue;
    }
    if (c === '`') { i++; templateText(); continue; }
    if (c === '}' && holes.length && holes[holes.length - 1] === depth) { holes.pop(); i++; templateText(); continue; }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < src.length && /[\w$]/.test(src[j])) j++;
      out.push({ kind: 'name', text: src.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
      let j = i + 1;
      while (j < src.length && /[\w.]/.test(src[j])) j++;
      out.push({ kind: 'number', text: src.slice(i, j) });
      i = j;
      continue;
    }
    if (c === '/' && regexAllowed()) {
      let j = i + 1, inClass = false;
      while (j < src.length && (inClass || src[j] !== '/')) {
        if (src[j] === '\\') j++;
        else if (src[j] === '[') inClass = true;
        else if (src[j] === ']') inClass = false;
        j++;
      }
      j++;
      while (j < src.length && /[a-z]/.test(src[j])) j++;
      out.push({ kind: 'regex', text: src.slice(i, j) });
      i = j;
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    out.push({ kind: 'punct', text: c });
    i++;
  }
  return out;
}

// Module specifiers: import ... from '...', export ... from '...', import '...' and import('...').
function imports(tokens: Token[]): string[] {
  const out: string[] = [];
  tokens.forEach((t, k) => {
    const next = tokens[k + 1];
    if (t.kind !== 'name' || !next) return;
    if ((t.text === 'from' || t.text === 'import') && next.kind === 'string') out.push(next.text);
    else if (t.text === 'import' && next.text === '(' && tokens[k + 2]?.kind === 'string') out.push(tokens[k + 2].text);
  });
  return out;
}

// Browser globals used (names on the list, other than as properties), and any name about canvases.
function browserNames(tokens: Token[]): string[] {
  return tokens.filter((t, k) => t.kind === 'name' && ((BROWSER.has(t.text) && tokens[k - 1]?.text !== '.') || /canvas/i.test(t.text)))
    .map((t) => t.text);
}

test('every import in the core resolves inside the core', () => {
  const found: string[] = [], seen: string[] = [];
  for (const f of FILES) {
    const file = join(CORE, f);
    for (const spec of imports(tokenize(readFileSync(file, 'utf8')))) {
      seen.push(`${f} imports ${spec}`);
      const target = resolve(dirname(file), spec);
      if (!spec.startsWith('.') || !target.startsWith(CORE + sep) || !existsSync(target)) found.push(`${f} imports ${spec}`);
    }
  }
  // The scan finds imports at all.
  assert.ok(seen.includes('town.ts imports ./sim.js'), 'town.ts imports ./sim.js');
  assert.deepEqual(found, []);
});

test('the core never uses the page, storage, sound, canvases or animation frames', () => {
  // The scan sees a global in code, but not in a comment, a string or a property name.
  const sample = "const w = window.innerWidth; // document\nlet s = 'localStorage' + x.navigator + `at ${performance.now()}`;";
  assert.deepEqual(browserNames(tokenize(sample)), ['window', 'performance']);
  const found: string[] = [];
  for (const f of FILES) for (const name of browserNames(tokenize(readFileSync(join(CORE, f), 'utf8')))) found.push(`${f} uses ${name}`);
  assert.deepEqual(found, []);
});
