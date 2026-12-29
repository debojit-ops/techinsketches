import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { SplitText } from 'gsap/SplitText';
import { navigate } from 'astro:transitions/client';
import { find, words } from '../lib/find.mjs';

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin, SplitText);
ScrollTrigger.config({ ignoreMobileResize: true });
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SHEETS = { yellow: '#ffd445', blue: '#86c0ff', green: '#76dba4', purple: '#bda3ff', orange: '#ffb066', red: '#ff98aa' };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } },
};
let ctx, cleanups = [];
// No "Save image as" on drawings. Determined people can still take a screenshot; this stops the easy copy.
document.addEventListener('contextmenu', e => { if (e.target.closest?.('svg, img, canvas')) e.preventDefault(); });
document.addEventListener('dragstart', e => { if (e.target.closest?.('svg, img')) e.preventDefault(); });

// ---- the pen: strokes are drawn one after another, colour washes in behind them ----
function pen(svg, seconds = 1.3) {
  const strokes = $$('.s:not([data-dash])', svg), soft = $$('.f, [data-dash]', svg), one = Math.min(0.5, seconds / 3);
  svg.classList.add('wet');
  const tl = gsap.timeline({ paused: true, onComplete() { svg.classList.remove('wet'); gsap.set([...strokes, ...soft], { clearProps: 'strokeDashoffset,opacity' }); } });
  tl.to(strokes, { strokeDashoffset: 0, duration: one, ease: 'power2.inOut', stagger: (seconds - one) / (strokes.length || 1) }, 0);
  if (soft.length) tl.to(soft, { opacity: 1, duration: 0.5, ease: 'power2.out', stagger: (seconds * 0.5) / soft.length }, seconds * 0.35);
  return tl;
}
const drawWhenSeen = (svg, trigger, start, seconds, delay = 0) => {
  const tl = pen(svg, seconds);
  ScrollTrigger.create({ trigger, start, once: true, onEnter: () => tl.delay(delay).play() });
};

// ---- story page: scrolling carries the message across the world ----
function journey() {
  const root = $('.journey');
  if (!root) return;
  const stage = $('.stage', root), trail = $('.trail', root), letter = $('.letter', root), hero = $('.hero', root);
  const layers = $$('.layer', root).map(el => ({ speed: +el.dataset.speed, x: gsap.quickSetter(el, 'x', 'px') }));
  const L = trail.getTotalLength(), N = 400, pts = Array.from({ length: N + 1 }, (_, i) => trail.getPointAtLength(L * i / N)), x0 = pts[0].x;
  trail.style.strokeDasharray = `${L} ${L}`;
  const actors = $$('.actor', root).map(el => ({ at: +el.dataset.at, tl: pen(el, 1.1), done: false }));
  const captions = $$('.caption', root).map(el => ({ el, at: +el.dataset.at }));
  gsap.set(captions.map(c => c.el), { autoAlpha: 0, y: 40, rotate: -2 });
  const sky = gsap.utils.interpolate(['#ffd445', '#ffd445', '#ffbd70', '#9ed3ff', '#9ed3ff', '#c3acff', '#86e2b0']);
  const state = { p: 0 };
  let k, view, shown;
  let gone;
  const measure = () => { gone = hero.offsetLeft + hero.offsetWidth - (stage.clientWidth - captions[0].el.offsetWidth) / 2; k = stage.clientHeight / 1000; view = stage.clientWidth; root.style.setProperty('--k', k); };
  const draw = () => {
    const f = state.p * N, i = Math.min(N - 1, Math.floor(f)), a = pts[i], b = pts[i + 1], t = f - i;
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    // You start on the right of the headline (below it on a phone); then the camera keeps the message in the middle.
    const start = view > 900 ? 0.72 : 0.5, anchor = view * (start + (0.5 - start) * Math.min(1, state.p * 9));
    for (const l of layers) l.x(anchor - (x - x0) * l.speed * k - (l.speed === 1 ? x0 * k : 0));
    trail.style.strokeDashoffset = L * (1 - state.p);
    gsap.set(letter, { x: x * k, y: y * k, rotate: Math.atan2(b.y - a.y, b.x - a.x) * 40 + Math.sin(state.p * 60) * 5 });
    stage.style.backgroundColor = sky(state.p);
    const away = (x - x0) * k * 1.15;
    hero.style.transform = `translate3d(${-away}px,0,0)`;
    hero.style.visibility = away > view ? 'hidden' : '';
    for (const c of actors) if (!c.done && (x - c.at) * k > -view * 0.42) { c.done = true; c.tl.play(); }
    // One caption is always readable: the nearest stop's, from the moment the headline has left.
    const near = away > gone ? captions.reduce((m, c) => (Math.abs(c.at - x) < Math.abs(m.at - x) ? c : m)) : undefined;
    if (near !== shown) {
      if (shown) gsap.to(shown.el, { autoAlpha: 0, y: -30, duration: 0.25, ease: 'power2.in', overwrite: true });
      if (near) gsap.to(near.el, { autoAlpha: 1, y: 0, rotate: 0, duration: 0.7, ease: 'expo.out', overwrite: true });
      shown = near;
    }
  };
  measure(); draw();
  gsap.to(state, { p: 1, ease: 'none', onUpdate: draw, scrollTrigger: { trigger: root, start: 'top top', end: () => `bottom bottom+=${innerHeight * 0.5}`, scrub: 0.7, onRefresh() { measure(); draw(); } } });
  $('[data-follow]', root).addEventListener('click', () => {
    const go = gsap.to(window, { scrollTo: { y: root.offsetTop + root.offsetHeight - innerHeight * 1.1, autoKill: true }, duration: 20, ease: 'sine.inOut' });
    const stop = () => go.kill();
    for (const e of ['wheel', 'touchstart', 'keydown']) addEventListener(e, stop, { once: true, passive: true });
    cleanups.push(stop);
  });
}

