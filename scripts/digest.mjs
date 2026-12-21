// The weekly email: the lessons that came out in the last 7 days, drawn in the website's colours.
// node scripts/digest.mjs --out mail.html   writes it to look at
// node scripts/digest.mjs --send            sends it through Buttondown (BUTTONDOWN_API_KEY), if there is anything new
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { SERIES } from '../src/lib/topics.mjs';

const COLOURS = { yellow: '#ffd445', blue: '#86c0ff', green: '#76dba4', purple: '#bda3ff', orange: '#ffb066', red: '#ff98aa', teal: '#7fd8d8' };
const INK = '#23283a', PAPER = '#fffefa', FONT = "'Shantell Sans', 'Trebuchet MS', Arial, sans-serif", DAYS = 7, MOST = 8;
const plain = s => (s ?? '').replace(/==|\*\*/g, '');
const esc = s => plain(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function pickLessons(lessons, roadmaps, now = Date.now()) {
  const fresh = lessons.filter(l => now - Date.parse(l.posted) < DAYS * 86_400_000).sort((a, b) => b.posted.localeCompare(a.posted));
  const myth = fresh.map(l => ({ l, s: l.sections.find(s => s.layout === 'dos' && /fact/i.test(s.good_title ?? '') && /myth/i.test(s.bad_title ?? '')) })).find(x => x.s);
  const maps = roadmaps.map(r => ({ r, n: fresh.filter(l => l.roadmap === r.slug).length })).filter(x => x.n);
  return { fresh, show: fresh.slice(0, MOST), myth: myth && { lesson: myth.l, myth: myth.s.bad[0], fact: myth.s.good[0] }, maps };
}

export function digestHtml({ fresh, show, myth, maps }, site) {
  const card = l => {
    const colour = COLOURS[SERIES[l.series]?.theme] ?? COLOURS.yellow, url = `${site}/s/${l.slug}/`;
    return `<tr><td style="padding:0 0 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${PAPER};border:2.5px solid ${INK};border-radius:14px;box-shadow:5px 6px 0 ${INK}">
<tr><td style="background:${colour};border-bottom:2.5px solid ${INK};border-radius:11px 11px 0 0;padding:8px 18px;font:700 13px ${FONT};color:${INK}">${esc(SERIES[l.series]?.name ?? '')}</td></tr>
<tr><td style="padding:16px 18px 18px;font:16px/1.5 ${FONT};color:${INK}"><a href="${url}" style="font:800 20px/1.25 ${FONT};color:${INK};text-decoration:none">${esc(l.title)}</a>
<p style="margin:8px 0 14px">${esc(l.hook.title)} ${esc(l.hook.text ?? '')}</p>
<a href="${url}" style="display:inline-block;background:${INK};color:${PAPER};font:700 15px ${FONT};padding:9px 18px;border-radius:20px;text-decoration:none">Read the lesson &rarr;</a></td></tr></table></td></tr>`;
  };
  const mythBox = myth ? `<tr><td style="padding:0 0 26px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#ffebef;border:2.5px dashed ${INK};border-radius:14px">
<tr><td style="padding:18px 20px;font:16px/1.5 ${FONT};color:${INK}"><p style="margin:0 0 6px;font:800 18px ${FONT}">Myth of the week</p>
<p style="margin:0"><s>${esc(myth.myth)}</s></p><p style="margin:6px 0 10px"><b>Fact:</b> ${esc(myth.fact)}</p>
<a href="${site}/s/${myth.lesson.slug}/" style="color:${INK};font-weight:700">Why? See &ldquo;${esc(myth.lesson.title)}&rdquo;</a></td></tr></table></td></tr>` : '';
  const mapLine = maps.length ? `<tr><td style="padding:0 0 22px;font:16px/1.5 ${FONT};color:${INK}"><b>Roadmaps:</b> ${maps.map(({ r, n }) => `<a href="${site}/roadmaps/${r.slug}/" style="color:${INK}">${esc(r.name)}</a> got ${n} new ${n === 1 ? 'lesson' : 'lessons'}`).join(' · ')}.</td></tr>` : '';
  const more = fresh.length > show.length ? `<tr><td style="padding:0 0 18px;font:16px ${FONT}"><a href="${site}/explore/" style="color:${INK};font-weight:700">See all ${fresh.length} new lessons &rarr;</a></td></tr>` : '';
  return `<!-- buttondown-editor-mode: fancy -->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${COLOURS.yellow}"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px">
<tr><td style="padding:0 0 6px;font:800 15px ${FONT};color:${INK}">&#x1F4A1; Tech in Sketches</td></tr>
<tr><td style="padding:0 0 22px;font:800 32px/1.1 ${FONT};color:${INK}">This week, in sketches</td></tr>
${mythBox}${mapLine}${show.map(card).join('\n')}${more}
<tr><td style="padding:10px 0 0;font:14px/1.5 ${FONT};color:${INK}">Learning with a friend is easier. Forward this to one.<br>&copy; Tech in Sketches &middot; <a href="${site}" style="color:${INK}">techinsketches.pages.dev</a> &middot; <a href="https://www.instagram.com/techinsketches/" style="color:${INK}">Instagram</a></td></tr>
</table></td></tr></table>`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { out: { type: 'string' }, send: { type: 'boolean' } } });
  const read = f => JSON.parse(readFileSync(f, 'utf8')), dir = d => readdirSync(d).filter(f => f.endsWith('.json'));
  const lessons = dir('content/lessons').map(f => ({ slug: f.replace('.json', ''), ...read(`content/lessons/${f}`) }));
  const picked = pickLessons(lessons, dir('content/roadmaps').map(f => read(`content/roadmaps/${f}`)));
  const site = (process.env.SITE_URL || 'https://techinsketches.pages.dev').replace(/\/$/, '');
  if (!picked.fresh.length) { console.log('No new lessons this week, so no email.'); process.exit(); }
  const body = digestHtml(picked, site), subject = picked.myth ? `Myth: "${plain(picked.myth.myth).slice(0, 60)}" (and ${picked.fresh.length} new lessons)` : `${picked.fresh.length} new lessons this week, in sketches`;
  if (values.out) { writeFileSync(values.out, `<!doctype html><meta charset="utf-8"><title>${subject}</title><body style="margin:0">${body}</body>`); console.log(`Wrote ${values.out}: ${subject}`); }
  if (values.send) {
    const key = process.env.BUTTONDOWN_API_KEY?.trim();
    if (!key) { console.log('No BUTTONDOWN_API_KEY, so nothing was sent.'); process.exit(); }
    const res = await fetch('https://api.buttondown.com/v1/emails', {
      method: 'POST', headers: { Authorization: `Token ${key}`, 'Content-Type': 'application/json', 'X-Buttondown-Live-Dangerously': 'true' },
      body: JSON.stringify({ subject, body, status: 'about_to_send' }),
    });
    if (!res.ok) { console.error(`Buttondown said ${res.status}: ${(await res.text()).slice(0, 300)}`); process.exit(1); }
    console.log(`Sent: ${subject}`);
  }
}
