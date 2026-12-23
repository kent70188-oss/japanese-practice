// 日文練習：主程式（換頁、首頁、共用的點擊）。首頁和選單的排法跟英文練習一樣
import * as store from './store.js';
import { $, esc, toast, icon, fillIcons, applyTheme, ring } from './ui.js';
import { setFuriganaMode } from './ruby.js';
import { speak, setSpeed, loadExAudio } from './speak.js';
import { renderQuiz, quizClick, todayStatus } from './quiz.js';
import { renderLessons, renderLesson, renderKana, renderDrill, renderReview, lessonsClick, lessonsListClick, lessons } from './lessons.js';
import { renderDict, renderWord, clickBook } from './dict.js';
import { renderSettings, cloud } from './settings.js';
import { renderAbout } from './about.js';
import { renderWrong, wrongClick } from './wrong.js';
import { renderWords, renderBook, wordsClick, wordCard, goLabel, goHref } from './words.js';
import { renderDialog, dialogClick } from './dialogs.js';
import { renderScene, sceneClick } from './scenes.js';
import { renderListen, listenClick, listenChange, listenInput, leaveListen, markOffline, resumeListen, podIndex, listenNow } from './listen.js';
import { renderVideos, videosClick, videoNow, resumeVideo, pauseVideo, initVideos } from './videos.js';
import { initNowPlaying, tickNow } from './nowplaying.js';
import { initPop } from './pop.js';
import { today, addDays } from './srs.js';

const view = () => $('#view');
const scrolls = new Map(); // 每一頁的捲動位置（按返回時回到原本看的地方）

const ROUTES = {
  home: renderHome,
  quiz: renderQuiz,
  wrong: renderWrong,
  words: renderWords,
  book: renderBook,
  lessons: renderLessons,
  lesson: renderLesson,
  kana: renderKana,
  drill: renderDrill,
  review: renderReview,
  dict: (el, q) => renderDict(el, q ? decodeURIComponent(q) : sessionStorage.getItem('jp-dict-q') || ''),
  word: (el, id, hint) => renderWord(el, id, hint ? decodeURIComponent(hint) : ''),
  settings: renderSettings,
  about: renderAbout,
  dialog: renderDialog,
  scene: renderScene,
  ...Object.fromEntries(['listen', 'show', 'ep'].map((k) => [k, (el, s, e) => renderListen(el, s, e).then(markOffline)])),
  videos: renderVideos,
};
// 併在一起的頁面屬於哪個選單項（單字本、錯題、字典在「單字」的標題列切換，見 titletabs.js）
const TAB_OF = { quiz: 'words', book: 'words', wrong: 'words', dict: 'words', word: 'words', scene: 'words', dialog: 'lessons', show: 'listen', ep: 'listen', lesson: 'lessons', kana: 'lessons', drill: 'lessons', review: 'lessons', about: 'settings' };

// 手機下方選單可以左右滑：把目前這一項移到中間。目標夾在頭尾之間，不然 iPhone 會停在外面、左邊空一塊
function centerNav() {
  const nav = $('#nav');
  const cur = $('#nav > [aria-current]');
  const max = nav.scrollWidth - nav.clientWidth;
  if (!cur || max <= 0) return;
  const n = nav.getBoundingClientRect();
  const c = cur.getBoundingClientRect();
  const left = Math.min(max, Math.max(0, nav.scrollLeft + c.left + c.width / 2 - n.left - n.width / 2));
  nav.scrollTo({ left, behavior: 'smooth' });
}