// ---- motion every page shares ----
function scenes() {
  for (const h of $$('[data-write]')) SplitText.create(h, { type: 'words,chars', autoSplit: true, onSplit: s => gsap.from(s.chars, {
    yPercent: 70, rotate: () => gsap.utils.random(-26, 26), scale: 0.4, opacity: 0, duration: 0.9, ease: 'back.out(2)', stagger: 0.018,
    scrollTrigger: { trigger: h, start: 'top 88%', once: true } }) });
  for (const svg of $$('[data-draw]')) drawWhenSeen(svg, svg, 'top 84%', 1.4);
  for (const c of $$('.tcard')) $$('.ink:not([data-shared])', c).forEach((svg, i) => drawWhenSeen(svg, c, 'top 90%', 1, i * 0.25));
  for (const el of $$('[data-plx]')) {
    const v = +el.dataset.plx, box = el.closest('section, a.sheet') ?? el, first = box.matches('.open, .lib-head');
    gsap.fromTo(el, { y: first ? 0 : v * 70 }, { y: first ? v * 190 : v * -70, ease: 'none', scrollTrigger: { trigger: box, start: first ? 'top top' : 'top bottom', end: 'bottom top', scrub: true } });
  }
  $$('[data-swing]').forEach((el, i) => gsap.fromTo(el, { rotate: i % 2 ? 5 : -5 }, { rotate: i % 2 ? -1.5 : 1.5, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom 40%', scrub: 0.8 } }));
  for (const m of $$('.sheet mark')) gsap.fromTo(m, { '--mark': '0%' }, { '--mark': '100%', duration: 0.8, ease: 'power3.inOut', scrollTrigger: { trigger: m, start: 'top 78%', once: true } });
  if (innerWidth > 820) $$('.wall:not(#library) > .tcard').forEach((c, i) => gsap.fromTo(c, { y: [40, 120, 10][i % 3] }, { y: [-40, -70, -10][i % 3], ease: 'none', scrollTrigger: { trigger: c.parentElement, start: 'top bottom', end: 'bottom top', scrub: 0.5 } }));
}

function topic() {
  const t = $('.topic');
  if (!t) return;
  gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: t, start: 'top top', end: 'bottom bottom', scrub: 0.3 } });
  for (const f of $$('.flow')) {
    gsap.fromTo($('.flow-line i', f), { clipPath: 'inset(0px -20px 100% -20px)' }, { clipPath: 'inset(0px -20px 0% -20px)', ease: 'none', scrollTrigger: { trigger: f, start: 'top 72%', end: 'bottom 62%', scrub: 0.5 } });
    if (!calm()) { // a message travels down the line as you read, and lights up each step it reaches
      const line = $('.flow-line', f), dot = document.createElement('span'); dot.className = 'flow-dot'; dot.setAttribute('aria-hidden', 'true'); line.append(dot);
      gsap.fromTo(dot, { y: 0 }, { y: () => line.offsetHeight - 26, ease: 'none', scrollTrigger: { trigger: f, start: 'top 72%', end: 'bottom 62%', scrub: 0.5, invalidateOnRefresh: true } });
      for (const li of $$('li', f)) ScrollTrigger.create({ trigger: li, start: 'top 62%', end: 'bottom 62%', toggleClass: 'lit' });
    }
    $$('li', f).forEach((li, i) => gsap.from($('.flow-copy', li), { x: innerWidth > 820 ? (i % 2 ? -90 : 90) : 40, opacity: 0, duration: 0.9, ease: 'expo.out', scrollTrigger: { trigger: li, start: 'top 76%', once: true } }));
  }
  for (const r of $$('.vs tbody tr')) {
    const [a, b] = $$('td', r), far = Math.min(140, innerWidth * 0.1), when = () => ({ trigger: r, start: 'top 94%', end: 'top 62%', scrub: 0.6 });
    gsap.from(a, { x: -far, rotate: -2, ease: 'none', scrollTrigger: when() });
    gsap.from(b, { x: far, rotate: 2, ease: 'none', scrollTrigger: when() });
  }
  for (const p of $$('.pile')) $$('.pile-card', p).forEach((c, i, all) => {
    if (all[i + 1]) gsap.to(c, { scale: 0.93 + i * 0.02, rotate: i % 2 ? 1 : -1, ease: 'none', scrollTrigger: { trigger: all[i + 1], start: 'top 90%', end: 'top 25%', scrub: true } });
  });
  $$('.mark').forEach((m, i) => drawWhenSeen(m, m, 'top 80%', 0.5, (i % 3) * 0.15));
  for (const q of $$('[data-ink-in]')) SplitText.create(q, { type: 'words', autoSplit: true, onSplit: s => gsap.from(s.words, { opacity: 0.25, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: q, start: 'top 80%', end: 'bottom 60%', scrub: 0.4 } }) });
}

