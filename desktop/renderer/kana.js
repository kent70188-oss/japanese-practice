// 假名：五十音表、平假名⇄片假名、羅馬拼音輸入轉假名
// 羅馬拼音用平文式（Hepburn）：し shi、ち chi、つ tsu、ふ fu、じ ji、を o

// 五十音表（每一行 5 格，空格用 ''）
export const ROWS = {
  a: [['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o']],
  ka: [['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko']],
  sa: [['さ', 'sa'], ['し', 'shi'], ['す', 'su'], ['せ', 'se'], ['そ', 'so']],
  ta: [['た', 'ta'], ['ち', 'chi'], ['つ', 'tsu'], ['て', 'te'], ['と', 'to']],
  na: [['な', 'na'], ['に', 'ni'], ['ぬ', 'nu'], ['ね', 'ne'], ['の', 'no']],
  ha: [['は', 'ha'], ['ひ', 'hi'], ['ふ', 'fu'], ['へ', 'he'], ['ほ', 'ho']],
  ma: [['ま', 'ma'], ['み', 'mi'], ['む', 'mu'], ['め', 'me'], ['も', 'mo']],
  ya: [['や', 'ya'], ['', ''], ['ゆ', 'yu'], ['', ''], ['よ', 'yo']],
  ra: [['ら', 'ra'], ['り', 'ri'], ['る', 'ru'], ['れ', 're'], ['ろ', 'ro']],
  wa: [['わ', 'wa'], ['', ''], ['', ''], ['', ''], ['を', 'o']],
  n: [['ん', 'n'], ['', ''], ['', ''], ['', ''], ['', '']],
  ga: [['が', 'ga'], ['ぎ', 'gi'], ['ぐ', 'gu'], ['げ', 'ge'], ['ご', 'go']],
  za: [['ざ', 'za'], ['じ', 'ji'], ['ず', 'zu'], ['ぜ', 'ze'], ['ぞ', 'zo']],
  da: [['だ', 'da'], ['ぢ', 'ji'], ['づ', 'zu'], ['で', 'de'], ['ど', 'do']],
  ba: [['ば', 'ba'], ['び', 'bi'], ['ぶ', 'bu'], ['べ', 'be'], ['ぼ', 'bo']],
  pa: [['ぱ', 'pa'], ['ぴ', 'pi'], ['ぷ', 'pu'], ['ぺ', 'pe'], ['ぽ', 'po']],
};
export const ROW_NAMES = { a: 'あ行', ka: 'か行', sa: 'さ行', ta: 'た行', na: 'な行', ha: 'は行', ma: 'ま行', ya: 'や行', ra: 'ら行', wa: 'わ行', n: 'ん', ga: 'が行', za: 'ざ行', da: 'だ行', ba: 'ば行', pa: 'ぱ行' };
export const BASIC = ['a', 'ka', 'sa', 'ta', 'na', 'ha', 'ma', 'ya', 'ra', 'wa', 'n'];
export const VOICED = ['ga', 'za', 'da', 'ba', 'pa'];

// 拗音（き＋ゃゅょ…）
export const YOON = [
  ['きゃ', 'kya'], ['きゅ', 'kyu'], ['きょ', 'kyo'], ['しゃ', 'sha'], ['しゅ', 'shu'], ['しょ', 'sho'], ['ちゃ', 'cha'], ['ちゅ', 'chu'], ['ちょ', 'cho'],
  ['にゃ', 'nya'], ['にゅ', 'nyu'], ['にょ', 'nyo'], ['ひゃ', 'hya'], ['ひゅ', 'hyu'], ['ひょ', 'hyo'], ['みゃ', 'mya'], ['みゅ', 'myu'], ['みょ', 'myo'],
  ['りゃ', 'rya'], ['りゅ', 'ryu'], ['りょ', 'ryo'], ['ぎゃ', 'gya'], ['ぎゅ', 'gyu'], ['ぎょ', 'gyo'], ['じゃ', 'ja'], ['じゅ', 'ju'], ['じょ', 'jo'],
  ['びゃ', 'bya'], ['びゅ', 'byu'], ['びょ', 'byo'], ['ぴゃ', 'pya'], ['ぴゅ', 'pyu'], ['ぴょ', 'pyo'],
];

export const toKata = (s) => String(s || '').replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
export const toHira = (s) => String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const isKana = (s) => /^[぀-ヿー・]+$/.test(s);
export const hasKanji = (s) => /[㐀-鿿豈-﫿々]/.test(s);

