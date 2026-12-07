#!/usr/bin/env bash
# TS 실행 래퍼: 셸 준비(.env·.ports.env.local → RPC_PORT, KEYS_DIR)를 먼저 하고 Node + tsx로 실행한다.
#   bash scripts/ts.sh scripts/1_create_token2022.ts --cluster devnet
#   bash scripts/ts.sh --test tests/unit/*.test.ts
set -euo pipefail
. "$(dirname "$0")/env.sh"
exec node --import tsx "$@"
