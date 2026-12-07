# 온체인 프로그램 설계 — `ad_vault`

> 2026-12-07 2단계 설계 (Claude, `claude/design`). 3a단계(프로그램 개발)는 이 문서만 보고 Anchor 프로그램을 만들 수 있어야 한다. 기준: [PRD](../prd_hackathon.md) · [ADR-012](../decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) · [settlement_rules](../rules/settlement_rules.md) · [seed_data](../FSD/seed_data.md). 설계 중 새로 정한 것은 [ADR-013](../decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md)에 있다.
> 코드는 쓰지 않는다 (`src/`는 비어 있다). 이름·시드·인자·검사 순서·오류 코드가 계약이다.
> **실측 표시**: §2의 크기, §3의 `#[derive(Accounts)]` 블록, §3.4의 거래 크기, §5.1의 오류 코드는 2026-12-07에 저장소 밖 임시 폴더에서 Anchor 1.1.2로 컴파일(`anchor build`)하고 LiteSVM 0.10.0으로 돌려 확인했다. **명령 본문(검사·토큰 이동·기록)은 돌려 보지 않은 설계**다 — 3a가 구현하며 확인한다. 확인하지 못한 것은 §11.4에 모았다.

## 0. 한눈에

- 프로그램 이름 `ad_vault` (Anchor 1.1.2, Rust). 프로그램 주소는 3a가 `anchor init`으로 생긴 키페어로 정한다. 원본은 소스의 `declare_id!`와 IDL의 `address`이고(§10.2), 키페어 파일을 다루는 법은 §11.3이다.
- 명령 5개: `init_config`, `register_creator`(시드 등록 전용, ADR-013), `deposit`, `pay`, `withdraw`.
- 토큰은 **Token-2022, 소수점 0** 하나(`payment_mint`). 모든 토큰 이동은 `token_interface::transfer_checked`를 쓴다 (`anchor_spl::token`의 구 `Token` 프로그램 타입을 쓰지 않는다).
- 돈이 움직이는 규칙(광고비 계산, 40/20/40, 원자성, 인출 권한)은 모두 이 프로그램이 강제한다. 서버는 코스 귀속을 확인해 **공동 서명**할 뿐이다.
- 결제 결과의 기준은 온체인이다. `OrderRecord`에 영수증에 필요한 값을 전부 남겨, 화면이 거래 하나만 조회하면 스플릿 영수증을 그릴 수 있게 한다.

### 0.1 환경 기준 (WSL2, 2026-12-07 실측)

| 항목 | 기준 | 비고 |
|---|---|---|
| Anchor | CLI `Anchor 1.1.2` (`avm 1.2.2`). 크레이트는 `anchor-lang = "=1.1.2"`, `anchor-spl = "=1.1.2"` | 템플릿이 쓰는 `"1.1.2"`(캐럿)는 **1.2.2로 풀린다**. `=`로 고정하고 `Cargo.lock`을 커밋한다 |
| Solana CLI | `Solana CLI 3.1.10` (Agave), `cargo-build-sbf 3.1.10`, platform-tools `v1.52` | |
| Rust | Anchor 워크스페이스 안에서는 `1.89.0` (`anchor init`이 만드는 `rust-toolchain.toml`) | 바깥 기본 rustc는 1.100.1 |
| 로컬 체인 | `Surfpool 1.9.0` | 켜는 법·시계·초기화는 §11.2 |
| 결제 토큰 | `Token-2022 (decimals = 0)`, 확장 없음. 프로그램 ID `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` | |
| 토큰 API | `anchor_spl::token_interface`의 `Mint`·`TokenAccount`·`TokenInterface`·`TransferChecked` + `transfer_checked` | `anchor_spl::token`의 `Token`·`Transfer`·`transfer`는 쓰지 않는다 |
| TS 클라이언트 | `@anchor-lang/core` (옛 이름 `@coral-xyz/anchor`가 아니다) + `@solana/web3.js` 1.x | |
| Node · bun | `v24.10.0` · `1.4.5` | |

### 0.2 소스 배치 ([구현 초안 §1](../../plan/2026-12-07_구현초안.md)을 확정)

```text
src/
├── package.json · bun.lock · tsconfig.json   # 스크립트·테스트·공용 코드의 JS 의존성 (한 벌)
├── anchor/                  # Anchor 워크스페이스 (Rust만). Anchor.toml, Cargo.toml, Cargo.lock, rust-toolchain.toml
│   └── programs/ad_vault/
│       ├── Cargo.toml
│       └── src/  lib.rs · constants.rs · state.rs · error.rs · events.rs · math.rs
│                 instructions.rs · instructions/{init_config,register_creator,deposit,pay,withdraw}.rs
├── shared/                  # §10.2 — IDL, 상수, PDA, 금액 계산, 거래 조립, 배치 파일
├── scripts/                 # §8 — 1_create_token2022.ts, 2_init_onchain_seed.ts, 3_reset_demo.ts
├── tests/                   # §11.2 — TS 단위 테스트(체인 없이), Surfpool 시나리오 테스트
└── web/                     # 3b — Next.js
```

- 파일 이름은 `anchor init` 기본 템플릿(`--template multiple`)을 따른다 (`error.rs`, `instructions.rs`). **초안 §1과 다른 곳은 이 문서가 이긴다**: `errors.rs`·`anchor/tests/ad_vault.spec.ts` 없음, 명령은 5개, 민트 주소는 `constants.ts`가 아니라 배치 파일(§10.3), `3_reset_demo.ts`는 SQLite를 건드리지 않는다(§8.3), 크레이트는 템플릿 그대로가 아니라 `=1.1.2` 고정(§0.1).
- 3a의 현황판 등록 경로: `src/anchor src/shared src/scripts src/tests src/package.json src/bun.lock src/tsconfig.json .gitignore .env.example`.
- **`@solana/web3.js`와 `@anchor-lang/core`는 저장소에 한 벌만 설치한다.** 두 벌이면 `PublicKey`의 `instanceof`가 어긋나 Anchor 클라이언트가 계정을 거부한다. 그래서 `src/shared/`에는 `package.json`을 두지 않고, 3b는 `src/web/package.json`을 만들 때 `src/package.json`에 `"workspaces": ["web"]`를 추가한다. (이 묶음은 돌려 보지 않았다. 3b는 첫 작업으로 웹에서 `src/shared/pda.ts`를 불러 주소가 스크립트와 같은지 확인하고, 안 되면 인수인계에 적고 방법을 바꾼다.)

## 1. 상수와 설정

| 이름 | 값 | 위치 | 비고 |
|---|---|---|---|
| `BPS_DENOM` | `10_000` | 프로그램 상수 | |
| 광고비율 `ad_fee_bps` | `1_000` (10%) | `Config` (init_config 인자) | `[잠정]` 비율. 배포 뒤 바꾸지 않는다(변경 명령 없음) |
| 제작자 몫 `creator_bps` | `4_000` (광고비의 40%) | `Config` | |
| 포인트 몫 `point_bps` | `2_000` (광고비의 20%) | `Config` | 플랫폼 몫은 저장하지 않고 잔여로 계산 |
| 건당 광고비 상한 | **없음** | — | ADR-012 |
| 추천 최소 잔액 | `3_000` | **프로그램에 두지 않는다.** 서버 설정값(`src/shared/constants.ts`) | 프로그램은 이 값을 모른다. 추천 필터는 서버가 금고 잔액을 읽어 적용한다 |
| 주문 만료 | `300`초 / `3`초 | 서버가 `expires_at`을 정해 인자로 넘김 | 프로그램은 `now ≤ expires_at`만 검사 |

## 2. 계정 (PDA 6종 + 토큰 계정 3종)

모든 상태 계정의 앞 8바이트는 Anchor discriminator다. 정수는 모두 Borsh little-endian이다.

- 상태 구조체 6개는 `#[account]` + `#[derive(InitSpace)]`로 선언한다. **표의 필드 순서가 선언 순서이고, 표의 타입이 Rust 타입이다.**
- 계정을 만들 때는 숫자를 직접 쓰지 않고 `space = 8 + T::INIT_SPACE`를 쓴다. 표 마지막 줄의 숫자는 그 값의 실측이다 (여섯 개 모두 컴파일해 확인). 3a는 이 여섯 숫자를 `const` 단언으로 고정한다 (필드를 실수로 바꾸면 빌드가 깨지게).
- 토큰 계정 3종은 `space`를 쓰지 않는다 (Anchor가 Token-2022 기본 크기 165바이트로 만든다).

### 2.1 시드 한눈에

| 계정 | 종류 | 시드 | 소유 프로그램 / authority |
|---|---|---|---|
| `Config` | 상태 | `["config"]` | `ad_vault` |
| `MerchantVault` | 상태 | `["vault", merchant]` | `ad_vault` |
| `vault_token` | 토큰 계정 (Token-2022) | `["vault_token", merchant]` | authority = `MerchantVault` PDA |
| `VisitRecord` | 상태 | `["visit", merchant, tourist]` | `ad_vault` |
| `OrderRecord` | 상태 | `["order", merchant, order_id.to_le_bytes()]` | `ad_vault` |
| `TouristPoints` | 상태 | `["points", tourist]` | `ad_vault` |
| `CreatorEscrow` | 상태 | `["creator", creator]` | `ad_vault` |
| `creator_token` | 토큰 계정 (Token-2022) | `["creator_token", creator]` | authority = `CreatorEscrow` PDA |
| `point_reserve_token` | 토큰 계정 (Token-2022) | `["point_reserve"]` | authority = `Config` PDA |

`merchant`·`tourist`·`creator`는 각 **지갑 공개키**(32바이트)다. `order_id`는 `u64`이며 시드에는 little-endian 8바이트로 넣는다. 플랫폼 몫을 받는 `platform_token`은 PDA가 아니라 **플랫폼 지갑의 ATA**(Token-2022, `payment_mint`)이고 주소를 `Config`에 저장한다.

> **Q1 답 (ADR-013)**: `CreatorEscrow`·`PointReserve`의 토큰 계정은 ATA가 아니라 **프로그램이 `init`하는 PDA 토큰 계정**으로 둔다. 이유: (1) 주소가 시드만으로 정해져 서버·클라이언트가 계산할 수 있고, (2) authority가 PDA 하나로 고정되어 후속 지급(제작자 인출) 때 같은 시드로 서명하면 되며, (3) 생성은 `init_config`·`register_creator`(운영자 서명, 운영자가 Rent 부담)에서 끝나므로 **`pay` 거래 안에서는 토큰 계정을 만들지 않는다** (거래 크기·관광객 Rent 절약).

### 2.2 `Config` — 전역 설정 (1개)

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `authority` | `Pubkey` | 32 | 플랫폼 운영 키. `init_config`·`register_creator` 서명자이자 **`pay`의 공동 서명자(`platform_signer`)** |
| `payment_mint` | `Pubkey` | 32 | 결제 토큰(Token-2022, decimals 0) |
| `platform_token` | `Pubkey` | 32 | 플랫폼 몫 수취 토큰 계정 (`authority` 지갑의 ATA) |
| `point_reserve_token` | `Pubkey` | 32 | 포인트 재원 토큰 계정 PDA 주소 |
| `ad_fee_bps` | `u16` | 2 | 결제액 대비 광고비율 (`1000`) |
| `creator_bps` | `u16` | 2 | 광고비 대비 제작자 몫 (`4000`) |
| `point_bps` | `u16` | 2 | 광고비 대비 포인트 몫 (`2000`) |
| `bump` | `u8` | 1 | |
| `point_reserve_bump` | `u8` | 1 | |
| | | **`8 + INIT_SPACE` = 8 + 136 = 144** | |

`authority`와 `platform_signer`는 같은 키다 (`.keys/platform.json`). 운영자 키가 곧 코스 확인 공동 서명 키다.

### 2.3 `MerchantVault` — 가게 금고 상태 (가게당 1개)

잔액은 `vault_token.amount`가 원본이다 (상태에 복사하지 않는다). 상태에는 성과 리포트용 누적 카운터만 둔다.

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `merchant` | `Pubkey` | 32 | 가게 지갑 (인출 권한자) |
| `total_deposited` | `u64` | 8 | 누적 예치 |
| `total_withdrawn` | `u64` | 8 | 누적 인출 |
| `total_ad_fee` | `u64` | 8 | 누적 차감 광고비 |
| `reward_sales` | `u64` | 8 | 보상(광고비 차감)이 붙은 결제의 결제액 합 — "코스로 생긴 매출" |
| `payments` | `u64` | 8 | 성공 결제 건수 (코스 밖·무보상 포함) |
| `reward_payments` | `u64` | 8 | 광고비가 붙은 결제 건수 |
| `new_visitors` | `u64` | 8 | `VisitRecord.paid_count`가 `1`이 된 횟수 = 신규 유입 손님 수 |
| `repeat_payments` | `u64` | 8 | `paid_count ≥ 2`로 끝난 결제 건수 = 재방문 결제 수 |
| `bump` | `u8` | 1 | `MerchantVault` bump |
| `token_bump` | `u8` | 1 | `vault_token` bump |
| | | **`8 + INIT_SPACE` = 8 + 98 = 106** | |

항상 `payments == new_visitors + repeat_payments`. 한 문장 요약("광고비 3,500원으로 매출 35,000원 — 신규 1건·재방문 1건")의 재료는 `total_ad_fee`, `reward_sales`, `new_visitors`, `repeat_payments`다.

### 2.4 `VisitRecord` — 가게 × 관광객 방문 기록

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `merchant` | `Pubkey` | 32 | |
| `tourist` | `Pubkey` | 32 | |
| `paid_count` | `u32` | 4 | 이 가게에서 이 지갑이 성공한 결제 누적 횟수 (`1` 신규, `2+` 재방문). **광고비를 막는 스위치가 아니다** (ADR-012) |
| `first_paid_at` | `i64` | 8 | 첫 결제 Unix 시각 |
| `last_paid_at` | `i64` | 8 | |
| `last_order_id` | `u64` | 8 | |
| `bump` | `u8` | 1 | |
| | | **`8 + INIT_SPACE` = 8 + 93 = 101** | |

### 2.5 `OrderRecord` — 완료된 주문 = 영수증

존재하면 그 주문은 결제 완료다. `init`이므로 **같은 `(merchant, order_id)`로는 두 번 만들 수 없다** (재결제 거절의 본체).

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `merchant` | `Pubkey` | 32 | |
| `order_id` | `u64` | 8 | |
| `tourist` | `Pubkey` | 32 | |
| `creator` | `Pubkey` | 32 | 연결된 제작자(`CreatorEscrow.creator`). 코스 밖 결제도 기본 제작자가 채워지지만 몫은 0 |
| `amount` | `u64` | 8 | 가게 수령액 = 결제액 전액 |
| `ad_fee` | `u64` | 8 | 차감 광고비 (`0` 가능) |
| `creator_share` | `u64` | 8 | |
| `point_share` | `u64` | 8 | |
| `platform_share` | `u64` | 8 | `ad_fee − creator_share − point_share` |
| `expires_at` | `i64` | 8 | |
| `paid_at` | `i64` | 8 | `Clock` 시각 |
| `visit_seq` | `u32` | 4 | 이 결제 직후의 `paid_count` (`1` 신규, `2+` 재방문) |
| `on_course` | `bool` | 1 | |
| `rewarded` | `bool` | 1 | `expect_reward` (= 광고비 계산을 적용한 거래) |
| `bump` | `u8` | 1 | |
| | | **`8 + INIT_SPACE` = 8 + 167 = 175** | |

