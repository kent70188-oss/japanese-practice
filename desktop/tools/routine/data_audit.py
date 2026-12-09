"""例行檢查：資料完整性。用法：python3 data_audit.py <data 資料夾>
檢查字典分檔、N5 單字表、教學、例句（簡體字、假名注音標記是否正確）。有問題的行開頭是 ⚠。"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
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
        for jp, z in v:
            nex += 1
            if not RUBY_OK.match(jp):
                warn(f"例句注音標記不對（{k}）：{jp}")
            s = simplified_chars(z)
            if s:
                warn(f"例句翻譯有簡體字（{k}）：{z}")
print(f"字典例句 {nex} 句")
print("資料完整性：", "全部 OK" if not bad else f"{bad} 個問題")
