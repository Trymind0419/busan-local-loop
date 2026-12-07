# 조회 · 코스 선택 · 데모 API

> 화면이 쓰는 나머지 API. 잔액·카운터는 모두 온체인에서 읽는다. 필드의 뜻은 [onchain_program §2](../architecture/onchain_program.md). 화면 목록은 [features §4](../FSD/features.md)를 그대로 쓴다.

## 0. `GET /api/config` — 화면이 쓰는 공개 설정

브라우저 코드(지갑 연결, 가게의 `deposit`/`withdraw` 조립, 웹 결제 화면의 `sendRawTransaction`, Explorer 링크)가 처음에 한 번 읽는다. **공개해도 되는 값만** 담는다.

```json
{
  "cluster": "devnet",
  "rpc_url": "https://api.devnet.solana.com",
  "program_id": "<ad_vault 주소>",
  "payment_mint": "<민트>",
  "token_program": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  "min_recommend_balance": 3000,
  "order_ttl": { "default": 300, "test": 3 },
  "demo_mode": true,
  "demo_skip_precheck": false,
  "explorer": { "tx": "https://explorer.solana.com/tx/{sig}?cluster=devnet", "address": "https://explorer.solana.com/address/{addr}?cluster=devnet" }
}
```

- `rpc_url`은 **브라우저와 휴대폰이 닿을 수 있는** 주소여야 한다. Surfpool(`127.0.0.1`)이면 같은 PC의 브라우저에서만 된다. 휴대폰 시연은 devnet으로 한다.
- 키 경로·비밀키·`.env`의 다른 값은 넣지 않는다.
- `demo_skip_precheck`는 서버의 `DEMO_SKIP_PRECHECK` 값이다. 웹 결제 화면이 "결제 시도 (거절 확인용)" 버튼을 보일지 정한다 ([solana_pay §6](solana_pay.md)).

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

## 3. 가게 화면 조회

### `GET /api/merchants` — 가게 A/B 전환 목록

`/merchant` 화면 위쪽의 가게 전환 탭이 쓴다 (features §2 "가게 A/B 전환"). 로그인이 없으므로 고른 가게는 화면 주소의 `?m=merchant-a`로 들고 다닌다.

```json
{ "merchants": [
  { "id": "merchant-a", "name": "광안리 파도 카페",   "category": "식음료",      "wallet": "BFJtt6ZB...", "vault_balance": 96500, "recommended": true },
  { "id": "merchant-b", "name": "광안리 등대 소품샵", "category": "여가·기념품", "wallet": "EEZVsuJh...", "vault_balance": 50000, "recommended": true }
] }
```

### `GET /api/merchants/{merchant_id}/dashboard` — 가게 대시보드 (시연 1, 2, 4, 5)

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
- `summary`의 재료: `total_ad_fee`, `reward_sales`, `new_visitors`, `repeat_payments`. 보상 결제가 없으면(`reward_payments == 0`) `null`. 문장 틀: `광고비 {total_ad_fee}원으로 매출 {reward_sales}원이 생겼습니다 — 신규 {new_visitors}건 · 재방문 {repeat_payments}건` ([리서치](../../research/20261207_SolanaVenture_수상작_프로세스분석.md)의 Flovia 신규/재방문 대시보드 패턴, features §1 Should).
- **성과 리포트의 신규/재방문 숫자는 온체인 `MerchantVault.new_visitors`·`repeat_payments`** 다 (가게×지갑 `VisitRecord.paid_count`가 `1`이 된 횟수와 `2` 이상으로 끝난 결제 수). DB의 주문 수로 세지 않는다. 화면은 두 숫자를 나란히 놓고 `MerchantVault` 계정의 Explorer 링크를 붙인다.
- `recent_orders`: [orders §4](orders.md)와 같은 형식, 최대 5건.
- **예치·인출은 서버 API가 아니다.** 가게 지갑이 IDL 클라이언트로 `deposit`/`withdraw`를 직접 서명·제출한다. 화면은 제출 뒤 이 조회로 잔액을 다시 읽는다. 인출은 **금액 입력란 + "인출" 버튼**으로 한다. 입력란의 기본값은 `vault.balance`(남은 전액)이고 "전액" 버튼으로 다시 채운다. 시연 5는 기본값 `96,500` 그대로, 별도 검증 1은 `1,500`을 넣어 부른다 ([onchain_program §9.1](../architecture/onchain_program.md)). `amount`가 `0`이거나 `vault.balance`보다 크면 버튼을 끈다 (프로그램은 `6000`·`6007`).
- **가게 화면의 지갑 연결**: 예치·인출은 Solana Wallet Adapter로 연결한 지갑이 서명한다 (PC는 Phantom 브라우저 확장에 `merchant_a`·`merchant_b` 키를 가져온다 — [onchain_program §8.3](../architecture/onchain_program.md)의 `--print-import <이름>`). **연결한 지갑 주소가 `GET /api/merchants`의 그 가게(`?m=`) `wallet`과 다르면 예치·인출 버튼을 끄고 "{가게 이름} 지갑({wallet 앞 4자}…)으로 바꿔 주세요"를 보여 준다.** 거래를 만들 때 `buildDepositInstruction`·`buildWithdrawInstruction`의 `merchant`에는 DB의 가게 `wallet`을 넣고, 연결 지갑과 다르면 만들지 않는다 (`deposit`의 금고 주소는 서명한 지갑으로 정해지므로, 다른 지갑으로 예치하면 그 지갑의 금고가 새로 생긴다). 지갑 확장을 쓸 수 없으면 §6 "데모 지갑 서명 보조"를 쓴다.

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

