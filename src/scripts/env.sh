#!/usr/bin/env bash
# 셸 스크립트 공통 준비 (onchain_program §11.1의 "셸 준비" 블록). source로 불러 쓴다.
# 저장소 루트 기준으로 .env · .ports.env.local을 읽고 KEYS_DIR·RPC_URL을 정한다.

REPO_ROOT_DIR="${REPO_ROOT:-$(git rev-parse --show-toplevel)}"
set -a
[ -f "$REPO_ROOT_DIR/.env" ] && . "$REPO_ROOT_DIR/.env"
[ -f "$REPO_ROOT_DIR/.ports.env.local" ] && . "$REPO_ROOT_DIR/.ports.env.local"
set +a

RPC_PORT="${RPC_PORT:-8899}"
APP_PORT="${APP_PORT:-9100}"
case "${KEYS_DIR:-.keys}" in
  /*) ;;
  *) KEYS_DIR="$REPO_ROOT_DIR/${KEYS_DIR:-.keys}" ;;
esac
RPC_URL="http://127.0.0.1:$RPC_PORT"
export RPC_PORT APP_PORT KEYS_DIR RPC_URL REPO_ROOT_DIR
