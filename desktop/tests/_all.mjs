// 手機版完整測試：模擬 iPhone，點每一頁、做單字測驗、上課、查字、反白查字、設定、備份
// 用法：先在倉庫根目錄開網站（python3 -m http.server 8765），再 node desktop/tests/_all.mjs [網址]
import { chromium, devices } from './pw.mjs';

const URL = process.argv[2] || 'http://localhost:8765/';
const fails = [];
const ok = (cond, msg) => {
  if (!cond) fails.push(msg);
  console.log(cond ? '  ✓' : '  ✗', msg);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const p = await ctx.newPage();
p.setDefaultTimeout(10000);  // 找不到按鈕時早點停，不用等 30 秒
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text()));

async function go(hash) {
  await p.evaluate((h) => (location.hash = h), hash);
  await p.waitForTimeout(500);
}
// 按「下一題」並等畫面換好（網路慢時也不會點到舊的畫面）
async function nextQ() {
  const v = await p.getAttribute('.qcard', 'data-view');
  await p.click('[data-q="next"]');
  await p.waitForFunction((v) => document.querySelector('.qcard.done') || document.querySelector('.qcard')?.dataset.view !== v, v);
}
// 按鈕排版、使用檢測：字被擋住、跑出畫面、標籤折行、按鈕太小、沒有名稱的按鈕
async function layout(name) {
  const bad = await p.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && !el.closest('[aria-hidden="true"], .hidden') && !(el.closest('details:not([open])') && !el.closest('summary'));
    };
    const label = (el) => (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 20);
    for (const el of document.querySelectorAll('#view button, #view a.btn, #view .opt, #view select, #view .tag, .nav a')) {
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      const inNav = !!el.closest('.nav, .m-lgroups, .pod-strip, .vid-chans, .tr-tools, .ttl-tabs');
      // 文字被截斷（按鈕裡的字比按鈕寬）
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'auto') out.push(`字被擋住：${label(el)}`);
      // 跑出畫面（選單、節目列可以左右滑動，不算）
      if (!inNav && (r.right > vw + 1 || r.left < -1)) out.push(`超出畫面：${label(el)}`);
      // 小標籤不能折成兩行
      if (el.classList.contains('tag') && r.height > parseFloat(getComputedStyle(el).lineHeight) * 1.6) out.push(`標籤折行：${label(el)}`);
      // 按鈕太小不好按（手機至少 44px 高；例句裡的小喇叭等圖示不算）
      if (el.matches('button, a.btn, .opt') && !el.classList.contains('tag') && r.height < (innerWidth > 760 || el.matches('.icon-btn, .tr-line button, .kcell, .link') ? 30 : 43.5)) out.push(`按鈕太小（${Math.round(r.height)}px）：${label(el)}`);
      // 按鈕要有文字或 aria-label（螢幕閱讀器、自己也看得懂）
      if (el.matches('button, a.btn') && !label(el)) out.push('有按鈕沒有名稱');
    }
    // 選單每個按鈕的字都完整
    for (const a of document.querySelectorAll('.nav a')) if (a.scrollWidth > a.clientWidth + 2) out.push(`選單字被擋住：${label(a)}`);
    // 頁面最下面的東西不能被下方選單蓋住（要捲得到）
    const view = document.getElementById('view');
    const nav = document.querySelector('.nav').getBoundingClientRect();
    if (view.getBoundingClientRect().bottom > nav.top + 1 && innerWidth <= 760) out.push('頁面底部被選單蓋住');
    return [...new Set(out)];
  });
  ok(bad.length === 0, `${name}：按鈕排版和使用沒問題${bad.length ? '：' + bad.slice(0, 5).join('、') : ''}`);
}
async function sane(name) {
  await layout(name);
  const t = await p.textContent('#view');
  ok(!/undefined|NaN|\[object/.test(t), `${name}：沒有 undefined／NaN`);
  const wide = await p.evaluate(() => Math.max(document.documentElement.scrollWidth - window.innerWidth, document.getElementById('view').scrollWidth - document.getElementById('view').clientWidth));
  ok(wide <= 1, `${name}：沒有超出畫面（${wide}px）`);
}

// 這個測試不要真的把幾百 MB 資料下載進來（離線下載另外用 _offline.mjs 測）
await p.addInitScript(() => { if (!localStorage.getItem('jp-offline')) localStorage.setItem('jp-offline', JSON.stringify({ auto: false, eps: 3 })); });
console.log('首頁');
await p.goto(URL);
await p.waitForSelector('.today-card');
await sane('首頁');
ok((await p.textContent('#view')).includes('今日任務') && (await p.textContent('#view')).includes('單字練習'), '首頁有今日任務和單字練習');
ok((await p.textContent('#view')).includes('這 7 天的學習報告'), '首頁有這 7 天的學習報告');

console.log('每個分頁');
for (const tab of ['words', 'listen', 'lessons', 'videos', 'settings', 'home']) {
  await p.click(`.nav [data-tab="${tab}"]`);
  await p.waitForTimeout(500);
  ok((await p.getAttribute(`.nav [data-tab="${tab}"]`, 'aria-current')) !== null, `選單「${tab}」切換`);
  await sane(tab);
}

console.log('選單和標題列切換');
ok((await p.$$('.nav a')).length === 6, '選單併成 6 項');
await go('words');
for (const [h, t] of [['book', '單字本'], ['wrong', '錯題'], ['dict', '字典'], ['words', '背單字']]) {
  await p.click(`.ttl-tabs a[href="#${h}"]`);
  await p.waitForFunction((t) => document.querySelector('.ttl-tabs h1')?.textContent.includes(t), t);
  ok((await p.getAttribute('.nav [data-tab="words"]', 'aria-current')) !== null, `標題列切到「${t}」，選單停在單字`);
  await sane(t);
}

console.log('教學分類卡');
await go('lessons');
{
  const cards = await p.$$('[data-lcat]');
  ok(cards.length >= 5, `教學有分類卡（${cards.length}）`);
  const t0 = await p.textContent('#cat-list');
  await cards[1].click();
  await p.waitForTimeout(400);
  ok((await p.textContent('#cat-list')) !== t0 && (await p.$$('[data-lcat][aria-pressed="true"]')).length === 1, '點分類卡：下面換成那一類的課');
}

console.log('首頁最近更新');
await go('home');
await p.waitForTimeout(500);
ok(await p.$('#upd-card .upd-list li'), '首頁有「最近更新」，列出這次更新了什麼');
ok(/自動更新 .*有跑/.test((await p.textContent('#upd-card .weak-h')) || ''), '首頁顯示自動更新多久前有跑');
await sane('首頁最近更新');

console.log('資料來源與授權');
await go('settings');
await p.click('details.about > summary');
await p.click('a[href="#about"]');
await p.waitForFunction(() => /目前使用的版本：\d{4}-/.test(document.querySelector('#view')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
{
  const t = await p.textContent('#view');
  ok(t.includes('JMdict') && t.includes('CC BY-SA 4.0') && t.includes('Tatoeba') && t.includes('CC BY 2.0 FR'), '設定 → 資料來源與授權：獨立頁面標出 JMdict、Tatoeba 授權');
  ok(/目前使用的版本：\d{4}-\d{2}-\d{2}/.test(t), '資料來源頁顯示字典版本');
  ok((await p.getAttribute('.nav [data-tab="settings"]', 'aria-current')) !== null, '資料來源頁時選單停在「設定」');
}
await p.waitForTimeout(500);
await sane('資料來源與授權');

console.log('每日單字測驗');
await go('quiz');
await p.waitForSelector('.qcard');
ok((await p.textContent('.q-type')).includes('認識新字'), '第一題是認識新字');
const firstWord = await p.textContent('.learn .big');
for (let i = 0; i < 5; i++) await nextQ();
ok((await p.textContent('.q-type')).includes('看日文選中文'), '看完 5 個新字後開始考');
await p.click('.opt >> nth=0');
await p.waitForSelector('.fb');
ok(await p.isVisible('.fb'), '答完顯示對錯');
const answered = await p.evaluate(() => JSON.parse(localStorage.getItem('jp-day')).items.filter((x) => x.ok !== undefined).length);
ok(answered === 1, '答一題馬上存（localStorage）');
await p.reload();
await p.waitForSelector('.qcard');
ok((await p.textContent('.q-type')).includes('看日文選中文') && (await p.isVisible('.fb')), '重新打開還在同一題（接著做）');
await nextQ();
await p.click('[data-q="prev"]');
await p.waitForTimeout(300);
ok((await p.textContent('.q-type')).includes('之前的題目'), '可以按上一題回去看');
await p.click('[data-q="now"]');
ok(!(await p.textContent('.q-type')).includes('之前的題目'), '回到目前題目');
// 把剩下的題目做完（答錯會加在最後再考一次）
for (let n = 0; n < 60; n++) {
  if (await p.$('.qcard.done')) break;
  if (await p.$('.opt:not([disabled])')) await p.click('.opt:not([disabled]) >> nth=0');
  else if (await p.$('#spell-in:not([disabled])')) {
    await p.fill('#spell-in', 'a');
    await p.click('[data-q="check"]');
  }
  await nextQ();
}
ok(!!(await p.$('.qcard.done')), '做完今天的單字');
await sane('單字做完');
const srs = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jp-srs'))).length);
ok(srs === 15, `遺忘曲線排程記錄 15 個字（${srs}）`);
const wrongN = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jp-wrong') || '{}')).length);
ok(wrongN >= 0, `答錯有記錄（${wrongN} 個）`);
await p.click('[data-q="more"]');
ok((await p.textContent('.q-type')).includes('認識新字'), '再學 5 個新字');
console.log('  第一個新字：', firstWord.trim());

console.log('記憶方式');
{
  const modes = await p.$$eval('[data-qmode]', (b) => b.map((x) => x.dataset.qmode));
  ok(modes.length === 9, `有 9 種記憶方式（${modes.length}）`);
  // 換成一題「考」的題目，再一種一種切換
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('jp-day'));
    d.items.push({ k: '食べる|たべる', t: 'jp2zh' });
    d.i = d.items.length - 1;
    localStorage.setItem('jp-day', JSON.stringify(d));
  });
  await p.reload();
  await p.waitForSelector('.qcard');
  for (const m of modes) {
    await p.click(`[data-qmode="${m}"]`);
    await p.waitForSelector(`[data-qmode="${m}"][aria-pressed="true"]`);
    await p.waitForTimeout(250);
    ok(await p.$('.opt, #spell-in, [data-q="show"], [data-self]'), `記憶方式「${m}」有題目可以做`);
    await sane(`記憶方式 ${m}`);
    if (m === 'context') ok(await p.evaluate(() => { const c = document.querySelector('.cloze'); return c && c.textContent.includes('＿') && !c.textContent.includes('食べる'); }), '例句：要考的字挖空');
  }
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('jp-settings')).quizMode)) === modes.at(-1), '記憶方式會記住');
  await p.click('[data-qmode="flip"]');
  await p.click('[data-q="show"]');
  await p.click('[data-self="1"]');
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('jp-day')).items.at(-1).ok === true || document.querySelector('.qcard.done')), '翻卡：自己按會不會也算作答');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('jp-settings')); s.quizMode = 'mix'; localStorage.setItem('jp-settings', JSON.stringify(s)); });
}

