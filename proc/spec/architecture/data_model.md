# 데이터 모델 (ERD 초안)

> 2026-12-07 [PRD](../prd_hackathon.md) 기준 ([ADR-011](../decisions/ADR-011_PRD기준_데모범위_재정의.md)): 데모에서는 `POINT_LEDGER`의 사용·회수, `NFT_BADGE`, `CREATOR_PAYOUT`, `REFUND`, `ALLOCATION`의 point_redemption을 쓰지 않는다 (후속). `ORDER.point_used`는 0이다. SQLite는 코스·화면 데이터와 조회용 기록이며, **결제 결과는 온체인 거래가 기준**이다.

**논리 모델**이다. 서버 장부는 SQLite에 둔다 ([ADR-008](../decisions/ADR-008_기술스택_웹앱_Anchor.md)). 광고비 차감·배분, 첫 방문 기록, 포인트 잔액은 온체인 프로그램에 있다 ([ADR-007](../decisions/ADR-007_광고비차감배분_온체인실행.md), [ADR-009](../decisions/ADR-009_첫결제판정_포인트_수수료_지갑.md)). 이 모델에서 그 데이터의 기록(`DEPOSIT_LEDGER`, `ALLOCATION`, `POINT_LEDGER`, `ORDER.is_first_visit`)은 온체인 결과를 화면·리포트용으로 옮겨 적은 사본이다.

## 1. ERD

```mermaid
erDiagram
    USER ||--o{ MERCHANT : "소유"
    USER ||--o{ COURSE : "제작"
    USER ||--o{ COURSE_RUN : "진행"
    MERCHANT ||--o{ DEPOSIT_LEDGER : "보증금 원장"
    COURSE ||--|{ COURSE_STOP : "포함"
    MERCHANT ||--o{ COURSE_STOP : "등장"
    COURSE ||--o{ COURSE_RUN : "시작됨"
    MERCHANT ||--o{ ORDER : "생성"
    COURSE_RUN |o--o{ ORDER : "귀속"
    ORDER ||--o| PAYMENT : "결제"
    ORDER ||--o{ DEPOSIT_LEDGER : "광고비 차감·복구"
    ORDER ||--o{ ALLOCATION : "배분"
    USER ||--o{ POINT_LEDGER : "포인트"
    ORDER ||--o{ POINT_LEDGER : "발생"
    USER ||--o{ NFT_BADGE : "보유"
    USER ||--o{ CREATOR_PAYOUT : "지급받음"
    ORDER ||--o{ REFUND : "환불"

    USER {
        string id
        string roles "관광객/제작자/가맹점/운영자 (복수)"
        string wallet_address
    }
    MERCHANT {
        string id
        string owner_user_id
        string name
        string location
        string status "신청/승인/노출중단/탈퇴"
        string vault_address "온체인 금고 주소"
    }
    DEPOSIT_LEDGER {
        string id
        string merchant_id
        string kind "맡기기/광고비 차감/환불 복구/돌려받기"
        string order_id "차감·복구일 때만"
        int delta "토큰, 원 단위 (+/-)"
        int balance_after
        string tx_signature
    }
    COURSE {
        string id
        string creator_user_id
        string title
        string status
    }
    COURSE_STOP {
        string course_id
        int seq "방문 순서"
        string merchant_id
    }
    COURSE_RUN {
        string id
        string course_id
        string tourist_user_id
        datetime started_at
        json snapshot "순서/가게/제작자/광고비율"
        string status "진행/완주/중단"
    }
    ORDER {
        string id
        string merchant_id
        string course_run_id "없으면 광고비 없음"
        string receive_token_account "받는 토큰 계정"
        string payment_mint "결제 토큰"
        int total_amount
        int point_used "데모는 0 (포인트 사용은 후속)"
        int token_amount
        int ad_fee "보증금에서 차감된 광고비, 최대 3,000"
        bool is_first_visit "가게 × 지갑 첫 결제 여부"
        bool reward_applied "보상 거래로 성공했는지 (예산 부족 재승인이면 false)"
        datetime qr_expires_at
        string status "대기/결제/만료/거절 (취소·부분취소는 후속)"
    }
    PAYMENT {
        string order_id
        string tx_signature "중복 방지 키"
        int amount "관광객 → 가맹점 전액"
        string status
    }
    ALLOCATION {
        string order_id
        string kind "point/creator/company/point_redemption"
        string source "deposit(보증금)/point_reserve(포인트 재원)"
        string recipient_id
        int amount
        string status "예정/확정/지급완료/조정"
    }
    POINT_LEDGER {
        string user_id
        string order_id
        int delta "+적립 -사용 -회수 +복구"
        string reason
        int balance_after
    }
    NFT_BADGE {
        string id
        string user_id
        string target "가게 또는 코스"
        string mint_address
    }
    CREATOR_PAYOUT {
        string id
        string creator_user_id
        string period
        int amount
        string method "원화 계좌/토큰 (미정)"
        string status
    }
    REFUND {
        string order_id
        int amount
        datetime refunded_at
    }
```

## 2. 핵심 제약

