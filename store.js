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
  window.dispatchEvent(new CustomEvent('jp-saved', { detail: name }));
  return value;
}

/** 還原備份之後要清掉記憶體裡的舊資料 */
export const forget = () => cache.clear();

/** App 內建的資料（字典、單字表、教學）；找不到回傳 fallback */
export function data(path, fallback = null) {
  if (!dataCache.has(path)) {
    dataCache.set(path, Promise.resolve(api.getData(path)).then((v) => v ?? fallback).catch(() => {
      dataCache.delete(path);
      return fallback;
    }));
  }
  return dataCache.get(path);
}

export const DEFAULT_SETTINGS = { theme: 'system', newPerDay: 15, maxReview: 60, furigana: 'all', rate: 0.9, thinkFirst: true };
export const settings = async () => ({ ...DEFAULT_SETTINGS, ...(await get('settings', {})) });
