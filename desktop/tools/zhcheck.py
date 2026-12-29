"""檢查中文裡有沒有簡體字（用 OpenCC 轉成台灣繁體，有變的字就是簡體）。日文不要丟進來檢查。"""
_cc = None
# OpenCC 會轉、但台灣本來就這樣寫的字
OK = set("著台念峰群了伙游里家酸凶注只岩欲托具准雇")  # 依前後文 OpenCC 會轉成 瞭、夥、遊、裡，台灣平常照寫（游泳、公里、人名地名音譯、家具、批准）


def simplified_chars(text):
    global _cc
    if _cc is None:
        import opencc

        _cc = opencc.OpenCC("s2tw")
    conv = _cc.convert(text)
    if len(conv) != len(text):
        return {c for c in text if _cc.convert(c) != c} - OK
    return {a for a, b in zip(text, conv) if a != b} - OK
