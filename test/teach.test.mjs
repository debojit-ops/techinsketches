// Lessons are planned first and must teach their main concepts, each kind in its own way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copied, findPages, readPage } from '../engine/references.mjs';
import { runPython } from '../engine/run-python.mjs';
import { KINDS } from '../scripts/kinds.mjs';
import { codeProblems, fillTable, lessonProblems, sameNumber, toForm, toPage, writeLesson } from '../scripts/lesson.mjs';
import { planLesson } from '../scripts/outline.mjs';
import { applyScores, candidates, rewriteTurn } from '../scripts/plan.mjs';
import { lessonFor, splitStep, stepTopics } from '../src/lib/steps.mjs';

const vpn = () => toForm(JSON.parse(readFileSync(new URL('../content/lessons/vpn.json', import.meta.url), 'utf8')));
const lists = () => ({ ...vpn(), try: undefined, body: [
  { layout: 'idea', title: 'A row of values', text: ['A list keeps values in order.'], icons: [{ icon: 'queue', label: 'in order' }], covers: [0] },
  ...['Create', 'Read', 'Slice', 'Change', 'Loop'].map((title, i) => ({ layout: 'code', title, text: ['Look at the result.'], code: 'a = [1, 2]\nprint(a[0])', output: '1', covers: [i % 2] })),
  { layout: 'table', title: 'Methods to know', text: ['a is a list of marks.'], setup: 'a = [3, 1, 2]', calls: ['a.append(9)', 'a.sort()', 'a.pop()', 'a[1:]'].map(call => ({ call, does: 'Does it.' })), covers: [1] },
  { layout: 'dos', title: 'Mistakes', good_title: 'Fact', good: ['One', 'Two'], bad_title: 'Myth', bad: ['Three', 'Four'] },
], practice: ['One?', 'Two?', 'Three?'].map(q => ({ q, answer: 'Because.' })) });
const plan = { kind: 'code', goal: 'You can', core: ['creating', 'methods'], pages: [] };

