# 日文練習（手機版）維護說明

給接手的人（或新的 Claude 對話）：看完這份就知道網站怎麼運作、怎麼檢查、怎麼修。架構照「英文練習」（kent70188-oss/english-practice）。

- 網站：https://kent70188-oss.github.io/japanese-practice/（GitHub Pages，main 分支根目錄）
- 排版和做法盡量跟英文練習一樣（選單、首頁今日任務、錯題練習、單字頁），但顏色是紅色（使用者說紅色不用改）。
- 使用者：Sebastian（全名 Sebastian Gaius Cennius），母語中文（台灣），日文從零開始，目標 JLPT N4、去日本打工度假、看懂動漫日劇。用 iPhone，手機版最重要；電腦版是 Windows。
- 全部使用繁體中文、台灣用語（畫面、翻譯、說明都不能出現簡體字或大陸用語）。日文的漢字照日文寫（学、会 這些是日文，不算簡體）。
- 例句裡代表「我」的人名用 Sebastian（片假名 セバスチャン）。
- **只改 `desktop/` 裡的原始碼**，再用 `desktop/tools/build_web.py` 建出手機版到根目錄。

## 檔案結構

| 位置 | 內容 |
|---|---|
| 根目錄的 `*.js`、`*.css`、`index.html`、`sw.js` | 建置好的網頁（`desktop/renderer/` 加上手機版的 `bridge.js`、`web.css`、`sw.js`）。直接改這裡會被下次建置蓋掉。 |
| `data/dict/`、`data/dictx/` | 字典（JMdict），依第一個字的編碼 % 256 分檔。`dict/` 是常用字＋N5（約 13 MB，手機可下載離線用），`dictx/` 是其他字，常用字查不到才讀。詞條 `z` 是自己寫的中文意思（目前只有 N5）。 |
| `data/ex/` | 例句（Tatoeba 有中文翻譯的句子，OpenCC 轉台灣用字，`{漢字\|かな}` 是注音） |
| `data/n5.json` | 每日單字測驗的 N5 單字（來源 `desktop/content/n5_words.txt`） |
| `data/lessons.json` | 教學課程（來源 `desktop/content/lessons/*.json`） |
| `data/dialogs.json` | 情境對話練習（來源 `desktop/content/dialogs.txt`，格式寫在檔案開頭；`desktop/tools/build_dialogs.py` 建置和檢查） |
| `data/scenes.json` | 場景單字（來源 `desktop/content/scenes/<代號>.txt`，`build_scenes.py` 建置和檢查：25～35 個字、例句要有該字、讀音用平假名） |
| `data/say/` | AI 語音（VOICEVOX:波音リツ，`.github/workflows/ex-audio.yml` 每小時跑 `desktop/tools/ex_audio.py`）。檔名是文字（去掉注音）的 FNV-1a 64 位元雜湊，App 的 speak.js `exId()` 一樣；index.json 記錄已經錄好的。一定要標示「VOICEVOX:波音リツ」（在「資料來源與授權」頁）。換聲音要換新資料夾，因為手機已經存了同檔名的舊聲音。 |
| `data/gojuon/` | 五十音和拗音的**真人錄音**（聲優 あみたろ「小春音アミ」，`desktop/tools/kana_voice.py` 做的，一定要標示）。AI 唸單音很怪，不要換回 AI；也不要用 kana-sounds（FUN Japanese Learning 原作者禁止放進 App）。 |
| `data/podcast/` | 聽力：`index.json` 節目和集數，`<節目>/<集>.json` 逐字稿（GitHub Actions `update.yml` 每小時跑 `desktop/tools/podcast_build.py`：抓 RSS、faster-whisper small 聽寫日文、翻成中文、加注音；節目清單在 podcast_build.py 的 FEEDS） |
| `desktop/renderer/` | 畫面（手機、電腦共用）：`app.js` 換頁和首頁、`quiz.js` 每日單字、`lessons.js` 教學／五十音／句子複習、`dict.js` 字典、`pop.js` 反白查字、`deinflect.js` 變化形還原、`kana.js` 假名和羅馬拼音、`ruby.js` 假名注音、`srs.js` 遺忘曲線、`settings.js`、`cloud.js` 雲端備份、`wrong.js` 錯題練習、`words.js` 單字頁、`book.js` 單字本、`dialogs.js` 情境對話、`listen.js` 聽力 |
| `desktop/core/` | 電腦版後端（`backend.py`：讀 data、存紀錄、備份） |
| `desktop/content/` | **自己寫的內容**：N5 單字中文意思、教學課程 |
| `desktop/tools/` | 建置：`build_dict.py`（字典、例句、N5）、`build_lessons.py`（教學，會檢查格式和簡體字）、`build_web.py`（手機版）、`furigana.py`（自動注音，fugashi＋unidic-lite）、`zhcheck.py`（簡體字檢查）、`make_icons.py` |
| `desktop/tests/` | `test_core.py`（pytest）、`unit.mjs`（JS 單元測試）、`_all.mjs`（Playwright 模擬 iPhone 全頁點擊）、`regress.mjs`（修過的錯誤不會再出現） |
| `desktop/README.md` | 最上面的「下一版（尚未發布）」記錄還沒打包的改動 |

