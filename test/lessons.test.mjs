import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openControl } from '../scripts/control.mjs';
import { lessonProblems, codeProblems, placeAnswer, toForm, toPage, writeLesson } from '../scripts/lesson.mjs';
import { due, candidates, newIdeas, SHARE } from '../scripts/plan.mjs';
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
  const l = form(f.replace('.json', '')), made = read(`lessons/${f}`), deep = !!made.roadmap;
  assert.deepEqual(lessonProblems(l, { deep, plan: made.kind && { kind: made.kind, core: [] } }), []); // which section covers what was checked when it was written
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
  broken(l => { l.faq[0].a = 'See https://shop.test/sale'; }, /links/);
  assert.deepEqual(lessonProblems((() => { const l = good(); l.try.steps[0] = 'Run: curl -I https://example.com'; return l; })()), []); // the address kept for examples is fine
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
test('turns are spread out, at most 2 at once, and none in the quiet night hours (see pace.test.mjs for the counts)', () => {
  const day = Date.parse('2026-12-21T00:00:00Z'), run = count => { let last = '2026-12-20T23:59:00Z', made = []; for (let h = 0; h < 24; h++) { const now = day + h * 3600_000 + 200_000; if (due(last, count, now)) { last = new Date(now).toISOString(); made.push(h); } } return made; };
  assert.ok(run(22).length >= 8); assert.equal(run(150).length, 2);
  assert.ok(run(22).every((h, i, a) => !i || h - a[i - 1] >= 2));
  assert.equal(due('2026-12-20T23:59:00Z', 22, day + 12 * 3600_000), 2);
  assert.equal(due('2026-12-21T00:10:00Z', 22, day + 3600_000), 0);
  assert.equal(due('2026-12-20T10:00:00Z', 22, day - 3600_000 * 2), 0, '03:30 in India: quiet');
});
test('interview and career lessons lead, and used or failed topics are left out', () => {
  const list = Object.keys(SHARE).flatMap(series => Array.from({ length: 60 }, (_, i) => ({ series, title: `${series}word${i} thing${i}` }))), lessons = [];
  for (let i = 0; i < 80; i++) { const t = candidates(list, lessons, {})[0]; lessons.push({ topic: t.title, title: t.title, series: t.series, posted: new Date(1.8e12 + i * 1e6).toISOString() }); }
  const n = s => lessons.slice(8).filter(l => l.series === s).length / 72;
  for (const s of Object.keys(SHARE)) assert.ok(Math.abs(n(s) - SHARE[s]) < 0.06, `${s} ${n(s)}`);
  const few = [['how', 'How GPS knows where you are'], ['vs', 'TCP vs UDP'], ['wonder', 'Why phones get hot']].map(([series, title]) => ({ series, title }));
  assert.deepEqual(candidates(few, [{ topic: 'TCP vs UDP Protocols', title: 'TCP vs UDP: careful or quick', series: 'vs', posted: '2026-12-19T10:00:00Z' }], { 'why-phones-get-hot': { tries: 2 } }).map(t => t.title), ['How GPS knows where you are']);
});
test('new ideas are cleaned before they join the list', () => {
  const idea = (title, series = 'how') => ({ title, series });
  assert.deepEqual(newIdeas([idea('How QR codes work'), idea('How a QR code works'), idea('How radar sees planes', 'news'), idea('How <b>tags</b> work'), idea('Stack vs heap')], ['Stack vs heap memory']).map(t => t.title), ['How QR codes work']);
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
test('the Studio can pause, set the pace, choose topics and take lessons down, each message once', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'site-')), put = (f, v) => { mkdirSync(path.dirname(path.join(root, 'content', f)), { recursive: true }); writeFileSync(path.join(root, 'content', f), JSON.stringify(v)); };
  put('topics.json', [{ series: 'how', title: 'How radar sees planes' }, { series: 'vs', title: 'Stack vs heap memory' }]); put('lessons/vpn.json', { title: 'VPN', topic: 'How a VPN hides your traffic', series: 'how', posted: '2026-12-19T00:00:00Z' }); put('lessons/gps.json', { title: 'GPS', topic: 'How GPS finds you', series: 'how', posted: '2026-12-20T00:00:00Z' });
  let n = 0; const tell = (...commands) => { const c = openControl(root), r = c.carryOut(JSON.stringify({ id: `m${++n}`, commands })); c.save(); return { ...r, state: c.state, index: c.index() }; }, topics = () => JSON.parse(readFileSync(path.join(root, 'content/topics.json'), 'utf8'));
  assert.equal(tell({ do: 'pause' }, { do: 'pace', perDay: 4 }).state.paused, true); assert.equal(tell({ do: 'resume' }).state.perDay, 4); assert.equal(tell({ do: 'pace', perDay: 99 }).state.log[0].ok, false);
  tell({ do: 'topic-first', title: 'Stack vs heap memory' }); assert.equal(candidates(topics(), [], {})[0].title, 'Stack vs heap memory');
  tell({ do: 'topic-add', title: 'How noise cancelling works', series: 'how' }); assert.equal(topics()[0].first, true);
  assert.equal(tell({ do: 'topic-add', title: 'How GPS finds you', series: 'how' }).state.log[0].ok, false);
  tell({ do: 'topic-remove', title: 'How radar sees planes' }); assert.equal(topics().some(t => /radar/.test(t.title)), false);
  const down = tell({ do: 'hide', slug: 'gps' }); assert.equal(down.changed, 1); assert.deepEqual(down.index.map(l => [l.slug, !!l.hidden]), [['gps', true], ['vpn', false]]);
  assert.equal(tell({ do: 'hide', slug: 'vpn' }).changed, 0); assert.equal(tell({ do: 'show', slug: 'gps' }).changed, 1); assert.equal(tell({ do: 'hide', slug: '../../x' }).changed, 0);
  assert.deepEqual(tell({ do: 'fix', slug: 'gps', say: 'shorter please' }).fix, [{ slug: 'gps', say: 'shorter please' }]);
  const again = openControl(root); assert.equal(again.carryOut(JSON.stringify({ id: 'm1', commands: [{ do: 'pause' }] })).changed, 0); assert.equal(again.state.paused, false);
});
test('the owner\'s pace replaces the usual one', () => { const day = Date.parse('2026-12-21T00:00:00Z'), n = perDay => { let last = '2026-12-20T23:59:00Z', c = 0; for (let h = 0; h < 24; h++) { const now = day + h * 3600_000 + 200_000; if (due(last, 200, now, perDay)) { last = new Date(now).toISOString(); c++; } } return c; }; assert.deepEqual([n(null), n(4)], [2, 4]); assert.ok(n(12) >= 10, 'a few turns fall in the quiet hours'); });
test('a change the owner asks for starts from the finished lesson', async () => {
  const d = deps([good()]), r = await writeLesson({ title: 'T', series: 'how' }, { ...d, previous: { lesson: good(), problems: ['The owner of the website asks for this change: say less'] } });
  assert.ok(r.lesson); assert.match(d.asked[0].prompt, /say less/); assert.match(d.asked[0].prompt, /Last version/);
});
