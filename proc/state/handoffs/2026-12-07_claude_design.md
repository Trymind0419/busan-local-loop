# 2단계 설계 도면 인수인계

- 날짜·에이전트·브랜치: `2026-12-07` · `Claude (Opus 5.5)` · `claude/design` (작업대: `~/orca/workspaces/solana_proj/design`, 설계 커밋 `13a7c10`)
- 단계: `2. 설계` ([agent_workflow §2.2](../../spec/work-rules/agent_workflow.md), 지시서 [2_claude_design.md](../../plan/orchestration/2_claude_design.md))

## 한 것 (바뀐 파일 경로)

새로 만든 설계 문서
- [`proc/spec/architecture/onchain_program.md`](../../spec/architecture/onchain_program.md): `ad_vault` 계정(PDA 6종·토큰 계정 3종의 시드·필드·바이트 크기·Rent), 명령 5개(`init_config`·`register_creator`·`deposit`·`pay`·`withdraw`)의 인자·서명자·검사 순서·토큰 이동, 오류 코드 `6000~6009`, 광고비 계산(`floor(결제액×10%)`, 건당 상한 없음, 첫 방문·재방문 동일, 40/20/40·내림·잔여 플랫폼), 거래 크기(약 830B), 보안 메모, 시드 순서, 시연·별도 검증 대응표와 **별도 검증 권장 순서·숫자(§9.1)**
- [`proc/spec/api/`](../../spec/api/README.md): `README.md`(공통 규칙·오류 코드·환경변수·SQLite 테이블·시드 ID), `orders.md`(주문 생성·조회, `order_id` 채번, 온체인 동기화), `solana_pay.md`(transaction request GET/POST 계약, 거래 모양, **서버의 코스 정보 서명 = 거래 공동 서명** 형식, 예산 부족 재승인 흐름), `reads.md`(코스 선택·추천·대시보드·제작자·관광객 요약·데모 API)
- [`proc/spec/architecture/diagrams.md`](../../spec/architecture/diagrams.md): 구성도, 결제 1건 돈 흐름, 계정 관계, 결제 거래 순서도, `pay` 검사 순서, 주문 상태 전이, 추천 노출 상태 전이, 인출 권한 (mermaid 8개). 맨 위에 "ADR-012 기준 단일 최신 도면" 명시
- [`ADR-013`](../../spec/decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md): 토큰 계정 형태, `register_creator`, 주문 약속 = 공동 서명, `withdraw(amount)`, `SelfPayment`, 온체인 성과 카운터, 리셋, `order_id`
- [`ADR-014`](../../spec/decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md): 코스 선택을 지갑에 연결, 두 QR 한 엔드포인트, `?reward=0`, 서버 사전 검사 + `DEMO_SKIP_PRECHECK`, 웹 경로 `signTransaction`

고친 명세 (결정에 맞춰 동기화)
- `proc/spec/README.md`(결정 현황 2줄, 문서 목록), `proc/spec/architecture/data_model.md`(§3 경계표, 주문 상태), `proc/spec/decisions/open_questions.md`(Q-28·Q-29 추가), `proc/spec/nfr/security_compliance.md`(§1 자작극·공동 서명 한계)

### 1단계 설계 질문(구현 초안 §5) 답
| 질문 | 답 | 근거 |
|---|---|---|
| 1. 정산 대기·포인트 재원 토큰 계정 형태 | **PDA 토큰 계정** (`["creator_token", creator]`, `["point_reserve"]`, 금고도 `["vault_token", merchant]`). 운영자가 `init_config`·`register_creator`에서 만든다. 플랫폼 몫은 플랫폼 지갑 ATA | ADR-013 #1·#2 |
| 2. 재촬영 때 `VisitRecord` 복구 | 프로그램에 리셋 명령 없음. 리허설은 **Surfpool 재시작**, devnet 재촬영은 `3_reset_demo.ts`가 **새 출연진**(가게 A·관광객 2·제작자 키페어 교체, SOL·토큰 지급, `register_creator`, SQLite 주소 교체, 플랫폼 잔액 기준값 저장) | ADR-013 #9 |
| 3. `order_id` | `u64` = `max(직전+1, 현재 밀리초×1000)`, API에서는 문자열 | ADR-013 #8, [orders §1](../../spec/api/orders.md) |
| 4. 낡은 보드와 구분 | `diagrams.md` 맨 위에 명시 (보드의 3,000 상한·재방문 0원·97,000 회수를 쓰지 않음) | ADR-013 #10 |

