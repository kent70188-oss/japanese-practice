"""電腦版的後端：讀 App 內建資料（data/）、存自己的紀錄、備份。

紀錄存在使用者資料夾（Windows：%APPDATA%\\日文練習），一個名稱一個 JSON 檔。
備份格式跟手機版相同：{"app": "japanese-practice", "version", "ls": {"jp-名稱": "JSON 字串"}}，可以互相匯入。
雲端備份的設定（cloud，含權杖）只存在這台電腦，不會放進備份檔。
"""
import json
import os
import re
import sys
from pathlib import Path

from .version import VERSION

APP_ID = "japanese-practice"
# 不放進備份檔：雲端備份設定（含權杖）、手機版離線下載的紀錄（舊的手機備份檔裡可能有，電腦用不到）
DEVICE_ONLY = {"cloud", "offline-have", "offline-dictver", "offline-blocked"}
NAME_OK = re.compile(r"^[\w.-]{1,64}$")


def default_root():
    base = os.environ.get("APPDATA") or (Path.home() / ".local" / "share")
    return Path(base) / "日文練習"


class Backend:
    def __init__(self, data_dir, root=None):
        self.data_dir = Path(data_dir).resolve()
        self.root = Path(root or default_root())
        self.root.mkdir(parents=True, exist_ok=True)

    # App 內建資料
    def get_data(self, path):
        p = (self.data_dir / path).resolve()
        if self.data_dir not in p.parents or not p.is_file():
            return None
        return json.loads(p.read_text("utf-8"))

    # 自己的紀錄
    def _file(self, name):
        if not NAME_OK.match(name):
            raise ValueError("名稱不對")
        return self.root / f"kv-{name}.json"

    def kv_get(self, name):
        f = self._file(name)
        if not f.exists():
            return None
        try:
            return json.loads(f.read_text("utf-8"))
        except ValueError:
            return None

    def kv_set(self, name, value):
        f = self._file(name)
        tmp = f.with_suffix(".tmp")
        tmp.write_text(json.dumps(value, ensure_ascii=False), "utf-8")
        tmp.replace(f)  # 先寫暫存檔再換，寫到一半當機也不會壞掉
        return True

    def backup_data(self):
        ls = {}
        for f in sorted(self.root.glob("kv-*.json")):
            name = f.stem[3:]
            if name in DEVICE_ONLY:
                continue
            ls["jp-" + name] = f.read_text("utf-8")
        return {"app": APP_ID, "version": VERSION, "ls": ls}

    def import_backup_data(self, d):
        if not isinstance(d, dict) or d.get("app") != APP_ID or not isinstance(d.get("ls"), dict):
            raise ValueError("這不是日文練習的備份檔")
        # 先把備份全部讀懂再刪舊紀錄：備份檔壞掉時，原本的紀錄才不會不見
        new = {}
        for k, v in d["ls"].items():
            name = k[3:] if k.startswith("jp-") else k
            if name not in DEVICE_ONLY and NAME_OK.match(name):
                new[name] = json.loads(v) if isinstance(v, str) else v
        for f in self.root.glob("kv-*.json"):
            if f.stem[3:] not in DEVICE_ONLY:
                f.unlink()
        for name, v in new.items():
            self.kv_set(name, v)
        return True


def data_dir():
    """打包後 data 在程式旁邊；開發時在倉庫根目錄。"""
    here = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[1]))
    for p in (here / "data", here.parent / "data"):
        if p.is_dir():
            return p
    return here / "data"
