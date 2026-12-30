// 場景單字（跟英文練習一樣）：便利商店、居酒屋、藥妝店…每個場景 25～35 個字，每個字都有自己寫的生活例句
// 可以一個一個加入單字本，或整個場景一次加入（加入後會排進每日單字測驗）
import * as store from './store.js';
import { rubyHtml, wordRuby } from './ruby.js';
import { getBook, keyOfEntry } from './book.js';
import { today } from './srs.js';
import { esc, icon, toast } from './ui.js';

let quiz = null; // 場景小測驗：{ id, qs:[{i, opts}], n, picks:[] }
const QN = 10;
const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
function makeQuiz(s, rev = false) {
  const idx = shuffle(s.words.map((_, i) => i)).slice(0, Math.min(QN, s.words.length));
  const qs = idx.map((i) => {
    const others = shuffle(s.words.map((_, k) => k).filter((k) => k !== i && s.words[k].zh !== s.words[i].zh && s.words[k].w !== s.words[i].w)).slice(0, 3);
    return { i, opts: shuffle([i, ...others]) };
  });
  return { id: s.id, qs, n: 0, picks: [], rev };
}

const scenes = async () => (await store.data('scenes.json', { scenes: [] })).scenes;

/** 單字頁「場景」分頁 */
export async function sceneList() {
  const list = await scenes();
  const book = await getBook();
  return `<p class="muted small">在日本生活、打工常遇到的場景，每個字都有生活例句。點進去可以聽發音、加入單字本。</p>
    <div class="tiles">${list.map((s) => {
      const n = s.words.filter((w) => book[keyOfEntry(w.w, w.r)]).length;
      return `<a class="tile" href="#scene/${s.id}"><b>${esc(s.icon)} ${esc(s.title)}</b><span>${s.words.length} 個字${n ? `・單字本 ${n}` : ''}</span><span>${esc(s.desc)}</span></a>`;
    }).join('')}</div>`;
}

