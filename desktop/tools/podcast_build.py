"""聽力：抓 Podcast 新集數 → AI 聽寫日文逐字稿（含時間）→ 假名注音 → 翻成繁體中文。
在 GitHub Actions 每小時跑一次（.github/workflows/update.yml）。

用法：python desktop/tools/podcast_build.py <data 資料夾> [--minutes 60] [--per-show 2]

輸出：
- data/podcast/index.json：{updated, shows: [{id, title, zh, level, mins, site, eps: [{id, t, tz, d, dur, audio, tr}]}]}
  tr：0 還沒有逐字稿、1 有逐字稿、-1 整集沒有聲音（聽不到話）
- data/podcast/<節目>/<集>.json：{id, t, tz, audio, dur, lines: [{s, e, ja, zh}]}
  ja 裡的 {漢字|かな} 是注音；s、e 是這句開始、結束的秒數

聽寫用 faster-whisper 的 small 模型（多語言版，指定日文）。逐字稿是 AI 聽寫的，可能有錯字。
"""
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))
from core.translate import S, bad_zh, translate_many, tw  # noqa: E402
import names  # noqa: E402
from furigana import annotate  # noqa: E402

# 節目（都確認過 RSS 公開、適合學習者、還在更新；見 MAINTAINING.md「聽力來源」）
FEEDS = [
    {"id": "teppei", "title": "Nihongo con Teppei（初級）", "zh": "鐵平的初級日文 Podcast：每集約 5 分鐘，聊日常話題", "level": "初級", "rss": "http://nihongoconteppei.com/feed/podcast", "site": "https://nihongoconteppei.com/"},
    {"id": "sally", "title": "Learn Japanese with Sally", "zh": "日文老師 Sally：每集 3～4 分鐘的短篇", "level": "初級", "rss": "https://anchor.fm/s/105e002f8/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/sally-japanese"},
    {"id": "shun", "title": "Japanese with Shun", "zh": "N5～N4 程度，慢速清楚，約 11～16 分鐘", "level": "N5～N4", "rss": "https://feeds.redcircle.com/e8ab057c-683d-4375-a197-2dcc42d4f851", "site": "https://redcircle.com/shows/japanese-with-shun"},
    {"id": "shun-oyasumi", "title": "Oyasumi Japanese with Shun", "zh": "Shun 老師的睡前慢速日文，N5～N4", "level": "N5～N4", "rss": "https://feeds.redcircle.com/fe1d6a62-5655-4d08-8b11-8001116304ce", "site": "https://redcircle.com/shows/oyasumi-japanese-with-shun"},
    {"id": "easyjp", "title": "EASY JAPANESE PODCAST", "zh": "MASA 和 ASAMI 的生活日文，約 10 分鐘", "level": "初中級", "rss": "https://feed.podbean.com/easyjapanese/feed.xml", "site": "https://easyjapanese.podbean.com/"},
    {"id": "momoko", "title": "Momoko To Nihongo（あさラジオ）", "zh": "生活話題，約 15～18 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/14f00410/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/momoko-to-nihongo"},
    {"id": "studylab", "title": "Japanese Study Lab Podcast【N5-4】", "zh": "N5～N4 程度，每集 4～5 分鐘，配合初級課本的主題", "level": "N5～N4", "rss": "https://anchor.fm/s/11691a110/podcast/rss", "site": "https://creators.spotify.com/pod/show/japanese-study-lab"},
    {"id": "chiaki", "title": "Chiaki's Nihongo Café", "zh": "Chiaki 用簡單日文聊日本文化的「為什麼」，約 11～12 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/1050734a0/podcast/rss", "site": "https://creators.spotify.com/pod/show/chiaki-nihongo-cafe"},
    {"id": "kiki", "title": "Real Japanese Podcast with Kiki", "zh": "N4～N3，日本日常生活的口語小故事，約 10～13 分鐘，練習聽動漫日劇裡那種自然說法", "level": "N4～N3", "rss": "https://anchor.fm/s/11447d500/podcast/rss", "site": "https://creators.spotify.com/pod/show/kiki-japanese"},
    {"id": "slowjp", "title": "Slow Japanese", "zh": "合格日文老師 Akari 慢速講各種話題，初級到中級，約 10 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/6ad2a4a0/podcast/rss", "site": "https://creators.spotify.com/pod/show/slowjapanese"},
    {"id": "sidequest", "title": "サイドクエストラジオ（Side Quest Radio）", "zh": "N5～N4，慢速清楚，兩位主持人聊遊戲和新聞，約 10～11 分鐘", "level": "N5～N4", "rss": "https://anchor.fm/s/11ac13f0c/podcast/rss", "site": "https://creators.spotify.com/pod/show/sidequestradio"},
    {"id": "jfiles", "title": "J-Files: Learn Japanese with Stories", "zh": "用簡單日文說有趣的故事，N5～N2，約 14～17 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/117012710/podcast/rss", "site": "https://creators.spotify.com/pod/show/j-files"},
    {"id": "noriko", "title": "Learn Japanese with Noriko", "zh": "Noriko 老師和來賓聊天，約 20 分鐘，中級", "level": "中級", "rss": "https://anchor.fm/s/1380f800/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/japanese-with-noriko"},
    {"id": "kanami", "title": "Kanami Sensei の Nihongo: Beginners", "zh": "合格日文老師 Kanami，給完全零基礎（N5 以前）的超慢速日文，約 10 分鐘，官網有免費文字稿", "level": "初級", "rss": "https://feeds.transistor.fm/kanami-sensei-nihongo-beginners", "site": "https://www.japademy.com/japanese-listening-practice"},
    {"id": "sayuri", "title": "にほんごタイム（Learn Japanese with Sayuri）", "zh": "Sayuri 用慢速 N5 程度日文介紹日本文化、新聞和生活，約 10～13 分鐘，部落格有文字稿", "level": "初級", "rss": "https://anchor.fm/s/d9ef502c/podcast/rss", "site": "https://blog.nihongo-sayuri.com/"},
    {"id": "emi", "title": "CHOTTO NIHONGO（Easy Japanese Podcast with Emi-sensei）", "zh": "Emi 老師慢速聊日本生活（麥當勞、一個人唱 KTV、寫信），N4～N3，約 9～16 分鐘", "level": "N4～N3", "rss": "https://anchor.fm/s/fb53d094/podcast/rss", "site": "https://en-nihongo.com/podcast"},
    {"id": "storytime", "title": "Nihongo Storytime for Beginners（Noriko）", "zh": "Noriko 用簡單日文講自己的生活小故事，約 5～8 分鐘，每週更新，說明欄附內容理解小測驗", "level": "初級", "rss": "https://anchor.fm/s/830fdf4c/podcast/rss", "site": "https://learnjapanesewithnoriko.com/"},
    {"id": "kanami-n5", "title": "Kanami Sensei の Nihongo: JLPT N5", "zh": "Kanami 老師用慢速 N5 日文聊搭電車、唱 KTV、學校生活，約 9～13 分鐘", "level": "N5～N4", "rss": "https://feeds.transistor.fm/kanami-sensei-nihongo-jlpt-n5", "site": "https://www.japademy.com/japanese-listening-practice"},
    {"id": "kanami-n4", "title": "Kanami Sensei の Nihongo: JLPT N4", "zh": "Kanami 老師用 N4 程度的自然日文聊咖啡店、零食、擬聲詞，約 9～15 分鐘", "level": "N4～N3", "rss": "https://feeds.transistor.fm/kanami-sensei-nihongo-jlpt-n4", "site": "https://www.japademy.com/japanese-listening-practice"},
    {"id": "sakura", "title": "Learn Japanese with Sakura!", "zh": "Sakura 用日文聊晚上的習慣、賞花、「大丈夫」的用法，N5～N3，約 8～20 分鐘", "level": "N5～N4", "rss": "https://anchor.fm/s/1033b72f8/podcast/rss", "site": "https://resources.letsnihongojp.com/"},
    {"id": "natsuko", "title": "Natsuko-senseiのEasy Japanese Podcast", "zh": "Natsuko 老師用簡單日文聊早起還是晚睡、包包裡有什麼，約 3～6 分鐘，每集標 A1～B2 程度", "level": "初級", "rss": "https://anchor.fm/s/f5405894/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/natsuko-sensei"},
    {"id": "haru", "title": "Haru no Easy Japanese", "zh": "Haru 用 N4～N3 日文聊讀書方法、日本的冬天、寫日記，約 11～15 分鐘，每週", "level": "N4～N3", "rss": "https://anchor.fm/s/115edf380/podcast/rss", "site": "https://www.youtube.com/@harunonihongo"},
    {"id": "easychat", "title": "Easy Japanese Chat", "zh": "兩位住在海外的日本人用輕鬆的日文聊日本的求職、考大學和文化，約 6 分鐘，每週", "level": "N4～N3", "rss": "https://anchor.fm/s/114cf5c50/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/easy-japanese-chat"},
    {"id": "newseasy", "title": "News In Easy Japanese（Lingopie）", "zh": "用簡單日文念當天的國際新聞，約 3～5 分鐘，幾乎每天更新", "level": "N3～N2", "rss": "https://feeds.castos.com/241n8", "site": "https://lingopie.com/"},
    {"id": "kirin", "title": "japanese_Kirin（Slow Japanese Radio）", "zh": "Kirin 用慢速日文聊日本學校打掃、便當、社團和口語「やばい」，約 5～7 分鐘，更新很頻繁", "level": "N5～N4", "rss": "https://anchor.fm/s/108d4cda4/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/japanese-kirin"},
    {"id": "yuzu", "title": "にほんごストーリー（Learn Japanese Through Stories with Yuzu）", "zh": "Yuzu 用為學習者寫的小故事練聽力，每集標 A1～B1，約 5～9 分鐘，說明欄有完整文字稿和文法重點", "level": "初級", "rss": "https://anchor.fm/s/10013f1e0/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/yuzu-nihongo"},
    {"id": "japanesego", "title": "Japanese Go 日本語ゴー", "zh": "用日文聊運動、放鬆時間、食慾等生活話題，N3 程度，約 10～12 分鐘", "level": "N4～N3", "rss": "https://feeds.acast.com/public/shows/65ceb39bf7b2590016aef974", "site": "https://shows.acast.com/japanese-go"},
    {"id": "teppeinoriko", "title": "Japanese with Teppei and Noriko", "zh": "Teppei 和 Noriko 兩位老師用自然的日文聊天（季節、日常、日文檢定），可以聽到真實的對話節奏，約 10～20 分鐘，每週", "level": "N4～N3", "rss": "https://teppeinorikojapanese.com/feed/podcast/", "site": "https://teppeinorikojapanese.com/"},
    {"id": "studylab-n3", "title": "Japanese Study Lab【Intermediate (N3)】", "zh": "Mayu 用 N3 程度日文聊日本生活（北海道和東京的生活費、交日本朋友、住英國的經驗），約 8～12 分鐘", "level": "N3～N2", "rss": "https://anchor.fm/s/11691ea80/podcast/rss", "site": "https://japanesestudylab-mayu.my.canva.site/"},
    {"id": "keisuke", "title": "Keisuke Real Japanese Podcast", "zh": "Keisuke 用慢速、口語的日文聊自己的生活和目標，約 12～20 分鐘（一小時的長篇不收）", "level": "N4～N3", "rss": "https://anchor.fm/s/118636c6c/podcast/rss", "site": "https://www.youtube.com/channel/UC_oxp4uQA1ShxPDpcrMhvpwz", "maxmin": 25},
    {"id": "kimi", "title": "YAHHO! First Japanese with Kimi", "zh": "Kimi 用簡單日文介紹日本生活和文化（日本的聖誕節、「大丈夫」的用法、餐廳禮儀），約 10～14 分鐘，一週好幾集", "level": "初級", "rss": "https://anchor.fm/s/112951eac/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/yahho-japanese"},
    {"id": "madoka", "title": "Slow Japanese and Cozy Life with Madoka", "zh": "Madoka 用很慢的日文聊喜歡的食物、興趣、旅行，N5～N4，約 10 分鐘，每週", "level": "N5～N4", "rss": "https://anchor.fm/s/118d5e4b8/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/madoka-japanese"},
    {"id": "nihongodekita", "title": "NihongoDekita Podcast", "zh": "日本朋友之間真實的聊天、名古屋賞楓、30 歲後的改變，N3 以上，約 20～30 分鐘", "level": "N3～N2", "rss": "https://anchor.fm/s/1168d900c/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/nihongodekita", "maxmin": 35},
    {"id": "naoki", "title": "Cozykotobar: Japanese with Naoki", "zh": "Naoki 和朋友用慢速、自然的日文聊天（考 JLPT 前的建議、放假做什麼、便利商店和超市），N5～N3，約 6～8 分鐘", "level": "N5～N4", "rss": "https://anchor.fm/s/ed004ef0/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/cozykotobar"},
    {"id": "ken", "title": "KEN | Insight Japanese", "zh": "KEN 用朋友之間的常體（タメ口）聊日本社會（為什麼課本日文聽起來不自然、公所還要紙本），N3 左右，約 12～15 分鐘", "level": "N3～N2", "rss": "https://anchor.fm/s/10e739c68/podcast/rss", "site": "https://lihuto.notion.site/"},
    {"id": "bluemoon", "title": "Blue Moon Morning", "zh": "Mayumi 用輕鬆的日文閒聊生活（類比生活、夏天的回憶），約 10 分鐘，大約一個月一集", "level": "N3～N2", "rss": "https://anchor.fm/s/7a37c7e0/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/bluemoonmorning"},
    {"id": "sizuku", "title": "SIZUKUの声で聴く 優しい日本の物語", "zh": "SIZUKU 用溫柔、慢速的日文說日本民間故事和真實故事（笠地藏、鶴的報恩、忠犬八公），給初學者，約 11～13 分鐘，官網有附假名注音的文字稿", "level": "初級", "rss": "https://anchor.fm/s/11a655ebc/podcast/rss", "site": "https://sizuku.grupo.jp/"},
    {"id": "bebop-n5", "title": "JLPT N5 Vocabulary in Japanese（Bebop Teacher Radio）", "zh": "森あや老師每集用簡單的日文講一個 N5 單字（よろしく、ちょうど…）的意思和例句，約 6 分鐘", "level": "N5～N4", "rss": "https://audio.bebopjapanese.com/podcasts/jlpt-n5.xml", "site": "https://bebopjapanese.com/"},
    {"id": "bebop-n4", "title": "JLPT N4 Vocabulary in Japanese（Bebop Teacher Radio）", "zh": "森あや老師每集用簡單的日文講一個 N4 單字（さっき、逆…）的意思和例句，約 6 分鐘", "level": "N5～N4", "rss": "https://audio.bebopjapanese.com/podcasts/jlpt-n4.xml", "site": "https://bebopjapanese.com/"},
    {"id": "bebop-n3", "title": "JLPT N3 Vocabulary in Japanese（Bebop Teacher Radio）", "zh": "森あや老師每集用簡單的日文講一個 N3 單字（カバー、だます、暮らす…）的意思和例句，約 5～6 分鐘", "level": "N4～N3", "rss": "https://audio.bebopjapanese.com/podcasts/jlpt-n3.xml", "site": "https://bebopjapanese.com/"},
    {"id": "ryo", "title": "Japanese Podcast for Beginners（Japanese Coach Ryo）", "zh": "Ryo 用日文聊日本的新聞話題（職場幸福度、咖哩店漲價），約 5～10 分鐘", "level": "N4～N3", "rss": "https://anchor.fm/s/f1f54154/podcast/rss", "site": "https://japapera.studio.site"},
    {"id": "kozy", "title": "Kozysensei No Nihongo Room", "zh": "Kozy 老師給初學者介紹日本文化和說法（聖誕節用語、日本人為什麼愛泡溫泉、日本的秋天），約 10～12 分鐘", "level": "初級", "rss": "https://anchor.fm/s/100c0a6c4/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/kozysensei"},
    {"id": "serika", "title": "Serika's Japanese", "zh": "Serika 用日文聊生活和人生（保持正面的方法、跟朋友聊當媽媽的經驗），N4～N2，約 8～25 分鐘（太長的集數不收）", "level": "N4～N3", "rss": "https://anchor.fm/s/1179e493c/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/serika-japanese", "maxmin": 25},
    {"id": "nana", "title": "ななせんせい | Nana Sensei Japanese", "zh": "Nana 老師用很慢的日文（Slowly Japanese）聊約會後傳什麼訊息、課本沒教的真實用語，N5～N4（35 分鐘以上的長篇不收）", "level": "N5～N4", "rss": "https://anchor.fm/s/e7817ae4/podcast/rss", "site": "https://www.italki.com/en/teacher/8493931", "maxmin": 35},
    {"id": "meg", "title": "Meg’s Simple Japanese Podcast", "zh": "日文老師 Meg 用簡單、慢速的日文講小故事、日本人物和日常生活，N5～N3，約 4～20 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/97402954/podcast/rss", "site": "https://meg-smile.com/"},
    {"id": "misato", "title": "ゆっくり日本語ポッドキャスト（Slow Japanese Podcast）", "zh": "日文家教 Misato 很慢、很清楚地介紹日本文化（居酒屋、酒、神道和佛教、量詞），約 8～11 分鐘", "level": "初級", "rss": "https://anchor.fm/s/dc21a3a4/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/yukkuri-nihongo-pod"},
    {"id": "nozomi", "title": "のぞみのにほんご｜Japanese for Beginners", "zh": "東京的日文老師 Nozomi 每集用一個初級句型（例如〜たあとで、〜とおりに）慢慢說明和造句，約 5 分鐘", "level": "零基礎～初級", "rss": "https://anchor.fm/s/112a7c3b8/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/nonko3"},
    {"id": "akane", "title": "あかね的日本語教室 Podcast（日本語の聴解のためのPodcast）", "zh": "日文老師あかね的聽力節目：短的單字介紹和 20 多分鐘的聊天廣播，網站有文字稿", "level": "初級～中級", "rss": "https://anchor.fm/s/1fe5323c/podcast/rss", "site": "https://akanesenseijp.com/"},
    {"id": "megumi", "title": "Japanese Culture & Travel Podcast｜Megumi", "zh": "日文老師 Megumi 用日文介紹日本文化、旅遊和生活（咖哩、計程車習慣、用餐禮儀），約 8～11 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/98c776c4/podcast/rss", "site": "https://www.me-class.jp"},
    {"id": "uyo", "title": "Slow Japanese Listening Podcast（uyo）", "zh": "有 6 年教學經驗的日文老師 uyo 用慢速日文聊日常話題，約 10 分鐘", "level": "初中級", "rss": "https://rss.buzzsprout.com/2466563.rss", "site": "https://www.buzzsprout.com/2466563"},
    {"id": "fuji", "title": "FujiのJapanese Podcast", "zh": "Fuji 用自然的日文聊日本早餐、旅遊、初次見面的會話，也有常體對話練習，約 12～20 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/106882140/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/fuji6815"},
    {"id": "miwa", "title": "5分でわかる日本語（みわ）", "zh": "北海道的日文老師みわ用簡單日文解說容易搞混的文法和單字（例如「100円下がる」和「100円に下がる」），每集約 5～8 分鐘", "level": "中級", "rss": "https://anchor.fm/s/f822c9fc/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/makesenseofjapanesein5min"},
    {"id": "nippon", "title": "7つの言語にのせて 日本を世界へ（nippon.com）", "zh": "公益財團法人 nippon.com 的日籍和外籍員工用日文聊日本的時事、文化（今年的漢字、防災、世界盃），約 25～30 分鐘、大約每月一集", "level": "中級", "rss": "https://anchor.fm/s/101a95784/podcast/rss", "site": "https://foundation.nippon.com/ja/podcast/"},
    {"id": "neochi", "title": "深夜の寝落ちラジオ（Neochi Podcast）", "zh": "用輕鬆的日文聊天、回答聽眾的戀愛和生活煩惱，適合睡前聽，約 30～40 分鐘", "level": "中級", "rss": "https://anchor.fm/s/684ca8c/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/neochi-podcast"},
    {"id": "konchi", "title": "日本語を大切にしたい Slow Japanese Podcast", "zh": "こんち用很慢、很仔細的日文隨意聊生活瑣事，適合練習聽比較長的日常對話，約 25～35 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/6cbdbe8/podcast/rss", "site": "https://www.youtube.com/@ganbare.nihongo"},
    {"id": "amao", "title": "AmaoJapan やさしい日本語", "zh": "Amao 用給 N4～N3 學習者的日文，聊日本的日常生活、文化和新聞（例如搬家要不要跟鄰居打招呼），約 20 分鐘", "level": "初中級", "rss": "https://anchor.fm/s/412c0ec/podcast/rss", "site": "https://lit.link/amaojapan"},
    {"id": "hiyori", "title": "Nihongo Hiyori", "zh": "日和用親切的日文聊日本文化、常用說法和自己的經驗（例如受身形「雨に降られる」的用法），約 7～12 分鐘", "level": "中級", "rss": "https://anchor.fm/s/ec45f320/podcast/rss", "site": "https://linktr.ee/nihongohiyori"},
    {"id": "shabe", "title": "日本語でしゃべりまShow（Nihongo Talk Show）", "zh": "用自然的日文一個人聊各種主題（交朋友的方法、熱和冷、「読む」的說法），約 13～18 分鐘", "level": "中級", "rss": "https://anchor.fm/s/9fbf9b64/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/show1"},
    {"id": "hana", "title": "Japanese Podcast with Hana", "zh": "Hana 用帶一點關西腔的真實日文，聊日本的習慣（紅包、流行語）和每月新聞，約 20～30 分鐘", "level": "中級", "rss": "https://anchor.fm/s/f7f92958/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/jphana"},
    {"id": "mimi", "title": "Easy & Real Japanese Radio（やさしい日本語ラジオ）", "zh": "MIMI 用簡單的日文聊日本人的日常（季節、食物、祭典、育兒），每集只有 2～4 分鐘，很適合剛開始練聽力", "level": "初級", "rss": "https://anchor.fm/s/11794d35c/podcast/rss", "site": "https://www.mimijapanese.carrd.co"},
    {"id": "iisaku", "title": "Thinking in Japanese Podcast", "zh": "IISAKU 用慢慢的、盡量簡單的日文講各種主題（演算法、身心健康、學習方法），約 8 分鐘", "level": "初中級", "rss": "https://rss.buzzsprout.com/673871.rss", "site": "https://www.buzzsprout.com/673871"},
    {"id": "oshaberi", "title": "日本語おしゃべりラジオ（Real Japanese conversation radio）", "zh": "兩位日文老師的真實對話，聊課本學不到的日常話題（辣妹用語、興趣、今年做得好的事），約 17～30 分鐘", "level": "中級", "rss": "https://anchor.fm/s/a5e437ac/podcast/rss", "site": "https://podcasters.spotify.com/pod/show/nihongo.oshaberi.radio"},
]
KEEP = 30  # 每個節目列出最新幾集（2026-12-22 從 10 改成 30）
# 使用者說要刪掉的集數（不收、不聽寫）：集數 id → 原因
SKIP = {"903408236efd": "J-Files：幾乎全英文，語音辨識整集亂碼（使用者 2026-12-30 說刪）"}
ITUNES = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"
MODEL = "small"


