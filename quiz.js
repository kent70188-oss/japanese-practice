// 每日單字測驗（N5）：遺忘曲線排程、四種題型、每答一題就存、同一天可以接著做、可以按「上一題」回去看
import * as store from './store.js';
import { answer, dueKeys, seededShuffle, today } from './srs.js';
import { rubyHtml, wordRuby } from './ruby.js';
import { romaToKana, toHira, kanaToRoma, hasKanji } from './kana.js';
import { speak, hasJaVoice } from './speak.js';
import { $, esc, N5_POS, toast, icon } from './ui.js';
import { entries, examples, exampleHtml } from './dict.js';
import { getBook, meaning, BOOK_NEW_PER_DAY } from './book.js';

const TYPE_NAME = { learn: '認識新字', jp2zh: '看日文選中文', kanji2kana: '看漢字選讀音', zh2jp: '看中文選日文', audio: '聽發音選單字', spell: '拼假名' };

let words = null; // N5 單字表
let byKey = null;
const keyOf = (x) => x.w + '|' + x.r;

// N5 單字表＋單字本裡的字（單字本隨時會變，每次都重新合併）
export async function loadWords() {
  if (!words) words = (await store.data('n5.json', [])).filter((x) => x.pos !== 'exp');
  byKey = new Map(words.map((x) => [keyOf(x), x]));
  for (const [k, it] of Object.entries(await getBook())) if (!byKey.has(k)) byKey.set(k, { ...it, zh: meaning(it), book: true });
  return { words, byKey };
}
export const wordOf = (k) => byKey?.get(k);

// 依熟練度決定題型：越熟越難
function typeFor(k, stage, day) {
  const w = byKey.get(k);
  const kanji = hasKanji(w.w);
  const pools = [
    kanji ? ['jp2zh', 'kanji2kana'] : ['jp2zh', 'audio'],
    kanji ? ['kanji2kana', 'audio'] : ['audio', 'zh2jp'],
    ['zh2jp', 'audio'],
    kanji ? ['kanji2kana', 'zh2jp', 'audio'] : ['zh2jp', 'audio'],
  ];
  const pool = stage < pools.length ? pools[stage] : ['spell', 'zh2jp', kanji ? 'kanji2kana' : 'audio', 'spell'];
  return seededShuffle(pool, k + day)[0];
}

// 選項：同詞類、答案文字不一樣的其他字
export function optionsFor(k, type, seed) {
  const w = byKey.get(k);
  const shown = (x) => (type === 'jp2zh' ? x.zh : type === 'kanji2kana' ? x.r : x.w);
  const same = words.filter((x) => keyOf(x) !== k && x.pos === w.pos && shown(x) !== shown(w) && (type !== 'kanji2kana' || Math.abs(x.r.length - w.r.length) <= 1));
  const pool = same.length >= 3 ? same : words.filter((x) => keyOf(x) !== k && shown(x) !== shown(w));
  const picked = [];
  for (const x of seededShuffle(pool, seed)) {
    if (picked.some((p) => shown(p) === shown(x))) continue;
    picked.push(x);
    if (picked.length === 3) break;
  }
  return seededShuffle([k, ...picked.map(keyOf)], seed + 'o');
}

function makeItems(keys, day, srs, isNew) {
  const items = [];
  if (isNew) {
    // 新字：5 個一組，先看「認識新字」卡，再考
    for (let i = 0; i < keys.length; i += 5) {
      const grp = keys.slice(i, i + 5);
      for (const k of grp) items.push({ k, t: 'learn', isNew: true });
      for (const k of grp) items.push({ k, t: 'jp2zh', isNew: true, opts: optionsFor(k, 'jp2zh', k + day) });
    }
  } else {
    for (const k of keys) {
      const t = typeFor(k, srs[k]?.st || 0, day);
      items.push({ k, t, opts: t === 'spell' ? null : optionsFor(k, t, k + day) });
    }
  }
  return items;
}

/** 今天的題目（沒有就建一份新的） */
export async function getSession(force = false) {
  await loadWords();
  const day = today();
  let sess = await store.get('day', null);
  if (sess && sess.date === day && !force) return topUpBook(sess);
  const st = await store.settings();
  const srs = await store.get('srs', {});
  const due = dueKeys(srs, day, st.maxReview).filter((k) => byKey.has(k));
  const unseen = seededShuffle(words.map(keyOf), 'n5-order').filter((k) => !srs[k]);
  const fresh = unseen.slice(0, st.newPerDay);
  sess = { date: day, i: 0, items: [...makeItems(due, day, srs, false), ...makeItems(fresh, day, srs, true)], review: due.length, fresh: fresh.length, bookNew: 0 };
  await store.set('day', sess);
  return topUpBook(sess);
}

