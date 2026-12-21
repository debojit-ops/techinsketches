// Every file in content/lessons is one lesson on the website. "npm run lesson" writes new ones.
import fs from 'node:fs';
import path from 'node:path';
import { words } from './find.mjs';

const DIR = path.resolve('content/lessons');
/** Extra parts of a lesson: shown folded, so the page stays short. */
export const FOLDED = ['words', 'faq', 'try'];
export const SERIES = {
  how: { name: 'How does it work?', theme: 'green' },
  vs: { name: 'This vs That', theme: 'blue' },
  wonder: { name: 'Ever wondered?', theme: 'purple' },
  interview: { name: 'Crack the interview', theme: 'orange' },
  career: { name: 'Get hired', theme: 'yellow' },
  hot: { name: 'Hot right now', theme: 'red' },
};
export const plain = s => (s ?? '').replace(/==(?=\S)(.+?)(?<=\S)==|\*\*(?=\S)(.+?)(?<=\S)\*\*/gs, (_, a, b) => a ?? b);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** ==highlight== and **bold** to HTML */
export const rich = s => esc(s ?? '').replace(/==(?=\S)(.+?)(?<=\S)==|\*\*(?=\S)(.+?)(?<=\S)\*\*/gs, (_, a, b) => (a ? `<mark>${a}</mark>` : `<b>${b}</b>`));

export const topics = fs.readdirSync(DIR).map(f => {
    const x = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), { title } = x, slug = f.replace('.json', '');
    const slides = [{ layout: 'hook', ...x.hook }, ...x.sections], series = SERIES[x.series];
    // Reading time counts what is open on the page, not the parts a reader can choose to unfold.
    const read = v => plain(JSON.stringify(v)).split(/\s+/).length, main = slides.filter(s => !FOLDED.includes(s.layout));
    const text = plain(JSON.stringify([title, x.topic, slides]).replace(/"(layout|icon|title|text|label|name|steps|rows|items|note|icons|connected|word|means|a|b|q|why|options|answer|result|quote|question)":/g, ' '));
    return {
      slug, title, topic: x.topic, roadmap: x.roadmap, minutes: Math.max(1, Math.round(read(main) / 190)), series: x.series, seriesName: series.name, theme: series.theme,
      slides, hook: slides[0], guess: x.guess, posted: x.posted, written: x.written, path: x.path, link: x.link,
      icons: x.art ?? slides[0].icons?.map(i => i.icon) ?? ['laptop'],
      about: plain(`${slides[0].title} ${slides[0].text ?? ''}`),
      words: words(`${text} ${x.also ?? ''} ${series.name}`),
    };
  })
  .sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? ''));
