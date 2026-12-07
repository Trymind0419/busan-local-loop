#!/usr/bin/env bash
# Surfpool 켜기/끄기 (onchain_program §11.2). up은 포그라운드로 계속 돈다.
#   bash src/scripts/localnet.sh up | down
set -euo pipefail
. "$(dirname "$0")/env.sh"

case "${1:-}" in
  up)
    cd "$REPO_ROOT_DIR"
    exec surfpool start --offline --no-tui --no-studio --no-deploy \
      --port "$RPC_PORT" --ws-port "$((RPC_PORT + 1))" --studio-port "$((RPC_PORT + 2))" \
      --tpu-quic-port 0 \
      --airdrop-keypair-path "$KEYS_DIR/platform.json"
    ;;
  down)
    surfpool stop --port "$RPC_PORT"
    ;;
  *)
    echo "사용법: localnet.sh up|down" >&2
    exit 1
    ;;
esac
