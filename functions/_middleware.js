// Runs on Cloudflare before every page: known whole-site downloaders get a short "no" instead of the site.
// Browsers, search engines and link previews are untouched. Tools that pretend to be a browser can't be told apart.
export const COPIERS = /httrack|webcopier|webzip|offline explorer|teleport ?pro|sitesucker|webreaper|webstripper|website ?downloader|wget|scrapy|getright|grabber|sitesnagger|backstreet browser|pagenest|cyotek/i;

export async function onRequest({ request, next }) {
  if (COPIERS.test(request.headers.get('user-agent') ?? '')) {
    return new Response('Copying this website is not allowed. Read it at https://techinsketches.pages.dev\n', { status: 403, headers: { 'Content-Type': 'text/plain' } });
  }
  return next();
}
