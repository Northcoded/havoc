// Open any web page inside Havoc (2026-12-22, user: "put in a url and havoc runs over it on the same page").
//
// A browser won't let one site read another site's page, so this server fetches the page and serves a cleaned copy
// from Havoc's own address. That makes the server reach out to the internet on a visitor's behalf, so it is OFF unless
// HAVOC_PROXY=1, and it is careful:
//   - only http and https on ports 80 and 443; no user names or passwords in the address
//   - every address a name resolves to is checked at connection time, redirects included: private, loopback,
//     link-local, carrier-grade NAT, multicast and other reserved ranges are refused, so it can't be used to reach
//     the home network or the machine it runs on
//   - the page's own scripts, frames, plugins, refresh tags and event handlers are removed, and the copy is served with
//     a content security policy that only allows Havoc's own scripts, so anything missed still can't run
//   - pictures, stylesheets and fonts go through /open/asset, which only passes those types, served with nosniff and
//     a policy that runs nothing
//   - size and time limits on everything; nothing is stored or logged
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

export const enabled = () => /^(1|true|yes|on)$/i.test(process.env.HAVOC_PROXY || '');

const PAGE_MAX = 4 * 1024 * 1024, ASSET_MAX = 10 * 1024 * 1024, TIMEOUT = 10000, REDIRECTS = 4, BUSY = 12;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 Havoc/0.1';

// Addresses this server must never connect to on a visitor's behalf.
const blocked = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32], ['2001:db8::', 32],
  ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]]) blocked.addSubnet(a, p, 'ipv6');

export function isBlockedAddress(ip) {
  const v = net.isIP(ip);
  if (v === 4) return blocked.check(ip, 'ipv4');
  if (v === 6) {
    // an IPv4 address written as IPv6 (::ffff:10.0.0.1) is judged as the IPv4 address
    const m = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (m) return blocked.check(m[1], 'ipv4');
    if (/^::ffff:/i.test(ip)) return true;   // other mapped forms: refuse rather than guess
    return blocked.check(ip, 'ipv6');
  }
  return true;
}

