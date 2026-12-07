#!/usr/bin/env bash
# 동시 작업 현황판 (Active-Work Board) — 여러 워크트리의 에이전트가 "누가 어느 파일을 맡았는지" 공유한다.
#
# 보드 파일은 git 공용 폴더(.git/active-work.tsv)에 있어서, Orca 등으로 만든 모든 워크트리가
# 같은 파일을 본다. 손으로 고치지 말고 이 스크립트로만 다룬다. (git 이 추적하지 않으므로 커밋되지 않는다.)
#
# 사용법:
#   AGENT_NAME=claude bash scripts/board.sh claim "작업 설명" app/src/board shared/src   # 담당 파일(폴더) 등록
#   bash scripts/board.sh show                                                           # 현황 보기
#   bash scripts/board.sh release                                                        # 내 항목 지우기 (인수인계 때)
#   bash scripts/board.sh clean                                                          # 사라진 워크트리의 항목 정리
#
# 담당 경로가 다른 에이전트의 경로와 겹치면 claim 은 종료코드 2 로 실패한다 → 작업을 시작하지 말고 오너에게 알린다.
# 현황판 폴더에 쓸 수 없으면(샌드박스) 종료코드 3 → 오너에게 알리고 인수인계 파일에 미등록 사실을 적는다.
# 경로 "." 은 저장소 전체를 뜻하며 모든 경로와 겹친다.

set -u

TOP="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "git 저장소 안에서 실행하세요." >&2; exit 1; }
COMMON="$(cd "$TOP" && cd "$(git rev-parse --git-common-dir)" && pwd)"
BOARD="$COMMON/active-work.tsv"
LOCKD="$COMMON/active-work.lock.d"
AGENT="${AGENT_NAME:-unknown}"
BRANCH="$(git -C "$TOP" branch --show-current 2>/dev/null)"
[ -n "$BRANCH" ] || BRANCH="-"
NOW="$(date +%s)"

usage() {
  sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
}

# 경로 정리: 앞의 ./ 와 뒤의 / 를 없애고, "." 은 빈 문자열(= 전체)로 취급한다
norm() {
  local p="${1#./}"
  p="${p%/}"
  [ "$p" = "." ] && p=""
  printf '%s' "$p"
}