## 資料建置

```
cd desktop
pip install fugashi unidic-lite opencc pytest pillow --break-system-packages
python3 tools/build_dict.py ../data       # 會把 JMdict、Tatoeba 下載到 desktop/.cache（不進 Git）
python3 tools/build_lessons.py ../data    # 改教學內容後跑這個就好
python3 tools/build_web.py ..             # 建手機版到倉庫根目錄
```

自己寫的內容（教學、例句）寫 `{漢字|かな}` 可以指定注音；沒寫的會自動加（AI 讀音偶爾會錯，看到錯就手動寫）。

## 版面（v3，2026-12-22，照英文練習的改法）

- 樣式在 `styles.css` 最後面的「v3」區塊，改版面先改那裡。手機的按鈕至少 44px 高（`_all.mjs` 的 layout() 會檢查）。
- 選單 6 項：首頁、單字、聽力、教學、影片、設定。單字本（`#book`）、錯題（`#wrong`）、字典（`#dict`）、測驗（`#quiz`）都屬於「單字」，由 `titletabs.js` 的標題列切換。`app.js` 的 `TAB_OF` 決定哪一頁亮哪個選單。
- 首頁：今日進度 → 下一步（`nextStep()`，只放一件）→ 最近更新 → 今日任務 → 單字練習 → 7 天報告（收合）。
- 記憶方式：`quiz.js` 的 `MODES`（9 種），存 `settings.quizMode`；`mix` 照熟練度出題，其他固定題型。答題中可切換，答過的題目記當時的方式（`it.at`）。例句模式沒有適合的例句時改考日→中。
- 播放列：`nowplaying.js`（`#mini-player`），聽力和影片共用。YouTube 的 iframe 一直放在 `#vid-live`，**不能搬動**（一搬就會重新載入），換頁時用 CSS 固定到播放列左邊。看到哪裡存在 `videos-pos`。
- 往下捲收起選單：捲到最底時收起選單會把捲動位置往回推，不能當成使用者往上捲（不然會一直閃）。

## 聽力頁（desktop/renderer/listen.js）

版面照英文練習：程度晶片 → 左右滑的節目列（`data-podf`）→ 上次聽到 → 集數卡片（左邊播放、點標題打開那一集）。`#listen`、`#show/<節目>` 是清單；`#ep/<節目>/<集>` 是一集一頁：逐字稿和大按鈕工具列，播放器固定在下面。在聽力頁內換節目、開逐字稿不換網址，播放不中斷；換到別的頁面也繼續播，最上面出現播放列（#mini-player，跟英文練習一樣），按 ✕ 或往上滑才停止。

節目封面：`tools/podcast_covers.py` 讀 RSS 的官方封面縮成 240 寬，存 `data/podcast/covers/` 和 `covers.json`（covers.yml 在節目清單改變時跑，update.yml 每小時補缺的）。沒有封面的節目顯示耳機圖示。

## 手機版離線（desktop/tools/web_offline.js、web_sw.js）

- 打開 App 4 秒後在背景自動下載（設定可關）。依序五包：教學／單字／常用字典／例句（約 16 MB）→ 聽力逐字稿（約 6 MB）→ 完整字典（約 67 MB）→ 例句 AI 語音（約 230 MB）→ Podcast 音檔（每個節目最新 N 集，預設 3 集）。
- 清單每次從網站最新資料算（podcast/index.json、say/index.json、gojuon/index.json），新集數、新語音會自動補；Podcast 音檔只留最新 N 集，舊的自動刪。
- 已存的檔案記在 localStorage `jp-offline-have`（例句語音兩萬多個檔，列出整個快取會出錯），每次隨機抽查幾個還在不在。
- Podcast 音檔要對方網站允許跨網站下載（CORS）才存得了；不允許的節目（anchor／Spotify、blubrry 等）會記在 `jp-offline-blocked`，一週後再試，設定頁會列出來。不另外轉存別人的音檔。
- 沒網路時 service worker 從手機播放音檔，支援拖動進度條（分段讀取）。
- 測試：`node desktop/tests/_offline.mjs [網址]`（真的整包下載再斷網測，要 20～40 分鐘，不在例行檢查裡跑）。

## 自檢內容（desktop/tools/routine/check.sh）