### 끝난 증거 — seed_data §4 시연 1~6 ↔ 계정·명령 (한 줄씩)
1. **시연 1 예치 100,000**: 가게 A 서명 `deposit(100,000)` → `MerchantVault_A`·`vault_token_A` 생성, 잔액 `100,000` → `GET /api/courses`가 잔액 `≥ 3,000`으로 A·B 노출.
2. **시연 2 첫 코스 결제 30,000**: `POST /api/orders` → `POST /api/pay/{id}`(지갑의 코스 선택으로 `on_course=true`, `expect_reward=true`, 공동 서명) → `pay`: A 수취 `+30,000`, `vault_token_A 97,000`, `creator_token +1,200`, `point_reserve_token +600`·`TouristPoints 600`, `platform_token +1,200`, `VisitRecord.paid_count 1`, `OrderRecord(visit_seq 1)`.
3. **시연 3 재결제·변조·만료 거절**: 같은 `order_id`의 `pay` → `OrderRecord` `init` 실패(`already in use`), 인자·계정 변조 → 공동 서명 검증 실패, `3초` 주문 → `6001 OrderExpired`. 어느 경우든 거래 전체 되돌림으로 잔액·카운터 불변.
4. **시연 4 재방문 코스 결제 5,000**: 새 주문 `pay(…, true, true)` → 광고비 `500`(`200/100/200`), `vault_token_A 96,500`, `paid_count 2`·`repeat_payments 1`, 누적 `CreatorEscrow 1,400`·`TouristPoints 700`·플랫폼 `1,400`.
5. **시연 5 인출 권한**: 플랫폼 키 서명 `withdraw(96,500)` → `has_one = merchant`에서 `6006 Unauthorized`(`96,500` 유지) → 가게 A 서명 `withdraw(96,500)` → 금고 `0`.
6. **시연 6 추천 노출**: 서버가 `vault_token_A` 잔액 `0 < 3,000`을 읽어 A 숨김(B `50,000` 유지) → A `deposit(3,000)` → `≥ 3,000`이라 A 재노출.
- **별도 1 예산 부족**: `pay(…, true, true)`가 `vault < ad_fee`로 `6002 InsufficientVaultBalance` 전체 실패 → 같은 주문 `POST /api/pay/{id}?reward=0` → `pay(…, true, false)` 가게 전액, 광고비 `0`, `paid_count +1`.
- **별도 2 코스 밖**: 코스 해제 → `pay(…, false, false)` → 광고비 `0`, `paid_count +1`.
- **별도 3 지갑2**: 지갑2의 `pay(…, true, true)` → `VisitRecord(A, 지갑2).paid_count 1`, `new_visitors +1`.
- **경계값**: `math` 단위 테스트 `12,345 → 1,234 → 493/246/495`, `50,000 → 5,000`(상한 없음).

## 못 한 것
- 코드 없음 (2단계 규칙). Rust·TS 문법은 의사 표기다.
- **추정치, 3a가 실측해 고칠 것**: 거래 크기(약 830B), Rent(첫 결제 약 0.005 SOL), CU(기본 200,000 안이라고 가정해 `ComputeBudget` 명령을 넣지 않음).
- **확인 안 한 것**: Phantom(devnet)이 Solana Pay transaction request QR을 열고 부분 서명 거래를 고치지 않고 서명하는지, Phantom 유니버설 링크(`phantom.app/ul/browse/…`)가 웹 QR에서 동작하는지. 3b의 첫 작업이다 ([solana_pay §8](../../spec/api/solana_pay.md)).
- Anchor 1.1.2 세부(`init_if_needed` feature 이름, `token::token_program` 제약 표기, `emit!`)는 확인하지 않았다. 3a가 `anchor init` 템플릿 기준으로 맞춘다.
- 지시서 [`3a_claude_program.md`](../../plan/orchestration/3a_claude_program.md)는 내 수정 범위 밖이라 그대로 두었다. 3a는 명령이 **5개**(`register_creator` 추가)임을 `onchain_program.md`에서 읽는다. 지휘자가 지시서에 한 줄 덧붙이면 더 안전하다.
- `CURRENT_STATE.md`의 "남은 설계 선택지" 3개는 ADR-013으로 닫혔다. 병합 뒤 통합 담당이 반영한다.

## 다음 에이전트가 할 일 (1~3개)
1. **통합 담당(지휘자)**: 오너에게 ADR-013·014를 포함한 이 브랜치의 `main` 병합 허락을 받는다. 병합 뒤 `CURRENT_STATE.md`의 "남은 설계 선택지"를 ADR-013 답으로 바꾼다.
2. **3a Claude `claude/program`**: [onchain_program.md](../../spec/architecture/onchain_program.md)대로 `ad_vault`(명령 5개)를 만들고, Surfpool 테스트를 §9(시연 1~6) → §9.1(별도 검증 ①~③) 한 시나리오 + `math` 경계값 + 거래 크기(≤ 1,100B 단언)로 돌린 뒤 devnet 배포. 시드 순서는 §8.
3. **3b Claude `claude/web`** (3a 병합 뒤): [api/](../../spec/api/README.md)대로 API를 만들기 전에 Phantom devnet QR 호환부터 30분 안에 확인한다.

