// 手機版「離線使用」（參考英文練習的 web_offline.js）：
// 打開 App 就在背景自動把所有資料存進手機（字典、例句、例句 AI 語音、教學、聽力逐字稿，
// 以及聽力每個節目最新幾集的音檔），沒有網路也能用。已經存過的不會重複下載，下次打開只補新的。
// 資料存在瀏覽器的 Cache Storage：jp-data（文字資料、例句語音）、jp-audio（Podcast 音檔），
// service worker（sw.js）沒網路時從這裡拿；音檔支援拖動進度條（分段讀取）。
(() => {
  const DATA = 'jp-data';
  const AUDIO = 'jp-audio';
  const SET_KEY = 'jp-offline';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const mb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
  const url = (f) => new URL('data/' + f, location.href).href;
  const hex = (i) => i.toString(16).padStart(2, '0');
  const range = (dir) => Array.from({ length: 256 }, (_, i) => `${dir}/${hex(i)}.json`);

  const settings = () => {
    try {
      return { auto: true, eps: 3, ...JSON.parse(localStorage.getItem(SET_KEY) || '{}') };
    } catch {
      return { auto: true, eps: 3 };
    }
  };
  const saveSettings = (s) => {
    try {
      localStorage.setItem(SET_KEY, JSON.stringify(s));
    } catch {}
  };

  const SAY_DIRS = ['exsay', 'say', 'gojuon'];
  // 每一包要下載的檔案（每次從網站上最新的清單算，新的集數、新的語音會自動補上）
  async function packs() {
    const idx = await fetch(url('podcast/index.json'), { cache: 'no-cache' }).then((r) => r.json());
    // 同一句有新錄的（gojuon、say）就不存舊檔（exsay）；跟 speak.js 一樣，後面的優先
    const at = new Map();
    for (const d of SAY_DIRS) for (const id of (await fetch(url(`${d}/index.json`), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []))) at.set(id, d);
    const exFiles = [...at].map(([id, d]) => `${d}/${id}.mp3`);
    const cov = await fetch(url('podcast/covers.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    const tr = Object.values(cov).map((c) => `podcast/covers/${c.f}`); // 節目封面跟逐字稿一起存
    const nCov = tr.length;
    const audio = [];
    const n = settings().eps;
    for (const s of idx.shows) {
      const ready = s.eps.filter((e) => e.tr === 1);
      for (const e of ready) tr.push(`podcast/${s.id}/${e.id}.json`);
      for (const e of ready.slice(0, n)) if (e.audio) audio.push({ show: s.id, title: s.title, url: e.audio });
    }
    return [
      { id: 'base', name: '教學、單字、常用字典和例句', desc: '常用字查得到、例句看得到', files: ['n5.json', 'lessons.json', 'dialogs.json', 'scenes.json', 'podcast/index.json', 'exsay/index.json', 'say/index.json', 'gojuon/index.json', ...range('dict'), ...range('ex')], size: 16e6 },
      { id: 'tr', name: '聽力逐字稿和翻譯', desc: `${tr.length - nCov} 集的日文逐字稿、中文翻譯、注音`, files: tr, size: 6e6 },
      { id: 'dictx', name: '完整字典', desc: '比較少見的字也查得到', files: range('dictx'), size: 67e6 },
      { id: 'exsay', name: '例句 AI 語音', desc: `${exFiles.length} 句單字、例句的 AI 發音，和五十音真人錄音`, files: exFiles, size: 230e6 },
      { id: 'audio', name: 'Podcast 音檔', desc: n ? `每個節目${n >= 99 ? '的全部集數' : `最新 ${n} 集`}（約 5～15 MB 一集）` : '不下載', files: audio, size: audio.length * 8e6, audio: true },
    ];
  }

  // 手機裡已經存了哪些：自己記在 localStorage（例句語音有兩萬多個檔，一次列出快取裡的全部檔名，瀏覽器會出錯）。
  // 每次打開隨機抽幾個確認真的還在（手機空間不夠時系統可能清掉），不在就整包重新檢查。
  const HAVE_KEY = 'jp-offline-have';
  let have = null;
  async function haveSet() {
    if (have) return have;
    let arr = [];
    try {
      arr = JSON.parse(localStorage.getItem(HAVE_KEY) || '[]');
    } catch {}
    const s = new Set(arr);
    const sample = arr.filter(() => Math.random() < 8 / Math.max(8, arr.length));
    for (const u of sample) {
      const hit = (await caches.match(u, { ignoreSearch: false }).catch(() => null));
      if (!hit) {
        s.clear();
        break;
      }
    }
    return (have = s);
  }
  // 最多每 3 秒存一次進度（下載到一半關掉 App，下次接著下載）
  let saveT = null;
  const remember = () => {
    if (saveT) return;
    saveT = setTimeout(() => {
      saveT = null;
      try {
        localStorage.setItem(HAVE_KEY, JSON.stringify([...have]));
      } catch {}
    }, 3000);
  };
  // 清單上沒有、但其實已經在手機裡的（以前查字典時順便存的）：下載前先看一下，不重複下載
  const inCache = async (c, u) => !!(await c.match(u).catch(() => null));
  // 有些節目的網站不允許別的網站下載音檔，只能連網聽（記起來，不要每次都試）
  const blockedHosts = () => {
    try {
      return JSON.parse(localStorage.getItem('jp-offline-blocked') || '{}');
    } catch {
      return {};
    }
  };
  const block = (host) => {
    const b = blockedHosts();
    b[host] = Date.now();
    try {
      localStorage.setItem('jp-offline-blocked', JSON.stringify(b));
    } catch {}
  };
  const isBlocked = (u) => {
    const t = blockedHosts()[new URL(u).host];
    return t && Date.now() - t < 7 * 864e5; // 一週後再試一次（網站可能改設定）
  };

  const job = { running: false, stop: false, pack: '', done: 0, total: 0, fail: 0, full: false, list: [] };

  async function saveAudio(u) {
    const res = await fetch(u, { mode: 'cors' }).catch(() => null);
    if (!res || !res.ok) throw Object.assign(new Error('blocked'), { blocked: true });
    const type = res.headers.get('Content-Type') || 'audio/mpeg';
    const blob = await res.blob();
    await (await caches.open(AUDIO)).put(u, new Response(blob, { headers: { 'Content-Type': type, 'Content-Length': String(blob.size) } }));
  }

  async function run(force) {
    if (job.running || !navigator.onLine) return;
    if (!force && !settings().auto) return;
    job.running = true;
    job.stop = false;
    job.full = false;
    navigator.storage?.persist?.().catch(() => {});
    try {
      const ps = await packs();
      job.list = ps;
      const got = await haveSet();
      // 字典和例句每週自動更新：版本變了就把手機裡的舊字典、舊例句重新下載
      const ver = await fetch(url('dict-version.json'), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const verKey = ver ? `${ver.jmdict}|${ver.tatoeba}|${ver.built}` : '';
      let oldVer = '';
      try {
        oldVer = localStorage.getItem('jp-offline-dictver') || '';
      } catch {}
      const stale = new Set();
      if (verKey && verKey !== oldVer) {
        for (const u of [...got]) if (/\/data\/(dict|dictx|ex)\/[0-9a-f]{2}\.json$|\/data\/n5\.json$/.test(u)) got.delete(u), stale.add(u);
        remember();
      }
      // 聽力清單、單字表常常更新：每次都重新存最新版
      for (const f of ['podcast/index.json', 'podcast/covers.json', 'lessons.json', 'dialogs.json', 'scenes.json', 'dict-version.json', 'videos-yt.json', 'updates/content.json', 'updates/podcast.json', 'updates/videos.json', 'updates/exsay.json', 'updates/dict.json']) {
        const r = await fetch(url(f), { cache: 'no-cache' }).catch(() => null);
        if (r?.ok) await (await caches.open(DATA)).put(url(f), r), got.add(url(f)), remember();
      }
      for (const p of ps) {
        if (job.stop) break;
        const todo = p.audio ? p.files.filter((a) => !got.has(new Request(a.url).url) && !isBlocked(a.url)) : p.files.filter((f) => !got.has(url(f)));
        if (!todo.length) continue;
        Object.assign(job, { pack: p.name, done: 0, total: todo.length, fail: 0 });
        render();
        let i = 0;
        const c = await caches.open(DATA);
        const worker = async () => {
          while (i < todo.length && !job.stop) {
            const f = todo[i++];
            try {
              if (p.audio) {
                await saveAudio(f.url);
                got.add(new Request(f.url).url);
              } else if (!stale.has(url(f)) && (await inCache(c, url(f)))) {
                got.add(url(f));
              } else {
                const r = await fetch(url(f), { cache: 'no-cache' });
                if (!r.ok) throw new Error(r.status);
                await c.put(url(f), r);
                got.add(url(f));
                stale.delete(url(f));
              }
              remember();
            } catch (e) {
              job.fail++;
              if (e?.blocked) block(new URL(f.url).host);
              if (e?.name === 'QuotaExceededError') (job.stop = true), (job.full = true);
            }
            job.done++;
            if (job.done % 10 === 0 || job.done === job.total) progress();
          }
        };
        await Promise.all(p.audio ? [worker(), worker()] : [worker(), worker(), worker(), worker(), worker(), worker()]);
      }
      // 已經換成新錄音的舊語音刪掉，省手機空間
      const dc = await caches.open(DATA);
      for (const u of [...got]) {
        const m = /\/data\/(exsay|say|kana)\/([0-9a-f]+\.mp3)$/.exec(u);
        if (m && (m[1] === 'kana' || SAY_DIRS.slice(SAY_DIRS.indexOf(m[1]) + 1).some((d) => got.has(url(`${d}/${m[2]}`))))) await dc.delete(u), got.delete(u);
      }
      // 音檔只留每個節目最新幾集，舊的刪掉，不要越存越多
      const keep = new Set((ps.find((p) => p.audio)?.files || []).map((a) => new Request(a.url).url));
      const ac = await caches.open(AUDIO);
      for (const r of await ac.keys()) if (!keep.has(r.url)) await ac.delete(r), got.delete(r.url);
      remember();
      if (verKey && !stale.size && !job.stop) {
        try {
          localStorage.setItem('jp-offline-dictver', verKey);
        } catch {}
      }
    } catch {
      // 沒網路或網站暫時讀不到：下次打開再試
    }
    job.running = false;
    job.pack = '';
    render();
    if (job.full) alert('手機空間不夠，沒辦法再存了。可以到「設定 → 離線使用」把 Podcast 音檔改少一點。');
  }

  function progress() {
    const el = $('#off-prog');
    if (el) el.textContent = `正在下載「${job.pack}」${job.done}／${job.total}${job.fail ? `（${job.fail} 個沒成功）` : ''}`;
    const bar = $('#off-bar i');
    if (bar) bar.style.width = `${(job.done / Math.max(1, job.total)) * 100}%`;
  }

  async function render() {
    const box = $('#off-box');
    if (!box) return;
    const st = settings();
    let ps = job.list;
    if (!ps.length) {
      try {
        ps = job.list = await packs();
      } catch {
        ps = [];
      }
    }
    const got = await haveSet();
    const open = box.querySelector('.off-more')?.open;
    const est = (await navigator.storage?.estimate?.().catch(() => null)) || null;
    const blocked = Object.keys(blockedHosts()).filter((h) => isBlocked('https://' + h + '/'));
    const noAudio = new Set();
    for (const a of ps.find((p) => p.audio)?.files || []) if (blocked.includes(new URL(a.url).host)) noAudio.add(a.title);
    box.innerHTML = `<p class="muted small">沒網路也能查字典、上課、背單字、聽例句。全部約 ${mb(ps.reduce((s, p) => s + (p.audio ? p.files.filter((a) => !blocked.includes(new URL(a.url).host)).length * 8e6 : p.size), 0))}，第一次建議連 Wi-Fi。</p>
      <label class="row-f"><input type="checkbox" id="off-auto" ${st.auto ? 'checked' : ''}> 打開 App 時自動下載</label>
      <label class="row-f">Podcast 音檔：每個節目存最新 <select id="off-eps">${[[0, '不存'], [1, '1 集'], [3, '3 集'], [5, '5 集'], [99, '全部']].map(([v, t]) => `<option value="${v}" ${v === st.eps ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${job.running ? `<p class="small" id="off-prog"></p><span class="off-bar" id="off-bar"><i></i></span><div class="q-actions wrap"><button class="btn" id="off-stop">停止</button></div>` : `<div class="q-actions wrap"><button class="btn accent big wide" id="off-now">全部下載</button></div>`}
      <details class="off-more" ${open ? 'open' : ''}><summary>每一包的狀態</summary><ul class="off-list">${ps.map((p) => {
        // Podcast 音檔：節目網站不允許下載的集數不算在裡面（那些本來就存不了）
        const can = p.audio ? p.files.filter((a) => !blocked.includes(new URL(a.url).host)) : p.files;
        const n = p.audio ? can.filter((a) => got.has(new Request(a.url).url)).length : p.files.filter((f) => got.has(url(f))).length;
        const all = n === can.length;
        const skip = p.files.length - can.length;
        return `<li><b>${esc(p.name)}</b><small>${esc(p.desc)}${skip ? `；另外 ${skip} 集節目網站不允許下載，只能連網聽` : ''}</small><span class="${all ? 'off-ok' : 'muted'}">${all ? (can.length ? `✓ ${p.audio ? `可以存的 ${n} 集都存了` : '已存在手機'}` : '—') : `已存 ${n}／${can.length}`}</span></li>`;
      }).join('')}</ul>
      ${noAudio.size ? `<p class="muted small">這些節目的網站不允許其他網站下載音檔（不是 App 壞掉，也不是下載卡住），只能連網聽；逐字稿和翻譯還是可以離線看：${[...noAudio].map(esc).join('、')}</p>` : ''}</details>
      ${est ? `<p class="muted small">這個 App 目前用了手機 ${mb(est.usage || 0)} 的空間。</p>` : ''}`;
    if (job.running) progress();
  }

  document.addEventListener('change', (e) => {
    if (e.target.id === 'off-auto') {
      saveSettings({ ...settings(), auto: e.target.checked });
      if (e.target.checked) run(true);
    }
    if (e.target.id === 'off-eps') {
      saveSettings({ ...settings(), eps: Number(e.target.value) });
      job.list = [];
      if (!job.running) run(true).then(render);
      else render();
    }
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#off-now')) {
      job.list = [];
      run(true);
      render();
    }
    if (e.target.closest('#off-stop')) job.stop = true;
  });

  // 給「設定」頁和聽力頁用
  window.JP_OFFLINE = {
    render,
    async hasAudio(u) {
      return (await haveSet()).has(new Request(u).url);
    },
    get running() {
      return job.running;
    },
  };

  // 打開 App 幾秒後開始（先讓畫面跑起來）；從背景切回來、重新連上網路時也再檢查一次
  setTimeout(() => run(false), 4000);
  addEventListener('online', () => run(false));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') setTimeout(() => run(false), 2000);
  });
})();
