# API 설계 — 참여형 경제 (Next.js 서버)

> 2026-12-07 2단계 설계 (Claude). 3b단계(웹 개발)가 이 문서만 보고 `src/web/src/app/api/*`를 만든다. 온체인 규칙은 [onchain_program.md](../architecture/onchain_program.md)가 기준이다. 서버는 **돈의 규칙을 정하지 않는다**: 코스 귀속을 확인해 공동 서명하고, 화면용 조회를 모아 줄 뿐이다. 결제 성공·잔액·포인트·예정 수익은 항상 온체인을 읽어 보여준다.

## 1. 문서 구성

| 문서 | 내용 |
|---|---|
| [orders.md](orders.md) | 주문 생성·조회 API, 주문 ID 채번, 주문 상태 |
| [solana_pay.md](solana_pay.md) | Solana Pay transaction request(GET/POST) 계약, 서버의 코스 정보 서명(공동 서명) 형식, 웹 QR 폴백 |
| [reads.md](reads.md) | 화면 설정, 코스 선택·코스 목록/추천·가게 목록/대시보드(성과 리포트)·제작자 수익·관광객 요약, 데모 전용 API |
| [sqlite_schema.md](sqlite_schema.md) | SQLite 물리 스키마(DDL)·시드·API별 읽기/쓰기 테이블 |

## 2. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 형식 | JSON(UTF-8). 날짜·시각은 Unix 초(`number`). **큰 정수(`order_id`)는 문자열**, 토큰 금액은 `number`(원 단위 정수, 안전 정수 범위 안) |
| 주소 | 지갑·계정은 base58 문자열 |
| 성공 | `200`/`201` + 본문. Solana Pay `pay` 엔드포인트만 [solana_pay §2·§3](solana_pay.md)의 별도 형식 |
| 오류 | HTTP 4xx/5xx + `{"error":{"code":"ORDER_EXPIRED","message":"사람이 읽을 문장","details":{...}}}` |
| Solana Pay 오류 | 지갑이 `message`를 보여줄 수 있으므로 `{"message":"...","code":"ORDER_EXPIRED"}` (둘 다 담는다. `message`는 80자 이내). [solana_pay §7](solana_pay.md) |
| 인증 | **데모는 로그인이 없다.** 가게 화면은 `merchant_id`로 구분하고 예치·인출은 가게 지갑이 직접 서명한다. 서버 API가 돈을 움직일 수 있는 것은 `pay` 공동 서명뿐이며, 그것도 DB 주문과 일치할 때만 한다 |
| CORS | Solana Pay 규격은 CORS를 요구하지 않는다. 브라우저 기반 지갑에 대비해 `/api/pay/*`에만 `Access-Control-Allow-Origin: *`와 `OPTIONS` 응답을 붙여 둔다 (선택) |
| 캐시 | 금고 잔액·주문 상태는 캐시하지 않는다(최대 2초). 시연 6의 노출 변화가 바로 보여야 한다 |
| 클러스터 | `SOLANA_RPC_URL`(devnet 또는 Surfpool). Explorer 링크는 `https://explorer.solana.com/tx/<sig>?cluster=devnet` (Surfpool이면 커스텀 클러스터 URL) |

### 2.1 오류 코드

| 코드 | HTTP | 뜻 |
|---|---:|---|
| `INVALID_REQUEST` | 400 | 본문·파라미터 형식 오류 (`details.field`) |
| `MERCHANT_NOT_FOUND` | 404 | 등록되지 않은 가게 |
| `ORDER_NOT_FOUND` | 404 | 없는 주문 |
| `ORDER_ALREADY_PAID` | 409 | 이미 결제된 주문 (재결제 거절) |
| `ORDER_EXPIRED` | 410 | 만료된 주문 |
| `VAULT_NOT_FOUND` | 409 | 가게 금고가 아직 없음(예치 전) — 주문을 만들 수 없다 |
| `REWARD_UNAVAILABLE` | 409 | 지금 금고 잔액으로는 보상이 불가능 (`details.required_ad_fee`, `details.vault_balance`, `details.no_reward_url`). 보상 없는 결제 안내용 |
| `SELF_PAYMENT` | 409 | 결제하려는 지갑이 그 주문의 가게 지갑이다 |
| `NO_TOKEN_ACCOUNT` | 409 | 관광객 결제 토큰 계정(ATA)이 없음 |
| `INSUFFICIENT_TOKEN` | 409 | 결제 토큰 잔액 부족 |
| `INSUFFICIENT_SOL` | 409 | 수수료·Rent용 devnet SOL 부족 (`details.required_lamports`) |
| `COURSE_NOT_FOUND` | 404 | |
| `RPC_ERROR` | 502 | 솔라나 RPC 실패 |
| `INTERNAL` | 500 | |

