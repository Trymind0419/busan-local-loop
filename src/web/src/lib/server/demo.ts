// 데모 전용 (DEMO_MODE=true일 때만): 플랫폼 키 인출 시도, 데모 지갑 서명 보조, 변조 거래 거절, 가게 예치·인출 거래 조립.
import { createHash } from "node:crypto";
import { PublicKey, SendTransactionError, Transaction } from "@solana/web3.js";
import { loadKey } from "@shared/env";
import { paymentAta } from "@shared/pda";
import { buildDepositInstruction, buildPayTransaction, buildWithdrawInstruction } from "@shared/tx";
import type { DemoWallet } from "@/lib/types";
import { programErrorCode, vaultBalance } from "./chain";
import { getOnchainConfig, type Ctx } from "./ctx";
import { nowSec } from "./db";
import { ApiError, scrub } from "./http";
import { decideCourse, getMerchant, getOrderRow } from "./orders";
import { assertInvariants } from "./pay";
import { calcSplit } from "@shared/settlement";

export function requireDemo(ctx: Ctx): void {
  if (!ctx.env.demoMode) throw new ApiError("DEMO_DISABLED", "데모 기능이 꺼져 있습니다 (DEMO_MODE=false)");
}

/** 데모 지갑 목록 — 키 파일 이름(key)으로 서명 보조를 부른다. platform·creator 키는 내놓지 않는다. */
export function demoWallets(ctx: Ctx): DemoWallet[] {
  const names: Record<string, string> = {
    "tourist-1": "관광객 지갑 1",
    "tourist-2": "관광객 지갑 2",
    "merchant-a": "광안리 파도 카페 (가게 A)",
    "merchant-b": "광안리 등대 소품샵 (가게 B)",
  };
  return [
    ...ctx.dep.tourists.map((t) => ({ key: t.key, role: "tourist" as const, id: t.id, label: names[t.id] ?? t.id, wallet: t.wallet })),
    ...ctx.dep.merchants.map((m) => ({ key: m.key, role: "merchant" as const, id: m.id, label: names[m.id] ?? m.id, wallet: m.wallet })),
  ];
}

/** 서명 보조가 받아 주는 거래의 유효 시간 (서버 발급 뒤). blockhash 수명(약 60~90초)보다 조금 길게. */
const ISSUED_TTL_SEC = 120;

/** `POST /api/merchants/{id}/tx`가 발급한 가게 거래의 메시지 해시 (한 번 쓰면 지운다). 프로세스 메모리에만 둔다. */
type IssuedMerchantTx = { wallet: string; action: "deposit" | "withdraw"; exp: number };
const g = globalThis as unknown as { __issuedMerchantTx?: Map<string, IssuedMerchantTx> };
const issuedMerchantTx = (g.__issuedMerchantTx ??= new Map());

const sha256Hex = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

function decodeIx(ctx: Ctx, data: Buffer): string | null {
  // BorshInstructionCoder.decode (타입 선언의 InstructionCoder에는 빠져 있다)
  const coder = ctx.program.coder.instruction as unknown as { decode(data: Buffer): { name: string } | null };
  try {
    return coder.decode(data)?.name ?? null;
  } catch {
    return null;
  }
}

/**
 * 서명 보조: 데모 키로 거래에 서명만 해서 돌려준다 (보내는 것은 화면이 한다 — 지갑 경로와 같은 흐름).
 * 호출 전에 라우트가 DEMO_MODE와 loopback을 확인한다. 여기서는 **서버가 방금 발급한 거래인지** 본다 (ADR-015 #2):
 * - 관광객 키: 명령 1개 `pay`, 관광객 자리 = 그 키, 메시지 해시가 최근 order_attestations(그 관광객)에 있다.
 * - 가게 키: 명령 1개 `deposit`·`withdraw`, 가게 자리 = 그 키, 메시지 해시가 이 서버가 발급한 가게 거래 목록에 있다.
 */
