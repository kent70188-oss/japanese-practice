// 聽力（做法跟英文練習一樣）：Podcast＋AI 逐字稿、對時、中文翻譯
// 每一句可以點播、長按查字；可以下載到手機離線聽；記住上次聽到哪裡
// 資料：data/podcast/index.json、data/podcast/<節目>/<集>.json（GitHub Actions 每 2 小時更新，desktop/tools/podcast_build.py）
import * as store from './store.js';
import { rubyHtml } from './ruby.js';
import { today } from './srs.js';
import { $, $$, esc, icon, toast } from './ui.js';

const OFF = 'jp-offline';
const P = { show: null, ep: null, data: null, audio: null, cur: -1, follow: true, lastSave: 0, heard: 0, lastT: 0 };
const fmt = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
// 更新時間改成台灣時間
const twTime = (s) => {
  const d = new Date(s.replace(/T(\d\d:\d\d)Z$/, 'T$1:00Z'));
  return isNaN(d) ? s : d.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
};
const dlabel = (d) => (d ? d.slice(5).replace('-', '/') : '');

export async function podIndex() {
  return store.data('podcast/index.json', { shows: [] });
}
const canOffline = () => window.JP_WEB && 'caches' in window;
async function offlineSet() {
  if (!canOffline()) return new Set();
  const c = await caches.open(OFF);
  return new Set((await c.keys()).map((r) => r.url));
}

// ---------- 節目列表 ----------
// 程度篩選：零基礎先聽初級的比較不會挫折
const LEVELS = { beginner: ['初級', 'N5～N4'], mid: ['初級', 'N5～N4', '初中級', 'N4～N3'] };
export async function renderListen(root) {
  const idx = await podIndex();
  const lv = (await store.settings()).listenLevel || 'beginner';
  const shows = idx.shows.filter((s) => !LEVELS[lv] || LEVELS[lv].includes(s.level));
  const pos = await store.get('listen', {});
  const last = Object.entries(pos).sort((a, b) => (b[1].at || 0) - (a[1].at || 0))[0];
  let lastHtml = '';
  if (last) {
    const [key, p] = last;
    const [sid, eid] = key.split('/');
    const s = idx.shows.find((x) => x.id === sid);
    const e = s?.eps.find((x) => x.id === eid);
    if (e && !p.done) lastHtml = `<a class="lcard hl" style="display:block;color:inherit;text-decoration:none" href="#ep/${sid}/${eid}"><b>繼續聽</b><p>${esc(s.title)}：${esc(e.tz || e.t)}<br><span class="muted small">上次聽到 ${fmt(p.t)}</span></p></a>`;
  }
  root.innerHTML = `<header class="page-head"><h1>聽力</h1></header>
    <p class="page-sub">適合學習者的日文 Podcast。每一集都有 AI 聽寫的日文逐字稿和中文翻譯，點句子就從那裡播，長按日文可以查字。AI 聽寫可能有少數錯字。</p>
    ${lastHtml}
    <div class="seg" role="tablist">${[['beginner', '初級'], ['mid', '初級＋初中級'], ['all', '全部']].map(([v, n]) => `<button data-lslv="${v}" aria-selected="${lv === v}">${n}<span class="count">${idx.shows.filter((s) => !LEVELS[v] || LEVELS[v].includes(s.level)).length}</span></button>`).join('')}</div>
    ${shows.length ? shows.map((s) => {
      const ready = s.eps.filter((e) => e.tr === 1);
      return `<section class="lesson-group"><h2>${esc(s.title)} <span class="tag soft">${esc(s.level)}</span></h2><p class="muted small">${esc(s.zh)}</p>
        <ul class="lesson-list">${ready.slice(0, 3).map((e) => epRow(s, e, pos)).join('') || '<li><span class="muted small" style="padding:10px 14px;display:block">AI 正在聽寫最新的集數，晚一點再來看。</span></li>'}</ul>
        ${s.eps.length > 3 ? `<p><a class="btn subtle sm" href="#show/${s.id}">全部 ${s.eps.length} 集 →</a></p>` : ''}</section>`;
    }).join('') : '<div class="empty"><b>節目還在準備中</b>第一次自動更新完成後，這裡就會出現節目和逐字稿。</div>'}
    <p class="muted small credit">節目屬於各自的製作者，App 只是播放節目公開的 RSS 音檔；逐字稿和中文翻譯由 AI 產生，僅供學習參考。${idx.updated ? `更新時間：${esc(twTime(idx.updated))}` : ''}</p>`;
}

