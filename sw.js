// 手機版離線：App 本身（程式、畫面、教學、單字表）安裝時就整包存進手機，沒有網路也能打開；
// 查過的字典資料會順便存一份，「設定 → 離線使用」可以把常用字典一次下載。
const BUILD = 'a64a67e82c';
const APP = 'jp-app-' + BUILD;
const DATA = 'jp-data';
const APP_FILES = ["./", "app.js", "book.js", "bridge.js", "cloud.js", "deinflect.js", "dialogs.js", "dict.js", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "kana.js", "lessons.js", "listen.js", "manifest.json", "pop.js", "quiz.js", "ruby.js", "scenes.js", "settings.js", "speak.js", "srs.js", "store.js", "styles.css", "sw-reg.js", "ui.js", "web.css", "words.js", "wrong.js"];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then((c) => Promise.all(APP_FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('jp-app-') && k !== APP) await caches.delete(k);
    await clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isData = url.pathname.includes('/data/');
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(isData ? DATA : APP).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('./') : Response.error())),
  );
});
