"""日文 → 繁體中文（台灣）翻譯，做法跟英文練習一樣：免費的網頁翻譯介面，一個被擋就換下一個。
這些都是非官方的介面（Google 翻譯網頁版、Microsoft Edge 內建翻譯、Yandex、MyMemory），不保證一直能用。
翻完再用 OpenCC（s2twp）和自訂表轉成台灣用語。
"""
import json
import re
import time
import uuid
from urllib.parse import quote

import requests

S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (japanese-practice)"
_down = {}
_cc = None

# 機器翻譯常出現的大陸用語 → 台灣用語
TW_FIX = {"EP。 ": "EP. ", "EP。": "EP.", "Ep。": "Ep.", "視頻": "影片", "軟件": "軟體", "質量": "品質", "信息": "資訊", "網絡": "網路", "屏幕": "螢幕", "打印": "列印", "默認": "預設", "鼠標": "滑鼠",
          "土豆": "馬鈴薯", "出租車": "計程車", "公交車": "公車", "自行車": "腳踏車", "米飯": "白飯", "牛奶咖啡": "拿鐵", "甚麼": "什麼",
          "這裏": "這裡", "那裏": "那裡", "哪裏": "哪裡", "裏面": "裡面", "型別": "類型", "物件": "物品", "牙疼": "牙齒痛", "頭疼": "頭痛", "播客": "Podcast", "日語": "日文", "能量水平": "精神", "日語水平": "日文程度", "博客": "部落格", "短信": "簡訊", "手機號": "手機號碼", "U盤": "隨身碟", "指令碼": "文字稿", "愛潑斯坦": "艾普斯坦", "粒子錯誤": "助詞錯誤", "劇集": "節目", "檢視": "看看", "平方米": "平方公尺"}


def tw(s, convert=True):
    """轉成台灣用語。convert=False：已經轉過，只套自訂表（重跑舊資料用）"""
    global _cc
    if not s:
        return s
    if convert:
        if _cc is None:
            import opencc

            _cc = opencc.OpenCC("s2twp")
        s = _cc.convert(s)
    for a, b in TW_FIX.items():
        if b.startswith(a):  # 例如 手機號→手機號碼：已經是「手機號碼」的不要再加，免得變成「碼碼碼」
            s = re.sub(re.escape(a) + "(?!" + re.escape(b[len(a):]) + ")", b, s)
        else:
            s = s.replace(a, b)
    # 台灣用「」當引號（翻譯常給 “ ”）
    s = re.sub(r"“([^“”]*)”", r"「\1」", s)
    return s


def _gtx(lines):
    # 太多請求時 Google 會回 429／500：等一下再試一次，還是不行就換下一個來源
    for wait in (0, 10):
        if wait:
            time.sleep(wait)
        r = S.get("https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=zh-TW&hl=zh-TW&dt=t&q=" + quote("\n".join(lines)), timeout=20)
        if r.status_code not in (429, 500, 503):
            break
    if r.status_code != 200 or not r.text.startswith("["):
        raise RuntimeError(f"Google HTTP {r.status_code}")
    data = json.loads(r.text)
    out = [x.strip() for x in "".join(seg[0] for seg in (data[0] or []) if seg and seg[0]).split("\n")]
    if len(out) != len(lines):
        if len(lines) == 1:
            return ["".join(out)]
        return [_gtx([l])[0] for l in lines]
    return out


def _microsoft(lines):
    # Edge 瀏覽器內建翻譯的介面，不用授權（舊的 translate/auth 2026-12 起回 404）
    r = S.post("https://edge.microsoft.com/translate/translatetext?from=ja&to=zh-Hant&isEnterpriseClient=false", json=lines, timeout=20)
    if r.status_code != 200:
        raise RuntimeError(f"Microsoft HTTP {r.status_code}")
    return [((d.get("translations") or [{}])[0].get("text") or "").strip() for d in r.json()]


def full_punct(s):
    """中文字後面的半形標點 → 全形（Yandex 會給半形）"""
    return re.sub(r"(?<=[\u4e00-\u9fff])([,.?!;:]) ?(?![.,])", lambda m: dict(zip(",.?!;:", "，。？！；："))[m.group(1)], s)


