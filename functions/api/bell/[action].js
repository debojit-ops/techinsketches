// /api/bell/subscribe and /api/bell/unsubscribe: passed on to the bell worker (bell/worker.mjs).
// Its address is the BELL_WORKER secret of this Pages project, so it never appears in this public code.
export async function onRequestPost({ request, params, env }) {
  if (!['subscribe', 'unsubscribe'].includes(params.action) || !env.BELL_WORKER) return new Response('Not found', { status: 404 });
  return fetch(`${env.BELL_WORKER.trim().replace(/\/$/, '')}/${params.action}`, {
    method: 'POST', body: await request.text(),
    headers: { 'Content-Type': 'application/json', Origin: new URL(request.url).origin },
  });
}
