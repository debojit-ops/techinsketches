// Decides when the next lesson is due and what it is about.
import { isRepeat } from '../engine/topics.mjs';
import { slugify } from '../src/lib/slug.mjs';

export const EVERY_MIN = 120, EARLY_MIN = 15, MAX_TRIES = 2, MAX_AT_ONCE = 2;
export const SERIES = ['how', 'vs', 'wonder', 'interview'];

/** How many lessons to write now. GitHub's timer can skip turns, so a longer gap allows one extra. */
export function due(lastPosted, now = Date.now()) {
  if (!lastPosted) return 1;
  return Math.max(0, Math.min(MAX_AT_ONCE, Math.floor((now - Date.parse(lastPosted) + EARLY_MIN * 60_000) / (EVERY_MIN * 60_000))));
}

/** Topics that can still be written, the kind that has waited longest first. */
export function candidates(list, lessons, missed) {
  const used = lessons.flatMap(l => [l.topic, l.title]);
  const last = Object.fromEntries(SERIES.map(s => [s, lessons.filter(l => l.series === s).map(l => l.posted).sort().at(-1) ?? '']));
  const open = list.filter(t => SERIES.includes(t.series) && (missed[slugify(t.title)]?.tries ?? 0) < MAX_TRIES && !isRepeat(t.title, used));
  const order = [...SERIES].sort((a, b) => last[a].localeCompare(last[b]));
  const rows = order.map(s => open.filter(t => t.series === s));
  return Array.from({ length: Math.max(0, ...rows.map(r => r.length)) }, (_, i) => rows.map(r => r[i]).filter(Boolean)).flat();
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
- interview: a classic computer science interview question, or a short Python output puzzle that starts with "Python puzzle:".
Choose lasting, well-documented topics that one short lesson can explain and simple drawings can show.
Avoid news, prices, politics, health claims, product reviews, how to break into things, and anything that will be out of date in a year.
title: under 60 characters, in plain words. wiki: the exact titles of 1 or 2 English Wikipedia articles with the facts.`,
  prompt: `Give 12 new topics of each kind, 48 in all. Don't repeat any of these, also not in other words:\n${taken.map(t => `- ${t}`).join('\n')}`,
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
