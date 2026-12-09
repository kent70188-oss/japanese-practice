// 錯題練習（跟英文練習一樣）：答錯自動收進來；可以練習、按「背熟了」隱藏，也能找回來（會標示之前錯過）
import * as store from './store.js';
import { loadWords, wordOf, optionsFor, optLabel } from './quiz.js';
import { lessons } from './lessons.js';
import { rubyHtml, wordRuby } from './ruby.js';
import { speak } from './speak.js';
import { seededShuffle, today } from './srs.js';
import { $, $$, esc, icon, N5_POS } from './ui.js';

// 錯題分類（首頁「你的弱點」也用）
const GROUP = { v1: '動詞', v5: '動詞', vk: '動詞', vsi: '動詞', vs: '名詞', 'adj-i': '形容詞', 'adj-na': '形容詞', n: '名詞', pron: '名詞', num: '名詞', adv: '副詞與其他', adn: '副詞與其他', conj: '副詞與其他', int: '副詞與其他' };
export const catOf = (k, it) => (it.kind === 'lesson' ? '教學小測驗' : GROUP[wordOf(k)?.pos] || '名詞');

const ui = { tab: 'word', showHidden: false, cat: 'all', practice: null };

export async function wrongItems() {
  await loadWords();
  const wrong = await store.get('wrong', {});
  return Object.entries(wrong).map(([k, it]) => ({ k, ...it, cat: catOf(k, it) }));
}
export const openCat = (cat) => Object.assign(ui, { tab: cat === '教學小測驗' ? 'lesson' : 'word', cat, practice: null });

