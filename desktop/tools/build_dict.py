"""建字典資料（手機版、電腦版共用）。

用法：python tools/build_dict.py <輸出 data 資料夾> [--cache 下載暫存資料夾]

來源（都是開放授權，App 的「關於」頁有標示出處）：
- JMdict（日英字典）：Electronic Dictionary Research and Development Group，CC BY-SA 4.0
  http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz
- Tatoeba 例句（日文句子和中文翻譯）：tatoeba.org，CC BY 2.0 FR
  中文翻譯原本很多是簡體字，這裡用 OpenCC（s2twp，台灣用語）轉成繁體。
- content/n5_words.txt：N5 單字和自己寫的中文意思

輸出：
- dict/<00-ff>.json：常用字（JMdict 標為常用的，或 N5），依第一個字分 256 個檔，{寫法或讀音: [詞條, ...]}
  詞條：{"id", "k": [漢字寫法], "r": [讀音], "s": [[[詞性], "英文解釋", [其他標記]]], "c": 常用 1/0, "z": "中文意思"（有的才有）, "n": "N5"}
- dictx/<00-ff>.json：其他字，格式一樣，常用字查不到才讀
- ex/<00-ff>.json：例句 {詞: [[日文（含注音）, 中文], ...]}
- n5.json：每日單字測驗用的 N5 單字
"""
import bz2
import gzip
import json
import re
import sys
import tarfile
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT))
from furigana import annotate  # noqa: E402

SOURCES = {
    "JMdict_e.gz": "http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz",
    "jpn_sentences_detailed.tsv.bz2": "https://downloads.tatoeba.org/exports/per_language/jpn/jpn_sentences_detailed.tsv.bz2",
    "cmn_sentences_detailed.tsv.bz2": "https://downloads.tatoeba.org/exports/per_language/cmn/cmn_sentences_detailed.tsv.bz2",
    "jpn-cmn_links.tsv.bz2": "https://downloads.tatoeba.org/exports/per_language/jpn/jpn-cmn_links.tsv.bz2",
    "jpn_indices.tar.bz2": "https://downloads.tatoeba.org/exports/jpn_indices.tar.bz2",
}
MAX_SENSES = 5
MAX_GLOSS = 4
MAX_EX = 3


REFRESH = "--refresh" in sys.argv  # 每週自動更新用：不管快取，重新下載最新版


def bucket(key):
    return f"{ord(key[0]) % 256:02x}"


def fetch(cache):
    cache.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        p = cache / name
        if REFRESH or not p.exists() or p.stat().st_size < 1000:
            print("下載", url)
            req = urllib.request.Request(url, headers={"User-Agent": "japanese-practice-builder"})
            with urllib.request.urlopen(req, timeout=300) as r:
                p.write_bytes(r.read())
                lm = r.headers.get("Last-Modified")  # 檔案時間設成來源網站的更新時間（記錄資料版本用）
                if lm:
                    import email.utils, os
                    ts = email.utils.parsedate_to_datetime(lm).timestamp()
                    os.utime(p, (ts, ts))


def parse_jmdict(path):
    import xml.etree.ElementTree as ET

    text = gzip.open(path, "rt", encoding="utf-8").read()
    text = re.sub(r"<!DOCTYPE.*?\]>", "", text, count=1, flags=re.S)
    # 詞性等標記在 JMdict 是 XML entity（&v1;），保留代號
    text = re.sub(r"&(?!(?:amp|lt|gt|quot|apos);)([\w\-.]+);", r"\1", text)
    root = ET.fromstring(text)
    out = []
    for e in root.iter("entry"):
        ent = {"id": int(e.findtext("ent_seq")), "k": [], "r": [], "s": [], "c": 0}
        for k in e.findall("k_ele"):
            ent["k"].append(k.findtext("keb"))
            if k.find("ke_pri") is not None:
                ent["c"] = 1
        for r in e.findall("r_ele"):
            if r.find("re_nokanji") is not None and ent["k"]:
                pass
            ent["r"].append(r.findtext("reb"))
            if r.find("re_pri") is not None:
                ent["c"] = 1
        pos = []
        for s in e.findall("sense"):
            p = [x.text for x in s.findall("pos")]
            if p:
                pos = p
            gl = [g.text for g in s.findall("gloss") if g.text][:MAX_GLOSS]
            if not gl:
                continue
            misc = [x.text for x in s.findall("misc")]
            ent["s"].append([pos, "; ".join(gl)] + ([misc] if misc else []))
        ent["s"] = ent["s"][:MAX_SENSES]
        if ent["s"]:
            out.append(ent)
    return out


