// A tiny static server for the playground. No dependencies, read-only, serves public/ only.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import * as openPage from './open-page.mjs';

const root = resolve('public');
const port = Number(process.env.PORT || 8797);
const host = process.env.HOST || '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
};

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, {Allow: 'GET, HEAD'}); res.end(); return; }
  try {
    const url = new URL(req.url, 'http://localhost'), path = url.pathname;
    // opening other sites inside Havoc: off unless HAVOC_PROXY=1, see open-page.mjs
    if (path === '/open' || path.startsWith('/open/')) { if (await openPage.handle(req, res, path, url.searchParams)) return; }
    const file = resolve(root, '.' + decodeURIComponent(path === '/' ? '/index.html' : path));
    if (!file.startsWith(root + sep)) throw Error('outside public/');
    const data = await readFile(file);
    res.setHeader('Content-Type', types[extname(file).toLowerCase()] || 'application/octet-stream');
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    if (res.headersSent) return;
    res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'});
    res.end('Not found');
  }
}).listen(port, host, () => console.log(`Havoc playground http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}${openPage.enabled() ? ' · opening other sites is ON (HAVOC_PROXY)' : ''}`));
