// npm run lesson                    writes the next lesson if its turn has come (10 a day, later 2)
// npm run lesson -- --now           writes one straight away
// npm run lesson -- --again <slug>  writes that lesson again, keeping its place and date
// GitHub runs this every hour (.github/workflows/update.yml). It needs GEMINI_API_KEY and GROQ_API_KEY.
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createAsk, isPassing } from '../engine/llm.mjs';
import { wikiFacts, findArticles } from '../engine/sources.mjs';
import { runPython } from '../engine/run-python.mjs';
import { writeLesson, toPage } from './lesson.mjs';
import { due, everyMin, candidates, ideasPrompt, newIdeas, IDEAS_SCHEMA } from './plan.mjs';
import { slugify } from '../src/lib/slug.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(ROOT, ...p);
const read = f => JSON.parse(readFileSync(f, 'utf8')), save = (f, v) => writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`);
const TOPICS = at('content/topics.json'), MISSED = at('content/missed.json'), KEEP_READY = 24, TRY_TOPICS = 4;
const { values } = parseArgs({ options: { now: { type: 'boolean' }, again: { type: 'string' } } });

const lessons = readdirSync(at('content/lessons')).map(f => ({ slug: f.replace('.json', ''), ...read(at('content/lessons', f)) }));
const redo = values.again && lessons.find(l => l.slug === values.again);
if (values.again && !redo) { console.error(`No lesson called "${values.again}".`); process.exit(1); }
const last = lessons.map(l => l.posted).sort().at(-1), wanted = redo || values.now ? 1 : due(last, lessons.length);
if (!wanted) { console.log(`Nothing due. The last lesson came out at ${last}.`); process.exit(); }

for (const f of [at('.env'), at('../.env')]) if (existsSync(f)) { process.loadEnvFile(f); break; }
const keys = { gemini: process.env.GEMINI_API_KEY?.trim(), groq: process.env.GROQ_API_KEY?.trim() };
if (!keys.gemini || !keys.groq) { console.error('GEMINI_API_KEY and GROQ_API_KEY are both needed: one AI writes and another checks.'); process.exit(1); }
const models = read(at('models.json'));
// Claude only writes where Claude Code is signed in.
if (process.env.CI && !process.env.CLAUDE_CODE_OAUTH_TOKEN) for (const role of ['writer', 'checker']) models[role] = models[role].filter(m => !m.startsWith('claude:'));
const ask = createAsk({ keys, settings: { models }, log: console.log });
const paths = read(at('content/paths.json')), missed = read(MISSED);
let list = read(TOPICS);

async function write(t, old) {
  console.log(t.title);
  let facts = await wikiFacts(t.wiki ?? [], t.title);
  if (!facts.text) facts = await wikiFacts(await findArticles(t.title), t.title);
  const r = await writeLesson({ title: t.title, series: t.series, code: /python/i.test(t.title) }, { ask, facts: facts.text, runPython, paths, log: console.log });
  const slug = old?.slug ?? slugify(t.title);
  if (r.rejected) {
    if (!old) { missed[slug] = { tries: (missed[slug]?.tries ?? 0) + 1, why: r.rejected }; save(MISSED, missed); }
    console.log(`  not written: ${r.rejected}`);
    return false;
  }
  const now = new Date().toISOString();
  const lesson = { topic: t.title, series: t.series, posted: old?.posted ?? now, ...(old?.link && { link: old.link }), ...toPage(r.lesson, slug, t.series), sources: facts.titles, writer: r.writer, checker: r.checker, written: now };
  save(at('content/lessons', `${slug}.json`), lesson);
  if (!old) lessons.push({ slug, ...lesson });
  if (missed[slug]) { delete missed[slug]; save(MISSED, missed); }
  console.log(`  ready after ${r.drafts} ${r.drafts === 1 ? 'draft' : 'drafts'}, written by ${r.writer}, checked by ${r.checker}`);
  return true;
}

let made = 0;
try {
  if (redo) made += await write({ title: redo.topic, series: redo.series, wiki: redo.sources }, redo);
  else {
    if (candidates(list, lessons, missed).length < KEEP_READY) {
      const taken = [...new Set([...lessons.flatMap(l => [l.topic, l.title]), ...list.map(t => t.title)])];
      try {
        const fresh = newIdeas((await ask('writer', { ...ideasPrompt(taken), schema: IDEAS_SCHEMA, name: 'topics', maxTokens: 5000 })).topics ?? [], taken);
        save(TOPICS, list = [...list, ...fresh]);
        console.log(`Added ${fresh.length} new topics to the list.`);
      } catch (e) {
        if (!candidates(list, lessons, missed).length) throw e;
        console.log(`No new topics this time: ${e.message}`);
      }
    }
    for (let tried = 0; made < wanted && tried < TRY_TOPICS; tried++) {
      const next = candidates(list, lessons, missed).find(t => !tried || (missed[slugify(t.title)]?.tries ?? 0) === 0);
      if (!next) break;
      made += await write(next);
    }
  }
} catch (e) {
  if (!isPassing(e)) throw e;
  console.log(`The free AI limits are used up or a service is down: ${e.message}\nThe next run tries again.`);
}
console.log(`Wrote ${made} ${made === 1 ? 'lesson' : 'lessons'}.`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `made=${made}\nstuck=${!made && Date.now() - Date.parse(last) > Math.max(12 * 60, 2.5 * everyMin(lessons.length)) * 60_000}\n`);
