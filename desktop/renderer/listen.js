// 聽力（版面和做法跟英文練習一樣）：上面選程度、左右滑選節目，下面是集數；
// 點一集（或按播放）整頁打開：逐字稿的大按鈕一排（中日對照／只看日文／中文翻譯、全螢幕、字大小），播放器固定在下面。
// 每一句可以從那裡開始聽、長按日文查字；記住上次聽到哪裡。
// 資料：data/podcast/index.json、data/podcast/<節目>/<集>.json（GitHub Actions 每小時更新，desktop/tools/podcast_build.py）
import * as store from './store.js';
import { rubyHtml } from './ruby.js';
import { today } from './srs.js';
import { $, $$, esc, icon, toast } from './ui.js';

// 正在播的那一集（換頁回來還在）；L＝畫面狀態
const P = { show: null, ep: null, data: null, audio: null, cur: -1, ready: false, lastSave: 0, heard: 0, lastT: 0 };
const L = { sid: null, open: null, openData: null, mode: 'both', size: 18, big: false, userScrollAt: 0, progScroll: 0 };
const fmt = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
// 更新時間改成台灣時間
const twTime = (s) => {
  const d = new Date(s.replace(/T(\d\d:\d\d)Z$/, 'T$1:00Z'));
  return isNaN(d) ? s : d.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
};
// 節目的播放速度（播放器和設定頁共用）
export const LISTEN_RATES = [0.6, 0.75, 0.85, 1, 1.1, 1.25, 1.5];
const dlabel = (d) => (d ? d.replace(/-/g, '/') : '');

export async function podIndex() {
  return store.data('podcast/index.json', { shows: [] });
}

// 節目封面小圖（podcast_covers.py 縮好的）；還沒有圖或載不到就顯示耳機圖示
let COV = {};
const noCover = (cls) => `<span class="cov ${cls}" aria-hidden="true"><span class="ic">${icon('headphones')}</span></span>`;
const cover = (id, cls) => (COV[id]?.f ? `<img class="cov ${cls}" loading="lazy" alt="" src="data/podcast/covers/${esc(COV[id].f)}">` : noCover(cls));
document.addEventListener('error', (e) => {
  if (e.target.matches?.('img.cov')) e.target.outerHTML = noCover(e.target.className.replace('cov ', ''));
}, true);

// 程度篩選：零基礎先聽初級的比較不會挫折
const LEVELS = { beginner: ['初級', 'N5～N4'], mid: ['初級', 'N5～N4', '初中級', 'N4～N3'] };
const inLevel = (s, lv) => !LEVELS[lv] || LEVELS[lv].includes(s.level);