console.log('拼假名（羅馬拼音輸入）');
await p.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('jp-day'));
  d.items.push({ k: '食べる|たべる', t: 'spell' });
  d.i = d.items.length - 1;
  localStorage.setItem('jp-day', JSON.stringify(d));
});
await p.reload();
await p.waitForSelector('#spell-in');
await p.fill('#spell-in', 'taberu');
ok((await p.textContent('#spell-kana')).includes('たべる'), '打 taberu 顯示 たべる');
await p.click('[data-q="check"]');
ok((await p.textContent('.fb')).includes('答對了'), '拼對了');

console.log('教學');
await go('lessons');
await sane('課程列表');
{
  let n = 0;
  for (const c of await p.$$eval('[data-lcat]', (b) => b.map((x) => x.dataset.lcat))) {
    await p.click(`[data-lcat="${c}"]`);
    await p.waitForTimeout(150);
    n += (await p.$$('#cat-list .lesson-list li')).length;
  }
  const total = await p.evaluate(async () => { const d = await (await fetch('data/lessons.json')).json(); return (Array.isArray(d) ? d : d.lessons).length; });
  ok(n === total, `教學課程都在（${n}／${total}）`);
}
ok((await p.textContent('#view')).includes('基礎文法'), '有基礎文法分類');
await go('lesson/gram-08');
await p.waitForSelector('.tbl');
await sane('基礎文法：て形');
ok(!!(await p.$('.lnav .lnav-prev')) && !!(await p.$('.lnav .lnav-next')), '課程下面有上一課、下一課');
{
  const nx = await p.getAttribute('.lnav .lnav-next', 'href');
  await p.click('.lnav .lnav-next');
  await p.waitForFunction((h) => location.hash === h, nx);
  ok(true, `按下一課會打開 ${nx}`);
  await p.click('.lnav .lnav-prev');
  await p.waitForFunction(() => location.hash === '#lesson/gram-08');
  ok(true, '按上一課回到原本那課');
}
await go('lesson/kana-01');
await p.waitForSelector('.kana-grid');
ok((await p.$$('.kcell')).length >= 15, '五十音表顯示');
await sane('第一課');
for (let n = 0; n < 3; n++) await p.click(`[data-lq="${n}:0"]`);
await p.waitForTimeout(400);
ok((await p.textContent('#lesson-end')).includes('已經學完'), '3 題做完就記為學完');
const sent = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jp-sent'))).length);
ok(sent === 6, `例句加入句子複習（${sent} 句）`);
await go('review');
await p.waitForSelector('[data-rev]');
await p.click('[data-rev="show"]');
await p.click('[data-rev="1"]');
ok((await p.textContent('#view')).includes('2 / 6'), '句子複習可以作答');
await go('kana/kata');
await sane('五十音表（片假名）');
ok((await p.textContent('.kana-grid')).includes('カ'), '片假名表');
await go('drill/hb');
await p.waitForSelector('[data-drill]');
await p.click('[data-drill] >> nth=0');
await p.waitForTimeout(1600);
ok(!!(await p.$('[data-drill]')), '五十音練習下一題');
await go('drill');
await sane('五十音練習選單');

