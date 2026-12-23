"""例句和單字的 AI 語音（VOICEVOX:波音リツ）。五十音不在這裡：用真人錄音，見 kana_voice.py。
2026-12-23 以前用 Kokoro（放在 data/exsay/），唸單獨一個音會唸壞、尾巴有雜音，所以全部改用專做日文的 VOICEVOX 重錄，放在 data/say/。
App 先找 data/say/，還沒重錄到的才用 data/exsay/ 的舊檔（換資料夾是因為手機已經存了同檔名的舊聲音）。
在 GitHub Actions 跑（.github/workflows/ex-audio.yml），錄成 data/say/<編號>.mp3，index.json 記錄已經錄好的編號。
編號 = 文字（去掉注音標記）UTF-8 的 FNV-1a 64 位元雜湊，App 的 speak.js exId() 算法一樣。
要錄的（照順序）：
  1. N5 單字、場景單字（檔案用假名讀音編號；拿漢字寫法去查重音，唸法一定要跟讀音一樣）
  2. 教學例句、情境對話、場景單字的例句
  3. 字典：N5 單字的例句、所有常用字的讀音
唸出來的假名會跟資料裡標的讀音核對：不一樣（例如「は」被當成助詞唸成「わ」）就改用假名錄。
有時間限制：錄到時間就先存檔離開，下次從沒錄過的繼續。
用法：python desktop/tools/ex_audio.py data [--check] [--minutes 50] [--max 3700]
VOICEVOX 的檔案放在環境變數 VOICEVOX_DIR（下載網址見 ex-audio.yml）。
"""
import array
import io
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import wave

STYLE = 9  # 波音リツ（ノーマル）
VVM = "3.vvm"  # 這個聲音在哪個模型檔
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


KANA_ALL = {x for k in list(KANA) + YOON for x in (k, kata(k))}


def reading(s):
    return RUBY.sub(lambda m: m[0][1:-1].split("|", 1)[1], s or "").strip()


ROWS = {"ア": "アァカガサザタダナハバパマヤャラワヮ", "イ": "イィキギシジチヂニヒビピミリ", "ウ": "ウゥクグスズツヅヌフブプムユュルヴ",
        "エ": "エェケゲセゼテデネヘベペメレ", "オ": "オォコゴソゾトドノホボポモヨョロヲ"}
VOWEL = {c: v for v, cs in ROWS.items() for c in cs}


def norm(s, loose=False):
    """假名 → 比對用的發音（長音、を／お、ぢ／じ、づ／ず 視為一樣）。loose：助詞 は＝わ、へ＝え"""
    out = ""
    for c in kata(s):
        if not ("ァ" <= c <= "ヶ" or c == "ー"):
            continue
        c = {"ヲ": "オ", "ヂ": "ジ", "ヅ": "ズ"}.get(c, c)
        if loose:
            c = {"ハ": "ワ", "ヘ": "エ"}.get(c, c)
        v = VOWEL.get(out[-1:], "")
        if c == "ー" or (c == "ウ" and v == "オ") or (c == "イ" and v == "エ"):
            c = v
        out += c
    return out


def items(data):
    """依優先順序回傳要錄的 (文字, 讀音, 漢字寫法)；檔名用文字算（單獨一個假名用真人錄音，不錄）"""
    out = [(w["r"], w["r"], w["w"]) for w in load(data / "n5.json", [])]
    scenes = load(data / "scenes.json", {"scenes": []})["scenes"]
    out += [(w["r"], w["r"], w["w"]) for sc in scenes for w in sc["words"]]
    sent = [jp for l in load(data / "lessons.json", {"lessons": []})["lessons"] for jp, _ in l["ex"]]
    sent += [s["ja"] for d in load(data / "dialogs.json", {"dialogs": []})["dialogs"] for s in d["steps"]]
    sent += [w["ex"] for sc in scenes for w in sc["words"]]
    out += [(plain(s), reading(s), "") for s in sorted(sent, key=lambda s: len(plain(s)))]
    n5 = {w["w"] for w in load(data / "n5.json", [])}
    for f in sorted((data / "ex").glob("*.json")):
        out += [(plain(x[0]), reading(x[0]), "") for k, v in load(f, {}).items() if k in n5 for x in v]
    words = {}
    for f in sorted((data / "dict").glob("*.json")):
        for lst in load(f, {}).values():
            for e in lst:
                if e.get("c") and e["r"]:
                    words.setdefault(e["r"][0], (e["k"] or [""])[0])
    out += [(r, r, words[r]) for r in sorted(words, key=lambda r: (len(r), r))]
    uniq = {}
    for t, r, w in out:
        if t.strip() and t.strip() not in KANA_ALL:
            uniq.setdefault(t.strip(), (t.strip(), r, w))
    return list(uniq.values())


_syn = None


