// 共用的小工具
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
