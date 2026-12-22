// 「單字」頁（跟英文練習一樣）：標題列切換 背單字／單字本／錯題／字典
// 背單字裡面分「今天」（目標、開始、記憶方式）、「N5 單字」、「場景」
import * as store from './store.js';
import { todayStatus, loadWords, modeButtons, setQuizMode } from './quiz.js';
import { getBook, toggleBook, meaning } from './book.js';
import { rubyHtml, wordRuby } from './ruby.js';
import { romaToKana, toHira } from './kana.js';
import { $, $$, esc, icon, N5_POS } from './ui.js';
import { today, addDays } from './srs.js';
import { sceneList } from './scenes.js';
import { titleTabs } from './titletabs.js';

const ui = { tab: 'today', q: '', bq: '' };
const LEVEL = (st) => (!st ? ['還沒學', ''] : st.st >= 5 ? ['熟練', 'ok'] : st.st >= 2 ? ['學習中', ''] : ['剛學', '']);

/** 連續練習幾天（今天還沒練習就算到昨天） */
export async function streak() {
  const log = await store.get('log', {});
  let d = log[today()] ? today() : addDays(today(), -1);
  let n = 0;
  for (; log[d]; d = addDays(d, -1)) n++;
  return n;
}

/** 今天的單字：按鈕上要寫什麼（首頁也用） */
export function goLabel(st) {
  if (st.total && st.done >= st.total) return '再背 5 個新字';
  return st.done ? `繼續背單字（第 ${st.done + 1}／${st.total} 題）` : '開始背單字';
}

export const goHref = (st) => (st.total && st.done >= st.total ? '#quiz/more' : '#quiz');

/** 首頁「單字練習」卡 */
export async function wordCard(st) {
  return `<section class="card hm-words"><div class="hm-sec-h"><h2>單字練習</h2><a class="hm-link" href="#book">單字本</a></div>
    ${await numsHtml(st)}<a class="btn accent big wide" href="${goHref(st)}">${goLabel(st)}</a></section>`;
}
async function numsHtml(st) {
  return `<div class="hm-wnums"><div><b>${st.review}</b><span>今天要複習</span></div><div><b>${st.fresh}</b><span>今天的新字</span></div><div><b>${await streak()} 天</b><span>連續練習</span></div></div>`;
}

async function todayTab(words, srs) {
  const st = await todayStatus();
  const learned = words.filter((w) => srs[w.w + '|' + w.r]).length;
  const pct = st.total ? Math.round((st.done / st.total) * 100) : 100;
  return `<section class="card ws-today"><h2>今天的目標</h2>${await numsHtml(st)}
    <div class="vbar"><div style="width:${pct}%"></div></div>
    <a class="btn accent big wide" href="${goHref(st)}">${goLabel(st)}</a>
    <div class="ws-modepick"><span>預設的記憶方式（學的時候也能隨時切換）</span>${await modeButtons()}</div></section>
    <section class="card"><h2>N5 進度</h2><div class="ws-n5"><b>${learned}</b><span>／${words.length} 個字</span></div><div class="vbar"><div style="width:${Math.round((learned / words.length) * 100)}%"></div></div></section>`;
}

