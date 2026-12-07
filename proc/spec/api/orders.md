# 주문 생성·조회 API

> 주문은 **서버 DB에만** 있다. 온체인에는 결제가 끝난 뒤 `OrderRecord`가 생긴다. 주문이 약속하는 값(가게, 수취 계정, 민트, 금액, 만료)은 [solana_pay.md](solana_pay.md)의 공동 서명이 거래에 고정한다.

## 1. 주문 ID (`order_id`) — Q3 답

- 타입 `u64`. 프로그램의 `pay(order_id)`와 `OrderRecord` 시드(`order_id.to_le_bytes()`)에 그대로 쓴다.
- **채번**: `order_id = max(last_issued + 1, Date.now() × 1000)` (서버 프로세스 안에서 단조 증가, 밀리초 시각 × 1000에서 시작). 예: `1796633400123000`. 값은 `1.8×10¹⁵ < 2⁵³`이라 JS `number`로도 정확하지만 API에서는 **문자열**로 주고받는다.
- 이유: SQLite를 지우거나(`3_reset_demo.ts`) 서버를 다시 켜도 같은 가게에서 ID가 겹치지 않는다. 같은 `(merchant, order_id)`는 온체인에서 한 번만 결제되므로 겹치면 새 주문이 영영 결제되지 않는다.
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
| `ttl_seconds` | `300`(기본) 또는 `3`(만료 테스트) 둘 중 하나. 생략 시 `300` |

처리
1. 가게의 금고(`MerchantVault`)가 온체인에 있는지 읽는다. 없으면 `VAULT_NOT_FOUND`(예치 먼저).
2. `order_id` 채번, `expires_at = now + ttl_seconds`, 수취 토큰 계정은 가게 시드값을 쓴다.
3. `orders`에 `status = 'pending'`으로 저장한다.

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
    "web_pay_url": "https://<host>/tourist/pay/1796633400123000"
  }
}
```

- 가게 화면은 `solana_pay_url`과 `web_pay_url`을 **각각 QR로** 그린다 (탭 전환). 남은 시간 타이머는 `expires_at`으로 그린다.
- 주문 생성은 인증하지 않는다 (데모). 누가 만들어도 결제는 DB 주문과 일치하는 거래에만 공동 서명하므로 자금 위험은 없다.

## 3. `GET /api/orders/{order_id}` — 주문 조회 (QR 화면 폴링, 관광객 승인 화면, 영수증)

응답 `200`
```json
{
  "order": { "...": "생성 응답과 같은 필드", "status": "pending" },
  "reward_preview": {
    "course_id": "gwangan-ocean-view",
    "on_course": true,
    "ad_fee": 3000, "creator_share": 1200, "point_share": 600, "platform_share": 1200,
    "vault_balance": 100000,
    "reward_available": true
  },
  "receipt": null
}
```

- `reward_preview`는 `?wallet=<관광객 지갑>`을 주면 그 지갑의 선택 코스로 계산한다. 지갑을 안 주면 생략한다. **승인 화면의 "예상 보상"의 재료**이지 보증이 아니다 (실제 값은 온체인이 정한다). 예상 포인트 문구는 `point_share`(결제액의 2%).
- `receipt`는 `status == 'paid'`일 때만 채워진다.
```json
"receipt": {
  "tx_signature": "5Zr...",
  "explorer_url": "https://explorer.solana.com/tx/5Zr...?cluster=devnet",
  "paid_at": 1796633460,
  "tourist": "8vCxGR9u...",
  "amount": 30000,
  "ad_fee": 3000,
  "creator_share": 1200, "point_share": 600, "platform_share": 1200,
  "visit_seq": 1, "visit_label": "신규",
  "on_course": true, "rewarded": true,
  "vault_balance_after": 97000
}
```
  값은 모두 온체인 `OrderRecord`와 `MerchantVault`/`vault_token`에서 읽는다. `visit_label`은 `visit_seq == 1 ? "신규" : "재방문"`.

### 3.1 온체인 동기화 규칙 (조회할 때마다)

1. DB `status == 'paid'`면 위 `receipt`를 DB 캐시와 함께 돌려준다 (`tx_signature` 포함).
2. `pending`이면 `OrderRecord` PDA(`["order", merchant, order_id_le]`)를 `getAccountInfo`로 읽는다.
   - **존재**하면 결제 완료다. 계정 데이터로 `receipt`를 채우고 DB를 `paid`로 갱신한다. 이 방식이라 **Phantom이 직접 제출한 거래도** 서버가 서명을 몰라도 확인된다.
   - 거래 서명 찾기: `getSignaturesForAddress(order_record_pda, {limit: 20})` 결과에는 **실패한 거래도 섞여 있다** (예: 결제 뒤 같은 주문으로 재결제를 시도해 `already in use`로 실패한 거래가 preflight 없이 올라간 경우). `err == null`인 것만 남겨 가장 오래된 것부터 `getTransaction`으로 열어 `ad_vault` 프로그램의 `pay` 명령이 들어 있는지 확인하고, 처음 맞는 것을 `tx_signature`로 쓴다.
   - **없으면** `pending`. `now > expires_at`이면 응답의 `status`를 `"expired"`로 계산해서 준다(저장은 `pending` 유지: 시각으로 계산).
3. 성공 표시는 항상 1·2의 온체인 확인 뒤에 한다. 지갑이 "제출됨"이라고 한 것만으로 성공 화면을 띄우지 않는다.

폴링: 가게 QR 화면과 관광객 승인 화면은 `GET`을 **1.5초 간격**으로 부른다 (RPC `confirmed` 기준).

## 4. `GET /api/orders` — 가게 최근 주문 (성과 리포트 하단 목록)

쿼리: `merchant_id`(필수), `limit`(기본 20, 최대 50). 응답 `{"orders":[{...order, "receipt": {...}|null}]}` 최신순. `paid`인 주문의 receipt는 DB 캐시를 쓰고, `pending`은 §3.1 규칙으로 동기화하지 않는다(목록은 가볍게). 개별 조회가 최종 기준이다.

## 5. 주문 상태 (표시용)

| 상태 | 뜻 | 저장 |
|---|---|---|
| `pending` | 생성됨, 아직 결제 확인 안 됨, 만료 전 | DB |
| `paid` | 온체인 `OrderRecord` 확인됨 | DB (온체인 확인 뒤에만 바꾼다) |
| `expired` | `pending`이면서 `now > expires_at` | 계산 (저장 안 함) |

전이는 [diagrams.md](../architecture/diagrams.md) §4. 온체인 실패(예산 부족 등)는 주문 상태를 바꾸지 않는다: 같은 주문을 `reward=0`로 다시 승인할 수 있어야 하기 때문이다.
