// Shows the bell's daily alert. The alert itself carries no text, so this reads the newest lessons from the website.
// It leads with a question from one of today's lessons, and shows that lesson's drawing.
// It does nothing else: no caching, no offline pages.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil((async () => {
  let fresh = [];
  try { const all = await (await fetch('/latest.json', { cache: 'no-store' })).json(); fresh = all.filter(l => Date.now() - Date.parse(l.posted) < 24 * 3600_000); if (!fresh.length) fresh = all.slice(0, 1); } catch {}
  // A question that fits on a phone, or else the newest lesson
  const pick = fresh.find(l => l.hook?.endsWith('?') && l.hook.length <= 75) ?? fresh[0], more = fresh.length - 1;
  // badge: the small icon at the top. Android uses only its shape, so it must be see-through around the bulb.
  const look = { icon: '/icon.png', badge: '/badge.png', tag: 'new-lessons' };
  if (!pick) return self.registration.showNotification('Something new to learn today', { ...look, body: 'Tap to see the newest sketches.', data: { url: '/explore/' } });
  await self.registration.showNotification(pick.hook || pick.title, {
    ...look,
    body: `${pick.title}${pick.minutes ? `, explained in ${pick.minutes} min` : ''}.${more > 0 ? ` Plus ${more} more new today.` : ''}`,
    image: `/og/${pick.slug}.jpg`,
    actions: [{ action: 'read', title: 'Show me' }, ...(more > 0 ? [{ action: 'all', title: 'All new' }] : [])],
    data: { url: `/s/${pick.slug}/` },
  });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.action === 'all' ? '/explore/' : e.notification.data?.url ?? '/'));
});
