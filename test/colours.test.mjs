import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

process.chdir(path.resolve(import.meta.dirname, '..')); // the lessons are read from here
const { mixColours, topics } = await import('../src/lib/topics.mjs');

test('neighbours never share a colour, and the front page uses all six', () => {
  topics.forEach((t, i) => { for (const o of [1, 2, 3].map(n => topics[i + n]).filter(Boolean)) assert.notEqual(t.theme, o.theme, `${t.slug} and ${o.slug}`); });
  assert.equal(new Set(topics.slice(0, 12).map(t => t.theme)).size, 6);
});
test('hardly any lesson sits above one of its own colour in rows of 5, 7 or 10', () => {
  for (const row of [5, 7, 10]) { const same = topics.filter((t, i) => topics[i + row]?.theme === t.theme).length; assert.ok(same <= topics.length * 0.05, `${same} in rows of ${row}`); }
});
test('a new lesson leaves the colours of the others alone', () => {
  const list = topics.map(t => ({ slug: t.slug })); mixColours(list); const before = list.map(t => t.theme);
  assert.deepEqual(mixColours([{ slug: 'brand-new' }, ...list]).slice(1).map(t => t.theme), before);
});