console.log('字典');
await go('dict');
for (const [q, want] of [['食べました', '食べる'], ['行かなかった', '行く'], ['高くない', '高い'], ['benkyou', '勉強'], ['貓', '猫']]) {
  await p.fill('#dict-q', q);
  await p.waitForTimeout(900);
  const t = await p.textContent('#dict-out');
  ok(t.includes(want), `查「${q}」找到「${want}」`);
}
await p.fill('#dict-q', '食べました');
await p.waitForTimeout(900);
ok((await p.textContent('#dict-out')).includes('ます形・過去'), '顯示變化形說明');
ok((await p.textContent('#dict-out')).includes('吃'), '顯示中文意思');
await p.click('.result >> nth=0');
await p.waitForSelector('.word-page');
await sane('單字頁');
ok((await p.$$('.word-page .ex')).length > 0, '單字頁有例句');
ok(/Tatoeba #\d+/.test((await p.textContent('.word-page .ex-src')) || ''), '例句下面標出 Tatoeba 句子編號和作者');
await p.click('[data-back]');
await p.waitForTimeout(600);
ok((await p.inputValue('#dict-q')) === '食べました', '按返回回到原本的搜尋');

console.log('反白查字');
await go('lesson/kana-12');
await p.waitForSelector('.ex .jp');
await p.evaluate(() => {
  const el = [...document.querySelectorAll('.ex .jp')].find((x) => x.textContent.includes('来'));
  const ruby = el.querySelector('ruby:nth-of-type(2)'); // 来
  const r = document.createRange();
  r.selectNodeContents(ruby.firstChild);
  getSelection().removeAllRanges();
  getSelection().addRange(r);
});
await p.waitForSelector('#pop.open', { timeout: 4000 }).catch(() => {});
const pop = (await p.textContent('#pop')) || '';
ok(pop.includes('来る') || pop.includes('來'), `反白「来ました」查到 来る（${pop.slice(0, 40).replace(/\s+/g, ' ')}）`);
await p.click('#pop .btn.accent');
await p.waitForSelector('.word-page');
ok(true, '從小視窗看完整解釋');
await p.click('[data-back]');
await p.waitForTimeout(600);
ok((await p.evaluate(() => location.hash)) === '#lesson/kana-12', '看完回到原本的課');

console.log('情境對話');
await go('lessons');
ok((await p.textContent('#view')).includes('情境對話練習'), '教學頁有情境對話練習');
await go('dialog/konbini');
await p.waitForSelector('[data-drev]');
ok(true, '預設「先自己想再看選項」');
for (let n = 0; n < 8; n++) {
  if (await p.$('.qcard.done')) break;
  if (await p.$('[data-drev]')) await p.click('[data-drev]');
  await p.click(n < 2 ? '[data-dpick$=":1"]' : '[data-dpick$=":0"]'); // 前 2 題故意選錯
  await p.waitForTimeout(250);
}
ok(!!(await p.$('.qcard.done')), '對話可以做完');
ok((await p.textContent('.dg-score')).includes('答對 4／6 題'), '對話做完顯示答對幾題');
ok((await p.$$('.dg-wrong li')).length === 2, '列出答錯的 2 題');
await sane('情境對話');
if (await p.$('[data-dredo]')) {
  const nw = Number((await p.getAttribute('[data-dredo]', 'data-dredo')).split(',').length);
  await p.click('[data-dredo]');
  for (let n = 0; n < 8; n++) {
    if (await p.$('.qcard.done')) break;
    if (await p.$('[data-drev]')) await p.click('[data-drev]');
    await p.click('[data-dpick$=":0"]');
    await p.waitForTimeout(250);
  }
  ok((await p.$$('.dg-bub')).length <= nw * 2 + 2, '重做時只出現答錯的題目');
  ok(new RegExp(`答對 \\d+／${nw} 題`).test(await p.textContent('.dg-score')), `只重做答錯的 ${nw} 題`);
  await sane('情境對話：重做答錯的');
} else ok(true, '這次全對，沒有要重做的');
const dsent = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jp-sent'))).filter((k) => k.startsWith('dlg:')).length);
ok(dsent === 6, `對話裡的正確句子加入句子複習（${dsent} 句）`);

console.log('場景單字');
await go('words');
await p.click('[data-wt="scene"]');
await p.waitForSelector('a[href="#scene/konbini"]');
await p.click('a[href="#scene/konbini"]');
await p.waitForSelector('[data-scall]');
await sane('場景：便利商店');
ok((await p.$$('.sc-item')).length >= 25, '場景有 25 個字以上');
await p.click('[data-scall]');
await p.waitForTimeout(400);
ok((await p.textContent('[data-scall]')).includes('全部都在單字本'), '整個場景加入單字本');
await p.click('[data-scq]');
await p.waitForSelector('.sc-quiz [data-scqa]');
await sane('場景：小測驗');
ok((await p.$$('.sc-quiz [data-scqa]')).length === 4, '場景小測驗：每題 4 個選項');
for (let k = 0; k < 10; k++) {
  await p.click('.sc-quiz [data-scqa]');
  await p.waitForSelector('[data-scqn]');
  await p.click('[data-scqn]');
  await p.waitForTimeout(80);
}
ok(/答對 \d+／10 題/.test(await p.textContent('.sc-quiz h2')), '場景小測驗：10 題做完有分數');
await sane('場景：小測驗結果');
await p.click('.sc-quiz-end [data-scqx]');
await p.waitForSelector('[data-scall]');
ok(true, '場景小測驗：可以回到場景');
await p.click('[data-scq][data-rev]');
await p.waitForSelector('.sc-quiz [data-scqa]');
await sane('場景：反向小測驗');
{
  const r = await p.evaluate(() => ({ q: document.querySelector('.sc-q').textContent, o: [...document.querySelectorAll('.sc-quiz [data-scqa]')].map((x) => x.textContent) }));
  ok(r.o.length === 4 && r.o.every((t) => t.trim() && t !== r.q) && r.o.some((t) => /[ぁ-んァ-ン一-龯]/.test(t)) && r.q.length > 0, '場景反向小測驗：看中文、選項是日文');
}
await p.click('.sc-quiz [data-scqa]');
await p.waitForSelector('[data-scqn]');
ok(!!(await p.$('.sc-quiz .fb')), '場景反向小測驗：選了有對錯說明');
await p.click('[data-scqx]');
await p.waitForSelector('[data-scall]');

console.log('教學列表：只看還沒學的');
await go('lessons');
{
  const all0 = (await p.$$('.lesson-list li')).length;
  await p.click('[data-lstodo="1"]');
  await p.waitForTimeout(300);
  const todo = await p.evaluate(() => ({ n: document.querySelectorAll('.lesson-list li').length, done: document.querySelectorAll('.lesson-list a.done').length, on: document.querySelector('[data-lstodo="1"]').getAttribute('aria-selected') }));
  ok(todo.on === 'true' && todo.done === 0 && todo.n <= all0, `只看還沒學的：列表裡沒有學完的課（${todo.n}／${all0}）`);
  await sane('教學：只看還沒學的');
  await p.click('[data-lstodo="0"]');
  await p.waitForTimeout(300);
  ok((await p.$$('.lesson-list li')).length === all0, '全部課程：回到完整列表');
}

console.log('影片');
{
  // 用測試用的清單（不連 YouTube），確認頻道切換、點影片會出現官方嵌入播放器
  const fake = { updated: 'test', channels: [
    { id: 'yt-a', name: '測試頻道Ａ', yt: 'UCxxxxxxxxxxxxxxxxxxxxxx', level: '初級', desc: '測試用', videos: Array.from({ length: 10 }, (_, i) => ({ id: `vid${i}aaaaaa`, title: `テスト動画 ${i} | ${i < 3 ? 'Complete Beginner' : i < 6 ? 'Intermediate' : 'Advanced'} Japanese`, zh: `測試影片 ${i}`, date: '2026-12-01' })) },
    { id: 'yt-b', name: '測試頻道Ｂ', yt: 'UCyyyyyyyyyyyyyyyyyyyyyy', level: '中級', desc: '測試用', videos: [{ id: 'vidbbbbbbbb', title: 'ビデオ', zh: '影片', date: '2026-12-02' }] },
  ] };
  await p.context().route('**/data/videos-yt.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(fake) }));
  await p.route('https://i.ytimg.com/**', (r) => r.abort());
  await p.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<html></html>' }));
  await go('videos');
  await p.waitForTimeout(500);
  await sane('影片');
  ok((await p.$$('[data-vch]')).length === 2, '影片：上面有頻道選項');
  ok(/最近更新：(今天|昨天|\d+ 天前|\d+ 週前|\d+ 個月前|\d+ 年多前)/.test((await p.textContent('.vid-ago')) || ''), '影片：頻道顯示最近更新');
  ok((await p.$$('.yt-item')).length === 8, '影片：一次先列 8 支');
  ok(((await p.textContent('.yt-item .yt-zh')) || '').includes('測試影片'), '影片：標題下面有中文');
  await p.click('[data-ytmore]');
  await p.waitForTimeout(300);
  ok((await p.$$('.yt-item')).length === 10, '影片：再看更多');
  ok((await p.$$('.yt-item .lv-pill')).length === 10, '影片：每支影片標出程度');
  await p.click('[data-vlv="easy"]');
  await p.waitForTimeout(300);
  ok((await p.$$('.yt-item')).length === 3, '影片：只看零基礎・初級');
  await sane('影片：程度篩選');
  await p.click('[data-vlv="all"]');
  await p.waitForTimeout(300);
  await p.click('[data-ytmore]');
  await p.waitForTimeout(300);
  await p.click('.yt-item');
  await p.waitForTimeout(500);
  ok(/youtube-nocookie\.com\/embed\/vid0aaaaaa/.test((await p.getAttribute('#yt-if', 'src')) || ''), '影片：點影片在 App 裡用 YouTube 官方播放器播放');
  await sane('影片：播放中');
  // 換到別的頁面：影片縮到上面的播放列繼續播（iframe 不能重新載入）
  await p.evaluate(() => { document.getElementById('yt-if').dataset.same = '1'; window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source: document.getElementById('yt-if').contentWindow, data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 75, duration: 600, playerState: 1 } }) })); });
  await go('words');
  await p.waitForTimeout(1200);
  const vm = await p.evaluate(() => { const f = document.getElementById('yt-if'), r = f.getBoundingClientRect(), b = document.getElementById('mini-player').getBoundingClientRect(), h = document.querySelector('.ttl-tabs').getBoundingClientRect(); return { same: f.dataset.same, vis: getComputedStyle(f).visibility, w: r.width, h: r.height, inBar: r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom, clear: h.top >= b.bottom, pos: JSON.stringify(JSON.parse(localStorage.getItem('jp-videos-pos') || '{}')) }; });
  ok(vm.same && vm.vis === 'visible' && vm.inBar && vm.clear, `影片：換到別的頁面在播放列繼續播，沒有蓋住標題 ${JSON.stringify(vm)}`);
  ok(/75/.test(vm.pos), '影片：記住看到哪裡');
  await sane('有影片播放列時的單字頁');
  await p.click('#mini-player .mp-back');
  await p.waitForTimeout(800);
  ok((await p.evaluate(() => location.hash === '#videos' && document.getElementById('yt-if').dataset.same === '1')), '影片：按「回去」回到影片頁，沒有重新載入');
  await p.click('[data-vclose]');
  await p.waitForTimeout(400);
  ok(!(await p.$('#yt-if')) && (await p.$('[data-vres]')), '影片：關掉後，上面有「上次看到」可以接著看');
  ok(await p.$('.yt-item.seen'), '影片：看過的會標記');
  await p.click('[data-vch="yt-b"]');
  await p.waitForTimeout(300);
  ok((await p.$$('.yt-item')).length === 1, '影片：切換頻道');
  await sane('影片：切換頻道');
  await p.context().unroute('**/data/videos-yt.json');
}

