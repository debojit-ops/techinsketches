// The website's bell. People who tap it and allow notifications get one alert a day about new lessons, at about 18:30 in India.
// No name or email: a browser only gives us its anonymous delivery address (the "endpoint"), which is kept in Cloudflare KV.
// The alert carries no text: the browser then reads /latest.json from the website and shows the newest lesson itself.
// Secret: VAPID_PRIVATE, the private half of the key pair, as JSON. Its public half is in src/lib/bell.mjs.
// Deploy from this folder: npx wrangler deploy
export const PUBLIC_KEY = 'BLBoVuhE0WJHQcY8biDRsPXTmwRYNV-1lYpAXrlnedfbePvDy19T185LuLBUQV2o6qZTBOoscyaStaTRr_rv9zY';
// A free worker may make about 50 requests a run, so each run alerts BATCH browsers and the next run carries on.
// The cron runs every 5 minutes from 13:00 to 14:55 UTC (18:30 to 20:25 in India): 24 runs, so about 960 browsers a day.
export const BATCH = 40, ROUND_GAP = 20 * 3_600_000;
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com|web\.push\.apple\.com)$/;
const ORIGINS = /^(https:\/\/([\w-]+\.)?techinsketches\.pages\.dev|http:\/\/localhost:\d+)$/;

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = s => b64url(new TextEncoder().encode(s));
export async function keyOf(endpoint) { return `s:${b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))).slice(0, 32)}`; }

/** Only real browser push services, so the bell can't be used to send requests anywhere else. */
export function validEndpoint(endpoint) {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname) && endpoint.length < 900; } catch { return false; }
}

/** The signed note that proves the alert comes from us (VAPID). */
export async function vapidHeader(endpoint, privateJwk, now = Date.now()) {
  const key = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const body = `${enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'https://techinsketches.pages.dev' }))}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(body));
  return `vapid t=${body}.${b64url(sig)}, k=${PUBLIC_KEY}`;
}

const answer = (req, status, data) => new Response(data === undefined ? null : JSON.stringify(data), { status, headers: {
  'Content-Type': 'application/json', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin',
  ...(ORIGINS.test(req.headers.get('Origin') ?? '') && { 'Access-Control-Allow-Origin': req.headers.get('Origin') }),
} });

export async function handle(req, env) {
  const { pathname } = new URL(req.url);
  if (req.method === 'OPTIONS') return answer(req, 204);
  if (req.method !== 'POST' || !['/subscribe', '/unsubscribe'].includes(pathname)) return answer(req, 404, { error: 'not here' });
  if (!ORIGINS.test(req.headers.get('Origin') ?? '')) return answer(req, 403, { error: 'only from the website' });
  const { endpoint } = await req.json().catch(() => ({}));
  if (!validEndpoint(endpoint)) return answer(req, 400, { error: 'not a browser push address' });
  const key = await keyOf(endpoint);
  if (pathname === '/subscribe') await env.BELL.put(key, '1', { metadata: { e: endpoint } });
  else await env.BELL.delete(key);
  return answer(req, 200, { ok: true });
}

/** One run of the evening alert. Starts a round when there are lessons newer than the last alert, then works through the browsers in batches. */
export async function evening(env, { now = Date.now(), fetch = globalThis.fetch, log = console.log } = {}) {
  let round = JSON.parse(await env.BELL.get('round') ?? '{}');
  if (!round.active) {
    if (round.started && now - round.started < ROUND_GAP) return log('Already alerted today.');
    const lessons = await (await fetch(`${env.SITE}/latest.json`)).json();
    const newest = lessons.map(l => l.posted).sort().at(-1);
    if (!newest || (round.newest && newest <= round.newest)) return log('No new lessons since the last alert.');
    round = { active: true, started: now, newest, cursor: undefined, sent: 0, gone: 0 };
  }
  const page = await env.BELL.list({ prefix: 's:', limit: BATCH, cursor: round.cursor }), jwk = JSON.parse(env.VAPID_PRIVATE);
  await Promise.all(page.keys.map(async k => {
    const endpoint = k.metadata?.e; if (!endpoint) return;
    const res = await fetch(endpoint, { method: 'POST', headers: { Authorization: await vapidHeader(endpoint, jwk, now), TTL: '43200', Urgency: 'normal', 'Content-Length': '0' } }).catch(() => null);
    if (res && (res.status === 404 || res.status === 410)) { await env.BELL.delete(k.name); round.gone++; } // the person turned notifications off
    else if (res?.ok) round.sent++;
  }));
  Object.assign(round, page.list_complete ? { active: false, cursor: undefined } : { cursor: page.cursor });
  await env.BELL.put('round', JSON.stringify(round));
  log(`Alerted ${round.sent} browsers so far${round.gone ? `, ${round.gone} gone` : ''}${round.active ? '; more next run' : '; done for today'}.`);
}

export default { fetch: handle, scheduled: (_, env) => evening(env) };