let lastHash = null;
// 按過「看全部」的區塊：去別頁再回來、或畫面重畫，都保持展開（按「收起」才收）
const unfolded = new Set();
function applyFolds() {
  for (const b of view().querySelectorAll('[data-fold]')) {
    const open = unfolded.has(b.dataset.fold);
    b.dataset.label ||= b.textContent;
    document.getElementById(b.dataset.fold)?.classList.toggle('open', open);
    b.textContent = open ? '收起' : b.dataset.label;
  }
}
// 換頁很快時，前一頁可能還在讀資料，讀完會畫到新的頁面上：發現這種情況就把現在這一頁重畫一次
let routeNo = 0;
let drawnNo = 0;
let overwritten = false;
async function route() {
  const my = ++routeNo;
  if (lastHash !== null) scrolls.set(lastHash, view().scrollTop);
  const hash = location.hash.slice(1) || 'home';
  lastHash = hash;
  const [name, ...args] = hash.split('/');
  const fn = ROUTES[name] || renderHome;
  const tab = TAB_OF[name] || name;
  document.querySelectorAll('.nav [data-tab]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  centerNav();
  const el = view();
  if (['listen', 'show', 'ep'].includes(el.dataset.page) && !['listen', 'show', 'ep'].includes(name)) leaveListen();
  el.dataset.page = document.body.dataset.page = name;
  tickNow();
  try {
    await fn(el, ...args);
  } catch (err) {
    console.error(err);
    if (my === routeNo) el.innerHTML = `<p class="err">這一頁出了問題：${esc(err.message || err)}</p>`;
  }
  if (my !== routeNo) {
    if (drawnNo === routeNo) return route();
    overwritten = true;
    return;
  }
  drawnNo = my;
  if (overwritten) {
    overwritten = false;
    return route();
  }
  applyFolds();
  el.scrollTop = scrolls.get(hash) || 0;
}

// ---------- 首頁（跟英文練習一樣）：今日進度、下一步、最近更新、今日任務、單字練習、這 7 天 ----------
const TASKS = [
  ['words', '單字複習', '做完今天的單字測驗', '#quiz'],
  ['lesson', '一課教學或句子複習', '做完一課的小測驗，或複習到期的句子', '#lessons'],
  ['listen', '聽力', '聽 Podcast 5 分鐘以上', '#listen'],
];
const fmtT = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
async function lastUnfinished() {
  const pos = await store.get('listen', {});
  const idx = await podIndex();
  for (const [key, p] of Object.entries(pos).sort((a, b) => (b[1].at || 0) - (a[1].at || 0))) {
    if (p.done || !p.t) continue;
    const [sid, eid] = key.split('/');
    const s = idx.shows.find((x) => x.id === sid);
    const e = s?.eps.find((x) => x.id === eid);
    if (e?.audio) return { s, e, p };
  }
  return null;
}
// 最近沒看完的影片
async function lastVideo() {
  const [id, p] = Object.entries(await store.get('videos-pos', {})).filter(([, x]) => !x.done && x.t > 5).sort((a, b) => b[1].at - a[1].at)[0] || [];
  return id ? { id, p } : null;
}
const audioAttr = (r) => `href="#ep/${esc(r.s.id)}/${esc(r.e.id)}" data-resume="${esc(r.s.id)}/${esc(r.e.id)}" data-audio="${esc(r.e.audio || '')}"`;

async function taskDone(st) {
  const log = (await store.get('log', {}))[today()] || {};
  return { words: st.total > 0 && st.done >= st.total, lesson: !!(log.lessons || log.sent), listen: (log.listen || 0) >= 300 };
}
function todayHtml(done) {
  const n = TASKS.filter(([k]) => done[k]).length;
  return `<section class="today-card${n === TASKS.length ? ' all' : ''}"><div class="today-head"><b>今日任務</b><span>${n === TASKS.length ? '都完成了！' : `完成 ${n}／${TASKS.length} 項`}</span></div>
    ${TASKS.map(([k, name, desc, go]) => `<a class="today-item${done[k] ? ' done' : ''}" href="${go}"><span class="today-ck">${done[k] ? '✓' : ''}</span><span><b>${name}</b><small>${desc}</small></span></a>`).join('')}</section>`;
}

// 「下一步」：只放一件最該做的事
async function nextStep(st, done) {
  const card = (kind, label, title, desc, btn, attr) => ({ kind, html: `<section class="card cont"><div class="chno">${label}</div><div class="ct">${title}</div><p class="cont-sub">${desc}</p><a class="btn accent big wide" ${attr}>${btn}</a></section>` });
  const { lessons: all } = await lessons();
  const learned = await store.get('lessons', {});
  const kana = all.find((l) => l.cat === '五十音與發音' && !learned[l.id]);
  const lesson = kana || all.find((l) => !learned[l.id]);
  const lessonCard = (label) => card('lesson', label, esc(lesson.title), kana ? '剛開始學日文，建議先把「五十音與發音」學完，再開始背單字。' : esc(lesson.summary || ''), Object.keys(learned).length ? '繼續上課' : '開始上課', `href="#lesson/${lesson.id}"`);
  if (kana && !done.lesson) return lessonCard('第一步・學五十音');
  const au = await lastUnfinished();
  const vd = await lastVideo();
  const playing = listenNow.info() || videoNow.info(); // 已經在播就不用再叫他繼續
  if (!playing && vd && (!au || vd.p.at > au.p.at)) return card('media', '下一步・繼續看影片', esc(vd.p.title), `上次看到 ${fmtT(vd.p.t)}${vd.p.dur ? `／${fmtT(vd.p.dur)}` : ''}`, '繼續看', `href="#videos" data-vresume="${esc(vd.id)}"`);
  if (!playing && au) return card('media', '下一步・繼續收聽', esc(au.e.tz || au.e.t), `${esc(au.s.title)}　上次聽到 ${fmtT(au.p.t)}`, '繼續聽', audioAttr(au));
  if (!done.words) return card('words', '下一步・背單字', st.done ? `接著上次：第 ${st.done + 1}／${st.total} 題` : `今天 ${st.review} 個複習、${st.fresh} 個新字`, 'N5 單字和你的單字本一起照遺忘曲線複習，記憶方式可以隨時切換。', goLabel(st), `href="${goHref(st)}"`);
  if (!done.listen) return card('listen', '下一步・聽力', '聽一集 Podcast', '聽滿 5 分鐘就算完成，邊聽可以看逐字稿和中文。', '去聽力', 'href="#listen"');
  if (!done.lesson && lesson) return lessonCard('下一步・教學');
  if (!done.lesson) return card('lesson', '下一步・教學', '複習句子', '把到期的句子複習完。', '去複習', 'href="#review"');
  return card('words', '今天的任務都完成了', '太棒了，明天再來', '想多練一點，可以再背幾個新字。', goLabel(st), `href="${goHref(st)}"`);
}

async function weekHtml() {
  const log = await store.get('log', {});
  const week = [...Array(7)].map((_, i) => addDays(today(), i - 6));
  const sum = (k) => week.reduce((a, d) => a + (log[d]?.[k] || 0), 0);
  const days = week.filter((d) => log[d]);
  const right = sum('right');
  const quiz = sum('quiz');
  return `<details class="week"><summary><b>這 7 天的學習報告</b><span class="muted">${days.length ? `練習了 ${days.length} 天` : '還沒有練習'}</span></summary>
    <div class="wk-grid"><div><b>${Math.round(sum('listen') / 60)}</b><span>聽力（分鐘）</span></div><div><b>${sum('fresh')}</b><span>新學單字</span></div><div><b>${quiz}</b><span>單字測驗${quiz ? `（答對 ${Math.round((right / quiz) * 100)}%）` : ''}</span></div><div><b>${sum('lessons')}</b><span>完成教學課</span></div><div><b>${sum('sent')}</b><span>複習句子</span></div></div>
    <div class="wk-days">${week.map((d) => `<span class="${log[d] ? 'on' : ''}" title="${d}">${'日一二三四五六'[new Date(d + 'T00:00').getDay()]}</span>`).join('')}</div>
    ${days.length && days.length < 7 ? `<p class="muted small" style="margin:6px 0 0">沒練習的日子：${week.filter((d) => !log[d]).map((d) => d.slice(5).replace('-', '/')).join('、')}</p>` : ''}</details>`;
}

// 最近更新：讓使用者知道 App 有在自動更新（data/updates/<來源>.json，由 GitHub 自動更新和例行檢查寫入）
const UPD_SRC = ['content', 'podcast', 'videos', 'exsay', 'dict'];
function ago(iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 2) return '剛剛';
  if (m < 60) return `${m} 分鐘前`;
  if (m < 60 * 24) return `${Math.round(m / 60)} 小時前`;
  return `${Math.round(m / 1440)} 天前`;
}
let updSeen = null; // 上次打開 App 的時間（這次打開期間都不變，回首頁時「新」標記才不會馬上消失）
async function updatesHtml() {
  const files = (await Promise.all(UPD_SRC.map((s) => store.data(`updates/${s}.json`, null)))).filter(Boolean);
  if (!files.length) return '';
  const items = files.flatMap((f) => f.items || []).sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 12);
  const ranAuto = files.filter((f) => f.src !== 'content' && f.ran).map((f) => f.ran).sort().pop();
  if (updSeen === null) {
    updSeen = '';
    try {
      updSeen = localStorage.getItem('jp-upd-seen') || '';
      localStorage.setItem('jp-upd-seen', new Date().toISOString().slice(0, 16) + 'Z');
    } catch {}
  }
  const row = (it, i) => `<li class="${i >= 3 ? 'upd-more' : ''}">${updSeen && it.t > updSeen ? '<span class="upd-new">新</span>' : ''}<span>${esc(it.text)}</span><small class="muted">${ago(it.t)}</small></li>`;
  return `<section class="upd-card" id="upd-card"><div class="weak-h"><b>最近更新</b><span class="muted">${ranAuto ? `自動更新 ${ago(ranAuto)}有跑` : ''}</span></div>
    ${items.length ? `<ul class="upd-list">${items.map(row).join('')}</ul>` : '<p class="muted small">還沒有更新紀錄。</p>'}
    ${items.length > 3 ? '<button class="btn subtle sm" data-fold="upd-card">看更多更新</button>' : ''}</section>`;
}

