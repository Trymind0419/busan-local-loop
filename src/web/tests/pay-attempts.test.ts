// 결제 시도 기록과 last_attempt 내보내기 (ADR-016, orders §3.3) + 오류 코드 → 팝업 문구 매핑.
// 실행: cd src/web && bun run test   (RPC에 연결하지 않는다. SQLite는 임시 파일)
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { Keypair } from "@solana/web3.js";
import type { Deployment } from "@shared/env";
import { getLastAttempt, recordAttempt, recordAttemptSafe, safeDetails, shortAccount } from "@/lib/server/attempts";
import { openDb, type DB, type SeedAddresses } from "@/lib/server/db";
import { ApiError, ERROR_CODES, scrub } from "@/lib/server/http";
import { attemptCopy, insecureQrCopy, PAY_BLOCK_COPY, payBlockCopy, txFailureCopy } from "@/lib/payBlock";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "payblock-test-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const key = () => Keypair.generate().publicKey.toBase58();
const addrs: SeedAddresses = {
  creators: [{ id: "creator-1", wallet: key(), escrow: key(), escrowToken: key() }],
  merchants: [
    { id: "merchant-a", wallet: key(), receiveToken: key(), vault: key(), vaultToken: key() },
    { id: "merchant-b", wallet: key(), receiveToken: key(), vault: key(), vaultToken: key() },
  ],
};
const dep = (epoch: number) => ({ cluster: "localnet", cast_epoch: epoch, platform_baseline: 0 }) as unknown as Deployment;

function freshDb(name: string, epoch = 1): { db: DB; file: string } {
  const file = path.join(dir, `${name}.sqlite`);
  return { db: openDb(file, dep(epoch), addrs), file };
}

function insertOrder(db: DB, orderId: string) {
  const m = addrs.merchants[0];
  db.prepare(
    `INSERT INTO orders (order_id, merchant_id, merchant_wallet, receive_token_account, payment_mint, amount, ttl_seconds, created_at, expires_at, status)
     VALUES (?, 'merchant-a', ?, ?, ?, 30000, 300, 1000, 1300, 'pending')`,
  ).run(orderId, m.wallet, m.receiveToken, key());
}

const TOURIST = key();
const ORDER = "1796633400123000";

test("거절 기록: 코드·메시지·details(숫자)·줄인 지갑 주소·seq 1", () => {
  const { db } = freshDb("rejected");
  insertOrder(db, ORDER);
  assert.equal(getLastAttempt(db, ORDER), null, "시도 전에는 null");
  const err = new ApiError("INSUFFICIENT_TOKEN", "결제 토큰이 부족합니다", { balance: 13000, amount: 30000 });
  assert.equal(recordAttempt(db, ORDER, TOURIST, { kind: "rejected", error: err }, 1111), true);
  const a = getLastAttempt(db, ORDER)!;
  assert.deepEqual(a, {
    seq: 1,
    kind: "rejected",
    code: "INSUFFICIENT_TOKEN",
    message: "결제 토큰이 부족합니다",
    details: { balance: 13000, amount: 30000 },
    at: 1111,
    account: `${TOURIST.slice(0, 4)}…${TOURIST.slice(-4)}`,
  });
});

test("발급 기록: issued + 지갑에 보낸 message + {on_course, expect_reward}, code는 null", () => {
  const { db } = freshDb("issued");
  insertOrder(db, ORDER);
  recordAttempt(db, ORDER, TOURIST, { kind: "issued", message: "광안리 파도 카페 30,000원 · 예상 적립 포인트 600", details: { on_course: true, expect_reward: true } }, 2222);
  const a = getLastAttempt(db, ORDER)!;
  assert.equal(a.kind, "issued");
  assert.equal(a.code, null);
  assert.equal(a.seq, 1);
  assert.equal(a.message, "광안리 파도 카페 30,000원 · 예상 적립 포인트 600");
  assert.deepEqual(a.details, { on_course: true, expect_reward: true });
});

