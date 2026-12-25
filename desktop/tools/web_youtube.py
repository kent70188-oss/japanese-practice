"""日文影片：抓官方 YouTube 頻道的最新影片清單（YouTube 官方公開的頻道 RSS），標題翻成中文，存成 data/videos-yt.json。
App 用 YouTube 官方嵌入播放器播放（youtube-nocookie.com），不下載、不轉存影片。
做法跟英文練習的 web_youtube.py 一樣。用法：python web_youtube.py <data 資料夾>"""
import json
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

# id、名稱、頻道（UC 開頭的 ID 或 @帳號）、頻道名稱一定要含的字（防止 @帳號對到別的頻道）、程度、說明（自己寫的）
CHANNELS = [
    ("yt-cij", "にほんごのじかん（Nihongo no Jikan）", "@nihongo-no-jikan", "Nihongo no Jikan|にほんごのじかん", "零基礎～中級",
     "Yuki 老師用慢慢的簡單日文講日本文化、生活、民間故事、遊戲、料理，影片從完全初學者到高級都有。"),
    ("yt-mori", "日本語の森", "UCVx6RFaEAg46xfAsD2zz16w", "日本語の森", "初級～高級",
     "日本老師用日文講文法和 JLPT 考題，影片有日文字幕，N5～N1 都有。"),
    ("yt-easy", "EASY JAPANESE PODCAST", "@EasyJapanese", "Easy Japanese", "中級（約 N3）",
     "Masa 和 Asami 用自然的日文聊日常話題和常用說法，影片有日文字幕。"),
    ("yt-asami", "Japanese Immersion with Asami", "UCIciBLpZ6BP2XNYTFXb6eRQ", "Asami", "零基礎～初中級",
     "全程用慢慢的日文講，有圖片和動作幫忙理解，適合剛開始聽日文的人。"),
    ("yt-onoma", "Onomappu", "@onomappu", "Onomappu", "初中級",
     "用簡單日文聊日本生活、文化和擬聲語，有日文字幕。"),
    ("yt-shun", "Japanese with Shun", "UCu6sZrHyl4hSS2PvlUo2XZA,@JapanesewithShun", "Shun", "初級～初中級",
     "Shun 用初級文法（大約 N5～N4）慢慢講日本的日常生活和文化，也有跟朋友的對話。"),
    ("yt-tanaka", "Learn Japanese with Tanaka san", "UCvryaJCRHcTVjOC_DcuYxGg,@japanese_tanakasan", "Tanaka", "零基礎～初級",
     "小壽司「田中さん」用慢慢的日文講日常生活和日本文化，畫面可愛、字幕清楚，適合剛開始聽日文。"),
    ("yt-haru", "Haru no Nihongo", "UCauyM-A8JIJ9NQcw5_jF00Q,@harunonihongo", "Haru", "初級～高級",
     "Haru 老師用自然但清楚的日文聊日常話題、日本生活，也有給學習者的會話練習。"),
    ("yt-yuyu", "YUYU NIHONGO", "UC8dWfySP_cKDMFj6aFfQbFA", "YUYU", "中級～高級",
     "YUYU 全程用日文聊各種主題（生活、旅行、夢想），是長篇的聽力練習，適合聽得懂一些之後挑戰。"),
    ("yt-megumi", "Megumi めぐみ（Easy Japanese Listening）", "@megumi.japanese", "Megumi|めぐみ", "初級～中級",
     "Megumi 用輕鬆、清楚的日文介紹日本的季節活動和生活用語（例如車站會用到的日文）。"),
    ("yt-hana", "Japanese Podcast with Hana", "UCqRoGBcr5fESDTUf5n8kw4Q,@japanesepodcasthana", "Hana", "中級",
     "Hana 用帶一點關西腔的真實日文聊日本習慣和每月新聞，跟聽力頁的同名節目是同一位。"),
    ("yt-hiyori", "Nihongo Hiyori", "@nihongohiyori", "Hiyori|日和", "中級",
     "日和用親切的日文聊日本文化、常用說法和自己的經驗，跟聽力頁的同名節目是同一位。"),
    ("yt-akane", "あかね的日本語教室", "UCh-GhnQ7qDQmS6Bz3pGc1Mw,@Akane-JapaneseClass", "あかね", "初中級～高級",
     "日文老師あかね全程用日文講日文學習、日本生活和旅行，字幕有日文和假名注音；跟聽力頁的「あかね的日本語教室 Podcast」是同一位。"),
    ("yt-japasuta", "じゃぱすた（Let's study Japanese）", "UCq62LsItH2ADzfT4dnjtVIA,@japasuta", "じゃぱすた", "初級～中級",
     "日文老師まな全程用日文教 JLPT 文法、工作上用的日文和日常自然的說法。"),
    ("yt-teppei", "Nihongo con Teppei", "UCH88l3_ltyJm67gAFzDFNRw,@nihongoconteppei", "Teppei", "初級～中級",
     "鐵平老師用日文聊日常話題，跟聽力頁的「Nihongo con Teppei」是同一位（頻道說明連到同一個 Patreon）。"),
    ("yt-sayurisaying", "Sayuri Saying", "UCqMY-cp1He6IAi1cIz-gX1g,@SayuriSaying", "Sayuri", "初級～中級",
     "日文老師 Sayuri 和朋友用日文聊天，示範日常生活的對話。"),
    ("yt-fumi", "Speak Japanese Naturally（Fumi）", "UCSbH_BPR_AoARW6RDYLlLog,@SpeakJapaneseNaturally", "Speak Japanese Naturally", "中級",
     "Fumi 邊在日本各地散步邊用自然的日文聊天，可以順便看日本街景。"),
    ("yt-fuji", "FujiのJapanese Podcast", "UCYplMQuf0KfXROLzagRadDA", "Fuji", "初級～中級",
     "跟聽力頁的「FujiのJapanese Podcast」是同一個節目（Podcast 說明裡附的官方頻道），影片版有字幕。"),
    ("yt-miwa", "日本語のいろいろな聴解練習（みわ）", "UCx2-LKQ1hccKBpxUCaiH3xw,@japanese_listening_practice", "聴解練習", "中級",
     "跟聽力頁的「5分でわかる日本語」是同一位老師みわ（Podcast 每集說明附的官方影片），影片有字幕。"),
    ("yt-neochi", "深夜の寝落ちラジオ（Neochi Podcast）", "UCF990v1fxnPFqSrLEIZit7w,@neochi_podcast", "寝落ちラジオ", "中級",
     "跟聽力頁的「深夜の寝落ちラジオ」是同一個節目（Podcast 說明寫的官方 YouTube），有時也有直播。"),
    ("yt-sally", "Learn Japanese with Sally", "UCLfAq3NOUq9K4DG5DbcQ49g,@LearnJapanesewithSally", "Sally", "初級～中級",
     "跟聽力頁的「Learn Japanese with Sally」是同一位老師（Podcast 說明附的官方頻道），用慢速日文聊日常。"),
    ("yt-sakura", "Let's nihonGo! with Sakura sensei", "UCQ0oGqRJ2MibAHyy07JkDsg,@japaneselessons_sakurasensei", "Sakura", "N5～N4",
     "跟聽力頁的「Learn Japanese with Sakura!」是同一位老師（Podcast 說明附的官方頻道），適合初學者。"),
    ("yt-chiaki", "Chiaki's Nihongo Café", "UCTJDmVhTMm3Z8u60twzIQOw,@chiaki.nihongo", "Chiaki", "初中級",
     "跟聽力頁的「Chiaki's Nihongo Café」是同一位老師（Podcast 說明附的官方頻道）。"),
    ("yt-kotsukotsu", "Kotsu kotsu Nihongo（Noriko）", "UCTogTfvAp2KrCW2-9vuoFpQ,@kotsukotsunihongo", "Kotsu", "中級",
     "跟聽力頁的「Learn Japanese with Noriko」是同一位老師（Podcast 說明附的官方頻道）。"),
    ("yt-kozy", "Kozysensei", "UCnj9uTfYLaTdplAIdB-6ihQ,@kozysensei", "Kozy", "初級",
     "跟聽力頁的「Kozysensei No Nihongo Room」是同一位老師（Podcast 說明附的官方頻道）。"),
    ("yt-serika", "Serika's Japanese", "UCzWMHv0oloQ1nCtxAH_qJ0Q,@Serikasjapanese", "Serika", "N4～N3",
     "跟聽力頁的 Serika 節目是同一位老師（Podcast 說明附的官方頻道）。"),
    ("yt-studylab", "Japanese study lab（Mayu）", "UC-2ejTRtCtmA8cwvZrBr4BA,@Japanesestudylab", "studylab", "N5～N4",
     "跟聽力頁的「Japanese Study Lab Podcast」是同一位老師 Mayu（Podcast 說明附的官方頻道）。"),
    ("yt-momoko", "Momoko To Nihongo", "UCSSL66s6YkqRym3VD5cnbhA", "Momoko", "初中級",
     "跟聽力頁的「Momoko To Nihongo（あさラジオ）」是同一位老師（Podcast 說明附的官方頻道）。"),
    ("yt-easychat", "Easy Japanese Chat", "UC9UzCqld8aIT6HCQOYdzRnA", "Easy Japanese Chat", "N4～N3",
     "跟聽力頁的「Easy Japanese Chat」是同一個節目（Podcast 說明附的官方頻道）。"),
    ("yt-nana", "ななせんせい（Nana Sensei Japanese）", "UC0nVF8reTBdrsx0NTKiaR8Q,@nanasensei_japanese", "Nana", "N5～N4",
     "跟聽力頁的「ななせんせい | Nana Sensei Japanese」是同一位老師（Podcast 說明附的官方頻道）。"),
    ("yt-mslow", "Slow Japanese with M sensei", "UCLyqJHv178KquzB-oWPp7RA,@SlowJapanese", "Slow Japanese", "初級",
     "跟聽力頁的「ゆっくり日本語ポッドキャスト（Slow Japanese Podcast）」是同一位老師（Podcast 說明附的官方頻道），用慢速日文說話。"),
    ("yt-keisuke", "Keisuke Real Japanese Podcast", "UC_oxp4uQA1ShxPDpcrMhvpw", "Keisuke", "N4～N3",
     "跟聽力頁的「Keisuke Real Japanese Podcast」是同一個節目（Podcast 說明附的官方頻道）。"),
    ("yt-ken", "KEN | Insight Japanese", "UC9Jqf2w8CRnWKu1ATCBH9hA,@Keninsightjapanese", "KEN", "N3～N2",
     "跟聽力頁的「KEN | Insight Japanese」是同一位主持人（Podcast 說明附的官方頻道）。"),
    ("yt-megumi-daily", "Megumi’s Daily Japanese adventures", "UCYqj2mIshbtyb9BaWMPnXCA,@MegumisDailyJapaneseAdventures", "Megumi", "初中級",
     "跟聽力頁的「Japanese Culture & Travel Podcast｜Megumi」是同一位老師（Podcast 說明附的官方頻道），拍日本生活和旅遊。"),
    ("yt-dekita", "NihongoDekita with Sayaka", "UC7ETROycjsuo49xkneiX6MA,@NihongoDekita", "NihongoDekita", "N3～N2",
     "跟聽力頁的「NihongoDekita Podcast」是同一位老師 Sayaka（Podcast 說明附的官方頻道）。"),
    ("yt-jfiles", "J-Files: Learn Japanese with Stories", "UCOsXLaYGs707mlLuuUdupBw", "J-Files", "初中級",
     "跟聽力頁的「J-Files: Learn Japanese with Stories」是同一個節目（Podcast 說明附的官方頻道），用日文說故事。"),
]
ZV = 3  # 標題翻譯的版本：翻譯方式改了就加 1，全部重翻
NAMES = re.compile(r"日本語の森|EASY JAPANESE PODCAST|Onomappu|Japanese Immersion with Asami|Japanese with Shun|Learn Japanese with Tanaka san|Haru no Nihongo|YUYU NIHONGO|Megumi|Japanese Podcast with Hana|Nihongo Hiyori|あかね的日本語教室", re.I)


