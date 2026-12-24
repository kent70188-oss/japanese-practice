// 情境對話練習（做法跟英文練習一樣）：對方說一句，你從 3 個回答選一個，選完說明為什麼
// 預設「先自己想再看選項」；做完一個對話，你說的正確句子會進「句子複習」
import * as store from './store.js';
import { rubyHtml } from './ruby.js';
import { speak } from './speak.js';
import { today, seededShuffle } from './srs.js';
import { $, esc, icon, toast, ring } from './ui.js';

let cur = null; // { d, i（現在要回答的步驟）, ans: {步驟: 選了第幾個，0 是正確}, ord, rev, ok }
const dialogs = async () => (await store.data('dialogs.json', { dialogs: [] })).dialogs;
const nextR = (d, k) => {
  while (k < d.steps.length && d.steps[k].t !== 'r') k++;
  return k;
};
// 「只重做答錯的」模式：cur.only 是要重做的回答步驟
const nextAsk = (k) => (cur.only ? (cur.only.find((x) => x >= k) ?? cur.d.steps.length) : nextR(cur.d, k));

/** 教學頁上的對話列表 */
export async function dialogShelf() {
  const list = await dialogs();
  if (!list.length) return '';
  const done = await store.get('dialogs', {});
  const fin = list.filter((d) => done[d.id]).length;
  // 還沒做的排前面，先顯示 3 個，其他按「看全部」再展開
  const order = [...list.filter((d) => !done[d.id]), ...list.filter((d) => done[d.id])];
  return `<section class="lesson-group dg-shelf" id="dg-shelf" style="--c:var(--accent)"><div class="chhead"><div><div class="chno">情境練習・${list.length} 個</div><h2 class="chname">情境對話練習</h2></div>${ring(Math.round((fin / list.length) * 100), 64, 'var(--c)')}</div>
    <p class="muted small dg-intro">對方說一句，你選最合適的回答，選完會解釋為什麼（也會提醒敬語和常體用得對不對）。</p>
    <ul class="lesson-list">${order.map((d, i) => `<li class="${i >= 3 ? 'dg-more' : ''}"><a href="#dialog/${d.id}" class="${done[d.id] ? 'fin' : ''}"><span class="check">${done[d.id] ? '✓' : esc(d.icon)}</span><span class="lt"><b>${esc(d.title)}</b><small>${done[d.id] ? `選對 ${done[d.id].score}／${done[d.id].total}・` : ''}對象：${esc(d.who)}</small></span><span class="arr" aria-hidden="true">›</span></a></li>`).join('')}</ul>
    ${list.length > 3 ? `<button class="btn subtle sm dg-toggle" data-fold="dg-shelf">看全部 ${list.length} 個情境</button>` : ''}</section>`;
}

export async function renderDialog(root, id) {
  const d = (await dialogs()).find((x) => x.id === id);
  if (!d) {
    root.innerHTML = '<p class="muted">找不到這個對話。</p>';
    return;
  }
  if (!cur || cur.d.id !== id || cur.fresh) {
    cur = { d, i: nextR(d, 0), ans: {}, ord: {}, rev: {}, ok: 0 };
    const first = d.steps.find((s) => s.t === 'o');
    if (first) setTimeout(() => speak(first.ja), 300);
  }
  await draw(root);
}

