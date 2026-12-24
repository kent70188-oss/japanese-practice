// 影片：官方 YouTube 頻道的影片，用 YouTube 官方嵌入播放器在 App 裡播放（不下載、不轉存）。
// 清單由 GitHub 自動更新從頻道的官方 RSS 抓（desktop/tools/web_youtube.py → data/videos-yt.json），標題已經翻好中文。
// 做法跟英文練習的「影片」頁一樣。
import { data, get, set } from './store.js';
import { $, esc, icon } from './ui.js';
import { pauseListen } from './listen.js';

// play＝正在播的影片、st＝播放器回報的狀態、stripX＝頻道列滑到哪
const V = { ch: null, n: 8, yt: null, lv: null, play: null, st: null, stripX: 0 };
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// 從標題看出程度（頻道標題常寫 Complete Beginner、Beginner、Intermediate、Advanced 或 JLPT N5～N1）
const LEVELS = [
  ['easy', '零基礎・初級'],
  ['mid', '中級'],
  ['hard', '高級'],
];
function levelOf(title) {
  const t = title || '';
  if (/complete\s*beginner|超初心者|超初級|absolute\s*beginner/i.test(t)) return ['easy', '零基礎'];
  if (/\bbeginner|初心者|初級|\bN5\b|\bN4\b/i.test(t)) return ['easy', '初級'];
  if (/intermediate|中級|\bN3\b/i.test(t)) return ['mid', '中級'];
  if (/advanced|上級|\bN2\b|\bN1\b/i.test(t)) return ['hard', '高級'];
  return null;
}

async function seenSet() {
  return new Set((await get('videos-seen', [])) || []);
}

// 頻道選項：括號裡的英文名放第二行，比較好讀
const chipName = (n) => {
  const m = n.match(/^(.+?)（(.+)）$/);
  return m ? `<span class="cn"><b>${esc(m[1])}</b><small>${esc(m[2])}</small></span>` : esc(n);
};

// 頻道最近一支影片是幾天前（看得出頻道還有沒有在更新）
export function agoText(date, now = new Date()) {
  const t = Date.parse(date);
  if (!t) return '';
  const d = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - t) / 864e5);
  if (d <= 0) return '今天';
  if (d === 1) return '昨天';
  if (d < 14) return `${d} 天前`;
  if (d < 60) return `${Math.floor(d / 7)} 週前`;
  if (d < 365) return `${Math.floor(d / 30)} 個月前`;
  return `${Math.floor(d / 365)} 年多前`;
}
const newest = (c) => c.videos.reduce((m, v) => (v.date && v.date > m ? v.date : m), '');

