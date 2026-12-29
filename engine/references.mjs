// What GeeksforGeeks, W3Schools and freeCodeCamp cover on a topic. We learn from it WHICH concepts matter and check facts; their words and examples are never copied.
// Addresses come from the sites' own page lists (scripts/reference-index.mjs), so a page is about the topic, not just the first search hit.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { getText } from './sources.mjs';
import { keywords } from './topics.mjs';

export const SITES = { 'www.geeksforgeeks.org': 'GeeksforGeeks', 'www.w3schools.com': 'W3Schools', 'www.freecodecamp.org': 'freeCodeCamp' };
export const siteOf = url => SITES[new URL(url).host];
const OFF_TOPIC = /\/(interview-experiences|biology|social-science|chemistry|physics|quizzes|gfg-academy|gate|ssc-banking|upsc|commerce|accountancy)\//;

let pages;
/** [{ url, words }] for every known page */
export const allPages = () => (pages ??= gunzipSync(readFileSync(new URL('./reference-pages.txt.gz', import.meta.url))).toString('utf8').split('\n').filter(u => /^https:\/\/[^/]+\/[^/]+/.test(u) && !OFF_TOPIC.test(u)).map(url => {
  const parts = new URL(url).pathname.split('/').filter(Boolean), last = parts.at(-1).replace(/\.\w+$/, '').replace(/^(ref|python|numpy|sql|js|css|git)_/, '$1 ');
  return { url, own: keywords(last.replace(/[-_]/g, ' ')), folder: keywords(parts.slice(0, -1).join(' ').replace(/[-_]/g, ' ')) };
}));

/** The best pages per site for a topic, best first. Rare words count more than common ones. */
export function findPages(query, { perSite = 6, list = allPages() } = {}) {
  const want = [...keywords(query)];
  if (!want.length) return [];
  const count = new Map(want.map(w => [w, 0]));
  for (const p of list) for (const w of want) if (p.own.has(w)) count.set(w, count.get(w) + 1);
  const worth = w => Math.log(1 + list.length / (1 + count.get(w))), total = want.reduce((n, w) => n + worth(w), 0);
  const scored = [];
  for (const p of list) {
    let hit = 0;
    for (const w of want) if (p.own.has(w)) hit += worth(w); else if (p.folder.has(w)) hit += worth(w) * 0.7;
    if (hit / total < 0.45) continue;
    const extra = [...p.own].filter(w => !want.includes(w)).length;
    scored.push({ url: p.url, score: hit / total - extra * 0.06 });
  }
  scored.sort((a, b) => b.score - a.score || a.url.length - b.url.length);
  return Object.keys(SITES).flatMap(host => scored.filter(p => new URL(p.url).host === host).slice(0, perSite));
}

const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' }[e.toLowerCase()] ?? m;
});
const text = h => decode(h.replace(/<(script|style|noscript|svg|button|form)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d|div|tr|pre)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();
const NOISE = /^(example|examples?\b.{0,3}\d*|output|syntax|table of contents|video|exercise\??.*|test yourself.*|related.*|similar reads|explore|comments?|contact sales|report error|top (tutorials|references|examples)|get certified|get in touch.*|w3schools.*|python tutorial|tutorials|references|exercises|certificates|all our services|color picker|try it yourself.*|suggested quiz.*|company|practice|learn to code.*|conclusion|what is your feedback.*|share.*|log ?in.*|sign ?up.*)$/i;

/** One page as { url, title, headings, text }, only its main article. */
export function readPage(url, html) {
  const inside = html.search(/<(div|main|article)[^>]*\bid=["']main["']/i); // W3Schools puts whole menus, with their own headings, before the article
  if (inside > 0 && /<h1/i.test(html.slice(inside))) html = html.slice(inside);
  const title = text(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ');
  const from = html.search(/<h1[^>]*>/i), body = from < 0 ? html : html.slice(from);
  const ends = [/<footer\b/i, /id=["']footer/i, /class=["'][^"']*(similarRead|article--recommended|comment-list|author-card|ad-wrapper-end)/i].map(r => body.search(r)).filter(n => n > 1500);
  const main = ends.length ? body.slice(0, Math.min(...ends)) : body;
  const headings = [...new Set([...main.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi)].map(m => text(m[1]).replace(/\s+/g, ' ')).filter(h => h.length > 2 && h.length < 90 && !NOISE.test(h)))].slice(0, 40);
  return { url, site: siteOf(url), title, headings, text: text(main).split('\n').filter(l => l.length > 2 && !NOISE.test(l)).join('\n') };
}

/** Reads the chosen pages. A page that can't be read is left out: another one will do. */
export async function readPages(urls, { get = getText, log = () => {} } = {}) {
  const read = await Promise.all(urls.filter(u => { try { return !!siteOf(u); } catch { return false; } }).slice(0, 5).map(async u => {
    try { const p = readPage(u, await get(u)); return p.text.length > 400 ? p : null; } catch (e) { log(`  could not read ${u}: ${e.message}`); return null; }
  }));
  return read.filter(Boolean);
}
/** The pages as reference text for the AI, short enough for the free models */
export const asFacts = (pages, limit = 9000) => pages.map(p => `[${p.site}: ${p.title}]\nCovers: ${p.headings.join('; ')}\n${p.text.slice(0, Math.floor(limit / pages.length))}`).join('\n\n');

const flat = s => s.toLowerCase().replace(/==|\*\*/g, '').match(/[a-z0-9']+/g) ?? [];
const RUN = 12;
/** Long runs of the same words as a reference page: the writer must say it in our own words. */
export function copied(strings, pages) {
  const seen = new Set();
  for (const p of pages) { const w = flat(p.text); for (let i = 0; i + RUN <= w.length; i++) seen.add(w.slice(i, i + RUN).join(' ')); }
  const out = [];
  for (const s of strings) { const w = flat(s); for (let i = 0; i + RUN <= w.length; i++) { const run = w.slice(i, i + RUN).join(' '); if (seen.has(run)) { out.push(run); break; } } }
  return out;
}
