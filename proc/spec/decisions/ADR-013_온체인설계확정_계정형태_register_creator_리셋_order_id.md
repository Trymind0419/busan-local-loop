# ADR-013 온체인 설계 확정 — 토큰 계정 형태 · `register_creator` · 주문 약속 · 데모 리셋 · `order_id`

- 상태: **Accepted** (2026-12-07, 2단계 설계 Claude. 오너 검토 전 — 병합 허락이 곧 승인이다)
- 근거: [ADR-012](ADR-012_재방문보상허용_건당상한삭제_데모세부규칙확정.md), [구현 초안 §5](../../plan/2026-12-07_구현초안.md) 설계 질문 1~4, [nfr §1](../nfr/security_compliance.md)
- 반영 문서: [onchain_program.md](../architecture/onchain_program.md), [api/orders.md](../api/orders.md), [diagrams.md](../architecture/diagrams.md)

## 컨텍스트

1단계 초안이 순수 기술 질문 4개를 넘겼다: (1) 제작자 정산 대기·포인트 재원 토큰 계정을 ATA로 둘지 PDA 토큰 계정으로 둘지, (2) devnet 재촬영 때 `VisitRecord`를 처음 상태로 되돌리는 방법, (3) `order_id` 형식, (4) 낡은 보드와 새 도면의 구분. 설계하면서 명령 목록(`init_config`, `deposit`, `pay`, `withdraw`)만으로는 ADR-012의 "`CreatorEscrow`는 시드 등록 시 운영자가 초기화"를 할 자리가 없다는 것도 드러났다.

## 결정

