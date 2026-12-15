import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../public/tool-registry.js', import.meta.url), 'utf8');
const context = { window: {} };
vm.runInNewContext(src, context);
const { tools, byId, byKey, groups } = context.window.HavocTools;

test('one identity for each selected tool (no duplicate Fire/Water/Acid)', () => {
  const ids = tools.map(t => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['fire', 'water', 'acid', 'lava', 'snow', 'sand']) assert.equal(ids.filter(x => x === id).length, 1);
});
test('every tool has exactly one valid target route', () => {
  for (const t of tools) {
    assert.ok(t.name && t.description && t.color, t.id);
    assert.ok(['rigid', 'cells', 'ambient'].includes(t.route), t.id);
    assert.equal(byId[t.id].id, t.id);
    if (t.route === 'cells') assert.ok(t.material || t.action, t.id);
    if (t.route === 'rigid') assert.ok(t.rigid, t.id);
    if (t.route === 'ambient') assert.ok(t.ambient, t.id);
    assert.ok(groups.includes(t.group), t.id);
  }
});
test('number shortcuts are unique across both old engines', () => {
  const keys = tools.filter(t => t.key).map(t => t.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(byKey['3'].id, 'fire');
  assert.equal(byKey['4'].id, 'water');
});
test('the source keeps compatibility entrypoints and avoids loading from a remote CDN', () => {
  const host = readFileSync(new URL('../public/unified-world.js', import.meta.url), 'utf8');
  const lab = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(host, /window\.HavocUnifiedWorld = api/);
  assert.match(host, /kind: 'ambient'/);
  assert.match(host, /window\.CadenceFX = fxAdapter/);
  assert.match(host, /removeEventListener\('havoc:fx', fxHandler\)/);
  assert.match(lab, /data-havoc-material-lab/);
  assert.match(lab, /src="havoc\.js"/);
  assert.match(lab, /Havoc\.start\('elements'\)/);
  assert.match(lab, /renderStyle:style/);
  const redirect = readFileSync(new URL('../public/visual-lab.html', import.meta.url), 'utf8');
  assert.match(redirect, /url=\//);
  for (const match of lab.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(match[1]);
  assert.doesNotMatch(host, /https?:\/\//);
});
