// Decides when the next lesson is due and what it is about.
import { isRepeat } from '../engine/topics.mjs';
import { slugify } from '../src/lib/slug.mjs';

export const MAX_TRIES = 2, MAX_AT_ONCE = 2;
// About 14 lessons a day while roadmap steps are left, else 10 a day until there is enough to explore, then 2 a day.
export const ENOUGH = 150, ROADMAP_MIN = 90;
export const everyMin = (count, perDay, roadmapLeft = 0) => (perDay ? (24 * 60) / perDay : roadmapLeft > 0 ? ROADMAP_MIN : count >= ENOUGH ? 12 * 60 : 144); // perDay: the owner's choice in the Studio
/** Midnight to 5 am in India: the Reels are written and fact-checked then, so they get the AI first */
export const quiet = now => new Date(now + 330 * 60_000).getUTCHours() < 5;
// While a lesson was written in the last 6 hours, only Claude writes: its drawings and lessons are the best. After that, backups may help so the site never stops.
export const PATIENCE_H = 6;
export function writersNow(models, lastPosted, now = Date.now()) {
  const claude = models.writer.filter(m => m.startsWith('claude:'));
  return claude.length && lastPosted && now - Date.parse(lastPosted) < PATIENCE_H * 3600_000 ? { ...models, writer: claude } : models;
}
// How much of the website each kind should be. Interview and career lessons lead; the fun ones bring people in.
export const SHARE = { interview: 0.3, career: 0.25, vs: 0.2, how: 0.125, wonder: 0.125 };
export const SERIES = Object.keys(SHARE);

/** How many lessons to write now. The day is cut into equal turns, so there are never more lessons than turns, however late the timer is. */
export function due(lastPosted, count = 0, now = Date.now(), perDay = null, roadmapLeft = 0) {
  if (quiet(now)) return 0;
  if (!lastPosted) return 1;
  const turn = t => Math.floor(t / (everyMin(count, perDay, roadmapLeft) * 60_000));
  return Math.max(0, Math.min(MAX_AT_ONCE, turn(now) - turn(Date.parse(lastPosted))));
}

const RECENT = 8, ROADMAP_RUN = 4;
/** Topics that can still be written. A topic the owner chose comes first, then roadmap steps, with one everyday lesson after every 4 roadmap ones. Among everyday lessons, the kind that is furthest behind its share of the latest lessons comes first. */
export function candidates(list, lessons, missed) {
  const used = lessons.flatMap(l => [l.topic, l.title]), latest = [...lessons].sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? ''));
  const behind = Object.fromEntries(SERIES.map(s => [s, SHARE[s] * RECENT - latest.slice(0, RECENT).filter(l => l.series === s).length]));
  const last = Object.fromEntries(SERIES.map(s => [s, latest.find(l => l.series === s)?.posted ?? '']));
  const open = list.filter(t => SERIES.includes(t.series) && (missed[slugify(t.title)]?.tries ?? 0) < MAX_TRIES && !isRepeat(t.title, used));
  const order = [...SERIES].sort((a, b) => behind[b] - behind[a] || last[a].localeCompare(last[b]));
  const rows = order.map(s => open.filter(t => t.series === s));
  const chosen = open.filter(t => t.first && !t.roadmap), steps = open.filter(t => t.first && t.roadmap); // chosen in the Studio; roadmap steps
  const everyday = Array.from({ length: Math.max(0, ...rows.map(r => r.length)) }, (_, i) => rows.map(r => r[i]).filter(Boolean)).flat().filter(t => !t.first);
  const runOfSteps = latest.length >= ROADMAP_RUN && latest.slice(0, ROADMAP_RUN).every(l => l.roadmap);
  return [...chosen, ...(runOfSteps ? [...everyday, ...steps] : [...steps, ...everyday])];
}

const str = { type: 'string' };
export const IDEAS_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['topics'],
  properties: { topics: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['series', 'title', 'wiki'],
    properties: { series: { type: 'string', enum: SERIES }, title: str, wiki: { type: 'array', items: str } } } } },
};
export const ideasPrompt = taken => ({
  system: `You choose topics for a website that explains technology to complete beginners with hand-drawn sketches. Many readers are students in India.
Kinds:
- how: what really happens inside an app or technology people use every day. "How GPS knows where you are".
- vs: two ideas from computer science that people mix up. "Stack vs heap memory".
- wonder: a curious everyday tech question or a common myth. "Why your phone gets hot".
- interview: a classic technical interview question for one of these jobs: full stack, frontend, backend, data analyst, AI or machine learning engineer, cloud, cyber security. Or a short Python output puzzle that starts with "Python puzzle:".
- career: practical help for a student looking for a first tech job: resume, projects, LinkedIn, GitHub, interviews, choosing a role. "How to describe a college project on a resume".
Choose lasting, well-documented topics that one short lesson can explain and simple drawings can show.
Avoid news, prices, politics, health claims, product reviews, how to break into things, and anything that will be out of date in a year.
title: under 60 characters, in plain words. wiki: the exact titles of 1 or 2 English Wikipedia articles with the facts.`,
  prompt: `Give 10 new topics of each kind, 50 in all. Don't repeat any of these, also not in other words:\n${taken.map(t => `- ${t}`).join('\n')}`,
});
/** Keeps only ideas that are well formed and new. */
export function newIdeas(ideas, taken) {
  const all = [...taken], out = [];
  for (const t of ideas) {
    const title = String(t.title ?? '').trim();
    if (!SERIES.includes(t.series) || title.length < 8 || title.length > 70 || /https?:|[<>]/.test(title) || isRepeat(title, all)) continue;
    all.push(title);
    out.push({ series: t.series, title, wiki: (t.wiki ?? []).map(String).slice(0, 2) });
  }
  return out;
}