| # | 항목 | 결정 |
|--:|---|---|
| 1 | **토큰 계정 형태 (질문 1)** | 금고·제작자 정산 대기·포인트 재원 토큰 계정은 모두 **프로그램이 `init`하는 PDA 토큰 계정**(Token-2022)이다. 시드 `["vault_token", merchant]`, `["creator_token", creator]`, `["point_reserve"]`. authority는 각각 `MerchantVault`·`CreatorEscrow`·`Config` PDA. 플랫폼 몫은 **플랫폼 지갑의 ATA**로 보내고 주소를 `Config.platform_token`에 저장한다 |
| 2 | **5번째 명령 `register_creator`** | 운영자(`Config.authority`) 서명으로 `CreatorEscrow`와 `creator_token`을 만든다. 시드 등록 때만 쓴다. `pay`는 토큰 계정을 만들지 않는다 (거래 크기·관광객 Rent 절약) |
| 3 | **주문 약속 = 공동 서명** | 주문은 결제 전까지 서버 DB에만 있다. 금액·가게·수취 계정·만료·코스 귀속·제작자·보상 조건은 `pay` 인자·계정으로 들어가고 `platform_signer`의 공동 서명이 거래 메시지 전체를 고정한다. 결제가 끝나면 `OrderRecord`가 영수증 값(몫·방문 회차·코스 여부)을 모두 담는다 |
| 4 | **`withdraw(amount)`** | 일부 인출을 허용한다 (전액 인출은 `amount = 잔액`). 별도 검증 1에서 "주문 뒤 금고 잔액이 줄어든 상황"을 만드는 데도 쓴다. 인출 권한은 `has_one = merchant @ Unauthorized` |
| 5 | **자작 결제 방어 `SelfPayment`** | `tourist == merchant`는 항상 거절. `expect_reward && tourist == creator`도 거절하고, 서버는 제작자 지갑의 결제를 코스 밖(`on_course = false`)으로 만든다 (nfr §1 `[잠정]` "제작자 본인 결제에는 제작자 몫을 주지 않는다"를 단순하게 적용: 이 경우 포인트·플랫폼 몫도 0) |
| 6 | **성과 카운터를 온체인에** | `MerchantVault`에 `payments`, `reward_payments`, `new_visitors`, `repeat_payments`, `total_ad_fee`, `reward_sales`, `total_deposited`, `total_withdrawn`을 둔다. 가게 리포트의 신규/재방문 숫자를 계정 하나로 검증할 수 있다 |
| 7 | **비율은 `Config`, 추천 기준은 서버** | `ad_fee_bps=1000`, `creator_bps=4000`, `point_bps=2000`을 `init_config` 인자로 저장한다(변경 명령 없음). 추천 최소 잔액 `3,000`은 프로그램이 몰라도 되므로 서버 설정값이다 |
| 8 | **`order_id` (질문 3)** | `u64`, `max(직전 발급 + 1, 현재 밀리초 × 1000)`. API에서는 문자열. SQLite를 지우거나 서버를 다시 켜도 같은 가게에서 겹치지 않는다 ([orders §1](../api/orders.md)) |
| 9 | **데모 리셋 (질문 2)** | 프로그램에 리셋·삭제 명령을 두지 않는다. ① 리허설은 **Surfpool을 다시 켜서** 처음 상태로 돌린다. ② devnet 재촬영이 필요하면 `3_reset_demo.ts`가 **새 출연진**을 만든다: 옛 지갑의 남은 SOL을 플랫폼으로 되돌리고, `merchant_a`·`tourist_1`·`tourist_2`·`creator` 키페어를 새로 만들고(이전 것은 `.keys/archive/<시각>/`로 옮김) devnet SOL·결제 토큰을 나눠 주고, `register_creator`로 새 제작자를 등록하고, **배치 파일**(`src/shared/deployments/<cluster>.json`)의 주소를 바꾸고 `cast_epoch`를 올리고 플랫폼 ATA의 현재 잔액을 `platform_baseline`으로 적는다. 가게 B·`Config`·민트는 그대로 쓴다 ([onchain_program §8.3](../architecture/onchain_program.md)) |
| 10 | **도면 구분 (질문 4)** | [diagrams.md](../architecture/diagrams.md) 맨 위에 "ADR-012 기준 단일 최신 도면이며 `claude_design/` 보드의 숫자(건당 상한 3,000, 재방문 0원, 회수 97,000)를 쓰지 않는다"고 적는다 |
| 11 | **설정 계약 (보완)** | 프로그램 주소의 원본은 IDL(`src/shared/idl/ad_vault.json`의 `address`), 민트·지갑·PDA 주소의 원본은 스크립트가 쓰는 **배치 파일**이다. `.env`에는 클러스터·RPC·키 경로·웹 설정만 둔다. 민트 키페어를 `.keys/payment_mint.json`에 고정해 Surfpool을 다시 켜도, devnet에서도 같은 민트 주소가 나오게 한다 ([onchain_program §10](../architecture/onchain_program.md)) |
| 12 | **스크립트는 SQLite를 쓰지 않는다 (보완)** | 세 스크립트는 온체인과 배치 파일만 다룬다. DB 시드는 웹 서버가 시작할 때 배치 파일의 `cast_epoch`를 보고 한다 ([sqlite_schema §3.2](../api/sqlite_schema.md)). 프로그램 담당(3a)과 웹 담당(3b)의 파일이 겹치지 않는다 |
| 13 | **가게 본인 결제의 거절 코드 (실측 보완)** | 가게 지갑이 자기 가게에서 결제하면 `tourist_token`과 `merchant_receive_token`이 같은 계정이 되어, Anchor 1.x의 중복 계정 검사(`2040`)가 본문의 `SelfPayment`(6004)보다 **먼저** 거절한다. `dup` 표시로 이 검사를 끄지 않는다. 화면·테스트는 `2040`과 `6004`를 같은 뜻으로 다루고, 서버는 `SELF_PAYMENT`로 미리 거절한다 ([onchain_program §3.4](../architecture/onchain_program.md)) |
| 14 | **계정 제약을 컴파일해 고정 (실측 보완)** | 명령 5개의 `#[derive(Accounts)]`를 Anchor 1.1.2로 컴파일해 문서에 실었다 (3a는 본문만 채운다). 여기서 정해진 것: `pay`의 계정은 `Box`로 감싼다 (안 감싸면 SBF 스택 초과인데 빌드는 성공한다). `deposit`의 금고에는 `has_one`을 달지 않는다 (첫 예치가 실패한다). 계정 생성(`init`)은 다른 제약보다 먼저 실행된다 → 재결제는 다른 제약이 함께 틀려도 `already in use`가 먼저다 (서명 누락·없는 계정 같은 타입 검사는 그보다 앞) ([onchain_program §3.0](../architecture/onchain_program.md)) |
| 15 | **소스 배치와 버전 고정 (보완)** | `src/anchor`(Rust 워크스페이스) · `src/shared` · `src/scripts` · `src/tests` · `src/web`. JS 의존성은 `src/package.json` 한 벌로 설치한다 (`@solana/web3.js`가 두 벌이면 주소 객체 비교가 깨진다). `anchor-lang`·`anchor-spl`은 `=1.1.2`로 고정한다 (템플릿 그대로면 1.2.2가 설치된다) ([onchain_program §0.2·§3.0](../architecture/onchain_program.md)) |
| 16 | **테스트·배포 방식 (보완)** | `anchor test`의 내장 Surfpool은 이 PC에서 실패하므로 쓰지 않는다. 직접 켠 Surfpool에 배포하고 시드 스크립트를 돌린 뒤 TS 시나리오 테스트를 돌린다. Rent는 환경마다 다르므로(devnet 2,575 · Surfpool 5,080 · LiteSVM 6,960 lamports/바이트) 프로그램·서버·테스트 어디에도 금액을 상수로 두지 않는다. 프로그램 키페어는 `.keys/ad_vault-keypair.json`에 보관하고 `anchor keys sync`를 쓰지 않는다 ([onchain_program §11](../architecture/onchain_program.md)) |

