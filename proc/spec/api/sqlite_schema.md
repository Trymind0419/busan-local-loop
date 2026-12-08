# SQLite 물리 스키마 (`data/demo.sqlite`)

> 3b단계가 이 DDL을 그대로 `src/web/src/lib/db.ts`의 초기화 문으로 쓴다. 표준 SQLite 문법만 썼다 (드라이버는 3b가 고른다). 근거: [data_model §3](../architecture/data_model.md), [ADR-014](../decisions/ADR-014_결제요청API_코스선택연결_사전검사_데모스위치.md).
>
> **이 DB는 결제 결과의 기준이 아니다.** 코스·가게 메타데이터, 주문(결제 전 약속), 코스 선택, 서명 기록, 그리고 온체인에서 읽은 값의 **캐시**만 담는다. 금고 잔액·포인트·예정 수익·방문 횟수는 저장하지 않고 항상 온체인에서 읽는다. DB를 통째로 지워도 돈과 기록은 온체인에 남는다.

## 1. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 파일 | `data/demo.sqlite` (git 제외, 작업대마다 따로). 경로는 `SQLITE_PATH`로 바꿀 수 있다 |
| 시각 | `INTEGER` Unix 초 |
| 주소 | `TEXT` base58 (32~44자) |
| 금액 | `INTEGER` 원 단위 정수 (= 토큰 최소 단위) |
| 참·거짓 | `INTEGER` `0`/`1` + `CHECK` |
| `order_id` | **`TEXT`** (u64 십진 문자열). `INTEGER`로 두면 드라이버가 JS `number`로 바꾸며 정밀도 문제가 생길 수 있어 문자열로 고정한다 |
| 연결 직후 | `PRAGMA journal_mode = WAL;` `PRAGMA foreign_keys = ON;` `PRAGMA busy_timeout = 3000;` |
| 스키마 버전 | `settings`의 `schema_version = '1'`. 값이 다르면 파일을 지우고 다시 만든다 (데모: 마이그레이션 없음) |

## 2. DDL

