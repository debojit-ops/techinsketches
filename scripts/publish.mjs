// Puts dist/ on Cloudflare Pages and writes redirects/ for the old GitHub address. GitHub runs this after the build.
// Needs CLOUDFLARE_API_TOKEN (Cloudflare Pages: Edit) and SITE_URL.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PROJECT = 'techinsketches', OLD_BASE = '/techinsketches';

/** One page that sends any old address to the same page on the new site. */
export const redirectPage = site => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tech in Sketches has moved</title>
<link rel="canonical" href="${site}/"><script>location.replace(${JSON.stringify(site)} + (location.pathname.replace(/^${OLD_BASE.replace('/', '\\/')}/, '') || '/') + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0;url=${site}/"></noscript></head><body><p>We moved to <a href="${site}/">${site}</a></p></body></html>`;

/** A pasted key can carry line breaks or extra text. Lists the parts that could be the key. */
export const keyParts = pasted => [...new Set([pasted.replace(/\s+/g, ''), ...(pasted.match(/[\w-]{35,}/g) ?? [])])].filter(k => /^[\w-]{35,}$/.test(k));
let key;
async function api(path, body) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  });
  const r = await res.json().catch(() => ({}));
  return { status: res.status, result: r.result, why: (r.errors ?? []).map(e => `${e.code} ${e.message}`).join('; ') };
}
const stop = why => { console.error(why); process.exit(1); };

async function main() {
  let valid = false;
  for (key of keyParts(process.env.CLOUDFLARE_API_TOKEN ?? '')) if (valid = (await api('/user/tokens/verify')).result?.status === 'active') break;
  if (!valid) stop('Cloudflare does not accept the saved key. Save CLOUDFLARE_API_TOKEN again.');
  console.log(`::add-mask::${key}`); // keeps it out of the log
  const site = process.env.SITE_URL, accounts = await api('/accounts');
  if (accounts.result?.length !== 1) stop(`Expected one Cloudflare account, found ${accounts.result?.length ?? 0}. ${accounts.why}`);
  const base = `/accounts/${accounts.result[0].id}/pages/projects`;
  let project = await api(`${base}/${PROJECT}`);
  if (project.status === 404) project = await api(base, { name: PROJECT, production_branch: 'main' });
  if (!project.result) stop(`Cloudflare did not give a project: ${project.why}`);
  if (`https://${project.result.subdomain}` !== site) stop(`Cloudflare gave the address ${project.result.subdomain}, not ${site}. Nothing was published.`);
  const r = spawnSync('npx', ['--yes', 'wrangler@4.176.0', 'pages', 'deploy', 'dist', '--project-name', PROJECT, '--branch', 'main', '--commit-dirty=true'],
    { stdio: 'inherit', env: { ...process.env, CLOUDFLARE_API_TOKEN: key, CLOUDFLARE_ACCOUNT_ID: accounts.result[0].id } });
  if (r.status !== 0) stop('Publishing to Cloudflare failed.');
  mkdirSync('redirects', { recursive: true });
  for (const f of ['index.html', '404.html']) writeFileSync(`redirects/${f}`, redirectPage(site)); // GitHub shows 404.html for every other old page
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
