// Every file in content/roadmaps is one roadmap page. The ones in SOON are shown as "coming soon" until their file exists.
import fs from 'node:fs';
import path from 'node:path';
import { topics } from './topics.mjs';
import { lessonFor, stepId, stepText } from './steps.mjs';

const DIR = path.resolve('content/roadmaps');
export const SOON = [
  { slug: 'frontend-developer', name: 'Frontend Developer', theme: 'yellow', icon: 'laptop', short: 'HTML, CSS and JavaScript to real apps people enjoy using, with AI as your helper.' },
  { slug: 'backend-developer', name: 'Backend Developer', theme: 'purple', icon: 'database', short: 'APIs, databases and logins: the part of an app nobody sees but everyone needs.' },
  { slug: 'dsa-interviews', name: 'DSA for Interviews', theme: 'orange', icon: 'bulb', short: 'The patterns behind coding rounds, so you recognise a problem instead of memorising it.' },
  { slug: 'devops-cloud', name: 'DevOps and Cloud', theme: 'blue', icon: 'cloud', short: 'Ship code safely and keep it running: Linux, Docker, CI and the cloud.' },
  { slug: 'cybersecurity', name: 'Cybersecurity', theme: 'red', icon: 'lock', short: 'How attacks really work and how to defend against them, from passwords to networks.' },
  { slug: 'data-analyst', name: 'Data Analyst', theme: 'green', icon: 'search', short: 'Excel, SQL and charts that answer real questions, and how to tell when numbers lie.' },
  { slug: 'android-developer', name: 'Android App Developer', theme: 'purple', icon: 'phone', short: 'From your first screen to an app on the Play Store, built with Kotlin.' },
];
const lesson = slug => topics.find(t => t.slug === slug);
export const roadmaps = (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith('.json')) : [])
  .map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')))
  .map(r => ({ ...r, steps: r.stages.reduce((n, s) => n + s.learn.length, 0), stages: r.stages.map((s, i) => {
    const learn = s.learn.map((x, j) => ({ text: stepText(x), part: !!x.part, id: `${r.slug}:${stepId(x, i, j)}`, lesson: lessonFor(x, topics) }));
    return { ...s, learn, ours: s.ours.map(lesson).filter(Boolean).filter(t => !learn.some(x => x.lesson?.slug === t.slug)) };
  }) }))
  .map(r => ({ ...r, ready: r.stages.reduce((n, s) => n + s.learn.filter(x => x.lesson).length, 0), finished: r.stages.every(s => s.learn.every(x => x.lesson || x.part)) })) // parts of a split step come later and never lock what is open
  .sort((a, b) => a.order - b.order)
  // Two page looks take turns: "list" (stages listed beside the cards) and "notes" (a drawing and a sticky note beside each card).
  // It follows the roadmap's own number, so a page keeps its look. "look" in a roadmap's file overrides it.
  .map(r => ({ ...r, look: r.look ?? (r.order % 2 ? 'list' : 'notes') }))
  // One roadmap is written at a time, so each one is complete before the next opens: finished ones and the current one are open,
  // the rest show as "Coming soon" (the first of them as "Up next"). When the current one is finished, the next opens by itself.
  .map((r, i, all) => { const now = all.find(x => !x.finished); return { ...r, state: r.finished ? 'done' : r === now ? 'now' : all.indexOf(now) + 1 === i ? 'next' : 'later' }; });
export const open = roadmaps.filter(r => r.state === 'done' || r.state === 'now');
export const current = roadmaps.find(r => r.state === 'now');
// Locked: roadmaps already planned in full but not yet open, then ideas with no plan yet.
export const soon = [...roadmaps.filter(r => r.state === 'next' || r.state === 'later'), ...SOON.filter(s => !roadmaps.some(r => r.slug === s.slug))];

/** Where a lesson sits in each open roadmap that has it: step n of total (id is the roadmap page's tick key), with the steps before and after it. */
export function placesOf(slug) {
  return open.flatMap(r => {
    const all = r.stages.flatMap((s, i) => s.learn.map(x => ({ ...x, stage: i + 1, stage_title: s.title })));
    const at = all.findIndex(x => x.lesson?.slug === slug);
    if (at < 0) return [];
    const step = x => x && { text: x.text, slug: x.lesson?.slug };
    return [{ slug: r.slug, name: r.name, theme: r.theme, id: all[at].id, n: at + 1, total: all.length, stage: all[at].stage, stage_title: all[at].stage_title, prev: step(all[at - 1]), next: step(all[at + 1]) }];
  });
}

/** A lesson opened from a roadmap. Only this address shows the roadmap parts of the lesson page; everyone else just sees the lesson. */
export const stepUrl = (base, lesson, roadmap) => `${base}/s/${lesson}/?roadmap=${roadmap}`;
