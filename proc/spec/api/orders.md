# 주문 생성·조회 API

> 주문은 **서버 DB에만** 있다. 온체인에는 결제가 끝난 뒤 `OrderRecord`가 생긴다. 주문이 약속하는 값(가게, 수취 계정, 민트, 금액, 만료)은 [solana_pay.md](solana_pay.md)의 공동 서명이 거래에 고정한다.

## 1. 주문 ID (`order_id`) — Q3 답

- 타입 `u64`. 프로그램의 `pay(order_id)`와 `OrderRecord` 시드(`order_id.to_le_bytes()`)에 그대로 쓴다.
- **채번**: `order_id = max(last_issued + 1, Date.now() × 1000)` (단조 증가, 밀리초 시각 × 1000에서 시작). `last_issued`는 `settings.last_order_id`에 저장해 서버를 다시 켜도 이어진다. 예: `1796633400123000`. 값은 `1.8×10¹⁵ < 2⁵³`이라 JS `number`로도 정확하지만 API에서는 **문자열**로 주고받는다.
- 이유: 재촬영 리셋 뒤 서버가 DB를 다시 시드해 `last_order_id`가 `0`으로 돌아가거나([sqlite_schema §3.2](sqlite_schema.md)) DB 파일을 지워도, 밀리초 시각에서 시작하므로 같은 가게에서 ID가 겹치지 않는다. 같은 `(merchant, order_id)`는 온체인에서 한 번만 결제되므로 겹치면 새 주문이 영영 결제되지 않는다.
- 화면에 보이는 짧은 주문번호는 마지막 6자리(`order_id % 1_000_000`)를 쓸 수 있다. 식별은 항상 전체 값으로 한다.

## 2. `POST /api/orders` — 주문 생성 (가게 화면)

요청
```json
{ "merchant_id": "merchant-a", "amount": 30000, "ttl_seconds": 300 }
```

| 필드 | 규칙 |
|---|---|
| `merchant_id` | 등록된 가게. 아니면 `MERCHANT_NOT_FOUND` |
| `amount` | 정수, `1000 ≤ amount ≤ 10_000_000` (최소 1,000은 광고비가 0이 되는 극소액을 막는 데모 제한). 아니면 `INVALID_REQUEST` |
| `ttl_seconds` | `ORDER_TTL_DEFAULT`(기본 `300`) 또는 `ORDER_TTL_TEST`(기본 `3`, 만료 테스트) 둘 중 하나 — `/api/config`의 `order_ttl` 값. 생략 시 `ORDER_TTL_DEFAULT`. 그 밖은 `INVALID_REQUEST` |

처리
1. 가게의 금고(`MerchantVault`)가 온체인에 있는지 읽는다. 없으면 `VAULT_NOT_FOUND`(예치 먼저).
2. `order_id` 채번(§1, `settings.last_order_id`와 함께 한 DB 트랜잭션), `expires_at = now + ttl_seconds`, 수취 토큰 계정은 가게 시드값을 쓴다.
3. `orders`에 `status = 'pending'`으로 저장한다. 가게 지갑·수취 계정·민트를 **그 시점 값으로 함께 저장**한다 ([sqlite_schema §2.5](sqlite_schema.md)).

응답 `201`
```json
{
  "order": {
    "order_id": "1796633400123000",
    "merchant_id": "merchant-a",
    "merchant_name": "광안리 파도 카페",
    "merchant_wallet": "BFJtt6ZB...",
    "receive_token_account": "<가게 ATA>",
    "payment_mint": "<민트>",
    "amount": 30000,
    "ttl_seconds": 300,
    "created_at": 1796633400,
    "expires_at": 1796633700,
    "status": "pending",
    "solana_pay_url": "solana:https://<host>/api/pay/1796633400123000",
    "web_pay_url": "https://<host>/tourist/pay/1796633400123000",
    "phantom_browse_url": "https://phantom.com/ul/browse/https%3A%2F%2F<host>%2Ftourist%2Fpay%2F1796633400123000?ref=https%3A%2F%2F<host>"
  }
}
```

