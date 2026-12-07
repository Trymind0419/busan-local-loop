# 조회 · 코스 선택 · 데모 API

> 화면이 쓰는 나머지 API. 잔액·카운터는 모두 온체인에서 읽는다. 필드의 뜻은 [onchain_program §2](../architecture/onchain_program.md). 화면 목록은 [features §4](../FSD/features.md)를 그대로 쓴다.

## 1. 코스 선택 (관광객)

### `PUT /api/tourist/course`
관광객 지갑에 선택한 코스를 연결한다. [solana_pay §3.1](solana_pay.md) 5단계가 이 연결을 읽어 `on_course`를 정한다.

요청
```json
{ "wallet": "<관광객 지갑>", "course_id": "gwangan-ocean-view" }
```
선택 해제(코스 밖 결제 테스트)는 `"course_id": null`.

응답 `200` `{ "wallet": "...", "course_id": "gwangan-ocean-view", "expires_at": 1796637000 }`
- 유효기간 1시간, 다시 고르면 갱신. 없는 코스면 `COURSE_NOT_FOUND`.
- 지갑 서명을 요구하지 않는다 (데모, [solana_pay §5.2](solana_pay.md)).

### `GET /api/tourist/course?wallet=<지갑>`
응답 `{ "course_id": "gwangan-ocean-view" | null, "expires_at": 1796637000 | null }`

## 2. `GET /api/courses` — 코스 목록·추천 (시연 1, 6)

쿼리 `recommended_only=1`(선택): 추천 가게만 남긴다.

```json
{
  "min_recommend_balance": 3000,
  "courses": [{
    "id": "gwangan-ocean-view",
    "title": "광안리 로컬 오션뷰 코스",
    "creator": { "id": "creator-1", "wallet": "72hzoRc8..." },
    "stops": [
      { "seq": 1, "merchant_id": "merchant-a", "name": "광안리 파도 카페", "category": "식음료",
        "vault_balance": 100000, "recommended": true },
      { "seq": 2, "merchant_id": "merchant-b", "name": "광안리 등대 소품샵", "category": "여가·기념품",
        "vault_balance": 50000, "recommended": true }
    ]
  }]
}
```

- `vault_balance`: 각 가게 `vault_token` 잔액 (`getMultipleAccounts` 한 번). 금고가 없으면 `0`.
- `recommended = vault_balance ≥ MIN_RECOMMEND_BALANCE(3,000)`. 시연 6: A 인출 뒤 `0` → A만 빠지고 B 유지 → A가 `3,000` 이상 재충전 → A 복귀.
- 추천 여부와 결제 가능 여부는 별개다. 숨겨진 가게도 이미 만든 주문은 결제된다 (보상은 금고 잔액이 정한다).

## 3. `GET /api/merchants/{merchant_id}/dashboard` — 가게 대시보드 (시연 1, 2, 4, 5)

```json
{
  "merchant": { "id": "merchant-a", "name": "광안리 파도 카페", "wallet": "BFJtt6ZB..." },
  "vault": {
    "vault_pda": "...", "vault_token_account": "...",
    "balance": 96500, "recommended": true, "min_recommend_balance": 3000
  },
  "stats": {
    "total_deposited": 100000, "total_withdrawn": 0, "total_ad_fee": 3500,
    "reward_sales": 35000, "payments": 2, "reward_payments": 2,
    "new_visitors": 1, "repeat_payments": 1
  },
  "summary": "광고비 3,500원으로 매출 35,000원이 생겼습니다 — 신규 1건 · 재방문 1건",
  "recent_orders": []
}
```

- `vault`·`stats`는 `MerchantVault` 계정과 `vault_token` 잔액에서 온다. 금고가 없으면 둘 다 `null`.
- `summary`의 재료: `total_ad_fee`, `reward_sales`, `new_visitors`, `repeat_payments`. 결제가 없으면 `null`.
- `recent_orders`: [orders §4](orders.md)와 같은 형식, 최대 5건.
- **예치·인출은 서버 API가 아니다.** 가게 지갑이 IDL 클라이언트로 `deposit`/`withdraw`를 직접 서명·제출한다. 화면은 제출 뒤 이 조회로 잔액을 다시 읽는다. 인출 버튼은 `amount = vault.balance`(남은 전액)로 부른다.

## 4. `GET /api/creators/{creator_id}/earnings` — 제작자 예정 수익 (시연 4 뒤 `1,400`)

