# 3a단계 광고비 금고 프로그램 인수인계

- 날짜·에이전트·브랜치: 2026-12-08 · claude · `Trymind0419/claude-program`
- 단계: 2(개발) — 3a. 다음은 Codex 검수와 3b(웹·지갑 연결)

## 한 것

**프로그램** (`src/anchor/programs/ad_vault/`): 명령 5개 `init_config`·`register_creator`·`deposit`·`pay`(`expect_reward`)·`withdraw`. 같은 주문 재사용·만료 주문·금액/가게 불일치(공동 서명)를 거절하고, 예산이 모자라면 `6002`, 보상 없는 결제도 처리한다. 오류 6000~6009. 금액은 `ad_fee = floor(금액×10%)`, 크리에이터 40%·포인트 20%·플랫폼은 나머지.

**공용 코드** (`src/shared/`): IDL(`idl/`), 상수, PDA, 정산 계산(`settlement.ts`), 거래 만들기(`tx.ts`), 토큰 도구(`token2022.ts`), 환경·배치 파일(`env.ts`).

**스크립트** (`src/scripts/`): `seed:token`, `seed:onchain`, `demo:reset`(+ `localnet.sh`·`program.sh`·`ts.sh`·`env.sh`).

**테스트** (`src/tests/`): 단위 + Surfpool 시나리오.

**devnet 배포 완료**
- 프로그램 `AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA` — https://explorer.solana.com/address/AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA?cluster=devnet
- 배포 거래 `3msUtVu9CrKgHWF6Ap87FXRcbrt9gqqMQWSHqDwuPeHTV9h9By9tWBBmp52wyfYXceUXYkP5at4Tc24uEoazCCxV` — https://explorer.solana.com/tx/3msUtVu9CrKgHWF6Ap87FXRcbrt9gqqMQWSHqDwuPeHTV9h9By9tWBBmp52wyfYXceUXYkP5at4Tc24uEoazCCxV?cluster=devnet
- 결제 토큰(Token-2022, 소수 0) `6bLEWhifWMSi8ahAJiwrD1vwmCUVsGbJM8o5HqRFWjZp` — https://explorer.solana.com/address/6bLEWhifWMSi8ahAJiwrD1vwmCUVsGbJM8o5HqRFWjZp?cluster=devnet
- Config `CUuemSiQRWdZbuG73h6q3Tuqy1qvV8VxySSgHSDBmwcB` — https://explorer.solana.com/address/CUuemSiQRWdZbuG73h6q3Tuqy1qvV8VxySSgHSDBmwcB?cluster=devnet
- 시드 거래(바로 이어서 실행, `init_config` 선점 방지):
  - `init_config(1000, 4000, 2000)` https://explorer.solana.com/tx/3fZ2QFD6aPiGQBKZnkH3bU8iD5aYM8J7N3SYb9exWxkMNdCGNmw3LbSCFnKAjj5UuM3wJcWrf83PAcj9xraLN8UU?cluster=devnet
  - `register_creator` https://explorer.solana.com/tx/JiZhKxuFZhhNnrYXyu4CDoxYi4hYvodTNEU3KiYjdtsYtRV6Q8a8hx7sfUBAtNZ92HXhxSUdE65QBvm4TxqpJXe?cluster=devnet
  - `deposit(50000)` 가게 B https://explorer.solana.com/tx/4j1aNWXD8eorvR5b5H4cSMsGmJWNNtcjqYRSaPW51A4aKipgjwz8B1hXZzoQoSMEKcqqVjr7KY8FmKNKTzkBtTta?cluster=devnet
  - 토큰 발행·ATA·SOL 보충 거래는 `seed:token` 출력에 있고, 주소는 `src/shared/deployments/devnet.json`에 모두 있다.
- devnet 시드 결과: 토큰 가게 A 100000·관광객 1 40000·관광객 2 20000, 가게 B는 50000을 금고에 입금(지갑 잔액 0). platform SOL 약 3.96.

## 테스트 결과 (필수 3줄)

| 명령 | 결과 |
|---|---|
| `cargo test --lib` (`bun run test:unit` 앞부분) | 7 통과 |
| `bun run test:unit` (TS 부분) | 26 통과, 0 실패 |
| `localnet:up` → `program:build` → `program:deploy` → `seed:token` → `seed:onchain` → `test:scenario` | 시나리오 **27** 통과, 0 실패 (**SBPF v3 `.so`로**, 새 Surfpool에서. 20 + 보강한 "오류 실측" 7) |
| `bun run typecheck` | 오류 없음 |

