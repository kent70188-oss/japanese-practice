#!/bin/bash
# GitHub Actions 把資料 commit 存回 main（先 git commit 好再跑這個）。
# 執行期間別的更新也推送過時：接在最新版後面；同一個檔案兩邊都改就用這次做好的，這次刪掉的就刪掉，不要整輪白做。
for i in 1 2 3 4 5; do
  if ! git pull --rebase --autostash -X theirs -q; then
    while [ -d "$(git rev-parse --git-path rebase-merge)" ]; do
      git diff --name-only --diff-filter=U -z | while IFS= read -r -d '' f; do
        # rebase 時 theirs 是這次的 commit；沒有 theirs 表示這次把它刪了
        if git checkout -q --theirs -- "$f" 2>/dev/null; then git add -- "$f"; else git rm -q --cached -- "$f"; rm -f -- "$f"; fi
      done
      GIT_EDITOR=true git rebase --continue >/dev/null 2>&1 || { [ -n "$(git diff --name-only --diff-filter=U)" ] || { git rebase --abort; break; }; }
    done
  fi
  git push -q origin HEAD:main && exit 0
  sleep 5
done
exit 1
