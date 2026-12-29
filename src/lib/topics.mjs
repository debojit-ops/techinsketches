// Every file in content/lessons is one lesson on the website. "npm run lesson" writes new ones.
import fs from 'node:fs';
import path from 'node:path';
import { words } from './find.mjs';
import { SERIES } from './series.mjs';
import { domainOf } from './domains.mjs';

const DIR = path.resolve(process.env.LESSONS_DIR ?? 'content/lessons'); // LESSONS_DIR: to look at samples, see scripts/sample.mjs
/** Extra parts of a lesson: shown folded, so the page stays short. */
export const FOLDED = ['words', 'faq', 'try'];
export { SERIES };
export const plain = s => (s ?? '').replace(/==(?=\S)(.+?)(?<=\S)==|\*\*(?=\S)(.+?)(?<=\S)\*\*/gs, (_, a, b) => a ?? b);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Code inside a sentence or a title, like (3, 1), a[1:4], b = a or n − 1, moves to the next line as one piece, with the full stop after it.
const GROUP = String.raw`(?:\((?:[^()]|\([^()]*\))*\)|\[(?:[^\[\]]|\[[^\[\]]*\])*\])`, CALL = String.raw`(?:[\w.]*[\w.](?:${GROUP})+|\((?=[^()]*[\d=,])[^()a-z]*\)|\[[^\[\]]*\](?:${GROUP})*)(?:\.\w+(?:${GROUP})?)*`;
const ATOM = String.raw`(?:${CALL}|[−-]?[\wμσΣθx̄²ᵢ.]+)`, OP = String.raw`(?:==|!=|<=|>=|\+=|-=|[=<>+×÷−/@])`;
const CODE = new RegExp(String.raw`(?<!\w)(?:${ATOM}(?: ${OP} ${ATOM}){1,3}|${CALL})[.,;:?!]*(?![\w])`, 'gu');
const LONGEST = 34; // anything longer has to be allowed to wrap on a phone
export const pieces = s => (s ?? '').replace(CODE, m => (/\s/.test(m) && m.length <= LONGEST ? `\u0001${m}\u0002` : m));
/** ==highlight== and **bold** to HTML */
export const rich = s => esc(pieces(s)).replace(/\u0001/g, '<span class="nb">').replace(/\u0002/g, '</span>').replace(/==(?=\S)(.+?)(?<=\S)==|\*\*(?=\S)(.+?)(?<=\S)\*\*/gs, (_, a, b) => (a ? `<mark>${a}</mark>` : `<b>${b}</b>`));

// Big text is sized by how much there is of it: letters (all) and the longest word go to the stylesheet, which works out the size that fits.
const longest = s => Math.max(1, ...plain(s).split(/\s+/).map(w => w.length));
export const sized = s => `--len:${Math.max(1, plain(s).length)};--word:${longest(s)}`;
/** "NumPy arrays: create, shape, slice" is a name and a smaller line under it. Other titles stay whole. */
export const titleParts = t => { const m = t.match(/^(.{3,28}?): (.+)$/); return m ? { name: m[1], more: m[2][0].toUpperCase() + m[2].slice(1) } : { name: t }; };
/** Letters in the widest line of some code */
export const widest = code => Math.max(1, ...String(code).split('\n').map(l => l.trimEnd().length));

export const topics = fs.readdirSync(DIR).map(f => {
    const x = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), { title } = x, slug = f.replace('.json', '');
    const slides = [{ layout: 'hook', ...x.hook }, ...x.sections.map(({ proof, ...s }) => s)], series = SERIES[x.series], domain = domainOf(x);
    // Reading time counts what is open on the page, not the parts a reader can choose to unfold.
    const read = v => plain(JSON.stringify(v)).split(/\s+/).length, main = slides.filter(s => !FOLDED.includes(s.layout));
    const text = plain(JSON.stringify([title, x.topic, slides]).replace(/"(layout|icon|title|text|label|name|steps|rows|items|note|icons|connected|word|means|a|b|q|why|options|answer|result|quote|question|call|does|gives|setup|say|math|symbol|symbols|formula|problem|work|answer|proof|sample|practice|output|code)":/g, ' '));
    return {
      slug, title, topic: x.topic, domain, roadmap: x.roadmap, minutes: Math.max(1, Math.round(read(main) / 190)), series: x.series, seriesName: series.name, theme: series.theme, // mixed below
      slides, hook: slides[0], guess: x.guess, kind: x.kind, pages: x.pages ?? [], posted: x.posted, written: x.written, path: x.path, link: x.link,
      icons: x.art ?? slides[0].icons?.map(i => i.icon) ?? ['laptop'],
      about: plain(`${slides[0].title} ${slides[0].text ?? ''}`),
      words: words(`${text} ${x.also ?? ''} ${series.name} ${domain}`),
    };
  })
  .sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? '') || a.slug.localeCompare(b.slug));

// Each lesson gets a colour that differs from its neighbours on the wall: beside it, and above it in rows of 2, 3, 5, 7 or 10.
// Worked out from the oldest to the newest, so a new lesson never changes the colour of an older one.
const COLOURS = Object.values(SERIES).map(s => s.theme), NEAR = { 1: 99, 2: 99, 3: 99, 5: 6, 7: 5, 10: 4, 4: 1 }; // how bad the same colour is, this many lessons apart
const number = s => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
export function mixColours(newestFirst) {
  const done = [];
  for (const t of [...newestFirst].reverse()) {
    const lately = done.slice(-18), cost = c => Object.entries(NEAR).reduce((n, [apart, bad]) => n + (done.at(-apart) === c ? bad : 0), 0) + lately.filter(x => x === c).length * 0.3;
    const best = Math.min(...COLOURS.map(cost)), good = COLOURS.filter(c => cost(c) < best + 0.5);
    t.theme = good[number(t.slug) % good.length]; done.push(t.theme);
  }
  return newestFirst;
}
mixColours(topics);