function epRow(s, e, pos) {
  const p = pos[`${s.id}/${e.id}`];
  const st = e.tr === 1 ? '' : e.tr === -1 ? '・沒有聲音' : '・AI 聽寫中';
  const prog = p ? (p.done ? '・✓ 聽完了' : `・聽到 ${fmt(p.t)}`) : '';
  const body = `${p?.done ? '<span class="check">✓</span>' : ''}<span><b>${esc(e.tz || e.t)}</b><small>${e.tz && e.tz !== e.t ? `<span lang="ja">${esc(e.t)}</span><br>` : ''}${dlabel(e.d)}${e.dur ? `・${Math.round(e.dur / 60)} 分鐘` : ''}${st}${prog}</small></span>`;
  return e.tr === 1 ? `<li><a href="#ep/${s.id}/${e.id}">${body}</a></li>` : `<li><span style="display:flex;gap:10px;padding:10px 14px;opacity:.6">${body}</span></li>`;
}

export async function renderShow(root, sid) {
  const idx = await podIndex();
  const s = idx.shows.find((x) => x.id === sid);
  if (!s) return (root.innerHTML = '<p class="muted">找不到這個節目。</p>');
  const pos = await store.get('listen', {});
  root.innerHTML = `<header class="page-head"><a class="btn subtle back" href="#listen">← 聽力</a></header>
    <h1 class="dg-title">${esc(s.title)}</h1><p class="muted">${esc(s.zh)}　<span class="tag soft">${esc(s.level)}</span></p>
    <ul class="lesson-list">${s.eps.map((e) => epRow(s, e, pos)).join('')}</ul>
    ${s.site ? `<p class="muted small">節目網站：<a href="${esc(s.site)}" target="_blank" rel="noopener" data-open="${esc(s.site)}">${esc(s.site)}</a></p>` : ''}`;
}