const searchBox = (q) => `<div class="search"><span class="ic">${icon('search')}</span><input id="w-q" type="search" placeholder="搜尋日文、假名、羅馬拼音或中文" value="${esc(q)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div id="w-list"></div>`;
function matcher(q) {
  const raw = q.trim();
  const kana = /^[a-z' -]+$/i.test(raw) ? romaToKana(raw.replace(/\s+/g, '')) : toHira(raw);
  return (x) => !raw || x.w.includes(raw) || toHira(x.r).includes(kana) || (x.zh || '').includes(raw) || (x.en || '').toLowerCase().includes(raw.toLowerCase());
}

export async function renderWords(root) {
  const { words } = await loadWords();
  const srs = await store.get('srs', {});
  const body = ui.tab === 'today' ? await todayTab(words, srs) : ui.tab === 'scene' ? `<div id="w-list">${await sceneList()}</div>` : searchBox(ui.q);
  root.innerHTML = `<header class="page-head">${await titleTabs('words')}</header>
    <div class="seg" role="tablist">${[['today', '今天'], ['n5', 'N5 單字'], ['scene', '場景']].map(([k, n]) => `<button role="tab" data-wt="${k}" aria-selected="${ui.tab === k}">${n}</button>`).join('')}</div>
    ${body}`;
  if (ui.tab !== 'n5') return;
  const draw = () => {
    const list = words.filter(matcher(ui.q));
    $('#w-list', root).innerHTML = `<p class="muted small">${list.length} 個字</p><div class="wlist">${list.slice(0, 200).map((x) => row(x, srs, false)).join('')}</div>${list.length > 200 ? '<p class="muted small">只列出前 200 個，用搜尋找其他的字。</p>' : ''}`;
  };
  $('#w-q', root).addEventListener('input', (e) => ((ui.q = e.target.value), draw()));
  draw();
}

/** 單字本 */
export async function renderBook(root) {
  const book = await getBook();
  const srs = await store.get('srs', {});
  const all = Object.values(book).sort((a, b) => (b.added || '').localeCompare(a.added || ''));
  root.innerHTML = `<header class="page-head">${await titleTabs('book')}</header>${all.length ? searchBox(ui.bq) : '<div class="empty"><b>單字本是空的</b>在 App 裡長按日文查字，或在字典按「加入單字本」，字就會收在這裡，也會排進每天的單字。</div>'}`;
  if (!all.length) return;
  const draw = () => {
    const list = all.filter(matcher(ui.bq));
    $('#w-list', root).innerHTML = list.length ? `<p class="muted small">${list.length} 個字，每天最多排 10 個進「背單字」。</p><div class="wlist">${list.map((x) => row(x, srs, true)).join('')}</div>` : '<div class="empty"><b>找不到</b></div>';
  };
  $('#w-q', root).addEventListener('input', (e) => ((ui.bq = e.target.value), draw()));
  draw();
}

function row(x, srs, inBook) {
  const st = srs[x.w + '|' + x.r];
  const [lv, cls] = LEVEL(st);
  return `<div class="witem"><a class="wmain" href="${x.id ? `#word/${x.id}/${encodeURIComponent(x.w)}` : `#dict/${encodeURIComponent(x.w)}`}" style="color:inherit;text-decoration:none">
      <div class="wjp jp" lang="ja">${rubyHtml(wordRuby(x.w, x.r))}</div><div class="wzh">${esc(inBook ? meaning(x) : x.zh)}</div>
      <small>${esc(N5_POS[x.pos] || '')}${N5_POS[x.pos] ? '・' : ''}<span class="${cls === 'ok' ? 'ok-t' : ''}">${lv}</span>${st?.due ? `・下次 ${st.due.slice(5).replace('-', '/')}` : ''}</small></a>
    <div class="wbtns"><button class="icon-btn" data-say="${esc(x.r)}" data-word="1" aria-label="發音"><span class="ic">${icon('speaker')}</span></button>
    ${inBook ? `<button class="btn sm" data-unbook="${esc(x.w + '|' + x.r)}">移除</button>` : ''}</div></div>`;
}

export async function wordsClick(e, root) {
  const t = e.target.closest('[data-wt]');
  if (t) {
    ui.tab = t.dataset.wt;
    await renderWords(root);
    root.scrollTop = 0;
    return true;
  }
  const m = e.target.closest('[data-qmode]');
  if (m) {
    await setQuizMode(m.dataset.qmode);
    $$('[data-qmode]', root).forEach((b) => b.setAttribute('aria-pressed', b === m));
    return true;
  }
  const u = e.target.closest('[data-unbook]');
  if (u) {
    const it = (await getBook())[u.dataset.unbook];
    if (it && confirm(`要把「${it.w}」從單字本移除嗎？`)) {
      await toggleBook(it);
      renderBook(root);
    }
    return true;
  }
  return false;
}
