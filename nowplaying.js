// 正在播放列：聽 Podcast、看影片時換到別的頁面，最上面留一條（繼續播、暫停、回到那一頁、關閉）。做法跟英文練習一樣。
// 影片不搬動（YouTube 的 iframe 一搬就會重新載入）：只用 CSS 把 #vid-live 裡的畫面固定到播放列左邊。
import { icon } from './ui.js';

let src = null;
const bar = document.createElement('div');
bar.id = 'mini-player';
bar.className = 'hidden';
bar.innerHTML = '<button class="mp-t" aria-label="回到正在播的那一頁"><b></b><span></span></button><div class="mp-btns"><button class="mp-play"></button><button class="mp-back">回去</button><button class="mp-close" aria-label="停止並關閉播放列"></button></div>';
const q = (s) => bar.querySelector(s);
const fmt = (s) => (isFinite(s) && s >= 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '');
function put(el, v) { if (el.textContent !== v) el.textContent = v; }

function tick() {
  const n = src.info();
  const show = !!n && !n.here;
  if (!show && !document.body.classList.contains('has-mini')) return; // 沒在播、原本就沒顯示：不用算位置
  bar.classList.toggle('hidden', !show);
  document.body.classList.toggle('has-mini', show);
  document.body.classList.toggle('np-video', show && n.video);
  // 只往下推蓋到的那一段：手機推標題列下面的內容，電腦推整個內容區
  const top = document.querySelector('.m-top');
  const base = top && getComputedStyle(top).display !== 'none' ? top.getBoundingClientRect().bottom : document.querySelector('.main').getBoundingClientRect().top;
  const pad = show ? `${Math.max(0, Math.round(bar.getBoundingClientRect().bottom + 6 - base))}px` : '0px';
  if (document.body.style.getPropertyValue('--np-pad') !== pad) document.body.style.setProperty('--np-pad', pad);
  if (!show) return;
  put(q('b'), n.p.title || '正在播放');
  put(q('.mp-t span'), `${[fmt(n.t), fmt(n.dur || NaN)].filter(Boolean).join(' / ')}${n.paused ? '　已暫停' : ''}`);
  const pb = q('.mp-play'), k = n.paused ? 'play' : 'pause';
  if (pb.dataset.k !== k) (pb.dataset.k = k), (pb.innerHTML = icon(k)), pb.setAttribute('aria-label', n.paused ? '繼續播放' : '暫停');
}
export const tickNow = () => src && tick();
export function initNowPlaying(source) {
  src = source;
  q('.mp-close').innerHTML = icon('x');
  document.body.append(bar);
  bar.addEventListener('click', (e) => {
    if (e.target.closest('.mp-play')) src.toggle();
    else if (e.target.closest('.mp-close')) src.close();
    else if (e.target.closest('.mp-back, .mp-t')) src.back();
    tick();
  });
  setInterval(tick, 500);
  document.addEventListener('click', () => setTimeout(tick)); // 換頁後馬上出現，不用等半秒
  // 往上滑：關閉
  let y0 = null;
  bar.addEventListener('touchstart', (e) => (y0 = e.touches[0].clientY), { passive: true });
  bar.addEventListener('touchend', (e) => {
    const dy = (e.changedTouches[0]?.clientY ?? y0) - y0;
    y0 = null;
    if (dy < -40) src.close(), tick();
  });
}
