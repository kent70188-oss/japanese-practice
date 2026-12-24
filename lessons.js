// 教學：課程列表、每一課（說明、例句、3 題小測驗）、五十音表、五十音練習、句子複習
import * as store from './store.js';
import { ROWS, ROW_NAMES, BASIC, VOICED, YOON, toKata, romaOf } from './kana.js';
import { rubyHtml } from './ruby.js';
import { speak } from './speak.js';
import { answer, dueKeys, seededShuffle, today } from './srs.js';
import { $, $$, esc, toast, icon } from './ui.js';
import { dialogShelf } from './dialogs.js';

export const lessons = () => store.data('lessons.json', { cats: [], lessons: [] });

// ---------- 五十音表 ----------
function chartHtml(spec) {
  const [kind, rows] = spec === 'yoon' ? ['hira', 'yoon'] : spec.split(':');
  const conv = kind === 'kata' ? toKata : (s) => s;
  if (rows === 'yoon') return `<div class="kana-grid yoon">${YOON.map(([k, r]) => `<button class="kcell" data-say="${k}" lang="ja"><b>${conv(k)}</b><small>${r}</small></button>`).join('')}</div>`;
  return `<div class="kana-grid">${rows.split(',').map((row) => `<div class="krow"><span class="kname">${esc(ROW_NAMES[row] || row)}</span>${ROWS[row].map(([k, r]) => (k ? `<button class="kcell" data-say="${k}" lang="ja"><b>${conv(k)}</b><small>${r}</small></button>` : '<span class="kcell empty"></span>')).join('')}</div>`).join('')}</div>`;
}
const fillCharts = (root) => $$('[data-chart]', root).forEach((el) => (el.innerHTML = chartHtml(el.dataset.chart)));

// ---------- 課程列表（版面參考 Python 從零開始：分類像章節，每類一個顏色、進度圓環、編號課程列） ----------
const CAT_COLORS = ['#5ac8fa', '#34c759', '#f5a623', '#ff6b81', '#bf8cff', '#40c8b8', '#f5c542', '#7aa7ff'];
const catColor = (cats, c) => CAT_COLORS[Math.max(0, cats.indexOf(c)) % CAT_COLORS.length];

let openCat = null; // 目前打開哪一類

// 合併掉的課：舊代號 → 新代號（學完紀錄搬過去，舊連結也會打開新的那課）
const MERGED = { 'gram-59': 'gram-49', 'work-18': 'work-16', 'work-20': 'work-05' };
async function moveMerged() {
  const done = await store.get('lessons', {});
  let changed = false;
  for (const [o, n] of Object.entries(MERGED)) {
    if (o in done) {
      if (!done[n]) done[n] = done[o];
      delete done[o];
      changed = true;
    }
  }
  if (changed) await store.set('lessons', done);
}

export async function renderLessons(root) {
  const { cats, lessons: all } = await lessons();
  await moveMerged();
  const done = await store.get('lessons', {});
  const sent = await store.get('sent', {});
  const due = dueKeys(sent).length;
  const next = all.find((l) => !done[l.id]);
  const n = all.filter((l) => done[l.id]).length;
  if (!cats.includes(openCat)) openCat = next?.cat || cats[0];
  const go = `<section class="card ls-sum"><h2>已經學完 ${n}／${all.length} 課</h2>${next ? `<p>下一課：${esc(next.title)}</p><a class="btn accent big wide" href="#lesson/${next.id}">繼續上課</a>` : '<p>全部學完了！可以隨時回來複習。</p>'}</section>`;
  const nSent = Object.keys(sent).length;
  const review = `<section class="card ls-sum ls-rv"><h2>句子複習</h2>${due ? `<p>今天有 ${due} 句要複習</p><a class="btn accent big wide" href="#review">開始複習</a>` : `<p>${nSent ? `今天的句子都複習完了，學過 ${nSent} 句。` : '學完一課（做完小測驗）後，那課的例句會照遺忘曲線回來考你。'}</p>`}</section>`;
  root.innerHTML = `<header class="page-head"><h1>教學</h1></header>
    ${due ? review + go : go + review}
    <h2 class="sect-title">教學分類</h2>
    <div class="chgrid">${cats.map((c, gi) => {
      const ls = all.filter((l) => l.cat === c);
      const fin = ls.filter((l) => done[l.id]).length;
      return `<button class="chcard" data-lcat="${gi}" aria-pressed="${c === openCat}" style="--c:${catColor(cats, c)}"><span class="chno">第 ${gi + 1} 類</span><span class="chname">${esc(c)}</span><span class="bar"><i style="width:${Math.round((fin / ls.length) * 100)}%"></i></span><span class="chcount">${fin} / ${ls.length} 課</span></button>`;
    }).join('')}</div>
    <div id="cat-list">${await catList()}</div>
    <h2 class="sect-title">練習</h2>
    <div class="tiles"><a class="tile" href="#kana"><span class="tile-ic" lang="ja">あ</span><b>五十音表</b><span>點字聽發音</span></a><a class="tile" href="#drill"><span class="tile-ic">✎</span><b>五十音練習</b><span>看假名選拼音</span></a></div>
    ${await dialogShelf()}`;
}

