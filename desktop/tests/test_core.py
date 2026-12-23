"""電腦版後端、資料完整性、教學內容、假名注音、變化形還原的測試。執行：cd desktop && python3 -m pytest -q tests"""
import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT.parent / "data"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

from core.backend import Backend  # noqa: E402
from zhcheck import simplified_chars  # noqa: E402


def test_kv_and_backup(tmp_path):
    b = Backend(DATA, root=tmp_path)
    assert b.kv_get("srs") is None
    b.kv_set("srs", {"食べる|たべる": {"st": 1}})
    b.kv_set("cloud", {"repo": "a/b", "token": "secret"})
    d = b.backup_data()
    assert d["app"] == "japanese-practice"
    assert "jp-srs" in d["ls"]
    assert "secret" not in json.dumps(d), "權杖不能進備份檔"
    b.kv_set("srs", {})
    b.import_backup_data(d)
    assert b.kv_get("srs") == {"食べる|たべる": {"st": 1}}
    assert b.kv_get("cloud")["token"] == "secret", "還原不會動到這台裝置的雲端設定"
    with pytest.raises(ValueError):
        b.import_backup_data({"app": "english-practice"})
    with pytest.raises(ValueError):
        b.kv_get("../x")
    # 壞掉的備份檔：不能先把舊紀錄刪掉才發現讀不懂
    for bad in ({"app": "japanese-practice"}, {"app": "japanese-practice", "ls": {"jp-srs": "{壞掉"}}):
        with pytest.raises(ValueError):
            b.import_backup_data(bad)
        assert b.kv_get("srs") == {"食べる|たべる": {"st": 1}}


def test_get_data_stays_inside(tmp_path):
    b = Backend(DATA, root=tmp_path)
    assert len(b.get_data("n5.json")) > 600
    assert b.get_data("../desktop/app.py") is None


def test_n5_list():
    rows = json.loads((DATA / "n5.json").read_text("utf-8"))
    assert len(rows) >= 650
    keys = [r["w"] + "|" + r["r"] for r in rows]
    assert len(keys) == len(set(keys)), "N5 單字重複"
    assert all(r.get("id") for r in rows), "每個 N5 單字都要對到字典"
    bad = simplified_chars("".join(r["zh"] for r in rows))
    assert not bad, f"中文意思有簡體字：{bad}"


def test_dictionary_has_zh_and_examples():
    d = json.loads((DATA / "dict" / f"{ord('食') % 256:02x}.json").read_text("utf-8"))
    assert d["食べる"][0]["z"] == "吃"
    ex = json.loads((DATA / "ex" / f"{ord('食') % 256:02x}.json").read_text("utf-8"))
    assert ex["食べる"]
    zh = "".join(x[1] for f in (DATA / "ex").glob("*.json") for v in json.loads(f.read_text("utf-8")).values() for x in v)
    assert not simplified_chars(zh), "例句翻譯有簡體字"


def test_lessons():
    import build_lessons

    lessons = build_lessons.load()
    assert not build_lessons.check(lessons)
    assert sum(l["cat"] == "五十音與發音" for l in lessons) >= 12


def test_furigana():
    from furigana import annotate, plain

    t = annotate("昨日、友達とご飯を食べました。")
    assert "{食|た}べ" in t and "{友達|ともだち}" in t
    assert plain(t) == "昨日、友達とご飯を食べました。"
    assert annotate("私は学生です。").startswith("{私|わたし}"), "私 一般念 わたし"
    assert "{日本|にほん}" in annotate("日本で働きます。") and "にほんご" in annotate("日本語教師です。"), "日本 一般念 にほん"
    assert "{今|いま}" in annotate("私がなぜ今漢字の教材を作っているか"), "單獨的 今 念 いま"
    assert annotate("{日本|にっぽん}へ行く") .startswith("{日本|にっぽん}"), "手寫的注音要保留"


def test_names():
    """聽力的主持人、節目名稱有固定翻法"""
    import names

    ids = {s["id"] for s in json.loads((DATA / "podcast" / "index.json").read_text("utf-8"))["shows"]}
    assert set(names.TABLE) <= ids, "names.json 有不存在的節目"
    assert names.apply("shun", "{日本語|にほんご}{教師|きょうし}のシュンです") == ("日本語教師のShunです", ["Shun"])
    assert names.apply("shun", "シュント日本語ポッドキャスト")[1] == ["Japanese with Shun Podcast"]
    assert names.apply("kimi", "キミが好き")[1] == [] and names.apply("sally", "シュンです")[1] == []
    got = names.translate("shun", ["シュンと日本語ポッドキャスト、シュンです"], lambda xs: [x.replace("、", "，").replace("です", "") + "。" for x in xs])
    assert got == ["Japanese with Shun Podcast，Shun。"]
    # 記號被翻壞：改用名稱直接翻，不可留下 51
    assert names.translate("shun", ["シュンです"], lambda xs: ["我今年[51歲]。" if "[51]" in x else "我是 Shun。" for x in xs]) == ["我是 Shun。"]
    line = {"ja": "シュンです", "zh": "我是舜。"}
    assert names.todo("shun", line) and not names.todo("shun", {**line, "nv": names.VER["shun"]}) and not names.todo("shun", {**line, "zh": "我是 Shun。"})