- 가게 화면은 QR을 탭으로 나눠 그린다: **Solana Pay** 탭은 `solana_pay_url`, **웹 결제** 탭은 `phantom_browse_url`(먼저)과 `web_pay_url`(그 아래). 세 주소의 뜻은 [solana_pay §1](solana_pay.md). 남은 시간 타이머는 `expires_at`으로 그린다.
- 주문 생성은 인증하지 않는다 (데모). 누가 만들어도 결제는 DB 주문과 일치하는 거래에만 공동 서명하므로 자금 위험은 없다.

## 3. `GET /api/orders/{order_id}` — 주문 조회 (QR 화면 폴링, 관광객 승인 화면, 영수증)

응답 `200`
```json
{
  "order": { "...": "생성 응답과 같은 필드", "status": "pending" },
  "reward_preview": {
    "course_id": "gwangan-ocean-view",
    "course_title": "광안리 로컬 오션뷰 코스",
    "on_course": true,
    "status": "reward",
    "ad_fee": 3000, "creator_share": 1200, "point_share": 600, "platform_share": 1200,
    "vault_balance": 100000,
    "reward_available": true
  },
  "receipt": null,
  "last_attempt": null
}
```

- `last_attempt`는 이 주문의 마지막 `POST /api/pay/{id}` 결과다 (§3.3, [ADR-016](../decisions/ADR-016_결제시도기록_last_attempt_결제막힘팝업.md)). 시도가 없으면 `null`.
- `reward_preview`는 `?wallet=<관광객 지갑>`을 주면 그 지갑의 선택 코스로 계산한다. 지갑을 안 주면 `null`. **승인 화면의 "예상 보상"의 재료**이지 보증이 아니다 (실제 값은 온체인이 정한다). 계산은 `src/shared/settlement.ts`(프로그램 `math.rs`와 같은 식)를 쓴다.

| `status` | 조건 | 승인 화면 문구 (features §4.2) |
|---|---|---|
| `reward` | `on_course` 이고 금고 잔액 `≥ ad_fee` | `예상 적립 포인트 600` (`point_share`, 결제액의 2%) |
| `budget_short` | `on_course` 인데 금고 잔액 `< ad_fee` (`reward_available = false`) | `광고 예산 부족 — 보상 없음` + "보상 없이 결제" 버튼 |
| `off_course` | 코스를 고르지 않았거나, 가게가 그 코스에 없거나, 결제 지갑이 그 코스의 제작자 | `코스 밖 결제: 보상 없음` (몫은 모두 `0`, `course_id`·`course_title`은 고른 코스가 없으면 `null`) |

- `receipt`는 `status == 'paid'`일 때만 채워진다. 형식은 §3.2 (`SplitReceiptCard`가 그대로 받는다).

### 3.1 온체인 동기화 규칙 (조회할 때마다)

1. DB `status == 'paid'`면 위 `receipt`를 DB 캐시와 함께 돌려준다 (`tx_signature` 포함).
2. `pending`이면 `OrderRecord` PDA(`["order", merchant, order_id_le]`)를 `getAccountInfo`로 읽는다.
   - **존재**하면 결제 완료다. 먼저 `OrderRecord`의 `merchant`·`order_id`·`amount`·`expires_at`이 DB 주문과 같은지 본다. 다르면 `paid`로 저장하지 않고 `500 INTERNAL` "온체인 주문 기록이 이 주문과 다릅니다: …"로 알린다 (같은 출연진 지갑을 쓰는 다른 DB가 같은 주문 번호를 결제한 경우를 진단하려는 것). 같으면 계정 데이터로 `receipt`를 채우고 DB를 `paid`로 갱신한다. 이 방식이라 **Phantom이 직접 제출한 거래도** 서버가 서명을 몰라도 확인된다.
   - 거래 서명 찾기: `getSignaturesForAddress(order_record_pda, {limit: 20})` 결과에는 **실패한 거래도 섞여 있다** (예: 결제 뒤 같은 주문으로 재결제를 시도해 `already in use`로 실패한 거래가 preflight 없이 올라간 경우). `err == null`인 것만 남겨 가장 오래된 것부터 `getTransaction`으로 열어 `ad_vault` 프로그램의 `pay` 명령이 들어 있고 **그 명령의 `order_record` 계정(16번째)이 이 주문의 PDA인지** 확인하고, 처음 맞는 것을 `tx_signature`로 쓴다. 서명 조회 자체가 실패하면(RPC 오류) 영수증은 먼저 돌려주고 다음 조회에서 다시 찾는다.
   - `vault_balance_after`(그 결제 직후 금고 잔액)는 같은 거래의 `meta.postTokenBalances`에서 `vault_token` 계정의 `uiTokenAmount.amount`를 읽는다. 지금의 금고 잔액을 쓰지 않는다 (나중에 다시 조회하면 값이 달라진다).
   - 서명을 아직 못 찾았으면(RPC 지연) `paid`와 영수증 값은 먼저 저장하고 `tx_signature`·`explorer_url`·`vault_balance_after`는 `null`로 준다. `tx_signature`가 비어 있는 `paid` 주문은 **조회할 때마다 다시 찾는다**. 화면은 Explorer 링크가 `null`인 동안 "거래 확인 중"으로 둔다.
   - **없으면** `pending`. `now > expires_at`이면 응답의 `status`를 `"expired"`로 계산해서 준다(저장은 `pending` 유지: 시각으로 계산).
