// 反白查字：在 App 裡任何日文上長按（電腦用滑鼠拖曳）選字，下面跳出小視窗顯示意思
// 按「看完整解釋」會到字典頁，看完按返回（或往右滑）就回到原本的頁面
import { scan, entryCard, headOf, examples, exampleHtml, remember, bookBtn } from './dict.js';
import { $, esc, icon } from './ui.js';

const JP = /[぀-ヿ㐀-鿿々ー]/;
let timer;
let lastText = '';

/** 從選取的位置開始，取同一段落後面的文字（去掉注音的 rt） */
function textFromSelection(sel) {
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  if (!node || node.closest('input, textarea, #pop, [data-nolookup]')) return null;
  const block = node.closest('[data-lookup], .jp, p, li, div') || node;
  let picked = sel.toString();
  const r = document.createRange();
  r.setStart(range.startContainer, range.startOffset);
  r.setEnd(block, block.childNodes.length);
  const frag = r.cloneContents();
  frag.querySelectorAll('rt, rp, button').forEach((x) => x.remove());
  const after = frag.textContent || '';
  // 選到的字本身也要去掉注音
  const pf = range.cloneContents();
  pf.querySelectorAll('rt, rp, button').forEach((x) => x.remove());
  picked = (pf.textContent || picked).trim();
  return { picked, after: after.trim() };
}

async function lookup(sel) {
  const t = textFromSelection(sel);
  if (!t || !JP.test(t.picked)) return;
  if (t.picked + '|' + t.after === lastText) return;
  lastText = t.picked + '|' + t.after;
  // 先試選到的整段；查不到再從開頭找最長的詞
  // 先試選到的字；後面接著的字能組成更長的詞（例如只選到「来」，後面是「ました」）就用長的
  let res = await scan(t.picked, Math.max(12, t.picked.length));
  if (t.after && t.after !== t.picked) {
    const more = await scan(t.after);
    if (more.results.length && more.len > res.len) res = more;
  }
  show(t.picked, res);
}

export async function show(picked, res) {
  const box = $('#pop');
  if (!res.results.length) {
    box.innerHTML = `<div class="pop-in"><button class="pop-x" aria-label="關閉"><span class="ic">${icon('x')}</span></button><p>查不到「<span lang="ja">${esc(picked)}</span>」。</p></div>`;
  } else {
    const top = res.results[0];
    res.results.forEach((r) => remember(r.e));
    const ex = await examples(top.e);
    const others = res.results.slice(1, 4);
    box.innerHTML = `<div class="pop-in">
      <button class="pop-x" aria-label="關閉"><span class="ic">${icon('x')}</span></button>
      ${entryCard(top, { brief: true })}
      ${ex[0] ? `<div class="pop-ex">${exampleHtml(ex.slice(0, 1))}</div>` : ''}
      ${others.length ? `<div class="pop-more muted small">其他意思：${others.map((r) => `<a href="#word/${r.e.id}/${encodeURIComponent(headOf(r.e).w)}" lang="ja">${esc(headOf(r.e).w)}</a>`).join('、')}</div>` : ''}
      <div class="pop-btns">${await bookBtn(top.e)}<a class="btn accent" href="#word/${top.e.id}/${encodeURIComponent(headOf(top.e).w)}">看完整解釋</a></div>
    </div>`;
  }
  box.classList.add('open');
  box.setAttribute('aria-hidden', 'false');
}

export function hide() {
  const box = $('#pop');
  box.classList.remove('open');
  box.setAttribute('aria-hidden', 'true');
  lastText = '';
}

export function initPop() {
  document.addEventListener('selectionchange', () => {
    clearTimeout(timer);
    timer = setTimeout(() => lookup(document.getSelection()), 450);
  });
  const box = $('#pop');
  box.addEventListener('click', (e) => {
    if (e.target.closest('.pop-x')) hide();
    if (e.target.closest('a[href^="#word/"]')) {
      document.getSelection()?.removeAllRanges();
      hide();
    }
  });
  window.addEventListener('hashchange', hide);
}