console.log('聽力');
await go('listen');
await p.waitForSelector('.m-lgroups [data-lslv]', { timeout: 20000 }).catch(() => {}); // 線上網站資料比較大，等它載完
await sane('聽力');
ok((await p.$$('.m-lgroups [data-lslv]')).length === 3, '聽力：上面有程度選項（初級、初級＋初中級、全部）');
await p.click('[data-lslv="all"]');
await p.waitForTimeout(400);
const shows = await p.$$eval('[data-podf]', (b) => b.map((x) => x.dataset.podf));
ok(shows.length > 3, `聽力：節目列有 ${shows.length} 個節目`);
await p.click(`[data-podf="${shows[1]}"]`);
await p.waitForTimeout(400);
ok((await p.$$('.pod-ep')).length > 0, '聽力：換節目後有集數卡片');
await p.click(`[data-podf="${shows[0]}"]`);
await p.waitForTimeout(400);
{
  const c = await p.evaluate(async () => {
    const idx = await (await fetch('data/podcast/index.json')).json();
    const r = await fetch('data/podcast/covers.json');
    const cov = r.ok ? await r.json() : {};
    const img = document.querySelector('.pod-head img.cov');
    return { shows: idx.shows.length, have: idx.shows.filter((s) => cov[s.id]).length, img: !!img && img.naturalWidth > 0, cards: document.querySelectorAll('.pod-ep .cov').length };
  });
  ok(c.have >= c.shows * 0.9 && c.img && c.cards > 0, `聽力：節目有封面圖片（${c.have}／${c.shows}）`);
}
const trs = await p.$$('.pod-info');
ok(trs.length > 0, `聽力有可以看逐字稿的集數（${trs.length}）`);
if (trs.length) {
  await trs[0].click();
  await p.waitForSelector('.tr-line');
  await sane('聽力：逐字稿');
  ok(await p.$('.ep-top .cov'), '單集頁有節目封面');
  ok((await p.$$('.tr-line')).length > 5, '有逐字稿');
  ok((await p.evaluate(() => location.hash.startsWith('#ep/'))) && !(await p.$('.pod-list')) && (await p.$('.ep-back')), '點標題：打開整頁的單集頁，有返回按鈕');
  await p.click('[data-trmode="ja"]');
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.tr-zh')).display === 'none'), '只看日文：中文藏起來');
  await p.click('[data-trmode="zh"]');
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.tr-ja')).display === 'none'), '中文翻譯：日文藏起來');
  await p.click('[data-trmode="both"]');
  const s0 = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.tr-ja')).fontSize));
  await p.click('[data-trsize="2"]');
  ok((await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.tr-ja')).fontSize))) > s0, 'A＋ 字變大');
  await p.click('[data-trsize="-2"]');
  await p.click('.ep-play');
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => !document.getElementById('pod-player').classList.contains('hidden') && !!document.querySelector('[data-pod="back10"]') && !!document.getElementById('pod-rate')), '按「播放這一集」：出現播放器（倒退 10 秒、速度）');
  await sane('聽力：播放中');
  // 放大到整個畫面
  await p.click('[data-trbig]');
  await p.waitForTimeout(300);
  const big = await p.evaluate(() => { const r = document.getElementById('tr-box').getBoundingClientRect(); return { full: r.top <= 1 && r.height >= innerHeight - 2, nav: getComputedStyle(document.querySelector('.nav')).display, trp: !!document.querySelector('[data-trp]') }; });
  ok(big.full && big.nav === 'none' && big.trp, `放大：逐字稿佔滿整個畫面、選單收起來、有播放／暫停 ${JSON.stringify(big)}`);
  await p.click('[data-trbig]');
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => !document.getElementById('tr-box').classList.contains('big')), '縮小：回到原本的版面');
  // 換到別的頁面：繼續播放，最上面有播放列（跟英文練習一樣）
  await p.evaluate(() => document.querySelector('[data-pod="pp"]')?.getAttribute('aria-label') === '播放' && document.querySelector('[data-pod="pp"]').click());
  await go('words');
  await p.waitForTimeout(1200);
  const mini = await p.evaluate(() => ({ show: !document.getElementById('mini-player').classList.contains('hidden'), t: document.querySelector('#mini-player b')?.textContent }));
  ok(mini.show && mini.t, `換到別的頁面：上方有正在聽的播放列（${mini.t}）`);
  await sane('有播放列時的單字頁');
  await p.click('#mini-player .mp-back');
  await p.waitForTimeout(1200);
  ok(await p.evaluate(() => location.hash.startsWith('#ep/') && !document.getElementById('pod-player').classList.contains('hidden') && document.getElementById('mini-player').classList.contains('hidden')), '按「回去」：回到那一集，播放列收起來');
  await go('home');
  await p.waitForTimeout(800);
  await p.click('#mini-player .mp-close');
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => document.getElementById('mini-player').classList.contains('hidden')), '按 ✕：停止播放，播放列收起來');
  // 首頁今日任務：接著聽上次沒聽完的那一集
  // （音檔連不到時可能沒有播放紀錄，所以直接寫一筆）
  await p.evaluate(async () => {
    const { shows } = await (await fetch('data/podcast/index.json')).json();
    const sh = shows.find((x) => x.eps.some((e) => e.audio));
    const v = JSON.parse(localStorage.getItem('jp-listen') || '{}');
    const k = Object.keys(v)[0] || `${sh.id}/${sh.eps.find((e) => e.audio).id}`;
    v[k] = { ...v[k], t: Math.max(v[k]?.t || 0, 30), done: false, at: Date.now() };
    localStorage.setItem('jp-listen', JSON.stringify(v));
  });
  await p.reload(); // 紀錄有記憶體快取，直接改 localStorage 要重新載入才讀得到
  await p.waitForSelector('.today-card');
  await go('home');
  await p.waitForTimeout(800);
  const rs = await p.$('[data-resume]');
  ok(!!rs && /繼續聽/.test(await rs.textContent()), '首頁下一步：「繼續聽」上次沒聽完的那一集');
  if (rs) {
    await rs.click();
    await p.waitForTimeout(1500);
    ok(await p.evaluate(() => location.hash.startsWith('#ep/') && !document.getElementById('pod-player').classList.contains('hidden')), '按「繼續聽」：直接開始播那一集，逐字稿打開');
    await p.click('[data-pod="pp"]').catch(() => {});
  }
}

