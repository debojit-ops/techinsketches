import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BATCH, PUBLIC_KEY, evening, handle, keyOf, validEndpoint, vapidHeader } from '../bell/worker.mjs';
import { BELL } from '../src/lib/bell.mjs';

const memory = () => { const m = new Map(); return { m,
  get: async k => m.get(k)?.v ?? null, put: async (k, v, o = {}) => { m.set(k, { v, meta: o.metadata }); }, delete: async k => { m.delete(k); },
  list: async ({ prefix, limit, cursor }) => { const all = [...m.keys()].filter(k => k.startsWith(prefix) && (!cursor || k > cursor)).sort(), keys = all.slice(0, limit);
    return { keys: keys.map(name => ({ name, metadata: m.get(name).meta })), list_complete: all.length <= limit, cursor: keys.at(-1) }; } }; };
const FCM = n => `https://fcm.googleapis.com/fcm/send/abc${n}`;
const post = (path, body, origin = 'https://techinsketches.pages.dev') => new Request(`https://w.test${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('the website and the worker use the same public key', () => assert.equal(BELL.publicKey, PUBLIC_KEY));

test('only real browser push addresses, only from our website', async () => {
  assert.ok(validEndpoint(FCM(1))); assert.ok(!validEndpoint('https://evil.test/x')); assert.ok(!validEndpoint('http://fcm.googleapis.com/x'));
  const env = { BELL: memory() };
  assert.equal((await handle(post('/subscribe', { endpoint: FCM(1) }, 'https://copycat.test'), env)).status, 403);
  assert.equal((await handle(post('/subscribe', { endpoint: 'https://evil.test/x' }), env)).status, 400);
  assert.equal((await handle(post('/subscribe', { endpoint: FCM(1) }), env)).status, 200);
  assert.equal(env.BELL.m.get(await keyOf(FCM(1))).meta.e, FCM(1));
  await handle(post('/unsubscribe', { endpoint: FCM(1) }), env); assert.equal(env.BELL.m.size, 0);
});

test('the signature checks out with our public key', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const h = await vapidHeader(FCM(1), await crypto.subtle.exportKey('jwk', pair.privateKey), Date.parse('2026-12-21T13:00:00Z'));
  const [, jwt] = h.match(/^vapid t=([^,]+), k=/), [a, b, sig] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://fcm.googleapis.com');
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Buffer.from(sig, 'base64url'), new TextEncoder().encode(`${a}.${b}`)));
});

test('one alert a day, in batches, and browsers that left are removed', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const env = { BELL: memory(), SITE: 'https://site.test', VAPID_PRIVATE: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) };
  for (let i = 0; i < BATCH + 5; i++) await env.BELL.put(await keyOf(FCM(i)), '1', { metadata: { e: FCM(i) } });
  const sent = [], lessons = [{ slug: 'a', title: 'A', posted: '2026-12-21T10:00:00Z' }];
  const fetch = async (url, o) => { if (url.endsWith('/latest.json')) return new Response(JSON.stringify(lessons)); sent.push(url); return new Response(null, { status: url.endsWith('abc0') ? 410 : 201 }); };
  const now = Date.parse('2026-12-21T13:00:00Z'), quiet = () => {};
  await evening(env, { now, fetch, log: quiet }); assert.equal(sent.length, BATCH); assert.equal(JSON.parse(await env.BELL.get('round')).active, true);
  await evening(env, { now: now + 300_000, fetch, log: quiet }); assert.equal(sent.length, BATCH + 5); assert.equal(JSON.parse(await env.BELL.get('round')).active, false);
  assert.equal(await env.BELL.get(await keyOf(FCM(0))), null, 'a browser that turned notifications off is removed');
  await evening(env, { now: now + 600_000, fetch, log: quiet }); assert.equal(sent.length, BATCH + 5, 'only once a day');
  await evening(env, { now: now + 86_400_000, fetch, log: quiet }); assert.equal(sent.length, BATCH + 5, 'no new lessons, no alert');
  lessons.push({ slug: 'b', title: 'B', posted: '2026-12-22T09:00:00Z' });
  await evening(env, { now: now + 86_400_000 + 300_000, fetch, log: quiet }); assert.equal(sent.length, 2 * BATCH + 5);
});