def load_n5():
    rows = []
    for line in (ROOT / "content" / "n5_words.txt").read_text("utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        w, r, zh, pos, *more = line.split("|")
        rows.append({"w": w, "r": r, "zh": zh, "pos": pos, **({"jm": more[0]} if more else {})})
    return rows


POS_OK = {
    "v1": ("v1",), "v5": ("v5",), "vk": ("vk",), "vsi": ("vs-i",), "vs": ("vs",), "adj-i": ("adj-i", "adj-ix"), "adj-na": ("adj-na",),
    "adv": ("adv",), "pron": ("pn", "n"), "adn": ("adj-pn",), "conj": ("conj",), "int": ("int",), "num": ("num", "n"), "n": ("n",), "exp": ("exp", "aux"),
}


def pos_ok(row, e):
    want = POS_OK.get(row["pos"], ())
    return any(p.startswith(want) for s in e["s"] for p in s[0])


def match_n5(rows, entries):
    by_k = defaultdict(list)
    by_r = defaultdict(list)
    for e in entries:
        for k in e["k"]:
            by_k[k].append(e)
        for r in e["r"]:
            by_r[r].append(e)
    miss = []
    for row in rows:
        w, r = row["w"], row["r"]
        if row.get("jm"):  # 平常寫假名的字，指定對到哪個漢字寫法的詞條
            cand = [e for e in by_k.get(row["jm"], []) if r in e["r"]]
            if cand:
                cand.sort(key=lambda e: (-e["c"], e["id"]))
                row["id"] = cand[0]["id"]
                cand[0]["z"], cand[0]["n"] = row["zh"], "N5"
                continue
        cand = [e for e in by_k.get(w, []) if r in e["r"]] if w != r else []
        if not cand:
            cand = [e for e in by_r.get(r, []) if w == r and (not e["k"] or any("uk" in (s[2] if len(s) > 2 else []) for s in e["s"]))]
        if not cand:
            cand = [e for e in by_r.get(w, [])]
        if not cand:
            miss.append(w)
            continue
        cand.sort(key=lambda e: (-pos_ok(row, e), -e["c"], e["id"]))
        e = cand[0]
        row["id"] = e["id"]
        e["z"] = row["zh"] if not e.get("z") else e["z"] + "；" + row["zh"]
        e["n"] = "N5"
    return miss


# OpenCC 轉完還要再改成台灣常用的寫法
TW_FIX = {"甚麼": "什麼", "這裏": "這裡", "那裏": "那裡", "哪裏": "哪裡", "裏面": "裡面", "爲": "為", "着": "著", "牀": "床", "綫": "線", "衞": "衛", "啓": "啟", "型別": "類型", "物件": "物品", "訊號燈": "紅綠燈", "牙疼": "牙齒痛", "頭疼": "頭痛", "肚子疼": "肚子痛"}


def tw(s):
    for a, b in TW_FIX.items():
        s = s.replace(a, b)
    from core.translate import tw as tw2  # 跟聽力翻譯共用同一張台灣用語表

    return tw2(s, convert=False)


def build_examples(cache, keys):
    """Tatoeba：有中文翻譯的日文句子，依 jpn_indices 的詞頭分給每個詞，每個詞最多 3 句（短的、標記過的優先）。"""
    import opencc

    cc = opencc.OpenCC("s2twp")

    def tsv(name):
        with bz2.open(cache / name, "rt", encoding="utf-8") as f:
            for line in f:
                yield line.rstrip("\n").split("\t")

    # detailed 版多了作者（CC BY 要標出每一句的作者）：編號、語言、句子、作者、新增日期、修改日期
    user = lambda x: x[3] if len(x) >= 4 and x[3] not in ("", "\\N") else ""
    jpn, jby, cmn, cby = {}, {}, {}, {}
    for x in tsv("jpn_sentences_detailed.tsv.bz2"):
        if len(x) >= 3:
            jpn[int(x[0])] = x[2]
            jby[int(x[0])] = user(x)
    for x in tsv("cmn_sentences_detailed.tsv.bz2"):
        if len(x) >= 3:
            cmn[int(x[0])] = x[2]
            cby[int(x[0])] = user(x)
    zh = {}
    for a, b in tsv("jpn-cmn_links.tsv.bz2"):
        a, b = int(a), int(b)
        if a in jpn and b in cmn and a not in zh:
            zh[a] = b
    print("有中文翻譯的日文句子", len(zh))
    cand = defaultdict(list)
    with tarfile.open(cache / "jpn_indices.tar.bz2") as t:
        f = t.extractfile([m for m in t.getmembers() if m.isfile()][0])
        for line in f.read().decode("utf-8").splitlines():
            parts = line.split("\t")
            if len(parts) < 3:
                continue
            sid = int(parts[0])
            if sid not in zh:
                continue
            for tok in parts[2].split():
                head = re.split(r"[(\[{~|]", tok)[0]
                if head in keys:
                    cand[head].append((0 if "~" in tok else 1, len(jpn[sid]), sid))
    out = {}
    used = 0
    for head, lst in cand.items():
        lst.sort()
        seen, ex = set(), []
        for _, n, sid in lst:
            if n > 40 or sid in seen:
                continue
            seen.add(sid)
            # [日文, 中文, 日文句編號, 日文作者, 中文句編號, 中文作者]
            ex.append([annotate(jpn[sid]), tw(cc.convert(cmn[zh[sid]])), sid, jby[sid], zh[sid], cby[zh[sid]]])
            if len(ex) >= MAX_EX:
                break
        if ex:
            out[head] = ex
            used += len(ex)
    print("例句", used, "句，", len(out), "個詞")
    return out


def main():
    args = sys.argv[1:]
    out = Path(args[0]).resolve()
    cache = Path(args[args.index("--cache") + 1]) if "--cache" in args else ROOT / ".cache"
    fetch(cache)
    entries = parse_jmdict(cache / "JMdict_e.gz")
    print("JMdict 詞條", len(entries))
    rows = load_n5()
    miss = match_n5(rows, entries)
    if miss:
        print("N5 對不到 JMdict：", " ".join(miss))
    # 常用字（dict/，約 10 MB，可以下載到手機離線用）和其他字（dictx/，常用字查不到才去讀）分開放
    for folder, part in (("dict", [e for e in entries if e["c"] or "z" in e]), ("dictx", [e for e in entries if not (e["c"] or "z" in e)])):
        shards = defaultdict(lambda: defaultdict(list))
        for e in part:
            for key in dict.fromkeys(e["k"] + e["r"]):
                shards[bucket(key)][key].append(e)
        for s in shards.values():
            for lst in s.values():
                lst.sort(key=lambda e: (-("z" in e), -e["c"], e["id"]))
        d = out / folder
        d.mkdir(parents=True, exist_ok=True)
        total = 0
        for b in (f"{i:02x}" for i in range(256)):
            t = json.dumps(shards.get(b, {}), ensure_ascii=False, separators=(",", ":"))
            (d / f"{b}.json").write_text(t, "utf-8")
            total += len(t.encode())
        print(f"{folder}：{len(part)} 個詞條，{total / 1e6:.1f} MB")
    # 例句：N5 單字一定要有；其他常用字也收
    keys = {r["w"] for r in rows} | {k for e in entries if e["c"] for k in (e["k"] or e["r"])[:1]}
    ex = build_examples(cache, keys)
    exs = defaultdict(dict)
    for k, v in ex.items():
        exs[bucket(k)][k] = v
    (out / "ex").mkdir(parents=True, exist_ok=True)
    for b, s in exs.items():
        (out / "ex" / f"{b}.json").write_text(json.dumps(s, ensure_ascii=False, separators=(",", ":")), "utf-8")
    (out / "n5.json").write_text(json.dumps([{k: r[k] for k in ("w", "r", "zh", "pos", "id") if k in r} for r in rows], ensure_ascii=False, separators=(",", ":")), "utf-8")
    print("N5", len(rows), "字")
    # 資料版本：手機版離線用這個判斷要不要重新下載字典和例句；「資料來源與授權」頁也會顯示
    with gzip.open(cache / "JMdict_e.gz", "rt", encoding="utf-8") as f:
        head = f.read(200000)
    m = re.search(r"JMdict created: (\d{4}-\d{2}-\d{2})", head)
    import datetime
    tat = datetime.datetime.fromtimestamp((cache / "jpn_sentences_detailed.tsv.bz2").stat().st_mtime, datetime.timezone.utc)
    ver = {"jmdict": m.group(1) if m else "", "tatoeba": tat.strftime("%Y-%m-%d"), "built": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")}
    (out / "dict-version.json").write_text(json.dumps(ver, ensure_ascii=False), "utf-8")
    print("版本", ver)


if __name__ == "__main__":
    main()
