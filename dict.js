// 字典：查字（含變化形還原）、字典頁、單字詳細解釋
import { data } from './store.js';
import { deinflect, posFlags, reasonText, VS } from './deinflect.js';
import { romaToKana, toHira, toKata, isKana } from './kana.js';
import { rubyHtml, wordRuby, plain } from './ruby.js';
import { $, esc, icon, POS_ZH, MISC_ZH } from './ui.js';
import { titleTabs } from './titletabs.js';
import { inBook, toggleBook, itemFromEntry } from './book.js';

const bucket = (key) => (key.codePointAt(0) % 256).toString(16).padStart(2, '0');
const shard = (folder, key) => data(`${folder}/${bucket(key)}.json`, {});

/** 查一個「原形」的詞條；常用字查不到才查全部（full=true 兩邊都查） */
export async function entries(term, full = false) {
  const a = (await shard('dict', term))[term] || [];
  if (a.length && !full) return a;
  const b = (await shard('dictx', term))[term] || [];
  return [...a, ...b];
}

function fits(e, cand) {
  if (!cand.reasons.length) return true;
  return e.s.some((s) => posFlags(s[0]) & cand.types);
}

/**
 * 從一段文字的開頭找出最長的詞（含變化形）。
 * @returns {Promise<{len:number, results:{e:object, term:string, reasons:string[]}[]}>}
 */
export async function scan(text, maxLen = 12) {
  text = String(text || '').trim();
  if (!text) return { len: 0, results: [] };
  for (const full of [false, true]) {
    for (let len = Math.min(text.length, maxLen); len >= 1; len--) {
      const pre = text.slice(0, len);
      const forms = [pre];
      if (/[ァ-ヶ]/.test(pre)) forms.push(toHira(pre));
      const results = [];
      const seen = new Set();
      for (const f of forms) {
        for (const cand of deinflect(f)) {
          let list = (await entries(cand.term, full)).filter((e) => fits(e, cand));
          // 勉強します → 勉強する → 勉強（名詞，可以加する）
          if (cand.types & VS && cand.term.endsWith('する') && cand.term.length > 2) {
            const n = (await entries(cand.term.slice(0, -2), full)).filter((e) => e.s.some((s) => s[0].includes('vs')));
            list = list.concat(n);
          }
          for (const e of list) {
            if (seen.has(e.id)) continue;
            seen.add(e.id);
            results.push({ e, term: cand.term, reasons: cand.reasons });
          }
        }
      }
      if (results.length) {
        results.sort((a, b) => a.reasons.length - b.reasons.length || !!b.e.z - !!a.e.z || b.e.c - a.e.c);
        return { len, results };
      }
    }
  }
  return { len: 0, results: [] };
}

/** 詞條的主要寫法和讀音 */
export function headOf(e) {
  const uk = e.s[0]?.[2]?.includes('uk');
  const w = (!uk && e.k[0]) || e.r[0];
  return { w, r: e.r[0], ruby: wordRuby(w, e.r[0]) };
}

export async function examples(e) {
  const keys = [...e.k, ...e.r];
  for (const k of keys) {
    const ex = (await data(`ex/${bucket(k)}.json`, {}))[k];
    if (ex?.length) return ex;
  }
  return [];
}

const posLine = (e) => [...new Set(e.s.flatMap((s) => s[0]).map((p) => POS_ZH[p] || p))].join('、');

/** 簡短的卡片（反白查字的小視窗、搜尋結果） */
export function entryCard(r, { brief = false } = {}) {
  const { e } = r;
  const h = headOf(e);
  const from = r.reasons.length ? `<div class="deinf">原形 <b lang="ja">${esc(r.term)}</b>：${esc(reasonText(r.reasons))}</div>` : '';
  const en = e.s.slice(0, brief ? 2 : 5).map((s, i) => `<li><span class="pos">${esc(s[0].map((p) => POS_ZH[p] || p).join('、'))}</span>${s[2] ? `<span class="misc">${esc(s[2].map((m) => MISC_ZH[m] || m).join('、'))}</span>` : ''} ${esc(s[1])}</li>`).join('');
  return `<div class="entry" data-id="${e.id}">
    <div class="ehead"><span class="eword jp" lang="ja">${rubyHtml(h.ruby)}</span>
      <button class="icon-btn" data-say="${esc(h.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button>
      ${e.n ? `<span class="tag">${esc(e.n)}</span>` : ''}${e.c ? '<span class="tag soft">常用</span>' : ''}</div>
    <div class="ereading jp" lang="ja">${esc(e.r.slice(0, 3).join('・'))}${e.k.length > 1 ? `　<span class="muted">也寫作 ${esc(e.k.slice(1, 4).join('・'))}</span>` : ''}</div>
    ${from}
    ${e.z ? `<div class="ezh">${esc(e.z)}</div>` : ''}
    <div class="epos">${esc(posLine(e))}</div>
    <details class="een" ${e.z ? '' : 'open'}><summary>英文解釋（JMdict）</summary><ol>${en}</ol></details>
  </div>`;
}

// Tatoeba 例句要標出每一句的作者（CC BY 2.0 FR）：點進去是 Tatoeba 上的原句
const TATOEBA = (id) => `https://tatoeba.org/zh-tw/sentences/show/${id}`;
function exSource(jid, jby, cid, cby) {
  if (!jid) return '';
  const a = (id, txt) => `<a href="${TATOEBA(id)}" target="_blank" rel="noopener" data-open="${TATOEBA(id)}">${txt}</a>`;
  const who = (by) => (by ? esc(by) : '未具名');
  return `<div class="ex-src">例句：${a(jid, `Tatoeba #${jid}`)}（${who(jby)}）${cid ? `・中文：${a(cid, `#${cid}`)}（${who(cby)}）` : ''}・CC BY 2.0 FR</div>`;
}
export function exampleHtml(ex) {
  return ex.map(([jp, zh, jid, jby, cid, cby]) => `<div class="ex"><div class="jp" lang="ja" data-lookup>${rubyHtml(jp)} <button class="icon-btn" data-say="${esc(jp)}" aria-label="唸這句"><span class="ic">${icon('speaker')}</span></button></div><div class="zh">${esc(zh)}</div>${exSource(jid, jby, cid, cby)}</div>`).join('');
}

