"""日文練習 — 電腦版主程式（執行：python app.py）"""
import sys
import webbrowser
from pathlib import Path

from core.backend import Backend, data_dir
from core.version import APP_NAME, VERSION


def resource_dir():
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))


class Api:
    """畫面（JavaScript）可以呼叫的功能。底線開頭的不會公開。"""

    def __init__(self):
        self._b = Backend(data_dir())
        self._window = None

    def get_app_info(self):
        return {"name": APP_NAME, "version": f"v{VERSION}（電腦版）"}

    def get_data(self, path):
        return self._b.get_data(path)

    def kv_get(self, name):
        return self._b.kv_get(name)

    def kv_set(self, name, value):
        return self._b.kv_set(name, value)

    def backup_data(self):
        return self._b.backup_data()

    def import_backup_data(self, d):
        return self._b.import_backup_data(d)

    def save_file(self, name, text):
        import webview

        r = self._window.create_file_dialog(webview.SAVE_DIALOG, save_filename=name)
        if not r:
            return False
        Path(r if isinstance(r, str) else r[0]).write_text(text, "utf-8")
        return True

    def open_external(self, url):
        if str(url).startswith("https://"):
            webbrowser.open(url)


def main():
    import webview

    api = Api()
    win = webview.create_window(f"{APP_NAME} v{VERSION}", str(resource_dir() / "renderer" / "index.html"), js_api=api, width=1180, height=820, min_size=(420, 560))
    api._window = win
    webview.start(http_server=True)


if __name__ == "__main__":
    main()
