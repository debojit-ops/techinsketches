// The list of pages for search engines. New lessons join it by themselves.
import { topics } from '../lib/topics.mjs';
import { roadmaps } from '../lib/roadmaps.mjs';
export const GET = ({ site }) => {
  const at = p => new URL(import.meta.env.BASE_URL.replace(/\/$/, '') + p, site ?? 'http://localhost:4321').href, day = d => (d ?? '').slice(0, 10);
  const pages = [['/', topics[0]?.posted], ['/explore/', topics[0]?.posted], ['/story/'], ['/roadmaps/'], ...roadmaps.map(r => [`/roadmaps/${r.slug}/`]), ['/privacy/'], ['/terms/'], ...topics.map(t => [`/s/${t.slug}/`, t.written ?? t.posted])];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(([p, d]) => `  <url><loc>${at(p)}</loc>${day(d) ? `<lastmod>${day(d)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
};
