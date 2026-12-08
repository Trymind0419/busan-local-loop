// SQLite (sqlite_schema.md) — Node 내장 node:sqlite를 쓴다 (네이티브 빌드 없음).
// 이 DB는 결제 결과의 기준이 아니다: 메타데이터·주문(결제 전 약속)·코스 선택·서명 기록·온체인 값의 캐시만 둔다.
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync as DatabaseSyncT } from "node:sqlite";
import type { Deployment } from "@shared/env";

// 번들러가 node:sqlite를 해석하지 않게 런타임에 꺼낸다.
const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

export type DB = DatabaseSyncT;

export const SCHEMA_VERSION = "1";

const DDL = `
CREATE TABLE IF NOT EXISTS creators (
  id                    TEXT    PRIMARY KEY,
  display_name          TEXT    NOT NULL,
  wallet                TEXT    NOT NULL UNIQUE,
  escrow_pda            TEXT    NOT NULL,
  escrow_token_account  TEXT    NOT NULL,
  created_at            INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS merchants (
  id                     TEXT    PRIMARY KEY,
  name                   TEXT    NOT NULL,
  category               TEXT    NOT NULL,
  wallet                 TEXT    NOT NULL UNIQUE,
  receive_token_account  TEXT    NOT NULL,
  vault_pda              TEXT    NOT NULL,
  vault_token_account    TEXT    NOT NULL,
  sort_order             INTEGER NOT NULL DEFAULT 0,
  created_at             INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS courses (
  id           TEXT    PRIMARY KEY,
  title        TEXT    NOT NULL,
  description  TEXT,
  creator_id   TEXT    NOT NULL REFERENCES creators(id),
  created_at   INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS course_stops (
  course_id    TEXT    NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  seq          INTEGER NOT NULL CHECK (seq >= 1),
  merchant_id  TEXT    NOT NULL REFERENCES merchants(id),
  PRIMARY KEY (course_id, seq),
  UNIQUE (course_id, merchant_id)
);
CREATE TABLE IF NOT EXISTS orders (
  order_id               TEXT    PRIMARY KEY
                         CHECK (length(order_id) BETWEEN 1 AND 20 AND order_id NOT GLOB '*[^0-9]*'),
  merchant_id            TEXT    NOT NULL REFERENCES merchants(id),
  merchant_wallet        TEXT    NOT NULL,
  receive_token_account  TEXT    NOT NULL,
  payment_mint           TEXT    NOT NULL,
  amount                 INTEGER NOT NULL CHECK (amount BETWEEN 1000 AND 10000000),
  ttl_seconds            INTEGER NOT NULL CHECK (ttl_seconds BETWEEN 1 AND 3600),
  created_at             INTEGER NOT NULL,
  expires_at             INTEGER NOT NULL,
  status                 TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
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
  tx_signature           TEXT,
  vault_balance_after    INTEGER,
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
CREATE TABLE IF NOT EXISTS course_selections (
  wallet       TEXT    PRIMARY KEY,
  course_id    TEXT    REFERENCES courses(id),
  selected_at  INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS order_attestations (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id        TEXT    NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  tourist_wallet  TEXT    NOT NULL,
  course_id       TEXT,
  creator_wallet  TEXT    NOT NULL,
  on_course       INTEGER NOT NULL CHECK (on_course IN (0, 1)),
  expect_reward   INTEGER NOT NULL CHECK (expect_reward IN (0, 1)),
  blockhash       TEXT    NOT NULL,
  message_sha256  TEXT    NOT NULL,
  signed_at       INTEGER NOT NULL,
  CHECK (expect_reward = 0 OR on_course = 1)
);
CREATE INDEX IF NOT EXISTS idx_attest_order ON order_attestations (order_id, signed_at);
CREATE TABLE IF NOT EXISTS order_pay_attempts (
  order_id  TEXT    PRIMARY KEY REFERENCES orders(order_id) ON DELETE CASCADE,
  seq       INTEGER NOT NULL CHECK (seq >= 1),
  kind      TEXT    NOT NULL CHECK (kind IN ('rejected', 'issued')),
  code      TEXT,
  message   TEXT    NOT NULL,
  details   TEXT    NOT NULL DEFAULT '{}',
  account   TEXT,
  at        INTEGER NOT NULL,
  CHECK ((kind = 'rejected') = (code IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS settings (
  key         TEXT    PRIMARY KEY,
  value       TEXT    NOT NULL,
  updated_at  INTEGER NOT NULL
);
`;