// ---------- 節目頁：程度 → 左右滑的節目列 → 集數；點一集就整頁打開那一集 ----------
export async function renderListen(root, sid, eid) {
  const idx = (IDX = await podIndex());
  COV = (await store.data('podcast/covers.json', {})) || {};
  const st = await store.settings();
  Object.assign(L, { mode: st.listenMode || 'both', size: st.listenSize || 18 });
  const pos = await store.get('listen', {});
  const ps = sid && eid && idx.shows.find((s) => s.id === sid);
  const pe = ps?.eps.find((e) => e.id === eid);
  if (pe) return renderEp(root, ps, pe, pos);
  L.open = null;
  L.openData = null;
  L.big = false; // 全螢幕時按返回回到清單，下一集不要一打開就全螢幕

  let lv = st.listenLevel || 'beginner';
  // 上次看的節目、從連結打開的節目：程度放寬到看得到它
  const want = idx.shows.find((s) => s.id === (sid || L.sid || st.listenShow));
  if (want && !inLevel(want, lv)) lv = 'all';
  const shows = idx.shows.filter((s) => inLevel(s, lv));
  L.sid = want?.id || shows[0]?.id || null;
  const s = idx.shows.find((x) => x.id === L.sid);
  const old = $('.pod-strip', root)?.scrollLeft ?? L.stripX;

  root.innerHTML = `<header class="page-head"><h1>聽力</h1></header>
    <div class="m-lgroups lv-chips" role="group" aria-label="程度">${[['beginner', '初級'], ['mid', '初級＋初中級'], ['all', '全部']].map(([v, n]) => `<button data-lslv="${v}" aria-pressed="${lv === v}">${n}<span class="count">${idx.shows.filter((x) => inLevel(x, v)).length}</span></button>`).join('')}</div>
    ${shows.length ? `<div class="m-lgroups pod-strip" role="group" aria-label="選擇節目（可以左右滑）">${shows.map((x) => `<button data-podf="${esc(x.id)}" aria-pressed="${x.id === L.sid}">${cover(x.id, 'cov-s')}<span class="cn"><b>${esc(x.title.replace(/（.*?）|【.*?】/g, ''))}</b><small>${esc(x.level)}</small></span></button>`).join('')}</div>` : ''}
    ${s ? `${resumeHtml(idx, s, pos)}
    <section class="card pod-head"><div class="pod-head-t">${cover(s.id, 'cov-l')}<div><h2>${esc(s.title)}</h2><p class="vid-meta"><span>${esc(s.level)}</span><span>${s.eps.length} 集</span></p></div></div><p class="pod-desc">${esc(s.zh)}</p>${s.site ? `<a class="btn sm" href="${esc(s.site)}" target="_blank" rel="noopener" data-open="${esc(s.site)}">節目網站</a>` : ''}</section>
    <div class="pod-player hidden" id="pod-player"></div>
    <div class="pod-list">${s.eps.map((e) => epHtml(s, e, pos)).join('')}</div>` : '<div class="empty"><b>節目還在準備中</b>第一次自動更新完成後，這裡就會出現節目和逐字稿。</div>'}
    <p class="muted small credit">${idx.updated ? `上次更新：${esc(twTime(idx.updated))}。` : ''}節目屬於各自的製作者，App 只播放節目公開的 RSS 音檔；逐字稿和中文由 AI 產生，可能有少數錯字。</p>`;
  playerHtml();
  const strip = $('.pod-strip', root);
  if (strip) {
    strip.scrollLeft = old || 0;
    const on = $('[aria-pressed="true"]', strip);
    if (on && (on.offsetLeft < strip.scrollLeft || on.offsetLeft + on.offsetWidth > strip.scrollLeft + strip.clientWidth)) strip.scrollLeft = Math.max(0, on.offsetLeft - strip.offsetLeft - 12);
    strip.onscroll = () => (L.stripX = strip.scrollLeft);
  }
}

// 「這個節目上次聽到…」：先找這個節目最近沒聽完的，沒有的話放最近聽的那一集
function resumeHtml(idx, s, pos) {
  const list = Object.entries(pos).filter(([, p]) => p.t > 5 && !p.done).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  const mine = list.find(([k]) => k.startsWith(s.id + '/'));
  const [key, p] = mine || list[0] || [];
  if (!key || (P.audio && key === `${P.show.id}/${P.ep.id}`)) return '';
  const [si, ei] = key.split('/');
  const e = idx.shows.find((x) => x.id === si)?.eps.find((x) => x.id === ei);
  if (!e) return '';
  return `<a class="lp-card" href="#ep/${si}/${ei}" data-resume="${esc(si)}/${esc(ei)}" data-audio="${esc(e.audio || '')}">${cover(si, 'cov-m')}<span><small>${mine ? '這個節目' : ''}上次聽到 ${fmt(p.t)}</small><b>${esc(e.tz || e.t)}</b></span><i>繼續聽</i></a>`;
}

const badges = (s, e, pos) => {
  const p = pos[`${s.id}/${e.id}`];
  const tr = e.tr === 1 ? '<span class="pod-badge ok">逐字稿＋中文</span>' : e.tr === -1 ? '<span class="pod-badge">沒有聲音</span>' : '<span class="pod-badge">AI 聽寫中</span>';
  const prog = p ? (p.done ? '<span class="pod-badge ok">✓ 聽完了</span>' : `<span class="pod-badge">聽到 ${fmt(p.t)}</span>`) : '';
  return `${dlabel(e.d)}${e.dur ? `　${fmt(e.dur)}` : ''}　${tr}${prog}<span class="pod-offl" data-offurl="${esc(e.audio || '')}"></span>`;
};
const isNow = (s, e) => P.ep?.id === e.id && P.show?.id === s.id;

