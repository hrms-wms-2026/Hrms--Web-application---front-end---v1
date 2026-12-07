#!/usr/bin/env node
/**
 * Serves the production build (dist/.../browser) with SPA fallback, for Lighthouse and the release
 * performance checks. Plain HTTP on 127.0.0.1 only; never use it to host the app.
 *
 *   node scripts/serve-dist.mjs [port]     default port 4300
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] ?? process.env.PORT ?? 4300);

function findBrowserDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (
      entry.isDirectory() &&
      entry.name === 'browser' &&
      fs.existsSync(path.join(full, 'index.html'))
    )
      return full;
    if (entry.isDirectory()) {
      const found = findBrowserDir(full);
      if (found) return found;
    }
  }
  return null;
}

const distDir = fs.existsSync(path.join(root, 'dist'))
  ? findBrowserDir(path.join(root, 'dist'))
  : null;
if (!distDir) {
  console.error('✖ serve-dist: no dist/**/browser/index.html. Run `npx ng build` first.');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    let file = path.join(distDir, path.normalize(urlPath));
    if (!file.startsWith(distDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(distDir, 'index.html');
    }
    const hashed = /-[A-Z0-9]{8,}\.(js|css)$/i.test(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, '127.0.0.1', () =>
    console.log(`serve-dist: ${distDir} on http://127.0.0.1:${port}`),
  );