- 資料完整性（data_audit.py）：字典分檔、N5、教學、對話、場景、聽力（翻譯缺漏、時間軸、唸太快、對到比例）。
- **翻譯檢測**（data_audit.py 最後）：沒翻或翻成英文、大陸用語（core/translate.py 的 TW_FIX 表）、羅馬拼音亂碼、標題同一句翻兩次；聽力標題、逐字稿、教學、對話、場景、字典例句都檢查。
- **按鈕排版、使用檢測**（tests/_all.mjs 的 layout()，每一頁都跑，還有 320px 小螢幕）：按鈕或選單的字被擋住、跑出畫面、標籤折行、按鈕太小（手機低於 44px）、按鈕沒有名稱、頁面底部被選單蓋住。

## 測試（每次改完都要跑）

```
cd desktop && python3 -m pytest -q tests
cd .. && python3 -m http.server 8765 &      # 在倉庫根目錄
node desktop/tests/_all.mjs                 # 需要 playwright（desktop 裡 npm install playwright && npx playwright install chromium）
node desktop/tests/regress.mjs              # 修過的錯誤（約 20 秒，可以跟上面同時跑）
```

## 使用者資料（都只存在使用者的裝置）

- 手機版：localStorage 的 `jp-*`：`settings` 設定、`srs` 每個 N5 單字的遺忘曲線狀態、`day` 今天的題目（每答一題就存）、`wrong` 錯題（`hidden` 是按了背熟了）、`book` 單字本、`lessons` 學完的課、`lessonQuiz` 課程小測驗答案、`sent` 句子複習（教學例句、對話裡你說的句子）、`dialogs` 做完的對話、`listen` 每集聽到哪裡、`drill` 五十音練習、`log` 每天的學習紀錄、`cloud` 雲端備份設定。
- 電腦版：`%APPDATA%\日文練習\kv-<名稱>.json`，內容跟手機版一樣，備份格式相同 `{app: "japanese-practice", version, ls}`，可以互相匯入。
- 雲端備份：`renderer/cloud.js`，存到使用者自己的 GitHub **Private** 倉庫的 `backups/`（公開倉庫會拒絕）。權杖只存在裝置上（`jp-cloud`），**不會放進備份檔**。

## 遺忘曲線

間隔 1、2、4、7、15、30 天，之後每 60 天；答錯回到第一關（隔天再考）。每天新字預設 15 個（設定可改），複習最多 60 題。題型隨熟練度變難：看日文選中文 → 看漢字選讀音／聽發音 → 看中文選日文 → 拼假名。

## 規則（使用者的要求）

- 使用者說「下次改」→ 記在 `desktop/README.md` 的「下一版（尚未發布）」，先不要打包。回報問題或說「開始做」→ 直接修好並推送。
- 電腦版只有使用者說要打包時才打包。刪除舊的 release 檔案之前要先問。
- 權杖不能貼在對話裡；公開倉庫不能有任何密碼或權杖。
- 不要再提的功能：盲聽、跟讀錄音、聽寫模式、匯入電影字幕、Netflix 相關、只放連結的影片平台、印成 PDF、緊急狀況卡、拍照翻譯。
- 內容只能用合法來源：字典、例句用開放授權並標示出處；JLPT 官方範例題只能參考方向，題目自己出；教學、例句、測驗、對話全部自己寫。影片只放官方 YouTube 頻道可以嵌入的，不下載、不轉載。

## 推送

```
git -c user.name="kent70188-oss" -c user.email="kent70188-oss@users.noreply.github.com" commit -m "…"
git pull --rebase && git push origin main
```

逐字稿每一句可能有 `rt: 1`：表示這句翻得不像中文、已經換翻譯來源重翻過一次，之後不再一直重翻（自檢也不再算它）。

## 聽力來源

下面的節目已經加進 podcast_build.py 的 FEEDS（2026-12-10）。翻譯用的是免費的非官方網頁翻譯介面（Google → Microsoft Edge → MyMemory，前一個被擋就換下一個；Yandex 試過會亂編整句，不要用），可能偶爾被擋，翻不出來的句子下次自動補翻。

### 已加入

都已確認 RSS 能開、有 mp3、最近還在更新（2026-12-09 檢查）：