// 單字本裡還沒考過的字：排進今天（一天最多 10 個），今天才加進單字本的也會馬上補進來
async function topUpBook(sess) {
  const srs = await store.get('srs', {});
  const inSess = new Set(sess.items.map((x) => x.k));
  const room = BOOK_NEW_PER_DAY - (sess.bookNew || 0);
  if (room <= 0) return sess;
  const add = Object.keys(await getBook()).filter((k) => !srs[k] && !inSess.has(k)).slice(0, room);
  if (!add.length) return sess;
  const items = makeItems(add, sess.date + 'b', srs, true).map((x) => ({ ...x, book: true }));
  sess.items.push(...items);
  sess.bookNew = (sess.bookNew || 0) + add.length;
  sess.fresh += add.length;
  await store.set('day', sess);
  return sess;
}

export async function todayStatus() {
  const s = await getSession();
  const qs = s.items.filter((x) => x.t !== 'learn' && !x.retry);
  return { total: qs.length, done: qs.filter((x) => x.ok !== undefined).length, review: s.review, fresh: s.fresh };
}

async function logDay(patch) {
  const log = await store.get('log', {});
  const d = (log[today()] ||= {});
  for (const [k, v] of Object.entries(patch)) d[k] = (d[k] || 0) + v;
  await store.set('log', log);
}

let view = null; // 目前看的是第幾題（按「上一題」時會小於 sess.i）
let root = null;

export async function renderQuiz(el) {
  root = el;
  const sess = await getSession();
  view = sess.i;
  await draw();
}

function headerHtml(sess) {
  const qs = sess.items.filter((x) => x.t !== 'learn');
  const done = qs.filter((x) => x.ok !== undefined).length;
  return `<header class="page-head"><h1>每日單字</h1><span class="muted small">複習 ${sess.review}・新字 ${sess.fresh}</span></header>
    <div class="progress"><div style="width:${qs.length ? Math.round((done / qs.length) * 100) : 0}%"></div></div>
    <p class="muted small">已答 ${done} / ${qs.length} 題　<span class="muted">每答一題就自動存，關掉 App 也能接著做</span></p>`;
}

let wrongMap = {};
const wrongN = (k) => wrongMap[k]?.n || 0;
async function draw() {
  wrongMap = await store.get('wrong', {});
  await loadWords();
  const sess = await store.get('day');
  if (!sess) return;
  if (view >= sess.items.length) return drawDone(sess);
  const it = sess.items[view];
  const w = byKey.get(it.k);
  if (!w) {
    sess.i = Math.max(sess.i, view + 1);
    view++;
    await store.set('day', sess);
    return draw();
  }
  const past = view < sess.i;
  const nav = `<div class="q-nav"><button class="btn subtle" data-q="prev" ${view === 0 ? 'disabled' : ''}>← 上一題</button>
    ${past ? `<button class="btn subtle" data-q="now">回到目前題目 →</button>` : ''}</div>`;
  let body = '';
  if (it.t === 'learn') body = await learnCard(w, past);
  else body = question(it, w);
  root.innerHTML = headerHtml(sess) + `<div class="qcard ${past ? 'past' : ''}" data-view="${view}">
    <div class="q-type">${esc(TYPE_NAME[it.t])}${it.isNew ? ' <span class="tag">新字</span>' : ''}${it.book || w.book ? ' <span class="tag soft">單字本</span>' : ''}${wrongN(it.k) ? ` <span class="tag bad">之前錯過 ${wrongN(it.k)} 次</span>` : ''}${it.retry ? ' <span class="tag warn">再考一次</span>' : ''}${past ? ' <span class="tag soft">之前的題目</span>' : ''}</div>
    ${body}</div>${nav}`;
  if (it.ok !== undefined) showResult(it, w);
  if (it.t === 'audio' && it.ok === undefined) setTimeout(() => speak(w.r, { word: true }), 250);
  if (it.t === 'spell' && it.ok === undefined) setupSpell(it, w);
}