3. 성공 표시는 항상 1·2의 온체인 확인 뒤에 한다. 지갑이 "제출됨"이라고 한 것만으로 성공 화면을 띄우지 않는다.

폴링: 가게 QR 화면과 관광객 승인 화면은 `GET`을 **1.5초 간격**으로 부른다 (RPC `confirmed` 기준).

### 3.2 스플릿 정산 영수증 — `receipt` = `SplitReceiptCard`의 데이터

`src/web/src/components/SplitReceiptCard.tsx`는 아래 `receipt` 객체 하나만 받아 그린다 (가게 화면·관광객 화면 공용, `viewer`로 강조만 바꾼다). **한 거래 안에서 가게는 전액을 받고 광고비는 금고에서 따로 나갔다**는 것을 한 장으로 보여 주는 카드다 ([리서치](../../research/20261207_SolanaVenture_수상작_프로세스분석.md)의 Zoneless 스플릿 영수증 패턴, features §1 Must).

```json
"receipt": {
  "order_id": "1796633400123000",
  "merchant": { "id": "merchant-a", "name": "광안리 파도 카페", "wallet": "BFJtt6ZB..." },
  "tourist": "8vCxGR9u...",
  "paid_at": 1796633460,

  "amount": 30000,
  "merchant_received": 30000,
  "ad_fee": 3000,
  "ad_fee_bps": 1000,
  "splits": [
    { "role": "creator",  "label": "코스 제작자 예정 수익", "amount": 1200, "bps": 4000, "account": "<creator_token>" },
    { "role": "points",   "label": "관광객 포인트",         "amount": 600,  "bps": 2000, "account": "<point_reserve_token>" },
    { "role": "platform", "label": "플랫폼",               "amount": 1200, "bps": 4000, "account": "<platform_token>", "includes_remainder": true }
  ],
  "creator_share": 1200, "point_share": 600, "platform_share": 1200,

  "reward_status": "rewarded",
  "on_course": true, "rewarded": true,
  "course": { "id": "gwangan-ocean-view", "title": "광안리 로컬 오션뷰 코스" },
  "creator": "72hzoRc8...",

  "visit_seq": 1, "visit_label": "신규",
  "vault_balance_after": 97000,

  "tx_signature": "5Zr...",
  "explorer_url": "https://explorer.solana.com/tx/5Zr...?cluster=devnet",
  "order_record": "<OrderRecord PDA>"
}
```

