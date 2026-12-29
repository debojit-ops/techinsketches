// node scripts/reference-index.mjs    lists the pages of the three reference sites, from the sitemaps they publish
// Run it by hand every few months. The result, engine/reference-pages.txt.gz, is only addresses: pages are read when a lesson needs them.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { getText } from '../engine/sources.mjs';

const locs = xml => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
const SITES = [
  { index: 'https://www.geeksforgeeks.org/sitemap_index_new.xml', maps: u => /\/post\//.test(u) },
  { index: 'https://www.w3schools.com/sitemap.xml', maps: u => /sitemaps\//.test(u) && !/(about|academy|adventure|codegame|colors|exercises|forum|howto|icons|league|pathfinder|quiztest|spaces|challenges|practice)\.xml/.test(u) },
  { index: 'https://www.freecodecamp.org/news/sitemap.xml', maps: u => /sitemap-posts/.test(u) },
];
const out = new Set();
for (const s of SITES) {
  const maps = locs(await getText(s.index)).filter(s.maps);
  let n = 0, failed = 0;
  for (const m of maps) {
    try { for (const u of locs(await getText(m))) { out.add(u); n++; } } catch (e) { failed++; console.log(`  skipped ${m}: ${e.message}`); }
    await new Promise(r => setTimeout(r, 300)); // gentle on their servers
  }
  console.log(`${new URL(s.index).host}: ${n} pages from ${maps.length} lists, ${failed} failed`);
}
writeFileSync(new URL('../engine/reference-pages.txt.gz', import.meta.url), gzipSync([...out].sort().join('\n')));