| 節目 | RSS | 程度、長度 | 備註 |
|---|---|---|---|
| Japanese podcast for beginners（Nihongo con Teppei） | http://nihongoconteppei.com/feed/podcast | 初級，約 5 分鐘，幾乎每天更新 | 沒有公開文字稿，要 AI 聽寫 |
| Japanese with Shun | https://feeds.redcircle.com/e8ab057c-683d-4375-a197-2dcc42d4f851 | N5～N4，約 11～16 分鐘，每週 | 節目說明有提到文字稿 |
| EASY JAPANESE PODCAST（MASA and ASAMI） | https://feed.podbean.com/easyjapanese/feed.xml | 初中級，約 9～11 分鐘 | RSS 有 podcast:transcript 文字稿標籤 |
| Learn Japanese with Noriko | https://anchor.fm/s/1380f800/podcast/rss | 中級，約 20～25 分鐘，每週 | 等程度到 N4 再加比較適合 |
| Oyasumi Japanese with Shun | https://feeds.redcircle.com/fe1d6a62-5655-4d08-8b11-8001116304ce | N5～N4，約 12～16 分鐘，約每 2～3 週 | 跟 Japanese with Shun 同一位老師，睡前慢慢聽的版本（2026-12-10 確認） |
| Learn Japanese with Sally | https://anchor.fm/s/105e002f8/podcast/rss | 初級，約 3～4 分鐘，幾乎每天 | 很短，適合當每日一集（2026-12-10 確認） |
| Momoko To Nihongo（あさラジオ） | https://anchor.fm/s/14f00410/podcast/rss | 初中級，約 15～18 分鐘，每月 1～2 集 | 生活話題（2026-12-10 確認） |

| Japanese Study Lab Podcast【N5-4】 | https://anchor.fm/s/11691a110/podcast/rss | N5～N4，約 4～5 分鐘，不定期 | 2026-12-10 加入 |
| Chiaki's Nihongo Café | https://anchor.fm/s/1050734a0/podcast/rss | 初中級，約 11～12 分鐘，每 2 週 | 2026-12-10 加入 |
| Real Japanese Podcast with Kiki | https://anchor.fm/s/11447d500/podcast/rss | N4～N3，約 10～13 分鐘，每週 | 口語、日常生活，2026-12-10 加入 |

| Slow Japanese | https://anchor.fm/s/6ad2a4a0/podcast/rss | A1～B1，約 10 分鐘，每週 | 2026-12-10 16:30 加入 |
| サイドクエストラジオ（Side Quest Radio） | https://anchor.fm/s/11ac13f0c/podcast/rss | N5～N4，約 10～11 分鐘 | 新節目（目前 3 集），2026-12-10 16:30 加入 |
| J-Files: Learn Japanese with Stories | https://anchor.fm/s/117012710/podcast/rss | N5～N2，約 14～17 分鐘，每週 | 故事型，2026-12-10 16:30 加入 |