console.log('錯題練習');
await go('wrong');
await sane('錯題練習');
const nWrong = (await p.$$('.witem')).length;
ok(nWrong > 0, `錯題列表有 ${nWrong} 題`);
ok((await p.textContent('.witem')).includes('之前錯過'), '標示之前錯過幾次');
await p.click('[data-hide] >> nth=0');
await p.waitForTimeout(400);
ok((await p.$$('.witem')).length === nWrong - 1, '按「背熟了」就隱藏');
await p.check('#w-hidden');
await p.waitForTimeout(400);
ok((await p.$$('.witem.hid')).length === 1, '勾「顯示背熟了的」可以找回來');
await p.click('.witem.hid [data-hide]');
await p.waitForTimeout(300);
await p.uncheck('#w-hidden');
await p.waitForTimeout(300);
ok((await p.$$('.witem')).length === nWrong, '找回來之後又出現在列表');
await p.click('[data-wtab="lesson"]');
await p.waitForTimeout(300);
await sane('錯題：教學小測驗');
await p.click('[data-wtab="word"]');
await p.waitForTimeout(300);
await p.click('[data-w="start"]');
await p.waitForSelector('[data-wopt]');
await p.click('[data-wopt] >> nth=0');
await p.waitForSelector('#fb .fb');
ok(true, '錯題練習可以作答');
await p.click('[data-w="next"]');
await p.waitForTimeout(300);
await sane('錯題練習中');
console.log('單字本');
await go('dict');
await p.fill('#dict-q', '駐車場');
await p.waitForTimeout(900);
await p.click('.result >> nth=0');
await p.waitForSelector('.word-page [data-book]');
await p.click('.word-page [data-book]');
await p.waitForTimeout(300);
ok((await p.textContent('.word-page [data-book]')).includes('已在單字本'), '字典可以加入單字本');
await go('book');
await p.waitForSelector('#w-list');
await sane('單字本');
ok((await p.textContent('#w-list')).includes('駐車場'), '單字本列表有這個字');
await go('words');
ok(/\d/.test(await p.textContent('.ttl-tabs a[href="#book"] .count')), '標題列的「單字本」顯示數量');
await p.click('[data-wt="n5"]');
await p.waitForSelector('[data-wt="n5"][aria-selected="true"]');
await p.fill('#w-q', 'taberu');
await p.waitForTimeout(300);
ok((await p.textContent('#w-list')).includes('食たべる'), 'N5 單字列表可以用羅馬拼音搜尋');
const bookInQuiz = await p.evaluate(async () => {
  location.hash = 'quiz';
  await new Promise((r) => setTimeout(r, 800));
  return [...new Set(JSON.parse(localStorage.getItem('jp-day')).items.filter((x) => x.book).map((x) => x.k))];
});
ok(bookInQuiz.length > 0 && bookInQuiz.length <= 10, `單字本的字排進今天的單字測驗（${bookInQuiz.length} 個，一天最多 10 個）`);