export function assistSign(ctx: Ctx, body: { key?: unknown; transaction?: unknown }): { transaction: string } {
  requireDemo(ctx);
  const w = demoWallets(ctx).find((d) => d.key === body.key);
  if (!w) throw new ApiError("INVALID_REQUEST", "데모 지갑이 아닙니다", { field: "key" });
  if (typeof body.transaction !== "string") throw new ApiError("INVALID_REQUEST", "거래가 필요합니다", { field: "transaction" });
  let tx: Transaction;
  try {
    tx = Transaction.from(Buffer.from(body.transaction, "base64"));
  } catch {
    throw new ApiError("INVALID_REQUEST", "거래 형식 오류", { field: "transaction" });
  }
  const kp = loadKey(ctx.env, w.key);
  if (kp.publicKey.toBase58() !== w.wallet) throw new ApiError("INTERNAL", `${w.key} 키 파일이 배치 파일 주소와 다르다`);
  if (!tx.feePayer?.equals(kp.publicKey)) throw new ApiError("INVALID_REQUEST", "fee payer가 이 데모 지갑이 아닙니다");
  if (tx.instructions.length !== 1 || !tx.instructions[0].programId.equals(ctx.program.programId)) {
    throw new ApiError("INVALID_REQUEST", "ad_vault 명령 하나만 서명합니다");
  }
  const ix = tx.instructions[0];
  const name = decodeIx(ctx, ix.data);
  const sha = sha256Hex(tx.serializeMessage());
  const now = nowSec();

  if (w.role === "tourist") {
    if (name !== "pay") throw new ApiError("INVALID_REQUEST", "관광객 데모 지갑은 결제(pay)만 서명합니다");
    if (!ix.keys[0]?.pubkey.equals(kp.publicKey)) throw new ApiError("INVALID_REQUEST", "결제의 관광객이 이 데모 지갑이 아닙니다");
    const att = ctx.db
      .prepare(`SELECT 1 FROM order_attestations WHERE message_sha256 = ? AND tourist_wallet = ? AND signed_at >= ? LIMIT 1`)
      .get(sha, w.wallet, now - ISSUED_TTL_SEC);
    if (!att) throw new ApiError("INVALID_REQUEST", "서버가 방금 발급한 결제 거래가 아닙니다 (다시 결제를 눌러 주세요)");
  } else {
    if (name !== "deposit" && name !== "withdraw") throw new ApiError("INVALID_REQUEST", "가게 데모 지갑은 예치·인출만 서명합니다");
    // deposit·withdraw 모두 계정 0이 merchant 서명자다.
    if (!ix.keys[0]?.pubkey.equals(kp.publicKey)) throw new ApiError("INVALID_REQUEST", "거래의 가게가 이 데모 지갑이 아닙니다");
    for (const [k, v] of issuedMerchantTx) if (v.exp < now) issuedMerchantTx.delete(k);
    const issued = issuedMerchantTx.get(sha);
    if (!issued || issued.wallet !== w.wallet || issued.action !== name) {
      throw new ApiError("INVALID_REQUEST", "서버가 방금 발급한 예치·인출 거래가 아닙니다 (다시 눌러 주세요)");
    }
    issuedMerchantTx.delete(sha);
  }
  tx.partialSign(kp);
  return { transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64") };
}

/** 가게 예치·인출 거래 조립 (서명 없음). 서명·전송은 가게 지갑(또는 서명 보조)이 한다. */
export async function buildMerchantTx(
  ctx: Ctx,
  merchantId: string,
  body: { action?: unknown; amount?: unknown; wallet?: unknown },
): Promise<{ transaction: string; blockhash: string; last_valid_block_height: number }> {
  const m = getMerchant(ctx, merchantId);
  if (body.action !== "deposit" && body.action !== "withdraw") {
    throw new ApiError("INVALID_REQUEST", "action은 deposit 또는 withdraw", { field: "action" });
  }
  const amount = body.amount;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new ApiError("INVALID_REQUEST", "금액은 1 이상의 정수입니다", { field: "amount" });
  }
  if (body.wallet !== m.wallet) {
    // deposit의 금고 주소는 서명한 지갑으로 정해진다 — 다른 지갑으로 만들면 그 지갑의 금고가 생긴다.
    throw new ApiError("WALLET_MISMATCH", `${m.name} 지갑(${m.wallet.slice(0, 4)}…)으로 바꿔 주세요`, { expected: m.wallet });
  }
  const cfg = await getOnchainConfig(ctx);
  const merchant = new PublicKey(m.wallet);
  const ix =
    body.action === "deposit"
      ? await buildDepositInstruction({ program: ctx.program, merchant, amount: BigInt(amount), config: cfg })
      : await buildWithdrawInstruction({ program: ctx.program, merchant, amount: BigInt(amount), config: cfg });
  const { blockhash, lastValidBlockHeight } = await ctx.connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: merchant, recentBlockhash: blockhash }).add(ix);
  // 서명 보조가 "이 서버가 발급한 거래"인지 확인할 수 있게 메시지 해시를 잠깐 기억한다 (ADR-015 #2).
  issuedMerchantTx.set(sha256Hex(tx.serializeMessage()), { wallet: m.wallet, action: body.action, exp: nowSec() + ISSUED_TTL_SEC });
  return {
    transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
    blockhash,
    last_valid_block_height: lastValidBlockHeight,
  };
}

