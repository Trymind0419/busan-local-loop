# ADR-014 결제 요청 API — 코스 선택 연결 · `reward=0` · 사전 검사 · 시연 스위치

- 상태: **Accepted** (2026-12-07, 2단계 설계 Claude. 오너 검토 전 — 병합 허락이 곧 승인이다)
- 근거: [PRD §3·§5](../prd_hackathon.md), [ADR-012](ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md), [ADR-013](ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md)
- 반영 문서: [api/README.md](../api/README.md), [api/solana_pay.md](../api/solana_pay.md), [api/orders.md](../api/orders.md), [api/reads.md](../api/reads.md), [api/sqlite_schema.md](../api/sqlite_schema.md)

## 컨텍스트

가게의 주문 QR은 관광객이 누구인지 모른 채 만들어진다. 그런데 Solana Pay transaction request의 POST는 지갑 주소(`account`) 하나만 보낸다. 서버는 이 요청만으로 "관광객이 고른 코스에 이 가게가 있는가"(`on_course`)와 "보상 있는 거래인가"(`expect_reward`)를 정해 공동 서명해야 한다. 또 PRD 시연 3과 별도 검증 1은 **프로그램이** 재결제·만료·예산 부족을 거절하는 것을 보여야 하는데, 서버가 미리 막으면 프로그램의 거절이 화면에 드러나지 않는다.

## 결정

