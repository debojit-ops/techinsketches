import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessonProblems, toForm } from '../scripts/lesson.mjs';
import { stepTopics, lessonFor } from '../src/lib/steps.mjs';

const vpn = toForm(JSON.parse(readFileSync(new URL('../content/lessons/vpn.json', import.meta.url), 'utf8')));
const map = (order, slug, learn) => ({ slug, name: slug, order, stages: [{ title: 'S', why: 'W', learn }] });

test('every roadmap step becomes a topic, first roadmap first, once', () => {
  const t = stepTopics([map(2, 'b', ['Docker basics']), map(1, 'a', ['DNS records', 'SQL vs NoSQL'])], [{ title: 'Docker basics' }], []);
  assert.deepEqual(t.map(x => x.title), ['DNS records', 'SQL vs NoSQL']);
  assert.equal(t[1].series, 'vs'); assert.equal(t[1].first, true);
  assert.deepEqual(t[1].roadmap.before, ['DNS records']);
});

test('a step links to the lesson written for it', () => {
  assert.equal(lessonFor('DNS records', [{ topic: 'Caching', title: 'Caching' }, { topic: 'DNS records', title: 'How DNS finds a site' }]).title, 'How DNS finds a site');
  assert.equal(lessonFor('DNS records', [{ topic: 'Caching', title: 'Caching' }]), undefined);
});

test('a roadmap lesson must bust myths, give smart choices and say how to check the AI', () => {
  assert.deepEqual(lessonProblems(vpn), []);
  const deep = lessonProblems(vpn, { deep: true });
  for (const want of ['Myth', 'when to choose', 'Check the AI']) assert.ok(deep.some(p => p.includes(want)), want);
});