| Kanami Sensei の Nihongo: Beginners | https://feeds.transistor.fm/kanami-sensei-nihongo-beginners | N5 以前，約 10～13 分鐘，約每月 | 超慢速、官網有免費文字稿，2026-12-10 22:30 加入 |
| にほんごタイム（Learn Japanese with Sayuri） | https://anchor.fm/s/d9ef502c/podcast/rss | N5 程度，約 10～13 分鐘 | 說明有繁體中文，部落格有文字稿，2026-12-10 22:30 加入 |
| CHOTTO NIHONGO（Emi-sensei） | https://anchor.fm/s/fb53d094/podcast/rss | N4～N3，約 9～16 分鐘 | 2026-12-10 22:30 加入 |
| Nihongo Storytime for Beginners（Noriko） | https://anchor.fm/s/830fdf4c/podcast/rss | 初級，約 5～8 分鐘，每週 | 2026-12-11 04:30 加入 |
| Kanami Sensei の Nihongo: JLPT N5 | https://feeds.transistor.fm/kanami-sensei-nihongo-jlpt-n5 | N5，約 9～13 分鐘 | 2026-12-11 04:30 加入 |
| Kanami Sensei の Nihongo: JLPT N4 | https://feeds.transistor.fm/kanami-sensei-nihongo-jlpt-n4 | N4，約 9～15 分鐘 | 2026-12-11 04:30 加入 |
| Learn Japanese with Sakura! | https://anchor.fm/s/1033b72f8/podcast/rss | N5～N3，約 8～20 分鐘 | 2026-12-11 04:30 加入 |
| Natsuko-senseiのEasy Japanese Podcast | https://anchor.fm/s/f5405894/podcast/rss | A1～B2（多數初級），約 3～6 分鐘，隔週 | 2026-12-11 10:30 加入 |
| Haru no Easy Japanese | https://anchor.fm/s/115edf380/podcast/rss | N4～N3，約 11～15 分鐘，每週 | 2026-12-11 10:30 加入 |
| Easy Japanese Chat | https://anchor.fm/s/114cf5c50/podcast/rss | N4～N3，約 6 分鐘，每週 | 2026-12-11 10:30 加入 |
| News In Easy Japanese（Lingopie） | https://feeds.castos.com/241n8 | N3～N2（國際新聞，生字多），約 3～5 分鐘，幾乎每天 | 2026-12-11 10:30 加入 |
| japanese_Kirin（Slow Japanese Radio） | https://anchor.fm/s/108d4cda4/podcast/rss | N5～N4，約 5～7 分鐘，很頻繁 | 2026-12-11 16:30 加入 |
| にほんごストーリー（Yuzu） | https://anchor.fm/s/10013f1e0/podcast/rss | A1～B1，約 5～9 分鐘，隔週 | 說明欄有文字稿，2026-12-11 16:30 加入 |
| Japanese Go 日本語ゴー | https://feeds.acast.com/public/shows/65ceb39bf7b2590016aef974 | N3，約 10～12 分鐘 | 2026-12-11 16:30 加入 |
| Japanese with Teppei and Noriko | https://teppeinorikojapanese.com/feed/podcast/ | N4～N3，兩位老師對話，每週 | 2026-12-11 22:30 加入 |
| Japanese Study Lab【Intermediate (N3)】 | https://anchor.fm/s/11691ea80/podcast/rss | N3～N2，約 8～12 分鐘 | 2026-12-11 22:30 加入 |
| Keisuke Real Japanese Podcast | https://anchor.fm/s/118636c6c/podcast/rss | N4～N3，約 12～20 分鐘；`maxmin: 25` 不收一小時的長篇 | 2026-12-11 22:30 加入 |
| YAHHO! First Japanese with Kimi | https://anchor.fm/s/112951eac/podcast/rss | 初級，約 10～14 分鐘，一週數集 | 2026-12-12 04:30 加入 |
| Slow Japanese and Cozy Life with Madoka | https://anchor.fm/s/118d5e4b8/podcast/rss | N5～N4，約 10 分鐘，每週 | 2026-12-12 04:30 加入 |
| NihongoDekita Podcast | https://anchor.fm/s/1168d900c/podcast/rss | N3～N2，約 20～30 分鐘；`maxmin: 35` | 2026-12-12 04:30 加入 |
| Cozykotobar: Japanese with Naoki | https://anchor.fm/s/ed004ef0/podcast/rss | N5～N3，約 6～8 分鐘 | 2026-12-12 10:30 加入 |
| KEN \| Insight Japanese | https://anchor.fm/s/10e739c68/podcast/rss | N3 左右（常體），約 12～15 分鐘 | 2026-12-12 10:30 加入 |
| Blue Moon Morning | https://anchor.fm/s/7a37c7e0/podcast/rss | N3～N2，約 10 分鐘，每月 | 2026-12-12 10:30 加入 |
| SIZUKUの声で聴く 優しい日本の物語 | https://anchor.fm/s/11a655ebc/podcast/rss | 初級，民間故事，約 11～13 分鐘，每週 | 官網有注音文字稿，2026-12-12 16:30 加入 |
| JLPT N5 Vocabulary in Japanese（Bebop） | https://audio.bebopjapanese.com/podcasts/jlpt-n5.xml | N5，一集一個單字，約 6 分鐘 | 2026-12-12 16:30 加入 |
| JLPT N4 Vocabulary in Japanese（Bebop） | https://audio.bebopjapanese.com/podcasts/jlpt-n4.xml | N4，一集一個單字，約 6 分鐘 | 2026-12-12 16:30 加入 |
| JLPT N3 Vocabulary in Japanese（Bebop） | https://audio.bebopjapanese.com/podcasts/jlpt-n3.xml | N3，一集一個單字，約 5～6 分鐘 | 2026-12-15 加入 |
| Japanese Podcast for Beginners（Japanese Coach Ryo） | https://anchor.fm/s/f1f54154/podcast/rss | N4～N3，約 5～10 分鐘 | 文字稿要付費，音檔免費；2026-12-15 加入 |
| Kozysensei No Nihongo Room | https://anchor.fm/s/100c0a6c4/podcast/rss | 初級，約 10～12 分鐘，約每月 | 2026-12-12 22:30 加入 |
| Serika's Japanese | https://anchor.fm/s/1179e493c/podcast/rss | N4～N2，約 8～25 分鐘；`maxmin: 25` | 2026-12-12 22:30 加入 |
| ななせんせい \| Nana Sensei Japanese | https://anchor.fm/s/e7817ae4/podcast/rss | N5～N4，很慢；`maxmin: 35`（很多集超過，會收得比較少） | 2026-12-12 22:30 加入 |

不採用（2026-12-10 看過）：YAHHO! First Japanese with Kimi（用英文講解為主）、NIHONGO CANDY（主要用英文講解，AI 用日文聽寫會出錯）、YUYUの日本語Podcast（每集 40～50 分鐘，太長）、Okkei Japanese Podcast（偏中高級、20～40 分鐘）、やさしい日本語じかん（Megumi，每集 20～38 分鐘，太長）、NIHONGO CANDY（主要用英文講解）、Japanese Podcast – Easy Everyday News（每集 17～35 分鐘，太長）、OHAYO NIHONGO（每集 1 分鐘、以跟讀為主）、Learn Japanese Through Stories（長篇朗讀，每集 30 分鐘）、Immersive Japanese（主要用英文講解）、YUYUの日本語Podcast（每集 40～55 分鐘）、JIRU（N2～N1、20～30 分鐘）、ENN（英文講日本歷史）、Learn Japanese with Masa sensei（用英文講文法）、SenseiPal（無法確認是不是真人錄音）。