```sql
-- 2.1 제작자
CREATE TABLE IF NOT EXISTS creators (
  id                    TEXT    PRIMARY KEY,            -- 'creator-1'
  display_name          TEXT    NOT NULL,               -- '광안리 로컬 가이드'
  wallet                TEXT    NOT NULL UNIQUE,        -- 제작자 지갑
  escrow_pda            TEXT    NOT NULL,               -- CreatorEscrow PDA  ["creator", wallet]
  escrow_token_account  TEXT    NOT NULL,               -- creator_token PDA  ["creator_token", wallet]
  created_at            INTEGER NOT NULL
);

-- 2.2 가게
CREATE TABLE IF NOT EXISTS merchants (
  id                     TEXT    PRIMARY KEY,           -- 'merchant-a' | 'merchant-b'
  name                   TEXT    NOT NULL,              -- '광안리 파도 카페'
  category               TEXT    NOT NULL,              -- '식음료'
  wallet                 TEXT    NOT NULL UNIQUE,       -- 가게 지갑 (인출 권한자)
  receive_token_account  TEXT    NOT NULL,              -- 가게 지갑의 결제 토큰 ATA (주문의 "받는 토큰 계정")
  vault_pda              TEXT    NOT NULL,              -- MerchantVault PDA  ["vault", wallet]
  vault_token_account    TEXT    NOT NULL,              -- vault_token PDA    ["vault_token", wallet]
  sort_order             INTEGER NOT NULL DEFAULT 0,    -- 가게 A/B 전환 탭 순서
  created_at             INTEGER NOT NULL
);

-- 2.3 코스
CREATE TABLE IF NOT EXISTS courses (
  id           TEXT    PRIMARY KEY,                     -- 'gwangan-ocean-view'
  title        TEXT    NOT NULL,                        -- '광안리 로컬 오션뷰 코스'
  description  TEXT,
  creator_id   TEXT    NOT NULL REFERENCES creators(id),
  created_at   INTEGER NOT NULL
);

-- 2.4 코스에 포함된 가게 (순서)
CREATE TABLE IF NOT EXISTS course_stops (
  course_id    TEXT    NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  seq          INTEGER NOT NULL CHECK (seq >= 1),
  merchant_id  TEXT    NOT NULL REFERENCES merchants(id),
  PRIMARY KEY (course_id, seq),
  UNIQUE (course_id, merchant_id)
);

-- 2.5 주문 (결제 전 약속 + 결제 뒤 온체인 영수증 캐시)
CREATE TABLE IF NOT EXISTS orders (
  order_id               TEXT    PRIMARY KEY
                         CHECK (length(order_id) BETWEEN 1 AND 20 AND order_id NOT GLOB '*[^0-9]*'),
  merchant_id            TEXT    NOT NULL REFERENCES merchants(id),
  -- 주문 생성 시점의 값을 그대로 박아 둔다 (공동 서명 직전 불변식 비교의 기준)
  merchant_wallet        TEXT    NOT NULL,
  receive_token_account  TEXT    NOT NULL,
  payment_mint           TEXT    NOT NULL,
  amount                 INTEGER NOT NULL CHECK (amount BETWEEN 1000 AND 10000000),
  ttl_seconds            INTEGER NOT NULL CHECK (ttl_seconds BETWEEN 1 AND 3600),  -- 허용 값(기본 300·3)은 서버가 설정값으로 검사한다
  created_at             INTEGER NOT NULL,
  expires_at             INTEGER NOT NULL,
  status                 TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  -- 아래는 status = 'paid'일 때만 채운다. 원본은 온체인 OrderRecord와 결제 거래다
  tourist_wallet         TEXT,
  creator_wallet         TEXT,
  ad_fee                 INTEGER,
  creator_share          INTEGER,
  point_share            INTEGER,
  platform_share         INTEGER,
  visit_seq              INTEGER,
  on_course              INTEGER CHECK (on_course IN (0, 1)),
  rewarded               INTEGER CHECK (rewarded IN (0, 1)),
  paid_at                INTEGER,
  tx_signature           TEXT,                           -- 결제 거래 서명. 찾기 전에는 NULL (다음 조회 때 다시 찾는다)
  vault_balance_after    INTEGER,                        -- 그 거래 직후 금고 잔액 (거래의 postTokenBalances)
  CHECK (expires_at = created_at + ttl_seconds),
  CHECK (status = 'pending' OR (
           tourist_wallet IS NOT NULL AND paid_at IS NOT NULL AND ad_fee IS NOT NULL
       AND creator_share IS NOT NULL AND point_share IS NOT NULL AND platform_share IS NOT NULL
       AND visit_seq IS NOT NULL AND on_course IS NOT NULL AND rewarded IS NOT NULL)),
  CHECK (ad_fee IS NULL OR ad_fee = creator_share + point_share + platform_share)
);
CREATE INDEX IF NOT EXISTS idx_orders_merchant_created ON orders (merchant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_creator_paid     ON orders (creator_wallet, paid_at DESC) WHERE status = 'paid';
CREATE INDEX IF NOT EXISTS idx_orders_sig_missing      ON orders (status) WHERE status = 'paid' AND tx_signature IS NULL;

-- 2.6 관광객 지갑 ↔ 선택한 코스 (지갑당 1줄, 1시간 유효)
CREATE TABLE IF NOT EXISTS course_selections (
  wallet       TEXT    PRIMARY KEY,
  course_id    TEXT    REFERENCES courses(id),           -- NULL = 선택 해제 (코스 밖 결제)
  selected_at  INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);

-- 2.7 공동 서명 기록 (감사용, 지우지 않는다)
CREATE TABLE IF NOT EXISTS order_attestations (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id        TEXT    NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  tourist_wallet  TEXT    NOT NULL,
  course_id       TEXT,                                  -- NULL = 코스 밖
  creator_wallet  TEXT    NOT NULL,                      -- 거래에 넣은 CreatorEscrow의 제작자
  on_course       INTEGER NOT NULL CHECK (on_course IN (0, 1)),
  expect_reward   INTEGER NOT NULL CHECK (expect_reward IN (0, 1)),
  blockhash       TEXT    NOT NULL,
  message_sha256  TEXT    NOT NULL,                      -- 서명한 거래 메시지 바이트의 SHA-256 (hex 64자)
  signed_at       INTEGER NOT NULL,
  CHECK (expect_reward = 0 OR on_course = 1)
);
CREATE INDEX IF NOT EXISTS idx_attest_order ON order_attestations (order_id, signed_at);

-- 2.10 주문별 마지막 결제 시도 (ADR-016, 주문당 1줄 덮어쓰기 — 가게 화면의 결제 막힘 팝업)
CREATE TABLE IF NOT EXISTS order_pay_attempts (
  order_id  TEXT    PRIMARY KEY REFERENCES orders(order_id) ON DELETE CASCADE,
  seq       INTEGER NOT NULL CHECK (seq >= 1),           -- 덮어쓸 때마다 +1
  kind      TEXT    NOT NULL CHECK (kind IN ('rejected', 'issued')),
  code      TEXT,                                        -- rejected: 오류 코드, issued: NULL
  message   TEXT    NOT NULL,                            -- scrub() 뒤 200자 이내
  details   TEXT    NOT NULL DEFAULT '{}',               -- JSON (숫자·참거짓·field(account·order_id)만, 공개키는 줄임)
  account   TEXT,                                        -- 줄인 지갑 주소 "앞4…뒤4" (전체 주소를 넣지 않는다)
  at        INTEGER NOT NULL,
  CHECK ((kind = 'rejected') = (code IS NOT NULL))
);

-- 2.8 설정·기준값
CREATE TABLE IF NOT EXISTS settings (
  key         TEXT    PRIMARY KEY,
  value       TEXT    NOT NULL,
  updated_at  INTEGER NOT NULL
);
```

