# 데이터 모델 (ERD 초안)

> 2026-12-07 [PRD](../prd_hackathon.md) 및 [ADR-012](../decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md) 기준: 데모에서는 포인트 사용·회수, `NFT_BADGE`, `CREATOR_PAYOUT`, `REFUND`, `point_redemption`을 쓰지 않는다 (후속). SQLite는 코스·화면 데이터와 조회용 기록이며, **결제 결과와 잔액은 온체인 거래·계정이 기준**이다.

## 1. ERD (논리 모델)

> 아래 ERD는 **논리 모델**이다. 데모에서 만들 DB 테이블은 [sqlite_schema §2](../api/sqlite_schema.md)의 8개뿐이다. `PAYMENT`·`ALLOCATION`은 `orders`의 영수증 캐시 칸과 온체인 `OrderRecord`·결제 거래로, `DEPOSIT_LEDGER`·`POINT_LEDGER`는 온체인 계정(`MerchantVault`·`vault_token`·`TouristPoints`)으로 대신하고 DB에 만들지 않는다. `USER`는 지갑 주소다. `ORDER.course_id`는 `order_attestations.course_id`, `reward_applied`는 `orders.rewarded`다.

```mermaid
erDiagram
    USER ||--o{ MERCHANT : "소유"
    USER ||--o{ COURSE : "제작"
    MERCHANT ||--o{ DEPOSIT_LEDGER : "보증금 원장"
    COURSE ||--|{ COURSE_STOP : "포함"
    MERCHANT ||--o{ COURSE_STOP : "등장"
    MERCHANT ||--o{ ORDER : "생성"
    COURSE |o--o{ ORDER : "귀속"
    ORDER ||--o| PAYMENT : "결제"
    ORDER ||--o{ DEPOSIT_LEDGER : "광고비 차감"
    ORDER ||--o{ ALLOCATION : "배분"
    USER ||--o{ POINT_LEDGER : "포인트"
    ORDER ||--o{ POINT_LEDGER : "적립"

    USER {
        string id
        string roles "관광객/제작자/가맹점/운영자"
        string wallet_address
    }
    MERCHANT {
        string id
        string owner_user_id
        string name "광안리 파도 카페 / 광안리 등대 소품샵"
        string location
        string category
        string vault_pda "온체인 금고 PDA"
        string vault_token_account "금고 토큰 계정"
        string receive_token_account "매출 수취 토큰 계정"
    }
    COURSE {
        string id
        string creator_user_id
        string creator_wallet
        string title "광안리 로컬 오션뷰 코스"
        string status
    }
    COURSE_STOP {
        string course_id
        int seq
        string merchant_id
    }
    ORDER {
        string id "u64 주문 ID"
        string merchant_id
        string course_id "선택된 코스 (없으면 코스 밖 결제)"
        string receive_token_account
        string payment_mint
        int token_amount "원 단위 정수 결제액"
        int ad_fee "보증금 차감 광고비 (코스 결제 시 10%, 상한 없음)"
        int visit_seq "해당 가게×지갑의 누적 방문 회차 (1=신규, 2+=재방문)"
        bool reward_applied "보상 거래 적용 여부"
        int expires_at "Unix timestamp (기본 +300초, 테스트 +3초)"
        string status "pending/paid (expired는 조회 때 시각으로 계산, api/orders.md §5)"
    }
    PAYMENT {
        string order_id
        string tourist_wallet
        string tx_signature "중복 방지 키"
        int amount "관광객 → 가맹점 전액"
        string status
    }
    DEPOSIT_LEDGER {
        string id
        string merchant_id
        string kind "deposit/ad_fee/withdraw"
        string order_id
        int delta "토큰 원 단위 (+/-)"
        int balance_after
        string tx_signature
    }
    ALLOCATION {
        string order_id
        string kind "creator/point/platform"
        string recipient_wallet
        int amount
        string status "pending/settled"
    }
    POINT_LEDGER {
        string tourist_wallet
        string order_id
        int delta "+적립"
        int balance_after
    }
```

