#!/usr/bin/env bash
# Run an update command, then commit and push data/ only if it changed.
# On a rejected push: drop our commit, pull, re-run the update, retry.
# 갱신 명령을 실행하고 data/ 가 바뀌었을 때만 커밋·푸시한다.
# 푸시가 거절되면 우리 커밋을 버리고 pull 한 뒤 갱신을 다시 돌린다 (index.json 충돌 방지).
#
# Usage: scripts/publish.sh "<commit message>" <update command...>
set -uo pipefail
cd "$(dirname "$0")/.."

msg="$1"; shift
branch="${PUBLISH_BRANCH:-main}"
status=0

for attempt in 1 2 3; do
  git pull --rebase --quiet origin "$branch" || { echo "git pull failed"; exit 1; }
  "$@"; status=$?
  if git diff --quiet -- data && [ -z "$(git ls-files --others --exclude-standard -- data)" ]; then
    echo "No data change / 데이터 변화 없음"
    exit "$status"
  fi
  git add data
  git commit --quiet -m "$msg" || { echo "git commit failed"; exit 1; }
  if git push --quiet origin "HEAD:$branch"; then
    echo "Pushed / 푸시 완료"
    # Refresh jsDelivr for the files in the pushed commit (best effort, never fails the run).
    # 푸시한 커밋의 바뀐 파일만 jsDelivr 캐시를 비운다(실패해도 작업은 성공).
    scripts/purge-jsdelivr.sh $(git diff --name-only HEAD~1 HEAD -- data) || true
    exit "$status"
  fi
  echo "Push rejected (attempt $attempt), retrying / 푸시 거절, 재시도"
  git reset --hard --quiet HEAD~1
  sleep $((attempt * 5))
done
echo "Push failed after retries / 푸시 재시도 실패"
exit 1
