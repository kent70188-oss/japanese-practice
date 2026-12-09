// 遺忘曲線排程：答對就往下一關，間隔 1、2、4、7、15、30 天，之後每 60 天；答錯回到第 1 關（隔天再考）
export const INTERVALS = [1, 2, 4, 7, 15, 30];
export const LAST = 60;

const pad = (n) => String(n).padStart(2, '0');
/** 今天（本地時間）YYYY-MM-DD */
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return today(new Date(y, m - 1, d + n));
}
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00') - Date.parse(a + 'T00:00')) / 86400000);

/**
 * 回答一題後的新狀態
 * @param {object|undefined} st 原本的狀態 {st: 第幾關, due, n: 考過幾次, w: 錯幾次, first}
 */
export function answer(st, ok, day = today()) {
  const s = { st: 0, n: 0, w: 0, first: day, ...(st || {}) };
  s.n += 1;
  s.last = day;
  if (ok) {
    const gap = s.st < INTERVALS.length ? INTERVALS[s.st] : LAST;
    s.st += 1;
    s.due = addDays(day, gap);
  } else {
    s.w += 1;
    s.st = 0;
    s.due = addDays(day, 1);
  }
  return s;
}

/** 到期要複習的（due ≤ 今天），最久沒考的先 */
export function dueKeys(states, day = today(), max = Infinity) {
  return Object.entries(states)
    .filter(([, s]) => s.due && s.due <= day)
    .sort((a, b) => a[1].due.localeCompare(b[1].due) || b[1].w - a[1].w)
    .slice(0, max)
    .map(([k]) => k);
}

/** 穩定的洗牌（同一天、同一批字每次結果一樣，關掉 App 再打開題目不會變） */
export function seededShuffle(arr, seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
