# 온체인 프로그램 설계 — `ad_vault`

> 2026-12-07 2단계 설계 (Claude, `claude/design`). 3a단계(프로그램 개발)는 이 문서만 보고 Anchor 프로그램을 만들 수 있어야 한다. 기준: [PRD](../prd_hackathon.md) · [ADR-012](../decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) · [settlement_rules](../rules/settlement_rules.md) · [seed_data](../FSD/seed_data.md). 설계 중 새로 정한 것은 [ADR-013](../decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md)에 있다.
> 코드는 쓰지 않는다. Rust 문법은 의사 표기이며, 이름·시드·인자·검사 순서·오류 코드가 계약이다.

## 0. 한눈에

- 프로그램 이름 `ad_vault` (Anchor 1.1.2, Rust). 프로그램 ID는 3a에서 키페어를 만들어 정하고 `src/shared/constants.ts`에 기록한다.
- 명령 5개: `init_config`, `register_creator`(시드 등록 전용, ADR-013), `deposit`, `pay`, `withdraw`.
- 토큰은 **Token-2022, 소수점 0** 하나(`payment_mint`). 모든 토큰 이동은 `token_interface::transfer_checked`를 쓴다 (`anchor_spl::token`의 구 `Token` 프로그램 타입을 쓰지 않는다).
- 돈이 움직이는 규칙(광고비 계산, 40/20/40, 원자성, 인출 권한)은 모두 이 프로그램이 강제한다. 서버는 코스 귀속을 확인해 **공동 서명**할 뿐이다.
- 결제 결과의 기준은 온체인이다. `OrderRecord`에 영수증에 필요한 값을 전부 남겨, 화면이 거래 하나만 조회하면 스플릿 영수증을 그릴 수 있게 한다.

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

모든 상태 계정의 앞 8바이트는 Anchor discriminator다. 아래 크기(`space`)에 포함되어 있다. 정수는 모두 Borsh little-endian이다.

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
| | | **8 + 136 = 144** | |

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
| | | **8 + 98 = 106** | |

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
| | | **8 + 93 = 101** | |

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
| | | **8 + 167 = 175** | |

### 2.6 `TouristPoints` — 관광객 포인트 (지갑당 1개)

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `tourist` | `Pubkey` | 32 | |
| `balance` | `u64` | 8 | 누적 적립 포인트. **사용·출금 명령이 없으므로 줄지 않는다** (현금화 불가를 코드로 보장) |
| `earn_count` | `u32` | 4 | 적립 건수 |
| `bump` | `u8` | 1 | |
| | | **8 + 45 = 53** | |

불변식: 모든 `TouristPoints.balance`의 합 `== point_reserve_token.amount`.

### 2.7 `CreatorEscrow` — 제작자 예정 수익 (제작자당 1개)

| 필드 | 타입 | 바이트 | 설명 |
|---|---|---:|---|
| `creator` | `Pubkey` | 32 | |
| `pending_amount` | `u64` | 8 | 누적 정산 대기 금액 (`creator_token.amount`와 같다). 실제 지급은 후속이라 줄지 않는다 |
| `reward_payments` | `u64` | 8 | 이 제작자에게 몫이 붙은 결제 건수 (시연 4 뒤 `2`) |
| `bump` | `u8` | 1 | |
| `token_bump` | `u8` | 1 | `creator_token` bump |
| | | **8 + 50 = 58** | |

### 2.8 Rent 추정 (관광객 지갑이 낼 devnet SOL)

Rent 면제 최소액 ≈ `(128 + space) × 6,960 lamports`. 정확한 값은 3a에서 `getMinimumBalanceForRentExemption`으로 확인한다.

| 신규 계정 | space | lamports | SOL |
|---|---:|---:|---:|
| `OrderRecord` (결제마다) | 175 | 2,108,880 | ≈ 0.0021 |
| `VisitRecord` (가게×지갑 첫 결제) | 101 | 1,593,840 | ≈ 0.0016 |
| `TouristPoints` (지갑 첫 결제, 보상 여부와 무관) | 53 | 1,259,760 | ≈ 0.0013 |