/** 화면용 문구 — 배치 파일에는 두지 않는다 (sqlite_schema §3.1, seed_data §2). */
export const SEED_TEXT = {
  creators: { "creator-1": { display_name: "광안리 로컬 가이드" } } as Record<string, { display_name: string }>,
  merchants: {
    "merchant-a": { name: "광안리 파도 카페", category: "식음료", sort_order: 1 },
    "merchant-b": { name: "광안리 등대 소품샵", category: "여가·기념품", sort_order: 2 },
  } as Record<string, { name: string; category: string; sort_order: number }>,
  course: {
    id: "gwangan-ocean-view",
    title: "광안리 로컬 오션뷰 코스",
    description: "광안리 해변 카페 → 로컬 소품샵 동선",
    creator_id: "creator-1",
    stops: ["merchant-a", "merchant-b"],
  },
};

export const nowSec = () => Math.floor(Date.now() / 1000);

export function getSetting(db: DB, key: string): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(db: DB, key: string, value: string): void {
  db.prepare(
    "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
  ).run(key, value, nowSec());
}

/** 한 DB 트랜잭션 (BEGIN IMMEDIATE — 동시 채번 방지). */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export interface SeedAddresses {
  creators: { id: string; wallet: string; escrow: string; escrowToken: string }[];
  merchants: { id: string; wallet: string; receiveToken: string; vault: string; vaultToken: string }[];
}

/** 연결 + 스키마 + 시드 (§3.2: cast_epoch·cluster가 같으면 아무것도 하지 않는다). */
export function openDb(file: string, dep: Deployment, addrs: SeedAddresses): DB {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  db.exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);");
  const ver = getSetting(db, "schema_version");
  if (ver !== null && ver !== SCHEMA_VERSION) {
    // 데모: 마이그레이션 없음 — 파일을 지우고 다시 만든다.
    db.close();
    for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
    db = new DatabaseSync(file);
    db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  }
  db.exec(DDL);

  if (needSeed(db, dep)) seed(db, dep, addrs);
  return db;
}

function needSeed(db: DB, dep: Deployment): boolean {
  return (
    getSetting(db, "schema_version") === null ||
    getSetting(db, "cast_epoch") !== String(dep.cast_epoch ?? 0) ||
    getSetting(db, "cluster") !== dep.cluster
  );
}

function seed(db: DB, dep: Deployment, addrs: SeedAddresses): void {
  const t = nowSec();
  tx(db, () => {
    // 동시에 시작한 다른 프로세스가 먼저 채웠을 수 있다 — 쓰기 잠금(BEGIN IMMEDIATE) 안에서 다시 본다.
    if (!needSeed(db, dep)) return;
    // 테이블 이름은 이 고정 목록에서만 넣는다 (사용자 입력은 모두 바인딩 인자).
    for (const table of ["order_pay_attempts", "order_attestations", "orders","course_selections", "course_stops", "courses", "merchants", "creators"]) {
      db.exec(`DELETE FROM ${table}`);
    }
    const insCreator = db.prepare(
      "INSERT INTO creators (id, display_name, wallet, escrow_pda, escrow_token_account, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    for (const c of addrs.creators) {
      insCreator.run(c.id, SEED_TEXT.creators[c.id]?.display_name ?? c.id, c.wallet, c.escrow, c.escrowToken, t);
    }
    const insMerchant = db.prepare(
      "INSERT INTO merchants (id, name, category, wallet, receive_token_account, vault_pda, vault_token_account, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    for (const m of addrs.merchants) {
      const text = SEED_TEXT.merchants[m.id] ?? { name: m.id, category: "-", sort_order: 9 };
      insMerchant.run(m.id, text.name, text.category, m.wallet, m.receiveToken, m.vault, m.vaultToken, text.sort_order, t);
    }
    const c = SEED_TEXT.course;
    db.prepare("INSERT INTO courses (id, title, description, creator_id, created_at) VALUES (?, ?, ?, ?, ?)").run(
      c.id,
      c.title,
      c.description,
      c.creator_id,
      t,
    );
    c.stops.forEach((mid, i) => {
      db.prepare("INSERT INTO course_stops (course_id, seq, merchant_id) VALUES (?, ?, ?)").run(c.id, i + 1, mid);
    });
    setSetting(db, "schema_version", SCHEMA_VERSION);
    setSetting(db, "cluster", dep.cluster);
    setSetting(db, "cast_epoch", String(dep.cast_epoch ?? 0));
    setSetting(db, "platform_baseline", String(dep.platform_baseline ?? 0));
    setSetting(db, "last_order_id", "0");
  });
}