async function learnCard(w, past) {
  const e = (await entries(w.w)).find((x) => x.id === w.id);
  const ex = e ? (await examples(e)).slice(0, 1) : [];
  return `<div class="learn">
    <div class="big jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))}</div>
    <div class="reading"><span lang="ja">${esc(w.r)}</span>　<span class="roma">${esc(kanaToRoma(w.r))}</span> <button class="icon-btn" data-say="${esc(w.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button></div>
    <div class="zh big-zh">${esc(w.zh)}</div>
    <div class="muted small">${esc(N5_POS[w.pos] || '')}</div>
    ${ex.length ? `<div class="learn-ex">${exampleHtml(ex)}</div>` : ''}
  </div>
  <div class="q-actions"><button class="btn accent" data-q="next">${past ? '下一題' : '記住了，下一個'}</button></div>`;
}

export function optLabel(t, x) {
  if (t === 'jp2zh') return esc(x.zh);
  if (t === 'kanji2kana') return `<span lang="ja">${esc(x.r)}</span>`;
  return `<span class="jp" lang="ja">${rubyHtml(wordRuby(x.w, x.r))}</span>`;
}

function question(it, w) {
  let prompt = '';
  if (it.t === 'jp2zh') prompt = `<div class="big jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))}</div><p class="muted">是什麼意思？</p>`;
  else if (it.t === 'kanji2kana') prompt = `<div class="big jp" lang="ja">${esc(w.w)}</div><p class="muted">怎麼念？</p>`;
  else if (it.t === 'zh2jp') prompt = `<div class="big-zh">${esc(w.zh)}</div><p class="muted">日文是哪一個？</p>`;
  else if (it.t === 'audio') prompt = `<button class="btn big-say" data-say="${esc(w.r)}" data-word="1"><span class="ic">${icon('speaker')}</span>再聽一次</button><p class="muted">聽到的是哪一個字？${hasJaVoice() ? '' : '（這台裝置沒有日文語音，可以先在系統設定下載日文語音）'}</p>`;
  else if (it.t === 'spell') {
    prompt = `<div class="big-zh">${esc(w.zh)}</div>${hasKanji(w.w) ? `<div class="mid jp" lang="ja">${esc(w.w)}</div>` : ''}
      <p class="muted">用假名寫出讀音（共 ${[...w.r].length} 個假名，可以打羅馬拼音，例如 taberu）</p>
      <div class="spell"><input id="spell-in" autocomplete="off" autocapitalize="off" spellcheck="false" lang="ja" ${it.ok !== undefined ? 'disabled' : ''} value="${esc(it.typed || '')}">
      <div class="spell-kana jp" lang="ja" id="spell-kana"></div>
      <button class="btn accent" data-q="check" ${it.ok !== undefined ? 'hidden' : ''}>檢查</button></div>`;
    return prompt + '<div class="feedback" id="fb"></div>';
  }
  const opts = (it.opts || []).map((k) => byKey.get(k)).filter(Boolean);
  return prompt + `<div class="opts">${opts.map((x) => `<button class="opt" data-opt="${esc(keyOf(x))}" ${it.ok !== undefined ? 'disabled' : ''}>${optLabel(it.t, x)}</button>`).join('')}</div><div class="feedback" id="fb"></div>`;
}

function setupSpell(it, w) {
  const inp = $('#spell-in', root);
  const out = $('#spell-kana', root);
  const upd = () => (out.textContent = romaToKana(inp.value, false));
  inp.addEventListener('input', upd);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit(romaToKana(inp.value));
  });
  if (!matchMedia('(pointer: coarse)').matches) inp.focus();
}

function showResult(it, w) {
  const fb = $('#fb', root);
  if (!fb) return;
  root.querySelectorAll('.opt').forEach((b) => {
    if (b.dataset.opt === it.k) b.classList.add('right');
    else if (b.dataset.opt === it.picked) b.classList.add('wrong');
  });
  fb.innerHTML = `<div class="fb ${it.ok ? 'ok' : 'bad'}">${it.ok ? '答對了！' : '答錯了，正確答案：'}
    <div class="fb-word"><span class="jp" lang="ja">${rubyHtml(wordRuby(w.w, w.r))}</span>　<span lang="ja">${esc(w.r)}</span>　${esc(w.zh)}
    <button class="icon-btn" data-say="${esc(w.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button></div>
    ${it.t === 'spell' && !it.ok ? `<div class="small">你寫的：<span lang="ja">${esc(it.typed || '')}</span></div>` : ''}</div>
    <div class="q-actions"><a class="btn subtle" href="${w.id ? `#word/${w.id}/${encodeURIComponent(w.w)}` : `#dict/${encodeURIComponent(w.w)}`}">查字典</a><button class="btn accent" data-q="next">下一題</button></div>`;
}