// Arrows between connected drawings, placed once the real sizes are known.
function hops(animate) {
  for (const page of $$('.idea-page.connected')) {
    $('.hop', page)?.remove();
    // offsetLeft ignores the paper's tilt, so the arrows line up whatever the scroll position
    const spot = fig => { const art = $('.ink', fig); return { cx: fig.offsetLeft + fig.offsetWidth / 2, y: fig.offsetTop + art.clientHeight / 2, w: art.clientWidth }; };
    const at = $$('figure', page).map(spot), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'hop ink'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = at.slice(1).map((b, i) => {
      const a = at[i], x1 = a.cx + a.w / 2 + 7, x2 = b.cx - b.w / 2 - 7, gap = x2 - x1;
      if (gap < 12) return '';
      const top = Math.min(a.y, b.y) - Math.min(34, gap * 0.4), h = Math.min(13, gap * 0.35), ang = Math.atan2(b.y - top, gap / 2);
      const barb = s => `${x2 - h * Math.cos(ang + s)} ${b.y - h * Math.sin(ang + s)}`;
      return `<path class="s" pathLength="1" d="M${x1} ${a.y} Q${(x1 + x2) / 2} ${top} ${x2} ${b.y}"/><path class="s" pathLength="1" d="M${barb(-0.55)} L${x2} ${b.y} L${barb(0.55)}"/>`;
    }).join('');
    page.append(svg);
    if (animate) ctx.add(() => drawWhenSeen(svg, page, 'top 60%', 0.7, 0.7));
  }
}