test('the page found is about the topic, on the sites we chose', () => {
  assert.equal(findPages('Python lists')[0].url, 'https://www.geeksforgeeks.org/python/python-lists/');
  assert.ok(findPages('CAP theorem').some(p => /cap-theorem/.test(p.url)));
  assert.ok(findPages('pandas groupby').every(p => /geeksforgeeks|w3schools|freecodecamp/.test(p.url)));
  assert.deepEqual(findPages('zzqx vvkw'), []);
});
test('a page is read as its article, and copied sentences are noticed', () => {
  const p = readPage('https://www.w3schools.com/x.asp', '<nav><h1>Tutorials</h1>Menu</nav><div class="c" id="main"><h1>Lists</h1><p>A list is an ordered collection of items which can be changed after it was made.</p><h2>Slicing</h2><h2>Example</h2>');
  assert.equal(p.title, 'Lists'); assert.deepEqual(p.headings, ['Slicing']); assert.doesNotMatch(p.text, /Menu/);
  assert.equal(copied(['We say: a list is an ordered collection of items which can be changed after it was made.'], [p]).length, 1);
  assert.equal(copied(['A list keeps things in order and lets you change them.'], [p]).length, 0);
});
test('a lesson must teach every core concept in the way of its kind', () => {
  assert.deepEqual(lessonProblems(lists(), { plan }), []);
  const broken = (change, want) => { const l = lists(); change(l); assert.match(lessonProblems(l, { plan }).join('\n'), want); };
  broken(l => { l.body.forEach(s => { s.covers = [0]; }); }, /No section covers core concept 1: "methods"/);
  broken(l => { l.body = l.body.filter(s => s.layout !== 'table'); }, /"table" section/);
  broken(l => { delete l.practice; }, /practice is missing/);
  assert.match(lessonProblems(lists(), { plan: { ...plan, kind: 'maths' } }).join('\n'), /at least 2 "worked"/);
  for (const k of Object.values(KINDS)) assert.ok(k.rules([]).some(Boolean) && k.body[0] < k.body[1]);
});
test('results in a table come from Python, not from the AI', async () => {
  const s = { setup: 'a = [3, 1, 2]', calls: ['a.sort()', 'a.pop()', 'del a[0]', 'b = a[1:]', 'a[9]'].map(call => ({ call })) };
  assert.deepEqual(await fillTable(s, 'x', runPython), []);
  assert.deepEqual(s.calls.map(c => c.gives), ['[1, 2, 3]', '2', '[1, 2]', '[1, 2]', 'IndexError']);
});
test('a calculated answer must match its proof', async () => {
  assert.ok(sameNumber('5.333333', 'The variance is about 5.33.')); assert.ok(sameNumber('1200000', 'About 1,200,000 a day')); assert.ok(!sameNumber('5.33', 'It is 6.33.'));
  const l = { hook: {}, body: [{ layout: 'worked', proof: 'print((2+4+9)/3)', answer: 'The mean is 6.' }] };
  assert.match((await codeProblems(l, runPython))[0], /the proof gives 5.0/);
});
test('NumPy and pandas really run, but files stay closed', async () => {
  const [a, b, c] = await Promise.all(['import numpy as np\nprint(np.array([[1, 2], [3, 4]]).mean(axis=0))', 'import pandas as pd\nprint(pd.DataFrame({"a": [1, 2]})["a"].sum())', 'import pandas as pd\npd.DataFrame({"a": [1]}).to_csv("evil.csv")'].map(x => runPython(x)));
  assert.equal(a.output, '[2. 3.]'); assert.equal(b.output, '3'); assert.match(c.error, /files are not allowed/);
});
test('the plan is made from the chosen pages and a second AI adds what is missing', async () => {
  const said = { pages: { pages: [0, 1], search: [] }, outline: { kind: 'code', goal: 'You can', core: ['a', 'b', 'c', 'd'].map(item => ({ item, why: '' })), useful: [], skip: [], parts: ['only one'] }, gaps: { missing: [{ item: 'slicing', why: '' }], not_core: [] } };
  const p = await planLesson({ title: 'Python lists' }, { ask: async (_, r) => structuredClone(said[r.name]), read: async urls => urls.map(url => ({ url, site: 'S', title: 'T', headings: [], text: 'x' })) });
  assert.deepEqual(p.core, ['a', 'b', 'c', 'd', 'slicing']); assert.equal(p.pages.length, 2); assert.deepEqual(p.parts, []);
});
test('a lesson that leaves out a core concept is never published', async () => {
  const issue = { where: 'body 2', claim: 'c', problem: 'slicing is only mentioned', correction: 'show it', severity: 'missing' };
  const r = await writeLesson({ title: 'T', plan }, { paths: [], runPython, ask: async who => (who === 'writer' ? lists() : { issues: [issue] }) });
  assert.match(r.rejected, /does not teach enough/);
});
test('the new parts survive the trip to the page and back', () => {
  const p = toPage(lists(), 'x', 'how'); assert.ok(p.sections.some(s => s.layout === 'practice'));
  assert.deepEqual(lessonProblems({ ...toForm(p), body: lists().body }, { plan }), []);
});
test('a big step is split, and readers keep their ticks', () => {
  const r = { slug: 'a', name: 'A', order: 1, stages: [{ title: 'S', why: 'W', learn: ['Python basics: lists, dicts', 'NumPy'] }] };
  assert.ok(splitStep(r, 'Python basics: lists, dicts', ['Python lists', 'Python dicts']));
  assert.deepEqual(r.stages[0].learn.map(x => x.id), ['0:0', '0:0.1', '0:0.2', '0:1']);
  assert.equal(splitStep(r, 'Python basics: lists, dicts', ['Python lists']), false);
  const old = [{ topic: 'Python basics: lists, dicts', title: 'Python lists and dicts' }];
  assert.equal(lessonFor(r.stages[0].learn[1], old), undefined);
  const todo = stepTopics([r], [], old); assert.deepEqual(todo.map(t => t.title), ['Python lists', 'Python dicts', 'NumPy']);
  assert.equal(candidates(todo, old.map(l => ({ ...l, series: 'how' })), {})[0].title, 'Python lists');
});
test('weak topics are left out and the best go first', () => {
  const s = (id, n, useful = n) => ({ id, useful, asked: n, lasting: n, teachable: n, why: '' });
  const list = applyScores([{ series: 'vs', title: 'Weak alpha thing' }, { series: 'vs', title: 'Fine beta subject' }, { series: 'vs', title: 'Great gamma matter' }, { series: 'vs', title: 'Known delta item' }], [s(0, 2), s(1, 3), s(2, 5), s(3, 5, 1)]);
  assert.deepEqual(candidates(list, [], {}).map(t => t.title), ['Great gamma matter', 'Fine beta subject']);
});
test('old lessons are improved every other turn', () => {
  const fresh = { posted: '2027-01-02', written: '2027-01-02', kind: 'code' }, redone = { posted: '2026-12-20', written: '2027-01-03', kind: 'code' };
  assert.equal(rewriteTurn([{}], [fresh]), true); assert.equal(rewriteTurn([{}], [fresh, redone]), false); assert.equal(rewriteTurn([], [fresh]), false);
});
test('code in a sentence never breaks over two lines', async () => {
  const { rich } = await import('../src/lib/topics.mjs');
  assert.equal(rich('(3, 1) vs (1, 3)'), '<span class="nb">(3, 1)</span> vs <span class="nb">(1, 3)</span>');
  assert.equal(rich('Set b = a, or **n − 1**.'), 'Set <span class="nb">b = a,</span> or <b><span class="nb">n − 1</span></b>.');
  assert.equal(rich('Two people (both of them) agree - fine <b>'), 'Two people (both of them) agree - fine &lt;b>');
  const l = lists(); l.body[1].title = '(3,) vs (3, 1)';
  assert.match(lessonProblems(l, { plan }).join('\n'), /title in words/);
});
test('big text knows its own length, and a long title is a name with a smaller line', async () => {
  const { sized, titleParts, widest } = await import('../src/lib/topics.mjs');
  assert.deepEqual(titleParts('NumPy arrays: create, shape, slice'), { name: 'NumPy arrays', more: 'Create, shape, slice' });
  assert.deepEqual(titleParts('HTTP vs HTTPS'), { name: 'HTTP vs HTTPS' });
  assert.equal(sized('**Two** words'), '--len:9;--word:5'); assert.equal(widest('a = 1\nprint(a)'), 8);
});
