"""場景單字：content/scenes/<代號>.txt → data/scenes.json
檔案第一行：# 名稱|圖示|說明；之後每行一個字：表記|讀音（平假名）|中文|自己寫的例句|例句中文
檢查：每個場景 25～35 個字、每個字都有讀音和例句、例句裡有出現這個字、中文沒有簡體字、跟其他場景不重複代號。
用法：python tools/build_scenes.py <輸出 data 資料夾>
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from furigana import annotate  # noqa: E402
from zhcheck import simplified_chars  # noqa: E402

ORDER = ["konbini", "izakaya", "drugstore"]  # 先列的場景；新的場景接在後面


def parse(path):
    lines = [l.strip() for l in path.read_text("utf-8").splitlines() if l.strip()]
    errs = []
    head = lines[0].lstrip("#").strip().split("|")
    if len(head) != 3:
        return None, [f"{path.name}：第一行要是 # 名稱|圖示|說明"]
    sc = {"id": path.stem, "title": head[0], "icon": head[1], "desc": head[2], "words": []}
    seen = set()
    for n, l in enumerate(lines[1:], 2):
        p = [x.strip() for x in l.split("|")]
        if len(p) != 5 or not all(p):
            errs.append(f"{path.name} 第 {n} 行：要有 表記|讀音|中文|例句|例句中文 五欄，而且都不能空")
            continue
        w, r, zh, ex, exz = p
        if w in seen:
            errs.append(f"{path.name}：「{w}」重複")
        seen.add(w)
        if not re.fullmatch(r"[぀-ゟー]+", r):
            errs.append(f"{path.name}：「{w}」的讀音要用平假名（{r}）")
        stem = w[:-1] if len(w) > 1 and re.search(r"[うくぐすつぬぶむるい]$", w) else w
        if w not in ex and stem not in ex:
            errs.append(f"{path.name}：「{w}」的例句裡沒有出現這個字")
        bad = simplified_chars(re.sub(r"[぀-ヿ一-鿿々ー]*[぀-ヿ][぀-ヿ一-鿿々ー]*", "", zh + exz))
        if bad:
            errs.append(f"{path.name}：「{w}」的中文有簡體字 {''.join(bad)}")
        sc["words"].append({"w": w, "r": r, "zh": zh, "ex": ex, "exz": exz})
    if not 25 <= len(sc["words"]) <= 35:
        errs.append(f"{path.name}：一個場景要 25～35 個字（現在 {len(sc['words'])} 個）")
    return sc, errs


def build(out):
    scenes, errs = [], []
    for f in sorted((ROOT / "content" / "scenes").glob("*.txt"), key=lambda f: (ORDER.index(f.stem) if f.stem in ORDER else 99, f.stem)):
        sc, e = parse(f)
        errs += e
        if sc:
            scenes.append(sc)
    if errs:
        raise SystemExit("場景單字有問題：\n" + "\n".join(errs))
    for sc in scenes:
        for w in sc["words"]:
            w["ex"] = annotate(w["ex"])
    (out / "scenes.json").write_text(json.dumps({"scenes": scenes}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print("場景單字", len(scenes), "個場景，", sum(len(s["words"]) for s in scenes), "個字")


if __name__ == "__main__":
    build(Path(sys.argv[1]).resolve())