async function renderHome(el) {
  const st = await todayStatus();
  const done = await taskDone(st);
  const n = TASKS.filter(([k]) => done[k]).length;
  const hour = new Date().getHours();
  const hello = hour < 5 ? '夜深了' : hour < 11 ? '早安' : hour < 18 ? '午安' : '晚安';
  const mobile = matchMedia('(max-width: 760px)').matches;
  const a2hs = window.JP_WEB && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone && !localStorage.getItem('jp-a2hs-ok');
  const next = await nextStep(st, done);
  el.innerHTML = `${a2hs ? `<div class="infobar warn"><div><b>建議把「日文練習」加到主畫面</b><br><span class="small">直接在 Safari 裡用的話，7 天沒打開，Safari 可能會清掉你的進度。按 Safari 下方的「分享」，選「加入主畫面」。</span></div><button class="btn" data-a2hs>知道了</button></div>` : ''}
    <section class="hero"><div class="hero-l"><div class="eyebrow">今日進度</div><div class="hero-big">${n}<span> / ${TASKS.length} 項</span></div><p class="hero-sub">${hello}！繼續保持，一次一小步。</p></div>${ring(Math.round((n / TASKS.length) * 100), 104)}</section>
    ${next.html}
    ${await updatesHtml()}
    <div id="today-box">${todayHtml(done)}</div>
    ${next.kind === 'words' ? '' : await wordCard(st)}
    ${await weekHtml()}
    <p class="home-tip">在任何日文上<b>${mobile ? '長按' : '用滑鼠反白'}</b>，就能看意思、讀音和例句。</p>`;
}

