#!/usr/bin/env bash
# 새 워크트리(작업대) 준비 스크립트 — Orca 가 작업대를 만들 때 orca.yaml 의 setup 으로 자동 실행한다.
# Orca 밖에서 만든 작업대라면 작업대 폴더 안에서 직접 실행:  bash scripts/worktree-setup.sh
#
# 하는 일 (모두 이 작업대 안에서만, 메인 폴더는 읽기만 한다):
#   1) git 이 추적하지 않는 것 복사: input/ 참고 자료, .env* 비밀 설정, .keys/ devnet 키 파일,
#      target/deploy/*-keypair.json (Anchor 프로그램 주소 키 — 작업대마다 새로 만들면 프로그램 주소가 달라진다)
#   2) package.json 이 있고 node_modules 가 없으면 의존성 설치 (잠금 파일에 맞춰 bun / pnpm / npm)
#   3) 이 작업대 전용 포트를 정해 .ports.env.local 에 저장 (여러 작업대의 웹 서버·로컬 체인이 포트를 두고 싸우지 않게)
#
# data/ (개발용 SQLite) 는 일부러 복사하지 않는다: 작업대끼리 DB 가 섞이지 않게 각자 새로 만든다.

set -u

TOP="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "git 저장소 안에서 실행하세요." >&2; exit 1; }
cd "$TOP" || exit 1

# 메인 작업대 = Orca 가 알려 주는 ORCA_ROOT_PATH, 없으면 git worktree list 의 첫 줄
MAIN="${ORCA_ROOT_PATH:-}"
if [ -z "$MAIN" ] || [ ! -d "$MAIN" ]; then
  MAIN="$(git worktree list --porcelain | awk '/^worktree /{print substr($0, 10); exit}')"
fi

if [ "$MAIN" = "$TOP" ]; then
  echo "ℹ️ 여기는 메인 폴더입니다. 준비할 것이 없습니다. (이 스크립트는 새 작업대용)"
  exit 0
fi

echo "🪑 작업대 준비: $TOP"
echo "   메인 폴더: $MAIN"

# 폴더 하나를 메인에서 복사한다 (이미 있는 파일은 덮어쓰지 않는다). 인자: 폴더 상대경로, 찾을 이름 패턴
copy_dir() {
  local dir="$1" pattern="${2:-*}" n=0 f rel
  [ -d "$MAIN/$dir" ] || { echo 0; return; }
  while IFS= read -r -d '' f; do
    rel="${f#"$MAIN"/}"
    case "$rel" in */.gitkeep) continue ;; esac
    if [ ! -e "$rel" ]; then
      mkdir -p "$(dirname "$rel")"
      cp -p "$f" "$rel"
      n=$((n + 1))
    fi
  done < <(find "$MAIN/$dir" -type f -name "$pattern" -print0)
  echo "$n"
}

# 1) git 밖의 파일 복사
mkdir -p input
echo "📎 input/ 복사: $(copy_dir input)개 (읽기 전용 참고용)"

envcopied=0
for f in "$MAIN"/.env "$MAIN"/.env.*; do
  [ -f "$f" ] || continue
  name="$(basename "$f")"
  case "$name" in .env.example | .env.template) continue ;; esac
  if [ ! -e "$name" ]; then
    cp -p "$f" "$name"
    envcopied=$((envcopied + 1))
  fi
done
echo "🔑 .env 계열 복사: ${envcopied}개 (git 에 올리지 마세요)"
echo "🔑 .keys/ (devnet 키) 복사: $(copy_dir .keys)개"
echo "🔑 Anchor 프로그램 주소 키 복사: $(copy_dir target/deploy '*-keypair.json')개"

# 2) 의존성 설치 (package.json 이 있는 폴더마다, node_modules 가 없을 때만)
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
while IFS= read -r pj; do
  d="$(dirname "$pj")"
  [ -d "$d/node_modules" ] && continue
  if [ -f "$d/bun.lock" ] || [ -f "$d/bun.lockb" ]; then
    tool="bun install --frozen-lockfile"; need="bun"
  elif [ -f "$d/pnpm-lock.yaml" ]; then
    tool="pnpm install --frozen-lockfile"; need="pnpm"
  elif [ -f "$d/package-lock.json" ]; then
    tool="npm ci"; need="npm"
  else
    tool="bun install"; need="bun"
  fi
  if command -v "$need" >/dev/null 2>&1; then
    echo "📦 $d: $tool ..."
    (cd "$d" && $tool)
  else
    echo "  [ACTION] $need 이 없어 $d 의 의존성을 설치하지 못했습니다. 설치 뒤 '$tool' 을 실행하세요."
  fi
done < <(find . -maxdepth 3 -name package.json -not -path '*/node_modules/*' | sort)

# 3) 전용 포트: 작업대 순번(메인 0, 그다음 1, 2, ...) × 10 을 기본 포트에 더한다
idx="$(git worktree list --porcelain | awk -v top="$TOP" '/^worktree /{n++; if (substr($0, 10) == top) {print n - 1; exit}}')"
idx="${idx:-1}"
APP_PORT=$((9100 + idx * 10))
RPC_PORT=$((8899 + idx * 10))
printf 'export APP_PORT=%s\nexport RPC_PORT=%s\n' "$APP_PORT" "$RPC_PORT" > .ports.env.local
echo "🔌 이 작업대 전용 포트: 웹 $APP_PORT · 로컬 체인(Surfpool) RPC $RPC_PORT (.ports.env.local, git 제외)"
echo "   👉 웹 서버·로컬 체인을 켜기 전에:  source .ports.env.local"
echo ""
echo "✅ 준비 끝. 다음: proc/state/CURRENT_STATE.md 와 proc/spec/work-rules/agent_workflow.md 를 읽고,"
echo "   담당 파일 등록:  AGENT_NAME=<claude|codex|antigravity> bash scripts/board.sh claim \"작업 설명\" <경로...>"