BACKFILL_MAX = 12000  # 每次自動更新最多補翻幾句
TZV = 5  # 標題翻譯的做法改了就加 1，舊的標題會重翻
JA = re.compile(r"[\u3040-\u30ff\u4e00-\u9fff]")
BOILER = re.compile(r"(?i)(japanese|nihongo)\s*(podcast|listening|radio)|podcast for (beginners|listening)|listening practice|^\s*japanese\s*$")


def title_src(t):
    """標題常是「英文｜日文」或後面接節目名稱：只拿最有內容的一段來翻，避免翻成兩次一樣的句子"""
    t = re.sub(r"【[^】]*(Podcast|Listening|Japanese)[^】]*】", "", t)
    parts = [p.strip() for p in re.split(r"\s[|｜/]\s|｜", t) if p.strip()]
    parts = [p for p in parts if not BOILER.search(p)] or parts[:1]
    ja = [p for p in parts if JA.search(re.sub(r"【[^】]*】|\[[^\]]*\]", "", p))]
    s = ja[0] if ja else parts[0]
    s = re.sub(r"[（(][ぁ-んー]+[）)]", "", s)  # 立冬（りっとう）→ 立冬：括號裡的讀音不用翻
    return s.strip() or t


# 單字節目的標題「逆（ぎゃく）: conversely, or ...」：日文單字和讀音照抄，只翻後面的英文解釋
VOCAB = re.compile(r"^\s*([^\s:：（(]{1,12})[（(]([ぁ-んァ-ンー・]+)[）)]\s*[:：]\s*(.+?)\s*$")


