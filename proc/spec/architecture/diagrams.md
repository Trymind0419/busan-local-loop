# 설계 도면 (mermaid)

> **이 문서가 ADR-012 기준 단일 최신 도면이다** (2026-12-07, 2단계 Claude). 숫자와 분기는 [prd_hackathon.md](../prd_hackathon.md) · [seed_data.md](../FSD/seed_data.md) · 이 문서를 따른다. [`claude_design/`](claude_design/README.md) 보드(`1_prd_simple/board_text.md` 포함)는 ADR-012 이전 원본이라 **건당 상한 3,000, 재방문 광고비 0원, 회수 97,000**이 남아 있다. 그 숫자를 쓰지 않는다. 구조·흐름의 모양은 `1_prd_simple` 보드(Main·Architecture·Demo)와 맞췄다. `2_full_pre_prd`의 수수료 대납·포인트 사용·환불은 가져오지 않았다.
>
> 계정·명령의 정의: [onchain_program.md](onchain_program.md). API: [api/](../api/README.md). 결정: [ADR-013](../decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md), [ADR-014](../decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md).

## 1. 전체 시스템 구성과 온체인·오프체인 경계

돈이 움직이는 규칙은 프로그램이, 코스와 화면은 서버가 맡는다. 결제 결과는 온체인이 기준이다. 위에서 아래로: 사용자 기기 → 서버(오프체인) → RPC → 솔라나(온체인).

```mermaid
flowchart TB
    subgraph CLIENT["사용자 기기 · 오프체인 (서명은 각자의 지갑이 한다)"]
        direction LR
        MPC["가게 PC 브라우저<br/>/merchant<br/>가게 A · B 전환"]
        TPH["관광객 휴대폰 브라우저<br/>/tourist · /tourist/pay/[orderId]"]
        PH["Phantom 지갑 앱<br/>devnet · QR 스캐너"]
        CRS["제작자 브라우저<br/>/creator"]
    end

    subgraph SERVER["Next.js 서버 src/web · 오프체인 (돈의 규칙을 정하지 않는다)"]
        direction LR
        AO["주문 API<br/>POST · GET /api/orders"]
        AP["결제 요청 API<br/>GET · POST /api/pay/[orderId]<br/>pay 조립 + partialSign"]
        AR["조회 API<br/>courses · dashboard<br/>earnings · summary"]
        KEY["platform_signer 키<br/>공동 서명만 · 금고 인출 권한 없음"]
        DB[("SQLite data/demo.sqlite<br/>코스 · 가게 · 주문 · 코스 선택<br/>서명 기록 · 영수증 캐시")]
    end

    RPC["Solana RPC<br/>devnet 또는 Surfpool"]

    subgraph CHAIN["Solana devnet · 온체인 (돈의 규칙과 결과의 기준)"]
        direction LR
        PROG["ad_vault 프로그램<br/>init_config · register_creator<br/>deposit · pay · withdraw"]
        ACC["PDA 상태 계정<br/>Config · MerchantVault · VisitRecord<br/>OrderRecord · TouristPoints · CreatorEscrow"]
        TOK["Token-2022 결제 토큰 계정<br/>소수점 0 · 1토큰 = 1원<br/>금고 · 제작자 정산 대기 · 포인트 재원 · 플랫폼"]
    end

    MPC -->|"주문 생성 · 결제 확인 폴링"| AO
    MPC -->|"대시보드 조회"| AR
    MPC -->|"deposit · withdraw<br/>가게 지갑이 직접 서명 · 제출"| RPC
    TPH -->|"코스 선택 · 추천 · 내 지갑"| AR
    TPH -->|"웹 QR 폴백: 거래 요청 POST"| AP
    TPH -->|"웹 QR 폴백: 서명한 거래 제출"| RPC
    PH -->|"Solana Pay QR: GET · POST"| AP
    AP -->|"부분 서명된 pay 거래"| PH
    PH -->|"관광객 서명 후 제출"| RPC
    CRS -->|"예정 수익 조회"| AR

    AP --- KEY
    AO --- DB
    AP --- DB
    AR --- DB

    AO -->|"OrderRecord 확인 · 거래 서명 찾기"| RPC
    AP -->|"사전 검사 · 최신 blockhash"| RPC
    AR -->|"금고 잔액 · 카운터 · 포인트 조회"| RPC

    RPC -->|"거래 실행 · 계정 읽기"| PROG
    PROG -->|"상태 기록"| ACC
    PROG -->|"transfer_checked CPI"| TOK
```

