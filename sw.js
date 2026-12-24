// 手機版離線：App 本身（程式、畫面、教學、單字表）安裝時就整包存進手機，沒有網路也能打開；
// 打開 App 會在背景把所有資料（字典、例句語音、聽力逐字稿、Podcast 最新幾集音檔）存進手機（web_offline.js），
// 沒網路時從這裡拿；音檔支援拖動進度條。
const BUILD = 'fe10a950f2';
const APP = 'jp-app-' + BUILD;
const DATA = 'jp-data';
const APP_FILES = ["./", ".pytest_cache/CACHEDIR.TAG", ".pytest_cache/v/cache/nodeids", "about.js", "app.js", "book.js", "bridge.js", "cloud.js", "deinflect.js", "dialogs.js", "dict.js", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "kana.js", "lessons.js", "listen.js", "manifest.json", "nowplaying.js", "pop.js", "quiz.js", "ruby.js", "scenes.js", "settings.js", "speak.js", "srs.js", "store.js", "styles.css", "sw-reg.js", "titletabs.js", "ui.js", "videos.js", "web.css", "web_offline.js", "words.js", "wrong.js"];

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
const AUDIO = 'jp-audio';
const isMedia = (url, req) => req.headers.has('range') || /\.(mp3|m4a|wav|aac|ogg|mp4)$/i.test(url.pathname) || req.destination === 'audio' || req.destination === 'video';

// 從手機裡的整個檔案切出播放器要的那一段（拖動進度條時會要一段一段的，iPhone 一定要這樣才能播）
async function fromBlob(res, range) {
  const blob = await res.blob();
  const type = res.headers.get('Content-Type') || 'audio/mpeg';
  const size = blob.size;
  const m = /bytes=(\d*)-(\d*)/.exec(range || '');
  if (!m) return new Response(blob, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
  const s = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const e = m[1] !== '' && m[2] !== '' ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (s >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(blob.slice(s, e + 1), { status: 206, headers: { 'Content-Type': type, 'Content-Length': String(e - s + 1), 'Content-Range': `bytes ${s}-${e}/${size}`, 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isMedia(url, req)) {
    // 音檔（例句 AI 語音、Podcast）：存在手機裡就從手機播，沒有就照常從網路讀
    e.respondWith((async () => {
      const same = url.origin === location.origin;
      const hit = (await caches.open(AUDIO).then((c) => c.match(req.url))) || (same && (await caches.open(DATA).then((c) => c.match(req.url, { ignoreSearch: true }))));
      if (hit) return fromBlob(hit, req.headers.get('range'));
      return fetch(req);
    })());
    return;
  }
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