| 필드 | 타입 | 원본 | 설명 |
|---|---|---|---|
| `order_id` | string | DB / `OrderRecord.order_id` | |
| `merchant` | object | DB `merchants` | 이름은 화면용 |
| `tourist` | string | `OrderRecord.tourist` | 결제한 지갑 |
| `paid_at` | number | `OrderRecord.paid_at` | Unix 초 |
| `amount` | number | `OrderRecord.amount` | 결제액 |
| `merchant_received` | number | `= amount` | **항상 결제액 전액.** 카드 첫 줄 `가게 수령 +30,000원 [전액]` |
| `ad_fee` | number | `OrderRecord.ad_fee` | 금고에서 차감된 광고비 (`0` 가능). 카드 둘째 줄 `금고 차감 −3,000원` |
| `ad_fee_bps` | number | `Config.ad_fee_bps` | `1000` (10%) 표기용 |
| `splits[]` | array(3) | `OrderRecord.*_share`, `Config`·`pda.ts` 주소 | 항상 `creator` → `points` → `platform` 순서 3개. `amount` 합 `== ad_fee`. `bps`는 광고비 대비 비율. 플랫폼은 `includes_remainder = true`(내림 잔여분 포함)라 `bps`와 실제 몫이 1~2원 다를 수 있다 (예: `1,234 → 493 / 246 / 495`) |
| `creator_share`·`point_share`·`platform_share` | number | `OrderRecord` | `splits`와 같은 값의 평평한 사본 (목록 화면용) |
| `reward_status` | enum | 계산 | `rewarded`: `rewarded && ad_fee > 0` · `no_reward_budget`: `on_course && !rewarded`(예산 부족 뒤 무보상 재승인) · `off_course`: `!on_course` |
| `on_course`, `rewarded` | boolean | `OrderRecord` | |
| `course` | object \| null | `OrderRecord.on_course == false`면 `null`. `true`면 `order_attestations`에서 이 `order_id`이고 `tourist_wallet == OrderRecord.tourist`·`on_course = 1`·`creator_wallet == OrderRecord.creator`인 줄 중 가장 최근 줄의 `course_id` → `courses`. 그런 줄이 없으면(DB를 다시 만든 경우) 제작자 지갑이 `OrderRecord.creator`이고 `course_stops`에 이 가게가 있는 코스 | 결제 뒤에 쌓인 다른 서명 기록(재결제 시도, 다른 지갑)은 보지 않는다. 시각으로 고르지 않는다 (`paid_at`은 체인 시각, `signed_at`은 서버 시각) |
| `creator` | string | `OrderRecord.creator` | 코스 밖이면 기본 제작자가 들어 있지만 몫은 `0` |
| `visit_seq` | number | `OrderRecord.visit_seq` | 이 결제 직후의 `paid_count` |
| `visit_label` | string | 계산 | `visit_seq == 1 ? "신규" : "재방문"` |
| `vault_balance_after` | number \| null | 결제 거래의 `postTokenBalances` | 그 결제 직후 금고 잔액 (§3.1) |
| `tx_signature`, `explorer_url` | string \| null | §3.1 | devnet: `https://explorer.solana.com/tx/<sig>?cluster=devnet`. Surfpool: `?cluster=custom&customUrl=<URL 인코딩한 RPC 주소>` |
| `order_record` | string | `pda.ts` | 영수증의 온체인 계정 주소 (Explorer 계정 링크용) |

카드가 그리는 줄 (위에서 아래로)

| 줄 | 내용 | `reward_status`별 차이 |
|--:|---|---|
| 1 | `가게 수령 +30,000원` 배지 `전액` | 항상 같다 |
| 2 | `금고 차감 −3,000원 (결제액의 10%)` | `no_reward_budget`: `광고 예산 부족 — 보상 없음 (광고비 0원)` · `off_course`: `코스 밖 결제: 보상 없음 (광고비 0원)` |
| 3 | `→ 제작자 예정 수익 +1,200` · `관광객 포인트 +600` · `플랫폼 +1,200` | 광고비 `0`이면 이 줄을 숨긴다 |
| 4 | 방문 배지 `신규` 또는 `재방문 (2회차)` | 항상 표시 (`VisitRecord` 통계는 보상과 무관) |
| 5 | `남은 금고 97,000원` | `viewer = "merchant"`일 때만 |
| 6 | `거래 검증 (Solana Explorer) ↗` | `explorer_url`이 `null`이면 "거래 확인 중" |

