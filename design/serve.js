// Serves the design prototypes on http://localhost:5180 for local review (no dependencies).
// Usage: node design/serve.js  → open http://localhost:5180/d2-customer/ (or /d1-guest/)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5180;
const latest = '/d2-customer/';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (rel === '/') { res.writeHead(302, { Location: latest }).end(); return; }
  if (!path.extname(rel) && !rel.endsWith('/')) { res.writeHead(302, { Location: rel + '/' }).end(); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(buf);
  });
}).listen(port, '127.0.0.1', () => console.log(`Design prototypes on http://localhost:${port}${latest} (D1: /d1-guest/)`));
