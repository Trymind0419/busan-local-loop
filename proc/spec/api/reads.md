# 조회 · 코스 선택 · 데모 API

> 화면이 쓰는 나머지 API. 잔액·카운터는 모두 온체인에서 읽는다. 필드의 뜻은 [onchain_program §2](../architecture/onchain_program.md). 화면 목록은 [features §4](../FSD/features.md)를 그대로 쓴다.

## 0. `GET /api/config` — 화면이 쓰는 공개 설정

브라우저 코드(지갑 연결, 가게의 `deposit`/`withdraw` 조립, 웹 결제 화면의 `sendRawTransaction`, Explorer 링크)가 처음에 한 번 읽는다. **공개해도 되는 값만** 담는다.

```json
{
  "cluster": "devnet",
  "rpc_url": "https://abc.trycloudflare.com/api/rpc",
  "program_id": "<ad_vault 주소>",
  "payment_mint": "<민트>",
  "token_program": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
  "min_recommend_balance": 3000,
  "order_ttl": { "default": 300, "test": 3 },
  "demo_mode": true,
  "demo_skip_precheck": false,
  "demo_sign": false,
  "explorer": { "tx": "https://explorer.solana.com/tx/{sig}?cluster=devnet", "address": "https://explorer.solana.com/address/{addr}?cluster=devnet" },
  "public_base_url": "https://abc.trycloudflare.com"
}
```