### 2.6 `TouristPoints` — 관광객 포인트 (지갑당 1개)

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `tourist` | `Pubkey` | 32 | |
| `balance` | `u64` | 8 | 누적 적립 포인트. **사용·출금 명령이 없으므로 줄지 않는다** (현금화 불가를 코드로 보장) |
| `earn_count` | `u32` | 4 | 적립 건수 |
| `bump` | `u8` | 1 | |
| | | **`8 + INIT_SPACE` = 8 + 45 = 53** | |

불변식: 모든 `TouristPoints.balance`의 합 `≤ point_reserve_token.amount` (프로그램을 거친 적립만 있으면 같다. 누구나 토큰 계정에 직접 보낼 수 있어 등호는 보장되지 않으므로, 등호를 서버 검사나 devnet 단언으로 쓰지 않는다).

### 2.7 `CreatorEscrow` — 제작자 예정 수익 (제작자당 1개)

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `creator` | `Pubkey` | 32 | |
| `pending_amount` | `u64` | 8 | 누적 정산 대기 금액 (`creator_token.amount` 이하. 직접 송금이 없으면 같다). 실제 지급은 후속이라 줄지 않는다 |
| `reward_payments` | `u64` | 8 | 이 제작자에게 몫이 붙은 결제 건수 (시연 4 뒤 `2`) |
| `bump` | `u8` | 1 | |
| `token_bump` | `u8` | 1 | `creator_token` bump |
| | | **`8 + INIT_SPACE` = 8 + 50 = 58** | |

### 2.8 Rent — 금액을 코드에 박지 않는다

Rent 면제 최소액 = `(128 + 계정 크기) × 바이트당 요율`. **요율이 환경마다 다르다** (2026-12-07 `getMinimumBalanceForRentExemption` 실측).

| 환경 | lamports / 바이트 |
|---|---:|
| devnet (`solana-core 4.5.0-rc.1`) | `2,575` |
| Surfpool 1.9.0 (`--offline`) | `5,080` |
| LiteSVM 0.10.0 | `6,960` |

| 새 계정 | 크기 | 누가 내나 | devnet | Surfpool | LiteSVM |
|---|---:|---|---:|---:|---:|
| `OrderRecord` (결제마다) | 175 | 관광객 | 780,225 | 1,539,240 | 2,108,880 |
| `VisitRecord` (가게×지갑 첫 결제) | 101 | 관광객 | 589,675 | 1,163,320 | 1,593,840 |
| `TouristPoints` (지갑 첫 결제, 보상 여부와 무관) | 53 | 관광객 | 466,075 | 919,480 | 1,259,760 |
| `MerchantVault` (가게 첫 예치) | 106 | 가게 | 602,550 | 1,188,720 | 1,628,640 |
| `vault_token`·`creator_token`·`point_reserve_token` (PDA 토큰 계정) | 165 | 가게 / 운영자 | 754,475 | 1,488,440 | 2,039,280 |
| `Config` | 144 | 운영자 | 700,400 | 1,381,760 | 1,893,120 |
| `CreatorEscrow` | 58 | 운영자 | 478,950 | 944,880 | 1,294,560 |
| 지갑의 결제 토큰 ATA (Token-2022, `ImmutableOwner` 확장 포함) | 170 | 운영자(시드) | 767,350 | 1,513,840 | 2,074,080 |
| 민트 | 82 | 운영자(시드) | 540,750 | 1,066,800 | 1,461,600 |

| 거래 | 새 계정 | devnet | Surfpool | LiteSVM | 수수료 |
|---|---|---:|---:|---:|---:|
| 관광객의 첫 결제 | `OrderRecord` + `VisitRecord` + `TouristPoints` | 1,835,975 | 3,622,040 | 4,962,480 | + 10,000 (서명 2개) |
| 같은 가게 다음 결제 | `OrderRecord` | 780,225 | 1,539,240 | 2,108,880 | + 10,000 |
| 다른 가게 첫 결제 | `OrderRecord` + `VisitRecord` | 1,369,900 | 2,702,560 | 3,702,720 | + 10,000 |
| 가게의 첫 예치 | `MerchantVault` + `vault_token` | 1,357,025 | 2,677,160 | 3,667,920 | + 5,000 |

- **프로그램·테스트·서버·화면 어디에도 lamports 값을 상수로 두지 않는다.** 필요하면 `getMinimumBalanceForRentExemption(크기)`(프로그램 안에서는 Anchor `init`이 알아서 계산)로 얻는다. 테스트는 Rent 금액을 단언하지 않는다 (같은 테스트가 LiteSVM·Surfpool·devnet에서 다른 값을 본다).
- 서버의 `INSUFFICIENT_SOL` 사전 검사는 "아직 없는 PDA의 Rent 합 + 수수료 10,000"으로 계산한다 ([solana_pay §3.1](../api/solana_pay.md)).
- 시드로 넣는 SOL(§8.0: 관광객 `0.05`, 가게 `0.02`)은 가장 비싼 요율(6,960)로도 첫 결제 `≈ 0.005 SOL` + 이후 결제당 `≈ 0.0021 SOL`이라 20건 넘게 남는다.
- `OrderRecord`는 데모에서 닫지 않는다 (후속에 `close`로 환수 가능).

## 3. 명령

공통: 오류는 Anchor `#[error_code]`(§5)이며 실패하면 거래 전체가 되돌아간다. `Signer`가 아닌 계정을 인자 신뢰로 쓰지 않는다. 민트는 항상 `Config.payment_mint`와 같아야 한다. 명령 함수는 `lib.rs`의 `#[program]`에 두고, 본문은 `instructions/<명령>.rs`의 `handle_<명령>`이 한다 (템플릿 관례).

| 명령 | 인자 (이 순서) | 서명자 | 새로 만드는 계정 (Rent를 내는 쪽) |
|---|---|---|---|
| `init_config` | `ad_fee_bps: u16, creator_bps: u16, point_bps: u16` | `authority` | `Config`, `point_reserve_token` (`authority`) |
| `register_creator` | 없음 | `authority` | `CreatorEscrow`, `creator_token` (`authority`) |
| `deposit` | `amount: u64` | `merchant` | 첫 예치 때만 `MerchantVault`, `vault_token` (`merchant`) |
| `pay` | `order_id: u64, amount: u64, expires_at: i64, on_course: bool, expect_reward: bool` | `tourist` + `platform_signer` | 매번 `OrderRecord`, 처음만 `VisitRecord`·`TouristPoints` (`tourist`) |
| `withdraw` | `amount: u64` | `merchant` | 없음 |

### 3.0 계정 구조체 공통 규칙 (Anchor 1.1.2에서 컴파일·실행해 확인)

§3.1~§3.5의 `#[derive(Accounts)]` 블록은 **그대로 컴파일된 것**이다. 3a는 제약을 바꾸지 않고 본문만 채운다 (바꿔야 하면 ADR 먼저).

```rust
// instructions/*.rs 공통 import
use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};
use crate::{constants::*, error::ErrorCode, state::*};

// constants.rs — 시드 (§2.1, src/shared/constants.ts의 SEEDS와 글자 하나까지 같다)
pub const BPS_DENOM: u64 = 10_000;
pub const CONFIG_SEED: &[u8] = b"config";
pub const VAULT_SEED: &[u8] = b"vault";
pub const VAULT_TOKEN_SEED: &[u8] = b"vault_token";
pub const VISIT_SEED: &[u8] = b"visit";
pub const ORDER_SEED: &[u8] = b"order";
pub const POINTS_SEED: &[u8] = b"points";
pub const CREATOR_SEED: &[u8] = b"creator";
pub const CREATOR_TOKEN_SEED: &[u8] = b"creator_token";
pub const POINT_RESERVE_SEED: &[u8] = b"point_reserve";
```

| # | 규칙 | 어기면 |
|--:|---|---|
| 1 | 토큰 계정은 `InterfaceAccount<'info, TokenAccount>`, 민트는 `InterfaceAccount<'info, Mint>`, 토큰 프로그램은 `Interface<'info, TokenInterface>` + `address = anchor_spl::token_2022::ID` | 구 Token 프로그램 ID가 들어오면 `pay`·`withdraw`는 `ConstraintAddress`(2012, `pay` 실측). 토큰 계정을 `init`하는 `init_config`·`register_creator`·`deposit`은 생성 단계가 먼저 돌아 다른 오류(토큰 프로그램 CPI 실패 또는 `ConstraintTokenTokenProgram`)로 실패한다 (미실측) — 이 세 명령에는 2012를 단언하는 테스트를 쓰지 않는다 |
| 2 | 주소만 받는 지갑(`merchant`, `creator`)은 `UncheckedAccount<'info>` + `/// CHECK:` 주석 | 주석이 없으면 `anchor build`의 IDL 단계가 실패한다 |
| 3 | **`pay`의 `Account`·`InterfaceAccount` 13개는 모두 `Box<…>`로 감싼다** | 안 감싸면 SBF 스택 한도 4,096바이트를 넘는다(`Stack offset of 5560 exceeded max offset of 4096`). **그래도 `anchor build`는 종료 코드 0으로 끝난다** → 빌드 출력에 `Stack offset` 줄이 0개인지 매번 확인한다 |
| 4 | `init`·`init_if_needed`하는 토큰 계정의 `token::mint`에는 **계정 필드**(`payment_mint`)를 쓴다 | `config.payment_mint` 같은 Pubkey 식은 컴파일되지 않는다 (검사만 하는 토큰 계정에는 둘 다 된다) |
| 5 | 새로 만드는 PDA는 `bump`만, 이미 있는 PDA는 저장된 값(`bump = x.bump`)을 쓴다. 새 bump는 본문에서 `ctx.bumps.<필드>`로 읽어 저장한다 | |
| 6 | 사용자 오류(`… @ ErrorCode::X`)는 `has_one`·`address`·`constraint`·`mut`·`signer`·`owner`에만 붙는다 | `seeds`·`token::*` 실패는 Anchor 기본 코드로 나온다 (§5.1) |
| 7 | 1.x 문법: `ctx: Context<Pay>`(수명 인자 1개), `CpiContext::new(ctx.accounts.token_program.key(), …)`(첫 인자가 `Pubkey`), 오류 enum은 `use crate::error::ErrorCode;`로 **이름을 적어** 가져온다 | 4-수명 `Context`·`AccountInfo`를 넘기는 `CpiContext::new`·`ErrorCode` glob import는 컴파일 오류 |
| 8 | `Cargo.toml`: `anchor-lang = { version = "=1.1.2", features = ["init-if-needed"] }`, `anchor-spl = { version = "=1.1.2" }`(기본 feature 그대로), `idl-build = ["anchor-lang/idl-build", "anchor-spl/idl-build"]` | `anchor-spl`을 `token_2022` feature만으로 켜면 anchor-spl 자체가 컴파일되지 않는다. `idl-build`에 `anchor-spl`이 빠지면 IDL 단계가 실패한다 |

**Anchor가 계정을 검사하는 순서 — 선언 순서가 아니다** (1.1.2 생성 코드와 실행으로 확인)

1. `#[instruction(...)]` 인자를 읽는다.
2. `init`이 아닌 필드를 선언 순서대로 읽는다. 이때는 **타입 검사만** 한다 (`Signer`가 서명했는지, 소유 프로그램·discriminator, 프로그램 ID).
3. **`init`·`init_if_needed` 필드를 모두 실행한다** (그들끼리는 선언 순서).
4. 같은 주소가 두 `mut` 자리에 들어왔는지 검사한다 (`ConstraintDuplicateMutableAccount` 2040).
5. 나머지 필드의 제약을 선언 순서대로 검사한다. 한 필드 안에서는 `seeds → has_one → constraint → address → token::authority → token::mint` 순이다.

그래서 ① 뒤에 선언한 필드를 앞 필드의 제약에서 참조해도 된다. ② `pay`에서는 PDA 생성이 `platform_signer`·시드·토큰 검사보다 **먼저** 일어난다 (뒤 검사가 실패하면 생성도 함께 되돌아간다). ③ 이미 결제된 주문은 4·5단계의 검사(2040 중복 계정, 공동 서명자 주소·시드·토큰 주인·민트·주소)를 함께 어겨도 **`already in use`가 먼저** 난다. 단, 2단계의 타입 검사(서명 누락 3010, 없는 계정 3012)는 그보다 먼저다.

### 3.1 `init_config(ad_fee_bps: u16, creator_bps: u16, point_bps: u16)`

운영자가 한 번만 호출한다 (`Config`가 `init`이므로 두 번째 호출은 `already in use`로 실패).

```rust
#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,                       // payer. Rent 부담

    #[account(init, payer = authority, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,

    #[account(constraint = payment_mint.decimals == 0)]  // 실패: ConstraintRaw 2003
    pub payment_mint: InterfaceAccount<'info, Mint>,

    #[account(token::mint = payment_mint, token::authority = authority)]
    pub platform_token: InterfaceAccount<'info, TokenAccount>,   // 운영자 지갑의 ATA. 클라이언트가 미리 만든다

    #[account(init, payer = authority, seeds = [POINT_RESERVE_SEED], bump,
              token::mint = payment_mint, token::authority = config)]
    pub point_reserve_token: InterfaceAccount<'info, TokenAccount>,

    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
```

본문 순서: ① `ad_fee_bps ≤ 10_000` 그리고 `creator_bps + point_bps ≤ 10_000` (합은 `u32`로 계산. 아니면 `InvalidBps`) → ② `Config` 저장: `authority = authority.key()`, `payment_mint`, `platform_token`, `point_reserve_token`(세 계정의 `key()`), 세 비율, `bump = ctx.bumps.config`, `point_reserve_bump = ctx.bumps.point_reserve_token`.

### 3.2 `register_creator()` — 시드 등록 전용

운영자가 제작자 1명의 정산 대기 계정을 만든다. 데모에서는 `creator.json` 하나. (`pay`가 계정을 만들지 않게 하려는 명령이다 — ADR-012 "CreatorEscrow는 시드 등록 시 운영자가 초기화".)

```rust
#[derive(Accounts)]
pub struct RegisterCreator<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,                       // payer. Rent 부담

    #[account(seeds = [CONFIG_SEED], bump = config.bump,
              has_one = authority @ ErrorCode::Unauthorized)]   // 운영자가 아니면 6006 (실측)
    pub config: Account<'info, Config>,

    /// CHECK: 제작자 지갑 주소만 쓴다 (서명·데이터 읽기 없음). PDA 시드로만 쓰인다.
    pub creator: UncheckedAccount<'info>,

    #[account(init, payer = authority, space = 8 + CreatorEscrow::INIT_SPACE,
              seeds = [CREATOR_SEED, creator.key().as_ref()], bump)]
    pub creator_escrow: Account<'info, CreatorEscrow>,

    #[account(init, payer = authority, seeds = [CREATOR_TOKEN_SEED, creator.key().as_ref()], bump,
              token::mint = payment_mint, token::authority = creator_escrow)]
    pub creator_token: InterfaceAccount<'info, TokenAccount>,

    #[account(address = config.payment_mint)]
    pub payment_mint: InterfaceAccount<'info, Mint>,
    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
```

본문: `creator_escrow`에 `creator = creator.key()`, `pending_amount = 0`, `reward_payments = 0`, `bump = ctx.bumps.creator_escrow`, `token_bump = ctx.bumps.creator_token`을 저장한다. 같은 제작자로 두 번 부르면 `already in use`.

### 3.3 `deposit(amount: u64)` — 금고 예치 (시연 1, 6, 별도 검증)

