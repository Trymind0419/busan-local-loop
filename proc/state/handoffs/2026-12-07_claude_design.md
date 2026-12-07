# 2단계 설계 도면 인수인계

- 날짜·에이전트·브랜치: `2026-12-07`~`2026-12-08` · `Claude (Fable 5.2, 마무리 Opus 5.5)` · `claude/design` (작업대: `~/orca/workspaces/solana_proj/design`). 첫 설계 커밋 `13a7c10`, 인수인계 커밋 `7399f7c`, 그 뒤 **보완 커밋**(이 파일의 최신본이 들어간 마지막 커밋)에서 오너 요청서의 빠진 항목을 채우고, 실측으로 틀린 사실을 고치고, 반박 검수에서 확인된 지적을 반영했다.
- 단계: `2. 설계` ([agent_workflow §2.2](../../spec/work-rules/agent_workflow.md), 지시서 [2_claude_design.md](../../plan/orchestration/2_claude_design.md))
- 코드는 쓰지 않았다 (`src/`는 비어 있다). 실측은 모두 저장소 밖 임시 폴더에서 했고 저장소에는 문서만 남겼다.

## 한 것 (바뀐 파일 경로)

설계 문서 (3a·3b가 이 문서만 보고 만든다)

| 파일 | 내용 |
|---|---|
| [`proc/spec/architecture/onchain_program.md`](../../spec/architecture/onchain_program.md) | §0 환경 기준(`Anchor 1.1.2`, `Solana CLI 3.1.10`, `Surfpool 1.9.0`, `Token-2022 (decimals = 0)`, `anchor_spl::token_interface` + `transfer_checked`)과 소스 배치 · §2 PDA 6종 + 토큰 계정 3종의 시드·Rust 타입·`8 + INIT_SPACE`(실측 144/106/101/175/53/58)·환경별 Rent · §3 명령 5개의 인자와 **컴파일 확인한 `#[account(...)]` 블록**, 검사 순서, CPI 순서, `pay` 계정 18개와 거래 크기 **829바이트**(한도 1,232) · §4 `u128` 내림 계산 · §5 `#[error_code]` `6000~6009`와 Anchor·시스템 오류 표 · §8 시드·리셋 스크립트 3개의 입출력 · §9 시연 대응과 별도 검증 숫자 · §10 `.env`·`src/shared/` 규격(IDL, 상수, PDA, 금액 계산, 거래 조립, 배치 파일) · §11 빌드·테스트·배포 절차와 **확인하지 못한 것 목록** |
| [`proc/spec/api/sqlite_schema.md`](../../spec/api/sqlite_schema.md) (신규) | SQLite **DDL**(테이블 8개·인덱스), 시드, API별 읽기/쓰기 |
| [`proc/spec/api/orders.md`](../../spec/api/orders.md) | 주문 생성(`300초`/`3초`)·조회·상태, `order_id` 채번, **`SplitReceiptCard` 영수증 데이터 구조**, QR 주소 3종 |
| [`proc/spec/api/solana_pay.md`](../../spec/api/solana_pay.md) | Transaction Request `GET/POST /api/pay/[orderId]`, 서버가 만드는 거래의 모양, `platform_signer` `partialSign`(= 코스 정보 서명), 변조 불가 원리, **웹 결제 QR 폴백 계약**, 예산 부족 → `?reward=0` 재승인, 지갑 호환 점검 7개 |
| [`proc/spec/api/reads.md`](../../spec/api/reads.md) | `GET /api/config`, 코스 목록·추천(금고 `≥ 3,000` 필터), 가게 성과 리포트(한 문장 요약 + 신규/재방문 온체인 통계), 제작자 예정 수익, 데모 전용 API |
| [`proc/spec/api/README.md`](../../spec/api/README.md) | 공통 규칙, 오류 코드, 서버 설정 |
| [`proc/spec/architecture/diagrams.md`](../../spec/architecture/diagrams.md) | mermaid 8개: 시스템 구성과 온·오프체인 경계(`flowchart TB`), 돈 흐름, 계정 관계, 결제 `sequenceDiagram`(Solana Pay · 웹 QR 폴백 · 예산 부족 재승인), `pay` 검사 `flowchart TD`, 주문·추천 `stateDiagram-v2`, 인출 권한. 맨 위에 "ADR-012 기준 단일 최신 도면" |
| [`ADR-013`](../../spec/decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md) · [`ADR-014`](../../spec/decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md) | 설계 결정 16개 · 17개 (보완분은 "(보완)"·"(실측 보완)" 표시) |