def _yandex(lines):
    r = S.post("https://translate.yandex.net/api/v1/tr.json/translate", params={"id": uuid.uuid4().hex + "-0-0", "srv": "android"},
               data={"lang": "ja-zh", "text": lines}, timeout=20)
    if r.status_code != 200:
        raise RuntimeError(f"Yandex HTTP {r.status_code}")
    return [full_punct(t.strip()) for t in r.json().get("text") or []]


def _mymemory(lines):
    out = []
    for l in lines:
        r = S.get("https://api.mymemory.translated.net/get?langpair=ja|zh-TW&q=" + quote(l[:480]), timeout=20)
        t = (r.json().get("responseData") or {}).get("translatedText") or ""
        if not t or "MYMEMORY WARNING" in t.upper():
            raise RuntimeError("MyMemory 無法翻譯")
        out.append(t)
    return out


PROVIDERS = [("Google", _gtx), ("Microsoft", _microsoft), ("Yandex", _yandex), ("MyMemory", _mymemory)]
# 中文裡本來就會照寫英文的字，檢查「是不是沒翻成中文」時不算
BRANDS = re.compile(r"podcasts?|youtube|instagram|spotify|patreon|netflix|facebook|substack|amazon music|apple|line|zoom|google|email|gmail|jlpt|n[1-5]\b", re.I)
KANA = re.compile(r"[\u3040-\u309f\u30a0-\u30ff]")


def bad_zh(src, zh):
    """翻譯結果不像中文：還留著假名（沒翻），或幾乎全是英文字母（翻成英文了）"""
    if not zh:
        return True
    if len(KANA.findall(zh)) > 2:
        return True
    zh = BRANDS.sub("", zh)
    if not zh.strip():
        return False
    # 假名的字被翻成羅馬拼音（例如 はず → hazu）：原文沒有的英文字
    if not re.search(r"[A-Za-z]", src or "") and re.search(r"\b[a-z]{3,}\b", zh):
        return True
    letters = sum(c.isascii() and c.isalpha() for c in zh)
    src_letters = sum(c.isascii() and c.isalpha() for c in src or "")
    return letters > 0.6 * len(zh.replace(" ", "")) and src_letters < 0.5 * len((src or "").replace(" ", ""))


def translate_lines(lines, skip=()):
    """一次翻譯多行，回傳一樣行數的中文（翻不出來的是空字串）。翻得不像中文的句子換下一個來源再試"""
    lines = [re.sub(r"\s+", " ", l or "").strip() for l in lines]
    idx = [i for i, l in enumerate(lines) if l]
    if not idx:
        return ["" for _ in lines]
    todo = [lines[i] for i in idx]
    now = time.time()
    for name, fn in sorted(PROVIDERS, key=lambda p: _down.get(p[0], 0) >= now):
        if name in skip:
            continue
        try:
            got = fn(todo)
            if len(got) == len(todo) and sum(1 for g in got if g) >= max(1, len(todo) // 2):
                res = ["" for _ in lines]
                for i, g in zip(idx, got):
                    res[i] = "" if bad_zh(lines[i], g) else tw(g)
                keep = {i: tw(g) for i, g in zip(idx, got) if g}  # 每個來源都翻不好時，至少留這個
                redo = [i for i in idx if not res[i]]
                if redo and len(skip) < len(PROVIDERS) - 1:
                    for i, g in zip(redo, translate_lines([lines[i] for i in redo], skip=(*skip, name))):
                        res[i] = g
                for i in redo:
                    res[i] = res[i] or keep.get(i, "")
                return res
            raise RuntimeError("沒有回傳翻譯")
        except Exception as e:  # noqa: BLE001
            _down[name] = time.time() + 600
            print(f"  翻譯來源 {name} 失敗：{str(e)[:80]}")
    return ["" for _ in lines]


def translate_many(lines, batch=25):
    out = []
    for i in range(0, len(lines), batch):
        if i:
            time.sleep(0.5)  # 放慢一點，避免 Google 判定請求太多（429）
        out += translate_lines(lines[i: i + batch])
    return out
