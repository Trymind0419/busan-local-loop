#!/usr/bin/env bash
# 데모 웹 실행 — 저장소 루트의 .env·.ports.env.local을 읽고 Next.js를 APP_PORT로 켠다.
#   bash scripts/run.sh dev     # 개발 서버 (Turbopack)
#   bash scripts/run.sh build   # 배포용 빌드
#   bash scripts/run.sh start   # 빌드한 것을 실행 (휴대폰 시연은 이쪽이 빠르다)
# 웹은 기본으로 devnet을 쓴다 (SOLANA_CLUSTER를 .env나 셸에서 주면 그 값). devnet RPC는 .env의 DEVNET_RPC_URL(서버 전용).
set -euo pipefail

WEB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(git -C "$WEB_DIR" rev-parse --show-toplevel)"

# 셸에서 먼저 준 값이 .env보다 우선한다.
PRESET_CLUSTER="${SOLANA_CLUSTER:-}"
PRESET_BASE="${PUBLIC_BASE_URL:-}"
PRESET_SKIP="${DEMO_SKIP_PRECHECK:-}"
set -a
# shellcheck disable=SC1091
[ -f "$ROOT/.env" ] && . "$ROOT/.env"
# shellcheck disable=SC1091
[ -f "$ROOT/.ports.env.local" ] && . "$ROOT/.ports.env.local"
set +a
[ -n "$PRESET_CLUSTER" ] && SOLANA_CLUSTER="$PRESET_CLUSTER"
[ -n "$PRESET_BASE" ] && PUBLIC_BASE_URL="$PRESET_BASE"
[ -n "$PRESET_SKIP" ] && DEMO_SKIP_PRECHECK="$PRESET_SKIP"

export SOLANA_CLUSTER="${SOLANA_CLUSTER:-devnet}"
export APP_PORT="${APP_PORT:-9100}"
# 바인딩 주소. 기본은 이 PC에서만 접속(127.0.0.1) — 휴대폰은 같은 PC의 cloudflared 터널(HTTPS)로 들어온다.
# 같은 와이파이의 기기에서 http://<PC IP>:포트로 열어야 할 때만 APP_HOST=0.0.0.0. 그때는 데모 서명 보조가 꺼진다 (ADR-015).
export APP_HOST="${APP_HOST:-127.0.0.1}"
export REPO_ROOT="$ROOT"
export NEXT_TELEMETRY_DISABLED=1
export PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-}"
export DEMO_SKIP_PRECHECK="${DEMO_SKIP_PRECHECK:-false}"

if ! command -v node >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh" >/dev/null
fi

NEXT_BIN="$WEB_DIR/node_modules/.bin/next"
[ -x "$NEXT_BIN" ] || NEXT_BIN="$WEB_DIR/../node_modules/.bin/next"

cd "$WEB_DIR"
echo "[web] cluster=$SOLANA_CLUSTER host=$APP_HOST port=$APP_PORT public=${PUBLIC_BASE_URL:-(요청 주소)} skip_precheck=$DEMO_SKIP_PRECHECK"
case "${1:-dev}" in
  dev) exec "$NEXT_BIN" dev -p "$APP_PORT" -H "$APP_HOST" ;;
  build) exec "$NEXT_BIN" build ;;
  start) exec "$NEXT_BIN" start -p "$APP_PORT" -H "$APP_HOST" ;;
  *) echo "사용법: bash scripts/run.sh dev|build|start" >&2; exit 1 ;;
esac