// Is this an address we'd even try? Returns a URL or throws a message for the visitor.
export function checkUrl(raw, base) {
  let u;
  try { u = new URL(String(raw || '').trim(), base); } catch { throw new UserError('That isn\'t a web address.'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new UserError('Only http and https pages can be opened.');
  if (u.username || u.password) throw new UserError('Addresses with a user name or password can\'t be opened.');
  const port = u.port ? +u.port : u.protocol === 'https:' ? 443 : 80;
  if (port !== 80 && port !== 443) throw new UserError('Only the standard web ports (80 and 443) can be opened.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && isBlockedAddress(host)) throw new UserError('Addresses on a private or local network can\'t be opened.');
  if (/^(localhost|localhost\.localdomain)$/i.test(host) || /\.(localhost|local|internal|lan|home|arpa)$/i.test(host)) throw new UserError('Addresses on a private or local network can\'t be opened.');
  u.hash = '';
  return u;
}
export class UserError extends Error {}

// The connection's own name lookup: every answer is checked, so a name can't point at the home network, even by
// changing its answer between a check and the connection.
function guardedLookup(hostname, options, cb) {
  dns.lookup(hostname, { all: true, verbatim: true }, (err, list) => {
    if (err) return cb(err);
    if (!list.length || list.some(a => isBlockedAddress(a.address))) return cb(new UserError('That address leads to a private or local network, so it can\'t be opened.'));
    if (options && options.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}

let busy = 0;
const waiting = [];
const QUEUE_MAX = 300, QUEUE_WAIT = 20000;
// A page asks for all its pictures at once. Only BUSY fetches run together; the rest wait their turn (up to a limit)
// instead of failing, so a page with fifty pictures gets all fifty.
function slot() {
  if (busy < BUSY) { busy++; return Promise.resolve(); }
  if (waiting.length >= QUEUE_MAX) return Promise.reject(new UserError('Havoc is busy fetching other pages. Try again in a moment.'));
  return new Promise((res, rej) => {
    const w = { res, t: setTimeout(() => { const k = waiting.indexOf(w); if (k >= 0) waiting.splice(k, 1); rej(new UserError('Havoc is busy fetching other pages. Try again in a moment.')); }, QUEUE_WAIT) };
    waiting.push(w);
  });
}
function release() {
  const w = waiting.shift();
  if (w) { clearTimeout(w.t); w.res(); } else busy--;
}
// Fetch one URL with the guard, following a few redirects. Resolves { url, type, body }.
export async function fetchGuarded(start, { max, accept }) {
  await slot();
  return new Promise((resolve, reject) => {
    const go = (u, hops) => {
      const mod = u.protocol === 'https:' ? https : http;
      const req = mod.request(u, { method: 'GET', lookup: guardedLookup, timeout: TIMEOUT, headers: { 'user-agent': UA, accept, 'accept-encoding': 'gzip, deflate, br', 'accept-language': 'en' } }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (hops >= REDIRECTS) return reject(new UserError('That page redirects too many times.'));
          let next; try { next = checkUrl(res.headers.location, u); } catch (e) { return reject(e); }
          return go(next, hops + 1);
        }
        if (res.statusCode >= 400) { res.resume(); return reject(new UserError(`That site answered with an error (${res.statusCode}).`)); }
        const enc = String(res.headers['content-encoding'] || '').toLowerCase();
        const stream = enc === 'gzip' ? res.pipe(zlib.createGunzip()) : enc === 'deflate' ? res.pipe(zlib.createInflate()) : enc === 'br' ? res.pipe(zlib.createBrotliDecompress()) : res;
        const parts = []; let size = 0;
        stream.on('data', c => { size += c.length; if (size > max) { req.destroy(); stream.destroy(); reject(new UserError('That page is too big to open here.')); } else parts.push(c); });
        stream.on('end', () => resolve({ url: u, type: String(res.headers['content-type'] || '').toLowerCase(), body: Buffer.concat(parts) }));
        stream.on('error', () => reject(new UserError('That page couldn\'t be read.')));
      });
      req.on('timeout', () => { req.destroy(); reject(new UserError('That site took too long to answer.')); });
      req.on('error', e => reject(e instanceof UserError ? e : new UserError('That site couldn\'t be reached.')));
      req.end();
    };
    go(start, 0);
  }).finally(release);
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = s => String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const assetUrl = (raw, base) => { try { const u = new URL(unesc(raw).trim(), base); if (u.protocol === 'data:') return raw; if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''; return '/open/asset?url=' + encodeURIComponent(u.href); } catch { return ''; } };
const pageUrl = (raw, base) => { try { const u = new URL(unesc(raw).trim(), base); if (u.protocol !== 'http:' && u.protocol !== 'https:') return '#'; return '/open?url=' + encodeURIComponent(u.href); } catch { return '#'; } };

export function rewriteCss(css, base) {
  return css
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, u) => `@import url("${u}")`)   // the bare form first, so one pass below routes every address
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => /^data:/i.test(u.trim()) ? m : `url("${assetUrl(u, base)}")`);
}

const DROP_BLOCK = /<(script|iframe|object|embed|applet|frame|frameset|template|portal)\b[\s\S]*?<\/\1\s*>/gi;
const DROP_TAG = /<\/?(script|iframe|object|embed|applet|frame|frameset|base|portal|param)\b[^>]*>/gi;
const URL_ATTR = { img: ['src', 'srcset'], source: ['src', 'srcset'], image: ['href', 'xlink:href'], use: [], video: ['poster'], input: ['src'], link: ['href'], a: ['href'], area: ['href'], form: ['action'] };

// Clean a fetched page and point everything it loads back through this server.
export function rewriteHtml(html, base) {
  let out = String(html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(DROP_BLOCK, '')
    .replace(DROP_TAG, '')
    .replace(/<\/?noscript\b[^>]*>/gi, '')   // with scripts gone, what a page shows without them is what we want
    .replace(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi, (m, a, css) => `<style${a.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')}>${rewriteCss(css, base)}</style>`);
  out = out.replace(/<([a-zA-Z][a-zA-Z0-9:-]*)(\s[^>]*?)?(\/?)>/g, (m, tag, attrs = '', self) => {
    const t = tag.toLowerCase();
    if (t === 'meta' && /http-equiv\s*=\s*["']?\s*(refresh|set-cookie|content-security-policy)/i.test(attrs)) return '';
    if (t === 'link' && /rel\s*=\s*["']?[^"'>]*(preload|modulepreload|prefetch|prerender|dns-prefetch|preconnect|manifest|serviceworker)/i.test(attrs)) return '';
    const list = [];
    attrs.replace(/([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, (_, n, a, b, c) => { list.push([n, a ?? b ?? c ?? null]); return ''; });
    const kept = [];
    const lazy = {};
    for (let [n, v] of list) {
      const ln = n.toLowerCase();
      if (ln.startsWith('on') || ln === 'srcdoc' || ln === 'formaction' || ln === 'ping' || ln === 'integrity' || ln === 'nonce') continue;
      if (v != null && /^\s*(javascript|vbscript|data:text\/html)/i.test(unesc(v))) continue;
      if (/^data-(src|srcset|lazy-src|original)$/.test(ln) && v) { lazy[ln.includes('srcset') ? 'srcset' : 'src'] = v; continue; }
      if (ln === 'style' && v != null) v = rewriteCss(unesc(v), base);
      else if (v != null && (URL_ATTR[t] || []).includes(ln)) {
        if (ln === 'srcset') v = unesc(v).split(',').map(p => { const [u, ...d] = p.trim().split(/\s+/); return [assetUrl(u, base), ...d].join(' '); }).join(', ');
        else if (t === 'a' || t === 'area') v = pageUrl(v, base);
        else if (t === 'form') v = '#';
        else v = assetUrl(v, base);
      }
      if (t === 'a' && ln === 'target') continue;
      kept.push(v == null ? n : `${n}="${esc(v)}"`);
    }
    // lazy-loaded pictures: without their script they'd stay blank, so use the real address
    if ((t === 'img' || t === 'source') && (lazy.src || lazy.srcset)) {
      const hasSrc = list.find(([n, v]) => n.toLowerCase() === 'src' && v && !/^data:/.test(v));
      if (lazy.src && !hasSrc) { for (let k = kept.length - 1; k >= 0; k--) if (/^src=/i.test(kept[k])) kept.splice(k, 1); kept.push(`src="${esc(assetUrl(lazy.src, base))}"`); }
      if (lazy.srcset) kept.push(`srcset="${esc(unesc(lazy.srcset).split(',').map(p => { const [u, ...d] = p.trim().split(/\s+/); return [assetUrl(u, base), ...d].join(' '); }).join(', '))}"`);
    }
    return `<${tag}${kept.length ? ' ' + kept.join(' ') : ''}${self}>`;
  });
  // Havoc's bar and a note of where the page came from
  const note = `<div data-havoc-ignore style="position:fixed;left:16px;bottom:16px;z-index:2147483000;max-width:min(520px,calc(100vw - 260px));background:#151716;color:#eae9df;font:500 12px/1.35 system-ui,sans-serif;padding:9px 12px;border-radius:12px;border:1px solid #ffffff22;box-shadow:0 8px 24px #0006;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">A copy of <b>${esc(base.hostname)}</b>, opened in Havoc without its scripts.</div>`;
  const inject = `${note}<script src="/sites/bar.js"></script>`;
  out = /<\/body\s*>/i.test(out) ? out.replace(/<\/body\s*>(?![\s\S]*<\/body)/i, inject + '</body>') : out + inject;
  return out;
}

export const PAGE_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self'; connect-src 'self'; worker-src 'self' blob:; frame-src 'none'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

const ASSET_TYPES = /^(image\/(png|jpe?g|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon|bmp)|text\/css|font\/[a-z0-9.+-]+|application\/(font-woff2?|x-font-[a-z]+|vnd\.ms-fontobject|font-sfnt))\b/;

function errorPage(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Couldn't open that page</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#151716;color:#eae9df;font:16px/1.5 system-ui,sans-serif"><main style="max-width:520px;padding:24px"><h1 style="font-size:24px">Couldn't open that page</h1><p>${esc(message)}</p><p><a style="color:#d9ee9d" href="/sites.html">Back to pages to wreck</a></p></main>`);
}

// The routes: /open?url=…, /open/asset?url=…, /open/status. Returns true if it handled the request.
export async function handle(req, res, path, query) {
  if (path === '/open/status') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ enabled: enabled() })); return true; }
  if (path !== '/open' && path !== '/open/asset' && path !== '/open/img') return false;
  if (!enabled()) { errorPage(res, 403, 'Opening other sites is switched off on this server. Whoever runs it can switch it on with HAVOC_PROXY=1.'); return true; }
  // /open/img: one picture, for Havoc run on another site with the bookmark. That site's pictures can't be read across
  // origins, so they broke apart grey; fetched through here (pictures only, same guards, size cap) they keep their colours.
  // It has to be readable from any site, so it carries an open CORS header; it only ever returns raster images.
  if (path === '/open/img') {
    let iu; try { iu = checkUrl(query.get('url')); } catch { res.writeHead(400); res.end(); return true; }
    try {
      const r = await fetchGuarded(iu, { max: ASSET_MAX, accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8' });
      const type = r.type.split(';')[0].trim();
      if (!/^image\/(png|jpe?g|gif|webp|avif|bmp)$/.test(type)) { res.writeHead(415); res.end(); return true; }
      res.writeHead(200, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Content-Security-Policy': "default-src 'none'", 'Cache-Control': 'public, max-age=3600' });
      res.end(req.method === 'HEAD' ? undefined : r.body);
    } catch { res.writeHead(502); res.end(); }
    return true;
  }
  const asset = path === '/open/asset';
  let u;
  try { u = checkUrl(query.get('url')); } catch (e) { if (asset) { res.writeHead(400); res.end(); } else errorPage(res, 400, e.message); return true; }
  try {
    if (asset) {
      const r = await fetchGuarded(u, { max: ASSET_MAX, accept: 'image/avif,image/webp,image/*,text/css,font/*,*/*;q=0.5' });
      const type = r.type.split(';')[0].trim();
      if (!ASSET_TYPES.test(type)) { res.writeHead(415); res.end(); return true; }
      const body = type === 'text/css' ? Buffer.from(rewriteCss(r.body.toString('utf8'), r.url)) : r.body;
      res.writeHead(200, { 'Content-Type': type === 'text/css' ? 'text/css; charset=utf-8' : type, 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Cache-Control': 'private, max-age=300', 'Cross-Origin-Resource-Policy': 'same-origin' });
      res.end(body);
    } else {
      const r = await fetchGuarded(u, { max: PAGE_MAX, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1' });
      if (!/^(text\/html|application\/xhtml\+xml)/.test(r.type)) throw new UserError('That address isn\'t a web page.');
      const cs = (r.type.match(/charset=([\w-]+)/) || [])[1];
      let text; try { text = new TextDecoder(cs || 'utf-8').decode(r.body); } catch { text = r.body.toString('utf8'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PAGE_POLICY, 'Cache-Control': 'no-store' });
      res.end(rewriteHtml(text, r.url));
    }
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'That page couldn\'t be opened.';
    if (asset) { res.writeHead(502); res.end(); } else errorPage(res, 502, msg);
  }
  return true;
}
