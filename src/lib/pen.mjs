// Runs the same drawing engine as the Instagram slides (engine/sketch.js) without a browser, and returns plain SVG.
// Every pen stroke becomes its own <path class="s">, so the page can draw them one after another.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import rough from 'roughjs';

const el = tag => ({
  tag, attrs: {}, children: [], style: {}, dataset: {}, offsetHeight: 0,
  setAttribute(k, v) { this.attrs[k] = v; },
  appendChild(c) { this.children.push(c); return c; },
  remove() {},
});
const gen = rough.generator({ options: { fixedDecimalPlaceDigits: 1 } });
const shape = kind => (...a) => {
  const g = el('g'), d = gen[kind](...a), dash = d.options.strokeLineDash;
  g.strokes = gen.toPaths(d).flatMap(p => (p.fill && p.fill !== 'none'
    ? [{ d: p.d, fill: p.fill }]
    : p.stroke === 'none' ? [] : p.d.split(/(?=M)/).map(s => ({ d: s.trim(), stroke: p.stroke, w: p.strokeWidth, dash }))));
  return g;
};
const canvas = {};
const document = {
  createElement: el, createElementNS: (_, t) => el(t),
  body: { set innerHTML(_) { canvas.slide = el('div'); canvas.slide.firstChild = el('svg'); } },
  getElementById: () => canvas.slide,
};
const win = {};
const ctx = vm.createContext({
  window: win, document, encodeURIComponent, Math, Object, Array, String, JSON,
  rough: { svg: () => Object.fromEntries(['path', 'circle', 'ellipse', 'line', 'rectangle'].map(k => [k, shape(k)])) },
});
const engine = f => fs.readFileSync(path.resolve('engine', f), 'utf8');
// The website is for readers in India, so its coin carries a rupee sign instead of the dollar sign of the slides.
const dollar = /path\('M18 -24 Q-22 -38[^']*', \{ strokeWidth: 6 \}\); line\(0, -42, 0, 42, \{ strokeWidth: 5 \}\);/;
const rupee = "line(-24, -32, 26, -32, { strokeWidth: 5.5 }); line(-24, -14, 26, -14, { strokeWidth: 5.5 }); path('M-24 -32 C16 -36 18 4 -22 5 L16 36', { strokeWidth: 5.5 });";
vm.runInContext(engine('layouts.js').replace(dollar, rupee).replace('window.ICON_NAMES', 'window.ICONS = ICONS; window.ICON_NAMES'), ctx);
vm.runInContext('const drawLayout = (...a) => window.drawLayout(...a);\n' + engine('sketch.js'), ctx);

// Engine colours become CSS variables, so one drawing works on every sheet.
const COLOURS = { '#23283a': 'ink', '#fffefa': 'paper', '#2f6fde': 'accent', '#b9dcff': 'hl', '#e8f2ff': 'tint' };
const colour = c => (COLOURS[c] ? `var(--${COLOURS[c]})` : c);
const html = n => (n.strokes
  ? n.strokes.map(s => (s.fill
    ? `<path class="f" d="${s.d}" style="fill:${colour(s.fill)}"/>`
    : `<path class="s" d="${s.d}"${s.dash ? ` stroke-dasharray="${s.dash.join(' ')}" data-dash` : ' pathLength="1"'} style="stroke:${colour(s.stroke)};stroke-width:${+s.w.toFixed(1)}"/>`)).join('')
  : `<g transform="${n.attrs.transform}">${n.children.map(html).join('')}</g>`);

// Scenery is never drawn stroke by stroke, so neighbouring strokes of one style can share a path (a much smaller page).
const whole = n => {
  if (!n.strokes) return { ...n, children: n.children.reduce((all, c) => {
    const last = all.at(-1), next = whole(c);
    if (next.strokes && last?.strokes) last.strokes.push(...next.strokes); else all.push(next);
    return all;
  }, []).map(c => (c.strokes ? { ...c, strokes: merge(c.strokes) } : c)) };
  return { ...n, strokes: [...n.strokes] };
};
const merge = strokes => strokes.reduce((all, s) => {
  const last = all.at(-1), d = s.d.replace(/-?\d+\.\d+/g, v => Math.round(v)), same = last && !s.fill && !last.fill && !s.dash && last.stroke === s.stroke && last.w === s.w;
  if (same) last.d += d; else all.push({ ...s, d });
  return all;
}, []);

/** Draws with the engine's helpers; the origin is the centre of the drawing. */
export function sketch(id, fn, scenery) {
  let out;
  win.renderSlide({ id, theme: 'blue', series: '', slides: [S => S.g(0, 0, 1, () => fn(S))] }, 0);
  out = canvas.slide.firstChild.children.filter(c => c.tag === 'g' && !c.strokes);
  return out.map(n => html(scenery ? whole(n) : n)).join('');
}
const cache = new Map();
export function icon(name) {
  if (!cache.has(name)) {
    const [w, h, draw] = win.ICONS[name];
    cache.set(name, { w: w + 16, h: h + 16, svg: sketch(name, draw) });
  }
  return cache.get(name);
}
export const iconNames = win.ICON_NAMES;