def vocab_title(t, translate):
    m = VOCAB.match(t or "")
    if not m or JA.search(m.group(3)):
        return None
    w, r, en = m.groups()
    zh = translate(en)
    kata = re.fullmatch(r"[ァ-ンー・]+", w)
    head = w if w == r or kata else f"{w}（{r}）"
    return f"{head}：{dedupe_zh(zh)}" if zh else ""


def dedupe_zh(zh):
    """英文解釋常是兩個同義詞（a while ago, or a moment ago），翻成中文變「不久前或不久前」：重複的只留一個"""
    parts = [p.strip() for p in re.split(r"，或是|，或|或是|，|或", zh) if p.strip()]
    seen = []
    for p in parts:
        if p not in seen:
            seen.append(p)
    return "，".join(seen) if len(seen) < len(parts) else zh


KANJI_RUN = re.compile(r"[一-龯々]{2,}")
LATIN_RUN = re.compile(r"[A-Za-zÀ-ž]+(?:[ -][A-Za-zÀ-ž]+)*")


def keep_kanji(src, zh):
    """英文標題裡夾一串漢字（例如「5 Basic Kanji 行来止立歩」），翻譯常把漢字變成羅馬拼音：換回原本的漢字"""
    runs = [k for k in KANJI_RUN.findall(src) if k not in zh]
    if not runs or JA.search(re.sub(r"[一-龯々]", "", src)):
        return zh
    lat = [m for m in LATIN_RUN.finditer(zh) if m.group(0).lower() not in src.lower()]
    if len(lat) != len(runs):
        return zh
    for m, k in zip(reversed(lat), reversed(runs)):
        zh = zh[: m.start()] + k + zh[m.end():]
    return zh


