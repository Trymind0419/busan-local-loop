// 온체인 읽기 (잔액·카운터는 항상 온체인에서 읽는다 — sqlite_schema §5).
import { PublicKey } from "@solana/web3.js";
import { readTokenAccount } from "@shared/token2022";
import { creatorPda, orderPda, pointsPda, vaultPda, vaultTokenPda, visitPda } from "@shared/pda";
import type { Ctx } from "./ctx";

const num = (v: { toString(): string } | number | bigint) => Number(v.toString());

export interface VaultState {
  exists: boolean;
  balance: number;
  stats: {
    total_deposited: number;
    total_withdrawn: number;
    total_ad_fee: number;
    reward_sales: number;
    payments: number;
    reward_payments: number;
    new_visitors: number;
    repeat_payments: number;
  } | null;
}

/** 금고 잔액만 여러 가게를 한 번에 (getMultipleAccounts 한 번). 없으면 0. */
export async function vaultBalances(ctx: Ctx, merchantWallets: string[]): Promise<number[]> {
  const keys = merchantWallets.map((w) => vaultTokenPda(new PublicKey(w))[0]);
  const infos = await ctx.connection.getMultipleAccountsInfo(keys, "confirmed");
  return infos.map((i) => (i ? Number(i.data.readBigUInt64LE(64)) : 0));
}

export async function vaultBalance(ctx: Ctx, merchantWallet: string): Promise<number> {
  return (await vaultBalances(ctx, [merchantWallet]))[0];
}

export async function vaultState(ctx: Ctx, merchantWallet: string): Promise<VaultState> {
  const m = new PublicKey(merchantWallet);
  const [vault, token] = await Promise.all([
    ctx.program.account.merchantVault.fetchNullable(vaultPda(m)[0], "confirmed"),
    readTokenAccount(ctx.connection, vaultTokenPda(m)[0]),
  ]);
  if (!vault) return { exists: false, balance: 0, stats: null };
  return {
    exists: true,
    balance: token ? Number(token.amount) : 0,
    stats: {
      total_deposited: num(vault.totalDeposited),
      total_withdrawn: num(vault.totalWithdrawn),
      total_ad_fee: num(vault.totalAdFee),
      reward_sales: num(vault.rewardSales),
      payments: num(vault.payments),
      reward_payments: num(vault.rewardPayments),
      new_visitors: num(vault.newVisitors),
      repeat_payments: num(vault.repeatPayments),
    },
  };
}

export interface OrderRecordView {
  merchant: string;
  orderId: string;
  tourist: string;
  creator: string;
  amount: number;
  adFee: number;
  creatorShare: number;
  pointShare: number;
  platformShare: number;
  expiresAt: number;
  paidAt: number;
  visitSeq: number;
  onCourse: boolean;
  rewarded: boolean;
}

export async function fetchOrderRecord(ctx: Ctx, merchantWallet: string, orderId: string): Promise<OrderRecordView | null> {
  const pda = orderPda(new PublicKey(merchantWallet), orderId)[0];
  const r = await ctx.program.account.orderRecord.fetchNullable(pda, "confirmed");
  if (!r) return null;
  return {
    merchant: r.merchant.toBase58(),
    orderId: r.orderId.toString(),
    tourist: r.tourist.toBase58(),
    creator: r.creator.toBase58(),
    amount: num(r.amount),
    adFee: num(r.adFee),
    creatorShare: num(r.creatorShare),
    pointShare: num(r.pointShare),
    platformShare: num(r.platformShare),
    expiresAt: num(r.expiresAt),
    paidAt: num(r.paidAt),
    visitSeq: r.visitSeq,
    onCourse: r.onCourse,
    rewarded: r.rewarded,
  };
}

export async function creatorEscrow(ctx: Ctx, creatorWallet: string) {
  const e = await ctx.program.account.creatorEscrow.fetchNullable(creatorPda(new PublicKey(creatorWallet))[0], "confirmed");
  return e ? { pending_amount: num(e.pendingAmount), reward_payments: num(e.rewardPayments) } : { pending_amount: 0, reward_payments: 0 };
}

export async function touristPoints(ctx: Ctx, wallet: string) {
  const p = await ctx.program.account.touristPoints.fetchNullable(pointsPda(new PublicKey(wallet))[0], "confirmed");
  return p ? { balance: num(p.balance), earn_count: p.earnCount } : { balance: 0, earn_count: 0 };
}

export async function visitCounts(ctx: Ctx, merchantWallets: string[], tourist: string): Promise<number[]> {
  const t = new PublicKey(tourist);
  const recs = await ctx.program.account.visitRecord.fetchMultiple(
    merchantWallets.map((m) => visitPda(new PublicKey(m), t)[0]),
    "confirmed",
  );
  return recs.map((r) => (r ? r.paidCount : 0));
}

/** 프로그램 오류 번호를 로그·메시지에서 꺼낸다 (`Error Number: 6006`, `custom program error: 0x1776`). */
export function programErrorCode(logs: string[] | null | undefined, message?: string): number | null {
  for (const l of logs ?? []) {
    const m = /Error Number: (\d+)/.exec(l);
    if (m) return Number(m[1]);
  }
  const all = [...(logs ?? []), message ?? ""].join("\n");
  const hex = /custom program error: 0x([0-9a-fA-F]+)/.exec(all);
  if (hex) return parseInt(hex[1], 16);
  const custom = /"Custom":\s*(\d+)/.exec(all);
  if (custom) return Number(custom[1]);
  return null;
}
