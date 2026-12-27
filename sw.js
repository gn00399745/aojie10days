// 相約奧捷 — 簡易 Service Worker
// 目的：讓瀏覽器判定這是一個「可安裝」的網頁應用（PWA），並提供基本離線快取
const CACHE_NAME = 'acx-cache-v24';
const APP_SHELL = [
  './index.html',
  './manifest.json',
  './pwa.js',
  './journal.js',
  './journal.css',
  './book.js',
  './stops-info.js',
  './checklist.js',
  './souvenirs.js',
  './tools.js',
  './toilets.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// 照片書封面的城市插畫（小圖）：先存起來，做書時不必臨時下載；少一張也不影響其他檔案
const BOOK_ART = ['home', 'praha', 'karlovy', 'plzen', 'krumlov', 'alps', 'salzburg', 'hallstatt', 'wien', 'back'].map((k) => './images/book/s/' + k + '.webp');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all([
      cache.addAll(APP_SHELL).catch(()=>{}),
      ...BOOK_ART.map((u) => cache.add(u).catch(()=>{}))
    ]))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    )
  );
  self.clients.claim();
});

// 快取優先策略：先讀快取，沒有再向網路要，拿到後順便更新快取（適合圖片、音樂等靜態素材）
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // 不快取跨網域資源
  if (url.pathname.includes('/audio/')) return; // 發音檔交給瀏覽器處理（iPhone 播放音訊需要分段讀取）

  // 網頁本身（HTML）與 pwa.js 走「網路優先」：有網路就拿最新版，離線才用快取
  const isPage = event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/pwa.js') || url.pathname.endsWith('/journal.js') || url.pathname.endsWith('/journal.css') || url.pathname.endsWith('/book.js') || url.pathname.endsWith('/stops-info.js') || url.pathname.endsWith('/checklist.js') || url.pathname.endsWith('/souvenirs.js') || url.pathname.endsWith('/tools.js');
  if (isPage) {
    event.respondWith(
      fetch(event.request).then((networkResp) => {
        if (networkResp && networkResp.status === 200) {
          const clone = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResp;
      }).catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  // 圖片、音樂等素材走「快取優先」
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request).then((networkResp) => {
        if (networkResp && networkResp.status === 200) {
          const clone = networkResp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResp;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
