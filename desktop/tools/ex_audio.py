"""例句和單字的 AI 語音（日文女聲 jf_alpha，開源 Kokoro-82M，Apache-2.0；跟英文練習的 web_ex_audio.py 同一套做法）。
在 GitHub Actions 跑（.github/workflows/ex-audio.yml），錄成 data/exsay/<編號>.mp3，index.json 記錄已經錄好的編號。
編號 = 文字（去掉注音標記）UTF-8 的 FNV-1a 64 位元雜湊，App 的 speak.js exId() 算法一樣。
使用者要求 App 裡播的聲音都用 AI 語音，所以要錄的（照順序）：
  1. 五十音（平假名、片假名、拗音）
  2. N5 單字、場景單字（用假名讀音錄，避免單獨的漢字念錯）
  3. 教學例句、情境對話、場景單字的例句
  4. 字典：N5 單字的例句、所有常用字的讀音（很多，會分好幾天慢慢錄完）
字典裡不常用的字、沒錄到的句子，App 會改用手機內建的日文語音。
有時間限制：錄到時間就先存檔離開，下次從沒錄過的繼續。
用法：python desktop/tools/ex_audio.py data [--check] [--minutes 50]
"""
import json
import pathlib
import re
import subprocess
import sys
import time

VOICE = "jf_alpha"
RUBY = re.compile(r"\{([^{}|]*)\|[^{}]*\}")


def ex_id(s):
    h = 0xCBF29CE484222325
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return f"{h:016x}"


def plain(s):
    return RUBY.sub(r"\1", s or "").strip()


def load(p, default):
    try:
        return json.loads(p.read_text("utf-8"))
    except FileNotFoundError:
        return default


KANA = ("あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん"
        "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ")
YOON = [a + b for a in "きしちにひみりぎじびぴ" for b in "ゃゅょ"]


def kata(s):
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in s)


def groups(data):
    """依優先順序分組回傳要錄的文字"""
    g1 = list(KANA) + YOON
    g1 += [kata(k) for k in g1]
    g2 = [w["r"] for w in load(data / "n5.json", [])]
    for sc in load(data / "scenes.json", {"scenes": []})["scenes"]:
        g2 += [w["r"] for w in sc["words"]]
    g3 = sorted(sentences(data), key=len)
    g4 = []
    n5 = {w["w"] for w in load(data / "n5.json", [])}
    for f in sorted((data / "ex").glob("*.json")):
        for k, v in load(f, {}).items():
            if k in n5:
                g4 += [plain(x[0]) for x in v]
    readings = set()
    for f in sorted((data / "dict").glob("*.json")):
        for lst in load(f, {}).values():
            for e in lst:
                if e.get("c") and e["r"]:
                    readings.add(e["r"][0])
    g4 += sorted(readings, key=lambda r: (len(r), r))
    out, seen = [], set()
    for s in g1 + g2 + g3 + g4:
        s = s.strip()
        if s and s not in seen:
            seen.add(s)
            out.append(s)
    return out


def sentences(data):
    out = set()
    for l in load(data / "lessons.json", {"lessons": []})["lessons"]:
        out.update(plain(jp) for jp, _ in l["ex"])
    for d in load(data / "dialogs.json", {"dialogs": []})["dialogs"]:
        out.update(plain(s["ja"]) for s in d["steps"])
    for sc in load(data / "scenes.json", {"scenes": []})["scenes"]:
        for w in sc["words"]:
            out.add(plain(w["ex"]))
            out.add(w["r"])
    out.discard("")
    return out


def main():
    data = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else "data")
    minutes = float(sys.argv[sys.argv.index("--minutes") + 1]) if "--minutes" in sys.argv else 50
    out = data / "exsay"
    out.mkdir(parents=True, exist_ok=True)
    idx_p = out / "index.json"
    done = set(json.loads(idx_p.read_text())) if idx_p.exists() else set()
    todo = [s for s in groups(data) if ex_id(s) not in done]
    print(f"例句語音：已錄 {len(done)}，還沒錄 {len(todo)}")
    if "--check" in sys.argv:
        sys.exit(0 if todo else 3)
    if not todo:
        return
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline

    pipe = KPipeline(lang_code="j")
    end = time.time() + minutes * 60
    tmp = out / "_tmp.wav"
    n = fail = 0
    for s in todo:
        if time.time() > end:
            break
        i = ex_id(s)
        try:
            parts = [np.asarray(a, dtype=np.float32) for _, _, a in pipe(s, voice=VOICE, speed=0.95)]
            if not parts:
                continue
            pad = np.zeros(int(24000 * 0.15), dtype=np.float32)
            sf.write(tmp, np.concatenate([pad, *parts, pad]), 24000)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-ac", "1", "-ar", "24000", "-b:a", "24k" if len(s) < 12 else "32k", str(out / f"{i}.mp3")], check=True)
            done.add(i)
            n += 1
        except Exception as e:  # noqa: BLE001  單句失敗就跳過，App 會改用手機語音
            fail += 1
            print("失敗", s[:40], str(e)[:120])
        if n and n % 100 == 0:
            idx_p.write_text(json.dumps(sorted(done)))
            print(f"… {n} 句")
    tmp.unlink(missing_ok=True)
    idx_p.write_text(json.dumps(sorted(done)))
    print(f"這次錄了 {n} 句（失敗 {fail}），共 {len(done)} 句")


if __name__ == "__main__":
    main()
