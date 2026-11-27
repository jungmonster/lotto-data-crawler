#!/usr/bin/env bash
# Ask jsDelivr to drop its cached copy of changed data files so @main serves the new draws within minutes.
# Branch URLs (@main) are otherwise cached by jsDelivr for hours. Failures are ignored: purge is best effort.
# 바뀐 데이터 파일의 jsDelivr 캐시를 비운다(@main 브랜치 주소는 그대로 두면 몇 시간 캐시된다). 실패는 무시한다.
#
# Usage: scripts/purge-jsdelivr.sh data/<game>/<file>.json ...   (data/index.json is always purged)
# PURGE_DRY_RUN=1 prints the purge URLs instead of requesting them (tests).
set -u
repo="${PURGE_REPO:-jungmonster/lotto-data-crawler}"
ref="${PURGE_REF:-main}"
files=("$@" "data/index.json")
seen=" "
for file in "${files[@]}"; do
  case "$file" in data/*.json) ;; *) continue ;; esac
  case "$seen" in *" $file "*) continue ;; esac
  seen="$seen$file "
  url="https://purge.jsdelivr.net/gh/$repo@$ref/$file"
  if [ "${PURGE_DRY_RUN:-}" = "1" ]; then
    echo "$url"
  else
    curl --silent --show-error --max-time 20 --output /dev/null "$url" || echo "jsDelivr purge failed (ignored) / 퍼지 실패(무시): $file"
  fi
done
exit 0