| 구역 | 맡는 것 | 맡지 않는 것 |
|---|---|---|
| **온체인** `ad_vault` | 광고비 계산(`floor(결제액 × 10%)`)과 40/20/40 배분, 가게 전액 입금과 배분의 **한 거래 원자성**, 금고 예치·인출 권한(가게 서명만), 같은 주문 재결제·만료 거절, 방문 횟수·포인트·제작자 예정 수익 기록 | 코스가 무엇인지, 어느 가게를 추천할지 |
| **서버** (오프체인) | 코스·가게 메타데이터, 주문 생성, 코스 귀속 확인 뒤 `pay` 거래 조립과 **공동 서명**, 추천 필터(금고 잔액 `≥ 3,000`을 읽어 판단), 화면용 조회와 캐시 | 돈을 움직이는 것, 잔액·기록을 고치는 것. 서버 키로는 금고에서 한 푼도 꺼낼 수 없다 |
| **지갑** | 관광객의 결제 승인 서명, 가게의 예치·인출 서명 | — |

경계를 넘는 길은 셋뿐이다: ① 지갑이 서명한 거래를 RPC로 제출 ② 서버가 RPC로 계정을 **읽기** ③ 서버가 `pay` 거래에 공동 서명(제출은 관광객 쪽이 한다).

## 2. 결제 1건의 돈 흐름 (시연 2: 코스 결제 30,000)

가게는 결제액 전액을 받고, 광고비는 가게가 맡긴 금고에서 나간다. 모두 `pay` 거래 하나다.

```mermaid
flowchart LR
    TT["관광객 지갑1<br/>결제 토큰 40,000 → 10,000"]
    MR["가게 A 수취 계정<br/>+30,000 (전액)"]
    VT["가게 A 금고 vault_token<br/>100,000 → 97,000"]
    CT["제작자 정산 대기 creator_token<br/>+1,200 (광고비의 40%)"]
    PR["포인트 재원 point_reserve_token<br/>+600 (20%) · TouristPoints 600 기록"]
    PT["플랫폼 platform_token<br/>+1,200 (40% + 내림 잔여)"]

    TT -->|"30,000"| MR
    VT -->|"1,200"| CT
    VT -->|"600"| PR
    VT -->|"1,200"| PT
```

광고비 = `floor(30,000 × 10%) = 3,000`. 건당 상한 없음. 재방문 코스 결제(시연 4, 5,000)도 같은 식으로 `500 → 200 / 100 / 200`.

## 3. 계정 관계 (PDA와 토큰 계정)

```mermaid
flowchart TB
    CFG["Config<br/>seeds: config<br/>authority · payment_mint · 비율"]
    PR["point_reserve_token<br/>seeds: point_reserve"]
    PT["platform_token<br/>플랫폼 지갑의 ATA"]

    MV["MerchantVault<br/>seeds: vault, merchant<br/>성과 카운터"]
    VT["vault_token<br/>seeds: vault_token, merchant"]

    CE["CreatorEscrow<br/>seeds: creator, creator<br/>pending_amount"]
    CT["creator_token<br/>seeds: creator_token, creator"]

    TP["TouristPoints<br/>seeds: points, tourist"]
    VR["VisitRecord<br/>seeds: visit, merchant, tourist<br/>paid_count"]
    OR["OrderRecord<br/>seeds: order, merchant, order_id<br/>영수증 값"]

    CFG -->|"authority (서명 PDA)"| PR
    CFG -.->|"주소 저장"| PT
    MV -->|"authority"| VT
    CE -->|"authority"| CT
    TP -.->|"합계 = 잔액"| PR
    CE -.->|"pending = 잔액"| CT
    MV -.->|"가게 기준"| VR
    MV -.->|"가게 기준"| OR
```

| 누가 만드나 | 계정 | Rent |
|---|---|---|
| 운영자 `init_config` | `Config`, `point_reserve_token` | 운영자 |
| 운영자 `register_creator` | `CreatorEscrow`, `creator_token` | 운영자 |
| 가게 첫 `deposit` | `MerchantVault`, `vault_token` | 가게 |
| 관광객 `pay` | `OrderRecord`(매번), `VisitRecord`·`TouristPoints`(처음만) | 관광객 |

## 4. 결제 거래 순서도 — 가게 전액 입금과 3자 배분이 한 거래

