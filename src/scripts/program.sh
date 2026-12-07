#!/usr/bin/env bash
# 프로그램 빌드·배포 (onchain_program §11.3).
#   bash src/scripts/program.sh build
#   bash src/scripts/program.sh deploy [--cluster localnet|devnet]
# devnet에 올릴 때는 SBPF v3로 빌드·배포해야 한다 (4.x 릴리스의 bin 폴더가 필요):
#   SBF_ARCH=v3 SBF_BIN_DIR=<solana 4.x 릴리스>/bin bun run program:build
#   SBF_BIN_DIR=<solana 4.x 릴리스>/bin bun run program:deploy -- --cluster devnet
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
  # devnet(4.5.0-rc.1)은 SBPF v0·v1 프로그램의 배포를 거절한다 ("sbpf_version ... not enabled").
  # v3는 Solana 4.5(platform-tools v1.57)의 cargo-build-sbf만 만들 수 있다.
  #   SBF_ARCH=v3          : 빌드 대상 (설정하면 --no-idl로 .so만 만들고 IDL은 따로 뽑는다)
  #   SBF_BIN_DIR=<bin 폴더>: 4.5 릴리스의 bin (그 안의 cargo-build-sbf를 쓴다)
  if [ -n "${SBF_ARCH:-}" ]; then
    # anchor build는 PATH의 다른 cargo-build-sbf를 불러 v3를 못 만든다. 4.5의 cargo-build-sbf를 직접 부른다.
    "${SBF_BIN_DIR:+$SBF_BIN_DIR/}cargo-build-sbf" --arch "$SBF_ARCH" \
      --manifest-path "$ANCHOR_DIR/programs/ad_vault/Cargo.toml" \
      --sbf-out-dir "$ANCHOR_DIR/target/deploy" 2>&1 | tee "$log"
    (cd "$ANCHOR_DIR" && mkdir -p target/idl target/types && anchor idl build -o target/idl/ad_vault.json -t target/types/ad_vault.ts 2>&1) | tee -a "$log"
  else
    (cd "$ANCHOR_DIR" && anchor build 2>&1) | tee "$log"
  fi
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
      # anchor program deploy는 쓰기 거래를 TPU(QUIC)로 보내는데 WSL에서 자주 놓친다("Max retries exceeded").
      # solana CLI로 RPC를 통해 직접 보낸다. IDL은 저장소의 src/shared/idl이 원본이라 온체인 IDL 업로드는 생략한다.
      # v3 .so는 3.1 CLI가 "활성화되지 않은 기능"으로 거절하므로 SBF_BIN_DIR(4.x)의 solana를 쓴다.
      "${SBF_BIN_DIR:+$SBF_BIN_DIR/}solana" program deploy "$ANCHOR_DIR/target/deploy/ad_vault.so" \
        --program-id "$ANCHOR_DIR/target/deploy/ad_vault-keypair.json" \
        -u "${DEVNET_RPC_URL:-https://api.devnet.solana.com}" -k "$KEYS_DIR/platform.json" \
        --use-rpc --with-compute-unit-price 100000 --max-sign-attempts 100 \
        ${DEPLOY_BUFFER:+--buffer "$DEPLOY_BUFFER"} ${DEPLOY_VERBOSE:+-v}
      # 중간에 끊겼다면: 출력된 12단어로 버퍼 키를 복원해 DEPLOY_BUFFER=<키 파일>로 이어서 올린다
      ;;
    *)
      echo "cluster는 localnet 또는 devnet" >&2
      exit 4
      ;;
  esac
}

cmd_buffers() {
  # 배포가 중간에 끊기면 버퍼 계정에 SOL이 묶인다. 목록 확인 또는 회수 (devnet).
  local rpc="${DEVNET_RPC_URL:-https://api.devnet.solana.com}"
  case "${2:-show}" in
    show) solana program show --buffers -u "$rpc" -k "$KEYS_DIR/platform.json" ;;
    close) solana program close --buffers -u "$rpc" -k "$KEYS_DIR/platform.json" ;;
    *) echo "사용법: program.sh buffers show|close" >&2; exit 1 ;;
  esac
}

case "${1:-}" in
  build) cmd_build ;;
  deploy) cmd_deploy "$@" ;;
  buffers) cmd_buffers "$@" ;;
  *) echo "사용법: program.sh build | deploy [--cluster localnet|devnet] | buffers show|close" >&2; exit 1 ;;
esac
