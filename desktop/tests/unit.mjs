// 不用瀏覽器的 JS 單元測試：變化形還原、羅馬拼音、遺忘曲線
import assert from 'node:assert/strict';
import { deinflect } from '../renderer/deinflect.js';
import { romaToKana, kanaToRoma } from '../renderer/kana.js';
import { answer, dueKeys, addDays } from '../renderer/srs.js';

const has = (w, t) => assert.ok(deinflect(w).some((c) => c.term === t), `${w} → ${t}`);
for (const [w, t] of [['食べました', '食べる'], ['行かなかった', '行く'], ['高くない', '高い'], ['書かせられた', '書く'], ['食べている', '食べる'], ['飲んで', '飲む'],
  ['行って', '行く'], ['来ませんでした', '来る'], ['勉強しました', '勉強する'], ['よかった', 'いい'], ['見たい', '見る'], ['書けます', '書く'], ['待ってください', '待つ'],
  ['忘れてしまった', '忘れる'], ['読める', '読む'], ['買わない', '買う'], ['寝ろ', '寝る'], ['話せば', '話す'], ['遊ぼう', '遊ぶ'], ['静かじゃない', '静かじゃない']]) has(w, t);

assert.equal(romaToKana('konnichiha'), 'こんにちは');
assert.equal(romaToKana('gakkou'), 'がっこう');
assert.equal(romaToKana('shinbun'), 'しんぶん');
assert.equal(romaToKana('kyou'), 'きょう');
assert.equal(romaToKana('matcha'), 'まっちゃ');
assert.equal(kanaToRoma('がっこう'), 'gakkou');
assert.equal(kanaToRoma('コーヒー'), 'koohii');

let s = answer(undefined, true, '2026-01-01');
assert.equal(s.due, '2026-01-02');
for (const gap of [2, 4, 7, 15, 30, 60, 60]) {
  const d = s.due;
  s = answer(s, true, d);
  assert.equal(s.due, addDays(d, gap));
}
s = answer(s, false, '2026-06-01');
assert.equal(s.st, 0);
assert.equal(s.due, '2026-06-02');
assert.deepEqual(dueKeys({ a: { due: '2026-01-01' }, b: { due: '2027-01-01' } }, '2026-05-01'), ['a']);
console.log('unit ok');
