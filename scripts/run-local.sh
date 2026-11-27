#!/usr/bin/env bash
# Local (Korean IP) job: fetch Korea, Germany, Brazil, Taiwan -> validate -> pull --rebase -> commit -> push.
# Notifies Telegram on failure when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set
# (put them in .env, which is git-ignored); otherwise prints to stdout.
# 한국 IP 로컬 작업 (한국·독일·브라질·대만, scripts/update-local.mjs). 실패하면 텔레그램(환경변수가 있을 때) 또는 표준 출력으로 알린다.
# 비밀 값은 .env 에만 둔다 (.gitignore 대상).
set -uo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then set -a; . ./.env; set +a; fi

notify() {
  local text="[lotto-data-crawler] $1"
  echo "$text"
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    curl -fsS -m 20 -o /dev/null \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=${text}" \
      "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" || echo "Telegram notify failed"
  fi
}

# publish.sh may reset --hard, so refuse to run on a dirty tree.
# publish.sh 가 reset --hard 를 할 수 있어 작업 트리가 깨끗할 때만 돌린다.
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  notify "FAIL: working tree is not clean / 작업 트리에 변경이 있어 중단"
  exit 1
fi

log=$(mktemp)
scripts/publish.sh "data: update local draws (kr/de/br/tw) / 로컬 작업 갱신" node scripts/update-local.mjs 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
if [ "$status" -ne 0 ]; then
  notify "FAIL (exit $status): $(grep -E 'FAIL|failed|error' "$log" | head -5)"
fi
rm -f "$log"
exit "$status"
