// 聽力（版面和做法跟英文練習一樣）：上面選程度、選節目，下面是集數卡片；
// 按 🔊 開始播放（上方固定播放列：倒退 10 秒、速度），點標題打開逐字稿（中日對照／只看日文／中文翻譯、字大小、放大到整個畫面）。
// 每一句可以從那裡開始聽、長按日文查字；記住上次聽到哪裡。
// 資料：data/podcast/index.json、data/podcast/<節目>/<集>.json（GitHub Actions 每 2 小時更新，desktop/tools/podcast_build.py）
import * as store from './store.js';
import { rubyHtml } from './ruby.js';
import { today } from './srs.js';
import { $, $$, esc, icon, toast } from './ui.js';

// 正在播的那一集（換頁回來還在）；L＝畫面狀態
const P = { show: null, ep: null, data: null, audio: null, cur: -1, lastSave: 0, heard: 0, lastT: 0 };
const L = { sid: null, open: null, openData: null, mode: 'both', size: 18, big: false, follow: true, userScrollAt: 0 };
const fmt = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
// 更新時間改成台灣時間
const twTime = (s) => {
  const d = new Date(s.replace(/T(\d\d:\d\d)Z$/, 'T$1:00Z'));
  return isNaN(d) ? s : d.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
};
const dlabel = (d) => (d ? d.replace(/-/g, '/') : '');

export async function podIndex() {
  return store.data('podcast/index.json', { shows: [] });
}

// 程度篩選：零基礎先聽初級的比較不會挫折
const LEVELS = { beginner: ['初級', 'N5～N4'], mid: ['初級', 'N5～N4', '初中級', 'N4～N3'] };
const inLevel = (s, lv) => !LEVELS[lv] || LEVELS[lv].includes(s.level);

// ---------- 整頁 ----------
export async function renderListen(root, sid, eid) {
  const idx = (IDX = await podIndex());
  const st = await store.settings();
  Object.assign(L, { mode: st.listenMode || 'both', size: st.listenSize || 18 });
  let lv = st.listenLevel || 'beginner';
  // 從連結打開某個節目／某一集：程度篩選放寬到看得到那個節目
  const want = sid && idx.shows.find((s) => s.id === sid);
  if (want && !inLevel(want, lv)) lv = 'all';
  const shows = idx.shows.filter((s) => inLevel(s, lv));
  L.sid = want ? want.id : shows.find((s) => s.id === (P.show?.id || st.listenShow))?.id || shows[0]?.id || null;
  if (eid) L.open = eid;
  else if (P.ep && !L.open && L.sid === P.show?.id) L.open = P.ep.id;
  else if (L.open && !idx.shows.find((s) => s.id === L.sid)?.eps.some((e) => e.id === L.open)) L.open = null;
  const s = idx.shows.find((x) => x.id === L.sid);

  const pos = await store.get('listen', {});
  const last = Object.entries(pos).sort((a, b) => (b[1].at || 0) - (a[1].at || 0))[0];
  let lastHtml = '';
  if (last && !P.audio) {
    const [key, p] = last;
    const [ls, le] = key.split('/');
    const s2 = idx.shows.find((x) => x.id === ls);
    const e2 = s2?.eps.find((x) => x.id === le);
    if (e2 && !p.done) lastHtml = `<a class="lcard hl ls-cont" href="#ep/${ls}/${le}"><b>繼續聽</b><p>${esc(s2.title)}：${esc(e2.tz || e2.t)}<br><span class="muted small">上次聽到 ${fmt(p.t)}</span></p></a>`;
  }

  root.innerHTML = `<div class="m-lgroups lv-chips" role="tablist">${[['beginner', '初級'], ['mid', '初級＋初中級'], ['all', '全部']].map(([v, n]) => `<button data-lslv="${v}" aria-pressed="${lv === v}">${n}<span class="count">${idx.shows.filter((x) => inLevel(x, v)).length}</span></button>`).join('')}</div>
    <header class="page-head"><h1>聽力</h1></header>
    <p class="page-sub">適合學習者的日文 Podcast。按 🔊 開始聽，點標題看逐字稿和中文翻譯；點句子前面的 ▶ 從那句開始聽，長按日文可以查字。AI 聽寫可能有少數錯字。</p>
    ${idx.updated ? `<p class="muted small">Podcast 每 2 小時自動更新新的集數、逐字稿和中文翻譯（上次更新：${esc(twTime(idx.updated))}）。</p>` : ''}
    ${lastHtml}
    ${shows.length ? `<div class="pod-top"><label>節目<select class="pick" id="pod-feed">${shows.map((x) => `<option value="${esc(x.id)}" ${x.id === L.sid ? 'selected' : ''}>${esc(x.title)}${x.title.includes(x.level) ? '' : `（${esc(x.level)}）`}</option>`).join('')}</select></label></div>` : ''}
    <div class="pod-player hidden" id="pod-player"></div>
    <div id="pod-body">${s ? showHtml(s, pos) : '<div class="empty"><b>節目還在準備中</b>第一次自動更新完成後，這裡就會出現節目和逐字稿。</div>'}</div>
    <p class="muted small credit">節目屬於各自的製作者，App 只是播放節目公開的 RSS 音檔；逐字稿和中文翻譯由 AI 產生，僅供學習參考。</p>`;
  playerHtml();
  if (L.open) await openTr(L.open, !!eid);
}