관광객 첫 결제 ≈ **0.005 SOL** + 수수료 0.00001 SOL, 이후 결제 ≈ 0.0021 SOL. 시연 지갑 2개에 **각 0.05 SOL 이상** 넣어 둔다. (`OrderRecord`는 데모에서 닫지 않는다. 후속에 `close`로 환수 가능.)

## 3. 명령

공통: 오류는 Anchor `#[error_code]`(§5)이며 실패하면 거래 전체가 되돌아간다. `Signer`가 아닌 계정을 인자 신뢰로 쓰지 않는다. 토큰 계정·민트는 `InterfaceAccount<TokenAccount>`·`InterfaceAccount<Mint>`, 토큰 프로그램은 `Interface<TokenInterface>`로 받되 `address = Token-2022 프로그램 ID` 제약을 추가로 건다 (구 Token 프로그램 계정이 섞이지 않게). 민트는 항상 `Config.payment_mint`와 같아야 한다.

### 3.1 `init_config(ad_fee_bps: u16, creator_bps: u16, point_bps: u16)`

운영자가 한 번만 호출한다 (`Config`가 `init`이므로 두 번째 호출은 실패).

| 계정 | mut | signer | 검사 |
|---|:-:|:-:|---|
| `authority` | ✔ | ✔ | `payer`. Rent 부담 |
| `config` | ✔ | | `init`, seeds `["config"]` |
| `payment_mint` | | | `InterfaceAccount<Mint>`, `decimals == 0` |
| `platform_token` | | | `token::mint = payment_mint`, `token::authority = authority` (ATA는 클라이언트가 미리 만든다) |
| `point_reserve_token` | ✔ | | `init`, seeds `["point_reserve"]`, `token::mint = payment_mint`, `token::authority = config` |
| `token_program` | | | Token-2022 |
| `system_program` | | | |

검사 순서: ① 계정 제약(Anchor가 명령 본문보다 먼저 검사) → ② `ad_fee_bps ≤ 10_000`, `creator_bps + point_bps ≤ 10_000` (아니면 `InvalidBps`) → ③ `Config` 필드 저장.

> 모든 명령에서 Anchor 계정 제약(서명자·시드·`has_one`·`token::*`·`init`)이 **명령 본문보다 먼저**, 계정 구조체의 **필드 선언 순서대로** 검사된다. 아래 표의 순서가 곧 선언 순서다.

### 3.2 `register_creator()` — 시드 등록 전용

운영자가 제작자 1명의 정산 대기 계정을 만든다. 데모에서는 `creator.json` 하나. (`pay`가 계정을 만들지 않게 하려는 명령이다 — ADR-012 "CreatorEscrow는 시드 등록 시 운영자가 초기화".)

| 계정 | mut | signer | 검사 |
|---|:-:|:-:|---|
| `authority` | ✔ | ✔ | `config.authority`와 같아야 함 (`has_one = authority @ Unauthorized`). Rent 부담 |
| `config` | | | seeds `["config"]` |
| `creator` | | | 제작자 지갑 (서명 불필요, 주소만) |
| `creator_escrow` | ✔ | | `init`, seeds `["creator", creator]` |
| `creator_token` | ✔ | | `init`, seeds `["creator_token", creator]`, `token::mint = config.payment_mint`, `token::authority = creator_escrow` |
| `payment_mint` | | | `== config.payment_mint` |
| `token_program`, `system_program` | | | |

### 3.3 `deposit(amount: u64)` — 금고 예치 (시연 1, 6, 별도 검증)

가게가 서명한다. 처음 예치하면 금고가 만들어진다 (`init_if_needed`, Rent는 가게 부담). 같은 가게가 여러 번 예치할 수 있다 (시연 6 재충전).

| 계정 | mut | signer | 검사 |
|---|:-:|:-:|---|
| `merchant` | ✔ | ✔ | `payer` |
| `config` | | | seeds `["config"]` (mint 확인용) |
| `merchant_vault` | ✔ | | `init_if_needed`, seeds `["vault", merchant]`. 이미 있으면 `merchant_vault.merchant == merchant` |
| `vault_token` | ✔ | | `init_if_needed`, seeds `["vault_token", merchant]`, `token::mint = payment_mint`, `token::authority = merchant_vault` |
| `merchant_token` | ✔ | | 가게의 결제 토큰 계정. `token::mint = payment_mint`, `token::authority = merchant` |
| `payment_mint` | | | `== config.payment_mint` |
| `token_program`, `system_program` | | | |