// ---------- 共用點擊 ----------
async function onClick(e) {
  const fold = e.target.closest('[data-fold]');
  if (fold) {
    const id = fold.dataset.fold;
    if (!unfolded.delete(id)) unfolded.add(id);
    applyFolds();
    return;
  }
  const say = e.target.closest('[data-say]');
  if (say) {
    e.preventDefault();
    e.stopPropagation();
    speak(say.dataset.say, { word: !!say.dataset.word });
    return;
  }
  const bk = e.target.closest('[data-book]');
  if (bk) {
    e.preventDefault();
    e.stopPropagation();
    return clickBook(bk);
  }
  const back = e.target.closest('[data-back]');
  if (back) {
    e.preventDefault();
    if (history.length > 1) history.back();
    else location.hash = 'home';
    return;
  }
  const open = e.target.closest('[data-open]');
  if (open && !window.JP_WEB) {
    e.preventDefault();
    store.api.openExternal(open.dataset.open);
    return;
  }
  if (e.target.closest('[data-a2hs]')) {
    localStorage.setItem('jp-a2hs-ok', '1');
    e.target.closest('.infobar').remove();
    return;
  }
  // 點到目前這一頁的連結（例如「再練一次」）也要重新整理
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === location.hash) {
    e.preventDefault();
    route();
    return;
  }
  const page = view().dataset.page;
  const rs = e.target.closest('[data-resume]');
  if (rs) {
    const [sid, eid] = rs.dataset.resume.split('/');
    resumeListen(sid, eid, rs.dataset.audio);
    return;
  }
  const vr = e.target.closest('[data-vresume]');
  if (vr) return resumeVideo(vr.dataset.vresume);
  if (page === 'lessons' && (await lessonsListClick(e, view()))) return;
  if (page === 'quiz' && quizClick(e)) return;
  if (page === 'wrong' && (await wrongClick(e, view()))) return;
  if (['words', 'book'].includes(page) && (await wordsClick(e, view()))) return;
  if (page === 'dialog' && dialogClick(e, view())) return;
  if (page === 'scene' && (await sceneClick(e, view()))) return;
  if (['listen', 'show', 'ep'].includes(page) && (await listenClick(e, view()))) return;
  if (page === 'videos' && (await videosClick(e, view()))) return;
  if (['lesson', 'drill', 'review'].includes(page)) lessonsClick(e, view());
}

