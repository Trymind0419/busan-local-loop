# ADR-016 결제 시도 기록(`last_attempt`)과 결제 막힘 팝업

- 상태: **Accepted** (2026-12-08, 3f Claude. 지휘자 지시서 [3f_claude_payblock.md](../../plan/orchestration/3f_claude_payblock.md))
- 근거: 오너 실기기 점검 (2026-12-08) — 휴대폰 카메라 → Phantom으로 가게 QR을 찍었는데 "아무 반응이 없다"가 두 번 났다. 원인은 둘 다 서버가 알고 있었다 (① QR 주소가 `solana:http://127.0.0.1:…` ② 30,000원 주문에 지갑 잔액 13,000 → `409 INSUFFICIENT_TOKEN`). Phantom은 서버 4xx의 `message`를 보여 주지 않는다 ([3b 실기기 점검](../../state/handoffs/2026-12-08_claude_web.md)).
- 반영 문서: [api/orders.md](../api/orders.md) §3·§3.3, [api/solana_pay.md](../api/solana_pay.md) §3.1·§7, [api/sqlite_schema.md](../api/sqlite_schema.md) §2.10·§3.2·§4

## 컨텍스트

Solana Pay transaction request는 지갑(Phantom)이 서버에 직접 `POST`한다. 서버가 거절하면 이유(`message`·`code`·`details`)는 지갑으로만 가고, Phantom은 그것을 보여 주지 않는다. QR을 띄운 가게 PC 화면은 지금까지 주문 상태(`pending`/`paid`/`expired`)만 폴링해서, 손님 휴대폰에서 무슨 일이 났는지 알 수 없었다. 촬영 중 실수(터널 없이 켠 서버, 잔액이 모자란 지갑)도 화면에서 바로 보이지 않았다.

## 결정

