// 場景單字（跟英文練習一樣）：便利商店、居酒屋、藥妝店…每個場景 25～35 個字，每個字都有自己寫的生活例句
// 可以一個一個加入單字本，或整個場景一次加入（加入後會排進每日單字測驗）
import * as store from './store.js';
import { rubyHtml, wordRuby } from './ruby.js';
import { getBook, keyOfEntry } from './book.js';
import { today } from './srs.js';
import { esc, icon, toast } from './ui.js';

let SC = null;
export async function scenes() {
  SC ||= await store.data('scenes.json', { scenes: [] });
  return SC.scenes;
}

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
  const book = await getBook();
  const all = s.words.every((w) => book[keyOfEntry(w.w, w.r)]);
  root.innerHTML = `<header class="page-head"><a class="btn subtle back" href="#words">← 單字</a></header>
    <h1 class="dg-title">${esc(s.icon)} ${esc(s.title)}</h1><p class="muted">${esc(s.desc)}</p>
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