검사 순서: ① 계정 제약 → ② `amount > 0` (`InvalidAmount`) → ③ 처음이면(`merchant_vault.merchant == Pubkey::default()`) `MerchantVault{merchant, bump, token_bump}` 채움 → ④ `transfer_checked(merchant_token → vault_token, amount)` (서명자 `merchant`) → ⑤ `total_deposited += amount` (`MathOverflow` 검사).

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

계정 (18개, 이 순서). 계정 구조체에 `#[instruction(order_id: u64)]`를 달아 `order_record` 시드에 `order_id.to_le_bytes()`를 쓴다.

| # | 이름 | mut | signer | 검사 |
|--:|---|:-:|:-:|---|
| 1 | `tourist` | ✔ | ✔ | fee payer 겸 `payer`. 결제 토큰 출금 서명자. 신규 PDA Rent 부담 |
| 2 | `platform_signer` | | ✔ | `key == config.authority` (`InvalidPlatformSigner`). SOL 지출 없음 |
| 3 | `config` | | | seeds `["config"]` |
| 4 | `merchant` | | | 가게 지갑 (주소만, 서명 불필요) |
| 5 | `merchant_vault` | ✔ | | seeds `["vault", merchant]`, `merchant_vault.merchant == merchant` |
| 6 | `vault_token` | ✔ | | seeds `["vault_token", merchant]`, bump = `merchant_vault.token_bump` |
| 7 | `tourist_token` | ✔ | | `token::mint = payment_mint`, `token::authority = tourist` |
| 8 | `merchant_receive_token` | ✔ | | `token::mint = payment_mint`, `token::authority = merchant` (**주문의 "받는 토큰 계정"**) |
| 9 | `payment_mint` | | | `== config.payment_mint` |
| 10 | `creator_escrow` | ✔ | | seeds `["creator", creator_escrow.creator]`, bump = `creator_escrow.bump` |
| 11 | `creator_token` | ✔ | | seeds `["creator_token", creator_escrow.creator]`, bump = `creator_escrow.token_bump` |
| 12 | `point_reserve_token` | ✔ | | `key == config.point_reserve_token` |
| 13 | `platform_token` | ✔ | | `key == config.platform_token` |
| 14 | `tourist_points` | ✔ | | `init_if_needed`, payer `tourist`, seeds `["points", tourist]` |
| 15 | `visit_record` | ✔ | | `init_if_needed`, payer `tourist`, seeds `["visit", merchant, tourist]` |
| 16 | `order_record` | ✔ | | **`init`**, payer `tourist`, seeds `["order", merchant, order_id.to_le_bytes()]` |
| 17 | `token_program` | | | Token-2022 |
| 18 | `system_program` | | | |

거래 크기 예상: 고유 공개키 19개(프로그램 ID 포함) × 32 = 608B + 서명 2개 129B + 헤더·blockhash 36B + 명령(계정 인덱스 18 + 데이터 34 + 길이) ≈ 55B → **약 830B**(`ComputeBudget` 명령을 더해도 ≈ 880B) < 1,232B. 주소 조회 테이블 없이 legacy 거래로 충분하다. 3a가 직렬화 길이를 실제로 재서 테스트로 고정한다 (한계 1,100B 이하 단언).

**검사·처리 순서** (실패는 즉시 거래 전체 되돌림)

0. **Anchor 계정 단계** (명령 본문 실행 전): 서명자 2개, PDA 시드·bump, `token::mint/authority`, `platform_signer == config.authority`, `config` 참조 주소. `order_record`가 이미 있으면 여기서 `init`이 시스템 프로그램 오류(`account already in use`, custom `0x0`)로 실패한다 → **같은 주문 재결제 거절**. 이 거절은 프로그램 고유 코드가 아니라 시스템 프로그램 로그이므로, 클라이언트·서버는 "`already in use`면서 대상이 `order_record`"를 `ORDER_ALREADY_PAID`로 번역한다.
1. `amount > 0` → 아니면 `InvalidAmount`.
2. 자작 결제 방어 → 아니면 `SelfPayment`:
   - `tourist.key != merchant.key` (가게 본인이 자기 가게에서 결제해 포인트를 쌓는 것을 막는다)
   - `expect_reward`이면 `tourist.key != creator_escrow.creator` (제작자 본인 결제에 제작자 몫을 주지 않는다 — [nfr §1](../nfr/security_compliance.md)의 `[잠정]` 규칙. 서버는 제작자 지갑의 결제를 코스 밖(`on_course = false`)으로 만든다, ADR-013)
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
   - `order_record` 채움 (`visit_seq = visit_record.paid_count`, `rewarded = expect_reward`, `on_course`, 각 몫, `paid_at = now`).