async function submit(value) {
  const sess = await store.get('day');
  const it = sess.items[view];
  if (!it || it.ok !== undefined || view !== sess.i) return;
  const w = byKey.get(it.k);
  let ok;
  if (it.t === 'spell') {
    it.typed = value;
    ok = toHira(value.trim()) === toHira(w.r);
  } else {
    it.picked = value;
    ok = value === it.k;
  }
  it.ok = ok;
  // 再考一次的題目不影響排程
  if (!it.retry) {
    const srs = await store.get('srs', {});
    srs[it.k] = answer(srs[it.k], ok);
    await store.set('srs', srs);
    await logDay({ quiz: 1, right: ok ? 1 : 0, fresh: it.isNew ? 1 : 0 });
    if (!ok) {
      const wrong = await store.get('wrong', {});
      const r = (wrong[it.k] ||= { kind: 'word', first: today(), n: 0 });
      r.n += 1;
      r.last = today();
      r.hidden = false; // 「背熟了」隱藏過的，又錯就再出現
      await store.set('wrong', wrong);
      sess.items.push({ k: it.k, t: it.t === 'spell' ? 'spell' : 'zh2jp', retry: true, opts: it.t === 'spell' ? null : optionsFor(it.k, 'zh2jp', it.k + 'retry') });
    }
  }
  await store.set('day', sess);
  if (it.t === 'spell') {
    $('#spell-in', root).disabled = true;
    $('[data-q="check"]', root).hidden = true;
  }
  root.querySelectorAll('.opt').forEach((b) => (b.disabled = true));
  showResult(it, w);
  if (ok) speak(w.r, { word: true });
}

let busy = false; // 網路慢時連按兩下「下一題」不會跳過一題
async function next() {
  if (busy) return;
  busy = true;
  try {
    await nextInner();
  } finally {
    busy = false;
  }
}
async function nextInner() {
  const sess = await store.get('day');
  if (view === sess.i) {
    const it = sess.items[view];
    if (it.t !== 'learn' && it.ok === undefined) return;
    sess.i += 1;
    await store.set('day', sess);
  }
  view = Math.min(view + 1, sess.i);
  await draw();
  $('#view').scrollTop = 0;
}

async function drawDone(sess) {
  const qs = sess.items.filter((x) => x.t !== 'learn' && !x.retry);
  const right = qs.filter((x) => x.ok).length;
  root.innerHTML = headerHtml(sess) + `<div class="qcard done">
    <div class="big">🎉</div><h2>今天的單字做完了</h2>
    <p>答對 ${right} / ${qs.length} 題。答錯的字明天會再出現。</p>
    <div class="q-actions"><button class="btn" data-q="prev">← 看上一題</button><button class="btn accent" data-q="more">再學 5 個新字</button><a class="btn subtle" href="#home">回首頁</a></div></div>`;
}

async function more() {
  await loadWords();
  const sess = await store.get('day');
  const srs = await store.get('srs', {});
  const inSess = new Set(sess.items.map((x) => x.k));
  const fresh = seededShuffle(words.map(keyOf), 'n5-order').filter((k) => !srs[k] && !inSess.has(k)).slice(0, 5);
  if (!fresh.length) return toast('N5 的字都學過了！');
  sess.items.push(...makeItems(fresh, sess.date + 'm' + sess.items.length, srs, true));
  sess.fresh += fresh.length;
  await store.set('day', sess);
  view = sess.i;
  await draw();
}

export function quizClick(e) {
  const b = e.target.closest('[data-q], [data-opt]');
  if (!b || !root?.contains(b)) return false;
  if (b.dataset.opt) submit(b.dataset.opt);
  else if (b.dataset.q === 'next') next();
  else if (b.dataset.q === 'prev') {
    view = Math.max(0, view - 1);
    draw();
  } else if (b.dataset.q === 'now') store.get('day').then((s) => ((view = s.i), draw()));
  else if (b.dataset.q === 'check') submit(romaToKana($('#spell-in', root).value));
  else if (b.dataset.q === 'more') more();
  return true;
}
