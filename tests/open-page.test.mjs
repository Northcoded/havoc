import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { isBlockedAddress, checkUrl, rewriteHtml, rewriteCss, handle, PAGE_POLICY } from '../scripts/open-page.mjs';

test('private, local and reserved addresses are refused', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.4.25', '172.16.0.9', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:192.168.1.1', '::ffff:127.0.0.1'])
    assert.equal(isBlockedAddress(ip), true, ip);
  for (const ip of ['93.184.216.34', '1.1.1.1', '2606:4700:4700::1111']) assert.equal(isBlockedAddress(ip), false, ip);
  assert.equal(isBlockedAddress('not an ip'), true);
});

test('only plain web addresses get through', () => {
  for (const bad of ['file:///etc/passwd', 'ftp://example.com/', 'javascript:alert(1)', 'http://user:pw@example.com/', 'http://example.com:8080/', 'http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://192.168.4.25:80/', 'http://nas.local/', 'http://router.lan/', 'nonsense'])
    assert.throws(() => checkUrl(bad), undefined, bad);
  assert.equal(checkUrl('https://example.com/a#frag').href, 'https://example.com/a');
});

test('a fetched page loses its scripts and loads everything back through Havoc', () => {
  const base = new URL('https://example.com/news/story.html');
  const out = rewriteHtml(`<html><head><base href="https://evil.example/"><meta http-equiv="refresh" content="0;url=https://evil.example">
    <script>alert(1)</script><script src="https://cdn.example/app.js"></script><link rel="preload" href="/app.js" as="script">
    <link rel="stylesheet" href="/css/site.css"><style>body{background:url(/bg.png)}</style></head>
    <body onload="alert(2)"><a href="/other" target="_blank" onclick="x()">Other</a><a href="javascript:alert(3)">bad</a>
    <img src="pic.jpg" srcset="pic-2x.jpg 2x, pic-3x.jpg 3x" onerror="alert(4)"><img data-src="lazy.jpg" src="data:image/gif;base64,R0lGOD">
    <iframe src="https://evil.example"></iframe><object data="x.swf"></object><form action="/login"><input name=q></form>
    <div style="background-image:url('tile.png')">hi</div><noscript><img src="ns.jpg"></noscript></body></html>`, base);
  assert.doesNotMatch(out, /<script(?![^>]*\/sites\/bar\.js)/i, 'no page scripts');
  assert.doesNotMatch(out, /onload|onclick|onerror|javascript:/i, 'no handlers or javascript: links');
  assert.doesNotMatch(out, /<iframe|<object|<base|http-equiv/i, 'no frames, plugins, base or refresh');
  assert.doesNotMatch(out, /rel="preload"/i);
  assert.match(out, /href="\/open\?url=https%3A%2F%2Fexample\.com%2Fother"/, 'links stay inside Havoc');
  assert.doesNotMatch(out, /target=/);
  assert.match(out, /src="\/open\/asset\?url=https%3A%2F%2Fexample\.com%2Fnews%2Fpic\.jpg"/, 'pictures through the asset route');
  assert.match(out, /pic-2x\.jpg 2x/);
  assert.match(out, /src="\/open\/asset\?url=https%3A%2F%2Fexample\.com%2Fnews%2Flazy\.jpg"/, 'lazy pictures get their real address');
  assert.match(out, /href="\/open\/asset\?url=https%3A%2F%2Fexample\.com%2Fcss%2Fsite\.css"/, 'stylesheets through the asset route');
  assert.match(out, /url\("\/open\/asset\?url=https%3A%2F%2Fexample\.com%2Fbg\.png"\)/, 'css urls rewritten');
  assert.match(out, /url\(&quot;\/open\/asset\?url=https%3A%2F%2Fexample\.com%2Fnews%2Ftile\.png&quot;\)/, 'inline style urls rewritten');
  assert.match(out, /action="#"/, 'forms go nowhere');
  assert.match(out, /ns\.jpg/, 'noscript content kept');
  assert.match(out, /<script src="\/sites\/bar\.js"><\/script><\/body>/, 'Havoc bar added');
  assert.match(PAGE_POLICY, /script-src 'self';/, 'only Havoc\'s own scripts may run');
});

test('css imports and urls are routed through Havoc', () => {
  const css = rewriteCss('@import "theme.css"; a{background:url(data:image/png;base64,AA)} b{background:url("/x.png")}', new URL('https://example.com/s/main.css'));
  assert.match(css, /@import url\("\/open\/asset\?url=https%3A%2F%2Fexample\.com%2Fs%2Ftheme\.css"\)/);
  assert.match(css, /url\(data:image\/png;base64,AA\)/);
  assert.match(css, /url\("\/open\/asset\?url=https%3A%2F%2Fexample\.com%2Fx\.png"\)/);
});

test('switched off unless HAVOC_PROXY is set, and it refuses local addresses when on', async () => {
  const call = async (path, q) => {
    const res = { status: 0, headers: {}, body: '', writeHead(s, h) { this.status = s; Object.assign(this.headers, h || {}); }, end(b) { this.body = String(b || ''); } };
    await handle({}, res, path, new URLSearchParams(q));
    return res;
  };
  const was = process.env.HAVOC_PROXY;
  try {
    delete process.env.HAVOC_PROXY;
    assert.equal(JSON.parse((await call('/open/status', '')).body).enabled, false);
    assert.equal((await call('/open', 'url=https://example.com/')).status, 403);
    assert.equal((await call('/open/img', 'url=https://example.com/a.jpg')).status, 403);
    process.env.HAVOC_PROXY = '1';
    assert.equal(JSON.parse((await call('/open/status', '')).body).enabled, true);
    const local = await call('/open', 'url=http://127.0.0.1/');
    assert.equal(local.status, 400);
    assert.match(local.body, /private or local network/);
    assert.equal((await call('/open/asset', 'url=http://192.168.1.1/x.png')).status, 400);
    assert.equal((await call('/open/img', 'url=http://192.168.1.1/x.png')).status, 400);
    assert.equal((await call('/open/img', 'url=file:///etc/passwd')).status, 400);
  } finally { if (was == null) delete process.env.HAVOC_PROXY; else process.env.HAVOC_PROXY = was; }
});

test('a name that resolves to the local machine is refused at connection time', async () => {
  // a real server on 127.0.0.1 that must never be reached through the proxy
  let hit = false;
  const srv = http.createServer((q, r) => { hit = true; r.end('secret'); }).listen(0, '127.0.0.1');
  await new Promise(r => srv.once('listening', r));
  const was = process.env.HAVOC_PROXY; process.env.HAVOC_PROXY = '1';
  try {
    const res = { status: 0, body: '', writeHead(s) { this.status = s; }, end(b) { this.body = String(b || ''); } };
    // "localtest.me"-style names aren't available offline, so use a name the resolver maps to 127.0.0.1 on any system
    await handle({}, res, '/open', new URLSearchParams('url=http://localhost.:80/'));
    assert.notEqual(res.status, 200);
    assert.equal(hit, false);
  } finally { srv.close(); if (was == null) delete process.env.HAVOC_PROXY; else process.env.HAVOC_PROXY = was; }
});