def fix_no(src, zh):
    """原標題是「#1627 …」，翻譯常變成「第1627章」：改回 #1627"""
    m = re.match(r"\s*#(\d+)", src or "")
    if m:
        zh = re.sub(r"^\s*第\s*" + m.group(1) + r"\s*[章集期話回號]\s*", f"#{m.group(1)} ", zh)
    return zh

def zh_titles(titles):
    """把節目／影片標題翻成中文（單字節目標題、英文標題夾漢字都另外處理）。影片頁 web_youtube.py 也用這個"""
    out = [""] * len(titles)
    vs = [i for i, x in enumerate(titles) if VOCAB.match(x) and not JA.search(VOCAB.match(x).group(3))]
    if vs:
        for i, z in zip(vs, translate_many([VOCAB.match(titles[i]).group(3) for i in vs])):
            out[i] = vocab_title(titles[i], lambda _en, z=z: z)
    rest = [i for i in range(len(titles)) if i not in vs]
    if rest:
        src = [title_src(titles[i]) for i in rest]
        # 英文標題裡夾的漢字（例如「Learn 5 Basic Kanji 走向回入出」）先換成記號，翻完再放回去，免得被翻成別的意思
        # 只有英文標題才這樣做；整句是日文（例如「#962 昼夜逆転」）就直接翻
        runs = [KANJI_RUN.findall(s) if not JA.search(re.sub(r"[一-龯々]", "", s)) and re.search(r"[A-Za-z]{3,}", s) else [] for s in src]
        masked = [s if not r else re.sub(KANJI_RUN, lambda m, it=iter(range(1, 99)): f"[{next(it)}]", s) for s, r in zip(src, runs)]
        for i, s, r, z in zip(rest, src, runs, translate_many(masked)):
            for k, run in enumerate(r, 1):
                z = z.replace(f"[{k}]", run).replace(f"［{k}］", run).replace(f"【{k}】", run)
            out[i] = keep_kanji(s, z)
    return [fix_no(x, tw(z, convert=False)) if z else "" for x, z in zip(titles, out)]