test("덮어쓰기: 주문당 1줄, 시도마다 seq +1, 마지막 시도만 남는다 (거절 → 발급 → 거절)", () => {
  const { db } = freshDb("overwrite");
  insertOrder(db, ORDER);
  recordAttempt(db, ORDER, TOURIST, { kind: "rejected", error: new ApiError("INSUFFICIENT_SOL", "수수료용 devnet SOL이 부족합니다", { required_lamports: 1845975, balance_lamports: 5000 }) }, 10);
  recordAttempt(db, ORDER, TOURIST, { kind: "issued", message: "결제 내용", details: { on_course: false, expect_reward: false } }, 20);
  let a = getLastAttempt(db, ORDER)!;
  assert.equal(a.seq, 2);
  assert.equal(a.kind, "issued");
  assert.equal(a.code, null);
  assert.deepEqual(a.details, { on_course: false, expect_reward: false }, "앞 시도의 details가 남지 않는다");
  recordAttempt(db, ORDER, "형식이-틀린-주소", { kind: "rejected", error: new ApiError("ORDER_EXPIRED", "주문이 만료되었습니다", { expires_at: 1300 }) }, 30);
  a = getLastAttempt(db, ORDER)!;
  assert.equal(a.seq, 3);
  assert.equal(a.code, "ORDER_EXPIRED");
  assert.equal(a.at, 30);
  assert.equal(a.account, null, "형식이 틀린 지갑 주소는 null");
  const n = db.prepare("SELECT COUNT(*) AS n FROM order_pay_attempts").get() as { n: number };
  assert.equal(n.n, 1);
});

test("주문이 없거나 주문 번호 형식이 틀리면 기록하지 않는다 (예외 없음)", () => {
  const { db } = freshDb("noorder");
  assert.equal(recordAttempt(db, "999", TOURIST, { kind: "issued", message: "x" }), false);
  assert.equal(recordAttempt(db, "abc", TOURIST, { kind: "issued", message: "x" }), false);
  assert.doesNotThrow(() => recordAttemptSafe(db, "abc", TOURIST, { kind: "issued", message: "x" }));
  const n = db.prepare("SELECT COUNT(*) AS n FROM order_pay_attempts").get() as { n: number };
  assert.equal(n.n, 0);
});

test("비밀 값: RPC 원문·URL은 버리고 공개키는 줄이며 메시지의 RPC 주소는 가린다", () => {
  const { db } = freshDb("secret");
  insertOrder(db, ORDER);
  const wallet = key();
  const err = new ApiError("RPC_ERROR", "fetch failed https://devnet.helius-rpc.com/?api-key=SECRET123 응답 없음", {
    cause: "fetch failed https://devnet.helius-rpc.com/?api-key=SECRET123",
    no_reward_url: "solana:https%3A%2F%2Fx",
    expected: wallet,
    field: "account",
    nested: { a: 1 },
  });
  recordAttempt(db, ORDER, TOURIST, { kind: "rejected", error: err });
  const a = getLastAttempt(db, ORDER)!;
  assert.ok(!JSON.stringify(a).includes("SECRET123"), "API 키가 남으면 안 된다");
  assert.ok(!JSON.stringify(a).includes(wallet), "전체 지갑 주소가 남으면 안 된다");
  assert.deepEqual(a.details, { expected: `${wallet.slice(0, 4)}…${wallet.slice(-4)}`, field: "account" });
  assert.equal(a.message, scrub(err.message));
  const raw = db.prepare("SELECT account FROM order_pay_attempts WHERE order_id = ?").get(ORDER) as { account: string };
  assert.equal(raw.account.length, 9, "DB에도 줄인 주소만 저장한다");
});

test("safeDetails / shortAccount", () => {
  const k = key();
  assert.equal(shortAccount(k), `${k.slice(0, 4)}…${k.slice(-4)}`);
  assert.equal(shortAccount(123), null);
  assert.equal(shortAccount("nope"), null);
  assert.deepEqual(safeDetails({ a: 1, b: true, c: "text", d: NaN, field: "account" }), { a: 1, b: true, field: "account" });
  assert.deepEqual(safeDetails({ field: "order_id" }), { field: "order_id" });
  // field는 허용 목록(account·order_id)만 — 임의 문자열·전체 공개키는 버린다 (Codex 4f 🟡)
  assert.deepEqual(safeDetails({ field: "amount" }), {});
  assert.deepEqual(safeDetails({ field: "아무 말이나 넣은 문자열" }), {});
  assert.deepEqual(safeDetails({ field: k }), {});
  assert.deepEqual(safeDetails({ field: 42 }), {}, "숫자 field도 버린다");
  assert.deepEqual(safeDetails({ field: false }), {}, "참거짓 field도 버린다");
  assert.deepEqual(safeDetails(undefined), {});
});

test("다시 시드(cast_epoch 변경)하면 시도 기록도 지워진다", () => {
  const { db, file } = freshDb("reseed", 1);
  insertOrder(db, ORDER);
  recordAttempt(db, ORDER, TOURIST, { kind: "issued", message: "x" });
  db.close();
  const db2 = openDb(file, dep(2), addrs);
  const n = db2.prepare("SELECT COUNT(*) AS n FROM order_pay_attempts").get() as { n: number };
  assert.equal(n.n, 0);
  db2.close();
});