QR은 두 가지고 엔드포인트는 하나다 ([solana_pay §1](../api/solana_pay.md)). **Solana Pay 경로**는 Phantom이 거래를 받아 서명·제출한다. **웹 결제 QR 폴백 경로**는 관광객 웹 화면이 같은 거래를 받아 지갑에는 서명만 맡기고 직접 제출한다. 두 경로가 받는 거래는 같다. 숫자는 시연 2(가게 A, `30,000`).

```mermaid
sequenceDiagram
    autonumber
    actor T as 관광객
    participant W as Phantom 지갑
    participant B as 관광객 웹 화면 (/tourist/pay)
    participant M as 가게 화면 (PC)
    participant API as Next.js 서버
    participant DB as SQLite
    participant RPC as Solana RPC
    participant P as ad_vault 프로그램

    T->>B: 코스 선택 (광안리 로컬 오션뷰 코스)
    B->>API: PUT /api/tourist/course (지갑, 코스)
    API->>DB: course_selections 저장 (1시간 유효)
    M->>API: POST /api/orders (가게 A, 30,000, 300초)
    API->>RPC: 가게 A 금고(MerchantVault) 존재 확인
    API->>DB: orders 저장 (pending, order_id)
    API-->>M: order_id, Solana Pay URL, 웹 결제 URL
    M->>M: QR 두 개(탭)와 만료 타이머 표시, 1.5초 폴링 시작

    alt Solana Pay 경로 (Phantom 스캐너로 QR 읽기)
        T->>W: Solana Pay QR 스캔
        W->>API: GET /api/pay/{order_id}
        API-->>W: label 광안리 파도 카페, icon
        W->>API: POST /api/pay/{order_id} (account = 관광객 지갑)
        API->>DB: 주문 조회, 지갑의 코스 선택 조회
        API->>RPC: OrderRecord 없음 확인, 토큰 · SOL · 금고 잔액 확인, 최신 blockhash
        API->>API: on_course = true, expect_reward = true 판정, pay 거래 조립
        API->>API: platform_signer partialSign (금액 · 가게 · 코스 귀속 고정)
        API->>DB: order_attestations 기록
        API-->>W: transaction (base64), message 예상 적립 포인트 600
        W->>T: 가게 · 금액 · 안내 문구 표시
        T->>W: 승인
        W->>RPC: 관광객 서명을 더해 제출 (수수료 · Rent는 관광객 devnet SOL)
    else 웹 결제 QR 폴백 경로 (휴대폰 카메라 → 브라우저 → 연결한 지갑)
        T->>B: 웹 결제 QR 스캔, /tourist/pay/{order_id} 열림, 지갑 연결
        B->>API: GET /api/orders/{order_id}?wallet=관광객 지갑
        API-->>B: 가게, 금액 30,000원, 코스명, 예상 적립 포인트 600
        T->>B: 결제 버튼
        B->>API: POST /api/pay/{order_id} (account = 관광객 지갑)
        API->>API: 같은 사전 검사 · 판정 · 조립 · partialSign · 기록
        API-->>B: transaction (base64), message
        B->>W: signTransaction (서명만 요청)
        W->>T: 승인 화면
        T->>W: 승인
        W-->>B: 관광객 서명이 더해진 거래
        B->>RPC: sendRawTransaction (preflight 켬, 오류 코드는 화면이 직접 받음)
    end

    RPC->>P: pay(order_id, 30,000, expires_at, on_course, expect_reward)

    alt 보상 결제 성공 (코스 안, 금고 잔액 충분)
        P->>P: 관광객 → 가게 A 30,000 전액
        P->>P: 금고 → 제작자 1,200 · 포인트 재원 600 · 플랫폼 1,200
        P->>P: VisitRecord paid_count 1, 카운터 갱신, OrderRecord 생성
        P-->>RPC: 성공 (한 거래로 확정)
    else 금고 잔액 부족 (6002 InsufficientVaultBalance)
        P-->>RPC: 거래 전체 실패, 가게 입금 포함 전부 되돌림
        RPC-->>B: 오류 6002
        B->>T: 배너 "광고 예산 부족 — 보상 없음" + 보상 없이 결제 버튼
        T->>B: 보상 없이 결제
        B->>API: POST /api/pay/{order_id}?reward=0
        API-->>B: expect_reward = false 거래 (새 blockhash, 새 공동 서명)
        B->>W: signTransaction
        W-->>B: 서명된 거래
        B->>RPC: sendRawTransaction
        RPC->>P: pay(order_id, 30,000, expires_at, true, false)
        P->>P: 관광객 → 가게 A 30,000 전액, 광고비 0, paid_count + 1, OrderRecord 생성
    else 재결제 · 만료 · 변조
        P-->>RPC: already in use · 6001 OrderExpired · 서명 검증 실패
        RPC-->>B: 거절 사유 표시, 잔액 · 기록 불변
    end

    M->>API: GET /api/orders/{order_id} (폴링)
    API->>RPC: OrderRecord 읽기, 성공한 거래 서명과 거래 뒤 금고 잔액 찾기
    API->>DB: status = paid, 영수증 캐시 저장
    API-->>M: 스플릿 영수증, 남은 금고 97,000, 신규 1건, Explorer 링크
    B->>API: GET /api/orders/{order_id} (폴링)
    API-->>B: 스플릿 영수증, 적립 포인트 600, Explorer 링크
```

