// 修過的錯誤，確認不會再出現（跟 _all.mjs 分開，可以同時跑，約 20 秒）
// 用法：node desktop/tests/regress.mjs [網址]
import { chromium, devices } from './pw.mjs';

const SITE = process.argv[2] || 'http://localhost:8765/';
let fail = 0;
const ok = (cond, msg) => {
  if (!cond) fail++;
  console.log(cond ? '  ✓' : '  ✗', msg);
};
// 90 秒的無聲音檔（測試時不連節目網站）
const wav = (() => {
  const n = 8000 * 90;
  const b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  return b;
})();
// 播放器跳到中間時會一段一段要
const part = (range) => {
  const s = Number(/bytes=(\d+)-/.exec(range || '')?.[1] || 0);
  return { status: 206, body: wav.subarray(s), headers: { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${s}-${wav.length - 1}/${wav.length}` } };
};
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const idx = await (await fetch(SITE + 'data/podcast/index.json')).json();
const usable = (s) => s.eps.filter((e) => e.tr === 1 && e.audio);
const show = idx.shows.find((s) => usable(s).length > 1);
const [e1, e2] = usable(show);

/** 開一個全新的手機畫面；init：先寫好的紀錄；routes：要攔下來的網址 */
async function open(init, hash, routes = async () => {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  await p.addInitScript((o) => {
    if (sessionStorage.getItem('t-init')) return;
    sessionStorage.setItem('t-init', '1');
    for (const [k, v] of Object.entries({ offline: { auto: false }, ...o })) localStorage.setItem('jp-' + k, typeof v === 'string' ? v : JSON.stringify(v));
  }, init);
  const host = new URL(SITE).host;
  await p.route((u) => u.host !== host, (r) => ([e1.audio, e2.audio].includes(r.request().url()) ? r.fulfill(part(r.request().headers().range)) : r.abort()));
  await routes(p);
  await p.goto(`${SITE}#${hash}`);
  return p;
}
const go = async (p, h, ms = 400) => {
  await p.evaluate((x) => (location.hash = x), h);
  await p.waitForTimeout(ms);
};
const slow = (ms) => async (r) => {
  await new Promise((f) => setTimeout(f, ms));
  await r.continue().catch(() => {});
};

const T = [
  async function listen() {
    const key = `${show.id}/${e1.id}`;
    const p = await open({ listen: { [key]: { t: 40, at: 1, done: false } } }, `show/${show.id}`, (x) => x.route(`**/podcast/${key}.json`, slow(1500)));
    const b = `.pod-play[data-ep="${e1.id}"]`;
    await p.waitForSelector('.pod-ep');
    await p.click(b);
    await p.waitForTimeout(900);
    const t0 = await p.evaluate((k) => JSON.parse(localStorage.getItem('jp-listen'))[k].t, key);
    await p.waitForSelector('.tr-line');
    await p.waitForTimeout(700);
    const cur = await p.textContent('#pod-time');
    ok(t0 === 40 && /^0:4\d$/.test(cur), `聽力：開始播時不會把「上次聽到」蓋掉，從 0:40 接著聽（紀錄 ${t0}、播放器 ${cur}）`);
    await p.click('[data-trbig]');
    await p.goBack();
    await p.waitForSelector('.pod-ep');
    const label = await p.getAttribute(b, 'aria-label');
    await p.click(b);
    await p.waitForTimeout(300);
    ok(label === '暫停' && (await p.getAttribute(b, 'aria-label')) === '播放' && (await p.$(`${b} .cov`)), '聽力：在清單按暫停，封面還在');
    await p.click(`a.pod-info[href$="${e2.id}"]`);
    await p.waitForSelector('.tr-line');
    ok(!(await p.$('.tr-box.big')), '聽力：全螢幕時按返回，下一集不會一打開就是全螢幕');
    return p;
  },
  async function fastNav() {
    const p = await open({}, 'settings', (x) => x.route('**/data/updates/*.json', slow(1200)));
    await p.waitForSelector('#s-theme');
    await go(p, 'home', 60);
    await go(p, 'settings', 2000);
    ok((await p.$('#s-theme')) && !(await p.$('.hero')), '換頁很快時，前一頁不會蓋掉現在這一頁');
    await go(p, 'drill/hb');
    await p.click('.opt');
    await go(p, 'words', 1800);
    ok((await p.$('.ws-today')) && !(await p.$('.kana-big')), '五十音練習答完馬上離開，不會蓋掉別的頁面');
    await go(p, 'drill/hb');
    await p.click('.opt');
    await go(p, 'drill', 1800);
    ok((await p.$$('.tile')).length === 6, '五十音練習答完馬上回選單，不會又跳回題目');
    return p;
  },
  async function quiz() {
    const p = await open({ settings: { quizMode: 'spell' }, srs: { '食べる|たべる': { st: 5, due: '2020-01-01', n: 5, w: 0 } } }, 'quiz');
    await p.waitForSelector('#spell-in');
    await p.fill('#spell-in', 'tabe');
    const enter = (o) => p.evaluate((x) => document.getElementById('spell-in').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, ...x })), o);
    await enter({ isComposing: true });
    await enter({ keyCode: 229 });
    await p.waitForTimeout(200);
    const early = await p.$('.fb');
    ok(!early, '拼假名：輸入法選字時按 Enter 不會直接送出');
    if (early) return p;
    await p.fill('#spell-in', 'taberu');
    await enter({});
    await p.waitForTimeout(300);
    ok(await p.$('.fb.ok'), '拼假名：打完按 Enter 送出');
    return p;
  },
  async function backup() {
    const p = await open({ cloud: { repo: 'a/b', token: 'secret', last: 9e12 }, 'offline-have': ['x'], srs: { a: { st: 1 } } }, 'about');
    await p.waitForSelector('.src-list');
    const r = await p.evaluate(async () => {
      const d = await window.api.backupData();
      let err = '';
      await window.api.importBackupData({ app: 'japanese-practice' }).catch((e) => (err = e.message));
      return { keys: Object.keys(d.ls), err, srs: localStorage.getItem('jp-srs') };
    });
    ok(!r.keys.includes('jp-cloud') && !r.keys.includes('jp-offline-have') && r.keys.includes('jp-srs'), '備份檔沒有權杖，也沒有這支手機的離線下載紀錄');
    ok(r.err && r.srs, '內容不完整的備份檔：不還原，原本的紀錄還在');
    return p;
  },
  async function homeAndOffline() {
    let block = true;
    const p = await open({ 'upd-seen': '2020-01-01T00:00Z' }, 'lessons', (x) => x.route('**/data/lessons.json', (r) => (block ? r.abort() : r.continue())));
    await p.waitForTimeout(800);
    block = false;
    await go(p, 'home', 800);
    const first = await p.$('.upd-new');
    await go(p, 'lessons', 600);
    ok((await p.$$('.chcard')).length > 3, '沒網路時讀不到的資料，連上網後會再讀一次');
    await go(p, 'home', 600);
    ok(first && (await p.$('.upd-new')), '最近更新：離開再回首頁，「新」標記還在');
    return p;
  },
  async function videos() {
    const p = await open({}, 'videos', (x) => x.route('**/data/videos-yt.json', slow(400)));
    await p.waitForTimeout(150);
    await p.evaluate(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
    await p.waitForTimeout(1200);
    ok((await p.$$('.yt-card')).length === 1 && (await p.$$('.vid-chans')).length === 1, '影片：同時重畫兩次，內容不會出現兩份');
    return p;
  },
  async function speed() {
    const hits = [];
    const p = await open({ settings: { rate: 0.7 } }, 'settings', async (x) => {
      await x.route('**/data/{gojuon,say}/*.mp3', (r) => (hits.push(r.request().url()), r.fulfill(part(r.request().headers().range))));
      await x.addInitScript(() => {
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          window.lastAudio = this;
          return play.call(this);
        };
      });
    });
    await p.waitForSelector('#s-speed');
    ok((await p.inputValue('#s-speed')) === '0.75', '語速：舊版選「慢」的換成 0.75 倍');
    await p.click('[data-sp="-0.05"]');
    await p.waitForTimeout(200);
    ok((await p.textContent('#s-speed-t')).startsWith('0.7 倍') && (await p.evaluate(() => JSON.parse(localStorage.getItem('jp-settings')).speed)) === 0.7, '語速：按「－」慢一點，有存起來');
    await p.selectOption('#s-listen', '1.25');
    await p.waitForTimeout(200);
    ok((await p.evaluate(() => JSON.parse(localStorage.getItem('jp-settings')).listenRate)) === 1.25, '語速：聽力節目的速度也能在設定改');
    await go(p, 'kana', 800);
    await p.click('[data-say="は"]');
    await p.waitForTimeout(500);
    ok(/\/data\/gojuon\//.test(hits[0]) && (await p.evaluate(() => window.lastAudio.playbackRate)) === 0.7, `五十音：播真人錄音、照設定的語速（${hits[0]?.split('/').slice(-2)[0]}）`);
    await p.reload();
    await go(p, 'settings', 600);
    ok((await p.inputValue('#s-speed')) === '0.7', '語速：重新打開還在');
    await p.click('#s-speed-1');
    ok((await p.textContent('#s-speed-t')) === '1 倍（正常）', '語速：可以恢復正常');
    return p;
  },
  async function folds() {
    const p = await open({}, 'lessons');
    const shown = () => p.$$eval('#dg-shelf li', (l) => l.filter((li) => li.offsetHeight).length);
    await p.waitForSelector('#dg-shelf li');
    const few = await shown();
    await p.click('[data-fold="dg-shelf"]');
    const all = await shown();
    const last = p.locator('#dg-shelf li a').nth(20);
    await last.scrollIntoViewIfNeeded();
    const y = await p.$eval('#view', (v) => v.scrollTop);
    await last.click();
    await p.waitForFunction(() => location.hash.startsWith('#dialog/'));
    await p.waitForTimeout(400);
    await p.goBack();
    await p.waitForTimeout(600);
    const y2 = await p.$eval('#view', (v) => v.scrollTop);
    ok(few === 3 && all > 30 && (await shown()) === all && Math.abs(y2 - y) < 5, `「看全部情境」：點進去再返回，還是展開、停在原本的位置（${few}→${all}，${y}→${y2}）`);
    await go(p, 'home');
    await go(p, 'lessons');
    ok((await shown()) === all, '「看全部情境」：換到別的分頁再回來也還是展開');
    await p.click('[data-fold="dg-shelf"]');
    ok((await shown()) === 3 && (await p.textContent('[data-fold="dg-shelf"]')).includes('看全部'), '「看全部情境」：按收起才收起來');
    return p;
  },
  async function dictTap() {
    const p = await open({}, 'dict');
    for (const q of ['駐車場', '食べる']) {
      await go(p, 'dict');
      await p.fill('#dict-q', q);
      await p.waitForTimeout(900);
      ok(!(await p.$('.result summary')), `字典搜尋結果：卡片裡沒有會擋住的收合鈕（${q}）`);
      await p.click('.result >> nth=0');
      await p.waitForSelector('.word-page [data-book]');
    }
    return p;
  },
  async function oldVoice() {
    // 手機裡存著以前的語音（exsay、kana、被真人錄音取代的 say）：下載跑完要自動清掉，還在用的不能刪
    const p = await open({}, 'home', async (x) => {
      await x.route('**/data/say/index.json', (r) => r.fulfill({ json: ['aaa1', 'aaa2'] }));
      await x.route('**/data/gojuon/index.json', (r) => r.fulfill({ json: ['bbb1'] }));
      await x.route('**/data/podcast/index.json', (r) => r.fulfill({ json: { shows: [] } }));
      await x.route('**/data/podcast/covers.json', (r) => r.fulfill({ json: {} }));
      await x.route(/\/data\/(dict|dictx|ex)\/[0-9a-f]{2}\.json$|\/data\/.*\.mp3$/, (r) => r.fulfill({ json: {} }));
    });
    const left = await p.evaluate(async () => {
      const c = await caches.open('jp-data');
      const U = (f) => new URL('data/' + f, location.href.split('#')[0]).href;
      const old = ['exsay/aaa1.mp3', 'exsay/ccc.mp3', 'exsay/index.json', 'kana/bbb1.mp3', 'say/bbb1.mp3', 'say/aaa1.mp3'].map(U);
      for (const u of old) await c.put(u, new Response('x'));
      localStorage.setItem('jp-offline-have', JSON.stringify(old));
      localStorage.setItem('jp-offline', JSON.stringify({ auto: true, eps: 0 }));
      window.dispatchEvent(new Event('online')); // 觸發背景下載
      await new Promise((f) => setTimeout(f, 200));
      for (let i = 0; i < 100 && window.JP_OFFLINE.running; i++) await new Promise((f) => setTimeout(f, 200));
      return (await c.keys()).map((r) => r.url.split('/data/')[1]).filter((u) => /^(exsay|kana|say|gojuon)\//.test(u)).sort();
    });
    ok(left.join() === 'gojuon/bbb1.mp3,gojuon/index.json,say/aaa1.mp3,say/aaa2.mp3,say/index.json', `手機裡的舊語音會自動清掉，新的都在（${left.join('、')}）`);
    return p;
  },
  async function noZoom() {
    const p = await open({}, 'home');
    const small = [];
    for (const h of ['home', 'words', 'dict', 'listen', 'lessons', 'kana', 'videos', 'settings', `ep/${show.id}/${e1.id}`]) {
      await go(p, h, 700);
      // 輸入框的字小於 16px，iPhone 點下去會自動放大畫面
      small.push(...(await p.$$eval('input:not([type=checkbox]):not([type=range]):not([type=file]):not([hidden]), select, textarea', (els, h2) => els.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => `${h2} ${e.id || e.className}`), h)));
    }
    ok(!small.length, `輸入框和選單點下去畫面不會自動放大 ${small.join('、')}`);
    const c = await p.context().newCDPSession(p);
    const touch = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch('touchStart', [[150, 300], [220, 300]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[150 - i * 12, 300], [220 + i * 12, 300]]);
    await touch('touchEnd', []);
    const v1 = await p.evaluate(() => visualViewport.scale);
    for (let i = 0; i < 2; i++) await p.touchscreen.tap(190, 330), await p.waitForTimeout(80);
    await p.waitForTimeout(500);
    const v2 = await p.evaluate(() => visualViewport.scale);
    ok(v1 === 1 && v2 === 1, `兩指放大、雙擊都不會放大（${v1}、${v2}）`);
    ok(await p.evaluate(() => !document.dispatchEvent(new Event('gesturestart', { cancelable: true }))), 'iPhone 的兩指手勢有擋住');
    await go(p, 'settings', 500);
    const y = await p.evaluate(() => Math.max(scrollY, ...[...document.querySelectorAll('*')].map((e) => e.scrollTop)));
    await touch('touchStart', [[190, 500]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [[190, 500 - i * 30]]), await p.waitForTimeout(16);
    await touch('touchEnd', []);
    await p.waitForTimeout(400);
    const y2 = await p.evaluate(() => Math.max(scrollY, ...[...document.querySelectorAll('*')].map((e) => e.scrollTop)));
    ok(y2 > y, `一根手指還是可以捲動（${y} → ${Math.round(y2)}）`);
    return p;
  },
];
await Promise.all(T.map(async (t) => {
  try {
    const p = await t();
    ok(!p.errs.length, `${t.name}：沒有錯誤訊息 ${p.errs.join(' | ')}`);
  } catch (e) {
    ok(false, `${t.name}：${e.message.split('\n')[0]}`);
  }
}));
await browser.close();
console.log(fail ? `\n✗ ${fail} 項失敗` : '\n全部通過');
process.exit(fail ? 1 : 0);
