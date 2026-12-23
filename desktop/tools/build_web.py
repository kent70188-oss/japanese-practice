"""做手機網頁版：renderer 複製一份，換成網頁版的資料連接（bridge_web.js），加上 PWA（加到主畫面、離線使用）。
用法：python tools/build_web.py <輸出資料夾>（直接建到倉庫根目錄：python tools/build_web.py ..）
資料（data/）另外由 build_dict.py、build_lessons.py 產生，放在倉庫根目錄。
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# 手機版版本號（0.<n>）：App 內容跟上次推送的不一樣就自動加一；還沒推送前重建幾次都只加一次。電腦版的在 core/version.py
VER = ROOT / "web_version.json"


def web_version():
    src = [p for d in ("renderer", "icons") for p in (ROOT / d).rglob("*") if p.is_file()] + [ROOT / "tools" / n for n in ("bridge_web.js", "web.css", "web_offline.js", "web_sw.js", "build_web.py")]
    h = hashlib.sha1(b"".join(p.relative_to(ROOT).as_posix().encode() + p.read_bytes() for p in sorted(src))).hexdigest()[:10]
    r = subprocess.run(["git", "show", "HEAD:./web_version.json"], cwd=ROOT, capture_output=True, text=True)
    old = json.loads(r.stdout if r.returncode == 0 else VER.read_text("utf-8"))
    n = old["n"] + (old["hash"] != h)
    VER.write_text(json.dumps({"n": n, "hash": h}) + "\n", "utf-8")
    return f"0.{n}"


VERSION = web_version()
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
for item in (ROOT / "renderer").iterdir():
    dst = out / item.name
    if item.is_dir():
        shutil.rmtree(dst, ignore_errors=True)
        shutil.copytree(item, dst)
    else:
        shutil.copyfile(item, dst)

stamp = time.strftime("%m/%d %H:%M", time.gmtime(time.time() + 8 * 3600))  # 台灣時間
(out / "bridge.js").write_text((ROOT / "tools" / "bridge_web.js").read_text("utf-8").replace("__VERSION__", f"v{VERSION}（手機版 {stamp} 更新）"), "utf-8")
shutil.copyfile(ROOT / "tools" / "web.css", out / "web.css")
shutil.copyfile(ROOT / "tools" / "web_offline.js", out / "web_offline.js")

h = (out / "index.html").read_text("utf-8")
h = h.replace('<html lang="zh-Hant"', '<html lang="zh-Hant" class="web"', 1)
h = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*/>', '''<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com; frame-src https://www.youtube-nocookie.com; worker-src 'self'; connect-src 'self' https:; media-src 'self' data: blob: https:" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content="日文練習" />
  <meta name="theme-color" content="#c8423b" />
  <link rel="manifest" href="manifest.json" />
  <link rel="apple-touch-icon" href="icon-180.png" />''', h, count=1, flags=re.S)
h = h.replace('<link rel="stylesheet" href="styles.css" />', '<link rel="stylesheet" href="styles.css" />\n  <link rel="stylesheet" href="web.css" />', 1)
h = h.replace('<script type="module" src="app.js"></script>', '<script type="module" src="app.js"></script>\n  <script src="sw-reg.js"></script>\n  <script src="web_offline.js"></script>')
(out / "index.html").write_text(h, "utf-8")

(out / "manifest.json").write_text(json.dumps({
    "name": "日文練習", "short_name": "日文練習", "lang": "zh-Hant", "start_url": "./", "display": "standalone",
    "background_color": "#faf8f5", "theme_color": "#c8423b",
    "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"}],
}, ensure_ascii=False), "utf-8")
for s in (180, 192, 512):
    shutil.copyfile(ROOT / "icons" / f"icon-{s}.png", out / f"icon-{s}.png")
(out / "sw-reg.js").write_text("if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});\n", "utf-8")
(out / ".nojekyll").write_text("")

# 倉庫根目錄裡不是網站的東西
SKIP = {"data", "desktop", ".git", ".github", "node_modules"}
# 離線：App 本身的檔案安裝時就存進手機；內容變了就換新的快取名稱
files = sorted(str(p.relative_to(out)).replace("\\", "/") for p in out.rglob("*") if p.is_file() and p.parts[len(out.parts)] not in SKIP and p.name not in ("sw.js", ".nojekyll", "README.md", "MAINTAINING.md", ".gitignore"))
files = ["./"] + files
digest = hashlib.sha1(b"".join((out / f).read_bytes() for f in files[1:])).hexdigest()[:10]
sw = (ROOT / "tools" / "web_sw.js").read_text("utf-8").replace("__BUILD__", digest).replace("/*APP_FILES*/[]", json.dumps(files, ensure_ascii=False))
(out / "sw.js").write_text(sw, "utf-8")
print(f"v{VERSION}", "App 檔案", len(files), "個；ok", out)
