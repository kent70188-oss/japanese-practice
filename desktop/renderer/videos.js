// 影片：官方 YouTube 頻道的影片，用 YouTube 官方嵌入播放器在 App 裡播放（不下載、不轉存）。
// 清單由 GitHub 自動更新從頻道的官方 RSS 抓（desktop/tools/web_youtube.py → data/videos-yt.json），標題已經翻好中文。
// 做法跟英文練習的「影片」頁一樣。
import { data, get, set } from './store.js';
import { esc } from './ui.js';
import { pauseListen } from './listen.js';

const V = { ch: null, n: 8, yt: null };

async function seenSet() {
  return new Set((await get('videos-seen', [])) || []);
}

export async function renderVideos(root) {
  const yt = (V.yt ||= await data('videos-yt.json', null));
  const chans = (yt?.channels || []).filter((c) => c.videos?.length);
  root.innerHTML = '<h1>影片</h1>';
  if (!chans.length) {
    root.insertAdjacentHTML('beforeend', '<p class="muted">影片清單還沒抓到，請連上網路後再打開這一頁。</p>');
    return;
  }
  if (!chans.some((c) => c.id === V.ch)) V.ch = chans[0].id;
  const c = chans.find((x) => x.id === V.ch);
  const seen = await seenSet();
  root.insertAdjacentHTML('beforeend', `
    <p class="muted">官方 YouTube 頻道的日文影片，直接在 App 裡播放（要連網路）。</p>
    <div class="m-lgroups vid-chans" role="tablist">${chans.map((x) => `<button class="chip" data-vch="${esc(x.id)}" aria-pressed="${x.id === V.ch}">${esc(x.name)}</button>`).join('')}</div>
    <section class="card yt-card">
      <h2>${esc(c.name)}<span class="yt-badge">在 App 裡播放</span></h2>
      <p class="vid-meta muted small">YouTube 官方頻道・${esc(c.level)}</p>
      <p>${esc(c.desc)}</p>
      <div class="yt-player hidden" id="yt-player"></div>
      <div class="yt-list">${c.videos.slice(0, V.n).map((v) => `<button class="yt-item${seen.has(v.id) ? ' seen' : ''}" data-yt="${esc(v.id)}">
        <img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg">
        <span><b lang="ja">${esc(v.title)}</b>${v.zh ? `<small class="yt-zh">${esc(v.zh)}</small>` : ''}<small>${seen.has(v.id) ? '<span class="done-pill">✓ 看過</span> ' : ''}${esc(v.date || '')}</small></span></button>`).join('')}</div>
      ${c.videos.length > V.n ? `<button class="btn subtle" data-ytmore>再看 ${Math.min(8, c.videos.length - V.n)} 支</button>` : ''}
    </section>
    <p class="muted small">影片版權屬於各頻道，App 只用 YouTube 官方的嵌入播放器播放。</p>`);
}

export async function videosClick(e, root) {
  const ch = e.target.closest('[data-vch]');
  if (ch) {
    V.ch = ch.dataset.vch;
    V.n = 8;
    await renderVideos(root);
    return true;
  }
  if (e.target.closest('[data-ytmore]')) {
    V.n += 8;
    await renderVideos(root);
    return true;
  }
  const it = e.target.closest('[data-yt]');
  if (!it) return false;
  const id = it.dataset.yt;
  pauseListen();
  document.querySelectorAll('audio, video').forEach((m) => !m.paused && m.pause());
  const seen = await seenSet();
  if (!seen.has(id)) {
    seen.add(id);
    await set('videos-seen', [...seen].slice(-500));
  }
  it.classList.add('seen');
  const sm = it.querySelector('small:last-of-type');
  if (sm && !sm.querySelector('.done-pill')) sm.insertAdjacentHTML('afterbegin', '<span class="done-pill">✓ 看過</span> ');
  const box = root.querySelector('#yt-player');
  box.classList.remove('hidden');
  const url = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  box.innerHTML = `<div class="yt-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?playsinline=1&rel=0&cc_load_policy=1&cc_lang_pref=ja&hl=zh-TW&autoplay=1" title="YouTube 影片" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
    <p class="muted small yt-tip">字幕：按播放器右下的「CC」開日文字幕；想看中文，按齒輪 → 字幕 → 自動翻譯 → 中文（繁體）。<a href="${url}" target="_blank" rel="noopener" data-open="${url}">到 YouTube 看</a></p>`;
  box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return true;
}