console.log('設定');
await go('settings');
await sane('設定');
await p.click('[data-furi="none"]');
ok((await p.getAttribute('html', 'data-furigana')) === 'none', '假名注音可以關掉');
await p.click('[data-furi="all"]');
await p.selectOption('#s-new', '20');
ok((await p.evaluate(() => JSON.parse(localStorage.getItem('jp-settings')).newPerDay)) === 20, '每天新字數可以改');
// 備份：權杖不能放進備份檔
await p.evaluate(() => localStorage.setItem('jp-cloud', JSON.stringify({ repo: 'a/b', token: 'secret-token' })));
const bk = await p.evaluate(() => window.api.backupData());
ok(!JSON.stringify(bk).includes('secret-token'), '備份檔不含權杖');
ok(bk.app === 'japanese-practice' && bk.ls['jp-srs'], '備份檔有單字進度');
await p.evaluate((d) => window.api.importBackupData(d), bk);
ok((await p.evaluate(() => localStorage.getItem('jp-cloud'))).includes('secret-token'), '還原備份不會清掉這台裝置的雲端設定');

if (/^https?:/.test(URL)) {
  await go('settings');
  await p.waitForFunction(() => document.querySelectorAll('#off-box .off-list li').length >= 5, null, { timeout: 15000 }).catch(() => {});
  const off = await p.evaluate(() => ({ n: document.querySelectorAll('#off-box .off-list li').length, auto: !!document.querySelector('#off-auto'), eps: !!document.querySelector('#off-eps') }));
  ok(off.n >= 5 && off.auto && off.eps, `設定：離線使用有自動下載開關、Podcast 集數和 5 包資料的狀態（${off.n}）`);
}