export async function renderWrong(root, arg) {
  if (arg === 'practice' && ui.practice) return drawPractice(root);
  ui.practice = null;
  const all = await wrongItems();
  const words = all.filter((x) => x.kind !== 'lesson');
  const ls = all.filter((x) => x.kind === 'lesson');
  const list = (ui.tab === 'word' ? words : ls).filter((x) => (ui.showHidden || !x.hidden) && (ui.cat === 'all' || x.cat === ui.cat || ui.tab === 'lesson'));
  list.sort((a, b) => !!a.hidden - !!b.hidden || (b.last || '').localeCompare(a.last || '') || b.n - a.n);
  const active = words.filter((x) => !x.hidden);
  const cats = [...new Set(words.map((x) => x.cat))];
  const L = ui.tab === 'lesson' ? await lessons() : null;
  root.innerHTML = `<header class="page-head"><h1>錯題練習</h1>
      <div class="actions"><button class="btn accent" data-w="start" ${active.length ? '' : 'disabled'}>開始練習</button></div></header>
    ${all.length ? `<div class="seg" role="tablist"><button data-wtab="word" aria-selected="${ui.tab === 'word'}">單字<span class="count">${words.filter((x) => !x.hidden).length}</span></button><button data-wtab="lesson" aria-selected="${ui.tab === 'lesson'}">教學小測驗<span class="count">${ls.filter((x) => !x.hidden).length}</span></button></div>
    <div class="toolbar">${ui.tab === 'word' && cats.length > 1 ? `<select id="w-cat"><option value="all">全部分類</option>${cats.map((c) => `<option ${ui.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
      <span class="spacer"></span><label class="chk"><input type="checkbox" id="w-hidden" ${ui.showHidden ? 'checked' : ''}> 顯示背熟了的</label></div>` : ''}
    ${!all.length ? `<div class="empty"><b>還沒有錯題</b>做每日單字測驗和教學小測驗時，答錯的題目會自動收到這裡。</div>`
      : !list.length ? `<div class="empty"><b>${ui.showHidden ? '這裡沒有錯題' : '都背熟了'}</b>${ui.showHidden ? '' : '勾「顯示背熟了的」可以找回隱藏的題目。'}</div>`
      : `<div class="wlist">${list.map((x) => (x.kind === 'lesson' ? lessonRow(x, L) : wordRow(x))).join('')}</div>`}`;
  root.querySelector('#w-hidden')?.addEventListener('change', (e) => ((ui.showHidden = e.target.checked), renderWrong(root)));
  root.querySelector('#w-cat')?.addEventListener('change', (e) => ((ui.cat = e.target.value), renderWrong(root)));
}

const when = (d) => (d ? d.slice(5).replace('-', '/') : '');
function wordRow(x) {
  const w = wordOf(x.k);
  if (!w) return '';
  return `<div class="witem ${x.hidden ? 'hid' : ''}">
    <div class="wmain"><div class="wjp jp" lang="ja" data-lookup>${rubyHtml(wordRuby(w.w, w.r))}</div>
      <div class="wzh">${esc(w.zh)}</div>
      <small>${esc(N5_POS[w.pos] || '')}・之前錯過 ${x.n} 次・最近 ${when(x.last)}${x.hidden ? '・<b>背熟了</b>' : ''}</small></div>
    <div class="wbtns"><button class="icon-btn" data-say="${esc(w.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button>
      <button class="btn sm" data-hide="${esc(x.k)}">${x.hidden ? '找回來' : '背熟了'}</button></div></div>`;
}
function lessonRow(x, L) {
  const [, id, n] = x.k.split(':');
  const l = L.lessons.find((y) => y.id === id);
  const q = l?.quiz[Number(n)];
  if (!q) return '';
  return `<div class="witem ${x.hidden ? 'hid' : ''}">
    <div class="wmain"><div>${rubyHtml(q.q)}</div><div class="wzh">答案：${rubyHtml(q.o[q.a])}　${rubyHtml(q.why)}</div>
      <small>${esc(l.title)}・之前錯過 ${x.n} 次${x.hidden ? '・<b>背熟了</b>' : ''}</small></div>
    <div class="wbtns"><a class="btn sm" href="#lesson/${l.id}">看這課</a><button class="btn sm" data-hide="${esc(x.k)}">${x.hidden ? '找回來' : '背熟了'}</button></div></div>`;
}

async function toggleHide(k) {
  const wrong = await store.get('wrong', {});
  if (!wrong[k]) return;
  wrong[k].hidden = !wrong[k].hidden;
  await store.set('wrong', wrong);
  updateBadge();
}

export async function updateBadge() {
  const n = (await wrongItems()).filter((x) => !x.hidden).length;
  const b = document.getElementById('nav-wrong');
  if (b) b.textContent = n ? String(n) : '';
}

// ---------- 練習：最多 20 題，答對不影響每日排程；練習時也能直接按「背熟了」 ----------
async function startPractice(root) {
  const items = (await wrongItems()).filter((x) => x.kind !== 'lesson' && !x.hidden && wordOf(x.k) && (ui.cat === 'all' || x.cat === ui.cat));
  const pick = seededShuffle(items, Date.now()).slice(0, 20);
  ui.practice = {
    i: 0, right: 0,
    qs: pick.map((x, n) => {
      const t = ['zh2jp', 'jp2zh', /[一-鿿]/.test(wordOf(x.k).w) ? 'kanji2kana' : 'zh2jp'][n % 3];
      return { k: x.k, t, opts: optionsFor(x.k, t, x.k + Date.now()) };
    }),
  };
  if (location.hash === '#wrong/practice') drawPractice(root);
  else location.hash = 'wrong/practice';
}

function drawPractice(root) {
  const P = ui.practice;
  if (P.i >= P.qs.length) {
    root.innerHTML = `<header class="page-head"><h1>錯題練習</h1></header>
      <div class="qcard done"><h2>答對 ${P.right} / ${P.qs.length}</h2><p>已經記熟的字，可以按「背熟了」把它收起來。</p>
      <div class="q-actions"><button class="btn accent" data-w="start">再練一次</button><a class="btn" href="#wrong">回錯題列表</a></div></div>`;
    return;
  }
  const q = P.qs[P.i];
  const w = wordOf(q.k);
  const prompt = q.t === 'jp2zh' ? `<div class="big jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))}</div><p class="muted">是什麼意思？</p>`
    : q.t === 'kanji2kana' ? `<div class="big jp" lang="ja">${esc(w.w)}</div><p class="muted">怎麼念？</p>`
    : `<div class="big-zh">${esc(w.zh)}</div><p class="muted">日文是哪一個？</p>`;
  root.innerHTML = `<header class="page-head"><h1>錯題練習</h1><span class="muted small">${P.i + 1} / ${P.qs.length}</span></header>
    <div class="progress"><div style="width:${(P.i / P.qs.length) * 100}%"></div></div>
    <div class="qcard" data-view="w${P.i}">${prompt}
    <div class="opts">${q.opts.map((k) => wordOf(k)).filter(Boolean).map((x) => `<button class="opt" data-wopt="${esc(x.w + '|' + x.r)}">${optLabel(q.t, x)}</button>`).join('')}</div>
    <div id="fb"></div></div>`;
}

async function pickPractice(root, k) {
  const P = ui.practice;
  const q = P.qs[P.i];
  if (q.done) return;
  q.done = true;
  const ok = k === q.k;
  if (ok) P.right++;
  const w = wordOf(q.k);
  $$('.opt', root).forEach((b) => {
    b.disabled = true;
    if (b.dataset.wopt === q.k) b.classList.add('right');
    else if (b.dataset.wopt === k) b.classList.add('wrong');
  });
  const wrong = await store.get('wrong', {});
  if (wrong[q.k]) {
    if (ok) wrong[q.k].ok = (wrong[q.k].ok || 0) + 1;
    else Object.assign(wrong[q.k], { n: wrong[q.k].n + 1, last: today() });
    await store.set('wrong', wrong);
  }
  speak(w.r, { word: true });
  $('#fb', root).innerHTML = `<div class="fb ${ok ? 'ok' : 'bad'}">${ok ? '答對了！' : '答錯了，正確答案：'}<div class="fb-word"><span class="jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))}</span>　${esc(w.zh)}</div></div>
    <div class="q-actions"><button class="btn" data-hide-next="${esc(q.k)}">背熟了</button><button class="btn accent" data-w="next">下一題</button></div>`;
}

export async function wrongClick(e, root) {
  const t = e.target;
  const tab = t.closest('[data-wtab]');
  if (tab) return (ui.tab = tab.dataset.wtab), (ui.cat = 'all'), renderWrong(root), true;
  const h = t.closest('[data-hide]');
  if (h) return await toggleHide(h.dataset.hide), renderWrong(root), true;
  const w = t.closest('[data-w]');
  if (w?.dataset.w === 'start') return startPractice(root), true;
  if (w?.dataset.w === 'next') return ui.practice.i++, drawPractice(root), true;
  const o = t.closest('[data-wopt]');
  if (o) return pickPractice(root, o.dataset.wopt), true;
  const hn = t.closest('[data-hide-next]');
  if (hn) {
    const wrong = await store.get('wrong', {});
    if (wrong[hn.dataset.hideNext]) wrong[hn.dataset.hideNext].hidden = true;
    await store.set('wrong', wrong);
    updateBadge();
    ui.practice.i++;
    drawPractice(root);
    return true;
  }
  return false;
}