export async function renderVideos(root) {
  const yt = (V.yt ||= await data('videos-yt.json', null));
  const chans = (yt?.channels || []).filter((c) => c.videos?.length);
  const head = '<header class="page-head"><h1>影片</h1></header>';
  if (!chans.length) {
    root.innerHTML = `${head}<p class="muted">影片清單還沒抓到，請連上網路後再打開這一頁。</p>`;
    return;
  }
  if (!chans.some((c) => c.id === V.ch)) V.ch = chans[0].id;
  const c = chans.find((x) => x.id === V.ch);
  const seen = await seenSet();
  const pos = await get('videos-pos', {});
  if (V.lv === null) V.lv = (await get('videos-lv', 'all')) || 'all';
  const has = new Set(c.videos.map((v) => levelOf(v.title)?.[0]).filter(Boolean));
  const lv = has.has(V.lv) ? V.lv : 'all';
  const list = lv === 'all' ? c.videos : c.videos.filter((v) => levelOf(v.title)?.[0] === lv);
  // 資料都讀好才一次畫上去（換頁和開始播放同時重畫時，內容才不會出現兩份）
  root.innerHTML = `${head}
    <div class="m-lgroups vid-chans" role="tablist">${chans.map((x) => `<button class="chip" data-vch="${esc(x.id)}" aria-pressed="${x.id === V.ch}">${chipName(x.name)}</button>`).join('')}</div>
    ${resumeHtml(c, pos)}
    <section class="card yt-card">
      <h2>${esc(c.name)}</h2>
      <p class="vid-meta"><span>YouTube 官方頻道</span><span>${esc(c.level)}</span>${newest(c) ? `<span class="vid-ago">最近更新：${agoText(newest(c))}</span>` : ''}</p>
      <p class="pod-desc">${esc(c.desc)}</p>
      <details class="yt-tip"><summary>怎麼開中文字幕？</summary><p class="muted">按播放器右下的「CC」開日文字幕；想看中文，按齒輪 → 字幕 → 自動翻譯 → 中文（繁體）。</p></details>
      ${has.size ? `<div class="m-lgroups vid-lv" aria-label="程度">${[['all', '全部程度'], ...LEVELS.filter(([k]) => has.has(k))].map(([k, n]) => `<button class="chip" data-vlv="${k}" aria-pressed="${k === lv}">${n}</button>`).join('')}</div>` : ''}
      <div class="yt-list">${list.slice(0, V.n).map((v) => {
        const l = levelOf(v.title);
        const p = pos[v.id];
        return `<button class="yt-item${seen.has(v.id) ? ' seen' : ''}" data-yt="${esc(v.id)}">
        <img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg">
        <span><b lang="ja">${esc(v.title)}</b>${v.zh ? `<small class="yt-zh">${esc(v.zh)}</small>` : ''}<small>${l ? `<span class="lv-pill lv-${l[0]}">${l[1]}</span> ` : ''}${p && !p.done && p.t > 5 ? `<span class="pod-badge">看到 ${mmss(p.t)}</span> ` : seen.has(v.id) ? '<span class="done-pill">✓ 看過</span> ' : ''}${esc(v.date || '')}</small></span></button>`;
      }).join('')}</div>
      ${list.length > V.n ? `<button class="btn subtle" data-ytmore>再看 ${Math.min(8, list.length - V.n)} 支</button>` : ''}
    </section>
    <p class="muted small">影片要連網路。版權屬於各頻道，App 只用 YouTube 官方的嵌入播放器播放。</p>`;
  const strip = root.querySelector('.vid-chans');
  strip.scrollLeft = V.stripX;
  strip.onscroll = () => (V.stripX = strip.scrollLeft);
}

// 「這個頻道上次看到…」
function resumeHtml(c, pos) {
  const [id, p] = Object.entries(pos).filter(([k, x]) => x.ch === c.id && !x.done && x.t > 5 && k !== V.play?.id).sort((a, b) => b[1].at - a[1].at)[0] || [];
  return id ? `<button class="lp-card" data-vres="${esc(id)}"><span class="ic">${icon('video')}</span><span><small>這個頻道上次看到 ${mmss(p.t)}${p.dur ? `／${mmss(p.dur)}` : ''}</small><b>${esc(p.title)}</b></span><i>繼續看</i></button>` : '';
}

// ---------- 播放：播放器放在換頁不會重畫的 #vid-live，換到別的頁面時縮到最上面的播放列裡繼續播 ----------
// 用 YouTube 官方嵌入播放器的訊息知道播到哪、暫停和繼續（不用另外載入程式）
const frame = () => document.getElementById('yt-if');
const send = (m) => frame()?.contentWindow?.postMessage(JSON.stringify(m), '*');
const onPage = () => $('#view').dataset.page === 'videos';