- 모든 금액은 원 단위 정수다.
- `PAYMENT.amount` = `ORDER.token_amount`이며, 전액 가맹점에게 간다.
- `ORDER.ad_fee` = 같은 주문의 `ALLOCATION`(source = deposit, kind = point/creator/company) 합계 = 같은 주문의 `DEPOSIT_LEDGER`(광고비 차감) 금액.
- 포인트 사용분은 `ALLOCATION`(kind = point_redemption, source = point_reserve)으로 포인트 재원 → 가맹점 지급을 기록한다. 가맹점 수령액 = `PAYMENT.amount` + point_redemption = `ORDER.total_amount`.
- **광고비 차감 기록은 반드시 결제 1건(`PAYMENT`)에 연결된다.** 결제 없는 차감 기록은 허용하지 않는다.
- 광고비 차감 기록(`DEPOSIT_LEDGER` kind = 광고비 차감)의 `tx_signature`는 같은 주문의 `PAYMENT.tx_signature`와 같다. 결제와 차감이 한 거래이기 때문이다 (ADR-007).
- `ORDER.ad_fee` > 0 이면 `course_run_id`가 있고, `is_first_visit` = true, `reward_applied` = true이며, `ad_fee` = min(floor(토큰 결제액 × 10%), 3,000)이다. 제작자 = floor(ad_fee × 40%), 포인트 = floor(ad_fee × 20%), 플랫폼 = ad_fee − 두 몫 ([settlement §4.3·§4.4](../rules/settlement_rules.md)).
- `is_first_visit`: 같은 관광객 지갑이 같은 가게에서 결제한 기록이 없으면 true. 코스 밖 결제와 보상 없이 승인한 결제도 방문 기록을 만든다.
- 예산 부족으로 실패한 보상 거래는 기록을 남기지 않는다. 이어서 보상 없이 승인한 결제는 `ad_fee` = 0, `reward_applied` = false다.
- 보증금 잔액 = 맡긴 합계 − 차감 + 복구 − 돌려받은 합계 ≥ 0
- `PAYMENT.tx_signature`와 `ORDER.id`는 각각 한 번만 기록한다 (중복 방지).
- `COURSE_RUN.snapshot`은 생성 후 바꾸지 않는다.
- 정산 기준이 `[보류]`이므로 `ALLOCATION.status` 전이 규칙은 정책 모듈로 분리한다.

## 3. 온체인 / 오프체인 경계 — 확정

| 데이터 | md 제안 | txt 제안 | 현재 방향 |
|---|---|---|---|
| 결제 토큰 전송 | 온체인 | 온체인 | 온체인 `[확정]` (Token-2022, ADR-008) |
| 보증금 보관 | — | 금고(escrow) | 가맹점별 온체인 금고, 프로그램이 관리 `[확정]` ([ADR-005](../decisions/ADR-005_보증금_성과형광고비예산.md), ADR-007). 돌려받기 조건은 Q-03 |
| 광고비 차감·배분 | DB 계산 | 스마트컨트랙트 자동 분배 | **온체인 프로그램 `[확정]`** ([ADR-007](../decisions/ADR-007_광고비차감배분_온체인실행.md)). 결제와 한 거래. 포인트 몫은 포인트 재원 계정, 제작자 몫은 정산 대기 계정("예정"), 회사 몫은 플랫폼 계정 `[잠정]` |
| 코스 귀속 (어느 제작자 몫인지) | DB | — | DB. 서버가 판단해 결제 거래에 서명 `[확정]` (ADR-009). 로드맵: 코스 진행 기록 온체인 |
| 관광객별 포인트 잔액 | DB | — | **온체인 포인트 계정** `[확정]` (ADR-009). 데모는 적립만 (사용은 후속). 막히면 DB로 되돌림. 포인트 재원도 온체인 계정 (ADR-007) |
| 첫 결제 판정 | — | — | **온체인 방문 기록(가게 × 관광객 지갑)** `[확정]` (ADR-009). 가게가 같은 지갑의 재방문인지 직접 확인할 수 있다 |
| 같은 주문 중복 결제 방지 | — | — | 온체인 주문 기록. 프로그램이 주문 정보·토큰·서명·만료를 검증하고 성공한 주문 ID의 재결제를 거절 `[확정]` (PRD §3) |
| 추천 노출 | — | — | 서버가 금고 잔액(온체인)을 확인해 3,000 이상인 가게만 추천 `[확정]` (PRD §3) |
| 기념 NFT | 온체인 | 온체인 cNFT | 온체인 (후속 범위) |
| 개인정보 | 오프체인 | — | 공개 체인에 기록하지 않음 |

결정: Q-08 → [ADR-007](../decisions/ADR-007_광고비차감배분_온체인실행.md), Q-07 구현 위치·Q-09 판정 위치 → [ADR-009](../decisions/ADR-009_첫결제판정_포인트_수수료_지갑.md). 남은 것: 포인트 유효기간([Q-07](../decisions/open_questions.md)), 지갑 여러 개로 신규 위장 방지([Q-09](../decisions/open_questions.md))