### 2.9 `settings` 키

| key | 값 예 | 쓰는 곳 |
|---|---|---|
| `schema_version` | `1` | §1 |
| `last_order_id` | `1796633400123000` | 주문 ID 채번의 직전 값 ([orders §1](orders.md)). 서버를 다시 켜도 뒤로 가지 않게 한다 |
| `cast_epoch` | `0` | 지금 DB에 시드된 출연진 세대. [배치 파일](../architecture/onchain_program.md)(§10.3)의 `cast_epoch`와 다르면 §3.2의 다시 시드를 한다 |
| `cluster` | `devnet` | 지금 DB에 시드된 배치 파일의 `cluster` 값. 다르면 §3.2의 다시 시드를 한다 (localnet에서 쓰던 DB로 devnet을 켠 경우) |
| `platform_baseline` | `0` | 재촬영 리셋 때의 플랫폼 수취 계정 잔액. 화면의 "플랫폼 누적 몫" = 현재 잔액 − 이 값 ([ADR-013](../decisions/ADR-013_온체인설계확정_계정형태_register_creator_리셋_order_id.md) #9) |

## 3. 시드

### 3.1 넣는 값

시드의 **주소는 손으로 적지 않는다.** 서버가 시작할 때 배치 파일([onchain_program §10.3](../architecture/onchain_program.md), `src/shared/deployments/<cluster>.json`)을 읽고, PDA와 ATA는 `src/shared/pda.ts`로 계산해 채운다.

| 테이블 | 행 |
|---|---|
| `creators` | `('creator-1', '광안리 로컬 가이드', <creator 지갑>, <escrow PDA>, <creator_token PDA>)` |
| `merchants` | `('merchant-a', '광안리 파도 카페', '식음료', <merchant_a 지갑>, <A의 ATA>, <A vault PDA>, <A vault_token PDA>, 1)` |
| | `('merchant-b', '광안리 등대 소품샵', '여가·기념품', <merchant_b 지갑>, <B의 ATA>, <B vault PDA>, <B vault_token PDA>, 2)` |
| `courses` | `('gwangan-ocean-view', '광안리 로컬 오션뷰 코스', '광안리 해변 카페 → 로컬 소품샵 동선', 'creator-1')` |
| `course_stops` | `('gwangan-ocean-view', 1, 'merchant-a')`, `('gwangan-ocean-view', 2, 'merchant-b')` |
| `settings` | `schema_version = '1'`, `cluster`·`cast_epoch`·`platform_baseline` = 배치 파일 값 (`cast_epoch`·`platform_baseline`이 배치 파일에 없으면 `0`으로 본다), `last_order_id = '0'` |

가게·코스 이름은 [seed_data §2](../FSD/seed_data.md) 그대로다 (실존 가게 이름을 쓰지 않는다). 제작자 표시 이름 `광안리 로컬 가이드`는 화면용 가상 이름이다.

### 3.2 언제 시드하나 (서버 시작 때, 여러 번 해도 같은 결과)

1. 테이블이 없으면 §2 DDL로 만든다.
2. `settings.cast_epoch`가 없거나 배치 파일의 `cast_epoch`와 **다르면**, 또는 `settings.cluster`가 배치 파일의 `cluster`와 **다르면**: `order_pay_attempts`, `order_attestations`, `orders`, `course_selections`를 모두 지우고(순서대로), `course_stops`·`courses`·`merchants`·`creators`를 지운 뒤 §3.1을 다시 넣는다. 재촬영 리셋(`3_reset_demo.ts`)으로 가게 A·제작자 지갑이 바뀐 경우가 여기에 해당한다.
3. 같으면 아무것도 하지 않는다 (주문·서명 기록 유지).

DB를 지우는 것은 안전하다. 결제된 주문은 온체인 `OrderRecord`에 남아 있고, 지워진 `pending` 주문의 QR은 `ORDER_NOT_FOUND`가 된다.

## 4. 어느 API가 어느 테이블을 쓰나

| API | 읽기 | 쓰기 |
|---|---|---|
| `POST /api/orders` | `merchants`, `settings(last_order_id)` | `orders`(INSERT `pending`), `settings(last_order_id)` — **한 트랜잭션** |
| `GET /api/orders/{id}` | `orders`, `merchants`, `course_selections`(`?wallet=`), `courses`, `course_stops`, `creators`, `order_attestations`(영수증의 `course`), `order_pay_attempts`(`last_attempt`) | `orders`(온체인 확인 뒤 `paid`와 영수증 캐시 UPDATE) |
| `GET /api/orders?merchant_id=` | `orders`, `merchants` | — |
| `GET /api/pay/{id}` | `orders`, `merchants` | — |
| `POST /api/pay/{id}` | `orders`, `merchants`, `course_selections`, `courses`, `course_stops`, `creators` | `order_attestations`(INSERT), `order_pay_attempts`(UPSERT — 발급·거절 모두, ADR-016) |
| `PUT /api/tourist/course` | `courses` | `course_selections`(UPSERT) |
| `GET /api/tourist/course` | `course_selections` | — |
| `GET /api/courses` | `courses`, `course_stops`, `merchants`, `creators` | — |
| `GET /api/merchants/{id}/dashboard` | `merchants`, `orders` | — |
| `GET /api/creators/{id}/earnings` | `creators`, `courses`, `orders`, `merchants` | — |
| `GET /api/tourist/{wallet}/summary` | `merchants` | — |
| `GET /api/merchants` | `merchants` | — |
| `GET /api/demo/platform-summary` | `settings(platform_baseline)` | — |

`paid` 갱신 문 (조건을 걸어 두 번 바뀌지 않게 한다):

```sql
UPDATE orders
   SET status = 'paid', tourist_wallet = ?, creator_wallet = ?, ad_fee = ?, creator_share = ?,
       point_share = ?, platform_share = ?, visit_seq = ?, on_course = ?, rewarded = ?, paid_at = ?
 WHERE order_id = ? AND status = 'pending';

UPDATE orders SET tx_signature = ?, vault_balance_after = ?
 WHERE order_id = ? AND status = 'paid' AND tx_signature IS NULL;
```

## 5. 저장하지 않는 것 (항상 온체인에서 읽는다)

| 값 | 원본 |
|---|---|
| 금고 잔액, 추천 노출 여부 | `vault_token.amount` (추천 여부는 `≥ 3,000` 비교 결과) |
| 가게 성과 카운터 (신규·재방문·누적 광고비·코스 매출) | `MerchantVault` |
| 방문 횟수 | `VisitRecord.paid_count` |
| 포인트 | `TouristPoints.balance` |
| 제작자 예정 수익 | `CreatorEscrow.pending_amount` |
| 주문의 `expired` 상태 | `now > expires_at`으로 계산 |