// 點分類卡，課程就列在下面
async function catList() {
  const { cats, lessons: all } = await lessons();
  const done = await store.get('lessons', {});
  const todo = !!(await store.get('settings', {})).lessonsTodo;
  const next = all.find((l) => !done[l.id]);
  const ls = all.filter((l) => l.cat === openCat);
  const show = todo ? ls.filter((l) => !done[l.id]) : ls;
  return `<section class="lesson-group" style="--c:${catColor(cats, openCat)}"><div class="chhead"><h2 class="chname">${esc(openCat)}</h2></div>
    <div class="seg ls-filter"><button data-lstodo="0" aria-selected="${!todo}">全部<span class="count">${ls.length}</span></button><button data-lstodo="1" aria-selected="${todo}">還沒學的<span class="count">${ls.filter((l) => !done[l.id]).length}</span></button></div>
    ${show.length ? `<ul class="lesson-list">${show.map((l) => {
      const isNext = next && l.id === next.id;
      return `<li><a href="#lesson/${l.id}" class="${done[l.id] ? 'done' : ''}${isNext ? ' next' : ''}"><span class="check">${done[l.id] ? '✓' : ls.indexOf(l) + 1}</span><span class="lt"><b>${esc(l.title)}</b><small>${esc(l.summary || '')}</small></span>${isNext ? '<span class="nexttag">下一課</span>' : '<span class="arr" aria-hidden="true">›</span>'}</a></li>`;
    }).join('')}</ul>` : '<p class="muted small all-done">✓ 這個分類都學完了</p>'}</section>`;
}

// 教學列表：點分類卡、「全部／還沒學的」
export async function lessonsListClick(e, root) {
  const c = e.target.closest('[data-lcat]');
  const b = e.target.closest('[data-lstodo]');
  if (!c && !b) return false;
  if (c) {
    openCat = (await lessons()).cats[Number(c.dataset.lcat)];
    $$('[data-lcat]', root).forEach((x) => x.setAttribute('aria-pressed', x === c));
  } else await store.set('settings', { ...(await store.get('settings', {})), lessonsTodo: b.dataset.lstodo === '1' });
  $('#cat-list', root).innerHTML = await catList();
  if (c) $('#cat-list', root).scrollIntoView({ block: 'start', behavior: 'smooth' });
  return true;
}

