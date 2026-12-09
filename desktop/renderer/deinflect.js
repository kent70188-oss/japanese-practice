// 動詞、形容詞的變化形 → 原形（字典形）
// 例如 食べました → 食べる（ます形・過去）、行かなかった → 行く、高くない → 高い、書かせられた → 書く
// 做法：從字尾一條一條規則往回推，可以連續推好幾次；推出來的字還要在字典裡、詞性對得上才算數。

export const V1 = 1; // 一段動詞（食べる、見る）
export const V5 = 2; // 五段動詞（書く、話す）
export const VK = 4; // 来る
export const VS = 8; // する
export const ADJ = 16; // い形容詞
export const TE = 32; // て形（還要再往回推）
const ALL = V1 | V5 | VK | VS | ADJ; // 「什麼都可以」（不含 て形）
const RAW = ALL | TE; // 使用者選的原字

const GODAN = {
  う: 'わいえお', く: 'かきけこ', ぐ: 'がぎげご', す: 'さしせそ', つ: 'たちてと', ぬ: 'なにねの', ぶ: 'ばびべぼ', む: 'まみめも', る: 'らりれろ',
};
const row = (u, n) => (u === 'う' && n === 0 ? 'わ' : GODAN[u][n]); // n：0 あ段、1 い段、2 え段、3 お段

const RULES = []; // [字尾, 換成, 現在可能的詞類, 推回去的詞類, 說明]
const add = (inp, out, cin, cout, why) => RULES.push([inp, out, cin, cout, why]);

// 接在「ます形的語幹」（い段）後面的
function stem(suffix, cin, why) {
  add(suffix, 'る', cin, V1, why);
  for (const u of Object.keys(GODAN)) add(row(u, 1) + suffix, u, cin, V5, why);
  add('し' + suffix, 'する', cin, VS, why);
  add('き' + suffix, 'くる', cin, VK, why);
  add('来' + suffix, '来る', cin, VK, why);
}
stem('ます', ALL, 'ます形');
stem('ました', ALL, 'ます形・過去');
stem('ません', ALL, 'ます形・否定');
stem('ませんでした', ALL, 'ます形・過去否定');
stem('ましょう', ALL, 'ましょう（一起…吧）');
stem('まして', ALL, 'ます形・て形');
stem('たい', ADJ, 'たい（想要…）');
stem('なさい', ALL, 'なさい（命令）');
stem('ながら', ALL, 'ながら（一邊…）');
stem('すぎる', V1, 'すぎる（太…）');
stem('やすい', ADJ, 'やすい（容易…）');
stem('にくい', ADJ, 'にくい（不容易…）');
stem('に', ALL, 'に（去做…）');

// ない形（否定）：結果是像い形容詞一樣會變化（なかった、なくて）
add('ない', 'る', ADJ, V1, 'ない形（否定）');
for (const u of Object.keys(GODAN)) add(row(u, 0) + 'ない', u, ADJ, V5, 'ない形（否定）');
add('しない', 'する', ADJ, VS, 'ない形（否定）');
add('こない', 'くる', ADJ, VK, 'ない形（否定）');
add('来ない', '来る', ADJ, VK, 'ない形（否定）');
add('ないで', 'ない', ALL, ADJ, 'ないで（不要…、沒…就）');
add('ず', 'ない', ALL, ADJ, 'ず（不…）');

// て形、た形
const TE_FORMS = [['て', 'て形'], ['ても', 'ても（即使…）']];
const TA_FORMS = [['た', 'た形（過去）'], ['たら', 'たら（如果…、…之後）'], ['たり', 'たり（…啦…啦）']];
for (const [s, why] of [...TE_FORMS, ...TA_FORMS]) {
  const d = s.replace(/^て/, 'で').replace(/^た/, 'だ');
  add(s, 'る', ALL, V1, why);
  add('い' + s, 'く', ALL, V5, why);
  add('い' + d, 'ぐ', ALL, V5, why);
  add('し' + s, 'す', ALL, V5, why);
  for (const u of 'うつる') add('っ' + s, u, ALL, V5, why);
  for (const u of 'ぬぶむ') add('ん' + d, u, ALL, V5, why);
  add('行っ' + s, '行く', ALL, V5, why);
  add('いっ' + s, 'いく', ALL, V5, why);
  add('し' + s, 'する', ALL, VS, why);
  add('き' + s, 'くる', ALL, VK, why);
  add('来' + s, '来る', ALL, VK, why);
}
// て形後面再接的（ている、てしまう…）：先推回て形
for (const [aux, cin, why] of [
  ['いる', V1, 'ている（正在…、…著）'], ['る', V1, 'てる（正在…，口語）'], ['おく', V5, 'ておく（先…好）'], ['しまう', V5, 'てしまう（…完了、不小心…）'],
  ['ある', V5, 'てある（已經…好了）'], ['みる', V1, 'てみる（試試看）'], ['くる', VK, 'てくる'], ['いく', V5, 'ていく'], ['あげる', V1, 'てあげる（幫別人…）'],
  ['くれる', V1, 'てくれる（別人幫我…）'], ['もらう', V5, 'てもらう（請別人…）'], ['ほしい', ADJ, 'てほしい（希望別人…）'], ['ください', ALL, 'てください（請…）'], ['いない', ADJ, 'ていない（還沒…）'],
]) {
  add('て' + aux, 'て', cin, TE, why);
  add('で' + aux, 'で', cin, TE, why);
}
add('ちゃう', 'て', V5, TE, 'ちゃう（…完了，口語）');
add('じゃう', 'で', V5, TE, 'ちゃう（…完了，口語）');
add('とく', 'て', V5, TE, 'とく（先…好，口語）');
add('どく', 'で', V5, TE, 'とく（先…好，口語）');
// て形本身推回原形
add('て', 'る', TE, V1, '');
add('いて', 'く', TE, V5, '');
add('いで', 'ぐ', TE, V5, '');
add('して', 'す', TE, V5, '');
for (const u of 'うつる') add('って', u, TE, V5, '');
for (const u of 'ぬぶむ') add('んで', u, TE, V5, '');
add('行って', '行く', TE, V5, '');
add('いって', 'いく', TE, V5, '');
add('して', 'する', TE, VS, '');
add('きて', 'くる', TE, VK, '');
add('来て', '来る', TE, VK, '');

