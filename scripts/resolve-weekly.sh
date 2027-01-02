#!/bin/bash
# resolve-weekly.sh — launchd 진입점. 비로그인 셸이라 PATH 가 최소이므로 node 를 memory-bank.env 의 정본 핀으로 고른다.
# 실제 일은 scripts/resolve-weekly.mjs 가 한다 (기본 dry-run, MEMORY_BANK_RESOLVE_APPLY=1 또는 --apply 로만 적용).
# 중복 실행 가드: mkdir 락. 6시간 넘은 락은 죽은 런의 잔해로 보고 치운다 (판정 런은 45분 상한 ×3).
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH:-}"

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$HOME/.claude/memory-bank.env"
LOG_DIR="${MEMORY_BANK_RESOLVE_OUT:-$HOME/.claude/logs/memory-bank-resolve}"
LOCK="$HOME/.claude/state/memory-bank-resolve-weekly.lock"
mkdir -p "$LOG_DIR" "$(dirname "$LOCK")"

NODE_BIN="${MEMORY_BANK_RESOLVE_NODE:-}"
if [ -z "$NODE_BIN" ] && [ -r "$ENV_FILE" ]; then
  NODE_BIN="$(sed -n 's/^export MEMORY_BANK_NODE="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p' "$ENV_FILE" | head -1)"
fi
[ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ] || NODE_BIN="$(command -v node 2>/dev/null || true)"
if [ -z "$NODE_BIN" ]; then
  printf '%s resolve-weekly: no node runtime\n' "$(date -u +%FT%TZ)" >> "$LOG_DIR/lane.log"
  exit 3
fi

if ! mkdir "$LOCK" 2>/dev/null; then
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +360 2>/dev/null)" ]; then
    rmdir "$LOCK" 2>/dev/null || rm -rf "$LOCK"
    mkdir "$LOCK" 2>/dev/null || { printf '%s resolve-weekly: lock contention\n' "$(date -u +%FT%TZ)" >> "$LOG_DIR/lane.log"; exit 0; }
  else
    printf '%s resolve-weekly: already running (lock %s)\n' "$(date -u +%FT%TZ)" "$LOCK" >> "$LOG_DIR/lane.log"
    exit 0
  fi
fi
trap 'rmdir "$LOCK" 2>/dev/null' EXIT INT TERM

# 판정기 인증 (2027-01-02). 판정 위원회는 Agent SDK 로 로컬 구독을 쓴다. Claude Code 를 team-ai 프록시로 보내는
# 머신에서는 프록시 토큰을 `teamai run claude` 만 주입하므로, launchd 가 부른 판정 호출은 매번
# "Invalid API key · Please run /login" 으로 끝난다. 2026-10-24 첫 런부터 10주 연속 judged 0/100×2축의 원인이
# 이것이었다 (같은 환경으로 1쌍을 재현해 확인). keystone 이 배포하는 headless-claude-env.sh 가 있으면 source 해서
# 대화형 세션과 같은 프록시 주소·토큰을 자식 프로세스에 넘긴다. 그 스크립트는 토큰을 출력하지 않고, 프록시 주소가
# 확정될 때만 토큰을 export 하며, 어떤 경우에도 호출자를 실패시키지 않는다. 파일이 없는 머신(프록시 없음)에서는
# 아무 일도 하지 않는다. 상태 한 줄만 로그에 남긴다.
HEADLESS_ENV="$HOME/.claude/scripts/headless-claude-env.sh"
KEYSTONE_HEADLESS_CLAUDE_ENV_STATUS=""
if [ -r "$HEADLESS_ENV" ]; then
  # shellcheck disable=SC1090
  . "$HEADLESS_ENV" || true
fi

printf '%s resolve-weekly: start (apply=%s)\n' "$(date -u +%FT%TZ)" "${MEMORY_BANK_RESOLVE_APPLY:-0}" >> "$LOG_DIR/lane.log"
printf '%s resolve-weekly: headless-claude-env: %s\n' "$(date -u +%FT%TZ)" "${KEYSTONE_HEADLESS_CLAUDE_ENV_STATUS:-helper not found}" >> "$LOG_DIR/lane.log"
"$NODE_BIN" "$SELF_DIR/resolve-weekly.mjs" "$@" >> "$LOG_DIR/lane.log" 2>&1
rc=$?
printf '%s resolve-weekly: end rc=%s\n' "$(date -u +%FT%TZ)" "$rc" >> "$LOG_DIR/lane.log"
exit "$rc"
