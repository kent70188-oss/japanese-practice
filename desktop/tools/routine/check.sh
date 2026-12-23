#!/bin/bash
# 例行檢查：日文練習（電腦版 + 手機版）。照英文練習的 check.sh 做的日文版
# 用法：bash desktop/tools/routine/check.sh   （約 5–10 分鐘；結果在 /tmp/routine-jp/）
set -u
SRC=${SRC:-$(cd "$(dirname "$0")/../.." && pwd)}   # desktop/
REPO=${REPO:-$(cd "$SRC/.." && pwd)}               # 倉庫根目錄（手機版網站）
OUT=/tmp/routine-jp
R=kent70188-oss/japanese-practice
SITE=https://kent70188-oss.github.io/japanese-practice/
mkdir -p $OUT
cd $REPO
git stash -q 2>/dev/null; git pull -q --rebase 2>&1 | tail -2; git stash pop -q 2>/dev/null

echo "=== 1. GitHub Actions ==="
gh run list -R $R -L 6 2>&1 | cut -f1,2,4,5 | head -6
gh run list -R $R -L 10 --json conclusion,name -q '.[]|select(.conclusion=="failure")|.name' 2>/dev/null | sort | uniq -c | sed 's/^/  ⚠ 失敗：/'

echo "=== 2. 資料完整性 ==="
python3 $SRC/tools/routine/data_audit.py $REPO/data

echo "=== 3. 重新建置手機版，比對網站檔案跟原始碼 ==="
TMP=$(mktemp -d)
cd $SRC && python3 tools/build_web.py $TMP > /dev/null && echo "建置 OK"
for f in $(cd $TMP && ls *.js *.css index.html manifest.json); do
  diff -q <(grep -v "手機版 .* 更新\|^const BUILD" $TMP/$f) <(grep -v "手機版 .* 更新\|^const BUILD" $REPO/$f) >/dev/null 2>&1 || echo "  ⚠ 網站上的 $f 跟原始碼不同（要重新建置上傳）"
done
rm -rf $TMP

echo "=== 4. 手機全頁點擊（模擬 iPhone） ==="
cd $REPO
(python3 -m http.server 8799 >/dev/null 2>&1 &) ; sleep 1
timeout 600 node $SRC/tests/_all.mjs http://localhost:8799/ > $OUT/local.txt 2>&1; echo "本機：$(grep -E '全部通過|項失敗' $OUT/local.txt || echo '沒跑完')"; grep '✗' $OUT/local.txt | head -8
timeout 120 node $SRC/tests/regress.mjs http://localhost:8799/ > $OUT/regress.txt 2>&1; echo "修過的錯誤：$(grep -E '全部通過|項失敗' $OUT/regress.txt || echo '沒跑完')"; grep '✗' $OUT/regress.txt | head -8
timeout 900 node $SRC/tests/_all.mjs $SITE > $OUT/live.txt 2>&1; echo "線上網站：$(grep -E '全部通過|項失敗' $OUT/live.txt || echo '沒跑完')"; grep '✗' $OUT/live.txt | head -8
pkill -f "http.server 8799" 2>/dev/null

echo "=== 5. 電腦版測試 ==="
cd $SRC && timeout 300 python3 -m pytest -q tests 2>&1 | tail -1
python3 -m py_compile app.py core/*.py tools/*.py && echo "Python 語法 OK"