### `GET /api/demo/platform-summary` — 플랫폼 누적 몫 확인 (검증용)

응답 `200`
```json
{
  "platform_wallet": "BMBXJWpJ...",
  "platform_token_account": "<플랫폼 ATA>",
  "balance": 1400,
  "baseline": 0,
  "cumulative_share": 1400,
  "point_reserve_balance": 700
}
```
`cumulative_share = balance − baseline`. `baseline`은 `settings.platform_baseline`(재촬영 리셋 때의 잔액, [sqlite_schema §2.9](sqlite_schema.md)). 시연 4 뒤 `1,400`, 시연 5의 인출 시도 뒤에도 `1,400`이어야 한다 ([seed_data §5](../FSD/seed_data.md)). 화면에는 시연 5 패널의 작은 줄("플랫폼 누적 몫 1,400원 — 인출 시도 뒤에도 그대로")로만 쓴다.

### `POST /api/demo/tamper-attempt` — 시연 3 "변조 주문 거절" (선택, 시간이 남으면)
요청 `{ "order_id": "...", "tamper": "amount" | "merchant" }`

서버가 그 주문의 정상 거래를 만들어 공동 서명한 뒤 금액(또는 수취 계정을 가게 B의 ATA로)을 바꾸고, 데모 관광객 키로 서명해 보낸다 → **서명 검증 실패**로 거절된다. 응답 `{ "rejected": true, "reason": "<RPC가 준 오류 원문>" }` (원문은 노드마다 다르다. 서버는 `SignatureFailure` 또는 `/signature verification/i`로 거절을 판정한다). 이 API가 없어도 3a 테스트가 같은 것을 검증한다. 만들 경우의 규칙: 새로 만든 `pending`·만료 전 주문에만 쓴다 (`paid`면 `ORDER_ALREADY_PAID`, 만료면 `ORDER_EXPIRED`). 서명 키는 배치 파일 `tourists[0]`의 키(`KEYS_DIR/tourist_1.json`)다. 주문 존재·미결제·만료만 확인하고 토큰·SOL·금고 검사는 하지 않는다 (거래가 실행되기 전에 거절되므로 필요 없다). `order_attestations`에는 남기지 않는다 (서버 밖으로 나가는 서명이 아니다).

### 데모 지갑 서명 보조 (선택)
휴대폰 지갑 없이 촬영해야 할 때 `.keys/*.json`으로 서버가 대신 서명하는 모드를 3b가 화면 안의 서버 액션으로 만들 수 있다. 별도 API 계약은 두지 않는다. 관광객 결제는 이 모드에서도 같은 `POST /api/pay`로 만든 거래에 서명한다. `DEMO_MODE=false`면 코드 경로가 닫힌다.

## 7. 화면 ↔ API 대응

| 화면 | 쓰는 API |
|---|---|
| `/merchant` | `GET /api/merchants`(가게 A/B 전환 목록), `GET /api/merchants/{id}/dashboard`, `POST /api/orders`, `GET /api/orders/{id}`(폴링), `GET /api/orders?merchant_id=`, 지갑 직접 서명 `deposit`/`withdraw`, `POST /api/demo/platform-withdraw`, `GET /api/demo/platform-summary`, (선택) `POST /api/demo/tamper-attempt` — 시연 3 QR 패널의 "변조 거절 확인" 버튼 |
| `/tourist` | **지갑 연결 필수** (Solana Wallet Adapter. 지갑이 주입되지 않은 휴대폰 브라우저면 [solana_pay §6](solana_pay.md)의 "여는 곳" 행과 같은 "Phantom에서 열기" 버튼). 연결한 지갑 주소가 `wallet`이다. 연결 전에는 코스 목록만 보이고 선택 토글·내 지갑 요약은 끈다. Solana Pay QR로 결제할 지갑과 **같은 지갑**으로 코스를 골라야 `on_course = true`가 된다. `GET /api/courses`, `PUT·GET /api/tourist/course`, `GET /api/tourist/{wallet}/summary` |
| `/tourist/pay/[orderId]` | `GET /api/orders/{id}?wallet=`, `PUT /api/tourist/course`, `POST /api/pay/{id}`(`?reward=0`), 지갑 `signTransaction` + `sendRawTransaction`, `GET /api/orders/{id}`(확인 폴링) |
| `/creator` | 화면 주소의 `?c=creator-1`로 제작자를 정한다 (없으면 `GET /api/courses` 첫 코스의 `creator.id`). `GET /api/creators/{id}/earnings` |
| 모든 화면 (처음 한 번) | `GET /api/config` |
