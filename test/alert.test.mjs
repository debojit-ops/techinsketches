// The bell's alert (public/sw.js), run with a pretend browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

process.chdir(path.resolve(import.meta.dirname, '..')); // also when the tests start from another folder
const hoursAgo = h => new Date(Date.now() - h * 3600_000).toISOString();
const lesson = (slug, hook, h, title = `Title ${slug}`) => ({ slug, title, hook, minutes: 5, posted: hoursAgo(h) });
function browser(latest) {
  const on = {}, shown = [], opened = [];
  const self = { addEventListener: (k, f) => { on[k] = f; }, registration: { showNotification: async (title, o) => { shown.push({ title, ...o }); } }, clients: { openWindow: async u => { opened.push(u); } } };
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, Date, fetch: async () => { if (!latest) throw new Error('offline'); return { json: async () => latest }; } });
  const run = async (k, e = {}) => { let p; on[k]({ ...e, waitUntil: x => { p = x; } }); await p; };
  return { shown, opened, run };
}

test('the alert asks the newest question, shows its drawing and counts only the last day', async () => {
  const b = browser([lesson('a', 'A plain statement.', 1), lesson('b', 'Which number is to blame?', 2), lesson('c', 'Who is that?', 5), lesson('old', 'Old?', 26)]);
  await b.run('push'); const [n] = b.shown;
  assert.equal(n.title, 'Which number is to blame?');
  assert.equal(n.body, 'Title b, explained in 5 min. Plus 2 more new today.');
  assert.equal(n.image, '/og/b.jpg');
  assert.equal(n.data.url, '/s/b/');
  assert.deepEqual([...n.actions].map(a => a.action), ['read', 'all']);
  await b.run('notificationclick', { action: 'all', notification: { close() {}, data: n.data } });
  await b.run('notificationclick', { action: '', notification: { close() {}, data: n.data } });
  assert.deepEqual(b.opened, ['/explore/', '/s/b/']);
});

test('one lesson, long questions, and no internet', async () => {
  let b = browser([lesson('a', 'A plain statement.', 1)]); await b.run('push');
  assert.equal(b.shown[0].title, 'A plain statement.'); assert.equal(b.shown[0].body, 'Title a, explained in 5 min.'); assert.equal(b.shown[0].actions.length, 1);
  b = browser([lesson('a', `${'long '.repeat(20)}?`, 1), lesson('b', 'Short?', 2)]); await b.run('push');
  assert.equal(b.shown[0].title, 'Short?');
  b = browser(null); await b.run('push');
  assert.equal(b.shown.length, 1); assert.equal(b.shown[0].image, undefined);
  await b.run('notificationclick', { action: '', notification: { close() {}, data: b.shown[0].data } }); assert.deepEqual(b.opened, ['/explore/']);
});

test('the small icon has see-through parts: Android paints every solid pixel white', async () => {
  const b = browser([lesson('a', 'Q?', 1)]); await b.run('push');
  const png = fs.readFileSync(`public${b.shown[0].badge}`);
  assert.equal(png[25], 6, 'a PNG with transparency (colour type 6)');
  assert.notEqual(b.shown[0].badge, b.shown[0].icon);
  assert.ok(!/badge: '\/icon\.png'/.test(fs.readFileSync('src/components/Bell.astro', 'utf8')), 'the welcome alert too');
});

test('a sideways row that snaps keeps its left space', () => {
  const css = fs.readFileSync('src/styles/site.css', 'utf8');
  assert.match(css.match(/\.start-row \{[^}]*scroll-snap-type[^}]*\}/)[0], /scroll-padding-inline: var\(--edge\)/);
});