| # | 항목 | 결정 |
|--:|---|---|
| 1 | 기록 | `POST /api/pay/{id}`가 끝날 때마다 그 주문의 **마지막 결제 시도 1줄**을 SQLite `order_pay_attempts`에 덮어쓴다 (주문당 1줄, `seq`는 덮어쓸 때마다 +1). 거절(`ApiError`, RPC·내부 오류 포함)이면 `kind = "rejected"` + 코드·메시지·`details`, 거래를 발급(200)하면 `kind = "issued"` + 지갑에 보낸 `message`. 주문을 찾지 못한 요청(`ORDER_NOT_FOUND`, 주문 번호 형식 오류)은 붙일 주문이 없어 기록하지 않는다. 기록 실패는 결제 응답을 바꾸지 않는다 (로그만). |
| 2 | 내보내기 | `GET /api/orders/{id}` 응답에 `last_attempt`를 **추가**한다 (기존 필드는 그대로). 기록이 없으면 `null`. 형식: `{ seq, kind, code, message, details, at, account }` ([orders §3.3](../api/orders.md)). 주문 목록(`GET /api/orders`)에는 넣지 않는다. |
| 3 | 비밀 값 | 기록에 넣는 지갑 주소는 **줄여서**(`앞 4자…뒤 4자`) 저장한다. `details`는 숫자·참거짓과 `field`(허용 목록 `account`·`order_id` — 결제 경로가 넘기는 상수, 4f 검수 반영)만 그대로 두고, 공개키 모양의 문자열은 줄이며, 나머지 문자열(RPC 오류 원문 `cause`, URL)은 버린다. 메시지는 `scrub()`(RPC 주소 가림)을 거쳐 200자로 자른다. |
| 4 | 수명 | 시연 데이터를 다시 시드할 때(`cast_epoch`·`cluster` 변경) `orders`와 함께 지운다. 주문이 지워지면 `ON DELETE CASCADE`. `SCHEMA_VERSION`은 올리지 않는다 (`CREATE TABLE IF NOT EXISTS`로 기존 DB에 표만 더해진다 — 촬영 DB를 지우지 않으려고). |
| 5 | 가게 QR 패널 | 1.5초 주문 폴링에서 `last_attempt.seq`가 이 화면이 처리한 값보다 커지면: `rejected` → **팝업**(무엇이 막혔는지 + 숫자 + 어떻게 하면 되는지), `issued` → QR 아래 상태 한 줄("손님 휴대폰에 결제 내용이 떴어요. 승인을 기다리는 중"). `issued`를 본 뒤 60초 동안 온체인 기록이 없고 주문이 아직 유효하면 팝업(승인·Devnet(Testnet Mode)·수수료 SOL 확인). 만든 QR의 `solana_pay_url`이 `solana:https://`가 아니면 팝업(터널·`PUBLIC_BASE_URL` 안내, "PC에서만 시연"을 고르면 그 화면에서는 다시 띄우지 않는다). 같은 `seq`로 두 번 띄우지 않는다. 한 번 `paid`(영수증)를 본 주문은 늦게 도착한 `pending` 응답으로 되돌리지 않고(폴링은 요청 번호로 늦은 응답을 버린다), 이후의 `paid` 응답으로는 영수증을 갱신한다 — 늦게 채워지는 `tx_signature`·`explorer_url`·`vault_balance_after`가 보이도록 하되, 이미 값이 있던 필드를 null로 덮어쓰지 않는다 (4f 재검수 반영), 60초 팝업은 (주문, `seq`)에 묶여 새 시도·결제 완료·만료 때 닫힌다 (4f 검수 반영, `lib/payWatch.ts`). |
| 6 | 관광객 웹 결제 | 결제를 막는 오류(서버 거절, 프로그램 거절)도 같은 팝업 부품으로 보인다. "보상 없이 결제" 제안(`REWARD_UNAVAILABLE`·`6002`)과 지갑에서 직접 취소한 경우는 팝업이 아니다 (기존 흐름 그대로). "결제 시도 (거절 확인용)" 시뮬레이션 결과도 지금처럼 화면 안 표시로 둔다 (거절을 보이는 것이 목적). |
| 7 | 문구 | 코드별 문구는 `src/web/src/lib/payBlock.ts` 한 곳에 둔다. `http.ts`의 `ErrorCode` 전부를 덮는다 (테스트로 검사). 쉬운 말, 사과하지 않는다, 무엇을 하면 되는지를 끝에 둔다. 금액은 화면 표기 규칙(`13,000원`). |
| 8 | 바꾸지 않는 것 | 결제 거래 내용·공동 서명 흐름·사전 검사·응답 형식(`POST /api/pay`의 성공·오류 본문)은 그대로다. 기록과 표시만 더한다. |

## 대안

- 지갑 쪽에서 이유를 보이게 한다: Phantom이 4xx `message`를 보여 주지 않으므로 서버가 바꿀 수 없다. 버림.
- 시도를 모두 쌓는 로그 표: 화면은 마지막 시도만 쓰고, 데모 DB가 커질 이유가 없다. 주문당 1줄 + `seq`로 충분하다.
- `at`(초)만으로 같은 시도 구분: 같은 초에 두 번 찍으면 두 번째를 놓친다. `seq`를 둔다.
- 60초 판단을 서버 시각(`at`)으로: 서버·브라우저 시계가 다를 수 있어 화면이 `issued`를 처음 본 시각부터 잰다.

## 결과

- 휴대폰으로 찍은 결제가 서버에서 막히면 가게 PC 화면에 이유가 바로 뜬다. 촬영 중 실수(잔액·SOL·만료·터널 없음)를 그 자리에서 알 수 있다.
- `DEMO_SKIP_PRECHECK=true`에서 "결제 시도 (거절 확인용)"도 `POST /api/pay`를 부르므로 `issued`로 기록된다. 그 주문이 `pending`이면 가게 화면에 "승인을 기다리는 중"과 60초 뒤 팝업이 뜰 수 있다 (거절 장면 촬영 때 가게 화면을 같이 찍지 않거나 팝업을 닫는다).
- 공개 API에 손님 지갑의 줄인 주소와 잔액 숫자가 보인다. 데모 지갑만 쓰는 시연에서는 문제 없지만, 실서비스에서는 가게 인증 뒤에만 보여야 한다 — **검토 필요** (후속).