async function playVideo(v, ch) {
  pauseListen();
  const p = (await get('videos-pos', {}))[v.id];
  const start = p && !p.done && p.t > 5 ? Math.floor(p.t) : 0;
  V.play = { id: v.id, title: v.zh || v.title, ch };
  const my = (V.st = { t: start, dur: 0, paused: false, got: false, at: Date.now(), saved: 0 });
  const origin = /^http/.test(location.origin) ? `&origin=${encodeURIComponent(location.origin)}` : '';
  $('#vid-live').innerHTML = `<div class="vid-now-row"><b>${esc(V.play.title)}</b><button class="btn" data-vclose>關閉</button></div>
    <div class="yt-frame"><iframe id="yt-if" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?playsinline=1&rel=0&cc_load_policy=1&cc_lang_pref=ja&hl=zh-TW&autoplay=1&enablejsapi=1${origin}${start ? `&start=${start}` : ''}" title="YouTube 影片" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
  let n = 0;
  const hello = () => {
    if (V.st !== my || my.got || n++ > 40) return;
    send({ event: 'listening', id: 1, channel: 'widget' });
    setTimeout(hello, 500);
  };
  frame().addEventListener('load', hello, { once: true });
  const seen = await seenSet();
  if (!seen.has(v.id)) {
    seen.add(v.id);
    await set('videos-seen', [...seen].slice(-500));
  }
  if (onPage()) await renderVideos($('#view'));
}

async function savePos() {
  const { play, st } = V;
  if (!play || !st?.dur) return;
  st.saved = Date.now();
  const pos = await get('videos-pos', {});
  pos[play.id] = { t: Math.round(st.t), dur: Math.round(st.dur), done: st.t > st.dur - 15, at: Date.now(), title: play.title, ch: play.ch };
  for (const k of Object.keys(pos).sort((a, b) => pos[b].at - pos[a].at).slice(300)) delete pos[k];
  await set('videos-pos', pos);
}

window.addEventListener('message', (e) => {
  if (!V.st || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || e.source !== frame()?.contentWindow) return;
  let i;
  try {
    i = (typeof e.data === 'string' ? JSON.parse(e.data) : e.data)?.info;
  } catch {
    return;
  }
  if (!i || typeof i !== 'object') return;
  const y = V.st;
  y.got = true;
  if (i.duration > 0) y.dur = i.duration;
  if (typeof i.currentTime === 'number') y.t = i.currentTime;
  if (typeof i.playerState === 'number') {
    const was = y.paused;
    y.paused = i.playerState !== 1 && i.playerState !== 3;
    if (!y.paused && was) y.at = Date.now();
    if (i.playerState === 1) pauseListen();
    if (y.paused && !was) savePos();
  }
  if (!y.paused && Date.now() - y.saved > 5000) savePos();
});

/** 開始播聽力時，影片先暫停 */
export const pauseVideo = () => V.st && !V.st.paused && send({ event: 'command', func: 'pauseVideo', args: [] });

function closeVideo() {
  savePos();
  $('#vid-live').innerHTML = '';
  V.play = V.st = null;
  if (onPage()) renderVideos($('#view'));
}
export function initVideos() {
  $('#vid-live').addEventListener('click', (e) => e.target.closest('[data-vclose]') && closeVideo());
}

/** 首頁、頻道頁的「繼續看」 */
export async function resumeVideo(id) {
  const p = (await get('videos-pos', {}))[id];
  if (!p) return;
  V.ch = p.ch;
  await playVideo({ id, title: p.title }, p.ch);
}

/** 播放列（nowplaying.js）要的資料和動作 */
export const videoNow = {
  info: () => (V.play ? { p: { title: V.play.title }, at: V.st.at, video: true, t: V.st.t, dur: V.st.dur, paused: V.st.paused, here: onPage() } : null),
  toggle: () => send({ event: 'command', func: V.st.paused ? 'playVideo' : 'pauseVideo', args: [] }),
  close: closeVideo,
  back: () => (location.hash = '#videos'),
};

export async function videosClick(e, root) {
  const ch = e.target.closest('[data-vch]');
  if (ch) {
    V.ch = ch.dataset.vch;
    V.n = 8;
    await renderVideos(root);
    return true;
  }
  const lvb = e.target.closest('[data-vlv]');
  if (lvb) {
    V.lv = lvb.dataset.vlv;
    V.n = 8;
    await set('videos-lv', V.lv);
    await renderVideos(root);
    return true;
  }
  if (e.target.closest('[data-ytmore]')) {
    V.n += 8;
    await renderVideos(root);
    return true;
  }
  const rs = e.target.closest('[data-vres]');
  if (rs) return await resumeVideo(rs.dataset.vres), true;
  const it = e.target.closest('[data-yt]');
  if (!it) return false;
  const c = V.yt.channels.find((x) => x.id === V.ch);
  await playVideo(c.videos.find((v) => v.id === it.dataset.yt), c.id);
  return true;
}