def clean_title(t):
    """翻譯前先拿掉 #標籤、頻道名稱、「字幕｜」這種標示，只翻真正的標題"""
    s = re.sub(r"#(?![0-9]+(?:\s|$))\S+", " ", t)
    s = NAMES.sub(" ", s)
    s = re.sub(r"^\s*[【\[]?(字幕|日本語字幕|Subtitles?)[】\]]?\s*[｜|/:：]?", "", s, flags=re.I)
    s = re.sub(r"\s*[｜|/]\s*$", "", s.strip())
    s = re.sub(r"^\s*[｜|/]\s*", "", s)
    return re.sub(r"\s{2,}", " ", s).strip() or t


NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "media": "http://search.yahoo.com/mrss/"}
UA = {"User-Agent": "Mozilla/5.0 (japanese-practice; +https://github.com/kent70188-oss/japanese-practice)", "Accept-Language": "ja"}


def get(url):
    # YouTube 偶爾會對 GitHub 的機器回 503／429，等一下再試，最多 3 次
    import time
    import urllib.error
    for wait in (0, 8, 25):
        time.sleep(wait)
        req = urllib.request.Request(url, headers=UA)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 503) or wait == 25:
                raise


def channel_id(spec):
    if spec.startswith("UC"):
        return spec
    try:
        html = get(f"https://www.youtube.com/{spec}")
    except Exception:  # noqa: BLE001  有些 @帳號要加 /videos 才打得開
        html = get(f"https://www.youtube.com/{spec}/videos")
    # 只看頁面本身的頻道（canonical、externalId），頁面上推薦的其他頻道 ID 不能拿來用
    m = (re.search(r'<link rel="canonical" href="https://www\.youtube\.com/channel/(UC[\w-]{22})"', html)
         or re.search(r'"externalId":"(UC[\w-]{22})"', html))
    if not m:
        raise ValueError(f"找不到 {spec} 的頻道 ID")
    return m.group(1)