| # | 항목 | 결정 |
|--:|---|---|
| 1 | **코스 선택 = 지갑에 연결** | 관광객 화면이 `PUT /api/tourist/course {wallet, course_id}`로 선택을 서버에 남긴다(1시간 유효). POST의 `account`로 그 선택을 찾아 `on_course`를 정한다. 데모에서는 지갑 서명 확인을 하지 않는다 |
| 2 | **두 QR, 한 엔드포인트** | Solana Pay QR(`solana:https://…/api/pay/{id}`)과 웹 결제 QR(`https://…/tourist/pay/{id}`)은 같은 `POST /api/pay/{id}`로 같은 거래를 받는다 |
| 3 | **보상 없는 재승인 = `?reward=0`** | 같은 주문에 `reward=0`을 붙여 POST하면, 코스 밖이거나 금고 잔액이 필요 광고비보다 적을 때 `expect_reward=false` 거래가 나온다 (금고가 충분하면 무시하고 보상 거래를 준다 — 광고비 회피 방지). 온체인 실패는 `OrderRecord` 생성까지 되돌리므로 같은 `order_id`로 다시 결제할 수 있다 |
| 4 | **서버 사전 검사** | 거래를 만들기 전에 이미 결제됨·만료·토큰/SOL 잔액·금고 예산을 읽어 친절한 오류(`ORDER_ALREADY_PAID`, `ORDER_EXPIRED`, `REWARD_UNAVAILABLE` 등)를 준다. 사전 검사는 편의일 뿐이고 **최종 판정은 프로그램**이다 |
| 5 | **시연 스위치 `DEMO_SKIP_PRECHECK`** | `true`면 이미 결제됨·만료·금고 예산 사전 검사를 건너뛰고 거래를 그대로 만든다 → 프로그램의 `already in use`·`6001`·`6002` 거절을 devnet에서 그대로 보인다. 기본값 `false`. 토큰·SOL 검사는 항상 한다 |
| 6 | **웹 경로는 `signTransaction` + 화면이 전송** | 웹 결제 화면은 지갑에게 서명만 받고 `sendRawTransaction`(preflight 켬)을 직접 불러 프로그램 오류 코드를 받는다. 그래야 `6002`를 "광고 예산 부족 — 보상 없음" 배너로 바꿀 수 있다 |
| 7 | **성공 표시는 온체인 확인 뒤** | `GET /api/orders/{id}`가 `OrderRecord` PDA를 읽어 결제를 확인한다(Phantom이 직접 보낸 거래도 확인된다). 거래 서명은 그 주소의 서명 목록에서 실패 거래를 빼고 찾는다 |
| 8 | **주문 상태** | DB에는 `pending`/`paid`만 저장하고 `expired`는 시각으로 계산한다. 온체인 실패는 주문 상태를 바꾸지 않는다 |
| 9 | **주문 금액 범위** | `1,000 ≤ amount ≤ 10,000,000`, 만료는 `300`초 또는 `3`초만 받는다 (데모 제한) |
| 10 | **인증 없음 (데모)** | 로그인이 없다. 서버가 돈을 움직일 수 있는 길은 DB 주문과 일치하는 `pay` 공동 서명뿐이다. 데모 전용 API(`/api/demo/*`)는 `DEMO_MODE=true`일 때만 켜진다 |
| 11 | **영수증 = `SplitReceiptCard` 한 구조 (보완)** | `GET /api/orders/{id}`의 `receipt`를 가게·관광객 화면이 같이 쓴다. 값은 온체인 `OrderRecord`에서 읽고, **그 결제 직후 금고 잔액**은 결제 거래의 `postTokenBalances`에서 읽는다 (지금 잔액을 쓰지 않는다). 거래 서명을 아직 못 찾았으면 링크 없이 먼저 보여 주고 다음 조회 때 채운다 ([orders §3.2](../api/orders.md)) |
| 12 | **DB 물리 스키마 (보완)** | [sqlite_schema.md](../api/sqlite_schema.md)의 DDL. `order_id`는 `TEXT`, 주문 행에 생성 시점의 가게 지갑·수취 계정·민트를 함께 저장해 공동 서명 직전 비교의 기준으로 쓴다. 금고 잔액·포인트·예정 수익·방문 횟수는 저장하지 않는다 |
| 13 | **화면 공개 설정 `GET /api/config` (보완)** | 브라우저가 RPC 주소·프로그램·민트·Explorer 링크 틀을 여기서 읽는다. 비밀은 담지 않는다. 가게 A/B 전환은 `GET /api/merchants` + 주소의 `?m=` ([reads §0·§3](../api/reads.md)) |
| 14 | **승인 시간 약 30초 · 서명 전 되읽기 (실측 보완)** | blockhash는 150블록(약 30초, devnet 실측 약 36초) 동안만 유효하고, 서버가 미리 서명한 거래는 지갑이 blockhash를 갱신할 수 없다. 늦으면 POST부터 다시 한다. 서버는 서명하기 전에 거래를 직렬화해 되읽는다 (Solana Pay 규격 필수) ([solana_pay §3.1·§4](../api/solana_pay.md)) |
| 15 | **웹 결제 QR에 "Phantom 바로 열기" 주소 (보완)** | 주문 응답에 `phantom_browse_url`(`https://phantom.com/ul/browse/…`)을 더하고 웹 결제 탭에서 먼저 보여 준다. 카메라로 읽으면 Phantom 인앱 브라우저에서 웹 결제 화면이 바로 열린다 (Phantom 문서의 용도. 실기기 확인 전) ([solana_pay §1](../api/solana_pay.md)) |
| 16 | **가게 본인 결제 사전 거절 `SELF_PAYMENT` (보완)** | `account`가 그 주문의 가게 지갑이면 거래를 만들지 않는다. 프로그램도 `2040`/`6004`로 막는다 ([ADR-013](ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md) #13) |
| 17 | **공동 서명 순서는 그대로, 경고는 실기기로 확인 (보완)** | Phantom 문서는 서명자가 여럿인 거래에 경고가 뜰 수 있다고 하고 "지갑이 먼저 서명"을 권한다. 데모는 **서버가 먼저 서명**(Solana Pay 규격의 부분 서명 방식 — QR 경로에서는 다른 방법이 없다)을 유지한다. 3b가 실기기에서 경고와 거래 변경 여부를 확인하고, 문제가 있으면 [open_questions Q-30](open_questions.md)의 순서로 대응한다 |

## 대안

- **QR 링크에 코스를 넣기 (`?course=`)**: 가게 QR은 관광객을 모르고 만들어지므로 코스를 넣을 수 없다. 버렸다.
- **예산 부족이면 서버가 알아서 보상 없는 거래로 바꿔 주기**: 지갑의 `message`만으로는 관광객이 "보상 없음"을 확실히 봤다고 말하기 어렵고, PRD의 "보상 거래는 전체 실패 → 새로 승인" 흐름이 사라진다. 버렸다.
- **사전 검사를 아예 없애기**: 프로그램 거절은 잘 보이지만 일반 사용 흐름에서 이유 모를 지갑 오류가 늘어난다. 스위치로 나눴다.
- **코스 선택에 지갑 서명(`signMessage`) 요구**: 안전하지만 휴대폰에서 승인 창이 한 번 더 뜬다. 실서비스 과제로 남긴다 ([open_questions Q-29](open_questions.md)).

## 결과

- 3b(웹)는 [api/](../api/README.md)의 엔드포인트와 [features §4](../FSD/features.md) 화면을 그대로 만든다.
- 발표에서 밝힐 한계: 코스 선택 연결에 지갑 서명이 없다, 플랫폼 키가 주문 약속의 근거다 ([solana_pay §5.2](../api/solana_pay.md)).
- Phantom 실기기 동작은 확인하지 못했다. 3b의 첫 작업이 [solana_pay §8](../api/solana_pay.md)의 점검 7개다.
