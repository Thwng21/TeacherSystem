// Chỉ dùng cho thông báo đẩy. Không lưu đệm trang nào nên không làm hiện bản cũ của hệ thống.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || 'TeacherOS', {
      body: d.body || '',
      icon: '/brand/logo-256.png',
      badge: '/brand/logo-128.png',
      lang: 'vi',
      tag: d.tag || undefined,
      data: { link: d.link || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.link) || '/', self.location.origin);
  // Chỉ mở trang của chính hệ thống
  const target = url.origin === self.location.origin ? url.href : self.location.origin;
  e.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const tab of tabs) {
        // Đang làm bài thì không chuyển trang của thẻ đó đi nơi khác
        if (/\/student\/assignments\/./.test(new URL(tab.url).pathname) && tab.url !== target) continue;
        try {
          await tab.focus();
          if (tab.url !== target) await tab.navigate(target);
          return;
        } catch {
          /* thẻ này không điều khiển được: mở thẻ mới */
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