def eid(guid):
    return hashlib.sha1(guid.encode()).hexdigest()[:12]


def secs(d):
    if not d:
        return 0
    if d.isdigit():
        return int(d)
    n = 0
    for p in d.split(":"):
        n = n * 60 + int(float(p or 0))
    return n


def https(u):
    return re.sub(r"^http://", "https://", u or "")


def fetch_feed(f):
    r = S.get(f["rss"], timeout=40)
    r.raise_for_status()
    ch = ET.fromstring(r.content).find("channel")
    eps = []
    for it in ch.findall("item"):
        enc = it.find("enclosure")
        if enc is None or not enc.get("url"):
            continue
        guid = it.findtext("guid") or enc.get("url")
        try:
            d = parsedate_to_datetime(it.findtext("pubDate")).astimezone(timezone.utc).strftime("%Y-%m-%d")
        except Exception:  # noqa: BLE001
            d = ""
        eps.append({"id": eid(guid), "t": (it.findtext("title") or "").strip(), "d": d, "dur": secs(it.findtext(ITUNES + "duration") or ""), "audio": https(enc.get("url"))})
    # 節目設定了 maxmin：太長的集數（例如一小時的特別篇）不要，聽寫太花時間、對初學者也太長
    if f.get("maxmin"):
        eps = [e for e in eps if not e["dur"] or e["dur"] <= f["maxmin"] * 60]
    eps = [e for e in eps if e["id"] not in SKIP]
    eps.sort(key=lambda e: e["d"], reverse=True)
    return eps[:KEEP]


