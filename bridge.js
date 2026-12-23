// 手機網頁版：沒有 Python 後端。字典、單字表、教學是事先建好放在 data/ 的靜態檔案；
// 自己的紀錄（單字進度、錯題、教學、設定）存在這支手機的瀏覽器裡（localStorage，名稱開頭 jp-）。
window.JP_WEB = true;
const VERSION = 'v0.1.0（手機版 12/23 20:18 更新）';
const P = 'jp-';
// 只存在這支手機、不放進備份檔的：雲端備份設定（含權杖）、離線下載的紀錄（哪些檔案已經在「這支」手機裡；很大，換手機也用不到）
const DEVICE_ONLY = new Set(['jp-cloud', 'jp-offline-have', 'jp-offline-dictver', 'jp-offline-blocked']);

function kvGet(name) {
  try {
    const v = localStorage.getItem(P + name);
    return v == null ? null : JSON.parse(v);
  } catch {
    return null;
  }
}
function kvSet(name, value) {
  try {
    localStorage.setItem(P + name, JSON.stringify(value));
  } catch {
    window.dispatchEvent(new CustomEvent('jp-save-fail', { detail: name }));
  }
  return true;
}
async function getData(path) {
  try {
    const r = await fetch('data/' + path);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}
function backupData() {
  const ls = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(P) && !DEVICE_ONLY.has(k)) ls[k] = localStorage.getItem(k);
  }
  return { app: 'japanese-practice', version: VERSION, ls };
}
function importBackupData(d) {
  if (d?.app !== 'japanese-practice' || !d.ls) throw new Error('這不是日文練習的備份檔');
  for (const k of Object.keys(localStorage)) if (k.startsWith(P) && !DEVICE_ONLY.has(k)) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(d.ls)) if (k.startsWith(P) && !DEVICE_ONLY.has(k)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  return true;
}
async function saveFile(name, text) {
  const file = new File([text], name, { type: 'application/json' });
  // iPhone：用分享選單存到「檔案」
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch {}
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

const api = {
  web: true,
  info: async () => ({ name: '日文練習', version: VERSION }),
  getData,
  kvGet: async (n) => kvGet(n),
  kvSet: async (n, v) => kvSet(n, v),
  backupData: async () => backupData(),
  importBackupData: async (d) => importBackupData(d),
  saveFile,
  openExternal: (url) => window.open(url, '_blank', 'noopener'),
};
export const ready = Promise.resolve((window.api = window.api || api));

// 版面固定：擋掉兩指放大縮小（gesture* 是 iPhone 的，touchmove 是其他手機）
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.cancelable && e.preventDefault(), { passive: false });