```json
{
  "creator": { "id": "creator-1", "wallet": "72hzoRc8..." },
  "escrow": { "pda": "...", "token_account": "...", "pending_amount": 1400, "reward_payments": 2 },
  "course": { "id": "gwangan-ocean-view", "title": "광안리 로컬 오션뷰 코스" },
  "recent": [
    { "order_id": "1796633400123000", "merchant_name": "광안리 파도 카페", "creator_share": 1200,
      "tx_signature": "...", "explorer_url": "...", "paid_at": 1796633460 }
  ]
}
```
`escrow`는 `CreatorEscrow` 계정. 실제 지급은 후속이므로 "예정 수익"으로 표기한다. `recent`는 DB의 `paid` 주문 중 `creator_share > 0`인 것.

## 5. `GET /api/tourist/{wallet}/summary` — 내 지갑 요약

```json
{
  "wallet": "8vCxGR9u...",
  "token_balance": 5000,
  "sol_balance": 0.04,
  "points": { "balance": 700, "earn_count": 2 },
  "visits": [ { "merchant_id": "merchant-a", "paid_count": 2 } ]
}
```
`token_balance`는 결제 토큰 ATA, `points`는 `TouristPoints`, `visits`는 등록된 가게마다 `VisitRecord(가게, 이 지갑)`을 읽은 값. 계정이 없으면 `0` 또는 생략.

## 6. 데모 전용 API (`DEMO_MODE=true`일 때만 켜진다)

### `POST /api/demo/platform-withdraw` — 시연 5 "플랫폼 키로 인출 시도" 버튼
요청 `{ "merchant_id": "merchant-a", "amount": 96500 }`

서버가 플랫폼 키(`platform.json`)를 `merchant` 자리 서명자로 넣고 A의 금고·플랫폼 ATA로 `withdraw`를 만들어 **보내 본다**. 프로그램이 `6006 Unauthorized`로 거절하는 것이 정상이다.

응답 `200`
```json
{ "rejected": true, "program_error": { "code": 6006, "name": "Unauthorized" }, "vault_balance_before": 96500, "vault_balance_after": 96500 }
```
만약 거절되지 않으면 `{ "rejected": false, ... }`를 돌려주고 화면이 빨간 경고를 띄운다 (일어나면 안 되는 일이다). 거절 확인용이므로 preflight를 켠 채 보내고, 시뮬레이션 오류도 거절로 센다.

### `POST /api/demo/tamper-attempt` — 시연 3 "변조 주문 거절" (선택, 시간이 남으면)
요청 `{ "order_id": "...", "tamper": "amount" | "merchant" }`

서버가 그 주문의 정상 거래를 만들어 공동 서명한 뒤 금액(또는 수취 계정을 가게 B의 ATA로)을 바꾸고, 데모 관광객 키로 서명해 보낸다 → **서명 검증 실패**로 거절된다. 응답 `{ "rejected": true, "reason": "Transaction signature verification failure" }`. 이 API가 없어도 3a 테스트가 같은 것을 검증한다.

### 데모 지갑 서명 보조 (선택)
휴대폰 지갑 없이 촬영해야 할 때 `.keys/*.json`으로 서버가 대신 서명하는 모드를 3b가 화면 안의 서버 액션으로 만들 수 있다. 별도 API 계약은 두지 않는다. 관광객 결제는 이 모드에서도 같은 `POST /api/pay`로 만든 거래에 서명한다. `DEMO_MODE=false`면 코드 경로가 닫힌다.

## 7. 화면 ↔ API 대응

| 화면 | 쓰는 API |
|---|---|
| `/merchant` | `GET /api/merchants/{id}/dashboard`, `POST /api/orders`, `GET /api/orders/{id}`(폴링), `GET /api/orders?merchant_id=`, 지갑 직접 서명 `deposit`/`withdraw`, `POST /api/demo/platform-withdraw` |
| `/tourist` | `GET /api/courses`, `PUT·GET /api/tourist/course`, `GET /api/tourist/{wallet}/summary` |
| `/tourist/pay/[orderId]` | `GET /api/orders/{id}?wallet=`, `PUT /api/tourist/course`, `POST /api/pay/{id}`(`?reward=0`), 지갑 `signTransaction` + `sendRawTransaction`, `GET /api/orders/{id}`(확인 폴링) |
| `/creator` | `GET /api/creators/{id}/earnings` |