_model = None


def transcribe(audio_url):
    """下載音檔 → 16 kHz 單聲道 → Whisper 聽寫。回傳 [(開始, 結束, 文字)]"""
    global _model
    import numpy as np

    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "a"
        with S.get(audio_url, timeout=120, stream=True) as r:
            r.raise_for_status()
            with open(src, "wb") as fp:
                for chunk in r.iter_content(1 << 16):
                    fp.write(chunk)
        raw = Path(tmp) / "a.raw"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-ac", "1", "-ar", "16000", "-f", "f32le", str(raw)], check=True)
        audio = np.fromfile(raw, dtype=np.float32)
    if _model is None:
        from faster_whisper import WhisperModel

        _model = WhisperModel(MODEL, device="cpu", compute_type="int8")
    segs, _ = _model.transcribe(audio, language="ja", vad_filter=True, beam_size=1, condition_on_previous_text=False)
    return [(round(s.start, 2), round(s.end, 2), s.text.strip()) for s in segs if s.text.strip()], len(audio) / 16000


def to_lines(segs):
    """把很短的片段併到下一句（一句至少約 1.5 秒或 8 個字），避免畫面上一堆碎句"""
    out = []
    for s, e, t in segs:
        if out and (out[-1]["e"] - out[-1]["s"] < 1.5 or len(out[-1]["ja"]) < 8) and not re.search(r"[。？！?!]$", out[-1]["ja"]):
            out[-1]["e"] = e
            out[-1]["ja"] += t
        else:
            out.append({"s": s, "e": e, "ja": t})
    return out


