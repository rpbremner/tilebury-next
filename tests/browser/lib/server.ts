// A static file server for the browser tests and benchmarks: serves one folder on 127.0.0.1 at a
// free port.
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

export interface Site {
  url: string;
  close(): Promise<void>;
}

export async function serve(root: string): Promise<Site> {
  const base = resolve(root);
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
      let file = normalize(join(base, path));
      if (file !== base && !file.startsWith(base + sep)) {
        res.writeHead(403).end();
        return;
      }
      const info = await stat(file).catch(() => null);
      if (info?.isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, {
        'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}

// The game as the source is now: built into a folder of its own (so that runs side by side can't
// disturb each other, and a run never tests an old build), served, and deleted on close. When
// TILEBURY_SITE names a folder, that folder is served as it is instead.
export async function serveGame(): Promise<Site> {
  if (process.env.TILEBURY_SITE) return serve(process.env.TILEBURY_SITE);
  const { buildSite } = await import('../../../scripts/build.ts');
  const dir = await mkdtemp(join(tmpdir(), 'tilebury-'));
  await buildSite(dir);
  const site = await serve(dir);
  return {
    url: site.url,
    close: async () => {
      await site.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