function showHtml(s, pos) {
  return `<p class="muted pod-desc">${esc(s.zh)}${s.site ? `　<a href="${esc(s.site)}" target="_blank" rel="noopener" data-open="${esc(s.site)}">節目網站</a>` : ''}</p>
    <div class="pod-list">${s.eps.map((e) => epHtml(s, e, pos)).join('')}</div>`;
}

function epHtml(s, e, pos) {
  const p = pos[`${s.id}/${e.id}`];
  const ready = e.tr === 1;
  const badge = ready ? '<span class="pod-badge ok">AI 逐字稿＋對時＋中文</span>' : e.tr === -1 ? '<span class="pod-badge">沒有聲音</span>' : '<span class="pod-badge">AI 聽寫中</span>';
  const prog = p ? (p.done ? '<span class="pod-badge ok">✓ 聽完了</span>' : `<span class="pod-badge">聽到 ${fmt(p.t)}</span>`) : '';
  const open = L.open === e.id;
  const playing = P.ep?.id === e.id && P.show?.id === s.id;
  return `<div class="pod-ep ${open || playing ? 'on' : ''}" data-epid="${esc(e.id)}">
      <button class="icon-btn pod-play" data-ep="${esc(e.id)}" aria-label="${playing && !P.audio?.paused ? '暫停' : '播放'}"><span class="ic">${icon(playing && !P.audio?.paused ? 'pause' : 'speaker')}</span></button>
      <div class="pod-info" ${ready ? `data-tr="${esc(e.id)}" role="button" title="點一下打開逐字稿和中文翻譯"` : ''}><b>${esc(e.tz || e.t)}</b>${e.tz && e.tz !== e.t ? `<p class="pod-ja" lang="ja">${esc(e.t)}</p>` : ''}
        <span class="muted pod-meta">${dlabel(e.d)}${e.dur ? `　${fmt(e.dur)}` : ''}　${badge}${prog}<span class="pod-offl" data-offurl="${esc(e.audio || '')}"></span></span>
        ${ready ? `<span class="pod-open">${open ? '▲ 收起逐字稿' : '▼ 點標題看逐字稿和中文'}</span>` : ''}</div>
    </div>${open ? '<div class="tr-box" id="tr-box"><p class="muted">讀取逐字稿…</p></div>' : ''}`;
}

// 上方固定的播放列（跟英文練習一樣：節目名稱、播放器、倒退 10 秒、速度）
function playerHtml() {
  const box = $('#pod-player');
  if (!box) return;
  if (!P.audio) return box.classList.add('hidden');
  box.classList.remove('hidden');
  box.innerHTML = `<div class="pod-now"><b>${esc(P.ep.tz || P.ep.t)}</b><span class="muted">${esc(P.show.title)}</span></div>
    <div class="pod-ctl"><button class="btn subtle sm" data-pod="back10">倒退 10 秒</button>
    <button class="pod-pp" data-pod="pp" aria-label="${P.audio.paused ? '播放' : '暫停'}"><span class="ic">${icon(P.audio.paused ? 'play' : 'pause')}</span></button>
    <span class="pod-time" id="pod-time">${fmt(P.audio.currentTime)}</span>
    <label class="au-rate">速度<select class="pick" id="pod-rate">${[0.75, 0.85, 1, 1.1, 1.25].map((r) => `<option value="${r}" ${Math.abs(r - P.audio.playbackRate) < 0.01 ? 'selected' : ''}>${r}×</option>`).join('')}</select></label></div>`;
}

