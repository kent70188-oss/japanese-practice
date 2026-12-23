// 唸日文：有 AI 語音檔就播（GitHub Actions 事先錄好：data/gojuon/ 五十音真人錄音、data/say/ 其他，data/exsay/ 是還沒重錄到的舊檔），
// 沒有的句子才用手機／電腦內建的日文語音（iPhone 有 Kyoko、Otoya）
import { plain, reading } from './ruby.js';
import { data } from './store.js';

let voices = [];
const load = () => (voices = (window.speechSynthesis?.getVoices() || []).filter((v) => /^ja/i.test(v.lang)));
if (window.speechSynthesis) {
  load();
  speechSynthesis.addEventListener?.('voiceschanged', load);
}
/** 有沒有可以用的日文發音（AI 語音檔或裝置內建語音） */
export const hasJaVoice = () => load().length > 0 || exAudio.size > 0;
// 語速：1 是正常，設定 → 語音速度
let speed = 1;
export const setSpeed = (v) => (speed = Math.min(1.5, Math.max(0.5, Number(v) || 1)));

// AI 語音檔的編號：去掉注音後文字的 FNV-1a 64 位元雜湊（要跟 tools/ex_audio.py 一樣）
export function exId(s) {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(s)) h = ((h ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, '0');
}
let exAudio = new Map(); // 編號 → 資料夾
let player = null;
// 語音檔放在手機版網站上；電腦版有網路時直接播網站上的檔案，沒網路才用內建語音
const SITE = 'https://kent70188-oss.github.io/japanese-practice/';
const base = () => (window.JP_WEB ? '' : SITE);
const list = (dir) => (window.JP_WEB ? data(`${dir}/index.json`, null) : fetch(`${SITE}data/${dir}/index.json`).then((r) => (r.ok ? r.json() : null))).catch(() => null);
export async function loadExAudio() {
  const dirs = ['exsay', 'say', 'gojuon']; // 後面的優先
  const got = await Promise.all(dirs.map(list));
  exAudio = new Map(got.flatMap((ids, k) => (ids || []).map((i) => [i, dirs[k]])));
}

function playClip(id) {
  window.speechSynthesis?.cancel();
  player ||= new Audio();
  player.src = `${base()}data/${exAudio.get(id)}/${id}.mp3`;
  player.preservesPitch = true;
  player.webkitPreservesPitch = true; // 變慢變快時音調不變
  player.defaultPlaybackRate = speed;
  player.playbackRate = speed;
  return player.play();
}

function tts(say) {
  const synth = window.speechSynthesis;
  if (!synth || !say) return false;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(say);
  u.lang = 'ja-JP';
  u.rate = speed * 0.9;
  const v = voices.find((x) => /Kyoko|O-ren|Nanami|Haruka|Google/i.test(x.name)) || voices[0];
  if (v) u.voice = v;
  synth.speak(u);
  return true;
}

/**
 * @param {string} text 可以帶 {漢字|かな} 注音
 * @param {{word?: boolean}} o word：單字用讀音唸（避免單獨的漢字唸錯，例如 今日）
 */
export function speak(text, o = {}) {
  if (!text) return false;
  const say = o.word ? reading(text) : plain(text);
  const id = exId(say.trim());
  if (exAudio.has(id)) {
    player?.pause();
    playClip(id).catch(() => tts(say));
    return true;
  }
  return tts(say);
}
