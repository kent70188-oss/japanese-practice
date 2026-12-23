// 讀寫自己的紀錄（電腦版存在資料夾，手機版存在 localStorage），以及讀 App 內建的資料（data/）
import { ready } from './bridge.js';

export let api = null;
const cache = new Map();
const dataCache = new Map();

export async function init() {
  api = await ready;
  return api;
}

/** 讀一筆紀錄；沒有就回傳預設值 */
export async function get(name, fallback = null) {
  if (!cache.has(name)) cache.set(name, await api.kvGet(name));
  const v = cache.get(name);
  return v == null ? fallback : v;
}

/** 存一筆紀錄（馬上存，關掉 App 也不會不見） */
export async function set(name, value) {
  cache.set(name, value);
  await api.kvSet(name, value);
  return value;
}

/** 還原備份之後要清掉記憶體裡的舊資料 */
export const forget = () => cache.clear();

/** App 內建的資料（字典、單字表、教學）；讀過的會記著。讀不到（例如沒網路）回傳 fallback，而且不記著，下次再讀一次 */
export async function data(path, fallback = null) {
  if (!dataCache.has(path)) dataCache.set(path, Promise.resolve(api.getData(path)).catch(() => null));
  const v = await dataCache.get(path);
  if (v == null) dataCache.delete(path);
  return v ?? fallback;
}

const DEFAULT_SETTINGS = { theme: 'system', newPerDay: 15, maxReview: 60, furigana: 'all', speed: 1, listenRate: 1, thinkFirst: true };
export async function settings() {
  const s = await get('settings', {});
  // 舊版的「發音速度」只有慢 0.7／稍慢 0.9／正常 1，選過「慢」的換成 0.75 倍
  return { ...DEFAULT_SETTINGS, ...(s.rate === 0.7 ? { speed: 0.75 } : {}), ...s };
}
