// Draws the picture that chat apps show under a shared link: public/og/<slug>.jpg and home.jpg.
import fs from 'node:fs';
import { topics } from '../src/lib/topics.mjs';
import { roadmaps } from '../src/lib/roadmaps.mjs';
import { icon } from '../src/lib/pen.mjs';
import { chromium } from 'playwright-core';

const css = fs.readFileSync('src/styles/site.css', 'utf8'), themes = css.slice(css.indexOf(':root {'), css.indexOf('*, *::before')).replace(/--grain[^;]*;/, '');
const font = fs.readFileSync('node_modules/@fontsource-variable/shantell-sans/files/shantell-sans-latin-bnce-normal.woff2').toString('base64');
const svg = n => { const d = icon(n); return `<svg viewBox="${-d.w / 2} ${-d.h / 2} ${d.w} ${d.h}" style="height:${d.h > d.w ? 250 : 190}px">${d.svg}</svg>`; };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html = t => `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:S;src:url(data:font/woff2;base64,${font});font-weight:300 800}${themes}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;font-family:S;color:var(--ink);background:var(--sheet);padding:64px 70px;display:grid;grid-template-columns:1fr 450px;gap:50px;align-items:center}
h1{font-size:${t.title.length > 26 ? 80 : 92}px;line-height:1.03;font-weight:800;letter-spacing:-.025em;text-wrap:balance}p{margin-top:30px;font-size:34px;font-weight:650}
div{height:410px;display:flex;align-items:center;justify-content:center;gap:36px;padding:30px;rotate:2deg;border-radius:8px;box-shadow:0 24px 44px -18px rgb(35 40 58/.5);background:var(--paper) radial-gradient(circle,var(--dot) 1.5px,transparent 1.9px) 0 0/26px 26px}
svg{overflow:visible;min-width:0;max-width:${t.icons.length > 1 ? 180 : 330}px}.s{fill:none;stroke-linecap:round;stroke-linejoin:round}</style>
<body data-theme="${t.theme}"><section><h1>${esc(t.title)}</h1><p>Tech in Sketches</p></section><div>${t.icons.slice(0, 2).map(svg).join('')}</div>`;

const out = 'public/og';
fs.mkdirSync(out, { recursive: true });
const todo = [{ slug: 'home', title: 'Tech explained from zero, with drawings', theme: 'yellow', icons: ['bulb'] }, { slug: 'roadmaps', title: 'Free tech roadmaps for the AI era', theme: 'blue', icons: ['pin'] }, ...roadmaps.map(r => ({ slug: `roadmap-${r.slug}`, title: `${r.name} roadmap`, theme: r.theme, icons: [r.icon] })), ...topics].filter(t => process.argv.includes('--all') || !fs.existsSync(`${out}/${t.slug}.jpg`)); // drawn once, or all again with --all
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const t of todo) {
    await page.setContent(html(t));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${out}/${t.slug}.jpg`, type: 'jpeg', quality: 82 });
  }
} finally { await browser.close(); }
console.log(`${todo.length} link previews drawn`);
