// Each roadmap step is taught by one lesson on this site: one written for that step, or one that already covers it.
import { isRepeat } from '../../engine/topics.mjs';

/** A step is a line of text, or { text, id, part } once a big step was split: id keeps every reader's ticks in place, part means it is a lesson of its own. */
export const stepText = x => (typeof x === 'string' ? x : x.text);
export const stepId = (x, i, j) => x.id ?? `${i}:${j}`;
const isPart = x => typeof x !== 'string' && !!x.part;

/** Puts the parts of a big step right after it. The step itself stays, as the overview. Returns false if the step is not there or was split before. */
export function splitStep(roadmap, step, parts) {
  for (const [i, s] of roadmap.stages.entries()) {
    const j = s.learn.findIndex(x => stepText(x) === step);
    if (j < 0) continue;
    if (isPart(s.learn[j]) || s.learn.some(x => isPart(x) && x.id.startsWith(`${stepId(s.learn[j], i, j)}.`))) return false;
    const have = new Set(roadmap.stages.flatMap(t => t.learn.map(x => stepText(x).toLowerCase()))), fresh = parts.filter(p => !have.has(p.toLowerCase()));
    const all = s.learn.map((x, k) => (typeof x === 'string' ? { text: x, id: `${i}:${k}` } : x));
    all.splice(j + 1, 0, ...fresh.map((text, n) => ({ text, id: `${all[j].id}.${n + 1}`, part: true })));
    s.learn = all;
    return fresh.length > 0;
  }
  return false;
}

export const lessonFor = (step, lessons) =>
  lessons.find(l => l.topic === stepText(step)) ?? (isPart(step) ? undefined : lessons.find(l => isRepeat(stepText(step), [l.topic, l.title].filter(Boolean))));

/** Roadmap steps that still need a lesson, as topics for the writer, in roadmap order (first roadmap first). */
export function stepTopics(roadmaps, list, lessons) {
  const out = [];
  for (const r of [...roadmaps].sort((a, b) => a.order - b.order))
    r.stages.forEach((s, i) => s.learn.forEach((x, j) => {
      const step = stepText(x);
      if (lessonFor(x, lessons) || list.some(t => t.title === step) || out.some(t => t.title === step)) return;
      out.push({
        series: /\bvs\.?\b/i.test(step) ? 'vs' : 'how', title: step, first: true, ...(isPart(x) && { part: true }),
        roadmap: { slug: r.slug, name: r.name, stage: i + 1, stage_title: s.title, why: s.why, before: s.learn.slice(0, j).map(stepText) },
      });
    }));
  return out;
}