test("기존 DB(시도 표 없음)를 열면 표만 더해지고 주문은 남는다 (SCHEMA_VERSION 그대로)", () => {
  const { db, file } = freshDb("migrate", 1);
  insertOrder(db, ORDER);
  db.exec("DROP TABLE order_pay_attempts");
  db.close();
  const db2 = openDb(file, dep(1), addrs);
  assert.ok(db2.prepare("SELECT 1 FROM orders WHERE order_id = ?").get(ORDER), "주문 유지");
  assert.equal(recordAttempt(db2, ORDER, TOURIST, { kind: "issued", message: "x" }), true);
  db2.close();
});

// ───────────── 문구 매핑 ─────────────

test("팝업 문구가 http.ts의 오류 코드를 빠짐없이 덮는다", () => {
  assert.ok(ERROR_CODES.length >= 18);
  for (const code of ERROR_CODES) {
    assert.equal(typeof PAY_BLOCK_COPY[code], "function", `${code} 문구 없음`);
    for (const viewer of ["merchant", "tourist"] as const) {
      const c = payBlockCopy(code, {}, viewer, "서버 문구");
      assert.ok(c.title.length > 0 && c.action.length > 0, `${code}/${viewer} 빈 문구`);
      assert.equal(c.code, code);
      assert.ok(!/죄송|미안/.test(c.title + c.action + (c.facts ?? "")), `${code}: 사과하지 않는다`);
    }
  }
  assert.deepEqual(Object.keys(PAY_BLOCK_COPY).sort(), [...ERROR_CODES].sort(), "없는 코드의 문구가 남아 있지 않다");
});

test("잔액 부족 문구에 숫자가 화면 표기 규칙으로 들어간다", () => {
  const c = payBlockCopy("INSUFFICIENT_TOKEN", { balance: 13000, amount: 30000 }, "merchant");
  assert.match(c.facts!, /13,000원/);
  assert.match(c.facts!, /30,000원/);
  assert.match(c.facts!, /17,000원 부족/);
  assert.match(c.action, /금액을 줄/);
  const sol = payBlockCopy("INSUFFICIENT_SOL", { required_lamports: 1_845_975, balance_lamports: 500_000 }, "merchant");
  assert.match(sol.facts!, /0\.0018 SOL/);
  assert.match(sol.facts!, /0\.0005 SOL/);
  const reward = payBlockCopy("REWARD_UNAVAILABLE", { vault_balance: 2000, required_ad_fee: 3000 }, "merchant");
  assert.match(reward.facts!, /2,000원 < 이번 광고비 3,000원/);
  assert.match(reward.action, /보상 없이 결제/);
});

test("가게 화면 문구: 거절만 팝업, 줄인 지갑 주소를 덧붙인다 / 모르는 코드는 서버 문구로", () => {
  const base = { seq: 1, message: "결제 토큰이 부족합니다", at: 1, account: "8vCx…3Jj7" };
  assert.equal(attemptCopy({ ...base, kind: "issued", code: null, details: {} }), null);
  assert.equal(attemptCopy(null), null);
  const c = attemptCopy({ ...base, kind: "rejected", code: "INSUFFICIENT_TOKEN", details: { balance: 13000, amount: 30000 } })!;
  assert.match(c.facts!, /손님 지갑 8vCx…3Jj7/);
  const u = payBlockCopy("HTTP_503", {}, "merchant", "Service Unavailable");
  assert.equal(u.facts, "Service Unavailable");
});

test("https가 아닌 QR 팝업은 주소의 origin과 터널·PUBLIC_BASE_URL 안내를 보인다", () => {
  const c = insecureQrCopy("solana:http://127.0.0.1:9100/api/pay/1796633400123000");
  assert.match(c.facts!, /http:\/\/127\.0\.0\.1:9100/);
  assert.match(c.action, /PUBLIC_BASE_URL/);
});

test("관광객 웹 결제: 취소·예산 부족·blockhash는 팝업이 아니고, 프로그램 거절은 팝업", () => {
  assert.equal(txFailureCopy({ kind: "user_rejected", text: "", code: null }), null);
  assert.equal(txFailureCopy({ kind: "budget", text: "", code: 6002 }), null);
  assert.equal(txFailureCopy({ kind: "blockhash", text: "", code: null }), null);
  assert.equal(txFailureCopy({ kind: "expired", text: "주문이 만료되었습니다", code: 6001 })!.code, "ORDER_EXPIRED");
  const other = txFailureCopy({ kind: "other", text: "거래 실패: x", code: 6000 })!;
  assert.equal(other.code, "TX_6000");
  assert.match(other.facts!, /오류 6000/);
});
