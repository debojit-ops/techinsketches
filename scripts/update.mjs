// npm run lesson                    writes the next lesson if its turn has come (about 14 a day while roadmap steps are left, else 10, later 2; none from midnight to 5 am in India)
// npm run lesson -- --now           writes one straight away
// npm run lesson -- --again <slug>  writes that lesson again, keeping its place and date
// STUDIO='{ id, commands }'          carries out what the owner asked for in Sketch Studio first, see control.mjs
// GitHub runs this every hour (.github/workflows/update.yml). It needs GEMINI_API_KEY and GROQ_API_KEY.
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createAsk, isPassing } from '../engine/llm.mjs';
import { runPython } from '../engine/run-python.mjs';
import { planLesson } from './outline.mjs';
import { writeLesson, toPage, toForm } from './lesson.mjs';
import { openControl } from './control.mjs';
import { splitStep, stepTopics } from '../src/lib/steps.mjs';
import { due, everyMin, candidates, ideasPrompt, newIdeas, quiet, writersNow, scorePrompt, applyScores, rewriteTurn, IDEAS_SCHEMA, SCORE_SCHEMA } from './plan.mjs';
import { readPages } from '../engine/references.mjs';
import { isRepeat } from '../engine/topics.mjs';
import { slugify } from '../src/lib/slug.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(ROOT, ...p);
const read = f => JSON.parse(readFileSync(f, 'utf8')), save = (f, v) => writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`);
const TOPICS = at('content/topics.json'), MISSED = at('content/missed.json'), REWRITE = at('content/rewrite.json'), KEEP_READY = 24, TRY_TOPICS = 4;
const { values } = parseArgs({ options: { now: { type: 'boolean' }, again: { type: 'string' } } });

const control = openControl(ROOT), asked = process.env.STUDIO ? control.carryOut(process.env.STUDIO) : { changed: 0, fix: [] };
if (process.env.STUDIO) control.save();
const output = made => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, made); };
const lessons = readdirSync(at('content/lessons')).map(f => ({ slug: f.replace('.json', ''), ...read(at('content/lessons', f)) }));
const redo = values.again && lessons.find(l => l.slug === values.again);
if (values.again && !redo) { console.error(`No lesson called "${values.again}".`); process.exit(1); }
// Roadmap steps not written yet: while there are any, the site writes faster
const written = new Set(lessons.map(l => l.topic)), roadmapLeft = read(TOPICS).filter(t => t.roadmap && !written.has(t.title)).length;
const last = lessons.map(l => l.written ?? l.posted).sort().at(-1), wanted = redo || values.now ? 1 : control.state.paused || process.env.STUDIO ? 0 : due(last, lessons.length, Date.now(), control.state.perDay, roadmapLeft);
if (!wanted && !asked.fix.length) { output(`made=${asked.changed}\nstuck=false\n`); console.log(`Nothing due.${control.state.paused ? ' New lessons are paused.' : quiet(Date.now()) ? ' It is midnight to 5 am in India: the Reels use the AI now.' : ''} The last lesson came out at ${last}.`); process.exit(); }

for (const f of [at('.env'), at('../.env')]) if (existsSync(f)) { process.loadEnvFile(f); break; }
const keys = { gemini: process.env.GEMINI_API_KEY?.trim(), groq: process.env.GROQ_API_KEY?.trim() };
if (!keys.gemini || !keys.groq) { console.error('GEMINI_API_KEY and GROQ_API_KEY are both needed: one AI writes and another checks.'); process.exit(1); }
let models = read(at('models.json'));
// Claude only writes where Claude Code is signed in.
if (process.env.CI && !process.env.CLAUDE_CODE_OAUTH_TOKEN) for (const role of ['writer', 'checker', 'planner']) models[role] = models[role].filter(m => !m.startsWith('claude:'));
models = writersNow(models, last); // Claude alone while there is time; backups only after 6 hours without a lesson
const ask = createAsk({ keys, settings: { models }, log: console.log });
const paths = read(at('content/paths.json')), missed = read(MISSED), rewrite = existsSync(REWRITE) ? read(REWRITE) : [];
let list = read(TOPICS);
// Every roadmap step gets its own lesson here, so nobody has to leave the site to learn it.
const roadmapFiles = readdirSync(at('content/roadmaps')).filter(f => f.endsWith('.json')).map(f => read(at('content/roadmaps', f)));
const steps = stepTopics(roadmapFiles, list, lessons);
if (steps.length) { save(TOPICS, list = [...list, ...steps]); console.log(`Queued ${steps.length} roadmap steps to write as lessons.`); }

// A lesson written again keeps its roadmap step, so it stays deep.
// A lesson written before its step was queued finds its step in the roadmap itself.
const stepOf = old => list.find(t => t.title === old.topic && t.roadmap) ?? (old.roadmap && stepTopics(roadmapFiles.filter(r => r.slug === old.roadmap), [], []).find(t => t.title === old.topic));
const again = old => { const step = stepOf(old); return { title: old.topic, series: old.series, ...(step && { roadmap: step.roadmap }) }; };

async function write(t, old, say) {
  console.log(t.title);
  // A small change to a finished lesson keeps its plan. Anything written new is planned first: what must be taught, compared with the reference sites.
  const plan = say ? old.kind && { kind: old.kind, goal: '', core: old.core, pages: await readPages((old.pages ?? []).map(p => p.url)) }
    : await planLesson(t, { ask, log: console.log, existing: lessons.filter(l => l.slug !== old?.slug && (t.roadmap ? l.roadmap === t.roadmap.slug : l.series === t.series)).map(l => l.topic).slice(0, 40) });
  if (plan && !say) console.log(`  ${plan.kind}: ${plan.core.join(' | ')}`);
  const r = await writeLesson({ title: t.title, series: t.series, ...(t.roadmap && { roadmap: t.roadmap }), ...(plan && { plan }) }, { ask, runPython, paths, log: console.log, ...(say && { previous: { lesson: toForm(old), problems: [`The owner of the website asks for this change: ${say} Keep everything else as it is.`] } }) });
  const slug = old?.slug ?? slugify(t.title);
  if (r.rejected) {
    if (say) control.note(`Could not change "${old.title}": ${r.rejected}`, false);
    if (!old) { missed[slug] = { tries: (missed[slug]?.tries ?? 0) + 1, why: r.rejected }; save(MISSED, missed); }
    console.log(`  not written: ${r.rejected}`);
    return false;
  }
  const now = new Date().toISOString();
  const lesson = { topic: t.title, series: t.series, ...((t.roadmap || old?.roadmap) && { roadmap: t.roadmap?.slug ?? old.roadmap }), posted: old?.posted ?? now, ...(old?.link && { link: old.link }), ...(plan && { kind: plan.kind, core: plan.core }), ...toPage(r.lesson, slug, t.series), ...(plan && { pages: plan.pages.map(({ site, title, url }) => ({ site, title, url })) }), writer: r.writer, checker: r.checker, written: now };
  save(at('content/lessons', `${slug}.json`), lesson);
  if (plan?.parts?.length && t.roadmap) for (const r of roadmapFiles.filter(r => r.slug === t.roadmap.slug)) { // too big for one lesson: each part becomes the next step
    if (splitStep(r, t.title, plan.parts)) { save(at('content/roadmaps', `${r.slug}.json`), r); control.note(`Split "${lesson.title}" into ${plan.parts.length} more lessons: ${plan.parts.join(', ')}`); }
  }
  if (say) control.note(`Changed: ${lesson.title}`);
  else if (old) control.note(`Written again, better: ${lesson.title}`);
  if (!old) { lessons.push({ slug, ...lesson }); control.note(`New lesson: ${lesson.title}`); }
  if (missed[slug]) { delete missed[slug]; save(MISSED, missed); }
  console.log(`  ready after ${r.drafts} ${r.drafts === 1 ? 'draft' : 'drafts'}, written by ${r.writer}, checked by ${r.checker}`);
  return true;
}

let made = asked.changed;
try {
  for (const { slug, say } of asked.fix) { const old = lessons.find(l => l.slug === slug); made += await write(again(old), old, say); }
  if (redo) made += await write(again(redo), redo);
  else if (wanted && rewriteTurn(rewrite, lessons)) {
    const [next, ...rest] = rewrite, old = lessons.find(l => l.slug === next.slug);
    const ok = old && await write({ ...again(old), lacking: next.missing }, old);
    if (ok) made++;
    save(REWRITE, ok || !old || (next.tries ?? 0) + 1 >= MAX_TRIES ? rest : [...rest, { ...next, tries: (next.tries ?? 0) + 1 }]); // one that fails waits at the back, and the old lesson stays
  } else if (wanted) {
    lessons.push(...control.hiddenTopics()); // taken down, so not written again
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
    const unscored = list.filter(t => t.score === undefined && !t.first && !t.roadmap && !isRepeat(t.title, lessons.map(l => l.topic))).slice(0, 40);
    if (unscored.length) try {
      applyScores(unscored, (await ask('planner', { ...scorePrompt(unscored, lessons.map(l => l.topic)), schema: SCORE_SCHEMA, name: 'scores', maxTokens: 6000 })).topics ?? []);
      save(TOPICS, list); console.log(`Judged ${unscored.length} topics, left out ${unscored.filter(t => t.score === 0).length}.`);
    } catch (e) { console.log(`Topics were not judged this time: ${e.message.slice(0, 160)}`); }
    for (let tried = 0, fresh = 0; fresh < wanted && tried < TRY_TOPICS; tried++) {
      const next = candidates(list, lessons, missed).find(t => !tried || (missed[slugify(t.title)]?.tries ?? 0) === 0);
      if (!next) break;
      if (await write(next)) { made++; fresh++; }
    }
  }
} catch (e) {
  if (!isPassing(e)) throw e;
  if (asked.fix.length) control.note('The AI limits are used up, so the change could not be made. Ask again later.', false);
  console.log(`The free AI limits are used up or a service is down: ${e.message}\nThe next run tries again.`);
}
console.log(`Wrote ${made} ${made === 1 ? 'lesson' : 'lessons'}.`);
control.save();
output(`made=${made}\nstuck=${!made && !!wanted && Date.now() - Date.parse(last) > Math.max(12 * 60, 2.5 * everyMin(lessons.length, control.state.perDay, roadmapLeft)) * 60_000}\n`);