// 一個假名的羅馬拼音（給五十音練習用）
const ROMA = new Map();
for (const r of Object.values(ROWS)) for (const [k, ro] of r) if (k) ROMA.set(k, ro);
for (const [k, ro] of YOON) ROMA.set(k, ro);
export const romaOf = (k) => ROMA.get(toHira(k)) || '';

// 羅馬拼音 → 平假名（輸入用；照一般日文輸入法的打法）
const R2K = {
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ', ca: 'か', cu: 'く', co: 'こ',
  sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', fu: 'ふ', hu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ', la: 'ら', li: 'り', lu: 'る', le: 'れ', lo: 'ろ',
  wa: 'わ', wo: 'を', nn: 'ん', "n'": 'ん',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
  fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', she: 'しぇ', che: 'ちぇ', je: 'じぇ', thi: 'てぃ', dhi: 'でぃ', twu: 'とぅ', dwu: 'どぅ', wi: 'うぃ', we: 'うぇ', tsa: 'つぁ',
  sha: 'しゃ', shu: 'しゅ', sho: 'しょ', cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', ja: 'じゃ', ju: 'じゅ', jo: 'じょ',
  xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ', xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', xtu: 'っ', xtsu: 'っ', ltu: 'っ', xwa: 'ゎ',
  '-': 'ー',
};
for (const [c, k] of [['k', 'き'], ['s', 'し'], ['t', 'ち'], ['c', 'ち'], ['n', 'に'], ['h', 'ひ'], ['m', 'み'], ['r', 'り'], ['g', 'ぎ'], ['z', 'じ'], ['j', 'じ'], ['d', 'ぢ'], ['b', 'び'], ['p', 'ぴ']]) {
  R2K[c + 'ya'] = k + 'ゃ';
  R2K[c + 'yu'] = k + 'ゅ';
  R2K[c + 'yo'] = k + 'ょ';
}

/**
 * 羅馬拼音轉平假名。已經是假名的字照留。
 * final=false（還在打字）時，最後一個 n 先不轉，等下一個字母決定。
 */
export function romaToKana(input, final = true) {
  const s = String(input || '').toLowerCase();
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (!/[a-z'\-]/.test(c)) {
      out += c;
      i++;
      continue;
    }
    // 促音：同一個子音連打兩次（kk、tt、tch…），n 除外
    if (/[bcdfghjklmpqrstvwxyz]/.test(c) && c !== 'n' && s[i + 1] === c) {
      out += 'っ';
      i++;
      continue;
    }
    if (c === 't' && s.slice(i + 1, i + 3) === 'ch') {
      out += 'っ';
      i++;
      continue;
    }
    // nn：後面接母音時只吃掉一個 n（konnichiha → こんにちは），否則兩個 n 一起變ん
    if (c === 'n' && s[i + 1] === 'n') {
      out += 'ん';
      i += /[aiueoy]/.test(s[i + 2] || '') ? 1 : 2;
      continue;
    }
    let hit = '';
    for (let len = 4; len >= 1; len--) {
      const part = s.slice(i, i + len);
      if (R2K[part] && !(part === 'n' && len === 1)) {
        hit = part;
        break;
      }
    }
    if (hit) {
      out += R2K[hit];
      i += hit.length;
      continue;
    }
    if (c === 'n') {
      const nx = s[i + 1];
      if (nx === undefined) {
        out += final ? 'ん' : 'n';
        i++;
        continue;
      }
      if (!/[aiueoy]/.test(nx)) {
        out += 'ん';
        i++;
        continue;
      }
    }
    // 還沒打完的子音（例如 k、sh）先保留
    out += c;
    i++;
  }
  return out;
}

/** 假名 → 羅馬拼音（看讀音用）：がっこう → gakkou、きょう → kyou */
export function kanaToRoma(s) {
  const h = toHira(s);
  let out = '';
  for (let i = 0; i < h.length; i++) {
    const two = h.slice(i, i + 2);
    if (ROMA.has(two) && two.length === 2) {
      out += ROMA.get(two);
      i++;
      continue;
    }
    const c = h[i];
    if (c === 'っ') {
      const nx = romaOf(h.slice(i + 1, i + 3)) || romaOf(h[i + 1] || '');
      out += nx ? (nx.startsWith('ch') ? 't' : nx[0]) : '';
      continue;
    }
    if (c === 'ー') {
      out += out.slice(-1);
      continue;
    }
    if (c === 'ん') {
      out += /^[aiueoy]/.test(romaOf(h[i + 1] || '')) ? "n'" : 'n';
      continue;
    }
    out += ROMA.get(c) ?? c;
  }
  return out;
}
