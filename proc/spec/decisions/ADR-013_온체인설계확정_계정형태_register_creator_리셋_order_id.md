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
| 9 | **데모 리셋 (질문 2)** | 프로그램에 리셋·삭제 명령을 두지 않는다. ① 리허설은 **Surfpool을 다시 켜서** 처음 상태로 돌린다. ② devnet 재촬영이 필요하면 `3_reset_demo.ts`가 **새 출연진**을 만든다: `merchant_a`·`tourist_1`·`tourist_2`·`creator` 키페어를 새로 만들고(이전 것은 `.keys/archive/<시각>/`로 옮김) devnet SOL·결제 토큰을 나눠 주고, `register_creator`로 새 제작자를 등록하고, SQLite의 가게 A·제작자 지갑 주소를 바꾸고, 플랫폼 ATA의 현재 잔액을 기준값(`settings.platform_baseline`)으로 저장한다. 가게 B·`Config`·민트는 그대로 쓴다 |
| 10 | **도면 구분 (질문 4)** | [diagrams.md](../architecture/diagrams.md) 맨 위에 "ADR-012 기준 단일 최신 도면이며 `claude_design/` 보드의 숫자(건당 상한 3,000, 재방문 0원, 회수 97,000)를 쓰지 않는다"고 적는다 |

## 대안

- **ATA로 정산 대기·포인트 재원 두기 (질문 1)**: 주소 계산은 비슷하지만 owner가 PDA라 `allowOwnerOffCurve`가 필요하고, 생성에 연결 토큰 프로그램이 끼며, 후속 지급 때 서명 시드가 계정 주소와 따로 논다. 이점이 없어 버렸다.
- **`pay` 안에서 `CreatorEscrow`를 `init_if_needed`**: 명령은 4개로 유지되지만 첫 결제 관광객이 제작자 계정 Rent까지 내고 거래 계정이 2개 늘어난다. ADR-012의 "운영자가 초기화"와도 어긋난다.
- **주문을 온체인에 먼저 올리기 (`create_order`)**: 금액 변조를 프로그램이 직접 비교할 수 있지만 가게가 주문마다 서명·수수료를 내야 하고 QR 흐름이 한 단계 늘어난다. 데모 시간 안에 얻는 것이 적다.
- **리셋 명령 / `VisitRecord` 닫기 (질문 2의 ①)**: 운영자가 방문 기록을 지울 수 있으면 "온체인 신규/재방문 통계는 조작할 수 없다"는 발표 논리가 약해진다. 버렸다.
- **시드에 `demo_epoch` 넣기**: 모든 PDA 시드에 데모용 값이 끼어 제품 설계가 지저분해진다. 버렸다.
- **`order_id`를 SQLite `AUTOINCREMENT`로**: DB를 지우면 1부터 다시 시작해 같은 가게의 이미 결제된 주문 ID와 겹친다. 버렸다.

## 결과

- 3a(프로그램)는 명령 5개를 만든다. 시드 스크립트 순서: 민트·ATA → `init_config` → `register_creator` → 가게 B `deposit(50,000)` ([onchain_program §8](../architecture/onchain_program.md)).
- 시연 숫자(seed_data §4·§5)는 바뀌지 않는다. 별도 검증은 [onchain_program §9.1](../architecture/onchain_program.md)의 순서로 시드 토큰 안에서 끝까지 돈다.
- 알려진 한계(발표에서 먼저 밝힌다): 플랫폼 키가 유출되면 주문 약속(공동 서명)을 위조할 수 있다. 프로그램 업그레이드 권한은 팀이 가진다.
