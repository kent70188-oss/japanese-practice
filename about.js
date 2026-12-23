// 資料來源與授權（從「設定」點進來的獨立頁面）：
// JMdict 的授權要求手機 App 在選單點進去的獨立頁面標示出處，Tatoeba 要求標出句子作者（每句例句下面有）。
import { data } from './store.js';
import { esc, icon } from './ui.js';

const L = (url, txt) => `<a href="${url}" target="_blank" rel="noopener" data-open="${url}">${txt || url}</a>`;

export async function renderAbout(root) {
  const v = (await data('dict-version.json', null)) || {};
  root.innerHTML = `<header class="page-head"><a class="btn back" href="#settings"><span class="ic">${icon('back')}</span>設定</a></header>
  <h1>資料來源與授權</h1>
  <section class="card">
    <h2>字典：JMdict</h2>
    <ul class="src-list">
      <li>這個 App 的日文字典使用 JMdict／EDICT 字典檔，版權屬於 Electronic Dictionary Research and Development Group（EDRDG），依授權條款使用。</li>
      <li>授權：Creative Commons 姓名標示－相同方式分享 4.0（CC BY-SA 4.0）。App 裡由 JMdict 整理出來的字典資料，也用同樣的授權。</li>
      <li>授權說明：${L('https://www.edrdg.org/edrdg/licence.html')}</li>
      <li>JMdict 專案：${L('https://www.edrdg.org/jmdict/j_jmdict.html')}</li>
      <li>授權條款全文：${L('https://creativecommons.org/licenses/by-sa/4.0/legalcode.zh-hant', 'CC BY-SA 4.0 授權條款')}</li>
      <li>目前使用的版本：${esc(v.jmdict || '—')}（每週自動更新到最新版）</li>
      <li>字典的英文解釋來自 JMdict；單字頁的中文意思一部分是自己寫的。</li>
    </ul>
  </section>
  <section class="card">
    <h2>例句：Tatoeba</h2>
    <ul class="src-list">
      <li>字典和測驗裡的例句（日文和中文翻譯）來自 Tatoeba（${L('https://tatoeba.org/', 'tatoeba.org')}），授權：Creative Commons 姓名標示 2.0 法國（CC BY 2.0 FR）。</li>
      <li>每一句例句下面都標了 Tatoeba 的句子編號和作者，點編號可以看原句。</li>
      <li>修改：中文翻譯用 OpenCC 從簡體轉成繁體、台灣用語；日文加上假名注音。</li>
      <li>使用條款：${L('https://tatoeba.org/zh-tw/terms_of_use')}</li>
      <li>授權條款全文：${L('https://creativecommons.org/licenses/by/2.0/fr/', 'CC BY 2.0 FR 授權條款')}</li>
      <li>目前使用的版本：${esc(v.tatoeba || '—')} 的匯出檔（每週自動更新）</li>
    </ul>
  </section>
  <section class="card">
    <h2>其他</h2>
    <ul class="src-list">
      <li>N5 字表：Jonathan Waller 的 JLPT 字表（${L('http://www.tanos.co.uk/jlpt/', 'tanos.co.uk')}，CC BY）及 open-anki-jlpt-decks（MIT）。</li>
      <li>假名注音：MeCab／UniDic（fugashi、unidic-lite）自動判斷，讀錯的地方手動修正。</li>
      <li>五十音真人發音：<b>UTAU：小春音アミ（CV：あみたろ）</b>，あみたろの声素材工房（${L('https://amitaro.net/', 'amitaro.net')}，${L('https://amitaro.net/utau/licence01.html', '使用規約')}），剪短後使用。</li>
      <li>例句和教學句子的 AI 發音：<b>VOICEVOX:波音リツ</b>（${L('https://voicevox.hiroshiba.jp/', 'voicevox.hiroshiba.jp')}）；還沒重錄到的用 Kokoro 語音模型（Apache 2.0）。</li>
      <li>聽力：Podcast 音檔的版權屬於各節目，App 只從節目網站播放；逐字稿是 AI 語音辨識（Whisper）做的，中文是機器翻譯。</li>
      <li>教學說明、教學例句、測驗、情境對話、場景單字的例句都是自己寫的。</li>
    </ul>
  </section>`;
}
