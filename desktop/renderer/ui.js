// 共用的小工具（圖示、主題跟英文練習一樣）
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let toastTimer;
export function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** 換頁（用網址的 # 記錄，手機往右滑、按返回都能回到上一頁） */
export const go = (hash) => {
  if (location.hash === '#' + hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
};

/** 中文詞性名稱（JMdict 代號） */
export const POS_ZH = {
  n: '名詞', v1: '一段動詞', 'v1-s': '一段動詞', vk: '來る（カ行變格）', 'vs-i': 'する動詞', 'vs-s': 'する動詞', vs: '名詞（可加する當動詞）', vz: '動詞',
  'adj-i': 'い形容詞', 'adj-ix': 'い形容詞（いい）', 'adj-na': 'な形容詞', 'adj-no': '名詞（可加の修飾名詞）', 'adj-pn': '連體詞（只能放在名詞前）', 'adj-t': '形容詞（たる）', 'adj-f': '修飾名詞',
  adv: '副詞', 'adv-to': '副詞（可加と）', prt: '助詞', conj: '連接詞', int: '感嘆詞', pn: '代名詞', ctr: '量詞', exp: '慣用說法', pref: '接頭詞', suf: '接尾詞',
  'aux-v': '助動詞', 'aux-adj': '助動詞（形容詞型）', aux: '助動詞', num: '數字', vi: '不及物', vt: '及物', 'n-suf': '接尾名詞', 'n-pref': '接頭名詞', 'n-pr': '專有名詞', cop: '繫詞（です、だ）', unc: '其他',
};
for (const [c, k] of [['u', 'う'], ['k', 'く'], ['k-s', 'く，行く'], ['g', 'ぐ'], ['s', 'す'], ['t', 'つ'], ['n', 'ぬ'], ['b', 'ぶ'], ['m', 'む'], ['r', 'る'], ['r-i', 'る，ある'], ['aru', 'る，敬語'], ['u-s', 'う，特殊']]) POS_ZH['v5' + c] = `五段動詞（${k}）`;
export const MISC_ZH = {
  uk: '通常寫假名', abbr: '縮寫', col: '口語', hon: '尊敬語', hum: '謙讓語', pol: '禮貌說法', sl: '俗語', arch: '古語', obs: '舊說法', vulg: '粗俗', derog: '貶義', fam: '熟人之間',
  male: '男性用語', fem: '女性用語', 'on-mim': '擬聲擬態語', joc: '開玩笑', id: '慣用語', yoji: '四字成語', sens: '敏感用語', chn: '兒語', rare: '少用', poet: '詩詞用語', form: '正式', dated: '較舊的說法', net: '網路用語',
};
export const N5_POS = { n: '名詞', v1: '一段動詞', v5: '五段動詞', vk: '来る', vsi: 'する', vs: '名詞／する動詞', 'adj-i': 'い形容詞', 'adj-na': 'な形容詞', adv: '副詞', pron: '代名詞', adn: '連體詞', conj: '連接詞', int: '感嘆詞', exp: '慣用說法', num: '數字' };

// ---------- 圖示（20×20，線條） ----------
const P = {
  home: '<path d="M3.5 9L10 3.5 16.5 9v7a.5.5 0 0 1-.5.5h-3.5V12h-5v4.5H4a.5.5 0 0 1-.5-.5z"/>',
  pen: '<path d="M13.5 3.5l3 3-9 9H4.5v-3z"/><path d="M11.5 5.5l3 3"/>',
  star: '<path d="M10 3l2.1 4.4 4.9.7-3.5 3.4.8 4.8L10 14l-4.3 2.3.8-4.8L3 8.1l4.9-.7z"/>',
  book: '<path d="M10 5.5C8.6 4.4 6.6 4 3.5 4v11c3.1 0 5.1.4 6.5 1.5M10 5.5C11.4 4.4 13.4 4 16.5 4v11c-3.1 0-5.1.4-6.5 1.5M10 5.5v11"/>',
  wrong: '<circle cx="10" cy="10" r="7"/><path d="M7.5 7.5l5 5M12.5 7.5l-5 5"/>',
  words: '<path d="M3 15l3.5-10L10 15M4.3 11.5h4.4"/><path d="M15.5 9.5v5.5M15.5 11c-.5-1-1.3-1.5-2.3-1.5-1.3 0-2.2 1.2-2.2 2.75S11.9 15 13.2 15c1 0 1.8-.5 2.3-1.5"/>',
  chart: '<path d="M3.5 3.5v13h13"/><path d="M6.5 12.5l3-3.5 2.5 2 4-5"/>',
  gear: '<circle cx="10" cy="10" r="2.5"/><path d="M10 2.8l1.2 1.9 2.2-.5.5 2.2 1.9 1.2-1.1 1.9 1.1 1.9-1.9 1.2-.5 2.2-2.2-.5L10 17.2l-1.2-1.9-2.2.5-.5-2.2-1.9-1.2L5.3 10 4.2 8.1l1.9-1.2.5-2.2 2.2.5z"/>',
  import: '<path d="M10 3.5v9M6.5 9l3.5 3.5L13.5 9M4 15.5h12"/>',
  refresh: '<path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.8V7h-3.2"/>',
  back: '<path d="M11.5 4.5L6 10l5.5 5.5"/>',
  expand: '<path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4"/>',
  shrink: '<path d="M7.5 3.5v4h-4M12.5 3.5v4h4M7.5 16.5v-4h-4M12.5 16.5v-4h4"/>',
  clock: '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.3 1.5"/>',
  trash: '<path d="M4 6h12M8 6V4.5h4V6M5.5 6l.8 10h7.4l.8-10"/>',
  read: '<path d="M10 5.5C8 4 5.5 3.5 3 4v11c2.5-.5 5 0 7 1.5 2-1.5 4.5-2 7-1.5V4c-2.5-.5-5 0-7 1.5z"/><path d="M10 5.5v11"/>',
  lesson: '<path d="M3 5.5L10 3l7 2.5L10 8 3 5.5z"/><path d="M6 7v4.5c0 1.2 1.8 2.5 4 2.5s4-1.3 4-2.5V7"/><path d="M17 5.5v5"/>',
  video: '<rect x="2.5" y="4.5" width="11" height="11" rx="2"/><path d="M13.5 8.5l4-2.5v8l-4-2.5"/>',
  headphones: '<path d="M4 13v-2.5a6 6 0 0 1 12 0V13"/><rect x="3" y="12.5" width="3.5" height="5" rx="1.2"/><rect x="13.5" y="12.5" width="3.5" height="5" rx="1.2"/>',
  play: '<path d="M6 4.5v11l9-5.5z"/>',
  pause: '<path d="M7 4.5v11M13 4.5v11"/>',
  chat: '<path d="M3.5 5.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-3.5 3v-3h0a2 2 0 0 1-2-2z"/>',
  speaker: '<path d="M3.5 8h3l4-3v10l-4-3h-3z"/><path d="M13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5.5a6.3 6.3 0 0 1 0 9"/>',
  search: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3L16.5 16.5"/>',
  check: '<path d="M4 10.5l3.5 3.5L16 5.5"/>',
  x: '<path d="M5 5l10 10M15 5L5 15"/>',
  info: '<circle cx="10" cy="10" r="7"/><path d="M10 9v4.5M10 6.5v.2"/>',
  open: '<path d="M11 4h5v5M16 4l-7 7M14 11.5V16H4V6h4.5"/>',
  minus: '<path d="M5 10h10"/>',
  plus: '<path d="M10 5v10M5 10h10"/>',
  list: '<path d="M7 5.5h9M7 10h9M7 14.5h9M3.8 5.5h.2M3.8 10h.2M3.8 14.5h.2"/>',
};
export const icon = (name) =>
  `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
export function fillIcons(root = document) {
  for (const el of $$('[data-icon]', root)) if (!el.firstChild) el.innerHTML = icon(el.dataset.icon);
}

// ---------- 主題 ----------
const mq = window.matchMedia('(prefers-color-scheme: dark)');
export function applyTheme(pref = 'system') {
  const dark = pref === 'dark' || (pref === 'system' && mq.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}


// ---------- 進度圓環（版面參考 Python 從零開始） ----------
export function ring(pct, size = 96, color = 'var(--accent)') {
  const p = Math.max(0, Math.min(100, pct || 0));
  const sw = size >= 80 ? 10 : 7;
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="完成 ${p}%"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ring-track)" stroke-width="${sw}"/>${p ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${((c * p) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : ''}<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-size="${size >= 80 ? 22 : 15}" font-weight="800" fill="currentColor">${p}%</text></svg>`;
}
