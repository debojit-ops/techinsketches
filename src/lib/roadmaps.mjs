// Every file in content/roadmaps is one roadmap page. The ones in SOON are shown as "coming soon" until their file exists.
import fs from 'node:fs';
import path from 'node:path';
import { topics } from './topics.mjs';
import { lessonFor } from './steps.mjs';

const DIR = path.resolve('content/roadmaps');
export const SOON = [
  { slug: 'ai-ml-developer', name: 'AI/ML Developer', theme: 'purple', icon: 'robot', short: 'From Python and maths basics to training, using and shipping models.' },
  { slug: 'vibe-coding-developer', name: 'Vibe-Coding Developer', theme: 'green', icon: 'laptop', short: 'Build real apps with AI tools, and know enough to steer, check and fix them.' },
  { slug: 'ar-vr-developer', name: 'AR/VR Developer', theme: 'orange', icon: 'eye', short: 'From 3D basics to apps that place things in the real world.' },
  { slug: 'claude-code', name: 'Mastering Claude Code', theme: 'red', icon: 'chip', short: 'Use an AI coding agent like a senior teammate, without handing it the wheel.' },
];
const lesson = slug => topics.find(t => t.slug === slug);
export const roadmaps = (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith('.json')) : [])
  .map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')))
  .map(r => ({ ...r, steps: r.stages.reduce((n, s) => n + s.learn.length, 0), stages: r.stages.map(s => {
    const learn = s.learn.map(text => ({ text, lesson: lessonFor(text, topics) }));
    return { ...s, learn, ours: s.ours.map(lesson).filter(Boolean).filter(t => !learn.some(x => x.lesson?.slug === t.slug)) };
  }) }))
  .map(r => ({ ...r, ready: r.stages.reduce((n, s) => n + s.learn.filter(x => x.lesson).length, 0) }))
  .sort((a, b) => a.order - b.order);
export const soon = SOON.filter(s => !roadmaps.some(r => r.slug === s.slug));

/** Where a lesson sits in a roadmap: step n of total (id is the roadmap page's tick key), with the steps before and after it. Null if it is in none. */
export function placeOf(slug) {
  for (const r of roadmaps) {
    const all = r.stages.flatMap((s, i) => s.learn.map((x, j) => ({ ...x, id: `${r.slug}:${i}:${j}`, stage: i + 1, stage_title: s.title })));
    const at = all.findIndex(x => x.lesson?.slug === slug);
    if (at < 0) continue;
    const step = x => x && { text: x.text, slug: x.lesson?.slug };
    return { slug: r.slug, name: r.name, theme: r.theme, id: all[at].id, n: at + 1, total: all.length, stage: all[at].stage, stage_title: all[at].stage_title, prev: step(all[at - 1]), next: step(all[at + 1]) };
  }
  return null;
}