- `viewer = "tourist"`는 3줄에서 `관광객 포인트 +600`을 강조하고 "내 적립 포인트"로 부른다.
- **화면 용어 규칙** (Web2처럼 보이게, 리서치의 DashX·Peaks 패턴): 금액은 `원`으로 쓰고 천 단위 쉼표를 넣는다. `lamports`, `PDA`, `CPI`, `bps`, `decimals` 같은 말은 화면에 쓰지 않는다. 블록체인이라는 사실은 6줄의 Explorer 링크와 주소 축약 표기(`8vCx…3Jj7`)로만 드러낸다.
- 검산용 고정 예: 시연 2 `30,000 / 3,000 / 1,200·600·1,200 / 신규 / 97,000`, 시연 4 `5,000 / 500 / 200·100·200 / 재방문 (2회차) / 96,500`.

### 3.3 마지막 결제 시도 — `last_attempt` ([ADR-016](../decisions/ADR-016_결제시도기록_last_attempt_결제막힘팝업.md))

Phantom은 서버 거절 이유를 보여 주지 않는다. 그래서 QR을 띄운 가게 화면이 이 값을 폴링해 이유를 팝업으로 알린다.

```json
"last_attempt": {
  "seq": 2,
  "kind": "rejected",
  "code": "INSUFFICIENT_TOKEN",
  "message": "결제 토큰이 부족합니다",
  "details": { "balance": 13000, "amount": 30000 },
  "at": 1796633412,
  "account": "8vCx…3Jj7"
}
```

| 필드 | 뜻 |
|---|---|
| `seq` | 이 주문의 시도 번호. 1부터, `POST /api/pay/{id}`가 끝날 때마다 +1. 화면은 `seq`가 커졌을 때만 새 시도로 본다 (같은 시도로 팝업을 두 번 띄우지 않는다) |
| `kind` | `rejected`(서버가 거절, [solana_pay §7](solana_pay.md)의 오류 응답) · `issued`(거래를 발급해 지갑에 보냄 — 손님 휴대폰에 승인 화면이 떴다) |
| `code` | `rejected`: 오류 코드 ([README §2](README.md)) · `issued`: `null` |
| `message` | `rejected`: 서버 오류 문구 · `issued`: 지갑에 보낸 `message` (`광안리 파도 카페 30,000원 · 예상 적립 포인트 600`) |
| `details` | `rejected`: 오류의 `details` 중 숫자·참거짓과 `field`(값이 `account`·`order_id`일 때만)만 (공개키는 줄이고, RPC 원문·URL·그 밖의 문자열은 버린다) · `issued`: `{on_course, expect_reward}` |
| `at` | 서버 기록 시각 (unix 초) |
| `account` | 요청의 지갑 주소를 줄인 값 (`앞 4자…뒤 4자`). 형식이 틀렸으면 `null` |

- 주문당 1줄을 덮어쓴다 (마지막 시도만). 주문 번호가 없거나 형식이 틀린 요청은 기록하지 않는다.
- 결제 완료 판단에는 쓰지 않는다 (완료는 §3.1의 온체인 확인만). `issued`는 "지갑에 보냈다"일 뿐, 손님이 승인했는지는 모른다.

## 4. `GET /api/orders` — 가게 최근 주문 (성과 리포트 하단 목록)

쿼리: `merchant_id`(필수), `limit`(기본 20, 최대 50). 응답 `{"orders":[{...order, "receipt": {...}|null}]}` 최신순(`created_at DESC, rowid DESC`). `paid`인 주문의 receipt는 DB 캐시를 쓰고, `pending`은 §3.1 규칙으로 동기화하지 않는다(목록은 가볍게). 개별 조회가 최종 기준이다.

## 5. 주문 상태 (표시용)

| 상태 | 뜻 | 저장 |
|---|---|---|
| `pending` | 생성됨, 아직 결제 확인 안 됨, 만료 전 | DB |
| `paid` | 온체인 `OrderRecord` 확인됨 | DB (온체인 확인 뒤에만 바꾼다) |
| `expired` | `pending`이면서 `now > expires_at` | 계산 (저장 안 함) |

전이는 [diagrams.md](../architecture/diagrams.md) §6. 온체인 실패(예산 부족 등)는 주문 상태를 바꾸지 않는다: 같은 주문을 `reward=0`로 다시 승인할 수 있어야 하기 때문이다.