- 성공 표시는 항상 마지막 두 조회(온체인 `OrderRecord` 확인) 뒤에 한다.
- 서버가 거래를 내준 뒤 **약 30초 안에** 승인해야 한다 (blockhash 150블록, devnet 실측 약 36초. 미리 서명한 거래는 지갑이 blockhash를 못 바꾼다). 늦으면 POST부터 다시 한다 ([solana_pay §3.1](../api/solana_pay.md)).
- Solana Pay 경로에서 `6002`가 나면 Phantom은 시뮬레이션 실패만 보여 준다. 그때 관광객은 웹 결제 QR 경로로 "보상 없이 결제"를 한다 ([solana_pay §6](../api/solana_pay.md)).
- 예산 부족 재승인은 **같은 `order_id`** 로 한다. 실패한 거래는 `OrderRecord` 생성까지 되돌려졌기 때문이다.

## 5. `pay` 명령 안의 검사 순서

```mermaid
flowchart TD
    A["pay 거래 도착"] --> B{"서명 2개 유효?<br/>관광객 · platform_signer"}
    B -->|"아니오"| X1["런타임 거절<br/>서명 검증 실패 (변조 주문)"]
    B -->|"예"| D{"계정 만들기 (Anchor init)<br/>TouristPoints · VisitRecord 없으면 생성<br/>OrderRecord 항상 생성"}
    D -->|"OrderRecord가 이미 있음"| X3["already in use<br/>같은 주문 재결제 거절"]
    D -->|"생성"| C0{"같은 계정이<br/>두 자리에 들어왔나"}
    C0 -->|"예"| X8["2040 중복 계정<br/>가게 본인 결제"]
    C0 -->|"아니오"| C{"Anchor 계정 제약<br/>platform_signer = Config.authority<br/>시드 · 토큰 계정 주인 · 민트"}
    C -->|"실패"| X2["6005 InvalidPlatformSigner<br/>2006 · 2015 · 2014 · 2012"]
    C -->|"통과"| E{"amount > 0<br/>자작 결제 아님"}
    E -->|"아니오"| X4["6000 InvalidAmount<br/>6004 SelfPayment"]
    E -->|"예"| F{"now ≤ expires_at"}
    F -->|"아니오"| X5["6001 OrderExpired"]
    F -->|"예"| G{"expect_reward"}
    G -->|"true, on_course false"| X6["6003 InvalidRewardFlags"]
    G -->|"true, on_course true"| H["ad_fee = floor(amount × 10%)<br/>40 / 20 / 40 + 내림 잔여"]
    G -->|"false"| H0["ad_fee = 0"]
    H --> I{"금고 잔액 ≥ ad_fee"}
    I -->|"아니오"| X7["6002 InsufficientVaultBalance<br/>OrderRecord 포함 전체 되돌림"]
    I -->|"예"| J["관광객 → 가게 전액<br/>금고 → 제작자 · 포인트 재원 · 플랫폼"]
    H0 --> J0["관광객 → 가게 전액"]
    J --> K["VisitRecord +1 · MerchantVault 카운터<br/>CreatorEscrow · TouristPoints<br/>OrderRecord 기록 · PaymentSettled 이벤트"]
    J0 --> K
```

어느 단계에서 실패하든 거래 전체가 되돌아가므로 잔액·기록이 하나도 바뀌지 않는다.

- **계정 만들기가 다른 제약보다 먼저다** (Anchor 1.1.2 실측, [onchain_program §3.0](onchain_program.md)). 그래서 이미 결제된 주문은 다른 제약이 함께 틀려도 `already in use`로 먼저 거절된다 (서명 누락·없는 계정 같은 타입 검사는 그보다 앞). 만든 계정도 뒤 단계가 실패하면 함께 되돌아간다.
- 오류 번호의 뜻은 [onchain_program §5·§5.1](onchain_program.md).

