// 同一類的頁面共用一個選單項目，在標題列切換（做法跟英文練習一樣）：背單字、單字本、錯題、字典都在「單字」裡
import * as store from './store.js';
const TABS = [['words', '背單字'], ['book', '單字本'], ['wrong', '錯題'], ['dict', '字典']];

/** 標題列；cur 是現在這一頁。單字本、錯題後面有數字 */
export async function titleTabs(cur) {
  const n = {
    book: Object.keys(await store.get('book', {})).length,
    wrong: Object.values(await store.get('wrong', {})).filter((x) => !x.hidden).length,
  };
  return `<div class="ttl-tabs" data-ttl>${TABS.map(([t, name]) => (t === cur ? `<h1>${name}</h1>` : `<a href="#${t}">${name}${n[t] ? `<span class="count">${n[t]}</span>` : ''}</a>`)).join('')}</div>`;
}