## 2. 핵심 제약

- 모든 금액은 원 단위 정수다 (소수점 0자리 Token-2022).
- `PAYMENT.amount == ORDER.token_amount`이며 전액 가맹점 수취 계정으로 전송된다.
- `ORDER.ad_fee > 0`이면 `course_id`가 존재하고 `reward_applied == true`이며, **첫 방문(`visit_seq == 1`)과 재방문(`visit_seq >= 2`) 모두 동일하게** `ad_fee = floor(token_amount × 10%)`(건당 상한 없음)다 ([ADR-012](../decisions/ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md)).
- 배분 공식: `creator = floor(ad_fee × 40%)`, `point = floor(ad_fee × 20%)`, `platform = ad_fee − creator − point`. 항상 `ad_fee == creator + point + platform`이 성립한다.
- 코스 밖 결제(`course_id == null`) 또는 예산 부족 후 무보상 재승인 결제(`reward_applied == false`)는 `ad_fee = 0`이며, 성공 시 온체인 방문 횟수(`visit_seq`)는 동일하게 `+1` 증가한다.
- 예산 부족으로 실패한 보상 거래(`expect_reward = true`)는 온체인 상태와 잔액을 전혀 바꾸지 않는다.
- `PAYMENT.tx_signature`와 `(merchant, ORDER.id)`는 각각 한 번만 결제 완료될 수 있다 (`OrderRecord` PDA `init`).

## 3. 온체인 / 오프체인 경계 — 확정

| 데이터·동작 | 위치 | 설명 |
|---|---|---|
| 결제 토큰 전송 | 온체인 | Token-2022 (`decimals = 0`) |
| 가게별 보증금 보관·인출 | 온체인 PDA (`MerchantVault`) + 금고 PDA 토큰 계정 (`vault_token`) | 가게 본인 서명만 인출 허용 (플랫폼 키 거절, `has_one`). `MerchantVault`에 신규/재방문·광고비·매출 누적 카운터 |
| 결제 + 광고비 차감 + 40/20/40 분배 | 온체인 (`pay` 단일 명령) | 첫 방문·재방문 코스 결제 모두 동일 적용, 건당 상한 없음 |
| 동일 주문 재결제 방지 | 온체인 PDA (`OrderRecord`) | `["order", merchant, order_id]` `init` 제약 |
| 방문·재방문 횟수 기록 | 온체인 PDA (`VisitRecord`) | `["visit", merchant, tourist]` `paid_count` 누적 (신규 vs 재방문 성과 검증용) |
| 관광객 포인트 적립 | 온체인 PDA (`TouristPoints`) + 포인트 재원 PDA 토큰 계정 (`["point_reserve"]`, `init_config`가 생성) | 출금 명령 없음 (현금화 불가 보장) |
| 제작자 예정 수익 | 온체인 PDA (`CreatorEscrow`) + 정산 대기 PDA 토큰 계정 (`["creator_token", creator]`, 운영자의 `register_creator`가 생성) | 예정 수익 누적 보관 (실제 지급은 후속) |
| 코스 귀속 확인 | 서버 DB 조회(지갑별 코스 선택) + `platform_signer` 공동 서명 | 선택한 코스에 결제 가게가 포함되는지 서버가 확인 후 거래에 공동 서명. 이 서명이 주문(금액·가게·만료)과 `on_course`·제작자를 함께 고정한다 ([solana_pay §5](../api/solana_pay.md)) |
| 추천 노출 필터 | 서버가 온체인 금고 잔액 조회 | 금고 잔액 `≥ 3,000`(설정값)인 가게만 추천 목록 노출 |
| 개인정보 | 오프체인 전용 | 공개 체인 기록 금지 |

계정의 시드·필드·크기와 명령은 [onchain_program.md](onchain_program.md), 서버 DB 테이블(DDL)은 [api/sqlite_schema.md](../api/sqlite_schema.md), 결정은 [ADR-013](../decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md)을 따른다.