function errorInfo(e: unknown): { logs: string[]; message: string } {
  const logs = (e instanceof SendTransactionError ? e.logs : (e as { logs?: string[] })?.logs) ?? [];
  return { logs, message: scrub(e instanceof Error ? e.message : String(e)) };
}

/**
 * POST /api/demo/platform-withdraw — 플랫폼 키를 merchant 자리 서명자로 넣어 A 금고 인출을 보내 본다 (6006 기대).
 * `verified`(시연 통과)는 프로그램 오류가 `6006 Unauthorized`이고 전후 금고 잔액이 같을 때만 true다.
 * RPC 오류 등 다른 실패는 `rejected: true, verified: false`(확인 실패)로 돌려준다.
 */
export async function platformWithdraw(ctx: Ctx, body: { merchant_id?: unknown; amount?: unknown }) {
  requireDemo(ctx);
  const m = getMerchant(ctx, typeof body.merchant_id === "string" ? body.merchant_id : "");
  if (body.amount !== undefined && (typeof body.amount !== "number" || !Number.isSafeInteger(body.amount) || body.amount <= 0)) {
    throw new ApiError("INVALID_REQUEST", "금액은 1 이상의 정수입니다", { field: "amount" });
  }
  const before = await vaultBalance(ctx, m.wallet);
  const amount = typeof body.amount === "number" ? body.amount : before || 1;
  const cfg = await getOnchainConfig(ctx);
  const ix = await buildWithdrawInstruction({
    program: ctx.program,
    merchant: new PublicKey(m.wallet),
    amount: BigInt(amount),
    config: cfg,
    signer: ctx.platform.publicKey,
    receiveToken: paymentAta(ctx.platform.publicKey, cfg.paymentMint),
  });
  const { blockhash } = await ctx.connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: ctx.platform.publicKey, recentBlockhash: blockhash }).add(ix);
  tx.sign(ctx.platform);
  let signature: string | null = null;
  let rejected = false;
  let code: number | null = null;
  let logs: string[] = [];
  let message = "";
  try {
    // 거절 확인용이므로 preflight를 켠다 (시뮬레이션 오류도 거절로 센다).
    signature = await ctx.connection.sendRawTransaction(tx.serialize(), { skipPreflight: false, preflightCommitment: "confirmed" });
    const conf = await ctx.connection.confirmTransaction(signature, "confirmed");
    if (conf.value.err) {
      rejected = true;
      const t = await ctx.connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
      logs = t?.meta?.logMessages ?? [];
      code = programErrorCode(logs, JSON.stringify(conf.value.err));
    }
  } catch (e) {
    rejected = true;
    ({ logs, message } = errorInfo(e));
    code = programErrorCode(logs, message);
  }
  const after = await vaultBalance(ctx, m.wallet);
  const names: Record<number, string> = { 6006: "Unauthorized", 2001: "ConstraintHasOne", 2006: "ConstraintSeeds" };
  return {
    rejected,
    verified: rejected && code === 6006 && before === after,
    program_error: code !== null ? { code, name: names[code] ?? `Error ${code}` } : null,
    log_line: logs.find((l) => /Error Code|Error Number|failed/i.test(l)) ?? message.split("\n")[0] ?? null,
    signature,
    vault_balance_before: before,
    vault_balance_after: after,
    attempted_amount: amount,
  };
}

/**
 * POST /api/demo/tamper-attempt — 정상 거래를 공동 서명한 뒤 금액(또는 수취 계정)을 바꾸고 데모 관광객 키로 서명해 보낸다.
 * 서명 검증에서 거절되어야 한다. order_attestations에는 남기지 않는다.
 */
