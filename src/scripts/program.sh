#!/usr/bin/env bash
# 프로그램 빌드·배포 (onchain_program §11.3).
#   bash src/scripts/program.sh build
#   bash src/scripts/program.sh deploy [--cluster localnet|devnet]
# 주의: `anchor keys sync`는 실행하지 않는다 (소스의 declare_id!를 바꾼다).
set -euo pipefail
. "$(dirname "$0")/env.sh"

SRC_DIR="$REPO_ROOT_DIR/src"
ANCHOR_DIR="$SRC_DIR/anchor"
KEYPAIR_BACKUP="$KEYS_DIR/ad_vault-keypair.json"

ensure_keypair() {
  mkdir -p "$ANCHOR_DIR/target/deploy"
  if [ -f "$KEYPAIR_BACKUP" ]; then
    cp -n "$KEYPAIR_BACKUP" "$ANCHOR_DIR/target/deploy/ad_vault-keypair.json" 2>/dev/null || true
  fi
}

declared_id() {
  grep -o 'declare_id!("[^"]*")' "$ANCHOR_DIR/programs/ad_vault/src/lib.rs" | sed 's/declare_id!("\(.*\)")/\1/'
}

check_ids() {
  local keyed declared
  keyed="$(cd "$ANCHOR_DIR" && anchor keys list | awk '{print $2}')"
  declared="$(declared_id)"
  if [ "$keyed" != "$declared" ]; then
    echo "프로그램 키페어 주소($keyed)와 declare_id!($declared)가 다르다. 중단." >&2
    exit 1
  fi
  echo "프로그램 주소: $declared"
}

cmd_build() {
  ensure_keypair
  local log
  log="$(mktemp)"
  (cd "$ANCHOR_DIR" && anchor build 2>&1) | tee "$log"
  if grep -q 'Stack offset' "$log"; then
    echo "실패: 빌드 출력에 Stack offset 경고가 있다 (pay 계정을 Box로 감쌌는지 확인)" >&2
    exit 1
  fi
  if grep -qi 'Program ID mismatch' "$log"; then
    echo "실패: Program ID mismatch" >&2
    exit 1
  fi
  rm -f "$log"
  check_ids
  mkdir -p "$SRC_DIR/shared/idl"
  cp "$ANCHOR_DIR/target/idl/ad_vault.json" "$SRC_DIR/shared/idl/ad_vault.json"
  cp "$ANCHOR_DIR/target/types/ad_vault.ts" "$SRC_DIR/shared/idl/ad_vault.ts"
  echo "IDL 복사 완료: src/shared/idl/"
}

cmd_deploy() {
  local cluster="${SOLANA_CLUSTER:-localnet}"
  shift || true
  while [ $# -gt 0 ]; do
    case "$1" in
      --cluster) cluster="$2"; shift 2 ;;
      *) echo "알 수 없는 인자: $1" >&2; exit 1 ;;
    esac
  done
  ensure_keypair
  check_ids
  cd "$ANCHOR_DIR"
  case "$cluster" in
    localnet)
      anchor program deploy --provider.cluster "$RPC_URL" --provider.wallet "$KEYS_DIR/platform.json"
      ;;
    devnet)
      anchor program deploy --provider.cluster devnet --provider.wallet "$KEYS_DIR/platform.json"
      ;;
    *)
      echo "cluster는 localnet 또는 devnet" >&2
      exit 4
      ;;
  esac
}

case "${1:-}" in
  build) cmd_build ;;
  deploy) cmd_deploy "$@" ;;
  *) echo "사용법: program.sh build | deploy [--cluster localnet|devnet]" >&2; exit 1 ;;
esac
