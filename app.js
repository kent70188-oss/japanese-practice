// 日文練習：主程式（換頁、首頁、共用的點擊）。首頁和選單的排法跟英文練習一樣
import * as store from './store.js';
import { $, esc, toast, icon, fillIcons, applyTheme, ring } from './ui.js';
import { setFuriganaMode } from './ruby.js';
import { speak, setRate, loadExAudio } from './speak.js';
import { renderQuiz, quizClick, todayStatus } from './quiz.js';
import { renderLessons, renderLesson, renderKana, renderDrill, renderReview, lessonsClick, lessonsListClick, lessons, catColor } from './lessons.js';
import { renderDict, renderWord, clickBook } from './dict.js';
import { renderSettings, cloud } from './settings.js';
import { renderAbout } from './about.js';
import { renderWrong, wrongClick, wrongItems, updateBadge, openCat } from './wrong.js';
import { renderWords, wordsClick, quizCard } from './words.js';
import { getBook } from './book.js';
import { renderDialog, dialogClick } from './dialogs.js';
import { renderScene, sceneClick } from './scenes.js';
import { renderListen, listenClick, listenChange, listenInput, leaveListen, afterListenRender, resumeListen, podIndex } from './listen.js';
import { renderVideos, videosClick } from './videos.js';
import { initPop } from './pop.js';
import { today, addDays } from './srs.js';

const view = () => $('#view');
const scrolls = new Map(); // 每一頁的捲動位置（按返回時回到原本看的地方）

const ROUTES = {
  home: renderHome,
  quiz: renderQuiz,
  wrong: (el, a) => renderWrong(el, a),
  words: renderWords,
  lessons: renderLessons,
  lesson: (el, id) => renderLesson(el, id),
  kana: (el, k) => renderKana(el, k),
  drill: (el, s) => renderDrill(el, s),
  review: renderReview,
  dict: (el, q) => renderDict(el, q ? decodeURIComponent(q) : sessionStorage.getItem('jp-dict-q') || ''),
  word: (el, id, hint) => renderWord(el, id, hint ? decodeURIComponent(hint) : ''),
  settings: renderSettings,
  about: renderAbout,
  dialog: (el, id) => renderDialog(el, id),
  scene: (el, id) => renderScene(el, id),
  listen: (el) => renderListen(el).then(afterListenRender),
  show: (el, id) => renderListen(el, id).then(afterListenRender),
  ep: (el, s, e) => renderListen(el, s, e).then(afterListenRender),
  videos: renderVideos,
};
const TAB_OF = { quiz: 'words', scene: 'words', dialog: 'lessons', show: 'listen', ep: 'listen', lesson: 'lessons', kana: 'lessons', drill: 'lessons', review: 'lessons', word: 'dict', about: 'settings' };

