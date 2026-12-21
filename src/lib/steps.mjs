// Each roadmap step is taught by one lesson on this site: one written for that step, or one that already covers it.
import { isRepeat } from '../../engine/topics.mjs';

export const lessonFor = (step, lessons) =>
  lessons.find(l => l.topic === step) ?? lessons.find(l => isRepeat(step, [l.topic, l.title].filter(Boolean)));

/** Roadmap steps that still need a lesson, as topics for the writer, in roadmap order (first roadmap first). */
export function stepTopics(roadmaps, list, lessons) {
  const out = [];
  for (const r of [...roadmaps].sort((a, b) => a.order - b.order))
    r.stages.forEach((s, i) => s.learn.forEach((step, j) => {
      if (lessonFor(step, lessons) || list.some(t => t.title === step) || out.some(t => t.title === step)) return;
      out.push({
        series: /\bvs\.?\b/i.test(step) ? 'vs' : 'how', title: step, first: true,
        roadmap: { slug: r.slug, name: r.name, stage: i + 1, stage_title: s.title, why: s.why, before: s.learn.slice(0, j) },
      });
    }));
  return out;
}