def main():
    args = sys.argv[1:]
    data = Path(args[0])
    minutes = float(args[args.index("--minutes") + 1]) if "--minutes" in args else 60
    per_show = int(args[args.index("--per-show") + 1]) if "--per-show" in args else 2
    deadline = time.time() + minutes * 60
    pdir = data / "podcast"
    pdir.mkdir(parents=True, exist_ok=True)
    idx_file = pdir / "index.json"
    old = {s["id"]: s for s in json.loads(idx_file.read_text("utf-8")).get("shows", [])} if idx_file.exists() else {}
    shows = []
    for f in FEEDS:
        prev = {e["id"]: e for e in (old.get(f["id"]) or {}).get("eps", [])}
        try:
            eps = fetch_feed(f)
            print(f"✓ {f['title']}：{len(eps)} 集")
        except Exception as e:  # noqa: BLE001
            print(f"✗ {f['title']} 抓不到 RSS：{str(e)[:100]}")
            eps = list(prev.values())
        for e in eps:
            p = prev.get(e["id"], {})
            e["tr"] = p.get("tr", 0) if (pdir / f["id"] / f"{e['id']}.json").exists() or p.get("tr") == -1 else 0
            e["tz"] = p.get("tz", "") if p.get("tzv") == TZV else ""
            e["tzv"] = TZV
        shows.append({k: f[k] for k in ("id", "title", "zh", "level", "site")} | {"eps": eps})
    # 標題翻成中文
    need = [e for s in shows for e in s["eps"] if not e.get("tz")]
    for e, z in zip(need, zh_titles([e["t"] for e in need])):
        e["tz"] = z
    for s in shows:
        for e in s["eps"]:
            e["tz"] = fix_no(e["t"], tw(e.get("tz", ""), convert=False))
    # 人工修正過的標題（例行檢查校對時改的）：寫在 tz_fix.json（集數 id → 中文標題），每次都用這個蓋過去
    tzf = Path(__file__).with_name("tz_fix.json")
    if tzf.exists():
        fixes = json.loads(tzf.read_text("utf-8"))
        for s in shows:
            for e in s["eps"]:
                if e["id"] in fixes:
                    e["tz"] = fixes[e["id"]]
    # 聽寫：每個節目從最新的開始，一次最多 per_show 集，時間到就停（下次接著做）
    todo = []
    for rank in range(per_show):
        for s in shows:
            pend = [e for e in s["eps"] if e["tr"] == 0]
            if rank < len(pend):
                todo.append((s, pend[rank]))
    done = 0
    for s, e in todo:
        # 留 15 分鐘給後面「補翻之前沒翻到的句子」，不然聽寫會用完全部時間、補翻永遠跑不到
        if time.time() > deadline - 900:
            print("時間到，剩下的下次再做")
            break
        t0 = time.time()
        try:
            segs, dur = transcribe(e["audio"])
        except Exception as err:  # noqa: BLE001
            print(f"✗ {s['id']} {e['t'][:30]} 聽寫失敗：{str(err)[:100]}")
            continue
        if not segs:
            e["tr"] = -1
            print(f"✗ {s['id']} {e['t'][:30]} 整集聽不到說話")
            continue
        lines = to_lines(segs)
        zh = names.translate(s["id"], [l["ja"] for l in lines], translate_many)
        for l, z in zip(lines, zh):
            l["zh"] = z
            l["ja"] = annotate(l["ja"])
        out = pdir / s["id"]
        out.mkdir(exist_ok=True)
        (out / f"{e['id']}.json").write_text(json.dumps({"id": e["id"], "t": e["t"], "tz": e["tz"], "audio": e["audio"], "dur": round(dur), "lines": lines}, ensure_ascii=False, separators=(",", ":")), "utf-8")
        e["tr"] = 1
        e["dur"] = e["dur"] or round(dur)
        done += 1
        miss = sum(1 for l in lines if not l["zh"])
        print(f"✓ {s['id']} {e['t'][:30]}：{len(lines)} 句，{round(dur / 60, 1)} 分鐘，花 {round(time.time() - t0)} 秒" + (f"，{miss} 句沒翻譯" if miss else ""))
    # 之前翻譯失敗的句子補翻（每次最多 BACKFILL_MAX 句，避免 Google 擋）
    backfill = 0
    for s in shows:
        for e in s["eps"]:
            fp = pdir / s["id"] / f"{e['id']}.json"
            if e["tr"] != 1 or not fp.exists() or time.time() > deadline:
                continue
            raw = fp.read_text("utf-8")
            d = json.loads(raw)
            # 沒翻的，和之前翻得不像中文的（rt＝重翻過幾次，最多 2 次，翻不好也不再重翻）
            miss = [l for l in d["lines"] if not l.get("zh") or (l.get("rt", 0) < 2 and bad_zh(names.apply(s["id"], l["ja"])[0], l["zh"]))]
            if miss and backfill >= BACKFILL_MAX:
                miss = []
            backfill += len(miss)
            # 主持人、節目名稱翻錯的（固定翻法在 names.json）：量不多，不受上面的句數限制
            ids = {id(l) for l in miss}
            named = [l for l in d["lines"] if id(l) not in ids and names.todo(s["id"], l)]
            if miss or named:
                time.sleep(0.5)  # 一集一集翻，中間也停一下，避免 Google 判定請求太多（429）
            for l, z in zip(miss + named, names.translate(s["id"], [l["ja"] for l in miss + named], translate_many)):
                names.accept(s["id"], l, z, bad_zh)
            # 台灣用語表更新過的話，舊的翻譯也一起改
            for l in d["lines"]:
                l["zh"] = tw(l.get("zh", ""), convert=False)
            d["tz"] = tw(d.get("tz", ""), convert=False)
            new = json.dumps(d, ensure_ascii=False, separators=(",", ":"))
            if new != raw:
                fp.write_text(new, "utf-8")
    # 不在列表裡的舊集數刪掉（只留最新 KEEP 集）
    for s in shows:
        keep = {e["id"] for e in s["eps"]}
        for fp in (pdir / s["id"]).glob("*.json") if (pdir / s["id"]).exists() else []:
            if fp.stem not in keep:
                fp.unlink()
    idx_file.write_text(json.dumps({"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "shows": shows}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"這次聽寫 {done} 集")


if __name__ == "__main__":
    main()
