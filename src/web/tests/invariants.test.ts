// 공동 서명 직전 불변식 (solana_pay §5, ADR-015 #3) — 정상 거래는 통과하고,
// 제작자 계정·민트·수취 계정·플랫폼 서명자·보상 플래그가 기대값과 다르면 플랫폼 서명 전에 INTERNAL로 끝난다.
// 실행: cd src/web && bun run test   (RPC에 연결하지 않는다)
import assert from "node:assert/strict";
import { test } from "node:test";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { paymentAta, pointReservePda } from "@shared/pda";
import { buildPayTransaction, makeProgram } from "@shared/tx";
import type { Ctx, OnchainConfig } from "@/lib/server/ctx";
import { ApiError } from "@/lib/server/http";
import { assertInvariants } from "@/lib/server/pay";

const program = makeProgram(new Connection("http://127.0.0.1:1")); // 연결하지 않는다
const kp = () => Keypair.generate().publicKey;
const BLOCKHASH = "11111111111111111111111111111111";

const platform = Keypair.generate();
const mint = kp();
const tourist = kp();
const merchant = kp();
const creator = kp();

const ctx = { program, platform, mint } as unknown as Ctx;
const cfgFor = (m: PublicKey, authority = platform.publicKey): OnchainConfig => ({
  authority,
  paymentMint: m,
  platformToken: paymentAta(authority, m),
  pointReserveToken: pointReservePda()[0],
  bps: { adFeeBps: 1000, creatorBps: 4000, pointBps: 2000 },
});
const cfg = cfgFor(mint);

const row = {
  order_id: "1796633400123000",
  amount: 30_000,
  expires_at: 1796633700,
  merchant_wallet: merchant.toBase58(),
  receive_token_account: paymentAta(merchant, mint).toBase58(),
  payment_mint: mint.toBase58(),
};
const course = { onCourse: true, creatorWallet: creator.toBase58() };

async function build(over: {
  creator?: PublicKey;
  config?: OnchainConfig;
  receive?: PublicKey;
  onCourse?: boolean;
  expectReward?: boolean;
  amount?: bigint;
} = {}): Promise<Transaction> {
  const built = await buildPayTransaction(
    {
      program,
      orderId: BigInt(row.order_id),
      amount: over.amount ?? BigInt(row.amount),
      expiresAt: row.expires_at,
      onCourse: over.onCourse ?? true,
      expectReward: over.expectReward ?? true,
      tourist,
      merchant,
      merchantReceiveToken: over.receive ?? new PublicKey(row.receive_token_account),
      creator: over.creator ?? creator,
      config: over.config ?? cfg,
    },
    BLOCKHASH,
  );
  // 서버와 같이 직렬화해 되읽은 거래로 검사한다.
  return Transaction.from(built.serialize({ requireAllSignatures: false, verifySignatures: false }));
}

const isInternal = (why: RegExp) => (e: unknown) => {
  assert.ok(e instanceof ApiError, "ApiError여야 한다");
  assert.equal(e.code, "INTERNAL");
  assert.match(e.message, why);
  return true;
};

test("정상 pay 거래는 통과한다 (코스 결제·보상)", async () => {
  const tx = await build();
  assert.doesNotThrow(() => assertInvariants(ctx, tx, row, tourist, course, true, cfg));
});

test("코스 밖 결제(보상 없음)도 통과한다", async () => {
  const tx = await build({ onCourse: false, expectReward: false });
  assert.doesNotThrow(() => assertInvariants(ctx, tx, row, tourist, { ...course, onCourse: false }, false, cfg));
});

test("다른 제작자의 creator_escrow로 조립된 거래는 서명 전에 INTERNAL", async () => {
  const tx = await build({ creator: kp() });
  assert.throws(() => assertInvariants(ctx, tx, row, tourist, course, true, cfg), isInternal(/creator_escrow/));
});

test("주문에 저장된 payment_mint가 배치 민트와 다르면 INTERNAL", async () => {
  const tx = await build();
  assert.throws(
    () => assertInvariants(ctx, tx, { ...row, payment_mint: kp().toBase58() }, tourist, course, true, cfg),
    isInternal(/payment_mint/),
  );
});

test("체인 Config의 민트가 배치 민트와 다르면(다른 민트로 조립) INTERNAL", async () => {
  const other = cfgFor(kp());
  const tx = await build({ config: other });
  assert.throws(() => assertInvariants(ctx, tx, row, tourist, course, true, other), isInternal(/payment_mint/));
});

test("수취 계정이 가게 ATA가 아니면 INTERNAL", async () => {
  const bad = kp();
  const tx = await build({ receive: bad });
  assert.throws(
    () => assertInvariants(ctx, tx, { ...row, receive_token_account: bad.toBase58() }, tourist, course, true, cfg),
    isInternal(/수취 계정/),
  );
});

test("Config의 authority가 서버 플랫폼 키가 아니면(platform_signer 다름) INTERNAL", async () => {
  const other = cfgFor(mint, kp());
  const tx = await build({ config: other });
  assert.throws(() => assertInvariants(ctx, tx, row, tourist, course, true, other), isInternal(/platform/));
});

test("금액이 주문과 다르면 INTERNAL", async () => {
  const tx = await build({ amount: 3_000n });
  assert.throws(() => assertInvariants(ctx, tx, row, tourist, course, true, cfg), isInternal(/amount/));
});

test("화면이 승인받지 않은 보상 플래그(코스 밖인데 expect_reward)는 INTERNAL", async () => {
  const tx = await build({ onCourse: false, expectReward: true });
  assert.throws(
    () => assertInvariants(ctx, tx, row, tourist, { ...course, onCourse: false }, true, cfg),
    isInternal(/expect_reward|보상/),
  );
});

test("관광객이 그 코스의 제작자면 INTERNAL", async () => {
  const tx = await build();
  assert.throws(
    () => assertInvariants(ctx, tx, row, tourist, { onCourse: true, creatorWallet: tourist.toBase58() }, true, cfg),
    isInternal(/creator_escrow|제작자/),
  );
});