function epHtml(s, e, pos) {
  const on = isNow(s, e);
  return `<div class="pod-ep ${on ? 'on' : ''}">
      <button class="pod-play" data-ep="${esc(e.id)}" aria-label="${on && !P.audio?.paused ? '暫停' : '播放'}">${cover(s.id, 'cov-ep')}<span class="ic">${icon(on && !P.audio?.paused ? 'pause' : 'play')}</span></button>
      <a class="pod-info" href="#ep/${esc(s.id)}/${esc(e.id)}"><b>${esc(e.tz || e.t)}</b>${e.tz && e.tz !== e.t ? `<span class="pod-ja" lang="ja">${esc(e.t)}</span>` : ''}
        <span class="muted pod-meta">${badges(s, e, pos)}</span></a>
    </div>`;
}

// ---------- 一集一頁：返回、標題、播放、逐字稿、底下固定的播放器（跟英文練習一樣） ----------
async function renderEp(root, s, e, pos) {
  if (L.open !== e.id) (L.toolX = 0), (L.big = false);
  L.sid = s.id;
  L.open = e.id;
  L.openData = null;
  setSetting('listenShow', s.id);
  root.innerHTML = `<a class="btn ep-back" href="#listen"><span class="ic">${icon('back')}</span><span>${esc(s.title.replace(/（.*?）/g, ''))}</span></a>
    <div class="ep-top">${cover(s.id, 'cov-l')}<h1 class="ep-title">${esc(e.tz || e.t)}</h1></div>${e.tz && e.tz !== e.t ? `<p class="pod-ja jp" lang="ja" data-lookup>${esc(e.t)}</p>` : ''}
    <p class="muted pod-meta">${badges(s, e, pos)}</p>
    <div class="ep-actions"><button class="btn accent big ep-play" data-ep="${esc(e.id)}"></button></div>
    <div class="tr-box" id="tr-box"><p class="muted">${e.tr === 1 ? '讀取逐字稿…' : e.tr === -1 ? '這一集沒有聲音。' : '這一集 AI 還在聽寫，逐字稿好了就會出現在這裡；現在可以先聽。'}</p></div>
    <div class="pod-player ep-sticky hidden" id="pod-player"></div>`;
  playerHtml();
  syncButtons();
  if (e.tr === 1) await openTr(e.id);
}

// 播放器（節目名稱、倒退 10 秒、播放／暫停、速度）；點名稱打開那一集
function playerHtml() {
  const box = $('#pod-player');
  if (!box) return;
  if (!P.audio) return box.classList.add('hidden');
  box.classList.remove('hidden');
  box.innerHTML = `<a class="pod-now" href="#ep/${esc(P.show.id)}/${esc(P.ep.id)}"><b>${esc(P.ep.tz || P.ep.t)}</b></a>
    <div class="pod-ctl"><button class="btn" data-pod="back10">倒退 10 秒</button>
    <button class="pod-pp" data-pod="pp" aria-label="${P.audio.paused ? '播放' : '暫停'}"><span class="ic">${icon(P.audio.paused ? 'play' : 'pause')}</span></button>
    <span class="pod-time" id="pod-time">${fmt(P.audio.currentTime)}</span>
    <label class="au-rate">速度<select class="pick" id="pod-rate">${LISTEN_RATES.map((r) => `<option value="${r}" ${Math.abs(r - P.audio.playbackRate) < 0.01 ? 'selected' : ''}>${r}×</option>`).join('')}</select></label></div>`;
}

// ---------- 逐字稿 ----------
async function openTr(eid) {
  const box = $('#tr-box');
  if (!box) return;
  const d = await store.data(`podcast/${L.sid}/${eid}.json`, null);
  if (L.open !== eid) return; // 讀取時已經換到別集
  if (!d) return (box.innerHTML = '<p class="muted">這一集的逐字稿讀不到（沒有網路，而且還沒存到手機）。</p>');
  L.openData = d;
  renderTr();
}

// 逐字稿的大按鈕：一排、可以左右滑；重畫時停在原來滑到的位置
const trTool = (attr, ic, text, cls = '') => `<button class="rd-tool ${cls}" ${attr}><span class="ic">${ic}</span><span>${text}</span></button>`;