async function start() {
  await store.init();
  const st = await store.settings();
  applyTheme(st.theme);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', async () => applyTheme((await store.settings()).theme));
  setFuriganaMode(st.furigana);
  setSpeed(st.speed);
  loadExAudio();
  fillIcons(document);
  document.addEventListener('click', onClick);
  window.addEventListener('hashchange', route);
  window.addEventListener('jp-save-fail', () => toast('手機空間不夠，紀錄存不進去。請到設定匯出備份。', 6000));
  initPop();
  initVideos();
  // 播放列：聽力和影片只顯示最近播的那一個；一邊開始播，另一邊就暫停
  const now = () => [listenNow, videoNow].filter((x) => x.info()).sort((a, b) => b.info().at - a.info().at)[0];
  initNowPlaying({ info: () => now()?.info() || null, toggle: () => now()?.toggle(), close: () => now()?.close(), back: () => now()?.back() });
  addEventListener('jp-listen-play', pauseVideo);
  topBar();
  await route();
  cloud.auto();
}

// 手機版上方標題列（版面參考 Python 從零開始）：App 名稱、版本、能不能離線使用
async function topBar() {
  const main = $('.main');
  if (!main || $('#m-top')) return;
  const bar = document.createElement('header');
  bar.id = 'm-top';
  bar.className = 'm-top';
  let ver = '';
  try {
    ver = ((await window.api?.info?.())?.version || '').match(/v?(\d+\.\d+)/)?.[1] || '';
  } catch {}
  bar.innerHTML = `<a class="m-brand" href="#home"><span class="logo" lang="ja" aria-hidden="true">あ</span><span>日文練習</span>${ver ? `<span class="ver">v${ver}</span>` : ''}</a><span class="m-st" id="m-st"><i class="dot"></i><span></span></span>`;
  main.prepend(bar);
  const upd = () => {
    const st = $('#m-st');
    if (!st) return;
    const [cls, txt] = !navigator.onLine ? ['warn', '離線中'] : window.JP_OFFLINE?.running ? ['load', '下載離線資料中'] : window.JP_WEB && navigator.serviceWorker?.controller ? ['ok', '可離線使用'] : ['ok', window.JP_WEB ? '已連線' : '電腦版'];
    st.querySelector('.dot').className = `dot ${cls}`;
    st.querySelector('span').textContent = txt;
  };
  upd();
  addEventListener('online', upd);
  addEventListener('offline', upd);
  setInterval(upd, 4000);
}

start();

// 手機下方選單（跟英文練習一樣）：往下捲自動收起，往上捲或按右下角「選單」叫出來
{
  const mobile = () => matchMedia('(max-width: 760px)').matches;
  const fab = document.createElement('button');
  fab.id = 'nav-fab';
  fab.setAttribute('aria-label', '打開選單');
  fab.innerHTML = '<span>☰</span>選單';
  document.body.append(fab);
  const showNav = (show) => document.body.classList.toggle('nav-hidden', !show && mobile());
  fab.onclick = () => showNav(true);
  const lastY = new WeakMap();
  document.addEventListener('scroll', (e) => {
    const el = e.target === document ? document.scrollingElement : e.target;
    if (!el || !mobile() || el.closest?.('.nav')) return;
    const y = el.scrollTop;
    const prev = lastY.get(el) ?? 0;
    // 選單收起來會讓頁面變高、捲動位置被往回推；那不是自己往上捲，不能又把選單叫出來（不然會一直閃）
    const max = el.scrollHeight - el.clientHeight;
    if (y > prev + 8 && y > 60 && max > 160) showNav(false);
    else if ((y < prev - 8 && y < max - 2) || y < 20) showNav(true);
    lastY.set(el, y);
  }, { capture: true, passive: true });
  addEventListener('hashchange', () => showNav(true));
}

// 回到最上面
{
  const up = document.createElement('button');
  up.id = 'to-top';
  up.className = 'hidden';
  up.setAttribute('aria-label', '回到最上面');
  up.innerHTML = icon('back');
  document.body.append(up);
  up.onclick = () => view().scrollTo({ top: 0, behavior: 'smooth' });
  view().addEventListener('scroll', () => up.classList.toggle('hidden', view().scrollTop < 600), { passive: true });
}

// 聽力：改速度、拖動進度
document.addEventListener('change', (e) => {
  if (['listen', 'show', 'ep'].includes(view().dataset.page)) listenChange(e, view());
});
document.addEventListener('input', (e) => {
  if (['listen', 'show', 'ep'].includes(view().dataset.page)) listenInput(e);
});
