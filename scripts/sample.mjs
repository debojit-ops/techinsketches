// node scripts/sample.mjs "Python lists" [folder]    plans and writes one lesson into a folder outside the website, to look at it first
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createAsk } from '../engine/llm.mjs';
import { runPython } from '../engine/run-python.mjs';
import { planLesson } from './outline.mjs';
import { toPage, writeLesson } from './lesson.mjs';
import { slugify } from '../src/lib/slug.mjs';

const root = path.resolve(import.meta.dirname, '..'), [title, folder = path.join(root, 'samples'), series = 'how'] = process.argv.slice(2);
for (const f of [path.join(root, '.env'), path.join(root, '../.env')]) if (existsSync(f)) { process.loadEnvFile(f); break; }
const read = f => JSON.parse(readFileSync(path.join(root, f), 'utf8'));
const ask = createAsk({ keys: { gemini: process.env.GEMINI_API_KEY?.trim(), groq: process.env.GROQ_API_KEY?.trim() }, settings: { models: read('models.json') }, log: console.log });
const began = Date.now(), secs = () => `${Math.round((Date.now() - began) / 1000)} s`;
mkdirSync(folder, { recursive: true });
const plan = await planLesson({ title, series }, { ask, log: console.log }), slug = slugify(title);
console.log(`${title}: ${plan.kind} (${secs()})\n  goal: ${plan.goal}\n${plan.core.map((c, i) => `  ${i}. ${c}`).join('\n')}\n  parts: ${plan.parts.join(' | ') || 'one lesson'}\n  pages: ${plan.pages.map(p => p.url).join(' ')}`);
const r = await writeLesson({ title, series, plan }, { ask, runPython, paths: read('content/paths.json'), log: console.log });
if (r.rejected) { console.log(`not written: ${r.rejected} (${secs()})`); process.exit(1); }
const now = new Date().toISOString();
writeFileSync(path.join(folder, `${slug}.json`), `${JSON.stringify({ topic: title, series, posted: now, kind: plan.kind, core: plan.core, ...toPage(r.lesson, slug, series), pages: plan.pages.map(({ site, title: name, url }) => ({ site, title: name, url })), writer: r.writer, checker: r.checker, written: now }, null, 2)}\n`);
console.log(`written after ${r.drafts} drafts by ${r.writer}, checked by ${r.checker} (${secs()})`);
