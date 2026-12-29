// Throws away lessons that were just written but break the website, and notes the topic so it is not tried for ever.
// Fails when there is no new lesson, because then the problem is somewhere else.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const fresh = execFileSync('git', ['ls-files', '--others', '--exclude-standard', 'content/lessons'], { encoding: 'utf8' }).split('\n').filter(Boolean);
// A lesson that was written again goes back to the version that worked.
const changed = execFileSync('git', ['diff', '--name-only', '--', 'content/lessons'], { encoding: 'utf8' }).split('\n').filter(Boolean);
if (changed.length) { execFileSync('git', ['checkout', '--', ...changed]); console.log(`Put back the old version of: ${changed.join(', ')}`); }
if (!fresh.length && !changed.length) { console.error('The website does not build, and no new lesson is to blame.'); process.exit(1); }
const missed = JSON.parse(readFileSync('content/missed.json', 'utf8'));
for (const f of fresh) {
  const slug = path.basename(f, '.json');
  missed[slug] = { tries: (missed[slug]?.tries ?? 0) + 1, why: 'it broke the website' };
  rmSync(f);
  console.log(`Dropped ${slug}: it broke the website.`);
}
writeFileSync('content/missed.json', `${JSON.stringify(missed, null, 2)}\n`);
