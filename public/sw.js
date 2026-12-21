// Shows the bell's daily alert. The alert itself carries no text, so this reads the newest lessons from the website.
// It does nothing else: no caching, no offline pages.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil((async () => {
  let fresh = [];
  try { const all = await (await fetch('/latest.json', { cache: 'no-store' })).json(); fresh = all.filter(l => Date.now() - Date.parse(l.posted) < 30 * 3600_000); if (!fresh.length) fresh = all.slice(0, 1); } catch {}
  const [first] = fresh;
  await self.registration.showNotification(fresh.length > 1 ? `${fresh.length} new lessons today` : 'New lesson on Tech in Sketches', {
    body: first ? (fresh.length > 1 ? `${first.title}, ${fresh[1].title}${fresh.length > 2 ? ' and more' : ''}` : first.title) : 'Something new to learn today.',
    icon: '/icon.png', badge: '/icon.png', tag: 'new-lessons',
    data: { url: first && fresh.length === 1 ? `/s/${first.slug}/` : '/explore/' },
  });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data?.url ?? '/'));
});