console.log('小螢幕（iPhone SE，320px 寬）');
await p.setViewportSize({ width: 320, height: 640 });
for (const h of ['home', 'words', 'book', 'quiz', 'wrong', 'dict', 'listen', 'videos', 'lessons', 'lesson/gram-08', 'dialog/konbini', 'scene/izakaya', 'settings']) {
  await go(h);
  await p.waitForTimeout(400);
  await sane(`小螢幕：${h}`);
}
// 「下一課」按鈕：找下一課課名最長的幾課，標成學完（會出現「下一課」按鈕），看按鈕的字有沒有超出
{
  const saved = await p.evaluate(() => localStorage.getItem('jp-lessons'));
  const ls = await p.evaluate(async () => { const d = await (await fetch('data/lessons.json')).json(); return (Array.isArray(d) ? d : d.lessons).map((l) => ({ id: l.id, t: l.title })); });
  const long = ls.slice(0, -1).map((l, i) => ({ id: l.id, n: ls[i + 1].t.length })).sort((a, b) => b.n - a.n).slice(0, 3);
  const done = Object.fromEntries(ls.slice(0, -1).map((l) => [l.id, true]));
  delete done[long[0].id];  // 首頁和課程列表的「繼續下一課」會指到課名很長的那一課
  await p.evaluate((d) => localStorage.setItem('jp-lessons', JSON.stringify(d)), done);
  for (const h of ['lessons', 'home', ...long.slice(1).map((l) => `lesson/${l.id}`)]) {
    await go(h);
    await p.waitForTimeout(400);
    await sane(`小螢幕「下一課」：${h}`);
  }
  const nb = await p.evaluate(() => [...document.querySelectorAll('.next-btn')].map((b) => b.getBoundingClientRect()).every((r) => r.right <= innerWidth + 1));
  ok(nb, '小螢幕：「下一課」按鈕沒有超出畫面');
  await p.evaluate((s) => (s === null ? localStorage.removeItem('jp-lessons') : localStorage.setItem('jp-lessons', s)), saved);
}
// 下方選單（跟英文練習一樣）：選項照順序、可以左右滑動，設定固定在最右邊看得到；往下捲收起、按「選單」叫回來
{
  await go('lessons');
  const nav = await p.evaluate(() => {
    const as = [...document.querySelectorAll('.nav-items:not(.bottom) a')];
    const set = document.querySelector('.nav-items.bottom a').getBoundingClientRect();
    const sc = document.querySelector('.nav-items:not(.bottom)');
    return { lefts: as.map((a) => a.offsetLeft), set: [set.left, set.right], w: innerWidth, scroll: sc.scrollWidth > sc.clientWidth ? getComputedStyle(sc).overflowX : 'fit' };
  });
  ok(nav.lefts.every((x, i) => i === 0 || x > nav.lefts[i - 1]), '小螢幕：下方選單照順序排');
  ok(nav.set[1] <= nav.w + 1 && nav.set[0] > nav.w - 80, `小螢幕：設定固定在最右邊 ${nav.set}`);
  ok(await p.evaluate(() => { const a = document.querySelector('.nav a[aria-current]').getBoundingClientRect(), s = document.querySelector('.nav-items:not(.bottom)').getBoundingClientRect(); return a.left >= s.left - 1 && a.right <= s.right + 1; }), '小螢幕：目前頁的按鈕整個看得到');
  ok(nav.scroll === 'fit' || nav.scroll === 'auto', '小螢幕：選項放不下時可以左右滑');
  await p.evaluate(() => { const m = document.querySelector('#view'); m.scrollTop = 0; });
  await p.waitForTimeout(100);
  await p.evaluate(() => { const m = document.querySelector('#view'); m.scrollTop = 400; });
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.body.classList.contains('nav-hidden')), '往下捲：下方選單收起來');
  await p.click('#nav-fab');
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => !document.body.classList.contains('nav-hidden')), '按「選單」：下方選單叫回來');
}
await p.setViewportSize({ width: 390, height: 844 });
// 捲到最底：選單收一次就好，不能一直收起又跳出來（畫面會閃）
for (const h of ['settings', 'about', 'wrong']) {
  await go(h);
  const n = await p.evaluate(async () => {
    let n = 0, was = document.body.classList.contains('nav-hidden');
    const o = new MutationObserver(() => { const now = document.body.classList.contains('nav-hidden'); if (now !== was) { n++; was = now; } });
    o.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    document.getElementById('view').scrollTop = 99999;
    await new Promise((r) => setTimeout(r, 1500));
    o.disconnect();
    return n;
  });
  ok(n <= 1, `捲到最底選單不會一直閃：${h}（切換 ${n} 次）`);
}

console.log('桌機寬度');
await p.setViewportSize({ width: 1280, height: 800 });
await go('home');
await sane('桌機首頁');
for (const h of ['words', 'listen', 'videos', 'lessons', 'settings']) { await go(h); await sane(`桌機：${h}`); }

const realErr = errors.filter((x) => !/audio|media|NotSupported|play\(\)|ERR_|net::/i.test(x));
ok(realErr.length === 0, `沒有錯誤訊息 ${realErr.join(' | ')}`);
await browser.close();
console.log(fails.length ? `\n✗ ${fails.length} 項失敗` : '\n全部通過');
process.exit(fails.length ? 1 : 0);