之後可以考慮：Japanese Go 日本語ゴー（https://feeds.acast.com/public/shows/65ceb39bf7b2590016aef974，N3 程度、約 11 分鐘），等程度到 N4 以上再加。

不採用：NHK WORLD-JAPAN「Easy Japanese: Conversation Lessons」（https://www3.nhk.or.jp/nhkworld/lesson/en/rss/podcast.xml）內容很適合初學者，但 2020 年後就沒有更新，不符合「還在更新」的條件；之後可以考慮當作固定教材另外處理。

## 開放資料版本

- JMdict：每天更新，授權仍是 CC BY-SA 4.0（2026-12-15 確認）。授權要求：手機 App 要在選單點進去的獨立頁面標示出處（App 的「設定 → 資料來源與授權」，renderer/about.js）、要有定期更新到最新版的方法（.github/workflows/dict.yml 每週一自動跑 `build_dict.py data --refresh`）。
- Tatoeba：每週匯出（最近 2026-12-12），授權 CC BY 2.0 FR（2026-12-15 確認），要標出每句的作者：build_dict.py 用 *_sentences_detailed 檔，例句存成 [日文, 中文, 日文句編號, 日文作者, 中文句編號, 中文作者]，字典的例句下面會顯示（dict.js 的 exSource）。data_audit.py 會檢查每句都有編號。
- data/dict-version.json：字典、例句的版本；手機版離線看到版本變了會重新下載字典和例句。

## GitHub 排程被略過
- 2026-12-14 08:31Z～12-15 04:06Z 兩個排程（update.yml、ex-audio.yml）都沒有執行紀錄；工作流程狀態都是 active，GitHub 狀態頁沒有 Actions 事故。GitHub 文件寫明負載高時排程可能延遲或被略過，判斷是這個原因（推測）。
- 對策：update.yml 和 ex-audio.yml 每次執行先互相檢查，對方超過 3 小時沒跑就用 `gh workflow run` 觸發（需要 permissions: actions: write）。兩個都停時：Claude 的每小時排程「日文練習：GitHub 自動更新補位」（每小時第 53 分，雲端執行，不用權杖）會在任一個超過 3 小時沒跑時推 .github/run-now；每 6 小時的例行檢查也會檢查。

## 影片頁
- 頻道清單在 desktop/tools/web_youtube.py 的 CHANNELS（id、名稱、@帳號或 UC 頻道 ID、頻道名稱一定要含的字、程度、說明）。抓到的頻道名稱不含指定的字就不用（防止 @帳號對到別的頻道），沿用上次清單。
- GitHub 自動更新（update.yml）每次跑 web_youtube.py：抓官方 RSS 最新影片、標題用 podcast_build.zh_titles 翻成中文，存 data/videos-yt.json（每頻道最多 40 支）。
- App：renderer/videos.js，用 youtube-nocookie.com 官方嵌入播放器；CSP 要允許 frame-src youtube-nocookie、img-src i.ytimg.com。只放允許嵌入的官方頻道，絕對不下載或轉存影片。

## 首頁「最近更新」
- 資料：data/updates/<來源>.json（content 例行檢查加的內容、podcast、videos、exsay、dict），每個來源一個檔，互不衝突。格式 {"src","ran"（最後一次有跑的時間）,"items":[{"t","text"}]}，最多留 30 筆。
- 寫入：`python3 desktop/tools/updates_log.py data add <來源> "內容"`；update.yml 用 podcast-diff／videos-diff 比對新增集數和影片；ex-audio.yml 記新錄的發音句數；dict.yml 記字典更新。例行檢查每次把新增的課、對話、場景、修好的東西記到 content。
- App：app.js 的 updatesHtml()，首頁「最近更新」顯示最新 3 筆（可展開到 12 筆）、「新」標籤（上次打開首頁以後的）和「自動更新 N 分鐘前有跑」。


## 版面（v2 設計，參考 Python 從零開始）
- 新的樣式寫在 desktop/renderer/styles.css 最後面的「v2 設計改版」區塊，覆蓋前面的舊樣式；改版面先改這一段。
- 分類顏色在 lessons.js 的 CAT_COLORS（照 lessons.json 的 cats 順序）；進度圓環是 ui.js 的 ring()。
- 版本號：手機版是 desktop/web_version.json，build_web.py 發現 App 內容有變就自動加一（不要手動改，記得一起推送）；電腦版是 desktop/core/version.py，打包時才加。回報使用者時要說新版本號。
- 手機上方標題列在 app.js 的 topBar()：顯示版本和「可離線使用／下載離線資料中／離線中」。