// ---------- 字典頁 ----------
let n5Index = null;
async function searchZh(q) {
  if (!n5Index) n5Index = await data('n5.json', []);
  return n5Index.filter((x) => x.zh.includes(q)).slice(0, 30);
}

export async function renderDict(root, query) {
  root.innerHTML = `<header class="page-head">${await titleTabs('dict')}</header>
    <div class="search"><span class="ic">${icon('search')}</span><input id="dict-q" type="search" placeholder="輸入日文、假名、羅馬拼音或中文" autocomplete="off" autocapitalize="off" spellcheck="false" lang="ja" value="${esc(query || '')}"></div>
    <p class="muted small" id="dict-hint">動詞、形容詞可以直接打變化形，例如「食べました」會查到「食べる」。在 App 裡任何日文長按反白也能查字。</p>
    <div id="dict-out"></div>`;
  const input = $('#dict-q', root);
  const out = $('#dict-out', root);
  let timer;
  let ticket = 0;
  const run = async () => {
    const my = ++ticket;
    const raw = input.value.trim();
    if (!raw) {
      out.innerHTML = '';
      return;
    }
    let q = raw;
    if (/^[a-z'\- ]+$/i.test(q)) q = romaToKana(q.replace(/\s+/g, ''));
    const { len, results } = await scan(q, 20);
    let html = '';
    const link = (r) => `#word/${r.e.id}/${encodeURIComponent(headOf(r.e).w)}`;
    results.forEach((r) => remember(r.e));
    if (results.length) {
      if (len < q.length) html += `<p class="muted small">找到開頭的「<span lang="ja">${esc(q.slice(0, len))}</span>」：</p>`;
      html += results.slice(0, 12).map((r) => `<a class="result" href="${link(r)}">${entryCard(r, { brief: true })}</a>`).join('');
    }
    if (isKana(q) && !/[ァ-ヶ]/.test(q) && !results.length) {
      const k = await scan(toKata(q), 20);
      k.results.forEach((r) => remember(r.e));
      if (k.results.length) html += k.results.slice(0, 6).map((r) => `<a class="result" href="${link(r)}">${entryCard(r, { brief: true })}</a>`).join('');
    }
    if (/[一-鿿]/.test(raw)) {
      const zh = await searchZh(raw);
      if (zh.length) html += `<h3 class="sub">中文意思有「${esc(raw)}」的 N5 單字</h3>` + zh.map((x) => `<a class="result row" href="#word/${x.id}/${encodeURIComponent(x.w)}"><span class="jp" lang="ja">${rubyHtml(wordRuby(x.w, x.r))}</span><span>${esc(x.zh)}</span></a>`).join('');
    }
    if (my !== ticket) return;
    out.innerHTML = html || '<p class="muted">查不到這個字。</p>';
    sessionStorage.setItem('jp-dict-q', raw);
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, 250);
  });
  if (query) run();
  else if (!matchMedia('(pointer: coarse)').matches) input.focus();
}

// 用詞條編號找詞條（從搜尋結果點進來）
const byId = new Map();
export function remember(e) {
  byId.set(String(e.id), e);
}
export const remembered = (id) => byId.get(String(id));

/** 「加入單字本」按鈕 */
export async function bookBtn(e, cls = 'btn') {
  const h = headOf(e);
  const on = await inBook(h.w, h.r);
  return `<button class="${cls}" data-book="${e.id}">${on ? '✓ 已在單字本（移除）' : '＋ 加入單字本'}</button>`;
}
export async function clickBook(btn) {
  const e = remembered(btn.dataset.book);
  if (!e) return;
  const h = headOf(e);
  const on = await toggleBook(itemFromEntry(e, h.w));
  btn.textContent = on ? '✓ 已在單字本（移除）' : '＋ 加入單字本';
  window.dispatchEvent(new CustomEvent('jp-book'));
}

export async function renderWord(root, id, hint) {
  let e = byId.get(String(id));
  if (!e && hint) {
    for (const x of await entries(hint, true)) if (String(x.id) === String(id)) e = x;
  }
  if (!e) {
    // 從 N5 表找寫法再查
    const n5 = (n5Index ||= await data('n5.json', []));
    const row = n5.find((x) => String(x.id) === String(id));
    if (row) for (const x of await entries(row.w, true)) if (String(x.id) === String(id)) e = x;
  }
  if (!e) {
    root.innerHTML = '<p class="muted">找不到這個字。</p>';
    return;
  }
  remember(e);
  const ex = await examples(e);
  const h = headOf(e);
  root.innerHTML = `<header class="page-head"><button class="btn back" data-back>← 返回</button></header>
    <article class="word-page">${entryCard({ e, term: h.w, reasons: [] })}
    <div class="word-actions">${await bookBtn(e)}</div>
    <h3 class="sub">例句</h3>${ex.length ? exampleHtml(ex) : '<p class="muted small">這個字還沒有例句。</p>'}
    </article>
    <p class="muted small credit">字典：JMdict（EDRDG，CC BY-SA 4.0）。例句：Tatoeba（CC BY 2.0 FR），中文翻譯轉成台灣用字。${e.z ? '中文意思為自行整理。' : ''}</p>`;
  $('details.een', root)?.setAttribute('open', '');
}

export { plain };