가게가 서명한다. 처음 예치하면 금고가 만들어진다 (`init_if_needed`, Rent는 가게 부담). 같은 가게가 여러 번 예치할 수 있다 (시연 6 재충전).

```rust
#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(mut)]
    pub merchant: Signer<'info>,                        // payer

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,                 // 민트 확인용

    #[account(init_if_needed, payer = merchant, space = 8 + MerchantVault::INIT_SPACE,
              seeds = [VAULT_SEED, merchant.key().as_ref()], bump)]
    pub merchant_vault: Account<'info, MerchantVault>,

    #[account(init_if_needed, payer = merchant, seeds = [VAULT_TOKEN_SEED, merchant.key().as_ref()], bump,
              token::mint = payment_mint, token::authority = merchant_vault)]
    pub vault_token: InterfaceAccount<'info, TokenAccount>,

    #[account(mut, token::mint = payment_mint, token::authority = merchant)]
    pub merchant_token: InterfaceAccount<'info, TokenAccount>,   // 가게의 결제 토큰 계정 (ATA)

    #[account(address = config.payment_mint)]
    pub payment_mint: InterfaceAccount<'info, Mint>,
    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}
```

- **`merchant_vault`에 `has_one = merchant`를 달지 않는다.** `init_if_needed` 직후에는 저장된 `merchant`가 아직 0이라 **첫 예치가 `ConstraintHasOne`(2001)으로 실패한다** (실측). 가게 키는 PDA 시드가 이미 묶고 있다.

본문 순서: ① `amount > 0` (`InvalidAmount`) → ② `merchant_vault.merchant == Pubkey::default()`이면(방금 만들어짐) `merchant = merchant.key()`, `bump = ctx.bumps.merchant_vault`, `token_bump = ctx.bumps.vault_token`을 저장. 아니면 `require_keys_eq!(merchant_vault.merchant, merchant.key(), ErrorCode::Unauthorized)` (방어용) → ③ `transfer_checked(merchant_token → vault_token, amount, decimals)` (서명자 `merchant`) → ④ `total_deposited += amount` (`MathOverflow` 검사) → ⑤ `emit!(Deposited { …, vault_balance_after: 예치 전 vault_token.amount + amount })`.

> `deposit`에는 최소 금액이 없다. 추천 최소 잔액(`3,000`)은 서버 규칙이다. 시연 6의 "3,000 이상 재충전"은 이 명령을 그대로 쓴다.

### 3.4 `pay(order_id: u64, amount: u64, expires_at: i64, on_course: bool, expect_reward: bool)` — 핵심

관광객 서명 + 플랫폼 공동 서명. 한 거래로 (a) 가게 전액 입금 (b) 광고비 차감·3자 배분 (c) 방문·포인트·제작자 기록 (d) 주문 완료 기록을 처리한다.

인자 의미
| 인자 | 설명 |
|---|---|
| `order_id` | 서버가 채번한 주문 ID (`u64`, [API](../api/orders.md) §1). `OrderRecord` 시드 |
| `amount` | 결제액(원 단위 정수 = 토큰 최소 단위) |
| `expires_at` | 주문 만료 Unix 시각(초) |
| `on_course` | 서버가 확인한 코스 귀속 (관광객이 선택한 코스에 이 가게가 있다). 서버의 공동 서명이 이 값을 보증한다 |
| `expect_reward` | 관광객이 승인 화면에서 본 "보상 있음(`true`)/없음(`false`)". `true`면 **보상이 실제로 붙지 못하는 경우 거래를 실패시킨다** |

계정 (18개, 이 순서 — IDL의 계정 순서이자 명령의 계정 인덱스 순서). `mut`·`signer` 표시는 IDL과 같다.

| # | 이름 | mut | signer | 제약 (실패 시 코드) |
|--:|---|:-:|:-:|---|
| 1 | `tourist` | ✔ | ✔ | fee payer 겸 `payer`. 결제 토큰 출금 서명자. 신규 PDA Rent 부담 |
| 2 | `platform_signer` | | ✔ | `address = config.authority @ InvalidPlatformSigner` (6005). SOL 지출 없음 |
| 3 | `config` | | | seeds `["config"]`, `bump = config.bump` |
| 4 | `merchant` | | | 가게 지갑 (주소만, 서명 불필요). `UncheckedAccount` |
| 5 | `merchant_vault` | ✔ | | seeds `["vault", merchant]`, `bump = merchant_vault.bump`, `has_one = merchant`. 금고가 없으면 `AccountNotInitialized`(3012) |
| 6 | `vault_token` | ✔ | | seeds `["vault_token", merchant]`, `bump = merchant_vault.token_bump` |
| 7 | `tourist_token` | ✔ | | `token::mint = payment_mint`(2014), `token::authority = tourist`(2015) |
| 8 | `merchant_receive_token` | ✔ | | `token::mint = payment_mint`(2014), `token::authority = merchant`(2015) — **주문의 "받는 토큰 계정"** |
| 9 | `payment_mint` | | | `address = config.payment_mint` (2012) |
| 10 | `creator_escrow` | ✔ | | seeds `["creator", creator_escrow.creator]`, `bump = creator_escrow.bump` |
| 11 | `creator_token` | ✔ | | seeds `["creator_token", creator_escrow.creator]`, `bump = creator_escrow.token_bump` |
| 12 | `point_reserve_token` | ✔ | | `address = config.point_reserve_token` (2012) |
| 13 | `platform_token` | ✔ | | `address = config.platform_token` (2012) |
| 14 | `tourist_points` | ✔ | | `init_if_needed`, payer `tourist`, seeds `["points", tourist]` |
| 15 | `visit_record` | ✔ | | `init_if_needed`, payer `tourist`, seeds `["visit", merchant, tourist]` |
| 16 | `order_record` | ✔ | | **`init`**, payer `tourist`, seeds `["order", merchant, order_id.to_le_bytes()]` |
| 17 | `token_program` | | | `address = anchor_spl::token_2022::ID` (2012) |
| 18 | `system_program` | | | |

```rust
#[derive(Accounts)]
#[instruction(order_id: u64)]            // 인자 목록의 앞부분과 위치·타입이 같아야 한다 (order_id가 첫 인자)
pub struct Pay<'info> {
    #[account(mut)]
    pub tourist: Signer<'info>,                                                     // 1

    #[account(address = config.authority @ ErrorCode::InvalidPlatformSigner)]
    pub platform_signer: Signer<'info>,                                             // 2

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,                                        // 3

    /// CHECK: 가게 지갑 주소만 쓴다 (서명·데이터 읽기 없음). merchant_vault의 seeds와 has_one이 묶는다.
    pub merchant: UncheckedAccount<'info>,                                          // 4

    #[account(mut, seeds = [VAULT_SEED, merchant.key().as_ref()], bump = merchant_vault.bump,
              has_one = merchant)]
    pub merchant_vault: Box<Account<'info, MerchantVault>>,                         // 5

    #[account(mut, seeds = [VAULT_TOKEN_SEED, merchant.key().as_ref()], bump = merchant_vault.token_bump)]
    pub vault_token: Box<InterfaceAccount<'info, TokenAccount>>,                    // 6

    #[account(mut, token::mint = payment_mint, token::authority = tourist)]
    pub tourist_token: Box<InterfaceAccount<'info, TokenAccount>>,                  // 7

    #[account(mut, token::mint = payment_mint, token::authority = merchant)]
    pub merchant_receive_token: Box<InterfaceAccount<'info, TokenAccount>>,         // 8

    #[account(address = config.payment_mint)]
    pub payment_mint: Box<InterfaceAccount<'info, Mint>>,                           // 9

    #[account(mut, seeds = [CREATOR_SEED, creator_escrow.creator.as_ref()], bump = creator_escrow.bump)]
    pub creator_escrow: Box<Account<'info, CreatorEscrow>>,                         // 10

    #[account(mut, seeds = [CREATOR_TOKEN_SEED, creator_escrow.creator.as_ref()],
              bump = creator_escrow.token_bump)]
    pub creator_token: Box<InterfaceAccount<'info, TokenAccount>>,                  // 11

    #[account(mut, address = config.point_reserve_token)]
    pub point_reserve_token: Box<InterfaceAccount<'info, TokenAccount>>,            // 12

    #[account(mut, address = config.platform_token)]
    pub platform_token: Box<InterfaceAccount<'info, TokenAccount>>,                 // 13

    #[account(init_if_needed, payer = tourist, space = 8 + TouristPoints::INIT_SPACE,
              seeds = [POINTS_SEED, tourist.key().as_ref()], bump)]
    pub tourist_points: Box<Account<'info, TouristPoints>>,                         // 14

    #[account(init_if_needed, payer = tourist, space = 8 + VisitRecord::INIT_SPACE,
              seeds = [VISIT_SEED, merchant.key().as_ref(), tourist.key().as_ref()], bump)]
    pub visit_record: Box<Account<'info, VisitRecord>>,                             // 15

    #[account(init, payer = tourist, space = 8 + OrderRecord::INIT_SPACE,
              seeds = [ORDER_SEED, merchant.key().as_ref(), order_id.to_le_bytes().as_ref()], bump)]
    pub order_record: Box<Account<'info, OrderRecord>>,                             // 16

    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,                            // 17
    pub system_program: Program<'info, System>,                                     // 18
}
```

토큰 이동 CPI의 모양 (컴파일·실행 확인). 금고에서 나가는 이동은 `MerchantVault` PDA가 서명한다.

```rust
let decimals = ctx.accounts.payment_mint.decimals;
// (1) 관광객 서명: tourist_token → merchant_receive_token
token_interface::transfer_checked(
    CpiContext::new(ctx.accounts.token_program.key(), TransferChecked {
        from: ctx.accounts.tourist_token.to_account_info(),
        mint: ctx.accounts.payment_mint.to_account_info(),
        to: ctx.accounts.merchant_receive_token.to_account_info(),
        authority: ctx.accounts.tourist.to_account_info(),
    }),
    amount, decimals)?;
// (2) 금고 PDA 서명: vault_token → creator_token (point_reserve_token, platform_token도 같은 모양)
let merchant_key = ctx.accounts.merchant.key();
let vault_bump = [ctx.accounts.merchant_vault.bump];
let signer_seeds: &[&[&[u8]]] = &[&[VAULT_SEED, merchant_key.as_ref(), &vault_bump]];
token_interface::transfer_checked(
    CpiContext::new_with_signer(ctx.accounts.token_program.key(), TransferChecked {
        from: ctx.accounts.vault_token.to_account_info(),
        mint: ctx.accounts.payment_mint.to_account_info(),
        to: ctx.accounts.creator_token.to_account_info(),
        authority: ctx.accounts.merchant_vault.to_account_info(),
    }, signer_seeds),
    creator_share, decimals)?;
```

**거래 크기 (실측 2026-12-07, `@solana/web3.js` 1.x legacy `Transaction`, `serialize({requireAllSignatures:false, verifySignatures:false})`)**

| 거래 | 서명 자리 | 계정 키 | 바이트 | base64 글자 | 한도 1,232까지 여유 |
|---|---:|---:|---:|---:|---:|
| `pay` (명령 1개, 플랫폼 부분 서명) | 2 | 19 | **829** | 1,108 | 403 |
| `pay` + `SetComputeUnitLimit` | 2 | 20 | 869 | 1,160 | 363 |
| `pay` + `SetComputeUnitLimit` + `SetComputeUnitPrice` | 2 | 20 | 881 | 1,176 | 351 |
| `deposit` (가게 = fee payer) | 1 | 9 | 417 | 556 | 815 |
| `withdraw` (가게 = fee payer) | 1 | 8 | 384 | 512 | 848 |

`pay` 829 = 서명 개수 1 + 서명 128(2×64) + 헤더 3 + 키 개수 1 + 키 608(19×32, 프로그램 ID 포함) + blockhash 32 + 명령 개수 1 + 명령 55(프로그램 인덱스 1 + 계정 수 1 + 계정 인덱스 18 + 데이터 길이 1 + 데이터 34). 관광객이 서명한 뒤에도 829다. 주소 조회 테이블 없이 legacy 거래로 충분하다. 3a는 조립 함수의 직렬화 길이가 **정확히 `829`** 인지(그리고 `≤ 1,100`인지) 테스트로 고정한다. 계정 키의 직렬화 순서는 라이브러리가 다시 정렬하므로(서명자 → 쓰기 가능 → 읽기 전용) 문서의 18개 순서는 **명령의 계정 인덱스 목록 순서**다.

**검사·처리 순서** (실패는 즉시 거래 전체 되돌림)

0. **Anchor 계정 단계** (명령 본문 실행 전, §3.0의 순서대로):
   1. 타입 검사: `tourist`·`platform_signer`가 서명했는가(`AccountNotSigner` 3010), 이미 있는 계정의 소유 프로그램·discriminator(금고나 제작자 계정이 없으면 `AccountNotInitialized` 3012).
   2. **계정 생성**: `tourist_points`·`visit_record`(없을 때만) → `order_record`(항상). `order_record`가 이미 있으면 시스템 프로그램이 `Allocate: account … already in use`(`Custom(0)`)로 실패한다 → **같은 주문 재결제 거절**. 프로그램 고유 코드가 아니고 `Custom(0)`만으로는 뜻이 모호하므로, 클라이언트·서버는 **로그에 `already in use`가 있고 그 주소가 `order_record` PDA일 때** `ORDER_ALREADY_PAID`로 번역한다. Rent를 낼 SOL이 모자라면 시스템 프로그램 `Custom(1)`.
   3. 같은 계정이 두 `mut` 자리에 들어왔는지 (`ConstraintDuplicateMutableAccount` 2040).
   4. 나머지 제약: `platform_signer == config.authority`(6005) → PDA 시드·bump(2006) → `token::authority`(2015)·`token::mint`(2014) → `Config`에 적힌 주소(2012).