// ---------- 逐字稿 ----------
async function openTr(eid, scroll) {
  const box = $('#tr-box');
  if (!box) return;
  const d = await store.data(`podcast/${L.sid}/${eid}.json`, null);
  if (!d) return (box.innerHTML = '<p class="muted">這一集的逐字稿讀不到（沒有網路，而且還沒存到手機）。</p>');
  L.openData = d;
  renderTr();
  if (scroll) box.previousElementSibling?.scrollIntoView({ block: 'start' });
}

function renderTr() {
  const box = $('#tr-box');
  const d = L.openData;
  if (!box || !d) return;
  const isPlaying = P.data === d || (P.ep?.id === L.open && P.show?.id === L.sid);
  const dur = d.dur || P.audio?.duration || 600;
  box.className = `tr-box mode-${L.mode} ${L.big ? 'big' : ''}`;
  box.style.setProperty('--tr-size', `${L.size}px`);
  box.innerHTML = `<div class="tr-tools">
      ${L.big ? `<button class="btn sm tr-bigbtn" data-trbig>⤡ 縮小</button><button class="btn accent sm" data-trp>${isPlaying && !P.audio.paused ? '❚❚ 暫停' : '▶ 播放'}</button>` : ''}
      <button class="chip" data-trmode="both" aria-pressed="${L.mode === 'both'}">中日對照</button><button class="chip" data-trmode="ja" aria-pressed="${L.mode === 'ja'}">只看日文</button><button class="chip" data-trmode="zh" aria-pressed="${L.mode === 'zh'}">中文翻譯</button>
      <span class="tr-sep"></span>
      <button class="btn subtle sm" data-trsize="-2" aria-label="字變小">A−</button><button class="btn subtle sm" data-trsize="2" aria-label="字變大">A＋</button>
      ${L.big ? '' : '<button class="btn sm tr-bigbtn" data-trbig>⤢ 放大</button>'}
    </div>
    <div class="tr-seek"><span id="trs-cur">${isPlaying ? fmt(P.audio.currentTime) : '0:00'}</span><input type="range" id="trs-range" min="0" max="${dur}" step="0.5" value="${isPlaying ? P.audio.currentTime : 0}" aria-label="播放進度（可以拖動）"><span id="trs-dur">${fmt(dur)}</span></div>
    <button class="tr-now-fab hidden" data-trnow>回到正在唸的句子</button>
    <div class="tr-lines" id="tr-lines">${d.lines.map((l, i) => `<div class="tr-line" data-tl="${i}"><span class="tr-btns"><button class="tr-go" data-tlgo="${i}" title="從這一句開始聽" aria-label="從這一句開始聽">▶</button></span><div class="tr-ja jp" lang="ja" data-lookup>${rubyHtml(l.ja)}</div><div class="tr-zh">${l.zh ? esc(l.zh) : '<span class="muted">（翻譯準備中）</span>'}</div></div>`).join('')}</div>`;
  setSeekFill();
  P.cur = -1;
  if (isPlaying) onTime();
  $('#tr-lines')?.addEventListener('scroll', () => {
    if (Date.now() - L.progScroll < 600) return;
    L.userScrollAt = Date.now();
    $('.tr-now-fab')?.classList.toggle('hidden', !P.audio || P.audio.paused);
  }, { passive: true });
}
L.progScroll = 0;

function setSeekFill() {
  const r = $('#trs-range');
  if (r) r.style.setProperty('--p', `${(Number(r.value) / Math.max(1, Number(r.max))) * 100}%`);
}

