import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COPIERS, onRequest } from '../functions/_middleware.js';

const ask = ua => onRequest({ request: new Request('https://x/', { headers: { 'user-agent': ua } }), next: async () => new Response('page') });
test('site downloaders are turned away, browsers and search engines are not', async () => {
  for (const ua of ['Mozilla/4.5 (compatible; HTTrack 3.0x; Windows 98)', 'Wget/1.21.4', 'SiteSucker for macOS', 'Scrapy/2.11']) assert.equal((await ask(ua)).status, 403, ua);
  for (const ua of ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', 'Mozilla/5.0 (compatible; Googlebot/2.1)', 'facebookexternalhit/1.1', '']) assert.equal(await (await ask(ua)).text(), 'page', ua);
  assert.ok(!COPIERS.test('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'));
});