1. `amount > 0` → 아니면 `InvalidAmount`.
2. 자작 결제 방어 → 아니면 `SelfPayment`:
   - `tourist.key != merchant.key` (가게 본인이 자기 가게에서 결제해 포인트를 쌓는 것을 막는다)
   - `expect_reward`이면 `tourist.key != creator_escrow.creator` (제작자 본인 결제에 제작자 몫을 주지 않는다 — [nfr §1](../nfr/security_compliance.md)의 `[잠정]` 규칙. 서버는 제작자 지갑의 결제를 코스 밖(`on_course = false`)으로 만든다, ADR-013)
   - **가게 본인 결제는 대부분 0단계에서 먼저 막힌다 (실측).** 가게 지갑이 관광객 자리에 서면 `tourist_token`과 `merchant_receive_token`이 같은 ATA가 되어 `ConstraintDuplicateMutableAccount`(2040)로 거절된다. `SelfPayment`(6004)는 가게가 ATA가 아닌 다른 토큰 계정으로 낼 때만 나온다. 화면은 두 코드를 모두 "가게 본인 결제 불가"로 보여준다. `dup` 표시로 2040을 끄지 않는다 (ADR-013 #13). 서버는 `account`가 그 주문의 가게 지갑이면 거래를 만들지 않는다 ([solana_pay §3.1](../api/solana_pay.md) `SELF_PAYMENT`).
3. 만료: `Clock.unix_timestamp ≤ expires_at` → 아니면 `OrderExpired`.
4. 보상 플래그: `expect_reward && !on_course`면 `InvalidRewardFlags` (서버는 이 조합을 만들지 않는다. 방어용).
5. 금액 계산 (아래 §4, 모두 `u128`에서 계산 후 `u64`로, 초과는 `MathOverflow`):
   - `ad_fee = expect_reward ? floor(amount × ad_fee_bps / 10_000) : 0`
   - `creator_share = floor(ad_fee × creator_bps / 10_000)`, `point_share = floor(ad_fee × point_bps / 10_000)`
   - `platform_share = ad_fee − creator_share − point_share`
6. 예산 검사: `ad_fee > vault_token.amount`면 `InsufficientVaultBalance`. 코스 결제인데 예산이 모자란 **이 경우가 별도 검증 1의 "보상 거래 전체 실패"** 다.
7. 토큰 이동 (CPI `transfer_checked`, 순서 고정 — 로그·테스트가 이 순서를 가정한다):
   1. `tourist_token → merchant_receive_token`: `amount` (서명자 `tourist`)
   2. `ad_fee > 0`일 때만, 금고 PDA가 서명(`seeds = ["vault", merchant, merchant_vault.bump]`):
      - `vault_token → creator_token`: `creator_share` (0이면 생략)
      - `vault_token → point_reserve_token`: `point_share` (0이면 생략)
      - `vault_token → platform_token`: `platform_share` (0이면 생략)
8. 상태 갱신 (체크드 산술):
   - `visit_record`: 처음이면 `merchant, tourist, bump, first_paid_at = now` 채움. `paid_count += 1`, `last_paid_at = now`, `last_order_id = order_id`.
   - `merchant_vault`: `payments += 1`; `paid_count == 1`이면 `new_visitors += 1`, 아니면 `repeat_payments += 1`; `ad_fee > 0`이면 `total_ad_fee += ad_fee`, `reward_sales += amount`, `reward_payments += 1`.
   - `ad_fee > 0`이면 `creator_escrow.pending_amount += creator_share`, `creator_escrow.reward_payments += 1`, `tourist_points.balance += point_share`, `tourist_points.earn_count += 1` (처음이면 `tourist, bump` 채움). `ad_fee == 0`이어도 `tourist_points`는 처음이면 초기화만 한다 (계정 자체는 항상 존재해야 하는 고정 계정 목록 때문).
   - `order_record` 채움 (`merchant`, `order_id`, `tourist`, `creator = creator_escrow.creator`, `amount`, 각 몫, `expires_at`, `paid_at = now`, `visit_seq = visit_record.paid_count`, `on_course`, `rewarded = expect_reward`, `bump = ctx.bumps.order_record`).
   - "처음" 판단은 기본값 필드로 한다: `visit_record.paid_count == 0`, `tourist_points.tourist == Pubkey::default()`. 새 bump는 `ctx.bumps.visit_record`·`ctx.bumps.tourist_points`.
9. 이벤트 `PaymentSettled` 발행 (§6). `vault_balance_after = 결제 전 vault_token.amount − ad_fee` (CPI 뒤에 계정을 다시 읽지 않고 계산한다).

연산량(CU): 계정 생성 3개 + 이동 2개까지 넣은 뼈대가 `54,000~57,000 CU`였다 (LiteSVM 실측). 이동 2개·기록·이벤트가 더해진 완성본은 재지 않았다. 3a는 시연 2 거래의 CU를 재서 인수인계에 적고, 기본 한도 `200,000`의 80%를 넘으면 `SetComputeUnitLimit`을 붙인다 (그래도 869바이트).

보상이 붙는 조건의 정리 (settlement §4.2와 동일)

| `on_course` | `expect_reward` | 결과 |
|:-:|:-:|---|
| true | true | 광고비 차감·배분. 금고 잔액 `< ad_fee`면 **거래 전체 실패** (`InsufficientVaultBalance`) |
| true | false | 광고비 `0`. 가게 전액 수령, `paid_count + 1` (예산 부족 후 무보상 재승인) |
| false | false | 광고비 `0`. 코스 밖 결제 |
| false | true | `InvalidRewardFlags` (생성되지 않는 조합) |

`ad_fee == 0`인 `rewarded = true`는 `amount < 10`일 때만 생길 수 있다. 서버가 주문 최소액을 `1,000`으로 막으므로 데모에서는 나오지 않는다.

### 3.5 `withdraw(amount: u64)` — 가게 서명만 (시연 5)

```rust
#[derive(Accounts)]
pub struct Withdraw<'info> {
    pub merchant: Signer<'info>,                        // 서명자가 이 금고의 가게여야 한다 (payer 아님, mut 아님)

    #[account(mut, seeds = [VAULT_SEED, merchant_vault.merchant.as_ref()], bump = merchant_vault.bump,
              has_one = merchant @ ErrorCode::Unauthorized)]
    pub merchant_vault: Account<'info, MerchantVault>,

    #[account(mut, seeds = [VAULT_TOKEN_SEED, merchant_vault.merchant.as_ref()],
              bump = merchant_vault.token_bump)]
    pub vault_token: InterfaceAccount<'info, TokenAccount>,

    #[account(mut, token::mint = payment_mint, token::authority = merchant)]
    pub merchant_receive_token: InterfaceAccount<'info, TokenAccount>,   // 돌려받을 곳

    #[account(address = config.payment_mint)]
    pub payment_mint: InterfaceAccount<'info, Mint>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(address = anchor_spl::token_2022::ID)]
    pub token_program: Interface<'info, TokenInterface>,
}
```

- **`has_one = merchant @ Unauthorized`가 시연 5의 핵심이다.** 플랫폼 키가 `merchant` 자리에 서명해 A의 금고를 넘기면 `merchant_vault.merchant != platform` → `Unauthorized`(6006)로 거절되고 잔액은 그대로다 (실측: `AnchorError caused by account: merchant_vault. Error Code: Unauthorized. Error Number: 6006`).
- 시드를 `merchant.key()`가 아니라 **저장된 `merchant_vault.merchant`로** 검사한다. 한 필드 안에서 `seeds`가 `has_one`보다 먼저 검사되므로, 시드에 `merchant.key()`를 쓰면 플랫폼 키 시도가 `Unauthorized`가 아니라 `ConstraintSeeds`(2006)로 떨어져 시연 문구와 어긋난다.
- 가게가 fee payer다 (클라이언트가 `merchant`를 쓰기 가능·서명자로 넣는다. 프로그램은 `mut`을 요구하지 않는다).

본문 순서: ① `amount > 0` (`InvalidAmount`) → ② `amount ≤ vault_token.amount` (`InsufficientWithdrawBalance`) → ③ `transfer_checked(vault_token → merchant_receive_token, amount, decimals)` (금고 PDA 서명, §3.4의 (2)와 같은 모양) → ④ `total_withdrawn += amount` → ⑤ `emit!(Withdrawn { …, vault_balance_after: 인출 전 vault_token.amount − amount })`.

화면의 인출 금액 입력란은 기본값이 `vault_token.amount`(조회한 값, 남은 전액)이고 부분 인출도 받는다 (별도 검증 1의 `withdraw(1,500)`, [reads §3](../api/reads.md)). 프로그램에 "전부 인출" 특수 값은 없다.

## 4. 금액 계산 (`math.rs`, 순수 함수)

```text
ad_fee         = expect_reward ? floor(amount × ad_fee_bps / 10_000) : 0
creator_share  = floor(ad_fee × creator_bps / 10_000)
point_share    = floor(ad_fee × point_bps   / 10_000)
platform_share = ad_fee − creator_share − point_share       (내림 잔여분 포함)
가게 수령액     = amount (전액)
금고 잔액(후)   = 금고 잔액(전) − ad_fee
```

- 건당 상한 **없음**. 첫 방문·재방문 결제에 **같은 식**을 쓴다 (`VisitRecord`는 식에 들어가지 않는다).
- 모든 곱셈은 `u128`, 나눗셈은 정수 내림. 부동소수점 금지.
- 항상 `creator_share + point_share + platform_share == ad_fee`.

| 결제 | ad_fee | 제작자 / 포인트 / 플랫폼 | 비고 |
|---:|---:|---|---|
| 30,000 | 3,000 | 1,200 / 600 / 1,200 | 시연 2 |
| 5,000 | 500 | 200 / 100 / 200 | 시연 4 |
| 12,345 | 1,234 | 493 / 246 / 495 | 내림 경계값 단위 테스트 |
| 50,000 | 5,000 | 2,000 / 1,000 / 2,000 | 상한 없음 확인 |
| 100,000 | 10,000 | 4,000 / 2,000 / 4,000 | |
| 9 | 0 | 0 / 0 / 0 | 최소 단위 경계 |

## 5. 오류 코드 (`error.rs`)

Anchor 사용자 오류는 `6000`부터 선언 순서대로다 (IDL에서 `6000`~`6009` 확인). **순서를 바꾸지 않는다** (서버·테스트가 코드로 매핑). enum 이름은 `ErrorCode`, 각 항목에 `#[msg("…")]`를 단다.

| 코드 | 이름 | 발생 위치 | 뜻 / 화면 문구 |
|---:|---|---|---|
| 6000 | `InvalidAmount` | pay, deposit, withdraw | 금액이 0 |
| 6001 | `OrderExpired` | pay | 만료된 주문 (시연 3) |
| 6002 | `InsufficientVaultBalance` | pay | 금고 잔액이 필요 광고비보다 적음 → "광고 예산 부족 — 보상 없음" (별도 검증 1) |
| 6003 | `InvalidRewardFlags` | pay | `expect_reward && !on_course` |
| 6004 | `SelfPayment` | pay | 가게 본인 결제, 또는 제작자 본인의 보상 결제 |
| 6005 | `InvalidPlatformSigner` | pay | 공동 서명자가 `config.authority`가 아님 |
| 6006 | `Unauthorized` | withdraw, register_creator, deposit(방어용 — 시드가 이미 묶어 정상 경로로는 나오지 않는다) | 가게/운영자 서명자가 아님 (시연 5의 플랫폼 키 인출 거절) |
| 6007 | `InsufficientWithdrawBalance` | withdraw | 금고 잔액보다 큰 인출 |
| 6008 | `InvalidBps` | init_config | 비율 설정 오류 |
| 6009 | `MathOverflow` | 전체 | 체크드 산술 실패 |

### 5.1 프로그램 고유 코드가 아닌 오류 (Anchor·시스템·토큰 프로그램)

서버·화면·테스트가 구분해야 하는 것만 적는다. "실측"은 LiteSVM에서 그 오류를 실제로 본 것, "실측(Surfpool)"은 3a의 시나리오 테스트(`src/tests/scenario/scenario.test.ts`의 "오류 실측", SBPF v3 빌드)가 Surfpool에서 코드·계정 이름까지 확인한 것(2026-12-08), "소스"는 Anchor 1.1.2 소스의 번호만 확인한 것이다.

| 코드 | 이름 | 이 프로그램에서 나는 경우 | 확인 |
|---|---|---|---|
| `Custom(0)` + 로그 `… already in use` | 시스템 프로그램 `AccountAlreadyInUse` | `init` 대상이 이미 있다: 같은 주문 재결제(`order_record`), `init_config`·`register_creator` 두 번째 호출. 로그 줄은 `Allocate: account Address { address: <PDA>, … } already in use` | 실측 |
| `Custom(1)` + 실패한 프로그램이 시스템 프로그램 (로그 `Transfer: insufficient lamports …`) | 시스템 프로그램 `ResultWithNegativeLamports` | Rent·수수료를 낼 SOL이 모자람. `pay`는 관광객이 `tourist_points`·`visit_record`·`order_record`의 Rent를 내므로 SOL이 적은 새 지갑의 첫 결제에서 난다 (로그 예: `Transfer: insufficient lamports 660240, need 919480`) | 실측(Surfpool) |
| `Custom(1)` + 실패한 프로그램이 Token-2022 (로그 `Error: insufficient funds`) | Token-2022 `InsufficientFunds` | `pay`에서 관광객 결제 토큰 `< amount`(서버 사전 검사 `INSUFFICIENT_TOKEN`을 지난 뒤 잔액이 바뀐 경우), `deposit`에서 가게 토큰 `< amount`(사전 검사 없음) | 실측(Surfpool, `pay`·`deposit` 둘 다) |
| 2001 | `ConstraintHasOne` | `pay`의 `merchant_vault.merchant != merchant` (시드가 이미 묶으므로 정상 경로로는 나오지 않는다. 방어용) | 소스 |
| 2003 | `ConstraintRaw` | `init_config`에 `decimals != 0`인 민트 (`caused by account: payment_mint`). `Config`가 이미 있으면 init이 먼저라 `already in use`가 난다 | 실측(Surfpool, Config를 치트코드로 잠깐 지우고) |
| 2006 | `ConstraintSeeds` | PDA 주소가 시드와 다르다 (다른 가게의 `vault_token`, 다른 지갑의 `visit_record` 등) | 실측(Surfpool, 두 경우 모두 계정 이름 확인) |
| 2012 | `ConstraintAddress` | `payment_mint`·`point_reserve_token`·`platform_token`이 `Config`와 다르다, `pay`·`withdraw`에서 `token_program`이 Token-2022가 아니다 | 실측 |
| 2014 | `ConstraintTokenMint` | 토큰 계정의 민트가 `payment_mint`가 아니다 (다른 토큰) | 실측 |
| 2015 | `ConstraintTokenOwner` | 토큰 계정의 주인이 기대한 지갑이 아니다 (가게가 다른 수취 계정). 주인과 민트가 둘 다 틀리면 2015가 먼저다 | 실측 |
| 2040 | `ConstraintDuplicateMutableAccount` | 같은 계정이 두 `mut` 자리에 들어왔다 (가게 본인 결제) | 실측 |
| 3010 | `AccountNotSigner` | 서명자 자리가 서명하지 않았다 (가게 서명 없는 `withdraw` → `merchant`, 공동 서명을 뺀 `pay` → `platform_signer`) | 실측(Surfpool) |
| 3012 | `AccountNotInitialized` | 금고·제작자 계정이 아직 없다 (예치 전 가게로 결제 → `merchant_vault`, 등록 안 된 제작자 → `creator_escrow`) | 실측(Surfpool) |
| 4100 | `DeclaredProgramIdMismatch` | 프로그램이 `declare_id!`와 다른 주소에 배포됐다 (§11.3). 로그는 `AnchorError occurred.`(계정 이름 없음) | 실측(Surfpool, `surfnet_cloneProgramAccount`로 다른 주소에 복제) |
| `IncorrectProgramId` (숫자 코드 없음) | Token-2022 CPI | 토큰 계정이 구 Token 프로그램 소유다 (Anchor 검사는 통과하고 이동에서 실패. 거래 전체가 되돌아가므로 안전하다) | 실측 |

- 2014·2015의 로그에는 계정 이름이 없다 (`AnchorError occurred. Error Code: ConstraintTokenOwner`). 어느 토큰 계정이 틀렸는지 로그로는 알 수 없다. 6005·6006·2012는 `AnchorError caused by account: <이름>`으로 나온다.
- `Custom(0)`·`Custom(1)`은 숫자만 보고 판단하지 않는다. 로그에서 처음 나오는 `Program <ID> failed` 줄과 그 앞의 오류 문구로 어느 프로그램이 실패했는지 구분한다.
- 화면 번역은 [solana_pay §6](../api/solana_pay.md)의 "4. 오류 처리" 표(프로그램·런타임 오류)와 §7(서버 오류 코드)이 기준이다.

### 5.2 시연 3의 거절 사유별 기대값

| 거절 사유 | 어디서 막히나 | 기대 오류 |
|---|---|---|
| 같은 주문 재결제 | 0단계의 `order_record` `init` — 다른 제약보다 먼저 | 시스템 `Custom(0)`, 로그 `already in use` → `ORDER_ALREADY_PAID` |
| 만료 주문 (`3초` 옵션) | 명령 본문 3단계 | `OrderExpired` (6001) |
| 금액이 다른 주문 | 공동 서명이 메시지 전체를 덮는다 → 한 바이트만 바꿔도 서명 검증 실패. 프로그램이 실행되기 전에 거절된다 | 시뮬레이션 err `SignatureFailure`. preflight를 켠 `sendTransaction`은 RPC 오류 `-32002 Transaction simulation failed: Transaction did not pass signature verification` (solana-test-validator 3.1.10 실측, devnet은 시뮬레이션만 실측. Surfpool과 devnet 전송의 문구는 미실측). 테스트와 화면은 문자열 전체가 아니라 `SignatureFailure` 또는 `/signature verification/i` 포함 여부로 판정한다 (거래가 블록에 들어가지 않으므로 Explorer 링크가 없다) |
| 가게가 다른 주문 | 같은 이유 (서명 검증 실패). 프로그램만 놓고 보면 `merchant_receive_token`의 주인이 `merchant`가 아닐 때 | `ConstraintTokenOwner` (2015) |
| 다른 토큰 | `token::mint = payment_mint` | `ConstraintTokenMint` (2014). 민트 계정까지 바꾸면 `ConstraintAddress` (2012) |
| 공동 서명자가 다른 키 | `platform_signer` 제약 | `InvalidPlatformSigner` (6005) |

## 6. 이벤트

`emit!`로 로그에 남긴다 (탐색기 "Program logs"에서 보이고 서버가 거래를 파싱할 때 쓸 수 있다). 원본 기준은 계정이고 이벤트는 편의다.

| 이벤트 | 필드 |
|---|---|
| `PaymentSettled` | `merchant, tourist, creator, order_id, amount, ad_fee, creator_share, point_share, platform_share, visit_seq, on_course, rewarded, vault_balance_after` |
| `Deposited` | `merchant, amount, vault_balance_after` |
| `Withdrawn` | `merchant, amount, vault_balance_after` |

## 7. 보안 검토 메모 (Codex 검수용)

- **서명자**: 결제 토큰 출금은 `tourist` 서명, 금고 출금은 금고 PDA 시드 서명(프로그램 안에서만), 인출은 가게 서명 + `has_one`. 플랫폼 키는 `pay`에서 **공동 서명만** 한다. 어떤 명령도 플랫폼 키가 금고 토큰을 움직이게 하지 않는다.
- **주문 약속(commitment)은 공동 서명이다**: 주문(금액·가게·수취 계정·만료·코스 귀속)은 서버 DB에만 있고 온체인에는 없다. 프로그램은 인자를 믿는 대신, 그 인자가 담긴 거래 메시지에 `platform_signer`가 서명했는지(= 서버가 DB 주문과 일치함을 확인했는지)로 믿는다. 클라이언트가 인자나 계정을 한 바이트라도 바꾸면 공동 서명이 깨져 온체인에서 거절된다. **플랫폼 키가 유출되면 이 약속이 무너진다**(임의 금액·`on_course` 주문을 만들 수 있다)는 점은 한계로 발표 때 먼저 밝힌다 (security_compliance와 pitch_qna의 업그레이드 권한 설명과 같은 줄에 둔다).
- **PDA 검증**: 모든 PDA 계정은 시드와 저장된 bump로 검증한다. `creator_escrow`는 `creator_escrow.creator`를 시드에 쓰므로 `register_creator`로 만든 계정만 통과한다 (임의 계정을 끼워 넣을 수 없다).
- **토큰 계정 검증**: 수취·출금 토큰 계정은 `mint == payment_mint`, `authority == 기대 지갑/PDA`를 모두 검사한다. 금고·제작자·포인트 재원 토큰 계정은 주소를 시드 또는 `Config`로 고정한다.
- **재진입·원자성**: CPI 대상은 Token-2022뿐이다. 상태 갱신은 토큰 이동 뒤에 하지만 어느 단계든 오류면 전체가 되돌아간다. 금고 잔액 검사(6단계)는 모든 이동 전에 한다.
- **`init_if_needed`**: `tourist_points`·`visit_record`·`merchant_vault`·`vault_token`에만 쓰고, 시드가 지갑 키를 포함해 다른 사람의 계정을 재초기화할 수 없다. 처음 여부는 `paid_count == 0`·`tourist == Pubkey::default()` 같은 **기본값 필드**로 판단한다 (`anchor-lang`의 `init-if-needed` feature가 필요하다, §3.0 #8).
- **오버플로**: 모든 누적·곱셈에 체크드 산술.
- **데이터 크기 증가**: 상태 계정은 고정 크기. 동적 벡터를 쓰지 않는다.
- **계정 중복**: Anchor 1.x가 같은 주소의 `mut` 계정 두 개를 `2040`으로 거절한다 (`dup` 표시를 쓰지 않는다). 가게 본인 결제, 수취 계정과 플랫폼 계정 겹치기가 계정 단계에서 막힌다.
- **구 Token 프로그램 계정**: `token_program`은 Token-2022로 고정하지만 토큰 계정의 소유 프로그램은 Anchor가 따로 묶지 않는다. 구 Token 프로그램 소유 계정은 이동 CPI에서 `IncorrectProgramId`로 실패하고 전체가 되돌아간다 (실측). 계정 제약으로 올리려면 토큰 계정에 `token::token_program = token_program`을 더하면 되지만(컴파일 확인) 데모에서는 넣지 않는다.
- **검사보다 먼저 계정이 만들어진다**: `pay`의 PDA 3개는 공동 서명 검사보다 먼저 생성된다 (§3.0). 뒤 검사가 실패하면 생성도 되돌아가 상태는 남지 않는다. 체인에 올라가 실패한 거래의 수수료는 관광객이 낸다 — 그래서 서버 사전 검사와 지갑의 시뮬레이션으로 미리 거른다.
- **스택**: `pay` 계정 구조체는 `Box` 없이는 SBF 스택을 넘는다 (§3.0 #3). 빌드 출력의 `Stack offset` 경고를 검수 항목으로 둔다.
- **다중 지갑(Sybil)**: 지갑을 쪼개도 혜택이 같다 (ADR-012). `SelfPayment` 검사는 같은 지갑의 자작(가게 본인 결제, 제작자 본인 보상 결제)만 막는다. 다른 지갑을 쓴 자작극은 막지 못하지만, 광고비의 40%가 플랫폼으로 빠지고 포인트는 현금화되지 않아 공격자가 손해다 ([settlement §9](../rules/settlement_rules.md)).
- **무보상 조합은 서버가 지킨다**: `on_course && !expect_reward` 거래는 서버가 금고 잔액 부족을 확인했을 때만 서명한다 ([solana_pay §3.1](../api/solana_pay.md) 6단계). 프로그램은 이 조건을 검사하지 않는다 (한계).
- **`init_config` 선점 (한계)**: `init_config`는 호출자를 제한하지 않는다 (먼저 부른 서명자가 `Config.authority`가 된다). 데모는 `program:deploy` 뒤 `seed:token`·`seed:onchain`을 쉬지 않고 이어서 돌리고, `seed:onchain`이 `Config.authority != platform`이면 종료 코드 `3`으로 멈춘다 (§8.2). 그 경우의 복구(새 프로그램 주소)는 오너에게 알리고 정한다. 실서비스는 프로그램 업그레이드 권한자만 부를 수 있게 제약을 단다 (후속, 검토 필요).
- **알려진 한계**: 데모는 `platform.json` 한 키가 공동 서명·운영자(`Config.authority`)·결제 토큰 발행 권한·`platform_token` 주인·프로그램 업그레이드 권한을 겸하고, 이 키를 웹 서버가 읽는다. 유출되면 주문 위조뿐 아니라 결제 토큰 임의 발행과 프로그램 교체까지 가능하다. 실서비스는 공동 서명 키를 운영·발행·업그레이드 권한과 분리한다 (검토 필요, Q-28). 발표에서 먼저 밝힌다.

## 8. 시드·리셋 스크립트 — 입력과 출력

`src/scripts/`의 세 스크립트는 **3a가 만들고 3a·3b·검수가 같이 쓴다.** 프로그램 로직을 다시 구현하지 않는다: 온체인 명령은 IDL 클라이언트로 부르고, 주소는 `src/shared/pda.ts`로 계산한다. 1·2번은 **여러 번 돌려도 같은 결과**가 나오게 만든다 (이미 된 단계는 건너뛴다). 3번의 새 출연진은 돌릴 때마다 새 지갑을 만든다 (그래서 명시적 인자가 있어야만 실행된다).

### 8.0 공통

| 항목 | 규격 |
|---|---|
| 실행 이름 | `src/package.json`의 스크립트로 고정한다 (§11.1): `seed:token`(1), `seed:onchain`(2), `demo:reset`(3). 예: `cd src && bun run seed:token -- --cluster devnet` |
| 환경변수 | §10.1의 `.env`. 스크립트는 `process.env`만 읽는다 (파일을 직접 파싱하지 않는다). 실행 전에 **저장소 루트에서 §11.1의 셸 준비 블록을 그대로 실행한다** (`.env`·`.ports.env.local`이 없어도 된다 — 모든 키에 기본값이 있다). 상대 경로(`KEYS_DIR` 등)는 실행 위치가 아니라 저장소 루트 기준으로 푼다 (`src/shared/env.ts`) |
| 키 파일 | `KEYS_DIR`(기본 `.keys`) 아래 `platform.json`, `merchant_a.json`, `merchant_b.json`, `tourist_1.json`, `tourist_2.json`, `creator.json` (Solana CLI 키페어 형식: 64바이트 숫자 배열). 1번이 `payment_mint.json`을 추가로 만든다 |
| 공통 인자 | `--cluster localnet\|devnet`(없으면 `SOLANA_CLUSTER`), `--dry-run`(보낼 거래와 주소만 출력) |
| 클러스터 안전장치 | 시작할 때 RPC의 genesis hash를 읽어 **mainnet-beta(`5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d`)면 즉시 종료**한다. `--cluster devnet`인데 genesis hash가 devnet(`EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`)이 아니어도 종료한다 |
| 출력 | ① 표준 출력: 단계마다 한 줄(`[skip]`/`[done]` + 주소 + 거래 서명) ② **배치 파일** `src/shared/deployments/<cluster>.json`(§10.3)을 읽고 고쳐 쓴다 |
| 비밀 | 비밀키를 출력·기록하지 않는다 (3번의 `--print-import`만 예외, 터미널에만) |
| 종료 코드 | `0` 성공 · `1` 예상 못 한 오류 · `2` SOL·토큰 부족(얼마가 모자란지 출력) · `3` 온체인 상태가 기대와 다름(예: `Config`의 운영자·민트가 다름) · `4` 잘못된 클러스터 |

시드 목표값 (seed_data §3, `src/shared/constants.ts`의 `SEED_TARGETS`)

| 지갑 | 결제 토큰 | SOL (최소) | 쓰임 |
|---|---:|---:|---|
| `platform` | `0` | devnet: **`2.5` 이상 권장** (배포 약 `1` 추정 + 재배포 여유 약 `1` + 시드·보충 `0.3`, §11.3). Surfpool: 켤 때 자동 지급 | 배포, 시드 Rent·수수료, 다른 지갑 SOL 보충, 민트 권한 |
| `merchant_a` | `100,000` | `0.02` | 시연 1 예치(금고·금고 토큰 계정 Rent), 시연 5 인출, 시연 6 재충전 |
| `merchant_b` | `50,000` (지갑 + 금고 합) | `0.02` | 2번에서 금고에 `50,000` 예치 |
| `tourist_1` | `40,000` | `0.05` | 시연 2·4, 별도 2 |
| `tourist_2` | `20,000` | `0.05` | 별도 1·3 |
| `creator` | — | `0` | 거래를 보내지 않는다 (몫은 `creator_token` PDA로 간다) |

### 8.1 `1_create_token2022.ts` — 결제 토큰 발행과 분배 (`seed:token`)

| | 내용 |
|---|---|
| 전제 | RPC가 살아 있다. `platform` 지갑에 SOL이 있다 (localnet이면 스크립트가 에어드롭한다. devnet이면 미리 faucet으로 채운다 — 모자라면 종료 코드 `2`) |
| 입력 | 공통 + 민트 주소: **배치 파일에 `payment_mint`가 있고 그 계정이 체인에 있으면 그 민트를 쓴다 (키페어 불필요 — `mint_to`는 `platform` 서명만 필요하다).** 없을 때만 `.keys/payment_mint.json`을 쓴다(있으면 그 주소로 발행, 없으면 새로 만들어 저장). `--cluster devnet`에서 배치 파일에 `payment_mint`가 적혀 있는데 체인에 없거나, 배치 파일의 지갑 주소(`merchants[]`·`tourists[]`·`platform`의 `wallet`)가 `.keys/` 키 파일의 공개키와 다르면 아무것도 보내지 않고 종료 코드 `3` (다른 작업대의 `.keys/`가 옛것이라는 뜻이다) |
| 하는 일 | ① **민트**: Token-2022 프로그램, `decimals = 0`, mint authority = `platform`, freeze authority 없음, **확장 없음**. 이미 있으면 owner 프로그램·`decimals`·mint authority를 확인하고 건너뛴다 (다르면 `3`) → ② **토큰 계정(ATA, Token-2022 기준)** 을 `platform`·`merchant_a`·`merchant_b`·`tourist_1`·`tourist_2`에 만든다 (있으면 건너뜀, 수수료는 `platform`) → ③ **SOL 보충**: 위 표의 최소값보다 적은 지갑에 모자란 만큼만 `platform`이 보낸다 → ④ **토큰 분배**: ②에서 ATA를 **이번 실행에 새로 만든 지갑에만** 위 표의 금액을 `mint_to` 한다. ATA 생성과 `mint_to`는 **지갑마다 한 거래**에 넣는다 (계정만 있고 토큰이 없는 중간 상태가 남지 않게 — 실제 순서는 지갑별로 ②+④, 그다음 ③). ATA가 이미 있으면 잔액이 표와 달라도 **발행하지 않고** `[skip] <지갑> 잔액 n`을 출력한다. 시연이 시작된 뒤 다시 돌려도 숫자가 바뀌지 않는다 (잔액을 처음으로 되돌리는 방법은 Surfpool 다시 켜기 또는 `demo:reset`뿐이다) |
| 출력 (배치 파일) | `payment_mint`, `token_program`, `platform.wallet`·`platform.token_account`, `merchants[].wallet`·`receive_token_account`, `tourists[].wallet`·`token_account`, `updated_at`. 파일을 처음 만들 때 `cast_epoch: 0`, `platform_baseline: 0`도 쓴다 (이미 있으면 건드리지 않는다) |
| 출력 (화면) | 민트 주소, 지갑별 토큰·SOL 잔액 표 |
| 하지 않는 일 | 프로그램 호출, SQLite 쓰기 |

- 민트 키페어를 `.keys/payment_mint.json`에 두는 이유: Surfpool을 다시 켜도 **같은 민트 주소**가 나와 ATA 주소와 배치 파일이 바뀌지 않는다. devnet과 localnet의 민트 주소도 같아진다.
- 민트에 확장(transfer fee, transfer hook 등)을 붙이지 않는다. 붙이면 `transfer_checked`만으로 금액이 맞지 않거나 `pay` 계정 목록이 늘어난다.

### 8.2 `2_init_onchain_seed.ts` — 온체인 시드 (`seed:onchain`)

| | 내용 |
|---|---|
| 전제 | 1번 완료. `ad_vault`가 그 클러스터에 배포되어 있다 (프로그램 계정이 없거나 실행 불가면 `3`) |
| 입력 | 공통 + 배치 파일의 `payment_mint`, `src/shared/idl/ad_vault.json` |
| 하는 일 | ① `Config` PDA가 없으면 `init_config(1000, 4000, 2000)` (서명 `platform`). 있으면 `authority == platform`, `payment_mint`, 세 비율을 확인 (다르면 `3`) → ② `CreatorEscrow(creator)`가 없으면 `register_creator` (서명 `platform`) → ③ 가게 B 금고 잔액이 `50,000`보다 적으면 모자란 만큼 `deposit` (서명 `merchant_b`) → ④ 만든 계정을 다시 읽어 검증 |
| 출력 (배치 파일) | `program_id`, `config`, `point_reserve_token`, `creators[]`(`wallet`, `escrow`, `escrow_token`), `merchants[]`의 `vault`·`vault_token`, `seeded_at` |
| 출력 (화면) | `Config` 값, 가게 B 금고 잔액 `50,000`, 거래 서명 3개(또는 `[skip]`) |
| 하지 않는 일 | **가게 A의 `100,000` 예치** (시연 1에서 화면으로 한다), SQLite 쓰기 |

### 8.3 `3_reset_demo.ts` — 촬영 다시 하기 (`demo:reset`) — Q2 답 (ADR-013)

프로그램에 리셋 명령이 없으므로(방문 기록은 운영자도 못 지운다) **처음 상태를 새 주소에서 다시 만든다.**

| 모드 | 언제 | 하는 일 |
|---|---|---|
| `--db-only` | Surfpool을 다시 켜고 1·2번을 다시 돌린 뒤 / 남은 `pending` 주문을 치우고 싶을 때 | 배치 파일의 `cast_epoch`를 `+1` 한다. 온체인은 건드리지 않는다. 웹 서버를 다시 켜면 DB가 다시 시드된다 ([sqlite_schema §3.2](../api/sqlite_schema.md)) |
| `--new-cast` **새 출연진** | devnet에서 시연 2·4를 이미 돌려 `paid_count`·포인트·예정 수익이 쌓였는데 처음부터 다시 찍어야 할 때 | 아래 1~8. 모드 인자(`--db-only` 또는 `--new-cast`)가 없으면 사용법만 출력하고 종료 코드 `1`. `--new-cast`는 `--cluster devnet`을 명시했을 때만 실행한다 (localnet이면 종료 코드 `4`로 거절 — Surfpool을 다시 켜면 된다). 중간에 실패하면 다시 돌린다: 반쯤 만든 출연진은 `archive/`로 가고 새로 만든다 |

새 출연진 순서 (서명·수수료는 모두 `platform`, 전제: 1·2번 완료)

1. 옛 `merchant_a`·`tourist_1`·`tourist_2` 지갑에 남은 SOL을 `platform`으로 되돌린다 (devnet SOL 절약. 옛 키로 서명).
2. `merchant_a.json`·`tourist_1.json`·`tourist_2.json`·`creator.json`을 `.keys/archive/<YYYYMMDD-HHMMSS>/`로 옮기고 같은 이름으로 새 키페어를 만든다. `merchant_b`·`platform`·`payment_mint`는 그대로다.
3. 새 지갑에 SOL을 보낸다 (§8.0 표).
4. 새 `merchant_a`·`tourist_1`·`tourist_2`의 ATA를 만들고 `100,000`·`40,000`·`20,000`을 `mint_to` 한다.
5. 새 `creator`로 `register_creator`.
6. `platform_token` 잔액을 읽어 `platform_baseline`으로 적는다.
7. 배치 파일을 고친다: 새 지갑·ATA·PDA, `cast_epoch + 1`, `platform_baseline`, `updated_at`.
8. 화면에 다음 할 일을 출력한다: "웹 서버 다시 켜기", "Phantom에 새 `tourist_1` 키 가져오기".

| | 내용 |
|---|---|
| 입력 | 공통 + `--db-only` 또는 `--new-cast`, `--print-import <이름>`(그 키의 Phantom 가져오기용 base58 비밀키를 **터미널에만** 출력. devnet 버림용 키이지만 파일·로그·커밋에 남기지 않는다. `--print-import`만 주면 키만 출력하고 리셋은 하지 않는다) |
| 출력 (배치 파일) | 위 7번 |
| 리셋 뒤 상태 | 새 가게 A: 금고 없음(시연 1부터). 새 관광객: 토큰 `40,000`·`20,000`, 포인트 `0`, 방문 기록 없음. 새 제작자: 예정 수익 `0`. 가게 B 금고 `50,000` 그대로. 플랫폼 누적 몫은 `현재 잔액 − platform_baseline = 0` |
| 하지 않는 일 | 프로그램 재배포, `Config`·민트 변경, SQLite 직접 쓰기 (DB는 서버가 `cast_epoch`를 보고 다시 시드한다) |

- localnet에서 "새 출연진"은 쓸 일이 없다: Surfpool을 다시 켜면 체인이 처음 상태다 (§11.2).
- 옛 주소의 온체인 기록(이전 테이크의 `OrderRecord`·거래 링크)은 그대로 남는다. 제출물에 넣을 거래 링크는 **마지막 테이크**의 것을 쓴다.

### 8.4 실행 순서

| 환경 | 순서 |
|---|---|
| Surfpool (개발·검수·리허설) | `localnet:up`(§11.2) → `program:build` → `program:deploy`(§11.3) → `seed:token` → `seed:onchain` → (리허설을 다시 하려면 Surfpool 다시 켜고 배포부터 + `demo:reset --db-only`) |
| devnet (촬영·제출) | `platform`에 SOL 확보 → `program:deploy -- --cluster devnet` → `seed:token -- --cluster devnet` → `seed:onchain -- --cluster devnet` → `deployments/devnet.json` 커밋 → 시연 1~6 → (다시 찍으려면 `demo:reset -- --new-cast --cluster devnet`) |

서버 SQLite 시드(코스·가게·주소)는 스크립트가 아니라 **웹 서버가 시작할 때** 배치 파일을 읽어 한다 ([sqlite_schema §3](../api/sqlite_schema.md)).

## 9. 시연 1~6·별도 검증과 계정·명령의 대응

| 시연 | 명령 | 바뀌는 계정과 값 |
|---|---|---|
| 1 A가 `100,000` 예치 | `deposit(100,000)` (서명 A) | `MerchantVault_A` 생성, `vault_token_A.amount = 100,000`, `total_deposited = 100,000`. 서버가 잔액 `≥ 3,000`으로 A·B 모두 추천 |
| 2 지갑1 `30,000` 코스 결제 | `pay(order1, 30,000, exp, true, true)` | `merchant_receive_token_A +30,000`, `vault_token_A = 97,000`, `creator_token +1,200`, `point_reserve +600`, `platform_token +1,200`, `VisitRecord.paid_count = 1`, `new_visitors = 1`, `TouristPoints.balance = 600`, `CreatorEscrow.pending_amount = 1,200`, `OrderRecord(order1, ad_fee 3,000, visit_seq 1)` |
| 3 재결제·변조·만료 | 같은 `pay(order1, …)` / 인자 변조 거래 / `pay(order_exp, …)`(3초) | `already in use` · 서명 검증 실패 · `OrderExpired`. 모든 잔액·카운터 불변 |
| 4 지갑1 `5,000` 재방문 코스 결제 | `pay(order2, 5,000, exp, true, true)` | A `+5,000`(누적 35,000), `vault_token_A = 96,500`, 제작자 `+200`(1,400), 포인트 `+100`(700), 플랫폼 `+200`(1,400), `paid_count = 2`, `repeat_payments = 1`, `OrderRecord(order2, ad_fee 500, visit_seq 2)` |
| 5 인출 | `withdraw(96,500)` 플랫폼 서명 → `Unauthorized` / A 서명 → 성공 | 플랫폼 요청은 `vault_token_A = 96,500` 유지. A 요청 뒤 `vault_token_A = 0`, A 수취 토큰 `+96,500`, `total_withdrawn = 96,500` |
| 6 추천 노출 | `deposit(≥ 3,000)` | 서버가 `vault_token_A.amount`를 읽어 `0 < 3,000`이면 A 숨김(B `50,000` 유지), 재충전 후 `≥ 3,000`이면 A 재노출 |
| 별도 1 결제 중 예산 부족 | `pay(o, amount, …, true, true)` (금고 `< floor(amount × 10%)`) → 실패 / **같은 주문** `pay(o, amount, …, true, false)` | 첫 거래는 `InsufficientVaultBalance`로 `OrderRecord` 생성까지 전부 되돌아가므로 같은 `order_id`를 다시 쓸 수 있다 → 두 번째는 A `+amount`, `ad_fee 0`, `paid_count + 1` |
| 별도 2 코스 밖 | `pay(o, amount, …, false, false)` | A `+amount`, 광고비 0, `paid_count + 1` |
| 별도 3 지갑2 | `pay(o, …, true, true)` (서명 tourist_2) | `VisitRecord(A, tourist_2).paid_count = 1`, `new_visitors + 1` |
| 내림 경계 | 단위 테스트 `calc(12_345)` | `1,234 / 493 / 246 / 495` |
| 상한 없음 | 단위 테스트 `calc(50_000)` | `5,000 / 2,000 / 1,000 / 2,000` |

### 9.1 별도 검증 권장 순서와 숫자 (시드 토큰으로 끝까지 되는 순서)

시연 6에서 A가 **정확히 `3,000`** 재충전한 상태(추천 기준 경계에서 다시 노출)에서 이어 간다. 시작 상태: A 금고 `3,000`, 지갑1 토큰 `5,000`, 지갑2 토큰 `20,000`.

| 순서 | 검증 | 조작 | 기대 결과 |
|--:|---|---|---|
| ① | 별도 3: 지갑2 신규 | 지갑2가 코스 선택, A 주문 `10,000` 결제 | 광고비 `1,000` (`400 / 200 / 400`), A 금고 `3,000 → 2,000`, `VisitRecord(A, 지갑2).paid_count = 1`, `new_visitors = 2`. 덤: A 금고가 `3,000` 아래로 내려가 **추천에서 자동으로 빠진다** |
| ② | 별도 1: 결제 중 예산 부족 | 지갑2가 A 주문 `10,000`(필요 광고비 `1,000`)의 보상 거래를 받은 뒤, A가 `withdraw(1,500)`로 금고를 `500`으로 줄이고, 지갑2가 승인 | `6002`로 전체 실패(잔액·기록 불변) → "보상 없이 결제" → A `+10,000`, 광고비 `0`, `paid_count(A, 지갑2) = 2`. ([solana_pay §6.1](../api/solana_pay.md)의 두 방법 중 하나로 재현) |
| ③ | 별도 2: 코스 밖 | 지갑1이 코스 선택 해제, A 주문 `5,000` 결제 | 광고비 `0`, A `+5,000`, `paid_count(A, 지갑1) = 3` |

끝 상태: A 금고 `500`, 누적 광고비 `4,500`, 제작자 예정 `1,800`, 플랫폼 몫 `1,800`, 포인트 지갑1 `700`·지갑2 `200`, 지갑1·지갑2 토큰 `0`. 3a 테스트는 이 순서를 그대로 한 시나리오로 돌린다 (시연 1~6 → ①~③).

## 10. 설정 파일 규격 (`.env` · `src/shared/`)

온체인과 오프체인이 같은 주소·같은 식을 쓰게 하는 계약이다. `src/shared/`는 **3a가 만들고 3b는 읽기만 한다.**

### 10.1 `.env` (저장소 루트, git 제외) — 실행 환경마다 다른 값

`.env.example`(커밋, 값은 예시)을 3a가 만든다. 형식은 한 줄에 `KEY=value` (따옴표·공백·`export` 없음 — 셸 `source`와 dotenv 둘 다 읽을 수 있게). 스크립트와 웹 서버는 **프로세스 환경변수만** 읽는다. 작업대 포트는 `.ports.env.local`(`APP_PORT`, `RPC_PORT`, `scripts/worktree-setup.sh`가 만든다)에서 온다.

| 키 | 기본값 | 읽는 곳 | 뜻 |
|---|---|---|---|
| `SOLANA_CLUSTER` | `localnet` | 스크립트·웹 | `localnet`(Surfpool) 또는 `devnet`. 배치 파일 이름과 Explorer 링크 모양을 정한다 |
| `SOLANA_RPC_URL` | 비움 | 스크립트·웹 | 비우면 `localnet → http://127.0.0.1:${RPC_PORT:-8899}`, `devnet → https://api.devnet.solana.com` |
| `REPO_ROOT` | 비움 | 스크립트·웹 | 비우면 실행 위치에서 위로 올라가며 `.git`이 있는 폴더를 저장소 루트로 쓴다 |
| `KEYS_DIR` | `.keys` | 스크립트·웹(시연 보조) | 시연 키 폴더 (저장소 루트 기준 상대 경로 또는 절대 경로) |
| `PLATFORM_KEYPAIR_PATH` | `${KEYS_DIR}/platform.json` | 웹 | `pay` 공동 서명 키. 서버 밖으로 내보내지 않는다 |
| `DEPLOYMENT_FILE` | 비움 | 스크립트·웹 | 비우면 `src/shared/deployments/${SOLANA_CLUSTER}.json` |
| `SQLITE_PATH` | `data/demo.sqlite` | 웹 | |
| `PUBLIC_BASE_URL` | 비움 | 웹 | 휴대폰이 접속하는 HTTPS 주소(터널). QR 링크와 아이콘 절대 주소에 쓴다. 비우면 `http://localhost:${APP_PORT}` (PC에서만 시험 가능) |
| `MIN_RECOMMEND_BALANCE` | `3000` | 웹 | 추천 최소 잔액 `[잠정]` |
| `ORDER_TTL_DEFAULT` / `ORDER_TTL_TEST` | `300` / `3` | 웹 | 주문 만료(초) |
| `DEMO_MODE` | `true` | 웹 | `/api/demo/*`와 시연 보조 서명을 켠다 |
| `DEMO_SKIP_PRECHECK` | `false` | 웹 | [ADR-014](../decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md) #5 |

- 프로그램 주소와 민트 주소는 `.env`에 두지 않는다. 프로그램 주소는 IDL(§10.2), 민트와 지갑 주소는 배치 파일(§10.3)이 원본이다.
- 상대 경로(`KEYS_DIR`, `PLATFORM_KEYPAIR_PATH`, `DEPLOYMENT_FILE`, `SQLITE_PATH`)는 **저장소 루트 기준**이다. 스크립트는 `src/`에서, 웹은 `src/web/`에서 실행되므로 실행 위치 기준으로 풀면 안 된다.
- `.env`, `.keys/`, `*-keypair.json`은 커밋하지 않는다. 새 작업대는 `worktree-setup.sh`가 메인 폴더의 `.env`와 `.keys/`를 복사해 준다.

### 10.2 `src/shared/` — 온·오프체인 공용 계약 (커밋)

| 파일 | 내용 | 만드는 방법 |
|---|---|---|
| `idl/ad_vault.json` | Anchor IDL. `address`가 프로그램 주소의 **유일한 원본**이다 | `anchor build` 뒤 `target/idl/ad_vault.json`을 복사. 프로그램을 고치면 다시 복사 |
| `idl/ad_vault.ts` | IDL 타입 | `target/types/ad_vault.ts` 복사 |
| `constants.ts` | 아래 상수 | 손으로 작성 |
| `pda.ts` | 아래 주소 계산 함수 | 손으로 작성 |
| `settlement.ts` | 아래 금액 계산 함수 (프로그램 `math.rs`와 같은 식) | 손으로 작성 |
| `tx.ts` | 아래 명령·거래 조립 함수. 브라우저에서도 쓰므로 `fs`를 쓰지 않는다 | 손으로 작성 |
| `env.ts` | 환경변수 읽기와 기본값(§10.1), 저장소 루트 기준 경로 풀기, 배치 파일 읽기. **저장소 루트** = 환경변수 `REPO_ROOT`가 있으면 그 값, 없으면 `process.cwd()`에서 위로 올라가며 `.git`(폴더 또는 파일 — 작업대에서는 파일이다)이 있는 첫 폴더. 파일 위치(`__dirname`, `import.meta.url`)는 쓰지 않는다 (Next.js 번들에서 달라진다). **서버·스크립트 전용** (브라우저 코드에서 가져오지 않는다) | 손으로 작성 |
| `deployments/devnet.json` | devnet 배치 파일 (§10.3) | 스크립트가 쓴다. **커밋한다** (공개 주소뿐이다) |
| `deployments/localnet.json` | Surfpool 배치 파일 | 스크립트가 쓴다. git 제외 (3a가 `.gitignore`에 한 줄 추가) |

`constants.ts`가 내보내는 것

| 이름 | 값 | 비고 |
|---|---|---|
| `PROGRAM_ID` | IDL의 `address` | |
| `TOKEN_2022_PROGRAM_ID` | `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` | 결제 토큰·ATA 계산에 항상 이 값을 쓴다 (구 Token 프로그램 ID를 쓰면 ATA 주소가 달라진다) |
| `PAYMENT_DECIMALS` | `0` | |
| `BPS_DENOM`, `AD_FEE_BPS`, `CREATOR_BPS`, `POINT_BPS` | `10_000`, `1_000`, `4_000`, `2_000` | **화면 미리보기용.** 실제 값은 온체인 `Config`다. 서버는 시작할 때 `Config`를 읽어 다르면 경고를 남기고 온체인 값을 쓴다 |
| `MIN_RECOMMEND_BALANCE` | `3_000` | `.env`가 덮어쓸 수 있다 |
| `ORDER_TTL_DEFAULT`, `ORDER_TTL_TEST` | `300`, `3` | |
| `ORDER_AMOUNT_MIN`, `ORDER_AMOUNT_MAX` | `1_000`, `10_000_000` | |
| `SEEDS` | `config`, `vault`, `vault_token`, `visit`, `order`, `points`, `creator`, `creator_token`, `point_reserve` | §2.1과 글자 하나까지 같아야 한다 |
| `ERROR_CODES` | `6000 InvalidAmount` … `6009 MathOverflow` | §5 순서 그대로. 화면 문구 매핑에 쓴다 |
| `PAY_ACCOUNT_ORDER` | §3.4의 계정 이름 18개 | 거래 조립 함수와 크기 테스트가 같이 쓴다 |
| `SEED_TARGETS` | §8.0 표 | |

`pda.ts`가 내보내는 것 (모두 `[주소, bump]`를 돌려준다)

| 함수 | 시드 |
|---|---|
| `configPda()` | `["config"]` |
| `vaultPda(merchant)` | `["vault", merchant]` |
| `vaultTokenPda(merchant)` | `["vault_token", merchant]` |
| `visitPda(merchant, tourist)` | `["visit", merchant, tourist]` |
| `orderPda(merchant, orderId)` | `["order", merchant, orderIdSeed(orderId)]` |
| `pointsPda(tourist)` | `["points", tourist]` |
| `creatorPda(creator)` | `["creator", creator]` |
| `creatorTokenPda(creator)` | `["creator_token", creator]` |
| `pointReservePda()` | `["point_reserve"]` |
| `paymentAta(owner, mint)` | 연결 토큰 계정(ATA) 주소. **토큰 프로그램 = Token-2022**로 계산한다 |
| `orderIdSeed(orderId)` | `u64` little-endian 8바이트 |

- `orderId`는 **`bigint`(또는 십진 문자열)** 로만 받는다. JS `number`로 받지 않는다. `orderIdSeed`는 `writeBigUInt64LE`로 만든다.
- 맞춤 확인용 값: `orderIdSeed(1796633400123000n)` = `78 1e 9b 4f 07 62 06 00` (hex). 3a는 이 값과, 고정 지갑으로 계산한 PDA가 프로그램이 만든 계정 주소와 같은지를 테스트로 고정한다.

`settlement.ts`가 내보내는 것

| 함수 | 입력 → 출력 |
|---|---|
| `calcSplit(amount, rewarded, bps?)` | `→ { adFee, creatorShare, pointShare, platformShare }`. `rewarded == false`면 모두 `0`. 정수 내림만 쓴다 (부동소수점 금지). §4의 표(`30,000`, `5,000`, `12,345`, `50,000`, `100,000`, `9`)를 그대로 단위 테스트로 넣는다 |

`tx.ts`가 내보내는 것 (스크립트·테스트·웹 서버·가게 화면이 **같은 함수**를 쓴다)

| 함수 | 입력 → 출력 |
|---|---|
| `buildPayInstruction(p)` | `p = { program, orderId: bigint, amount: bigint, expiresAt: number, onCourse: boolean, expectReward: boolean, tourist, merchant, merchantReceiveToken, creator, config }` → `Promise<TransactionInstruction>` (Anchor의 `.instruction()`이 비동기다). `config`는 온체인 `Config`에서 읽은 `{ authority, paymentMint, platformToken, pointReserveToken }`. 계정 18개를 `PAY_ACCOUNT_ORDER` 순서로 **전부 직접** 넣는다 (`accountsStrict`). `tourist_token`은 `paymentAta(tourist, paymentMint)` |
| `buildPayTransaction(p, recentBlockhash)` | `Promise<Transaction>` — legacy 거래 (fee payer = `tourist`, 명령은 `pay` 하나). **서명하지 않는다** — 공동 서명은 서버가, 관광객 서명은 지갑이 한다. `serialize({ requireAllSignatures: false, verifySignatures: false })` 길이가 `829`인지 단위 테스트로 고정한다 |
| `buildDepositInstruction(p)` | `p = { program, merchant, amount: bigint, config }` → `Promise<TransactionInstruction>` (가게 화면·스크립트·테스트) |
| `buildWithdrawInstruction(p)` | `p = { program, merchant, amount: bigint, config, signer?, receiveToken? }` → `Promise<TransactionInstruction>`. `merchant`는 **금고 주인**(금고 PDA 시드)이다. `signer`는 프로그램의 `merchant` 서명자 자리에 들어갈 키(기본 `merchant`), `receiveToken`은 받을 토큰 계정(기본 `paymentAta(signer, paymentMint)`). 정상 인출은 둘 다 생략한다. 시연 5-1(`POST /api/demo/platform-withdraw`)은 `merchant = 가게 A`, `signer = platform`, `receiveToken = 플랫폼 ATA`로 만들어 `6006`을 받는다 ([reads §6](../api/reads.md)) |

- 금액과 주문 ID는 `bigint`로 받고 Anchor 클라이언트에 넘길 때만 `BN`으로 바꾼다.

### 10.3 배치 파일 `src/shared/deployments/<cluster>.json`

스크립트가 쓰고(§8) 웹 서버가 읽는다. **공개 주소만** 담는다 (비밀키·RPC 키 금지). PDA 주소는 `pda.ts`로 다시 계산할 수 있지만, 검수와 Explorer 확인이 쉽도록 함께 적는다. 값이 `pda.ts` 계산과 다르면 서버는 시작하지 않는다.

```json
{
  "cluster": "devnet",
  "program_id": "<ad_vault 주소>",
  "token_program": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  "payment_mint": "<민트>",
  "config": "<Config PDA>",
  "point_reserve_token": "<point_reserve PDA>",
  "platform": { "wallet": "BMBXJWpJ...", "token_account": "<플랫폼 ATA>" },
  "creators": [
    { "id": "creator-1", "key": "creator", "wallet": "72hzoRc8...", "escrow": "<CreatorEscrow PDA>", "escrow_token": "<creator_token PDA>" }
  ],
  "merchants": [
    { "id": "merchant-a", "key": "merchant_a", "wallet": "BFJtt6ZB...", "receive_token_account": "<A의 ATA>", "vault": "<A vault PDA>", "vault_token": "<A vault_token PDA>" },
    { "id": "merchant-b", "key": "merchant_b", "wallet": "EEZVsuJh...", "receive_token_account": "<B의 ATA>", "vault": "<B vault PDA>", "vault_token": "<B vault_token PDA>" }
  ],
  "tourists": [
    { "id": "tourist-1", "key": "tourist_1", "wallet": "8vCxGR9u...", "token_account": "<ATA>" },
    { "id": "tourist-2", "key": "tourist_2", "wallet": "EEPLx4i9...", "token_account": "<ATA>" }
  ],
  "cast_epoch": 0,
  "platform_baseline": 0,
  "seeded_at": 1796633000,
  "updated_at": 1796633000
}
```

| 필드 | 쓰는 스크립트 | 뜻 |
|---|---|---|
| `cluster`, `token_program`, `payment_mint`, `platform`, `merchants[].wallet`·`receive_token_account`, `tourists[]` | 1 | |
| `program_id`, `config`, `point_reserve_token`, `creators[]`, `merchants[].vault`·`vault_token`, `seeded_at` | 2 | `vault`·`vault_token`은 주소만 적는다. 가게 A의 금고 계정은 시연 1 전에는 아직 없다 |
| `cast_epoch`, `platform_baseline`, 바뀐 `merchants[0]`·`creators[0]`·`tourists[]` | 1(처음 `0`으로) · 3(증가·갱신) | `cast_epoch`가 바뀌면 웹 서버가 DB를 다시 시드한다 |
| `key` | 1·3 | `KEYS_DIR` 안의 키 파일 이름(확장자 없이). 시연 보조 서명이 쓴다 |
| `id` | 고정 | DB의 `merchants.id`·`creators.id`와 같다. 이름·업종·코스 구성 같은 **화면용 문구는 배치 파일에 두지 않는다** (웹의 시드 코드가 가진다, [sqlite_schema §3.1](../api/sqlite_schema.md)) |

### 10.4 누가 쓰고 누가 읽나

| 대상 | 쓰는 쪽 | 읽는 쪽 |
|---|---|---|
| `.env` | 사람 (오너·개발 에이전트) | 스크립트, 웹 서버 |
| `.keys/*.json` | 0단계에서 생성, 1번 스크립트(`payment_mint.json`), 3번 스크립트(새 출연진). devnet에서 3번을 돌린 에이전트는 바뀐 `deployments/devnet.json`을 커밋하고 지휘자에게 `.keys/` 복사를 요청한다 | 스크립트, 웹 서버(`platform.json`은 공동 서명, 나머지는 시연 보조 서명일 때만) |
| `src/shared/idl/*`, `constants.ts`, `pda.ts`, `settlement.ts`, `tx.ts`, `env.ts` | 3a | 스크립트, 테스트, 웹(3b는 읽기 전용. 고쳐야 하면 지휘자에게 알린다) |
| `src/shared/deployments/*.json` | 스크립트 | 웹 서버, 검수, 인수인계 문서 |
| `data/demo.sqlite` | 웹 서버 | 웹 서버 |

## 11. 개발 환경 · 테스트 · 배포 (3a 실행 절차)

2026-12-07 이 PC(WSL2)에서 실제로 돌려 본 명령이다. 돌려 보지 않은 것은 "미실행"이라고 적었고 §11.4에 모았다.

### 11.1 도구 · 버전 · 패키지

| 도구 | 버전 (실측) | 위치 |
|---|---|---|
| Anchor CLI / avm | `anchor-cli 1.1.2` / `avm 1.2.2` | `~/.avm/bin/anchor-1.1.2` (`~/.cargo/bin/anchor`는 avm 링크) |
| Solana CLI | `solana-cli 3.1.10` (Agave) | `~/.local/share/solana/install/active_release/bin` (`solana`, `spl-token`, `cargo-build-sbf`, `solana-keygen`) |
| SBF 빌드 | `cargo-build-sbf 3.1.10`, platform-tools `v1.52`, rustc `1.89.0` | |
| Surfpool | `surfpool 1.9.0` (`solana-core 4.3.2`) | `~/.local/bin` |
| spl-token | `spl-token-cli 5.5.0` | |
| Node / bun / yarn | `v24.10.0` / `1.4.5` / `1.22.22` (pnpm 없음) | Node는 nvm |
| LiteSVM | `0.10.0` (Token-2022 `10.0.0`, ATA `1.1.1` 내장) | 템플릿의 dev-dependency |
| devnet RPC | `solana-core 4.5.0-rc.1` | `https://api.devnet.solana.com` |

```bash
# 셸 준비 (저장소 루트에서)
export PATH="$HOME/.cargo/bin:$HOME/.avm/bin:$HOME/.local/share/solana/install/active_release/bin:$HOME/.local/bin:$PATH"
source ~/.nvm/nvm.sh
set -a; [ -f .env ] && . ./.env; [ -f .ports.env.local ] && . ./.ports.env.local; set +a
RPC_PORT="${RPC_PORT:-8899}"; APP_PORT="${APP_PORT:-9100}"          # 메인 폴더에는 .ports.env.local이 없다
case "${KEYS_DIR:-.keys}" in /*) ;; *) KEYS_DIR="$(git rev-parse --show-toplevel)/${KEYS_DIR:-.keys}" ;; esac   # 절대 경로면 그대로 (블록을 두 번 실행해도 안전)
RPC_URL="http://127.0.0.1:$RPC_PORT"                              # 로컬(Surfpool) 전용. devnet은 --provider.cluster devnet
export RPC_PORT APP_PORT KEYS_DIR RPC_URL                           # package.json 스크립트(자식 프로세스)가 읽는다
```

**이 PC에서 꼭 지킬 것**

1. **지갑을 항상 명시한다.** `~/.config/solana/id.json`이 없고, Solana CLI의 기본 키 경로는 메인 폴더의 `platform.json`을 가리킨다. `anchor`에는 `--provider.wallet "$KEYS_DIR/platform.json"`, `solana`·`spl-token`에는 `-k`/`--fee-payer`, Surfpool에는 `--airdrop-keypair-path`를 준다.
2. **`/tmp` 아래에서 Anchor를 빌드하지 않는다.** `/tmp`는 7.7GB tmpfs이고 워크스페이스 하나의 `target/`이 약 2.8GB다 (설계 검증 중 실제로 가득 찼다). 저장소(`/`)는 여유가 충분하다.
3. **버전을 고정한다.** Rust는 §3.0 #8. JS는 `@anchor-lang/core`를 캐럿 없이 한 버전으로 적는다 (`1.1.2` 우선. 템플릿의 `^1.1.2`는 1.2.2로 설치된다). 잠금 파일(`Cargo.lock`, `bun.lock`)을 커밋한다.
4. **`anchor keys sync`를 실행하지 않는다** (§11.3).

`anchor init` (3a의 첫 명령, `src/` 안에서): `anchor init ad_vault --no-git --no-install` → 생긴 `ad_vault/` 폴더를 `anchor/`로 이름만 바꾼다. 기본 템플릿은 Rust만 만든다 (`package.json` 없음, 테스트는 LiteSVM). `Anchor.toml`의 `[provider] wallet`은 없는 파일을 가리키므로 명령마다 지갑을 넘긴다.

`src/package.json` 스크립트 — **이름이 계약이다** (3b·검수·오너가 같은 이름으로 부른다)

| 스크립트 | 하는 일 |
|---|---|
| `localnet:up` / `localnet:down` | Surfpool 켜기(§11.2의 인자). **포그라운드로 계속 돈다** — 별도 터미널(에이전트는 백그라운드 실행)에서 켜고, `getHealth`가 `ok`를 돌려준 뒤 다음 명령으로 간다. (`--daemon` 플래그가 있지만 미실행이다. 쓰려면 3a가 먼저 확인한다) / `surfpool stop --port "$RPC_PORT"` |
| `program:build` | `cd anchor && anchor build` → 출력에 `Stack offset`·`Program ID mismatch`가 있으면 실패 처리 → `target/idl/ad_vault.json`, `target/types/ad_vault.ts`를 `shared/idl/`로 복사 |
| `program:deploy` | §11.3의 배포 명령 (`--cluster localnet\|devnet`) |
| `seed:token` · `seed:onchain` · `demo:reset` | §8 |
| `test:unit` | 체인 없이 도는 테스트: `cargo test --lib`(계산·크기) + TS 단위 |
| `test:scenario` | Surfpool 시나리오 테스트 (§11.2) |

- 패키지 설치는 bun (`bun.lock`을 커밋하면 새 작업대에서 `scripts/worktree-setup.sh`가 `bun install --frozen-lockfile`을 돈다).
- TS 실행은 **Node**로 한다 (`ts-mocha`가 Node v24에서 통과하는 것을 확인했다. 스크립트는 `tsx` 등 Node 기반 실행기). Bun 런타임으로 `@anchor-lang/core`를 돌리는 것은 확인하지 않았다.

### 11.2 로컬 체인 (Surfpool 1.9.0)과 테스트

```bash
# 켜기 (형태 실측). 시계는 벽시계를 따라간다 (기본 clock 모드).
surfpool start --offline --no-tui --no-studio --no-deploy \
  --port "$RPC_PORT" --ws-port "$((RPC_PORT+1))" --studio-port "$((RPC_PORT+2))" --tpu-quic-port 0 \
  --airdrop-keypair-path "$KEYS_DIR/platform.json"        # 기본 10,000 SOL. 여러 번 쓸 수 있다
# 준비 확인: getHealth가 "ok". 로그: ./.surfpool/logs/ (git 제외)

# 끄기 = 초기화. 아무것도 저장되지 않는다 (배포한 프로그램도 사라진다)
surfpool stop --port "$RPC_PORT"
```

| 인자 | 왜 필요한가 (실측) |
|---|---|
| `--offline` | 없으면 **mainnet을 포크**한다 (genesis hash가 mainnet으로 나와 §8.0의 안전장치가 스크립트를 멈춘다) |
| `--no-deploy` | 없으면 실행 폴더에 `txtx.yml`과 `runbooks/`를 만든다 (git 제외 대상이 아니다) |
| `--ws-port RPC_PORT+1` | `@solana/web3.js`가 웹소켓 포트를 "RPC 포트 + 1"로 가정한다 |
| `--studio-port`, `--tpu-quic-port 0` | `--no-studio`여도 Studio 포트(기본 18488)를 잡는다. 작업대끼리 겹치지 않게 한다 |
| `--airdrop-keypair-path` | 기본값이 없는 파일(`~/.config/solana/id.json`)이다. `platform`만 주면 되고 나머지 지갑은 `seed:token`이 보충한다 |

- **`anchor test`의 내장 Surfpool은 쓰지 않는다.** 이 PC에서는 실패한다 (없는 기본 지갑 파일을 쓰고, 포트를 바꿔도 8899에 배포하려 한다). 위처럼 직접 켠 Surfpool에 배포하고 테스트를 돌린다.
- **시계**: clock 모드에서는 체인 시각이 벽시계와 1:1로 간다 → 3초 주문은 4초 넘게 기다리면 만료된다. 시각을 건너뛰려면 `surfnet_timeTravel`에 `[{"absoluteTimestamp": <밀리초>}]`를 준다 (앞으로만 간다. 초 단위로 주면 "과거"라고 거절한다). 건너뛴 뒤에는 체인 시각이 벽시계보다 앞서 있으므로 서버가 같이 도는 리허설에서는 쓰지 않는다.
- **Rent**가 devnet의 약 2배다 (§2.8). 금액을 단언하지 않는다.
- Token-2022와 ATA 프로그램은 `--offline`에서도 들어 있다 (실측).

**테스트 구성** — 3a의 "끝난 증거"는 아래 필수 3줄 통과 + §11.3의 devnet 배포와 `seed:token`·`seed:onchain` 거래 서명(Explorer 링크)이다. 지시서의 "devnet 시연 2 거래 링크"는 이 설계에 절차가 없다: 3a가 devnet에서 시연 1·2를 돌리면 가게 A 금고·지갑1 `paid_count`·제작자 예정 수익이 쌓여 촬영 전에 `demo:reset` 새 출연진(§8.3)과 `.keys/` 복사(§11.3)가 필요해진다. 지휘자가 따로 지시하지 않으면 그 링크는 3b의 끝난 증거(화면으로 시연 2)에서 얻는다.

| 층 | 무엇을 | 어디에 | 실행 | 필수 |
|---|---|---|---|:-:|
| 계산·크기 (Rust) | `math.rs`: §4 표 6행(`30,000`·`5,000`·`12,345`·`50,000`·`100,000`·`9`)과 `u64::MAX`(비율 `1000/4000/2000`)가 넘침 없이 `ad_fee = 1,844,674,407,370,955,161`을 내는지. `MathOverflow`는 순수 함수가 비율을 인자로 받게 만들고 `ad_fee_bps = 65_535`, `amount = u64::MAX`로 확인한다 (정상 비율에서는 `u128` 곱셈이라 넘치지 않는다). 상태 구조체 크기 단언 6개 | `src/anchor/programs/ad_vault/src/` 안 `#[cfg(test)]` | `cd src/anchor && cargo test --lib` | ✔ |
| 공용 코드 (TS, 체인 없음) | `pda.ts`(`orderIdSeed` 고정값), `settlement.ts`(§4 표 — Rust와 같은 값), `tx.ts`(`pay` 829바이트, 계정 18개 순서와 `mut`·`signer`) | `src/tests/unit/` | `bun run test:unit` | ✔ |
| 시나리오 (TS, Surfpool) | 시연 1~6(시연 6은 온체인 부분만: 금고 `0` 확인 → `deposit(3,000)` → 금고 `3,000`. 추천 노출은 서버 몫이라 3b가 확인)과 별도 검증 ①~③을 §9·§9.1의 순서와 숫자 그대로. 거절은 §5.2의 오류로 단언 | `src/tests/scenario/` | 아래 순서 | ✔ |
| 프로그램 단독 (Rust, LiteSVM) | 템플릿 기본 방식. 체인 없이 프로그램만 빠르게 볼 때 | `src/anchor/programs/ad_vault/tests/` | `anchor build && cargo test` | 선택 |

시나리오 테스트의 약속
1. 실행 순서: `localnet:up`(새로 켠 상태) → `program:build` → `program:deploy` → `seed:token` → `seed:onchain` → `test:scenario`. **시드 스크립트가 만든 지갑과 잔액을 그대로 쓴다** (스크립트까지 함께 검증된다).
2. 시작할 때 전제를 확인한다: 가게 A 금고 없음, 지갑1 토큰 `40,000`, 지갑2 `20,000`, 가게 B 금고 `50,000`. 다르면 "Surfpool을 다시 켜고 시드부터"라고 알리고 멈춘다 (상태가 쌓이는 테스트라 두 번 돌릴 수 없다).
3. 거래는 `tx.ts`로 만들고 `platform` 키로 부분 서명한 뒤 관광객 키로 서명한다 (웹 서버와 같은 순서).
4. 만료: ① `expires_at = 체인 시각 − 1`인 거래 → 기다림 없이 `6001` ② `expires_at = 체인 시각 + 3`으로 만들어 5초 기다린 뒤 전송 → `6001` (시연 3 재현). 체인 시각은 `getBlockTime(getSlot("processed"))`로 읽는다.
5. 변조: 부분 서명된 거래의 `amount` 바이트를 바꿔 보내면 RPC가 서명 검증 실패로 거절하는지 확인한다.
6. 잔액은 토큰 계정에서, 횟수는 상태 계정에서 읽어 seed_data §4·§5의 숫자와 비교한다. lamports는 비교하지 않는다.

LiteSVM을 쓸 때 알아 둘 것: 시계가 `unix_timestamp = 0`에서 시작하고 `warp_to_slot`은 시각을 바꾸지 않는다 → `let mut c = svm.get_sysvar::<Clock>(); c.unix_timestamp += 4; svm.set_sysvar::<Clock>(&c);`. 테스트는 `target/deploy/ad_vault.so`를 읽으므로 `anchor build`가 먼저다.

### 11.3 빌드 · 배포 · 프로그램 키페어

```bash
cd src/anchor
anchor build                                    # 처음 약 1분, 이후 수 초. 출력에 "Stack offset"·"Program ID mismatch"가 없어야 한다
anchor keys list                                # declare_id!와 같은 주소가 나와야 한다

# Surfpool (형태 실측. "Skipping IDL deployment on localnet"이 나온다)
anchor program deploy --provider.cluster "$RPC_URL" --provider.wallet "$KEYS_DIR/platform.json"

# devnet (미실행 — 명령 형태만 확인. IDL도 함께 올라간다. SOL이 모자라면 --no-idl)
anchor program deploy --provider.cluster devnet --provider.wallet "$KEYS_DIR/platform.json"
solana program show <PROGRAM_ID> -u devnet -k "$KEYS_DIR/platform.json"
```

- `anchor deploy`는 1.1.2에서 "deprecated" 경고를 낸다. `anchor program deploy`를 쓴다. 두 번째 실행은 같은 주소에 업그레이드한다.
- 업그레이드 권한은 `platform` 지갑이다 (데모. 발표에서 먼저 밝힌다, §7).

**프로그램 키페어** (`target/deploy/ad_vault-keypair.json`) — 주소가 갈리는 함정

| 사실 (실측) | 지킬 것 |
|---|---|
| `anchor init`이 키페어를 만들고 그 주소를 `declare_id!`와 `Anchor.toml`에 적는다 | 3a는 만든 직후 `cp src/anchor/target/deploy/ad_vault-keypair.json .keys/ad_vault-keypair.json`으로 보관한다 (`.keys/`는 git 제외이고 새 작업대로 복사된다) |
| 키페어 파일이 없으면 `anchor build`가 **경고만 내고 새 키페어를 조용히 만든다** (종료 코드 0, 소스는 그대로) | 새 작업대에서 빌드하기 전에 `mkdir -p src/anchor/target/deploy && cp -n .keys/ad_vault-keypair.json src/anchor/target/deploy/`. `program:build`가 `Program ID mismatch`를 실패로 처리한다 |
| 어긋난 키페어로 배포하면 다른 주소에 올라가고 모든 명령이 `DeclaredProgramIdMismatch`(4100)로 실패한다 | 배포 전 `anchor keys list` 확인 |
| `anchor keys sync`는 소스의 `declare_id!`를 키페어에 맞춰 **바꾼다** | 실행하지 않는다. 주소가 바뀌면 IDL·배치 파일·devnet 배포가 모두 어긋난다 |
| `scripts/worktree-setup.sh`는 저장소 루트의 `target/deploy/*-keypair.json`만 복사한다 (워크스페이스가 `src/anchor/`라 해당 없음) | 그래서 `.keys/`에 보관한다. **3a는 끝낼 때 지휘자에게 "작업대 `.keys/`의 `ad_vault-keypair.json`·`payment_mint.json`(devnet에서 `demo:reset` 새 출연진을 돌렸다면 바뀐 `merchant_a`·`tourist_1`·`tourist_2`·`creator.json`과 `archive/`도)을 메인 폴더 `.keys/`에 덮어써 복사해 달라"고 보고한다** (작업 에이전트는 메인 폴더를 고치지 않는다. 메인에 없으면 3b·검수 작업대와 오너의 Phantom 키가 devnet 배치 파일과 어긋난다) |

- 3b와 검수가 devnet만 쓴다면 키페어가 없어도 된다 (주소는 커밋된 IDL에 있다). Surfpool에 직접 배포할 때만 필요하다.

**배포비 (추정)** — 프로그램 데이터 계정의 Rent가 대부분이다: `(프로그램 바이트 + 173) × 요율`.

| 프로그램 크기 | Surfpool (5,080) | devnet (2,575) |
|---|---:|---:|
| 148,624바이트 (템플릿 그대로) | 0.756 SOL (실측) | 0.383 SOL (계산) |
| 373,504바이트 (계정 구조체만 넣은 뼈대) | 1.898 SOL (계산) | **0.962 SOL** (계산) |

- 본문을 넣으면 더 커진다. 업그레이드할 때는 새 바이너리를 버퍼 계정에 먼저 올리므로 같은 금액이 잠깐 더 필요하다 (끝나면 돌아온다). 그래서 devnet `platform` 지갑은 **2.5 SOL 이상**을 권한다. faucet 한도는 [tech_stack §2](tech_stack.md)를 본다 (확인 필요).
- 배포가 중간에 끊기면 버퍼 계정에 SOL이 묶인다. `solana program close --buffers -u devnet -k "$KEYS_DIR/platform.json"`으로 되찾는다 (미실행).
- 배포 뒤: `program_id`(= IDL `address`)를 인수인계에 적고 `seed:token` → `seed:onchain`.

### 11.4 확인하지 못한 것 (3a가 먼저 확인하고 인수인계에 결과를 적는다)

| # | 무엇 | 지금 아는 것 |
|--:|---|---|
| 1 | `pay` 완성본의 스택과 CU | 뼈대(생성 3 + 이동 2)는 스택 경고 0, `54,000~57,000 CU`. **완성본 실측(2026-12-08, Surfpool)**: 첫 코스 결제(생성 3 + 이동 4) v0 빌드 약 66,000~69,000 CU, SBPF v3 빌드 68,229 CU, 스택 경고 0 |
| 2 | devnet 배포와 민트 발행 | 명령 형태와 Surfpool 실행만 확인. devnet에는 거래를 보내지 않았다 |
| 3 | 프로그램을 Surfpool·devnet에서 실행 | 실행 확인은 LiteSVM뿐이다 |
| 4 | 소스만 보고 적은 오류 | **2026-12-08 해결**: `2003`, `2006`, `3010`, `3012`, `4100`, `Custom(1)`(시스템·Token-2022)를 Surfpool 시나리오에서 실측했고 모두 §5.1의 기대와 같았다 (프로그램 수정 없음). `2001`은 시드가 먼저 막아 정상 경로로는 나지 않는다(방어용, 미실측) |
| 5 | JS 묶음 | `src/package.json` 하나 + 3b의 `workspaces`, `@anchor-lang/core` `1.1.2` 고정, `tsx` 실행 — 모두 미실행. 확인한 것은 템플릿 그대로(`^1.1.2` → 1.2.2, yarn, ts-mocha)의 통과뿐이다 |
| 6 | devnet 체인 시각과 벽시계의 차이 | 재지 않았다. 만료 시연(3초 주문)은 넉넉히 기다린 뒤 승인한다 ([solana_pay §6.1](../api/solana_pay.md)) |
| 7 | Phantom 실기기 동작 | [solana_pay §8](../api/solana_pay.md) |
| 8 | 변조 거래의 RPC 오류 문구 | solana-test-validator `-32002 … did not pass signature verification`, devnet 시뮬레이션 `SignatureFailure`만 실측. Surfpool·devnet 전송은 미실측 |