- `rpc_url`은 **같은 출처의 RPC 중계** `<화면 주소>/api/rpc`다 (아래). devnet RPC 주소(`.env`의 `DEVNET_RPC_URL`, 키 포함)는 서버에만 두고 브라우저로 내보내지 않는다. 화면(`lib/client/chain.ts`)은 `window.location.origin + "/api/rpc"`로 연결한다.
- 키 경로·비밀키·`.env`의 다른 값은 넣지 않는다.
- `demo_skip_precheck`는 서버의 `DEMO_SKIP_PRECHECK` 값이다. 웹 결제 화면이 "결제 시도 (거절 확인용)" 버튼을 보일지 정한다 ([solana_pay §6](solana_pay.md)).
- `demo_sign`은 **요청마다** 정한다: `DEMO_MODE=true`이고 이 요청이 촬영 PC(localhost)에서 왔을 때만 `true` ([ADR-015](../decisions/ADR-015_데모서명보조_접근경계_보상조건재승인.md) #1, §6). `false`면 화면은 데모 지갑 선택, "플랫폼 키로 인출 시도", "변조 거절 확인" 버튼을 보이지 않는다. 터널(`*.trycloudflare.com`)로 연 화면은 늘 `false`다.

### `POST /api/rpc` — 브라우저용 RPC 중계

화면이 체인에 거래를 보내고 결과를 확인할 때만 쓴다. 요청·응답은 Solana JSON-RPC 그대로다 (한 건 또는 묶음).

| 항목 | 규칙 |
|---|---|
| 허용 메서드 | `sendTransaction`(서명된 거래 전송, preflight 켬), `getSignatureStatuses`(확정 확인), `getTransaction`(실패 로그), `simulateTransaction`(거절 확인 버튼 — 서명하지 않은 거래를 보내지 않고 시뮬레이션만, [solana_pay §6](solana_pay.md)). 그 밖은 JSON-RPC `-32601` |
| `simulateTransaction` 범위 | ① 서버의 `DEMO_SKIP_PRECHECK`가 `true`일 때만 (아니면 `-32601`). ② **서버가 120초 안에 발급한 결제 거래만**: 직렬화된 거래의 메시지 바이트 SHA-256이 `order_attestations.message_sha256`에 있어야 한다 (아니면 `-32602`). ③ 요청의 설정 값은 upstream에 보내지 않고 서버가 `{ encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed" }`로 덮어써 보낸다. 요청 설정은 객체이고 키는 `encoding`(`base64`만)·`sigVerify`·`replaceRecentBlockhash`·`commitment`·`minContextSlot`만 받는다 (`accounts`·`innerInstructions` 등은 `-32602`). 코드: `lib/server/rpcGuard.ts`, 테스트 `tests/rpc-guard.test.ts` |
| 인자 | `params`는 1~2개 배열. 거래 문자열 2,000자 이하(시뮬레이션은 base64), 서명 문자열 100자 이하, `getSignatureStatuses`는 서명 1~10개. 틀리면 `-32602`. upstream에는 요청 원문이 아니라 검사한 요청을 다시 직렬화해 보낸다 |
| 크기·묶음 | 본문 16KB 이하(넘으면 413), 묶음 1~5건(아니면 400) |
| 빈도 | 클라이언트(터널은 `cf-connecting-ip`, 로컬은 하나)당 1분 120건. 넘으면 429 + `-32005` |
| 시간 | upstream 15초. 넘거나 연결 실패면 502 + `-32603` "네트워크 오류입니다" |
| 오류 본문 | upstream이 HTTP 오류(4xx·5xx)를 주면 **본문을 돌려주지 않고** `-32603` "RPC 오류 (HTTP 상태)"만 준다. 정상(200) JSON-RPC 응답은 화면이 프로그램 오류 번호를 읽어야 하므로 그대로 넘기되 URL 문자열은 `<rpc>`로 가린다 |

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
`wallet`이 없거나 공개키 형식이 아니면 `400 INVALID_REQUEST` (`details.field = "wallet"`).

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
- **예치·인출 거래는 서버가 조립만 하고 서명하지 않는다** (아래 `POST /api/merchants/{merchant_id}/tx`). 가게 지갑이 그 거래에 서명하고 화면이 제출한다. 화면은 제출 뒤 이 조회로 잔액을 다시 읽는다. 인출은 **금액 입력란 + "인출" 버튼**으로 한다. 입력란의 기본값은 `vault.balance`(남은 전액)이고 "전액" 버튼으로 다시 채운다. 시연 5는 기본값 `96,500` 그대로, 별도 검증 1은 `1,500`을 넣어 부른다 ([onchain_program §9.1](../architecture/onchain_program.md)). `amount`가 `0`이거나 `vault.balance`보다 크면 버튼을 끈다 (프로그램은 `6000`·`6007`).
- **가게 화면의 지갑 연결**: 예치·인출은 Solana Wallet Adapter로 연결한 지갑이 서명한다 (PC는 Phantom 브라우저 확장에 `merchant_a`·`merchant_b` 키를 가져온다 — [onchain_program §8.3](../architecture/onchain_program.md)의 `--print-import <이름>`). **연결한 지갑 주소가 `GET /api/merchants`의 그 가게(`?m=`) `wallet`과 다르면 예치·인출 버튼을 끄고 "{가게 이름} 지갑({wallet 앞 4자}…)으로 바꿔 주세요"를 보여 준다.** 거래를 만들 때 `buildDepositInstruction`·`buildWithdrawInstruction`의 `merchant`에는 DB의 가게 `wallet`을 넣고, 연결 지갑과 다르면 만들지 않는다 (`deposit`의 금고 주소는 서명한 지갑으로 정해지므로, 다른 지갑으로 예치하면 그 지갑의 금고가 새로 생긴다). 지갑 확장을 쓸 수 없으면 §6 "데모 지갑 서명 보조"를 쓴다.

### `POST /api/merchants/{merchant_id}/tx` — 예치·인출 거래 조립 (서명 없음)

가게 화면의 "예치"·"가게 키로 인출" 버튼이 부른다. 서버는 `src/shared/tx.ts`의 `buildDepositInstruction`·`buildWithdrawInstruction`으로 거래를 만들어 **서명 없이** 돌려준다. 서명은 연결한 가게 지갑(또는 §6 데모 서명 보조)이 하고, 온체인 프로그램이 `merchant` 서명자를 검사한다.

요청
```json
{ "action": "deposit" | "withdraw", "amount": 3000, "wallet": "<연결한 지갑 = 그 가게 wallet>" }
```
응답 `200`
```json
{ "transaction": "<base64: legacy Transaction, fee payer = 가게 지갑, 서명 자리 비어 있음>", "blockhash": "…", "last_valid_block_height": 123456 }
```
| 오류 | HTTP | 언제 |
|---|---:|---|
| `INVALID_REQUEST` | 400 | `action`이 둘 중 하나가 아님, `amount`가 1 이상의 안전 정수(≤ 2^53−1)가 아님 |
| `MERCHANT_NOT_FOUND` | 404 | 없는 가게 |
| `WALLET_MISMATCH` | 409 | `wallet`이 그 가게 지갑이 아님 (`details.expected`). `deposit`의 금고 주소는 서명한 지갑으로 정해지므로 다른 지갑으로는 만들지 않는다 |
| `RPC_ERROR` | 502 | blockhash·Config 조회 실패 |

서버는 이 거래의 메시지 SHA-256을 120초 동안 기억한다. §6 데모 서명 보조는 이 목록에 있는 거래에만 가게 키로 서명한다 (ADR-015 #2).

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

접근 경계 ([ADR-015](../decisions/ADR-015_데모서명보조_접근경계_보상조건재승인.md) #1)
- `DEMO_MODE=false`면 `/api/demo/*` 전부 `404 DEMO_DISABLED`.
- 서버 키로 **서명하거나 보내는** API — `POST /api/demo/sign`, `POST /api/demo/platform-withdraw`, `POST /api/demo/tamper-attempt` — 는 촬영 PC(localhost)에서 온 요청만 받는다. 1차 경계는 리스너다: `run.sh`가 서버를 `APP_HOST`(기본 `127.0.0.1`)에만 바인딩하고, 서버는 `APP_HOST`가 루프백일 때만 이 API를 연다 (`APP_HOST=0.0.0.0`이거나 `run.sh` 없이 켜면 늘 403). 그 위에서 `Host`·`X-Forwarded-Host`가 `localhost`/`127.0.0.1`/`::1`이 아니거나, `X-Forwarded-For`에 루프백이 아닌 주소가 있거나, Cloudflare 헤더(`cf-connecting-ip`·`cf-ray`·`cdn-loop`)가 있으면 `403 DEMO_LOCAL_ONLY` "데모 서명·전송은 촬영 PC(localhost) 화면에서만 쓸 수 있습니다". 그래서 휴대폰(터널)은 실제 지갑으로만 결제한다.
- 읽기만 하는 `GET /api/demo/wallets`(공개 주소)·`GET /api/demo/platform-summary`는 루프백 제한이 없다. 화면은 `/api/config`의 `demo_sign`이 `true`일 때만 데모 버튼을 보인다 (§0).

### `GET /api/demo/wallets` — 데모 지갑 목록 (공개 주소만)
응답 `200` `{ "wallets": [ { "key": "tourist_1", "role": "tourist", "id": "tourist-1", "label": "관광객 지갑 1", "wallet": "<주소>" }, … ] }`
배치 파일의 `tourists`·`merchants`만 내놓는다 (`role`은 `tourist`·`merchant`). 플랫폼·제작자 키는 목록에 없다.

### `POST /api/demo/sign` — 데모 지갑 서명 보조 (촬영 PC 전용)
휴대폰 지갑 없이 촬영할 때 `.keys/<key>.json`으로 서버가 **서명만** 해서 돌려준다. 보내는 것은 화면이 한다 (지갑 경로와 같은 흐름).

요청 `{ "key": "tourist_1", "transaction": "<base64 직렬화 거래>" }` → 응답 `200` `{ "transaction": "<base64: 그 키 서명이 채워진 거래>" }`

서버가 서명하기 전에 확인하는 것 (ADR-015 #2. 하나라도 어긋나면 `400 INVALID_REQUEST`, 서명하지 않는다)
| 확인 | 관광객 키 | 가게 키 |
|---|---|---|
| 키 | `/api/demo/wallets`에 있는 키, 키 파일 주소 = 배치 파일 주소 | 같음 |
| fee payer | 그 키 | 그 키 |
| 명령 | `ad_vault` 명령 **1개**, IDL로 풀어 `pay` | `ad_vault` 명령 1개, `deposit` 또는 `withdraw` |
| 계정 0 | `tourist` = 그 키 | `merchant` = 그 키 |
| 서버 발급 | 메시지 SHA-256이 **120초 안의** `order_attestations`(그 관광객)에 있다 = 방금 `POST /api/pay`가 공동 서명한 거래 | 메시지 SHA-256이 120초 안에 `POST /api/merchants/{id}/tx`가 그 가게·그 동작으로 발급한 목록에 있다. 한 번 쓰면 지운다 |

화면은 돌려받은 거래의 메시지 바이트가 보낸 것과 같은지 비교한다 (다르면 `WALLET_CHANGED`, 보내지 않는다).

### `POST /api/demo/platform-withdraw` — 시연 5 "플랫폼 키로 인출 시도" 버튼 (촬영 PC 전용)
요청 `{ "merchant_id": "merchant-a", "amount": 96500 }` (`amount` 생략 시 현재 금고 잔액. 주면 1 이상의 안전 정수, 아니면 400)

서버가 플랫폼 키(`platform.json`)를 `merchant` 자리 서명자로 넣고 A의 금고·플랫폼 ATA로 `withdraw`를 만들어 **보내 본다**. 프로그램이 `6006 Unauthorized`로 거절하는 것이 정상이다.

응답 `200`
```json
{ "rejected": true, "verified": true, "program_error": { "code": 6006, "name": "Unauthorized" }, "log_line": "…", "signature": null,
  "vault_balance_before": 96500, "vault_balance_after": 96500, "attempted_amount": 96500 }
```
- `rejected`: 거래가 실패했다 (preflight 시뮬레이션 오류 포함 — 거절 확인용이므로 preflight를 켠 채 보낸다).
- **`verified`(시연 통과)**: `rejected`이고 오류 번호가 `6006`이고 전후 금고 잔액이 같을 때만 `true`. 화면은 이때만 초록 "거절됨 … (그대로)"와 "인출 시도 뒤에도 그대로"를 보인다.
- `rejected: true, verified: false`(RPC 오류·다른 오류 번호·잔액 변화)는 노란 "확인 실패 — 다시 시도해 주세요"로 보인다. 권한이 증명된 것처럼 보이지 않게 한다.
- `rejected: false`면 빨간 경고를 띄운다 (일어나면 안 되는 일이다).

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

### `POST /api/demo/tamper-attempt` — 시연 3 "변조 주문 거절" (선택, 촬영 PC 전용)
요청 `{ "order_id": "...", "tamper": "amount" | "merchant" }`

서버가 그 주문의 정상 거래를 만들어 **정상 결제와 같은 공동 서명 불변식([solana_pay §5](solana_pay.md))을 통과시킨 뒤** 공동 서명하고, 그다음 금액(또는 수취 계정을 가게 B의 ATA로)을 바꾸고, 데모 관광객 키로 서명해 보낸다 → **서명 검증 실패**로 거절된다. 응답 `{ "rejected": true, "reason": "<RPC가 준 오류 원문>" }` (원문은 노드마다 다르다. 서버는 `SignatureFailure` 또는 `/signature verification/i`로 거절을 판정한다). 이 API가 없어도 3a 테스트가 같은 것을 검증한다. 만들 경우의 규칙: 새로 만든 `pending`·만료 전 주문에만 쓴다 (`paid`면 `ORDER_ALREADY_PAID`, 만료면 `ORDER_EXPIRED`). 서명 키는 배치 파일 `tourists[0]`의 키(`KEYS_DIR/tourist_1.json`)다. 주문 존재·미결제·만료만 확인하고 토큰·SOL·금고 검사는 하지 않는다 (거래가 실행되기 전에 거절되므로 필요 없다). `order_attestations`에는 남기지 않는다 (서버 밖으로 나가는 서명이 아니다).

## 7. 화면 ↔ API 대응

| 화면 | 쓰는 API |
|---|---|
| `/merchant` | `GET /api/merchants`(가게 A/B 전환 목록), `GET /api/merchants/{id}/dashboard`, `POST /api/orders`, `GET /api/orders/{id}`(폴링), `GET /api/orders?merchant_id=`, `POST /api/merchants/{id}/tx` → 지갑 서명 → `POST /api/rpc`(전송·확인), `GET /api/demo/platform-summary`. `demo_sign == true`(촬영 PC)일 때만: `POST /api/demo/platform-withdraw`, `POST /api/demo/tamper-attempt`(시연 3 QR 패널의 "변조 거절 확인" 버튼), 데모 서명 `POST /api/demo/sign` |
| `/tourist` | **지갑 연결 필수** (Solana Wallet Adapter. 지갑이 주입되지 않은 휴대폰 브라우저면 [solana_pay §6](solana_pay.md)의 "여는 곳" 행과 같은 "Phantom에서 열기" 버튼). 연결한 지갑 주소가 `wallet`이다. 연결 전에는 코스 목록만 보이고 선택 토글·내 지갑 요약은 끈다. Solana Pay QR로 결제할 지갑과 **같은 지갑**으로 코스를 골라야 `on_course = true`가 된다. `GET /api/courses`, `PUT·GET /api/tourist/course`, `GET /api/tourist/{wallet}/summary` |
| `/tourist/pay/[orderId]` | `GET /api/orders/{id}?wallet=`, `PUT /api/tourist/course`, `POST /api/pay/{id}`(`?reward=0`), 지갑 `signTransaction`(촬영 PC는 데모 서명도) + `POST /api/rpc`의 `sendTransaction`·`getSignatureStatuses`·`getTransaction`, `GET /api/orders/{id}`(확인 폴링). `demo_skip_precheck == true`일 때 거절 확인 버튼: `POST /api/pay/{id}` + `POST /api/rpc`의 `simulateTransaction`(서명·전송 없음) |
| `/creator` | 화면 주소의 `?c=creator-1`로 제작자를 정한다 (없으면 `GET /api/courses` 첫 코스의 `creator.id`). `GET /api/creators/{id}/earnings` |
| 모든 화면 (처음 한 번) | `GET /api/config`. `demo_sign == true`면 `GET /api/demo/wallets` |