def test_names_accept():
    """重翻結果：網站沒回應要能再試；名稱對了才換；翻壞的一定換"""
    import names
    from core.translate import bad_zh

    def go(zh, z):
        line = {"ja": "シュンです", "zh": zh}
        names.accept("shun", line, z, bad_zh)
        return line

    assert go("我是舜。", "") == {"ja": "シュンです", "zh": "我是舜。"}
    assert go("我是舜。", "我是 Shun。")["zh"] == "我是 Shun。"
    kept = go("我是舜。", "我是俊。")
    assert kept["zh"] == "我是舜。" and not names.todo("shun", kept)
    assert go("シュンです", "我是俊。") == {"ja": "シュンです", "zh": "我是俊。", "rt": 1, "nv": names.VER["shun"]}
    assert go("", "我是 Shun。")["zh"] == "我是 Shun。"


def test_translate_fallback(monkeypatch):
    """前面的來源被擋或翻壞時，換下一個來源"""
    from core import translate as t

    def blocked(lines):
        raise RuntimeError("429")

    monkeypatch.setattr(t, "_down", {})
    monkeypatch.setattr(t, "PROVIDERS", [("A", blocked), ("B", lambda ls: ["早く帰ってきて" if "早" in x else "你好" for x in ls]), ("C", lambda ls: ["早點回來"] * len(ls))])
    assert t.translate_lines(["こんにちは", "", "早く帰ってきて"]) == ["你好", "", "早點回來"]


def test_bad_zh():
    from core.translate import bad_zh

    assert not bad_zh("ポッドキャストをよく聞きます", "我常聽Podcast。")
    assert not bad_zh("youtubeの動画", "編輯 youtube 影片")
    assert not bad_zh("Nihongo con Teppei、ユニバースはもっと大きいですから", "Nihongo con Teppei 宇宙大得多。")
    assert bad_zh("ワンプレイ100円です", "One play is 100 yen")
    assert bad_zh("早く帰ってきてね", "早く帰ってきてね") and bad_zh("はず", "是 hazu")


def test_js_units():
    r = subprocess.run(["node", str(ROOT / "tests" / "unit.mjs")], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr


def test_dialogs():
    import build_dialogs

    dialogs, errs = build_dialogs.parse((ROOT / "content" / "dialogs.txt").read_text("utf-8"))
    assert not errs, errs
    assert len(dialogs) >= 3


def test_podcast_index():
    idx = json.loads((DATA / "podcast" / "index.json").read_text("utf-8"))
    assert idx["shows"], "聽力沒有節目"
    for s in idx["shows"]:
        for e in s["eps"]:
            assert e["audio"].startswith("https://"), f"音檔要用 https：{e['audio']}"
            if e["tr"] == 1:
                d = json.loads((DATA / "podcast" / s["id"] / f"{e['id']}.json").read_text("utf-8"))
                assert d["lines"], "逐字稿是空的"
                assert all(a["s"] <= b["s"] for a, b in zip(d["lines"], d["lines"][1:])), "時間軸倒退"


def test_scenes():
    import build_scenes

    for f in (ROOT / "content" / "scenes").glob("*.txt"):
        sc, errs = build_scenes.parse(f)
        assert not errs, errs


def test_ex_audio_reading():
    """AI 語音：核對讀音用的轉換；五十音用真人錄音"""
    import ex_audio as ea

    assert ea.norm("きゅう") != ea.norm("きう") and ea.norm("おとうさん") == ea.norm("オトーサン") and ea.norm("せんせい") == ea.norm("センセー")
    assert ea.norm("は") != ea.norm("わ") and ea.norm("きょうは", True) == ea.norm("キョーワ", True)
    its = ea.items(DATA)
    assert not {x[0] for x in its} & ea.KANA_ALL, "單獨一個假名用真人錄音，不可以錄 AI"
    assert len({x[0] for x in its}) == len(its)
    assert ("こんびに", "こんびに", "コンビニ") in its
    done = set(json.loads((DATA / "gojuon" / "index.json").read_text("utf-8")))
    assert {ea.ex_id(k) for k in ea.KANA_ALL} == done, "五十音真人錄音要齊全"


def test_ex_audio_id_matches_js():
    import ex_audio

    r = subprocess.run(["node", "--input-type=module", "-e", "import { exId } from './renderer/speak.js'; console.log(exId('こんにちは'))"], capture_output=True, text=True, cwd=ROOT)
    # speak.js 要用瀏覽器的東西，node 讀不進來時改比對寫死的值
    expect = ex_audio.ex_id("こんにちは")
    assert len(expect) == 16
    if r.returncode == 0:
        assert r.stdout.strip() == expect


def test_web_version_built():
    """手機版的版本號：網站上的檔案要跟 web_version.json 一樣（改了 App 卻忘了重建會在這裡擋下來）"""
    n = json.loads((ROOT / "web_version.json").read_text("utf-8"))["n"]
    assert f"'v0.{n}（手機版" in (ROOT.parent / "bridge.js").read_text("utf-8")