export async function renderScene(root, id) {
  const s = (await scenes()).find((x) => x.id === id);
  if (!s) return (root.innerHTML = '<p class="muted">找不到這個場景。</p>');
  if (quiz && quiz.id === id) return renderQuiz(root, s);
  const book = await getBook();
  const all = s.words.every((w) => book[keyOfEntry(w.w, w.r)]);
  root.innerHTML = `<header class="page-head"><a class="btn back" href="#words"><span class="ic">${icon('back')}</span>單字</a></header>
    <h1 class="dg-title">${esc(s.icon)} ${esc(s.title)}</h1><p class="muted">${esc(s.desc)}</p>
    <div class="sc-quiz-btns"><button class="btn accent sc-quiz-btn" data-scq="${s.id}">小測驗：看日文選中文</button><button class="btn accent sc-quiz-btn" data-scq="${s.id}" data-rev="1">小測驗：看中文選日文</button></div>
    <p class="muted small">每次隨機 ${Math.min(QN, s.words.length)} 題</p>
    <div class="toolbar"><span class="muted small">${s.words.length} 個字</span><span class="spacer"></span>
      <button class="btn sm ${all ? '' : 'accent'}" data-scall="${s.id}" ${all ? 'disabled' : ''}>${all ? '✓ 全部都在單字本' : '＋ 整個場景加入單字本'}</button></div>
    <div class="wlist">${s.words.map((w, i) => {
      const on = !!book[keyOfEntry(w.w, w.r)];
      return `<div class="witem sc-item"><div class="wmain">
        <div class="wjp jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))} <button class="icon-btn" data-say="${esc(w.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button></div>
        <div class="wzh">${esc(w.zh)}</div>
        <div class="sc-ex"><span class="jp" lang="ja" data-lookup>${rubyHtml(w.ex)}</span> <button class="icon-btn" data-say="${esc(w.ex)}" aria-label="唸例句"><span class="ic">${icon('speaker')}</span></button><br><span class="muted small">${esc(w.exz)}</span></div></div>
        <div class="wbtns"><button class="btn sm" data-scw="${s.id}:${i}">${on ? '✓ 已加入' : '＋ 單字本'}</button></div></div>`;
    }).join('')}</div>`;
}

async function renderQuiz(root, s) {
  const back = `<header class="page-head"><button class="btn back" data-scqx="1"><span class="ic">${icon('back')}</span>${esc(s.title)}</button></header>`;
  const q = quiz.qs[quiz.n];
  if (!q) {
    const right = quiz.qs.filter((x, k) => quiz.picks[k] === x.i).length;
    const wrong = quiz.qs.filter((x, k) => quiz.picks[k] !== x.i);
    const book = await getBook();
    const need = wrong.filter((x) => !book[keyOfEntry(s.words[x.i].w, s.words[x.i].r)]);
    root.innerHTML = `${back}<section class="card sc-quiz"><h2>${esc(s.icon)} ${esc(s.title)}：答對 ${right}／${quiz.qs.length} 題</h2>
      ${wrong.length ? `<p class="muted">答錯的字：</p><ul class="sc-wrong">${wrong.map((x) => { const w = s.words[x.i]; return `<li><span class="jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))}</span>　${esc(w.zh)}</li>`; }).join('')}</ul>` : '<p>全部答對，太厲害了！</p>'}
      <div class="sc-quiz-end">${need.length ? `<button class="btn accent" data-scqadd="${need.map((x) => x.i).join(',')}">把答錯的 ${need.length} 個字加入單字本</button>` : ''}
      <button class="btn" data-scq="${s.id}"${quiz.rev ? ' data-rev="1"' : ''}>再測一次</button><button class="btn" data-scqx="1">回到場景</button></div></section>`;
    return;
  }
  const w = s.words[q.i];
  const pick = quiz.picks[quiz.n];
  const done = pick !== undefined;
  root.innerHTML = `${back}<section class="card sc-quiz" aria-live="polite">
    <p class="muted small">第 ${quiz.n + 1}／${quiz.qs.length} 題・${quiz.rev ? '這個意思的日文是哪一個？' : '這個字是什麼意思？'}</p>
    ${quiz.rev ? `<p class="sc-q">${esc(w.zh)}</p>` : `<p class="sc-q jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))} <button class="icon-btn" data-say="${esc(w.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button></p>`}
    <div class="opts">${q.opts.map((k) => `<button class="opt ${quiz.rev ? 'jp' : ''} ${done && k === q.i ? 'right' : ''} ${done && k === pick && k !== q.i ? 'wrong' : ''}" data-scqa="${k}" ${quiz.rev ? 'lang="ja"' : ''} ${done ? 'disabled' : ''}>${quiz.rev ? (done ? rubyHtml(wordRuby(s.words[k].w, s.words[k].r)) : esc(s.words[k].w)) : esc(s.words[k].zh)}</button>`).join('')}</div>
    ${done ? `<div class="fb ${pick === q.i ? 'ok' : 'bad'}">${pick === q.i ? '答對了！' : `答錯了，是「${quiz.rev ? esc(w.w) : esc(w.zh)}」。`}${quiz.rev ? ` <button class="icon-btn" data-say="${esc(w.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button>` : ''}<br><span class="jp" lang="ja">${rubyHtml(w.ex)}</span><br><span class="muted small">${esc(w.exz)}</span></div>
      <button class="btn accent wide" data-scqn="1">${quiz.n + 1 < quiz.qs.length ? '下一題' : '看結果'}</button>` : ''}
  </section>`;
}

async function addWords(s, idxs) {
  const book = await getBook();
  let n = 0;
  for (const i of idxs) {
    const w = s.words[i];
    const k = keyOfEntry(w.w, w.r);
    if (book[k]) continue;
    book[k] = { w: w.w, r: w.r, zh: w.zh, en: '', id: null, pos: 'n', added: today(), scene: s.id };
    n++;
  }
  await store.set('book', book);
  return n;
}

export async function sceneClick(e, root) {
  const qb = e.target.closest('[data-scq], [data-scqa], [data-scqn], [data-scqx], [data-scqadd]');
  if (qb) {
    const d = qb.dataset;
    if (d.scq) {
      quiz = makeQuiz((await scenes()).find((x) => x.id === d.scq), !!d.rev);
    } else if (!quiz) return true;
    else if (d.scqa !== undefined) quiz.picks[quiz.n] = Number(d.scqa);
    else if (d.scqn) quiz.n++;
    else if (d.scqadd) {
      const s = (await scenes()).find((x) => x.id === quiz.id);
      const n = await addWords(s, d.scqadd.split(',').map(Number));
      toast(`加入了 ${n} 個字，會排進每日單字測驗`);
      qb.remove();
      return true;
    } else if (d.scqx) {
      const id = quiz.id;
      quiz = null;
      renderScene(root, id);
      window.scrollTo(0, 0);
      return true;
    }
    renderScene(root, quiz.id);
    if (d.scq || d.scqn) window.scrollTo(0, 0);
    return true;
  }
  const one = e.target.closest('[data-scw]');
  if (one) {
    const [id, i] = one.dataset.scw.split(':');
    const s = (await scenes()).find((x) => x.id === id);
    const w = s.words[Number(i)];
    const book = await getBook();
    const k = keyOfEntry(w.w, w.r);
    if (book[k]) {
      delete book[k];
      await store.set('book', book);
    } else await addWords(s, [Number(i)]);
    renderScene(root, id);
    return true;
  }
  const all = e.target.closest('[data-scall]');
  if (all) {
    const s = (await scenes()).find((x) => x.id === all.dataset.scall);
    const n = await addWords(s, s.words.map((_, i) => i));
    toast(`加入了 ${n} 個字，會排進每日單字測驗（一天最多 10 個新字）`);
    renderScene(root, s.id);
    return true;
  }
  return false;
}
