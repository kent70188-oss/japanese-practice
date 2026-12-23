// 設定：每天新字數、假名注音、語音速度、備份（檔案、GitHub 私人倉庫）；資料來源在 about.js
import * as store from './store.js';
import { makeCloud } from './cloud.js';
import { setFuriganaMode, rubyHtml } from './ruby.js';
import { setSpeed, speak, hasJaVoice } from './speak.js';
import { LISTEN_RATES, setListenRate } from './listen.js';
import { today } from './srs.js';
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
    <h2>語音速度</h2>
    <p class="muted small">五十音、教學、單字、例句、情境對話、字典：</p>
    <div class="speed-row"><button class="btn" data-sp="-0.05" aria-label="慢一點">－</button><input type="range" id="s-speed" min="0.5" max="1.5" step="0.05" value="${st.speed}" aria-label="語音速度"><button class="btn" data-sp="0.05" aria-label="快一點">＋</button></div>
    <div class="row-f"><b id="s-speed-t"></b><button class="btn subtle" id="s-test"><span class="ic">${icon('speaker')}</span>試聽</button><button class="btn subtle" id="s-speed-1">恢復正常</button></div>
    <label class="row-f">聽力節目 <select id="s-listen">${LISTEN_RATES.map((v) => `<option value="${v}" ${v === st.listenRate ? 'selected' : ''}>${v} 倍</option>`).join('')}</select></label>
    <p class="muted small" id="s-voice"></p>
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
  ${window.JP_WEB ? `<section class="card">
    <h2>離線使用</h2>
    <div id="off-box"><p class="muted small">讀取中…</p></div>
  </section>` : ''}
  <section class="card">
    <h2>備份</h2>
    <p class="muted small">紀錄只存在這${window.JP_WEB ? '支手機' : '台電腦'}，可以匯出成檔案，或自動備份到你自己的 GitHub 私人倉庫。</p>
    <div class="q-actions wrap"><button class="btn" id="bk-out">匯出備份檔</button><label class="btn">匯入備份檔<input type="file" id="bk-in" accept=".json,application/json" hidden></label></div>
    <div id="cloud-box"></div>
  </section>
  <details class="card about">
    <summary>關於、資料來源</summary>
    <p>日文練習 ${esc(info.version || '')}</p>
    <p class="muted small">字典 JMdict（EDRDG，CC BY-SA 4.0）、例句 Tatoeba（CC BY 2.0 FR）等資料的出處和授權，請看「資料來源與授權」。</p>
    <div class="q-actions wrap"><a class="btn" href="#about">資料來源與授權</a></div>
  </details>`;
  const voiceMsg = () => $('#s-voice', root) && ($('#s-voice', root).textContent = hasJaVoice() ? '' : '這台裝置找不到日文語音。iPhone：設定 → 輔助使用 → 朗讀內容 → 聲音 → 日文，下載 Kyoko 或 Otoya。Windows：設定 → 時間與語言 → 語音 → 新增語音 → 日文。');
  voiceMsg();
  setTimeout(voiceMsg, 1000);
  const save = async (patch) => {
    const cur = await store.get('settings', {});
    await store.set('settings', { ...cur, ...patch });
  };
  $('#s-new', root).onchange = (e) => save({ newPerDay: Number(e.target.value) });
  $('#s-rev', root).onchange = (e) => save({ maxReview: Number(e.target.value) });
  const range = $('#s-speed', root);
  const showSpeed = () => {
    const v = Number(range.value);
    range.style.setProperty('--p', `${(v - 0.5) * 100}%`);
    $('#s-speed-t', root).textContent = `${v} 倍${v === 1 ? '（正常）' : v < 1 ? '（比較慢）' : '（比較快）'}`;
  };
  const changeSpeed = (v) => {
    range.value = v;
    setSpeed(range.value);
    showSpeed();
    return save({ speed: Number(range.value) });
  };
  showSpeed();
  range.oninput = showSpeed;
  range.onchange = () => changeSpeed(range.value);
  root.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => changeSpeed(Number(range.value) + Number(b.dataset.sp))));
  $('#s-speed-1', root).onclick = () => changeSpeed(1);
  $('#s-listen', root).onchange = (e) => {
    setListenRate(Number(e.target.value));
    save({ listenRate: Number(e.target.value) });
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
    const name = `日文練習備份_${today()}.json`;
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
  window.JP_OFFLINE?.render();
  cloud.mount($('#cloud-box', root));
}
