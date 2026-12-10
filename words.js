// 單字頁（跟英文練習一樣）：上面是今天的單字測驗，下面分「單字本」和「N5 單字」兩個列表，可以搜尋
import * as store from './store.js';
import { todayStatus, loadWords } from './quiz.js';
import { getBook, toggleBook, meaning } from './book.js';
import { rubyHtml, wordRuby } from './ruby.js';
import { romaToKana, toHira } from './kana.js';
import { $, esc, icon, N5_POS } from './ui.js';
import { sceneList } from './scenes.js';

const ui = { tab: 'book', q: '' };
const LEVEL = (st) => (!st ? ['還沒學', ''] : st.st >= 5 ? ['熟練', 'ok'] : st.st >= 2 ? ['學習中', ''] : ['剛學', '']);

/** 每日單字的小卡（首頁也用） */
export async function quizCard() {
  const st = await todayStatus();
  const srs = await store.get('srs', {});
  const { words } = await loadWords();
  const learned = words.filter((w) => srs[w.w + '|' + w.r]).length;
  const done = st.total && st.done >= st.total;
  return `<section class="vcard"><div class="vcard-h"><b>每日單字（N5）</b><span class="muted small">${done ? '✓ 今天做完了' : `今天 ${st.done} / ${st.total} 題`}</span></div>
    <div class="vbar"><div style="width:${st.total ? Math.round((st.done / st.total) * 100) : 100}%"></div></div>
    <div class="vstats"><span>複習 <b>${st.review}</b></span><span>新字 <b>${st.fresh}</b></span><span>N5 已學 <b>${learned}</b> / ${words.length}</span></div>
    <div class="q-actions" style="justify-content:flex-start"><a class="btn accent big" href="#quiz">${done ? '看今天的結果' : st.done ? '繼續做' : '開始今天的單字'}</a></div></section>`;
}

export async function renderWords(root) {
  const book = await getBook();
  const { words } = await loadWords();
  const srs = await store.get('srs', {});
  root.innerHTML = `<header class="page-head"><h1>單字</h1></header>
    ${await quizCard()}
    <div class="seg" role="tablist"><button data-wt="book" aria-selected="${ui.tab === 'book'}">單字本<span class="count">${Object.keys(book).length}</span></button><button data-wt="n5" aria-selected="${ui.tab === 'n5'}">N5 單字<span class="count">${words.length}</span></button><button data-wt="scene" aria-selected="${ui.tab === 'scene'}">場景</button></div>
    ${ui.tab === 'scene' ? `<div id="w-list">${await sceneList()}</div>` : `<div class="search"><span class="ic">${icon('search')}</span><input id="w-q" type="search" placeholder="搜尋日文、假名、羅馬拼音或中文" value="${esc(ui.q)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
    <div id="w-list"></div>`}`;
  if (ui.tab === 'scene') return;
  const draw = () => {
    const raw = ui.q.trim();
    const kana = /^[a-z' -]+$/i.test(raw) ? romaToKana(raw.replace(/\s+/g, '')) : toHira(raw);
    const hit = (x) => !raw || x.w.includes(raw) || toHira(x.r).includes(kana) || (x.zh || '').includes(raw) || (x.en || '').toLowerCase().includes(raw.toLowerCase());
    let list;
    if (ui.tab === 'book') {
      list = Object.values(book).sort((a, b) => (b.added || '').localeCompare(a.added || '')).filter(hit);
      $('#w-list', root).innerHTML = list.length ? `<p class="muted small">${list.length} 個字。單字本的字會排進每日單字測驗（一天最多 10 個新字）。</p><div class="wlist">${list.map((x) => row(x, srs, true)).join('')}</div>`
        : `<div class="empty"><b>${raw ? '找不到' : '單字本是空的'}</b>${raw ? '' : '在 App 裡長按日文查字，或在字典按「加入單字本」，字就會收在這裡，也會排進每日單字測驗。'}</div>`;
    } else {
      list = words.filter(hit);
      $('#w-list', root).innerHTML = `<p class="muted small">${list.length} 個字</p><div class="wlist">${list.slice(0, 200).map((x) => row(x, srs, false)).join('')}</div>${list.length > 200 ? '<p class="muted small">只列出前 200 個，用搜尋找其他的字。</p>' : ''}`;
    }
  };
  $('#w-q', root).addEventListener('input', (e) => ((ui.q = e.target.value), draw()));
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
  if (t) return (ui.tab = t.dataset.wt), renderWords(root), true;
  const u = t ? null : e.target.closest('[data-unbook]');
  if (u) {
    const book = await getBook();
    const it = book[u.dataset.unbook];
    if (it && confirm(`要把「${it.w}」從單字本移除嗎？`)) {
      await toggleBook(it);
      renderWords(root);
    }
    return true;
  }
  return false;
}
