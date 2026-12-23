"""聽力逐字稿的「固定翻法」：主持人和節目名稱不給機器亂翻（例如 Shun 變成「舜」「Schundt」）。

names.json：節目代號 → [[日文裡的寫法（正規表示式，包含 AI 常聽錯的寫法）, 固定寫法], ...]，照順序比對，長的放前面。
名稱用節目自己的英文寫法。改了 names.json 之後，下次自動更新會把受影響的句子重翻一次。
"""
import hashlib
import json
import re
from pathlib import Path

RUBY = re.compile(r"\{([^{}|]*)\|[^{}]*\}")
TABLE = json.loads(Path(__file__).with_name("names.json").read_text("utf-8"))
RULES = {k: [(re.compile(a), b) for a, b in v] for k, v in TABLE.items()}
# 每個節目的對照表版本：改了就會重翻
VER = {k: hashlib.sha1(json.dumps(v, ensure_ascii=False).encode()).hexdigest()[:4] for k, v in TABLE.items()}


def apply(show, ja):
    """（去掉注音的）日文 → 名稱換成固定寫法；回傳（換好的日文, 這句出現的名稱）"""
    s = RUBY.sub(r"\1", ja or "")
    found = []
    for rx, name in RULES.get(show, []):
        s, n = rx.subn(name, s)
        if n:
            found.append(name.strip())
    return s, found


def has_all(names, zh):
    return all(n.lower() in (zh or "").lower() for n in names)


def todo(show, line):
    """這句有固定名稱、但翻譯裡沒有，而且用現在的對照表還沒重翻過"""
    if not line.get("zh") or line.get("nv") == VER.get(show):
        return False
    names = apply(show, line["ja"])[1]
    return bool(names) and not has_all(names, line["zh"])


def accept(show, line, z, bad_zh):
    """收下重翻的結果 z。翻譯網站沒回應（z 空白）就什麼都不記，下次再試"""
    if not z:
        return
    src, must = apply(show, line["ja"])
    old = line.get("zh")
    if old and bad_zh(src, old):
        line["rt"] = line.get("rt", 0) + 1
    elif old and not has_all(must, z):
        z = old  # 重翻還是沒有正確名稱：留原本的
    if must:
        line["nv"] = VER[show]
    line["zh"] = z


def translate(show, lines, translate_many):
    """翻譯多句。名稱先換成記號 [51]，翻完再放回去（直接寫 Shun 給機器，有三分之二還是會被翻成「舜」）。
    記號偶爾會被翻壞（例如「我今年 [51 歲]」）：那幾句改成直接寫名稱再翻一次"""
    plain, src, marks = [], [], []
    for ja in lines:
        s, found = apply(show, ja)
        plain.append(s)
        mk = {}
        for i, n in enumerate(found, 51):
            s = re.sub(rf"(?<![A-Za-z]){re.escape(n)}(?![A-Za-z])", f"[{i}]", s)
            mk[i] = n
        src.append(s)
        marks.append(mk)
    out = []
    for z, mk in zip(translate_many(src), marks):
        for i, n in mk.items():
            z = re.sub(rf"\s*[\[［【]\s*{i}\s*[\]］】]\s*", lambda m: f" {n} ", z)
        out.append(re.sub(r" +(?=[，。！？、.])|(?<=[，。！？、]) +", "", z).strip() if mk else z)
    lost = [k for k, (z, mk) in enumerate(zip(out, marks)) if z and not has_all(mk.values(), z)]
    if lost:
        for k, z in zip(lost, translate_many([plain[k] for k in lost])):
            out[k] = z
    return out