// ---------- 播放 ----------
let IDX = null; // 聽力清單（讀過就記著，播放時不用再等，iPhone 才不會擋掉播放）
// 開始播放：先在按下去的當下就開始播（iPhone 規定要在點擊當下播放），再補其他資料
function play(sid, eid, at, url) {
  const s = IDX?.shows.find((x) => x.id === sid);
  const e = s?.eps.find((x) => x.id === eid);
  const src = url || e?.audio;
  if (P.ep?.id === eid && P.show?.id === sid && P.audio) {
    if (at !== undefined) P.audio.currentTime = at;
    P.audio.play().catch(() => toast('播放不了，請檢查網路'));
    return;
  }
  if (!src) return;
  stopAudio();
  const a = new Audio();
  a.preload = 'auto';
  a.src = src;
  a.play().catch(() => toast('播放不了，請檢查網路'));
  Object.assign(P, { show: s || { id: sid, title: '' }, ep: e || { id: eid, t: '', audio: src }, data: null, audio: a, cur: -1, lastT: 0 });
  a.addEventListener('timeupdate', onTime);
  a.addEventListener('play', syncButtons);
  a.addEventListener('pause', () => (syncButtons(), savePos()));
  a.addEventListener('ended', () => savePos(true));
  a.addEventListener('error', () => P.audio === a && a.src && toast('音檔讀不到。沒有網路時，只有已經存到手機的集數能聽（設定 → 離線使用）。', 5000));
  playerHtml();
  syncButtons();
  (async () => {
    if (!s) {
      IDX = await podIndex();
      const s2 = IDX.shows.find((x) => x.id === sid);
      const e2 = s2?.eps.find((x) => x.id === eid);
      if (P.audio === a && s2 && e2) Object.assign(P, { show: s2, ep: e2 });
    }
    const d = (L.open === eid && L.openData) || (await store.data(`podcast/${sid}/${eid}.json`, null));
    if (P.audio !== a) return;
    P.data = d;
    const st = await store.settings();
    a.playbackRate = st.listenRate || 1;
    const pos = (await store.get('listen', {}))[`${sid}/${eid}`];
    const start = at !== undefined ? at : pos?.t && !pos.done ? pos.t : 0;
    if (start) {
      if (a.readyState >= 1) a.currentTime = start;
      else a.addEventListener('loadedmetadata', () => (a.currentTime = start), { once: true });
      if (at === undefined) toast(`從上次聽到的 ${fmt(start)} 繼續`);
    }
    playerHtml();
    syncButtons();
  })();
}

// 首頁「今日任務」：直接接著聽上次沒聽完的那一集（在點擊當下就開始播）
export function resumeListen(sid, eid, url) {
  play(sid, eid, undefined, url);
}

// 影片頁開始播 YouTube 時，先把聽力的聲音暫停（不清掉，回聽力還能接著聽）
export function pauseListen() {
  if (P.audio && !P.audio.paused) {
    savePos();
    P.audio.pause();
    syncButtons();
  }
}

function stopAudio() {
  if (!P.audio) return;
  savePos();
  P.audio.pause();
  P.audio.removeAttribute('src');
  P.audio.load();
  Object.assign(P, { audio: null, ep: null, show: null, data: null, cur: -1 });
}

function syncButtons() {
  const on = P.audio && !P.audio.paused;
  $$('.pod-play').forEach((b) => {
    const me = P.ep && b.dataset.ep === P.ep.id && L.sid === P.show?.id;
    b.innerHTML = `<span class="ic">${icon(me && on ? 'pause' : 'speaker')}</span>`;
    b.setAttribute('aria-label', me && on ? '暫停' : '播放');
    b.closest('.pod-ep')?.classList.toggle('on', me || b.dataset.ep === L.open);
  });
  const pp = $('[data-pod="pp"]');
  if (pp) (pp.innerHTML = `<span class="ic">${icon(on ? 'pause' : 'play')}</span>`), pp.setAttribute('aria-label', on ? '暫停' : '播放');
  const trp = $('[data-trp]');
  if (trp) trp.textContent = on && P.ep?.id === L.open ? '❚❚ 暫停' : '▶ 播放';
  if (!on) $('.tr-now-fab')?.classList.add('hidden');
}

function onTime() {
  const a = P.audio;
  if (!a) return;
  const t = a.currentTime;
  const tm = $('#pod-time');
  if (tm) tm.textContent = fmt(t);
  // 累計聽的時間（首頁今日任務：聽 5 分鐘以上算完成）
  if (!a.paused && t > P.lastT && t - P.lastT < 2) P.heard += t - P.lastT;
  P.lastT = t;
  if (Date.now() - P.lastSave > 5000) savePos();
  // 逐字稿：打開的是正在播的這一集才跟著動
  if (!(P.ep?.id === L.open && P.show?.id === L.sid) || !P.data) return;
  const r = $('#trs-range');
  if (r && !r.matches(':active')) {
    if (a.duration && Number(r.max) !== Math.floor(a.duration)) (r.max = a.duration), ($('#trs-dur').textContent = fmt(a.duration));
    r.value = t;
    setSeekFill();
  }
  const c = $('#trs-cur');
  if (c) c.textContent = fmt(t);
  const lines = P.data.lines;
  let i = P.cur;
  if (i < 0 || t < lines[i].s || (lines[i + 1] && t >= lines[i + 1].s)) i = lines.findIndex((l, k) => t >= l.s && (!lines[k + 1] || t < lines[k + 1].s));
  if (i !== P.cur) {
    $$('.tr-line.now').forEach((x) => x.classList.remove('now'));
    const el = document.querySelector(`.tr-line[data-tl="${i}"]`);
    el?.classList.add('now');
    P.cur = i;
    // 自己往上往下看的時候先不跟著捲（8 秒後恢復），右下角有「回到正在唸的句子」
    if (el && Date.now() - L.userScrollAt > 8000 && !document.getSelection()?.toString()) scrollToLine(el);
  }
}

