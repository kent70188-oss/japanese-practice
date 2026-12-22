// 載入 Playwright：desktop/ 裡 npm install playwright 過就用那份，否則用系統裝的
let m;
try {
  m = await import('playwright');
} catch {
  const { createRequire } = await import('node:module');
  m = createRequire('/')('playwright');
}
export const chromium = m.chromium;
export const devices = m.devices;