9. 이벤트 `PaymentSettled` 발행 (§6).

보상이 붙는 조건의 정리 (settlement §4.2와 동일)

| `on_course` | `expect_reward` | 결과 |
|:-:|:-:|---|
| true | true | 광고비 차감·배분. 금고 잔액 `< ad_fee`면 **거래 전체 실패** (`InsufficientVaultBalance`) |
| true | false | 광고비 `0`. 가게 전액 수령, `paid_count + 1` (예산 부족 후 무보상 재승인) |
| false | false | 광고비 `0`. 코스 밖 결제 |
| false | true | `InvalidRewardFlags` (생성되지 않는 조합) |

`ad_fee == 0`인 `rewarded = true`는 `amount < 10`일 때만 생길 수 있다. 서버가 주문 최소액을 `1,000`으로 막으므로 데모에서는 나오지 않는다.

### 3.5 `withdraw(amount: u64)` — 가게 서명만 (시연 5)

| 계정 | mut | signer | 검사 |
|---|:-:|:-:|---|
| `merchant` | | ✔ | **서명자가 이 금고의 가게여야 한다** (`payer` 아님) |
| `merchant_vault` | ✔ | | seeds `["vault", merchant_vault.merchant]`, `has_one = merchant @ Unauthorized`. 시드를 `merchant.key()`가 아니라 **저장된 `merchant_vault.merchant`로** 검사해야 플랫폼 키 시도가 `ConstraintSeeds`가 아닌 `Unauthorized`로 떨어진다. 이 필드를 `merchant_receive_token`보다 먼저 선언한다 |
| `vault_token` | ✔ | | seeds `["vault_token", merchant_vault.merchant]`, bump = `merchant_vault.token_bump` |
| `merchant_receive_token` | ✔ | | 돌려받을 곳. `token::mint = payment_mint`, `token::authority = merchant` |
| `payment_mint` | | | `config.payment_mint`와 같아야 함 (`config`도 읽기 전용으로 받는다) |
| `config` | | | seeds `["config"]` |
| `token_program` | | | |

검사 순서: ① 계정 제약. **`has_one = merchant`가 시연 5의 핵심이다**: 플랫폼 키가 `merchant` 자리에 서명해 A의 금고를 넘기면 `merchant_vault.merchant != platform` → `Unauthorized`(6006)로 거절되고 잔액은 그대로다 → ② `amount > 0` (`InvalidAmount`) → ③ `amount ≤ vault_token.amount` (`InsufficientWithdrawBalance`) → ④ `transfer_checked(vault_token → merchant_receive_token, amount)` (금고 PDA 서명) → ⑤ `total_withdrawn += amount`.

화면은 "남은 전액 인출"을 `amount = vault_token.amount`(조회한 값)로 호출한다. 프로그램에 "전부 인출" 특수 값은 없다.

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

## 5. 오류 코드 (`errors.rs`)

Anchor 사용자 오류는 `6000`부터 선언 순서대로다. **순서를 바꾸지 않는다** (서버·테스트가 코드로 매핑).

| 코드 | 이름 | 발생 위치 | 뜻 / 화면 문구 |
|---:|---|---|---|
| 6000 | `InvalidAmount` | pay, deposit, withdraw | 금액이 0 |
| 6001 | `OrderExpired` | pay | 만료된 주문 (시연 3) |
| 6002 | `InsufficientVaultBalance` | pay | 금고 잔액이 필요 광고비보다 적음 → "광고 예산 부족 — 보상 없음" (별도 검증 1) |
| 6003 | `InvalidRewardFlags` | pay | `expect_reward && !on_course` |
| 6004 | `SelfPayment` | pay | 가게 본인 결제, 또는 제작자 본인의 보상 결제 |
| 6005 | `InvalidPlatformSigner` | pay | 공동 서명자가 `config.authority`가 아님 |
| 6006 | `Unauthorized` | withdraw, register_creator | 가게/운영자 서명자가 아님 (시연 5의 플랫폼 키 인출 거절) |
| 6007 | `InsufficientWithdrawBalance` | withdraw | 금고 잔액보다 큰 인출 |
| 6008 | `InvalidBps` | init_config | 비율 설정 오류 |
| 6009 | `MathOverflow` | 전체 | 체크드 산술 실패 |