- `pay` 계산 비용: v0 빌드 약 66~69k CU, **v3 빌드 68,229 CU**(첫 코스 결제), `Stack offset` 경고 없음.
- 시나리오는 새 체인에서만 통과한다(상태가 남아 있으면 20개 중 일부가 실패). 다시 돌리기 전에 `localnet:down` → `localnet:up`.

## devnet 배포 기록 (실패 원인·회수·최종 방법)

1. `anchor program deploy`: 쓰기 거래를 TPU(QUIC)로 보내는데 WSL에서 `Max retries exceeded`. → 중단.
2. `solana program deploy --use-rpc`(공용 RPC): `429`. 오너 지시로 `.env`의 `DEVNET_RPC_URL`(Helius)로 교체.
3. 업로드가 끝나도 마지막 명령에서 `invalid account data for instruction`: **SBPF 버전 문제**. devnet은 4.5.0-rc.1이라 v0·v1 `.so` 배포를 거절한다(`Detected sbpf_version required by the executable which are not enabled`). Surfpool은 v0도 받아서 로컬에서는 드러나지 않았다.
4. v3 빌드는 기본 설치(Solana 3.1.10, platform-tools v1.52)로는 불가(`sbpfv3-solana-solana` 타깃 없음). Solana **4.4.2**(platform-tools v1.57)의 `cargo-build-sbf --arch v3`로 빌드(ELF `Flags: 0x3`)하고, 3.1.10 CLI는 v3를 "활성화되지 않은 기능"으로 거절하므로 **4.4.2 `solana` CLI로 배포**했다.
5. 끊긴 배포가 남긴 버퍼 계정에 SOL이 묶인다. `solana program close --buffers`로 회수: platform 3.9665 → 4.9991 SOL(약 +1.03). 마지막 확인 때 남은 버퍼 없음.
6. **최종 방법**: `SBF_ARCH=v3 SBF_BIN_DIR=<solana 4.x 릴리스>/bin bun run program:build` → `SBF_BIN_DIR=<같은 폴더> bun run program:deploy -- --cluster devnet` (내부는 `solana program deploy --use-rpc --with-compute-unit-price 100000 --max-sign-attempts 100`). 배포 직후 `seed:token`·`seed:onchain`을 devnet으로 실행했다.
7. 온체인 IDL 업로드는 하지 않았다. IDL 원본은 `src/shared/idl/`(저장소).

## onchain_program §11.4 "확인하지 못한 것" 결과

1. CU·스택: 측정 완료. v0 약 66~69k CU, v3 68,229 CU, 스택 경고 없음.
2. devnet 배포: **완료** (위).
3. Surfpool 실행: **완료** (시나리오 20).
4. 오류 번호: **모두 실측, 명세와 다른 것 없음 → 프로그램 수정 없음.** 시나리오에서 `6000`·`6001`·`6002`·`6003`·`6005`·`6006`·`6007`, `already in use`(`order_record` 재사용·`init_config` 두 번째), `2040`(본인 결제는 `6004`보다 먼저 `2040`)을 확인했다. 보강 시험("오류 실측" 7개)에서 코드와 막힌 계정 이름까지 확인한 것:
   - `3010` — 가게 서명 없는 인출(`merchant`), 공동 서명을 뺀 결제(`platform_signer`). 공동 서명을 빼도 주문 약속을 건너뛸 수 없다.
   - `3012` — 금고 없는 가게로 결제(`merchant_vault`), 등록 안 된 제작자(`creator_escrow`).
   - `2006` — 다른 가게의 `vault_token`, 다른 지갑의 `visit_record` 끼워 넣기.
   - `4100` — 같은 프로그램을 `surfnet_cloneProgramAccount`로 다른 주소에 복제해 호출(로그 `AnchorError occurred.`, 계정 이름 없음).
   - `2003` — decimals 2 민트로 `init_config`(`payment_mint`). Config가 있으면 init이 먼저라 `already in use`가 나므로, Config·포인트 재원을 `surfnet_setAccount`로 잠깐 지웠다가 같은 바이트로 되살린다(마지막 시험, 되살림까지 검사).
   - `Custom(1)` Token-2022 — 토큰 부족 결제·예치(로그 `Error: insufficient funds`). `Custom(1)` 시스템 — SOL 적은 새 지갑의 첫 결제(로그 `Transfer: insufficient lamports …`). 둘 다 "처음 실패한 프로그램"으로 구분한다.
   - `2001`은 시드 검사가 먼저 막아 정상 경로로는 안 난다(방어용, 미실측).
   - 명세 `onchain_program.md` §5.1의 "확인" 칸과 §11.4 #1·#4를 고쳤다.
