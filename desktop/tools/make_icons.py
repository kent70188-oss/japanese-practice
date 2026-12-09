"""產生 App 圖示（紅底白字「あ」）。用法：python tools/make_icons.py"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"


def icon(size):
    im = Image.new("RGB", (size, size), (200, 66, 59))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, int(size * 0.62), index=0)  # index 0 = JP
    box = d.textbbox((0, 0), "あ", font=f)
    w, h = box[2] - box[0], box[3] - box[1]
    d.text(((size - w) / 2 - box[0], (size - h) / 2 - box[1]), "あ", font=f, fill=(255, 255, 255))
    return im


out = ROOT / "icons"
out.mkdir(exist_ok=True)
for s in (180, 192, 512):
    icon(s).save(out / f"icon-{s}.png")
icon(256).save(ROOT / "icon.ico", sizes=[(16, 16), (32, 32), (48, 48), (256, 256)])
print("ok")
