// 單字本：自己按「加入單字本」的字，會排進每日單字測驗（一天最多 10 個新字，不佔 N5 的每日新字）
import * as store from './store.js';
import { today } from './srs.js';

export const BOOK_NEW_PER_DAY = 10;
export const keyOfEntry = (w, r) => `${w}|${r}`;

// JMdict 詞性 → 單字表用的詞類代號
export function posCode(pos = []) {
  for (const p of pos) {
    if (p === 'v1' || p === 'v1-s') return 'v1';
    if (p.startsWith('v5')) return 'v5';
    if (p === 'vk') return 'vk';
    if (p === 'vs-i' || p === 'vs-s') return 'vsi';
    if (p === 'adj-i' || p === 'adj-ix') return 'adj-i';
    if (p === 'adj-na') return 'adj-na';
    if (p.startsWith('adv')) return 'adv';
  }
  return pos.includes('vs') ? 'vs' : 'n';
}

export const getBook = () => store.get('book', {});

/** 從字典詞條做成單字本的一筆 */
export function itemFromEntry(e, w) {
  const en = (e.s[0]?.[1] || '').split('; ').slice(0, 2).join('; ');
  return { w, r: e.r[0], zh: e.z || '', en, id: e.id, pos: posCode(e.s[0]?.[0]), added: today() };
}

export async function inBook(w, r) {
  return !!(await getBook())[keyOfEntry(w, r)];
}

/** 加入或移除；回傳加入後的狀態 */
export async function toggleBook(item) {
  const book = await getBook();
  const k = keyOfEntry(item.w, item.r);
  if (book[k]) delete book[k];
  else book[k] = item;
  await store.set('book', book);
  return !!book[k];
}

/** 測驗、列表顯示用的意思：有中文用中文，沒有就用英文解釋 */
export const meaning = (it) => it.zh || (it.en ? `（英）${it.en}` : '');
