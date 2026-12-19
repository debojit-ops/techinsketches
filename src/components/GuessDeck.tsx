import { useState } from 'react';
import Stack from './Stack';

export interface Guess { slug: string; url: string; title: string; theme: string; q: string; options: string[]; answer: number; why: string; art: string }

/** A swipeable pile of "guess first" cards (React Bits Stack). */
export default function GuessDeck({ cards }: { cards: Guess[] }) {
  const [top, setTop] = useState(0);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const right = cards.filter(c => picked[c.slug] === c.answer).length, done = Object.keys(picked).length;
  return (
    <div className="deck">
      <div className="deck-pile">
        <Stack
          layout="fan" visible={4} spread={0.55} depth={0.25} radius={10} tilt={18} onChange={setTop}
          cards={cards.map((c, i) => {
            const mine = picked[c.slug], answered = mine !== undefined, live = i === top;
            return (
              <article className="gcard" data-theme={c.theme} inert={!live}>
                <div className="gcard-art" dangerouslySetInnerHTML={{ __html: c.art }} />
                <h3>{c.q}</h3>
                <div className="opts">
                  {c.options.map((o, k) => (
                    <button key={o} type="button" disabled={answered} className={`opt ${answered ? (k === c.answer ? 'yes' : k === mine ? 'no' : 'rest') : ''}`}
                      onClick={() => setPicked(p => ({ ...p, [c.slug]: k }))}>{o}</button>
                  ))}
                </div>
                <div className="gcard-why" aria-live="polite">
                  {answered && <p><strong>{mine === c.answer ? 'Yes!' : 'Not quite.'}</strong> {c.why} <a href={c.url} data-theme-to={c.theme} data-title={c.title}>See the sketch</a></p>}
                </div>
              </article>
            );
          })}
        />
      </div>
      <p className="deck-note" aria-live="polite">{done ? `${right} right out of ${done}. Swipe the card for the next one.` : 'Tap an answer, then swipe the card away.'}</p>
    </div>
  );
}