def synth():
    global _syn
    if _syn is None:
        from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

        v = pathlib.Path(os.environ["VOICEVOX_DIR"])
        ort = Onnxruntime.load_once(filename=str(next(v.glob("voicevox_onnxruntime*/lib/libvoicevox_onnxruntime.so*"))))
        _syn = Synthesizer(ort, OpenJtalk(str(next(v.glob("open_jtalk_dic*/")))), acceleration_mode="CPU", cpu_num_threads=1)
        with VoiceModelFile.open(str(v / VVM)) as m:
            _syn.load_voice_model(m)
    return _syn


def moras(q):
    return "".join(m.text for ph in q.accent_phrases for m in ph.moras)


def query(text, read, word):
    """回傳（唸法, 有沒有跟讀音一致）"""
    s = synth()
    is_word = text == read and not re.search(r"[^ぁ-ゖァ-ヶー]", text)
    sure = not re.search(r"[A-Za-zＡ-Ｚａ-ｚ0-9０-９一-龯々]", read)  # 讀音裡還有英文、數字、漢字：沒辦法核對
    want = norm(read, not is_word)
    hira = "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text) if is_word else ""
    for cand in dict.fromkeys(x for x in (word, text, read, hira) if x):
        try:
            q = s.create_audio_query(cand, STYLE)
        except Exception:  # noqa: BLE001  冷僻的漢字寫法讀不出來：換下一種寫法
            continue
        if not sure or norm(moras(q), not is_word) == want:
            return q, True
    if is_word:
        k = ""
        for c in kata(text):  # 這種寫法不認得「ー」，換成前一個音的母音
            k += VOWEL.get(k[-1:], "") if c == "ー" else c
        try:
            return s.create_audio_query_from_kana(k + "'", STYLE), True
        except Exception:  # noqa: BLE001  フュ 這種音沒有假名寫法：用下面一般唸法
            pass
    return s.create_audio_query(text, STYLE), False


def fyu(q):
    """VOICEVOX 沒有「フュ」這個音，會唸成「フユ」兩拍：把フ的母音壓到幾乎沒有，聽起來就是フュ"""
    for ph in q.accent_phrases:
        for a, b in zip(ph.moras, ph.moras[1:]):
            if a.text == "フ" and b.text == "ユ":
                a.vowel, a.vowel_length, a.pitch = "U", 0.02, 0


def louder(wav):
    """每一句調到差不多大聲（最大音量 80%，最多放大 5 倍）；VOICEVOX 原本偏小聲，每個音差很多"""
    with wave.open(io.BytesIO(wav)) as f:
        par, pcm = f.getparams(), array.array("h", f.readframes(f.getnframes()))
    gain = min(5, 0.8 * 32767 / max(1, max(map(abs, pcm), default=1)))
    out = io.BytesIO()
    with wave.open(out, "wb") as f:
        f.setparams(par)
        f.writeframes(array.array("h", (int(x * gain) for x in pcm)).tobytes())
    return out.getvalue()


def record(job):
    """錄一句；回傳（編號, 錯誤訊息, 讀音不一致的句子）"""
    (text, read, word), data = job
    i = ex_id(text)
    out = pathlib.Path(data) / "say"
    tmp = out / f"_{i}.wav"
    try:
        q, same = query(text, read, word)
        if "フュ" in kata(read):
            fyu(q)
        q.speed_scale = 0.95
        q.output_sampling_rate = 24000
        tmp.write_bytes(louder(synth().synthesis(q, STYLE)))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-ac", "1", "-b:a", "40k", str(out / f"{i}.mp3")], check=True)
        return i, "", "" if same else f"{text}（標 {read}，唸 {moras(q)}）"
    except Exception as e:  # noqa: BLE001  單句失敗就跳過，App 會改用舊檔或手機語音
        return i, f"{text[:40]} {str(e)[:120]}", ""
    finally:
        tmp.unlink(missing_ok=True)


def arg(name, default):
    return float(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


def main():
    data = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else "data")
    out = data / "say"
    out.mkdir(parents=True, exist_ok=True)
    done = set(load(out / "index.json", []))

    def save():
        (out / "index.json").write_text(json.dumps(sorted(done)))

    todo = [x for x in items(data)[: int(arg("--max", 1e9))] if ex_id(x[0]) not in done]
    print(f"AI 語音：已錄 {len(done)}，還沒錄 {len(todo)}")
    if "--check" in sys.argv:
        sys.exit(0 if todo else 3)
    from multiprocessing import Pool

    end = time.time() + arg("--minutes", 50) * 60
    n = fail = diff = 0
    with Pool(os.cpu_count()) as pool:
        for i, err, odd in pool.imap_unordered(record, ((x, str(data)) for x in todo)):
            if err:
                fail += 1
                print("失敗", err)
            else:
                done.add(i)
                n += 1
            if odd:
                diff += 1
                print("讀音不一致", odd)
            if n % 200 == 0:
                save()
                print(f"… {n} 句", flush=True)
            if time.time() > end:
                pool.terminate()
                break
    for f in out.glob("_*.wav"):
        f.unlink()
    save()
    print(f"這次錄了 {n} 句（失敗 {fail}、讀音不一致 {diff}），共 {len(done)} 句")


if __name__ == "__main__":
    main()
