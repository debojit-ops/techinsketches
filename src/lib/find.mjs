// Search: whole words and beginnings of words, then, only if nothing matches, words that are one or two typos away.
export const words = s => [...new Set(s.toLowerCase().replace(/[’'\u2010\u2011-]/g, '').replace(/[^a-z0-9=]+/g, ' ').trim().split(' ').filter(Boolean))];
const SMALL = new Set('a an and are as at be by can do does for from how i in is it me my of on or the to us use vs what when where why with you your'.split(' '));

const single = w => (w.length > 4 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w); // batteries and battery are one word

export function typos(a, b) {
  let two, one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
    }
    two = one; one = row;
  }
  return one[b.length];
}

/** items: [{ words: string[] }]. Returns { hits, close }: close means the spelling was guessed. */
export function find(query, items) {
  const all = words(query), big = all.filter(w => !SMALL.has(w)), ask = big.length ? big : all;
  const run = same => items.filter(x => ask.every(w => x.words.some(t => same(w, t))));
  const hits = run((w, t) => t === w || (w.length > 2 && t.startsWith(w)) || single(w) === single(t));
  if (hits.length || !ask.length) return { hits, close: false };
  const room = w => (w.length > 7 ? 2 : w.length > 4 ? 1 : 0);
  return { hits: run((w, t) => t === w || (t.length > 3 && room(w) > 0 && typos(single(w), single(t)) <= room(w))), close: true };
}
