# Solana Pay transaction request 계약 · 서버의 코스 정보 서명

> 엔드포인트 `/api/pay/{order_id}`. Solana Pay [transaction request 규격 v1.0](https://github.com/solana-foundation/pay/blob/main/typescript/packages/solana-pay/spec/SPEC.md)을 따른다 (오류 본문만 [v1.1 알파](https://github.com/solana-foundation/pay/blob/main/typescript/packages/solana-pay/spec/SPEC1.1.md). 옛 주소 `docs.solanapay.com`은 사라졌다). 이 문서는 **서버가 만드는 거래의 정확한 모양**과 **서버의 코스 정보 서명 형식**을 정한다. 온체인 계정·인자는 [onchain_program §3.4](../architecture/onchain_program.md)가 기준이다. 결정 근거: [ADR-014](../decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md).

## 1. QR이 담는 것

| QR | 내용 | 열리는 곳 |
|---|---|---|
| Solana Pay QR | `solana:<PUBLIC_BASE_URL>/api/pay/<order_id>` (쿼리가 없으므로 URL 인코딩하지 않는다) | 휴대폰 기본 카메라(`solana:` 링크로 지갑이 열린다) 또는 지갑 앱의 스캐너. Phantom의 공식 안내는 "링크 클릭 또는 카메라 앱 스캔"뿐이라 **두 방법을 모두 시험한다** (§8) |
| 웹 결제 QR (폴백) | `<PUBLIC_BASE_URL>/tourist/pay/<order_id>` (`web_pay_url`) | 휴대폰 카메라 → 브라우저 → "Phantom에서 열기" → 지갑 연결 |
| Phantom 바로 열기 QR (폴백의 지름길) | `https://phantom.com/ul/browse/<URL 인코딩한 web_pay_url>?ref=<URL 인코딩한 PUBLIC_BASE_URL>` (`phantom_browse_url`) | 휴대폰 카메라 → Phantom 인앱 브라우저에서 같은 웹 결제 화면이 바로 열린다 |

- `PUBLIC_BASE_URL`은 **스킴을 포함하고 끝에 `/`가 없는** 값이다 (예: `https://abc.trycloudflare.com`, [onchain_program §10.1](../architecture/onchain_program.md)). `solana_pay_url = "solana:" + PUBLIC_BASE_URL + "/api/pay/" + order_id`. 휴대폰 지갑은 HTTPS만 연다: 값이 `https:`가 아니면(비워 둔 `http://localhost:…`) 지갑이 Solana Pay 링크를 거절하므로 PC 시험에서는 웹 결제 화면만 된다. [orders](orders.md) 예시의 `https://<host>`가 이 값이다.
- 두 경로는 **같은 거래 조립 엔드포인트**(`POST /api/pay/{order_id}`)를 쓴다. 웹 화면은 지갑 대신 자기가 POST를 보낸다.
- "Phantom 바로 열기" 링크는 Phantom 문서가 **QR을 카메라로 스캔해 인앱 브라우저에서 페이지를 여는 용도**로 안내하는 유니버설 링크다. 호스트는 `phantom.com`이다 (`phantom.app`은 301로 넘어가고 iOS 앱 연결 파일이 없다 — 2026-12-07 확인). `url`과 `ref` 둘 다 URL 인코딩한다. 가게 QR 패널의 웹 결제 탭은 이 QR을 먼저, 일반 주소 QR을 그 아래에 보여 준다. 실기기 동작은 §8에서 확인한다.
- Phantom 인앱 브라우저는 `https://`(또는 `localhost`) 페이지에만 지갑을 주입한다.
- 휴대폰이 접속하려면 HTTPS가 필요하다 (로컬 서버면 HTTPS 터널).

## 2. `GET /api/pay/{order_id}` — 메타데이터

지갑이 QR을 읽자마자 부른다 (요청에 계정 없음).

응답 `200`
```json
{ "label": "광안리 파도 카페", "icon": "<PUBLIC_BASE_URL>/icon.png" }
```

- `label`은 가게 이름. `icon`은 **절대 주소의 SVG·PNG·WebP** (3b가 `public/icon.png`를 둔다. GIF·JPEG는 지갑이 형식 오류로 거절한다). 응답 헤더는 `Content-Type: application/json`.
- 없는 주문이면 `404` + `{"message":"주문을 찾을 수 없습니다","code":"ORDER_NOT_FOUND"}`. 만료·결제 여부는 GET에서 막지 않는다 (POST에서 안내).

## 3. `POST /api/pay/{order_id}` — 거래 조립

요청
- 헤더 `Content-Type: application/json`
- 쿼리(선택) **`reward=0`**: 보상 없이 결제 (§6 재승인 흐름). 생략하면 "보상 가능하면 보상"이다. 금고 예산이 충분한 코스 결제에는 무시된다 (§3.1 6단계).
- 본문 `{ "account": "<관광객 지갑 공개키, base58>" }` (Solana Pay 표준)

응답 `200`
```json
{
  "transaction": "<base64: 직렬화된 legacy Transaction. platform_signer 서명은 채워져 있고 관광객 서명 자리는 비어 있다>",
  "message": "광안리 파도 카페 30,000원 · 예상 적립 포인트 600",
  "on_course": true,
  "expect_reward": true,
  "order_record": "<이 주문의 OrderRecord PDA>",
  "blockhash": "<거래의 recentBlockhash>",
  "last_valid_block_height": 123456789,
  "message_sha256": "<공동 서명한 메시지의 SHA-256 hex = order_attestations.message_sha256>"
}
```

- `transaction`·`message`는 Solana Pay 표준 필드다. 나머지는 웹 결제 화면(§6)이 쓰는 추가 필드다 (규격은 추가 필드를 허용한다. 지갑은 무시한다).
  - `on_course`·`expect_reward`: 이 거래에 들어간 `pay` 인자 그대로. 웹 화면은 **서명 전에** 이 값을 화면이 보여 주고 승인받은 조건과 비교한다 (§6, ADR-015 #4).
  - `order_record`: 화면이 `already in use` 로그의 주소가 이 주문의 것인지 판정할 때 쓴다 (§6 오류 표).
  - `blockhash`·`last_valid_block_height`: 승인 시간(약 30초) 안내·재시도 판단용.
  - `message_sha256`: §8 4번(지갑이 거래를 바꿨는가) 확인용.
- `message`는 지갑이 승인 화면에 보여줄 수 있는 한 줄이다 (**80자 이내** — 규격 v1.1은 앞 80자 표시만 보장한다). 보상 없는 결제는 `"광안리 파도 카페 30,000원 · 보상 없음"`, 코스 밖은 `"광안리 파도 카페 20,000원 · 코스 밖 결제: 보상 없음"`.
- 오류는 §7.

### 3.1 서버 처리 순서

| 단계 | 확인 | 실패 시 | `DEMO_SKIP_PRECHECK=true`일 때 |
|--:|---|---|---|
| 1 | 주문이 DB에 있다 | `ORDER_NOT_FOUND` 404 | 그대로 검사 |
| 2 | 아직 결제되지 않았다 (DB `paid` 아님, `OrderRecord` PDA 없음) | `ORDER_ALREADY_PAID` 409 | **건너뜀** → 프로그램이 `already in use`로 거절 (시연 3) |
| 3 | 만료 전이다 (`now ≤ expires_at`) | `ORDER_EXPIRED` 410 | **건너뜀** → 프로그램이 `6001 OrderExpired`로 거절 (시연 3) |
| 4 | `account`가 올바른 공개키, **주문의 가게 지갑이 아님**, 결제 토큰 ATA 있음, 토큰 잔액 `≥ amount`, SOL `≥` 필요액 (아래) | `INVALID_REQUEST` / `SELF_PAYMENT` / `NO_TOKEN_ACCOUNT` / `INSUFFICIENT_TOKEN` / `INSUFFICIENT_SOL` | 그대로 검사 |
| 5 | **코스 귀속 판정** → `on_course`, `creator` (아래) | — | 그대로 |
| 6 | **보상 기대 판정** → `expect_reward` (아래). 보상이면 금고 잔액 `≥ floor(amount × 10%)` | `REWARD_UNAVAILABLE` 409 | **잔액 검사만 건너뜀** → 프로그램이 `6002 InsufficientVaultBalance`로 거절 (별도 검증 1). `reward=0` 판정의 금고 조회는 건너뛰지 않는다 |
| 7 | `getLatestBlockhash('confirmed')` → 거래 조립(§4) → **직렬화해 되읽기** → **불변식 검사(§5)** → `platform_signer` 부분 서명 → `order_attestations` 기록 → 응답 | `RPC_ERROR` 502 / 불변식 위반 `INTERNAL` 500 | 그대로 |

- 2·3단계는 DB만으로 답할 수 있는 확인(`paid`·만료)을 먼저 하고, 그다음에 체인을 읽는다(`OrderRecord` PDA 조회 → 체인 `Config` 조회). 이미 결제·만료된 주문은 RPC 없이 바로 거절된다.
- `body`가 JSON 객체가 아니면(`null`·배열·숫자) `400 INVALID_REQUEST`.
- **시도 기록** ([ADR-016](../decisions/ADR-016_결제시도기록_last_attempt_결제막힘팝업.md)): 응답을 돌려주기 직전에 그 주문의 마지막 시도를 `order_pay_attempts`에 덮어쓴다 — 7단계까지 통과하면 `issued`, 1~7단계 어디서든 거절되면(RPC·내부 오류 포함) `rejected` + 코드·메시지·`details`. 주문이 없으면(1단계 `ORDER_NOT_FOUND`·주문 번호 형식 오류) 기록하지 않는다. 기록은 응답 본문·상태를 바꾸지 않는다. 가게 화면은 이것을 `GET /api/orders/{id}`의 `last_attempt`로 받는다 ([orders §3.3](orders.md)).

4단계 — SOL 필요액 (상수로 박지 않는다)
- `필요액 = 수수료 10,000 lamports(서명 2개 × 5,000) + 새로 만들 계정의 Rent 합`. 새로 만들 계정: `OrderRecord`(항상), `VisitRecord`·`TouristPoints`(그 PDA가 아직 없을 때만).
- Rent는 `getMinimumBalanceForRentExemption(계정 크기)`로 **그 클러스터에서 읽는다** (크기는 [onchain_program §2](../architecture/onchain_program.md), 서버 시작 때 한 번 읽어 10분 캐시). 클러스터마다 다르다: 2026-12-07 실측 devnet 첫 결제 `1,845,975` lamports(약 `0.0019` SOL)·이후 `790,225`(약 `0.0008` SOL), Surfpool 1.9.0은 첫 결제 `3,632,040`(약 `0.0036` SOL)·이후 `1,549,240`, LiteSVM은 첫 결제 `4,972,480`(약 `0.005` SOL) (수수료 `10,000` 포함, [onchain_program §2.8](../architecture/onchain_program.md) 표).
- 모자라면 `INSUFFICIENT_SOL` + `details.required_lamports`, `details.balance_lamports`.

5단계 — 코스 귀속 (`on_course`, `creator`)
- `course_selections`에 `account`의 선택이 있고 유효기간(1시간) 안이며, 그 코스의 `course_stops`에 이 주문의 가게가 있으면 `on_course = true`, `creator` = 그 코스의 제작자.
- 그 밖(코스를 고르지 않음, 해제함, 가게가 없는 코스)은 `on_course = false`, `creator` = 기본 제작자 `creator-1` (`pay`의 계정 목록이 고정이라 채우기만 한다. 몫은 0).
- **`account`가 그 코스의 제작자 지갑이면 `on_course = false`** (제작자 자작 결제에 제작자 몫을 주지 않는다. nfr §1의 `[잠정]` 규칙을 단순하게 적용, ADR-013).

6단계 — 보상 기대 (`expect_reward`)
- `on_course == false` → `false`
- 쿼리 `reward=0` → `on_course == true`이면 **금고 잔액 `< floor(amount × 10%)`일 때만** `false`. 금고가 충분하면 `reward=0`을 무시하고 `true`로 만든다 (광고비 회피 방지, settlement §4.2. 응답의 `expect_reward`와 `message`는 실제 판정대로 준다). 이 금고 조회는 `DEMO_SKIP_PRECHECK=true`여도 건너뛰지 않는다 (별도 검증 1은 실패 직후 금고가 여전히 부족하므로 그대로 `false`가 된다).
- 그 외 → `true`

POST는 여러 번 불러도 안전하다 (돈은 움직이지 않고 `order_attestations`에 한 줄이 남을 뿐이다). 부를 때마다 새 blockhash로 새 거래가 나온다.

**받은 거래는 약 30초 안에 승인해야 한다.** blockhash는 150블록 동안만 유효하고(Solana 문서 "약 30초", 2026-12-07 devnet 실측 약 36초), 서버가 미리 서명한 거래는 지갑이 blockhash를 바꿀 수 없다. 늦으면 지갑·화면이 POST를 다시 불러 새 거래를 받는다.

## 4. 서버가 만드는 거래의 정확한 모양

- **legacy `Transaction`**, 명령 **1개**: `ad_vault::pay`. 조립은 `src/shared/tx.ts`의 `buildPayTransaction`으로 한다 (스크립트·테스트와 같은 함수). `ComputeBudget` 명령은 넣지 않는다 (계정 생성 3개 + 이동 2개까지의 뼈대가 54,000~57,000 CU였다. 3a가 잰 완성본이 160,000을 넘으면 그때 `SetComputeUnitLimit`을 앞에 추가하고 이 문서를 고친다 — 그래도 869바이트).
- **fee payer = `account`(관광객)** — 첫 번째 서명 자리. `recentBlockhash` = 7단계에서 받은 값. (Solana Pay 규격: 서명이 들어 있는 거래를 받은 지갑은 fee payer·blockhash를 바꾸지 않고 서명만 검증·추가한다.)
- 인자 `pay(order_id: u64, amount: u64, expires_at: i64, on_course: bool, expect_reward: bool)` — DB 주문 값 + 5·6단계 결과.
- 계정 18개를 [onchain_program §3.4](../architecture/onchain_program.md)의 **순서와 mut/signer 플래그 그대로** 넣는다. 주소 계산: `config`·`merchant_vault`·`vault_token`·`creator_escrow`·`creator_token`·`tourist_points`·`visit_record`·`order_record`는 `src/shared/pda.ts`, `tourist_token`은 관광객의 결제 토큰 ATA(Token-2022 프로그램 기준으로 계산), `merchant_receive_token`은 주문의 수취 계정, `platform_token`·`point_reserve_token`은 `Config`에 저장된 주소.
- **서명 전에 한 번 직렬화해 되읽는다**: `Transaction.from(tx.serialize({ requireAllSignatures: false, verifySignatures: false }))`로 되읽은 거래에 `partialSign(platform_signer)`를 한다. Solana Pay 규격의 필수 사항이다 (계정 키 순서를 고정해 서명한 메시지와 지갑이 받는 메시지가 같게 한다).
- 서명자: 관광객(빈 자리), `platform_signer`(채움). 응답의 직렬화도 `serialize({ requireAllSignatures: false, verifySignatures: false })`.
- 관광객이 아닌 서명자는 모두 미리 서명되어 있어야 한다 (비어 있으면 지갑이 거래를 거절한다 — 규격). 이 거래의 서명자는 둘뿐이라 조건을 만족한다.
- 크기 **829바이트** (실측, 한도 1,232, base64 1,108자). 3a가 고정한 크기 테스트를 3b도 같은 조립 함수로 돌린다 ([onchain_program §3.4](../architecture/onchain_program.md)).
- 응답의 서명 자리: `[0]` 관광객(fee payer) = 0으로 찬 64바이트, `[1]` `platform_signer` = 메시지에 대한 유효한 Ed25519 서명.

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
| 유효 시간 | `recentBlockhash` (150블록 ≈ 30초. devnet 실측 약 36초) |

관광객이 인자·계정을 하나라도 바꾸면 공동 서명이 무효가 되어 **거래가 실행되기 전에 런타임 서명 검증에서 거절**된다. 프로그램은 공동 서명자가 `config.authority`인지만 본다.

서명 직전에 서버가 코드로 단언하는 불변식 (`src/web/src/lib/server/pay.ts`의 `assertInvariants`. 하나라도 어긋나면 서명하지 않고 `INTERNAL`. [ADR-015](../decisions/ADR-015_데모서명보조_접근경계_보상조건재승인.md) #3):
1. 명령 1개, 프로그램 = `ad_vault`, fee payer = `account`, 명령 데이터를 IDL로 다시 풀면 `pay`이고 `order_id`·`amount`·`expires_at`이 DB 주문과 정확히 같다.
2. `on_course`·`expect_reward`가 5·6단계 판정과 같고, `expect_reward == true`이면 `on_course == true`다.
3. **결제 민트**: 주문 행의 `payment_mint`(주문 만들 때 저장) = 배치 파일 민트 = 체인 `Config.payment_mint`.
4. **계정 18개 전부**를 서버가 따로 계산한 기대값과 순서대로 대조한다: `tourist`=`account`, `platform_signer`=서버 플랫폼 키, `config`·`merchant_vault`·`vault_token`·`creator_escrow`·`creator_token`·`point_reserve_token`·`tourist_points`·`visit_record`·`order_record` = `src/shared/pda.ts`의 PDA(제작자 PDA는 **5단계에서 정한 제작자 지갑** 기준), `tourist_token` = 관광객 ATA, `merchant_receive_token` = 주문의 수취 계정이며 가게 ATA, `payment_mint` = 3의 민트, `platform_token` = 플랫폼 ATA(= `Config.platform_token`), `point_reserve_token` = `Config.point_reserve_token`, `token_program` = Token-2022, `system_program`.
5. 서명자는 `account`와 `platform_signer` 둘뿐이다.
6. `account != merchant 지갑`, `on_course == true`이면 `account != 제작자 지갑`.

단위 테스트: `src/web/tests/invariants.test.ts` (`cd src/web && bun run test`) — 정상 거래 통과, 제작자·민트·수취 계정·플랫폼 키·금액·보상 플래그가 다르면 서명 전에 `INTERNAL`.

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

## 6. 웹 결제 QR 폴백 계약 — 관광객 화면의 승인·확인 흐름 (`/tourist/pay/[orderId]`)

Phantom이 Solana Pay QR을 열지 못할 때의 **공식 예비 경로**다 (PRD §5). 예비 경로지만 예산 부족 재승인(별도 검증 1)과 프로그램 거절 사유 표시는 이 화면에서만 완전하게 된다. 그래서 가게 QR 패널(`QrOrderPanel`)은 처음부터 두 QR을 탭으로 함께 보여 준다.

| 항목 | 계약 |
|---|---|
| QR 내용 | `web_pay_url`(`<PUBLIC_BASE_URL>/tourist/pay/<order_id>`) 또는 그것을 Phantom 인앱 브라우저로 바로 여는 `phantom_browse_url` (§1). 둘 다 `POST /api/orders` 응답에 있고 일반 휴대폰 카메라로 열린다 |
| 여는 곳 | 휴대폰 브라우저 또는 Phantom 인앱 브라우저. 지갑이 주입되지 않은 일반 브라우저면 화면이 "Phantom에서 열기" 버튼(`https://phantom.com/ul/browse/<URL 인코딩한 현재 주소>?ref=<URL 인코딩한 PUBLIC_BASE_URL>`)을 보여 준다 |
| 지갑 연결 | Solana Wallet Adapter. 연결된 지갑 주소가 `account`가 된다 |
| 거래 받기 | **Solana Pay 경로와 같은** `POST /api/pay/{order_id}` (`{ "account": "<연결한 지갑>" }`). 응답도 같다 (`transaction`, `message` + §3의 추가 필드) |
| **보상 조건 재승인** | 받은 응답의 `on_course`·`expect_reward`를 **버튼을 누를 때 화면이 보여 준 조건**과 비교한다: "결제"는 `reward_preview.status`가 `reward`면 `true/true`, `off_course`면 `false/false`. "보상 없이 결제"는 `true/false`. 다르면 **서명하지 않고** 주문을 다시 읽어 바뀐 조건을 보여 주고 경고 배너 "결제 조건이 바뀌었습니다 — {message}. 바뀐 내용을 확인하고 다시 눌러 주세요"를 띄운다 (ADR-015 #4). 같으면 서명 대기 배너에 "승인할 내용: {message}"를 함께 보인다 |
| 서명 | 지갑 `signTransaction`(서명만). 화면은 거래를 **고치지 않는다** (명령 추가·fee payer·blockhash 변경 금지 — 공동 서명이 깨진다). Wallet Adapter가 `signTransaction`을 내놓지 않으면 `window.phantom.solana.signTransaction`을 직접 부른다 (Phantom 문서에 "wallet standard 구현에는 없다"는 문구가 있다 — 3b 확인) |
| 서명 뒤 검사 | 지갑이 돌려준 거래의 메시지 바이트가 받은 것과 같은지 비교한다. 다르면(지갑이 명령을 덧붙였으면) 보내지 않고 "지갑이 거래를 바꿨습니다"를 보여 준다 (§8) |
| 승인 시간 | 거래를 받은 뒤 약 30초. 넘기면 `Blockhash not found`가 나오고 화면이 POST를 다시 불러 새 거래로 다시 묻는다 |
| 제출 | 화면이 `sendRawTransaction(서명된 바이트, { skipPreflight: false, preflightCommitment: "confirmed" })` |
| 확인 | `GET /api/orders/{order_id}` 1.5초 폴링 → `status == "paid"`와 `receipt` → `SplitReceiptCard` ([orders §3.2](orders.md)) |
| 화면 상태 | `loading` → `ready`(가게·금액·예상 보상) → `signing` → `submitted`(온체인 확인 대기) → `paid`(영수증) / `unconfirmed`(60초 안에 확인되지 않음 — 결과 모름, 실패가 아니다) / `no_reward_offer`(6002·`REWARD_UNAVAILABLE`) / `rejected`(만료·이미 결제·연결 실패·기타) |
| 처음 열었을 때·폴링 중 | `order.status == "paid"` → 영수증(`paid`). `"expired"` → `rejected`(만료). `reward_preview.status == "budget_short"` → `no_reward_offer`. **`no_reward_offer` 중에 미리보기가 `reward`(예산 회복)나 `off_course`로 바뀌면 `ready`로 되돌리고 "보상 결제로 바뀌었습니다 / 코스 밖 결제로 바뀌었습니다. 확인하고 결제해 주세요"를 보인다.** 폴링 응답이 순서가 뒤바뀌어 오면 옛 응답은 버린다. 결제 버튼은 두 번 눌러도 요청이 하나만 나간다. **단 `/api/config`의 `demo_skip_precheck == true`이면 세 경우 모두 "결제 시도 (거절 확인용)" 버튼을 함께 보여 주고, 누르면 `reward` 쿼리 없이 `POST /api/pay/{id}` → 받은 거래를 서명·전송 없이 `simulateTransaction`(`sigVerify: false`, `replaceRecentBlockhash: false` — 서버 중계가 강제하고, 서버가 발급한 결제 거래만 받는다, [reads §0](reads.md))으로 **시뮬레이션만** 해서 프로그램의 거절(`already in use`·`6001`·`6002`)을 아래 4번 오류 표대로 보여 준다** (시연 3, 별도 검증 1). **시뮬레이션이 통과하면(그사이 예산 회복·코스 밖 등으로 조건이 바뀐 경우) 결제하지 않는다**: "프로그램이 이 거래를 거절하지 않습니다 — 조건이 바뀌었습니다 (서버 `message`). 보내지 않았습니다"를 보이고, 주문이 `pending`이면 `ready`로 돌려 정상 결제 버튼(보상 조건 재승인 검사를 거치는 경로)에서 따로 승인받게 한다 (ADR-015 #4) |
| 승인 전 표시 | 가게명, 원화 결제 금액(`30,000원`), 연결 코스명, 예상 적립 포인트 또는 "보상 없음" 사유 ([orders §3](orders.md)의 `reward_preview.status`). 블록체인 용어를 쓰지 않는다 |

흐름

1. `GET /api/orders/{id}?wallet=<지갑>`으로 가게·금액·예상 보상을 보여준다 (`reward_preview`). 코스 선택 상태를 같이 보여주고, 이 화면에서 바로 고르거나 해제할 수 있게 한다 (`PUT /api/tourist/course`).
2. "결제" 버튼 → `POST /api/pay/{id}` → 받은 거래를 지갑 **`signTransaction`으로 서명만** 받는다 → 화면이 `sendRawTransaction`(preflight 켬)으로 보낸다. 이렇게 해야 프로그램 오류 코드(`6001`, `6002` 등)를 화면이 직접 받는다. (Solana Pay QR 경로는 지갑이 보내므로 화면은 3단계 폴링으로만 결과를 안다.)
3. 성공 응답(서명)을 받으면 `GET /api/orders/{id}`를 1.5초 간격으로 불러 `status == "paid"`와 `receipt`가 오면 스플릿 영수증을 보여준다. **온체인 확인 전에는 성공 화면을 띄우지 않는다.** 폴링과 함께 `getSignatureStatuses([서명])`를 1.5초마다 본다. `err`가 있으면 그 오류(필요하면 `getTransaction`의 로그)에 아래 4번 오류 표를 그대로 적용한다 (`6002` → `no_reward_offer`). 전송 뒤 **60초** 동안 `paid`도 `err`도 아니면 `unconfirmed`("아직 확정 소식이 없어요")로 바꾼다. **실패로 단정하지 않는다**: 60초 안에 확인되지 않았어도 거래는 체결됐을 수 있다 (RPC·서버 조회 지연, blockhash 유효 기간은 약 150블록으로 60초 전후). 주문 조회는 계속 돌고, 주문이 만료 전이면 POST부터 다시 할 수 있게 한다 (같은 주문의 `order_record`는 한 번만 만들어지므로 두 거래가 모두 체결되지는 않는다). **완료 표시의 귀속** (4c 검수 수정): 영수증의 `tx_signature`가 이 화면이 보낸 거래의 서명(보내기 전에 서명된 거래에서 읽는다. 전송 응답이 연결 오류로 끊긴 거래도 포함)과 같으면 "결제 완료"다. 시간 초과·뒤이은 거절보다 이것이 우선한다. `tx_signature`가 아직 `null`이면 이 화면이 실제로 보낸 기록이 있고 지갑이 같을 때만 임시로 "결제 완료"로 보고, 채워지면 다시 대조한다. 이 화면에서 보낸 적이 없으면(다시 연 주문) 같은 지갑이어도 "기존 영수증"으로 보인다 ([design/screens §3](../design/screens.md) ③′). **확인된 완료는 되돌아가지 않는다** (ADR-018 #2, 4c 재검수 수정): 서명은 보내기 전에 기록하고 전송이 확실히 거절된 거래만 임시 판단에서 뺀다. 확인된 영수증이 이 화면의 거래면 확인 전에 결제 시도에서 열린 팝업(거절·연결)을 닫는다. 확인 뒤에 새로 시작한 거절 확인이 연 연결 팝업은 자동으로 닫지 않는다(사람이 닫는다). 확인 전에 시작한 작업이 확인된 뒤 늦게 도착한 실패(다시 누른 거래의 `already in use`, 전송 연결 오류, 시뮬레이션 결과)는 화면 상태를 바꾸거나 팝업을 열지 않고 이유만 남긴다. 뒤에 온 `pending`·영수증 없는 응답은 앞의 영수증을 지우지 않는다. 도착 순서와 관계없이 같은 결론이 나도록 상태 전환은 `lib/client/payScreen.ts` 한 곳에서 한다. `unconfirmed`의 다시 결제 버튼은 화면이 계산한 남은 시간이 0이면 숨긴다(조회는 계속).
4. 오류 처리:

| 받은 오류 | 화면 |
|---|---|
| `6002 InsufficientVaultBalance` 또는 POST의 `REWARD_UNAVAILABLE` | 배너 `"광고 예산 부족 — 보상 없음"` + **"보상 없이 결제" 버튼** → `POST /api/pay/{id}?reward=0` → 응답이 `on_course: true, expect_reward: false`인지 확인 → 새 거래를 다시 승인 (별도 검증 1). 그사이 가게가 금고를 채워 서버가 `expect_reward: true`로 조립했으면 서명하지 않고 위 "보상 조건 재승인"대로 다시 묻는다 |
| `6001 OrderExpired`, `ORDER_EXPIRED` | "주문이 만료되었습니다" (시연 3) |
| 로그에 `already in use`가 있고 그 주소가 이 주문의 `order_record` PDA (`Custom(0)`만 보고 판단하지 않는다), `ORDER_ALREADY_PAID` | "이미 결제된 주문입니다" (시연 3) |
| `Blockhash not found` / 만료된 blockhash (승인이 약 30초를 넘김) | POST를 다시 불러 새 거래로 재시도 (주문이 만료 전이면) |
| `2040 ConstraintDuplicateMutableAccount`, `6004 SelfPayment`, POST의 `SELF_PAYMENT` | "가게 본인 지갑으로는 결제할 수 없습니다" |
| 오류에 `SignatureFailure`가 있거나 메시지가 `/signature verification/i`에 맞음 (노드마다 문구가 다르다, [onchain_program §5.2](../architecture/onchain_program.md)) | "주문 내용이 바뀐 거래입니다 (거절됨)" (시연 3 변조) |
| `Custom(1)` + 로그 `insufficient lamports` / `Custom(1)` + 로그 `Error: insufficient funds` | "수수료용 devnet SOL이 부족합니다" / "결제 토큰이 부족합니다" (가게 화면의 예치도 같은 규칙. `Custom(1)`만 보고 판단하지 않는다, [onchain_program §5.1](../architecture/onchain_program.md)) |
| 프로그램 오류 번호·로그 없이 RPC 중계(`/api/rpc`)나 데모 서명 API에 닿지 못함: HTTP 429·5xx(게이트웨이 HTML 포함), `Failed to fetch` 등 (전송·시뮬레이션 공통, `lib/client/chain.ts` `describeFailure` → `kind: "unreachable"`) | 체인 거절과 구분한다. 연결 문구 "서버에 잠시 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요."와 연결 팝업(`SERVER_UNREACHABLE`)만 보이고, 서버 오류 원문(HTML·RPC 주소)은 보이지 않는다. 거절 확인(시뮬레이션) 결과 칸에도 "프로그램이 거절함"을 붙이지 않고, 같은 연결 팝업을 연다. 결제 확인 전에 시작한 거절 확인이 확인 뒤에 연결 실패로 끝나면 무시하고(상태·팝업 그대로), **결제 확인 뒤에 새로 시작한 거절 확인**이 연결 실패면 결과 칸의 연결 문구와 이 팝업을 보인다 — 영수증과 결제 완료·기존 영수증 표시는 그대로이고, 팝업을 닫으면 영수증 화면이 남는다 (ADR-018 #3, 4c 2차 재검수 수정). 화면 API(`lib/client/util.ts` `api()`, 데모 서명 포함)도 같은 규칙이다: 게이트웨이 상태(502·503·504·520~530), 또는 형식이 맞는 JSON 오류(`error.code`·`message`)가 없는 HTTP 429·5xx(HTML 500 포함)와 요청 자체 실패 → `SERVER_UNREACHABLE`. 형식이 맞는 JSON 업무 오류는 그 코드·문구 그대로, JSON이 아닌 4xx(404 등)는 `HTTP_<상태>` "요청을 처리하지 못했어요 (HTTP <상태>)" |
| 그 밖 | 오류 이름과 로그 첫 줄 표시 |

Solana Pay QR 경로에서 `REWARD_UNAVAILABLE`을 받은 지갑은 `message`만 보여줄 수 있다. 그때 관광객은 웹 QR 경로로 "보상 없이 결제"를 한다. `details.no_reward_url`에 `solana:` 링크(`<PUBLIC_BASE_URL>/api/pay/{id}?reward=0`을 URL 인코딩)도 함께 준다.

### 6.1 별도 검증 1과 만료 거절을 실제로 보이는 방법

별도 검증 1 (결제 중 예산 부족)
- **시연 스위치 (촬영 권장)**: `DEMO_SKIP_PRECHECK=true`로 두고 가게가 먼저 금고를 줄인 뒤 관광객 화면에서 "결제 시도 (거절 확인용)"을 누른다 → 서버가 보상 거래를 그대로 만들고 → 시뮬레이션에서 `6002` (보내지 않는다). 이어서 "보상 없이 결제"로 실제 결제한다.
- **자연스러운 경쟁 상황**: 관광객이 "결제"를 눌러 거래를 받은 뒤(사전 검사 통과) 지갑 승인 창이 떠 있는 동안 가게가 PC에서 `withdraw`로 금고를 줄인다 → 관광객 승인 → `6002`로 전체 실패 → "보상 없이 결제". **blockhash 유효 시간(약 30초) 안에** 가게 인출이 확정되고 관광객이 승인해야 해서 빠듯하다. 리허설에서 안 되면 스위치를 쓴다.

시연 3의 만료 거절 (3초 주문)
- 서버가 막는 모습: `DEMO_SKIP_PRECHECK=false`에서 3초 뒤 결제 → `ORDER_EXPIRED` 410.
- **프로그램이 막는 모습**: `DEMO_SKIP_PRECHECK=true`에서 "결제 시도 (거절 확인용)" → 시뮬레이션에서 `6001` (보내지 않는다). 프로그램은 서버 시계가 아니라 **체인 시각**(`Clock`)으로 비교한다. devnet 체인 시각과 벽시계의 차이는 재지 않았으므로, QR을 만든 뒤 **10초 이상 기다렸다가** 승인한다.

권장 숫자는 [onchain_program §9.1](../architecture/onchain_program.md).

## 7. 오류 응답

HTTP 상태 + `{"message": "<지갑에 보일 한국어 문장>", "code": "<코드>", "details": {...}}`. 오류 본문 `{"message"}`는 Solana Pay 규격 **v1.1(알파)의 선택 항목**이다 (v1.0에는 오류 본문 정의가 없다). 규격이 추가 필드를 허용하라고 권고하므로 `code`·`details`를 붙인다. `message`는 80자 이내로 쓴다. **Phantom은 이 문장을 보여 주지 않는다** (2026-12-08 실기기: `409 INSUFFICIENT_TOKEN`·`500`에 모두 자체 문구 "We couldn't load this transaction request. The QR code may be expired, invalid, or the server is unavailable."만 띄웠다) — 그래서 거절 사유를 보여 줘야 하는 시연은 웹 결제 화면으로 한다. Phantom으로 찍었을 때는 서버가 거절을 기록하고(§3.1 시도 기록), **QR을 띄운 가게 화면이 이유를 팝업으로** 보인다 ([ADR-016](../decisions/ADR-016_결제시도기록_last_attempt_결제막힘팝업.md)).

| 코드 | HTTP | `message` 예 |
|---|---:|---|
| `ORDER_NOT_FOUND` | 404 | 주문을 찾을 수 없습니다 |
| `ORDER_ALREADY_PAID` | 409 | 이미 결제된 주문입니다 |
| `ORDER_EXPIRED` | 410 | 주문이 만료되었습니다. 가게에서 새 주문을 만들어 주세요 |
| `SELF_PAYMENT` | 409 | 가게 본인 지갑으로는 결제할 수 없습니다 |
| `NO_TOKEN_ACCOUNT` | 409 | 결제 토큰 계정이 없습니다 |
| `INSUFFICIENT_TOKEN` | 409 | 결제 토큰이 부족합니다 |
| `INSUFFICIENT_SOL` | 409 | 수수료용 devnet SOL이 부족합니다 |
| `REWARD_UNAVAILABLE` | 409 | 광고 예산이 부족해 보상이 없습니다. 보상 없이 결제할 수 있습니다 |
| `INVALID_REQUEST` | 400 | 지갑 주소 형식이 올바르지 않습니다 |
| `RPC_ERROR` | 502 | 네트워크 오류입니다. 잠시 후 다시 시도해 주세요 |

## 8. 지갑 호환 점검 (3b가 가장 먼저, 실기기로 확인)

문서와 규격은 2026-12-07에 확인했지만 **Phantom 실기기에서는 아무것도 돌려 보지 않았다.** 아래 순서로 확인하고 결과를 인수인계에 적는다. 영상은 되는 경로로 찍는다.

| # | 확인할 것 | 알고 있는 것 (출처) | 안 되면 |
|--:|---|---|---|
| 1 | Phantom을 **테스트넷 모드**(설정 → 개발자 설정 → Testnet Mode, Solana Devnet)로 두고 Solana Pay QR을 ① 휴대폰 기본 카메라 ② Phantom 앱 스캐너로 각각 읽어 GET → POST → 승인 화면이 뜨는가 | 공식 안내는 2022년 글의 "링크 클릭 또는 카메라 앱 스캔"뿐이다. 2026년 제3자 보고는 엇갈린다 (스캐너가 "유효한 주소가 아님"으로 거절한 사례, GET·POST가 200인데 승인 화면이 안 뜬 사례) | 웹 결제 QR 경로로 찍는다 (같은 POST, 같은 거래) |
| 2 | "Phantom 바로 열기" QR(`phantom_browse_url`)을 카메라로 읽으면 인앱 브라우저에서 웹 결제 화면이 열리고 지갑이 연결되는가 | Phantom 문서가 안내하는 용도다. `https://` 페이지에만 지갑이 주입된다 | 일반 주소 QR → 화면의 "Phantom에서 열기" 버튼 |
| 3 | 서버가 미리 서명한(서명자 2명) 거래에 **"This dApp could be malicious" 경고**가 뜨는가 | Phantom 문서는 서명자가 여럿이면 이 경고가 뜰 수 있다고 하고, "Phantom이 먼저 서명하고 나머지 서명을 나중에"를 권한다. 우리 설계는 반대 순서다 (Solana Pay 경로에서는 구조상 피할 수 없다) | [Q-30](../decisions/open_questions.md)의 순서대로 대응한다 |
| 4 | Phantom이 거래를 고치지 않는가 | 문서상 **이미 서명이 있는 거래에는 우선순위 수수료를 붙이지 않는다.** Lighthouse 단언 명령을 덧붙일 수 있다는 문서가 있고, 서명된 거래의 예외는 문서에 없다 | 서명 뒤 메시지 바이트의 SHA-256이 `order_attestations.message_sha256`과 같은지 본다. 다르면 공동 서명이 깨져 거래가 거절된다 → Q-30 |
| 5 | Wallet Adapter로 `signTransaction`이 되는가 | Phantom 문서가 서로 다르다 (한 곳은 "wallet standard 구현에는 없다", 다른 곳은 `signTransaction` + 자체 RPC 전송을 권장) | `window.phantom.solana.signTransaction` |
| 6 | 거래를 받은 뒤 약 30초 안에 승인되는가 (QR 스캔 → 승인까지 걸리는 시간) | blockhash 150블록 ≈ 30초 (devnet 실측 약 36초). 미리 서명한 거래는 지갑이 blockhash를 갱신하지 못한다 | 다시 스캔 / 화면이 자동으로 새 거래를 받는다 |
| 7 | 시뮬레이션 실패 때 프로그램 오류 이름이 보이는가 | 3a가 `#[error_code]`에 `#[msg("...")]`를 단다 | 웹 결제 화면이 오류를 번역해 보여 준다 (§6) |

- 규격은 CORS를 요구하지 않는다. 공식 예제 서버는 `Access-Control-Allow-Origin: *`를 붙인다 → `/api/pay/*`에 붙여 둔다 (브라우저 기반 지갑 대비, 선택).
- 휴대폰 지갑 없이 찍어야 하는 최후의 경우는 [reads §6](reads.md)의 "데모 지갑 서명 보조"다.