Anchor 자체 제약 오류(`ConstraintSeeds`, `ConstraintTokenMint`, `ConstraintTokenOwner`, `ConstraintHasOne` 등)와 시스템 오류(`already in use`)는 위 코드와 별개다. 시연 3의 거절 사유별 기대값:

| 거절 사유 | 어디서 막히나 | 기대 오류 |
|---|---|---|
| 같은 주문 재결제 | `order_record` `init` | 시스템 `already in use` → `ORDER_ALREADY_PAID` |
| 만료 주문 (`3초` 옵션) | 명령 본문 3단계 | `OrderExpired` (6001) |
| 금액이 다른 주문 | 공동 서명이 메시지 전체를 덮음 → 서명 검증 실패 (거래가 실행되기 전에 거절) | `Transaction signature verification failure` |
| 가게가 다른 주문 | 같은 이유. 프로그램 안에서는 `merchant_receive_token.authority != merchant`일 때 `ConstraintTokenOwner` | `ConstraintTokenOwner` (Anchor 제약 오류) |
| 다른 토큰 | `token::mint = payment_mint` | `ConstraintTokenMint` |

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
- **`init_if_needed`**: `tourist_points`·`visit_record`·`merchant_vault`·`vault_token`에만 쓰고, 시드가 지갑 키를 포함해 다른 사람의 계정을 재초기화할 수 없다. 처음 여부는 `paid_count == 0`·`tourist == Pubkey::default()` 같은 **기본값 필드**로 판단한다 (Anchor 1.x의 `init_if_needed` 사용 시 필요한 feature 플래그를 켠다).
- **오버플로**: 모든 누적·곱셈에 체크드 산술.
- **데이터 크기 증가**: 상태 계정은 고정 크기. 동적 벡터를 쓰지 않는다.
- **다중 지갑(Sybil)**: 지갑을 쪼개도 혜택이 같다 (ADR-012). `SelfPayment` 검사는 같은 지갑의 자작(가게 본인 결제, 제작자 본인 보상 결제)만 막는다. 다른 지갑을 쓴 자작극은 막지 못하지만, 광고비의 40%가 플랫폼으로 빠지고 포인트는 현금화되지 않아 공격자가 손해다 ([settlement §9](../rules/settlement_rules.md)).
- **알려진 한계**: 프로그램 업그레이드 권한은 팀이 가진다 (데모). 플랫폼 키 유출 시 주문 위조 가능. 둘 다 발표에서 먼저 밝힌다.

## 8. 시드 등록 순서 (스크립트가 호출하는 순서)

1. `1_create_token2022.ts`: Token-2022 민트(decimals 0, mint authority = 운영 키) 발행. 시연 지갑에 토큰 분배: `merchant_a` `100,000`(시연 6 재충전은 시연 2·4 매출과 시연 5 회수분으로 한다), `merchant_b` `50,000`, `tourist_1` `40,000`, `tourist_2` `20,000` ([seed_data §3](../FSD/seed_data.md)). 각 지갑의 결제 토큰 ATA 생성(가게 2·관광객 2·**플랫폼**). devnet SOL: 관광객 지갑 각 `0.05` 이상(§2.8), 가게 지갑 각 `0.02` 이상(금고 생성 Rent), 플랫폼은 시드 Rent·수수료용 `1` 이상.
2. `2_init_onchain_seed.ts`: `init_config(1000, 4000, 2000)` → `register_creator(creator)` → 가게 B로 `deposit(50,000)`. (가게 A의 `100,000` 예치는 **시연 1에서 화면으로** 한다.)
3. 서버 SQLite 시드(코스·가게·주소)는 [API 문서](../api/README.md) §4.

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