- 影片頻道 2026-12-22 新增 Japanese with Shun（UCu6sZrHyl4hSS2PvlUo2XZA，來源：他在 redcircle 的 Podcast RSS 寫的 YouTube 連結）。
- 影片頻道 2026-12-22 新增 Learn Japanese with Tanaka san（UCvryaJCRHcTVjOC_DcuYxGg，來源：Tanaka Radio Podcast 說明）、Haru no Nihongo（UCauyM-A8JIJ9NQcw5_jF00Q，來源：Haru 的 Podcast 說明）。
- 2026-12-22：每個節目從最新 10 集改成 30 集（podcast_build.py 的 KEEP），update.yml 從每 2 小時改成每小時。每集聽寫約 1～1.5 分鐘，一次最多約 50 集；沒有新集數時 2 分鐘就結束。
- 2026-12-22 新增 Podcast：meg（Meg’s Simple Japanese Podcast，anchor.fm/s/97402954）、misato（ゆっくり日本語ポッドキャスト，anchor.fm/s/dc21a3a4）；RSS 由 Apple Podcasts 搜尋 API 查到，確認能開、主要用日文講。
- 2026-12-23 新增 Podcast：nozomi（anchor.fm/s/112a7c3b8）、akane（anchor.fm/s/1fe5323c，akanesenseijp.com 有文字稿）、konchi（anchor.fm/s/6cbdbe8）；影片：YUYU NIHONGO（UC8dWfySP_cKDMFj6aFfQbFA，來源：YUYU 的 Podcast RSS 的 link）、Megumi（@megumi.japanese，來源：她的 Podcast 說明）。NIHONGO CANDY 主要用英文講解，沒加。
- 2026-12-23 新增 Podcast：amao（anchor.fm/s/412c0ec）、hiyori（anchor.fm/s/ec45f320）、shabe（anchor.fm/s/9fbf9b64）、hana（anchor.fm/s/f7f92958）；都是 Apple Podcasts 搜尋 API 查到，確認主要用日文講、最近有更新。網站欄位用 RSS 的 link。
- 聽力標題人工修正：寫進 desktop/tools/tz_fix.json（集數 id → 中文標題），自動更新每次都會套用，不會被重翻蓋掉。逐字稿檔案（data/podcast/<節目>/<集>.json）直接改就好，自動更新不會重做已經做好的集數。
- 主持人、節目名稱的固定翻法：desktop/tools/names.json（節目代號 → [日文寫法的正規表示式, 固定寫法]，AI 常聽錯的寫法也寫進去）。改了之後，下次自動更新只會重翻受影響、名稱不對的句子（每句的 nv 記對照表版本）。新增節目時一起加主持人的名字。
- 2026-12-23 影片新增 Japanese Podcast with Hana（UCqRoGBcr5fESDTUf5n8kw4Q）、Nihongo Hiyori（@nihongohiyori）；頻道連結取自她們自己 Podcast RSS 的說明。
- 2026-12-23 影片新增 あかね的日本語教室（@Akane-JapaneseClass：她 Podcast 說明裡的 YouTube 影片連結，用 YouTube oEmbed 查到作者頻道）、日本語を大切にしたい（@ganbare.nihongo：こんち Podcast RSS 的 link）。
- 2026-12-23 新增 Podcast：mimi（anchor.fm/s/11794d35c）、iisaku（rss.buzzsprout.com/673871.rss）、oshaberi（anchor.fm/s/a5e437ac）。沒加：Midori の「へぇ」な日本語ラジオ、毎日の日本語（中日夾雜，日文語音辨識會亂掉）、Speak Japanese Naturally（中上級、每集 30 分鐘以上）。
- 2026-12-23 發現 103 集、1.4 萬句沒中文：集數變多後 Google 翻譯被限流（429），Microsoft（授權網址 404）和 MyMemory 也翻不了，而補翻步驟因為聽寫用完時間永遠跑不到。已改：Google 429 等待重試、批次間隔 0.5 秒、聽寫提前 15 分鐘停、每次補翻最多 4000 句（BACKFILL_MAX）。
- 2026-12-23 有一輪更新跑了 86 分鐘卻沒存成：排隊的執行拿的是觸發當時的舊版，存檔又遇到「一邊刪、一邊改」的衝突。已改：checkout 一律 `ref: main`，存檔用 desktop/tools/push_data.sh 自動解衝突。
- 影片頻道「日本語を大切にしたい」（こんち）2026-12-23 拿掉：YouTube 頻道已改名「日本語が好きチャンネル」，2025 年 5 月就停止更新（最後一支是「最終回」）；她的 Podcast 還在更新，聽力保留。
- 2026-12-23 新增 Podcast：megumi（anchor.fm/s/98c776c4，me-class.jp）、uyo（rss.buzzsprout.com/2466563）。不採用：Beppu Kurashi（主持人是日文學習者）、GoGen Japanese（每集 45～75 分鐘、英文多）、にほんごのたね（2025-12 後沒更新）、Slowly Japanese（2026-03 後沒更新）、AoiのSlow Japanese Podcast（2026-06 後沒更新，YouTube 帳號無法確認）、Learn Japanese with Fexingo（無法確認是不是真人錄音）。
- 2026-12-24 新增影片：じゃぱすた（UCq62LsItH2ADzfT4dnjtVIA，@japasuta；Tofugu 資源庫有收錄，頻道說明是日文老師まな）。不採用：キク日本語（頻道說明是韓文，對象是韓國學習者）、日本語で聞くニュース（podcast.jpnotes.dev，無法確認是不是真人錄音）、Japanese Listening by Japanese Class N16（2026-06 後沒更新）。Comprehensible Japanese 就是現有的 yt-cij（@cijapanese 已失效）。
- 2026-12-24 新增影片：yt-teppei（UCH88l3_ltyJm67gAFzDFNRw，頻道說明連到 nihongoconteppei 的 Patreon／Ko-fi）、yt-sayurisaying（UCqMY-cp1He6IAi1cIz-gX1g）、yt-fumi（UCSbH_BPR_AoARW6RDYLlLog）；後兩個依頻道自己的說明確認是老師本人經營。不採用：Midoriの「へぇ」な日本語ラジオ（有些集是中日雙語）、Miku Real Japanese（頻道說明是英文，看起來主要用英文講解，未逐支確認）。
- 2026-12-24 新增 Podcast：fuji（anchor.fm/s/106882140）、miwa（anchor.fm/s/f822c9fc）；影片：yt-fuji（UCYplMQuf0KfXROLzagRadDA，Podcast 頻道說明裡附的連結）、yt-miwa（UCx2-LKQ1hccKBpxUCaiH3xw，Podcast 每集附的影片用 oEmbed 查到作者頻道）。
- 2026-12-24 新增 Podcast：nippon（anchor.fm/s/101a95784，公益財團法人ニッポンドットコム官方）、neochi（anchor.fm/s/684ca8c）；影片：yt-neochi（UCF990v1fxnPFqSrLEIZit7w，Podcast 說明寫的官方 YouTube @neochi_podcast）。不採用：ウラ × ミカ 日本語ポッドキャスト（RSS 放在 Google Drive，有「日本のニュースをそのまま読み上げる」的集數，版權和是否真人錄音無法確認）、Bebop JLPT N2（對 N4 目標太難，之後需要再加）。
- 2026-12-25 新增影片：yt-sally（UCLfAq3NOUq9K4DG5DbcQ49g）、yt-sakura（UCQ0oGqRJ2MibAHyy07JkDsg）、yt-chiaki（UCTJDmVhTMm3Z8u60twzIQOw）、yt-kotsukotsu（UCTogTfvAp2KrCW2-9vuoFpQ）；都是從現有 Podcast 的 RSS 說明裡找到的官方 YouTube 連結。之後還可以照同樣方法考慮：kozy（UCnj9uTfYLaTdplAIdB-6ihQ）、serika（UCzWMHv0oloQ1nCtxAH_qJ0Q）、studylab（UC-2ejTRtCtmA8cwvZrBr4BA）。
- 2026-12-25 新增影片：yt-kozy、yt-serika、yt-studylab（12/25 01:45 記下的候選，都是 Podcast RSS 說明裡的官方 YouTube）。
- 2026-12-25 新增影片：yt-momoko、yt-easychat、yt-nana、yt-mslow（都是 Podcast RSS 說明裡的官方 YouTube）。還沒加的候選：keisuke（UC_oxp4uQA1ShxPDpcrMhvpw）、ken（UC9Jqf2w8CRnWKu1ATCBH9hA）、megumi（UCYqj2mIshbtyb9BaWMPnXCA）、uyo（UC2jWzZAobKniymF0UpmpOqA，頻道名 ALPC Japanese）、nihongodekita（UC7ETROycjsuo49xkneiX6MA）、jfiles（UCOsXLaYGs707mlLuuUdupBw）。
- 2026-12-25 新增影片：yt-keisuke、yt-ken、yt-megumi-daily、yt-dekita（Podcast RSS 說明裡的官方 YouTube）。剩下的候選：jfiles（UCOsXLaYGs707mlLuuUdupBw）、uyo（UC2jWzZAobKniymF0UpmpOqA）。
- 2026-12-25 新增影片：yt-jfiles（UCOsXLaYGs707mlLuuUdupBw）。不採用：uyo 的 YouTube「ALPC Japanese | Native Coach for Adults Who Freeze」（頻道名稱和說明是英文教練服務，無法確認主要用日文講）。