5. JS 묶음: bun + Node(`tsx`)로 동작, `@anchor-lang/core` 1.1.2 고정. `workspaces`는 시험하지 않았다.
6. devnet 시계 어긋남: 측정하지 않았다(만료 판정이 `now ≤ expires_at`이라 3b에서 여유를 두고 확인).
7. Phantom: 3b 몫.
8. 변조 거래 오류: Surfpool에서는 `Signature verification failed.`. devnet 전송은 측정하지 않았다.

## 못 한 것

- devnet 시연(시연 1·2 등)과 `demo:reset --new-cast`는 지시대로 돌리지 않았다. 그래서 `.keys/`의 지갑 키는 바뀌지 않았다.
- devnet 시계 어긋남. 오류 코드는 Surfpool에서만 실측했다(devnet에서 거절 거래를 보내 보지는 않았다).

## 다음 에이전트가 할 일

1. **Codex 검수**: 브랜치 `Trymind0419/claude-program` 전체. 특히 `pay`의 계정 검증·공동 서명, `deposit`/`withdraw` 권한, 정산 올림·내림.
2. **오너/통합 담당**: 작업대 `.keys/`의 `ad_vault-keypair.json`·`payment_mint.json`을 메인 폴더 `.keys/`에 덮어써 복사(이 키 없이는 프로그램 업그레이드·같은 민트 사용이 안 된다). 키는 커밋하지 않는다.
3. **3b**: `src/shared/deployments/devnet.json`과 `src/shared/idl/`을 읽어 앱·지갑 연결.

## 함정·결정

- **SBPF 버전**: devnet에는 v3만 올라간다. 기본 설치 도구로 만든 `.so`는 로컬에서만 된다. `SBF_ARCH`/`SBF_BIN_DIR`를 빠뜨리면 v0가 만들어진다(`readelf -h anchor/target/deploy/ad_vault.so`의 `Flags: 0x3`로 확인).
- 4.x `cargo-build-sbf`를 한 번 부르면 공용 `~/.rustup`의 `solana` 도구체인 링크가 platform-tools v1.57로 바뀐다(다른 작업대에도 영향). 기본(v0) 빌드가 이상해지면 이 링크를 의심한다(되돌리는 방법은 확인하지 못했다).
- v3 빌드 중 한 번 rustc가 SIGSEGV로 죽었다(컴파일러 내부 오류). 같은 명령을 다시 돌리면 통과했다.
- `anchor build -- --arch X`는 IDL용 `cargo test`에도 인자를 넘겨 실패한다. 그래서 v3 경로는 `cargo-build-sbf`를 직접 부르고 IDL은 `anchor idl build`로 따로 뽑는다.
- `@solana/spl-token`은 Node 24에서 `bigint-buffer` 네이티브 충돌(종료 134)이 나서 빼고 `shared/token2022.ts`로 대체했다.
- 스크립트는 `scripts/ts.sh`가 `.env`·`.ports.env.local`을 읽고 `node --import tsx`로 돌린다. `RPC_PORT`가 없으면 8899로 가서 연결이 거절된다.
- `ALLOW_NEW_CAST_LOCALNET=true`는 **시험 전용**이다(localnet에서 `demo:reset --new-cast`를 허용). 평소엔 종료 코드 4.
- `shared/deployments/localnet.json`은 `.gitignore`. `devnet.json`만 커밋(공개 주소뿐).
- **키 노출 사고**: `DEVNET_RPC_URL`(Helius 키 포함)이 이 세션 출력에 두 번 찍혔다(`solana -v`, 시드 스크립트의 RPC 출력). 파일·커밋·인수인계에는 들어가지 않았다. 스크립트 로그는 `redactRpc`로 호스트만 찍도록 고쳤다. **그래도 이 세션 기록에는 남았으니 오너가 Helius 키를 새로 발급해 `.env`를 바꾸는 것을 권한다.**
- 버퍼 키 12단어가 배포 출력에 찍혔으나 이미 쓰인 버퍼의 것이라 무해하다.

## 확인 방법

- 프로그램: `solana program show AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA -u devnet` → Owner `BPFLoaderUpgradeab1e…`, Data Length 345280.
- 시드: `bun run seed:onchain -- --cluster devnet`을 다시 돌려도 이미 있는 것은 건너뛴다(멱등).
- 로컬 전체: `bun run localnet:up`(별도 터미널) → `program:build` → `program:deploy` → `seed:token` → `seed:onchain` → `bun run test:scenario` → 27 통과 (각 "오류 실측" 시험이 실제 오류 줄을 출력한다). 단위: `bun run test:unit` → Rust 7 + TS 26 통과.
- v3 확인: `readelf -h src/anchor/target/deploy/ad_vault.so` → `Flags: 0x3`.