## 함정·결정 (관련 ADR, 버린 방법)
- **결정**: [ADR-013](../../spec/decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md)(온체인), [ADR-014](../../spec/decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md)(API). 둘 다 "오너 검토 전"으로 적었다. 오너가 특히 볼 곳: 5번째 명령 `register_creator`, 제작자 본인 결제를 코스 밖으로 처리(nfr `[잠정]` 규칙의 단순화: 포인트·플랫폼 몫도 0), 시연 스위치 `DEMO_SKIP_PRECHECK`, 재촬영 때 가게 A·관광객 주소가 바뀌는 리셋 방식.
- **주문 약속은 온체인에 없다**: 금액·가게·만료·코스 귀속은 `platform_signer` 공동 서명이 고정한다. 프로그램은 공동 서명자가 `Config.authority`인지만 본다. 키 유출 시 위조 가능(Q-28) → 발표에서 먼저 밝힌다.
- **재결제 거절은 시스템 오류다**: `OrderRecord` `init` 실패는 `already in use`(System Program custom `0x0`)로 나온다. 프로그램 고유 코드가 아니므로 화면·테스트가 따로 번역한다.
- **`withdraw`의 `Unauthorized`가 나오려면**: `merchant_vault` 시드를 `merchant.key()`가 아니라 저장된 `merchant_vault.merchant`로 검사하고 `has_one = merchant @ Unauthorized`를 건다. 그렇지 않으면 `ConstraintSeeds`로 떨어진다. 필드 선언 순서 = 검사 순서.
- **실패 거래 섞임**: `getSignaturesForAddress(order_record)`에는 실패한 거래도 들어 있다. `err == null`만 남기고 `pay` 명령을 확인해 결제 서명을 고른다 ([orders §3.1](../../spec/api/orders.md)).
- **웹 경로는 `signTransaction` + 화면이 직접 전송**해야 `6002`를 받아 "보상 없음" 배너로 바꿀 수 있다. blockhash는 약 60초 유효하므로 늦으면 POST를 다시 부른다.
- **별도 검증 숫자**: 시드 토큰(지갑1 40,000·지갑2 20,000) 안에서 끝까지 돌도록 순서를 정했다 — 시연 6 재충전은 정확히 `3,000`, 그다음 ① 지갑2 10,000 보상 → ② 지갑2 10,000 + A가 `withdraw(1,500)` → `6002` → 무보상 → ③ 지갑1 5,000 코스 밖 ([onchain_program §9.1](../../spec/architecture/onchain_program.md)).
- **버린 방법**: 정산 대기·포인트 재원을 ATA로, `pay` 안에서 `CreatorEscrow` `init_if_needed`, 주문 온체인 선등록(`create_order`), 리셋 명령·`VisitRecord` 닫기, 시드에 `demo_epoch`, `order_id` `AUTOINCREMENT`, QR 링크에 코스 넣기, 예산 부족 때 서버가 몰래 무보상 거래로 바꾸기 (이유는 ADR-013·014 "대안").

## 확인 방법 (실행할 명령, 기대 결과)
```bash
# 1) 이 브랜치가 고친 파일 (설계 문서 + 동기화 4개 + 이 인수인계)
git diff --stat main...claude/design

# 2) 설계 문서 존재
ls proc/spec/api/            # README.md orders.md reads.md solana_pay.md
ls proc/spec/architecture/   # onchain_program.md diagrams.md 포함

# 3) 도면 수
grep -c '```mermaid' proc/spec/architecture/diagrams.md   # 8
```
- mermaid 8개는 `mermaid@11.4.1`의 `mermaid.parse()`(jsdom)로 모두 통과했다 (2026-12-07, 세션 scratchpad 스크립트. 일부러 틀린 도면은 실패로 잡히는 것도 확인). GitHub 미리보기나 mermaid.live에 붙여 넣어 다시 볼 수 있다.
- 바뀐 문서 12개의 상대 링크를 파이썬으로 검사해 깨진 링크 `0`.
- 숫자 검산: `30,000 → 3,000(1,200/600/1,200)`, `5,000 → 500(200/100/200)`, `12,345 → 1,234(493/246/495)`, `50,000 → 5,000`, 금고 `100,000 → 97,000 → 96,500 → 0`, 누적 `1,400 / 700 / 1,400`, §9.1 끝 상태 금고 `500`·누적 광고비 `4,500`.
