import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { lessonProblems, codeProblems, placeAnswer, toForm, toPage, writeLesson } from '../scripts/lesson.mjs';
import { due, candidates, newIdeas } from '../scripts/plan.mjs';
import { find, words } from '../src/lib/find.mjs';
import { runPython } from '../engine/run-python.mjs';

const read = f => JSON.parse(readFileSync(new URL(`../content/${f}`, import.meta.url), 'utf8'));
const paths = read('paths.json');
const form = slug => toForm(read(`lessons/${slug}.json`));
const good = () => structuredClone(form('vpn'));
const issue = severity => ({ where: 'body 1', claim: 'c', problem: 'P', correction: 'the right fact', severity });
function deps(drafts, checks = []) {
  const asked = [];
  return { asked, paths, runPython: async () => ({ ok: true, output: '' }), ask: async (who, r) => { asked.push({ who, ...r }); return who === 'writer' ? drafts.shift() : { issues: checks.shift() ?? [] }; } };
}
const five = () => Array.from({ length: 5 }, good);

for (const f of readdirSync(new URL('../content/lessons', import.meta.url))) test(`lesson ${f} follows the rules and its code is true`, async () => {
  const l = form(f.replace('.json', ''));
  assert.deepEqual(lessonProblems(l), []);
  assert.deepEqual(await codeProblems(l, runPython), []);
});
test('problems are found', () => {
  const broken = (change, want) => { const l = good(); change(l); assert.match(lessonProblems(l).join('\n'), want); };
  broken(l => { l.body[0].text[0] = 'word '.repeat(40); }, /over 30 words/);
  broken(l => { l.body[0].title = 'x'.repeat(60); }, /limit is 44/);
  broken(l => { l.check.options.pop(); }, /options has 2/);
  broken(l => { l.guess.answer = 3; }, /0, 1 or 2/);
  broken(l => { l.guess.why = 'The second one is right.'; }, /by its place/);
  broken(l => { l.body[0].icons[0].icon = 'dragon'; }, /no "dragon"/);
  broken(l => { l.faq[0].a = 'See https://example.com'; }, /links/);
  broken(l => { l.body[0].text[0] = 'An ==open mark.'; }, /unclosed/);
  broken(l => { delete l.try; }, /try, steps is missing/);
});
test('a wrong or confusing lesson is sent back with the reason', async () => {
  for (const s of ['wrong', 'unclear']) {
    const d = deps([good(), good()], [[issue(s)]]);
    assert.equal((await writeLesson({ title: 'T' }, d)).drafts, 2);
    assert.match(d.asked[2].prompt, /the right fact/);
  }
});
test('false lessons are never used, true ones that stay a little unclear are', async () => {
  assert.match((await writeLesson({ title: 'T' }, deps(five(), Array(5).fill([issue('misleading')])))).rejected, /fact check/);
  assert.ok((await writeLesson({ title: 'T' }, deps(five(), Array(5).fill([issue('unclear')])))).lesson);
  assert.match((await writeLesson({ title: 'T' }, deps([good()], [[issue('unsafe')]]))).rejected, /not suitable/);
});
test('moving the answer keeps it right', () => {
  const spots = new Set();
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const r = placeAnswer({ q: 'q', options: ['x', 'y', 'RIGHT'], answer: 2, why: 'w' }, seed);
    assert.equal(r.options[r.answer], 'RIGHT');
    spots.add(r.answer);
  }
  assert.ok(spots.size > 1);
});
test('a page turned into a form and back keeps its sections', () => {
  const kinds = p => p.sections.map(s => s.layout).sort();
  assert.deepEqual(kinds(toPage(good(), 'vpn', 'how')), kinds(read('lessons/vpn.json')));
});
test('search forgives typos but does not match inside words', () => {
  const items = [{ words: words('Why phone batteries get tired battery') }, { words: words('How strangers trick an AI explains rain') }];
  assert.deepEqual(find('batery', items), { hits: [items[0]], close: true });
  assert.deepEqual(find('ai', items).hits, [items[1]]);
  assert.equal(find('rai', [items[0]]).hits.length, 0);
  const plural = [{ words: words('Why phone batteries get tired') }];
  for (const q of ['battery', 'batery', 'phones']) assert.equal(find(q, plural).hits.length, 1, q);
});
test('a lesson is due every two hours, with one extra after a long gap', () => {
  const now = Date.parse('2026-12-19T12:00:00Z'), ago = min => new Date(now - min * 60_000).toISOString();
  assert.deepEqual([30, 100, 106, 200, 240, 2000].map(m => due(ago(m), now)), [0, 0, 1, 1, 2, 2]);
});
test('topics take turns, and used or failed ones are left out', () => {
  const list = [['how', 'How GPS knows where you are'], ['how', 'How a QR code works'], ['vs', 'Stack vs heap memory'], ['vs', 'TCP vs UDP'], ['wonder', 'Why phones get hot']].map(([series, title]) => ({ series, title }));
  const lessons = [{ topic: 'TCP vs UDP Protocols', title: 'TCP vs UDP: careful or quick', series: 'vs', posted: '2026-12-19T10:00:00Z' }];
  assert.deepEqual(candidates(list, lessons, { 'why-phones-get-hot': { tries: 2 } }).map(t => t.title), ['How GPS knows where you are', 'Stack vs heap memory', 'How a QR code works']);
});
test('new ideas are cleaned before they join the list', () => {
  const idea = (title, series = 'how') => ({ title, series, wiki: ['A', 'B', 'C'] });
  assert.deepEqual(newIdeas([idea('How QR codes work'), idea('How a QR code works'), idea('How radar sees planes', 'news'), idea('How <b>tags</b> work'), idea('Stack vs heap')], ['Stack vs heap memory']).map(t => [t.title, t.wiki.length]), [['How QR codes work', 2]]);
});
test('a rewrite leaves out the example lesson, so it fits small free limits', async () => {
  const d = deps([good(), good()], [[issue('wrong')]]);
  await writeLesson({ title: 'T' }, d);
  const [first, second] = d.asked.filter(x => x.who === 'writer').map(x => x.prompt);
  assert.match(first, /A finished lesson/); assert.doesNotMatch(second, /A finished lesson/);
});
test('the checker sees the right answer in words, and small doubts end after the third draft', async () => {
  const d = deps(five(), Array(5).fill([issue('unclear')])), r = await writeLesson({ title: 'T' }, d);
  assert.equal(r.drafts, 3);
  const seen = d.asked.find(x => x.who === 'checker').prompt, l = good();
  assert.ok(seen.includes(JSON.stringify(l.check.options[l.check.answer]).slice(1, -1)) && seen.includes('right_answer') && !seen.includes('"answer"'));
});
test("old addresses lead to the same page on the new site", async () => {
  const { redirectPage } = await import("../scripts/publish.mjs"), js = redirectPage("https://new.example").match(/<script>(.*?)<\/script>/s)[1];
  const go = (pathname, hash = "") => { let to; new Function("location", js)({ pathname, search: "", hash, replace: u => { to = u; } }); return to; };
  assert.equal(go("/techinsketches/s/vpn/", "#short"), "https://new.example/s/vpn/#short");
  assert.equal(go("/techinsketches/"), "https://new.example/");
  assert.equal(go("/techinsketches"), "https://new.example/");
});
test("a key is found in a messy paste", async () => {
  const { keyParts } = await import("../scripts/publish.mjs"), k = "a".repeat(20) + "_" + "b".repeat(25);
  assert.equal(keyParts(k)[0], k);
  assert.ok(keyParts(k.slice(0, 20) + "\n" + k.slice(20)).includes(k) && keyParts(k + "\n" + k).includes(k) && keyParts("curl -H Bearer " + k + "\nverify").includes(k));
});
