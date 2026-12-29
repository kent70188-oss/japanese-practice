"""日文句子加上假名注音（振り仮名）。

輸出格式：漢字的地方寫成 {漢字|かんじ}，例如 {食|た}べました。畫面上會換成 <ruby>。
自己寫的內容如果已經有 {漢字|かんじ}，就照寫的用，不會再自動加（AI 讀音偶爾會錯，可以手動指定）。
需要 fugashi 和 unidic-lite（pip install fugashi unidic-lite）。
"""
import re

# UniDic 的讀音跟一般說法不同的字（照一般會話的念法改）
READING_FIX = {("私", "わたくし"): "わたし", ("日本", "にっぽん"): "にほん", ("今", "こん"): "いま", ("方", "ほう"): "ほう", ("鶏肉", "けいにく"): "とりにく", ("明日", "あす"): "あした", ("船便", "せんびん"): "ふなびん", ("箱", "ばこ"): "はこ", ("何時", "なんどき"): "なんじ"}
# AI 斷詞容易念錯的固定說法：先直接換成寫好的注音
PRE = {f"{d}曜日": f"{{{d}曜日|{r}ようび}}" for d, r in zip("月火水木金土日", ["げつ", "か", "すい", "もく", "きん", "ど", "にち"])}
PRE |= {"一日": "{一日|いちにち}", "二日": "{二日|ふつか}", "三日": "{三日|みっか}", "四日": "{四日|よっか}", "五日": "{五日|いつか}", "六日": "{六日|むいか}",
        "七日": "{七日|なのか}", "八日": "{八日|ようか}", "九日": "{九日|ここのか}", "十日": "{十日|とおか}", "二十日": "{二十日|はつか}", "一人": "{一人|ひとり}", "二人": "{二人|ふたり}"}
# 阿拉伯數字的日期、人數（Podcast 逐字稿常寫成 1日、2人）
for _d, _r in zip(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "20"], ["いちにち", "ふつか", "みっか", "よっか", "いつか", "むいか", "なのか", "ようか", "ここのか", "とおか", "はつか"]):
    PRE[f"{_d}日"] = f"{{{_d}日|{_r}}}"
PRE |= {"四時": "{四時|よじ}", "七時": "{七時|しちじ}", "九時": "{九時|くじ}", "4時": "{4時|よじ}", "7時": "{7時|しちじ}", "9時": "{9時|くじ}"}
PRE |= {k + "間": "{" + k + "間|" + v[1:-1].split("|")[1] + "かん}" for k, v in list(PRE.items()) if k.endswith("時")}
PRE |= {"一本": "{一本|いっぽん}", "二本": "{二本|にほん}", "三本": "{三本|さんぼん}", "四本": "{四本|よんほん}", "五本": "{五本|ごほん}", "六本": "{六本|ろっぽん}", "七本": "{七本|ななほん}", "八本": "{八本|はっぽん}", "九本": "{九本|きゅうほん}", "十本": "{十本|じゅっぽん}"}
PRE |= {"日焼け止め": "{日焼け止め|ひやけどめ}"}
PRE |= {"一月一日": "{一月一日|いちがつついたち}", "大掃除": "{大掃除|おおそうじ}"}
PRE |= {"生肉": "{生肉|なまにく}"}
PRE |= {"作業着": "{作業着|さぎょうぎ}", "安全靴": "{安全靴|あんぜんぐつ}"}
PRE |= {"脱衣所": "{脱衣所|だついじょ}"}
PRE |= {"搭乗口": "{搭乗口|とうじょうぐち}", "十九時": "{十九時|じゅうくじ}", "九時": "{九時|くじ}", "何時ですか": "{何時|なんじ}ですか", "何時に": "{何時|なんじ}に"}
PRE |= {"手水舎": "{手水舎|ちょうずや}"}
PRE |= {"月会費": "{月会費|つきかいひ}", "三十分": "{三十分|さんじゅっぷん}", "二十分": "{二十分|にじゅっぷん}", "四十分": "{四十分|よんじゅっぷん}", "五十分": "{五十分|ごじゅっぷん}"}
PRE |= {"既読": "{既読|きどく}"}
PRE |= {"台北": "{台北|たいぺい}", "夜市": "{夜市|よいち}", "富士山": "{富士山|ふじさん}", "一回": "{一回|いっかい}"}
PRE |= {"一晩": "{一晩|ひとばん}"}
PRE |= {"十分前": "{十分|じゅっぷん}前", "十分ぐらい": "{十分|じゅっぷん}ぐらい", "十分後": "{十分|じゅっぷん}後", "十分間": "{十分間|じゅっぷんかん}"}
PRE |= {"お客様": "お{客様|きゃくさま}", "三足": "{三足|さんぞく}", "一足": "{一足|いっそく}"}
PRE |= {"お札": "お{札|さつ}", "洗濯物": "{洗濯物|せんたくもの}", "百円玉": "{百円玉|ひゃくえんだま}", "十円玉": "{十円玉|じゅうえんだま}", "五百円玉": "{五百円玉|ごひゃくえんだま}"}
PRE |= {"四人": "{四人|よにん}", "三人": "{三人|さんにん}"}
PRE |= {"一パック": "{一|ひと}パック", "何か": "{何|なに}か"}
PRE |= {"番号札": "{番号札|ばんごうふだ}", "世帯主": "{世帯主|せたいぬし}", "一通": "{一通|いっつう}", "十四日": "{十四日|じゅうよっか}", "二十四日": "{二十四日|にじゅうよっか}"}
PRE |= {"非常口": "{非常口|ひじょうぐち}", "一泊": "{一泊|いっぱく}", "二泊": "{二泊|にはく}", "三泊": "{三泊|さんぱく}", "四泊": "{四泊|よんはく}", "一部屋": "{一部屋|ひとへや}"}
PRE |= {"外国人": "{外国人|がいこくじん}", "一分": "{一分|いっぷん}", "三分": "{三分|さんぷん}", "四分": "{四分|よんぷん}", "六分": "{六分|ろっぷん}", "八分": "{八分|はっぷん}"}
PRE |= {"日本人": "{日本人|にほんじん}", "日本語": "{日本語|にほんご}"}
PRE |= {"一個": "{一個|いっこ}", "六個": "{六個|ろっこ}", "八個": "{八個|はっこ}", "十個": "{十個|じゅっこ}"}
PRE |= {"1人": "{1人|ひとり}", "2人": "{2人|ふたり}", "14日": "{14日|じゅうよっか}", "24日": "{24日|にじゅうよっか}"}
# 〜日間（三日間 みっかかん）、一日中（いちにちじゅう）
for _k, _v in list(PRE.items()):
    if _k.endswith("日") and not _k.endswith("曜日") and "|" in _v:
        _w, _r = _v[1:-1].split("|")
        PRE[_k + "間"] = f"{{{_w}間|{_r}かん}}"
        if _r == "いちにち":
            PRE[_k + "中"] = f"{{{_w}中|いちにちじゅう}}"
