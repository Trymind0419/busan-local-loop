#!/usr/bin/env bash
# 휴대폰(Phantom) 시연용 HTTPS 터널 — cloudflared quick tunnel로 APP_PORT를 https://<무작위>.trycloudflare.com 에 연다.
# 출력된 https 주소를 PUBLIC_BASE_URL로 주고 웹을 다시 켜면 QR이 그 주소를 담는다:
#   PUBLIC_BASE_URL=https://xxxx.trycloudflare.com bash scripts/run.sh start
# (PUBLIC_BASE_URL을 비워 두면 서버가 요청이 들어온 주소로 QR을 만들므로, 터널 주소로 가게 화면을 열어도 된다.)
# cloudflared가 없으면: https://github.com/cloudflare/cloudflared/releases 에서 cloudflared-linux-amd64를 받아
# CLOUDFLARED=<파일 경로>로 주거나 PATH에 둔다.
set -euo pipefail
WEB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(git -C "$WEB_DIR" rev-parse --show-toplevel)"
# shellcheck disable=SC1091
[ -f "$ROOT/.ports.env.local" ] && . "$ROOT/.ports.env.local"
APP_PORT="${APP_PORT:-9100}"
BIN="${CLOUDFLARED:-$(command -v cloudflared || true)}"
if [ -z "$BIN" ] || [ ! -x "$BIN" ]; then
  echo "cloudflared가 없습니다. 위 주석의 설치 방법을 보세요." >&2
  exit 1
fi
# WSL에서는 QUIC(UDP)이 막혀 연결이 안 된다 (3a의 TPU 전송과 같은 증상) → http2로 고정.
exec "$BIN" tunnel --no-autoupdate --protocol http2 --url "http://localhost:$APP_PORT"
