"""五十音的真人錄音：聲優 あみたろ「UTAU音源・小春音アミ 単独音3.00」的 E4（中音），放在 data/gojuon/。
AI 唸單獨一個音很不自然（換過三次聲音，使用者都聽出來怪），所以改用真人錄音。
規約 https://amitaro.net/utau/licence01.html ：可以放進 App、加工後可以再散布（要放連結）、要標示名字。不可以做成聲音素材包。
音檔下載：https://amitaro.net/utau/ongen-list_01tan300.html （解壓縮後指到「小春音アミ」資料夾）
「FUN Japanese Learning」的假名錄音（Hugging Face 的 kana-sounds）不可以用：原作者明文禁止放進 App。
用法：python tools/kana_voice.py <小春音アミ資料夾> ../data  （需要 numpy、ffmpeg）
"""
import json
import pathlib
import subprocess
import sys
import wave

import numpy as np

from ex_audio import KANA, YOON, ex_id, kata

HOLD = 0.42  # 從聲音出來算起留幾秒；原本是唱歌用的長音
SAME = {"ぢ": "じ", "づ": "ず"}  # 現代日文發音相同，原音源沒有另外錄


def cook(path):
    """剪掉前後空白、尾巴自然淡出、調到一樣大聲"""
    with wave.open(str(path)) as w:
        sr, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
        assert w.getnchannels() == 1 and w.getsampwidth() == 2, path
    x = x - x.mean()
    n = sr // 100
    r = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, len(x) - n, n)])
    on = np.where(r > 0.03 * r.max())[0]
    loud = int(np.where(r > 0.35 * r.max())[0][0]) * n
    x = x[max(0, (on[0] - 3) * n):min(len(x), (on[-1] + 2) * n, int(loud + HOLD * sr))].copy()
    f = min(int(0.14 * sr), len(x) // 2)
    x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    x[:n] *= np.linspace(0, 1, n)
    x = np.concatenate([x, np.zeros(int(0.08 * sr))])
    # 用「聽起來多大聲」對齊（不是最高點），最高點不超過 90%
    r = np.sqrt(np.convolve(x ** 2, np.ones(n * 5) / (n * 5), "same")).max()
    return x * min(0.22 / r, 0.9 / np.abs(x).max()), sr


def main():
    src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]) / "gojuon"
    out.mkdir(parents=True, exist_ok=True)
    ids = []
    for k in list(KANA) + YOON:
        x, sr = cook(src / "E4" / f"{SAME.get(k, k)}_E4.wav")
        for t in {k, kata(k)}:
            ids.append(ex_id(t))
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-", "-b:a", "96k", str(out / f"{ids[-1]}.mp3")],
                           input=(x * 32767).astype(np.int16).tobytes(), check=True)
    (out / "index.json").write_text(json.dumps(sorted(ids)))
    print(f"五十音真人錄音 {len(ids)} 個")


if __name__ == "__main__":
    main()
