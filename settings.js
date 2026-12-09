// 設定：每天新字數、假名注音、語音速度、備份（檔案、GitHub 私人倉庫）、資料來源
import * as store from './store.js';
import { makeCloud } from './cloud.js';
import { setFuriganaMode, rubyHtml } from './ruby.js';
import { setRate, speak, hasJaVoice } from './speak.js';
import { $, esc, toast, icon, applyTheme } from './ui.js';

export const cloud = makeCloud({
  loadCfg: () => store.get('cloud', null),
  saveCfg: (c) => store.set('cloud', c),
  getData: () => store.api.backupData(),
  restore: async (d) => {
    await store.api.importBackupData(d);
    store.forget();
    location.reload();
  },
  device: navigator.userAgent.includes('Windows') && !window.JP_WEB ? 'pc' : 'phone',
});

export async function renderSettings(root) {
  const st = await store.settings();
  const info = await store.api.info();
  root.innerHTML = `<header class="page-head"><h1>設定</h1></header>
  <section class="card">
    <h2>外觀</h2>
    <div class="seg" id="s-theme">${[['system', window.JP_WEB ? '跟隨手機' : '跟隨 Windows'], ['light', '亮色'], ['dark', '深色']].map(([v, t]) => `<button data-theme-v="${v}" class="${st.theme === v ? 'on' : ''}">${t}</button>`).join('')}</div>
  </section>
  <section class="card">
    <h2>每日單字</h2>
    <label class="row-f">每天新字數 <select id="s-new">${[5, 10, 15, 20, 25, 30, 40].map((n) => `<option ${n === st.newPerDay ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="row-f">每天複習最多 <select id="s-rev">${[30, 45, 60, 80, 100].map((n) => `<option ${n === st.maxReview ? 'selected' : ''}>${n}</option>`).join('')}</select> 題</label>
    <p class="muted small">改了之後從明天開始算（今天的題目已經排好）。</p>
  </section>
  <section class="card">
    <h2>假名注音（振り仮名）</h2>
    <div class="seg" id="s-furi">${[['all', '全部顯示'], ['hard', '只顯示難字'], ['none', '全部不顯示']].map(([v, t]) => `<button data-furi="${v}" class="${st.furigana === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <p class="jp sample" lang="ja">${rubyHtml('{毎日|まいにち}、{日本語|にほんご}を{勉強|べんきょう}しています。')}</p>
    <p class="muted small">「難字」是 N5 程度以外的漢字。測驗題目裡的單字一律顯示讀音。</p>
  </section>
  <section class="card">
    <h2>發音</h2>
    <label class="row-f">速度 <select id="s-rate">${[[0.7, '慢'], [0.9, '稍慢'], [1, '正常']].map(([v, t]) => `<option value="${v}" ${v === st.rate ? 'selected' : ''}>${t}</option>`).join('')}</select> <button class="btn subtle" id="s-test"><span class="ic">${icon('speaker')}</span>試聽</button></label>
    <p class="muted small" id="s-voice"></p>
  </section>
  ${window.JP_WEB ? `<section class="card">
    <h2>離線使用</h2>
    <p class="muted small">App 本身已經存在手機裡，沒網路也能打開。查過的字會順便存起來；想要沒網路也能查所有常用字，可以一次下載常用字典和例句（約 15 MB）。</p>
    <div class="q-actions wrap"><button class="btn" id="off-dl">下載常用字典</button></div><p class="muted small" id="off-msg"></p>
  </section>` : ''}
  <section class="card">
    <h2>備份</h2>
    <p class="muted small">你的紀錄（單字進度、錯題、教學、設定）只存在這${window.JP_WEB ? '支手機' : '台電腦'}。可以匯出成檔案，或設定自動備份到你自己的 GitHub 私人倉庫。</p>
    <div class="q-actions wrap"><button class="btn" id="bk-out">匯出備份檔</button><label class="btn">匯入備份檔<input type="file" id="bk-in" accept=".json,application/json" hidden></label></div>
    <div id="cloud-box"></div>
  </section>
  <section class="card about">
    <h2>關於</h2>
    <p>日文練習 ${esc(info.version || '')}</p>
    <p class="muted small">資料來源：字典 JMdict（Electronic Dictionary Research and Development Group，CC BY-SA 4.0）；例句 Tatoeba（tatoeba.org，CC BY 2.0 FR），中文翻譯用 OpenCC 轉成台灣用字；N5 字表來自 Jonathan Waller 的 JLPT 字表（tanos.co.uk，CC BY）及 open-anki-jlpt-decks（MIT）；假名注音用 MeCab／UniDic（fugashi、unidic-lite）。單字的中文意思、教學說明、例句和測驗題目是自己寫的。</p>
  </section>`;
  const voiceMsg = () => $('#s-voice', root) && ($('#s-voice', root).textContent = hasJaVoice() ? '' : '這台裝置找不到日文語音。iPhone：設定 → 輔助使用 → 朗讀內容 → 聲音 → 日文，下載 Kyoko 或 Otoya。Windows：設定 → 時間與語言 → 語音 → 新增語音 → 日文。');
  voiceMsg();
  setTimeout(voiceMsg, 1000);
  const save = async (patch) => {
    const cur = await store.get('settings', {});
    await store.set('settings', { ...cur, ...patch });
  };
  $('#s-new', root).onchange = (e) => save({ newPerDay: Number(e.target.value) });
  $('#s-rev', root).onchange = (e) => save({ maxReview: Number(e.target.value) });
  $('#s-rate', root).onchange = (e) => {
    setRate(e.target.value);
    save({ rate: Number(e.target.value) });
  };
  $('#s-test', root).onclick = () => speak('{日本語|にほんご}を{勉強|べんきょう}しています。');
  $('#s-theme', root).onclick = (e) => {
    const b = e.target.closest('[data-theme-v]');
    if (!b) return;
    applyTheme(b.dataset.themeV);
    save({ theme: b.dataset.themeV });
    root.querySelectorAll('[data-theme-v]').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#s-furi', root).onclick = (e) => {
    const b = e.target.closest('[data-furi]');
    if (!b) return;
    setFuriganaMode(b.dataset.furi);
    save({ furigana: b.dataset.furi });
    root.querySelectorAll('[data-furi]').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#bk-out', root).onclick = async () => {
    const d = await store.api.backupData();
    const name = `日文練習備份_${new Date().toISOString().slice(0, 10)}.json`;
    await store.api.saveFile(name, JSON.stringify(d));
  };
  $('#bk-in', root).onchange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d?.app !== 'japanese-practice') throw new Error('這不是日文練習的備份檔');
      if (!confirm('要用這個備份取代現在的紀錄嗎？')) return;
      await store.api.importBackupData(d);
      store.forget();
      toast('還原好了');
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      toast(err.message || String(err));
    }
  };
  $('#off-dl', root)?.addEventListener('click', async (e) => {
    const b = e.target;
    const msg = $('#off-msg', root);
    b.disabled = true;
    const files = ['n5.json', 'lessons.json'];
    for (let i = 0; i < 256; i++) {
      const h = i.toString(16).padStart(2, '0');
      files.push(`dict/${h}.json`, `ex/${h}.json`);
    }
    let done = 0;
    let bad = 0;
    const next = async () => {
      while (files.length) {
        const f = files.shift();
        try {
          const c = await caches.open('jp-data');
          const r = await fetch('data/' + f, { cache: 'no-cache' });
          if (r.ok) await c.put(new URL('data/' + f, location.href).href, r);
          else bad++;
        } catch {
          bad++;
        }
        done++;
        if (msg.isConnected) msg.textContent = `下載中… ${done} / 514`;
      }
    };
    await Promise.all([next(), next(), next(), next()]);
    if (msg.isConnected) msg.textContent = bad ? `完成，但有 ${bad} 個檔案沒下載成功，可以再按一次。` : '下載好了，沒網路也能查常用字。';
    b.disabled = false;
  });
  cloud.mount($('#cloud-box', root));
}