async function draw(root) {
  const { d } = cur;
  const think = (await store.settings()).thinkFirst !== false;
  const bub = (s, me) => `<div class="dg-row ${me ? 'me' : ''}"><div class="dg-bub"><small>${me ? '你' : esc(d.who)}</small>
    <p class="jp" lang="ja" data-lookup>${rubyHtml(s.ja)}</p><span class="dg-zh">${esc(s.zh)}</span>
    <button class="icon-btn" data-say="${esc(s.ja)}" aria-label="聽這句"><span class="ic">${icon('speaker')}</span></button></div></div>`;
  const out = [];
  const vis = cur.only
    ? cur.only.filter((k) => k <= cur.i).flatMap((k) => (d.steps[k - 1]?.t === 'o' ? [k - 1, k] : [k]))
    : [...Array(Math.min(cur.i + 1, d.steps.length)).keys()];
  for (const k of vis) {
    const s = d.steps[k];
    if (s.t === 'o') {
      out.push(bub(s, false));
      continue;
    }
    if (cur.ans[k] == null) {
      if (think && !cur.rev[k]) {
        out.push(`<div class="dg-ask"><p><b>先想想你會怎麼回答？</b></p><p class="muted small">可以先小聲講出來，想好再看選項。</p><button class="btn accent" data-drev="${k}">看選項</button></div>`);
        continue;
      }
      const ord = (cur.ord[k] ||= seededShuffle([0, 1, 2], d.id + k + Date.now()));
      const texts = [s.ja, ...s.wrong];
      out.push(`<div class="dg-ask"><p class="muted small">你要怎麼回答？</p><div class="opts">${ord.map((o) => `<button class="opt jp" lang="ja" data-dpick="${k}:${o}">${rubyHtml(texts[o])}</button>`).join('')}</div></div>`);
    } else {
      out.push(bub(s, true));
      const right = cur.ans[k] === 0;
      out.push(`<div class="fb ${right ? 'ok' : 'bad'}"><b>${right ? '很好的回答！' : '你選了：'}</b>${right ? '' : `<span class="jp" lang="ja">${rubyHtml(s.wrong[cur.ans[k] - 1])}</span><br>`}${esc(s.why)}</div>`);
    }
  }
  const total = cur.only ? cur.only.length : d.steps.filter((s) => s.t === 'r').length;
  const end = cur.i >= d.steps.length;
  const wrong = Object.keys(cur.ans).map(Number).filter((k) => cur.ans[k] !== 0).sort((a, b) => a - b);
  root.innerHTML = `<header class="page-head"><a class="btn back" href="#lessons"><span class="ic">${icon('back')}</span>教學</a></header>
    <h1 class="dg-title">${esc(d.icon)} ${esc(d.title)}</h1>
    <label class="chk"><input type="checkbox" id="dg-think" ${think ? 'checked' : ''}> 先自己想再看選項</label>
    <p class="muted">${esc(d.intro)}</p>
    <div class="dg">${out.join('')}</div>
    ${end ? `<div class="qcard done"><h2>${cur.only ? '答錯的重做完了！' : '對話完成！'}</h2>
      <p class="dg-score">這個情境你答對 <b>${cur.ok}／${total}</b> 題</p>
      ${wrong.length ? `<p class="muted small">還答錯的：</p><ul class="dg-wrong">${wrong.map((k) => `<li class="jp" lang="ja">${rubyHtml(d.steps[k].ja)}</li>`).join('')}</ul>` : '<p>全部答對，太棒了！</p>'}
      ${cur.only ? '' : '<p class="muted small">你在這個對話裡說的句子，之後會在「句子複習」照遺忘曲線回來考你。</p>'}
      <div class="q-actions">${wrong.length ? `<button class="btn accent" data-dredo="${wrong.join(',')}">只重做答錯的 ${wrong.length} 題</button>` : ''}<button class="btn" data-dagain>整個再練一次</button><a class="btn" href="#lessons">回到教學</a></div></div>` : ''}`;
  $('#dg-think', root).onchange = async (e) => {
    const s = await store.get('settings', {});
    await store.set('settings', { ...s, thinkFirst: e.target.checked });
    draw(root);
  };
}

async function pick(root, k, o) {
  if (cur.ans[k] != null) return;
  cur.ans[k] = o;
  if (o === 0) cur.ok++;
  const s = cur.d.steps[k];
  speak(s.ja);
  cur.i = nextAsk(k + 1);
  const nextO = cur.only ? cur.d.steps[cur.i - 1] : cur.d.steps[k + 1];
  const now = cur;
  if (nextO?.t === 'o') setTimeout(() => cur === now && $('#view').dataset.page === 'dialog' && speak(nextO.ja), 2400); // 已經離開就不要唸
  if (cur.i >= cur.d.steps.length && !cur.only) await finish();
  await draw(root);
  setTimeout(() => root.querySelector('.dg-ask:last-of-type, .qcard.done')?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 50);
}

async function finish() {
  const { d } = cur;
  const total = d.steps.filter((x) => x.t === 'r').length;
  const done = await store.get('dialogs', {});
  done[d.id] = { score: Math.max(cur.ok, done[d.id]?.score || 0), total, at: today() };
  await store.set('dialogs', done);
  const sent = await store.get('sent', {});
  d.steps.forEach((x, n) => {
    const id = `dlg:${d.id}#${n}`;
    if (x.t === 'r' && !sent[id]) sent[id] = { jp: x.ja, zh: x.zh, from: `情境對話：${d.title}`, due: today(), st: 0, n: 0, w: 0 };
  });
  await store.set('sent', sent);
  const log = await store.get('log', {});
  const day = (log[today()] ||= {});
  day.lessons = (day.lessons || 0) + 1;
  await store.set('log', log);
  toast('對話完成！你說的句子已加入句子複習');
}

export function dialogClick(e, root) {
  const r = e.target.closest('[data-drev]');
  if (r) return (cur.rev[r.dataset.drev] = true), draw(root), true;
  const p = e.target.closest('[data-dpick]');
  if (p) {
    const [k, o] = p.dataset.dpick.split(':').map(Number);
    pick(root, k, o);
    return true;
  }
  const rd = e.target.closest('[data-dredo]');
  if (rd) {
    const only = rd.dataset.dredo.split(',').map(Number);
    cur = { d: cur.d, i: only[0], ans: {}, ord: {}, rev: {}, ok: 0, only };
    const o = cur.d.steps[only[0] - 1];
    if (o?.t === 'o') setTimeout(() => speak(o.ja), 300);
    draw(root);
    window.scrollTo(0, 0);
    return true;
  }
  if (e.target.closest('[data-dagain]')) {
    cur.fresh = true;
    renderDialog(root, cur.d.id);
    return true;
  }
  return false;
}