# 前面還有數字（十一日、11日、21日）就不是這些特別念法
PRE_RE = re.compile(r"(?<![0-9０-９〇一二三四五六七八九十百])(?:" + "|".join(sorted(map(re.escape, PRE), key=len, reverse=True)) + ")")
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
    # 已經寫好注音的部分以外，先換掉固定說法
    text = "".join(seg if k % 2 else PRE_RE.sub(lambda m: PRE[m.group(0)], seg) for k, seg in enumerate(re.split(r"(\{[^{}|]*\|[^{}]*\})", text)))
    text = "".join(seg if k % 2 else re.sub(r"(?<=[0-9])月(?![曜日])", "{月|がつ}", re.sub(r"(?<=[0-9])日", "{日|にち}", seg)) for k, seg in enumerate(re.split(r"(\{[^{}|]*\|[^{}]*\})", text)))
    out = []
    for k, seg in enumerate(re.split(r"(\{[^{}|]*\|[^{}]*\})", text)):
        if k % 2 == 1 or not KANJI.search(seg):
            out.append(seg)
            continue
        for w in _tag()(seg):
            kana = getattr(w.feature, "kana", None) or ""
            kana = READING_FIX.get((w.surface, kata2hira(kana)), kana)
            out.append(_ruby(w.surface, kata2hira(kana)) if kana and kana != "*" else w.surface)
    # 行った／行って：口語幾乎都是「いった」，自動判斷常誤標成「おこなった」
    s = re.sub(r"\{行\|おこな\}(?=っ)", "{行|い}", "".join(out))
    # 言う：口語會唸「ゆう」，但教初學者用標準讀音「いう」
    s = re.sub(r"\{言\|ゆ\}(?=[うわいえおっ])", "{言|い}", s)
    # 何が／何を／何も：唸なに
    return re.sub(r"\{何\|なん\}(?=[がをも])", "{何|なに}", s)


def plain(text):
    """去掉注音，只留原文。"""
    return re.sub(r"\{([^{}|]*)\|[^{}]*\}", r"\1", text or "")


def reading(text):
    """整句的讀音（平假名），測驗、語音用。"""
    t = annotate(text)
    t = re.sub(r"\{[^{}|]*\|([^{}]*)\}", r"\1", t)
    return kata2hira(t)