// ---------- 一集：播放器＋逐字稿 ----------
export async function renderEp(root, sid, eid) {
  stopTimer();
  const idx = await podIndex();
  const s = idx.shows.find((x) => x.id === sid);
  const e = s?.eps.find((x) => x.id === eid);
  const d = await store.data(`podcast/${sid}/${eid}.json`, null);
  if (!s || !e || !d) return (root.innerHTML = `<header class="page-head"><a class="btn subtle back" href="#listen">← 聽力</a></header><p class="muted">這一集還沒有逐字稿，或是沒有網路讀不到。</p>`);
  const st = await store.settings();
  Object.assign(P, { show: s, ep: e, data: d, cur: -1 });
  const off = (await offlineSet()).has(new Request(d.audio).url);
  root.innerHTML = `<header class="page-head"><a class="btn subtle back" href="#show/${sid}">← ${esc(s.title)}</a></header>
    <h1 class="dg-title">${esc(e.tz || e.t)}</h1>
    <p class="muted small"><span lang="ja">${esc(e.t)}</span>　${dlabel(e.d)}</p>
    <div class="toolbar"><label class="chk"><input type="checkbox" id="ls-zh" ${st.listenZh !== false ? 'checked' : ''}> 中文翻譯</label>
      <label class="chk"><input type="checkbox" id="ls-follow" checked> 跟著捲動</label><span class="spacer"></span>
      ${canOffline() ? `<button class="btn sm" id="ls-off">${off ? '✓ 已下載（刪除）' : '⬇ 離線'}</button>` : ''}</div>
    <div class="ls-lines ${st.listenZh === false ? 'nozh' : ''}" id="ls-lines">${d.lines.map((l, i) => `<div class="ls-line" data-li="${i}"><span class="ls-t">${fmt(l.s)}</span><div><p class="jp" lang="ja" data-lookup>${rubyHtml(l.ja)}</p>${l.zh ? `<span class="ls-zh">${esc(l.zh)}</span>` : '<span class="ls-zh muted">（翻譯準備中）</span>'}</div></div>`).join('')}</div>
    <div class="ls-bar" id="ls-bar">
      <button class="icon-btn" data-lsk="-5" aria-label="倒退 5 秒">-5</button>
      <button class="ls-play" id="ls-play" aria-label="播放"><span class="ic">${icon('play')}</span></button>
      <button class="icon-btn" data-lsk="5" aria-label="快轉 5 秒">+5</button>
      <input type="range" id="ls-seek" min="0" max="${d.dur || e.dur || 600}" step="1" value="0" aria-label="播放位置">
      <span class="ls-time" id="ls-time">0:00</span>
      <select id="ls-rate" aria-label="速度">${[0.75, 0.85, 1, 1.2].map((r) => `<option value="${r}" ${r === (st.listenRate || 1) ? 'selected' : ''}>${r}×</option>`).join('')}</select>
    </div>`;
  const a = new Audio();
  a.preload = 'metadata';
  P.audio = a;
  a.playbackRate = st.listenRate || 1;
  a.src = await audioSrc(d.audio);
  const pos = (await store.get('listen', {}))[`${sid}/${eid}`];
  if (pos?.t && !pos.done) {
    a.addEventListener('loadedmetadata', () => (a.currentTime = pos.t), { once: true });
    toast(`從上次聽到的 ${fmt(pos.t)} 繼續`);
  }
  a.addEventListener('timeupdate', onTime);
  a.addEventListener('play', () => setPlayIcon(true));
  a.addEventListener('pause', () => (setPlayIcon(false), savePos()));
  a.addEventListener('ended', () => savePos(true));
  a.addEventListener('error', () => P.audio === a && a.src && toast('音檔讀不到。沒有網路時，要先按「⬇ 離線」下載才能聽。', 5000));
  $('#ls-zh', root).onchange = async (ev) => {
    $('#ls-lines', root).classList.toggle('nozh', !ev.target.checked);
    const s2 = await store.get('settings', {});
    await store.set('settings', { ...s2, listenZh: ev.target.checked });
  };
  $('#ls-follow', root).onchange = (ev) => (P.follow = ev.target.checked);
  $('#ls-seek', root).oninput = (ev) => (a.currentTime = Number(ev.target.value));
  $('#ls-rate', root).onchange = async (ev) => {
    a.playbackRate = Number(ev.target.value);
    const s2 = await store.get('settings', {});
    await store.set('settings', { ...s2, listenRate: Number(ev.target.value) });
  };
  $('#ls-off', root)?.addEventListener('click', toggleOffline);
  window.addEventListener('hashchange', leave, { once: true });
}

async function audioSrc(url) {
  if (!canOffline()) return url;
  const hit = await (await caches.open(OFF)).match(url);
  return hit ? URL.createObjectURL(await hit.blob()) : url;
}
function setPlayIcon(on) {
  const b = $('#ls-play');
  if (b) b.innerHTML = `<span class="ic">${icon(on ? 'pause' : 'play')}</span>`;
}
function stopTimer() {
  if (P.audio) {
    P.audio.pause();
    P.audio.src = '';
    P.audio = null;
  }
}
function leave() {
  savePos();
  stopTimer();
}