def fetch(spec, must):
    if "," in spec:  # 幾個可能的帳號，依序試
        err = None
        for s in spec.split(","):
            try:
                return fetch(s, must)
            except Exception as e:  # noqa: BLE001
                err = e
        raise err
    cid = channel_id(spec)
    root = ET.fromstring(get(f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}"))
    title = root.findtext("a:title", "", NS)
    if not any(m.lower() in title.lower() for m in must.split("|")):
        raise ValueError(f"頻道名稱是「{title}」，不是「{must}」，可能找錯頻道")
    out = []
    for e in root.findall("a:entry", NS):
        vid = e.findtext("yt:videoId", "", NS)
        t = e.findtext("a:title", "", NS)
        if not vid or not t or "#shorts" in t.lower():
            continue
        out.append({"id": vid, "title": t, "date": e.findtext("a:published", "", NS)[:10]})
    return cid, out


def main(data):
    f = Path(data) / "videos-yt.json"
    old = json.loads(f.read_text("utf-8")) if f.exists() else {}
    old_ch = {c["id"]: c for c in old.get("channels", [])}
    chans, used = [], {}
    for cid_, name, spec, must, level, desc in CHANNELS:
        try:
            ytid, vids = fetch(spec, must)
            if ytid in used:
                raise ValueError(f"頻道 ID 跟「{used[ytid]}」重複，可能找錯頻道")
            used[ytid] = name
            if not vids:
                raise ValueError("頻道沒有影片")
            # 留住以前抓過的影片（RSS 只有最新 15 支），最多 40 支；已經翻好的中文標題沿用
            prev = {v["id"]: v for v in old_ch.get(cid_, {}).get("videos", [])}
            for v in vids:
                pv = prev.get(v["id"], {})
                if pv.get("title") == v["title"] and pv.get("zh") and pv.get("zv") == ZV:
                    v["zh"], v["zv"] = pv["zh"], ZV
            seen = {v["id"] for v in vids}
            vids = (vids + [v for v in prev.values() if v["id"] not in seen])[:40]
            print(f"{name}：{len(vids)} 支")
        except Exception as e:  # noqa: BLE001
            print(f"{name}：抓不到（{e}），沿用上次的清單")
            ytid, vids = old_ch.get(cid_, {}).get("yt", ""), old_ch.get(cid_, {}).get("videos", [])
        chans.append({"id": cid_, "name": name, "yt": ytid, "level": level, "desc": desc, "videos": vids})
        time.sleep(1)
    need = [v for c in chans for v in c["videos"] if not v.get("zh") or v.get("zv") != ZV]
    if need:
        try:
            from podcast_build import zh_titles
            # 【～ばこそ】這種括號裡的日文文法、單字照抄，不要翻（翻了會變成音譯）
            srcs, keeps = [], []
            for v in need:
                s = clean_title(v["title"])
                ks = [m for m in re.findall(r"【([^】]+)】", s) if re.search(r"[ぁ-んァ-ン～〜]", m)]
                for k, m in enumerate(ks, 51):
                    s = s.replace(f"【{m}】", f"[{k}]", 1)
                srcs.append(s)
                keeps.append(ks)
            for v, ks, z in zip(need, keeps, zh_titles(srcs)):
                for k, m in enumerate(ks, 51):
                    for a, b in (("[", "]"), ("［", "］"), ("【", "】")):
                        z = z.replace(f"{a}{k}{b}", f"【{m}】")
                if z:
                    v["zh"], v["zv"] = z, ZV
        except Exception as e:  # noqa: BLE001
            print(f"標題翻譯失敗（{e}），下次再翻")
    f.write_text(json.dumps({"updated": time.strftime("%Y-%m-%d %H:%M"), "channels": chans}, ensure_ascii=False, separators=(",", ":")), "utf-8")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data")