# 두 경로가 같거나 한쪽이 다른 쪽의 하위 폴더이면 겹침(종료코드 0)
overlap() {
  local a="$1" b="$2"
  if [ -z "$a" ] || [ -z "$b" ]; then return 0; fi
  if [ "$a" = "$b" ]; then return 0; fi
  case "$a/" in "$b"/*) return 0 ;; esac
  case "$b/" in "$a"/*) return 0 ;; esac
  return 1
}

# 현황판 폴더에 쓸 수 없으면(샌드박스 제한 등) 조용히 건너뛰지 않고 이유와 해결법을 알린다 (종료코드 3)
need_writable() {
  if [ ! -w "$COMMON" ]; then
    echo "🔒 현황판 폴더에 쓸 수 없습니다: $COMMON" >&2
    echo "   샌드박스(권한) 제한일 가능성이 큽니다. 조용히 건너뛰지 말고 오너에게 알리세요." >&2
    echo "   - Codex: 오너 PC 의 ~/.codex/config.toml 에 [sandbox_workspace_write] writable_roots = [\"$COMMON\"] 를 추가하거나, 승인 창이 뜨면 허용 (레포에 커밋하지 않는 PC별 설정)." >&2
    echo "   - 허용 전에는: 인수인계 파일 맨 위에 '현황판 미등록(권한): 담당 경로 ...' 를 적고, 통합 담당에게 담당 경로를 말로 알리세요." >&2
    exit 3
  fi
}

lock() {
  need_writable
  local i=0
  until mkdir "$LOCKD" 2>/dev/null; do
    i=$((i + 1))
    if [ "$i" -gt 50 ]; then
      echo "보드 잠금을 잡지 못했습니다. 다른 에이전트가 쓰는 중이거나 $LOCKD 가 남아 있습니다 (오래 남았다면 오너가 지우세요)." >&2
      exit 1
    fi
    sleep 0.1
  done
  trap 'rmdir "$LOCKD" 2>/dev/null' EXIT
}

age_text() {
  local s=$((NOW - $1))
  if [ "$s" -lt 120 ]; then echo "${s}초 전"
  elif [ "$s" -lt 7200 ]; then echo "$((s / 60))분 전"
  elif [ "$s" -lt 172800 ]; then echo "$((s / 3600))시간 전"
  else echo "$((s / 86400))일 전"
  fi
}

cmd_show() {
  if [ ! -s "$BOARD" ]; then
    echo "(현황판 비어 있음 — 등록된 동시 작업 없음)"
    return 0
  fi
  while IFS=$'\t' read -r a br wt tk ps ts; do
    [ -z "$wt" ] && continue
    local mark=""
    [ "$wt" = "$TOP" ] && mark=" ← 여기(내 작업대)"
    [ -d "$wt" ] || mark="$mark ⚠️ 작업대 폴더가 없음 (board.sh clean)"
    [ $((NOW - ts)) -ge 86400 ] && mark="$mark ⚠️ 24시간 넘음"
    echo "• [$a] 브랜치 $br — $tk"
    echo "    담당: $ps | 작업대: $wt | 등록: $(age_text "$ts")$mark"
  done < "$BOARD"
}

cmd_claim() {
  [ $# -ge 2 ] || usage
  local task="$1"
  shift
  local mine=() p
  for p in "$@"; do mine+=("$(norm "$p")"); done

  lock
  touch "$BOARD"
  local conflicts=0 a br wt tk ps ts m t
  while IFS=$'\t' read -r a br wt tk ps ts; do
    [ -z "$wt" ] && continue
    [ "$wt" = "$TOP" ] && continue
    [ -d "$wt" ] || continue
    local theirs=()
    IFS=',' read -ra theirs <<< "$ps"
    for m in "${mine[@]}"; do
      for t in "${theirs[@]}"; do
        if overlap "$m" "$(norm "$t")"; then
          echo "🛑 겹침: 내 경로 '${m:-.}' ↔ [$a] '${t}' (브랜치 $br — $tk)"
          conflicts=1
        fi
      done
    done
  done < "$BOARD"

  if [ "$conflicts" -ne 0 ]; then
    echo "   👉 작업을 시작하지 말고 오너에게 알리세요. (담당을 나누거나, 먼저 끝난 쪽을 기다립니다.)"
    exit 2
  fi

  local tmp
  tmp="$(mktemp)"
  awk -F'\t' -v wt="$TOP" '$3 != wt' "$BOARD" > "$tmp"
  local joined
  joined="$(IFS=','; echo "${mine[*]}")"
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$AGENT" "$BRANCH" "$TOP" "$task" "${joined:-.}" "$NOW" >> "$tmp"
  cat "$tmp" > "$BOARD"
  rm -f "$tmp"
  echo "✅ 현황판에 등록: [$AGENT] $BRANCH — $task (담당: ${joined:-.})"
}

cmd_release() {
  lock
  touch "$BOARD"
  local tmp
  tmp="$(mktemp)"
  awk -F'\t' -v wt="$TOP" '$3 != wt' "$BOARD" > "$tmp"
  cat "$tmp" > "$BOARD"
  rm -f "$tmp"
  echo "✅ 현황판에서 내 항목을 지웠습니다 ($TOP)"
}

cmd_clean() {
  lock
  touch "$BOARD"
  local tmp wt removed=0 line
  tmp="$(mktemp)"
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    wt="$(printf '%s' "$line" | awk -F'\t' '{print $3}')"
    if [ -d "$wt" ]; then
      printf '%s\n' "$line" >> "$tmp"
    else
      removed=$((removed + 1))
    fi
  done < "$BOARD"
  cat "$tmp" > "$BOARD"
  rm -f "$tmp"
  echo "✅ 사라진 작업대의 항목 ${removed}개를 정리했습니다."
}

case "${1:-show}" in
  show) cmd_show ;;
  claim) shift; cmd_claim "$@" ;;
  release) cmd_release ;;
  clean) cmd_clean ;;
  *) usage ;;
esac
