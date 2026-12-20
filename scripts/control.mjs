// What the owner asks for in Sketch Studio. The Studio starts the workflow with a message: { id, commands: [{ do, ... }] }.
// content/control.json: paused, perDay (null = the usual pace), done (message ids carried out), log (what happened)
// content/hidden/ holds lessons that were taken down. They can be brought back.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isRepeat } from '../engine/topics.mjs';
import { SERIES } from './plan.mjs';

const read = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or), save = (f, v) => writeFileSync(f, `${JSON.stringify(v, null, 2)}\n`);
const EXAMPLES = ['vpn', 'python-is-vs-equals']; // the writer learns from these two, so they stay
export const MAX_PER_DAY = 12;
const must = (ok, why) => { if (!ok) throw new Error(why); };

export function openControl(root) {
  const at = (...p) => path.join(root, 'content', ...p), file = at('control.json'), state = { paused: false, perDay: null, done: [], log: [], ...read(file, {}) };
  const note = (text, ok = true) => { state.log = [{ at: new Date().toISOString(), text, ok }, ...state.log].slice(0, 30); };
  const lessonAt = (dir, slug) => { must(/^[a-z0-9][a-z0-9-]*$/.test(slug ?? ''), 'That lesson name is not valid.'); return at(dir, `${slug}.json`); };
  const topics = () => read(at('topics.json'), []), find = title => topics().findIndex(t => t.title === title);

  // Returns { changed: lessons that went up or down, fix: [{ slug, say }] for the AI }
  function carryOut(message) {
    const { id, commands } = JSON.parse(message), result = { changed: 0, fix: [] };
    if (state.done.includes(id)) return result;
    for (const c of commands) {
      try {
        if (c.do === 'pause') { state.paused = true; note('Paused new lessons'); }
        else if (c.do === 'resume') { state.paused = false; note('New lessons are on again'); }
        else if (c.do === 'pace') { must(c.perDay === null || (Number.isInteger(c.perDay) && c.perDay >= 1 && c.perDay <= MAX_PER_DAY), `Choose 1 to ${MAX_PER_DAY} lessons a day.`); state.perDay = c.perDay; note(c.perDay ? `Set to ${c.perDay} lessons a day` : 'Back to the usual pace'); }
        else if (c.do === 'topic-add') {
          const title = String(c.title ?? '').replace(/\s+/g, ' ').trim(), list = topics(); must(title.length >= 8 && title.length <= 70 && !/https?:|[<>]/.test(title), 'A topic needs 8 to 70 characters.'); must(SERIES.includes(c.series), 'Choose a section.');
          must(!list.some(t => t.title.toLowerCase() === title.toLowerCase()) && !isRepeat(title, index().map(l => l.topic)), `"${title}" is already on the list or on the website.`);
          save(at('topics.json'), [{ series: c.series, title, wiki: [], first: true }, ...list]); note(`Added a topic: ${title}`);
        }
        else if (c.do === 'topic-first') { const i = find(c.title), list = topics(); must(i >= 0, 'That topic is not on the list any more.'); const [t] = list.splice(i, 1); save(at('topics.json'), [{ ...t, first: true }, ...list]); note(`Next in line: ${t.title}`); }
        else if (c.do === 'topic-remove') { const i = find(c.title), list = topics(); must(i >= 0, 'That topic is not on the list any more.'); list.splice(i, 1); save(at('topics.json'), list); note(`Removed a topic: ${c.title}`); }
        else if (c.do === 'hide') { const from = lessonAt('lessons', c.slug); must(existsSync(from), 'That lesson is not on the website.'); must(!EXAMPLES.includes(c.slug), 'This lesson is the example the AI learns from, so it can\'t be taken down.'); mkdirSync(at('hidden'), { recursive: true }); renameSync(from, lessonAt('hidden', c.slug)); result.changed++; note(`Took down: ${c.slug}`); }
        else if (c.do === 'show') { const from = lessonAt('hidden', c.slug); must(existsSync(from), 'That lesson was not taken down.'); renameSync(from, lessonAt('lessons', c.slug)); result.changed++; note(`Brought back: ${c.slug}`); }
        else if (c.do === 'fix') { const say = String(c.say ?? '').trim(); must(existsSync(lessonAt('lessons', c.slug)), 'That lesson is not on the website.'); must(say.length >= 3 && say.length <= 600, 'Say what to change in 3 to 600 characters.'); result.fix.push({ slug: c.slug, say }); }
        else throw new Error('The Studio asked for something this version does not know.');
      } catch (e) { note(e.message, false); }
    }
    state.done = [id, ...state.done].slice(0, 40);
    return result;
  }
  const index = () => ['lessons', 'hidden'].flatMap(dir => (existsSync(at(dir)) ? readdirSync(at(dir)) : []).filter(f => f.endsWith('.json')).map(f => { const l = read(at(dir, f)); return { slug: f.slice(0, -5), title: l.title, topic: l.topic, series: l.series, posted: l.posted, ...(l.written && l.written !== l.posted && { written: l.written }), ...(dir === 'hidden' && { hidden: true }) }; })).sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? ''));
  return { state, note, carryOut, index, hiddenTopics: () => index().filter(l => l.hidden), save: () => { save(file, state); save(at('index.json'), index()); } };
}