// ---------- 一課 ----------
let cur = null;
export async function renderLesson(root, id) {
  const { lessons: all } = await lessons();
  id = MERGED[id] || id;
  await moveMerged();
  const i = all.findIndex((l) => l.id === id);
  const l = all[i];
  if (!l) {
    root.innerHTML = '<p class="muted">找不到這一課。</p>';
    return;
  }
  const done = await store.get('lessons', {});
  const qs = await store.get('lessonQuiz', {});
  cur = { l, picks: qs[l.id] || [], next: all[i + 1] };
  const { cats } = await lessons();
  openCat = l.cat; // 按返回時，教學頁停在這一類
  const inCat = all.filter((x) => x.cat === l.cat);
  const k = inCat.indexOf(l) + 1;
  root.innerHTML = `<header class="page-head"><a class="btn back" href="#lessons"><span class="ic">${icon('back')}</span>教學</a></header>
    <article class="lesson" style="--c:${catColor(cats, l.cat)}">
      <div class="lhero"><div class="chno">${esc(l.cat)}・第 ${k} 課／共 ${inCat.length} 課</div>
      <h1>${esc(l.title)}</h1>${l.summary ? `<p class="goal"><b>目標</b>${esc(l.summary)}</p>` : ''}
      <div class="lprog"><div style="width:${Math.round((k / inCat.length) * 100)}%"></div></div>${done[l.id] ? '<span class="lh-done">✓ 已學完</span>' : ''}</div>
      <div class="lesson-body" data-lookup>${l.body}</div>
      <h2>例句</h2>
      <div class="ex-list">${l.ex.map(([jp, zh]) => `<div class="ex"><div class="jp" lang="ja" data-lookup>${rubyHtml(jp)} <button class="icon-btn" data-say="${esc(jp)}" aria-label="唸這句"><span class="ic">${icon('speaker')}</span></button></div><div class="zh">${esc(zh)}</div></div>`).join('')}</div>
      <h2>小測驗</h2>
      <div id="lq">${l.quiz.map((q, n) => quizQ(q, n, cur.picks[n])).join('')}</div>
      <div id="lesson-end">${endHtml(done[l.id])}</div>
      <nav class="lnav" aria-label="同一類的上一課、下一課">
        ${inCat[k - 2] ? `<a class="btn lnav-prev" href="#lesson/${inCat[k - 2].id}"><span>← 上一課</span><small>${esc(inCat[k - 2].title)}</small></a>` : '<span></span>'}
        ${inCat[k] ? `<a class="btn lnav-next" href="#lesson/${inCat[k].id}"><span>下一課 →</span><small>${esc(inCat[k].title)}</small></a>` : '<span></span>'}
      </nav>
    </article>`;
  fillCharts(root);
}

function quizQ(q, n, pick) {
  const answered = pick !== undefined && pick !== null;
  return `<div class="lq" data-n="${n}"><p><b>${n + 1}.</b> ${rubyHtml(q.q)}</p>
    <div class="opts">${q.o.map((o, k) => `<button class="opt ${answered && k === q.a ? 'right' : ''} ${answered && k === pick && k !== q.a ? 'wrong' : ''}" data-lq="${n}:${k}" ${answered ? 'disabled' : ''}>${rubyHtml(o)}</button>`).join('')}</div>
    ${answered ? `<div class="fb ${pick === q.a ? 'ok' : 'bad'}">${pick === q.a ? '答對了！' : '答錯了。'}${rubyHtml(q.why)}</div>` : ''}</div>`;
}

function endHtml(isDone) {
  const nx = cur.next ? `<a class="btn accent next-btn" href="#lesson/${cur.next.id}"><span>下一課 →</span><small>${esc(cur.next.title)}</small></a>` : '<a class="btn accent" href="#lessons">回到課程列表</a>';
  if (isDone) return `<p class="done-note">✓ 已經學完這一課，例句已加入句子複習。</p><div class="q-actions wrap">${nx}</div>`;
  return `<p class="muted small">3 題都做完就會記為學完，例句會加入「句子複習」，照遺忘曲線複習。</p>`;
}

async function pickLesson(n, k) {
  const { l } = cur;
  if (cur.picks[n] !== undefined && cur.picks[n] !== null) return;
  cur.picks[n] = k;
  const qs = await store.get('lessonQuiz', {});
  qs[l.id] = cur.picks;
  await store.set('lessonQuiz', qs);
  const box = $(`.lq[data-n="${n}"]`);
  box.outerHTML = quizQ(l.quiz[n], n, k);
  if (k !== l.quiz[n].a) {
    const wrong = await store.get('wrong', {});
    const key = `lesson:${l.id}:${n}`;
    const r = (wrong[key] ||= { kind: 'lesson', first: today(), n: 0 });
    r.n++;
    r.last = today();
    r.hidden = false;
    await store.set('wrong', wrong);
  }
  if (l.quiz.every((_, i) => cur.picks[i] !== undefined && cur.picks[i] !== null)) await finish();
}

async function finish() {
  const { l } = cur;
  const done = await store.get('lessons', {});
  if (!done[l.id]) {
    done[l.id] = today();
    await store.set('lessons', done);
    const sent = await store.get('sent', {});
    l.ex.forEach(([jp, zh], n) => {
      const id = `${l.id}#${n}`;
      if (!sent[id]) sent[id] = { jp, zh, from: l.title, due: today(), st: 0, n: 0, w: 0 };
    });
    await store.set('sent', sent);
    const log = await store.get('log', {});
    const d = (log[today()] ||= {});
    d.lessons = (d.lessons || 0) + 1;
    await store.set('log', log);
    toast('學完這一課了！例句已加入句子複習');
  }
  $('#lesson-end').innerHTML = endHtml(true);
}

