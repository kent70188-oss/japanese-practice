// 唸日文：先用手機／電腦內建的日文語音（iPhone 有 Kyoko、Otoya）
// 之後例句會改用 GitHub Actions 事先產生的 AI 語音檔
import { plain, reading } from './ruby.js';

let voices = [];
const load = () => (voices = (window.speechSynthesis?.getVoices() || []).filter((v) => /^ja/i.test(v.lang)));
if (window.speechSynthesis) {
  load();
  speechSynthesis.addEventListener?.('voiceschanged', load);
}
export const hasJaVoice = () => load().length > 0;
let rate = 0.9;
export const setRate = (r) => (rate = Number(r) || 0.9);

/**
 * @param {string} text 可以帶 {漢字|かな} 注音
 * @param {{word?: boolean}} o word：單字用讀音唸（避免單獨的漢字唸錯，例如 今日）
 */
export function speak(text, o = {}) {
  const synth = window.speechSynthesis;
  if (!synth || !text) return false;
  const say = o.word ? reading(text) : plain(text);
  synth.cancel();
  const u = new SpeechSynthesisUtterance(say);
  u.lang = 'ja-JP';
  u.rate = o.rate || rate;
  const v = voices.find((x) => /Kyoko|O-ren|Nanami|Haruka|Google/i.test(x.name)) || voices[0];
  if (v) u.voice = v;
  synth.speak(u);
  return true;
}