function scrollToLine(el) {
  const box = $('#tr-lines');
  if (!box || !el) return;
  L.progScroll = Date.now();
  box.scrollTo({ top: el.offsetTop - box.offsetTop - box.clientHeight / 3, behavior: 'smooth' });
  $('.tr-now-fab')?.classList.add('hidden');
}

async function savePos(done = false) {
  if (!P.audio || !P.ep) return;
  const t = Math.floor(P.audio.currentTime);
  const key = `${P.show.id}/${P.ep.id}`;
  const heard = P.heard;
  P.lastSave = Date.now();
  P.heard = 0;
  const pos = await store.get('listen', {});
  const old = pos[key] || {};
  pos[key] = { t, at: Date.now(), done: done || old.done || false };
  // 只留最近 60 集的紀錄
  const keys = Object.keys(pos).sort((a, b) => (pos[b].at || 0) - (pos[a].at || 0));
  for (const k of keys.slice(60)) delete pos[k];
  await store.set('listen', pos);
  if (heard >= 1) {
    const log = await store.get('log', {});
    const d = (log[today()] ||= {});
    d.listen = Math.round((d.listen || 0) + heard);
    await store.set('log', log);
  }
}

async function setSetting(k, v) {
  const s = await store.get('settings', {});
  await store.set('settings', { ...s, [k]: v });
}

// 卡片上標「已存手機」（離線下載，web_offline.js）
async function markOffline() {
  if (!window.JP_OFFLINE) return;
  for (const el of $$('.pod-offl[data-offurl]')) {
    if (el.dataset.offurl && (await window.JP_OFFLINE.hasAudio(el.dataset.offurl))) el.innerHTML = '<span class="pod-badge ok">✓ 已存手機</span>';
  }
}

// ---------- 點擊 ----------
export async function listenClick(e, root) {
  const lvb = e.target.closest('[data-lslv]');
  if (lvb) {
    await setSetting('listenLevel', lvb.dataset.lslv);
    L.open = null;
    await renderListen(root);
    markOffline();
    return true;
  }
  const pl = e.target.closest('[data-ep]');
  if (pl) {
    const me = P.ep?.id === pl.dataset.ep && P.show?.id === L.sid;
    if (me && !P.audio.paused) P.audio.pause();
    else await play(L.sid, pl.dataset.ep);
    return true;
  }
  const tr = e.target.closest('[data-tr]');
  if (tr && !e.target.closest('a')) {
    const id = tr.dataset.tr;
    L.open = L.open === id ? null : id;
    L.openData = null;
    const idx = await podIndex();
    const s = idx.shows.find((x) => x.id === L.sid);
    $('#pod-body').innerHTML = showHtml(s, await store.get('listen', {}));
    markOffline();
    if (L.open) await openTr(L.open, true);
    syncButtons();
    return true;
  }
  const pod = e.target.closest('[data-pod]');
  if (pod && P.audio) {
    if (pod.dataset.pod === 'back10') P.audio.currentTime = Math.max(0, P.audio.currentTime - 10);
    if (pod.dataset.pod === 'pp') P.audio.paused ? P.audio.play().catch(() => toast('播放不了，請檢查網路')) : P.audio.pause();
    return true;
  }
  const go = e.target.closest('[data-tlgo]');
  if (go && L.openData) {
    const t = L.openData.lines[Number(go.dataset.tlgo)].s;
    L.userScrollAt = 0;
    await play(L.sid, L.open, t);
    return true;
  }
  if (e.target.closest('[data-trp]')) {
    if (P.ep?.id === L.open && P.audio && !P.audio.paused) P.audio.pause();
    else await play(L.sid, L.open);
    return true;
  }
  const md = e.target.closest('[data-trmode]');
  if (md) {
    L.mode = md.dataset.trmode;
    await setSetting('listenMode', L.mode);
    renderTr();
    return true;
  }
  const sz = e.target.closest('[data-trsize]');
  if (sz) {
    L.size = Math.min(28, Math.max(14, L.size + Number(sz.dataset.trsize)));
    await setSetting('listenSize', L.size);
    $('#tr-box')?.style.setProperty('--tr-size', `${L.size}px`);
    return true;
  }
  if (e.target.closest('[data-trbig]')) {
    L.big = !L.big;
    renderTr();
    if (P.cur >= 0) scrollToLine(document.querySelector(`.tr-line[data-tl="${P.cur}"]`));
    return true;
  }
  if (e.target.closest('[data-trnow]')) {
    L.userScrollAt = 0;
    scrollToLine(document.querySelector('.tr-line.now'));
    return true;
  }
  return false;
}