let lastHash = null;
async function route() {
  if (lastHash !== null) scrolls.set(lastHash, view().scrollTop);
  const hash = location.hash.slice(1) || 'home';
  lastHash = hash;
  const [name, ...args] = hash.split('/');
  const fn = ROUTES[name] || renderHome;
  const tab = TAB_OF[name] || name;
  document.querySelectorAll('.nav [data-tab]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  document.querySelector('.nav [aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  const el = view();
  // 離開聽力頁就停止播放（記住聽到哪裡）
  if (['listen', 'show', 'ep'].includes(el.dataset.page) && !['listen', 'show', 'ep'].includes(name)) leaveListen();
  el.dataset.page = name;
  try {
    await fn(el, ...args);
  } catch (err) {
    console.error(err);
    el.innerHTML = `<p class="err">這一頁出了問題：${esc(err.message || err)}</p>`;
  }
  fillIcons(el);
  el.scrollTop = scrolls.get(hash) || 0;
}

// ---------- 首頁（跟英文練習一樣：問候、今日任務、單字、你的弱點、這 7 天） ----------
const TASKS = [
  ['words', '單字複習', '做完今天的單字測驗', '#quiz'],
  ['lesson', '一課教學或句子複習', '做完一課的小測驗，或複習到期的句子', '#lessons'],
  ['listen', '聽力', '聽一集 Podcast（或聽 5 分鐘以上）', '#listen'],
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
async function todayHtml() {
  const st = await todayStatus();
  const log = (await store.get('log', {}))[today()] || {};
  const done = { words: st.total > 0 && st.done >= st.total, lesson: !!(log.lessons || log.sent), listen: (log.listen || 0) >= 300 };
  const live = TASKS.filter(([, , , go]) => go);
  const n = live.filter(([k]) => done[k]).length;
  // 聽力：上次有沒聽完的集數，就直接接著播那一集
  const res = await lastUnfinished();
  const extra = {};
  if (res) extra.listen = { go: `#ep/${res.s.id}/${res.e.id}`, desc: `▶ 接著聽：${esc(res.e.tz || res.e.t)}（上次聽到 ${fmtT(res.p.t)}）`, attr: ` data-resume="${esc(res.s.id)}/${esc(res.e.id)}" data-audio="${esc(res.e.audio || '')}"` };
  return `<section class="today-card${n === live.length ? ' all' : ''}"><div class="today-head"><b>今日任務</b><span>${n === live.length ? `🎉 今天 ${n} 項都完成了！` : `完成 ${n}／${live.length} 項`}</span></div>
    ${TASKS.map(([k, name, desc, go]) => (go ? `<a class="today-item${done[k] ? ' done' : ''}" href="${extra[k]?.go || go}"${extra[k]?.attr || ''}><span class="today-ck">${done[k] ? '✓' : ''}</span><span><b>${name}</b><small>${extra[k]?.desc || desc}</small></span></a>`
      : `<div class="today-item soon"><span class="today-ck"></span><span><b>${name}</b><small>${desc}</small></span></div>`)).join('')}</section>`;
}

// 你的弱點：錯題裡最常錯的分類，推薦對應的教學課
const WEAK_LESSONS = { 動詞: ['gram-04', 'gram-08'], 形容詞: ['gram-06'], 名詞: ['gram-01', 'gram-03'], 副詞與其他: ['gram-05', 'gram-07'] };
async function weakHtml() {
  const items = (await wrongItems()).filter((x) => !x.hidden);
  const score = {};
  for (const i of items) score[i.cat] = (score[i.cat] || 0) + (i.n || 1);
  const top = Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (!top.length) return '';
  const { lessons: all } = await lessons();
  const done = await store.get('lessons', {});
  const rows = top.map(([c, n]) => {
    let pick = null;
    if (c === '教學小測驗') {
      const ids = items.filter((x) => x.cat === c).map((x) => x.k.split(':')[1]);
      pick = all.find((l) => l.id === ids[0]);
    } else {
      const ls = (WEAK_LESSONS[c] || []).map((id) => all.find((l) => l.id === id)).filter(Boolean);
      pick = ls.find((l) => !done[l.id]) || ls[0];
    }
    return `<div class="weak-row"><div><b>${esc(c)}</b><small>還沒背熟的錯題 ${items.filter((i) => i.cat === c).length} 題，累計錯 ${n} 次</small></div>
      <div class="weak-btns"><button class="btn sm" data-weak-cat="${esc(c)}">練這類錯題</button>${pick ? `<a class="btn accent sm" href="#lesson/${pick.id}">${done[pick.id] ? '複習' : '看教學'}：${esc(pick.title)}</a>` : ''}</div></div>`;
  });
  return `<section class="weak"><div class="weak-h"><b>你的弱點</b><span class="muted">從錯題練習裡最常錯的分類算出來</span></div>${rows.join('')}</section>`;
}

async function weekHtml() {
  const log = await store.get('log', {});
  const week = [...Array(7)].map((_, i) => addDays(today(), i - 6));
  const sum = (k) => week.reduce((a, d) => a + (log[d]?.[k] || 0), 0);
  const days = week.filter((d) => log[d]);
  const right = sum('right');
  const quiz = sum('quiz');
  return `<section class="week"><div class="weak-h"><b>這 7 天的學習報告</b><span class="muted">${days.length ? `練習了 ${days.length} 天` : '這 7 天還沒有練習'}</span></div>
    <div class="wk-grid"><div><b>${Math.round(sum('listen') / 60)}</b><span>聽力（分鐘）</span></div><div><b>${sum('fresh')}</b><span>新學單字</span></div><div><b>${quiz}</b><span>單字測驗${quiz ? `（答對 ${Math.round((right / quiz) * 100)}%）` : ''}</span></div><div><b>${sum('lessons')}</b><span>完成教學課</span></div><div><b>${sum('sent')}</b><span>複習句子</span></div></div>
    <div class="wk-days">${week.map((d) => `<span class="${log[d] ? 'on' : ''}" title="${d}">${'日一二三四五六'[new Date(d + 'T00:00').getDay()]}</span>`).join('')}</div>
    ${days.length && days.length < 7 ? `<p class="muted small" style="margin:6px 0 0">沒練習的日子：${week.filter((d) => !log[d]).map((d) => d.slice(5).replace('-', '/')).join('、')}</p>` : ''}</section>`;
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
async function updatesHtml() {
  const files = (await Promise.all(UPD_SRC.map((s) => store.data(`updates/${s}.json`, null)))).filter(Boolean);
  if (!files.length) return '';
  const items = files.flatMap((f) => f.items || []).sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 12);
  const ranAuto = files.filter((f) => f.src !== 'content' && f.ran).map((f) => f.ran).sort().pop();
  let seen = '';
  try {
    seen = localStorage.getItem('jp-upd-seen') || '';
    localStorage.setItem('jp-upd-seen', new Date().toISOString().slice(0, 16) + 'Z');
  } catch {}
  const row = (it, i) => `<li class="${i >= 3 ? 'upd-more' : ''}">${seen && it.t > seen ? '<span class="upd-new">新</span>' : ''}<span>${esc(it.text)}</span><small class="muted">${ago(it.t)}</small></li>`;
  return `<section class="upd-card" id="upd-card"><div class="weak-h"><b>最近更新</b><span class="muted">${ranAuto ? `自動更新 ${ago(ranAuto)}有跑` : ''}</span></div>
    ${items.length ? `<ul class="upd-list">${items.map(row).join('')}</ul>` : '<p class="muted small">還沒有更新紀錄。</p>'}
    ${items.length > 3 ? '<button class="btn subtle sm" data-updmore>看更多更新</button>' : ''}</section>`;
}

async function renderHome(el) {
  const done = await store.get('lessons', {});
  const { cats, lessons: all } = await lessons();
  const nextKana = all.find((l) => l.cat === '五十音與發音' && !done[l.id]);
  const next = nextKana || all.find((l) => !done[l.id]);
  const n = all.filter((l) => done[l.id]).length;
  const hour = new Date().getHours();
  const hello = hour < 11 ? '早安！' : hour < 18 ? '午安！' : '晚安！';
  const mobile = matchMedia('(max-width: 760px)').matches;
  const a2hs = window.JP_WEB && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone && !localStorage.getItem('jp-a2hs-ok');
  const groups = cats.map((c) => [c, all.filter((l) => l.cat === c)]).filter(([, ls]) => ls.length);
  let cont = '';
  if (next) {
    const inCat = all.filter((x) => x.cat === next.cat);
    cont = `<section class="card cont" style="--c:${catColor(cats, next.cat)}"><div class="chno">${nextKana ? '第一步：學五十音・' : ''}${esc(next.cat)}・第 ${inCat.indexOf(next) + 1} 課</div>
      <div class="ct">${esc(next.title)}</div><p class="cont-sub">${nextKana ? '剛開始學日文，建議先把「五十音與發音」學完，再開始做每日單字。' : esc(next.summary || '')}</p>
      <a class="btn accent big" href="#lesson/${next.id}">${n ? '繼續上課' : '開始上課'}</a></section>`;
  }
  el.innerHTML = `${a2hs ? `<div class="infobar warn"><span class="ic">${icon('info')}</span><div><b>建議把「日文練習」加到主畫面</b><br><span class="small">直接在 Safari 裡用的話，7 天沒打開，Safari 可能會清掉你的進度。按 Safari 下方的「分享」，選「加入主畫面」。</span></div><button class="btn sm" data-a2hs>知道了</button></div>` : ''}
    <section class="hero"><div class="hero-l"><div class="eyebrow">學習進度</div><div class="hero-big">${n}<span> / ${all.length} 課</span></div><p class="hero-sub">${hello}${n ? '繼續保持，一次一小步。' : '從第一課開始，一次一小步。'}</p></div>${ring(all.length ? Math.round((n / all.length) * 100) : 0, 104)}</section>
    ${cont}
    ${await updatesHtml()}
    <div id="today-box">${await todayHtml()}</div>
    <h2 class="sect-title">教學分類</h2>
    <div class="chgrid">${groups.map(([c, ls], gi) => {
      const fin = ls.filter((l) => done[l.id]).length;
      const nx = ls.find((l) => !done[l.id]);
      // 這類還有沒學的 → 直接進下一課；都學完了 → 到教學頁的這個分類
      return `<a class="chcard" href="${nx ? `#lesson/${nx.id}` : '#lessons'}"${nx ? '' : ` data-lcat="${gi}"`} style="--c:${catColor(cats, c)}"><span class="chno">第 ${gi + 1} 類</span><span class="chname">${esc(c)}</span><span class="chnext">${nx ? `下一課：${esc(nx.title)}` : '✓ 全部學完'}</span><span class="bar"><i style="width:${Math.round((fin / ls.length) * 100)}%"></i></span><span class="chcount">${fin} / ${ls.length} 課</span></a>`;
    }).join('')}</div>
    ${await quizCard()}
    ${await weakHtml()}
    ${await weekHtml()}
    <p class="home-tip">小提示：在 App 裡任何日文上<b>${mobile ? '長按' : '用滑鼠反白'}</b>，就能看意思、讀音和例句，還能加入單字本。</p>`;
}

// ---------- 共用點擊 ----------
async function onClick(e) {
  const dm = e.target.closest('[data-dgmore]');
  if (dm) {
    const c = document.getElementById('dg-shelf');
    c?.classList.toggle('open');
    dm.textContent = c?.classList.contains('open') ? '收起' : `看全部 ${c.querySelectorAll('li').length} 個情境`;
    return;
  }
  const lc = e.target.closest('[data-lcat]');
  if (lc) sessionStorage.setItem('jp-lcat', lc.dataset.lcat);
  const um = e.target.closest('[data-updmore]');
  if (um) {
    const c = document.getElementById('upd-card');
    c?.classList.toggle('open');
    um.textContent = c?.classList.contains('open') ? '收起' : '看更多更新';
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
  const weak = e.target.closest('[data-weak-cat]');
  if (weak) {
    openCat(weak.dataset.weakCat);
    location.hash = 'wrong';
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
  }
  if (page === 'lessons' && (await lessonsListClick(e, view()))) return;
  if (page === 'quiz' && quizClick(e)) return;
  if (page === 'wrong' && (await wrongClick(e, view()))) return;
  if (page === 'words' && (await wordsClick(e, view()))) return;
  if (page === 'dialog' && dialogClick(e, view())) return;
  if (page === 'scene' && (await sceneClick(e, view()))) return;
  if (['listen', 'show', 'ep'].includes(page) && (await listenClick(e, view()))) return;
  if (page === 'videos' && (await videosClick(e, view()))) return;
  if (['lesson', 'drill', 'review'].includes(page)) lessonsClick(e, view());
}

async function badges() {
  updateBadge();
  const n = Object.keys(await getBook()).length;
  $('#nav-words').textContent = n ? String(n) : '';
}

async function start() {
  await store.init();
  const st = await store.settings();
  applyTheme(st.theme);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', async () => applyTheme((await store.settings()).theme));
  setFuriganaMode(st.furigana);
  setRate(st.rate);
  loadExAudio();
  fillIcons(document);
  document.addEventListener('click', onClick);
  window.addEventListener('hashchange', route);
  window.addEventListener('jp-save-fail', () => toast('手機空間不夠，紀錄存不進去。請到設定匯出備份。', 6000));
  window.addEventListener('jp-saved', (e) => ['wrong', 'book'].includes(e.detail) && badges());
  initPop();
  topBar();
  await route();
  badges();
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
    if (y > prev + 8 && y > 60) showNav(false);
    else if (y < prev - 8 || y < 20) showNav(true);
    lastY.set(el, y);
  }, { capture: true, passive: true });
  addEventListener('hashchange', () => showNav(true));
}

// 聽力：選節目、改速度、拖動進度
document.addEventListener('change', (e) => {
  if (['listen', 'show', 'ep'].includes(view().dataset.page)) listenChange(e, view());
});
document.addEventListener('input', (e) => {
  if (['listen', 'show', 'ep'].includes(view().dataset.page)) listenInput(e);
});
