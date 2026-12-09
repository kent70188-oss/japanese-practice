// 振り仮名（漢字上面的假名注音）
// 資料裡的寫法：{漢字|かんじ}。顯示方式（設定 → 假名注音）：all 全部、hard 只標難字、none 全部不標
// 「難字」：有 N5 漢字以外的漢字（N5 的漢字學過就不標）

export const N5_KANJI = new Set(
  '一二三四五六七八九十百千万円日月火水木金土曜本人今年時分半午前後上下左右中外東西南北大小高安新古長多少白天気雨電車駅道店社会校学生先名語国何男女子父母友手足目口耳見聞読書話言行来出入休食飲買立山川田花毎週間朝昼夜晩'.split(''),
);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const RE = /\{([^{}|]*)\|([^{}]*)\}/g;

/** 去掉注音標記，只留原文 */
export const plain = (s) => String(s ?? '').replace(RE, '$1');
/** 整句讀音（假名） */
export const reading = (s) => String(s ?? '').replace(RE, '$2');

/** 轉成 HTML（會先跳脫特殊字元） */
export function rubyHtml(s) {
  let out = '';
  let last = 0;
  const str = String(s ?? '');
  for (const m of str.matchAll(RE)) {
    out += esc(str.slice(last, m.index));
    const easy = [...m[1]].every((c) => N5_KANJI.has(c) || !/[㐀-鿿]/.test(c));
    out += `<ruby${easy ? ' class="easy"' : ''}>${esc(m[1])}<rt>${esc(m[2])}</rt></ruby>`;
    last = m.index + m[0].length;
  }
  return out + esc(str.slice(last));
}

/** 一個單字（寫法＋讀音）做成注音：食べる＋たべる → {食|た}べる */
export function wordRuby(word, kana) {
  if (!kana || word === kana || !/[㐀-鿿々]/.test(word)) return word;
  let i = 0;
  while (i < word.length && i < kana.length && word[i] === kana[i]) i++;
  let j = 0;
  while (j < word.length - i && j < kana.length - i && word[word.length - 1 - j] === kana[kana.length - 1 - j]) j++;
  const core = word.slice(i, word.length - j);
  const rc = kana.slice(i, kana.length - j);
  if (!core || !rc) return word;
  return word.slice(0, i) + `{${core}|${rc}}` + word.slice(word.length - j);
}

/** 設定頁改了顯示方式：整個 App 一起換（用 CSS 控制） */
export function setFuriganaMode(mode) {
  document.documentElement.dataset.furigana = mode || 'all';
}