온체인 실패는 서버 코드가 아니라 **프로그램 오류 코드**로 화면에 전달한다: [onchain_program §5](../architecture/onchain_program.md)의 `6001 OrderExpired`, `6002 InsufficientVaultBalance` 등과 §5.1의 Anchor·시스템 오류(`already in use`, `2040` 등). 화면은 `6002`를 "광고 예산 부족 — 보상 없음"으로 바꿔 보여주고 [solana_pay.md](solana_pay.md) §6의 재승인 흐름으로 보낸다.

## 3. 서버 설정

환경변수(`.env`)와 공용 설정 파일의 규격은 [onchain_program §10](../architecture/onchain_program.md) 한 곳에 있다 (스크립트와 웹이 같은 것을 읽는다). 웹 서버가 쓰는 것만 추리면:

| 무엇 | 어디서 | 비고 |
|---|---|---|
| 클러스터·RPC | `.env`의 `SOLANA_CLUSTER`, `SOLANA_RPC_URL` | devnet 또는 Surfpool |
| 프로그램 주소 | `src/shared/idl/ad_vault.json`의 `address` | `.env`에 두지 않는다 |
| 민트·가게·제작자 주소 | 배치 파일 `src/shared/deployments/<cluster>.json` | 스크립트가 쓴다. 서버는 시작할 때 읽어 DB를 시드한다 |
| 공동 서명 키 | `.env`의 `PLATFORM_KEYPAIR_PATH` (기본 `.keys/platform.json`) | 서버 밖으로 내보내지 않는다. 브라우저 번들에 들어가면 안 된다 |
| 공개 주소 | `PUBLIC_BASE_URL` | Solana Pay 링크·아이콘 절대 주소 (휴대폰이 접속하는 HTTPS 터널) |
| 규칙 값 | `MIN_RECOMMEND_BALANCE=3000`, `ORDER_TTL_DEFAULT=300`, `ORDER_TTL_TEST=3` | `[잠정]` 설정값 |
| 시연 스위치 | `DEMO_MODE`, `DEMO_SKIP_PRECHECK` | [ADR-014](../decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md). `DEMO_SKIP_PRECHECK=true`면 `pay` POST가 **이미 결제됨·만료·금고 예산** 사전 검사를 건너뛰어 프로그램의 거절(`already in use`, `6001`, `6002`)을 그대로 보인다 ([solana_pay §3.1](solana_pay.md)) |
| DB 파일 | `SQLITE_PATH` (기본 `data/demo.sqlite`) | |

웹 포트는 `source .ports.env.local` 뒤 `APP_PORT`를 쓴다.

## 4. SQLite (`data/demo.sqlite`)

결제 결과의 기준이 아니다. 화면용 메타데이터, 결제 전 주문, 코스 선택, 서명 기록, 온체인 값의 캐시만 둔다. **테이블 정의(DDL)·시드·API별 사용 테이블은 [sqlite_schema.md](sqlite_schema.md).**

| 테이블 | 한 줄 설명 |
|---|---|
| `merchants`, `creators`, `courses`, `course_stops` | 화면용 메타데이터와 온체인 주소 (서버 시작 때 배치 파일로 시드) |
| `orders` | 주문(결제 전 약속) + 결제 뒤 온체인 영수증 캐시. `status`는 `pending`/`paid`만 저장 |
| `course_selections` | 관광객 지갑 ↔ 선택한 코스 (1시간) |
| `order_attestations` | 공동 서명 기록 (감사용) |
| `settings` | `schema_version`, `last_order_id`, `cluster`, `cast_epoch`, `platform_baseline` |

## 5. 시드 값

| 항목 | 값 |
|---|---|
| 코스 | `gwangan-ocean-view` — "광안리 로컬 오션뷰 코스", 제작자 `creator-1`(`.keys/creator.json`) |
| 가게 | `merchant-a` "광안리 파도 카페"(식음료, `merchant_a.json`), `merchant-b` "광안리 등대 소품샵"(여가·기념품, `merchant_b.json`) |
| 코스 정류장 | 1 `merchant-a` → 2 `merchant-b` |
| 수취 토큰 계정 | 각 가게 지갑의 결제 토큰 ATA (Token-2022 기준으로 계산) |
| 주소 | 손으로 적지 않는다. 배치 파일 + `src/shared/pda.ts` ([sqlite_schema §3](sqlite_schema.md)) |
