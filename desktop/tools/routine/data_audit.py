"""例行檢查：資料完整性。用法：python3 data_audit.py <data 資料夾>
檢查字典分檔、N5 單字表、教學、例句（簡體字、假名注音標記是否正確）。有問題的行開頭是 ⚠。"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import names  # noqa: E402
from zhcheck import simplified_chars  # noqa: E402

D = Path(sys.argv[1])
bad = 0


def warn(msg):
    global bad
    bad += 1
    print("  ⚠", msg)


RUBY_OK = re.compile(r"^[^{}|]*(\{[^{}|]+\|[^{}|]+\}[^{}|]*)*$")
for folder in ("dict", "dictx", "ex"):
    files = list((D / folder).glob("*.json"))
    if len(files) != 256:
        warn(f"{folder}/ 只有 {len(files)} 個檔（應該 256 個）")
    for f in files:
        try:
            json.loads(f.read_text("utf-8"))
        except ValueError:
            warn(f"{folder}/{f.name} 壞掉了（不是正確的 JSON）")
print(f"字典、例句分檔：{'OK' if not bad else '有問題'}")

n5 = json.loads((D / "n5.json").read_text("utf-8"))
miss = [r["w"] for r in n5 if not r.get("id") or not r.get("zh")]
if miss:
    warn(f"N5 單字缺字典編號或中文：{' '.join(miss[:10])}")
zh = simplified_chars("".join(r["zh"] for r in n5))
if zh:
    warn(f"N5 中文意思有簡體字：{''.join(zh)}")
print(f"N5 單字 {len(n5)} 個")

L = json.loads((D / "lessons.json").read_text("utf-8"))
ids = [l["id"] for l in L["lessons"]]
if len(ids) != len(set(ids)):
    warn("教學課程編號重複")
for l in L["lessons"]:
    if len(l["quiz"]) != 3:
        warn(f"{l['id']} 小測驗不是 3 題")
    for jp, z in l["ex"]:
        if not RUBY_OK.match(jp):
            warn(f"{l['id']} 例句注音標記不對：{jp}")
        if simplified_chars(z):
            warn(f"{l['id']} 例句翻譯有簡體字：{z}")
print(f"教學 {len(ids)} 課（{'、'.join(f'{c} {sum(l['cat'] == c for l in L['lessons'])}' for c in L['cats'] if any(l['cat'] == c for l in L['lessons']))}）")

nex = 0
for f in (D / "ex").glob("*.json"):
    for k, v in json.loads(f.read_text("utf-8")).items():
        for x in v:
            jp, z = x[0], x[1]
            nex += 1
            if len(x) < 6 or not isinstance(x[2], int) or not isinstance(x[4], int):
                warn(f"例句沒有 Tatoeba 句子編號（要標作者，CC BY）（{k}）：{jp}")
            if not RUBY_OK.match(jp):
                warn(f"例句注音標記不對（{k}）：{jp}")
            s = simplified_chars(z)
            if s:
                warn(f"例句翻譯有簡體字（{k}）：{z}")
print(f"字典例句 {nex} 句")
print("資料完整性：", "全部 OK" if not bad else f"{bad} 個問題")

# ---------- 聽力 ----------
pi = D / "podcast" / "index.json"
if pi.exists():
    idx = json.loads(pi.read_text("utf-8"))
    n_ep = n_line = n_nozh = 0
    for s in idx["shows"]:
        if not s["eps"]:
            warn(f"聽力：{s['title']} 一集都沒有（RSS 可能失效）")
        for e in s["eps"]:
            if e["tr"] == -1:
                print(f"  （{s['id']} {e['t'][:20]} 整集聽不到說話）")
            if e["tr"] != 1:
                continue
            f = D / "podcast" / s["id"] / f"{e['id']}.json"
            if not f.exists():
                warn(f"聽力：{s['id']} {e['id']} 標記有逐字稿但檔案不見了")
                continue
            d = json.loads(f.read_text("utf-8"))
            n_ep += 1
            L = d["lines"]
            n_line += len(L)
            n_nozh += sum(1 for l in L if not l.get("zh"))
            n_badzh = sum(1 for l in L if l.get("zh") and (len(re.findall(r"[\u3040-\u30ff]", l["zh"])) > 2 or sum(c.isascii() and c.isalpha() for c in l["zh"]) > 0.6 * len(l["zh"].replace(" ", ""))))
            if n_badzh:
                print(f"  （{s['id']} {e['t'][:20]}：{n_badzh} 句翻譯不像中文，下次自動更新會重翻）")
            if any(b["s"] < a["s"] for a, b in zip(L, L[1:])):
                warn(f"聽力：{s['id']} {e['t'][:20]} 時間軸倒退")
            # 只算日文句子（英文說明、英文廣告一個字母算一個字，一定「很快」，不算）
            jp_only = lambda s: re.sub(r"[^ぁ-んァ-ン一-龯ー]", "", re.sub(r"\{([^{}|]*)\|[^{}]*\}", r"\1", s))
            fast = [l for l in L if l["e"] > l["s"] and len(jp_only(l["ja"])) / (l["e"] - l["s"]) > 14]
            if len(fast) > max(3, len(L) // 10):
                warn(f"聽力：{s['id']} {e['t'][:20]} 有 {len(fast)} 句唸太快（每秒超過 14 字，可能對時錯誤）")
            # 1 分鐘以內的短通知（後面常常只有音樂）不算
            if d.get("dur", 0) > 60 and L and L[-1]["e"] < d["dur"] * 0.6:
                warn(f"聽力：{s['id']} {e['t'][:20]} 逐字稿只對到 {round(L[-1]['e'] / d['dur'] * 100)}%")
            bad_zh = simplified_chars("".join(l.get("zh", "") for l in L))
            if bad_zh:
                warn(f"聽力：{s['id']} {e['t'][:20]} 翻譯有簡體字 {''.join(bad_zh)}")
    print(f"聽力：{len(idx['shows'])} 個節目，{n_ep} 集有逐字稿，{n_line} 句，{n_nozh} 句還沒翻譯（更新：{idx.get('updated')}）")
    print("資料完整性（含聽力）：", "全部 OK" if not bad else f"{bad} 個問題")


# ---------- 翻譯檢測 ----------
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from core.translate import TW_FIX, bad_zh  # noqa: E402

MAINLAND = [k for k in TW_FIX if k not in ("這裏", "那裏", "哪裏", "裏面", "甚麼")]


def has_ml(k, s):
    """s 裡有沒有大陸用語 k（「手機號碼」裡的「手機號」不算）"""
    b = TW_FIX[k]
    return k in (s.replace(b, "") if b.startswith(k) else s)


ROMAJI = re.compile(r"[A-Za-z]*[āīūēōĀĪŪĒŌ][A-Za-z]*")


def tr_check(src, zh):
    """回傳這句翻譯的問題（空清單＝沒問題）"""
    probs = []
    if not zh:
        return probs
    if bad_zh(src, zh):
        probs.append("不像中文（沒翻或翻成英文）")
    m = [k for k in MAINLAND if has_ml(k, zh)]
    if m:
        probs.append("大陸用語 " + "、".join(m))
    if ROMAJI.search(zh):
        probs.append("出現羅馬拼音亂碼 " + ROMAJI.search(zh).group(0))
    parts = [x.strip() for x in re.split(r"[|｜]", zh) if x.strip()]
    if len(parts) >= 2 and len(set(parts)) < len(parts):
        probs.append("同一句翻了兩次")
    return probs


tr_bad = {}
if pi.exists():
    for s in idx["shows"]:
        for e in s["eps"]:
            src, tz = e["t"], e.get("tz", "")
            vm = re.match(r"^\s*[^\s:：（(]{1,12}[（(][ぁ-んァ-ンー・]+[）)]\s*[:：]\s*(.+)$", src)
            if vm and "：" in tz:  # 單字節目「逆（ぎゃく）: conversely」：只檢查英文解釋的翻譯
                src, tz = vm.group(1), tz.split("：", 1)[1]
            for pr in tr_check(src, tz):
                tr_bad.setdefault(f"聽力標題：{pr}", []).append(f"{s['id']}「{e.get('tz', '')[:24]}」")
            f = D / "podcast" / s["id"] / f"{e['id']}.json"
            if e["tr"] == 1 and f.exists():
                for l in json.loads(f.read_text("utf-8"))["lines"]:
                    if l.get("rt"):  # 已經換來源重翻過，機器翻譯就只能到這樣
                        continue
                    for pr in tr_check(names.apply(s["id"], l["ja"])[0], l.get("zh", "")):
                        tr_bad.setdefault(f"聽力逐字稿：{pr.split(' ')[0]}", []).append(f"{s['id']}「{l.get('zh', '')[:20]}」")
for name in ("lessons.json", "dialogs.json", "scenes.json"):
    fp = D / name
    if not fp.exists():
        continue
    txt = fp.read_text("utf-8")
    m = [k for k in MAINLAND if has_ml(k, txt)]
    if m:
        tr_bad.setdefault(f"{name}：大陸用語", []).append("、".join(m))
ex_m = {}
for f in (D / "ex").glob("*.json"):
    for v in json.loads(f.read_text("utf-8")).values():
        for x in v:
            z = x[1]
            for k in MAINLAND:
                if has_ml(k, z):
                    ex_m[k] = ex_m.get(k, 0) + 1
if ex_m:
    tr_bad.setdefault("字典例句：大陸用語", []).append("、".join(f"{k} {n} 句" for k, n in ex_m.items()))
print("=== 翻譯檢測 ===")
if not tr_bad:
    print("翻譯檢測：全部 OK")
for k, v in tr_bad.items():
    # 逐字稿的機器翻譯有少量問題是正常的（自動更新會重翻）；太多才算問題
    if k.startswith("聽力逐字稿") and len(v) <= 100:
        print(f"  （{k}：{len(v)} 句，自動更新會處理）")
        continue
    warn(f"{k}：{len(v)} 個，例如 {'；'.join(v[:3])}")
print("全部檢查：", "全部 OK" if not bad else f"{bad} 個問題")
