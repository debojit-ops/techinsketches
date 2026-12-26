// The newest lessons, read by the bell's alert (public/sw.js) and by the bell worker.
import { plain, topics } from '../lib/topics.mjs';
export const GET = () => new Response(JSON.stringify(topics.slice(0, 30).map(t => ({ slug: t.slug, title: t.title, hook: plain(t.hook.title), minutes: t.minutes, posted: t.posted }))), { headers: { 'Content-Type': 'application/json' } });