## 대안

- **ATA로 정산 대기·포인트 재원 두기 (질문 1)**: 주소 계산은 비슷하지만 owner가 PDA라 `allowOwnerOffCurve`가 필요하고, 생성에 연결 토큰 프로그램이 끼며, 후속 지급 때 서명 시드가 계정 주소와 따로 논다. 이점이 없어 버렸다.
- **`pay` 안에서 `CreatorEscrow`를 `init_if_needed`**: 명령은 4개로 유지되지만 첫 결제 관광객이 제작자 계정 Rent까지 내고 거래 계정이 2개 늘어난다. ADR-012의 "운영자가 초기화"와도 어긋난다.
- **주문을 온체인에 먼저 올리기 (`create_order`)**: 금액 변조를 프로그램이 직접 비교할 수 있지만 가게가 주문마다 서명·수수료를 내야 하고 QR 흐름이 한 단계 늘어난다. 데모 시간 안에 얻는 것이 적다.
- **리셋 명령 / `VisitRecord` 닫기 (질문 2의 ①)**: 운영자가 방문 기록을 지울 수 있으면 "온체인 신규/재방문 통계는 조작할 수 없다"는 발표 논리가 약해진다. 버렸다.
- **시드에 `demo_epoch` 넣기**: 모든 PDA 시드에 데모용 값이 끼어 제품 설계가 지저분해진다. 버렸다.
- **`order_id`를 SQLite `AUTOINCREMENT`로**: DB를 지우면 1부터 다시 시작해 같은 가게의 이미 결제된 주문 ID와 겹친다. 버렸다.
- **`dup`으로 `2040`을 끄고 `6004`로 통일**: 오류 코드는 하나로 깔끔해지지만, 서로 다른 자리에 같은 토큰 계정이 들어오는 것을 막는 안전장치가 사라지고 `dup`의 동작은 돌려 보지 못했다. 버렸다.
- **Rust(LiteSVM) 테스트만 쓰기**: 가장 빠르지만 PRD의 "Surfpool에서 재현", 시드 스크립트, 웹과 같이 쓰는 거래 조립 함수를 검증하지 못한다. 선택 사항으로 남겼다.
- **Anchor 워크스페이스를 저장소 루트에 두기**: 작업대 준비 스크립트가 루트의 `target/deploy/*-keypair.json`을 복사해 주지만 `src/` 밖에 코드가 놓인다. 버리고 키페어를 `.keys/`에 보관한다.

## 결과

- 3a(프로그램)는 명령 5개를 만든다. 시드 스크립트 순서: 민트·ATA → `init_config` → `register_creator` → 가게 B `deposit(50,000)` ([onchain_program §8](../architecture/onchain_program.md)). 스크립트 입출력과 설정 파일 규격은 같은 문서 §8·§10.
- 3a가 문서와 다르게 만들어야 하는 것을 발견하면(특히 [onchain_program §11.4](../architecture/onchain_program.md)의 미확인 항목) 코드보다 먼저 이 ADR에 행을 더한다.
- 시연 숫자(seed_data §4·§5)는 바뀌지 않는다. 별도 검증은 [onchain_program §9.1](../architecture/onchain_program.md)의 순서로 시드 토큰 안에서 끝까지 돈다.
- 알려진 한계(발표에서 먼저 밝힌다): 플랫폼 키가 유출되면 주문 약속(공동 서명)을 위조할 수 있다. 프로그램 업그레이드 권한은 팀이 가진다.
