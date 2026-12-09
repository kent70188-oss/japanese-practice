// 日文練習：主程式（換頁、首頁、共用的點擊）
import * as store from './store.js';
import { $, esc, toast } from './ui.js';
import { setFuriganaMode } from './ruby.js';
import { speak, setRate } from './speak.js';
import { renderQuiz, quizClick, todayStatus } from './quiz.js';
import { renderLessons, renderLesson, renderKana, renderDrill, renderReview, lessonsClick, lessons } from './lessons.js';
import { renderDict, renderWord } from './dict.js';
import { renderSettings, cloud } from './settings.js';
import { initPop } from './pop.js';
import { dueKeys, today, addDays } from './srs.js';

const main = () => $('#view');
const scrolls = new Map(); // 每一頁的捲動位置（按返回時回到原本看的地方）

const ROUTES = {
  home: renderHome,
  quiz: renderQuiz,
  lessons: renderLessons,
  lesson: (el, id) => renderLesson(el, id),
  kana: (el, k) => renderKana(el, k),
  drill: (el, s) => renderDrill(el, s),
  review: renderReview,
  dict: (el, q) => renderDict(el, q ? decodeURIComponent(q) : sessionStorage.getItem('jp-dict-q') || ''),
  word: (el, id, hint) => renderWord(el, id, hint ? decodeURIComponent(hint) : ''),
  settings: renderSettings,
};
const TAB_OF = { lesson: 'lessons', kana: 'lessons', drill: 'lessons', review: 'lessons', word: 'dict' };

let lastHash = null;
async function route() {
  if (lastHash !== null) scrolls.set(lastHash, window.scrollY);
  const hash = location.hash.slice(1) || 'home';
  lastHash = hash;
  const [name, ...args] = hash.split('/');
  const fn = ROUTES[name] || renderHome;
  const tab = TAB_OF[name] || name;
  document.querySelectorAll('#nav [data-tab]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  const el = main();
  el.dataset.page = name;
  try {
    await fn(el, ...args);
  } catch (err) {
    console.error(err);
    el.innerHTML = `<p class="err">這一頁出了問題：${esc(err.message || err)}</p>`;
  }
  window.scrollTo(0, scrolls.get(hash) || 0);
}

// ---------- 首頁 ----------
async function renderHome(el) {
  const st = await todayStatus();
  const done = await store.get('lessons', {});
  const { lessons: all } = await lessons();
  const next = all.find((l) => !done[l.id]);
  const sentDue = dueKeys(await store.get('sent', {})).length;
  const kanaDone = all.filter((l) => l.cat === '五十音與發音').every((l) => done[l.id]);
  const log = await store.get('log', {});
  const week = [...Array(7)].map((_, i) => addDays(today(), i - 6));
  const sum = (k) => week.reduce((a, d) => a + (log[d]?.[k] || 0), 0);
  const days = week.filter((d) => log[d]).length;
  const quizPct = st.total ? Math.round((st.done / st.total) * 100) : 100;
  el.innerHTML = `<header class="page-head"><h1>今天的任務</h1><span class="muted small">${new Date().toLocaleDateString('zh-TW', { month: 'long', day: 'numeric', weekday: 'short' })}</span></header>
    ${!kanaDone ? `<div class="hint-card">剛開始學日文？建議先把「五十音與發音」學完，再開始做每日單字。</div>` : ''}
    <a class="task" href="#quiz"><div><b>單字測驗</b><span>${st.total ? `${st.done} / ${st.total} 題（複習 ${st.review}、新字 ${st.fresh}）` : '今天沒有題目'}</span></div>
      <div class="ring" style="--p:${quizPct}">${st.done >= st.total && st.total ? '✓' : quizPct + '%'}</div></a>
    <a class="task" href="${next ? '#lesson/' + next.id : '#lessons'}"><div><b>教學</b><span>${next ? `下一課：${esc(next.title)}` : '目前的課都學完了'}</span></div><div class="ring" style="--p:${Math.round((Object.keys(done).length / Math.max(1, all.length)) * 100)}">${Object.keys(done).length}/${all.length}</div></a>
    <a class="task" href="#review"><div><b>句子複習</b><span>${sentDue ? `${sentDue} 句到期` : '今天沒有要複習的句子'}</span></div><div class="ring" style="--p:${sentDue ? 0 : 100}">${sentDue || '✓'}</div></a>
    <div class="task soon"><div><b>聽力、寫作</b><span>之後的版本加入</span></div></div>
    <section class="card week"><h2>這 7 天</h2>
      <div class="stats"><div><b>${days}</b><span>天有練習</span></div><div><b>${sum('quiz')}</b><span>題單字</span></div><div><b>${sum('fresh')}</b><span>個新字</span></div><div><b>${sum('lessons')}</b><span>課教學</span></div></div>
      <div class="days">${week.map((d) => `<span class="${log[d] ? 'on' : ''}" title="${d}">${'日一二三四五六'[new Date(d + 'T00:00').getDay()]}</span>`).join('')}</div>
    </section>`;
}

// ---------- 共用點擊 ----------
function onClick(e) {
  const say = e.target.closest('[data-say]');
  if (say) {
    e.preventDefault();
    e.stopPropagation();
    speak(say.dataset.say, { word: !!say.dataset.word });
    return;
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
  // 點到目前這一頁的連結（例如「再練一次」）也要重新整理
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === location.hash) {
    e.preventDefault();
    route();
    return;
  }
  const page = main().dataset.page;
  if (page === 'quiz' && quizClick(e)) return;
  if (['lesson', 'drill', 'review'].includes(page)) lessonsClick(e, main());
}

async function start() {
  await store.init();
  const st = await store.settings();
  setFuriganaMode(st.furigana);
  setRate(st.rate);
  document.addEventListener('click', onClick);
  window.addEventListener('hashchange', route);
  window.addEventListener('jp-save-fail', () => toast('手機空間不夠，紀錄存不進去。請到設定匯出備份。', 6000));
  initPop();
  await route();
  cloud.auto();
}

start();
