"""教學課程：content/lessons/*.json → data/lessons.json

- 例句自動加上假名注音（{漢字|かな}），已經手動寫好注音的保留
- 檢查：每課 3 題小測驗、答案編號正確、課名和編號不重複、中文沒有簡體字
用法：python tools/build_lessons.py <輸出 data 資料夾>
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from furigana import annotate  # noqa: E402
from zhcheck import simplified_chars  # noqa: E402

# 課程分類（順序就是 App 裡顯示的順序）
CATEGORIES = ["五十音與發音", "基礎文法", "日常會話句型", "打工與生活", "動漫日劇常聽到的說法", "易混淆的字", "學習方法"]
RUBY = re.compile(r"\{([^{}|]*)\|([^{}]*)\}")


def body_html(s):
    return RUBY.sub(lambda m: f"<ruby>{m.group(1)}<rt>{m.group(2)}</rt></ruby>", s)


def load():
    lessons = []
    for f in sorted((ROOT / "content" / "lessons").glob("*.json")):
        lessons += json.loads(f.read_text("utf-8"))
    return lessons


def check(lessons):
    errs = []
    ids, titles = set(), set()
    for l in lessons:
        tag = l.get("id", "?")
        for k in ("id", "cat", "title", "body", "ex", "quiz"):
            if not l.get(k):
                errs.append(f"{tag}：缺少 {k}")
        if l["id"] in ids:
            errs.append(f"{tag}：編號重複")
        if l["title"] in titles:
            errs.append(f"{tag}：課名重複「{l['title']}」")
        ids.add(l["id"])
        titles.add(l["title"])
        if l["cat"] not in CATEGORIES:
            errs.append(f"{tag}：沒有這個分類「{l['cat']}」")
        if len(l.get("quiz", [])) != 3:
            errs.append(f"{tag}：小測驗要 3 題")
        for q in l.get("quiz", []):
            if not (0 <= q["a"] < len(q["o"])):
                errs.append(f"{tag}：答案編號錯誤「{q['q']}」")
        # 日文部分（lang="ja"）不檢查：日文漢字本來就有些長得像簡體字
        body = re.sub(r'<(\w+)[^>]*lang="ja"[^>]*>.*?</\1>', "", l["body"], flags=re.S)
        zh = " ".join([l["title"], l.get("summary", ""), body] + [x[1] for x in l["ex"]] + [q["q"] + " ".join(q["o"]) + q["why"] for q in l["quiz"]])
        zh = re.sub(r"<[^>]+>|\{[^{}]*\}", "", zh)
        # 夾在中文裡的日文（有假名的那一串，例如 学生じゃありません）也不檢查
        zh = re.sub(r"[\u3040-\u30ff\u4e00-\u9fff々ー]*[\u3040-\u30ff][\u3040-\u30ff\u4e00-\u9fff々ー]*", "", zh)
        bad = simplified_chars(zh)
        if bad:
            errs.append(f"{tag}：中文有簡體字 {''.join(sorted(bad))}")
    return errs


def build(out):
    lessons = load()
    errs = check(lessons)
    if errs:
        raise SystemExit("教學內容有問題：\n" + "\n".join(errs))
    for l in lessons:
        l["ex"] = [[annotate(jp), zh] for jp, zh in l["ex"]]
        l["body"] = body_html(l["body"])
    order = {c: i for i, c in enumerate(CATEGORIES)}
    lessons.sort(key=lambda l: order[l["cat"]])  # 同一分類保持檔案裡的順序
    out.mkdir(parents=True, exist_ok=True)
    (out / "lessons.json").write_text(json.dumps({"cats": CATEGORIES, "lessons": lessons}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print("教學", len(lessons), "課")


if __name__ == "__main__":
    build(Path(sys.argv[1]).resolve())