// 可能形、被動形、使役形（推出來的形狀本身是一段動詞）
add('られる', 'る', V1, V1, '可能形／被動形');
add('れる', 'る', V1, V1, '可能形（口語：ら抜き）');
for (const u of Object.keys(GODAN)) {
  add(row(u, 2) + 'る', u, V1, V5, '可能形');
  add(row(u, 0) + 'れる', u, V1, V5, '被動形');
  add(row(u, 0) + 'せる', u, V1, V5, '使役形（讓…、叫…）');
  if (u !== 'す') add(row(u, 0) + 'される', u, V1, V5, '使役被動（被迫…）');
}
add('させる', 'る', V1, V1, '使役形（讓…、叫…）');
add('される', 'する', V1, VS, '被動形');
add('させる', 'する', V1, VS, '使役形（讓…、叫…）');
add('できる', 'する', V1, VS, '可能形');
add('こられる', 'くる', V1, VK, '可能形／被動形');
add('これる', 'くる', V1, VK, '可能形（口語）');
add('来られる', '来る', V1, VK, '可能形／被動形');
add('こさせる', 'くる', V1, VK, '使役形');

// 意向形（…吧）、假定形（…的話）、命令形
add('よう', 'る', ALL, V1, '意向形（…吧）');
for (const u of Object.keys(GODAN)) add(row(u, 3) + 'う', u, ALL, V5, '意向形（…吧）');
add('しよう', 'する', ALL, VS, '意向形（…吧）');
add('こよう', 'くる', ALL, VK, '意向形（…吧）');
add('れば', 'る', ALL, V1, 'ば（如果…）');
for (const u of Object.keys(GODAN)) add(row(u, 2) + 'ば', u, ALL, V5, 'ば（如果…）');
add('すれば', 'する', ALL, VS, 'ば（如果…）');
add('くれば', 'くる', ALL, VK, 'ば（如果…）');
add('ろ', 'る', ALL, V1, '命令形');
for (const u of Object.keys(GODAN)) add(row(u, 2), u, ALL, V5, '命令形');
add('しろ', 'する', ALL, VS, '命令形');
add('こい', 'くる', ALL, VK, '命令形');

// い形容詞
add('かった', 'い', ALL, ADJ, '過去');
add('かったら', 'い', ALL, ADJ, 'たら（如果…）');
add('くない', 'い', ALL, ADJ, '否定');
add('くありません', 'い', ALL, ADJ, '否定（禮貌）');
add('くて', 'い', ALL, ADJ, 'て形');
add('くても', 'い', ALL, ADJ, 'ても（即使…）');
add('く', 'い', ALL, ADJ, '副詞用法（…地）');
add('ければ', 'い', ALL, ADJ, 'ば（如果…）');
add('さ', 'い', ALL, ADJ, '名詞化（…的程度）');
add('そう', 'い', ALL, ADJ, 'そう（看起來…）');
add('すぎる', 'い', V1, ADJ, 'すぎる（太…）');
add('よかった', 'いい', ALL, ADJ, '過去');
add('よくない', 'いい', ALL, ADJ, '否定');
add('よくて', 'いい', ALL, ADJ, 'て形');
add('よければ', 'いい', ALL, ADJ, 'ば（如果…）');

// 字尾越長越先試
RULES.sort((a, b) => b[0].length - a[0].length);

/**
 * 回傳所有可能的原形：[{term, types, reasons}]
 * types 是推出來的字應該是哪一類（第一個就是原本的字，types = 全部）
 */
export function deinflect(word) {
  const out = [{ term: word, types: RAW, reasons: [] }];
  const seen = new Set([word + ':' + RAW]);
  for (let i = 0; i < out.length && out.length < 300; i++) {
    const { term, types, reasons } = out[i];
    if (reasons.length >= 6) continue;
    for (const [inp, rep, cin, cout, why] of RULES) {
      if (!(types & cin) || !term.endsWith(inp) || term.length - inp.length + rep.length < 1) continue;
      const t = term.slice(0, term.length - inp.length) + rep;
      if (t === term && cout === types) continue;
      const key = t + ':' + cout;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ term: t, types: cout, reasons: why ? [...reasons, why] : reasons });
    }
  }
  return out;
}

// JMdict 詞性 → 上面的分類
export function posFlags(pos) {
  let f = 0;
  for (const p of pos || []) {
    if (p === 'v1' || p === 'v1-s') f |= V1;
    else if (p.startsWith('v5')) f |= V5;
    else if (p === 'vk') f |= VK;
    else if (p === 'vs-i' || p === 'vs-s') f |= VS;
    else if (p === 'adj-i' || p === 'adj-ix') f |= ADJ;
  }
  return f;
}

// 說明文字：最裡面的變化先講（書かせられた → 使役形・被動形・た形）
export const reasonText = (reasons) => [...reasons].reverse().join('・');
