# Solana Pay transaction request 계약 · 서버의 코스 정보 서명

> 엔드포인트 `/api/pay/{order_id}`. Solana Pay [transaction request](https://docs.solanapay.com/spec#specification-transaction-request) 규격을 따른다. 이 문서는 **서버가 만드는 거래의 정확한 모양**과 **서버의 코스 정보 서명 형식**을 정한다. 온체인 계정·인자는 [onchain_program §3.4](../architecture/onchain_program.md)가 기준이다. 결정 근거: [ADR-014](../decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md).

## 1. QR이 담는 것

| QR | 내용 | 열리는 곳 |
|---|---|---|
| Solana Pay QR | `solana:https://<PUBLIC_BASE_URL>/api/pay/<order_id>` (쿼리가 없으므로 URL 인코딩하지 않는다) | Phantom 등 지갑 앱의 스캐너 |
| 웹 결제 QR (폴백) | `https://<PUBLIC_BASE_URL>/tourist/pay/<order_id>` | 휴대폰 카메라 → 브라우저 → 지갑 연결 |

- 두 경로는 **같은 거래 조립 엔드포인트**(`POST /api/pay/{order_id}`)를 쓴다. 웹 화면은 지갑 대신 자기가 POST를 보낸다.
- 웹 QR을 Phantom 인앱 브라우저로 바로 열고 싶으면 `https://phantom.app/ul/browse/<URL 인코딩한 web_pay_url>?ref=<URL 인코딩한 PUBLIC_BASE_URL>`를 QR에 넣는 방법을 3b가 시험한다 (Phantom 유니버설 링크, 실제 동작은 확인 필요).
- 휴대폰이 접속하려면 HTTPS가 필요하다 (로컬 서버면 HTTPS 터널).

## 2. `GET /api/pay/{order_id}` — 메타데이터

지갑이 QR을 읽자마자 부른다 (요청에 계정 없음).

응답 `200`
```json
{ "label": "광안리 파도 카페", "icon": "https://<PUBLIC_BASE_URL>/icon.png" }
```

- `label`은 가게 이름. `icon`은 **절대 주소의 PNG/SVG/WebP** (3b가 `public/icon.png`를 둔다).
- 없는 주문이면 `404` + `{"message":"주문을 찾을 수 없습니다","code":"ORDER_NOT_FOUND"}`. 만료·결제 여부는 GET에서 막지 않는다 (POST에서 안내).

## 3. `POST /api/pay/{order_id}` — 거래 조립

요청
- 헤더 `Content-Type: application/json`
- 쿼리(선택) **`reward=0`**: 보상 없이 결제 (§6 재승인 흐름). 생략하면 "보상 가능하면 보상"이다.
- 본문 `{ "account": "<관광객 지갑 공개키, base58>" }` (Solana Pay 표준)

응답 `200`
```json
{
  "transaction": "<base64: 직렬화된 legacy Transaction. platform_signer 서명은 채워져 있고 관광객 서명 자리는 비어 있다>",
  "message": "광안리 파도 카페 30,000원 · 예상 적립 포인트 600"
}
```

- `message`는 지갑이 승인 화면에 보여줄 수 있는 한 줄이다. 보상 없는 결제는 `"광안리 파도 카페 30,000원 · 보상 없음"`, 코스 밖은 `"광안리 파도 카페 20,000원 · 코스 밖 결제: 보상 없음"`.
- 오류는 §7.

### 3.1 서버 처리 순서

| 단계 | 확인 | 실패 시 | `DEMO_SKIP_PRECHECK=true`일 때 |
|--:|---|---|---|
| 1 | 주문이 DB에 있다 | `ORDER_NOT_FOUND` 404 | 그대로 검사 |
| 2 | 아직 결제되지 않았다 (DB `paid` 아님, `OrderRecord` PDA 없음) | `ORDER_ALREADY_PAID` 409 | **건너뜀** → 프로그램이 `already in use`로 거절 (시연 3) |
| 3 | 만료 전이다 (`now ≤ expires_at`) | `ORDER_EXPIRED` 410 | **건너뜀** → 프로그램이 `6001 OrderExpired`로 거절 (시연 3) |
| 4 | `account`가 올바른 공개키, 결제 토큰 ATA 있음, 토큰 잔액 `≥ amount`, SOL `≥` 추정 필요액(첫 결제 `0.006`, 이후 `0.003` SOL. 이미 있는 PDA만큼 뺀다) | `INVALID_REQUEST` / `NO_TOKEN_ACCOUNT` / `INSUFFICIENT_TOKEN` / `INSUFFICIENT_SOL` | 그대로 검사 |
| 5 | **코스 귀속 판정** → `on_course`, `creator` (아래) | — | 그대로 |
| 6 | **보상 기대 판정** → `expect_reward` (아래). 보상이면 금고 잔액 `≥ floor(amount × 10%)` | `REWARD_UNAVAILABLE` 409 | **잔액 검사만 건너뜀** → 프로그램이 `6002 InsufficientVaultBalance`로 거절 (별도 검증 1) |
| 7 | 거래 조립(§4) → `getLatestBlockhash('confirmed')` → `platform_signer` 부분 서명(§5) → `order_attestations` 기록 → 응답 | `RPC_ERROR` 502 | 그대로 |

5단계 — 코스 귀속 (`on_course`, `creator`)
- `course_selections`에 `account`의 선택이 있고 유효기간(1시간) 안이며, 그 코스의 `course_stops`에 이 주문의 가게가 있으면 `on_course = true`, `creator` = 그 코스의 제작자.
- 그 밖(코스를 고르지 않음, 해제함, 가게가 없는 코스)은 `on_course = false`, `creator` = 기본 제작자 `creator-1` (`pay`의 계정 목록이 고정이라 채우기만 한다. 몫은 0).
- **`account`가 그 코스의 제작자 지갑이면 `on_course = false`** (제작자 자작 결제에 제작자 몫을 주지 않는다. nfr §1의 `[잠정]` 규칙을 단순하게 적용, ADR-013).

6단계 — 보상 기대 (`expect_reward`)
- `on_course == false` → `false`
- 쿼리 `reward=0` → `false`
- 그 외 → `true`

POST는 여러 번 불러도 안전하다 (돈은 움직이지 않고 `order_attestations`에 한 줄이 남을 뿐이다). 부를 때마다 새 blockhash로 새 거래가 나온다.

## 4. 서버가 만드는 거래의 정확한 모양

- **legacy `Transaction`**, 명령 **1개**: `ad_vault::pay`. `ComputeBudget` 명령은 넣지 않는다 (기본 한도 200,000 CU 안에 든다. 3a 실측이 150,000을 넘으면 그때 `SetComputeUnitLimit`을 앞에 추가하고 이 문서를 고친다).
- **fee payer = `account`(관광객)** — 첫 번째 서명 자리. `recentBlockhash` = 7단계에서 받은 값. (Solana Pay 규격: 서명이 들어 있는 거래를 받은 지갑은 fee payer·blockhash를 바꾸지 않고 서명만 검증·추가한다.)
- 인자 `pay(order_id: u64, amount: u64, expires_at: i64, on_course: bool, expect_reward: bool)` — DB 주문 값 + 5·6단계 결과.
- 계정 18개를 [onchain_program §3.4](../architecture/onchain_program.md)의 **순서와 mut/signer 플래그 그대로** 넣는다. 주소 계산: `config`·`merchant_vault`·`vault_token`·`creator_escrow`·`creator_token`·`tourist_points`·`visit_record`·`order_record`는 `src/shared/pda.ts`, `tourist_token`은 관광객의 결제 토큰 ATA(Token-2022 프로그램 기준으로 계산), `merchant_receive_token`은 주문의 수취 계정, `platform_token`·`point_reserve_token`은 `Config`에 저장된 주소.
- 서명자: 관광객(빈 자리), `platform_signer`(채움). 직렬화는 `serialize({ requireAllSignatures: false, verifySignatures: false })`.
- 크기 약 830바이트 (한도 1,232). 3a가 고정한 크기 테스트를 3b도 같은 조립 함수로 돌린다.

## 5. 서버의 코스 정보 서명 — 형식

별도의 "코스 증명서"를 만들지 않는다. **서버의 서명 = 거래 메시지 전체에 대한 `platform_signer`의 Ed25519 공동 서명**이다. 이 한 번의 서명이 아래를 한꺼번에 고정한다.

| 서명이 고정하는 것 | 거래 안의 위치 |
|---|---|
| 주문 ID · 금액 · 만료 | `pay` 인자 `order_id`, `amount`, `expires_at` |
| 가게 | 계정 `merchant`, `merchant_vault`, `vault_token`, `merchant_receive_token`(= 주문의 수취 계정) |
| 결제 토큰 | 계정 `payment_mint`, `tourist_token` |
| **코스 귀속** | 인자 `on_course` (5단계 판정 결과) |
| **제작자** | 계정 `creator_escrow`, `creator_token` (그 코스의 제작자 PDA) |
| 보상 조건 | 인자 `expect_reward` (6단계 판정 결과) |
| 관광객 | fee payer, `tourist_token`·`tourist_points`·`visit_record`가 그 지갑 기준 |
| 유효 시간 | `recentBlockhash` (약 60~90초) |

관광객이 인자·계정을 하나라도 바꾸면 공동 서명이 무효가 되어 **거래가 실행되기 전에 런타임 서명 검증에서 거절**된다. 프로그램은 공동 서명자가 `config.authority`인지만 본다.

서명 직전에 서버가 코드로 단언하는 불변식 (하나라도 어긋나면 서명하지 않고 `INTERNAL`):
1. `amount`, `merchant`, `receive_token_account`, `expires_at`, `order_id`가 DB 주문과 정확히 같다.
2. `expect_reward == true`이면 `on_course == true`다.
3. `on_course == true`이면 `creator_escrow`가 그 코스 제작자의 PDA이고 `account != 제작자 지갑`이다.
4. `account != merchant 지갑`이다.

### 5.1 감사 기록 (`order_attestations`)

서명할 때마다 한 줄을 남긴다. "서버가 무엇에 서명했는가"를 나중에 보여줄 수 있다 (온체인에는 올리지 않는다).

```json
{
  "order_id": "1796633400123000",
  "tourist_wallet": "8vCxGR9u...",
  "course_id": "gwangan-ocean-view",
  "creator_wallet": "72hzoRc8...",
  "on_course": true,
  "expect_reward": true,
  "blockhash": "…",
  "message_sha256": "<서명한 메시지 바이트의 SHA-256, hex>",
  "signed_at": 1796633420
}
```

결제가 끝나면 온체인 `OrderRecord.on_course`·`creator`·`rewarded`가 같은 내용을 영구히 남긴다.

### 5.2 알려진 한계 (발표에서 먼저 밝힌다)

- 관광객 지갑 ↔ 코스 선택은 **지갑 서명 없이** 서버가 기록한다 (데모). 남이 내 지갑 주소로 선택을 바꿀 수는 있지만 내 거래의 보상 여부만 바뀌고 가게 입금액은 그대로다. 실서비스는 `signMessage` 확인을 검토한다.
- `platform_signer` 키가 유출되면 아무 `on_course`·금액이나 서명할 수 있다. 실서비스는 키 보관(HSM·KMS)·멀티시그·서명 정책을 검토한다.
- 서버가 코스 귀속을 거짓으로 서명해도 그 사실은 `OrderRecord`와 감사 기록으로 사후에 드러난다.

## 6. 관광객 화면의 승인·확인 흐름 (`/tourist/pay/[orderId]`)

1. `GET /api/orders/{id}?wallet=<지갑>`으로 가게·금액·예상 보상을 보여준다 (`reward_preview`). 코스 선택 상태를 같이 보여주고, 이 화면에서 바로 고르거나 해제할 수 있게 한다 (`PUT /api/tourist/course`).
2. "결제" 버튼 → `POST /api/pay/{id}` → 받은 거래를 지갑 **`signTransaction`으로 서명만** 받는다 → 화면이 `sendRawTransaction`(preflight 켬)으로 보낸다. 이렇게 해야 프로그램 오류 코드(`6001`, `6002` 등)를 화면이 직접 받는다. (Phantom QR 경로는 지갑이 보내므로 화면은 §6의 4단계 폴링으로만 결과를 안다.)
3. 성공 응답(서명)을 받으면 `GET /api/orders/{id}`를 1.5초 간격으로 불러 `status == "paid"`와 `receipt`가 오면 스플릿 영수증을 보여준다. **온체인 확인 전에는 성공 화면을 띄우지 않는다.**
4. 오류 처리:

| 받은 오류 | 화면 |
|---|---|
| `6002 InsufficientVaultBalance` 또는 POST의 `REWARD_UNAVAILABLE` | 배너 `"광고 예산 부족 — 보상 없음"` + **"보상 없이 결제" 버튼** → `POST /api/pay/{id}?reward=0` → 새 거래를 다시 승인 (별도 검증 1) |
| `6001 OrderExpired`, `ORDER_EXPIRED` | "주문이 만료되었습니다" (시연 3) |
| `already in use`(대상 `order_record`), `ORDER_ALREADY_PAID` | "이미 결제된 주문입니다" (시연 3) |
| `Blockhash not found` / 만료된 blockhash | POST를 다시 불러 새 거래로 재시도 (주문이 만료 전이면) |
| 그 밖 | 오류 이름과 로그 첫 줄 표시 |

Solana Pay QR 경로에서 `REWARD_UNAVAILABLE`을 받은 지갑은 `message`만 보여줄 수 있다. 그때 관광객은 웹 QR 경로로 "보상 없이 결제"를 한다. `details.no_reward_url`에 `solana:` 링크(`https://<host>/api/pay/{id}?reward=0`을 URL 인코딩)도 함께 준다.

### 6.1 별도 검증 1을 실제로 보이는 두 방법

- **자연스러운 경쟁 상황**: 관광객이 "결제"를 눌러 거래를 받은 뒤(사전 검사 통과) 지갑 승인 창이 떠 있는 동안 가게가 PC에서 `withdraw`로 금고를 줄인다 → 관광객 승인 → `6002`로 전체 실패 → "보상 없이 결제". blockhash 유효 시간(약 60초) 안에 해야 한다.
- **시연 스위치**: `DEMO_SKIP_PRECHECK=true`로 두고 가게가 먼저 금고를 줄인 뒤 관광객이 결제한다 → 서버가 보상 거래를 그대로 만들고 → preflight에서 `6002`. 촬영은 이 방법이 안정적이다.

권장 숫자는 [onchain_program §9.1](../architecture/onchain_program.md).

## 7. 오류 응답

HTTP 상태 + `{"message": "<지갑에 보일 한국어 문장>", "code": "<코드>", "details": {...}}`. Solana Pay 규격의 오류 본문은 `message`이며 `code`·`details`는 우리 화면용 추가 필드다.

| 코드 | HTTP | `message` 예 |
|---|---:|---|
| `ORDER_NOT_FOUND` | 404 | 주문을 찾을 수 없습니다 |
| `ORDER_ALREADY_PAID` | 409 | 이미 결제된 주문입니다 |
| `ORDER_EXPIRED` | 410 | 주문이 만료되었습니다. 가게에서 새 주문을 만들어 주세요 |
| `NO_TOKEN_ACCOUNT` | 409 | 결제 토큰 계정이 없습니다 |
| `INSUFFICIENT_TOKEN` | 409 | 결제 토큰이 부족합니다 |
| `INSUFFICIENT_SOL` | 409 | 수수료용 devnet SOL이 부족합니다 |
| `REWARD_UNAVAILABLE` | 409 | 광고 예산이 부족해 보상이 없습니다. 보상 없이 결제할 수 있습니다 |
| `INVALID_REQUEST` | 400 | 지갑 주소 형식이 올바르지 않습니다 |
| `RPC_ERROR` | 502 | 네트워크 오류입니다. 잠시 후 다시 시도해 주세요 |

## 8. 지갑 호환 점검 (3b가 가장 먼저 확인)

1. Phantom을 **devnet(테스트넷 모드)** 으로 두고 Solana Pay QR 스캔 → GET → POST → 승인이 되는지 30분 안에 확인한다. 안 되면 웹 QR 경로로 바꾼다 (같은 POST, 같은 거래). 영상은 되는 경로로 찍는다.
2. 부분 서명된 거래를 Phantom이 그대로 서명하는지 확인한다 (지갑이 거래를 고치면 공동 서명이 깨진다. 우선순위 수수료 명령을 지갑이 덧붙이지 않는지 본다).
3. Phantom이 시뮬레이션 실패를 보여줄 때 프로그램 오류 이름이 보이도록 `#[error_code]`에 `#[msg("...")]`를 단다 (3a).