function onTime() {
  const a = P.audio;
  if (!a) return;
  const t = a.currentTime;
  const seek = $('#ls-seek');
  if (seek && document.activeElement !== seek) seek.value = Math.floor(t);
  const tm = $('#ls-time');
  if (tm) tm.textContent = fmt(t);
  // 累計聽的時間（首頁今日任務：聽 5 分鐘以上算完成）
  if (!a.paused && t > P.lastT && t - P.lastT < 2) P.heard += t - P.lastT;
  P.lastT = t;
  const lines = P.data.lines;
  let i = P.cur;
  if (i < 0 || t < lines[i].s || (lines[i + 1] && t >= lines[i + 1].s)) {
    i = lines.findIndex((l, k) => t >= l.s && (!lines[k + 1] || t < lines[k + 1].s));
  }
  if (i !== P.cur) {
    $$('.ls-line.on').forEach((x) => x.classList.remove('on'));
    const el = document.querySelector(`.ls-line[data-li="${i}"]`);
    el?.classList.add('on');
    if (el && P.follow && !document.getSelection()?.toString()) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    P.cur = i;
  }
  if (Date.now() - P.lastSave > 5000) savePos();
}

async function savePos(done = false) {
  if (!P.audio || !P.ep) return;
  const t = Math.floor(P.audio.currentTime);
  const key = `${P.show.id}/${P.ep.id}`;
  P.lastSave = Date.now();
  const pos = await store.get('listen', {});
  const old = pos[key] || {};
  pos[key] = { t, at: Date.now(), done: done || old.done || false };
  // 只留最近 60 集的紀錄
  const keys = Object.keys(pos).sort((a, b) => (pos[b].at || 0) - (pos[a].at || 0));
  for (const k of keys.slice(60)) delete pos[k];
  await store.set('listen', pos);
  if (P.heard >= 1) {
    const log = await store.get('log', {});
    const d = (log[today()] ||= {});
    d.listen = Math.round((d.listen || 0) + P.heard);
    P.heard = 0;
    await store.set('log', log);
  }
}

async function toggleOffline(ev) {
  const b = ev.target.closest('button');
  const url = P.data.audio;
  const c = await caches.open(OFF);
  if (await c.match(url)) {
    if (!confirm('要刪掉這一集的離線檔案嗎？')) return;
    await c.delete(url);
    b.textContent = '⬇ 離線';
    return;
  }
  b.disabled = true;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error();
    const total = Number(res.headers.get('Content-Length')) || 0;
    const reader = res.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      b.textContent = total ? `下載中 ${Math.round((got / total) * 100)}%` : `下載中 ${Math.round(got / 1e6)} MB`;
    }
    const type = res.headers.get('Content-Type') || 'audio/mpeg';
    navigator.storage?.persist?.().catch(() => {});
    await c.put(url, new Response(new Blob(parts, { type }), { headers: { 'Content-Type': type } }));
    // 逐字稿也存一份（service worker 沒網路時從這裡拿）
    const jf = `data/podcast/${P.show.id}/${P.ep.id}.json`;
    const jr = await fetch(jf);
    if (jr.ok) await (await caches.open('jp-data')).put(new URL(jf, location.href).href, jr);
    b.textContent = '✓ 已下載（刪除）';
    toast('下載好了，沒有網路也能聽這一集');
  } catch {
    b.textContent = '⬇ 離線';
    toast('這個節目的網站不允許下載音檔，只能連網聽', 5000);
  }
  b.disabled = false;
}

export async function listenLevelClick(e, root) {
  const b = e.target.closest('[data-lslv]');
  if (!b) return false;
  const s = await store.get('settings', {});
  await store.set('settings', { ...s, listenLevel: b.dataset.lslv });
  await renderListen(root);
  return true;
}

export function listenClick(e) {
  const line = e.target.closest('.ls-line');
  if (line && P.audio && !document.getSelection()?.toString() && !e.target.closest('button')) {
    P.audio.currentTime = P.data.lines[Number(line.dataset.li)].s;
    P.audio.play().catch(() => {});
    return true;
  }
  if (e.target.closest('#ls-play') && P.audio) {
    P.audio.paused ? P.audio.play().catch(() => toast('播放不了，請檢查網路')) : P.audio.pause();
    return true;
  }
  const sk = e.target.closest('[data-lsk]');
  if (sk && P.audio) {
    P.audio.currentTime = Math.max(0, P.audio.currentTime + Number(sk.dataset.lsk));
    return true;
  }
  return false;
}