동기화한 명세: `proc/spec/README.md`(문서 설명), `proc/spec/architecture/data_model.md`(논리 모델 ↔ SQLite 대응), `proc/spec/architecture/tech_stack.md`(실측 버전), `proc/spec/architecture/claude_design/README.md`(보드는 모양·흐름만 참고), `proc/spec/decisions/open_questions.md`(Q-28~Q-32), ADR-007·009·010(ADR-012로 대체된 서술 표시), `proc/spec/rules/permission_rules.md`(제작자 자작 결제 = 코스 밖), `proc/spec/work-rules/agent_workflow.md`·`roadmap.md`·`ai_rules.md`(광고비 규칙·명령 5개·테스트 순서·`.env.example` 예외), `proc/spec/nfr/security_compliance.md`(첫 커밋).

### 반박 검수 (2026-12-08)

검수 5관점(온체인 계약·오너 요청서 대조·API 계약·3a 빌드 가능성·낡은 사실)으로 지적 **63건**(관점 사이 중복 포함, 막는 결함 0)을 받고, 관점별 반박 검증 4개가 다시 따졌다(낡은 사실 16건은 grep으로 직접 확인). 결과: **기각 2건**(R3-11·R4-12), 나머지 **61건 반영**(지휘자 수정 범위인 것은 아래 '못 한 것'에 적었다). 가장 큰 것:
- **`reward=0` 광고비 회피 차단**: 코스 결제에서 `reward=0`은 금고 잔액이 필요 광고비보다 적을 때만 받는다. 금고가 충분하면 무시하고 보상 거래를 준다 (`DEMO_SKIP_PRECHECK`와 무관). 프로그램은 이 조건을 검사하지 않는다 — 서버 몫 ([solana_pay §3.1](../../spec/api/solana_pay.md) 6단계, ADR-014 #3, onchain §7)
- `Custom(1)`은 시스템(SOL 부족)과 Token-2022(토큰 부족) 둘 다다 → 로그로 구분 (onchain §5.1)
- `init_config` 선점 위험과 대응(배포 직후 바로 `seed:onchain`), `already in use`가 "항상" 먼저는 아님(타입 검사 3010·3012가 더 먼저), 구 Token 프로그램 `2012`는 `pay`·`withdraw`에서만
- 3a 빌드 세부: `KEYS_DIR` 절대/상대 경로, 시드 민트는 배치 파일 우선, 토큰 분배는 새 ATA에만, `demo:reset`은 `--new-cast`를 명시해야 실행, `localnet:up`은 포그라운드, 저장소 루트 찾기(`.git` 파일), `tx.ts` 함수는 `Promise`
- 3b 화면 세부: 가게·관광객 화면의 지갑 연결, 인출 금액 입력란, `demo_skip_precheck` 설정값, 전송 뒤 60초 확정 대기, 영수증 `course` 판정, `ttl_seconds` 검사 위치, `tamper-attempt`(선택) 규칙

### 1단계 설계 질문(구현 초안 §5) 답
| 질문 | 답 | 근거 |
|---|---|---|
| 1. 정산 대기·포인트 재원 토큰 계정 형태 | **PDA 토큰 계정** (`["creator_token", creator]`, `["point_reserve"]`, 금고도 `["vault_token", merchant]`). 운영자가 `init_config`·`register_creator`에서 만든다. 플랫폼 몫은 플랫폼 지갑 ATA | ADR-013 #1·#2 |
| 2. 재촬영 때 `VisitRecord` 복구 | 프로그램에 리셋 명령 없음. 리허설은 **Surfpool 재시작**, devnet 재촬영은 `3_reset_demo.ts`가 **새 출연진**(가게 A·관광객 2·제작자 키페어 교체, SOL·토큰 지급, `register_creator`, 배치 파일의 주소 교체와 `cast_epoch` 증가, 플랫폼 잔액 기준값 저장) | ADR-013 #9, [onchain_program §8.3](../../spec/architecture/onchain_program.md) |
| 3. `order_id` | `u64` = `max(직전+1, 현재 밀리초×1000)`, 시드에는 `to_le_bytes()` 8바이트, API에서는 문자열 | ADR-013 #8, [orders §1](../../spec/api/orders.md) |
| 4. 낡은 보드와 구분 | `diagrams.md` 맨 위에 명시 (보드의 3,000 상한·재방문 0원·97,000 회수를 쓰지 않음) | ADR-013 #10 |

### 실측으로 바로잡은 것 (첫 커밋의 문서가 틀렸던 곳)

Anchor 1.1.2로 계정 구조체를 컴파일하고 LiteSVM 0.10.0으로 돌려 보고, Surfpool·devnet RPC·Solana Pay 규격·Phantom 문서를 직접 확인했다.

| 틀렸던 것 | 고친 것 |
|---|---|
| "계정 제약은 필드 선언 순서대로 검사된다" | 타입 검사(서명 누락 `3010`·없는 계정 `3012`) → 계정 생성(`init`) → 중복 계정 검사 → 나머지 제약 순서다. 재결제는 다른 제약을 함께 어겨도 `already in use`가 먼저 난다 (타입 검사 오류만 그보다 먼저) |
| Rent `(128 + 크기) × 6,960` | 환경마다 다르다: devnet `2,575`, Surfpool `5,080`, LiteSVM `6,960` lamports/바이트. 어디에도 금액을 상수로 두지 않는다 |
| `pay` 계정 구조체를 그대로 선언 | `Box`로 감싸야 한다. 안 감싸면 스택 초과인데 `anchor build`는 성공한다 |
| `deposit` 금고에 "이미 있으면 가게 일치" 제약 | `has_one`을 달면 첫 예치가 실패한다. 본문에서 확인한다 |
| 가게 본인 결제는 `6004 SelfPayment` | 같은 토큰 계정이 두 자리에 들어가 `2040`이 먼저 난다. 둘 다 같은 뜻으로 다룬다 |
| `init` 토큰 계정에 `token::mint = config.payment_mint` | 컴파일되지 않는다. 계정 필드 `payment_mint`를 쓴다 |
| blockhash 유효 시간 "약 60~90초" | 약 30초 (devnet 실측 약 36초). 거래를 받은 뒤 그 안에 승인해야 한다 |
| Phantom 링크 `phantom.app/ul/browse` | `phantom.com/ul/browse` |
| Solana Pay 규격 주소 `docs.solanapay.com` | 사라졌다. GitHub `solana-foundation/pay`의 `SPEC.md` |
| 규격의 "서명 전 직렬화 → 되읽기" 누락 | 서버 처리 순서에 넣었다 |
| 템플릿의 `anchor-lang = "1.1.2"`가 1.1.2라고 가정 | 1.2.2로 풀린다. `=1.1.2`로 고정한다 |
| `anchor test`로 Surfpool 테스트 | 이 PC에서는 내장 Surfpool이 실패한다. 직접 켜서 배포하고 테스트한다 |

### 끝난 증거 — 검증 표: 시연 1~6 · 별도 검증 3종 ↔ 계정 · 명령 · API · 잔액 변화

읽는 법: **서명** = 거래에 서명하는 지갑, **명령** = `ad_vault` 명령과 인자(`pay`는 `order_id, amount, expires_at, on_course, expect_reward` 순), **API** = 화면이 부르는 서버 API(가게의 예치·인출은 서버를 거치지 않고 지갑이 직접 제출), **잔액·기록 변화** = 그 줄이 끝난 뒤 온체인 값. 시작 상태: 가게 A 지갑 토큰 `100,000`, 가게 B 금고 `50,000`, 지갑1 `40,000`, 지갑2 `20,000`, 나머지 `0` ([onchain_program §8.0](../../spec/architecture/onchain_program.md)). 오류 번호의 뜻은 [onchain_program §5·§5.1](../../spec/architecture/onchain_program.md).

| # | 시연 | 서명 | 명령 (바뀌는 계정) | API 호출 | 잔액·기록 변화 |
|---|---|---|---|---|---|
| 1 | 가게 A 예치 `100,000` | `merchant_a` | `deposit(100,000)` — `MerchantVault_A`·`vault_token_A` 생성 | (지갑 직접 제출) → `GET /api/merchants/merchant-a/dashboard`, `GET /api/courses` | A 지갑 `100,000 → 0`, **A 금고 `0 → 100,000`**, `total_deposited 100,000`. 추천: A(`100,000`)·B(`50,000`) 둘 다 `≥ 3,000`이라 노출 |
| 2 | 지갑1 첫 코스 결제 `30,000` | `tourist_1` + `platform`(공동) | `pay(o1, 30,000, exp, true, true)` — `OrderRecord(o1)`·`VisitRecord(A,지갑1)`·`TouristPoints(지갑1)` 생성 | `PUT /api/tourist/course` → `POST /api/orders` → `GET`·`POST /api/pay/{o1}` → `GET /api/orders/{o1}` | 지갑1 `40,000 → 10,000`, A 수취 `+30,000`(전액), **A 금고 `97,000`**, 광고비 `3,000` = 제작자 `1,200` / 포인트 `600` / 플랫폼 `1,200`, `paid_count 1`(신규), `new_visitors 1` |
| 3-1 | 같은 주문 재결제 | `tourist_1` + `platform` | `pay(o1, …)` 다시 → `OrderRecord(o1)` `init` 실패 | `POST /api/pay/{o1}` → `409 ORDER_ALREADY_PAID` (`DEMO_SKIP_PRECHECK=true`면 거래를 받아 제출 → 시스템 프로그램 `already in use`, `Custom(0)`) | **변화 없음** (A 금고 `97,000`) |
| 3-2 | 금액·가게가 다른 주문 | `tourist_1` (공동 서명이 깨짐) | 인자·계정을 바꾼 `pay` 거래 → 실행 전 서명 검증 실패 | 3a 테스트 또는 `POST /api/demo/tamper-attempt`(선택) | **변화 없음** |
| 3-3 | 만료 주문 (`3초`) | `tourist_1` + `platform` | `pay(o_exp, …)` → `6001 OrderExpired` | `POST /api/orders {ttl_seconds: 3}` → 3초 뒤 `POST /api/pay/{o_exp}` → `410 ORDER_EXPIRED` (스위치를 켜고 10초 이상 기다린 뒤 결제하면 프로그램이 `6001`) | **변화 없음** |
| 4 | 지갑1 재방문 코스 결제 `5,000` | `tourist_1` + `platform` | `pay(o2, 5,000, exp, true, true)` — `OrderRecord(o2)` 생성 | `POST /api/orders` → `POST /api/pay/{o2}` → `GET /api/orders/{o2}` | 지갑1 `10,000 → 5,000`, A 수취 `+5,000`(누적 `35,000`), **A 금고 `96,500`**, 광고비 `500` = `200 / 100 / 200`, 누적 `1,400 / 700 / 1,400`, `paid_count 2`(재방문), `repeat_payments 1` |
| 5-1 | 플랫폼 키 인출 시도 | `platform` (`merchant` 자리) | `withdraw(96,500)` → `has_one` 불일치 → `6006 Unauthorized` | `POST /api/demo/platform-withdraw` | **변화 없음** (A 금고 `96,500`, 플랫폼 몫 `1,400`) |
| 5-2 | 가게 A 인출 | `merchant_a` | `withdraw(96,500)` — 금고 PDA가 서명해 전송 | (지갑 직접 제출) → `GET /api/merchants/merchant-a/dashboard` | **A 금고 `96,500 → 0`**, A 지갑 `35,000 → 131,500`, `total_withdrawn 96,500` |
| 6-1 | 추천 노출 중단 | — | (명령 없음. 서버가 `vault_token_A` 잔액을 읽는다) | `GET /api/courses` | A 금고 `0 < 3,000` → A 숨김, B(`50,000`)만 노출 |
| 6-2 | 가게 A 재충전 | `merchant_a` | `deposit(3,000)` | (지갑 직접 제출) → `GET /api/courses` | **A 금고 `0 → 3,000`** → A 다시 노출 |
| 별도 3 | 지갑2 첫 결제 `10,000` | `tourist_2` + `platform` | `pay(o3, 10,000, exp, true, true)` — `VisitRecord(A,지갑2)`·`TouristPoints(지갑2)` 생성 | `PUT /api/tourist/course` → `POST /api/orders` → `POST /api/pay/{o3}` → `GET /api/orders/{o3}` | 지갑2 `20,000 → 10,000`, A 수취 `+10,000`, **A 금고 `3,000 → 2,000`**, 광고비 `1,000` = `400 / 200 / 400`, `paid_count(A,지갑2) 1`, `new_visitors 2` |
| 별도 1 | 결제 중 예산 부족 `10,000` | ① `merchant_a` ② `tourist_2` + `platform` ③ `tourist_2` + `platform` | ① `withdraw(1,500)` ② `pay(o4, 10,000, exp, true, true)` → `6002 InsufficientVaultBalance` 전체 실패 ③ `pay(o4, 10,000, exp, true, false)` | `POST /api/orders` → `POST /api/pay/{o4}` → (실패 `6002`. 이 순서는 `DEMO_SKIP_PRECHECK=true`일 때다. `false`면 서버가 `409 REWARD_UNAVAILABLE`로 먼저 막고 화면 처리는 같다. `false`에서 `6002`를 보려면 거래를 받은 뒤 약 30초 안에 ①을 한다, [solana_pay §6.1](../../spec/api/solana_pay.md)) → `POST /api/pay/{o4}?reward=0`(금고 `500 < 1,000`이라 받아들임) → `GET /api/orders/{o4}` | ① A 금고 `2,000 → 500` ② **변화 없음**(가게 입금도 되돌림) ③ 지갑2 `10,000 → 0`, A 수취 `+10,000`, 광고비 `0`, A 금고 `500` 유지, `paid_count(A,지갑2) 2` |
| 별도 2 | 코스 밖 결제 `5,000` | `tourist_1` + `platform` | `pay(o5, 5,000, exp, false, false)` | `PUT /api/tourist/course {course_id: null}` → `POST /api/orders` → `POST /api/pay/{o5}` → `GET /api/orders/{o5}` | 지갑1 `5,000 → 0`, A 수취 `+5,000`, 광고비 `0`, `paid_count(A,지갑1) 3` |
| 경계값 | 내림·상한 없음 | — | `math` 단위 테스트 (거래 없음) | — | `12,345 → 1,234 → 493 / 246 / 495`, `50,000 → 5,000 → 2,000 / 1,000 / 2,000` |

- 시연 5까지 끝난 상태 = [seed_data §5](../../spec/FSD/seed_data.md): 지갑1 토큰 `5,000`·포인트 `700`, A 매출 `35,000`·회수 `96,500`·금고 `0`, 제작자 예정 `1,400`, 플랫폼 `1,400`. 보존: 광고비 `3,500 = 1,400 + 700 + 1,400`.
- 별도 검증까지 끝난 상태: A 금고 `500`, 누적 광고비 `4,500`, 제작자 예정 `1,800`, 플랫폼 `1,800`, 포인트 지갑1 `700`·지갑2 `200`(포인트 재원 `900`), 지갑1·지갑2 토큰 `0` ([onchain_program §9.1](../../spec/architecture/onchain_program.md)).
- 별도 1의 ②를 화면에서 보이는 방법 두 가지: [solana_pay §6.1](../../spec/api/solana_pay.md).

## 못 한 것

- **코드 없음** (2단계 규칙). `#[derive(Accounts)]` 블록은 컴파일했지만 **명령 본문은 돌려 보지 않은 설계**다.
- **확인하지 못한 것** — 목록은 [onchain_program §11.4](../../spec/architecture/onchain_program.md)와 [solana_pay §8](../../spec/api/solana_pay.md):
  - `pay` 완성본의 스택과 연산량 (뼈대는 스택 경고 0, `54,000~57,000 CU`)
  - devnet 배포와 민트 발행 (devnet에는 거래를 하나도 보내지 않았다. 배포비 약 `1` SOL은 계산값)
  - 프로그램을 Surfpool·devnet에서 실행 (실행 확인은 LiteSVM뿐)
  - **Phantom 실기기 전부**: Solana Pay QR 스캔, 미리 서명한 거래의 경고 화면, 거래 변경 여부, `signTransaction`
  - JS 묶음(`src/package.json` 한 벌 + 3b의 `workspaces`)과 `@anchor-lang/core` `1.1.2` 고정
- 지시서 [`3a_claude_program.md`](../../plan/orchestration/3a_claude_program.md)·[`3b_claude_web.md`](../../plan/orchestration/3b_claude_web.md)는 내 수정 범위 밖이라 그대로 두었다. 지휘자가 고칠 곳 — **3a**: 등록 경로 `src/program` → `src/anchor src/shared src/scripts src/tests src/package.json src/bun.lock src/tsconfig.json .gitignore .env.example` ('고칠 수 있는 곳'에 저장소 루트의 `.gitignore`·`.env.example` 추가), 명령이 **5개**라는 것, 테스트가 `anchor test`가 아니라 [onchain_program §11.2](../../spec/architecture/onchain_program.md)의 순서(시연 1~6 → 별도 ①~③)라는 것, 끝낼 때 `.keys/`의 `ad_vault-keypair.json`·`payment_mint.json`(리셋했다면 바뀐 출연진 키) 복사 요청. 끝난 증거의 "devnet 시연 2 거래 링크"는 설계와 어긋난다 — 지휘자가 정한다: (가, 권장) 3b의 끝난 증거로 넘긴다, (나) 3a가 devnet에서 시연 1·2를 돌린 뒤 `demo:reset --new-cast`까지 한다. **3b**: 등록 경로 `src/web src/package.json src/bun.lock`(3a 해제 뒤 — `workspaces` 한 줄 추가용), '만들 것' 5(시드 등록 스크립트)는 삭제 — 온체인 시드는 3a 스크립트, DB 시드는 웹 서버 시작 때([sqlite_schema §3](../../spec/api/sqlite_schema.md)), '먼저 읽을 것'에 onchain_program §8·§10·§11 추가. **공통**: `AGENTS.md` 규칙 #11과 3a 지시서의 "`.env*` 커밋 금지"에 "값이 예시뿐인 `.env.example`만 예외"를 더한다 ([ai_rules](../../spec/work-rules/ai_rules.md)와 맞춤). 1단계 구현 초안(`proc/plan/`) 맨 위에 "2단계 설계(onchain_program·api)로 대체됨 — 다른 곳은 설계 문서가 이긴다"를 적는다.
- `CURRENT_STATE.md`는 고치지 않았다 (작업 브랜치 규칙). "남은 설계 선택지" 3개는 ADR-013으로 닫혔으니 병합 뒤 통합 담당이 반영한다.

## 다음 에이전트가 할 일 (1~3개)

1. **통합 담당(지휘자) · 오너**: ADR-013·014를 포함한 이 브랜치의 `main` 병합 허락. 그리고 3a가 막히지 않게 **devnet `platform` 지갑에 2.5 SOL 이상**을 채운다 ([Q-31](../../spec/decisions/open_questions.md)).
2. **3a Claude `claude/program`**: [onchain_program.md](../../spec/architecture/onchain_program.md)대로 만든다. 순서: §11.1 `anchor init` → §3의 계정 구조체를 그대로 옮기고 본문 작성 → §10.2 `src/shared/` → §8 스크립트 → §11.2 필수 테스트 3줄 → §11.3 devnet 배포. 프로그램 키페어를 `.keys/ad_vault-keypair.json`에 보관하고, 끝낼 때 지휘자에게 `.keys/`의 `ad_vault-keypair.json`·`payment_mint.json`(리셋했다면 바뀐 출연진 키도)을 메인 폴더로 복사해 달라고 요청한다 ([onchain_program §11.3](../../spec/architecture/onchain_program.md)). `program:deploy` 직후에는 다른 작업 없이 바로 `seed:onchain`을 돌린다 (`init_config` 선점 방지, onchain §7).
3. **3b Claude `claude/web`** (3a 병합 뒤): API를 만들기 전에 [solana_pay §8](../../spec/api/solana_pay.md)의 Phantom 실기기 점검 7개부터 한다. 결과에 따라 촬영 경로(Solana Pay QR / 웹 결제 QR / 서명 보조)를 정한다 ([Q-30](../../spec/decisions/open_questions.md)).

## 함정·결정 (관련 ADR, 버린 방법)

- **결정**: [ADR-013](../../spec/decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md)(온체인), [ADR-014](../../spec/decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md)(API). 둘 다 "오너 검토 전"으로 적었다. 오너가 특히 볼 곳: 5번째 명령 `register_creator`, 제작자 본인 결제를 코스 밖으로 처리(nfr `[잠정]` 규칙의 단순화: 포인트·플랫폼 몫도 0), 시연 스위치 `DEMO_SKIP_PRECHECK`, 재촬영 때 가게 A·관광객 주소가 바뀌는 리셋 방식, 서버가 먼저 서명하는 순서(ADR-014 #17).
- **주문 약속은 온체인에 없다**: 금액·가게·만료·코스 귀속은 `platform_signer` 공동 서명이 고정한다. 프로그램은 공동 서명자가 `Config.authority`인지만 본다. 키 유출 시 위조 가능(Q-28) → 발표에서 먼저 밝힌다. 금액이 다른 주문은 프로그램 본문이 아니라 공동 서명 검증(런타임)에서 거절된다. settlement_rules §3·§9의 '프로그램이 거절한다' 문구와 발표 문구를 '온체인에서 거절된다'로 맞출지는 오너가 정한다. 화면으로 보이려면 `POST /api/demo/tamper-attempt`(선택)가 필요하고, 없으면 영상에서는 3a 테스트 로그를 보인다.
- **`reward=0`은 서버가 지킨다**: 코스 결제에서 금고가 충분하면 `reward=0`을 무시한다 (광고비 회피 방지). 이 금고 조회는 `DEMO_SKIP_PRECHECK=true`여도 한다 ([solana_pay §3.1](../../spec/api/solana_pay.md) 6단계).
- **devnet 재촬영 리셋은 `demo:reset --new-cast`**: 인자 없이 돌리면 아무것도 하지 않는다 ([onchain_program §8.3](../../spec/architecture/onchain_program.md)).
- **재결제 거절은 시스템 오류다**: `OrderRecord` `init` 실패는 시스템 프로그램 `Custom(0)` + 로그 `Allocate: account … already in use`로 나온다. `Custom(0)`만 보지 말고 로그 문구와 `order_record` 주소로 번역한다.
- **`anchor build`가 성공해도 믿지 않는다**: 스택 초과(`Stack offset`)와 프로그램 주소 불일치(`Program ID mismatch`)는 경고만 내고 종료 코드 0이다. 빌드 출력을 검사한다. `anchor keys sync`는 소스의 주소를 바꾸므로 실행하지 않는다.
- **`/tmp`에서 Anchor를 빌드하지 않는다**: 7.7GB tmpfs라 `target/` 두 개면 가득 찬다 (검증 중 실제로 가득 찼다).
- **Rent·수수료 금액을 상수로 두지 않는다**: devnet은 Surfpool의 절반쯤이다. 테스트는 lamports를 비교하지 않는다.
- **거래를 받은 뒤 약 30초 안에 승인**: 미리 서명한 거래는 지갑이 blockhash를 못 바꾼다. 늦으면 POST부터 다시.
- **만료 시연은 체인 시각 기준**: 프로그램은 서버 시계가 아니라 `Clock`으로 비교한다. devnet에서 3초 주문은 10초 이상 기다렸다 결제한다.
- **`withdraw`의 `Unauthorized`**: 시드를 `merchant.key()`가 아니라 저장된 `merchant_vault.merchant`로 검사하고 `has_one = merchant @ Unauthorized`를 건다 (실측 `6006`). 한 필드 안에서 시드가 `has_one`보다 먼저 검사되기 때문이다.
- **실패 거래 섞임**: `getSignaturesForAddress(order_record)`에는 실패한 거래도 들어 있다. `err == null`만 남기고 `pay` 명령을 확인해 결제 서명을 고른다 ([orders §3.1](../../spec/api/orders.md)).
- **웹 경로는 `signTransaction` + 화면이 직접 전송**해야 `6002`를 받아 "보상 없음" 배너로 바꿀 수 있다.
- **별도 검증 숫자**: 시드 토큰(지갑1 40,000·지갑2 20,000) 안에서 끝까지 돌도록 순서를 정했다 — 시연 6 재충전은 정확히 `3,000`, 그다음 ① 지갑2 10,000 보상 → ② 지갑2 10,000 + A가 `withdraw(1,500)` → `6002` → 무보상 → ③ 지갑1 5,000 코스 밖 ([onchain_program §9.1](../../spec/architecture/onchain_program.md)).
- **버린 방법**: 정산 대기·포인트 재원을 ATA로, `pay` 안에서 `CreatorEscrow` `init_if_needed`, 주문 온체인 선등록(`create_order`), 리셋 명령·`VisitRecord` 닫기, 시드에 `demo_epoch`, `order_id` `AUTOINCREMENT`, `dup`으로 `2040` 끄기, Rust 테스트만 쓰기, Anchor 워크스페이스를 저장소 루트에 두기, QR 링크에 코스 넣기, 예산 부족 때 서버가 몰래 무보상 거래로 바꾸기 (이유는 ADR-013·014 "대안").

## 확인 방법 (실행할 명령, 기대 결과)

```bash
# 1) 이 브랜치가 고친 파일 — proc/ 아래 문서뿐이어야 한다 (src/ 없음)
git diff --stat main...claude/design
git diff --name-only main...claude/design | grep -v '^proc/' ; echo "proc 밖 변경: 위에 아무 줄도 없어야 한다"

# 2) 도면 8개
grep -c '```mermaid' proc/spec/architecture/diagrams.md        # 8

# 3) 금지 숫자·낡은 사실이 남지 않았는지
grep -rn 'min(.*3000\|min(.*3,000' proc/spec/architecture proc/spec/api          # 없음
grep -rn 'docs.solanapay.com/spec\|phantom.app/ul' proc/spec/api proc/spec/architecture   # 없음

# 4) 계정 크기 검산 (8 + 필드 합)
python3 -c "print(8+32*4+2*3+1*2, 8+32+8*8+2, 8+32*2+4+8*3+1, 8+32*3+8*8+4+3, 8+32+8+4+1, 8+32+8*2+2)"   # 144 106 101 175 53 58
```

- mermaid 8개는 `mermaid@11.4.1`의 `mermaid.parse()`(jsdom)로 모두 통과했다 (2026-12-08 반박 검수 반영 뒤 다시 확인).
- 바뀐 문서 22개(이 파일 포함)의 상대 링크와 `onchain_program §번호` 참조를 파이썬으로 검사해 깨진 것 `0`.
- 숫자 검산: `30,000 → 3,000(1,200/600/1,200)`, `5,000 → 500(200/100/200)`, `12,345 → 1,234(493/246/495)`, `50,000 → 5,000(2,000/1,000/2,000)`, 금고 `100,000 → 97,000 → 96,500 → 0`, 누적 `1,400 / 700 / 1,400`, §9.1 끝 상태 금고 `500`·누적 광고비 `4,500`.
- 실측 근거(컴파일한 뼈대, LiteSVM·Surfpool 실행 기록, 규격 원문)는 세션 임시 폴더에 있었고 저장소에는 넣지 않았다. 결과만 문서에 "실측"으로 적었다.
