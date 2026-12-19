// Everything you can touch on the Explore page. play() wires it up and returns a function that stops it.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

// Real AES-GCM from the browser: a changed message cannot be opened.
function lock(root) {
  const input = $('input', root), stranger = $('[data-stranger]', root), friend = $('[data-friend]', root), b = $('[data-meddle]', root);
  if (!globalThis.crypto?.subtle) { stranger.textContent = 'Your browser only locks messages on secure pages.'; b.hidden = true; return; }
  const key = crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  let meddle = false, turn = 0;
  const run = async () => {
    const mine = ++turn, k = await key, iv = crypto.getRandomValues(new Uint8Array(12));
    const sent = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(input.value)));
    if (meddle) sent[0] ^= 1;
    const got = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, sent).then(x => new TextDecoder().decode(x), () => null);
    if (mine !== turn) return;
    stranger.textContent = btoa(String.fromCharCode(...sent));
    friend.textContent = got === null ? 'Nothing. The message was changed, so it won’t open.' : got || '(an empty message)';
    friend.classList.toggle('bad', got === null);
  };
  input.addEventListener('input', run);
  b.addEventListener('click', () => { meddle = !meddle; b.setAttribute('aria-pressed', meddle); b.textContent = meddle ? 'Leave it alone' : 'Change it on the way'; run(); });
  run();
}

// The reader is the scheduler: read, read, write, write loses one addition.
function count(root) {
  const board = $('[data-board]', root), says = $$('[data-says]', root), moves = $$('[data-move]', root), verdict = $('[data-verdict]', root), locked = $('[data-locked]', root);
  let total, crew;
  const show = () => {
    board.textContent = total;
    crew.forEach((w, i) => {
      const blocked = locked.checked && w.step === 0 && crew[1 - i].step === 1;
      says[i].textContent = blocked ? 'Waiting for the lock' : ['Waiting', `Saw ${w.saw}, will write ${w.saw + 1}`, `Wrote ${w.saw + 1}`][w.step];
      moves[i].textContent = `Worker ${i + 1}: ${['read', 'write', 'done'][w.step]}`;
      moves[i].disabled = blocked || w.step === 2;
    });
    const done = crew.every(w => w.step === 2);
    verdict.textContent = !done ? (crew.every(w => w.step === 0) ? 'Move a worker to begin.' : 'Who moves next?')
      : total === 1 ? 'You did it! Both read 0, so both wrote 1. One addition is lost.'
        : locked.checked ? 'It’s 2, and with the lock it always will be.' : 'It’s 2, as it should be. Now try letting both read before anyone writes.';
  };
  const reset = () => { total = 0; crew = [{ step: 0, saw: 0 }, { step: 0, saw: 0 }]; show(); };
  moves.forEach((b, i) => b.addEventListener('click', () => { const w = crew[i]; if (w.step === 0) w.saw = total; else total = w.saw + 1; w.step++; show(); }));
  $('[data-again]', root).addEventListener('click', reset);
  locked.addEventListener('change', reset);
  reset();
}

// 79 channels of 1 MHz; a Wi-Fi network covers about 20 of them. Two lost pieces and a channel is avoided.
function hop(root, calm) {
  const cells = $$('.air i', root), noise = $('[data-noise]', root), pause = $('[data-pause]', root), through = $('[data-through]', root), lost = $('[data-lost]', root);
  let on = false, wanted = !calm, seen = false, timer, now, ok = 0, bad = 0, hits = [];
  const noisy = i => on && i >= 30 && i < 50;
  const jump = () => {
    cells[now]?.classList.remove('here', 'hit');
    const free = cells.map((_, i) => i).filter(i => i !== now && !((hits[i] ?? 0) > 1));
    now = free[Math.floor(Math.random() * free.length)];
    const miss = noisy(now);
    cells[now].classList.add(miss ? 'hit' : 'here');
    if (miss) { bad++; hits[now] = (hits[now] ?? 0) + 1; if (hits[now] > 1) cells[now].classList.add('avoid'); } else ok++;
    through.textContent = ok; lost.textContent = bad;
  };
  const go = () => { clearInterval(timer); if (wanted && seen) timer = setInterval(jump, 150); pause.textContent = wanted ? 'Pause' : 'Start'; };
  noise.addEventListener('click', () => {
    on = !on; hits = []; ok = bad = 0; through.textContent = lost.textContent = 0;
    cells.forEach((c, i) => { c.classList.toggle('noisy', noisy(i)); c.classList.remove('avoid'); });
    noise.setAttribute('aria-pressed', on); noise.textContent = on ? 'Switch off Wi‑Fi' : 'Switch on Wi‑Fi';
  });
  pause.addEventListener('click', () => { wanted = !wanted; go(); });
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); });
  eye.observe(root);
  return () => { clearInterval(timer); eye.disconnect(); };
}

function ask() {
  const all = $$('[data-ask]');
  let order = [], at = 0;
  const show = i => { at = i; all.forEach((d, n) => { d.hidden = n !== i; if (n !== i) $('details', d).open = false; }); };
  const next = () => { if (!order.length) order = all.map((_, i) => i).filter(i => i !== at).sort(() => Math.random() - 0.5); show(order.pop()); };
  $('[data-another]').addEventListener('click', next);
  next();
}

function book() {
  const page = $('.book-page'), head = $('h2', page), means = $('[data-means]', page), link = $('[data-from]', page), all = $$('[data-word]');
  for (const b of all) b.addEventListener('click', () => {
    for (const x of all) x.setAttribute('aria-pressed', x === b);
    head.textContent = b.textContent; means.textContent = b.dataset.word;
    link.hidden = false; link.href = b.dataset.url; link.textContent = `Read: ${b.dataset.lesson}`; link.dataset.title = b.dataset.lesson; link.dataset.themeTo = b.dataset.theme;
  });
}

function paths() {
  let read = [];
  try { read = JSON.parse(localStorage.getItem('read')) ?? []; } catch { /* private window */ }
  for (const p of $$('.path')) {
    const stops = $$('[data-stop]', p), done = stops.filter(s => read.includes(s.dataset.stop)), note = $('.path-done', p);
    for (const s of done) s.classList.add('is-read');
    note.hidden = !done.length;
    note.textContent = done.length === stops.length ? 'You finished this path!' : `${done.length} of ${stops.length} read`;
  }
}

export function play() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, toy = n => $(`[data-toy=${n}]`);
  lock(toy('lock')); count(toy('count')); ask(); book(); paths();
  return hop(toy('hop'), calm);
}