function renderTr() {
  const box = $('#tr-box');
  const d = L.openData;
  if (!box || !d) return;
  const isPlaying = P.data === d || (P.ep?.id === L.open && P.show?.id === L.sid);
  const dur = d.dur || P.audio?.duration || 600;
  box.className = `tr-box mode-${L.mode} ${L.big ? 'big' : ''}`;
  box.style.setProperty('--tr-size', `${L.size}px`);
  box.innerHTML = `<div class="tr-tools">
      ${L.big ? trTool('data-trp', '', '', 'play') + trTool('data-trback', icon('back'), '倒退 10 秒') : ''}
      ${[['both', '中日對照', 'あ中'], ['ja', '只看日文', 'あ'], ['zh', '中文翻譯', '中']].map(([k, n, g]) => trTool(`data-trmode="${k}" aria-pressed="${L.mode === k}"`, `<i>${g}</i>`, n, L.mode === k ? 'on' : '')).join('')}
      ${trTool('data-trbig', icon(L.big ? 'shrink' : 'expand'), L.big ? '縮小' : '全螢幕')}
      ${trTool('data-trsize="2" aria-label="字變大"', '<i>A＋</i>', '字放大')}${trTool('data-trsize="-2" aria-label="字變小"', '<i>A−</i>', '字縮小')}
    </div>
    <div class="tr-seek"><span id="trs-cur">${isPlaying ? fmt(P.audio.currentTime) : '0:00'}</span><input type="range" id="trs-range" min="0" max="${dur}" step="0.5" value="${isPlaying ? P.audio.currentTime : 0}" aria-label="播放進度（可以拖動）"><span id="trs-dur">${fmt(dur)}</span></div>
    <button class="tr-now-fab hidden" data-trnow>回到正在唸的句子</button>
    <div class="tr-lines" id="tr-lines">${d.lines.map((l, i) => `<div class="tr-line" data-tl="${i}"><span class="tr-btns"><button class="tr-go" data-tlgo="${i}" title="從這一句開始聽" aria-label="從這一句開始聽">▶</button></span><div class="tr-ja jp" lang="ja" data-lookup>${rubyHtml(l.ja)}</div><div class="tr-zh">${l.zh ? esc(l.zh) : '<span class="muted">（翻譯準備中）</span>'}</div></div>`).join('')}</div>`;
  setSeekFill();
  const tools = $('.tr-tools', box);
  tools.scrollLeft = L.toolX || 0;
  tools.onscroll = () => (L.toolX = tools.scrollLeft);
  syncButtons();
  P.cur = -1;
  if (isPlaying) onTime();
  $('#tr-lines')?.addEventListener('scroll', () => {
    if (Date.now() - L.progScroll < 600) return;
    L.userScrollAt = Date.now();
    $('.tr-now-fab')?.classList.toggle('hidden', !P.audio || P.audio.paused);
  }, { passive: true });
}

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
  Object.assign(P, { show: s || { id: sid, title: '' }, ep: e || { id: eid, t: '', audio: src }, data: null, audio: a, cur: -1, ready: false, lastT: 0, at: Date.now() });
  a.addEventListener('timeupdate', onTime);
  a.addEventListener('play', () => {
    P.at = Date.now();
    syncButtons();
    dispatchEvent(new Event('jp-listen-play')); // 影片先暫停（app.js 接）
  });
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
    const begin = () => {
      if (start) a.currentTime = start;
      if (P.audio === a) P.ready = true;
    };
    if (a.readyState >= 1) begin();
    else a.addEventListener('loadedmetadata', begin, { once: true });
    if (start) {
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
  $$('.pod-play, .ep-play').forEach((b) => {
    const me = P.ep && b.dataset.ep === P.ep.id && L.sid === P.show?.id;
    const text = me && on ? '暫停' : '播放';
    const ic = icon(me && on ? 'pause' : 'play');
    if (b.classList.contains('ep-play')) b.innerHTML = `<span class="ic">${ic}</span>${me && on ? '暫停' : me ? '繼續播放' : '播放這一集'}`;
    else b.lastElementChild.innerHTML = ic; // 清單上的按鈕：封面留著，只換最後面的播放圖示
    b.setAttribute('aria-label', text);
    b.closest('.pod-ep')?.classList.toggle('on', !!me);
  });
  const pp = $('[data-pod="pp"]');
  if (pp) (pp.innerHTML = `<span class="ic">${icon(on ? 'pause' : 'play')}</span>`), pp.setAttribute('aria-label', on ? '暫停' : '播放');
  const trp = $('[data-trp]');
  if (trp) {
    const go = on && P.ep?.id === L.open;
    trp.innerHTML = `<span class="ic">${icon(go ? 'pause' : 'play')}</span><span>${go ? '暫停' : '播放'}</span>`;
  }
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
  if (!P.audio || !P.ep || !P.ready) return; // 還沒跳到上次的位置前不能存，不然「上次聽到」會被蓋成 0
  const t = Math.floor(P.audio.currentTime);
  const key = `${P.show.id}/${P.ep.id}`;
  const heard = P.heard;
  P.lastSave = Date.now();
  P.heard = 0;
  const pos = await store.get('listen', {});
  const old = pos[key] || {};
  pos[key] = { t, at: Date.now(), done: done || old.done || false };
  // 只留最近 300 集的紀錄
  const keys = Object.keys(pos).sort((a, b) => (pos[b].at || 0) - (pos[a].at || 0));
  for (const k of keys.slice(300)) delete pos[k];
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
export async function markOffline() {
  if (!window.JP_OFFLINE) return;
  for (const el of $$('.pod-offl[data-offurl]')) {
    if (el.dataset.offurl && (await window.JP_OFFLINE.hasAudio(el.dataset.offurl))) el.innerHTML = '<span class="pod-badge ok">✓ 已存手機</span>';
  }
}

// ---------- 點擊 ----------
export async function listenClick(e, root) {
  const lvb = e.target.closest('[data-lslv]');
  if (lvb) {
    const lv = lvb.dataset.lslv;
    await setSetting('listenLevel', lv);
    const cur = IDX?.shows.find((x) => x.id === L.sid);
    if (cur && !inLevel(cur, lv)) await setSetting('listenShow', (L.sid = IDX.shows.find((x) => inLevel(x, lv))?.id));
    await renderListen(root);
    markOffline();
    return true;
  }
  const pf = e.target.closest('[data-podf]');
  if (pf) {
    L.sid = pf.dataset.podf;
    await setSetting('listenShow', L.sid);
    await renderListen(root);
    markOffline();
    return true;
  }
  const pl = e.target.closest('[data-ep]');
  if (pl) {
    const me = P.ep?.id === pl.dataset.ep && P.show?.id === L.sid;
    if (me && !P.audio.paused) P.audio.pause();
    else {
      play(L.sid, pl.dataset.ep);
      if (L.open !== pl.dataset.ep) location.hash = `#ep/${L.sid}/${pl.dataset.ep}`; // 播放就打開那一集和逐字稿
    }
    return true;
  }
  const pod = e.target.closest('[data-pod]');
  if (pod && P.audio) {
    if (pod.dataset.pod === 'back10') P.audio.currentTime = Math.max(0, P.audio.currentTime - 10);
    if (pod.dataset.pod === 'pp') P.audio.paused ? P.audio.play().catch(() => toast('播放不了，請檢查網路')) : P.audio.pause();
    return true;
  }
  if (e.target.closest('[data-trback]')) {
    if (P.audio && P.ep?.id === L.open) P.audio.currentTime = Math.max(0, P.audio.currentTime - 10);
    return true;
  }
  const go = e.target.closest('[data-tlgo]');
  if (go && L.openData) {
    const t = L.openData.lines[Number(go.dataset.tlgo)].s;
    L.userScrollAt = 0;
    play(L.sid, L.open, t);
    return true;
  }
  if (e.target.closest('[data-trp]')) {
    if (P.ep?.id === L.open && P.audio && !P.audio.paused) P.audio.pause();
    else play(L.sid, L.open);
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
    L.toolX = 0;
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

/** 設定頁改了節目速度：正在播的馬上變 */
export const setListenRate = (r) => P.audio && (P.audio.playbackRate = r);

// 拖動進度、改速度
export async function listenChange(e) {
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

// ---------- 播放列（nowplaying.js）要的資料和動作 ----------
const onListenPage = () => ['listen', 'show', 'ep'].includes($('#view')?.dataset.page);
export const listenNow = {
  info() {
    const a = P.audio;
    if (!a || a.ended || (a.paused && !a.currentTime)) return null;
    return { p: { title: P.ep.tz || P.ep.t }, at: P.at, video: false, t: a.currentTime, dur: a.duration, paused: a.paused, here: onListenPage() };
  },
  toggle: () => (P.audio.paused ? P.audio.play().catch(() => toast('播放不了，請檢查網路')) : P.audio.pause()),
  close: stopAudio,
  back: () => (location.hash = `#ep/${P.show.id}/${P.ep.id}`),
};

// 換頁時：記住聽到哪裡（不停止播放）；全螢幕的逐字稿收起來
export function leaveListen() {
  L.big = false;
  savePos();
}
