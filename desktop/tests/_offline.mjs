// 離線測試：打開 App 讓它自動下載，再關掉網路，看字典、教學、聽力逐字稿、例句語音、Podcast 音檔能不能用
import { chromium, devices } from './pw.mjs';
const URL0 = process.argv[2] || 'http://localhost:8767/';
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['iPhone 13'] });
const p = await ctx.newPage();
const fails = [];
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
await p.goto(URL0 + '#settings');
await p.evaluate(() => localStorage.setItem('jp-offline', JSON.stringify({ auto: true, eps: 1 })));
await p.reload();
await p.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 30000 }).catch(() => {});
const t0 = Date.now();
// 等背景下載跑完（最多 15 分鐘）
for (;;) {
  await p.waitForTimeout(5000);
  const s = await p.evaluate(() => ({ r: window.JP_OFFLINE?.running, t: document.querySelector('#off-prog')?.textContent || '' }));
  if (s.t && Math.random() < 0.1) console.log('   ', s.t);
  if (!s.r && Date.now() - t0 > 15000) break;
  if (Date.now() - t0 > 40 * 60e3) break;
}
const cnt = await p.evaluate(async () => ({ data: JSON.parse(localStorage.getItem('jp-offline-have') || '[]').length, audio: (await (await caches.open('jp-audio')).keys()).length }));
console.log('  存了', cnt);
await p.goto(URL0 + '#settings'); await p.waitForTimeout(2000);
console.log((await p.textContent('#off-box')).replace(/\s+/g, ' ').slice(0, 900));
ok(cnt.data > 28000, '文字資料和例句語音都存了');
await ctx.setOffline(true);
await p.goto(URL0 + '#dict'); await p.waitForTimeout(1500);
await p.fill('input', '勉強'); await p.waitForTimeout(1500);
ok(/べんきょう/.test(await p.textContent('#view')), '沒網路：字典查得到「勉強」');
await p.goto(URL0 + '#lesson/gram-21'); await p.waitForTimeout(1500);
ok(/思います/.test(await p.textContent('#view')), '沒網路：教學打得開');
const ep = await p.evaluate(async () => { const d = await (await fetch('data/podcast/index.json')).json(); const c = await caches.open('jp-audio'); for (const s of d.shows) for (const e of s.eps) if (e.tr === 1 && e.audio && (await c.match(e.audio))) return { s: s.id, e: e.id, a: e.audio }; });
await p.goto(URL0 + `#ep/${ep.s}/${ep.e}`); await p.waitForTimeout(2500);
ok((await p.$$('[data-line], .line, .tr-line')).length > 3 || /[ぁ-ん]{5}/.test(await p.textContent('#view')), '沒網路：聽力逐字稿看得到');
const play = await p.evaluate(async (a) => { const au = new Audio(a); try { await au.play(); await new Promise((r) => setTimeout(r, 1500)); return au.currentTime > 0.3; } catch (e) { return String(e); } }, ep.a);
ok(play === true, `沒網路：Podcast 音檔播得出來（${ep.s}）${play}`);
const ids = await p.evaluate(async () => (await (await fetch('data/exsay/index.json')).json()).slice(0, 1));
const play2 = await p.evaluate(async (id) => { const au = new Audio(`data/exsay/${id}.mp3`); try { await au.play(); await new Promise((r) => setTimeout(r, 800)); return au.currentTime > 0.1; } catch (e) { return String(e); } }, ids[0]);
ok(play2 === true, `沒網路：例句 AI 語音播得出來 ${play2}`);
await b.close();
console.log(fails.length ? `\n✗ ${fails.length} 項失敗` : '\n全部通過');
process.exit(fails.length ? 1 : 0);