## 6. 주문 상태 전이

DB에는 `pending`·`paid`만 저장하고 `expired`는 조회 때 시각으로 계산한다 ([orders §5](../api/orders.md)).

```mermaid
stateDiagram-v2
    [*] --> pending: POST /api/orders
    pending --> pending: POST /api/pay 거래 조립 (여러 번 가능)
    pending --> pending: 온체인 실패 6002 등, reward=0 재승인 가능
    pending --> paid: 조회 때 OrderRecord 확인
    pending --> expired: now > expires_at, OrderRecord 없음
    expired --> paid: 만료 직전 거래가 늦게 확인된 경우 (드묾)
    expired --> expired: 결제 시도 거절 410 또는 6001
    paid --> paid: 같은 주문 재결제 거절 already in use
    paid --> [*]
    expired --> [*]
```

- `paid`로 바꾸는 근거는 오직 온체인 `OrderRecord`다. 지갑의 "제출됨" 응답으로 바꾸지 않는다.
- `expired`는 결제 불가 상태지만, 조회 때 `OrderRecord`를 먼저 보므로 체인 시각이 늦어 만료 직전 거래가 확정된 드문 경우에도 `paid`로 맞춰진다.

## 7. 추천 노출 상태 (가게별)

서버가 `vault_token` 잔액을 읽어 정한다. 프로그램은 노출을 모른다. 기준 `3,000`은 서버 설정값이다.

```mermaid
stateDiagram-v2
    state "금고 없음" as NoVault
    state "추천 노출" as Shown
    state "추천 숨김" as Hidden

    [*] --> NoVault
    NoVault --> Shown: 첫 deposit 뒤 잔액 ≥ 3,000
    NoVault --> Hidden: 첫 deposit 뒤 잔액 < 3,000
    Shown --> Hidden: 광고비 차감 또는 withdraw로 잔액 < 3,000
    Hidden --> Shown: deposit으로 잔액 ≥ 3,000
```

- 시연 1: A `deposit(100,000)` → 노출 (B는 시드 `50,000`으로 이미 노출).
- 시연 5→6: A `withdraw(96,500)` → 잔액 `0` → 숨김 (B만 남음) → A `deposit(3,000)` → 노출.
- 숨김은 결제 차단이 아니다. 이미 만든 주문은 결제되고, 보상 여부는 결제 시점 금고 잔액이 정한다.

## 8. 인출 권한 (시연 5)

```mermaid
sequenceDiagram
    autonumber
    participant PK as 플랫폼 키
    participant MA as 가게 A 키
    participant P as ad_vault 프로그램
    participant V as 가게 A 금고 (96,500)

    PK->>P: withdraw(96,500), merchant 자리에 플랫폼 서명, A의 금고 지정
    P->>P: has_one merchant 검사, 금고 주인은 A
    P-->>PK: 6006 Unauthorized 거절
    Note over V: 잔액 96,500 그대로
    MA->>P: withdraw(96,500), 가게 A 서명
    P->>P: has_one merchant 통과, 금고 잔액 ≥ 96,500
    P->>V: 금고 PDA 서명으로 96,500 전송
    V-->>MA: 가게 A 수취 계정 +96,500
    Note over V: 잔액 0, 추천 숨김 (시연 6으로)
```

## 9. 시연 1~6 한 줄 대응

| 시연 | 명령 | 확인 계정 |
|---|---|---|
| 1 예치 `100,000` | `deposit` (A 서명) | `vault_token_A = 100,000` |
| 2 첫 코스 결제 `30,000` | `pay(…, true, true)` | A `+30,000`, 금고 `97,000`, `creator_token 1,200`, `TouristPoints 600`, 플랫폼 `+1,200`, `paid_count 1` |
| 3 재결제·변조·만료 | 같은 `pay` / 변조 거래 / 만료 주문 `pay` | `already in use` / 서명 검증 실패 / `6001`, 전부 불변 |
| 4 재방문 코스 결제 `5,000` | `pay(…, true, true)` | A `+5,000`, 금고 `96,500`, 누적 `1,400 / 700 / 1,400`, `paid_count 2` |
| 5 인출 권한 | `withdraw` 플랫폼 서명 → A 서명 | `6006` 거절(`96,500` 유지) → `0` |
| 6 추천 노출 | `deposit(3,000)` | 서버가 잔액 `0 → 3,000`을 읽어 숨김 → 노출 |

별도 검증의 순서와 숫자: [onchain_program §9.1](onchain_program.md).