// ---- guess, run, share, search ----
function tools() {
  for (const guess of $$('.guess')) for (const b of $$('.opt', guess)) b.addEventListener('click', () => {
    const right = +guess.dataset.answer, mine = +b.dataset.i, why = $('.guess-why', guess), all = $$('.opt', guess);
    all.forEach((o, i) => { o.disabled = true; o.classList.add(i === right ? 'yes' : i === mine ? 'no' : 'rest'); });
    why.innerHTML = `${mine === right ? 'Yes!' : 'Not quite.'} ${why.dataset.why}`; // our own text, already made safe by rich()
    if (calm()) return;
    gsap.fromTo(all[right], { scale: 0.96 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1.1, .4)' });
    if (mine !== right) gsap.fromTo(b, { x: -9 }, { x: 0, duration: 0.6, ease: 'elastic.out(1.4, .25)' });
  });
  for (const b of $$('[data-run]')) {
    const out = $('.out', b.parentElement), code = $('code', out), full = out.dataset.out;
    let timer;
    code.textContent = '';
    b.addEventListener('click', () => {
      clearInterval(timer);
      if (calm()) { code.textContent = full; return; }
      let i = 0;
      timer = setInterval(() => { code.textContent = full.slice(0, ++i); if (i >= full.length) clearInterval(timer); }, 28);
    });
    cleanups.push(() => clearInterval(timer));
  }
  for (const d of $$('.fold')) d.addEventListener('toggle', () => ScrollTrigger.refresh());
  const link = location.origin + location.pathname; // shared without ?roadmap=, so a friend just sees the lesson
  for (const a of $$('[data-wa]')) a.href = `https://wa.me/?text=${a.dataset.wa}${encodeURIComponent(link)}`;
  for (const b of $$('[data-share]')) b.addEventListener('click', async () => {
    try {
      if (navigator.share) return void await navigator.share({ title: b.dataset.title, url: link });
      await navigator.clipboard.writeText(link);
      b.textContent = 'Link copied';
    } catch (e) {
      if (e.name === 'AbortError') return;
      b.textContent = 'Copy the link from the address bar';
    }
    setTimeout(() => { b.textContent = 'Share this sketch'; }, 2500);
  });
  const here = $('.topic')?.dataset.slug, add = k => store.set(k, [...new Set([...(store.get(k) ?? []), here])]);
  if (here) {
    add('seen'); // opened: "Surprise me" picks something else
    const end = new IntersectionObserver(([e]) => { if (e.isIntersecting) { add('read'); end.disconnect(); } }, { threshold: 0.2 });
    end.observe($('#short') ?? $('.next')); // read: the visitor got to the end
    cleanups.push(() => end.disconnect());
    const jump = $('.jump'), links = $$('a', jump), away = e => { if (!jump.contains(e.target) || e.target.closest('a')) jump.open = false; };
    const esc = e => { if (e.key === 'Escape' && jump.open) { jump.open = false; $('summary', jump).focus(); } };
    document.addEventListener('click', away); document.addEventListener('keydown', esc);
    const where = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) for (const l of links) l.toggleAttribute('aria-current', l.hash === `#${e.target.id}`); }, { rootMargin: '-45% 0px -50%' });
    for (const l of links) where.observe($(l.hash));
    const done = new IntersectionObserver(([e]) => jump.classList.toggle('gone', e.isIntersecting || e.boundingClientRect.top < 0));
    done.observe($('.next'));
    cleanups.push(() => { document.removeEventListener('click', away); document.removeEventListener('keydown', esc); where.disconnect(); done.disconnect(); });
  }

  // The roadmaps on the home page: arrows for people with a mouse, shown only while there is something to scroll
  const row = $('.start-row'), move = $('.start-move');
  if (row && move) {
    const [back, on] = $$('button', move);
    const ends = () => { const most = row.scrollWidth - row.clientWidth; move.hidden = most < 4; back.disabled = row.scrollLeft < 4; on.disabled = row.scrollLeft > most - 4; };
    const go = way => { const step = row.children[1].offsetLeft - row.children[0].offsetLeft; row.scrollBy({ left: way * step * Math.max(1, Math.floor(row.clientWidth / step) - 1), behavior: calm() ? 'auto' : 'smooth' }); };
    back.addEventListener('click', () => go(-1)); on.addEventListener('click', () => go(1));
    row.addEventListener('scroll', ends, { passive: true }); new ResizeObserver(ends).observe(row); ends();
  }

  const q = $('#q');
  if (!q) return;
  const STEP = 28, // full rows of 7, and of 2 on a phone
     more = $('.wall-more');
  const kinds = new Set(); let limit = STEP; // several kinds can be chosen; none means everything
  const fits = c => !kinds.size || kinds.has(c.dataset.series);
  const cards = $$('#library .tcard'), read = store.get('read') ?? [], items = cards.map(c => ({ c, words: c.dataset.words.split(' ') })), names = cards.map(c => ({ c, words: words(c.dataset.title) }));
  for (const c of cards) $('.tcard-read', c).hidden = !read.includes(c.dataset.slug);
  const apply = () => {
    const asked = q.value.trim(), { hits, close } = asked ? find(asked, items) : { hits: items };
    const found = hits.map(x => x.c).filter(fits), show = asked ? found : found.slice(0, limit), done = found.filter(c => read.includes(c.dataset.slug)).length;
    const named = asked ? find(asked, names).hits.map(x => x.c) : []; // lessons with the word in their title come first
    show.sort((a, b) => named.includes(b) - named.includes(a) || cards.indexOf(a) - cards.indexOf(b));
    for (const c of cards) c.hidden = !show.includes(c);
    $('#library').append(...show, ...cards.filter(c => c.hidden));
    more.hidden = show.length === found.length;
    $('.count').textContent = `${found.length} ${found.length === 1 ? 'sketch' : 'sketches'}${close && show.length ? ` close to “${asked}”` : done ? `, ${done} read` : ''}`;
    $('.none').hidden = show.length > 0;
    const start = $('.start'); if (start) start.hidden = Boolean(asked || kinds.size); // the roadmaps step aside while someone searches
    if (!calm() && show.length) gsap.fromTo(show, { y: 26, rotate: i => (i % 2 ? 2 : -2) }, { y: 0, rotate: 0, duration: 0.6, ease: 'expo.out', stagger: 0.03, overwrite: true });
    ScrollTrigger.refresh();
  };
  if (read.length) $('.count').textContent = `${cards.length} sketches, ${cards.filter(c => read.includes(c.dataset.slug)).length} read`;
  cards.forEach((c, i) => { c.hidden = i >= limit; });
  more.hidden = cards.length <= limit;
  $('[data-more]').addEventListener('click', () => { const next = cards.filter(c => c.hidden && fits(c))[0]; limit += STEP; apply(); next?.focus({ preventScroll: true }); });
  q.addEventListener('input', apply);
  for (const c of $$('button.chip')) c.addEventListener('click', () => {
    const k = c.dataset.kind;
    if (!k) kinds.clear(); else if (!kinds.delete(k)) kinds.add(k); // tap again to take one away
    limit = STEP; for (const x of $$('button.chip')) x.setAttribute('aria-pressed', x.dataset.kind ? kinds.has(x.dataset.kind) : !kinds.size);
    c.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); apply(); });
}