// ---------- 五十音表頁 ----------
export function renderKana(root, kind = 'hira') {
  const conv = kind === 'kata' ? 'kata' : 'hira';
  root.innerHTML = `<header class="page-head"><a class="btn back" href="#lessons"><span class="ic">${icon('back')}</span>教學</a><h1>五十音表</h1></header>
    <div class="seg"><a href="#kana/hira" class="${conv === 'hira' ? 'on' : ''}">平假名</a><a href="#kana/kata" class="${conv === 'kata' ? 'on' : ''}">片假名</a></div>
    <p class="muted small">點字可以聽發音。</p>
    <h3>清音</h3>${chartHtml(`${conv}:${BASIC.join(',')}`)}
    <h3>濁音、半濁音</h3>${chartHtml(`${conv}:${VOICED.join(',')}`)}
    <h3>拗音</h3>${chartHtml(`${conv}:yoon`)}
    <p><a class="btn accent" href="#drill">開始五十音練習</a></p>`;
}

// ---------- 五十音練習 ----------
const SETS = {
  hb: ['平假名・清音', () => BASIC.flatMap((r) => ROWS[r].map((x) => x[0])).filter(Boolean)],
  hv: ['平假名・濁音', () => VOICED.flatMap((r) => ROWS[r].map((x) => x[0])).filter(Boolean)],
  hy: ['平假名・拗音', () => YOON.map((x) => x[0])],
  kb: ['片假名・清音', () => BASIC.flatMap((r) => ROWS[r].map((x) => x[0])).filter(Boolean).map(toKata)],
  kv: ['片假名・濁音', () => VOICED.flatMap((r) => ROWS[r].map((x) => x[0])).filter(Boolean).map(toKata)],
  ky: ['片假名・拗音', () => YOON.map((x) => toKata(x[0]))],
};
let drill = null;