// 選節目、拖動進度、改速度
export async function listenChange(e, root) {
  if (e.target.id === 'pod-feed') {
    L.sid = e.target.value;
    L.open = null;
    L.openData = null;
    await setSetting('listenShow', L.sid);
    const idx = await podIndex();
    $('#pod-body', root).innerHTML = showHtml(idx.shows.find((x) => x.id === L.sid), await store.get('listen', {}));
    markOffline();
    syncButtons();
    return true;
  }
  if (e.target.id === 'pod-rate' && P.audio) {
    P.audio.playbackRate = Number(e.target.value);
    await setSetting('listenRate', Number(e.target.value));
    return true;
  }
  return false;
}
export function listenInput(e) {
  if (e.target.id !== 'trs-range') return false;
  setSeekFill();
  $('#trs-cur').textContent = fmt(Number(e.target.value));
  if (P.audio && P.ep?.id === L.open) P.audio.currentTime = Number(e.target.value);
  return true;
}

// ---------- 換到別的頁面：繼續播放，最上面留一條播放列（跟英文練習一樣） ----------
// 暫停／繼續、回到聽力、✕ 關閉（停止播放）；手機上往上滑也可以關閉
const mp = document.createElement('div');
mp.id = 'mini-player';
mp.className = 'hidden';
mp.innerHTML = '<button class="mp-play" aria-label="暫停">❚❚</button><div class="mp-t"><b></b><span></span></div><button class="mp-back">回到聽力</button><button class="mp-close" aria-label="關閉播放列（停止播放）">✕</button>';
document.body.append(mp);
const onListenPage = () => ['listen', 'show', 'ep'].includes($('#view')?.dataset.page);
function tickMini() {
  const a = P.audio;
  const show = !!a && !onListenPage() && (a.currentTime > 0 || !a.paused) && !a.ended;
  mp.classList.toggle('hidden', !show);
  document.body.classList.toggle('has-mini', show);
  if (!show) return;
  mp.querySelector('b').textContent = P.ep.tz || P.ep.t;
  mp.querySelector('span').textContent = `${P.show.title}　${fmt(a.currentTime)}${a.duration ? ` / ${fmt(a.duration)}` : ''}${a.paused ? '　已暫停' : ''}`;
  const pb = mp.querySelector('.mp-play');
  pb.textContent = a.paused ? '▶' : '❚❚';
  pb.setAttribute('aria-label', a.paused ? '繼續播放' : '暫停');
}
setInterval(tickMini, 500);
mp.addEventListener('click', (e) => {
  const a = P.audio;
  if (e.target.closest('.mp-play') && a) a.paused ? a.play().catch(() => toast('播放不了，請檢查網路')) : a.pause();
  if (e.target.closest('.mp-close')) stopAudio();
  if (e.target.closest('.mp-back') && P.ep) location.hash = `#ep/${P.show.id}/${P.ep.id}`;
  tickMini();
});
let sy = null;
mp.addEventListener('touchstart', (e) => (sy = e.touches[0].clientY), { passive: true });
mp.addEventListener('touchmove', (e) => {
  if (sy == null) return;
  const dy = e.touches[0].clientY - sy;
  mp.style.transform = dy < 0 ? `translateY(${dy}px)` : '';
  mp.style.opacity = dy < 0 ? String(Math.max(0.2, 1 + dy / 80)) : '';
}, { passive: true });
mp.addEventListener('touchend', (e) => {
  const dy = (e.changedTouches[0]?.clientY ?? sy) - sy;
  sy = null;
  mp.style.transform = '';
  mp.style.opacity = '';
  if (dy < -40) stopAudio(), tickMini();
});

// 換頁時：記住聽到哪裡（不停止播放）；放大的逐字稿收起來
export function leaveListen() {
  L.big = false;
  savePos();
  setTimeout(tickMini, 0);
}
export const afterListenRender = () => (tickMini(), markOffline());
