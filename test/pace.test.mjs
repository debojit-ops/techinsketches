// How fast the website writes, what comes next, and which AI may write
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidates, due, quiet, writersNow } from '../scripts/plan.mjs';
import { createAsk } from '../engine/llm.mjs';
import { reviewPrompt } from '../scripts/lesson.mjs';

const day = Date.parse('2026-12-21T00:00:00Z');
const run = (count, roads = 0, perDay = null) => { let last = '2026-12-20T23:59:00Z'; const made = []; for (let m = 0; m < 24 * 60; m += 10) { const now = day + m * 60_000; const n = due(last, count, now, perDay, roads); for (let i = 0; i < n; i++) made.push(now); if (n) last = new Date(now).toISOString(); } return made; };
const india = t => new Date(t + 330 * 60_000).getUTCHours();

test('about 14 lessons a day while roadmap steps are left, never between midnight and 5 am in India', () => {
  const made = run(60, 100);
  assert.ok(made.length >= 13 && made.length <= 15, `${made.length}`);
  assert.ok(made.every(t => india(t) >= 5), 'quiet at night: the Reels use the AI then');
});
test('without roadmap steps: 10 a day until 150 lessons, then 2; the owner\'s pace still wins', () => {
  assert.ok([9, 10].includes(run(60).length), `${run(60).length}`);
  assert.equal(run(200).length, 2);
  assert.equal(run(200, 100, 4).length, 4);
});
test('quiet hours are midnight to 5 am in India', () => {
  assert.equal(quiet(Date.parse('2026-12-21T18:40:00Z')), true); // 00:10
  assert.equal(quiet(Date.parse('2026-12-21T23:20:00Z')), true); // 04:50
  assert.equal(quiet(Date.parse('2026-12-21T23:35:00Z')), false); // 05:05
  assert.equal(quiet(Date.parse('2026-12-21T18:20:00Z')), false); // 23:50
});

const road = (title, n) => ({ series: 'how', title, first: true, roadmap: { slug: 'system-design', n } });
const lesson = (topic, roadmap, i) => ({ topic, title: topic, series: 'how', ...(roadmap && { roadmap: 'system-design' }), posted: new Date(1.8e12 + i * 1e6).toISOString() });
test('after 4 roadmap lessons comes 1 everyday lesson; a topic the owner chose always comes first', () => {
  const list = [road('Load balancers', 1), road('Caching basics', 2), { series: 'wonder', title: 'Why phones get hot' }, { series: 'interview', title: 'Reverse a linked list' }];
  const four = ['A step', 'B step', 'C step', 'D step'].map((t, i) => lesson(t, true, i));
  assert.equal(candidates(list, four.slice(0, 3), {})[0].title, 'Load balancers');
  assert.equal(candidates(list, four, {})[0].roadmap, undefined, 'an everyday lesson after 4 roadmap ones');
  assert.equal(candidates(list, [...four, lesson('Why x', false, 9)], {})[0].title, 'Load balancers', 'then roadmaps again');
  const chosen = { series: 'vs', title: 'Stack vs heap memory', first: true };
  assert.equal(candidates([...list, chosen], four.slice(0, 2), {})[0].title, 'Stack vs heap memory');
});

const models = { writer: ['claude:sonnet', 'gemini:gemini-3.6-flash'], checker: ['groq:qwen/qwen3.8-27b'] };
test('Claude alone writes while there is time; after 6 hours without a lesson the backups may help', () => {
  const now = Date.parse('2026-12-22T10:00:00Z');
  assert.deepEqual(writersNow(models, '2026-12-22T06:00:00Z', now).writer, ['claude:sonnet']);
  assert.deepEqual(writersNow(models, '2026-12-22T03:00:00Z', now).writer, models.writer);
  assert.deepEqual(writersNow({ ...models, writer: ['gemini:gemini-3.6-flash'] }, '2026-12-22T09:00:00Z', now).writer, ['gemini:gemini-3.6-flash'], 'no Claude here: nothing to wait for');
  assert.deepEqual(writersNow(models, '2026-12-22T09:00:00Z', now).checker, models.checker);
});

test('a backup model gets the rules again at the end of its prompt; Claude does not need them', async () => {
  const seen = [];
  const fetch = async (url, o) => { seen.push(JSON.parse(o.body).messages.at(-1).content); return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 }); };
  const ask = createAsk({ keys: { groq: 'k' }, settings: { models: { writer: ['groq:x'] } }, fetch, log: () => {} });
  await ask('writer', { system: 's', prompt: 'p', schema: {}, recap: 'Check: titles max 44.' });
  assert.match(seen[0], /^p\n\nCheck: titles max 44\.$/);
});

test('the fact check also looks at whether each drawing fits its words', () => {
  assert.match(reviewPrompt({ title: 'T' }, '', { hook: {}, guess: { options: [] }, check: { options: [] } }).system, /drawing/i);
});