export async function renderDrill(root, set) {
  const stats = await store.get('drill', {});
  drill = null;
  if (!set || !SETS[set]) {
    const weak = Object.entries(stats.miss || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
    root.innerHTML = `<header class="page-head"><a class="btn back" href="#lessons"><span class="ic">${icon('back')}</span>教學</a><h1>五十音練習</h1></header>
      <p class="muted">看假名，選出正確的羅馬拼音。每次 20 題。</p>
      <div class="tiles">${Object.entries(SETS).map(([k, [name]]) => `<a class="tile" href="#drill/${k}"><b>${name}</b><span>${stats.best?.[k] != null ? `最好成績 ${stats.best[k]}/20` : '還沒練過'}</span></a>`).join('')}</div>
      ${weak.length ? `<h3>常錯的假名</h3><p class="weak-kana" lang="ja">${weak.map(([k, n]) => `<button class="kcell" data-say="${k}"><b>${k}</b><small>${romaOf(k)}・錯 ${n} 次</small></button>`).join('')}</p>` : ''}`;
    return;
  }
  const pool = SETS[set][1]();
  const qs = seededShuffle(pool, Date.now()).slice(0, 20);
  drill = { set, qs, i: 0, right: 0, pool };
  drawDrill(root);
}

function drawDrill(root) {
  const d = drill;
  if (d.i >= d.qs.length) {
    root.innerHTML = `<header class="page-head"><a class="btn back" href="#drill"><span class="ic">${icon('back')}</span>五十音練習</a></header>
      <div class="qcard done"><h2>${d.right} / ${d.qs.length}</h2><p>${d.right === d.qs.length ? '全對！太厲害了' : '答錯的假名會列在「常錯的假名」。'}</p>
      <div class="q-actions"><a class="btn accent" href="#drill/${d.set}">再練一次</a><a class="btn subtle" href="#drill">換一組</a></div></div>`;
    return;
  }
  const k = d.qs[d.i];
  const right = romaOf(k);
  const opts = seededShuffle([right, ...seededShuffle([...new Set(d.pool.map(romaOf))].filter((r) => r !== right), k + d.i).slice(0, 3)], k);
  root.innerHTML = `<header class="page-head"><a class="btn back" href="#drill"><span class="ic">${icon('back')}</span>五十音練習</a><h1>${esc(SETS[d.set][0])}</h1></header>
    <div class="progress"><div style="width:${(d.i / d.qs.length) * 100}%"></div></div>
    <div class="qcard"><div class="big kana-big" lang="ja">${k}</div>
    <div class="opts four">${opts.map((o) => `<button class="opt" data-drill="${o}">${o}</button>`).join('')}</div><div id="fb"></div></div>`;
}

async function pickDrill(root, o) {
  const d = drill;
  const k = d.qs[d.i];
  const ok = o === romaOf(k);
  $$('.opt', root).forEach((b) => {
    b.disabled = true;
    if (b.dataset.drill === romaOf(k)) b.classList.add('right');
    else if (b.dataset.drill === o) b.classList.add('wrong');
  });
  speak(k);
  const stats = await store.get('drill', {});
  stats.miss ||= {};
  if (ok) d.right++;
  else stats.miss[k] = (stats.miss[k] || 0) + 1;
  d.i++;
  if (d.i >= d.qs.length) {
    stats.best ||= {};
    stats.best[d.set] = Math.max(stats.best[d.set] || 0, d.right);
  }
  await store.set('drill', stats);
  setTimeout(() => drill === d && $('#view').dataset.page === 'drill' && drawDrill(root), ok ? 600 : 1400); // 等的時候已經離開或換一組，就不要蓋掉那一頁
}

// ---------- 句子複習 ----------
let rev = null;
export async function renderReview(root) {
  const sent = await store.get('sent', {});
  const keys = dueKeys(sent, today(), 60);
  rev = { keys, i: 0, shown: false };
  drawReview(root, sent);
}

function drawReview(root, sent) {
  const total = Object.keys(sent).length;
  if (rev.i >= rev.keys.length) {
    root.innerHTML = `<header class="page-head"><a class="btn back" href="#lessons"><span class="ic">${icon('back')}</span>教學</a><h1>句子複習</h1></header>
      <div class="qcard done"><p>${rev.keys.length ? '今天的句子複習完了！' : total ? '今天沒有要複習的句子。' : '還沒有句子。學完一課教學，例句就會加進來。'}</p>
      <p class="muted small">共 ${total} 句，照遺忘曲線排程（1、2、4、7、15、30 天，之後每 60 天）。</p></div>`;
    return;
  }
  const s = sent[rev.keys[rev.i]];
  root.innerHTML = `<header class="page-head"><a class="btn back" href="#lessons"><span class="ic">${icon('back')}</span>教學</a><h1>句子複習</h1><span class="muted small">${rev.i + 1} / ${rev.keys.length}</span></header>
    <div class="qcard"><div class="muted small">${esc(s.from || '')}</div>
    <div class="sentence jp" lang="ja" data-lookup>${rubyHtml(s.jp)}</div>
    <button class="btn" data-say="${esc(s.jp)}"><span class="ic">${icon('speaker')}</span>聽</button>
    <div class="reveal ${rev.shown ? '' : 'hidden'}"><div class="zh big-zh">${esc(s.zh)}</div></div>
    <div class="q-actions">${rev.shown ? '<button class="btn" data-rev="0">忘了</button><button class="btn accent" data-rev="1">記得</button>' : '<button class="btn accent" data-rev="show">想好了，看中文</button>'}</div>
    <p class="muted small">先自己想這句是什麼意思，再看中文。</p></div>`;
  if (!rev.shown) setTimeout(() => speak(s.jp), 250);
}

async function pickReview(root, v) {
  const sent = await store.get('sent', {});
  if (v === 'show') {
    rev.shown = true;
    return drawReview(root, sent);
  }
  if (!rev.shown) return; // 連按兩下只算一次
  rev.shown = false;
  const id = rev.keys[rev.i];
  const { jp, zh, from } = sent[id];
  sent[id] = { jp, zh, from, ...answer(sent[id], v === '1') };
  await store.set('sent', sent);
  const log = await store.get('log', {});
  const d = (log[today()] ||= {});
  d.sent = (d.sent || 0) + 1;
  await store.set('log', log);
  rev.i++;
  drawReview(root, sent);
}

export function lessonsClick(e, root) {
  const b = e.target.closest('[data-lq], [data-drill], [data-rev]');
  if (!b) return false;
  if (b.dataset.lq) {
    const [n, k] = b.dataset.lq.split(':').map(Number);
    pickLesson(n, k);
  } else if (b.dataset.drill) pickDrill(root, b.dataset.drill);
  else if (b.dataset.rev) pickReview(root, b.dataset.rev);
  return true;
}
