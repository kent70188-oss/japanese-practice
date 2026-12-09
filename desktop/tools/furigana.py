"""日文句子加上假名注音（振り仮名）。

輸出格式：漢字的地方寫成 {漢字|かんじ}，例如 {食|た}べました。畫面上會換成 <ruby>。
自己寫的內容如果已經有 {漢字|かんじ}，就照寫的用，不會再自動加（AI 讀音偶爾會錯，可以手動指定）。
需要 fugashi 和 unidic-lite（pip install fugashi unidic-lite）。
"""
import re

# UniDic 的讀音跟一般說法不同的字（照一般會話的念法改）
READING_FIX = {("私", "わたくし"): "わたし"}
KANJI = re.compile(r"[㐀-鿿豈-﫿々〆ヶ]")
_tagger = None


def kata2hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def _tag():
    global _tagger
    if _tagger is None:
        import fugashi

        _tagger = fugashi.Tagger()
    return _tagger


def _ruby(surface, reading):
    """把一個詞的讀音只放在漢字上：食べ/たべ → {食|た}べ；お茶/おちゃ → お{茶|ちゃ}。"""
    if not KANJI.search(surface) or not reading or reading == surface:
        return surface
    # 前後相同的假名不用注音
    i = 0
    while i < len(surface) and i < len(reading) and surface[i] == reading[i] and not KANJI.match(surface[i]):
        i += 1
    j = 0
    while j < len(surface) - i and j < len(reading) - i and surface[-1 - j] == reading[-1 - j] and not KANJI.match(surface[-1 - j]):
        j += 1
    core, rcore = surface[i: len(surface) - j], reading[i: len(reading) - j]
    if not rcore:
        return surface
    # 中間夾著假名（例如 申し込み）：照假名切開對齊
    parts = re.split(r"([^㐀-鿿豈-﫿々〆ヶ]+)", core)
    if len(parts) > 1:
        pat = "".join("(.+?)" if k % 2 == 0 and p else re.escape(kata2hira(p)) for k, p in enumerate(parts) if p)
        m = re.fullmatch(pat, rcore)
        if m:
            out, g = [], iter(m.groups())
            for k, p in enumerate(parts):
                if not p:
                    continue
                out.append(f"{{{p}|{next(g)}}}" if k % 2 == 0 else p)
            return surface[:i] + "".join(out) + surface[len(surface) - j:]
    return f"{surface[:i]}{{{core}|{rcore}}}{surface[len(surface) - j:]}"


def annotate(text):
    """整句加注音；已經寫好 {漢字|かな} 的部分保留。"""
    if not text or not KANJI.search(re.sub(r"\{[^{}|]*\|[^{}]*\}", "", text)):
        return text
    out = []
    for k, seg in enumerate(re.split(r"(\{[^{}|]*\|[^{}]*\})", text)):
        if k % 2 == 1 or not KANJI.search(seg):
            out.append(seg)
            continue
        for w in _tag()(seg):
            kana = getattr(w.feature, "kana", None) or ""
            kana = READING_FIX.get((w.surface, kata2hira(kana)), kana)
            out.append(_ruby(w.surface, kata2hira(kana)) if kana and kana != "*" else w.surface)
    return "".join(out)


def plain(text):
    """去掉注音，只留原文。"""
    return re.sub(r"\{([^{}|]*)\|[^{}]*\}", r"\1", text or "")


def reading(text):
    """整句的讀音（平假名），測驗、語音用。"""
    t = annotate(text)
    t = re.sub(r"\{[^{}|]*\|([^{}]*)\}", r"\1", t)
    return kata2hira(t)
