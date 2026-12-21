"""首頁「最近更新」的紀錄：每個來源一個檔（data/updates/<來源>.json），各自寫、不會互相衝突。
App 首頁把幾個檔合起來，照時間排，顯示最近做了什麼更新。

用法：
  python updates_log.py data add <來源> "<內容>"            記一筆（來源：content、podcast、videos、exsay、dict）
  python updates_log.py data ran <來源>                      只記「有跑過」的時間（沒有新東西也記）
  python updates_log.py data podcast-diff <更新前的 index.json>  比對聽力清單，記新增的集數
  python updates_log.py data videos-diff <更新前的 videos-yt.json> 比對影片清單，記新增的影片
"""
import json
import sys
import time
from pathlib import Path

KEEP = 30


def now():
    return time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime())


def load(data, src):
    f = Path(data) / "updates" / f"{src}.json"
    try:
        return f, json.loads(f.read_text("utf-8"))
    except Exception:  # noqa: BLE001
        return f, {"src": src, "ran": "", "items": []}


def save(f, d):
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), "utf-8")


def ran(data, src):
    f, d = load(data, src)
    d["ran"] = now()
    save(f, d)


def add(data, src, text):
    f, d = load(data, src)
    d["ran"] = now()
    d["items"] = ([{"t": now(), "text": text}] + d.get("items", []))[:KEEP]
    save(f, d)


def names(xs, n=4):
    xs = list(dict.fromkeys(xs))
    return "、".join(xs[:n]) + (f" 等 {len(xs)} 個" if len(xs) > n else "")


def podcast_diff(data, before):
    try:
        old = json.loads(Path(before).read_text("utf-8"))
    except Exception:  # noqa: BLE001
        old = {"shows": []}
    new = json.loads((Path(data) / "podcast" / "index.json").read_text("utf-8"))
    seen = {(s["id"], e["id"]) for s in old.get("shows", []) for e in s.get("eps", [])}
    done = {(s["id"], e["id"]) for s in old.get("shows", []) for e in s.get("eps", []) if e.get("tr") == 1}
    added = [(s, e) for s in new["shows"] for e in s["eps"] if (s["id"], e["id"]) not in seen]
    trans = [(s, e) for s in new["shows"] for e in s["eps"] if e.get("tr") == 1 and (s["id"], e["id"]) not in done and (s["id"], e["id"]) in seen]
    parts = []
    if added:
        parts.append(f"新增 {len(added)} 集（{names((s.get('zh') or s['title']) for s, _ in added)}）")
    if trans:
        parts.append(f"{len(trans)} 集做好逐字稿和中文翻譯")
    if parts:
        add(data, "podcast", "聽力：" + "；".join(parts))
    else:
        ran(data, "podcast")


def videos_diff(data, before):
    try:
        old = json.loads(Path(before).read_text("utf-8"))
    except Exception:  # noqa: BLE001
        old = {"channels": []}
    new = json.loads((Path(data) / "videos-yt.json").read_text("utf-8"))
    seen = {v["id"] for c in old.get("channels", []) for v in c.get("videos", [])}
    added = [(c, v) for c in new.get("channels", []) for v in c.get("videos", []) if v["id"] not in seen]
    if added and seen:
        add(data, "videos", f"影片：新增 {len(added)} 支（{names(c['name'] for c, _ in added)}）")
    else:
        ran(data, "videos")


if __name__ == "__main__":
    data, cmd, *rest = sys.argv[1:]
    {"add": lambda: add(data, rest[0], rest[1]), "ran": lambda: ran(data, rest[0]),
     "podcast-diff": lambda: podcast_diff(data, rest[0]), "videos-diff": lambda: videos_diff(data, rest[0])}[cmd]()
