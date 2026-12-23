"""聽力頁每個節目的封面小圖：讀 RSS 裡節目自己的封面（原圖常常 3000×3000，手機載很久），縮成 240 寬。
輸出 data/podcast/covers/<節目>.jpg 和 data/podcast/covers.json（節目 → 圖檔名、原圖網址、檢查日期）。
已經有的 30 天才重新檢查一次。只用內建套件和 ffmpeg。用法：python podcast_covers.py data
"""
import ast
import json
import re
import subprocess
import sys
import tempfile
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ITUNES = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"
UA = {"User-Agent": "Mozilla/5.0 (compatible; podcast-reader)"}
SCALE = "scale=240:240:force_original_aspect_ratio=increase,crop=240:240"


def feeds():
    """節目清單跟 podcast_build.py 的 FEEDS 共用（只讀清單，不用載入翻譯、注音套件）"""
    tree = ast.parse(Path(__file__).with_name("podcast_build.py").read_text("utf-8"))
    for n in tree.body:
        if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "FEEDS":
            return ast.literal_eval(n.value)
    raise SystemExit("podcast_build.py 裡找不到 FEEDS")


def image_of(xml):
    ch = ET.fromstring(xml).find("channel")
    it = ch.find(ITUNES + "image")
    u = (it.get("href") if it is not None else "") or ch.findtext("image/url") or ""
    return re.sub(r"^http://", "https://", u.strip())


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
        return r.read()


def one(f, old, out):
    jpg = out / f"{f['id']}.jpg"
    if jpg.exists() and old and (date.today() - date.fromisoformat(old["d"])).days < 30:
        return old
    try:
        src = image_of(get(f["rss"]))
        if not src:
            raise ValueError("RSS 沒有封面")
        if not (jpg.exists() and old and old["src"] == src):
            with tempfile.TemporaryDirectory() as t:
                raw, small = Path(t) / "raw", Path(t) / "small.jpg"
                raw.write_bytes(get(src))
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(raw), "-vf", SCALE, "-frames:v", "1", "-q:v", "5", str(small)], timeout=60, check=True)
                jpg.write_bytes(small.read_bytes())
        return {"f": jpg.name, "src": src, "d": date.today().isoformat()}
    except Exception as e:  # noqa: BLE001
        print(f"✗ {f['id']}：封面抓不到（{type(e).__name__} {str(e)[:80]}）")
        return old if jpg.exists() else None


def main():
    pdir = Path(sys.argv[1]) / "podcast"
    out = pdir / "covers"
    out.mkdir(parents=True, exist_ok=True)
    cf = pdir / "covers.json"
    old = json.loads(cf.read_text("utf-8")) if cf.exists() else {}
    fs = feeds()
    with ThreadPoolExecutor(8) as ex:
        res = list(ex.map(lambda f: one(f, old.get(f["id"]), out), fs))
    new = {f["id"]: r for f, r in zip(fs, res) if r}
    cf.write_text(json.dumps(new, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"節目封面：{len(new)}／{len(fs)} 個節目有封面")


if __name__ == "__main__":
    main()