export async function tamperAttempt(ctx: Ctx, body: { order_id?: unknown; tamper?: unknown }) {
  requireDemo(ctx);
  const row = getOrderRow(ctx, typeof body.order_id === "string" ? body.order_id : "");
  if (row.status === "paid") throw new ApiError("ORDER_ALREADY_PAID", "이미 결제된 주문입니다");
  if (nowSec() > row.expires_at) throw new ApiError("ORDER_EXPIRED", "주문이 만료되었습니다");
  const tamper = body.tamper === "merchant" ? "merchant" : "amount";
  const t1 = ctx.dep.tourists[0];
  const tourist = loadKey(ctx.env, t1.key);
  const cfg = await getOnchainConfig(ctx);
  const course = decideCourse(ctx, tourist.publicKey.toBase58(), row.merchant_id);
  const vault = await vaultBalance(ctx, row.merchant_wallet);
  const expectReward = course.onCourse && vault >= Number(calcSplit(row.amount, true, cfg.bps).adFee);
  const { blockhash } = await ctx.connection.getLatestBlockhash("confirmed");
  const built = await buildPayTransaction(
    {
      program: ctx.program,
      orderId: BigInt(row.order_id),
      amount: BigInt(row.amount),
      expiresAt: row.expires_at,
      onCourse: course.onCourse,
      expectReward,
      tourist: tourist.publicKey,
      merchant: new PublicKey(row.merchant_wallet),
      merchantReceiveToken: new PublicKey(row.receive_token_account),
      creator: new PublicKey(course.creatorWallet),
      config: cfg,
    },
    blockhash,
  );
  const tx = Transaction.from(built.serialize({ requireAllSignatures: false, verifySignatures: false }));
  // 변조 시연도 공동 서명은 정상 결제와 같은 불변식을 통과한 거래에만 한다 (ADR-015 #3).
  assertInvariants(ctx, tx, row, tourist.publicKey, course, expectReward, cfg);
  tx.partialSign(ctx.platform);
  // 서명된 바이트를 바꾼다: 메시지에서 명령 데이터의 amount(8바이트, order_id 뒤) 또는 수취 계정 키.
  const wire = Buffer.from(tx.serialize({ requireAllSignatures: false, verifySignatures: false }));
  const msgOffset = 1 + 64 * 2; // 서명 수(1바이트, 2) + 서명 2개
  const msg = wire.subarray(msgOffset);
  let changed = false;
  if (tamper === "amount") {
    // 명령 데이터 = discriminator(8) + order_id(8) + amount(8) …  → 메시지 안에서 그 위치를 찾아 바꾼다.
    const ixData = tx.instructions[0].data;
    const pos = msg.indexOf(ixData);
    if (pos >= 0) {
      const amountPos = pos + 16;
      const cur = msg.readBigUInt64LE(amountPos);
      msg.writeBigUInt64LE(cur / 10n, amountPos); // 30,000 → 3,000
      changed = true;
    }
  } else {
    const other = ctx.dep.merchants.find((m) => m.wallet !== row.merchant_wallet);
    const from = new PublicKey(row.receive_token_account).toBuffer();
    const pos = msg.indexOf(from);
    if (other && pos >= 0) {
      new PublicKey(other.receive_token_account).toBuffer().copy(msg, pos);
      changed = true;
    }
  }
  if (!changed) throw new ApiError("INTERNAL", "변조할 위치를 찾지 못했다");
  // msg는 wire의 일부라 wire가 이미 바뀌었다. 관광객 서명은 바뀐 메시지에 대해 새로 한다 (관광객이 스스로 바꾼 상황).
  // 공동 서명은 옛 메시지에 대한 것 그대로 남는다.
  const tampered = Transaction.from(wire);
  tampered.partialSign(tourist);
  let reason = "";
  let rejected = false;
  try {
    await ctx.connection.sendRawTransaction(tampered.serialize({ requireAllSignatures: true, verifySignatures: false }), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
    reason = "거절되지 않았다 (일어나면 안 된다)";
  } catch (e) {
    const info = errorInfo(e);
    reason = scrub([info.message, ...info.logs].join(" | ")).slice(0, 400);
    rejected = /SignatureFailure|signature verification/i.test(reason);
    if (!rejected) reason = `(서명 검증 외 오류) ${reason}`;
  }
  return { rejected, tamper, reason };
}
