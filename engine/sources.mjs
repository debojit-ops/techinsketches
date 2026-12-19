// Fetching with retries, and free background facts from Wikipedia. No keys needed.
import { DownError } from './llm.mjs';

const AGENT = { 'User-Agent': 'lesson-writer/1.0' };
const WIKI = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&';

const pause = s => new Promise(r => setTimeout(r, s * 1000));

// Waits and retries when a site is busy. DownError ends the run cleanly, keeping finished posts.
async function get(url, read, { fetch = globalThis.fetch, sleep = pause } = {}) {
  const host = new URL(url).host;
  let why;
  for (let attempt = 1; attempt <= 4; attempt++) {
    let wait = 5 * attempt;
    try {
      const res = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(30_000) });
      if (res.ok) return await read(res);
      why = `answered ${res.status}`;
      if (res.status !== 429 && res.status < 500) break;
      wait = Math.min(90, parseFloat(res.headers.get('retry-after')) || wait);
    } catch (e) { why = e.message; }
    if (attempt < 4) await sleep(wait);
  }
  throw new DownError(`${host} ${why}`);
}
export const getJson = (url, net) => get(url, r => r.json(), net);
export const getText = (url, net) => get(url, r => r.text(), net);

const words = s => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);

// Keeps the opening plus the paragraphs that share most words with the topic.
export function pickParagraphs(text, topic, limit) {
  const want = words(topic), paras = text.split(/\n+/).map(p => p.trim()).filter(p => p.length > 60 && !p.startsWith('=='));
  const sets = paras.map(words);
  const rarity = w => Math.log(1 + paras.length / (1 + sets.filter(x => x.has(w)).length)); // "damaged" says more than "code"
  const ranked = paras.map((p, i) => ({ p, i, score: i < 1 ? 1e9 : [...sets[i]].filter(w => want.has(w)).reduce((n, w) => n + rarity(w), 0) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const kept = [];
  let used = 0;
  for (const r of ranked) { const p = r.p.slice(0, 900); if (used + p.length > limit) continue; kept.push({ ...r, p }); used += p.length; }
  return kept.sort((a, b) => a.i - b.i).map(r => r.p).join('\n');
}

// Returns { text, titles } for the articles that really exist. Both are empty if none do.
export async function wikiFacts(wanted, topic, net) {
  const titles = [], parts = [];
  for (const name of wanted.slice(0, 2)) {
    const data = await getJson(`${WIKI}prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(name)}`, net);
    const page = data.query?.pages?.[0];
    if (!page?.extract || /may (also )?refer to:/.test(page.extract.slice(0, 300))) continue;
    titles.push(page.title);
    parts.push(`[${page.title}]\n${pickParagraphs(page.extract, topic, 5000 / Math.min(2, wanted.length))}`);
  }
  return { titles, text: parts.join('\n\n') };
}

// The article that best matches a topic the owner typed in. Only the first hit: the second is often unrelated.
// "A vs B" gets one article for each side.
export async function findArticles(topic, net) {
  const sides = topic.split(/\s+(?:vs\.?|versus)\s+/i).map(x => x.trim()).filter(Boolean);
  const found = await Promise.all(sides.map(x => getJson(`${WIKI}list=search&srlimit=1&srsearch=${encodeURIComponent(x)}`, net)));
  return [...new Set(found.flatMap(d => (d.query?.search ?? []).map(x => x.title)))];
}