// ---- changing page: a torn sheet in the next topic's colour slides over the screen ----
let goingTo = {}, covered = false;
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (a) goingTo = { title: a.dataset.title, theme: a.dataset.themeTo };
  if (!e.target.closest('[data-surprise]')) return;
  const seen = store.get('seen') ?? [], others = JSON.parse($('#pool').textContent).filter(p => p.u !== location.pathname);
  const fresh = others.filter(p => !seen.some(s => p.u.endsWith(`/s/${s}/`))), pick = gsap.utils.random(fresh.length ? fresh : others);
  goingTo = { title: pick.t, theme: pick.c };
  navigate(pick.u);
}, true);
document.addEventListener('astro:before-preparation', e => {
  if (calm()) return;
  const load = e.loader, cover = $('#cover'), title = $('#cover-title');
  title.textContent = goingTo.title ?? '';
  cover.style.setProperty('--bg', SHEETS[goingTo.theme] ?? SHEETS.yellow);
  goingTo = {};
  e.loader = async () => {
    covered = true;
    gsap.killTweensOf([cover, title]);
    const up = gsap.timeline().set(cover, { visibility: 'visible', yPercent: 112, rotate: 2.5 }).set(title, { opacity: 1 }, 0)
      .to(cover, { yPercent: 0, rotate: 0, duration: 0.55, ease: 'power4.inOut' }, 0)
      .fromTo(title, { y: 90, rotate: 3 }, { y: 0, rotate: 0, duration: 0.5, ease: 'back.out(1.6)' }, 0.25);
    await Promise.all([load(), up.then()]);
  };
});
document.addEventListener('astro:before-swap', () => { for (const f of cleanups) f(); cleanups = []; ctx?.revert(); ctx = null; });

function uncover() {
  if (!covered) return;
  covered = false;
  gsap.timeline({ delay: 0.12 }).to('#cover-title', { y: -70, opacity: 0, duration: 0.3, ease: 'power2.in' })
    .to('#cover', { yPercent: -112, rotate: -2, duration: 0.65, ease: 'power4.inOut' }, 0.08).set('#cover', { visibility: 'hidden' });
}

document.addEventListener('astro:page-load', async () => {
  document.documentElement.classList.add('js');
  document.documentElement.classList.toggle('still', calm());
  tools();
  const mine = ctx = gsap.context(() => { if (!calm()) { journey(); scenes(); topic(); } });
  if (calm() && $('.stage')) $('.journey').style.setProperty('--k', $('.stage').clientHeight / 1000);
  uncover();
  await document.fonts.ready;
  if (ctx !== mine) return; // already on another page
  hops(!calm());
  ScrollTrigger.refresh();
});
