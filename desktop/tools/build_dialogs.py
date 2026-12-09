"""情境對話練習：content/dialogs.txt → data/dialogs.json（格式見 dialogs.txt 開頭）
檢查：每個回答都有 1 個正確、2 個錯的選項和解說；每個情境 5～7 個回答；代號不重複；中文沒有簡體字。
用法：python tools/build_dialogs.py <輸出 data 資料夾>
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from furigana import annotate  # noqa: E402
from zhcheck import simplified_chars  # noqa: E402


def parse(text):
    dialogs, errs = [], []
    cur = None
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("=== "):
            parts = line[4:].split("|")
            if len(parts) != 4:
                errs.append(f"第 {n} 行：標題格式要是 代號|標題|圖示|對方是誰")
                continue
            cur = {"id": parts[0].strip(), "title": parts[1].strip(), "icon": parts[2].strip(), "who": parts[3].strip(), "intro": "", "steps": []}
            dialogs.append(cur)
        elif cur is None:
            errs.append(f"第 {n} 行：對話要放在 === 標題底下")
        elif line.startswith("O:"):
            ja, _, zh = line[2:].partition("||")
            cur["steps"].append({"t": "o", "ja": ja.strip(), "zh": zh.strip()})
        elif line.startswith("R:"):
            p = [x.strip() for x in line[2:].split("||")]
            if len(p) != 5 or not p[0].startswith("*"):
                errs.append(f"第 {n} 行（{cur['id']}）：回答要是 *正確 || 中文 || 錯1 || 錯2 || 解說")
                continue
            cur["steps"].append({"t": "r", "ja": p[0][1:].strip(), "zh": p[1], "wrong": p[2:4], "why": p[4]})
        elif not cur["steps"] and not cur["intro"]:
            cur["intro"] = line
        else:
            errs.append(f"第 {n} 行：看不懂這一行")
    ids = [d["id"] for d in dialogs]
    if len(ids) != len(set(ids)):
        errs.append("情境代號重複")
    for d in dialogs:
        nr = sum(s["t"] == "r" for s in d["steps"])
        if not 5 <= nr <= 7:
            errs.append(f"{d['id']}：回答要 5～7 個（現在 {nr} 個）")
        if not d["steps"] or d["steps"][0]["t"] != "o":
            errs.append(f"{d['id']}：第一句要是對方說的話（O:）")
        zh = d["title"] + d["intro"] + "".join(s["zh"] + s.get("why", "") for s in d["steps"])
        zh = re.sub(r"[぀-ヿ一-鿿々ー]*[぀-ヿ][぀-ヿ一-鿿々ー]*", "", zh)
        bad = simplified_chars(zh)
        if bad:
            errs.append(f"{d['id']}：中文有簡體字 {''.join(bad)}")
    return dialogs, errs


def build(out):
    dialogs, errs = parse((ROOT / "content" / "dialogs.txt").read_text("utf-8"))
    if errs:
        raise SystemExit("情境對話有問題：\n" + "\n".join(errs))
    for d in dialogs:
        for s in d["steps"]:
            s["ja"] = annotate(s["ja"])
            if "wrong" in s:
                s["wrong"] = [annotate(w) for w in s["wrong"]]
    (out / "dialogs.json").write_text(json.dumps({"dialogs": dialogs}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print("情境對話", len(dialogs), "個")


if __name__ == "__main__":
    build(Path(sys.argv[1]).resolve())
